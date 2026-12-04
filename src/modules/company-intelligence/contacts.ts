import "server-only";
import { promises as dns } from "node:dns";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, contact, contactVerification } from "@/database/schema";
import { checkRobots, httpGet } from "@/services/http";
import { registrableDomain } from "./site-parse";

const EMAIL = /^[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/i;
const PERSONAL = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|proton|protonmail|gmx|yandex|rediffmail)\./i;

export function listContacts(companyId?: string) {
  const db = getDb();
  const rows = db.select({ c: contact, companyName: company.name, website: company.website }).from(contact)
    .leftJoin(company, eq(company.id, contact.companyId))
    .where(companyId ? eq(contact.companyId, companyId) : undefined).orderBy(desc(contact.updatedAt)).all();
  return rows.map((r) => ({ ...r.c, companyName: r.companyName, companyWebsite: r.website }));
}

export function contactHistory(contactId: string) {
  return getDb().select().from(contactVerification).where(eq(contactVerification.contactId, contactId)).orderBy(desc(contactVerification.checkedAt)).all();
}

export interface NewContact {
  companyId: string;
  name: string;
  position: string;
  email: string;
  linkedinUrl: string;
  sourceUrl: string;
  notes: string;
}

/**
 * Adds a contact you found yourself. Status is set only from evidence:
 * - a public LinkedIn profile URL → "Public LinkedIn profile"
 * - anything else → "Contact available but not independently verified" (use “Verify on page” to upgrade)
 * Private webmail addresses are refused (spec §9: no private contact details).
 */
export function addContact(input: NewContact) {
  const db = getDb();
  const co = db.select().from(company).where(eq(company.id, input.companyId)).get();
  if (!co) throw new Error("Company not found");
  const email = input.email.trim().toLowerCase() || null;
  if (email && !EMAIL.test(email)) throw new Error("That email address is not valid.");
  if (email && PERSONAL.test(email)) throw new Error("Personal webmail addresses are not stored — use the person's professional address or their public LinkedIn profile.");
  let linkedin: string | null = null;
  if (input.linkedinUrl.trim()) {
    const u = new URL(input.linkedinUrl.trim());
    if (!/(^|\.)linkedin\.com$/i.test(u.hostname) || !/^\/in\/[^/]+/.test(u.pathname)) throw new Error("LinkedIn link must be a public profile (linkedin.com/in/…).");
    linkedin = `https://www.linkedin.com${u.pathname.replace(/\/$/, "")}`;
  }
  let source: string | null = null;
  if (input.sourceUrl.trim()) {
    const u = new URL(input.sourceUrl.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Source must be a web address.");
    source = u.toString();
  }
  if (!email && !linkedin) throw new Error("Add a professional email or a public LinkedIn profile.");
  if (!input.name.trim() && !email) throw new Error("Add the person's name.");
  const status = linkedin && !email ? "public_linkedin" : "unverified";
  const row = db.insert(contact).values({
    companyId: input.companyId, kind: email ? (/^(careers?|jobs?|recruit|talent|hr)/i.test(email) ? "recruitment_email" : "person") : "linkedin",
    name: input.name.trim().slice(0, 120) || null, position: input.position.trim().slice(0, 160) || null, email, linkedinUrl: linkedin,
    sourceUrl: source ?? linkedin, verificationStatus: status, dateChecked: new Date().toISOString(), notes: input.notes.trim().slice(0, 1000) || null,
  }).returning().get();
  db.insert(contactVerification).values({ contactId: row.id, method: "user_entered", result: status, evidenceUrl: source ?? linkedin, notes: "Added by you" }).run();
  return row;
}

/** Checks that the email's domain publishes mail servers. Not proof that the mailbox exists. */
export async function checkEmailDomain(contactId: string) {
  const db = getDb();
  const c = db.select().from(contact).where(eq(contact.id, contactId)).get();
  if (!c?.email) throw new Error("This contact has no email address.");
  const domain = c.email.split("@")[1];
  let result: string;
  try {
    const mx = await Promise.race([dns.resolveMx(domain), new Promise<never>((_, r) => setTimeout(() => r(new Error("timeout")), 8000))]);
    result = mx.length ? `Domain accepts email (${mx.length} mail server${mx.length > 1 ? "s" : ""}). This does not confirm the mailbox exists.` : "Domain has no mail servers.";
  } catch (e) {
    result = (e as NodeJS.ErrnoException).code === "ENOTFOUND" || (e as NodeJS.ErrnoException).code === "ENODATA" ? "Domain has no mail servers — the address will not work." : `Could not check: ${(e as Error).message}`;
  }
  db.insert(contactVerification).values({ contactId, method: "mx_lookup", result: c.verificationStatus, notes: result }).run();
  db.update(contact).set({ dateChecked: new Date().toISOString() }).where(eq(contact.id, contactId)).run();
  return result;
}

/**
 * Loads the contact's source page and checks the email address actually appears there.
 * Upgrades to "Verified on official company website" only when the page is on the company's own domain.
 */
export async function verifyOnPage(contactId: string) {
  const db = getDb();
  const c = db.select().from(contact).where(eq(contact.id, contactId)).get();
  if (!c?.email || !c.sourceUrl?.startsWith("http")) throw new Error("Needs an email and a source page to check.");
  if (/linkedin\.com|indeed\.|glassdoor\./i.test(c.sourceUrl)) throw new Error("That site does not allow automated access; it cannot be checked.");
  const co = c.companyId ? db.select().from(company).where(eq(company.id, c.companyId)).get() : undefined;
  const signal = AbortSignal.timeout(30_000);
  if (!(await checkRobots(c.sourceUrl, signal))) throw new Error("The source site's robots.txt does not allow automated access.");
  const r = await httpGet(c.sourceUrl, { signal, retries: 0, maxBytes: 4 * 1024 * 1024 });
  const found = r.status < 400 && r.text.toLowerCase().replace(/&#64;|\[at\]/g, "@").includes(c.email);
  const official = !!co?.website && registrableDomain(new URL(r.url).hostname) === registrableDomain(new URL(co.website).hostname);
  const status = !found ? c.verificationStatus : official ? "verified_official_site" : "public_professional";
  const note = !found ? `Address not found on the page (HTTP ${r.status}).` : official ? "Address appears on the company's own website." : "Address appears on a public page (not the company's own site).";
  db.update(contact).set({ verificationStatus: status, dateChecked: new Date().toISOString() }).where(eq(contact.id, contactId)).run();
  db.insert(contactVerification).values({ contactId, method: official ? "official_site" : "public_listing", result: status, evidenceUrl: c.sourceUrl, notes: note }).run();
  return { status, note };
}

export function deleteContact(contactId: string) {
  getDb().delete(contact).where(eq(contact.id, contactId)).run();
}

/** Link-outs for finding recruiters yourself on LinkedIn (never fetched or read by this app). */
export function linkedinSearchLinks(companyName: string, linkedinUrl?: string | null) {
  const q = (s: string) => `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(s)}`;
  const links = [
    { label: "Talent acquisition", url: q(`${companyName} talent acquisition`) },
    { label: "Recruiters", url: q(`${companyName} recruiter`) },
    { label: "Campus / university recruiters", url: q(`${companyName} campus recruiter`) },
    { label: "Graduate recruitment", url: q(`${companyName} graduate recruitment`) },
    { label: "Consulting recruiters", url: q(`${companyName} consulting recruiter`) },
    { label: "HR business partners", url: q(`${companyName} HR business partner`) },
    { label: "Heads of transformation", url: q(`${companyName} head of transformation`) },
    { label: "Heads of strategy", url: q(`${companyName} head of strategy`) },
  ];
  if (linkedinUrl && /^https:\/\/([a-z]+\.)?linkedin\.com\/company\/[^/]+/i.test(linkedinUrl)) {
    links.push({ label: "Company people page", url: `${linkedinUrl.replace(/\/+$/, "")}/people/` });
  }
  return links;
}
