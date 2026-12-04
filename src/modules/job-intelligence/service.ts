import "server-only";
import { and, eq, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, job, jobMatch, jobSource, jobSourceRecord, resume } from "@/database/schema";
import { getProfile } from "@/modules/candidate/service";
import { getActiveSearchProfile, getJobPreference } from "@/modules/preferences/service";
import { getMatchWeights, getSetting, setSetting } from "@/modules/settings/service";
import { getRates } from "@/services/currency";
import { getJson, HttpError, httpGet, checkRobots } from "@/services/http";
import { candidateFacts } from "./candidate";
import { extractRequirements } from "./requirements";
import { extractSalary } from "./salary";
import { assessEligibility } from "./eligibility";
import { scoreJob, SCORING_VERSION } from "./scoring";
import { deterministicExplanation, explainWithAi } from "./explain";
import { getAiProvider } from "@/services/ai";

/** The candidate facts scoring uses right now (profile, with resume fallback). */
export function currentCandidateFacts() {
  const db = getDb();
  const row = getProfile();
  const primary = row.primaryResumeId ? db.select({ extraction: resume.extraction }).from(resume).where(eq(resume.id, row.primaryResumeId)).get() : undefined;
  return candidateFacts(row.data, primary?.extraction?.profile ?? null);
}

/** Marks active jobs whose stated closing date has passed as Expired. */
export function expirePastDeadlines(): number {
  const now = new Date().toISOString();
  return getDb().update(job).set({ verificationStatus: "expired", lastVerifiedAt: now })
    .where(and(isNotNull(job.deadline), lt(job.deadline, now), inArray(job.verificationStatus, ["active_verified", "active_not_verified"]))).run().changes;
}

/**
 * Recomputes salary extraction, eligibility and the professional match for the given
 * jobs (or all jobs). Pure local computation — no network access.
 */
export function rescoreJobs(jobIds?: string[]): { scored: number; ms: number } {
  const started = Date.now();
  const db = getDb();
  expirePastDeadlines();
  const prefs = getJobPreference().data;
  const criteria = getActiveSearchProfile().criteria;
  const weights = getMatchWeights();
  const fx = getRates();
  const cand = currentCandidateFacts();
  const resumes = db.select({ id: resume.id, label: resume.label, extraction: resume.extraction }).from(resume).all()
    .filter((r) => r.extraction).map((r) => ({ id: r.id, label: r.label, skills: r.extraction!.profile.skills.map((s) => s.name) }));

  const rows = db.select({
    id: job.id, title: job.title, description: job.description, country: job.country, isRemote: job.isRemote,
    remoteRestrictions: job.remoteRestrictions, sponsorshipStatus: job.sponsorshipStatus, postedAt: job.postedAt,
    salaryMin: job.salaryMin, salaryMax: job.salaryMax, salaryCurrency: job.salaryCurrency, salaryPeriod: job.salaryPeriod,
    salaryText: job.salaryText, salaryState: job.salaryState, companyIndustry: company.industry,
  }).from(job).leftJoin(company, eq(company.id, job.companyId))
    .where(jobIds ? inArray(job.id, jobIds.length ? jobIds : ["-"]) : undefined).all();

  const CHUNK = 250;
  for (let i = 0; i < rows.length; i += CHUNK) {
    db.transaction((tx) => {
      for (const r of rows.slice(i, i + CHUNK)) {
        const salaryPatch: Partial<typeof job.$inferInsert> = {};
        // Pay written in the description is used only when the source gave no structured pay.
        if (r.salaryMin === null && r.salaryMax === null) {
          const s = extractSalary(r.description);
          if (s) {
            Object.assign(salaryPatch, { salaryMin: s.min, salaryMax: s.max, salaryCurrency: s.currency, salaryPeriod: s.period, salaryText: r.salaryText ?? s.text, salaryState: "disclosed" });
            Object.assign(r, salaryPatch);
          }
        }
        const elig = assessEligibility(r, prefs.workAuthorisation);
        tx.update(job).set({ ...salaryPatch, eligibilityStatus: elig.status }).where(eq(job.id, r.id)).run();

        const req = extractRequirements({ title: r.title, description: r.description, companyIndustry: r.companyIndustry });
        const result = scoreJob({ job: r, req, cand, prefs, criteria, weights, fx, eligibility: elig.status, resumes });
        tx.delete(jobMatch).where(and(eq(jobMatch.jobId, r.id), isNull(jobMatch.resumeId))).run();
        tx.insert(jobMatch).values({
          jobId: r.id, resumeId: null, score: result.score, classification: result.classification,
          dataConfidence: result.dataConfidence, breakdown: result.breakdown,
        }).run();
      }
    });
  }
  return { scored: rows.length, ms: Date.now() - started };
}

/** Recalculates stored matches once after the scoring rules change (cheap no-op otherwise). */
export function ensureScoresCurrent() {
  if (getSetting<string | null>("scoringVersion", null) === SCORING_VERSION) return;
  rescoreJobs();
  setSetting("scoringVersion", SCORING_VERSION);
}

export function getMatch(jobId: string) {
  return getDb().select().from(jobMatch).where(and(eq(jobMatch.jobId, jobId), isNull(jobMatch.resumeId))).get() ?? null;
}

/** Plain-English explanation of a stored match. Uses the local model when set up; otherwise (or if it invents anything) the deterministic text. */
export async function explainMatch(jobId: string): Promise<{ text: string; generator: string; note?: string } | null> {
  const m = getMatch(jobId);
  if (!m) return null;
  const base = deterministicExplanation(m);
  const provider = await getAiProvider();
  if (!provider) return { text: base, generator: "rules" };
  try {
    const r = await explainWithAi(provider, base);
    return r.ok ? { text: r.text, generator: provider.name } : { text: base, generator: "rules", note: `The local model's wording was rejected: ${r.reason}` };
  } catch (e) {
    return { text: base, generator: "rules", note: `Local AI failed: ${(e as Error).message}` };
  }
}

export function matchStats() {
  return getDb().select({ classification: jobMatch.classification, n: sql<number>`count(*)` }).from(jobMatch)
    .innerJoin(job, eq(job.id, jobMatch.jobId))
    .where(and(isNull(jobMatch.resumeId), inArray(job.verificationStatus, ["active_verified", "active_not_verified"])))
    .groupBy(jobMatch.classification).all();
}

/* ---------------- re-verification of a single job ---------------- */

/**
 * Re-checks one job against its sources (user-initiated). Employer ATS records are checked
 * through the official API; other records by loading the listing page where permitted.
 */
export async function reverifyJob(jobId: string): Promise<{ status: string; detail: string }> {
  const db = getDb();
  const records = db.select({ id: jobSourceRecord.id, unitKey: jobSourceRecord.unitKey, externalId: jobSourceRecord.externalId, sourceUrl: jobSourceRecord.sourceUrl, key: jobSource.key })
    .from(jobSourceRecord).innerJoin(jobSource, eq(jobSource.id, jobSourceRecord.sourceId)).where(eq(jobSourceRecord.jobId, jobId)).all();
  const j = db.select().from(job).where(eq(job.id, jobId)).get();
  if (!j) throw new Error("Job not found");
  const now = new Date().toISOString();
  const signal = AbortSignal.timeout(45_000);
  let verified = false;
  let anyLive = false;
  let anyUnknown = false;
  const notes: string[] = [];

  for (const r of records) {
    const [provider, token] = (r.unitKey ?? "").split(":");
    try {
      let live: boolean | null = null;
      if (provider === "greenhouse" && token && r.externalId) {
        await getJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs/${encodeURIComponent(r.externalId)}`, { signal, retries: 0 });
        live = true;
      } else if (provider === "lever" && token && r.externalId) {
        await getJson(`https://api.lever.co/v0/postings/${encodeURIComponent(token)}/${encodeURIComponent(r.externalId)}`, { signal, retries: 0 });
        live = true;
      } else if (provider === "smartrecruiters" && token && r.externalId) {
        await getJson(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(token)}/postings/${encodeURIComponent(r.externalId)}`, { signal, retries: 0 });
        live = true;
      } else if (provider === "ashby" && token && r.externalId) {
        const d = await getJson<{ jobs: { id: string }[] }>(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(token)}`, { signal, retries: 0, timeoutMs: 60_000 });
        live = d.jobs.some((x) => x.id === r.externalId);
      } else if (r.sourceUrl.startsWith("http") && !/linkedin\.com|indeed\.|glassdoor\./i.test(r.sourceUrl) && (await checkRobots(r.sourceUrl, signal))) {
        const res = await httpGet(r.sourceUrl, { signal, retries: 0, maxBytes: 3 * 1024 * 1024 });
        if (res.status === 404 || res.status === 410) live = false;
        else if (res.status < 400) {
          // A loading page is not proof the vacancy is open, so this never upgrades to "Verified".
          anyLive = true;
          notes.push(`${r.key}: listing page still loads`);
        } else {
          anyUnknown = true;
          notes.push(`${r.key}: page returned HTTP ${res.status}`);
        }
      } else {
        anyUnknown = true;
        notes.push(`${r.key}: cannot be checked automatically`);
      }
      if (live === true) {
        anyLive = true;
        if (provider) verified = true;
        db.update(jobSourceRecord).set({ lastSeenAt: now, removedAt: null }).where(eq(jobSourceRecord.id, r.id)).run();
        notes.push(`${r.key}: listed on the employer's system`);
      } else if (live === false) {
        db.update(jobSourceRecord).set({ removedAt: now }).where(eq(jobSourceRecord.id, r.id)).run();
        notes.push(`${r.key}: no longer listed`);
      }
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) {
        db.update(jobSourceRecord).set({ removedAt: now }).where(eq(jobSourceRecord.id, r.id)).run();
        notes.push(`${r.key}: no longer listed (404)`);
      } else {
        anyUnknown = true;
        notes.push(`${r.key}: check failed (${(e as Error).message})`);
      }
    }
  }

  const deadlinePassed = j.deadline && new Date(j.deadline) < new Date();
  const status = deadlinePassed ? "expired"
    : verified ? "active_verified"
      : anyLive ? "active_not_verified"
        : anyUnknown ? (j.verificationStatus === "removed" ? "removed" : "unable_to_access")
          : "removed";
  db.update(job).set({ verificationStatus: status, lastVerifiedAt: now }).where(eq(job.id, jobId)).run();
  return { status, detail: notes.join(" · ") || "No sources to check." };
}
