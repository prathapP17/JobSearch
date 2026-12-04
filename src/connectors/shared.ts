import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, companyCareerPage } from "@/database/schema";
import type { NormalizedJob } from "@/modules/job-discovery/types";
import { parseLocation } from "@/modules/job-discovery/location";
import { normalizeEmploymentType, normalizeWorkArrangement } from "@/modules/job-discovery/classify";

export function baseJob(p: Partial<NormalizedJob> & Pick<NormalizedJob, "externalId" | "sourceUrl" | "title" | "companyName">): NormalizedJob {
  const loc = parseLocation(p.location ?? null);
  const isRemote = p.isRemote ?? loc.isRemote;
  return {
    applicationUrl: null, description: null, location: null, country: loc.country, city: loc.city,
    remoteRestrictions: null, workArrangement: null, employmentType: null, seniority: null,
    salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salaryText: null,
    postedAt: null, postedAtField: null, deadline: null, department: null, fromEmployerSystem: false,
    ...p,
    isRemote,
    title: p.title.trim(),
    companyName: p.companyName.trim(),
  };
}

export const finishJob = (j: NormalizedJob): NormalizedJob => ({
  ...j,
  employmentType: normalizeEmploymentType(j.employmentType),
  workArrangement: normalizeWorkArrangement(j.workArrangement, j.isRemote),
});

export interface Board {
  id: string;
  token: string;
  companyName: string;
  companyId: string;
}

/** Employer boards registered for an ATS provider (Job Sources → Employer career boards). */
export function boardsFor(provider: string): Board[] {
  return getDb()
    .select({ id: companyCareerPage.id, token: companyCareerPage.atsBoardToken, companyName: company.name, companyId: company.id })
    .from(companyCareerPage)
    .innerJoin(company, eq(company.id, companyCareerPage.companyId))
    .where(and(eq(companyCareerPage.atsProvider, provider), eq(companyCareerPage.isEnabled, true), eq(company.isEnabled, true)))
    // Your priority employers are searched first.
    .orderBy(desc(company.priority), asc(company.name))
    .all()
    .filter((b): b is Board => !!b.token);
}

export function recordBoardCheck(id: string, status: "ok" | "empty" | "not_found" | "error", jobCount: number | null, detail?: string) {
  getDb().update(companyCareerPage)
    .set({ status, jobCount, statusDetail: detail ?? null, lastCheckedAt: new Date().toISOString() })
    .where(eq(companyCareerPage.id, id)).run();
}
