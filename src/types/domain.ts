/**
 * Shared domain types. Status vocabularies come straight from the specification
 * so that UI labels and stored values cannot drift apart.
 */

/* ---------------- provenance ---------------- */

/**
 * Where a profile value came from.
 * - resume: extracted automatically from an uploaded resume (carries confidence)
 * - user_confirmed: reviewed or entered by the user in this app
 * - user_stated: provided by the user in project setup, not yet verified against a resume
 * - unavailable: could not be extracted; nothing has been assumed
 */
export type FieldSource = "resume" | "user_confirmed" | "user_stated" | "unavailable";

export interface Sourced<T> {
  value: T | null;
  source: FieldSource;
  /** 0–1, only meaningful for source = "resume". */
  confidence?: number;
}

interface Provenanced {
  id: string;
  source: FieldSource;
  confidence?: number;
}

export interface EducationEntry extends Provenanced {
  degree: string;
  institution: string;
  location: string;
  startDate: string;
  endDate: string;
  status: string; // completed | in_progress | unknown
}

export type EmploymentType = "full_time" | "freelance" | "part_time" | "internship" | "volunteer" | "other";

export interface ExperienceEntry extends Provenanced {
  title: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  responsibilities: string[];
  achievements: string[];
  /** Set by you; when absent the type is inferred from the title (and labelled as inferred). */
  employmentType?: EmploymentType | null;
}

export type SkillCategory = "technical" | "business" | "software" | "other";

export interface SkillEntry extends Provenanced {
  name: string;
  category: SkillCategory;
  evidence?: string;
}

export interface SimpleEntry extends Provenanced {
  name: string;
  detail: string;
}

export interface CandidateProfileData {
  personal: {
    name: Sourced<string>;
    email: Sourced<string>;
    phone: Sourced<string>;
    location: Sourced<string>;
    linkedinUrl: Sourced<string>;
    summary: Sourced<string>;
  };
  education: EducationEntry[];
  experience: ExperienceEntry[];
  skills: SkillEntry[];
  certifications: SimpleEntry[]; // name + issuer/date in detail
  languages: SimpleEntry[]; // name + proficiency in detail
  projects: SimpleEntry[]; // name + description in detail
  industries: SimpleEntry[];
  careerObjectives: Sourced<string>;
  /** Total professional experience in years, entered by you. Overrides the figure computed from role dates. */
  experienceYearsConfirmed?: number | null;
}

export interface ResumeExtraction {
  method: "pdf" | "docx" | "doc" | "txt";
  textLength: number;
  overallConfidence: number; // 0–1
  /** Per-section confidence so the UI can flag weak areas. */
  sectionConfidence: Record<string, number>;
  warnings: string[];
  profile: CandidateProfileData;
}

/* ---------------- preferences ---------------- */

export type SalaryPeriod = "annual" | "monthly" | "hourly";

export interface JobPreferenceData {
  compensation: {
    minimum: number | null;
    preferred: number | null;
    ideal: number | null;
    currency: string; // ISO 4217
    period: SalaryPeriod;
    interestedIn: string[]; // bonus | commission | equity | relocation_allowance | ...
    benefitsNotes: string;
    /** Spec: balanced salary vs growth vs realistic opportunities. */
    priority: "balanced" | "salary" | "growth" | "entry";
  };
  workAuthorisation: {
    /** ISO alpha-2 codes where the user holds work rights today. */
    currentCountries: string[];
    sponsorshipNeededElsewhere: boolean;
    /** Additional rights the user can evidence (e.g. a graduate visa). */
    otherAuthorisations: { country: string; basis: string; validUntil: string }[];
    notes: string;
  };
  relocation: {
    willing: boolean;
    notes: string;
  };
}

export interface SearchCriteria {
  categories: string[];
  titles: string[];
  customTitles: string[];
  keywords: string[];
  excludedKeywords: string[];
  careerLevels: string[];
  employmentTypes: string[];
  workArrangements: string[];
  worldwide: boolean;
  includeCountries: string[];
  excludedCountries: string[];
  /** Ordered: first = highest priority. */
  preferredCountries: string[];
  cities: string[];
  industries: string[];
  sourceKeys: string[];
  postedWithinDays: number | null;
  /** Listing languages to keep (ISO 639-1, e.g. "en"). Empty = any. Listings whose language is unclear are always kept. */
  listingLanguages?: string[];
}

/* ---------------- sources & search ---------------- */

export const INTEGRATION_STATUSES = {
  fully_integrated: "Fully integrated",
  public_api: "Public API available",
  public_feed: "Public feed available",
  careers_page: "Official careers page searchable",
  search_link: "Search link available",
  manual_import: "Manual import only",
  requires_auth: "Requires authentication",
  requires_api_credentials: "Requires API credentials",
  restricted: "Restricted",
  unavailable: "Unavailable",
} as const;
export type IntegrationStatus = keyof typeof INTEGRATION_STATUSES;

export interface SourceRunResult {
  sourceKey: string;
  name: string;
  /** automated = a real connector ran; link_out = only an external link was produced. */
  mode: "automated" | "link_out" | "skipped";
  status: "pending" | "running" | "success" | "partial" | "failed" | "cancelled" | "link_provided" | "skipped";
  /** Jobs kept after filtering (stored or matched to existing records). */
  resultsCount: number;
  /** Listings fetched before filtering. */
  fetchedCount?: number;
  newCount?: number;
  duplicates?: number;
  units?: { done: number; total: number };
  errors?: string[];
  /** Kept for older sessions. */
  error?: string;
  durationMs?: number;
}

/* ---------------- jobs ---------------- */

export const SPONSORSHIP_STATUSES = {
  india_work_rights: "Work rights available in India",
  sponsorship_offered: "Sponsorship explicitly offered",
  sponsorship_possible: "Sponsorship possibly available (not confirmed)",
  not_mentioned: "Sponsorship not mentioned",
  sponsorship_unavailable: "Sponsorship unavailable",
  citizenship_restricted: "Citizenship or security restrictions",
  unknown: "Eligibility unknown",
} as const;
export type SponsorshipStatus = keyof typeof SPONSORSHIP_STATUSES;

export const VERIFICATION_STATUSES = {
  active_verified: "Active – Verified",
  active_not_verified: "Active – Not Independently Verified",
  expired: "Expired",
  removed: "Removed",
  verification_failed: "Verification Failed",
  unable_to_access: "Unable to Access",
} as const;
export type VerificationStatus = keyof typeof VERIFICATION_STATUSES;

export const INFORMATION_STATES = {
  disclosed: "Disclosed",
  not_disclosed: "Not disclosed",
  not_found: "Not found",
  not_assessed: "Not assessed",
  unable_to_verify: "Unable to verify",
} as const;
export type InformationState = keyof typeof INFORMATION_STATES;

export const OPPORTUNITY_TYPES = {
  advertised: "A · Confirmed advertised vacancy",
  company_recruiting: "B · Company recruiting for related positions",
  relevant_employer: "C · Relevant employer, no confirmed vacancy",
  speculative: "D · Speculative — requires direct outreach",
} as const;
export type OpportunityType = keyof typeof OPPORTUNITY_TYPES;

export const MATCH_CLASSES = [
  "Excellent Match",
  "Strong Match",
  "Potential Match",
  "Stretch Opportunity",
  "Poor Match",
] as const;
export type MatchClass = (typeof MATCH_CLASSES)[number];

export interface MatchComponent {
  key: string;
  label: string;
  weight: number; // 0–100
  score: number; // 0–100
  assessed: boolean;
  notes: string[];
}

export interface SalaryInInr {
  original: string;
  minInr: number | null;
  maxInr: number | null;
  /** true when the figures are annualised from a monthly/hourly figure. */
  annualised: boolean;
  periodKnown: boolean;
  rate: number;
  source: string;
  date: string;
}

export interface MatchBreakdown {
  components: MatchComponent[];
  matchingSkills: string[];
  missingSkills: string[];
  /** Related skills you have that partly transfer (e.g. Power BI → Tableau). Never counted as having the skill. */
  transferableSkills?: { wanted: string; from: string }[];
  roleFamily?: string;
  optionalSkillsMatched?: string[];
  optionalSkillsMissing?: string[];
  strengths: string[];
  gaps: string[];
  concerns: string[];
  nextStep: string;
  experienceGaps?: string[];
  requiredYears?: number | null;
  candidateYears?: number | null;
  inferredSeniority?: string | null;
  seniorityEvidence?: string[];
  salaryInr?: SalaryInInr | null;
  recommendedResume?: { id: string; label: string; reason: string } | null;
  /** Share (0–100) of the total weight that could be assessed from the available data. */
  assessedWeight?: number;
}

export const ELIGIBILITY_STATUSES = {
  eligible_home: "Eligible — you hold work rights here",
  eligible_other: "Eligible — based on an authorisation you recorded",
  remote_accepts_you: "Remote — open to applicants in your country",
  sponsorship_offered: "Needs sponsorship — offered by employer",
  sponsorship_possible: "Needs sponsorship — possibly available",
  sponsorship_unconfirmed: "Needs sponsorship — not mentioned",
  not_eligible: "Not eligible — no sponsorship / existing rights required",
  restricted: "Restricted — citizenship or security clearance",
  remote_restricted: "Remote — restricted to other locations",
  unknown: "Eligibility unknown",
} as const;
export type EligibilityStatus = keyof typeof ELIGIBILITY_STATUSES;

/* ---------------- contacts ---------------- */

export const CONTACT_VERIFICATION_STATUSES = {
  verified_official_site: "Verified on official company website",
  public_professional: "Publicly listed professional contact",
  public_linkedin: "Public LinkedIn profile",
  official_contact_form: "Official contact form available",
  unverified: "Contact available but not independently verified",
  none_found: "No public contact identified",
} as const;
export type ContactVerificationStatus = keyof typeof CONTACT_VERIFICATION_STATUSES;

/* ---------------- applications ---------------- */

export const APPLICATION_STATUSES = {
  new: "New",
  reviewed: "Reviewed",
  shortlisted: "Shortlisted",
  contact_identified: "Contact Identified",
  contacted: "Contacted",
  application_prepared: "Application Prepared",
  applied: "Applied",
  follow_up_required: "Follow-up Required",
  interview_scheduled: "Interview Scheduled",
  interview_completed: "Interview Completed",
  assessment: "Assessment",
  offer_received: "Offer Received",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  archived: "Archived",
} as const;
export type ApplicationStatus = keyof typeof APPLICATION_STATUSES;
