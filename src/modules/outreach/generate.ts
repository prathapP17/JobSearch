/**
 * Deterministic outreach writer (spec §12). Rules:
 * - Uses only facts passed in (your saved profile, stored job and company data), each recorded in `factsUsed`.
 * - Never invents achievements, numbers, names or claims. Unknown details become [bracketed placeholders].
 * - Work-authorisation needs are stated honestly when relevant.
 * - Nothing is ever sent: the output is text for you to review, edit and copy.
 */

export type Channel = "email" | "linkedin" | "cover_letter";
export type Tone = "formal" | "friendly" | "concise" | "persuasive" | "direct" | "conversational";

export const TONES: Record<Tone, string> = {
  formal: "Formal",
  friendly: "Professional and friendly",
  concise: "Concise",
  persuasive: "Persuasive",
  direct: "Direct",
  conversational: "Conversational",
};

export const PURPOSES: Record<Channel, Record<string, string>> = {
  email: {
    apply_advertised: "Apply / enquire about an advertised role",
    recruiter_intro: "Introduce yourself to HR, recruitment or talent acquisition",
    hiring_manager: "Write to the hiring manager",
    department_head: "Write to a department head",
    executive: "Write to a company executive",
    speculative: "Speculative approach (no advertised vacancy)",
    follow_up: "Follow up on an application or message",
    thank_you: "Thank you after an interview or call",
  },
  linkedin: {
    connection_request: "Connection request",
    recruiter_message: "Message to a recruiter",
    hiring_manager_message: "Message to a hiring manager",
    informational_interview: "Informational interview request",
    follow_up: "Follow-up message",
    thank_you: "Thank-you message",
  },
  cover_letter: { cover_letter: "Cover letter" },
};

/** LinkedIn connection notes are limited to 300 characters. */
export const LINKEDIN_CONNECTION_LIMIT = 300;

export interface Fact { label: string; value: string; source: string }

export interface MessageInput {
  channel: Channel;
  purpose: string;
  tone: Tone;
  mentionWorkAuthorisation: boolean;
  candidate: {
    name: string | null;
    email: string | null;
    phone: string | null;
    linkedinUrl: string | null;
    location: string | null;
    degrees: { label: string; source: string }[];
    years: number | null;
    yearsSource: string;
    currentRole: { title: string; company: string; source: string } | null;
    skills: { name: string; source: string }[];
    achievements: { text: string; source: string }[];
    sponsorshipCountry: string | null; // set when the target role needs sponsorship
    basedIn: string | null;
  };
  company: { name: string; description: string | null; descriptionSource: string; type: string | null; programmes: string[]; programmesSource: string };
  job: { title: string; location: string | null; matchingSkills: string[]; requiredSkills: string[]; source: string } | null;
  contact: { name: string | null; position: string | null } | null;
  today?: Date;
}

export interface MessageOutput {
  subject: string | null;
  body: string;
  charCount: number;
  limit: number | null;
  placeholders: string[];
  factsUsed: Fact[];
  warnings: string[];
}

const pick = (tone: Tone, v: Partial<Record<Tone, string>> & { default: string }) => v[tone] ?? v.default;
const list = (items: string[]) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
/** Lower-cases a leading capital only for ordinary phrases ("Stakeholder management"), never names ("Power BI"). */
export const lowerFirst = (s: string) => (/^[A-Z][a-z]+(\s[a-z&-]+)*$/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const firstSentence = (s: string) => (s.match(/^[^.!?]{20,220}[.!?]/)?.[0] ?? s.slice(0, 200)).trim();

export function generateMessage(input: MessageInput): MessageOutput {
  const { channel, purpose, tone, candidate: me, company, job, contact } = input;
  const facts: Fact[] = [];
  const placeholders = new Set<string>();
  const warnings: string[] = [];
  const cite = (label: string, value: string, source: string) => {
    if (!facts.some((f) => f.label === label && f.value === value)) facts.push({ label, value, source });
    return value;
  };
  const ph = (text: string) => { placeholders.add(text); return text; };

  const myName = me.name ? cite("Your name", me.name, "My Profile") : ph("[Your name]");
  const contactFirst = contact?.name ? contact.name.split(/\s+/)[0] : null;
  const greeting = contact?.name
    ? pick(tone, { formal: `Dear ${cite("Contact", contact.name, "Contact record")},`, persuasive: `Dear ${contact.name},`, default: `Hi ${contactFirst},` })
    : pick(tone, { formal: `Dear ${company.name} recruitment team,`, persuasive: `Dear ${company.name} recruitment team,`, default: `Hello ${company.name} team,` });

  /* ---- who I am (facts only) ---- */
  const article = (t: string) => (/^(MBA|M\.|[AEIOU])/.test(t) ? "an" : "a");
  const degreeText = me.degrees.length ? list(me.degrees.map((d) => `${article(d.label)} ${cite("Qualification", d.label, d.source)}`)) : ph("[your qualifications]");
  const roleText = me.currentRole
    ? /^(self[- ]?employed|freelance|independent)$/i.test(me.currentRole.company) ? `${me.currentRole.title} (self-employed)` : `${me.currentRole.title} at ${me.currentRole.company}`
    : null;
  if (me.currentRole) cite("Most recent role", roleText!, me.currentRole.source);
  const yearsText = me.years !== null && me.years > 0 ? `${me.years < 2 ? "over a year" : `around ${Math.floor(me.years)} years`} of professional experience` : null;
  if (yearsText) cite("Experience", `${me.years} years`, me.yearsSource);

  const intro = [
    `I hold ${degreeText}`,
    roleText ? `and most recently worked as ${roleText}` : yearsText ? `and have ${yearsText}` : null,
  ].filter(Boolean).join(" ") + ".";

  /* ---- fit ---- */
  const evidenced = me.skills.map((s) => s.name.toLowerCase());
  const fitSkills = (job?.matchingSkills ?? []).filter((s) => evidenced.includes(s.toLowerCase())).slice(0, 3);
  const generalSkills = me.skills.slice(0, 3);
  for (const s of fitSkills) cite("Skill", s, me.skills.find((x) => x.name.toLowerCase() === s.toLowerCase())!.source);
  if (!fitSkills.length) for (const s of generalSkills) cite("Skill", s.name, s.source);
  const fitLine = fitSkills.length
    ? pick(tone, {
      persuasive: `The role asks for ${list(fitSkills.map(lowerFirst))} — areas I have worked in directly.`,
      concise: `My experience covers ${list(fitSkills.map(lowerFirst))}, which the role asks for.`,
      default: `My background in ${list(fitSkills.map(lowerFirst))} matches what the role asks for.`,
    })
    : generalSkills.length ? `My strengths include ${list(generalSkills.map((s) => lowerFirst(s.name)))}.` : "";
  const achievement = me.achievements[0] ? cite("Achievement (your own words)", me.achievements[0].text, me.achievements[0].source) : null;
  const evidenceLine = achievement ? `For example: ${achievement.replace(/\.$/, "")}.` : "";

  /* ---- why them (stored company facts only) ---- */
  const companyHook = company.description
    ? `What draws me to ${company.name} is your work described as: “${cite("About the company", firstSentence(company.description), company.descriptionSource).replace(/\.$/, "")}.”`
    : company.programmes.length
      ? `I am particularly interested in ${cite("Programme", company.programmes[0], company.programmesSource)} at ${company.name}.`
      : `${ph(`[One specific reason you want to work at ${company.name} — e.g. a project, value or practice area]`)}`;

  /* ---- honesty about work rights ---- */
  const authLine = input.mentionWorkAuthorisation && me.sponsorshipCountry
    ? cite("Work authorisation", `I am based in ${me.basedIn ?? "India"} and would need visa sponsorship to work in ${me.sponsorshipCountry}.`, "Job Preferences → Work authorisation")
    : "";

  /* ---- signature ---- */
  const sig = [myName, me.linkedinUrl ? cite("LinkedIn", me.linkedinUrl, "My Profile") : null, me.email ? cite("Email", me.email, "My Profile") : ph("[Your email]"), me.phone ?? null].filter(Boolean).join("\n");
  const signOff = pick(tone, { formal: "Yours sincerely,", persuasive: "Kind regards,", concise: "Best regards,", direct: "Regards,", conversational: "Thanks,", default: "Best regards," });

  const roleRef = job ? cite("Role", `${job.title}${job.location ? ` (${job.location})` : ""}`, job.source) : null;
  let subject: string | null = null;
  let body: string;
  let limit: number | null = null;

  if (channel === "linkedin" && purpose === "connection_request") {
    limit = LINKEDIN_CONNECTION_LIMIT;
    const hiName = contactFirst ? `Hi ${contactFirst}, ` : "Hi, ";
    const mba = me.degrees.find((d) => /\b(MBA|Master of Business Administration)\b/i.test(d.label));
    const candidates = [
      `${hiName}I'm ${mba ? "an MBA graduate" : "a graduate"} exploring ${job ? `the ${job.title} role` : "opportunities"} at ${company.name}. I'd value connecting and learning about your team. — ${myName}`,
      `${hiName}I'm exploring ${job ? `the ${job.title} role` : "opportunities"} at ${company.name} and would value connecting. — ${myName}`,
      `${hiName}I'd value connecting about opportunities at ${company.name}. — ${myName}`,
    ];
    body = candidates.find((c) => c.length <= limit!) ?? candidates[candidates.length - 1].slice(0, limit);
  } else if (channel === "cover_letter") {
    const date = (input.today ?? new Date()).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    subject = null;
    body = [
      date,
      contact?.name ? `${contact.name}${contact.position ? `\n${contact.position}` : ""}\n${company.name}` : `Recruitment team\n${company.name}`,
      contact?.name ? `Dear ${contact.name},` : "Dear Hiring Manager,",
      `I am applying for the ${job ? job.title : ph("[role title]")} position at ${company.name}. ${intro}`,
      [fitLine, evidenceLine].filter(Boolean).join(" ") || ph("[Two or three sentences linking your real experience to the main requirements of the role]"),
      companyHook,
      job?.requiredSkills.length ? `I have read the requirements for this role carefully. ${fitSkills.length < Math.min(3, job.requiredSkills.length) ? ph(`[Address how you would cover requirements you have less evidence for, honestly — e.g. ${list(job.requiredSkills.filter((s) => !fitSkills.includes(s)).slice(0, 2))}]`) : "I would welcome the chance to discuss how my experience applies."}` : "",
      authLine,
      "Thank you for considering my application. I would welcome the opportunity to discuss it further.",
      `${signOff}\n${sig}`,
    ].filter(Boolean).join("\n\n");
  } else {
    // Emails and longer LinkedIn messages.
    const opener: Record<string, string> = {
      apply_advertised: job ? `I am writing about the ${roleRef} role at ${company.name}${pick(tone, { direct: ", and I would like to apply.", default: "." })}` : `I am writing to ask about suitable roles at ${company.name}.`,
      recruiter_intro: `I am reaching out to introduce myself${job ? ` in connection with the ${job.title} role` : ""} and to ask about ${job ? "the hiring process" : "early-career opportunities"} at ${company.name}.`,
      hiring_manager: `I understand you lead the team hiring ${job ? `for the ${job.title} role` : `at ${company.name}`}, and I wanted to introduce myself directly.`,
      department_head: `I am writing because your department's work at ${company.name} is closely aligned with the career I am building.`,
      executive: `I am writing briefly to introduce myself and my interest in contributing to ${company.name}.`,
      speculative: `I am writing to ask whether ${company.name} has, or expects to have, opportunities suited to an early-career professional with my background — I could not find an advertised role but would welcome being considered.`,
      follow_up: `I am following up on my ${job ? `application for the ${job.title} role` : "earlier message"} sent on ${ph("[date sent]")}.`,
      thank_you: `Thank you for taking the time to speak with me on ${ph("[date]")}${job ? ` about the ${job.title} role` : ""}.`,
      recruiter_message: `I noticed ${job ? `the ${job.title} opening` : "your work in recruitment"} at ${company.name} and wanted to reach out.`,
      hiring_manager_message: `I came across ${job ? `the ${job.title} role` : "your team"} at ${company.name} and wanted to introduce myself.`,
      informational_interview: `I am exploring careers in ${company.type?.toLowerCase().replace(/ firm| business| organisation| corporation/, "") ?? "your field"} and would greatly value 15–20 minutes of your perspective on working at ${company.name}.`,
    };
    const ask: Record<string, string> = {
      apply_advertised: "I would be grateful to know whether my profile could be considered, and I am happy to share anything further.",
      recruiter_intro: "Could you let me know whether there are suitable roles, or the best way to be considered?",
      hiring_manager: "Would you be open to a short conversation, or could you point me to the right person?",
      department_head: "Would you be open to a brief conversation, or could you suggest the right person to speak with?",
      executive: "If there is someone on your team you would suggest I speak with, I would be very grateful.",
      speculative: "Could you let me know whether there might be a fit now or in future, or whom I should contact?",
      follow_up: "I remain very interested and would appreciate any update when convenient.",
      thank_you: `I enjoyed learning more about ${ph("[something specific discussed]")} and remain very interested.`,
      recruiter_message: "Would you be open to a quick chat about whether my profile might suit?",
      hiring_manager_message: "Would you be open to a short conversation?",
      informational_interview: "Would you be open to a short call at a time that suits you? I am not asking for a job — just your perspective.",
    };
    const brief = tone === "concise" || tone === "direct" || channel === "linkedin";
    const paragraphs = [
      greeting,
      opener[purpose] ?? opener.recruiter_intro,
      ["thank_you", "follow_up"].includes(purpose) ? "" : intro + (brief ? ` ${fitLine}` : ""),
      brief || ["thank_you", "follow_up"].includes(purpose) ? "" : [fitLine, evidenceLine].filter(Boolean).join(" "),
      brief || ["thank_you", "follow_up", "informational_interview"].includes(purpose) ? "" : companyHook,
      ["apply_advertised", "recruiter_intro", "hiring_manager", "speculative", "recruiter_message"].includes(purpose) ? authLine : "",
      ask[purpose] ?? ask.recruiter_intro,
      channel === "linkedin" ? myName : `${signOff}\n${sig}`,
    ];
    body = paragraphs.filter(Boolean).join("\n\n");
    if (channel === "email") {
      subject = {
        apply_advertised: job ? `${job.title} — ${myName}` : `Opportunities at ${company.name} — ${myName}`,
        follow_up: `Following up${job ? `: ${job.title}` : ""} — ${myName}`,
        thank_you: `Thank you${job ? ` — ${job.title}` : ""}`,
        speculative: `Early-career opportunities at ${company.name} — ${myName}`,
      }[purpose] ?? `${job ? `${job.title} — ` : ""}Introduction from ${myName}`;
    }
  }

  if (!me.degrees.length) warnings.push("Your profile has no education yet — add it on My Profile so messages can mention it.");
  if (!me.skills.length) warnings.push("Your profile has no evidenced skills — review your resume so messages can reference real strengths.");
  if (!company.description && channel !== "linkedin") warnings.push(`No verified description of ${company.name} is stored — research the employer, or write your own reason in the placeholder.`);
  for (const m of body.matchAll(/\[[^\]]{3,160}\]/g)) placeholders.add(m[0]);
  if (limit && body.length > limit) warnings.push(`Over the ${limit}-character limit.`);
  return { subject, body, charCount: body.length, limit, placeholders: [...placeholders], factsUsed: facts, warnings };
}
