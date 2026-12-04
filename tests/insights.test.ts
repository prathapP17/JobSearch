import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { skillsGap } from "@/modules/insights/skills-gap";
import { careerPaths } from "@/modules/insights/career-paths";
import { interviewPrep, roleResponsibilities, starFor } from "@/modules/insights/interview";
import { ALL_RESOURCES, guidanceFor } from "@/modules/insights/resources";
import { extractRequirements } from "@/modules/job-intelligence/requirements";
import { candidateFacts } from "@/modules/job-intelligence/candidate";
import { emptyProfile } from "@/modules/candidate/defaults";
import type { ExperienceEntry } from "@/types/domain";

process.env.CAREER_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "career-ins-"));

const role = (p: Partial<ExperienceEntry>): ExperienceEntry => ({
  id: "r", source: "resume", title: "Client Relations Executive", company: "Acme", location: "", startDate: "Jan 2024", endDate: "Present", isCurrent: true,
  responsibilities: [], achievements: [], ...p,
});

describe("chart helpers", () => {
  it("assigns role categories with the search's title rules", async () => {
    const { jobCategory } = await import("@/modules/insights/analytics");
    expect(jobCategory("Senior Business Analyst")).toBe("business-analysis");
    expect(jobCategory("ESG Analyst")).toBe("sustainability");
    expect(jobCategory("Staff Software Engineer")).toBe("other");
  });
  it("builds sequential bins and real country shapes", async () => {
    const { binsFor, mapShapes } = await import("@/components/charts/world-map-data");
    expect(binsFor([0, 1, 1, 2])).toEqual([1, 2]);
    expect(binsFor([1, 2, 3, 4, 5, 6, 10, 20, 40, 80]).length).toBe(5);
    const m = mapShapes();
    expect(m.shapes.length).toBeGreaterThan(150);
    const ccs = new Set(m.shapes.map((s) => s.cc));
    for (const cc of ["IN", "AE", "SG", "GB", "US", "AU", "DE"]) {
      if (cc === "SG") continue; // too small for the 1:110m outlines — shown as a marker instead
      expect(ccs.has(cc)).toBe(true);
    }
    const markers = new Set(m.markers.map((x) => x.cc));
    expect(markers.has("SG")).toBe(true);
    expect(markers.has("HK")).toBe(true);
    for (const mk of m.markers) { expect(mk.x).toBeGreaterThan(0); expect(mk.x).toBeLessThan(m.width); }
  });
});

describe("analytics (database)", () => {
  it("counts, filters and reports sample sizes from stored data only", async () => {
    const store = await import("@/modules/job-discovery/store");
    const intel = await import("@/modules/job-intelligence/service");
    const apps = await import("@/modules/applications/service");
    const { analytics } = await import("@/modules/insights/analytics");
    const base = {
      sourceUrl: "https://x.test", applicationUrl: null, location: null, city: null, isRemote: false, remoteRestrictions: null, workArrangement: null,
      employmentType: null, seniority: null, salaryCurrency: null, salaryPeriod: null, salaryText: null, postedAt: null, postedAtField: null,
      deadline: null, department: null, fromEmployerSystem: true, description: "Requirements: Microsoft Excel and stakeholder management.",
    };
    const r = store.storeJobs({ sourceKey: "ats-greenhouse", unitKey: "greenhouse:a", sessionId: null, authorisedCountries: ["IN"], jobs: [
      { ...base, externalId: "1", title: "Business Analyst", companyName: "A1", country: "IN", salaryMin: 1000000, salaryMax: 1400000, salaryCurrency: "INR", salaryPeriod: "annual" },
      { ...base, externalId: "2", title: "ESG Analyst", companyName: "A2", country: "AE", salaryMin: null, salaryMax: null },
      { ...base, externalId: "3", title: "Software Engineer", companyName: "A3", country: "AE", salaryMin: null, salaryMax: null },
    ] });
    intel.rescoreJobs();
    const a = analytics();
    expect(a.sampleSize).toBe(3);
    expect(a.byCountry).toEqual([{ key: "AE", label: "AE", n: 2 }, { key: "IN", label: "IN", n: 1 }]);
    expect(a.salarySample).toBe(1);
    expect(a.salary.find((b) => b.n === 1)?.label).toBe("₹10–20 L");
    expect(a.period).not.toBeNull();
    expect(analytics({ country: "AE" }).sampleSize).toBe(2);
    expect(analytics({ category: "sustainability" }).sampleSize).toBe(1);
    expect(analytics({ salary: "disclosed" }).sampleSize).toBe(1);
    expect(a.sources[0].name).toBe("Greenhouse job boards");

    const app = apps.trackJob(r.jobIds[0]);
    apps.addInteraction(app.id, { type: "email", direction: "outbound", occurredAt: "", summary: "Sent email", content: "", contactId: "" });
    expect(analytics().response).toEqual({ contacted: 1, replied: 0 });
    apps.addInteraction(app.id, { type: "email", direction: "inbound", occurredAt: "", summary: "Reply", content: "", contactId: "" });
    expect(analytics().response).toEqual({ contacted: 1, replied: 1 });
    expect(analytics().sources[0].tracked).toBe(1);
  });
});

describe("skills gap", () => {
  const job = (id: string, d: string, cls = "Strong Match") => ({ id, title: "Analyst", discoveredAt: "2026-12-01T00:00:00Z", cls, req: extractRequirements({ title: "Analyst", description: d }) });
  const jobs = [
    job("1", "Requirements\n• SQL and Power BI\n• Stakeholder management\nNice to have\n• Tableau"),
    job("2", "Requirements\n• SQL and Microsoft Excel\nPreferred\n• Tableau"),
    job("3", "Requirements\n• Python", "Poor Match"),
  ];
  const p = emptyProfile();
  p.skills = [
    { id: "a", source: "resume", name: "Power BI", category: "software" },
    { id: "b", source: "user_stated", name: "Microsoft Excel", category: "software" },
    { id: "c", source: "resume", name: "Stakeholder management", category: "business" },
  ];
  p.experience = [role({ responsibilities: ["Built Power BI dashboards for the sales team"] })];
  const g = skillsGap(jobs, candidateFacts(p, null));
  const by = Object.fromEntries(g.rows.map((r) => [r.skill, r]));

  it("uses only relevant vacancies and reports the sample", () => {
    expect(g.relevantJobs).toBe(2);
    expect(by.Python).toBeUndefined();
    expect(by.SQL).toMatchObject({ jobs: 2, share: 100, required: 2, cls: "missing" });
  });
  it("classifies evidence honestly", () => {
    expect(by["Power BI"].cls).toBe("demonstrated");
    expect(by["Microsoft Excel"].cls).toBe("needs_evidence"); // stated only
    expect(by["Stakeholder management"].cls).toBe("needs_evidence"); // listed but not shown in any role
    expect(by.Tableau.cls).toBe("optional");
  });
  it("attaches free resources and a project to gaps, not to strengths", () => {
    expect(by["Power BI"].guidance).toBeNull();
    expect(by.SQL.guidance!.resources.length).toBeGreaterThan(0);
    expect(guidanceFor("something unusual").resources.length).toBeGreaterThan(0);
    for (const res of Object.values(ALL_RESOURCES)) expect(res.url).toMatch(/^https:\/\//);
  });
});

describe("career paths", () => {
  it("adds evidence from your vacancies and an estimated position", () => {
    const jobs = [
      { id: "1", title: "Business Analyst", discoveredAt: "", cls: null, req: extractRequirements({ title: "Business Analyst", description: "Requirements\n• 1+ years of experience in analysis" }) },
      { id: "2", title: "Business Analyst - Payments", discoveredAt: "", cls: null, req: extractRequirements({ title: "Business Analyst", description: "Requirements\n• 3+ years of experience" }) },
      { id: "3", title: "Senior Business Analyst", discoveredAt: "", cls: null, req: extractRequirements({ title: "Senior Business Analyst", description: "Requirements\n• 5+ years of experience" }) },
    ];
    const tracks = careerPaths(jobs, 1.5);
    const ba = tracks.find((t) => t.id === "analysis")!;
    expect(ba.stages[0]).toMatchObject({ youAreHere: true, evidence: { jobs: 2, withYears: 2, medianYears: 2 } });
    expect(ba.stages[1].evidence.jobs).toBe(1);
    expect(careerPaths(jobs, null).every((t) => t.stages.every((s) => !s.youAreHere))).toBe(true);
  });
});

describe("interview preparation", () => {
  const desc = "About us\nWe advise banks.\nWhat you'll do\n• Gather requirements from business stakeholders\n• Map current and future processes\nRequirements\n• SQL";
  it("reads responsibilities from the listing", () => {
    expect(roleResponsibilities(desc)).toEqual(["Gather requirements from business stakeholders", "Map current and future processes"]);
  });
  it("builds STAR outlines from your real bullets and leaves the rest as placeholders", () => {
    const exp = [role({ responsibilities: ["Managed client relationships for 12 accounts"], achievements: ["Increased qualified leads by 20%"] })];
    const s = starFor("difficult stakeholder", ["client", "stakeholder"], exp);
    expect(s.action).toBe("Managed client relationships for 12 accounts");
    expect(s.result).toBe("Increased qualified leads by 20%");
    expect(s.situation).toMatch(/^\[At Client Relations Executive at Acme/);
    const titleOnly = starFor("strategy", ["strate"], [role({ responsibilities: ["Content & Growth Strategist"] })]);
    expect(titleOnly.action).toMatch(/^\[/); // a title is never used as an example
    const none = starFor("x", ["nothing-matches"], exp);
    expect(none.action).toMatch(/^\[/);
    expect(none.result).toMatch(/only if it is real/);
  });
  it("produces role, technical and behavioural questions plus questions to ask", () => {
    const p = interviewPrep({ title: "Business Analyst", description: desc, req: extractRequirements({ title: "Business Analyst", description: desc }), companyName: "Gulf Advisory", programmes: ["graduate programme"], experience: [] });
    expect(p.roleQuestions.some((q) => q.q.includes("SQL"))).toBe(true);
    expect(p.roleQuestions.some((q) => q.q.includes("Map current and future processes"))).toBe(true);
    expect(p.technical.length).toBeGreaterThan(0);
    expect(p.behavioural.length).toBe(5);
    expect(p.ask.join(" ")).toContain("graduate programme");
  });
});
