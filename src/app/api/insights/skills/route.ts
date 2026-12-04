import { connection } from "next/server";
import { activeJobRequirements } from "@/modules/insights/job-reqs";
import { skillsGap, GAP_LABEL } from "@/modules/insights/skills-gap";
import { currentCandidateFacts } from "@/modules/job-intelligence/service";

const csv = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function GET() {
  await connection();
  const g = skillsGap(activeJobRequirements(), currentCandidateFacts(), { limit: 200 });
  const lines = g.rows.map((r) => [r.skill, r.jobs, r.share, r.required, r.optional, GAP_LABEL[r.cls], r.reason, r.guidance?.project ?? "", r.guidance?.resources.map((x) => `${x.title} <${x.url}>`).join("; ") ?? ""].map(csv).join(","));
  const body = [`# Based on ${g.relevantJobs} relevant vacancies of ${g.totalJobs} active jobs`, "Skill,Vacancies,Share %,Required,Preferred,Status,Why,Practical project,Free resources", ...lines].join("\n");
  return new Response("﻿" + body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="skills-gap-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" } });
}
