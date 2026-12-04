import "server-only";
import { and, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, job, jobSource, jobSourceRecord } from "@/database/schema";
import type { NormalizedJob } from "./types";
import { normalizeCompany, normalizeTitle } from "./text";
import { classifySponsorship } from "./classify";

export function dedupeKey(j: Pick<NormalizedJob, "companyName" | "title" | "country" | "city" | "isRemote">): string {
  const place = j.isRemote ? "remote" : `${j.country ?? "?"}:${(j.city ?? "").toLowerCase().trim()}`;
  return `${normalizeCompany(j.companyName)}|${normalizeTitle(j.title)}|${place}`;
}

function upsertCompany(name: string, website: string | null | undefined): string {
  const db = getDb();
  const normalizedName = normalizeCompany(name) || name.toLowerCase();
  const existing = db.select({ id: company.id, website: company.website }).from(company).where(eq(company.normalizedName, normalizedName)).get();
  if (existing) {
    if (!existing.website && website) db.update(company).set({ website }).where(eq(company.id, existing.id)).run();
    return existing.id;
  }
  return db.insert(company).values({ name, normalizedName, website: website ?? null }).returning({ id: company.id }).get().id;
}

export interface StoreResult {
  inserted: number;
  updated: number;
  duplicates: number;
  jobIds: string[];
}

/**
 * Stores connector results with provenance.
 * - Same source + external id → refresh that record (posting date is never overwritten once set).
 * - Same employer + title + place from a different source → grouped under the existing canonical job.
 * - Otherwise a new canonical job.
 */
export function storeJobs(opts: {
  sourceKey: string;
  unitKey: string;
  sessionId: string | null;
  jobs: NormalizedJob[];
  authorisedCountries: string[];
}): StoreResult {
  const db = getDb();
  const source = db.select().from(jobSource).where(eq(jobSource.key, opts.sourceKey)).get();
  if (!source) throw new Error(`Unknown source ${opts.sourceKey}`);
  const result: StoreResult = { inserted: 0, updated: 0, duplicates: 0, jobIds: [] };
  const now = new Date().toISOString();

  db.transaction((tx) => {
    for (const j of opts.jobs) {
      const sponsorship = classifySponsorship({
        description: j.description, country: j.country, isRemote: j.isRemote,
        remoteRestrictions: j.remoteRestrictions, authorisedCountries: opts.authorisedCountries,
      });
      const salaryKnown = j.salaryMin !== null || j.salaryMax !== null || !!j.salaryText;
      const fields = {
        title: j.title,
        normalizedTitle: normalizeTitle(j.title),
        companyName: j.companyName,
        description: j.description,
        location: j.location,
        country: j.country,
        city: j.city,
        isRemote: j.isRemote,
        remoteRestrictions: j.remoteRestrictions,
        department: j.department,
        workArrangement: j.workArrangement,
        employmentType: j.employmentType,
        seniority: j.seniority,
        salaryMin: j.salaryMin,
        salaryMax: j.salaryMax,
        salaryCurrency: j.salaryCurrency,
        salaryPeriod: j.salaryPeriod,
        salaryText: j.salaryText,
        salaryState: salaryKnown ? "disclosed" : "not_disclosed",
        deadline: j.deadline,
        applicationUrl: j.applicationUrl,
        sponsorshipStatus: sponsorship.status,
        sponsorshipEvidence: sponsorship.evidence,
        ...(j.fromEmployerSystem
          ? { verificationStatus: "active_verified", lastVerifiedAt: now }
          : {}),
      };

      const existingRecord = tx.select().from(jobSourceRecord)
        .where(and(eq(jobSourceRecord.sourceId, source.id), eq(jobSourceRecord.externalId, j.externalId))).get();

      if (existingRecord) {
        const current = tx.select().from(job).where(eq(job.id, existingRecord.jobId)).get()!;
        tx.update(job).set({
          ...fields,
          // Never silently change an original posting date.
          postedAt: current.postedAt ?? j.postedAt,
          postedAtField: current.postedAt ? current.postedAtField : j.postedAtField,
          postedAtState: current.postedAt || j.postedAt ? "disclosed" : "not_found",
          verificationStatus: j.fromEmployerSystem ? "active_verified" : current.verificationStatus === "removed" ? "active_not_verified" : current.verificationStatus,
        }).where(eq(job.id, current.id)).run();
        tx.update(jobSourceRecord).set({
          lastSeenAt: now, removedAt: null, sourceUrl: j.sourceUrl, applicationUrl: j.applicationUrl,
          searchSessionId: opts.sessionId ?? existingRecord.searchSessionId, unitKey: opts.unitKey,
        }).where(eq(jobSourceRecord.id, existingRecord.id)).run();
        result.updated++;
        result.jobIds.push(current.id);
        continue;
      }

      const key = dedupeKey(j);
      const canonical = tx.select().from(job).where(eq(job.dedupeKey, key)).get()
        ?? (j.applicationUrl
          ? tx.select().from(job).where(eq(job.applicationUrl, j.applicationUrl)).all()
            .find((x) => normalizeCompany(x.companyName) === normalizeCompany(j.companyName))
          : undefined);

      let jobId: string;
      if (canonical) {
        // Fill only gaps on the canonical record; keep its original data.
        const patch: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(fields)) {
          if (v !== null && v !== undefined && (canonical as Record<string, unknown>)[k] == null) patch[k] = v;
        }
        if (!canonical.postedAt && j.postedAt) Object.assign(patch, { postedAt: j.postedAt, postedAtField: j.postedAtField, postedAtState: "disclosed" });
        if (j.fromEmployerSystem) Object.assign(patch, { verificationStatus: "active_verified", lastVerifiedAt: now });
        if (Object.keys(patch).length) tx.update(job).set(patch).where(eq(job.id, canonical.id)).run();
        jobId = canonical.id;
        result.duplicates++;
      } else {
        const companyId = upsertCompany(j.companyName, j.companyWebsite);
        jobId = tx.insert(job).values({
          ...fields,
          companyId,
          postedAt: j.postedAt,
          postedAtField: j.postedAtField,
          postedAtState: j.postedAt ? "disclosed" : "not_found",
          verificationStatus: j.fromEmployerSystem ? "active_verified" : "active_not_verified",
          lastVerifiedAt: j.fromEmployerSystem ? now : null,
          opportunityType: "advertised",
          dedupeKey: key,
        }).returning({ id: job.id }).get().id;
        result.inserted++;
      }
      tx.insert(jobSourceRecord).values({
        jobId, sourceId: source.id, searchSessionId: opts.sessionId, externalId: j.externalId, unitKey: opts.unitKey,
        sourceUrl: j.sourceUrl, applicationUrl: j.applicationUrl, lastSeenAt: now,
      }).run();
      result.jobIds.push(jobId);
    }
  });
  return result;
}

/**
 * After a COMPLETE fetch of a board/feed, mark postings it no longer lists as removed.
 * A job becomes "Removed" only when every source record for it is gone.
 */
export function markMissingAsRemoved(unitKey: string, seenExternalIds: string[]): number {
  const db = getDb();
  const now = new Date().toISOString();
  const missing = db.select({ id: jobSourceRecord.id, jobId: jobSourceRecord.jobId }).from(jobSourceRecord)
    .where(and(eq(jobSourceRecord.unitKey, unitKey), isNull(jobSourceRecord.removedAt),
      seenExternalIds.length ? notInArray(jobSourceRecord.externalId, seenExternalIds) : sql`1=1`)).all();
  if (!missing.length) return 0;
  db.transaction((tx) => {
    tx.update(jobSourceRecord).set({ removedAt: now }).where(inArray(jobSourceRecord.id, missing.map((m) => m.id))).run();
    for (const jobId of new Set(missing.map((m) => m.jobId))) {
      const live = tx.select({ n: sql<number>`count(*)` }).from(jobSourceRecord)
        .where(and(eq(jobSourceRecord.jobId, jobId), isNull(jobSourceRecord.removedAt))).get()!.n;
      if (live === 0) tx.update(job).set({ verificationStatus: "removed", lastVerifiedAt: now }).where(eq(job.id, jobId)).run();
    }
  });
  return missing.length;
}
