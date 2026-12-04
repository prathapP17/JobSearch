/**
 * Relational data model (spec §19).
 *
 * Conventions:
 * - ids are random UUIDs (text)
 * - timestamps are ISO-8601 UTC strings (text) so they stay human-readable in backups
 * - structured sub-documents are stored as JSON text columns and typed via $type<>()
 * - every job and contact keeps provenance (source records / verification rows)
 */
import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  real,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type {
  CandidateProfileData,
  ResumeExtraction,
  JobPreferenceData,
  SearchCriteria,
  SourceRunResult,
  MatchBreakdown,
} from "@/types/domain";

const now = () => new Date().toISOString();
const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () => text("created_at").notNull().$defaultFn(now);
const updatedAt = () =>
  text("updated_at").notNull().$defaultFn(now).$onUpdateFn(now);

/* ------------------------------------------------------------------ */
/* Candidate                                                           */
/* ------------------------------------------------------------------ */

export const candidateProfile = sqliteTable("candidate_profile", {
  id: id(),
  data: text("data", { mode: "json" }).$type<CandidateProfileData>().notNull(),
  primaryResumeId: text("primary_resume_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const resume = sqliteTable(
  "resume",
  {
    id: id(),
    label: text("label").notNull(),
    kind: text("kind").notNull().default("general"),
    originalFilename: text("original_filename").notNull(),
    storedFilename: text("stored_filename").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    extractedText: text("extracted_text"),
    extraction: text("extraction", { mode: "json" }).$type<ResumeExtraction>(),
    extractionStatus: text("extraction_status").notNull(), // ok | partial | failed
    extractionError: text("extraction_error"),
    isPrimary: integer("is_primary", { mode: "boolean" }).notNull().default(false),
    appliedToProfileAt: text("applied_to_profile_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("resume_sha_idx").on(t.sha256)],
);

/** Derived/tailored variants. The original uploaded file is never modified. */
export const resumeVersion = sqliteTable(
  "resume_version",
  {
    id: id(),
    resumeId: text("resume_id")
      .notNull()
      .references(() => resume.id, { onDelete: "cascade" }),
    versionLabel: text("version_label").notNull(),
    content: text("content").notNull(),
    notes: text("notes"),
    approvedByUser: integer("approved_by_user", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: createdAt(),
  },
  (t) => [index("resume_version_resume_idx").on(t.resumeId)],
);

export const skill = sqliteTable("skill", {
  id: id(),
  name: text("name").notNull(),
  normalizedName: text("normalized_name").notNull().unique(),
  category: text("category").notNull().default("business"), // technical | business | software | language | other
});

export const candidateSkill = sqliteTable(
  "candidate_skill",
  {
    id: id(),
    skillId: text("skill_id")
      .notNull()
      .references(() => skill.id, { onDelete: "cascade" }),
    source: text("source").notNull(), // resume | user_confirmed | user_stated
    evidence: text("evidence"),
    resumeId: text("resume_id").references(() => resume.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("candidate_skill_skill_uq").on(t.skillId)],
);

/* ------------------------------------------------------------------ */
/* Preferences & search                                                */
/* ------------------------------------------------------------------ */

/** Global career preferences: compensation, authorisation, relocation. Single row. */
export const jobPreference = sqliteTable("job_preference", {
  id: id(),
  data: text("data", { mode: "json" }).$type<JobPreferenceData>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Saved, named search criteria. Several may exist; one is active. */
export const searchProfile = sqliteTable("search_profile", {
  id: id(),
  name: text("name").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(false),
  criteria: text("criteria", { mode: "json" }).$type<SearchCriteria>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const searchSession = sqliteTable(
  "search_session",
  {
    id: id(),
    searchProfileId: text("search_profile_id").references(() => searchProfile.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull(), // running | completed | partial | cancelled | failed
    criteria: text("criteria", { mode: "json" }).$type<SearchCriteria>().notNull(),
    sourceResults: text("source_results", { mode: "json" })
      .$type<SourceRunResult[]>()
      .notNull()
      .default(sql`'[]'`),
    resultsCount: integer("results_count").notNull().default(0),
    newCount: integer("new_count").notNull().default(0),
    duplicatesRemoved: integer("duplicates_removed").notNull().default(0),
    filteredOut: integer("filtered_out").notNull().default(0),
    /** External search links offered for sources that cannot be searched automatically. */
    links: text("links", { mode: "json" }).$type<{ sourceKey: string; name: string; url: string; verified: boolean }[]>().notNull().default(sql`'[]'`),
    error: text("error"),
    startedAt: text("started_at").notNull().$defaultFn(now),
    finishedAt: text("finished_at"),
  },
  (t) => [index("search_session_started_idx").on(t.startedAt)],
);

/* ------------------------------------------------------------------ */
/* Sources                                                             */
/* ------------------------------------------------------------------ */

export const jobSource = sqliteTable("job_source", {
  id: id(),
  key: text("key").notNull().unique(),
  name: text("name").notNull(),
  url: text("url").notNull(),
  region: text("region").notNull(),
  category: text("category").notNull().default("job_board"), // job_board | ats | remote | industry | government
  /** Honest integration status — see IntegrationStatus in types/domain. */
  integrationStatus: text("integration_status").notNull(),
  connectorKey: text("connector_key"),
  searchUrlTemplate: text("search_url_template"),
  isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(true),
  isUserAdded: integer("is_user_added", { mode: "boolean" }).notNull().default(false),
  notes: text("notes"),
  lastTestedAt: text("last_tested_at"),
  lastTestResult: text("last_test_result"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ------------------------------------------------------------------ */
/* Companies                                                           */
/* ------------------------------------------------------------------ */

export const company = sqliteTable(
  "company",
  {
    id: id(),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull().unique(),
    website: text("website"),
    careersUrl: text("careers_url"),
    linkedinUrl: text("linkedin_url"),
    headquarters: text("headquarters"),
    countries: text("countries", { mode: "json" }).$type<string[]>(),
    industry: text("industry"),
    companyType: text("company_type"),
    sizeText: text("size_text"),
    description: text("description"),
    programmes: text("programmes", { mode: "json" }).$type<string[]>(),
    isShortlisted: integer("is_shortlisted", { mode: "boolean" }).notNull().default(false),
    /** You intend to approach this employer directly (speculative outreach). */
    isOutreachTarget: integer("is_outreach_target", { mode: "boolean" }).notNull().default(false),
    wikidataId: text("wikidata_id"),
    contactPageUrl: text("contact_page_url"),
    foundedYear: integer("founded_year"),
    researchedAt: text("researched_at"),
    contactsCheckedAt: text("contacts_checked_at"),
    /** Pages fetched during the last research run and their outcome. */
    researchLog: text("research_log", { mode: "json" }).$type<{ url: string; outcome: string }[]>(),
    notes: text("notes"),
    /** Where each field came from: { field: sourceUrl }. */
    provenance: text("provenance", { mode: "json" }).$type<Record<string, string>>(),
    /** The employer's own job-search page (may differ from the careers landing page). */
    jobSearchUrl: text("job_search_url"),
    /** Recruitment platform seen on the employer's careers site, e.g. "SmartRecruiters", "Workday", "Own careers site". */
    recruitmentPlatform: text("recruitment_platform"),
    /** How vacancies reach this app: ats_api (searched automatically) | careers_page (open it yourself, then Import a job) | manual. */
    integrationMethod: text("integration_method"),
    /** Your priority: 2 top, 1 high, 0 normal. Boards of higher-priority employers are searched first. */
    priority: integer("priority").notNull().default(0),
    /** Off = excluded from searches, the employer watchlist and hidden opportunities. */
    isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
);

export const companyCareerPage = sqliteTable(
  "company_career_page",
  {
    id: id(),
    companyId: text("company_id")
      .notNull()
      .references(() => company.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    atsProvider: text("ats_provider"), // greenhouse | lever | ashby | smartrecruiters | workable | ...
    atsBoardToken: text("ats_board_token"),
    status: text("status").notNull().default("unchecked"), // unchecked | ok | empty | not_found | error
    statusDetail: text("status_detail"),
    jobCount: integer("job_count"),
    isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(true),
    lastCheckedAt: text("last_checked_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("career_page_company_idx").on(t.companyId),
    uniqueIndex("career_page_ats_uq").on(t.atsProvider, t.atsBoardToken),
  ],
);

/* ------------------------------------------------------------------ */
/* Jobs                                                                */
/* ------------------------------------------------------------------ */

/** Canonical job record. Duplicates from several sources point here via job_source_record. */
export const job = sqliteTable(
  "job",
  {
    id: id(),
    companyId: text("company_id").references(() => company.id, { onDelete: "set null" }),
    companyName: text("company_name").notNull(),
    title: text("title").notNull(),
    normalizedTitle: text("normalized_title").notNull(),
    description: text("description"),
    location: text("location"),
    country: text("country"), // ISO 3166-1 alpha-2 when known
    city: text("city"),
    workArrangement: text("work_arrangement"),
    employmentType: text("employment_type"),
    seniority: text("seniority"),
    salaryMin: real("salary_min"),
    salaryMax: real("salary_max"),
    salaryCurrency: text("salary_currency"),
    salaryPeriod: text("salary_period"),
    salaryText: text("salary_text"),
    salaryState: text("salary_state").notNull().default("not_disclosed"),
    isRemote: integer("is_remote", { mode: "boolean" }).notNull().default(false),
    remoteRestrictions: text("remote_restrictions", { mode: "json" }).$type<string[]>(),
    department: text("department"),
    postedAt: text("posted_at"), // publication date as given by the source — never an indexing date
    postedAtState: text("posted_at_state").notNull().default("not_found"),
    postedAtField: text("posted_at_field"), // which source field the date came from
    sponsorshipEvidence: text("sponsorship_evidence"),
    deadline: text("deadline"),
    applicationUrl: text("application_url"),
    sponsorshipStatus: text("sponsorship_status").notNull().default("not_mentioned"),
    eligibilityStatus: text("eligibility_status").notNull().default("unknown"),
    verificationStatus: text("verification_status")
      .notNull()
      .default("active_not_verified"),
    lastVerifiedAt: text("last_verified_at"),
    opportunityType: text("opportunity_type").notNull().default("advertised"), // advertised | company_recruiting | relevant_employer | speculative
    dedupeKey: text("dedupe_key").notNull(),
    isShortlisted: integer("is_shortlisted", { mode: "boolean" }).notNull().default(false),
    discoveredAt: text("discovered_at").notNull().$defaultFn(now),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("job_company_idx").on(t.companyId),
    index("job_country_idx").on(t.country),
    index("job_posted_idx").on(t.postedAt),
    index("job_dedupe_idx").on(t.dedupeKey),
    index("job_verification_idx").on(t.verificationStatus),
    index("job_shortlist_idx").on(t.isShortlisted),
    index("job_application_url_idx").on(t.applicationUrl),
    index("job_discovered_idx").on(t.discoveredAt),
  ],
);

export const jobSourceRecord = sqliteTable(
  "job_source_record",
  {
    id: id(),
    jobId: text("job_id")
      .notNull()
      .references(() => job.id, { onDelete: "cascade" }),
    sourceId: text("source_id")
      .notNull()
      .references(() => jobSource.id, { onDelete: "cascade" }),
    searchSessionId: text("search_session_id").references(() => searchSession.id, {
      onDelete: "set null",
    }),
    externalId: text("external_id"),
    /** Board or feed the record came from, e.g. "greenhouse:capco". */
    unitKey: text("unit_key"),
    sourceUrl: text("source_url").notNull(),
    applicationUrl: text("application_url"),
    fetchedAt: text("fetched_at").notNull().$defaultFn(now),
    lastSeenAt: text("last_seen_at").$defaultFn(now),
    /** Set when a complete re-fetch of the unit no longer lists this posting. */
    removedAt: text("removed_at"),
    raw: text("raw", { mode: "json" }).$type<unknown>(),
  },
  (t) => [
    index("jsr_job_idx").on(t.jobId),
    index("jsr_unit_idx").on(t.unitKey),
    uniqueIndex("jsr_source_external_uq").on(t.sourceId, t.externalId),
  ],
);

export const jobMatch = sqliteTable(
  "job_match",
  {
    id: id(),
    jobId: text("job_id")
      .notNull()
      .references(() => job.id, { onDelete: "cascade" }),
    resumeId: text("resume_id").references(() => resume.id, { onDelete: "cascade" }),
    score: integer("score").notNull(),
    classification: text("classification").notNull(),
    dataConfidence: text("data_confidence").notNull(),
    breakdown: text("breakdown", { mode: "json" }).$type<MatchBreakdown>().notNull(),
    computedAt: text("computed_at").notNull().$defaultFn(now),
  },
  (t) => [
    uniqueIndex("job_match_job_resume_uq").on(t.jobId, t.resumeId),
    index("job_match_score_idx").on(t.score),
  ],
);

/* ------------------------------------------------------------------ */
/* Contacts                                                            */
/* ------------------------------------------------------------------ */

export const contact = sqliteTable(
  "contact",
  {
    id: id(),
    companyId: text("company_id").references(() => company.id, { onDelete: "cascade" }),
    jobId: text("job_id").references(() => job.id, { onDelete: "set null" }),
    /** recruitment_email | general_email | person | contact_form | phone | linkedin */
    kind: text("kind").notNull().default("person"),
    name: text("name"),
    position: text("position"),
    email: text("email"),
    phone: text("phone"),
    linkedinUrl: text("linkedin_url"),
    contactFormUrl: text("contact_form_url"),
    sourceUrl: text("source_url"), // required for anything other than user-entered contacts
    verificationStatus: text("verification_status").notNull(),
    dateChecked: text("date_checked"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("contact_company_idx").on(t.companyId), index("contact_email_idx").on(t.email)],
);

export const contactVerification = sqliteTable(
  "contact_verification",
  {
    id: id(),
    contactId: text("contact_id")
      .notNull()
      .references(() => contact.id, { onDelete: "cascade" }),
    method: text("method").notNull(), // official_site | public_listing | linkedin_public | user_entered
    result: text("result").notNull(),
    evidenceUrl: text("evidence_url"),
    notes: text("notes"),
    checkedAt: text("checked_at").notNull().$defaultFn(now),
  },
  (t) => [index("contact_verification_contact_idx").on(t.contactId)],
);

/* ------------------------------------------------------------------ */
/* Applications CRM                                                    */
/* ------------------------------------------------------------------ */

export const application = sqliteTable(
  "application",
  {
    id: id(),
    jobId: text("job_id").references(() => job.id, { onDelete: "set null" }),
    companyId: text("company_id").references(() => company.id, { onDelete: "set null" }),
    employerName: text("employer_name").notNull(),
    jobTitle: text("job_title").notNull(),
    applicationUrl: text("application_url"),
    status: text("status").notNull().default("new"),
    dateDiscovered: text("date_discovered"),
    dateApplied: text("date_applied"),
    contactId: text("contact_id").references(() => contact.id, { onDelete: "set null" }),
    contactMethod: text("contact_method"),
    salaryExpectation: text("salary_expectation"),
    offerDetails: text("offer_details"),
    followUpAt: text("follow_up_at"),
    outcome: text("outcome"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("application_status_idx").on(t.status),
    // One application per canonical job — prevents accidental duplicates.
    uniqueIndex("application_job_uq").on(t.jobId),
  ],
);

export const employerInteraction = sqliteTable(
  "employer_interaction",
  {
    id: id(),
    companyId: text("company_id").references(() => company.id, { onDelete: "cascade" }),
    applicationId: text("application_id").references(() => application.id, {
      onDelete: "cascade",
    }),
    contactId: text("contact_id").references(() => contact.id, { onDelete: "set null" }),
    type: text("type").notNull(), // email | linkedin | call | meeting | application | note
    direction: text("direction").notNull().default("outbound"),
    occurredAt: text("occurred_at").notNull().$defaultFn(now),
    summary: text("summary").notNull(),
    content: text("content"),
    createdAt: createdAt(),
  },
  (t) => [
    index("interaction_company_idx").on(t.companyId),
    index("interaction_application_idx").on(t.applicationId),
  ],
);

export const outreachDraft = sqliteTable("outreach_draft", {
  id: id(),
  companyId: text("company_id").references(() => company.id, { onDelete: "set null" }),
  jobId: text("job_id").references(() => job.id, { onDelete: "set null" }),
  contactId: text("contact_id").references(() => contact.id, { onDelete: "set null" }),
  channel: text("channel").notNull(), // email | linkedin | cover_letter
  purpose: text("purpose").notNull(),
  tone: text("tone").notNull(),
  subject: text("subject"),
  body: text("body").notNull(),
  generator: text("generator").notNull(), // template | ollama:<model>
  status: text("status").notNull().default("draft"), // draft | approved | copied | sent_manually
  applicationId: text("application_id").references(() => application.id, { onDelete: "set null" }),
  /** The verified facts this draft was built from, with their sources. */
  factsUsed: text("facts_used", { mode: "json" }).$type<{ label: string; value: string; source: string }[]>(),
  /** Bracketed placeholders still to be filled in by you, e.g. "[Your phone number]". */
  placeholders: text("placeholders", { mode: "json" }).$type<string[]>(),
  sentAt: text("sent_at"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const interview = sqliteTable("interview", {
  id: id(),
  applicationId: text("application_id")
    .notNull()
    .references(() => application.id, { onDelete: "cascade" }),
  scheduledAt: text("scheduled_at"),
  format: text("format"),
  interviewers: text("interviewers"),
  notes: text("notes"),
  outcome: text("outcome"),
  createdAt: createdAt(),
});

export const reminder = sqliteTable("reminder", {
  id: id(),
  applicationId: text("application_id").references(() => application.id, {
    onDelete: "cascade",
  }),
  companyId: text("company_id").references(() => company.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  dueAt: text("due_at").notNull(),
  done: integer("done", { mode: "boolean" }).notNull().default(false),
  createdAt: createdAt(),
});

export const userSetting = sqliteTable("user_setting", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).$type<unknown>().notNull(),
  updatedAt: updatedAt(),
});
