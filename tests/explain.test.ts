import { describe, expect, it } from "vitest";
import { deterministicExplanation, explainWithAi } from "@/modules/job-intelligence/explain";
import type { MatchBreakdown } from "@/types/domain";

const breakdown = {
  components: [
    { key: "skills", label: "Skills", weight: 30, assessed: true, score: 82, notes: [] },
    { key: "experience", label: "Relevant experience", weight: 20, assessed: true, score: 40, notes: [] },
    { key: "compensationGrowth", label: "Compensation", weight: 5, assessed: false, score: 0, notes: [] },
  ],
  strengths: ["Your MBA matches the listing's preference for an MBA"],
  gaps: ["Missing required skills: SQL"],
  concerns: [],
  matchingSkills: ["Power BI"],
  missingSkills: ["SQL"],
  transferableSkills: [{ wanted: "Tableau", from: "Power BI" }],
  roleFamily: "Business analysis",
  nextStep: "Tailor your resume and apply.",
} as unknown as MatchBreakdown;
const m = { score: 72, classification: "Strong Match", dataConfidence: "high", breakdown };

describe("match explanation", () => {
  it("is built only from the breakdown", () => {
    const t = deterministicExplanation(m);
    expect(t).toMatch(/72 \(Strong Match\)/);
    expect(t).toMatch(/business analysis role/);
    expect(t).toMatch(/Strongest factor: skills \(82\)/);
    expect(t).toMatch(/Not assessed .*compensation/);
    expect(t).toMatch(/Power BI towards Tableau/);
  });
  it("keeps honest AI wording and rejects invented facts", async () => {
    const base = deterministicExplanation(m);
    const honest = { name: "fake", generate: async () => "You score 72, a Strong Match. Your MBA helps and Power BI partly carries over to Tableau, but SQL is missing. Tailor your resume and apply." };
    expect((await explainWithAi(honest, base)).ok).toBe(true);
    const inventing = { name: "fake", generate: async () => "You score 72 and your 5 years at Deloitte make you a great fit." };
    expect((await explainWithAi(inventing, base)).ok).toBe(false);
  });
});
