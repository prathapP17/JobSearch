import "server-only";
import type { Connector, ConnectorUnitResult, NormalizedJob } from "@/modules/job-discovery/types";
import { htmlToText, toIsoDate } from "@/modules/job-discovery/text";
import { getJson, HttpError } from "@/services/http";
import { baseJob, boardsFor, finishJob, recordBoardCheck, type Board } from "./shared";

/* ---------------------------------- Greenhouse ---------------------------------- */

interface GhJob {
  id: number; title: string; absolute_url: string; location?: { name?: string }; first_published?: string;
  content?: string; departments?: { name: string }[]; company_name?: string; application_deadline?: string | null;
}

export async function fetchGreenhouse(board: Board, signal: AbortSignal): Promise<NormalizedJob[]> {
  const data = await getJson<{ jobs: GhJob[] }>(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.token)}/jobs?content=true`, { signal, timeoutMs: 40_000 });
  return data.jobs.map((g) => finishJob(baseJob({
    externalId: String(g.id),
    sourceUrl: g.absolute_url,
    applicationUrl: g.absolute_url,
    title: g.title,
    companyName: g.company_name || board.companyName,
    location: g.location?.name ?? null,
    description: htmlToText(g.content),
    department: g.departments?.[0]?.name ?? null,
    postedAt: toIsoDate(g.first_published),
    postedAtField: g.first_published ? "Greenhouse first_published" : null,
    deadline: toIsoDate(g.application_deadline),
    fromEmployerSystem: true,
  })));
}

/* ------------------------------------ Lever ------------------------------------- */

interface LeverJob {
  id: string; text: string; hostedUrl: string; applyUrl?: string; createdAt?: number; country?: string;
  workplaceType?: string; descriptionPlain?: string; additionalPlain?: string; lists?: { text: string; content: string }[];
  categories?: { commitment?: string; department?: string; location?: string; team?: string; allLocations?: string[] };
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
}

export async function fetchLever(board: Board, signal: AbortSignal): Promise<NormalizedJob[]> {
  const data = await getJson<LeverJob[]>(`https://api.lever.co/v0/postings/${encodeURIComponent(board.token)}?mode=json`, { signal, timeoutMs: 40_000 });
  return data.map((l) => {
    const lists = (l.lists ?? []).map((x) => `${x.text}\n${htmlToText(x.content) ?? ""}`).join("\n\n");
    const description = [l.descriptionPlain, lists, l.additionalPlain].filter(Boolean).join("\n\n").trim() || null;
    const job = baseJob({
      externalId: l.id,
      sourceUrl: l.hostedUrl,
      applicationUrl: l.applyUrl ?? l.hostedUrl,
      title: l.text,
      companyName: board.companyName,
      location: l.categories?.allLocations?.join("; ") || l.categories?.location || null,
      description,
      department: l.categories?.department ?? l.categories?.team ?? null,
      employmentType: l.categories?.commitment ?? null,
      workArrangement: l.workplaceType ?? null,
      isRemote: l.workplaceType === "remote" ? true : undefined,
      salaryMin: l.salaryRange?.min ?? null,
      salaryMax: l.salaryRange?.max ?? null,
      salaryCurrency: l.salaryRange?.currency ?? null,
      salaryPeriod: l.salaryRange?.interval ?? null,
      postedAt: toIsoDate(l.createdAt),
      postedAtField: l.createdAt ? "Lever createdAt (posting created)" : null,
      fromEmployerSystem: true,
    });
    if (!job.country && l.country && /^[A-Z]{2}$/.test(l.country)) job.country = l.country;
    return finishJob(job);
  });
}

/* ------------------------------------ Ashby ------------------------------------- */

interface AshbyJob {
  id: string; title: string; location?: string; secondaryLocations?: { location: string }[]; publishedAt?: string;
  isListed?: boolean; isRemote?: boolean; workplaceType?: string; employmentType?: string; jobUrl: string; applyUrl?: string;
  descriptionPlain?: string; department?: string;
  compensation?: { compensationTierSummary?: string | null; scrapeableCompensationSalarySummary?: string | null };
}

export async function fetchAshby(board: Board, signal: AbortSignal): Promise<NormalizedJob[]> {
  const data = await getJson<{ jobs: AshbyJob[] }>(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board.token)}?includeCompensation=true`, { signal, timeoutMs: 60_000 });
  return (data.jobs ?? []).filter((a) => a.isListed !== false).map((a) => finishJob(baseJob({
    externalId: a.id,
    sourceUrl: a.jobUrl,
    applicationUrl: a.applyUrl ?? a.jobUrl,
    title: a.title,
    companyName: board.companyName,
    location: [a.location, ...(a.secondaryLocations ?? []).map((s) => s.location)].filter(Boolean).join("; ") || null,
    isRemote: a.isRemote ?? undefined,
    workArrangement: a.workplaceType ?? null,
    employmentType: a.employmentType ?? null,
    description: a.descriptionPlain?.trim() || null,
    department: a.department ?? null,
    salaryText: a.compensation?.scrapeableCompensationSalarySummary || a.compensation?.compensationTierSummary || null,
    postedAt: toIsoDate(a.publishedAt),
    postedAtField: a.publishedAt ? "Ashby publishedAt" : null,
    fromEmployerSystem: true,
  })));
}

/* -------------------------------- SmartRecruiters -------------------------------- */

interface SrPosting {
  id: string; name: string; releasedDate?: string; company?: { name?: string };
  location?: { city?: string; country?: string; remote?: boolean; hybrid?: boolean; fullLocation?: string };
  typeOfEmployment?: { label?: string }; experienceLevel?: { label?: string }; department?: { label?: string };
}

const srUrl = (token: string, id: string) => `https://jobs.smartrecruiters.com/${encodeURIComponent(token)}/${id}`;

function fromSr(board: Board, p: SrPosting): NormalizedJob {
  const loc = [p.location?.city, p.location?.country?.toUpperCase()].filter(Boolean).join(", ");
  const job = baseJob({
    externalId: p.id,
    sourceUrl: srUrl(board.token, p.id),
    applicationUrl: srUrl(board.token, p.id),
    title: p.name,
    companyName: p.company?.name || board.companyName,
    location: p.location?.fullLocation || loc || null,
    isRemote: p.location?.remote ?? undefined,
    workArrangement: p.location?.remote ? "remote" : p.location?.hybrid ? "hybrid" : null,
    employmentType: p.typeOfEmployment?.label ?? null,
    seniority: p.experienceLevel?.label ?? null,
    department: p.department?.label ?? null,
    postedAt: toIsoDate(p.releasedDate),
    postedAtField: p.releasedDate ? "SmartRecruiters releasedDate" : null,
    fromEmployerSystem: true,
  });
  const cc = p.location?.country?.toUpperCase();
  if (cc && /^[A-Z]{2}$/.test(cc)) job.country = cc;
  return finishJob(job);
}

const SR_FULL_LIMIT = 500;

/** Small boards are listed in full; large ones are searched with your queries (not a complete listing). */
export async function fetchSmartRecruiters(board: Board, signal: AbortSignal, queries: string[]): Promise<{ jobs: NormalizedJob[]; complete: boolean }> {
  const base = `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(board.token)}/postings`;
  const head = await getJson<{ totalFound: number }>(`${base}?limit=1`, { signal });
  const seen = new Map<string, NormalizedJob>();
  if (head.totalFound <= SR_FULL_LIMIT) {
    for (let offset = 0; offset < head.totalFound; offset += 100) {
      const page = await getJson<{ content: SrPosting[] }>(`${base}?limit=100&offset=${offset}`, { signal });
      for (const p of page.content) seen.set(p.id, fromSr(board, p));
    }
    return { jobs: [...seen.values()], complete: true };
  }
  for (const q of queries.slice(0, 8)) {
    const page = await getJson<{ content: SrPosting[] }>(`${base}?limit=100&q=${encodeURIComponent(q)}`, { signal });
    for (const p of page.content) seen.set(p.id, fromSr(board, p));
  }
  return { jobs: [...seen.values()], complete: false };
}

/** Fetches the full description for a SmartRecruiters posting (only for jobs that passed the filter). */
export async function enrichSmartRecruiters(job: NormalizedJob, token: string, signal: AbortSignal): Promise<NormalizedJob> {
  const d = await getJson<{ jobAd?: { sections?: Record<string, { title?: string; text?: string }> }; postingUrl?: string; applyUrl?: string }>(
    `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(token)}/postings/${job.externalId}`, { signal });
  const sections = Object.values(d.jobAd?.sections ?? {}).map((s) => [s.title, htmlToText(s.text)].filter(Boolean).join("\n")).join("\n\n");
  return { ...job, description: sections.trim() || job.description, sourceUrl: d.postingUrl ?? job.sourceUrl, applicationUrl: d.applyUrl ?? job.applicationUrl };
}

/* ---------------------------------- connectors ---------------------------------- */

type Fetcher = (b: Board, s: AbortSignal, q: string[]) => Promise<NormalizedJob[] | { jobs: NormalizedJob[]; complete: boolean }>;

function atsConnector(provider: string, name: string, fetcher: Fetcher, enrich?: Connector["enrich"]): Connector {
  return {
    key: `ats-${provider}`,
    sourceKey: `ats-${provider}`,
    name,
    dataSent: "Only the employer board name (e.g. “capco”). No personal data or search terms.",
    enrich,
    async *run(ctx) {
      const boards = boardsFor(provider);
      ctx.progress(0, boards.length);
      let done = 0;
      for (const board of boards) {
        if (ctx.signal.aborted) return;
        const unitKey = `${provider}:${board.token.toLowerCase()}`;
        let result: ConnectorUnitResult;
        try {
          const out = await fetcher(board, ctx.signal, ctx.queries);
          const jobs = Array.isArray(out) ? out : out.jobs;
          const complete = Array.isArray(out) ? true : out.complete;
          recordBoardCheck(board.id, jobs.length ? "ok" : "empty", jobs.length);
          result = { unitKey, label: board.companyName, jobs, complete };
        } catch (e) {
          if (ctx.signal.aborted) return;
          const notFound = e instanceof HttpError && e.status === 404;
          recordBoardCheck(board.id, notFound ? "not_found" : "error", null, (e as Error).message);
          result = { unitKey, label: board.companyName, jobs: [], complete: false, error: `${board.companyName}: ${(e as Error).message}` };
        }
        ctx.progress(++done, boards.length);
        yield result;
      }
    },
  };
}

export const greenhouseConnector = atsConnector("greenhouse", "Greenhouse job boards", (b, s) => fetchGreenhouse(b, s));
export const leverConnector = atsConnector("lever", "Lever job boards", (b, s) => fetchLever(b, s));
export const ashbyConnector = atsConnector("ashby", "Ashby job boards", (b, s) => fetchAshby(b, s));
export const smartRecruitersConnector: Connector = {
  ...atsConnector(
    "smartrecruiters", "SmartRecruiters", (b, s, q) => fetchSmartRecruiters(b, s, q),
    (job, signal) => enrichSmartRecruiters(job, job.sourceUrl.split("/")[3] ?? "", signal),
  ),
  dataSent: "The employer board name; for boards with more than 500 postings, also your search phrases (job titles/keywords). No personal data.",
};
