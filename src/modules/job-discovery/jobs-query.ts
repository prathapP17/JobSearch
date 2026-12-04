import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, job, jobMatch, jobSource, jobSourceRecord } from "@/database/schema";

/** Fully-qualified job id for correlated subqueries (an unqualified "id" is ambiguous there). */
const JOB_ID = sql.raw(`"job"."id"`);

export interface JobFilters {
  q?: string;
  country?: string;
  source?: string;
  session?: string;
  posted?: number; // days
  sponsorship?: string;
  arrangement?: string;
  type?: string;
  shortlisted?: boolean;
  status?: "active" | "all" | "removed";
  sort?: "match" | "posted" | "discovered" | "title";
  matchClass?: string;
  minScore?: number;
  eligibility?: string;
  page?: number;
  pageSize?: number;
}

export function parseJobFilters(sp: Record<string, string | string[] | undefined>): JobFilters {
  const g = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim() : undefined) || undefined;
  const n = (k: string) => { const v = Number(g(k)); return Number.isFinite(v) && v > 0 ? Math.floor(v) : undefined; };
  const status = g("status");
  const sort = g("sort");
  return {
    q: g("q")?.slice(0, 200), country: g("country")?.toUpperCase().slice(0, 2), source: g("source"), session: g("session"),
    posted: n("posted"), sponsorship: g("sponsorship"), arrangement: g("arrangement"), type: g("type"),
    shortlisted: g("shortlisted") === "1",
    status: status === "all" || status === "removed" ? status : "active",
    sort: sort === "discovered" || sort === "title" || sort === "posted" ? sort : "match",
    matchClass: g("match"), minScore: n("minScore"), eligibility: g("eligibility"),
    page: n("page") ?? 1, pageSize: Math.min(n("pageSize") ?? 25, 100),
  };
}

function where(f: JobFilters): SQL | undefined {
  const c: (SQL | undefined)[] = [];
  if (f.q) {
    const t = `%${f.q.replace(/[%_]/g, (m) => `\\${m}`)}%`;
    c.push(or(sql`${job.title} like ${t} escape '\\'`, sql`${job.companyName} like ${t} escape '\\'`, sql`${job.location} like ${t} escape '\\'`));
  }
  if (f.country) c.push(eq(job.country, f.country));
  if (f.arrangement) c.push(eq(job.workArrangement, f.arrangement));
  if (f.type) c.push(eq(job.employmentType, f.type));
  if (f.sponsorship) c.push(eq(job.sponsorshipStatus, f.sponsorship));
  if (f.shortlisted) c.push(eq(job.isShortlisted, true));
  if (f.posted) c.push(and(isNotNull(job.postedAt), sql`${job.postedAt} >= ${new Date(Date.now() - f.posted * 86_400_000).toISOString()}`));
  if (f.status === "active") c.push(inArray(job.verificationStatus, ["active_verified", "active_not_verified"]));
  if (f.status === "removed") c.push(inArray(job.verificationStatus, ["removed", "expired"]));
  if (f.source) {
    c.push(sql`exists (select 1 from ${jobSourceRecord} r join ${jobSource} s on s.id = r.source_id where r.job_id = ${JOB_ID} and s.key = ${f.source})`);
  }
  if (f.matchClass) c.push(eq(jobMatch.classification, f.matchClass));
  if (f.minScore) c.push(sql`${jobMatch.score} >= ${f.minScore}`);
  if (f.eligibility === "eligible") c.push(inArray(job.eligibilityStatus, ["eligible_home", "eligible_other", "remote_accepts_you"]));
  else if (f.eligibility === "sponsorship") c.push(inArray(job.eligibilityStatus, ["sponsorship_offered", "sponsorship_possible", "sponsorship_unconfirmed"]));
  else if (f.eligibility === "blocked") c.push(inArray(job.eligibilityStatus, ["not_eligible", "restricted", "remote_restricted"]));
  else if (f.eligibility) c.push(eq(job.eligibilityStatus, f.eligibility));
  if (f.session) c.push(sql`exists (select 1 from ${jobSourceRecord} r where r.job_id = ${JOB_ID} and r.search_session_id = ${f.session})`);
  return c.length ? and(...c) : undefined;
}

export function listJobs(f: JobFilters) {
  const db = getDb();
  const w = where(f);
  const matchJoin = and(eq(jobMatch.jobId, job.id), isNull(jobMatch.resumeId));
  const total = db.select({ n: sql<number>`count(*)` }).from(job).leftJoin(jobMatch, matchJoin).where(w).get()!.n;
  const order = f.sort === "title" ? [asc(job.title)] : f.sort === "discovered" ? [desc(job.discoveredAt)]
    : f.sort === "posted" ? [sql`${job.postedAt} is null`, desc(job.postedAt), desc(job.discoveredAt)]
      : [sql`${jobMatch.score} is null`, sql`case ${jobMatch.classification} when 'Excellent Match' then 0 when 'Strong Match' then 1 when 'Potential Match' then 2 when 'Stretch Opportunity' then 3 else 4 end`, desc(jobMatch.score), desc(job.postedAt)];
  const page = Math.max(1, Math.min(f.page ?? 1, Math.max(1, Math.ceil(total / (f.pageSize ?? 25)))));
  const items = db.select({
    id: job.id, title: job.title, companyName: job.companyName, companyId: job.companyId, location: job.location, country: job.country, isRemote: job.isRemote,
    workArrangement: job.workArrangement, employmentType: job.employmentType, salaryText: job.salaryText, salaryMin: job.salaryMin,
    salaryMax: job.salaryMax, salaryCurrency: job.salaryCurrency, salaryPeriod: job.salaryPeriod, salaryState: job.salaryState,
    postedAt: job.postedAt, postedAtState: job.postedAtState, discoveredAt: job.discoveredAt, sponsorshipStatus: job.sponsorshipStatus,
    verificationStatus: job.verificationStatus, applicationUrl: job.applicationUrl, isShortlisted: job.isShortlisted,
    remoteRestrictions: job.remoteRestrictions, eligibilityStatus: job.eligibilityStatus,
    matchScore: jobMatch.score, matchClass: jobMatch.classification, dataConfidence: jobMatch.dataConfidence,
    salaryInr: sql<string | null>`json_extract(${jobMatch.breakdown}, '$.salaryInr')`,
    sources: sql<string>`(select group_concat(distinct s.name) from ${jobSourceRecord} r join ${jobSource} s on s.id = r.source_id where r.job_id = ${JOB_ID})`,
    sourceCount: sql<number>`(select count(*) from ${jobSourceRecord} r where r.job_id = ${JOB_ID})`,
  }).from(job).leftJoin(jobMatch, matchJoin).where(w).orderBy(...order).limit(f.pageSize ?? 25).offset((page - 1) * (f.pageSize ?? 25)).all();
  return { items, total, page, pageSize: f.pageSize ?? 25 };
}

export type JobListItem = ReturnType<typeof listJobs>["items"][number];

export function jobFacets() {
  const db = getDb();
  const active = inArray(job.verificationStatus, ["active_verified", "active_not_verified"]);
  return {
    countries: db.select({ country: job.country, n: sql<number>`count(*)` }).from(job).where(and(active, isNotNull(job.country))).groupBy(job.country).orderBy(desc(sql`count(*)`)).all(),
    sources: db.select({ key: jobSource.key, name: jobSource.name, n: sql<number>`count(distinct ${jobSourceRecord.jobId})` })
      .from(jobSourceRecord).innerJoin(jobSource, eq(jobSource.id, jobSourceRecord.sourceId)).groupBy(jobSource.key).orderBy(asc(jobSource.name)).all(),
    total: db.select({ n: sql<number>`count(*)` }).from(job).where(active).get()!.n,
  };
}

export function getJobDetail(id: string) {
  const db = getDb();
  const j = db.select().from(job).where(eq(job.id, id)).get();
  if (!j) return null;
  const records = db.select({
    id: jobSourceRecord.id, sourceName: jobSource.name, sourceKey: jobSource.key, sourceUrl: jobSourceRecord.sourceUrl,
    applicationUrl: jobSourceRecord.applicationUrl, externalId: jobSourceRecord.externalId, fetchedAt: jobSourceRecord.fetchedAt,
    lastSeenAt: jobSourceRecord.lastSeenAt, removedAt: jobSourceRecord.removedAt, unitKey: jobSourceRecord.unitKey,
  }).from(jobSourceRecord).innerJoin(jobSource, eq(jobSource.id, jobSourceRecord.sourceId)).where(eq(jobSourceRecord.jobId, id)).all();
  const comp = j.companyId ? db.select().from(company).where(eq(company.id, j.companyId)).get() : undefined;
  return { job: j, records, company: comp ?? null };
}

export function setShortlisted(id: string, value: boolean) {
  getDb().update(job).set({ isShortlisted: value }).where(eq(job.id, id)).run();
}

/** Deletes a job only if every record of it came from your own manual import. */
export function deleteManualJob(id: string): boolean {
  const d = getJobDetail(id);
  if (!d || !d.records.length || d.records.some((r) => r.sourceKey !== "manual-import")) return false;
  getDb().delete(job).where(eq(job.id, id)).run();
  return true;
}
