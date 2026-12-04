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

export function defaultSearchCriteria(): SearchCriteria {
  return {
    categories: ["consulting", "business-analysis", "project-management", "sustainability"],
    titles: [],
    customTitles: [],
    keywords: [],
    excludedKeywords: [],
    careerLevels: ["Graduate", "Graduate Trainee", "Entry-level", "Junior", "Associate", "Analyst",
      "Management Trainee", "Graduate Development Programme"],
    employmentTypes: ["Full-time", "Permanent", "Graduate programme", "Contract"],
    workArrangements: ["On-site", "Hybrid", "Remote", "International remote", "Relocation-supported"],
    worldwide: true,
    includeCountries: [],
    excludedCountries: [],
    preferredCountries: [],
    cities: [],
    industries: [],
    sourceKeys: [],
    postedWithinDays: 30,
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
