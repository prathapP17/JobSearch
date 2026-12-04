import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, companyCareerPage } from "@/database/schema";
import { getJson, HttpError } from "@/services/http";
import { recordBoardCheck } from "@/connectors/shared";
import { detectAtsBoard } from "./manual-import";
import { normalizeCompany } from "./text";

export const BOARD_PROVIDERS: Record<string, { label: string; url: (t: string) => string; api: (t: string) => string }> = {
  greenhouse: { label: "Greenhouse", url: (t) => `https://job-boards.greenhouse.io/${t}`, api: (t) => `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(t)}/jobs` },
  lever: { label: "Lever", url: (t) => `https://jobs.lever.co/${t}`, api: (t) => `https://api.lever.co/v0/postings/${encodeURIComponent(t)}?mode=json&limit=200` },
  ashby: { label: "Ashby", url: (t) => `https://jobs.ashbyhq.com/${t}`, api: (t) => `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(t)}` },
  smartrecruiters: { label: "SmartRecruiters", url: (t) => `https://jobs.smartrecruiters.com/${t}`, api: (t) => `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(t)}/postings?limit=1` },
};

export function listBoards() {
  return getDb()
    .select({
      id: companyCareerPage.id, provider: companyCareerPage.atsProvider, token: companyCareerPage.atsBoardToken, url: companyCareerPage.url,
      status: companyCareerPage.status, statusDetail: companyCareerPage.statusDetail, jobCount: companyCareerPage.jobCount,
      isEnabled: companyCareerPage.isEnabled, lastCheckedAt: companyCareerPage.lastCheckedAt, companyName: company.name, companyId: company.id,
      industry: company.industry,
    })
    .from(companyCareerPage)
    .innerJoin(company, eq(company.id, companyCareerPage.companyId))
    .orderBy(asc(company.name))
    .all()
    .filter((b) => b.provider && BOARD_PROVIDERS[b.provider]);
}

/** Calls the provider's public API once to confirm the board exists. Returns job count and, if given, the employer's name. */
export async function probeBoard(provider: string, token: string): Promise<{ count: number; name: string | null }> {
  const p = BOARD_PROVIDERS[provider];
  if (!p) throw new Error("Unsupported provider");
  const data = await getJson<unknown>(p.api(token), { signal: AbortSignal.timeout(30_000), retries: 0 });
  if (provider === "greenhouse") {
    const jobs = (data as { jobs: { company_name?: string }[] }).jobs ?? [];
    return { count: jobs.length, name: jobs[0]?.company_name ?? null };
  }
  if (provider === "lever") return { count: (data as unknown[]).length, name: null };
  if (provider === "ashby") return { count: ((data as { jobs?: unknown[] }).jobs ?? []).length, name: null };
  const sr = data as { totalFound?: number; content?: { company?: { name?: string } }[] };
  return { count: sr.totalFound ?? 0, name: sr.content?.[0]?.company?.name ?? null };
}

export async function addBoard(input: { url: string; companyName?: string }): Promise<{ id: string; count: number; companyName: string }> {
  const detected = detectAtsBoard(input.url);
  if (detected && listBoards().some((b) => b.provider === detected.provider && b.token?.toLowerCase() === detected.token.toLowerCase())) {
    throw new Error("That board is already in your list.");
  }
  if (!detected) {
    throw new Error("Not a recognised Greenhouse, Lever, Ashby or SmartRecruiters careers address. For other careers pages, use “Import a job” or add it as a source.");
  }
  let probe: { count: number; name: string | null };
  try {
    probe = await probeBoard(detected.provider, detected.token);
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) throw new Error(`No public ${BOARD_PROVIDERS[detected.provider].label} board named “${detected.token}” exists.`);
    throw new Error(`Could not reach the board: ${(e as Error).message}`);
  }
  if (detected.provider === "smartrecruiters" && probe.count === 0 && !probe.name) {
    throw new Error(`SmartRecruiters returned no postings for “${detected.token}”. Check the company identifier in the URL.`);
  }
  const companyName = input.companyName?.trim() || probe.name || detected.token.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const db = getDb();
  const normalizedName = normalizeCompany(companyName) || companyName.toLowerCase();
  db.insert(company).values({ name: companyName, normalizedName }).onConflictDoNothing({ target: company.normalizedName }).run();
  const c = db.select({ id: company.id }).from(company).where(eq(company.normalizedName, normalizedName)).get()!;
  const row = db.insert(companyCareerPage).values({
    companyId: c.id, atsProvider: detected.provider, atsBoardToken: detected.token, url: BOARD_PROVIDERS[detected.provider].url(detected.token),
  }).returning({ id: companyCareerPage.id }).get();
  recordBoardCheck(row.id, probe.count ? "ok" : "empty", probe.count);
  return { id: row.id, count: probe.count, companyName };
}

export function setBoardEnabled(id: string, enabled: boolean) {
  getDb().update(companyCareerPage).set({ isEnabled: enabled }).where(eq(companyCareerPage.id, id)).run();
}

export function removeBoard(id: string) {
  getDb().delete(companyCareerPage).where(eq(companyCareerPage.id, id)).run();
}
