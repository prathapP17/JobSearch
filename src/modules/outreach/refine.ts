/**
 * Optional wording refinement by a local model. The model may only rephrase.
 * Its output is rejected if it introduces any number, email address, link or capitalised
 * name/term that the original draft did not contain, or drops a [placeholder].
 */
import type { AiProvider } from "@/services/ai";

const NUM = /\d[\d,.%]*/g;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const URL_RE = /https?:\/\/\S+/g;
const PLACEHOLDER = /\[[^\]]{3,160}\]/g;
const PROPER = /\b[A-Z][a-zA-Z&'-]{2,}(?:\s+[A-Z][a-zA-Z&'-]{2,})*/g;
const COMMON = new Set(["I", "The", "Dear", "Hello", "Hi", "Thank", "Thanks", "Best", "Kind", "Regards", "Yours", "Sincerely", "My", "In", "For", "As", "It", "This", "Would", "Could", "If", "We", "You", "Your", "Please", "What", "With", "When", "Looking", "Many", "Warm", "Recently", "Currently", "Having", "During", "While", "Since", "Given", "Also", "However", "Additionally", "Furthermore", "Moreover", "Overall", "Ultimately", "Together", "Here", "Hope", "Happy", "Glad", "Re"]);

const set = (s: string, re: RegExp) => new Set((s.match(re) ?? []).map((x) => x.replace(/[.,]+$/, "")));

export function validateRefinement(original: string, refined: string): { ok: true } | { ok: false; reason: string } {
  if (!refined.trim()) return { ok: false, reason: "The model returned nothing." };
  if (refined.length > original.length * 1.6 + 200) return { ok: false, reason: "The rewrite was much longer than the draft." };
  for (const [label, re] of [["number", NUM], ["email address", EMAIL], ["link", URL_RE]] as const) {
    const before = set(original, re);
    const added = [...set(refined, re)].filter((x) => !before.has(x));
    if (added.length) return { ok: false, reason: `It added a ${label} not in your draft (${added[0]}).` };
  }
  const missing = [...set(original, PLACEHOLDER)].filter((p) => !refined.includes(p));
  if (missing.length) return { ok: false, reason: `It removed a placeholder you still need to fill (${missing[0]}).` };
  const known = original.toLowerCase();
  const newNames = [...set(refined, PROPER)].filter((w) => !COMMON.has(w.split(/\s+/)[0]) && !known.includes(w.toLowerCase()));
  if (newNames.length) return { ok: false, reason: `It introduced a name or term not in your draft (“${newNames[0]}”).` };
  return { ok: true };
}

export async function refineDraft(provider: AiProvider, body: string, tone: string): Promise<{ ok: true; body: string } | { ok: false; reason: string }> {
  const system = "You edit job-search messages. Improve flow and wording only. Do not add facts, achievements, numbers, names, companies, links or claims. Keep every [bracketed placeholder] exactly as written. Keep the same greeting, sign-off and roughly the same length. Return only the rewritten message.";
  const out = (await provider.generate(`Tone: ${tone}.\n\nMessage:\n${body}`, { system, temperature: 0.2 })).trim().replace(/^```\w*\n?|```$/g, "").trim();
  const v = validateRefinement(body, out);
  return v.ok ? { ok: true, body: out } : { ok: false, reason: v.reason };
}
