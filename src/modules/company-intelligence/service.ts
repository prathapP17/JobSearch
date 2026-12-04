import "server-only";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, companyCareerPage, contact, job, jobMatch } from "@/database/schema";
import { getActiveSearchProfile, getJobPreference } from "@/modules/preferences/service";
import { normalizeCompany } from "@/modules/job-discovery/text";
import { getJson } from "@/services/http";
import type { WikidataCandidate } from "@/services/wikidata";
import { classifyOpportunity, type CompanyOpportunity, type CompanySignals } from "./opportunities";

const ACTIVE = ["active_verified", "active_not_verified"];
const GOOD = ["Excellent Match", "Strong Match", "Potential Match"];

function signalsFor(ids?: string[]) {
  const db = getDb();
  const companies = db.select().from(company).where(ids ? inArray(company.id, ids.length ? ids : ["-"]) : undefined).orderBy(asc(company.name)).all();
  const jobs = db.select({ companyId: job.companyId, cls: jobMatch.classification }).from(job)
    .leftJoin(jobMatch, and(eq(jobMatch.jobId, job.id), isNull(jobMatch.resumeId)))
    .where(inArray(job.verificationStatus, ACTIVE)).all();
  const boards = db.select({ companyId: companyCareerPage.companyId, n: companyCareerPage.jobCount, status: companyCareerPage.status }).from(companyCareerPage).all();
  const contacts = db.select({ companyId: contact.companyId, kind: contact.kind, email: contact.email, phone: contact.phone, form: contact.contactFormUrl, linkedin: contact.linkedinUrl, status: contact.verificationStatus }).from(contact).all();
  return companies.map((c) => {
    const js = jobs.filter((j) => j.companyId === c.id);
    const signals: CompanySignals = {
      name: c.name, companyType: c.companyType, industry: c.industry, countries: c.countries ?? [], programmes: c.programmes ?? [],
      isShortlisted: c.isShortlisted, isOutreachTarget: c.isOutreachTarget,
      activeJobs: js.length, goodJobs: js.filter((j) => j.cls && GOOD.includes(j.cls)).length,
      boardOpenPostings: boards.filter((b) => b.companyId === c.id && b.status === "ok").reduce((a, b) => a + (b.n ?? 0), 0),
      careersUrl: c.jobSearchUrl ?? c.careersUrl,
      priority: c.priority,
      contactChannels: contacts.filter((x) => x.companyId === c.id).map((x) => ({ kind: x.kind, value: x.email ?? x.form ?? x.phone ?? x.linkedin ?? "", status: x.status })),
    };
    return { company: c, signals };
  });
}

export type CompanyListItem = ReturnType<typeof listCompanies>[number];

export function listCompanies(f: { q?: string; type?: string; opportunity?: string; shortlisted?: boolean; method?: string; enabled?: "1" | "0"; includeDisabled?: boolean } = {}) {
  const criteria = getActiveSearchProfile().criteria;
  const homeCountries = getJobPreference().data.workAuthorisation.currentCountries;
  return signalsFor()
    .map(({ company: c, signals }) => ({ ...c, signals, opportunity: classifyOpportunity(signals, { criteria, homeCountries }) }))
    .filter((c) => !f.q || c.name.toLowerCase().includes(f.q.toLowerCase()))
    .filter((c) => !f.type || c.companyType === f.type)
    .filter((c) => !f.shortlisted || c.isShortlisted)
    .filter((c) => !f.opportunity || c.opportunity.type === f.opportunity)
    .filter((c) => !f.method || c.integrationMethod === f.method || (f.method === "none" && !c.integrationMethod))
    .filter((c) => (f.enabled ? c.isEnabled === (f.enabled === "1") : f.includeDisabled || c.isEnabled))
    .sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name));
}

export function getCompanyDetail(id: string): (CompanyListItem & { opportunity: CompanyOpportunity }) | null {
  const criteria = getActiveSearchProfile().criteria;
  const homeCountries = getJobPreference().data.workAuthorisation.currentCountries;
  const row = signalsFor([id])[0];
  if (!row) return null;
  return { ...row.company, signals: row.signals, opportunity: classifyOpportunity(row.signals, { criteria, homeCountries }) };
}

export function companyJobs(companyId: string) {
  return getDb().select({
    id: job.id, title: job.title, location: job.location, verificationStatus: job.verificationStatus, eligibilityStatus: job.eligibilityStatus,
    postedAt: job.postedAt, score: jobMatch.score, cls: jobMatch.classification,
  }).from(job).leftJoin(jobMatch, and(eq(jobMatch.jobId, job.id), isNull(jobMatch.resumeId)))
    .where(eq(job.companyId, companyId)).orderBy(sql`${jobMatch.score} is null`, sql`${jobMatch.score} desc`).all();
}

export function companyBoards(companyId: string) {
  return getDb().select().from(companyCareerPage).where(eq(companyCareerPage.companyId, companyId)).all();
}

export function setCompanyFlag(id: string, flag: "isShortlisted" | "isOutreachTarget" | "isEnabled", value: boolean) {
  getDb().update(company).set({ [flag]: value }).where(eq(company.id, id)).run();
}

export function setCompanyPriority(id: string, priority: number) {
  if (![0, 1, 2].includes(priority)) throw new Error("Priority must be 0, 1 or 2.");
  getDb().update(company).set({ priority }).where(eq(company.id, id)).run();
}

function cleanUrl(v: string | undefined | null): string | null {
  const s = v?.trim();
  if (!s) return null;
  const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Use a web address.");
  return u.toString().replace(/\/$/, "");
}

export function addCompany(input: { name: string; website?: string; industry?: string; wikidataId?: string }) {
  const name = input.name.trim().slice(0, 160);
  if (!name) throw new Error("Company name is required.");
  const db = getDb();
  const normalizedName = normalizeCompany(name) || name.toLowerCase();
  const existing = db.select({ id: company.id }).from(company).where(eq(company.normalizedName, normalizedName)).get();
  if (existing) return { id: existing.id, existed: true };
  const website = cleanUrl(input.website);
  const row = db.insert(company).values({
    name, normalizedName, website, industry: input.industry?.trim() || null, wikidataId: input.wikidataId && /^Q\d+$/.test(input.wikidataId) ? input.wikidataId : null,
    provenance: website ? { website: input.wikidataId ? `https://www.wikidata.org/wiki/${input.wikidataId}` : "Entered by you" } : {},
  }).returning({ id: company.id }).get();
  return { id: row.id, existed: false };
}

export function updateCompanyBasics(id: string, input: { website?: string; careersUrl?: string; jobSearchUrl?: string; linkedinUrl?: string; notes?: string }) {
  const db = getDb();
  const c = db.select().from(company).where(eq(company.id, id)).get();
  if (!c) throw new Error("Company not found");
  const prov = { ...(c.provenance ?? {}) };
  const patch: Partial<typeof company.$inferInsert> = { notes: input.notes?.slice(0, 4000) ?? c.notes };
  for (const key of ["website", "careersUrl", "jobSearchUrl", "linkedinUrl"] as const) {
    if (input[key] === undefined) continue;
    const v = cleanUrl(input[key]);
    if (v !== c[key]) { patch[key] = v; prov[key] = v ? "Entered by you" : ""; }
  }
  if (patch.website && patch.website !== c.website) patch.wikidataId = null; // re-match on next research
  db.update(company).set({ ...patch, provenance: prov }).where(eq(company.id, id)).run();
}

export function deleteCompany(id: string) {
  const db = getDb();
  const jobs = db.select({ n: sql<number>`count(*)` }).from(job).where(eq(job.companyId, id)).get()!.n;
  if (jobs) throw new Error("This employer has jobs in your list, so it cannot be removed.");
  db.delete(company).where(eq(company.id, id)).run();
}

/** Name search on Wikidata (one request). Results must be confirmed by you — names are ambiguous. */
export async function searchWikidataByName(name: string): Promise<WikidataCandidate[]> {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&type=item&limit=7&search=${encodeURIComponent(name.slice(0, 100))}`;
  const r = await getJson<{ search: { id: string; label: string; description?: string }[] }>(url, { retries: 0, timeoutMs: 20_000 });
  return r.search.map((x) => ({ qid: x.id, label: x.label, description: x.description ?? null }));
}
