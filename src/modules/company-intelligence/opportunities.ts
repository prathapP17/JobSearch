/**
 * Company-level opportunity types (spec §7.2):
 *   A  confirmed advertised vacancy that fits you
 *   B  company currently recruiting, but nothing matching you yet
 *   C  relevant employer with no confirmed vacancy
 *   D  speculative opportunity requiring direct outreach
 * Suggested roles are always labelled as suggestions, never as vacancies.
 */
import type { OpportunityType, SearchCriteria } from "@/types/domain";
import { countryName } from "@/lib/countries";

export interface CompanySignals {
  name: string;
  companyType: string | null;
  industry: string | null;
  countries: string[];
  programmes: string[];
  isShortlisted: boolean;
  isOutreachTarget: boolean;
  activeJobs: number;
  goodJobs: number;
  boardOpenPostings: number;
  careersUrl: string | null;
  contactChannels: { kind: string; value: string; status: string }[];
}

export interface CompanyOpportunity {
  type: OpportunityType | null;
  reasons: string[];
  suggestedRoles: string[];
  approach: string[];
}

const ROLE_SUGGESTIONS: Record<string, string[]> = {
  "Consulting firm": ["Business Analyst", "Associate Consultant", "Strategy & Operations Analyst"],
  "Sustainability-focused business": ["Sustainability Analyst", "ESG Analyst", "Business Development Associate"],
  "Financial institution": ["Business Analyst", "Strategy Analyst", "Transformation Project Coordinator"],
  "Technology firm": ["Business Operations Analyst", "Strategy & Operations Associate", "Partnerships Associate"],
  "Engineering firm": ["Project Coordinator", "Business Development Associate", "Commercial Analyst"],
  "Multinational corporation": ["Management Trainee", "Business Analyst", "Project Coordinator"],
  Startup: ["Business Operations Associate", "Growth / Business Development Associate"],
};

export function classifyOpportunity(s: CompanySignals, ctx: { criteria: SearchCriteria; homeCountries: string[] }): CompanyOpportunity {
  const reasons: string[] = [];
  const t = s.companyType ?? "";
  if (/Consulting|Sustainability/.test(t)) reasons.push(`${t} — matches your consulting / transformation / sustainability direction`);
  else if (s.industry && ctx.criteria.industries.includes(s.industry)) reasons.push(`${s.industry} is one of your preferred industries`);
  const home = s.countries.filter((c) => ctx.homeCountries.includes(c));
  if (home.length) reasons.push(`Operates in ${home.map(countryName).join(", ")}, where you already have work rights`);
  const preferred = s.countries.filter((c) => ctx.criteria.preferredCountries.includes(c));
  if (preferred.length) reasons.push(`Present in your preferred countr${preferred.length > 1 ? "ies" : "y"}: ${preferred.map(countryName).join(", ")}`);
  if (s.programmes.length) reasons.push(`Graduate / early-career programmes mentioned: ${s.programmes.slice(0, 3).join("; ")}`);
  if (s.isShortlisted) reasons.push("You shortlisted this employer");
  if (s.isOutreachTarget) reasons.push("You marked this employer for direct outreach");
  const relevant = reasons.length > 0;

  let type: OpportunityType | null = null;
  if (s.goodJobs > 0) type = "advertised";
  else if (s.activeJobs > 0 || s.boardOpenPostings > 0) type = "company_recruiting";
  else if (relevant && (s.isOutreachTarget || s.contactChannels.some((c) => c.kind !== "phone"))) type = "speculative";
  else if (relevant) type = "relevant_employer";

  if (type === "company_recruiting") {
    reasons.unshift(s.activeJobs > 0
      ? `Recruiting: ${s.activeJobs} open role${s.activeJobs > 1 ? "s" : ""} in your list, none a strong fit yet`
      : `Recruiting: ${s.boardOpenPostings} open posting${s.boardOpenPostings > 1 ? "s" : ""} on its job board, none matching your search`);
  }
  if (type === "advertised") reasons.unshift(`${s.goodJobs} advertised role${s.goodJobs > 1 ? "s" : ""} that fit${s.goodJobs > 1 ? "" : "s"} your profile`);

  const pool = ROLE_SUGGESTIONS[t] ?? [];
  const targets = [...ctx.criteria.customTitles, ...ctx.criteria.titles];
  const suggestedRoles = [...new Set([...pool, ...targets.slice(0, 2)])].slice(0, 4);

  const approach: string[] = [];
  if (s.careersUrl) approach.push(`Check the official careers page for programmes and register for job alerts: ${s.careersUrl}`);
  const recruit = s.contactChannels.find((c) => c.kind === "recruitment_email");
  const general = s.contactChannels.find((c) => c.kind === "general_email");
  const form = s.contactChannels.find((c) => c.kind === "contact_form");
  if (recruit) approach.push(`Send a short, specific email to the official recruitment address ${recruit.value} asking about ${suggestedRoles[0] ?? "suitable entry-level roles"}.`);
  else if (form) approach.push(`Use the official contact form (${form.value}) to ask who handles early-career hiring.`);
  else if (general) approach.push(`Ask the general enquiries address ${general.value} who handles recruitment — keep it brief.`);
  approach.push("Find the talent-acquisition team on LinkedIn (search links on the company page), then send a personalised connection request.");
  if (s.programmes.length) approach.push("Mention the specific programme you are interested in and your MBA + engineering background.");
  return { type, reasons, suggestedRoles, approach };
}
