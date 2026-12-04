/**
 * Measures matching quality against the hand-assessed evaluation set.
 * Metrics: class accuracy (score's class in the accepted set) and pairwise tier ordering
 * (for vacancies in different tiers, the better tier should score higher).
 */
import { describe, expect, it } from "vitest";
import { EVAL_VACANCIES, evalCandidate } from "./fixtures/match-eval";
import { extractRequirements } from "@/modules/job-intelligence/requirements";
import { candidateFacts } from "@/modules/job-intelligence/candidate";
import { scoreJob } from "@/modules/job-intelligence/scoring";
import { assessEligibility } from "@/modules/job-intelligence/eligibility";
import { defaultJobPreference, defaultSearchCriteria, DEFAULT_MATCH_WEIGHTS } from "@/modules/candidate/defaults";

export function runEval() {
  const cand = candidateFacts(evalCandidate(), null);
  const prefs = defaultJobPreference();
  const criteria = { ...defaultSearchCriteria(), categories: ["consulting", "business-analysis", "project-management", "sustainability", "business-management", "sales-bd", "hr"] };
  const rows = EVAL_VACANCIES.map((v) => {
    const req = extractRequirements({ title: v.title, description: v.description });
    const elig = assessEligibility({ country: v.country, isRemote: !!v.isRemote, remoteRestrictions: null, sponsorshipStatus: "not_mentioned" }, prefs.workAuthorisation);
    const r = scoreJob({
      job: { title: v.title, description: v.description, country: v.country, isRemote: !!v.isRemote, postedAt: null, salaryMin: null, salaryMax: null, salaryCurrency: null, salaryPeriod: null, salaryText: null },
      req, cand, prefs, criteria, weights: DEFAULT_MATCH_WEIGHTS, fx: null, eligibility: elig.status,
    });
    return { v, score: r.score, cls: r.classification, ok: v.accept.includes(r.classification) };
  });
  let pairs = 0, ordered = 0;
  for (const a of rows) for (const b of rows) if (a.v.tier < b.v.tier) { pairs++; if (a.score > b.score) ordered++; }
  return { rows, accuracy: rows.filter((r) => r.ok).length / rows.length, pairwise: ordered / pairs };
}

describe("matching evaluation", () => {
  it("meets the quality bar on the hand-assessed vacancies", () => {
    const e = runEval();
    for (const r of e.rows) console.log(`EVAL ${r.ok ? "✓" : "✗"} tier ${r.v.tier} ${String(r.score).padStart(3)} ${r.cls.padEnd(20)} ${r.v.title}`);
    console.log(`EVAL accuracy ${(100 * e.accuracy).toFixed(0)}% · pairwise ordering ${(100 * e.pairwise).toFixed(0)}%`);
    expect(e.accuracy).toBeGreaterThanOrEqual(Number(process.env.EVAL_MIN_ACCURACY ?? 0.95));
    expect(e.pairwise).toBeGreaterThanOrEqual(Number(process.env.EVAL_MIN_PAIRWISE ?? 0.88));
  });
});
