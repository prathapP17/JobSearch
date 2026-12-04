import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { parseLocation } from "@/modules/job-discovery/location";
import { classifySponsorship, remoteEligibility } from "@/modules/job-discovery/classify";
import { buildJobFilter, criteriaPhrases, criteriaQueries } from "@/modules/job-discovery/filter";
import { detectLanguage } from "@/modules/job-discovery/language";
import { htmlToText, toIsoDate } from "@/modules/job-discovery/text";
import { parseRobots, robotsAllows } from "@/services/http";
import { fillTemplate } from "@/modules/job-discovery/external-links";
import { defaultSearchCriteria, withRecommendedSearch } from "@/modules/candidate/defaults";
import type { NormalizedJob } from "@/modules/job-discovery/types";
import type { SearchCriteria } from "@/types/domain";

process.env.CAREER_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "career-disc-"));

const job = (p: Partial<NormalizedJob>): NormalizedJob => ({
  externalId: "1", sourceUrl: "https://x.test/1", applicationUrl: "https://x.test/1", title: "Business Analyst", companyName: "Acme",
  description: null, location: null, country: null, city: null, isRemote: false, remoteRestrictions: null, workArrangement: null,
  employmentType: null, seniority: null, salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salaryText: null,
  postedAt: null, postedAtField: null, deadline: null, department: null, fromEmployerSystem: true, ...p,
});

// A fake connector so the full search pipeline can run offline.
let fakeUnits: { unitKey: string; jobs: NormalizedJob[]; complete: boolean; error?: string }[] = [];
vi.mock("@/connectors", () => ({
  CONNECTORS: [{
    key: "ats-greenhouse", sourceKey: "ats-greenhouse", name: "Greenhouse job boards", dataSent: "",
    async *run(ctx: { progress: (a: number, b: number) => void }) {
      ctx.progress(0, fakeUnits.length);
      for (const u of fakeUnits) yield { label: u.unitKey, ...u };
    },
  }],
  connectorFor: () => undefined,
}));

describe("location parsing", () => {
  it.each([
    ["India - Bengaluru", "IN", "Bengaluru"],
    ["New York, NY", "US", "New York"],
    ["London, UK", "GB", "London"],
    ["Dubai, United Arab Emirates", "AE", "Dubai"],
    ["Montreal, QC, Canada", "CA", "Montreal"],
    ["Singapore", "SG", "Singapore"],
  ])("%s → %s", (text, cc, city) => {
    const l = parseLocation(text);
    expect(l.country).toBe(cc);
    expect(l.city).toBe(city);
  });
  it("detects remote and regions without inventing a country", () => {
    const l = parseLocation("Remote - Europe");
    expect(l.isRemote).toBe(true);
    expect(l.country).toBeNull();
    expect(l.regions).toContain("Europe");
  });
});

describe("sponsorship classification (evidence only)", () => {
  const base = { country: "GB", isRemote: false, remoteRestrictions: null, authorisedCountries: ["IN"] };
  it("reads explicit statements", () => {
    expect(classifySponsorship({ ...base, description: "We offer visa sponsorship for this role." }).status).toBe("sponsorship_offered");
    expect(classifySponsorship({ ...base, description: "We are unable to sponsor visas." }).status).toBe("sponsorship_unavailable");
    expect(classifySponsorship({ ...base, description: "Candidates must have the right to work in the UK." }).status).toBe("sponsorship_unavailable");
    expect(classifySponsorship({ ...base, description: "This role requires security clearance." }).status).toBe("citizenship_restricted");
  });
  it("treats silence as not mentioned, never yes or no", () => {
    expect(classifySponsorship({ ...base, description: "Great team, great perks." }).status).toBe("not_mentioned");
    expect(classifySponsorship({ ...base, country: null, description: null }).status).toBe("unknown");
  });
  it("recognises existing work rights", () => {
    expect(classifySponsorship({ ...base, country: "IN", description: "Join us in Pune." }).status).toBe("india_work_rights");
  });
  it("keeps the quoted evidence", () => {
    expect(classifySponsorship({ ...base, description: "Visa sponsorship is available for exceptional candidates." }).evidence).toMatch(/Visa sponsorship is available/);
  });
  it("judges remote eligibility from stated restrictions only", () => {
    expect(remoteEligibility(null, "IN", "India")).toBe("unknown");
    expect(remoteEligibility(["UK Only"], "IN", "India")).toBe("excluded");
    expect(remoteEligibility(["India", "Singapore"], "IN", "India")).toBe("accepted");
    expect(remoteEligibility(["Anywhere in the World"], "IN", "India")).toBe("accepted");
  });
});

describe("criteria filter", () => {
  const c: SearchCriteria = { ...defaultSearchCriteria(), categories: ["business-analysis", "consulting"], postedWithinDays: 30 };
  const keep = buildJobFilter(c);

  it("matches titles with light stemming and rejects unrelated roles", () => {
    expect(keep(job({ title: "Senior Business Analyst" })).keep).toBe(true);
    expect(keep(job({ title: "Management Consulting Associate" })).keep).toBe(true);
    expect(keep(job({ title: "Staff Software Engineer" })).keep).toBe(false);
  });
  it("filters by listing language only when the language is clear", () => {
    const en = "You will work with our clients and the team to improve processes. Your experience in analysis and stakeholder work will help you grow. We offer training for graduates and you will join a friendly team in the office with flexible work. The role is for you if you enjoy data and people.";
    const de = "Wir suchen für unser Team in Berlin eine engagierte Person. Sie unterstützen die Analyse von Prozessen und arbeiten mit unseren Kunden. Ihre Erfahrung mit Daten und die Kenntnisse in Excel sind von Vorteil. Wir bieten eine Einarbeitung und flexible Arbeitszeiten bei einer offenen Kultur und einem starken Team für die Zukunft.";
    expect(detectLanguage(en)).toBe("en");
    expect(detectLanguage(de)).toBe("de");
    expect(detectLanguage("Business Analyst")).toBeNull();
    const f = buildJobFilter({ ...c, listingLanguages: ["en"] });
    expect(f(job({ description: en })).keep).toBe(true);
    expect(f(job({ description: de }))).toMatchObject({ keep: false, reason: "listing in German" });
    expect(f(job({ description: "Short text." })).keep).toBe(true); // unclear is kept
    expect(buildJobFilter({ ...c, listingLanguages: [] })(job({ description: de })).keep).toBe(true);
  });
  it("keeps jobs that need sponsorship discoverable (eligibility is shown, never used to drop a listing)", () => {
    const f = buildJobFilter(c);
    expect(f(job({ country: "GB", description: "Visa sponsorship is not available for this role. You must have the right to work in the UK." })).keep).toBe(true);
    expect(f(job({ country: "US", description: "We are unable to sponsor visas." })).keep).toBe(true);
  });
  it("applies recommended defaults without dropping your own lists", () => {
    const mine: SearchCriteria = { ...c, worldwide: false, includeCountries: ["AE"], excludedCountries: ["US"], customTitles: ["Strategy Associate"], sourceKeys: ["greenhouse"], categories: ["marketing"] };
    const r = withRecommendedSearch(mine);
    expect(r.worldwide).toBe(true);
    expect(r.categories).toContain("consulting");
    expect(r.listingLanguages).toEqual(["en"]);
    expect(r).toMatchObject({ excludedCountries: ["US"], customTitles: ["Strategy Associate"], sourceKeys: ["greenhouse"], includeCountries: ["AE"] });
  });
  it("applies excluded keywords, countries and arrangements", () => {
    const f = buildJobFilter({ ...c, excludedKeywords: ["director"], excludedCountries: ["US"], workArrangements: ["Hybrid"] });
    expect(f(job({ title: "Business Analyst Director" })).keep).toBe(false);
    expect(f(job({ country: "US" })).keep).toBe(false);
    expect(f(job({ workArrangement: "On-site" })).keep).toBe(false);
    expect(f(job({ workArrangement: null })).keep).toBe(true); // unknown is kept
  });
  it("restricts countries only when not worldwide, keeping unknown locations", () => {
    const f = buildJobFilter({ ...c, worldwide: false, includeCountries: ["AE", "SG"] });
    expect(f(job({ country: "SG" })).keep).toBe(true);
    expect(f(job({ country: "GB" })).keep).toBe(false);
    expect(f(job({ country: null })).keep).toBe(true);
  });
  it("drops remote roles restricted to other countries, keeps unrestricted ones", () => {
    expect(keep(job({ isRemote: true, remoteRestrictions: ["Spain"] })).keep).toBe(false);
    expect(keep(job({ isRemote: true, remoteRestrictions: null })).keep).toBe(true);
    expect(keep(job({ isRemote: true, remoteRestrictions: ["India"] })).keep).toBe(true);
  });
  it("uses the posting window only when a date is known", () => {
    expect(keep(job({ postedAt: new Date(Date.now() - 60 * 86_400_000).toISOString() })).keep).toBe(false);
    expect(keep(job({ postedAt: null })).keep).toBe(true);
  });
  it("derives phrases and queries", () => {
    expect(criteriaPhrases({ ...c, titles: ["Business Analyst"] })).toContain("Business Analyst");
    expect(criteriaPhrases({ ...c, titles: ["Business Analyst"] })).not.toContain("Data Analyst");
    expect(criteriaQueries(c).length).toBeLessThanOrEqual(12);
  });
});

describe("text utilities", () => {
  it("converts escaped HTML to safe text", () => {
    expect(htmlToText("&lt;p&gt;Hello &amp;amp; welcome&lt;/p&gt;&lt;ul&gt;&lt;li&gt;One&lt;/li&gt;&lt;/ul&gt;")).toBe("Hello & welcome\n\n• One");
    expect(htmlToText("<script>alert(1)</script><b>Hi</b>")).toBe("Hi");
  });
  it("rejects nonsense dates", () => {
    expect(toIsoDate("not a date")).toBeNull();
    expect(toIsoDate(1796271620)).toBe("2026-12-03T04:20:20.000Z");
    expect(toIsoDate(0)).toBeNull();
  });
  it("parses robots.txt with longest-match rules", () => {
    const rules = parseRobots("User-agent: *\nDisallow: /jobs\nAllow: /jobs/view\nUser-agent: BadBot\nDisallow: /");
    expect(robotsAllows(rules, "/jobs?page=2")).toBe(false);
    expect(robotsAllows(rules, "/jobs/view/123")).toBe(true);
    expect(robotsAllows(rules, "/about")).toBe(true);
  });
  it("fills external search templates", () => {
    expect(fillTemplate("https://x.test/{qslug}-jobs?q={q}&l={l}", "Business Analyst", "São Paulo")).toBe("https://x.test/business-analyst-jobs?q=Business%20Analyst&l=S%C3%A3o%20Paulo");
  });
});

describe("feed and page parsers", () => {
  it("maps Remote OK, treating 0 salary as not disclosed", async () => {
    const { mapRemoteOk } = await import("@/connectors/feeds");
    const [j] = mapRemoteOk([{ id: "9", position: "Ops Analyst", company: "Co", location: "UK Only", url: "https://remoteok.com/x", salary_min: 0, salary_max: 0, date: "2026-12-01T00:00:00Z" }]);
    expect(j.salaryMin).toBeNull();
    expect(j.remoteRestrictions).toEqual(["UK Only"]);
    expect(j.sourceUrl).toBe("https://remoteok.com/x");
    expect(j.fromEmployerSystem).toBe(false);
  });
  it("parses We Work Remotely RSS items", async () => {
    const { parseWwrRss } = await import("@/connectors/feeds");
    const xml = `<rss><channel><item><title>Acme: Strategy Analyst</title><region>Anywhere in the World</region><type>Full-Time</type><description>&lt;p&gt;Hi&lt;/p&gt;</description><pubDate>Wed, 03 Dec 2026 18:32:40 +0000</pubDate><link>https://weworkremotely.com/remote-jobs/acme-strategy</link></item></channel></rss>`;
    const [j] = parseWwrRss(xml);
    expect(j).toMatchObject({ companyName: "Acme", title: "Strategy Analyst", remoteRestrictions: null, employmentType: "Full-time" });
    expect(j.postedAt).toBe("2026-12-03T18:32:40.000Z");
  });
  it("reads schema.org JobPosting from a page", async () => {
    const { findJobPosting, jobFromJsonLd } = await import("@/modules/job-discovery/manual-import");
    const html = `<html><script type="application/ld+json">{"@context":"https://schema.org","@type":"JobPosting","title":"Strategy Associate","datePosted":"2026-11-20","validThrough":"2026-12-31","hiringOrganization":{"name":"Gulf Holdings","sameAs":"https://gulf.test"},"jobLocation":{"address":{"addressLocality":"Dubai","addressCountry":"AE"}},"employmentType":"FULL_TIME","description":"<p>Lead projects</p>"}</script></html>`;
    const j = jobFromJsonLd(findJobPosting(html)!, "https://gulf.test/jobs/1")!;
    expect(j).toMatchObject({ title: "Strategy Associate", companyName: "Gulf Holdings", country: "AE", city: "Dubai", employmentType: "Full-time", description: "Lead projects", fromEmployerSystem: false });
    expect(j.postedAt).toBe("2026-11-20T00:00:00.000Z");
    expect(j.deadline).toBe("2026-12-31T00:00:00.000Z");
  });
  it("recognises ATS job and board URLs", async () => {
    const { detectAtsJobUrl, detectAtsBoard } = await import("@/modules/job-discovery/manual-import");
    expect(detectAtsJobUrl(new URL("https://job-boards.greenhouse.io/capco/jobs/8401798"))).toEqual({ provider: "greenhouse", token: "capco", id: "8401798" });
    expect(detectAtsJobUrl(new URL("https://jobs.lever.co/spotify/2a55d6c9"))).toEqual({ provider: "lever", token: "spotify", id: "2a55d6c9" });
    expect(detectAtsBoard("https://jobs.ashbyhq.com/watershed")).toEqual({ provider: "ashby", token: "watershed" });
    expect(detectAtsBoard("https://www.mckinsey.com/careers")).toBeNull();
  });
});

describe("storage, dedupe and removal", () => {
  let store: typeof import("@/modules/job-discovery/store");
  let q: typeof import("@/modules/job-discovery/jobs-query");
  beforeAll(async () => {
    store = await import("@/modules/job-discovery/store");
    q = await import("@/modules/job-discovery/jobs-query");
  });

  it("stores with provenance, groups cross-source duplicates and never overwrites a posted date", () => {
    const a = job({ externalId: "gh-1", title: "Business Analyst", companyName: "Capco Ltd", country: "IN", city: "Pune", postedAt: "2026-11-01T00:00:00.000Z", postedAtField: "Greenhouse first_published" });
    const r1 = store.storeJobs({ sourceKey: "ats-greenhouse", unitKey: "greenhouse:capco", sessionId: null, jobs: [a], authorisedCountries: ["IN"] });
    expect(r1.inserted).toBe(1);
    const d1 = q.getJobDetail(r1.jobIds[0])!;
    expect(d1.job.verificationStatus).toBe("active_verified");
    expect(d1.job.sponsorshipStatus).toBe("india_work_rights");

    // Same job from an aggregator → grouped, not a new job.
    const b = job({ externalId: "agg-77", sourceUrl: "https://agg.test/77", title: "Business Analyst", companyName: "Capco", country: "IN", city: "Pune", fromEmployerSystem: false });
    const r2 = store.storeJobs({ sourceKey: "remoteok", unitKey: "remoteok:feed", sessionId: null, jobs: [b], authorisedCountries: ["IN"] });
    expect(r2.duplicates).toBe(1);
    expect(r2.jobIds[0]).toBe(r1.jobIds[0]);
    expect(q.getJobDetail(r1.jobIds[0])!.records).toHaveLength(2);

    // Refetch with a different date → original posting date kept.
    store.storeJobs({ sourceKey: "ats-greenhouse", unitKey: "greenhouse:capco", sessionId: null, jobs: [{ ...a, postedAt: "2026-12-01T00:00:00.000Z" }], authorisedCountries: ["IN"] });
    expect(q.getJobDetail(r1.jobIds[0])!.job.postedAt).toBe("2026-11-01T00:00:00.000Z");

    // Similar title at a different employer is a separate job.
    const r3 = store.storeJobs({ sourceKey: "ats-greenhouse", unitKey: "greenhouse:other", sessionId: null, jobs: [job({ externalId: "gh-2", companyName: "Other Co", country: "IN", city: "Pune" })], authorisedCountries: ["IN"] });
    expect(r3.inserted).toBe(1);
  });

  it("marks a job removed only when every source stops listing it", () => {
    const gh = store.storeJobs({ sourceKey: "ats-greenhouse", unitKey: "greenhouse:solo", sessionId: null, jobs: [job({ externalId: "solo-1", companyName: "Solo Co" })], authorisedCountries: ["IN"] });
    expect(store.markMissingAsRemoved("greenhouse:solo", [])).toBe(1);
    expect(q.getJobDetail(gh.jobIds[0])!.job.verificationStatus).toBe("removed");
    // Capco job is still listed by the aggregator, so it stays active.
    store.markMissingAsRemoved("greenhouse:capco", []);
    const capco = q.listJobs({ q: "Capco", status: "all" }).items[0];
    expect(capco.verificationStatus).not.toBe("removed");
  });

  it("filters and paginates server-side", () => {
    expect(q.listJobs({ country: "IN" }).total).toBeGreaterThanOrEqual(2);
    expect(q.listJobs({ source: "remoteok" }).total).toBe(1);
    expect(q.listJobs({ status: "removed" }).total).toBe(1);
    expect(q.listJobs({ pageSize: 1, page: 2 }).items).toHaveLength(1);
  });
});

describe("search session (offline, fake connector)", () => {
  it("runs, filters, stores, reports honestly and records link-outs separately", async () => {
    const runner = await import("@/modules/job-discovery/search-runner");
    const prefs = await import("@/modules/preferences/service");
    const { getDb } = await import("@/database/client");
    const { companyCareerPage } = await import("@/database/schema");
    void getDb().select().from(companyCareerPage).all();

    fakeUnits = [
      { unitKey: "greenhouse:a", complete: true, jobs: [job({ externalId: "s1", title: "Strategy Analyst", companyName: "Alpha" }), job({ externalId: "s2", title: "Software Engineer", companyName: "Alpha" })] },
      { unitKey: "greenhouse:b", complete: false, jobs: [], error: "Beta: Not found (404)" },
    ];
    const c = { ...prefs.getActiveSearchProfile().criteria, categories: ["business-analysis"] };
    const id = runner.startSearch({ criteria: c, sourceKeys: ["ats-greenhouse", "linkedin"], searchProfileId: null });
    for (let i = 0; i < 50 && runner.isRunning(id); i++) await new Promise((r) => setTimeout(r, 20));
    const s = runner.getSession(id)!;
    expect(s.status).toBe("partial");
    expect(s.resultsCount).toBe(1);
    expect(s.filteredOut).toBe(1);
    const gh = s.sourceResults.find((r) => r.sourceKey === "ats-greenhouse")!;
    expect(gh).toMatchObject({ mode: "automated", status: "partial", fetchedCount: 2, resultsCount: 1 });
    expect(gh.errors).toEqual(["Beta: Not found (404)"]);
    const li = s.sourceResults.find((r) => r.sourceKey === "linkedin")!;
    expect(li).toMatchObject({ mode: "link_out", status: "link_provided", resultsCount: 0 });
    expect(s.links[0].url).toContain("linkedin.com/jobs/search");
  });

  it("refuses a second concurrent search and supports cancellation", async () => {
    const runner = await import("@/modules/job-discovery/search-runner");
    const prefs = await import("@/modules/preferences/service");
    fakeUnits = Array.from({ length: 200 }, (_, i) => ({ unitKey: `u${i}`, complete: false, jobs: [job({ externalId: `c${i}`, companyName: `Co ${i}` })] }));
    const c = prefs.getActiveSearchProfile().criteria;
    const id = runner.startSearch({ criteria: c, sourceKeys: ["ats-greenhouse"], searchProfileId: null });
    expect(() => runner.startSearch({ criteria: c, sourceKeys: ["ats-greenhouse"], searchProfileId: null })).toThrow(/already running/);
    runner.cancelSearch(id);
    for (let i = 0; i < 100 && runner.isRunning(id); i++) await new Promise((r) => setTimeout(r, 20));
    expect(runner.getSession(id)!.status).toBe("cancelled");
  });
});
