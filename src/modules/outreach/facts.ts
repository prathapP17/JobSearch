import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, contact, job, jobMatch, resume } from "@/database/schema";
import { getProfile } from "@/modules/candidate/service";
import { getJobPreference } from "@/modules/preferences/service";
import { canonicalSkill, experienceYears, parseMonth } from "@/modules/job-intelligence/candidate";
import { SKILL_LEXICON } from "@/modules/resume/skills-lexicon";
import { countryName } from "@/lib/countries";
import type { CandidateProfileData, FieldSource } from "@/types/domain";
import type { MessageInput } from "./generate";

const SOURCE_LABEL: Record<FieldSource, string> = {
  resume: "My Profile (from your resume)",
  user_confirmed: "My Profile (confirmed by you)",
  user_stated: "Your project brief (not yet verified against a resume)",
  unavailable: "—",
};

/** Gathers the verified facts a message may use. Nothing here is generated or assumed. */
export function gatherFacts(opts: { companyId: string; jobId?: string | null; contactId?: string | null }): Omit<MessageInput, "channel" | "purpose" | "tone" | "mentionWorkAuthorisation"> & { notes: string[] } {
  const db = getDb();
  const notes: string[] = [];
  const row = getProfile();
  let p: CandidateProfileData = row.data;
  let fallback = false;
  if (!p.experience.length && row.primaryResumeId) {
    const r = db.select({ extraction: resume.extraction }).from(resume).where(eq(resume.id, row.primaryResumeId)).get();
    if (r?.extraction?.profile.experience.length) {
      p = { ...p, experience: r.extraction.profile.experience, skills: [...p.skills, ...r.extraction.profile.skills.filter((s) => !p.skills.some((x) => x.name.toLowerCase() === s.name.toLowerCase()))] };
      fallback = true;
      notes.push("Your profile has no work history yet, so roles were read from your primary resume. Review it in Resume Library to confirm them.");
    }
  }
  const src = (s: FieldSource) => (fallback && s === "resume" ? "Primary resume (not yet reviewed)" : SOURCE_LABEL[s]);

  const latest = [...p.experience].sort((a, b) => (b.isCurrent ? 1 : 0) - (a.isCurrent ? 1 : 0) || (parseMonth(b.endDate) ?? 0) - (parseMonth(a.endDate) ?? 0))[0];
  const yrs = typeof p.experienceYearsConfirmed === "number" ? { years: p.experienceYearsConfirmed, basis: "Confirmed by you on My Profile" } : experienceYears(p);
  const skills = cleanSkills(p.skills).map((s) => ({ name: s.name, source: src(s.source) }));
  const degrees = cleanDegrees(p.education).map((e) => ({ label: e.label, source: src(e.source) }));

  const co = db.select().from(company).where(eq(company.id, opts.companyId)).get();
  if (!co) throw new Error("Company not found");
  const j = opts.jobId ? db.select().from(job).where(eq(job.id, opts.jobId)).get() : undefined;
  const m = j ? db.select().from(jobMatch).where(and(eq(jobMatch.jobId, j.id), isNull(jobMatch.resumeId))).get() : undefined;
  const k = opts.contactId ? db.select().from(contact).where(eq(contact.id, opts.contactId)).get() : undefined;
  const prefs = getJobPreference().data;
  const needsSponsor = j?.eligibilityStatus?.startsWith("sponsorship") || j?.eligibilityStatus === "not_eligible";
  const home = prefs.workAuthorisation.currentCountries[0];

  return {
    notes,
    candidate: {
      name: p.personal.name.value,
      email: p.personal.email.value,
      phone: p.personal.phone.value,
      linkedinUrl: p.personal.linkedinUrl.value,
      location: p.personal.location.value,
      degrees,
      years: yrs.years,
      yearsSource: yrs.basis,
      currentRole: latest && latest.title && latest.company ? { title: latest.title, company: latest.company.replace(/\s*[·|]\s*.*$/, "").trim(), source: src(latest.source) } : null,
      skills,
      achievements: p.experience.flatMap((e) => e.achievements.map((a) => ({ text: a, source: src(e.source) }))).slice(0, 3),
      sponsorshipCountry: needsSponsor && j?.country ? countryName(j.country) : null,
      basedIn: p.personal.location.value ?? (home ? countryName(home) : null),
    },
    company: {
      name: co.name,
      description: co.description,
      descriptionSource: co.provenance?.description ?? "Company profile",
      type: co.companyType,
      programmes: co.programmes ?? [],
      programmesSource: co.provenance?.programmes ?? "Company profile",
    },
    job: j ? {
      title: j.title,
      location: j.location ? j.location.replace(/\s+/g, " ").replace(/\s+([);,])/g, "$1").trim() : null,
      matchingSkills: m?.breakdown.matchingSkills ?? [],
      requiredSkills: [...(m?.breakdown.matchingSkills ?? []), ...(m?.breakdown.missingSkills ?? [])],
      source: j.applicationUrl ?? "Job listing",
    } : null,
    contact: k ? { name: k.name, position: k.position } : null,
  };
}

/**
 * Skill names as they can be quoted in a message: mapped to the canonical lexicon name where
 * possible, de-duplicated, evidenced skills first, and garbled extraction fragments dropped.
 */
export function cleanSkills(skills: CandidateProfileData["skills"]) {
  const seen = new Set<string>();
  const out: { name: string; source: FieldSource }[] = [];
  const ordered = [...skills].sort((a, b) => (a.source === "user_stated" ? 1 : 0) - (b.source === "user_stated" ? 1 : 0));
  for (const s of ordered) {
    const raw = s.name.trim();
    const canon = SKILL_LEXICON.find((e) => e.name.toLowerCase() === raw.toLowerCase())?.name;
    const looksGarbled = raw.length > 40 || raw.split(/\s+/).length > 5 || /[(),;]/.test(raw) || /&.*\b(microsoft|power|excel)\b/i.test(raw);
    if (!canon && looksGarbled) continue;
    const name = canon ?? raw;
    const key = canonicalSkill(name);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ name, source: s.source });
  }
  return out;
}

const LEVEL = (d: string) => (/\b(ph\.?d|doctor)/i.test(d) ? 3 : /\b(master|mba|m\.?sc|m\.?tech|pgdm)\b/i.test(d) ? 2 : /\b(bachelor|b\.?e\b|b\.?tech|b\.?sc|b\.?com|bba)\b/i.test(d) ? 1 : 0);

/** Up to two degrees, highest first; a stated degree is dropped when the resume has one at the same level. */
export function cleanDegrees(education: CandidateProfileData["education"]) {
  const items = education.filter((e) => e.degree.trim()).map((e) => ({
    level: LEVEL(e.degree), source: e.source,
    label: [e.degree.trim(), e.institution.replace(/\s*[·|].*$/, "").trim()].filter(Boolean).join(" from "),
  }));
  const kept = items.filter((e) => !(e.source === "user_stated" && items.some((o) => o !== e && o.source !== "user_stated" && o.level === e.level)));
  return kept.sort((a, b) => b.level - a.level).slice(0, 2);
}
