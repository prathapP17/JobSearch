import "server-only";
import type { Connector, NormalizedJob } from "@/modules/job-discovery/types";
import { decodeEntities, htmlToText, toIsoDate } from "@/modules/job-discovery/text";
import { getJson, httpGet } from "@/services/http";
import { baseJob, finishJob } from "./shared";

const unrestricted = (s: string | null | undefined) => !s || /^(worldwide|anywhere|anywhere in the world|global|remote)$/i.test(s.trim());

/* ---------------------------------- Remote OK ----------------------------------- */
// Terms: link back to the Remote OK job page and credit Remote OK as the source. The
// stored sourceUrl is that page and the UI labels the source "Remote OK".

interface RemoteOkJob {
  id?: string; position?: string; company?: string; location?: string; description?: string; date?: string;
  salary_min?: number; salary_max?: number; url?: string; apply_url?: string; tags?: string[];
}

export function mapRemoteOk(items: RemoteOkJob[]): NormalizedJob[] {
  return items.filter((r) => r.id && r.position && r.company && r.url).map((r) => finishJob(baseJob({
    externalId: String(r.id),
    sourceUrl: r.url!,
    applicationUrl: r.apply_url || r.url!,
    title: decodeEntities(r.position!),
    companyName: decodeEntities(r.company!),
    location: r.location || null,
    isRemote: true,
    remoteRestrictions: unrestricted(r.location) ? null : [r.location!],
    country: null,
    city: null,
    description: htmlToText(r.description),
    salaryMin: r.salary_min || null, // 0 means "not disclosed" in this feed
    salaryMax: r.salary_max || null,
    salaryCurrency: r.salary_min || r.salary_max ? "USD" : null,
    salaryPeriod: r.salary_min || r.salary_max ? "annual" : null,
    postedAt: toIsoDate(r.date),
    postedAtField: r.date ? "Remote OK date" : null,
  })));
}

export const remoteOkConnector: Connector = {
  key: "remoteok",
  sourceKey: "remoteok",
  name: "Remote OK",
  dataSent: "Nothing but the request itself — the public feed is downloaded and filtered on this computer.",
  async *run(ctx) {
    ctx.progress(0, 1);
    try {
      const data = await getJson<RemoteOkJob[]>("https://remoteok.com/api", { signal: ctx.signal, timeoutMs: 30_000 });
      ctx.progress(1, 1);
      yield { unitKey: "remoteok:feed", label: "Remote OK feed", jobs: mapRemoteOk(data.slice(1)), complete: false };
    } catch (e) {
      yield { unitKey: "remoteok:feed", label: "Remote OK feed", jobs: [], complete: false, error: (e as Error).message };
    }
  },
};

/* ---------------------------------- Himalayas ----------------------------------- */

interface HimalayasJob {
  title: string; companyName: string; employmentType?: string; minSalary?: number | null; maxSalary?: number | null;
  currency?: string | null; salaryPeriod?: string | null; seniority?: string[]; locationRestrictions?: string[];
  description?: string; pubDate?: number; applicationLink?: string; guid: string;
}

export function mapHimalayas(items: HimalayasJob[]): NormalizedJob[] {
  return items.map((h) => finishJob(baseJob({
    externalId: h.guid,
    sourceUrl: h.guid,
    applicationUrl: h.applicationLink ?? h.guid,
    title: h.title,
    companyName: h.companyName,
    location: h.locationRestrictions?.length ? `Remote (${h.locationRestrictions.join(", ")})` : "Remote",
    isRemote: true,
    remoteRestrictions: h.locationRestrictions?.length ? h.locationRestrictions : null,
    country: null,
    city: null,
    employmentType: h.employmentType ?? null,
    seniority: h.seniority?.join(", ") || null,
    description: htmlToText(h.description),
    salaryMin: h.minSalary ?? null,
    salaryMax: h.maxSalary ?? null,
    salaryCurrency: h.minSalary || h.maxSalary ? h.currency ?? null : null,
    salaryPeriod: h.minSalary || h.maxSalary ? h.salaryPeriod ?? null : null,
    postedAt: toIsoDate(h.pubDate),
    postedAtField: h.pubDate ? "Himalayas pubDate" : null,
  })));
}

export const himalayasConnector: Connector = {
  key: "himalayas",
  sourceKey: "himalayas",
  name: "Himalayas",
  dataSent: "Your search phrases (job titles/keywords) — no personal data.",
  async *run(ctx) {
    const queries = ctx.queries.slice(0, 10);
    ctx.progress(0, queries.length);
    let done = 0;
    for (const q of queries) {
      if (ctx.signal.aborted) return;
      try {
        const data = await getJson<{ jobs: HimalayasJob[] }>(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}`, { signal: ctx.signal });
        yield { unitKey: `himalayas:q:${q.toLowerCase()}`, label: `“${q}”`, jobs: mapHimalayas(data.jobs ?? []), complete: false };
      } catch (e) {
        if (ctx.signal.aborted) return;
        yield { unitKey: `himalayas:q:${q.toLowerCase()}`, label: `“${q}”`, jobs: [], complete: false, error: `“${q}”: ${(e as Error).message}` };
      }
      ctx.progress(++done, queries.length);
    }
  },
};

/* ------------------------------ We Work Remotely RSS ------------------------------ */

const WWR_FEEDS = [
  ["remote-management-and-finance-jobs", "Management & Finance"],
  ["remote-sales-and-marketing-jobs", "Sales & Marketing"],
  ["remote-product-jobs", "Product"],
  ["remote-customer-support-jobs", "Customer Support"],
] as const;

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  if (!m) return null;
  return m[1].replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1").trim() || null;
};

export function parseWwrRss(xml: string): NormalizedJob[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  return items.flatMap((item) => {
    const rawTitle = decodeEntities(tag(item, "title") ?? "");
    const link = tag(item, "link") ?? tag(item, "guid");
    const idx = rawTitle.indexOf(":");
    if (!link || idx < 1) return [];
    const region = decodeEntities(tag(item, "region") ?? "");
    const country = decodeEntities(tag(item, "country") ?? "");
    const restriction = [region, country].filter((x) => x && !unrestricted(x));
    return [finishJob(baseJob({
      externalId: link,
      sourceUrl: link,
      applicationUrl: link,
      title: rawTitle.slice(idx + 1).trim(),
      companyName: rawTitle.slice(0, idx).trim(),
      location: region ? `Remote (${region})` : "Remote",
      isRemote: true,
      remoteRestrictions: restriction.length ? restriction : null,
      country: null,
      city: null,
      employmentType: tag(item, "type"),
      description: htmlToText(tag(item, "description")),
      postedAt: toIsoDate(tag(item, "pubDate")),
      postedAtField: tag(item, "pubDate") ? "RSS pubDate" : null,
    }))];
  });
}

export const weWorkRemotelyConnector: Connector = {
  key: "weworkremotely",
  sourceKey: "weworkremotely",
  name: "We Work Remotely",
  dataSent: "Nothing but the request itself — public category feeds are downloaded and filtered on this computer.",
  async *run(ctx) {
    ctx.progress(0, WWR_FEEDS.length);
    let done = 0;
    for (const [slug, label] of WWR_FEEDS) {
      if (ctx.signal.aborted) return;
      try {
        const r = await httpGet(`https://weworkremotely.com/categories/${slug}.rss`, { signal: ctx.signal, timeoutMs: 30_000 });
        if (r.status >= 400) throw new Error(`HTTP ${r.status}`);
        yield { unitKey: `wwr:${slug}`, label, jobs: parseWwrRss(r.text), complete: false };
      } catch (e) {
        if (ctx.signal.aborted) return;
        yield { unitKey: `wwr:${slug}`, label, jobs: [], complete: false, error: `${label}: ${(e as Error).message}` };
      }
      ctx.progress(++done, WWR_FEEDS.length);
    }
  },
};
