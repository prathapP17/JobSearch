import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/database/client";
import { application, company, employerInteraction, job, jobMatch, jobSource, jobSourceRecord, searchSession } from "@/database/schema";
import { CAREER_CATEGORIES } from "@/modules/preferences/taxonomy";
import { normalizeText } from "@/modules/job-discovery/text";
import { statusCounts } from "@/modules/applications/service";
import type { SalaryInInr } from "@/types/domain";

/* ---------------- category assignment (same title logic as search filtering) ---------------- */

const stem = (t: string) => (t.length > 6 ? t.slice(0, 6) : t);
const toks = (s: string) => normalizeText(s).split(" ").filter((t) => t && !["and", "of", "the", "a", "for"].includes(t)).map(stem);
const PHRASES = CAREER_CATEGORIES.flatMap((c) => c.titles.map((t) => ({ cat: c.id, toks: toks(t) })));
export const CATEGORY_LABEL: Record<string, string> = { ...Object.fromEntries(CAREER_CATEGORIES.map((c) => [c.id, c.label])), other: "Other roles" };

export function jobCategory(title: string): string {
  const t = new Set(toks(title));
  return PHRASES.find((p) => p.toks.length && p.toks.every((x) => t.has(x)))?.cat ?? "other";
}

/* ---------------- filters ---------------- */

export interface AnalyticsFilters {
  country?: string;
  category?: string;
  industry?: string;
  minScore?: number;
  salary?: "disclosed";
  eligibility?: "eligible" | "sponsorship" | "blocked";
}

export function parseAnalyticsFilters(sp: Record<string, string | string[] | undefined>): AnalyticsFilters {
  const g = (k: string) => (typeof sp[k] === "string" && sp[k] ? (sp[k] as string) : undefined);
  const n = Number(g("minScore"));
  const el = g("eligibility");
  return {
    country: g("country")?.toUpperCase().slice(0, 2), category: g("category"), industry: g("industry"),
    minScore: Number.isFinite(n) && n > 0 ? Math.min(100, n) : undefined, salary: g("salary") === "disclosed" ? "disclosed" : undefined,
    eligibility: el === "eligible" || el === "sponsorship" || el === "blocked" ? el : undefined,
  };
}

const ELIG_GROUP: Record<string, "eligible" | "sponsorship" | "blocked" | "unknown"> = {
  eligible_home: "eligible", eligible_other: "eligible", remote_accepts_you: "eligible",
  sponsorship_offered: "sponsorship", sponsorship_possible: "sponsorship", sponsorship_unconfirmed: "sponsorship",
  not_eligible: "blocked", restricted: "blocked", remote_restricted: "blocked", unknown: "unknown",
};

export interface Bucket { key: string; label: string; n: number }

const SALARY_BINS: { label: string; max: number }[] = [
  { label: "Under ₹5 L", max: 5e5 }, { label: "₹5–10 L", max: 1e6 }, { label: "₹10–20 L", max: 2e6 },
  { label: "₹20–40 L", max: 4e6 }, { label: "₹40–80 L", max: 8e6 }, { label: "₹80 L–1.5 Cr", max: 1.5e7 },
  { label: "₹1.5–3 Cr", max: 3e7 }, { label: "₹3 Cr and above", max: Infinity },
];

export function analytics(f: AnalyticsFilters = {}) {
  const db = getDb();
  const rows = db.select({
    id: job.id, title: job.title, country: job.country, isRemote: job.isRemote, eligibility: job.eligibilityStatus,
    discoveredAt: job.discoveredAt, industry: company.industry, score: jobMatch.score, cls: jobMatch.classification,
    salaryInr: sql<string | null>`json_extract(${jobMatch.breakdown}, '$.salaryInr')`,
  }).from(job)
    .leftJoin(company, eq(company.id, job.companyId))
    .leftJoin(jobMatch, and(eq(jobMatch.jobId, job.id), isNull(jobMatch.resumeId)))
    .where(inArray(job.verificationStatus, ["active_verified", "active_not_verified"])).all()
    .map((r) => {
      const s: SalaryInInr | null = r.salaryInr ? JSON.parse(r.salaryInr) : null;
      const annual = s && s.periodKnown ? (s.minInr && s.maxInr ? (s.minInr + s.maxInr) / 2 : s.maxInr ?? s.minInr) : null;
      return { ...r, category: jobCategory(r.title), annualInr: annual, eligGroup: ELIG_GROUP[r.eligibility] ?? "unknown" };
    });

  const total = rows.length;
  const sel = rows.filter((r) =>
    (!f.country || r.country === f.country) && (!f.category || r.category === f.category) && (!f.industry || r.industry === f.industry) &&
    (!f.minScore || (r.score ?? 0) >= f.minScore) && (!f.salary || r.annualInr !== null) && (!f.eligibility || r.eligGroup === f.eligibility));

  const count = <T extends string>(key: (r: (typeof sel)[number]) => T | null, label: (k: T) => string = (k) => k): Bucket[] => {
    const m = new Map<T, number>();
    for (const r of sel) { const k = key(r); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ key: k, label: label(k), n }));
  };
  const top = (b: Bucket[], k = 10): Bucket[] => (b.length <= k ? b : [...b.slice(0, k - 1), { key: "_other", label: `Other (${b.length - (k - 1)})`, n: b.slice(k - 1).reduce((a, x) => a + x.n, 0) }]);

  const dates = sel.map((r) => r.discoveredAt).sort();
  const withSalary = sel.filter((r) => r.annualInr !== null);
  const salary: Bucket[] = SALARY_BINS.map((b, i) => ({
    key: String(i), label: b.label,
    n: withSalary.filter((r) => r.annualInr! < b.max && r.annualInr! >= (i ? SALARY_BINS[i - 1].max : 0)).length,
  }));
  const scored = sel.filter((r) => r.score !== null);
  const scoreBins: Bucket[] = Array.from({ length: 10 }, (_, i) => ({
    key: String(i), label: `${i * 10}–${i === 9 ? 100 : i * 10 + 9}`, n: scored.filter((r) => Math.min(9, Math.floor(r.score! / 10)) === i).length,
  }));
  const CLASSES = ["Excellent Match", "Strong Match", "Potential Match", "Stretch Opportunity", "Poor Match"];

  /* sources: usefulness = how many good matches each source contributed */
  const ids = sel.map((r) => r.id);
  const srcRows = ids.length ? db.select({ jobId: jobSourceRecord.jobId, name: jobSource.name }).from(jobSourceRecord)
    .innerJoin(jobSource, eq(jobSource.id, jobSourceRecord.sourceId)).where(inArray(jobSourceRecord.jobId, ids)).all() : [];
  const byId = new Map(sel.map((r) => [r.id, r]));
  const appJobs = new Set(db.select({ j: application.jobId }).from(application).all().map((a) => a.j).filter(Boolean) as string[]);
  const srcMap = new Map<string, { jobs: Set<string>; good: number; scores: number[]; tracked: number }>();
  for (const s of srcRows) {
    const e = srcMap.get(s.name) ?? { jobs: new Set<string>(), good: 0, scores: [], tracked: 0 };
    if (e.jobs.has(s.jobId)) continue;
    e.jobs.add(s.jobId);
    const r = byId.get(s.jobId)!;
    if (r.cls && ["Excellent Match", "Strong Match"].includes(r.cls)) e.good++;
    if (r.score !== null) e.scores.push(r.score);
    if (appJobs.has(s.jobId)) e.tracked++;
    srcMap.set(s.name, e);
  }
  const sources = [...srcMap.entries()].map(([name, e]) => ({
    name, jobs: e.jobs.size, good: e.good, tracked: e.tracked, avgScore: e.scores.length ? Math.round(e.scores.reduce((a, b) => a + b, 0) / e.scores.length) : null,
  })).sort((a, b) => b.good - a.good || b.jobs - a.jobs);

  /* applications & response rate (not affected by job filters) */
  const inter = db.select({ app: employerInteraction.applicationId, dir: employerInteraction.direction }).from(employerInteraction).all();
  const outbound = new Set(inter.filter((i) => i.dir === "outbound" && i.app).map((i) => i.app!));
  const replied = new Set(inter.filter((i) => i.dir === "inbound" && i.app && outbound.has(i.app)).map((i) => i.app!));
  const sessions = db.select({ n: sql<number>`count(*)` }).from(searchSession).get()!.n;

  // Weekly discovery trend — only meaningful once the data spans at least two weeks.
  const weekOf = (iso: string) => { const d = new Date(iso); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  const weeks = new Map<string, number>();
  for (const r of sel) weeks.set(weekOf(r.discoveredAt), (weeks.get(weekOf(r.discoveredAt)) ?? 0) + 1);
  const spanDays = dates.length ? (new Date(dates[dates.length - 1]).getTime() - new Date(dates[0]).getTime()) / 86_400_000 : 0;
  const weekly = [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, n]) => ({ key: k, label: `Week of ${new Date(k).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, n }));

  return {
    total,
    weekly: spanDays >= 14 ? weekly : null,
    spanDays: Math.round(spanDays),
    sampleSize: sel.length,
    period: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null,
    searches: sessions,
    byCountry: count((r) => r.country),
    unknownCountry: sel.filter((r) => !r.country && !r.isRemote).length,
    remoteNoCountry: sel.filter((r) => !r.country && r.isRemote).length,
    byCategory: count((r) => r.category, (k) => CATEGORY_LABEL[k] ?? k),
    byIndustry: top(count((r) => r.industry)),
    industryUnknown: sel.filter((r) => !r.industry).length,
    salary, salarySample: withSalary.length,
    scoreBins, scoredSample: scored.length,
    byClass: CLASSES.map((c) => ({ key: c, label: c, n: sel.filter((r) => r.cls === c).length })),
    byEligibility: (["eligible", "sponsorship", "blocked", "unknown"] as const).map((k) => ({
      key: k, label: { eligible: "Eligible / remote open to you", sponsorship: "Needs sponsorship", blocked: "Not eligible / restricted", unknown: "Unknown" }[k], n: sel.filter((r) => r.eligGroup === k).length,
    })),
    sources,
    stages: statusCounts(),
    response: { contacted: outbound.size, replied: replied.size },
    facets: {
      countries: [...new Set(rows.map((r) => r.country).filter(Boolean) as string[])].sort(),
      industries: [...new Set(rows.map((r) => r.industry).filter(Boolean) as string[])].sort(),
      categories: [...new Set(rows.map((r) => r.category))],
    },
  };
}

export type Analytics = ReturnType<typeof analytics>;
