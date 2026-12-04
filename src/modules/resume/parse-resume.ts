/**
 * Deterministic, rule-based resume parser.
 *
 * Principles (spec §3.1):
 * - Only values that literally appear in the resume text are returned.
 * - Anything not found is returned as `unavailable`, never guessed.
 * - Every value carries a confidence so the review screen can flag weak areas.
 * An optional local LLM can refine this later, but this parser must stand alone.
 */
import type {
  CandidateProfileData,
  EducationEntry,
  ExperienceEntry,
  ResumeExtraction,
  SimpleEntry,
  SkillEntry,
  Sourced,
} from "@/types/domain";
import { emptyProfile, newId } from "@/modules/candidate/defaults";
import { COUNTRY_NAME_INDEX } from "@/lib/countries";
import { categoriseSkill, SKILL_LEXICON } from "./skills-lexicon";
import type { ResumeFormat } from "./extract-text";

type Section =
  | "header"
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "certifications"
  | "languages"
  | "projects"
  | "achievements"
  | "other";

const HEADINGS: [Section, RegExp][] = [
  ["summary", /^(professional |career |executive |personal )?(summary|profile|objective|statement|overview)$|^about( me)?$|^career objective$/],
  ["experience", /^((professional|work|employment|relevant|industry|career)( and \w+)? )?(experience|history|employment)( history)?$|^employment$|^internships?( experience)?$/],
  ["education", /^(education|academic (background|qualifications|history)|qualifications|education (and|&) (training|qualifications))$/],
  ["skills", /^((key|core|technical|professional|business|relevant|software|it|computer) )?(skills|competencies|expertise|proficiencies)( (and|&) (competencies|expertise|tools|interests|abilities))?$|^areas of expertise$|^tools( (and|&) technologies)?$/],
  ["certifications", /^(certifications?|certificates|licen[cs]es( (and|&) certifications)?|courses|professional development|training( (and|&) certifications)?|certifications? (and|&) (training|courses))$/],
  ["languages", /^languages?( known| spoken)?$/],
  ["projects", /^((key|academic|selected|notable|university) )?projects$/],
  ["achievements", /^(key )?(achievements|awards|honou?rs|accomplishments)( (and|&) (awards|honou?rs|achievements))?$/],
  ["other", /^(interests|hobbies|references|volunteering|volunteer experience|extra[- ]curricular( activities)?|activities|leadership( (and|&) activities)?|publications|declaration|personal (details|information))$/],
];

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const DATE = `(?:${MONTH}\\s*'?\\d{2,4}|\\d{1,2}[/.-]\\d{4}|\\d{4})`;
const END = `(?:${DATE}|present|current|now|ongoing|till date|to date)`;
export const RANGE_RE = new RegExp(`(${DATE})\\s*(?:-|–|—|to|until)\\s*(${END})`, "i");
const SINGLE_YEAR_RE = /\b(19[6-9]\d|20[0-4]\d)\b/;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const LINKEDIN_RE = /(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/[A-Za-z0-9_%-]+\/?/i;
const PHONE_RE = /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,5}\)[\s.-]?)?\d[\d\s.-]{6,14}\d/;
const BULLET_RE = /^[•●▪◦‣⁃∙·■□☐➢✓✔→\-*–>]+\s*/;
const DEGREE_RE = /\b(master(?:'?s)?|bachelor(?:'?s)?|m\.?\s?b\.?\s?a\.?|mba|b\.?\s?tech|m\.?\s?tech|b\.?\s?e\.?(?=\s|,|$)|b\.?\s?sc|m\.?\s?sc|ph\.?\s?d|doctorate|diploma|post[- ]?graduate|pgdm|b\.?\s?com|m\.?\s?com|bba|bca|mca|higher secondary|senior secondary|secondary school|high school|hsc|ssc|graduate certificate|associate degree)\b/i;
const INSTITUTION_RE = /\b(university|college|institute|school|academy|polytechnic|iit|iim|nit|bits)\b/i;
const TITLE_WORDS = /\b(manager|analyst|intern|executive|coordinator|associate|consultant|officer|specialist|assistant|lead|director|engineer|developer|trainee|representative|head|founder|co-founder|administrator|advisor|adviser|strategist|marketer|writer|designer|supervisor|partner|president|volunteer|ambassador|researcher|tutor|teacher)\b/i;
const ACHIEVEMENT_RE = /(\d+\s?%|\b(increased|improved|reduced|grew|generated|achieved|won|awarded|exceeded|saved|delivered|launched|secured|boosted|cut|ranked|recognised|recognized)\b)/i;

function headingOf(line: string): Section | null {
  const clean = line
    .replace(BULLET_RE, "")
    .replace(/[:|_=]+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!clean || clean.length > 45) return null;
  for (const [section, re] of HEADINGS) if (re.test(clean)) return section;
  return null;
}

function splitSections(lines: string[]) {
  const sections: { section: Section; lines: string[] }[] = [{ section: "header", lines: [] }];
  for (const line of lines) {
    const h = headingOf(line);
    if (h) sections.push({ section: h, lines: [] });
    else sections[sections.length - 1].lines.push(line);
  }
  const get = (s: Section) => sections.filter((x) => x.section === s).flatMap((x) => x.lines);
  const found = new Set(sections.map((s) => s.section));
  return { get, found };
}

const sourced = (value: string | null, confidence: number): Sourced<string> =>
  value ? { value, source: "resume", confidence } : { value: null, source: "unavailable" };

const stripBullet = (s: string) => s.replace(BULLET_RE, "").trim();
const isBullet = (s: string) => BULLET_RE.test(s);

/** Re-join lines that a PDF extractor wrapped mid-sentence. */
function joinWrapped(lines: string[]): string[] {
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const prev = out[out.length - 1];
    const continuation =
      prev !== undefined &&
      !isBullet(line) &&
      /^[a-z(&,]/.test(line) &&
      !RANGE_RE.test(line) &&
      !/[.:;]$/.test(prev);
    if (continuation) out[out.length - 1] = `${prev} ${line}`;
    else out.push(line);
  }
  return out;
}

/* ---------------- contact & identity ---------------- */

function findName(header: string[], all: string[]): Sourced<string> {
  const candidates = (header.length ? header : all).slice(0, 6);
  for (let i = 0; i < candidates.length; i++) {
    const line = candidates[i].replace(/\s*[|•·,].*$/, "").trim();
    if (!line || /\d|@|https?:|www\.|linkedin/i.test(line)) continue;
    if (headingOf(line)) continue;
    const words = line.split(/\s+/);
    if (words.length < 2 || words.length > 5) continue;
    if (!words.every((w) => /^[A-Z][A-Za-z'’.-]*$/.test(w) || /^[A-Z]\.?$/.test(w))) continue;
    if (TITLE_WORDS.test(line) || DEGREE_RE.test(line)) continue;
    const proper = words.map((w) => (w === w.toUpperCase() && w.length > 2 ? w[0] + w.slice(1).toLowerCase() : w)).join(" ");
    return sourced(proper, i === 0 ? 0.85 : 0.65);
  }
  return sourced(null, 0);
}

function findPhone(text: string, header: string[]): Sourced<string> {
  for (const pool of [header.join("\n"), text]) {
    for (const line of pool.split("\n")) {
      if (RANGE_RE.test(line)) continue;
      const m = line.match(PHONE_RE);
      if (!m) continue;
      const digits = m[0].replace(/\D/g, "");
      if (digits.length < 8 || digits.length > 15) continue;
      if (/^(19|20)\d{2}(19|20)\d{2}$/.test(digits)) continue; // "2019 2021"
      return sourced(m[0].trim(), pool === text ? 0.6 : 0.85);
    }
  }
  return sourced(null, 0);
}

function findLocation(header: string[]): Sourced<string> {
  for (const line of header.slice(0, 8)) {
    const parts = line.split(/\s*[|•·]\s*|\s{2,}/);
    for (const part of parts) {
      if (EMAIL_RE.test(part) || /\d{5,}/.test(part) || /linkedin|https?:/i.test(part)) continue;
      const cleaned = part.replace(/^(location|address|based in)\s*:?\s*/i, "").trim();
      const segs = cleaned.split(/\s*,\s*/);
      const last = segs[segs.length - 1]?.toLowerCase();
      if (last && COUNTRY_NAME_INDEX.has(last) && cleaned.length <= 60) {
        return sourced(cleaned, segs.length > 1 ? 0.8 : 0.65);
      }
    }
  }
  return sourced(null, 0);
}

/* ---------------- dates ---------------- */

function dateRange(line: string): { start: string; end: string; current: boolean } | null {
  const m = line.match(RANGE_RE);
  if (!m) return null;
  const end = m[2];
  const current = /present|current|now|ongoing|till date|to date/i.test(end);
  return { start: m[1].trim(), end: current ? "Present" : end.trim(), current };
}

/* ---------------- education ---------------- */

function parseEducation(lines: string[], scanned: boolean): EducationEntry[] {
  const rows = joinWrapped(lines).map(stripBullet);
  const entries: EducationEntry[] = [];
  let current: EducationEntry | null = null;
  const conf = scanned ? 0.45 : 0.75;

  for (const line of rows) {
    const degreeMatch = DEGREE_RE.test(line);
    if (degreeMatch) {
      if (current) entries.push(current);
      current = {
        id: newId(), source: "resume", confidence: conf, degree: "", institution: "",
        location: "", startDate: "", endDate: "", status: "unknown",
      };
      const range = dateRange(line);
      let body = line.replace(RANGE_RE, "").trim();
      if (!range) {
        const y = line.match(SINGLE_YEAR_RE);
        if (y) {
          current.endDate = y[1];
          body = body.replace(y[0], "").trim();
        }
      } else {
        current.startDate = range.start;
        current.endDate = range.end;
        if (range.current) current.status = "in_progress";
      }
      const parts = body.split(/\s*[|,–—]\s*|\s+-\s+|\s+at\s+/).filter(Boolean);
      const degreePart = parts.find((p) => DEGREE_RE.test(p)) ?? parts[0] ?? body;
      current.degree = degreePart.replace(/[,;:]+$/, "").trim();
      const instIdx = parts.findIndex((p) => p !== degreePart && INSTITUTION_RE.test(p));
      if (instIdx >= 0) {
        current.institution = parts[instIdx].trim();
        const place = parts.slice(instIdx + 1).filter((p) => !/\d/.test(p) && p.length < 40);
        if (place.length) current.location = place.join(", ");
      }
      if (/\b(completed|graduated|awarded|conferred)\b/i.test(line)) current.status = "completed";
      if (/\b(pursuing|expected|ongoing|in progress)\b/i.test(line)) current.status = "in_progress";
      continue;
    }
    if (!current) continue;
    if (!current.institution && INSTITUTION_RE.test(line)) {
      const segs = line.replace(RANGE_RE, "").split(/\s*[|–—]\s*|\s+-\s+/).filter((s) => s.trim());
      const [inst, ...placeParts] = segs[0].split(/\s*,\s*/);
      current.institution = inst.trim();
      const loc = [...placeParts, ...segs.slice(1)].join(", ").trim();
      if (loc && loc.length < 50 && !/\d/.test(loc)) current.location = loc;
    }
    const range = dateRange(line);
    if (range && !current.startDate && !current.endDate) {
      current.startDate = range.start;
      current.endDate = range.end;
    } else if (!current.endDate) {
      const y = line.match(SINGLE_YEAR_RE);
      if (y && line.length < 40) current.endDate = y[1];
    }
    if (/\b(completed|graduated)\b/i.test(line)) current.status = "completed";
  }
  if (current) entries.push(current);
  // Split "Institution, City, Country" into institution + location.
  for (const e of entries) {
    if (e.institution.includes(",") && !e.location) {
      const [inst, ...rest] = e.institution.split(/\s*,\s*/);
      e.institution = inst;
      e.location = rest.join(", ");
    }
  }
  return entries;
}

/* ---------------- experience ---------------- */

function parseExperience(lines: string[]): ExperienceEntry[] {
  const rows = joinWrapped(lines);
  const headerIdx: number[] = [];
  rows.forEach((l, i) => {
    if (!isBullet(l) && RANGE_RE.test(l)) headerIdx.push(i);
  });
  if (!headerIdx.length) return [];

  const entries: ExperienceEntry[] = [];
  for (let k = 0; k < headerIdx.length; k++) {
    const i = headerIdx[k];
    const nextHeader = headerIdx[k + 1] ?? rows.length;
    // Header text may sit on the date line and/or up to two non-bullet lines above it.
    const prevEnd = k === 0 ? 0 : headerIdx[k - 1] + 1;
    const above: string[] = [];
    for (let j = i - 1; j >= Math.max(prevEnd, i - 2); j--) {
      if (isBullet(rows[j]) || rows[j].length > 90) break;
      above.unshift(rows[j]);
    }
    // Lines above the next header belong to the next entry, not this one's bullets.
    let bodyEnd = nextHeader;
    if (k + 1 < headerIdx.length) {
      let take = 0;
      for (let j = nextHeader - 1; j > i && take < 2; j--) {
        if (isBullet(rows[j]) || rows[j].length > 90) break;
        take++;
      }
      bodyEnd = nextHeader - take;
    }

    const range = dateRange(rows[i])!;
    const dateLineRest = rows[i].replace(RANGE_RE, "").replace(/[|,–—()-]+\s*$/, "").replace(/^\s*[|,–—()-]+/, "").trim();
    const headerParts = [...above, dateLineRest]
      .flatMap((l) => l.split(/\s*\|\s*|\s+[–—]\s+|\s+-\s+|\s+at\s+|\s*,\s*(?=[A-Z])/))
      .map((s) => s.trim())
      .filter((s) => s.length > 1);

    let title = headerParts.find((p) => TITLE_WORDS.test(p)) ?? "";
    let companyName = headerParts.find((p) => p !== title && !COUNTRY_NAME_INDEX.has(p.toLowerCase()) && p.length < 80) ?? "";
    const location = headerParts.find((p) => p !== title && p !== companyName && /^[A-Z][a-zA-Z .]+$/.test(p) && p.length < 40) ?? "";
    if (!title && headerParts.length >= 2) {
      title = headerParts[0];
      companyName = headerParts[1];
    }

    const responsibilities: string[] = [];
    const achievements: string[] = [];
    for (const l of rows.slice(i + 1, bodyEnd)) {
      const text = stripBullet(l);
      if (text.length < 3) continue;
      (ACHIEVEMENT_RE.test(text) ? achievements : responsibilities).push(text);
    }

    const filled = [title, companyName].filter(Boolean).length;
    entries.push({
      id: newId(),
      source: "resume",
      confidence: filled === 2 ? 0.7 : filled === 1 ? 0.5 : 0.3,
      title,
      company: companyName,
      location,
      startDate: range.start,
      endDate: range.end,
      isCurrent: range.current,
      responsibilities,
      achievements,
    });
  }
  return entries;
}

/* ---------------- skills, languages, lists ---------------- */

function parseSkillSection(lines: string[]): SkillEntry[] {
  const out = new Map<string, SkillEntry>();
  for (const raw of lines) {
    const line = stripBullet(raw).replace(/^[A-Za-z &/]{2,40}:\s*/, ""); // drop "Software: " labels
    for (const token of line.split(/\s*[,;|•·]\s*|\s{2,}|\s+\/\s+/)) {
      const name = token.replace(/[.()]+$/g, "").trim();
      if (name.length < 2 || name.length > 50 || /^\d+$/.test(name)) continue;
      if (name.split(" ").length > 6) continue; // a sentence, not a skill
      const key = name.toLowerCase();
      if (!out.has(key)) {
        out.set(key, { id: newId(), source: "resume", confidence: 0.8, name, category: categoriseSkill(name) });
      }
    }
  }
  return [...out.values()];
}

function scanSkills(text: string, existing: SkillEntry[]): SkillEntry[] {
  const have = new Set(existing.map((s) => s.name.toLowerCase()));
  const found: SkillEntry[] = [];
  for (const entry of SKILL_LEXICON) {
    if (have.has(entry.name.toLowerCase())) continue;
    const pattern = entry.patterns.some((p) => p.test(text));
    if (pattern) {
      have.add(entry.name.toLowerCase());
      found.push({
        id: newId(), source: "resume", confidence: 0.5, name: entry.name, category: entry.category,
        evidence: "Mentioned in resume text (not in a skills section)",
      });
    }
  }
  return found;
}

const KNOWN_LANGUAGES = /\b(english|hindi|tamil|telugu|kannada|malayalam|marathi|bengali|gujarati|punjabi|urdu|odia|french|german|spanish|mandarin|chinese|japanese|korean|arabic|italian|portuguese|russian|dutch)\b/gi;

function parseLanguages(lines: string[], text: string, hasSection: boolean): SimpleEntry[] {
  const pool = hasSection ? lines.join(", ") : (text.match(/languages?\s*:\s*([^\n]+)/i)?.[1] ?? "");
  const out = new Map<string, SimpleEntry>();
  for (const token of pool.split(/\s*[,;|•·\n]\s*/)) {
    const m = token.match(/^([A-Za-z]+)\s*(?:[(\-–:]\s*([^)]+)\)?)?/);
    if (!m) continue;
    if (!new RegExp(KNOWN_LANGUAGES.source, "i").test(m[1])) continue;
    const name = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
    if (!out.has(name)) {
      out.set(name, { id: newId(), source: "resume", confidence: hasSection ? 0.85 : 0.6, name, detail: (m[2] ?? "").trim() });
    }
  }
  return [...out.values()];
}

function parseListSection(lines: string[], confidence: number): SimpleEntry[] {
  const rows = joinWrapped(lines);
  const out: SimpleEntry[] = [];
  // When the section mixes plain lines and bullets, a plain line names an item and the
  // bullets beneath it describe that item. When every line is a bullet, each is an item.
  const mixed = rows.some(isBullet) && rows.some((r) => !isBullet(r));
  let owner: SimpleEntry | null = null;
  for (const line of rows) {
    const text = stripBullet(line);
    if (text.length < 3) continue;
    if (mixed && isBullet(line) && owner) {
      owner.detail = owner.detail ? `${owner.detail} ${text}` : text;
      continue;
    }
    const [name, ...rest] = text.split(/\s+[–—|-]\s+|:\s+/);
    const item: SimpleEntry = { id: newId(), source: "resume", confidence, name: name.trim(), detail: rest.join(" – ").trim() };
    out.push(item);
    owner = isBullet(line) ? null : item;
  }
  return out;
}

/* ---------------- main ---------------- */

export function parseResume(text: string, method: ResumeFormat): ResumeExtraction {
  const profile: CandidateProfileData = emptyProfile();
  const warnings: string[] = [];
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const { get, found } = splitSections(lines);
  const header = get("header");

  if (text.length < 200) {
    warnings.push(
      "Very little text could be read. If this is a scanned (image) PDF, text recognition (OCR) is not " +
        "available yet — upload a DOCX/TXT version or enter details manually.",
    );
  }
  if (found.size <= 1) warnings.push("No standard section headings were recognised; section data may be incomplete.");

  // identity & contact
  profile.personal.name = findName(header, lines);
  const email = text.match(EMAIL_RE)?.[0] ?? null;
  profile.personal.email = sourced(email, 0.95);
  profile.personal.phone = findPhone(text, header);
  const li = text.match(LINKEDIN_RE)?.[0] ?? null;
  profile.personal.linkedinUrl = sourced(li ? (li.startsWith("http") ? li : `https://${li}`) : null, 0.95);
  profile.personal.location = findLocation(header);

  // summary
  const summaryLines = get("summary");
  profile.personal.summary = sourced(summaryLines.length ? joinWrapped(summaryLines).join(" ").slice(0, 2000) : null, 0.8);

  // education
  const eduSection = found.has("education");
  profile.education = parseEducation(eduSection ? get("education") : lines, !eduSection);
  if (!eduSection && profile.education.length) warnings.push("Education found without an Education heading — please check it.");

  // experience
  profile.experience = found.has("experience") ? parseExperience(get("experience")) : [];
  if (found.has("experience") && !profile.experience.length) {
    warnings.push("An experience section was found but no dated roles could be separated. Add roles manually.");
  }
  if (profile.experience.some((e) => !e.title || !e.company)) {
    warnings.push("Some roles are missing a job title or employer — review the Experience section.");
  }

  // skills
  const sectionSkills = found.has("skills") ? parseSkillSection(get("skills")) : [];
  profile.skills = [...sectionSkills, ...scanSkills(text, sectionSkills)];

  profile.certifications = found.has("certifications") ? parseListSection(get("certifications"), 0.75) : [];
  profile.languages = parseLanguages(get("languages"), text, found.has("languages"));
  profile.projects = found.has("projects") ? parseListSection(get("projects"), 0.7) : [];
  if (found.has("achievements")) {
    warnings.push("An Achievements/Awards section was found. Attach those items to the relevant role or project when reviewing.");
  }

  const sectionConfidence: Record<string, number> = {
    name: profile.personal.name.confidence ?? 0,
    email: profile.personal.email.confidence ?? 0,
    phone: profile.personal.phone.confidence ?? 0,
    location: profile.personal.location.confidence ?? 0,
    summary: profile.personal.summary.value ? 0.8 : 0,
    education: profile.education.length ? (eduSection ? 0.75 : 0.45) : eduSection ? 0.2 : 0,
    experience: profile.experience.length
      ? profile.experience.reduce((a, e) => a + (e.confidence ?? 0), 0) / profile.experience.length
      : found.has("experience") ? 0.2 : 0,
    skills: sectionSkills.length ? 0.8 : profile.skills.length ? 0.5 : 0,
    certifications: profile.certifications.length ? 0.75 : 0,
    languages: profile.languages.length ? (found.has("languages") ? 0.85 : 0.6) : 0,
    projects: profile.projects.length ? 0.7 : 0,
  };
  const keyWeights: Record<string, number> = { name: 1, email: 1, education: 2, experience: 2, skills: 2, summary: 0.5, location: 0.5, phone: 0.5 };
  const total = Object.values(keyWeights).reduce((a, b) => a + b, 0);
  const overallConfidence =
    Object.entries(keyWeights).reduce((a, [k, w]) => a + (sectionConfidence[k] ?? 0) * w, 0) / total;

  return {
    method,
    textLength: text.length,
    overallConfidence: Math.round(overallConfidence * 100) / 100,
    sectionConfidence,
    warnings,
    profile,
  };
}
