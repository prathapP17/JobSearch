import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, job, jobMatch } from "@/database/schema";
import { extractRequirements, type JobRequirements } from "@/modules/job-intelligence/requirements";

export interface JobWithReqs { id: string; title: string; discoveredAt: string; cls: string | null; req: JobRequirements }

/** Requirements of every active job (computed locally from stored descriptions). */
export function activeJobRequirements(): JobWithReqs[] {
  return getDb().select({ id: job.id, title: job.title, description: job.description, discoveredAt: job.discoveredAt, industry: company.industry, cls: jobMatch.classification })
    .from(job).leftJoin(company, eq(company.id, job.companyId))
    .leftJoin(jobMatch, and(eq(jobMatch.jobId, job.id), isNull(jobMatch.resumeId)))
    .where(inArray(job.verificationStatus, ["active_verified", "active_not_verified"])).all()
    .map((r) => ({ id: r.id, title: r.title, discoveredAt: r.discoveredAt, cls: r.cls, req: extractRequirements({ title: r.title, description: r.description, companyIndustry: r.industry }) }));
}
