import type { SearchCriteria } from "@/types/domain";
import { countryName } from "@/lib/countries";
import { criteriaQueries } from "./filter";

export interface SearchLink {
  sourceKey: string;
  name: string;
  url: string;
  /** false = template not yet confirmed to open a results page; homepage-only links are also false. */
  verified: boolean;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function fillTemplate(template: string, q: string, l: string): string {
  return template
    .replace(/\{q\}/g, encodeURIComponent(q))
    .replace(/\{l\}/g, encodeURIComponent(l))
    .replace(/\{qslug\}/g, slug(q));
}

export function defaultLocation(c: SearchCriteria): string {
  if (!c.worldwide && c.includeCountries.length === 1) return countryName(c.includeCountries[0]);
  if (c.cities.length === 1) return c.cities[0];
  return "";
}

/** Prefilled links for sources that can only be searched in your own browser. Nothing is fetched. */
export function buildSearchLinks(
  c: SearchCriteria,
  sources: { key: string; name: string; url: string; searchUrlTemplate: string | null }[],
  query?: string,
): SearchLink[] {
  const q = query ?? criteriaQueries(c)[0] ?? "";
  const l = defaultLocation(c);
  return sources
    .filter((s) => s.url.startsWith("http"))
    .map((s) => ({
      sourceKey: s.key,
      name: s.name,
      url: s.searchUrlTemplate && q ? fillTemplate(s.searchUrlTemplate, q, l) : s.url,
      verified: false,
    }));
}
