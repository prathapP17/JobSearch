import type {
  CandidateProfileData,
  FieldSource,
  Sourced,
  JobPreferenceData,
  SearchCriteria,
} from "@/types/domain";

export const newId = () => crypto.randomUUID();

export const empty = <T>(): Sourced<T> => ({ value: null, source: "unavailable" });
const stated = <T>(value: T): Sourced<T> => ({ value, source: "user_stated" });

export function emptyProfile(): CandidateProfileData {
  return {
    personal: {
      name: empty(),
      email: empty(),
      phone: empty(),
      location: empty(),
      linkedinUrl: empty(),
      summary: empty(),
    },
    education: [],
    experience: [],
    skills: [],
    certifications: [],
    languages: [],
    projects: [],
    industries: [],
    careerObjectives: empty(),
  };
}

/**
 * Initial context supplied in the project brief (spec §2). Every item is tagged
 * `user_stated` so the UI shows it is not yet verified against an uploaded resume.
 * No experience details, dates or achievements are invented here.
 */
export function initialStatedProfile(): CandidateProfileData {
  const src: FieldSource = "user_stated";
  const p = emptyProfile();
  p.personal.location = stated("India");
  p.education = [
    {
      id: newId(), source: src, degree: "Master of Business Administration", institution: "RMIT University",
      location: "Melbourne, Australia", startDate: "", endDate: "", status: "completed",
    },
    {
      id: newId(), source: src, degree: "Bachelor of Electrical and Electronics Engineering", institution: "",
      location: "", startDate: "", endDate: "", status: "completed",
    },
  ];
  p.skills = [
    "Strategic thinking", "Business analysis", "Project management", "Business development", "Marketing",
    "Client relationship management", "Data analysis", "Microsoft Excel", "Power BI", "Sustainability",
    "Business transformation", "Content development", "Project coordination",
  ].map((name) => ({
    id: newId(),
    source: src,
    name,
    category: ["Microsoft Excel", "Power BI"].includes(name) ? ("software" as const) : ("business" as const),
  }));
  p.languages = [{ id: newId(), source: src, name: "English", detail: "" }];
  p.industries = ["Marketing", "Client relations", "Startups"].map((name) => ({
    id: newId(), source: src, name, detail: "",
  }));
  p.careerObjectives = stated(
    "Obtain international employment and build a long-term career in consulting, strategy, business " +
      "transformation or related management roles, balancing compensation, career growth and realistic entry " +
      "opportunities. Open to different industries and international locations.",
  );
  return p;
}

export function defaultJobPreference(): JobPreferenceData {
  return {
    compensation: {
      minimum: null,
      preferred: null,
      ideal: null,
      currency: "INR",
      period: "annual",
      interestedIn: [],
      benefitsNotes: "",
      priority: "balanced",
    },
    workAuthorisation: {
      currentCountries: ["IN"],
      sponsorshipNeededElsewhere: true,
      otherAuthorisations: [],
      notes:
        "Work rights confirmed for India only. Other countries require individual assessment; " +
        "assume employer sponsorship is needed unless eligibility is independently established.",
    },
    relocation: { willing: true, notes: "" },
  };
}

/**
 * The recommended search configuration — the single definition used for new search profiles and by
 * "Apply recommended defaults" on Job Preferences. Edit it here only; other modules read your saved
 * preferences, never these constants.
 */
export const RECOMMENDED_SEARCH = {
  categories: ["consulting", "business-management", "business-analysis", "project-management", "hr", "sustainability"],
  careerLevels: ["Graduate", "Graduate Trainee", "Entry-level", "Junior", "Associate", "Analyst",
    "Management Trainee", "Graduate Development Programme"],
  employmentTypes: ["Full-time", "Permanent", "Graduate programme", "Contract"],
  workArrangements: ["On-site", "Hybrid", "Remote", "International remote", "Relocation-supported"],
  worldwide: true,
  postedWithinDays: 30,
  listingLanguages: ["en"],
} satisfies Partial<SearchCriteria>;

/** What the recommended defaults set, in words (shown before you apply them). */
export const RECOMMENDED_SUMMARY = [
  "Search worldwide, with listings in English (listings whose language is unclear are kept)",
  "Consulting and business transformation first, plus strategy, business analysis, project, people (HR) and sustainability roles",
  "Graduate, entry-level, junior, associate and analyst roles — suited to under two years of experience after an MBA",
  "Jobs needing visa sponsorship stay visible; eligibility is shown separately from the match score",
  "Salary priority: balanced between pay, growth and realistic entry (set under Career preferences)",
  "Jobs posted in the last 30 days; searches run only when you press Search Now",
];

export function defaultSearchCriteria(): SearchCriteria {
  return {
    ...RECOMMENDED_SEARCH,
    categories: [...RECOMMENDED_SEARCH.categories],
    careerLevels: [...RECOMMENDED_SEARCH.careerLevels],
    employmentTypes: [...RECOMMENDED_SEARCH.employmentTypes],
    workArrangements: [...RECOMMENDED_SEARCH.workArrangements],
    listingLanguages: [...RECOMMENDED_SEARCH.listingLanguages],
    titles: [],
    customTitles: [],
    keywords: [],
    excludedKeywords: [],
    includeCountries: [],
    excludedCountries: [],
    preferredCountries: [],
    cities: [],
    industries: [],
    sourceKeys: [],
  };
}

/**
 * Applies the recommended settings to existing criteria. Your own lists (titles, keywords, excluded
 * keywords and countries, preferred countries, cities, sources) are kept.
 */
export function withRecommendedSearch(current: SearchCriteria): SearchCriteria {
  const d = defaultSearchCriteria();
  return {
    ...current,
    categories: d.categories,
    careerLevels: d.careerLevels,
    employmentTypes: d.employmentTypes,
    workArrangements: d.workArrangements,
    worldwide: d.worldwide,
    postedWithinDays: d.postedWithinDays,
    listingLanguages: d.listingLanguages,
  };
}

/** Spec §10.1 initial weights (sum = 100). */
export const DEFAULT_MATCH_WEIGHTS: Record<string, number> = {
  skills: 25,
  education: 15,
  experience: 15,
  responsibilities: 15,
  seniority: 10,
  industry: 5,
  location: 5,
  compensationGrowth: 10,
};
