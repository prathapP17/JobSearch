import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/database/client";
import { jobSource, searchSession } from "@/database/schema";
import type { SearchCriteria, SourceRunResult } from "@/types/domain";
import { CONNECTORS } from "@/connectors";
import { getJobPreference } from "@/modules/preferences/service";
import { buildJobFilter, criteriaQueries } from "./filter";
import { markMissingAsRemoved, storeJobs } from "./store";
import { buildSearchLinks } from "./external-links";
import type { Connector, ConnectorUnitResult, NormalizedJob } from "./types";
import { rescoreJobs } from "@/modules/job-intelligence/service";
import { ensureRates } from "@/services/currency";
import { logError } from "@/lib/log";

const MAX_CONCURRENT_SOURCES = 3;
const MAX_ENRICH_PER_UNIT = 40;

type Running = { controller: AbortController; startedAt: number };
const registry = (globalThis as unknown as { __searchRegistry?: Map<string, Running> });
registry.__searchRegistry ??= new Map();
const running = registry.__searchRegistry;

export function isRunning(sessionId: string) {
  return running.has(sessionId);
}

export function cancelSearch(sessionId: string): boolean {
  const r = running.get(sessionId);
  if (!r) return false;
  r.controller.abort();
  return true;
}

/** Sessions left "running" by an app restart are closed honestly instead of appearing stuck. */
export function closeOrphanedSessions() {
  const db = getDb();
  for (const s of db.select().from(searchSession).where(eq(searchSession.status, "running")).all()) {
    if (running.has(s.id)) continue;
    db.update(searchSession).set({
      status: "failed",
      error: "Interrupted — the app was stopped while this search was running. Results found before that are kept.",
      finishedAt: new Date().toISOString(),
      sourceResults: s.sourceResults.map((r) => (r.status === "running" || r.status === "pending" ? { ...r, status: "cancelled" as const } : r)),
    }).where(eq(searchSession.id, s.id)).run();
  }
}

export function startSearch(opts: { criteria: SearchCriteria; sourceKeys: string[]; searchProfileId: string | null }): string {
  const db = getDb();
  closeOrphanedSessions();
  if (running.size > 0) throw new Error("A search is already running. Wait for it to finish or cancel it first.");

  const sources = db.select().from(jobSource).all().filter((s) => opts.sourceKeys.includes(s.key) && s.isEnabled);
  const automated = sources.filter((s) => s.connectorKey && CONNECTORS.some((c) => c.sourceKey === s.key));
  const linkOnly = sources.filter((s) => !automated.includes(s) && s.integrationStatus !== "manual_import" && s.category !== "ats");
  if (!automated.length && !linkOnly.length) throw new Error("Select at least one source.");

  const links = buildSearchLinks(opts.criteria, linkOnly);
  const sourceResults: SourceRunResult[] = [
    ...automated.map((s) => ({ sourceKey: s.key, name: s.name, mode: "automated" as const, status: "pending" as const, resultsCount: 0 })),
    ...linkOnly.map((s) => ({ sourceKey: s.key, name: s.name, mode: "link_out" as const, status: "link_provided" as const, resultsCount: 0 })),
  ];
  const session = db.insert(searchSession).values({
    searchProfileId: opts.searchProfileId,
    status: "running",
    criteria: opts.criteria,
    sourceResults,
    links,
  }).returning({ id: searchSession.id }).get();

  const controller = new AbortController();
  running.set(session.id, { controller, startedAt: Date.now() });
  const connectors = automated.map((s) => CONNECTORS.find((c) => c.sourceKey === s.key)!);
  void runSession(session.id, opts.criteria, connectors, controller.signal).finally(() => running.delete(session.id));
  return session.id;
}

async function runSession(sessionId: string, criteria: SearchCriteria, connectors: Connector[], signal: AbortSignal) {
  const db = getDb();
  const authorisedCountries = getJobPreference().data.workAuthorisation.currentCountries;
  const homeCountry = authorisedCountries[0] ?? "IN";
  const filter = buildJobFilter(criteria, { homeCountry });
  const queries = criteriaQueries(criteria);
  const jobIds = new Set<string>();
  const totals = { newCount: 0, duplicates: 0, filteredOut: 0 };

  // Serialise writes of the JSON progress column.
  const patchSource = (key: string, patch: Partial<SourceRunResult>) => {
    const row = db.select({ sourceResults: searchSession.sourceResults }).from(searchSession).where(eq(searchSession.id, sessionId)).get()!;
    const sourceResults = row.sourceResults.map((r) => (r.sourceKey === key ? { ...r, ...patch } : r));
    db.update(searchSession).set({
      sourceResults, resultsCount: jobIds.size, newCount: totals.newCount, duplicatesRemoved: totals.duplicates, filteredOut: totals.filteredOut,
    }).where(eq(searchSession.id, sessionId)).run();
  };

  async function runConnector(c: Connector) {
    const started = Date.now();
    const stats = { fetched: 0, kept: 0, newCount: 0, duplicates: 0, errors: [] as string[], units: { done: 0, total: 0 } };
    patchSource(c.sourceKey, { status: "running" });
    try {
      const gen = c.run({
        criteria, signal, queries,
        log: () => {},
        progress: (done, total) => { stats.units = { done, total }; patchSource(c.sourceKey, { units: stats.units }); },
      });
      for await (const unit of gen) {
        if (signal.aborted) break;
        await processUnit(c, unit, stats);
      }
    } catch (e) {
      if (!signal.aborted) { stats.errors.push((e as Error).message); logError("search.connector", e, { source: c.sourceKey }); }
    }
    const allFailed = stats.errors.length > 0 && stats.fetched === 0;
    patchSource(c.sourceKey, {
      status: signal.aborted ? "cancelled" : allFailed ? "failed" : stats.errors.length ? "partial" : "success",
      resultsCount: stats.kept, fetchedCount: stats.fetched, newCount: stats.newCount, duplicates: stats.duplicates,
      errors: stats.errors.slice(0, 20), units: stats.units, durationMs: Date.now() - started,
    });
  }

  async function processUnit(c: Connector, unit: ConnectorUnitResult, stats: { fetched: number; kept: number; newCount: number; duplicates: number; errors: string[] }) {
    if (unit.error) { stats.errors.push(unit.error); logError("search.source", unit.error, { source: c.sourceKey, unit: unit.unitKey }); }
    stats.fetched += unit.jobs.length;
    let kept: NormalizedJob[] = [];
    for (const j of unit.jobs) {
      if (filter(j).keep) kept.push(j);
      else totals.filteredOut++;
    }
    if (c.enrich && kept.length) {
      const enriched: NormalizedJob[] = [];
      for (const j of kept.slice(0, MAX_ENRICH_PER_UNIT)) {
        if (signal.aborted) break;
        try {
          enriched.push(await c.enrich(j, signal));
        } catch {
          enriched.push(j); // keep the listing even if its detail page failed
        }
      }
      kept = [...enriched, ...kept.slice(MAX_ENRICH_PER_UNIT)].filter((j) => {
        const ok = filter(j).keep; // re-check: a full description can contain an excluded keyword
        if (!ok) totals.filteredOut++;
        return ok;
      });
    }
    if (kept.length) {
      const r = storeJobs({ sourceKey: c.sourceKey, unitKey: unit.unitKey, sessionId, jobs: kept, authorisedCountries });
      r.jobIds.forEach((id) => jobIds.add(id));
      stats.kept += kept.length;
      stats.newCount += r.inserted;
      stats.duplicates += r.duplicates;
      totals.newCount += r.inserted;
      totals.duplicates += r.duplicates;
    }
    if (unit.complete && !unit.error && !signal.aborted) markMissingAsRemoved(unit.unitKey, unit.jobs.map((j) => j.externalId));
    patchSource(c.sourceKey, { resultsCount: stats.kept, fetchedCount: stats.fetched, newCount: stats.newCount, duplicates: stats.duplicates, errors: stats.errors.slice(0, 20) });
  }

  try {
    const queue = [...connectors];
    await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT_SOURCES, queue.length) }, async () => {
      while (queue.length && !signal.aborted) await runConnector(queue.shift()!);
    }));
    for (const c of queue) patchSource(c.sourceKey, { status: "cancelled" }); // never started
    // Score what this search found (partial results too). Rates refresh at most weekly, as part of this search.
    if (jobIds.size) {
      await ensureRates(7);
      rescoreJobs([...jobIds]);
    }
    const results = db.select({ sourceResults: searchSession.sourceResults }).from(searchSession).where(eq(searchSession.id, sessionId)).get()!.sourceResults
      .filter((r) => r.mode === "automated");
    const failed = results.filter((r) => r.status === "failed").length;
    const partial = results.filter((r) => r.status === "partial").length;
    const status = signal.aborted ? "cancelled" : results.length && failed === results.length ? "failed" : failed || partial ? "partial" : "completed";
    db.update(searchSession).set({ status, finishedAt: new Date().toISOString(), resultsCount: jobIds.size, newCount: totals.newCount, duplicatesRemoved: totals.duplicates, filteredOut: totals.filteredOut })
      .where(eq(searchSession.id, sessionId)).run();
  } catch (e) {
    logError("search.session", e, { session: sessionId });
    db.update(searchSession).set({ status: "failed", error: (e as Error).message, finishedAt: new Date().toISOString() }).where(eq(searchSession.id, sessionId)).run();
  }
}

export function getSession(id: string) {
  closeOrphanedSessions();
  return getDb().select().from(searchSession).where(eq(searchSession.id, id)).get();
}

export function listSessions(limit = 50) {
  closeOrphanedSessions();
  return getDb().select().from(searchSession).orderBy(desc(searchSession.startedAt)).limit(limit).all();
}

export function latestSession() {
  return listSessions(1)[0] ?? null;
}
