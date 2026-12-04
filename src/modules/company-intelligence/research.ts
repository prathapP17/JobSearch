import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, contact, contactVerification, job, jobSourceRecord } from "@/database/schema";
import { checkRobots, httpGet } from "@/services/http";
import { findByWebsite, getFacts, wikidataUrl, type WikidataCandidate, type WikidataFacts } from "@/services/wikidata";
import { parsePage, registrableDomain, extractEmails, type PageFindings } from "./site-parse";
import { inferCompanyType } from "./classify";

const MAX_EXTRA_PAGES = 5;

export interface ResearchResult {
  ok: boolean;
  message: string;
  wikidata: { status: "matched" | "ambiguous" | "not_found" | "skipped" | "error"; candidates?: WikidataCandidate[]; qid?: string; note?: string };
  pages: { url: string; outcome: string }[];
  contactsFound: number;
}

function upsertContact(companyId: string, c: {
  kind: string; email?: string | null; phone?: string | null; contactFormUrl?: string | null; name?: string | null; position?: string | null;
  sourceUrl: string; status: string; method: string; note: string; jobId?: string | null;
}) {
  const db = getDb();
  const now = new Date().toISOString();
  const all = db.select().from(contact).where(eq(contact.companyId, companyId)).all();
  const existing = all.find((x) => (c.email && x.email === c.email) || (c.phone && x.phone === c.phone) || (c.contactFormUrl && x.contactFormUrl === c.contactFormUrl));
  let id: string;
  if (existing) {
    id = existing.id;
    // Never downgrade a stronger status; refresh the evidence date.
    const rank = ["none_found", "unverified", "public_linkedin", "official_contact_form", "public_professional", "verified_official_site"];
    const status = rank.indexOf(c.status) > rank.indexOf(existing.verificationStatus) ? c.status : existing.verificationStatus;
    db.update(contact).set({ verificationStatus: status, dateChecked: now, sourceUrl: status === c.status ? c.sourceUrl : existing.sourceUrl }).where(eq(contact.id, id)).run();
  } else {
    id = db.insert(contact).values({
      companyId, jobId: c.jobId ?? null, kind: c.kind, email: c.email ?? null, phone: c.phone ?? null, contactFormUrl: c.contactFormUrl ?? null,
      name: c.name ?? null, position: c.position ?? null, sourceUrl: c.sourceUrl, verificationStatus: c.status, dateChecked: now,
    }).returning({ id: contact.id }).get().id;
  }
  db.insert(contactVerification).values({ contactId: id, method: c.method, result: c.status, evidenceUrl: c.sourceUrl, notes: c.note.slice(0, 500) }).run();
  return !existing;
}

async function fetchPage(url: string, domain: string, log: { url: string; outcome: string }[], signal: AbortSignal): Promise<PageFindings | null> {
  try {
    if (!(await checkRobots(url, signal))) { log.push({ url, outcome: "Skipped — robots.txt disallows automated access" }); return null; }
    const r = await httpGet(url, { signal, retries: 0, timeoutMs: 20_000, maxBytes: 4 * 1024 * 1024 });
    if (r.status >= 400) { log.push({ url, outcome: `HTTP ${r.status}${r.status === 403 ? " (blocked)" : ""}` }); return null; }
    if (!/html/i.test(r.contentType)) { log.push({ url, outcome: "Not a web page" }); return null; }
    // Named people are only accepted from careers/contact pages (see extractEmails).
    const f = parsePage(r.text, r.url, domain, { allowPersons: /career|job|recruit|contact|join|team/i.test(new URL(r.url).pathname) });
    log.push({ url: r.url, outcome: `Read (${f.emails.length} email${f.emails.length === 1 ? "" : "s"}, ${f.phones.length} phone${f.phones.length === 1 ? "" : "s"}${f.hasContactForm ? ", contact form" : ""})` });
    return f;
  } catch (e) {
    log.push({ url, outcome: `Failed: ${(e as Error).message}` });
    return null;
  }
}

function applyWikidata(companyId: string, f: WikidataFacts, provenance: Record<string, string>) {
  const db = getDb();
  const c = db.select().from(company).where(eq(company.id, companyId)).get()!;
  const src = wikidataUrl(f.qid);
  const patch: Partial<typeof company.$inferInsert> = { wikidataId: f.qid };
  if (!c.website && f.website) { patch.website = f.website; provenance.website = src; }
  if (f.headquarters) { patch.headquarters = f.headquarters; provenance.headquarters = src; }
  if (f.countries.length) { patch.countries = [...new Set([...(c.countries ?? []), ...f.countries])]; provenance.countries = src; }
  if (!c.industry && f.industries.length) { patch.industry = f.industries[0]; provenance.industry = src; }
  if (f.employees) { patch.sizeText = `About ${f.employees.toLocaleString("en-GB")} employees`; provenance.sizeText = src; }
  if (f.foundedYear) { patch.foundedYear = f.foundedYear; provenance.foundedYear = src; }
  if (!c.linkedinUrl && f.linkedinUrl) { patch.linkedinUrl = f.linkedinUrl; provenance.linkedinUrl = src; }
  if (!c.description && f.description) { patch.description = f.description; provenance.description = src; }
  db.update(company).set(patch).where(eq(company.id, companyId)).run();
  return f;
}

/**
 * Researches one company (user-initiated): Wikidata facts matched by official website,
 * then up to six pages of the company's own website (home, careers, graduate / MBA, contact) for careers/contact information.
 */
export async function researchCompany(companyId: string, opts: { qid?: string } = {}): Promise<ResearchResult> {
  const db = getDb();
  const c = db.select().from(company).where(eq(company.id, companyId)).get();
  if (!c) throw new Error("Company not found");
  const signal = AbortSignal.timeout(120_000);
  const provenance: Record<string, string> = { ...(c.provenance ?? {}) };
  const log: { url: string; outcome: string }[] = [];
  const result: ResearchResult = { ok: true, message: "", wikidata: { status: "skipped" }, pages: log, contactsFound: 0 };
  let facts: WikidataFacts | null = null;

  /* 1. Wikidata */
  try {
    const qid = opts.qid ?? c.wikidataId ?? undefined;
    if (qid) {
      facts = await getFacts(qid, signal);
      result.wikidata = facts ? { status: "matched", qid } : { status: "not_found", note: `${qid} not found` };
    } else if (c.website) {
      const candidates = await findByWebsite(c.website, signal);
      if (candidates.length === 1) {
        facts = await getFacts(candidates[0].qid, signal);
        result.wikidata = { status: "matched", qid: candidates[0].qid };
      } else if (candidates.length > 1) {
        result.wikidata = { status: "ambiguous", candidates, note: "Several Wikidata entries use this website. Choose the right one." };
      } else result.wikidata = { status: "not_found", note: "No Wikidata entry lists this website." };
    } else result.wikidata = { status: "skipped", note: "No official website recorded yet." };
    if (facts) applyWikidata(companyId, facts, provenance);
  } catch (e) {
    result.wikidata = { status: "error", note: (e as Error).message };
  }

  /* 2. Official website */
  const fresh = db.select().from(company).where(eq(company.id, companyId)).get()!;
  const now = new Date().toISOString();
  const patch: Partial<typeof company.$inferInsert> = {};
  const programmes = new Set<string>(fresh.programmes ?? []);
  if (fresh.website) {
    const home = new URL(fresh.website);
    const domain = registrableDomain(home.hostname);
    const homePage = await fetchPage(fresh.website, domain, log, signal);
    const pages: { url: string; f: PageFindings }[] = homePage ? [{ url: fresh.website, f: homePage }] : [];
    const queue = homePage ? [...homePage.links.careers.slice(0, 2), ...homePage.links.earlyCareers.slice(0, 1), ...homePage.links.contact.slice(0, 1), ...homePage.links.about.slice(0, 1)] : [];
    if (fresh.careersUrl && !queue.includes(fresh.careersUrl)) queue.unshift(fresh.careersUrl);
    const seen = new Set<string>();
    for (let i = 0; i < queue.length && seen.size < MAX_EXTRA_PAGES; i++) {
      const url = queue[i];
      if (seen.has(url) || url === fresh.website) continue;
      seen.add(url);
      const f = await fetchPage(url, domain, log, signal);
      if (!f) continue;
      pages.push({ url, f });
      // A careers page often links to its graduate / MBA page: read it next (within the same page budget).
      const next = f.links.earlyCareers.find((u) => !seen.has(u) && !queue.includes(u));
      if (next) queue.splice(i + 1, 0, next);
    }
    for (const { url, f } of pages) {
      if (!fresh.careersUrl && !patch.careersUrl && f.links.careers[0]) { patch.careersUrl = f.links.careers[0]; provenance.careersUrl = url; }
      if (!fresh.contactPageUrl && !patch.contactPageUrl && f.links.contact[0]) { patch.contactPageUrl = f.links.contact[0]; provenance.contactPageUrl = url; }
      if (!fresh.linkedinUrl && !patch.linkedinUrl && f.links.linkedin) { patch.linkedinUrl = f.links.linkedin; provenance.linkedinUrl = url; }
      if (!fresh.description && !patch.description && f.description && url === fresh.website) { patch.description = f.description; provenance.description = url; }
      if (!fresh.sizeText && !patch.sizeText && f.org?.employees) { patch.sizeText = `About ${f.org.employees.toLocaleString("en-GB")} employees`; provenance.sizeText = url; }
      if (!fresh.headquarters && !patch.headquarters && f.org?.address) { patch.headquarters = f.org.address; provenance.headquarters = url; }
      f.programmes.forEach((p) => programmes.add(p));
      if (f.programmes.length) provenance.programmes = url;
      for (const e of f.emails) {
        if (upsertContact(companyId, { kind: e.kind, email: e.email, sourceUrl: url, status: "verified_official_site", method: "official_site", note: `Published on the company's own website: “${e.context.slice(0, 200)}”` })) result.contactsFound++;
      }
      // Phones only from careers/contact pages, where they are likely to be relevant.
      if (url !== fresh.website || f.links.careers.length === 0) {
        for (const p of f.phones.slice(0, 2)) {
          if (/(career|recruit|hr|talent|job|contact)/i.test(url + " " + p.context)) {
            if (upsertContact(companyId, { kind: "phone", phone: p.phone, sourceUrl: url, status: "verified_official_site", method: "official_site", note: `Telephone link on the company's website: “${p.context.slice(0, 160)}”` })) result.contactsFound++;
          }
        }
      }
      if (f.hasContactForm && /contact|career|job/i.test(url)) {
        if (upsertContact(companyId, { kind: "contact_form", contactFormUrl: url, sourceUrl: url, status: "official_contact_form", method: "official_site", note: "Contact form on the company's website" })) result.contactsFound++;
      }
    }
    // Emails published inside the company's own job listings.
    const jobs = db.select({ id: job.id, description: job.description, url: jobSourceRecord.sourceUrl }).from(job)
      .innerJoin(jobSourceRecord, eq(jobSourceRecord.jobId, job.id)).where(eq(job.companyId, companyId)).all();
    for (const j of jobs) {
      if (!j.description || !j.url.startsWith("http")) continue;
      for (const e of extractEmails(j.description, domain, { allowPersons: true })) {
        if (upsertContact(companyId, { kind: e.kind, email: e.email, sourceUrl: j.url, status: "public_professional", method: "public_listing", note: `Listed in a job advertisement: “${e.context.slice(0, 200)}”`, jobId: j.id })) result.contactsFound++;
      }
    }
  } else {
    log.push({ url: "—", outcome: "No official website recorded, so no pages were read. Add the website to research contacts." });
  }

  /* 3. Facts from your own job data */
  const jobRows = db.select({ title: job.title, country: job.country, department: job.department }).from(job)
    .where(and(eq(job.companyId, companyId), inArray(job.verificationStatus, ["active_verified", "active_not_verified"]))).all();
  for (const j of jobRows) {
    const m = j.title.match(/\b(graduate|intern(ship)?|trainee|junior managers? program(me)?|apprentice\w*|early careers?)\b/i);
    if (m) programmes.add(`${m[0].toLowerCase()} (seen in a job listing)`);
  }
  const jobCountries = [...new Set(jobRows.map((j) => j.country).filter((x): x is string => !!x))];
  const countries = [...new Set([...(patch.countries ?? fresh.countries ?? []), ...jobCountries])];
  if (jobCountries.length && !provenance.countries) provenance.countries = "Locations of this employer's job listings";
  const typeGuess = inferCompanyType({ name: fresh.name, industry: fresh.industry, description: patch.description ?? fresh.description, wikidataTypes: facts?.instanceOf ?? [], wikidataIndustries: facts?.industries ?? [], employees: facts?.employees ?? null, foundedYear: facts?.foundedYear ?? fresh.foundedYear, countries: countries.length });

  db.update(company).set({
    ...patch,
    countries: countries.length ? countries : fresh.countries,
    programmes: [...programmes],
    companyType: typeGuess?.type ?? fresh.companyType,
    provenance: { ...provenance, ...(typeGuess ? { companyType: `Inferred from ${typeGuess.basis}` } : {}) },
    researchedAt: now,
    contactsCheckedAt: fresh.website ? now : fresh.contactsCheckedAt,
    researchLog: log,
  }).where(eq(company.id, companyId)).run();

  const readCount = log.filter((l) => l.outcome.startsWith("Read")).length;
  result.message = [
    result.wikidata.status === "matched" ? "Matched on Wikidata." : result.wikidata.note,
    fresh.website ? `Read ${readCount} page${readCount === 1 ? "" : "s"} of the official website.` : null,
    `${result.contactsFound} new contact channel${result.contactsFound === 1 ? "" : "s"} found.`,
  ].filter(Boolean).join(" ");
  return result;
}
