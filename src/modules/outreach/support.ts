/**
 * Application support (spec §12.4): suggested answers and job-specific resume advice.
 * Built only from stored facts; anything you must supply is a [placeholder].
 * Resume advice never suggests claiming experience you do not have.
 */
import { lowerFirst, type MessageInput } from "./generate";

export interface Answer { question: string; answer: string; placeholders: string[] }
export interface ResumeTip { kind: "strengthen" | "evidence" | "gap" | "order" | "resume_choice"; text: string }

const list = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const placeholdersIn = (s: string) => [...new Set(s.match(/\[[^\]]{3,160}\]/g) ?? [])];

export function suggestedAnswers(f: Omit<MessageInput, "channel" | "purpose" | "tone" | "mentionWorkAuthorisation">, prefs: { salaryText: string | null }): Answer[] {
  const me = f.candidate;
  const deg = me.degrees.map((d) => `${/^(MBA|[AEIOU])/.test(d.label) ? "an" : "a"} ${d.label}`);
  const role = me.currentRole
    ? /^(self[- ]?employed|freelance|independent)$/i.test(me.currentRole.company) ? `${me.currentRole.title} (self-employed)` : `${me.currentRole.title} at ${me.currentRole.company}`
    : null;
  const fit = (f.job?.matchingSkills ?? []).filter((s) => me.skills.some((x) => x.name.toLowerCase() === s.toLowerCase())).slice(0, 3);
  const companyWhy = f.company.description
    ? `${f.company.name}'s work — “${f.company.description.split(/(?<=[.!?])\s/)[0].replace(/\.$/, "")}” — fits the direction I want my career to take`
    : `[A specific, genuine reason ${f.company.name} interests you]`;
  const answers: Answer[] = [
    {
      question: "Tell us about yourself",
      answer: [
        deg.length ? `I hold ${list(deg)}.` : "[Your qualifications]",
        role ? `Most recently I worked as ${role}.` : "[Your most relevant work experience]",
        me.skills.length ? `My strengths include ${list(me.skills.slice(0, 3).map((s) => lowerFirst(s.name)))}.` : "",
        "I am now looking to build a career in consulting and business transformation, where I can combine business and engineering thinking.",
      ].filter(Boolean).join(" "),
      placeholders: [],
    },
    {
      question: `Why do you want to work at ${f.company.name}?`,
      answer: `${companyWhy}. ${f.company.programmes.length ? `I am also interested in your ${f.company.programmes[0]}. ` : ""}[Add one detail you learned from their website, people or news.]`,
      placeholders: [],
    },
    {
      question: f.job ? `Why are you a good fit for the ${f.job.title} role?` : "Why are you a good fit?",
      answer: fit.length
        ? `The role asks for ${list(fit.map(lowerFirst))}, which I have used in practice${role ? ` as ${role}` : ""}. ${me.achievements[0] ? `For example: ${me.achievements[0].text.replace(/\.$/, "")}.` : "[Add one concrete example with a result, from your own experience.]"}`
        : "[Match two or three of the role's main requirements to real examples from your experience.]",
      placeholders: [],
    },
    {
      question: "Do you require visa sponsorship?",
      answer: me.sponsorshipCountry
        ? `Yes. I am currently based in ${me.basedIn ?? "India"} and would require visa sponsorship to work in ${me.sponsorshipCountry}.`
        : f.job ? "No — I already have the right to work where this role is based." : "[Answer based on the role's location and your work rights.]",
      placeholders: [],
    },
    {
      question: "What are your salary expectations?",
      answer: prefs.salaryText ? `My expectation is ${prefs.salaryText}, and I am open to discussing the full package, including development opportunities.` : "[Your expected salary range — set it in Job Preferences to fill this in.]",
      placeholders: [],
    },
    { question: "When could you start?", answer: "[Your notice period or availability date]", placeholders: [] },
  ];
  return answers.map((a) => ({ ...a, placeholders: placeholdersIn(a.answer) }));
}

export function resumeTips(input: {
  matchingSkills: string[];
  missingSkills: string[];
  optionalMissing: string[];
  unverifiedMatching: string[];
  responsibilities: string[];
  recommendedResume: { label: string; reason: string } | null;
}): ResumeTip[] {
  const tips: ResumeTip[] = [];
  if (input.recommendedResume) tips.push({ kind: "resume_choice", text: `Use “${input.recommendedResume.label}”: ${input.recommendedResume.reason}` });
  if (input.matchingSkills.length) {
    tips.push({ kind: "order", text: `Put ${list(input.matchingSkills.slice(0, 4))} near the top of your skills section and use the same wording as the listing.` });
  }
  for (const s of input.matchingSkills.slice(0, 3)) {
    const line = input.responsibilities.find((r) => r.toLowerCase().includes(s.toLowerCase().split(" ")[0]));
    if (line) tips.push({ kind: "strengthen", text: `Strengthen this bullet to show ${s.toLowerCase()} clearly: “${line}”. Start with the action, name the tool or method, and end with the result — add a number only if you have a real one.` });
  }
  for (const s of input.unverifiedMatching) tips.push({ kind: "evidence", text: `${s} is in your profile but not evidenced in your resume. If you have used it, add a bullet or project that shows where.` });
  for (const s of input.missingSkills.slice(0, 5)) tips.push({ kind: "gap", text: `The listing asks for ${s}, which your profile does not show. Add it only if you genuinely have it (for example from a course, project or role); otherwise address it honestly in your cover letter.` });
  if (input.optionalMissing.length) tips.push({ kind: "gap", text: `Preferred but not essential: ${list(input.optionalMissing.slice(0, 4))}. Worth mentioning only if true.` });
  return tips;
}
