import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyEmail, extractEmails, extractPhones, parsePage, registrableDomain } from "@/modules/company-intelligence/site-parse";
import { inferCompanyType } from "@/modules/company-intelligence/classify";
import { classifyOpportunity, type CompanySignals } from "@/modules/company-intelligence/opportunities";
import { defaultSearchCriteria } from "@/modules/candidate/defaults";

process.env.CAREER_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "career-co-"));

describe("official-site parsing", () => {
  it("computes registrable domains", () => {
    expect(registrableDomain("www.careers.capco.com")).toBe("capco.com");
    expect(registrableDomain("jobs.example.co.uk")).toBe("example.co.uk");
    expect(registrableDomain("www.acme.com.au")).toBe("acme.com.au");
  });

  it("classifies mailboxes by purpose and drops irrelevant ones", () => {
    expect(classifyEmail("careers@acme.com")).toBe("recruitment_email");
    expect(classifyEmail("talent.acquisition@acme.com")).toBe("recruitment_email");
    expect(classifyEmail("info@acme.com")).toBe("general_email");
    expect(classifyEmail("privacy@acme.com")).toBeNull();
    expect(classifyEmail("sales@acme.com")).toBeNull();
    expect(classifyEmail("noreply@acme.com")).toBeNull();
  });

  it("keeps only the company's own domain and never personal webmail", () => {
    const html = `Email careers@acme.com or jobs@acme.co (other company), recruiter.acme@gmail.com, info&#64;acme.com, logo@2x.png`;
    expect(extractEmails(html, "acme.com").map((e) => e.email).sort()).toEqual(["careers@acme.com", "info@acme.com"]);
  });

  it("accepts named people only on careers/contact pages next to recruitment wording, and never placeholders", () => {
    const html = `<p>For graduate recruitment questions contact Priya Shah, Talent Partner: priya.shah@acme.com</p><div class="demo">jane.doe@acme.com</div><p>Our CFO alex.lee@acme.com spoke at the conference</p>`;
    expect(extractEmails(html, "acme.com").map((e) => e.email)).toEqual([]); // home page: no persons
    expect(extractEmails(html, "acme.com", { allowPersons: true }).map((e) => e.email)).toEqual(["priya.shah@acme.com"]);
  });

  it("reads phones only from tel: links", () => {
    expect(extractPhones(`Call +44 20 7946 0000 or <a href="tel:+442079460000">HR line</a>`).map((p) => p.phone)).toEqual(["+442079460000"]);
  });

  it("finds careers, contact, LinkedIn, organisation data, forms and programmes", () => {
    const html = `<html><head><meta name="description" content="Acme advises banks on transformation.">
      <script type="application/ld+json">{"@type":"Organization","name":"Acme","sameAs":["https://www.linkedin.com/company/acme"],"email":"hello@acme.com","numberOfEmployees":{"value":1200},"foundingDate":"2004"}</script></head>
      <body><a href="/careers">Careers</a><a href="https://boards.greenhouse.io/acme">Open roles</a><a href="/contact-us">Contact us</a><a href="https://evil.example/careers">Careers</a>
      <p>Join our Graduate Programme or a summer internship.</p>
      <form><input type="email" name="email"><textarea name="msg"></textarea></form></body></html>`;
    const f = parsePage(html, "https://www.acme.com/", "acme.com");
    expect(f.description).toBe("Acme advises banks on transformation.");
    expect(f.links.careers).toEqual(["https://www.acme.com/careers", "https://boards.greenhouse.io/acme"]);
    expect(f.links.contact).toEqual(["https://www.acme.com/contact-us"]);
    expect(f.links.linkedin).toBe("https://www.linkedin.com/company/acme");
    expect(f.org).toMatchObject({ name: "Acme", employees: 1200, foundingYear: 2004 });
    expect(f.emails.map((e) => e.email)).toEqual(["hello@acme.com"]);
    expect(f.hasContactForm).toBe(true);
    expect(f.programmes).toEqual(expect.arrayContaining(["graduate programme", "summer internship"]));
  });
});

describe("company type and opportunity classification", () => {
  const base = { name: "X", industry: null, description: null, wikidataTypes: [], wikidataIndustries: [], employees: null, foundedYear: null, countries: 1 };
  it("infers type from stated facts with a basis", () => {
    expect(inferCompanyType({ ...base, wikidataIndustries: ["management consulting industry"] })).toMatchObject({ type: "Consulting firm" });
    expect(inferCompanyType({ ...base, description: "Climate and carbon accounting software" })?.type).toBe("Sustainability-focused business");
    expect(inferCompanyType({ ...base, industry: "Technology", foundedYear: new Date().getFullYear() - 3, employees: 80 })?.type).toBe("Startup");
    expect(inferCompanyType(base)).toBeNull();
  });

  const sig = (p: Partial<CompanySignals>): CompanySignals => ({
    name: "Acme", companyType: null, industry: null, countries: [], programmes: [], isShortlisted: false, isOutreachTarget: false,
    activeJobs: 0, goodJobs: 0, boardOpenPostings: 0, careersUrl: null, contactChannels: [], ...p,
  });
  const ctx = { criteria: { ...defaultSearchCriteria(), preferredCountries: ["AE"] }, homeCountries: ["IN"] };

  it("assigns A–D from evidence", () => {
    expect(classifyOpportunity(sig({ goodJobs: 2, activeJobs: 3 }), ctx).type).toBe("advertised");
    expect(classifyOpportunity(sig({ boardOpenPostings: 40 }), ctx).type).toBe("company_recruiting");
    expect(classifyOpportunity(sig({ companyType: "Consulting firm" }), ctx).type).toBe("relevant_employer");
    expect(classifyOpportunity(sig({ companyType: "Consulting firm", contactChannels: [{ kind: "recruitment_email", value: "careers@acme.com", status: "verified_official_site" }] }), ctx).type).toBe("speculative");
    expect(classifyOpportunity(sig({}), ctx).type).toBeNull();
  });

  it("explains relevance and labels suggestions", () => {
    const o = classifyOpportunity(sig({ companyType: "Consulting firm", countries: ["IN", "AE"], programmes: ["graduate programme"], careersUrl: "https://acme.com/careers" }), ctx);
    expect(o.reasons.join(" ")).toMatch(/work rights/);
    expect(o.reasons.join(" ")).toMatch(/preferred country/);
    expect(o.suggestedRoles).toContain("Business Analyst");
    expect(o.approach[0]).toMatch(/careers page/);
  });

  it("ranks by your priority, then realistic entry and international reach", () => {
    const plain = classifyOpportunity(sig({ industry: "Consulting" }), ctx);
    expect(plain.type).toBe("relevant_employer"); // industry text is enough to recognise a consulting firm
    const grad = classifyOpportunity(sig({ industry: "Consulting", programmes: ["graduate programme"], countries: Array.from({ length: 12 }, (_, i) => `C${i}`) }), ctx);
    const top = classifyOpportunity(sig({ industry: "Consulting", priority: 2 }), ctx);
    expect(grad.rank).toBeGreaterThan(plain.rank);
    expect(top.rank).toBeGreaterThan(grad.rank);
    expect(grad.rankReasons.join(" ")).toMatch(/early-career/);
    expect(top.rankReasons[0]).toMatch(/Top priority/);
  });

  it("builds LinkedIn search links only (never fetched), including a people page from a known company page", async () => {
    const { linkedinSearchLinks } = await import("@/modules/company-intelligence/contacts");
    const links = linkedinSearchLinks("Acme", "https://www.linkedin.com/company/acme/");
    expect(links.map((l) => l.label)).toEqual(expect.arrayContaining(["Campus / university recruiters", "Graduate recruitment", "Consulting recruiters", "Heads of transformation", "Heads of strategy", "Company people page"]));
    expect(links.find((l) => l.label === "Company people page")!.url).toBe("https://www.linkedin.com/company/acme/people/");
    expect(linkedinSearchLinks("Acme", "https://evil.example/company/x").some((l) => l.label === "Company people page")).toBe(false);
  });

  it("finds graduate / MBA pages and MBA programmes on the employer's site", () => {
    const html = `<a href="/careers">Careers</a><a href="/careers/students-and-graduates">Students & graduates</a><a href="https://other.com/mba">MBA</a><p>Our post-MBA associate programme and graduate programme open each autumn.</p>`;
    const f = parsePage(html, "https://www.acme.com/", "acme.com");
    expect(f.links.earlyCareers).toEqual(["https://www.acme.com/careers/students-and-graduates"]);
    expect(f.programmes).toEqual(expect.arrayContaining(["post-mba associate", "graduate programme"]));
  });
});

/* ---------------- offline research with a mocked network ---------------- */

function mockNetwork(routes: Record<string, { status?: number; body: string; type?: string }>) {
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
    const url = String(input);
    const key = Object.keys(routes).find((k) => url.startsWith(k));
    const r = key ? routes[key] : { status: 404, body: "not found" };
    return new Response(r.body, { status: r.status ?? 200, headers: { "content-type": r.type ?? "text/html" } });
  }));
}
afterEach(() => vi.unstubAllGlobals());

const sparqlJson = (bindings: Record<string, string>[]) => JSON.stringify({ results: { bindings: bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, { value: v }]))) } });

describe("company research (mocked network)", () => {
  it("matches Wikidata by website, reads the official site, and records only published contacts", async () => {
    const svc = await import("@/modules/company-intelligence/service");
    const research = await import("@/modules/company-intelligence/research");
    const contacts = await import("@/modules/company-intelligence/contacts");
    const { id } = svc.addCompany({ name: "Acme Advisory", website: "https://www.acme-advisory.test" });

    let sparqlCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.startsWith("https://query.wikidata.org/sparql")) {
        sparqlCalls++;
        const q = decodeURIComponent(url);
        if (q.includes("VALUES ?site")) return new Response(sparqlJson([{ item: "http://www.wikidata.org/entity/Q999", itemLabel: "Acme Advisory", itemDescription: "consulting firm" }]));
        return new Response(sparqlJson([{ itemLabel: "Acme Advisory", itemDescription: "consulting firm", hq: "Dubai", ccs: "AE|IN", inds: "management consulting industry", types: "business", employees: "350", founded: "2009-01-01T00:00:00Z", linkedin: "acme-advisory" }]));
      }
      if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nDisallow: /private");
      if (url === "https://www.acme-advisory.test/" || url === "https://www.acme-advisory.test") {
        return new Response(`<meta name="description" content="Acme Advisory helps Gulf banks transform."><a href="/careers">Careers</a><a href="/contact">Contact</a><p>Demo: jane.doe@acme-advisory.test</p>`, { headers: { "content-type": "text/html" } });
      }
      if (url.includes("/careers")) return new Response(`<p>Questions about our Graduate Programme? Email careers@acme-advisory.test or speak to our recruitment lead Omar Haddad omar.haddad@acme-advisory.test</p><a href="tel:+97140000000">Recruitment line</a>`, { headers: { "content-type": "text/html" } });
      if (url.includes("/contact")) return new Response(`<form><input type="email" name="email"><textarea></textarea></form><p>press@acme-advisory.test</p>`, { headers: { "content-type": "text/html" } });
      return new Response("nf", { status: 404 });
    }));

    const r = await research.researchCompany(id);
    expect(r.wikidata.status).toBe("matched");
    expect(sparqlCalls).toBe(2);
    const c = svc.getCompanyDetail(id)!;
    expect(c).toMatchObject({ wikidataId: "Q999", headquarters: "Dubai", foundedYear: 2009, companyType: "Consulting firm", careersUrl: "https://www.acme-advisory.test/careers" });
    expect(c.countries).toEqual(expect.arrayContaining(["AE", "IN"]));
    expect(c.provenance?.headquarters).toBe("https://www.wikidata.org/wiki/Q999");
    expect(c.programmes?.join(" ")).toMatch(/graduate programme/);

    const found = contacts.listContacts(id);
    const emails = found.map((k) => k.email).filter(Boolean).sort();
    expect(emails).toEqual(["careers@acme-advisory.test", "omar.haddad@acme-advisory.test"]); // no demo, no press@
    expect(found.every((k) => k.sourceUrl?.startsWith("https://www.acme-advisory.test"))).toBe(true);
    expect(found.find((k) => k.kind === "contact_form")?.verificationStatus).toBe("official_contact_form");
    expect(found.find((k) => k.email === "careers@acme-advisory.test")?.verificationStatus).toBe("verified_official_site");
    expect(found.find((k) => k.kind === "phone")?.phone).toBe("+97140000000");
    expect(contacts.contactHistory(found[0].id).length).toBeGreaterThan(0);

    // Re-running does not duplicate contacts.
    await research.researchCompany(id);
    expect(contacts.listContacts(id)).toHaveLength(found.length);
  });

  it("does not apply Wikidata facts when several entries share the website", async () => {
    const svc = await import("@/modules/company-intelligence/service");
    const research = await import("@/modules/company-intelligence/research");
    const { id } = svc.addCompany({ name: "Twin Co", website: "https://twin.test" });
    mockNetwork({
      "https://query.wikidata.org/sparql": { type: "application/json", body: sparqlJson([{ item: "http://www.wikidata.org/entity/Q1", itemLabel: "Twin Co" }, { item: "http://www.wikidata.org/entity/Q2", itemLabel: "Twin Co Holdings" }]) },
      "https://twin.test/robots.txt": { body: "User-agent: *\nDisallow: /" },
    });
    const r = await research.researchCompany(id);
    expect(r.wikidata.status).toBe("ambiguous");
    expect(r.wikidata.candidates).toHaveLength(2);
    expect(svc.getCompanyDetail(id)!.wikidataId).toBeNull();
    expect(r.pages[0].outcome).toMatch(/robots\.txt/);
  });

  it("validates contacts you add and never upgrades without evidence", async () => {
    const svc = await import("@/modules/company-intelligence/service");
    const contacts = await import("@/modules/company-intelligence/contacts");
    const { id } = svc.addCompany({ name: "Beta Ltd", website: "https://beta.test" });
    expect(() => contacts.addContact({ companyId: id, name: "A", position: "", email: "someone@gmail.com", linkedinUrl: "", sourceUrl: "", notes: "" })).toThrow(/webmail/);
    expect(() => contacts.addContact({ companyId: id, name: "A", position: "", email: "", linkedinUrl: "https://example.com/in/a", sourceUrl: "", notes: "" })).toThrow(/linkedin/i);
    const li = contacts.addContact({ companyId: id, name: "Sara K", position: "Recruiter", email: "", linkedinUrl: "https://www.linkedin.com/in/sara-k/", sourceUrl: "", notes: "" });
    expect(li.verificationStatus).toBe("public_linkedin");
    const em = contacts.addContact({ companyId: id, name: "Sara K", position: "Recruiter", email: "sara.k@beta.test", linkedinUrl: "", sourceUrl: "https://beta.test/team", notes: "" });
    expect(em.verificationStatus).toBe("unverified");

    mockNetwork({ "https://beta.test/robots.txt": { body: "" }, "https://beta.test/team": { body: "<p>Recruiting: sara.k@beta.test</p>" } });
    const v = await contacts.verifyOnPage(em.id);
    expect(v.status).toBe("verified_official_site");

    mockNetwork({ "https://beta.test/robots.txt": { body: "" }, "https://beta.test/team": { body: "<p>Nothing here</p>" } });
    const em2 = contacts.addContact({ companyId: id, name: "Lee", position: "", email: "lee@beta.test", linkedinUrl: "", sourceUrl: "https://beta.test/team", notes: "" });
    expect((await contacts.verifyOnPage(em2.id)).status).toBe("unverified");
  });

  it("discovers employers with two light queries, ranks by notability and drops dissolved or unlabelled ones", async () => {
    const { discoverEmployers } = await import("@/services/wikidata");
    const { setSetting } = await import("@/modules/settings/service");
    setSetting("wikidataCountryItems", Object.fromEntries(Array.from({ length: 160 }, (_, i) => [`X${i}`, `Q${9000 + i}`]).concat([["AE", "Q878"], ["SG", "Q334"]])));
    let call = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      call++;
      if (call === 1) return new Response(sparqlJson([
        { item: "http://www.wikidata.org/entity/Q5", site: "https://gsp.test", country: "http://www.wikidata.org/entity/Q878", links: "4" },
        { item: "http://www.wikidata.org/entity/Q7", site: "https://big.test", country: "http://www.wikidata.org/entity/Q878", links: "40" },
        { item: "http://www.wikidata.org/entity/Q7", site: "https://big.test", country: "http://www.wikidata.org/entity/Q334", links: "40" },
        { item: "http://www.wikidata.org/entity/Q6", site: "https://x.test", country: "http://www.wikidata.org/entity/Q878", links: "1" },
        { item: "http://www.wikidata.org/entity/Q8", site: "https://gone.test", country: "http://www.wikidata.org/entity/Q878", links: "9" },
      ]), { headers: { "content-type": "application/json" } });
      return new Response(sparqlJson([
        { item: "http://www.wikidata.org/entity/Q5", itemLabel: "Gulf Strategy Partners", employees: "120", gone: "0" },
        { item: "http://www.wikidata.org/entity/Q7", itemLabel: "Big Advisory", gone: "0" },
        { item: "http://www.wikidata.org/entity/Q6", itemLabel: "Q6", gone: "0" },
        { item: "http://www.wikidata.org/entity/Q8", itemLabel: "Defunct Co", gone: "1" },
      ]), { headers: { "content-type": "application/json" } });
    }));
    const r = await discoverEmployers({ industry: "consulting", countries: ["AE", "SG"] });
    expect(r.map((x) => x.label)).toEqual(["Big Advisory", "Gulf Strategy Partners"]);
    expect(r[0].countries.sort()).toEqual(["AE", "SG"]);
    expect(r[1].employees).toBe(120);
    expect(call).toBe(2);
    await expect(discoverEmployers({ industry: "consulting", countries: [] })).rejects.toThrow(/country/);
  });

  it("reports an overloaded Wikidata plainly", async () => {
    const { findByWebsite } = await import("@/services/wikidata");
    mockNetwork({ "https://query.wikidata.org/sparql": { status: 503, body: "busy" } });
    await expect(findByWebsite("https://acme.test")).rejects.toThrow(/busy or limiting/);
  });
});
