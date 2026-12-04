/**
 * Pure parsing of a company's own web pages. Only information the company itself
 * publishes is returned; nothing is inferred or pattern-generated (no guessed emails).
 */
import { decodeEntities } from "@/modules/job-discovery/text";

export type EmailKind = "recruitment_email" | "general_email" | "person";

export interface FoundEmail { email: string; kind: EmailKind; context: string }
export interface FoundPhone { phone: string; context: string }
export interface PageFindings {
  title: string | null;
  description: string | null;
  org: { name?: string; sameAs: string[]; emails: string[]; phones: string[]; employees?: number; foundingYear?: number; address?: string } | null;
  links: { careers: string[]; earlyCareers: string[]; contact: string[]; about: string[]; linkedin: string | null };
  emails: FoundEmail[];
  phones: FoundPhone[];
  hasContactForm: boolean;
  programmes: string[];
}

const FREE_MAIL = /@(gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|icloud|me|proton|protonmail|gmx|zoho|yandex|mail|rediffmail)\./i;
const RECRUIT = /^(careers?|jobs?|recruit\w*|talent\w*|hr|humanresources|people|hiring|join\w*|apply|campus|graduates?|resumes?|cv|vacanc\w*|internships?|employment)([._+-]|$)/i;
const GENERAL = /^(info|contact|hello|enquir\w*|inquir\w*|office|general|mail|admin)([._+-]|$)/i;
const IRRELEVANT = /^(privacy|dpo|gdpr|legal|press|media|pr|news|investor\w*|ir|security|abuse|noreply|no-reply|donotreply|postmaster|webmaster|billing|accounts?|invoices?|sales|support|help|customer\w*|service|orders?|returns|marketing|partners?|procurement|compliance|ethics|whistle\w*|unsubscribe)([._+-]|$)/i;

/** Two-part public suffixes where the registrable domain has three labels. */
const SECOND_LEVEL = /\.(co|com|org|net|ac|gov|edu)\.(uk|au|nz|in|sg|jp|za|br|my|hk)$/;

export function registrableDomain(host: string): string {
  const h = host.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  const parts = h.split(".");
  return parts.slice(SECOND_LEVEL.test(h) ? -3 : -2).join(".");
}

export function classifyEmail(email: string): EmailKind | null {
  const local = email.split("@")[0];
  if (IRRELEVANT.test(local)) return null;
  if (RECRUIT.test(local)) return "recruitment_email";
  if (GENERAL.test(local)) return "general_email";
  // A named mailbox (e.g. jane.doe@) published on the company's own site is a professional contact.
  if (/^[a-z]+([._-][a-z]+){0,2}$/i.test(local)) return "person";
  return null;
}

function textAround(html: string, index: number, span = 140): string {
  return decodeEntities(html.slice(Math.max(0, index - span), index + span).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

const EMAIL_RE = /[a-z0-9][a-z0-9._%+-]{0,63}@[a-z0-9.-]+\.[a-z]{2,24}/gi;

const PLACEHOLDER = /^(jane|john|j)[._-]?(doe|smith|diaz|rosen)|^(jenny\.rosen|example|test|demo|sample|yourname|your\.name|name|firstname|first\.last|firstname\.lastname|name\.surname|user|someone|me)$/i;
const RECRUITING_CONTEXT = /\b(recruit\w*|talent|careers?|hiring|human resources|\bhr\b|people team|job|vacanc\w*|apply|internship|graduate)/i;

/**
 * Emails on the page that belong to the company's own domain, with their purpose.
 * Named-person addresses are accepted only when `allowPersons` (careers/contact pages) and
 * they appear next to recruitment wording — product demos and examples use fictional names.
 */
export function extractEmails(html: string, companyDomain: string, opts: { allowPersons?: boolean } = {}): FoundEmail[] {
  const out = new Map<string, FoundEmail>();
  const decoded = html.replace(/&#64;|&commat;|\[at\]|\(at\)/gi, "@");
  for (const m of decoded.matchAll(EMAIL_RE)) {
    const email = m[0].toLowerCase().replace(/\.+$/, "");
    if (FREE_MAIL.test(email) || /\.(png|jpe?g|gif|svg|webp)$/i.test(email)) continue;
    const domain = email.split("@")[1];
    if (registrableDomain(domain) !== companyDomain) continue;
    const kind = classifyEmail(email);
    if (!kind || out.has(email)) continue;
    const context = textAround(decoded, m.index!);
    // For named people, judge only the immediate surroundings (same sentence), not the wider page.
    if (kind === "person" && (!opts.allowPersons || PLACEHOLDER.test(email.split("@")[0]) || !RECRUITING_CONTEXT.test(textAround(decoded, m.index!, 70)))) continue;
    out.set(email, { email, kind, context });
  }
  return [...out.values()];
}

/** Phone numbers published as tel: links (deliberately not free text, which is unreliable). */
export function extractPhones(html: string): FoundPhone[] {
  const out = new Map<string, FoundPhone>();
  for (const m of html.matchAll(/href=["']tel:([+\d][\d\s().-]{6,20})["']/gi)) {
    const phone = m[1].trim();
    if (phone.replace(/\D/g, "").length < 7) continue;
    if (!out.has(phone)) out.set(phone, { phone, context: textAround(html, m.index!) });
  }
  return [...out.values()];
}

function absolute(href: string, base: string): string | null {
  try {
    const u = new URL(decodeEntities(href), base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString().split("#")[0] : null;
  } catch {
    return null;
  }
}

const ATS_HOSTS = /(greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com|workable\.com|myworkdayjobs\.com|icims\.com|successfactors\.(com|eu)|oraclecloud\.com|taleo\.net|recruitee\.com|personio\.(de|com)|jobvite\.com|teamtailor\.com)$/i;

function findLinks(html: string, pageUrl: string, companyDomain: string) {
  const careers = new Set<string>();
  const early = new Set<string>();
  const contact = new Set<string>();
  const about = new Set<string>();
  let linkedin: string | null = null;
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = absolute(m[1], pageUrl);
    if (!href) continue;
    const text = decodeEntities(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim().toLowerCase();
    const host = new URL(href).hostname;
    const own = registrableDomain(host) === companyDomain;
    if (/linkedin\.com\/company\//i.test(href)) { linkedin ??= href.split("?")[0]; continue; }
    // Graduate, student, campus and MBA pages on the employer's own site (or its job system).
    if ((own || ATS_HOSTS.test(host)) && (/\b(graduates?|early careers?|students?|campus|universit(y|ies)|mba|internships?|entry[- ]level)\b/.test(text) || /\/(graduates?|early-careers?|students?|campus|university|mba|internships?|entry-level)(\/|$|-)/i.test(new URL(href).pathname))) { early.add(href); continue; }
    if (ATS_HOSTS.test(host) || (own && (/\b(careers?|jobs|join us|work with us|vacancies|join our team|opportunities)\b/.test(text) || /\/(careers?|jobs|join-us|work-with-us|vacancies)(\/|$)/i.test(new URL(href).pathname)))) careers.add(href);
    else if (own && (/\bcontact( us)?\b/.test(text) || /\/contact(-us)?(\/|$)/i.test(new URL(href).pathname))) contact.add(href);
    else if (own && (/^about( us)?$/.test(text) || /\/about(-us)?\/?$/i.test(new URL(href).pathname))) about.add(href);
  }
  return { careers: [...careers].slice(0, 5), earlyCareers: [...early].slice(0, 4), contact: [...contact].slice(0, 3), about: [...about].slice(0, 2), linkedin };
}

function organizationLd(html: string): PageFindings["org"] {
  const blocks = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) ?? [];
  for (const block of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(block.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, ""));
    } catch {
      continue;
    }
    const stack = [data];
    while (stack.length) {
      const x = stack.pop();
      if (Array.isArray(x)) { stack.push(...x); continue; }
      if (!x || typeof x !== "object") continue;
      const o = x as Record<string, unknown>;
      if (o["@graph"]) stack.push(o["@graph"]);
      const t = o["@type"];
      const types = Array.isArray(t) ? t : [t];
      if (!types.some((v) => typeof v === "string" && /^(Organization|Corporation|LocalBusiness|ProfessionalService)$/.test(v))) continue;
      const points = (Array.isArray(o.contactPoint) ? o.contactPoint : o.contactPoint ? [o.contactPoint] : []) as Record<string, unknown>[];
      const emails = [o.email, ...points.map((p) => p.email)].filter((v): v is string => typeof v === "string").map((e) => e.replace(/^mailto:/i, "").toLowerCase());
      const phones = [o.telephone, ...points.map((p) => p.telephone)].filter((v): v is string => typeof v === "string");
      const emp = o.numberOfEmployees as Record<string, unknown> | number | undefined;
      const employees = typeof emp === "number" ? emp : typeof emp?.value === "number" ? emp.value : undefined;
      const addr = o.address as Record<string, unknown> | undefined;
      return {
        name: typeof o.name === "string" ? o.name : undefined,
        sameAs: (Array.isArray(o.sameAs) ? o.sameAs : o.sameAs ? [o.sameAs] : []).filter((v): v is string => typeof v === "string"),
        emails, phones, employees,
        foundingYear: typeof o.foundingDate === "string" ? Number(o.foundingDate.slice(0, 4)) || undefined : undefined,
        address: addr && typeof addr === "object" ? [addr.addressLocality, addr.addressCountry].filter((v) => typeof v === "string").join(", ") || undefined : undefined,
      };
    }
  }
  return null;
}

const PROGRAMMES = /\b(graduate (programme|program|scheme)|(post-)?mba (programme|program|recruit\w*|associates?|internships?|hires?)|internships?|summer intern(ship)?s?|campus recruit\w*|early careers?|trainee (programme|program)|management trainee|leadership development (programme|program)|apprenticeships?)\b/gi;

export function parsePage(html: string, pageUrl: string, companyDomain: string, opts: { allowPersons?: boolean } = {}): PageFindings {
  const meta = (name: string) => html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]+content=["']([^"']*)["']`, "i"))?.[1]
    ?? html.match(new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${name}["']`, "i"))?.[1];
  const description = meta("description") ?? meta("og:description");
  const org = organizationLd(html);
  const links = findLinks(html, pageUrl, companyDomain);
  if (!links.linkedin && org?.sameAs) links.linkedin = org.sameAs.find((u) => /linkedin\.com\/company\//i.test(u)) ?? null;
  const emails = extractEmails(html, companyDomain, opts);
  for (const e of org?.emails ?? []) {
    if (registrableDomain(e.split("@")[1] ?? "") === companyDomain && !emails.some((x) => x.email === e)) {
      const kind = classifyEmail(e);
      if (kind && kind !== "person") emails.push({ email: e, kind, context: "Listed in the site's structured organisation data" });
    }
  }
  const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ");
  return {
    title: decodeEntities(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? "") || null,
    description: description ? decodeEntities(description).trim().slice(0, 600) : null,
    org,
    links,
    emails,
    phones: extractPhones(html),
    hasContactForm: /<form\b[\s\S]{0,4000}?(type=["']email["']|name=["'][^"']*e-?mail[^"']*["'])[\s\S]{0,4000}?<textarea/i.test(html),
    programmes: [...new Set([...text.matchAll(PROGRAMMES)].map((m) => m[0].toLowerCase()))].slice(0, 6),
  };
}
