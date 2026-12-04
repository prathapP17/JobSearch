import type { SearchCriteria } from "@/types/domain";
import { CAREER_CATEGORIES } from "@/modules/preferences/taxonomy";
import type { NormalizedJob } from "./types";
import { normalizeText } from "./text";
import { remoteEligibility } from "./classify";
import { countryName } from "@/lib/countries";
import { detectLanguage, LANGUAGE_LABEL } from "./language";

const STOP = new Set(["and", "of", "the", "a", "an", "for", "in", "to", "&"]);
/** Crude stem so "consultant/consulting", "manager/management", "analyst/analysis" match. */
const stem = (t: string) => (t.length > 6 ? t.slice(0, 6) : t);
const tokens = (s: string) => normalizeText(s).split(" ").filter((t) => t && !STOP.has(t)).map(stem);

/** Title phrases implied by the criteria (selected titles, or every title of a selected category). */
export function criteriaPhrases(c: SearchCriteria): string[] {
  const phrases = new Set<string>();
  for (const cat of CAREER_CATEGORIES) {
    if (!c.categories.includes(cat.id)) continue;
    const picked = cat.titles.filter((t) => c.titles.includes(t));
    for (const t of picked.length ? picked : cat.titles) phrases.add(t);
  }
  for (const t of c.customTitles) phrases.add(t);
  return [...phrases];
}

/** Short queries for sources with server-side search (most specific first, capped). */
export function criteriaQueries(c: SearchCriteria, max = 12): string[] {
  const out = new Set<string>([...c.customTitles, ...criteriaPhrases(c), ...c.keywords]);
  return [...out].slice(0, max);
}

export interface FilterDecision {
  keep: boolean;
  reason?: string;
  matched?: string;
}

const sameType = (a: string, b: string) => a === b || (["Full-time", "Permanent"].includes(a) && ["Full-time", "Permanent"].includes(b));

export function buildJobFilter(c: SearchCriteria, opts: { homeCountry: string } = { homeCountry: "IN" }) {
  const phrases = criteriaPhrases(c).map((p) => ({ p, toks: tokens(p) })).filter((x) => x.toks.length);
  const keywords = c.keywords.map((k) => ({ k, n: normalizeText(k) })).filter((x) => x.n);
  const excluded = c.excludedKeywords.map((k) => normalizeText(k)).filter(Boolean);
  const cutoff = c.postedWithinDays ? Date.now() - c.postedWithinDays * 86_400_000 : null;
  const cities = c.cities.map((x) => normalizeText(x));
  const remoteWanted = c.workArrangements.some((w) => w === "Remote" || w === "International remote");

  return (job: NormalizedJob): FilterDecision => {
    const titleNorm = ` ${normalizeText(job.title)} `;
    const titleToks = new Set(normalizeText(job.title).split(" ").map(stem));
    const body = ` ${normalizeText(job.description ?? "")} `;

    for (const x of excluded) {
      if (titleNorm.includes(` ${x} `) || body.includes(` ${x} `)) return { keep: false, reason: `excluded keyword “${x}”` };
    }

    let matched: string | undefined;
    for (const { p, toks } of phrases) if (toks.every((t) => titleToks.has(t))) { matched = p; break; }
    if (!matched) for (const { k, n } of keywords) if (titleNorm.includes(` ${n} `) || body.includes(` ${n} `)) { matched = k; break; }
    if (!matched) return { keep: false, reason: "title/keywords not relevant" };

    if (job.country && c.excludedCountries.includes(job.country)) return { keep: false, reason: "excluded country" };

    if (job.isRemote) {
      if (!remoteWanted && !job.country) return { keep: false, reason: "remote not selected" };
      const elig = remoteEligibility(job.remoteRestrictions, opts.homeCountry, countryName(opts.homeCountry));
      // Only drop when the listing explicitly restricts applicants to places that exclude you AND the
      // role's country is not one you are searching.
      if (elig === "excluded" && !(job.country && (c.worldwide || c.includeCountries.includes(job.country)))) {
        return { keep: false, reason: "remote role restricted to other locations" };
      }
    } else if (!c.worldwide && job.country && !c.includeCountries.includes(job.country)) {
      return { keep: false, reason: "outside selected countries" };
    }

    if (c.workArrangements.length && job.workArrangement) {
      const ok = c.workArrangements.includes(job.workArrangement) || (job.workArrangement === "Remote" && c.workArrangements.includes("International remote"));
      if (!ok) return { keep: false, reason: `work arrangement ${job.workArrangement}` };
    }
    if (c.employmentTypes.length && job.employmentType && !c.employmentTypes.some((t) => sameType(t, job.employmentType!))) {
      return { keep: false, reason: `employment type ${job.employmentType}` };
    }
    if (c.listingLanguages?.length) {
      const lang = detectLanguage(`${job.title}\n${job.description ?? ""}`);
      if (lang && !c.listingLanguages.includes(lang)) return { keep: false, reason: `listing in ${LANGUAGE_LABEL[lang] ?? lang}` };
    }
    if (cutoff && job.postedAt && new Date(job.postedAt).getTime() < cutoff) return { keep: false, reason: "older than posting window" };
    if (cities.length && job.city && !job.isRemote && !cities.some((x) => normalizeText(job.city!).includes(x))) {
      return { keep: false, reason: "outside selected cities" };
    }
    return { keep: true, matched };
  };
}
