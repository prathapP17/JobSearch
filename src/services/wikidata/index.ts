import "server-only";
import { httpGet, HttpError } from "@/services/http";

/**
 * Wikidata (free, no key, community-maintained) via its public SPARQL endpoint.
 * One query per user action; matching is by official website, never by name alone,
 * because names are ambiguous (e.g. "Capco" vs "Capcom").
 */
const ENDPOINT = "https://query.wikidata.org/sparql";
export const wikidataUrl = (qid: string) => `https://www.wikidata.org/wiki/${qid}`;

interface Binding { [k: string]: { value: string } | undefined }

export async function sparql(query: string, signal?: AbortSignal): Promise<Binding[]> {
  const url = `${ENDPOINT}?format=json&query=${encodeURIComponent(query)}`;
  const r = await httpGet(url, { signal, timeoutMs: 60_000, retries: 1, headers: { accept: "application/sparql-results+json" } });
  if (r.status === 429 || r.status === 502 || r.status === 503 || r.status === 504) {
    throw new HttpError("Wikidata is busy or limiting requests right now — try again in a few minutes.", r.status);
  }
  if (r.status >= 400) throw new HttpError(`Wikidata returned HTTP ${r.status}`, r.status);
  try {
    return (JSON.parse(r.text) as { results: { bindings: Binding[] } }).results.bindings;
  } catch {
    throw new HttpError("Wikidata returned an unexpected response");
  }
}

const qidOf = (uri?: string) => uri?.split("/").pop() ?? "";

/** Registrable host without "www." (e.g. "capco.com"). */
export function siteHost(website: string): string | null {
  try {
    return new URL(website).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export interface WikidataCandidate { qid: string; label: string; description: string | null }

/** Entities whose official website (P856) is this site, in any common URL form. */
export async function findByWebsite(website: string, signal?: AbortSignal): Promise<WikidataCandidate[]> {
  const host = siteHost(website);
  if (!host || !/^[a-z0-9.-]+$/.test(host)) return [];
  const variants = ["https://www.", "https://", "http://www.", "http://"].flatMap((p) => ["", "/"].map((t) => `<${p}${host}${t}>`)).join(" ");
  const rows = await sparql(`SELECT DISTINCT ?item ?itemLabel ?itemDescription WHERE {
    VALUES ?site { ${variants} } ?item wdt:P856 ?site .
    FILTER NOT EXISTS { ?item wdt:P31 wd:Q13406463 }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`, signal);
  return rows.map((b) => ({ qid: qidOf(b.item?.value), label: b.itemLabel?.value ?? "", description: b.itemDescription?.value ?? null }))
    .filter((c) => c.qid && !/^list of/i.test(c.label));
}

export interface WikidataFacts {
  qid: string;
  label: string;
  description: string | null;
  website: string | null;
  headquarters: string | null;
  countries: string[]; // ISO alpha-2
  industries: string[];
  instanceOf: string[];
  employees: number | null;
  foundedYear: number | null;
  linkedinUrl: string | null;
}

export async function getFacts(qid: string, signal?: AbortSignal): Promise<WikidataFacts | null> {
  if (!/^Q\d+$/.test(qid)) return null;
  const rows = await sparql(`SELECT ?itemLabel ?itemDescription
    (SAMPLE(?site) AS ?website) (SAMPLE(?hqLabel) AS ?hq) (GROUP_CONCAT(DISTINCT ?cc; separator="|") AS ?ccs)
    (GROUP_CONCAT(DISTINCT ?indLabel; separator="|") AS ?inds) (GROUP_CONCAT(DISTINCT ?typeLabel; separator="|") AS ?types)
    (MAX(?emp) AS ?employees) (MIN(?inception) AS ?founded) (SAMPLE(?li) AS ?linkedin)
    WHERE {
      BIND(wd:${qid} AS ?item)
      OPTIONAL { ?item wdt:P856 ?site }
      OPTIONAL { ?item wdt:P159 ?hqItem . ?hqItem rdfs:label ?hqLabel FILTER(LANG(?hqLabel) = "en") }
      OPTIONAL { { ?item wdt:P17 ?c } UNION { ?item wdt:P159/wdt:P17 ?c } ?c wdt:P297 ?cc }
      OPTIONAL { ?item wdt:P452 ?ind . ?ind rdfs:label ?indLabel FILTER(LANG(?indLabel) = "en") }
      OPTIONAL { ?item wdt:P31 ?t . ?t rdfs:label ?typeLabel FILTER(LANG(?typeLabel) = "en") }
      OPTIONAL { ?item wdt:P1128 ?emp }
      OPTIONAL { ?item wdt:P571 ?inception }
      OPTIONAL { ?item wdt:P4264 ?li }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    } GROUP BY ?itemLabel ?itemDescription`, signal);
  const b = rows[0];
  if (!b) return null;
  const list = (v?: { value: string }) => (v?.value ? v.value.split("|").filter(Boolean) : []);
  const founded = b.founded?.value ? new Date(b.founded.value).getUTCFullYear() : null;
  return {
    qid,
    label: b.itemLabel?.value ?? qid,
    description: b.itemDescription?.value ?? null,
    website: b.website?.value ?? null,
    headquarters: b.hq?.value ?? null,
    countries: list(b.ccs),
    industries: list(b.inds),
    instanceOf: list(b.types),
    employees: b.employees?.value ? Math.round(Number(b.employees.value)) : null,
    foundedYear: founded && founded > 1000 ? founded : null,
    linkedinUrl: b.linkedin?.value ? `https://www.linkedin.com/company/${encodeURIComponent(b.linkedin.value)}` : null,
  };
}

/** Industry groups for employer discovery. Each Wikidata ID was checked against real firms. */
export const DISCOVERY_INDUSTRIES: Record<string, { label: string; qids: string[] }> = {
  consulting: { label: "Management consulting", qids: ["Q23699878", "Q130286", "Q123132281"] },
  financial: { label: "Financial services & banking", qids: ["Q837171", "Q22687"] },
  technology: { label: "Information technology", qids: ["Q11661"] },
  renewable: { label: "Renewable energy", qids: ["Q12705"] },
  automotive: { label: "Automotive & engineering", qids: ["Q190117"] },
};

/**
 * ISO 3166-1 alpha-2 → Wikidata country item, fetched once and cached locally
 * (avoids an expensive code lookup inside every discovery query).
 */
async function countryItems(signal?: AbortSignal): Promise<Record<string, string>> {
  const { getSetting, setSetting } = await import("@/modules/settings/service");
  const cached = getSetting<Record<string, string> | null>("wikidataCountryItems", null);
  if (cached && Object.keys(cached).length > 150) return cached;
  const rows = await sparql(`SELECT ?c ?cc WHERE { ?c wdt:P297 ?cc . FILTER NOT EXISTS { ?c wdt:P576 [] } }`, signal);
  const map: Record<string, string> = {};
  for (const b of rows) if (b.cc?.value && b.c?.value) map[b.cc.value] ??= qidOf(b.c.value);
  if (Object.keys(map).length > 150) setSetting("wikidataCountryItems", map);
  return map;
}

export interface DiscoveredEmployer {
  qid: string;
  label: string;
  description: string | null;
  website: string;
  countries: string[];
  employees: number | null;
  /** Number of Wikipedia articles — a rough notability signal used for ranking. */
  sitelinks: number;
}

export async function discoverEmployers(opts: { industry: string; countries: string[]; limit?: number }, signal?: AbortSignal): Promise<DiscoveredEmployer[]> {
  const group = DISCOVERY_INDUSTRIES[opts.industry];
  if (!group) throw new Error("Unknown industry");
  const ccs = opts.countries.filter((c) => /^[A-Z]{2}$/.test(c)).slice(0, 20);
  if (!ccs.length) throw new Error("Choose at least one country");
  const limit = Math.min(opts.limit ?? 40, 100);

  // Query 1 (light): companies in the industry, registered or headquartered in the countries.
  const countryQids = await countryItems(signal);
  const wanted = ccs.map((c) => [c, countryQids[c]] as const).filter(([, q]) => q);
  if (!wanted.length) return [];
  const rows = await sparql(`SELECT DISTINCT ?item ?site ?country ?links WHERE {
      VALUES ?ind { ${group.qids.map((q) => `wd:${q}`).join(" ")} }
      VALUES ?country { ${wanted.map(([, q]) => `wd:${q}`).join(" ")} }
      ?item wdt:P452 ?ind ; wdt:P856 ?site ; wikibase:sitelinks ?links .
      { ?item wdt:P17 ?country } UNION { ?item wdt:P159 ?hq . ?hq wdt:P17 ?country }
    } LIMIT 600`, signal);
  const ccOfQid = new Map(wanted.map(([cc, q]) => [q, cc]));
  const byItem = new Map<string, { website: string; countries: Set<string>; sitelinks: number }>();
  for (const b of rows) {
    const qid = qidOf(b.item?.value);
    if (!qid || !b.site?.value) continue;
    const e = byItem.get(qid) ?? { website: b.site.value, countries: new Set<string>(), sitelinks: Number(b.links?.value ?? 0) };
    const cc = ccOfQid.get(qidOf(b.country?.value));
    if (cc) e.countries.add(cc);
    byItem.set(qid, e);
  }
  // Rank by notability locally, then fetch details for the top results only.
  const top = [...byItem.entries()].sort((a, b) => b[1].sitelinks - a[1].sitelinks).slice(0, limit);
  if (!top.length) return [];

  // Query 2 (light): labels, descriptions, employees and dissolution for those items.
  const details = await sparql(`SELECT ?item ?itemLabel ?itemDescription (MAX(?emp) AS ?employees) (COUNT(?dissolved) AS ?gone) WHERE {
      VALUES ?item { ${top.map(([q]) => `wd:${q}`).join(" ")} }
      OPTIONAL { ?item wdt:P1128 ?emp }
      OPTIONAL { ?item wdt:P576 ?dissolved }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    } GROUP BY ?item ?itemLabel ?itemDescription`, signal);
  const info = new Map(details.map((b) => [qidOf(b.item?.value), b]));
  return top.flatMap(([qid, e]) => {
    const d = info.get(qid);
    const label = d?.itemLabel?.value ?? "";
    if (!label || /^Q\d+$/.test(label) || Number(d?.gone?.value ?? 0) > 0) return [];
    return [{
      qid, label, description: d?.itemDescription?.value ?? null, website: e.website, countries: [...e.countries],
      employees: d?.employees?.value ? Math.round(Number(d.employees.value)) : null, sitelinks: e.sitelinks,
    }];
  });
}
