/**
 * Major employers, each checked by hand on 4 December 2026:
 * - every URL below returned HTTP 200 (or 202) and the page title named the employer;
 * - a board token is listed only where the provider's public API returned live postings
 *   under the employer's own name (tokens are never guessed into the catalogue);
 * - `platform` is stated only where the careers site itself links to or embeds that platform.
 * Firms without a public job API are careers-page employers: open their job search and use Import a job.
 * Seeded once (setting `majorEmployersSeeded`); existing companies only get empty fields filled.
 */
export interface CatalogEmployer {
  name: string;
  website: string;
  careersUrl: string;
  jobSearchUrl: string;
  industry: string;
  platform: string;
  /** Evidence for the platform statement. */
  platformEvidence: string;
  board?: { provider: "greenhouse" | "lever" | "ashby" | "smartrecruiters"; token: string; jobsAtCheck: number };
  programmes?: string[];
  note?: string;
}

export const EMPLOYERS_VERIFIED_ON = "2026-12-04";

export const MAJOR_EMPLOYERS: CatalogEmployer[] = [
  { name: "McKinsey & Company", website: "https://www.mckinsey.com", careersUrl: "https://www.mckinsey.com/careers", jobSearchUrl: "https://www.mckinsey.com/careers/search-jobs", industry: "Consulting", platform: "Own careers site", platformEvidence: "Job search runs on mckinsey.com; no public job API found.", note: "The home page blocks automated reading (HTTP 403); the job search page loads." },
  { name: "Boston Consulting Group", website: "https://www.bcg.com", careersUrl: "https://careers.bcg.com/global/en/", jobSearchUrl: "https://careers.bcg.com/global/en/search-results", industry: "Consulting", platform: "Phenom (with Eightfold)", platformEvidence: "careers.bcg.com embeds Phenom and Eightfold scripts; neither offers a public job API." },
  { name: "Bain & Company", website: "https://www.bain.com", careersUrl: "https://www.bain.com/careers/", jobSearchUrl: "https://www.bain.com/careers/find-a-role/", industry: "Consulting", platform: "Own careers site", platformEvidence: "Find a Role runs on bain.com; no public job API found." },
  { name: "Deloitte", website: "https://www.deloitte.com", careersUrl: "https://www.deloitte.com/global/en/careers.html", jobSearchUrl: "https://www.deloitte.com/global/en/careers/job-search.html", industry: "Consulting", platform: "Own careers site (per country)", platformEvidence: "Global job search on deloitte.com links to country sites; no public job API found." },
  { name: "EY", website: "https://www.ey.com", careersUrl: "https://www.ey.com/en_gl/careers", jobSearchUrl: "https://careers.ey.com/ey/search/", industry: "Consulting", platform: "careers.ey.com; Yello for campus programmes", platformEvidence: "The careers page links to careers.ey.com and to eyglobal.yello.co job boards." },
  { name: "PwC", website: "https://www.pwc.com", careersUrl: "https://www.pwc.com/gx/en/careers.html", jobSearchUrl: "https://www.pwc.com/gx/en/careers.html", industry: "Consulting", platform: "Own careers site (per country)", platformEvidence: "The global careers page routes to country job searches; no public job API found.", note: "The page sometimes refuses automated checks (HTTP 403)." },
  { name: "KPMG", website: "https://kpmg.com", careersUrl: "https://kpmg.com/xx/en/careers.html", jobSearchUrl: "https://kpmg.com/xx/en/careers/job-search.html", industry: "Consulting", platform: "Own careers site (per country)", platformEvidence: "Job search on kpmg.com links to member-firm sites; no public job API found." },
  { name: "Accenture", website: "https://www.accenture.com", careersUrl: "https://www.accenture.com/in-en/careers", jobSearchUrl: "https://www.accenture.com/in-en/careers/jobsearch", industry: "Consulting", platform: "Workday", platformEvidence: "The careers page links to myworkdayjobs.com/AccentureCareers. Workday has no published public job API." },
  { name: "Kearney", website: "https://www.kearney.com", careersUrl: "https://www.kearney.com/careers", jobSearchUrl: "https://kearney.recsolu.com/job_boards/1", industry: "Consulting", platform: "Yello (RecSolu)", platformEvidence: "The careers page links to kearney.recsolu.com; no public job API." },
  { name: "Oliver Wyman", website: "https://www.oliverwyman.com", careersUrl: "https://www.oliverwyman.com/careers.html", jobSearchUrl: "https://careers.marsh.com/global/en/oliver-wyman-search", industry: "Consulting", platform: "Marsh McLennan careers site", platformEvidence: "The careers page links to careers.marsh.com (Oliver Wyman search).", note: "A Lever board named “oliverwyman” exists but lists unrelated jobs, so it was not added." },
  { name: "Roland Berger", website: "https://www.rolandberger.com", careersUrl: "https://www.rolandberger.com/en/join/join-us/overview", jobSearchUrl: "https://jobs.smartrecruiters.com/RolandBerger", industry: "Consulting", platform: "SmartRecruiters", platformEvidence: "The SmartRecruiters public API returns postings under the name “Roland Berger”.", board: { provider: "smartrecruiters", token: "RolandBerger", jobsAtCheck: 208 } },
  { name: "Capgemini", website: "https://www.capgemini.com", careersUrl: "https://www.capgemini.com/careers/", jobSearchUrl: "https://www.capgemini.com/careers/join-capgemini/job-search/", industry: "Consulting and technology services", platform: "Own careers site", platformEvidence: "Job search runs on capgemini.com; no public job API found." },
  { name: "IBM", website: "https://www.ibm.com", careersUrl: "https://www.ibm.com/careers", jobSearchUrl: "https://careers.ibm.com/en_US/careers", industry: "Technology and consulting", platform: "Own careers site", platformEvidence: "The careers page links to careers.ibm.com; no public job API found." },
  { name: "Hitachi", website: "https://www.hitachi.com", careersUrl: "https://careers.hitachi.com/", jobSearchUrl: "https://careers.hitachi.com/", industry: "Engineering and technology", platform: "Own careers site", platformEvidence: "hitachi.com links to careers.hitachi.com; no public job API found." },
  { name: "Siemens", website: "https://www.siemens.com", careersUrl: "https://www.siemens.com/global/en/company/jobs.html", jobSearchUrl: "https://jobs.siemens.com/en_US/externaljobs", industry: "Engineering and technology", platform: "Own careers site", platformEvidence: "The jobs page links to jobs.siemens.com; no public job API found." },
  { name: "Schneider Electric", website: "https://www.se.com", careersUrl: "https://careers.se.com/", jobSearchUrl: "https://careers.se.com/jobs", industry: "Energy management and automation", platform: "Own careers site", platformEvidence: "se.com links to careers.se.com; no public job API found." },
  { name: "Bosch Group", website: "https://www.bosch.com", careersUrl: "https://www.bosch.com/careers/", jobSearchUrl: "https://jobs.bosch.com/en/", industry: "Engineering", platform: "SmartRecruiters", platformEvidence: "The SmartRecruiters public API returns postings under the name “Bosch Group”.", board: { provider: "smartrecruiters", token: "BoschGroup", jobsAtCheck: 5110 } },
  { name: "PA Consulting", website: "https://www.paconsulting.com", careersUrl: "https://www.paconsulting.com/careers", jobSearchUrl: "https://jobs.smartrecruiters.com/PAConsulting", industry: "Consulting", platform: "SmartRecruiters", platformEvidence: "The SmartRecruiters public API returns postings under the name “PA Consulting”, including early-careers analyst roles.", board: { provider: "smartrecruiters", token: "PAConsulting", jobsAtCheck: 189 } },
  { name: "Baringa", website: "https://www.baringa.com", careersUrl: "https://www.baringa.com/en/careers/", jobSearchUrl: "https://job-boards.greenhouse.io/baringa", industry: "Consulting", platform: "Greenhouse", platformEvidence: "The Greenhouse public API returns postings under the company name “Baringa”.", board: { provider: "greenhouse", token: "baringa", jobsAtCheck: 100 } },
  { name: "Elixirr Consulting", website: "https://www.elixirr.com", careersUrl: "https://www.elixirr.com/careers/", jobSearchUrl: "https://job-boards.greenhouse.io/elixirr", industry: "Consulting", platform: "Greenhouse", platformEvidence: "The Greenhouse public API returns postings under the company name “Elixirr Consulting”.", board: { provider: "greenhouse", token: "elixirr", jobsAtCheck: 18 } },
  { name: "Thoughtworks", website: "https://www.thoughtworks.com", careersUrl: "https://www.thoughtworks.com/careers", jobSearchUrl: "https://jobs.ashbyhq.com/thoughtworks", industry: "Technology consulting", platform: "Ashby", platformEvidence: "The Ashby public API returns postings whose descriptions name Thoughtworks.", board: { provider: "ashby", token: "thoughtworks", jobsAtCheck: 37 } },
];
