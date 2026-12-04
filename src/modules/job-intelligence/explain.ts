/**
 * Plain-English match explanations.
 * The deterministic summary is always available and built only from the stored breakdown.
 * A local model (Ollama) may reword it; the rewording must pass `validateRefinement`
 * (no new numbers, names, links or emails), otherwise the deterministic text is kept.
 */
import type { MatchBreakdown } from "@/types/domain";
import type { AiProvider } from "@/services/ai";
import { validateRefinement } from "@/modules/outreach/refine";

export function deterministicExplanation(m: { score: number; classification: string; dataConfidence: string; breakdown: MatchBreakdown }): string {
  const b = m.breakdown;
  const lines: string[] = [];
  lines.push(`This role scores ${m.score} (${m.classification}) for professional fit, with ${m.dataConfidence} data confidence.${b.roleFamily ? ` It reads as a ${b.roleFamily.toLowerCase()} role.` : ""}`);
  const assessed = b.components.filter((c) => c.assessed).sort((a, z) => z.score - a.score);
  if (assessed.length) {
    const top = assessed[0];
    const low = assessed[assessed.length - 1];
    lines.push(`Strongest factor: ${top.label.toLowerCase()} (${top.score}).${low !== top ? ` Weakest: ${low.label.toLowerCase()} (${low.score}).` : ""}`);
  }
  const skipped = b.components.filter((c) => !c.assessed).map((c) => c.label.toLowerCase());
  if (skipped.length) lines.push(`Not assessed because the listing did not say: ${skipped.join(", ")}.`);
  if (b.strengths.length) lines.push(`In your favour: ${b.strengths.slice(0, 3).join("; ")}.`);
  const gaps = [...b.gaps, ...(b.experienceGaps ?? [])];
  if (gaps.length) lines.push(`Gaps: ${gaps.slice(0, 3).join("; ")}.`);
  if (b.transferableSkills?.length) lines.push(`Partly transferable: ${b.transferableSkills.map((t) => `${t.from} towards ${t.wanted}`).join(", ")}.`);
  if (b.concerns.length) lines.push(`Watch out: ${b.concerns[0]}`);
  lines.push(`Next step: ${b.nextStep}`);
  return lines.join("\n");
}

export async function explainWithAi(provider: AiProvider, base: string): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  const system = "You explain job-match results to a job seeker in plain, friendly English. Use only the facts given. Do not add skills, numbers, names, companies, links or claims. Keep it short. Return only the explanation.";
  const out = (await provider.generate(`Explain this match result:\n${base}`, { system, temperature: 0.2 })).trim().replace(/^```\w*\n?|```$/g, "").trim();
  const v = validateRefinement(base, out);
  return v.ok ? { ok: true, text: out } : { ok: false, reason: v.reason };
}
