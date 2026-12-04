import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractSalary } from "@/modules/job-intelligence/salary";
import { annualFactor, convertToInr, parseEcbXml, rateToInr } from "@/services/currency/rates";
import { extractRequirements } from "@/modules/job-intelligence/requirements";
import { candidateFacts, canonicalSkill, experienceYears, parseMonth } from "@/modules/job-intelligence/candidate";
import { assessEligibility } from "@/modules/job-intelligence/eligibility";
import { classify, scoreJob, type ScoreInput } from "@/modules/job-intelligence/scoring";
import { defaultJobPreference, defaultSearchCriteria, DEFAULT_MATCH_WEIGHTS, emptyProfile } from "@/modules/candidate/defaults";
import type { CandidateProfileData } from "@/types/domain";

process.env.CAREER_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "career-intel-"));

const ECB = `<gesmes:Envelope><Cube><Cube time='2026-12-03'><Cube currency='USD' rate='1.0827'/><Cube currency='GBP' rate='0.83400'/><Cube currency='INR' rate='100.6625'/></Cube></Cube></gesmes:Envelope>`;
const fx = parseEcbXml(ECB, new Date("2026-12-04T00:00:00Z"));

describe("salary extraction (only explicit pay)", () => {
  it.each([
    ["The base salary range for this role is $87,069-$124,385 per year.", { min: 87069, max: 124385, currency: "USD", period: "annual" }],
    ["Salary: £45,000 – £55,000 per annum plus bonus", { min: 45000, max: 55000, currency: "GBP", period: "annual" }],
    ["Compensation: USD 120k–150k", { min: 120000, max: 150000, currency: "USD", period: null }],
    ["CTC: ₹12 LPA", { min: 1200000, max: null, currency: "INR", period: "annual" }],
    ["Monthly salary AED 15,000 - 18,000", { min: 15000, max: 18000, currency: "AED", period: "monthly" }],
  ])("%s", (text, expected) => {
    expect(extractSalary(text)).toMatchObject(expected);
  });
  it("ignores money that is not pay", () => {
    expect(extractSalary("We raised $50M in Series B and serve 2,000 customers.")).toBeNull();
    expect(extractSalary("Manage a $2,000,000 marketing budget.")).toBeNull();
    expect(extractSalary("Competitive salary and benefits.")).toBeNull();
  });
});

describe("currency conversion", () => {
  it("converts with ECB cross rates and labels the source and date", () => {
    const c = convertToInr(100, "USD", fx)!;
    expect(c.rate).toBeCloseTo(100.6625 / 1.0827, 4);
    expect(c.date).toBe("2026-12-03");
    expect(c.source).toMatch(/European Central Bank/);
  });
  it("uses official USD pegs for Gulf currencies", () => {
    const aed = rateToInr("AED", fx)!;
    expect(aed.rate).toBeCloseTo(100.6625 / 1.0827 / 3.6725, 4);
    expect(aed.source).toMatch(/peg/);
    expect(rateToInr("XYZ", fx)).toBeNull();
  });
  it("annualises pay periods as written by sources", () => {
    expect(annualFactor("monthly")).toBe(12);
    expect(annualFactor("per-hour-wage")).toBe(2080);
    expect(annualFactor("per-year-salary")).toBe(1);
    expect(annualFactor(null)).toBeNull();
  });
});

describe("requirement extraction", () => {
  const description = `About us
We are a consulting firm founded 25 years ago.
Requirements
• 3+ years of experience in management consulting
• Bachelor's degree in Business or Engineering; MBA preferred
• Strong stakeholder management and Microsoft Excel skills
Nice to have
• Power BI and SQL
What we offer
• Structured training and mentorship`;
  const r = extractRequirements({ title: "Consultant", description });

  it("separates required and preferred skills", () => {
    expect(r.requiredSkills).toEqual(expect.arrayContaining(["Stakeholder management", "Microsoft Excel"]));
    expect(r.optionalSkills).toEqual(expect.arrayContaining(["Power BI", "SQL"]));
    expect(r.requiredSkills).not.toContain("Power BI");
  });
  it("reads required years, ignoring company history", () => {
    expect(r.minYears).toBe(3);
    expect(extractRequirements({ title: "Analyst", description: "Founded over 30 years of experience in banking." }).minYears).toBeNull();
  });
  it("reads education and MBA preference", () => {
    expect(r.education).toMatchObject({ level: "bachelor", mbaPreferred: true });
    expect(r.education.fields).toEqual(expect.arrayContaining(["business", "engineering"]));
  });
  it("judges seniority from experience and responsibilities before title", () => {
    expect(r.seniority.level).toBe("mid"); // 3+ years
    expect(extractRequirements({ title: "Analyst", description: "Requirements\n• 6+ years of experience\n• Manage a team of 6 analysts" }).seniority.level).toBe("senior");
    expect(extractRequirements({ title: "Senior Associate", description: "Requirements\n• 1-2 years of experience" }).seniority.level).toBe("junior");
    expect(extractRequirements({ title: "Graduate Analyst", description: "Join our graduate programme." }).seniority.level).toBe("entry");
  });
  it("finds growth signals", () => {
    expect(r.growthSignals).toEqual(expect.arrayContaining(["training provided", "mentorship"]));
  });
});

const profile = (p: Partial<CandidateProfileData> = {}): CandidateProfileData => ({ ...emptyProfile(), ...p });

describe("candidate facts", () => {
  it("parses resume dates", () => {
    const now = new Date("2026-12-04T00:00:00Z");
    expect(parseMonth("Jan 2024", now)).toBe(2024 * 12);
    expect(parseMonth("06/2022", now)).toBe(2022 * 12 + 5);
    expect(parseMonth("Present", now)).toBe(2026 * 12 + 11);
    expect(parseMonth("", now)).toBeNull();
  });
  it("merges overlapping roles and flags year-only dates as approximate", () => {
    const base = { source: "resume" as const, company: "", location: "", responsibilities: [], achievements: [] };
    const p = profile({ experience: [
      { ...base, id: "1", title: "A", startDate: "Jan 2024", endDate: "Dec 2024", isCurrent: false },
      { ...base, id: "2", title: "B", startDate: "Jun 2024", endDate: "Jun 2025", isCurrent: false },
    ] });
    expect(experienceYears(p).years).toBe(1.5);
    expect(experienceYears(p).approximate).toBe(false);
    const q = profile({ experience: [{ ...base, id: "3", title: "C", startDate: "2023", endDate: "2025", isCurrent: false }] });
    expect(experienceYears(q).approximate).toBe(true);
  });
  it("prefers your confirmed total, and falls back to the resume only when the profile has no roles", () => {
    const base = { source: "resume" as const, company: "", location: "", responsibilities: ["Managed client accounts"], achievements: [] };
    const resume = profile({ experience: [{ ...base, id: "r", title: "Executive", startDate: "Jan 2024", endDate: "Jan 2025", isCurrent: false }], skills: [{ id: "s", source: "resume", name: "Power BI", category: "software" }] });
    const saved = profile({ skills: [{ id: "x", source: "user_stated", name: "Power BI", category: "software" }] });
    const f = candidateFacts(saved, resume);
    expect(f.usedResumeFallback).toBe(true);
    expect(f.years).toBeCloseTo(1.1, 1);
    expect(f.unverifiedSkills.has("power bi")).toBe(false); // evidenced by the resume
    expect(candidateFacts({ ...saved, experienceYearsConfirmed: 1.5 }, resume).years).toBe(1.5);
    expect(candidateFacts(saved, null).years).toBeNull();
  });
  it("canonicalises skill wording", () => {
    expect(canonicalSkill("MS Excel")).toBe("microsoft excel");
    expect(canonicalSkill("PowerBI")).toBe("power bi");
  });
});

describe("eligibility (separate from the score)", () => {
  const auth = defaultJobPreference().workAuthorisation;
  const j = (p: Partial<Parameters<typeof assessEligibility>[0]>) => ({ country: null, isRemote: false, remoteRestrictions: null, sponsorshipStatus: "not_mentioned", ...p });
  it("classifies each case without assuming", () => {
    expect(assessEligibility(j({ country: "IN" }), auth).status).toBe("eligible_home");
    expect(assessEligibility(j({ country: "GB" }), auth).status).toBe("sponsorship_unconfirmed");
    expect(assessEligibility(j({ country: "GB", sponsorshipStatus: "sponsorship_offered" }), auth).status).toBe("sponsorship_offered");
    expect(assessEligibility(j({ country: "GB", sponsorshipStatus: "sponsorship_unavailable" }), auth).status).toBe("not_eligible");
    expect(assessEligibility(j({ country: "US", sponsorshipStatus: "citizenship_restricted" }), auth).status).toBe("restricted");
    expect(assessEligibility(j({ isRemote: true }), auth).status).toBe("unknown");
    expect(assessEligibility(j({ isRemote: true, remoteRestrictions: ["India"] }), auth).status).toBe("remote_accepts_you");
    expect(assessEligibility(j({ isRemote: true, remoteRestrictions: ["Spain"] }), auth).status).toBe("remote_restricted");
  });
  it("honours an unexpired extra authorisation only", () => {
    const withAu = { ...auth, otherAuthorisations: [{ country: "AU", basis: "Graduate visa", validUntil: "2099-01-01" }] };
    expect(assessEligibility(j({ country: "AU" }), withAu).status).toBe("eligible_other");
    const expired = { ...auth, otherAuthorisations: [{ country: "AU", basis: "Graduate visa", validUntil: "2020-01-01" }] };
    expect(assessEligibility(j({ country: "AU" }), expired).status).toBe("sponsorship_unconfirmed");
  });
});

describe("scoring", () => {
  const description = `Requirements
• 1+ years of experience in business analysis or consulting
• Bachelor's degree; MBA preferred
• Microsoft Excel, Power BI and stakeholder management
Responsibilities
• Work with clients and stakeholders on data analysis, reporting and process improvement projects
• Prepare presentations and dashboards
We offer structured training, mentorship and career progression.
`.repeat(3);
  const cand = candidateFacts(profile({
    education: [{ id: "e", source: "resume", degree: "Master of Business Administration", institution: "RMIT University", location: "", startDate: "", endDate: "", status: "completed" }],
    experience: [{ id: "x", source: "resume", title: "Client Relations Executive", company: "Acme", location: "", startDate: "Jan 2024", endDate: "Present", isCurrent: true, responsibilities: ["Managed client relationships and stakeholder reporting", "Data analysis in Excel and Power BI dashboards", "Coordinated projects and presentations"], achievements: [] }],
    skills: ["Microsoft Excel", "Power BI", "Stakeholder management", "Business analysis"].map((name, i) => ({ id: String(i), source: "resume" as const, name, category: "business" as const })),
  }), null);
  const input = (over: Partial<ScoreInput> = {}): ScoreInput => ({
    job: { title: "Business Analyst", description, country: "IN", isRemote: false, postedAt: null, salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salaryText: null },
    req: extractRequirements({ title: "Business Analyst", description }),
    cand, prefs: defaultJobPreference(), criteria: { ...defaultSearchCriteria(), categories: ["business-analysis"] },
    weights: DEFAULT_MATCH_WEIGHTS, fx, eligibility: "eligible_home", ...over,
  });

  it("rates a well-aligned role highly with an explanation", () => {
    const r = scoreJob(input());
    expect(r.score).toBeGreaterThanOrEqual(80);
    expect(r.classification).toBe("Excellent Match");
    expect(r.dataConfidence).toBe("high");
    expect(r.breakdown.matchingSkills).toEqual(expect.arrayContaining(["Microsoft Excel", "Power BI"]));
    expect(r.breakdown.strengths.join(" ")).toMatch(/MBA/);
    expect(r.breakdown.nextStep).toMatch(/tailor/i);
  });

  it("never rates a role Excellent when you are short of its stated years", () => {
    const longer = description.replaceAll("1+ years", "5 years");
    const r = scoreJob(input({ cand: { ...cand, years: 4 }, req: extractRequirements({ title: "Business Analyst", description: longer }) }));
    expect(r.classification).not.toBe("Excellent Match");
    expect(r.breakdown.concerns.join(" ")).toMatch(/capped at Strong Match|stretch/);
  });

  it("classifies the role family and credits transferable skills only from skills you have", () => {
    const req = extractRequirements({ title: "Business Analyst", description: description + "\nRequirements\n• Tableau\n" });
    const r = scoreJob(input({ req }));
    expect(r.breakdown.roleFamily).toBe("Business analysis");
    expect(r.breakdown.transferableSkills).toEqual(expect.arrayContaining([{ wanted: "Tableau", from: "Power BI" }]));
    const none = scoreJob(input({ req, cand: { ...cand, skills: new Map([["microsoft excel", "Microsoft Excel"]]) } }));
    expect((none.breakdown.transferableSkills ?? []).some((t) => t.from === "Power BI")).toBe(false);
  });

  it("forces an unrelated profession to Poor Match whatever the other factors say", () => {
    const d = "Requirements\n• Registered nurse licence\n• Patient care and stakeholder communication\n• Microsoft Excel for rota planning\nResponsibilities\n• Deliver patient care on the ward\n".repeat(3);
    const r = scoreJob(input({ job: { ...input().job, title: "Registered Nurse", description: d }, req: extractRequirements({ title: "Registered Nurse", description: d }) }));
    expect(r.classification).toBe("Poor Match");
    expect(r.breakdown.concerns.join(" ")).toMatch(/different profession/);
  });

  it("caps post-MBA roles at Stretch when you lack the pre-MBA experience they expect", () => {
    const d = "Requirements\n• MBA from a leading business school\n• At least 3 years of professional experience prior to your MBA\n• Stakeholder management and Microsoft Excel\nResponsibilities\n• Lead client workstreams in strategy engagements\n".repeat(3);
    const req = extractRequirements({ title: "Post-MBA Associate", description: d });
    expect(req.postMba).toBe(true);
    const r = scoreJob(input({ job: { ...input().job, title: "Post-MBA Associate", description: d }, req, cand: { ...cand, years: 0 } }));
    expect(["Stretch Opportunity", "Poor Match"]).toContain(r.classification);
  });

  it("reads entry-level wording as entry seniority and treats 'X or Y' as one requirement", () => {
    const d = "Graduate programme for recent graduates.\nRequirements\n• Power BI or Tableau\n• Microsoft Excel\nResponsibilities\n• Support client analysis\n";
    const req = extractRequirements({ title: "Graduate Analyst", description: d });
    expect(req.entryLevel).toBe(true);
    expect(req.seniority.level).toBe("entry");
    expect(req.alternatives.some((g) => g.includes("Power BI") && g.includes("Tableau"))).toBe(true);
    const r = scoreJob(input({ job: { ...input().job, title: "Graduate Analyst", description: d }, req }));
    expect(r.breakdown.missingSkills).not.toContain("Tableau"); // Power BI satisfies the group
  });

  it("keeps eligibility out of the professional score", () => {
    const a = scoreJob(input());
    const b = scoreJob(input({ eligibility: "not_eligible" }));
    expect(b.score).toBe(a.score);
    expect(b.breakdown.nextStep).toMatch(/Not open to you/);
    expect(b.breakdown.concerns.join(" ")).toMatch(/will not sponsor/);
  });

  it("penalises seniority and experience gaps", () => {
    const senior = "Requirements\n• 10+ years of experience leading consulting teams\n• Manage a team of 8 consultants\n• Microsoft Excel and stakeholder management\n".repeat(4);
    const r = scoreJob(input({ job: { ...input().job, title: "Director, Strategy", description: senior }, req: extractRequirements({ title: "Director, Strategy", description: senior }) }));
    expect(r.score).toBeLessThan(65);
    expect(r.breakdown.experienceGaps?.length).toBe(1);
    expect(r.breakdown.components.find((c) => c.key === "seniority")!.score).toBeLessThanOrEqual(40); // lead role vs ~3 years (mid)
  });

  it("excludes unassessable components instead of guessing, and caps the class on thin data", () => {
    const thin = "Great opportunity. Apply now.";
    const r = scoreJob(input({ job: { ...input().job, description: thin, country: null }, req: extractRequirements({ title: "Business Analyst", description: thin }) }));
    expect(r.breakdown.components.filter((c) => !c.assessed).map((c) => c.key)).toEqual(expect.arrayContaining(["skills", "experience", "education"]));
    expect(r.dataConfidence).toBe("low");
    expect(["Potential Match", "Stretch Opportunity", "Poor Match"]).toContain(r.classification);
  });

  it("damps the skill score when a listing names very few skills", () => {
    const one = "Requirements\n• Microsoft Excel\n";
    const r = scoreJob(input({ req: extractRequirements({ title: "Business Analyst", description: one }) }));
    expect(r.breakdown.components.find((c) => c.key === "skills")!.score).toBeLessThan(100);
  });

  it("uses salary only when disclosed and never penalises undisclosed pay", () => {
    const prefs = defaultJobPreference();
    prefs.compensation.minimum = 800000;
    prefs.compensation.preferred = 1200000;
    const low = scoreJob(input({ prefs, job: { ...input().job, salaryMin: 300000, salaryMax: 400000, salaryCurrency: "INR", salaryPeriod: "annual" } }));
    expect(low.breakdown.concerns.join(" ")).toMatch(/below your minimum/);
    const none = scoreJob(input({ prefs }));
    expect(none.breakdown.components.find((c) => c.key === "compensationGrowth")!.notes.join(" ")).toMatch(/not counted against/);
    const usd = scoreJob(input({ prefs, job: { ...input().job, salaryMin: 60000, salaryMax: 80000, salaryCurrency: "USD", salaryPeriod: "annual" } }));
    expect(usd.breakdown.salaryInr?.minInr).toBe(Math.round(60000 * (100.6625 / 1.0827)));
  });

  it("respects configurable weights", () => {
    const skillsOnly = Object.fromEntries(Object.keys(DEFAULT_MATCH_WEIGHTS).map((k) => [k, k === "skills" ? 100 : 0]));
    const r = scoreJob(input({ weights: skillsOnly }));
    expect(r.score).toBe(r.breakdown.components.find((c) => c.key === "skills")!.score);
  });

  it("classes a role far above your level as a stretch, without rejecting it", () => {
    const d = "Requirements\n• Microsoft Excel, Power BI and stakeholder management\n• Work with clients on data analysis and reporting\n".repeat(5);
    const junior = candidateFacts({ ...profile(), experienceYearsConfirmed: 1.5, skills: cand.skills.size ? [...cand.skills.values()].map((name, i) => ({ id: String(i), source: "resume" as const, name, category: "business" as const })) : [] }, null);
    const r = scoreJob(input({ cand: junior, job: { ...input().job, title: "Principal Consultant (Senior Manager)", description: d }, req: extractRequirements({ title: "Principal Consultant (Senior Manager)", description: d }) }));
    expect(r.classification).toBe("Stretch Opportunity");
    expect(r.score).toBeGreaterThan(0);
    expect(r.breakdown.concerns.join(" ")).toMatch(/levels above your experience/);
  });

  it("maps scores to classes", () => {
    expect([classify(85), classify(70), classify(55), classify(40), classify(10)]).toEqual(["Excellent Match", "Strong Match", "Potential Match", "Stretch Opportunity", "Poor Match"]);
  });
});

describe("rescoring stored jobs", () => {
  it("scores, extracts written pay, sets eligibility and expires past deadlines", async () => {
    const store = await import("@/modules/job-discovery/store");
    const svc = await import("@/modules/job-intelligence/service");
    const q = await import("@/modules/job-discovery/jobs-query");
    const base = {
      sourceUrl: "https://x.test", applicationUrl: null, location: null, city: null, isRemote: false, remoteRestrictions: null,
      workArrangement: null, employmentType: null, seniority: null, salaryMin: null, salaryMax: null, salaryCurrency: null,
      salaryPeriod: null, salaryText: null, postedAt: null, postedAtField: null, department: null, fromEmployerSystem: true,
    };
    const r = store.storeJobs({ sourceKey: "ats-greenhouse", unitKey: "greenhouse:t", sessionId: null, authorisedCountries: ["IN"], jobs: [
      { ...base, externalId: "a", title: "Business Analyst", companyName: "Alpha", country: "GB", deadline: null, description: "Salary: £40,000 - £48,000 per annum. Requirements: Microsoft Excel." },
      { ...base, externalId: "b", title: "Strategy Analyst", companyName: "Beta", country: "IN", deadline: "2020-01-01T00:00:00.000Z", description: "Closed role." },
    ] });
    const res = svc.rescoreJobs();
    expect(res.scored).toBe(2);
    const a = q.getJobDetail(r.jobIds[0])!.job;
    expect(a).toMatchObject({ salaryMin: 40000, salaryMax: 48000, salaryCurrency: "GBP", salaryState: "disclosed", eligibilityStatus: "sponsorship_unconfirmed" });
    expect(svc.getMatch(r.jobIds[0])?.classification).toBeTruthy();
    expect(q.getJobDetail(r.jobIds[1])!.job.verificationStatus).toBe("expired");
    expect(q.listJobs({ sort: "match", status: "all" }).items[0].matchScore).not.toBeNull();
  });
});
