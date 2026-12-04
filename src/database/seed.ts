import { sql } from "drizzle-orm";
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { eq } from "drizzle-orm";
import { IMPLEMENTED_CONNECTORS, SOURCE_CATALOG, STARTER_BOARDS } from "./sources-catalog";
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
