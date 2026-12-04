/**
 * Professional-experience assessment. Rules:
 * - Each role has an employment type: set by you, or inferred from its title (and labelled as inferred).
 * - Full-time and freelance roles count towards professional experience; internships, part-time and
 *   volunteer work are reported separately and not added to the professional total.
 * - A role that mostly overlaps a period of full-time study is counted as "during study", not as
 *   professional experience, unless you mark it full-time yourself.
 * - Overlapping roles are merged, never double-counted.
 * - Year-only dates lower the confidence; nothing is rounded up to look better.
 * - A total you confirm on your profile is always used instead and is never overwritten.
 */
import type { CandidateProfileData, EmploymentType } from "@/types/domain";

export const EMPLOYMENT_TYPE_LABEL: Record<EmploymentType, string> = {
  full_time: "Full-time",
  freelance: "Freelance / self-employed",
  part_time: "Part-time",
  internship: "Internship",
  volunteer: "Volunteer",
  other: "Other",
};

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Month index (year*12+month) and how precise the source text was. */
export function parseDate(s: string, now = new Date()): { m: number; precision: "month" | "year" } | null {
  const t = s.trim().toLowerCase();
  if (!t) return null;
  if (/present|current|now|ongoing|till date|to date/.test(t)) return { m: now.getUTCFullYear() * 12 + now.getUTCMonth(), precision: "month" };
  const mon = t.match(/([a-z]{3})[a-z]*\.?\s*'?(\d{2,4})/);
  if (mon && MONTHS.includes(mon[1])) { let y = Number(mon[2]); if (y < 100) y += 2000; return { m: y * 12 + MONTHS.indexOf(mon[1]), precision: "month" }; }
  const num = t.match(/(\d{1,2})[/.-](\d{4})/);
  if (num) return { m: Number(num[2]) * 12 + Number(num[1]) - 1, precision: "month" };
  const year = t.match(/\b(19|20)\d{2}\b/);
  if (year) return { m: Number(year[0]) * 12, precision: "year" };
  return null;
}

export function inferEmploymentType(title: string, company: string): EmploymentType | null {
  const t = `${title} ${company}`.toLowerCase();
  if (/\bintern(ship)?\b|\bsummer analyst\b|\bwork placement\b|\bco-?op\b/.test(t)) return "internship";
  if (/\bpart[- ]time\b|\bcasual\b/.test(t)) return "part_time";
  if (/\bvolunteer|\bpro bono\b|\bnon-?profit volunteer/.test(t)) return "volunteer";
  if (/\bfreelance|\bself[- ]employed\b|\bindependent (consultant|contractor)\b|\bcontractor\b/.test(t)) return "freelance";
  return null;
}

export interface RoleAssessment {
  id: string;
  title: string;
  company: string;
  type: EmploymentType;
  typeSource: "you" | "inferred" | "assumed";
  months: number | null;
  precision: "month" | "year" | "none";
  overlapsStudy: boolean;
  counted: "professional" | "internship" | "part_time" | "volunteer" | "during_study" | "undated";
  note: string;
}

export interface ExperienceBreakdown {
  roles: RoleAssessment[];
  professionalYears: number | null;
  internshipYears: number;
  partTimeYears: number;
  duringStudyYears: number;
  confidence: "high" | "medium" | "low";
  confirmedYears: number | null;
  /** The figure used for matching: your confirmed total if set, else the professional estimate. */
  usedYears: number | null;
  usedSource: string;
  summary: string;
}

const round = (months: number) => Math.round((months / 12) * 10) / 10;

function merged(ranges: [number, number][]): number {
  if (!ranges.length) return 0;
  const r = [...ranges].sort((a, b) => a[0] - b[0]);
  let total = 0;
  let [cs, ce] = r[0];
  for (const [s, e] of r.slice(1)) {
    if (s <= ce) ce = Math.max(ce, e);
    else { total += ce - cs; [cs, ce] = [s, e]; }
  }
  return total + (ce - cs);
}

function studyRanges(p: CandidateProfileData, now: Date): [number, number][] {
  return p.education.flatMap((e) => {
    const s = parseDate(e.startDate, now);
    const end = parseDate(e.endDate || (e.status === "in_progress" ? "present" : ""), now);
    if (!s || !end || end.m < s.m) return [];
    // Year-only end dates are read as the end of that year's academic period (mid-year).
    return [[s.m, end.precision === "year" ? end.m + 6 : end.m + 1] as [number, number]];
  });
}

export function assessExperience(p: CandidateProfileData, now = new Date()): ExperienceBreakdown {
  const study = studyRanges(p, now);
  const buckets: Record<RoleAssessment["counted"], [number, number][]> = { professional: [], internship: [], part_time: [], volunteer: [], during_study: [], undated: [] };
  let yearOnly = false;
  let inferred = false;

  const roles: RoleAssessment[] = p.experience.map((e) => {
    const s = parseDate(e.startDate, now);
    const end = e.isCurrent ? parseDate("present", now) : parseDate(e.endDate, now);
    const explicit = e.employmentType ?? null;
    const guess = inferEmploymentType(e.title, e.company);
    const type: EmploymentType = explicit ?? guess ?? "full_time";
    const typeSource: RoleAssessment["typeSource"] = explicit ? "you" : guess ? "inferred" : "assumed";
    if (typeSource !== "you") inferred = true;
    if (!s || !end || end.m < s.m) {
      return { id: e.id, title: e.title, company: e.company, type, typeSource, months: null, precision: "none", overlapsStudy: false, counted: "undated", note: "No usable dates — not counted." };
    }
    const precision = s.precision === "year" || end.precision === "year" ? "year" : "month";
    if (precision === "year") yearOnly = true;
    const range: [number, number] = [s.m, end.m + 1];
    const months = range[1] - range[0];
    const overlap = study.reduce((a, [ss, se]) => a + Math.max(0, Math.min(se, range[1]) - Math.max(ss, range[0])), 0);
    const overlapsStudy = months > 0 && overlap / months > 0.5;

    let counted: RoleAssessment["counted"];
    let note: string;
    if (type === "internship") { counted = "internship"; note = "Internship — shown separately, not added to professional experience."; }
    else if (type === "part_time") { counted = "part_time"; note = "Part-time — shown separately."; }
    else if (type === "volunteer") { counted = "volunteer"; note = "Volunteer work — shown separately."; }
    else if (overlapsStudy && typeSource !== "you") {
      counted = "during_study";
      note = "Mostly overlaps full-time study, so it is counted as experience during study. Set its type to Full-time if it was full-time work.";
    } else { counted = "professional"; note = typeSource === "assumed" ? "Counted as full-time (type not set)." : `${typeSource === "you" ? "Set by you" : "Inferred"}: ${EMPLOYMENT_TYPE_LABEL[type]}.`; }
    buckets[counted].push(range);
    return { id: e.id, title: e.title, company: e.company, type, typeSource, months, precision, overlapsStudy, counted, note };
  });

  const dated = roles.some((r) => r.counted !== "undated");
  const professionalYears = dated ? round(merged(buckets.professional)) : null;
  const confidence: ExperienceBreakdown["confidence"] = !dated ? "low" : yearOnly ? "low" : inferred ? "medium" : "high";
  const confirmedYears = typeof p.experienceYearsConfirmed === "number" ? p.experienceYearsConfirmed : null;
  const usedYears = confirmedYears ?? professionalYears;
  const usedSource = confirmedYears !== null
    ? "Your confirmed total on My Profile"
    : professionalYears !== null ? `Estimated from your role dates (${confidence} confidence)` : p.experience.length ? "Roles have no usable dates" : "No work experience in your profile yet";
  const parts = [
    professionalYears !== null ? `${professionalYears} yrs professional` : null,
    buckets.during_study.length ? `${round(merged(buckets.during_study))} yrs during study` : null,
    buckets.internship.length ? `${round(merged(buckets.internship))} yrs internships` : null,
    buckets.part_time.length ? `${round(merged(buckets.part_time))} yrs part-time` : null,
  ].filter(Boolean);
  return {
    roles,
    professionalYears,
    internshipYears: round(merged(buckets.internship)),
    partTimeYears: round(merged(buckets.part_time)),
    duringStudyYears: round(merged(buckets.during_study)),
    confidence,
    confirmedYears,
    usedYears,
    usedSource,
    summary: `${parts.join(" · ") || "No dated roles"}${yearOnly ? " — some dates give only the year, so these are approximate" : ""}.`,
  };
}
