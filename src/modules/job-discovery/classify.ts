import type { SponsorshipStatus } from "@/types/domain";

/**
 * Conservative, evidence-based classification. Only explicit statements in the
 * listing change the status; silence stays "not mentioned" (never yes or no).
 */
export function classifySponsorship(input: { description: string | null; country: string | null; isRemote: boolean; remoteRestrictions: string[] | null; authorisedCountries: string[] }): { status: SponsorshipStatus; evidence: string | null } {
  const text = (input.description ?? "").replace(/\s+/g, " ");
  /**
   * Finds a key phrase, then returns its surrounding text (up to 80 characters each side, not crossing
   * a full stop) as evidence. Matching the phrase first avoids slow backtracking on long descriptions.
   */
  const find = (core: RegExp) => {
    const m = core.exec(text);
    if (!m) return null;
    const start = Math.max(text.lastIndexOf(".", m.index) + 1, m.index - 80);
    const endDot = text.indexOf(".", m.index + m[0].length);
    const end = Math.min(endDot === -1 ? text.length : endDot, m.index + m[0].length + 80);
    return text.slice(start, end);
  };

  const citizenship = find(/\b(security clearance|must be a (us |u\.s\. |uk |australian )?citizen|citizenship (is )?required|(us|u\.s\.) citizens? only|nationals only|emirati nationals|saudi nationals)\b/i);
  if (citizenship) return { status: "citizenship_restricted", evidence: citizenship.trim() };

  const unavailable = find(/\b((not|unable to|cannot|can't|won't|will not|do not|does not|don't)( be able to)? (offer|provide|support|sponsor)[^.]{0,30}?(visas?|sponsor\w*|work permits?)|no (visa )?sponsorship|sponsorship (is )?not (available|offered|provided)|without (the need for )?(current or future )?sponsorship|must (already )?have (the )?(full )?(right|authori[sz]ation|eligibility) to work)/i);
  if (unavailable) return { status: "sponsorship_unavailable", evidence: unavailable.trim() };

  const offered = find(/\b(visa sponsorship (is )?(available|offered|provided)|we (will |can |do )?(offer|provide|sponsor) (visa|work permit)|sponsorship (is )?available|relocation and visa support|visa support (is )?(provided|available|offered))\b/i);
  if (offered) return { status: "sponsorship_offered", evidence: offered.trim() };

  if (input.country && input.authorisedCountries.includes(input.country)) {
    return { status: "india_work_rights", evidence: null };
  }
  const possible = find(/\b(sponsorship (may|might|could) be (available|considered)|open to (sponsoring|sponsorship)|relocation (support|assistance|package))\b/i);
  if (possible) return { status: "sponsorship_possible", evidence: possible.trim() };

  return { status: input.country || input.isRemote ? "not_mentioned" : "unknown", evidence: null };
}

/** Whether a remote role states it accepts applicants in a given country. */
export function remoteEligibility(restrictions: string[] | null, country: string, countryName: string): "accepted" | "excluded" | "unknown" {
  if (!restrictions || restrictions.length === 0) return "unknown";
  const joined = restrictions.join(" ").toLowerCase();
  if (/\b(anywhere|worldwide|global)\b/.test(joined)) return "accepted";
  if (joined.includes(countryName.toLowerCase()) || restrictions.includes(country)) return "accepted";
  if (country === "IN" && /\b(apac|asia)\b/.test(joined)) return "accepted";
  return "excluded";
}

export function normalizeEmploymentType(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.toLowerCase().replace(/[_-]/g, " ");
  if (/intern/.test(s)) return "Internship";
  if (/graduate|trainee/.test(s)) return "Graduate programme";
  if (/part ?time/.test(s)) return "Part-time";
  if (/contract|contractor|fixed term/.test(s)) return "Contract";
  if (/temp/.test(s)) return "Temporary";
  if (/freelance/.test(s)) return "Freelance";
  if (/full ?time|permanent|regular/.test(s)) return "Full-time";
  return null;
}

export function normalizeWorkArrangement(v: string | null | undefined, isRemote: boolean): string | null {
  const s = (v ?? "").toLowerCase();
  if (/hybrid/.test(s)) return "Hybrid";
  if (/remote/.test(s) || isRemote) return "Remote";
  if (/on.?site|in.?office|office/.test(s)) return "On-site";
  return null;
}
