/**
 * Skills-gap analysis (spec §15.1). Pure: takes job requirements and candidate facts.
 */
import { canonicalSkill, type CandidateFacts } from "@/modules/job-intelligence/candidate";
import { SKILL_LEXICON } from "@/modules/resume/skills-lexicon";
import { guidanceFor, type SkillGuidance } from "./resources";
import type { JobWithReqs } from "./job-reqs";

export type GapClass = "demonstrated" | "needs_evidence" | "missing" | "optional";
export const GAP_LABEL: Record<GapClass, string> = {
  demonstrated: "Already demonstrated",
  needs_evidence: "Mentioned — needs stronger evidence",
  missing: "Missing",
  optional: "Optional advantage",
};

export interface SkillGapRow {
  skill: string;
  key: string;
  jobs: number;
  share: number; // % of relevant vacancies
  required: number;
  optional: number;
  cls: GapClass;
  reason: string;
  guidance: SkillGuidance | null;
}

const GENERIC = new Set(["communication", "research", "leadership", "presentation skills", "problem solving", "sales", "marketing", "consulting"]);

export function skillsGap(jobs: JobWithReqs[], cand: CandidateFacts, opts: { limit?: number } = {}) {
  // Relevant = not rated a poor match (all jobs when none are scored yet).
  const scored = jobs.some((j) => j.cls);
  const relevant = jobs.filter((j) => !scored || (j.cls && j.cls !== "Poor Match"));
  const tally = new Map<string, { skill: string; jobs: Set<string>; required: number; optional: number }>();
  for (const j of relevant) {
    for (const [list, kind] of [[j.req.requiredSkills, "required"], [j.req.optionalSkills, "optional"]] as const) {
      for (const s of list) {
        const key = canonicalSkill(s);
        const t = tally.get(key) ?? { skill: s, jobs: new Set<string>(), required: 0, optional: 0 };
        if (!t.jobs.has(j.id)) { t.jobs.add(j.id); t[kind]++; }
        tally.set(key, t);
      }
    }
  }
  const roleText = cand.experienceText;
  const evidencedInRoles = (key: string, skill: string) => {
    const lex = SKILL_LEXICON.find((e) => e.name.toLowerCase() === key);
    return lex ? lex.patterns.some((p) => p.test(roleText)) : new RegExp(`\\b${skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(roleText);
  };
  const rows: SkillGapRow[] = [...tally.entries()].map(([key, t]) => {
    const has = key === "mba" ? cand.hasMba : cand.skills.has(key);
    const stated = cand.unverifiedSkills.has(key);
    const inRoles = evidencedInRoles(key, t.skill);
    let cls: GapClass;
    let reason: string;
    if (has && !stated && (inRoles || key === "mba")) { cls = "demonstrated"; reason = "In your resume and shown in your role descriptions."; }
    else if (has) { cls = "needs_evidence"; reason = stated ? "Stated in your brief but not yet evidenced by your resume." : "Listed as a skill, but no role description shows you using it."; }
    else if (t.optional > t.required) { cls = "optional"; reason = "Usually listed as preferred rather than required."; }
    else { cls = "missing"; reason = "Not in your profile."; }
    return {
      skill: t.skill, key, jobs: t.jobs.size, share: relevant.length ? Math.round((100 * t.jobs.size) / relevant.length) : 0,
      required: t.required, optional: t.optional, cls, reason,
      guidance: cls === "demonstrated" ? null : guidanceFor(key),
    };
  }).filter((r) => !(GENERIC.has(r.key) && r.cls === "demonstrated"))
    .sort((a, b) => b.jobs - a.jobs || a.skill.localeCompare(b.skill))
    .slice(0, opts.limit ?? 30);

  const dates = relevant.map((j) => j.discoveredAt).sort();
  return {
    relevantJobs: relevant.length,
    totalJobs: jobs.length,
    withSkills: relevant.filter((j) => j.req.requiredSkills.length + j.req.optionalSkills.length > 0).length,
    period: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null,
    rows,
    counts: (Object.keys(GAP_LABEL) as GapClass[]).map((c) => ({ cls: c, n: rows.filter((r) => r.cls === c).length })),
  };
}
