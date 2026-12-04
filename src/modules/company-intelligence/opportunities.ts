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
  /** Your priority for this employer (2 top, 1 high, 0 normal). */
  priority?: number;
}

export interface CompanyOpportunity {
  type: OpportunityType | null;
  reasons: string[];
  suggestedRoles: string[];
  approach: string[];
  /** Ordering within hidden opportunities: your priority, then realistic entry, then international reach. Not a vacancy score. */
  rank: number;
  rankReasons: string[];
}

/** Company type from the classified type, else from the industry text. */
function typeOf(s: CompanySignals): string {
  if (s.companyType) return s.companyType;
  const i = (s.industry ?? "").toLowerCase();
  if (/consult|advisory/.test(i)) return "Consulting firm";
  if (/sustainab|esg|climate/.test(i)) return "Sustainability-focused business";
  if (/engineer|energy|automation|electric/.test(i)) return "Engineering firm";
  if (/technolog|software/.test(i)) return "Technology firm";
  return "";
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
  const t = typeOf(s);
  if (/Consulting|Sustainability/.test(t)) reasons.push(`${t} — matches your consulting / transformation / sustainability direction`);
  else if (/Engineering/.test(t)) reasons.push(`${t} — business, project and commercial roles here value your electrical engineering degree`);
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
  // Ranking: realistic entry and international potential, with your own priority first.
  const rankReasons: string[] = [];
  let rank = (s.priority ?? 0) * 100;
  if (s.priority) rankReasons.push(s.priority >= 2 ? "Top priority for you" : "High priority for you");
  if (s.programmes.length) { rank += 30; rankReasons.push("Runs graduate / early-career programmes (realistic entry)"); }
  if (/Consulting/.test(t)) { rank += 20; rankReasons.push("Consulting employer — your primary direction"); }
  else if (/Sustainability/.test(t)) { rank += 10; rankReasons.push("Sustainability employer — one of your directions"); }
  else if (/Engineering/.test(t)) { rank += 10; rankReasons.push("Engineering employer — your electrical engineering degree is relevant"); }
  if (home.length) { rank += 15; rankReasons.push("Hires where you already have work rights"); }
  if (preferred.length) rank += 10;
  if (s.countries.length >= 10) { rank += 10; rankReasons.push(`Operates in ${s.countries.length} countries (international mobility)`); }
  else if (s.countries.length >= 3) rank += 5;
  if (s.contactChannels.some((c) => c.kind === "recruitment_email" || c.kind === "contact_form")) { rank += 5; rankReasons.push("Has a published recruitment channel"); }
  return { type, reasons, suggestedRoles, approach, rank, rankReasons };
}
