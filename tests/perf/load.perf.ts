/** Performance check with a large dataset. Run: npm run test:perf */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { NormalizedJob } from "@/modules/job-discovery/types";

process.env.CAREER_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "career-perf-"));
const N = Number(process.env.PERF_JOBS ?? 5000);

const TITLES = ["Business Analyst", "Senior Business Analyst", "Strategy Associate", "Management Consultant", "Project Coordinator", "Data Analyst", "ESG Analyst", "Software Engineer", "Account Executive", "Programme Manager", "Operations Analyst", "Product Manager"];
const COUNTRIES = ["IN", "AE", "SG", "GB", "US", "DE", "AU", "CA", "NL", "FR", null];
const DESC = (i: number) => `About us\nWe are a firm founded ${10 + (i % 30)} years ago.\nWhat you'll do\n• Work with stakeholders to gather requirements\n• Build dashboards in Power BI and Microsoft Excel\n• Support project management and reporting\nRequirements\n• ${1 + (i % 7)}+ years of experience in consulting or analysis\n• Bachelor's degree; MBA preferred\n• SQL, Python, stakeholder management${i % 3 ? ", Agile" : ""}\nNice to have\n• Tableau\nWhat we offer\n• Mentorship and career progression\nSalary: ${i % 4 === 0 ? `£${40 + (i % 30)},000 - £${55 + (i % 30)},000 per annum` : "competitive"}.\n`.repeat(2);

function job(i: number): NormalizedJob {
  const cc = COUNTRIES[i % COUNTRIES.length];
  return {
    externalId: `p-${i}`, sourceUrl: `https://perf.test/${i}`, applicationUrl: `https://perf.test/${i}/apply`,
    title: `${TITLES[i % TITLES.length]}${i % 5 ? "" : " II"}`, companyName: `Company ${i % 400}`, description: DESC(i),
    location: cc ?? "Remote", country: cc, city: null, isRemote: !cc, remoteRestrictions: null, workArrangement: null, employmentType: "Full-time",
    seniority: null, salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salaryText: null,
    postedAt: new Date(Date.now() - (i % 60) * 86_400_000).toISOString(), postedAtField: "test", deadline: null, department: null, fromEmployerSystem: i % 2 === 0,
  };
}

const time = async <T>(label: string, fn: () => T | Promise<T>) => {
  const t = performance.now();
  const r = await fn();
  const ms = Math.round(performance.now() - t);
  console.log(`PERF ${label.padEnd(40)} ${String(ms).padStart(6)} ms`);
  return { r, ms };
};

describe(`performance with ${N} jobs`, () => {
  it("stays responsive", async () => {
    const store = await import("@/modules/job-discovery/store");
    const intel = await import("@/modules/job-intelligence/service");
    const q = await import("@/modules/job-discovery/jobs-query");
    const { analytics } = await import("@/modules/insights/analytics");
    const { activeJobRequirements } = await import("@/modules/insights/job-reqs");
    const { skillsGap } = await import("@/modules/insights/skills-gap");
    const { listCompanies } = await import("@/modules/company-intelligence/service");

    const jobs = Array.from({ length: N }, (_, i) => job(i));
    await time("store (insert, 500 per batch)", () => { for (let i = 0; i < N; i += 500) store.storeJobs({ sourceKey: "ats-greenhouse", unitKey: `u${i}`, sessionId: null, jobs: jobs.slice(i, i + 500), authorisedCountries: ["IN"] }); });
    await time("store (re-fetch same jobs → update)", () => { store.storeJobs({ sourceKey: "ats-greenhouse", unitKey: "u0", sessionId: null, jobs: jobs.slice(0, 500), authorisedCountries: ["IN"] }); });
    const rescore = await time("rescore all", () => intel.rescoreJobs());
    const page = await time("list jobs page 1 (best match)", () => q.listJobs({ sort: "match", pageSize: 25 }));
    await time("list jobs: text search", () => q.listJobs({ q: "analyst", pageSize: 25 }));
    await time("list jobs: country + match filter", () => q.listJobs({ country: "AE", matchClass: "Strong Match", pageSize: 25 }));
    await time("list jobs: last page", () => q.listJobs({ page: Math.ceil(N / 25), pageSize: 25 }));
    await time("job facets", () => q.jobFacets());
    const a = await time("analytics (dashboard)", () => analytics());
    await time("analytics filtered", () => analytics({ country: "GB", minScore: 50 }));
    const reqs = await time("requirements for all active jobs", () => activeJobRequirements());
    await time("skills gap", () => skillsGap(reqs.r, intel.currentCandidateFacts()));
    await time("companies list (opportunity classes)", () => listCompanies());

    expect(page.r.total).toBe(N);
    expect(a.r.sampleSize).toBe(N);
    expect(rescore.ms).toBeLessThan(60_000);
  }, 600_000);
});
