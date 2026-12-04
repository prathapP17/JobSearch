import "server-only";
import { getJson, checkRobots, httpGet, HttpError } from "@/services/http";
import { getJobPreference } from "@/modules/preferences/service";
import { htmlToText, toIsoDate, decodeEntities } from "./text";
import { storeJobs } from "./store";
import type { NormalizedJob } from "./types";
import { baseJob, finishJob } from "@/connectors/shared";
import { logError } from "@/lib/log";
import { fetchAshby, fetchLever, enrichSmartRecruiters } from "@/connectors/ats";

/**
 * Sites whose terms prohibit automated access. Their pages are never fetched —
 * the user pastes the description instead.
 */
const NO_FETCH_HOSTS = /(^|\.)(linkedin\.com|indeed\.[a-z.]+|glassdoor\.[a-z.]+|naukri\.com|seek\.com\.au|seek\.co\.nz|monster\.[a-z.]+|ziprecruiter\.com|foundit\.in|instahyre\.com|wellfound\.com)$/i;

export type ImportOutcome =
  | { ok: true; jobId: string; created: boolean; method: string }
  | { ok: false; needsPaste: true; reason: string; prefill?: Partial<PastedJob> }
  | { ok: false; needsPaste?: false; reason: string };

export interface PastedJob {
  title: string;
  companyName: string;
  location: string;
  url: string;
  description: string;
  postedAt: string;
  employmentType: string;
  salaryText: string;
}

/** Recognise employer ATS job URLs so the official API can be used instead of the HTML page. */
export function detectAtsJobUrl(url: URL): { provider: string; token: string; id: string } | null {
  const parts = url.pathname.split("/").filter(Boolean);
  const host = url.hostname.toLowerCase();
  if (/(^|\.)greenhouse\.io$/.test(host)) {
    const i = parts.indexOf("jobs");
    if (i >= 1 && parts[i + 1]) return { provider: "greenhouse", token: parts[i - 1], id: parts[i + 1] };
    const gh = url.searchParams.get("gh_jid");
    if (gh && parts[0]) return { provider: "greenhouse", token: parts[0], id: gh };
  }
  if (host === "jobs.lever.co" && parts.length >= 2) return { provider: "lever", token: parts[0], id: parts[1] };
  if (host === "jobs.ashbyhq.com" && parts.length >= 2) return { provider: "ashby", token: parts[0], id: parts[1] };
  if (host === "jobs.smartrecruiters.com" && parts.length >= 2) return { provider: "smartrecruiters", token: parts[0], id: parts[1].split("-")[0] };
  return null;
}

/** Recognise an employer's ATS board from a careers URL (used to register boards). */
export function detectAtsBoard(input: string): { provider: string; token: string } | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const first = url.pathname.split("/").filter(Boolean)[0];
  if (/(^|\.)greenhouse\.io$/.test(host)) {
    const t = url.searchParams.get("for") ?? first;
    if (t && t !== "embed") return { provider: "greenhouse", token: t };
  }
  if (host === "jobs.lever.co" && first) return { provider: "lever", token: first };
  if (host === "jobs.ashbyhq.com" && first) return { provider: "ashby", token: first };
  if ((host === "jobs.smartrecruiters.com" || host === "careers.smartrecruiters.com") && first) return { provider: "smartrecruiters", token: first };
  return null;
}

/* ---------------- schema.org JobPosting (JSON-LD) ---------------- */

type Ld = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : Array.isArray(v) && typeof v[0] === "string" ? v[0] : null);

export function findJobPosting(html: string): Ld | null {
  const blocks = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) ?? [];
  for (const b of blocks) {
    const body = b.replace(/^<script[^>]*>/i, "").replace(/<\/script>$/i, "").trim();
    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch {
      continue;
    }
    const stack: unknown[] = [data];
    while (stack.length) {
      const x = stack.pop();
      if (Array.isArray(x)) stack.push(...x);
      else if (x && typeof x === "object") {
        const o = x as Ld;
        const t = o["@type"];
        if (t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"))) return o;
        if (o["@graph"]) stack.push(o["@graph"]);
      }
    }
  }
  return null;
}

export function jobFromJsonLd(ld: Ld, pageUrl: string): NormalizedJob | null {
  const title = str(ld.title);
  const org = (ld.hiringOrganization ?? {}) as Ld;
  const companyName = str(org.name);
  if (!title || !companyName) return null;
  const locs = (Array.isArray(ld.jobLocation) ? ld.jobLocation : ld.jobLocation ? [ld.jobLocation] : []) as Ld[];
  const location = locs.map((l) => {
    const a = (l.address ?? {}) as Ld;
    return [str(a.addressLocality), str(a.addressRegion), str(a.addressCountry) ?? str((a.addressCountry as Ld | undefined)?.name)].filter(Boolean).join(", ");
  }).filter(Boolean).join("; ");
  const remote = ld.jobLocationType === "TELECOMMUTE";
  const reqs = (Array.isArray(ld.applicantLocationRequirements) ? ld.applicantLocationRequirements : ld.applicantLocationRequirements ? [ld.applicantLocationRequirements] : []) as Ld[];
  const salary = (ld.baseSalary ?? null) as Ld | null;
  const sv = (salary?.value ?? {}) as Ld;
  const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() && !Number.isNaN(Number(v)) ? Number(v) : null);
  return finishJob(baseJob({
    externalId: str(ld.identifier) ?? str((ld.identifier as Ld | undefined)?.value) ?? pageUrl,
    sourceUrl: pageUrl,
    applicationUrl: str(ld.url) ?? pageUrl,
    title: decodeEntities(title),
    companyName: decodeEntities(companyName),
    companyWebsite: str(org.sameAs) ?? str(org.url),
    location: location || (remote ? "Remote" : null),
    isRemote: remote || undefined,
    remoteRestrictions: reqs.map((r) => str(r.name)).filter((x): x is string => !!x).length ? reqs.map((r) => str(r.name)!).filter(Boolean) : null,
    description: htmlToText(str(ld.description)),
    employmentType: str(ld.employmentType),
    salaryMin: num(sv.minValue) ?? num(sv.value),
    salaryMax: num(sv.maxValue),
    salaryCurrency: str(salary?.currency),
    salaryPeriod: str(sv.unitText)?.toLowerCase() ?? null,
    postedAt: toIsoDate(ld.datePosted),
    postedAtField: ld.datePosted ? "Page JobPosting datePosted" : null,
    deadline: toIsoDate(ld.validThrough),
  }));
}

/* ---------------- import flows ---------------- */

function save(job: NormalizedJob, unitKey: string): { jobId: string; created: boolean } {
  const r = storeJobs({ sourceKey: "manual-import", unitKey, sessionId: null, jobs: [job], authorisedCountries: getJobPreference().data.workAuthorisation.currentCountries });
  return { jobId: r.jobIds[0], created: r.inserted > 0 };
}

export async function importFromUrl(input: string): Promise<ImportOutcome> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return { ok: false, reason: "Enter a full web address starting with https://" };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, reason: "Only web addresses are supported." };
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|\[?::1)/.test(url.hostname)) return { ok: false, reason: "Local or private network addresses cannot be imported." };

  if (NO_FETCH_HOSTS.test(url.hostname)) {
    return {
      ok: false, needsPaste: true,
      reason: `${url.hostname} does not permit automated access, so this app will not fetch it. Copy the job details from the page and paste them below.`,
      prefill: { url: url.toString() },
    };
  }

  const signal = AbortSignal.timeout(45_000);
  const ats = detectAtsJobUrl(url);
  if (ats) {
    try {
      const board = { id: "manual", token: ats.token, companyName: ats.token, companyId: "manual" };
      let job: NormalizedJob | undefined;
      if (ats.provider === "greenhouse") {
        const g = await getJson<{ id: number; title: string; absolute_url: string; location?: { name?: string }; first_published?: string; content?: string; company_name?: string; departments?: { name: string }[] }>(
          `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(ats.token)}/jobs/${encodeURIComponent(ats.id)}`, { signal });
        job = finishJob(baseJob({
          externalId: String(g.id), sourceUrl: g.absolute_url, applicationUrl: g.absolute_url, title: g.title,
          companyName: g.company_name || ats.token, location: g.location?.name ?? null, description: htmlToText(g.content),
          department: g.departments?.[0]?.name ?? null, postedAt: toIsoDate(g.first_published),
          postedAtField: g.first_published ? "Greenhouse first_published" : null, fromEmployerSystem: true,
        }));
      } else if (ats.provider === "lever") {
        job = (await fetchLever(board, signal)).find((j) => j.externalId === ats.id);
      } else if (ats.provider === "ashby") {
        job = (await fetchAshby(board, signal)).find((j) => j.externalId === ats.id);
      } else if (ats.provider === "smartrecruiters") {
        const base = baseJob({ externalId: ats.id, sourceUrl: url.toString(), title: "", companyName: ats.token, fromEmployerSystem: true });
        const d = await getJson<{ name?: string; company?: { name?: string }; location?: { city?: string; country?: string; fullLocation?: string }; releasedDate?: string }>(
          `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(ats.token)}/postings/${encodeURIComponent(ats.id)}`, { signal });
        job = finishJob(await enrichSmartRecruiters(baseJob({
          ...base, title: d.name ?? "", companyName: d.company?.name ?? ats.token,
          location: d.location?.fullLocation ?? [d.location?.city, d.location?.country?.toUpperCase()].filter(Boolean).join(", "),
          postedAt: toIsoDate(d.releasedDate), postedAtField: d.releasedDate ? "SmartRecruiters releasedDate" : null,
        }), ats.token, signal));
      }
      if (job && job.title) {
        const r = save(job, `${ats.provider}:${ats.token.toLowerCase()}`);
        return { ok: true, ...r, method: `Employer's ${ats.provider} job API` };
      }
      return { ok: false, needsPaste: true, reason: "That posting was not found on the employer's job board — it may have closed. Paste the details if you still have them.", prefill: { url: url.toString() } };
    } catch (e) {
      const notFound = e instanceof HttpError && e.status === 404;
      return { ok: false, needsPaste: true, reason: notFound ? "The employer's job board no longer lists this posting (404). It may have closed." : `Could not read the employer's job API: ${(e as Error).message}`, prefill: { url: url.toString() } };
    }
  }

  if (!(await checkRobots(url.toString(), signal))) {
    return { ok: false, needsPaste: true, reason: `${url.hostname}'s robots.txt does not allow automated access to this page. Paste the details instead.`, prefill: { url: url.toString() } };
  }
  try {
    const r = await httpGet(url.toString(), { signal, retries: 0, maxBytes: 5 * 1024 * 1024 });
    if (r.status >= 400) {
      return { ok: false, needsPaste: true, reason: `The page returned HTTP ${r.status}${r.status === 403 ? " (access blocked)" : ""}. Paste the details instead.`, prefill: { url: url.toString() } };
    }
    const ld = findJobPosting(r.text);
    const job = ld ? jobFromJsonLd(ld, r.url) : null;
    if (job) {
      const saved = save(job, `page:${new URL(r.url).hostname}`);
      return { ok: true, ...saved, method: "Structured job data published on the page (schema.org JobPosting)" };
    }
    const pageTitle = decodeEntities(r.text.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? "");
    return {
      ok: false, needsPaste: true,
      reason: "The page does not publish structured job data, so details cannot be read reliably. Paste them below — nothing will be guessed.",
      prefill: { url: r.url, title: pageTitle.slice(0, 150) },
    };
  } catch (e) {
    logError("import.url", e, { host: url.hostname });
    return { ok: false, needsPaste: true, reason: `Could not load the page: ${(e as Error).message}. Paste the details instead.`, prefill: { url: url.toString() } };
  }
}

export function importFromPaste(p: PastedJob): ImportOutcome {
  const title = p.title.trim();
  const companyName = p.companyName.trim();
  if (!title || !companyName) return { ok: false, reason: "Job title and employer are required." };
  let url: string | null = null;
  if (p.url.trim()) {
    try {
      const u = new URL(p.url.trim());
      if (u.protocol === "https:" || u.protocol === "http:") url = u.toString();
    } catch {
      return { ok: false, reason: "The job link is not a valid web address." };
    }
  }
  const job = finishJob(baseJob({
    externalId: url ?? `pasted:${title}|${companyName}|${p.location}`.toLowerCase().slice(0, 300),
    sourceUrl: url ?? "about:pasted",
    applicationUrl: url,
    title: title.slice(0, 300),
    companyName: companyName.slice(0, 200),
    location: p.location.trim() || null,
    description: p.description.trim().slice(0, 100_000) || null,
    employmentType: p.employmentType || null,
    salaryText: p.salaryText.trim() || null,
    postedAt: toIsoDate(p.postedAt),
    postedAtField: p.postedAt ? "Entered by you" : null,
  }));
  const r = save(job, "manual:pasted");
  return { ok: true, ...r, method: "Pasted by you" };
}
