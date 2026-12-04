import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { generateMessage, LINKEDIN_CONNECTION_LIMIT, type MessageInput, type Tone } from "@/modules/outreach/generate";
import { refineDraft, validateRefinement } from "@/modules/outreach/refine";
import { resumeTips, suggestedAnswers } from "@/modules/outreach/support";

process.env.CAREER_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "career-out-"));

const base = (over: Partial<MessageInput> = {}): MessageInput => ({
  channel: "email", purpose: "apply_advertised", tone: "friendly", mentionWorkAuthorisation: true,
  candidate: {
    name: "Alex Morgan", email: "alex.morgan.test@example.com", phone: null, linkedinUrl: null, location: "Chennai, India",
    degrees: [{ label: "Master of Business Administration, RMIT University", source: "My Profile" }],
    years: 1.5, yearsSource: "Confirmed by you",
    currentRole: { title: "Client Relations Executive", company: "Acme Startups", source: "My Profile" },
    skills: [{ name: "Stakeholder management", source: "My Profile" }, { name: "Power BI", source: "My Profile" }, { name: "Microsoft Excel", source: "My Profile" }],
    achievements: [{ text: "Increased qualified leads by 20% through targeted campaigns", source: "My Profile" }],
    sponsorshipCountry: "United Arab Emirates", basedIn: "Chennai, India",
  },
  company: { name: "Gulf Advisory", description: "Gulf Advisory helps regional banks transform their operations. Founded in 2009.", descriptionSource: "https://gulf.test", type: "Consulting firm", programmes: [], programmesSource: "" },
  job: { title: "Business Analyst", location: "Dubai", matchingSkills: ["Power BI", "Stakeholder management"], requiredSkills: ["Power BI", "Stakeholder management", "SQL"], source: "https://gulf.test/jobs/1" },
  contact: { name: "Priya Shah", position: "Talent Partner" },
  today: new Date("2026-12-04T00:00:00Z"),
  ...over,
});

describe("message generation", () => {
  it("writes from verified facts only and records every fact with its source", () => {
    const m = generateMessage(base());
    expect(m.subject).toBe("Business Analyst — Alex Morgan");
    expect(m.body).toContain("Hi Priya,");
    expect(m.body).toContain("I hold a Master of Business Administration, RMIT University");
    expect(m.body).toContain("Client Relations Executive at Acme Startups");
    expect(m.body).toContain("Increased qualified leads by 20% through targeted campaigns"); // verbatim
    expect(m.body).toContain("would need visa sponsorship to work in United Arab Emirates");
    expect(m.factsUsed.map((f) => f.label)).toEqual(expect.arrayContaining(["Qualification", "Most recent role", "Achievement (your own words)", "Work authorisation", "About the company", "Role"]));
    expect(m.factsUsed.every((f) => f.source)).toBe(true);
    // Every number in the message comes from a fact (no invented figures).
    const factText = m.factsUsed.map((f) => f.value).join(" ");
    for (const n of m.body.match(/\d+/g) ?? []) expect(factText).toContain(n);
  });

  it("uses placeholders instead of guessing missing details", () => {
    const m = generateMessage(base({ candidate: { ...base().candidate, name: null, email: null, achievements: [] }, company: { ...base().company, description: null } }));
    expect(m.placeholders).toEqual(expect.arrayContaining(["[Your name]", "[Your email]"]));
    expect(m.placeholders.some((p) => p.includes("reason you want to work at Gulf Advisory"))).toBe(true);
    expect(m.body).not.toMatch(/\d+%/);
  });

  it("omits the sponsorship sentence when you untick it, and when it does not apply", () => {
    expect(generateMessage(base({ mentionWorkAuthorisation: false })).body).not.toMatch(/sponsorship/);
    expect(generateMessage(base({ candidate: { ...base().candidate, sponsorshipCountry: null } })).body).not.toMatch(/sponsorship/);
  });

  it("keeps LinkedIn connection requests within the limit", () => {
    for (const tone of ["formal", "friendly", "concise"] as Tone[]) {
      const m = generateMessage(base({ channel: "linkedin", purpose: "connection_request", tone, company: { ...base().company, name: "A Very Long Company Name International Holdings and Partners Limited" }, job: { ...base().job!, title: "Senior Strategy and Business Transformation Programme Analyst (Middle East and Africa)" } }));
      expect(m.limit).toBe(LINKEDIN_CONNECTION_LIMIT);
      expect(m.body.length).toBeLessThanOrEqual(LINKEDIN_CONNECTION_LIMIT);
    }
  });

  it("varies with tone and purpose", () => {
    expect(generateMessage(base({ tone: "formal" })).body).toContain("Dear Priya Shah,");
    expect(generateMessage(base({ tone: "formal" })).body).toContain("Yours sincerely,");
    const spec = generateMessage(base({ purpose: "speculative", job: null }));
    expect(spec.body).toMatch(/could not find an advertised role/);
    expect(spec.subject).toMatch(/Early-career opportunities at Gulf Advisory/);
    const thanks = generateMessage(base({ purpose: "thank_you" }));
    expect(thanks.placeholders).toContain("[date]");
  });

  it("produces a structured cover letter", () => {
    const m = generateMessage(base({ channel: "cover_letter", purpose: "cover_letter" }));
    expect(m.subject).toBeNull();
    expect(m.body.startsWith("4 December 2026")).toBe(true);
    expect(m.body).toContain("I am applying for the Business Analyst position at Gulf Advisory.");
    expect(m.placeholders.some((p) => p.includes("SQL"))).toBe(true); // honest prompt about a missing requirement
  });
});

describe("fact cleaning", () => {
  it("drops garbled skill fragments, canonicalises and de-duplicates", async () => {
    const { cleanSkills } = await import("@/modules/outreach/facts");
    const s = (name: string, source: "resume" | "user_stated" = "resume") => ({ id: name, name, source, category: "business" as const });
    const out = cleanSkills([s("Power BI", "user_stated"), s("Data & Analytics Microsoft Power BI, Microsoft Excel (Advanced"), s("power bi"), s("Stakeholder management"), s("SQL")]);
    expect(out.map((x) => x.name)).toEqual(["Power BI", "Stakeholder management", "SQL"]);
    expect(out[0].source).toBe("resume"); // evidenced version preferred
  });
  it("keeps the two highest degrees and drops a stated one the resume duplicates", async () => {
    const { cleanDegrees } = await import("@/modules/outreach/facts");
    const e = (degree: string, institution: string, source: "resume" | "user_stated") => ({ id: degree, degree, institution, source, location: "", startDate: "", endDate: "", status: "completed" });
    const out = cleanDegrees([
      e("Bachelor of Electrical and Electronics Engineering", "", "user_stated"),
      e("Master of Business Administration (MBA)", "RMIT University · Melbourne", "resume"),
      e("Bachelor of Engineering", "Sri Krishna College of Engineering and Technology · Coimbatore", "resume"),
    ]);
    expect(out.map((d) => d.label)).toEqual(["Master of Business Administration (MBA) from RMIT University", "Bachelor of Engineering from Sri Krishna College of Engineering and Technology"]);
  });
  it("describes self-employment naturally and keeps product names capitalised", async () => {
    const { lowerFirst } = await import("@/modules/outreach/generate");
    expect(lowerFirst("Stakeholder management")).toBe("stakeholder management");
    expect(lowerFirst("Power BI")).toBe("Power BI");
    expect(lowerFirst("Microsoft Excel")).toBe("Microsoft Excel");
    const m = generateMessage(base({ candidate: { ...base().candidate, currentRole: { title: "Freelance Analytics Consultant", company: "Self-employed", source: "x" } } }));
    expect(m.body).toContain("worked as Freelance Analytics Consultant (self-employed)");
  });
});

describe("AI refinement guard", () => {
  const draft = "Hi Priya,\n\nI hold an MBA from RMIT University and worked at Acme. [Your phone]\n\nBest regards,\nAlex";
  it("accepts a pure rewording", () => {
    expect(validateRefinement(draft, "Hi Priya,\n\nI have an MBA from RMIT University and previously worked at Acme. [Your phone]\n\nBest regards,\nAlex").ok).toBe(true);
  });
  it.each([
    ["a new number", "Hi Priya, I hold an MBA from RMIT University, worked at Acme for 3 years. [Your phone] Best regards, Alex"],
    ["a new email", "Hi Priya, I hold an MBA from RMIT University and worked at Acme. [Your phone] alex@x.com Best regards, Alex"],
    ["a new name", "Hi Priya, I hold an MBA from RMIT University and worked at Acme and Deloitte. [Your phone] Best regards, Alex"],
    ["a removed placeholder", "Hi Priya, I hold an MBA from RMIT University and worked at Acme. Best regards, Alex"],
  ])("rejects %s", (_l, out) => {
    expect(validateRefinement(draft, out).ok).toBe(false);
  });
  it("falls back when the model invents", async () => {
    const fake = { name: "fake", generate: async () => "Hi Priya, I led a team of 12 at McKinsey. [Your phone] Best regards, Alex" };
    const r = await refineDraft(fake, draft, "friendly");
    expect(r.ok).toBe(false);
  });
});

describe("application support", () => {
  const { channel: _c, purpose: _p, tone: _t, mentionWorkAuthorisation: _m, ...facts } = base();
  void _c; void _p; void _t; void _m;
  it("answers sponsorship honestly and leaves unknowns as placeholders", () => {
    const a = suggestedAnswers(facts, { salaryText: null });
    expect(a.find((x) => x.question.includes("sponsorship"))!.answer).toMatch(/^Yes\. .*United Arab Emirates/);
    expect(a.find((x) => x.question.includes("salary"))!.placeholders.length).toBe(1);
    expect(a.find((x) => x.question.includes("start"))!.answer).toBe("[Your notice period or availability date]");
    expect(suggestedAnswers(facts, { salaryText: "INR 12,00,000 per year" }).find((x) => x.question.includes("salary"))!.placeholders).toEqual([]);
  });
  it("never suggests claiming skills you do not have", () => {
    const tips = resumeTips({ matchingSkills: ["Power BI"], missingSkills: ["SQL"], optionalMissing: [], unverifiedMatching: ["Power BI"], responsibilities: ["Built Power BI dashboards for sales"], recommendedResume: null });
    expect(tips.find((t) => t.kind === "gap")!.text).toMatch(/only if you genuinely have it/);
    expect(tips.find((t) => t.kind === "strengthen")!.text).toMatch(/add a number only if you have a real one/);
    expect(tips.some((t) => t.kind === "evidence")).toBe(true);
  });
});

describe("tracker and drafts (database)", () => {
  async function setup() {
    const store = await import("@/modules/job-discovery/store");
    const r = store.storeJobs({ sourceKey: "ats-greenhouse", unitKey: "greenhouse:t", sessionId: null, authorisedCountries: ["IN"], jobs: [{
      externalId: `t-${Math.random()}`, sourceUrl: "https://x.test/1", applicationUrl: "https://x.test/apply", title: "Strategy Analyst", companyName: `Trackco ${Math.random().toString(36).slice(2, 6)}`,
      description: "Requirements: Microsoft Excel", location: "Dubai", country: "AE", city: "Dubai", isRemote: false, remoteRestrictions: null, workArrangement: null,
      employmentType: null, seniority: null, salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salaryText: null, postedAt: null,
      postedAtField: null, deadline: null, department: null, fromEmployerSystem: true,
    }] });
    return r.jobIds[0];
  }

  it("tracks a job once, logs status changes and never moves backwards automatically", async () => {
    const apps = await import("@/modules/applications/service");
    const jobId = await setup();
    const first = apps.trackJob(jobId);
    expect(apps.trackJob(jobId)).toEqual({ id: first.id, existed: true });
    apps.setStatus(first.id, "applied");
    let d = apps.getApplication(first.id)!;
    expect(d.application.dateApplied).toBeTruthy();
    expect(d.interactions.some((x) => /New → Applied/.test(x.summary))).toBe(true);
    apps.advanceStatus(first.id, "contacted"); // earlier than "applied" → ignored
    expect(apps.getApplication(first.id)!.application.status).toBe("applied");
    apps.addInterview(first.id, { scheduledAt: "2026-12-10T10:00", format: "Video", interviewers: "Panel", notes: "" });
    d = apps.getApplication(first.id)!;
    expect(d.application.status).toBe("interview_scheduled");
    expect(d.interviews).toHaveLength(1);
  });

  it("refuses duplicate manual entries and lists follow-ups due", async () => {
    const apps = await import("@/modules/applications/service");
    const { id } = apps.addManualApplication({ employerName: "Northwind Ltd", jobTitle: "Business Analyst", applicationUrl: "" });
    expect(() => apps.addManualApplication({ employerName: "Northwind", jobTitle: "business analyst", applicationUrl: "" })).toThrow(/already tracking/);
    apps.updateApplication(id, { followUpAt: "2020-01-01", notes: "=HYPERLINK(\"x\")" });
    expect(apps.followUpsDue().map((a) => a.id)).toContain(id);
    apps.setStatus(id, "rejected");
    expect(apps.followUpsDue().map((a) => a.id)).not.toContain(id);
    expect(apps.applicationsCsv()).toContain(`"'=HYPERLINK(""x"")"`); // formula injection neutralised
  });

  it("saves drafts, refuses 'sent' with unfilled placeholders, then records and advances", async () => {
    const outreach = await import("@/modules/outreach/service");
    const apps = await import("@/modules/applications/service");
    const { getDb } = await import("@/database/client");
    const { job } = await import("@/database/schema");
    const { eq } = await import("drizzle-orm");
    const jobId = await setup();
    const companyId = getDb().select({ c: job.companyId }).from(job).where(eq(job.id, jobId)).get()!.c!;
    const app = apps.trackJob(jobId);
    const input = { companyId, jobId, contactId: null, channel: "email" as const, purpose: "apply_advertised", tone: "friendly" as const, mentionWorkAuthorisation: true };
    const m = outreach.compose(input);
    expect(m.placeholders.length).toBeGreaterThan(0); // the test profile has no name/email
    const id = outreach.saveDraft({ ...input, subject: m.subject, body: m.body, generator: "template", factsUsed: m.factsUsed });
    expect(() => outreach.markSentManually(id)).toThrow(/placeholders/);
    const filled = m.body.replace(/\[[^\]]+\]/g, "filled");
    outreach.saveDraft({ ...input, id, subject: m.subject, body: filled, generator: "template", factsUsed: m.factsUsed });
    outreach.markSentManually(id);
    const d = apps.getApplication(app.id)!;
    expect(d.application.status).toBe("contacted");
    const sent = d.interactions.find((x) => /sent by you/.test(x.summary));
    expect(sent?.content).toBe(filled);
    expect(d.interactions.some((x) => /→ Contacted/.test(x.summary))).toBe(true);
    expect(outreach.getDraft(id)!.status).toBe("sent_manually");
  });
});
