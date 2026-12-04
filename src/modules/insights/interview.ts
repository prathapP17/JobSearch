/**
 * Interview preparation (spec §15.3). Questions come from the listing; STAR answers are
 * scaffolds built from YOUR real bullets — situations and results you must supply stay as
 * [placeholders]. No personal example is invented.
 */
import type { JobRequirements } from "@/modules/job-intelligence/requirements";
import type { ExperienceEntry } from "@/types/domain";
import { lowerFirst } from "@/modules/outreach/generate";

export interface Star { situation: string; task: string; action: string; result: string; basedOn: string | null }
export interface PrepQuestion { q: string; why: string; star?: Star }

const RESP_HEAD = /^(\W*)(responsibilities|key responsibilities|what you('|’)ll do|what you will do|the role|your role|in this role|key duties|day[- ]to[- ]day|you will)\b/i;
const STOP_HEAD = /^(\W*)(requirements?|qualifications|what you('|’)ll need|about you|you have|benefits|what we offer|about us|nice to have|preferred)\b/i;

export function roleResponsibilities(description: string | null, max = 5): string[] {
  if (!description) return [];
  const lines = description.split("\n").map((l) => l.trim()).filter(Boolean);
  const out: string[] = [];
  let on = false;
  for (const l of lines) {
    if (l.length < 70 && RESP_HEAD.test(l)) { on = true; continue; }
    if (on && l.length < 70 && STOP_HEAD.test(l)) break;
    if (on && l.length > 20) out.push(l.replace(/^[•\-*–]\s*/, ""));
    if (out.length >= max) break;
  }
  if (!out.length) for (const l of lines) if (/^[•\-*–]/.test(l) && l.length > 25) { out.push(l.replace(/^[•\-*–]\s*/, "")); if (out.length >= max) break; }
  return out;
}

const TECH: [RegExp, string[]][] = [
  [/consult|strategy|advisory/i, [
    "Walk me through how you would structure a client problem such as declining profitability.",
    "Estimate the market size for a product of your choice — talk through your assumptions.",
    "How would you prioritise recommendations when the client has limited budget?",
  ]],
  [/business analyst|analyst/i, [
    "How do you gather and validate requirements from stakeholders who disagree?",
    "Describe how you would map and improve an existing process.",
    "How would you check that a dashboard's numbers are correct?",
  ]],
  [/data|bi\b|insight/i, ["How would you answer a business question with SQL — talk through the query.", "How do you choose the right chart for an executive audience?"]],
  [/project|program|pmo|coordinator/i, ["How do you handle a project that is slipping behind schedule?", "What goes into a good risk log, and how do you keep it useful?"]],
  [/sustainab|esg|climate|carbon/i, ["Explain the difference between scope 1, 2 and 3 emissions.", "Which sustainability reporting frameworks do you know, and how do they differ?"]],
  [/business development|sales|partnership|account/i, ["How would you build a pipeline in a new market?", "Walk me through how you qualify a lead."]],
  [/transformation|change/i, ["How do you get adoption for a change people resist?", "How would you measure whether a transformation succeeded?"]],
];

const BEHAVIOURAL: { q: string; keywords: string[] }[] = [
  { q: "Tell me about a time you worked with a difficult stakeholder or client.", keywords: ["client", "stakeholder", "customer", "feedback"] },
  { q: "Describe a time you solved a problem using data or analysis.", keywords: ["analys", "data", "dashboard", "excel", "power bi", "report", "insight"] },
  { q: "Tell me about a project you coordinated from start to finish.", keywords: ["project", "coordinat", "deliver", "plan", "end to end", "engagement"] },
  { q: "Give an example of when you had to manage competing priorities.", keywords: ["deadline", "prioriti", "multiple", "time", "deliver"] },
  { q: "Tell me about a time you influenced a decision without formal authority.", keywords: ["recommend", "present", "proposal", "persuad", "influenc", "explain"] },
];

export function starFor(question: string, keywords: string[], experience: ExperienceEntry[]): Star {
  let best: { line: string; role: ExperienceEntry; score: number } | null = null;
  for (const role of experience) {
    for (const line of [...role.achievements, ...role.responsibilities]) {
      // Only real sentences can serve as an "Action" — skip headings or titles caught in the bullets.
      if (line.trim().split(/\s+/).length < 6) continue;
      const l = line.toLowerCase();
      const score = keywords.filter((k) => l.includes(k)).length;
      if (score > 0 && (!best || score > best.score)) best = { line, role, score };
    }
  }
  if (!best) {
    return {
      situation: "[Describe the context: where you were, who was involved, what was at stake]",
      task: "[What you were responsible for]",
      action: "[What you did — add this example to your profile so it can be suggested]",
      result: "[The outcome — include a number only if it is real]",
      basedOn: null,
    };
  }
  const where = [best.role.title, best.role.company].filter(Boolean).join(" at ");
  const result = best.role.achievements.find((a) => a !== best!.line && a.trim().split(/\s+/).length >= 4);
  return {
    situation: `[At ${where || "this role"}: describe the situation — the client, team or problem]`,
    task: "[What you were specifically responsible for]",
    action: best.line,
    result: result ?? "[The outcome — include a number only if it is real]",
    basedOn: where || null,
  };
}

export function interviewPrep(input: { title: string; description: string | null; req: JobRequirements; companyName: string; programmes: string[]; experience: ExperienceEntry[] }) {
  const resp = roleResponsibilities(input.description);
  const roleQuestions: PrepQuestion[] = [
    ...input.req.requiredSkills.slice(0, 4).map((s) => ({
      q: `Can you walk us through a time you used ${lowerFirst(s)}?`,
      why: `The listing asks for ${s}.`,
      star: starFor(s, s.toLowerCase().split(/\s+/).map((w) => w.slice(0, 6)), input.experience),
    })),
    ...resp.slice(0, 3).map((r) => ({ q: `How would you approach this part of the role: “${r.replace(/\.$/, "")}”?`, why: "Taken from the listing's responsibilities." })),
  ];
  const technical = TECH.filter(([re]) => re.test(`${input.title} ${input.description ?? ""}`.slice(0, 3000))).flatMap(([, qs]) => qs).slice(0, 6)
    .map((q) => ({ q, why: "Common for this type of role." }));
  const behavioural = BEHAVIOURAL.map((b) => ({ q: b.q, why: "Standard behavioural question — answer in STAR format.", star: starFor(b.q, b.keywords, input.experience) }));
  const ask = [
    `What would success look like in the first six months for the ${input.title} role?`,
    `How is the team structured, and who would I work with most closely?`,
    input.programmes.length ? `How does ${input.companyName}'s ${input.programmes[0]} support people in their first year?` : `What training and development do new joiners at ${input.companyName} typically receive?`,
    "What are the biggest challenges the team is working on right now?",
    "What are the next steps in the process, and when should I expect to hear back?",
  ];
  return { roleQuestions, technical, behavioural, ask, responsibilities: resp };
}
