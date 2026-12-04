import type { CandidateProfileData, Sourced } from "@/types/domain";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Build a review draft from the current profile and a fresh resume extraction.
 * - Resume values win for scalar fields only where the resume actually had a value.
 * - Values the user confirmed earlier are kept over resume values.
 * - A "user_stated" list item that the resume also contains becomes a resume item
 *   (now evidenced); unmatched stated items are kept and stay marked as unverified.
 */
export function mergeExtraction(current: CandidateProfileData, extracted: CandidateProfileData): CandidateProfileData {
  const pick = (cur: Sourced<string>, ext: Sourced<string>): Sourced<string> => {
    if (cur.source === "user_confirmed" && cur.value) return cur;
    return ext.value ? ext : cur;
  };

  function mergeList<T extends { source: string }>(cur: T[], ext: T[], key: (x: T) => string): T[] {
    const extKeys = new Set(ext.map(key).filter(Boolean));
    const fuzzyHit = (k: string) => [...extKeys].some((e) => e && k && (e.includes(k) || k.includes(e)));
    const kept = cur.filter((c) => {
      if (c.source === "user_confirmed") return !extKeys.has(key(c));
      return !fuzzyHit(key(c)); // stated item now evidenced by the resume → replaced by resume item
    });
    return [...ext, ...kept];
  }

  return {
    personal: {
      name: pick(current.personal.name, extracted.personal.name),
      email: pick(current.personal.email, extracted.personal.email),
      phone: pick(current.personal.phone, extracted.personal.phone),
      location: pick(current.personal.location, extracted.personal.location),
      linkedinUrl: pick(current.personal.linkedinUrl, extracted.personal.linkedinUrl),
      summary: pick(current.personal.summary, extracted.personal.summary),
    },
    education: mergeList(current.education, extracted.education, (e) => norm(e.degree)),
    experience: mergeList(current.experience, extracted.experience, (e) => norm(`${e.title} ${e.company}`)),
    skills: mergeList(current.skills, extracted.skills, (s) => norm(s.name)),
    certifications: mergeList(current.certifications, extracted.certifications, (s) => norm(s.name)),
    languages: mergeList(current.languages, extracted.languages, (s) => norm(s.name)),
    projects: mergeList(current.projects, extracted.projects, (s) => norm(s.name)),
    industries: current.industries,
    careerObjectives: current.careerObjectives,
  };
}
