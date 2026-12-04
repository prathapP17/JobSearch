/** Facts about the candidate, derived only from the saved profile (never invented). */
import type { CandidateProfileData } from "@/types/domain";
import { SKILL_LEXICON } from "@/modules/resume/skills-lexicon";
import { allSkillMatches, type EducationLevel } from "./requirements";
import { assessExperience, type ExperienceBreakdown } from "./experience";

export interface CandidateFacts {
  /** Canonical skill name (lower case) → display name. */
  skills: Map<string, string>;
  /** Skills that are only stated, not evidenced by a resume or confirmed. */
  unverifiedSkills: Set<string>;
  years: number | null;
  yearsBasis: string;
  educationLevel: EducationLevel | null;
  educationFields: string[];
  hasMba: boolean;
  experienceText: string;
  industries: string[];
  /** Set when roles/skills were taken from the primary resume because the profile lacks them. */
  usedResumeFallback: boolean;
  experience: ExperienceBreakdown;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Parses resume-style dates: "Jan 2024", "06/2022", "2021", "Present". Returns a month index or null. */
export function parseMonth(s: string, now = new Date()): number | null {
  const t = s.trim().toLowerCase();
  if (!t) return null;
  if (/present|current|now|ongoing|till date|to date/.test(t)) return now.getUTCFullYear() * 12 + now.getUTCMonth();
  const mon = t.match(/([a-z]{3})[a-z]*\.?\s*'?(\d{2,4})/);
  if (mon && MONTHS.includes(mon[1])) {
    let y = Number(mon[2]);
    if (y < 100) y += 2000;
    return y * 12 + MONTHS.indexOf(mon[1]);
  }
  const num = t.match(/(\d{1,2})[/.-](\d{4})/);
  if (num) return Number(num[2]) * 12 + Number(num[1]) - 1;
  const year = t.match(/\b(19|20)\d{2}\b/);
  if (year) return Number(year[0]) * 12;
  return null;
}

/**
 * Professional experience from role dates (see experience.ts): full-time and freelance roles only,
 * excluding internships, part-time work and roles that mostly overlap full-time study.
 */
export function experienceYears(p: CandidateProfileData, now = new Date()): { years: number | null; basis: string; approximate: boolean } {
  const b = assessExperience(p, now);
  return { years: b.professionalYears, basis: b.summary.replace(/\.$/, ""), approximate: b.confidence === "low" && b.professionalYears !== null };
}

/** Maps any skill wording to the lexicon's canonical name where possible ("MS Excel" → "Microsoft Excel"). */
export function canonicalSkill(name: string): string {
  const hit = SKILL_LEXICON.find((e) => e.name.toLowerCase() === name.toLowerCase() || e.patterns.some((p) => p.test(name)));
  return (hit?.name ?? name.trim()).toLowerCase();
}

/**
 * @param resumeProfile the primary resume's extracted profile. The resume is the authoritative
 * source (spec §2), so when your saved profile has no dated roles, the resume's own roles and
 * skills are used — and the match explanation says so.
 */
export function candidateFacts(saved: CandidateProfileData, resumeProfile?: CandidateProfileData | null): CandidateFacts {
  let p = saved;
  let usedResumeFallback = false;
  if (resumeProfile && experienceYears(saved).years === null && experienceYears(resumeProfile).years !== null) {
    const names = new Set(saved.skills.map((x) => x.name.toLowerCase()));
    p = {
      ...saved,
      experience: resumeProfile.experience,
      // Resume-evidenced skills are added; stated skills the resume also lists become evidenced.
      skills: [
        ...saved.skills.map((x) => (resumeProfile.skills.some((r) => canonicalSkill(r.name) === canonicalSkill(x.name)) ? { ...x, source: "resume" as const } : x)),
        ...resumeProfile.skills.filter((x) => !names.has(x.name.toLowerCase())),
      ],
      personal: { ...saved.personal, summary: saved.personal.summary.value ? saved.personal.summary : resumeProfile.personal.summary },
    };
    usedResumeFallback = true;
  }
  const skills = new Map<string, string>();
  const unverifiedSkills = new Set<string>();
  for (const s of p.skills) {
    // A skill entry may name several skills (e.g. "Data & Analytics Microsoft Power BI"); count each one named.
    const keys = new Set([canonicalSkill(s.name), ...allSkillMatches(s.name).map((n) => n.toLowerCase())]);
    for (const key of keys) {
      if (!skills.has(key) || s.source !== "user_stated") skills.set(key, s.name);
      if (s.source === "user_stated" && !skills.has(key)) unverifiedSkills.add(key);
      if (s.source === "user_stated") unverifiedSkills.add(key); else unverifiedSkills.delete(key);
    }
  }
  // Software and methods named inside role descriptions also count as evidenced skills.
  const roleText = p.experience.map((e) => [e.title, ...e.responsibilities, ...e.achievements].join(" ")).join(" ");
  for (const e of SKILL_LEXICON) {
    const key = e.name.toLowerCase();
    if (!skills.has(key) && e.patterns.some((re) => re.test(roleText))) skills.set(key, e.name);
  }

  let educationLevel: EducationLevel | null = null;
  const order: EducationLevel[] = ["secondary", "bachelor", "master", "phd"];
  const fields = new Set<string>();
  let hasMba = false;
  for (const e of p.education) {
    const d = `${e.degree} ${e.institution}`;
    const level: EducationLevel | null = /\b(ph\.?d|doctor)/i.test(d) ? "phd"
      : /\b(master|mba|m\.?b\.?a|m\.?sc|m\.?tech|post ?graduate|pgdm)\b/i.test(d) ? "master"
        : /\b(bachelor|b\.?e\b|b\.?tech|b\.?sc|b\.?com|bba|degree)\b/i.test(d) ? "bachelor"
          : /\b(secondary|high school|hsc|ssc)\b/i.test(d) ? "secondary" : null;
    if (level && (!educationLevel || order.indexOf(level) > order.indexOf(educationLevel))) educationLevel = level;
    if (/\b(mba|m\.?b\.?a|business administration)\b/i.test(d)) { hasMba = true; fields.add("business"); }
    if (/\b(business|management|commerce)\b/i.test(d)) fields.add("business");
    if (/\b(engineering|electrical|electronics)\b/i.test(d)) fields.add("engineering");
    if (/\b(economics)\b/i.test(d)) fields.add("economics");
    if (/\b(finance|accounting)\b/i.test(d)) fields.add("finance");
    if (/\b(computer|information technology)\b/i.test(d)) fields.add("computer science");
  }

  const breakdown = assessExperience({ ...p, experienceYearsConfirmed: saved.experienceYearsConfirmed });
  const yrs = { years: breakdown.usedYears, basis: breakdown.confirmedYears !== null ? "Total experience confirmed by you on your profile" : breakdown.summary.replace(/\.$/, ""), approximate: breakdown.confidence === "low" };
  if (breakdown.confirmedYears === null && usedResumeFallback) yrs.basis = `${yrs.basis.replace("in your profile", "in your primary resume")} — not yet reviewed in your profile`;
  return {
    skills,
    unverifiedSkills,
    years: yrs.years,
    yearsBasis: yrs.basis,
    educationLevel,
    educationFields: [...fields],
    hasMba,
    experienceText: [p.personal.summary.value ?? "", roleText, p.careerObjectives.value ?? ""].join(" "),
    industries: p.industries.map((i) => i.name.toLowerCase()),
    usedResumeFallback,
    experience: breakdown,
  };
}
