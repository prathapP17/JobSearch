import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { SAMPLE_RESUME } from "./fixtures/sample-resume";
import { IMPLEMENTED_CONNECTORS } from "@/database/sources-catalog";

// Isolated data folder for this test run — never touches the real ./data.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "career-test-"));
process.env.CAREER_DATA_DIR = dir;

let svc: {
  profile: typeof import("@/modules/candidate/service");
  resume: typeof import("@/modules/resume/service");
  prefs: typeof import("@/modules/preferences/service");
  data: typeof import("@/services/storage/data-management");
  merge: typeof import("@/modules/candidate/merge");
  ai: typeof import("@/services/ai");
};

beforeAll(async () => {
  svc = {
    profile: await import("@/modules/candidate/service"),
    resume: await import("@/modules/resume/service"),
    prefs: await import("@/modules/preferences/service"),
    data: await import("@/services/storage/data-management"),
    merge: await import("@/modules/candidate/merge"),
    ai: await import("@/services/ai"),
  };
});

describe("seed", () => {
  it("creates a stated (unverified) profile, preferences and an honest source catalogue", async () => {
    const p = svc.profile.getProfile().data;
    expect(p.education.every((e) => e.source === "user_stated")).toBe(true);
    expect(p.experience).toEqual([]); // nothing invented
    const pref = svc.prefs.getJobPreference().data;
    expect(pref.workAuthorisation.currentCountries).toEqual(["IN"]);
    expect(pref.compensation.currency).toBe("INR");
    const sources = svc.prefs.listSources();
    expect(sources.length).toBeGreaterThan(80);
    // Only sources with an implemented connector may be integrated — and those must be.
    const integrated = sources.filter((s) => s.integrationStatus === "fully_integrated").map((s) => s.key).sort();
    expect(integrated).toEqual(Object.keys(IMPLEMENTED_CONNECTORS).sort());
    expect(sources.filter((s) => s.connectorKey).map((s) => s.key).sort()).toEqual(integrated);
    const { CONNECTORS } = await import("@/connectors");
    expect(CONNECTORS.map((c) => c.sourceKey).sort()).toEqual(integrated);
    expect(sources.find((s) => s.key === "linkedin")?.integrationStatus).toBe("search_link");
  });
});

describe("employer catalogue seed", () => {
  it("seeds verified employers once, fills only empty fields and keeps your removals", async () => {
    const { getDb } = await import("@/database/client");
    const { company, companyCareerPage } = await import("@/database/schema");
    const { seedDatabase } = await import("@/database/seed");
    const { MAJOR_EMPLOYERS } = await import("@/database/employers-catalog");
    const { eq } = await import("drizzle-orm");
    const db = getDb();
    const all = db.select().from(company).all();
    for (const e of MAJOR_EMPLOYERS) {
      const c = all.find((x) => x.name === e.name);
      expect(c, e.name).toBeTruthy();
      expect(c!.integrationMethod).toBe(e.board ? "ats_api" : "careers_page");
      expect(c!.jobSearchUrl).toMatch(/^https:\/\//);
    }
    const boards = db.select().from(companyCareerPage).all();
    for (const e of MAJOR_EMPLOYERS.filter((x) => x.board)) expect(boards.some((b) => b.atsBoardToken === e.board!.token)).toBe(true);
    // Your edits and removals survive a re-seed.
    const mck = all.find((x) => x.name === "McKinsey & Company")!;
    db.update(company).set({ careersUrl: "https://example.org/mine" }).where(eq(company.id, mck.id)).run();
    const kearney = all.find((x) => x.name === "Kearney")!;
    db.delete(company).where(eq(company.id, kearney.id)).run();
    seedDatabase(db);
    expect(db.select().from(company).where(eq(company.id, mck.id)).get()!.careersUrl).toBe("https://example.org/mine");
    expect(db.select().from(company).all().some((x) => x.name === "Kearney")).toBe(false);
  });
});

describe("resumes and profile", () => {
  it("uploads, extracts, merges, saves, sets primary and deletes", async () => {
    const { resume } = await svc.resume.uploadResume({ filename: "cv.txt", buf: Buffer.from(SAMPLE_RESUME), kind: "consulting" });
    expect(resume.extractionStatus).toBe("ok");
    expect(resume.isPrimary).toBe(true);
    expect(svc.profile.getProfile().primaryResumeId).toBe(resume.id);
    const stored = path.join(dir, "uploads", resume.storedFilename);
    expect(fs.readFileSync(stored, "utf8")).toBe(SAMPLE_RESUME); // original kept byte-for-byte

    const dup = await svc.resume.uploadResume({ filename: "copy.txt", buf: Buffer.from(SAMPLE_RESUME) });
    expect(dup.duplicateOf?.id).toBe(resume.id);
    expect(dup.resume.isPrimary).toBe(false);

    const draft = svc.merge.mergeExtraction(svc.profile.getProfile().data, resume.extraction!.profile);
    // The stated MBA is now evidenced by the resume and replaced by the extracted entry.
    expect(draft.education.filter((e) => /business administration/i.test(e.degree))).toHaveLength(1);
    expect(draft.education[0].source).toBe("resume");
    svc.profile.saveProfile(draft);
    expect(svc.profile.getProfile().data.personal.name.value).toBe("Alex Morgan");

    svc.resume.setPrimaryResume(dup.resume.id);
    expect(svc.profile.getProfile().primaryResumeId).toBe(dup.resume.id);

    svc.resume.deleteResume(dup.resume.id);
    expect(fs.existsSync(path.join(dir, "uploads", dup.resume.storedFilename))).toBe(false);
    expect(svc.profile.getProfile().primaryResumeId).toBe(resume.id); // promoted remaining resume
  });

  it("keeps user-confirmed values over a later extraction", () => {
    const current = svc.profile.getProfile().data;
    current.personal.name = { value: "Alex J. Morgan", source: "user_confirmed" };
    const extracted = structuredClone(current);
    extracted.personal.name = { value: "Alex Morgan", source: "resume", confidence: 0.85 };
    expect(svc.merge.mergeExtraction(current, extracted).personal.name.value).toBe("Alex J. Morgan");
  });

  it("rejects invalid profile data", () => {
    expect(() => svc.profile.saveProfile({ personal: {} })).toThrow();
  });

  it("rejects disguised uploads", async () => {
    await expect(svc.resume.uploadResume({ filename: "x.pdf", buf: Buffer.from("nope") })).rejects.toThrow(/not a valid PDF/);
    await expect(svc.resume.uploadResume({ filename: "x.txt", buf: Buffer.alloc(0) })).rejects.toThrow(/empty/);
  });
});

describe("preferences and search profiles", () => {
  it("validates and saves career preferences", () => {
    const d = svc.prefs.getJobPreference().data;
    d.compensation.minimum = 1200000;
    d.workAuthorisation.otherAuthorisations.push({ country: "AU", basis: "Temporary Graduate visa", validUntil: "2027-06-30" });
    svc.prefs.saveJobPreference(d);
    expect(svc.prefs.getJobPreference().data.compensation.minimum).toBe(1200000);
    d.compensation.currency = "rupees";
    expect(() => svc.prefs.saveJobPreference(d)).toThrow();
  });

  it("creates, duplicates, activates and deletes search profiles", () => {
    const base = svc.prefs.getActiveSearchProfile();
    const gulf = svc.prefs.createSearchProfile("Consulting – Gulf", base.id);
    const c = { ...gulf.criteria, worldwide: false, includeCountries: ["AE", "SA", "QA"] };
    svc.prefs.saveSearchProfile(gulf.id, "Consulting – Gulf", c);
    svc.prefs.activateSearchProfile(gulf.id);
    expect(svc.prefs.getActiveSearchProfile().criteria.includeCountries).toEqual(["AE", "SA", "QA"]);
    svc.prefs.deleteSearchProfile(gulf.id);
    expect(svc.prefs.getActiveSearchProfile().id).toBe(base.id);
    expect(() => svc.prefs.deleteSearchProfile(base.id)).toThrow(/at least one/);
  });

  it("adds and removes user sources but protects catalogue sources", () => {
    const s = svc.prefs.addUserSource({ name: "Irish Jobs", url: "https://www.irishjobs.ie/", region: "Ireland", status: "search_link", searchTemplate: "https://www.irishjobs.ie/jobs/{qslug}" });
    expect(s.isUserAdded).toBe(true);
    expect(() => svc.prefs.addUserSource({ name: "x", url: "javascript:alert(1)", region: "", status: "search_link" })).toThrow();
    const linkedin = svc.prefs.listSources().find((x) => x.key === "linkedin")!;
    expect(() => svc.prefs.deleteUserSource(linkedin.id)).toThrow();
    svc.prefs.deleteUserSource(s.id);
  });
});

describe("data management", () => {
  it("exports every table", () => {
    const out = svc.data.exportAllData();
    expect(Object.keys(out.tables)).toHaveLength(22);
    expect(out.tables.resume.length).toBe(1);
  });

  it("backs up and restores, keeping a safety copy", async () => {
    const backup = await svc.data.createBackup();
    const before = svc.profile.getProfile().data.personal.name.value;
    const d = svc.profile.getProfile().data;
    d.personal.name = { value: "Changed After Backup", source: "user_confirmed" };
    svc.profile.saveProfile(d);
    const { safetyBackup } = await svc.data.restoreBackup(fs.readFileSync(backup));
    expect(fs.existsSync(safetyBackup)).toBe(true);
    expect(svc.profile.getProfile().data.personal.name.value).toBe(before);
    await expect(svc.data.restoreBackup(Buffer.from("garbage"))).rejects.toThrow(/Not a SQLite/);
  });

  it("deletes all data and reseeds a clean database", () => {
    svc.data.deleteAllData();
    expect(svc.resume.listResumes()).toEqual([]);
    expect(svc.profile.getProfile().data.personal.name.value).toBeNull();
  });
});

describe("AI adapter", () => {
  it("only allows loopback Ollama addresses", () => {
    expect(svc.ai.isLoopbackUrl("http://127.0.0.1:11434")).toBe(true);
    expect(svc.ai.isLoopbackUrl("http://localhost:11434")).toBe(true);
    expect(svc.ai.isLoopbackUrl("https://api.example.com")).toBe(false);
  });
  it("falls back to no provider when Ollama is not configured", async () => {
    expect(await svc.ai.getAiProvider()).toBeNull();
  });
});
