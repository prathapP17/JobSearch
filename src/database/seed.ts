import { sql } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { eq } from "drizzle-orm";
import { IMPLEMENTED_CONNECTORS, SOURCE_CATALOG, STARTER_BOARDS } from "./sources-catalog";
import { MAJOR_EMPLOYERS } from "./employers-catalog";
import { normalizeCompany } from "@/modules/job-discovery/text";
import {
  initialStatedProfile,
  defaultJobPreference,
  defaultSearchCriteria,
  DEFAULT_MATCH_WEIGHTS,
} from "@/modules/candidate/defaults";

/**
 * Idempotent seed: inserts catalogue sources that are missing (never overwrites a
 * user's edits to an existing source) and creates singleton rows on first run.
 */
export function seedDatabase(db: BetterSQLite3Database<typeof schema>): void {
  db.transaction((tx) => {
    for (const s of SOURCE_CATALOG) {
      tx.insert(schema.jobSource)
        .values({
          key: s.key,
          name: s.name,
          url: s.url,
          region: s.region,
          category: s.category,
          integrationStatus: s.status,
          searchUrlTemplate: s.search ?? null,
          notes: s.notes ?? null,
          isEnabled: s.status !== "restricted" && s.status !== "unavailable",
        })
        .onConflictDoNothing({ target: schema.jobSource.key })
        .run();
    }

    // Connector status reflects code that exists: set it for implemented connectors, clear it otherwise.
    for (const s of tx.select().from(schema.jobSource).all()) {
      const impl = IMPLEMENTED_CONNECTORS[s.key];
      const catalog = SOURCE_CATALOG.find((c) => c.key === s.key);
      if (impl && (s.connectorKey !== impl.connectorKey || (catalog?.notes && s.notes !== catalog.notes))) {
        tx.update(schema.jobSource).set({ connectorKey: impl.connectorKey, integrationStatus: "fully_integrated", lastTestedAt: impl.testedOn, lastTestResult: "Live endpoint returned listings", notes: catalog?.notes ?? s.notes })
          .where(eq(schema.jobSource.id, s.id)).run();
      } else if (!impl && s.connectorKey) {
        tx.update(schema.jobSource).set({ connectorKey: null, integrationStatus: catalog?.status ?? s.integrationStatus })
          .where(eq(schema.jobSource.id, s.id)).run();
      }
    }

    const boardsSeeded = tx.select().from(schema.userSetting).where(eq(schema.userSetting.key, "starterBoardsSeeded")).get();
    if (!boardsSeeded) {
      for (const b of STARTER_BOARDS) {
        const normalizedName = normalizeCompany(b.company);
        tx.insert(schema.company).values({ name: b.company, normalizedName, website: b.website, industry: b.note })
          .onConflictDoNothing({ target: schema.company.normalizedName }).run();
        const c = tx.select({ id: schema.company.id }).from(schema.company).where(eq(schema.company.normalizedName, normalizedName)).get()!;
        tx.insert(schema.companyCareerPage).values({
          companyId: c.id, atsProvider: b.provider, atsBoardToken: b.token,
          url: { greenhouse: `https://job-boards.greenhouse.io/${b.token}`, lever: `https://jobs.lever.co/${b.token}`, ashby: `https://jobs.ashbyhq.com/${b.token}`, smartrecruiters: `https://jobs.smartrecruiters.com/${b.token}` }[b.provider] ?? b.website,
        }).onConflictDoNothing().run();
      }
      // Seed once only, so boards you remove stay removed.
      tx.insert(schema.userSetting).values({ key: "starterBoardsSeeded", value: true }).run();
    }

    const employersSeeded = tx.select().from(schema.userSetting).where(eq(schema.userSetting.key, "majorEmployersSeeded")).get();
    if (!employersSeeded) {
      for (const e of MAJOR_EMPLOYERS) {
        const normalizedName = normalizeCompany(e.name);
        const integrationMethod = e.board ? "ats_api" : "careers_page";
        tx.insert(schema.company).values({
          name: e.name, normalizedName, website: e.website, careersUrl: e.careersUrl, jobSearchUrl: e.jobSearchUrl,
          industry: e.industry, recruitmentPlatform: e.platform, integrationMethod, notes: e.note ?? null,
          provenance: { careersUrl: e.careersUrl, jobSearchUrl: e.jobSearchUrl, recruitmentPlatform: e.jobSearchUrl },
        }).onConflictDoNothing({ target: schema.company.normalizedName }).run();
        const c = tx.select().from(schema.company).where(eq(schema.company.normalizedName, normalizedName)).get()!;
        // An employer you already had: fill only the fields that are empty; never overwrite yours.
        const fill: Partial<typeof schema.company.$inferInsert> = {};
        if (!c.website) fill.website = e.website;
        if (!c.careersUrl) fill.careersUrl = e.careersUrl;
        if (!c.jobSearchUrl) fill.jobSearchUrl = e.jobSearchUrl;
        if (!c.industry) fill.industry = e.industry;
        if (!c.recruitmentPlatform) fill.recruitmentPlatform = e.platform;
        if (!c.integrationMethod) fill.integrationMethod = integrationMethod;
        if (Object.keys(fill).length) {
          fill.provenance = { ...(c.provenance ?? {}), ...Object.fromEntries(Object.keys(fill).filter((k) => k !== "industry").map((k) => [k, e.jobSearchUrl])) };
          tx.update(schema.company).set(fill).where(eq(schema.company.id, c.id)).run();
        }
        if (e.board) {
          const url = { greenhouse: `https://job-boards.greenhouse.io/${e.board.token}`, lever: `https://jobs.lever.co/${e.board.token}`, ashby: `https://jobs.ashbyhq.com/${e.board.token}`, smartrecruiters: `https://jobs.smartrecruiters.com/${e.board.token}` }[e.board.provider];
          tx.insert(schema.companyCareerPage).values({ companyId: c.id, atsProvider: e.board.provider, atsBoardToken: e.board.token, url }).onConflictDoNothing().run();
        }
      }
      // Seed once only, so employers or boards you remove stay removed.
      tx.insert(schema.userSetting).values({ key: "majorEmployersSeeded", value: true }).run();
    }

    // Employers with a job-system board are searched automatically; record that where it is not set yet.
    tx.run(sql`UPDATE company SET integration_method = 'ats_api' WHERE integration_method IS NULL AND id IN (SELECT company_id FROM company_career_page WHERE ats_provider IS NOT NULL)`);

    const hasProfile = tx.select({ n: sql<number>`count(*)` }).from(schema.candidateProfile).get();
    if (!hasProfile?.n) {
      tx.insert(schema.candidateProfile).values({ data: initialStatedProfile() }).run();
    }

    const hasPref = tx.select({ n: sql<number>`count(*)` }).from(schema.jobPreference).get();
    if (!hasPref?.n) {
      tx.insert(schema.jobPreference).values({ data: defaultJobPreference() }).run();
    }

    const hasSearch = tx.select({ n: sql<number>`count(*)` }).from(schema.searchProfile).get();
    if (!hasSearch?.n) {
      tx.insert(schema.searchProfile)
        .values({ name: "Default — worldwide consulting & analysis", isActive: true, criteria: defaultSearchCriteria() })
        .run();
    }

    tx.insert(schema.userSetting)
      .values({ key: "matchWeights", value: DEFAULT_MATCH_WEIGHTS })
      .onConflictDoNothing()
      .run();
    tx.insert(schema.userSetting)
      .values({ key: "ai", value: { provider: "none", ollamaUrl: "http://127.0.0.1:11434", model: "" } })
      .onConflictDoNothing()
      .run();
  });
}
