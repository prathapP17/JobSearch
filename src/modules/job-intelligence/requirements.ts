/**
 * Reads requirements that are explicitly written in a job description. Deterministic:
 * the same text always yields the same result, and nothing absent is assumed.
 */
import { SKILL_LEXICON } from "@/modules/resume/skills-lexicon";
import { roleFamily, type RoleFamily } from "./role-family";

export type SeniorityLevel = "entry" | "junior" | "mid" | "senior" | "lead";
export type EducationLevel = "secondary" | "bachelor" | "master" | "phd";

export interface JobRequirements {
  requiredSkills: string[];
  optionalSkills: string[];
  minYears: number | null;
  yearsEvidence: string | null;
  education: { level: EducationLevel | null; mbaPreferred: boolean; fields: string[]; evidence: string | null };
  seniority: { level: SeniorityLevel | null; signals: string[] };
  managesPeople: boolean;
  growthSignals: string[];
  industry: string | null;
  hasSections: boolean;
  roleFamily: RoleFamily;
  /** Role expects experience before an MBA (e.g. "post-MBA associate"). */
  postMba: boolean;
  /** Explicit entry-level wording: graduate, intern, trainee, 0–2 years… */
  entryLevel: boolean;
  /** Technical / engineering context where an engineering degree is relevant. */
  technical: boolean;
  /** Skills listed as alternatives ("HubSpot or Salesforce") — any one satisfies the group. */
  alternatives: string[][];
}

const REQUIRED_HEAD = /^(\W*)(requirements?|qualifications?|minimum qualifications|basic qualifications|what you('|’)ll need|what you need|what we('|’)re looking for|who you are|about you|you have|you will have|must have|skills( and| &) experience|your profile|experience required|key requirements)\b/i;
const OPTIONAL_HEAD = /^(\W*)(preferred( qualifications)?|nice[- ]to[- ]have|bonus( points)?|desirable|good to have|additional qualifications|it('|’)s a plus|plus(es)?)\b/i;
const OTHER_HEAD = /^(\W*)(about (us|the company|the team)|benefits|what we offer|perks|our culture|why join|compensation|equal opportunity|responsibilities|what you('|’)ll do|the role|your role|key responsibilities|day to day)\b/i;

/** Extra skill terms that commonly appear in requirements but are not resume-lexicon entries. */
const EXTRA_SKILLS: [string, RegExp][] = [
  ["MBA", /\bMBA\b/],
  ["Financial modelling", /\bfinancial model(l)?ing\b/i],
  ["Due diligence", /\bdue diligence\b/i],
  ["Process mapping", /\bprocess mapping\b/i],
  ["Requirements gathering", /\brequirements? (gathering|elicitation)\b/i],
  ["Business case development", /\bbusiness cases?\b/i],
  ["CRM", /\bCRM\b/],
  ["ERP", /\bERP\b/],
  ["Workday", /\bWorkday\b/],
  ["Looker", /\bLooker\b/],
  ["Alteryx", /\bAlteryx\b/],
  ["R", /\bR\b(?= (programming|language|studio))/],
  ["Prince2", /\bPRINCE2\b/i],
  ["PMP", /\bPMP\b/],
  ["GHG accounting", /\b(GHG|greenhouse gas) (accounting|protocol|emissions)\b/i],
  ["ESG reporting", /\b(ESG|sustainability) (reporting|disclosures?)\b|\b(CSRD|GRI|TCFD|ISSB)\b/],
  ["Carbon markets", /\bcarbon (markets?|credits?|offsets?)\b/i],
];

/** Every known skill named in a text, with no filtering (used for candidate skill wording). */
export function allSkillMatches(text: string): string[] {
  const found = new Set<string>();
  for (const e of SKILL_LEXICON) if (e.patterns.some((p) => p.test(text))) found.add(e.name);
  for (const [name, re] of EXTRA_SKILLS) if (re.test(text)) found.add(name);
  return [...found];
}

export function skillsIn(text: string): string[] {
  const found = new Set<string>();
  for (const e of SKILL_LEXICON) if (e.patterns.some((p) => p.test(text))) found.add(e.name);
  for (const [name, re] of EXTRA_SKILLS) if (re.test(text)) found.add(name);
  // Overly generic words are not treated as requirements on their own.
  for (const generic of ["Communication", "Research", "Leadership", "Sales", "Marketing", "Consulting", "Presentation skills", "Problem solving"]) {
    if (found.has(generic) && !new RegExp(`\\b${generic.split(" ")[0]}\\b[^.\\n]{0,40}\\b(skills?|experience|background|ability)\\b|\\b(skills?|experience|background) in [^.\\n]{0,30}\\b${generic.split(" ")[0]}`, "i").test(text)) {
      found.delete(generic);
    }
  }
  return [...found];
}

function splitSections(description: string) {
  const required: string[] = [];
  const optional: string[] = [];
  const general: string[] = [];
  let mode: "required" | "optional" | "general" = "general";
  let sawHeading = false;
  for (const line of description.split("\n")) {
    const t = line.trim();
    if (!t) continue;
    const short = t.length < 70;
    if (short && OPTIONAL_HEAD.test(t)) { mode = "optional"; sawHeading = true; continue; }
    if (short && REQUIRED_HEAD.test(t)) { mode = "required"; sawHeading = true; continue; }
    if (short && OTHER_HEAD.test(t)) { mode = "general"; sawHeading = true; continue; }
    // Inline markers on a single bullet ("Nice to have: SQL").
    if (/\b(nice to have|preferred|a plus|bonus|desirable)\b/i.test(t)) optional.push(t);
    else (mode === "required" ? required : mode === "optional" ? optional : general).push(t);
  }
  return { required: required.join("\n"), optional: optional.join("\n"), general: general.join("\n"), sawHeading };
}

const YEARS_RE = /\b(?:(?:minimum|at least|min\.?)\s+(?:of\s+)?)?(\d{1,2})(?:\.\d)?\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*)?\+?\s*(?:years?|yrs?)(?:['’]s?)?\b(?:\s+of)?[^.\n]{0,70}?\b(experience|exp\b|working|work)/gi;

function findYears(text: string): { years: number; evidence: string } | null {
  let best: { years: number; evidence: string } | null = null;
  for (const m of text.matchAll(YEARS_RE)) {
    const years = Number(m[1]);
    if (years > 25) continue;
    const lineStart = text.lastIndexOf("\n", m.index!) + 1;
    const lineEnd = text.indexOf("\n", m.index!);
    const line = text.slice(lineStart, lineEnd === -1 ? undefined : lineEnd).trim();
    if (/\b(company|founded|history|we have|our|over the (last|past))\b/i.test(line.slice(0, Math.max(0, m.index! - lineStart)))) continue;
    // Use the lowest stated requirement (a "1-3 years" range means 1).
    if (!best || years < best.years) best = { years, evidence: line.slice(0, 220) };
  }
  return best;
}

const EDU: [EducationLevel, RegExp][] = [
  ["phd", /\b(ph\.?\s?d|doctorate|doctoral)\b/i],
  ["master", /\b(master'?s|masters|mba|m\.?sc|postgraduate|post-graduate|graduate degree)\b/i],
  ["bachelor", /\b(bachelor'?s|bachelors|undergraduate|university degree|college degree|b\.?a\.?|b\.?sc|b\.?tech|b\.?e\.|degree in|degree or equivalent|4-year degree)\b/i],
];
const EDU_FIELDS: [string, RegExp][] = [
  ["business", /\b(business|management|commerce|mba)\b/i],
  ["engineering", /\b(engineering|electrical|electronics)\b/i],
  ["economics", /\beconomics\b/i],
  ["finance", /\b(finance|accounting)\b/i],
  ["computer science", /\b(computer science|information technology|software)\b/i],
  ["sustainability", /\b(sustainability|environmental|climate)\b/i],
  ["statistics", /\b(statistics|mathematics|quantitative)\b/i],
];

function findEducation(text: string): JobRequirements["education"] {
  const lines = text.split("\n").filter((l) => /\b(degree|bachelor|master|mba|phd|doctorate|graduate|qualification|diploma)\b/i.test(l));
  for (const line of lines) {
    for (const [level, re] of EDU) {
      if (!re.test(line)) continue;
      const preferredOnly = /\b(preferred|a plus|desirable|nice to have|ideally)\b/i.test(line);
      const effective = preferredOnly && level !== "bachelor" ? "bachelor" : level;
      return {
        level: effective,
        mbaPreferred: /\bmba\b/i.test(line),
        fields: EDU_FIELDS.filter(([, r]) => r.test(line)).map(([f]) => f),
        evidence: line.trim().slice(0, 220),
      };
    }
  }
  return { level: null, mbaPreferred: /\bMBA\b/.test(text), fields: [], evidence: null };
}

const TITLE_LEVELS: [SeniorityLevel, RegExp][] = [
  ["entry", /\b(intern(ship)?|graduate|trainee|apprentice|entry[- ]level|junior analyst|associate analyst|new grad|campus|early careers?)\b/i],
  ["lead", /\b(director|head of|vice president|vp\b|chief|principal|partner|staff)\b/i],
  ["senior", /\b(senior|sr\.?|lead|manager|expert)\b/i],
  ["junior", /\b(junior|jr\.?|associate|coordinator|assistant|analyst|executive|specialist|consultant|representative)\b/i],
];

const ENTRY_RE = /\b(graduate (programme|program|scheme|analyst|consultant|role)|recent graduates?|intern(ship)?|trainee|entry[- ]level|early careers?|currently studying|campus hire|0\s*[-–]\s*[12]\s*years|no (prior )?experience (is )?required)\b/i;
const POST_MBA_RE = /\bpost[- ]?mba\b|\b(prior to|before) (your|the|their|an|completing your) mba\b|\bpre[- ]mba (work )?experience\b/i;
const TECH_RE = /\b(electrical|electronics?|energy|power systems?|grid|renewables?|engineering|technical|industrial|automation|manufacturing|semiconductor|utilities)\b/i;
/** Technical when the title says so, or the description uses at least two distinct engineering terms (one passing mention is not enough). */
function isTechnical(title: string, description: string): boolean {
  if (TECH_RE.test(title)) return true;
  const found = new Set([...description.slice(0, 2000).matchAll(new RegExp(TECH_RE.source, "gi"))].map((m) => m[1].toLowerCase().replace(/s$/, "")));
  return found.size >= 2;
}

function inferSeniority(title: string, minYears: number | null, text: string): JobRequirements["seniority"] & { managesPeople: boolean } {
  const signals: string[] = [];
  const managesPeople = /\b(manage|lead|leading|supervis\w*)\s+(a\s+)?(team|staff|people|direct reports)\b|\bdirect reports\b|\bpeople management\b/i.test(text);
  let fromTitle: SeniorityLevel | null = null;
  for (const [level, re] of TITLE_LEVELS) if (re.test(title)) { fromTitle = level; signals.push(`title suggests ${level}`); break; }
  let fromYears: SeniorityLevel | null = null;
  if (minYears !== null) {
    fromYears = minYears <= 1 ? "entry" : minYears <= 2 ? "junior" : minYears <= 4 ? "mid" : minYears <= 7 ? "senior" : "lead";
    signals.push(`${minYears}+ years required`);
  }
  if (managesPeople) signals.push("people management responsibilities");
  // Responsibilities and required experience outrank the title (spec §4.2).
  const order: SeniorityLevel[] = ["entry", "junior", "mid", "senior", "lead"];
  let level = fromYears ?? fromTitle;
  // A more senior title can lift the level by at most one step above what the stated experience implies.
  if (fromYears && fromTitle && order.indexOf(fromTitle) > order.indexOf(fromYears)) level = order[Math.min(order.indexOf(fromTitle), order.indexOf(fromYears) + 1)];
  if (managesPeople && level && order.indexOf(level) < order.indexOf("senior")) level = "senior";
  if (managesPeople && !level) level = "senior";
  // Explicit entry-level wording outranks a generic title ("Graduate Analyst", "0-2 years").
  if (ENTRY_RE.test(`${title}\n${text}`) && !managesPeople && (minYears === null || minYears <= 2)) {
    level = "entry";
    signals.push("entry-level wording");
  }
  return { level, signals, managesPeople };
}

const GROWTH: [string, RegExp][] = [
  ["graduate or development programme", /\b(graduate|development|rotational|leadership) (programme|program|scheme)\b/i],
  ["training provided", /\b(training (is )?provided|on-?the-?job training|comprehensive training|structured training)\b/i],
  ["mentorship", /\bmentor(ship|ing)?\b/i],
  ["learning budget", /\b(learning (and|&) development|l&d|learning budget|education (stipend|budget)|tuition)\b/i],
  ["career progression", /\b(career (progression|growth|development|path)|promotion)\b/i],
  ["certifications supported", /\b(certifications? (sponsored|supported|paid)|support (your|for) certifications?)\b/i],
];

const INDUSTRIES: [string, RegExp][] = [
  ["Consulting", /\b(consulting|consultancy|advisory) (firm|company|practice)\b|\bmanagement consult/i],
  ["Financial Services", /\b(bank(ing)?|financial services|capital markets|insurance|asset management|fintech|payments)\b/i],
  ["Sustainability & Climate", /\b(climate|decarboni[sz]ation|net[- ]zero|carbon|renewable|sustainability)\b/i],
  ["Technology", /\b(saas|software|cloud|platform company|ai company|developer tools)\b/i],
  ["Energy & Utilities", /\b(energy|utilities|oil and gas|power generation)\b/i],
  ["Healthcare", /\b(healthcare|hospital|pharma(ceutical)?|life sciences|medical)\b/i],
  ["Retail & Consumer", /\b(retail|e-?commerce|consumer goods|fmcg)\b/i],
  ["Manufacturing", /\b(manufacturing|industrial|automotive)\b/i],
  ["Government & Public Sector", /\b(government|public sector|ministry|federal agency)\b/i],
  ["Media & Marketing", /\b(advertising|media|marketing agency|entertainment|gaming)\b/i],
];

export function extractRequirements(job: { title: string; description: string | null; companyIndustry?: string | null }): JobRequirements {
  const description = job.description ?? "";
  const s = splitSections(description);
  const reqText = s.sawHeading && s.required ? s.required : description;
  const required = skillsIn(reqText);
  const optional = skillsIn(s.optional).filter((x) => !required.includes(x));
  const years = findYears(s.required || description) ?? findYears(description);
  const seniority = inferSeniority(job.title, years?.years ?? null, description);
  const industry = job.companyIndustry && !["Technology"].includes(job.companyIndustry) ? job.companyIndustry
    : INDUSTRIES.find(([, re]) => re.test(description.slice(0, 1500)))?.[0] ?? job.companyIndustry ?? null;
  return {
    requiredSkills: required,
    optionalSkills: optional,
    minYears: years?.years ?? null,
    yearsEvidence: years?.evidence ?? null,
    education: findEducation(description),
    seniority: { level: seniority.level, signals: seniority.signals },
    managesPeople: seniority.managesPeople,
    growthSignals: GROWTH.filter(([, re]) => re.test(description)).map(([g]) => g),
    industry,
    hasSections: s.sawHeading,
    roleFamily: roleFamily(job.title, description),
    postMba: POST_MBA_RE.test(`${job.title}\n${description}`),
    entryLevel: seniority.level === "entry",
    technical: isTechnical(job.title, description),
    alternatives: reqText.split("\n").filter((l) => /\bor\b/i.test(l)).map((l) => skillsIn(l)).filter((g) => g.length >= 2),
  };
}
