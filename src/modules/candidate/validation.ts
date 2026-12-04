import { z } from "zod";

const source = z.enum(["resume", "user_confirmed", "user_stated", "unavailable"]);
const str = (max = 500) => z.string().max(max);
const sourced = z.object({ value: z.string().max(5000).nullable(), source, confidence: z.number().min(0).max(1).optional() });
const base = { id: z.string().min(1).max(64), source, confidence: z.number().min(0).max(1).optional() };
const simple = z.object({ ...base, name: str(200), detail: str(2000) });

export const profileSchema = z.object({
  personal: z.object({
    name: sourced, email: sourced, phone: sourced, location: sourced, linkedinUrl: sourced, summary: sourced,
  }),
  education: z.array(z.object({
    ...base, degree: str(200), institution: str(200), location: str(200), startDate: str(40), endDate: str(40), status: str(40),
  })).max(30),
  experience: z.array(z.object({
    ...base, title: str(200), company: str(200), location: str(200), startDate: str(40), endDate: str(40),
    isCurrent: z.boolean(), responsibilities: z.array(str(2000)).max(50), achievements: z.array(str(2000)).max(50),
    employmentType: z.enum(["full_time", "freelance", "part_time", "internship", "volunteer", "other"]).nullable().optional(),
  })).max(50),
  skills: z.array(z.object({ ...base, name: str(100), category: z.enum(["technical", "business", "software", "other"]), evidence: str(500).optional() })).max(300),
  certifications: z.array(simple).max(100),
  languages: z.array(simple).max(30),
  projects: z.array(simple).max(100),
  industries: z.array(simple).max(50),
  careerObjectives: sourced,
  experienceYearsConfirmed: z.number().min(0).max(60).nullable().optional(),
});

export const jobPreferenceSchema = z.object({
  compensation: z.object({
    minimum: z.number().nonnegative().nullable(),
    preferred: z.number().nonnegative().nullable(),
    ideal: z.number().nonnegative().nullable(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    period: z.enum(["annual", "monthly", "hourly"]),
    interestedIn: z.array(str(50)).max(20),
    benefitsNotes: str(2000),
    priority: z.enum(["balanced", "salary", "growth", "entry"]),
  }),
  workAuthorisation: z.object({
    currentCountries: z.array(z.string().regex(/^[A-Z]{2}$/)).max(50),
    sponsorshipNeededElsewhere: z.boolean(),
    otherAuthorisations: z.array(z.object({ country: z.string().regex(/^[A-Z]{2}$/), basis: str(300), validUntil: str(40) })).max(20),
    notes: str(2000),
  }),
  relocation: z.object({ willing: z.boolean(), notes: str(2000) }),
});

const list = (max = 300) => z.array(str(120)).max(max);
export const searchCriteriaSchema = z.object({
  categories: list(), titles: list(), customTitles: list(), keywords: list(), excludedKeywords: list(),
  careerLevels: list(), employmentTypes: list(), workArrangements: list(), worldwide: z.boolean(),
  includeCountries: list(), excludedCountries: list(), preferredCountries: list(), cities: list(),
  industries: list(), sourceKeys: list(), postedWithinDays: z.number().int().positive().max(365).nullable(),
  listingLanguages: z.array(z.enum(["en", "de", "fr", "es", "nl", "pt", "it"])).max(10).optional(),
});
