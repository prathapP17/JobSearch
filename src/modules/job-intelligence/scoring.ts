/**
 * Professional match scoring (spec §10). Deterministic and explainable:
 * - each component is scored only from data that exists (otherwise "not assessed")
 * - the overall score is the weighted mean of assessed components
 * - eligibility / sponsorship are NOT part of this score (shown separately)
 */
import type {
  EligibilityStatus, JobPreferenceData, MatchBreakdown, MatchClass, MatchComponent, SalaryInInr, SearchCriteria,
} from "@/types/domain";
import { annualFactor, convertToInr, type FxRates } from "@/services/currency/rates";
import { criteriaPhrases } from "@/modules/job-discovery/filter";
import { normalizeText } from "@/modules/job-discovery/text";
import type { CandidateFacts } from "./candidate";
import { canonicalSkill } from "./candidate";
import type { JobRequirements, SeniorityLevel } from "./requirements";

export interface ScoreInput {
  job: {
    title: string;
    description: string | null;
    country: string | null;
    isRemote: boolean;
    postedAt: string | null;
    salaryMin: number | null;
    salaryMax: number | null;
    salaryCurrency: string | null;
    salaryPeriod: string | null;
    salaryText: string | null;
  };
  req: JobRequirements;
  cand: CandidateFacts;
  prefs: JobPreferenceData;
  criteria: SearchCriteria;
  weights: Record<string, number>;
  fx: FxRates | null;
  eligibility: EligibilityStatus;
  resumes?: { id: string; label: string; skills: string[] }[];
}

export interface ScoreResult {
  score: number;
  classification: MatchClass;
  dataConfidence: "high" | "medium" | "low";
  breakdown: MatchBreakdown;
}

const LEVELS: SeniorityLevel[] = ["entry", "junior", "mid", "senior", "lead"];
const LEVEL_LABEL: Record<SeniorityLevel, string> = { entry: "entry level", junior: "junior", mid: "mid-level", senior: "senior", lead: "lead / director" };

const DIRECTION_TERMS = /\b(consult\w*|strateg\w*|transformation|business analy\w*|programme|program|project|operations|sustainab\w*|esg|business development|partnership\w*|marketing|change management|process improvement|pmo|commercial|advisory)\b/i;
const DOMAIN_TERMS = [
  "client", "stakeholder", "marketing", "project", "coordinat", "analys", "report", "strateg", "business development", "research",
  "data", "presentation", "process", "sales", "content", "partnership", "sustainab", "transformation", "operations", "budget",
  "excel", "power bi", "dashboard", "campaign", "proposal", "workshop", "requirements", "kpi", "forecast", "market",
];

function has(text: string, term: string) {
  return new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(text);
}

export function candidateLevel(years: number | null): SeniorityLevel | null {
  if (years === null) return null;
  return years < 1 ? "entry" : years < 3 ? "junior" : years < 6 ? "mid" : years < 9 ? "senior" : "lead";
}

export function classify(score: number): MatchClass {
  return score >= 80 ? "Excellent Match" : score >= 65 ? "Strong Match" : score >= 50 ? "Potential Match" : score >= 35 ? "Stretch Opportunity" : "Poor Match";
}

const NO_RATES: FxRates = { eur: {}, date: "", fetchedAt: "", source: "" };

export function salaryInInr(job: ScoreInput["job"], fx: FxRates | null): SalaryInInr | null {
  if (!job.salaryCurrency || (!job.salaryMin && !job.salaryMax)) return null;
  // INR needs no exchange rate; other currencies need downloaded rates.
  if (!fx && job.salaryCurrency.toUpperCase() !== "INR") return null;
  fx ??= NO_RATES;
  const factor = annualFactor(job.salaryPeriod);
  const mult = factor ?? 1;
  const min = job.salaryMin ? convertToInr(job.salaryMin * mult, job.salaryCurrency, fx) : null;
  const max = job.salaryMax ? convertToInr(job.salaryMax * mult, job.salaryCurrency, fx) : null;
  const any = min ?? max;
  if (!any) return null;
  return {
    original: job.salaryText ?? `${job.salaryCurrency} ${job.salaryMin ?? ""}${job.salaryMax ? `–${job.salaryMax}` : ""}`,
    minInr: min?.inr ?? null,
    maxInr: max?.inr ?? null,
    annualised: !!factor && factor !== 1,
    periodKnown: !!factor,
    rate: any.rate,
    source: any.source,
    date: any.date,
  };
}

function prefsInInr(prefs: JobPreferenceData, fx: FxRates | null): { min: number | null; preferred: number | null } | null {
  const c = prefs.compensation;
  if (c.minimum === null && c.preferred === null) return null;
  const f = annualFactor(c.period) ?? 1;
  if (c.currency === "INR") return { min: c.minimum !== null ? c.minimum * f : null, preferred: c.preferred !== null ? c.preferred * f : null };
  if (!fx) return null;
  const conv = (v: number | null) => (v === null ? null : convertToInr(v * f, c.currency, fx)?.inr ?? null);
  return { min: conv(c.minimum), preferred: conv(c.preferred) };
}

export function scoreJob(input: ScoreInput): ScoreResult {
  const { job, req, cand, prefs, criteria, weights, fx } = input;
  const description = job.description ?? "";
  const comps: MatchComponent[] = [];
  const strengths: string[] = [];
  const gaps: string[] = [];
  const concerns: string[] = [];
  const experienceGaps: string[] = [];
  const add = (key: string, label: string, assessed: boolean, score: number, notes: string[]) =>
    comps.push({ key, label, weight: weights[key] ?? 0, score: Math.round(Math.max(0, Math.min(100, score))), assessed, notes });

  /* 1. Skills */
  const hasSkill = (name: string) => (name === "MBA" ? cand.hasMba : cand.skills.has(canonicalSkill(name)));
  const matching = req.requiredSkills.filter(hasSkill);
  const missing = req.requiredSkills.filter((s) => !hasSkill(s));
  const optMatched = req.optionalSkills.filter(hasSkill);
  const optMissing = req.optionalSkills.filter((s) => !hasSkill(s));
  {
    // Generic soft skills say little about fit, so they count half.
    const SOFT = new Set(["Communication", "Stakeholder management", "Problem solving", "Leadership", "Presentation skills", "Research", "Team management", "Data analysis"]);
    const w = (x: string) => (SOFT.has(x) ? 0.5 : 1);
    const total = req.requiredSkills.reduce((a, x) => a + w(x), 0) + req.optionalSkills.reduce((a, x) => a + 0.4 * w(x), 0);
    if (total === 0) add("skills", "Skills compatibility", false, 0, ["The listing names no recognisable skills to compare."]);
    else {
      const got = matching.reduce((a, x) => a + w(x), 0) + optMatched.reduce((a, x) => a + 0.4 * w(x), 0);
      const notes = [`${matching.length} of ${req.requiredSkills.length} required skills found in your profile${req.optionalSkills.length ? `; ${optMatched.length} of ${req.optionalSkills.length} preferred` : ""}.`];
      const unverified = [...matching, ...optMatched].filter((s) => cand.unverifiedSkills.has(canonicalSkill(s)));
      if (unverified.length) notes.push(`Not yet evidenced by your resume: ${unverified.join(", ")}.`);
      // Few named skills say little about fit: pull the score towards neutral until at least 3 are named.
      const named = req.requiredSkills.length + req.optionalSkills.length;
      const raw = (100 * got) / total;
      const reliability = Math.min(1, named / 3);
      if (reliability < 1) notes.push(`Only ${named} skill${named === 1 ? "" : "s"} named in the listing, so this counts for less.`);
      add("skills", "Skills compatibility", true, 50 + (raw - 50) * reliability, notes);
      if (matching.length) strengths.push(`Has ${matching.length} of the required skills: ${matching.slice(0, 6).join(", ")}`);
      if (missing.length) gaps.push(`Missing required skills: ${missing.slice(0, 8).join(", ")}`);
      if (unverified.length) concerns.push(`Some matching skills (${unverified.slice(0, 4).join(", ")}) are stated but not evidenced by your resume yet.`);
    }
  }

  /* 2. Education */
  {
    const e = req.education;
    const order = ["secondary", "bachelor", "master", "phd"] as const;
    if (!e.level && !e.mbaPreferred) add("education", "Education and qualifications", false, 0, ["No education requirement stated."]);
    else if (!cand.educationLevel) add("education", "Education and qualifications", false, 0, ["No education in your profile to compare."]);
    else {
      const need = e.level ? order.indexOf(e.level) : 1;
      const have = order.indexOf(cand.educationLevel);
      let score = have >= need ? 85 : have === need - 1 ? 40 : 15;
      const fieldMatch = e.fields.some((f) => cand.educationFields.includes(f));
      if (have >= need && (fieldMatch || (e.mbaPreferred && cand.hasMba))) score = 100;
      const notes = [e.evidence ? `Listing: “${e.evidence}”` : "Listing mentions an MBA."];
      if (e.mbaPreferred && cand.hasMba) strengths.push("Your MBA matches the listing's preference for an MBA");
      else if (have >= need) strengths.push("Meets the stated education requirement");
      if (have < need) gaps.push(`Education below the stated requirement (${e.level})`);
      add("education", "Education and qualifications", true, score, notes);
    }
  }

  /* 3. Experience */
  {
    if (req.minYears === null) add("experience", "Relevant experience", false, 0, ["No years of experience stated."]);
    else if (cand.years === null) {
      add("experience", "Relevant experience", false, 0, [`Requires ${req.minYears}+ years. ${cand.yearsBasis}.`]);
      concerns.push(`Experience could not be compared: ${cand.yearsBasis.toLowerCase()}. Review your resume and apply it to your profile.`);
    } else {
      const diff = cand.years - req.minYears;
      const score = diff >= 0 ? 100 : diff >= -1 ? 70 : diff >= -2 ? 45 : diff >= -3 ? 25 : 10;
      const notes = [`Requires ${req.minYears}+ years; your profile shows about ${cand.years} years.`, req.yearsEvidence ? `Listing: “${req.yearsEvidence}”` : ""].filter(Boolean);
      if (diff < 0) experienceGaps.push(`About ${Math.abs(Math.round(diff * 10) / 10)} year(s) short of the stated ${req.minYears}+ years`);
      else strengths.push(`Meets the stated ${req.minYears}+ years of experience`);
      add("experience", "Relevant experience", true, score, notes);
    }
  }

  /* 4. Responsibilities and career direction */
  {
    const phrases = criteriaPhrases(criteria);
    const titleNorm = normalizeText(job.title);
    const stem = (t: string) => (t.length > 6 ? t.slice(0, 6) : t);
    const titleToks = new Set(titleNorm.split(" ").map(stem));
    const phrase = phrases.find((p) => normalizeText(p).split(" ").filter((t) => t.length > 2 && !["and", "the"].includes(t)).every((t) => titleToks.has(stem(t))));
    const titleScore = phrase ? 100 : DIRECTION_TERMS.test(job.title) ? 65 : 20;
    const jobTerms = DOMAIN_TERMS.filter((t) => has(description, t));
    const candText = cand.experienceText;
    const notes = [phrase ? `Title matches your target role “${phrase}”.` : DIRECTION_TERMS.test(job.title) ? "Title is in your broader career direction." : "Title is outside your selected roles."];
    let score = titleScore;
    if (candText.trim().length >= 40 && jobTerms.length >= 3) {
      const shared = jobTerms.filter((t) => has(candText, t));
      const overlap = (100 * shared.length) / jobTerms.length;
      score = 0.5 * titleScore + 0.5 * overlap;
      notes.push(`Your experience covers ${shared.length} of ${jobTerms.length} themes in the role (${shared.slice(0, 5).join(", ")}).`);
    } else {
      notes.push("Responsibilities not compared — your profile has little role detail yet.");
    }
    if (phrase) strengths.push(`Directly aligned with your target role “${phrase}”`);
    add("responsibilities", "Responsibilities and career direction", true, score, notes);
  }

  /* 5. Seniority */
  {
    const jl = req.seniority.level;
    const cl = candidateLevel(cand.years);
    if (!jl) add("seniority", "Seniority compatibility", false, 0, ["Seniority could not be inferred from the listing."]);
    else if (!cl) add("seniority", "Seniority compatibility", false, 0, [`Role appears ${LEVEL_LABEL[jl]} (${req.seniority.signals.join("; ")}). Your own level is unknown until your profile has dated experience.`]);
    else {
      const gap = LEVELS.indexOf(jl) - LEVELS.indexOf(cl);
      const score = gap <= 0 ? 100 : gap === 1 ? 70 : gap === 2 ? 40 : gap === 3 ? 20 : 5;
      if (gap >= 2) gaps.push(`Role appears ${LEVEL_LABEL[jl]}; your experience suggests ${LEVEL_LABEL[cl]}`);
      if (gap <= 0) strengths.push(`Seniority suits your experience (${LEVEL_LABEL[jl]})`);
      add("seniority", "Seniority compatibility", true, score, [`Role appears ${LEVEL_LABEL[jl]}: ${req.seniority.signals.join("; ")}.`, `You: ${LEVEL_LABEL[cl]} (about ${cand.years} years).`]);
    }
  }

  /* 6. Industry */
  {
    const ind = req.industry;
    if (!ind) add("industry", "Industry compatibility", false, 0, ["Industry not identified."]);
    else if (criteria.industries.length) {
      const ok = criteria.industries.includes(ind);
      add("industry", "Industry compatibility", true, ok ? 100 : 40, [ok ? `${ind} is one of your preferred industries.` : `${ind} is not among your preferred industries.`]);
    } else {
      const exp = cand.industries.some((i) => ind.toLowerCase().includes(i) || i.includes(ind.toLowerCase().split(" ")[0]));
      add("industry", "Industry compatibility", true, exp ? 100 : 70, [exp ? `You have experience in ${ind}.` : `${ind} — no industry preference set, so treated as neutral.`]);
    }
  }

  /* 7. Location */
  {
    const c = job.country;
    const pref = c ? criteria.preferredCountries.indexOf(c) : -1;
    const notes: string[] = [];
    let score: number | null = null;
    if (input.eligibility === "remote_accepts_you") { score = 90; notes.push("Remote and open to applicants in your country."); }
    else if (input.eligibility === "remote_restricted") { score = 15; notes.push("Remote, but restricted to applicants elsewhere."); }
    else if (c && criteria.excludedCountries.includes(c)) { score = 0; notes.push("In a country you excluded."); }
    else if (c && pref >= 0) { score = Math.max(80, 100 - pref * 5); notes.push(`In your preferred countries (priority ${pref + 1}).`); }
    else if (c && prefs.workAuthorisation.currentCountries.includes(c)) { score = 95; notes.push("In a country where you can already work."); }
    else if (c && (criteria.worldwide || criteria.includeCountries.includes(c))) { score = 75; notes.push("Within your search area."); }
    else if (c) { score = 40; notes.push("Outside your selected countries."); }
    if (score === null) add("location", "Location compatibility", false, 0, ["Location not determined."]);
    else add("location", "Location compatibility", true, score, notes);
  }

  /* 8. Compensation and career growth (balanced; undisclosed pay is never penalised) */
  const salaryInr = salaryInInr(job, fx);
  {
    const notes: string[] = [];
    const parts: number[] = [];
    const target = prefsInInr(prefs, fx);
    if (salaryInr && target && salaryInr.periodKnown) {
      const top = salaryInr.maxInr ?? salaryInr.minInr!;
      const s = target.preferred !== null && top >= target.preferred ? 100 : target.min !== null && top >= target.min ? 75 : target.min !== null ? 30 : 70;
      parts.push(s);
      notes.push(`Pay up to ₹${Math.round(top).toLocaleString("en-IN")} a year vs your ${target.preferred !== null ? `preferred ₹${Math.round(target.preferred).toLocaleString("en-IN")}` : `minimum ₹${Math.round(target.min!).toLocaleString("en-IN")}`}.`);
      if (s >= 75) strengths.push("Disclosed pay meets your expectations");
      if (s === 30) concerns.push("Disclosed pay is below your minimum");
    } else if (!salaryInr) notes.push("Pay not disclosed — not counted against the role.");
    else notes.push("Pay disclosed, but your salary expectations are not set (Job Preferences).");
    if (req.growthSignals.length) {
      parts.push(Math.min(100, 55 + req.growthSignals.length * 15));
      notes.push(`Growth signals: ${req.growthSignals.join(", ")}.`);
      strengths.push(`Offers ${req.growthSignals.slice(0, 3).join(", ")}`);
    }
    if (parts.length) add("compensationGrowth", "Compensation and career growth", true, parts.reduce((a, b) => a + b, 0) / parts.length, notes);
    else add("compensationGrowth", "Compensation and career growth", false, 0, notes.length ? notes : ["No pay or growth information to assess."]);
  }

  /* overall */
  const assessed = comps.filter((c) => c.assessed && c.weight > 0);
  const totalWeight = comps.reduce((a, c) => a + c.weight, 0) || 1;
  const assessedW = assessed.reduce((a, c) => a + c.weight, 0);
  const raw = assessedW ? assessed.reduce((a, c) => a + c.score * c.weight, 0) / assessedW : 0;
  const assessedWeight = Math.round((100 * assessedW) / totalWeight);
  // A score built from few factors is pulled towards neutral (50) in proportion to what is missing,
  // so thin listings cannot outrank well-evidenced ones.
  const coverage = Math.min(1, assessedWeight / 75);
  const score = assessedW ? Math.round(50 + (raw - 50) * coverage) : 0;
  if (assessedW && coverage < 1) concerns.push(`Only ${assessedWeight}% of the scoring could be assessed, so the score is moderated towards neutral (unmoderated: ${Math.round(raw)}).`);
  const dataConfidence: ScoreResult["dataConfidence"] = assessedWeight >= 75 && description.length >= 600 ? "high" : assessedWeight >= 50 && description.length >= 200 ? "medium" : "low";
  let classification = classify(score);
  if (dataConfidence === "low" && (classification === "Excellent Match" || classification === "Strong Match")) {
    classification = "Potential Match";
    concerns.push("Score is based on limited information, so it is capped at Potential Match.");
  } else if (dataConfidence === "medium" && classification === "Excellent Match") {
    classification = "Strong Match";
    concerns.push("Some factors could not be assessed, so the class is capped at Strong Match.");
  }

  if (cand.usedResumeFallback) concerns.push("Experience and skills were read from your primary resume because your profile has no work history yet. Review it in Resume Library and save it to your profile.");
  // Large seniority or experience gaps make a role a stretch whatever the other factors say.
  {
    const jl = req.seniority.level;
    const cl = candidateLevel(cand.years);
    const levelGap = jl && cl ? LEVELS.indexOf(jl) - LEVELS.indexOf(cl) : 0;
    const yearsGap = req.minYears !== null && cand.years !== null ? req.minYears - cand.years : 0;
    if ((levelGap >= 2 || yearsGap >= 3) && ["Excellent Match", "Strong Match", "Potential Match"].includes(classification)) {
      classification = "Stretch Opportunity";
      concerns.push(levelGap >= 2
        ? `The role appears ${LEVEL_LABEL[jl!]} — ${levelGap} levels above your experience — so it is classed as a stretch.`
        : `The role asks for ${req.minYears}+ years, about ${Math.round(yearsGap)} more than you have, so it is classed as a stretch.`);
    }
  }
  if (job.postedAt && Date.now() - new Date(job.postedAt).getTime() > 60 * 86_400_000) concerns.push("Posted more than 60 days ago — check it is still open.");
  const eligibilityConcern: Partial<Record<EligibilityStatus, string>> = {
    restricted: "Restricted to citizens or cleared candidates.",
    not_eligible: "The listing says it will not sponsor; you would need existing work rights.",
    sponsorship_unconfirmed: "You would need visa sponsorship, which the listing does not mention.",
    remote_restricted: "Remote applicants must be in other locations.",
    unknown: "Your eligibility to work in this role is unclear.",
  };
  if (eligibilityConcern[input.eligibility]) concerns.push(eligibilityConcern[input.eligibility]!);

  /* resume recommendation */
  let recommendedResume: MatchBreakdown["recommendedResume"] = null;
  const wanted = [...req.requiredSkills, ...req.optionalSkills].map(canonicalSkill);
  if (input.resumes && input.resumes.length > 1 && wanted.length) {
    const ranked = input.resumes.map((r) => {
      const set = new Set(r.skills.map(canonicalSkill));
      return { r, n: wanted.filter((w) => set.has(w)).length };
    }).sort((a, b) => b.n - a.n);
    if (ranked[0].n > 0 && ranked[0].n > (ranked[1]?.n ?? 0)) {
      recommendedResume = { id: ranked[0].r.id, label: ranked[0].r.label, reason: `Mentions ${ranked[0].n} of the ${wanted.length} skills this role asks for — more than your other resumes.` };
    }
  }

  const blocked = input.eligibility === "restricted" || input.eligibility === "not_eligible" || input.eligibility === "remote_restricted";
  const needsSponsor = input.eligibility.startsWith("sponsorship") || input.eligibility === "unknown";
  const nextStep = blocked
    ? "Not open to you as listed. Look for the same employer's roles in India or remote roles open to India-based applicants."
    : classification === "Excellent Match" || classification === "Strong Match"
      ? needsSponsor ? "Strong professional fit — confirm visa sponsorship or remote eligibility with the recruiter, then tailor your application." : "Shortlist it and tailor your application to the matching skills and experience above."
      : classification === "Potential Match"
        ? `Worth considering. ${missing.length ? `Address the gaps (${missing.slice(0, 3).join(", ")}) in your application` : "Read the full listing to confirm fit"} before applying.`
        : classification === "Stretch Opportunity"
          ? "A stretch. Apply only if you can make a strong case for the gaps, or look for a more junior role at this employer."
          : "Low fit for your profile. Skip unless the employer itself interests you — then consider a direct approach.";

  return {
    score,
    classification,
    dataConfidence,
    breakdown: {
      components: comps,
      matchingSkills: matching,
      missingSkills: missing,
      optionalSkillsMatched: optMatched,
      optionalSkillsMissing: optMissing,
      strengths: [...new Set(strengths)],
      gaps: [...new Set(gaps)],
      concerns: [...new Set(concerns)],
      nextStep,
      experienceGaps,
      requiredYears: req.minYears,
      candidateYears: cand.years,
      inferredSeniority: req.seniority.level ? LEVEL_LABEL[req.seniority.level] : null,
      seniorityEvidence: req.seniority.signals,
      salaryInr,
      recommendedResume,
      assessedWeight,
    },
  };
}
