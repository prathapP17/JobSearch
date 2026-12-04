import type { IntegrationStatus } from "@/types/domain";

/**
 * Initial job-source catalogue (spec §5).
 *
 * `status` describes what the source itself offers, researched conservatively.
 * It does NOT mean a connector exists: `connectorKey` stays null until a connector
 * has been implemented and tested, and the UI shows that separately.
 *
 * `search` templates: {q} = URL-encoded keywords, {l} = URL-encoded location,
 * {qslug} = keywords as a hyphenated slug. Templates are best-effort link-outs and
 * are flagged "unverified" until checked. Omitted = open the homepage.
 */
export interface CatalogSource {
  key: string;
  name: string;
  url: string;
  region: string;
  category: "job_board" | "ats" | "remote" | "industry" | "government";
  status: IntegrationStatus;
  search?: string;
  notes?: string;
}

const S = (
  key: string,
  name: string,
  url: string,
  region: string,
  status: IntegrationStatus,
  search?: string,
  notes?: string,
  category: CatalogSource["category"] = "job_board",
): CatalogSource => ({ key, name, url, region, category, status, search, notes });

export const SOURCE_CATALOG: CatalogSource[] = [
  // 5.1 Global
  S("linkedin", "LinkedIn Jobs", "https://www.linkedin.com/jobs/", "Global", "search_link",
    "https://www.linkedin.com/jobs/search/?keywords={q}&location={l}",
    "No public jobs API. Automated access is prohibited by its terms — link-out and manual import only."),
  S("indeed", "Indeed", "https://www.indeed.com/", "Global", "search_link",
    "https://www.indeed.com/jobs?q={q}&l={l}", "Public job search API discontinued. Link-out only."),
  S("glassdoor", "Glassdoor", "https://www.glassdoor.com/", "Global", "search_link",
    "https://www.glassdoor.com/Job/jobs.htm?sc.keyword={q}", "Requires sign-in for most content. Link-out only."),
  S("google-jobs", "Google Jobs", "https://www.google.com/search?q=jobs", "Global", "search_link",
    "https://www.google.com/search?q={q}+jobs+{l}&ibp=htl;jobs", "No public API. Link-out only."),
  S("adzuna", "Adzuna", "https://www.adzuna.com/", "Global", "requires_api_credentials", undefined,
    "Official API with a free developer key (rate-limited). Optional: add ADZUNA_APP_ID / ADZUNA_APP_KEY."),
  S("jooble", "Jooble", "https://jooble.org/", "Global", "requires_api_credentials",
    "https://jooble.org/SearchResult?ukw={q}", "Partner API needs a free key issued on request."),
  S("talent", "Talent.com", "https://www.talent.com/", "Global", "search_link",
    "https://www.talent.com/jobs?k={q}&l={l}"),
  S("ziprecruiter", "ZipRecruiter", "https://www.ziprecruiter.com/", "Global", "search_link",
    "https://www.ziprecruiter.com/jobs-search?search={q}&location={l}"),
  S("monster", "Monster", "https://www.monster.com/", "Global", "search_link",
    "https://www.monster.com/jobs/search?q={q}&where={l}"),
  S("careerbuilder", "CareerBuilder", "https://www.careerbuilder.com/", "Global", "search_link"),
  S("wellfound", "Wellfound", "https://wellfound.com/", "Global", "search_link", undefined,
    "Startup jobs; most detail requires sign-in."),
  S("wttj", "Welcome to the Jungle", "https://www.welcometothejungle.com/", "Global", "search_link"),

  // 5.2 India
  S("naukri", "Naukri", "https://www.naukri.com/", "India", "search_link", "https://www.naukri.com/{qslug}-jobs"),
  S("foundit", "Foundit", "https://www.foundit.in/", "India", "search_link"),
  S("iimjobs", "IIMJobs", "https://www.iimjobs.com/", "India", "search_link"),
  S("instahyre", "Instahyre", "https://www.instahyre.com/", "India", "requires_auth"),
  S("cutshort", "Cutshort", "https://cutshort.io/", "India", "search_link"),
  S("timesjobs", "TimesJobs", "https://www.timesjobs.com/", "India", "search_link"),
  S("shine", "Shine", "https://www.shine.com/", "India", "search_link"),
  S("apna", "Apna", "https://apna.co/", "India", "search_link"),
  S("internshala", "Internshala", "https://internshala.com/", "India", "search_link"),
  S("hirist", "Hirist", "https://www.hirist.com/", "India", "search_link"),
  S("hasjob", "Hasjob", "https://hasjob.co/", "India", "search_link"),

  // 5.3 Australia & New Zealand
  S("seek-au", "SEEK Australia", "https://www.seek.com.au/", "Australia", "search_link", "https://www.seek.com.au/{qslug}-jobs"),
  S("seek-nz", "SEEK New Zealand", "https://www.seek.co.nz/", "New Zealand", "search_link", "https://www.seek.co.nz/{qslug}-jobs"),
  S("workforce-au", "Workforce Australia", "https://www.workforceaustralia.gov.au/", "Australia", "search_link", undefined, undefined, "government"),
  S("jora-au", "Jora Australia", "https://au.jora.com/", "Australia", "search_link"),
  S("careerone", "CareerOne", "https://www.careerone.com.au/", "Australia", "search_link"),
  S("adzuna-au", "Adzuna Australia", "https://www.adzuna.com.au/", "Australia", "requires_api_credentials", undefined, "Same free Adzuna API key covers Australia."),
  S("gradconnection", "GradConnection", "https://au.gradconnection.com/", "Australia", "search_link"),
  S("prosple", "Prosple", "https://prosple.com/", "Australia", "search_link"),
  S("trademe", "Trade Me Jobs", "https://www.trademe.co.nz/a/jobs", "New Zealand", "search_link"),
  S("jobspace-nz", "JobSpace", "https://www.jobspace.co.nz/", "New Zealand", "search_link"),
  S("jobs-govt-nz", "New Zealand Government Jobs", "https://jobs.govt.nz/", "New Zealand", "search_link", undefined, undefined, "government"),

  // 5.4 Singapore
  S("mycareersfuture", "MyCareersFuture", "https://www.mycareersfuture.gov.sg/", "Singapore", "search_link",
    "https://www.mycareersfuture.gov.sg/search?search={q}", "Government portal; no documented public API.", "government"),
  S("jobstreet", "JobStreet", "https://www.jobstreet.com/", "Southeast Asia", "search_link"),
  S("jobsdb", "JobsDB", "https://www.jobsdb.com/", "Hong Kong / Thailand", "search_link"),
  S("efinancialcareers", "eFinancialCareers", "https://www.efinancialcareers.com/", "Global", "search_link", undefined, "Finance-sector roles.", "industry"),

  // 5.5 Japan
  S("daijob", "Daijob", "https://www.daijob.com/en/", "Japan", "search_link"),
  S("careercross", "CareerCross", "https://www.careercross.com/en", "Japan", "search_link"),
  S("gaijinpot", "GaijinPot Jobs", "https://jobs.gaijinpot.com/", "Japan", "search_link"),
  S("wantedly", "Wantedly", "https://www.wantedly.com/", "Japan", "search_link"),
  S("japan-dev", "Japan Dev", "https://japan-dev.com/", "Japan", "search_link"),

  // 5.6 UAE & Middle East
  S("gulftalent", "GulfTalent", "https://www.gulftalent.com/", "Middle East", "search_link"),
  S("bayt", "Bayt", "https://www.bayt.com/", "Middle East", "search_link", "https://www.bayt.com/en/international/jobs/{qslug}-jobs/"),
  S("naukrigulf", "NaukriGulf", "https://www.naukrigulf.com/", "Middle East", "search_link"),
  S("foundit-gulf", "Foundit Gulf", "https://www.founditgulf.com/", "Middle East", "search_link"),
  S("gulfnews", "Gulf News Careers", "https://gulfnews.com/jobs", "UAE", "search_link"),
  S("dubaicareers", "Dubai Careers", "https://www.dubaicareers.ae/", "UAE", "search_link", undefined, "Dubai Government roles; often restricted to UAE nationals.", "government"),

  // 5.7 UK & Europe
  S("reed", "Reed", "https://www.reed.co.uk/", "United Kingdom", "requires_api_credentials",
    "https://www.reed.co.uk/jobs/{qslug}-jobs", "Official API with free key. Optional: add REED_API_KEY."),
  S("totaljobs", "Totaljobs", "https://www.totaljobs.com/", "United Kingdom", "search_link", "https://www.totaljobs.com/jobs/{qslug}"),
  S("cv-library", "CV-Library", "https://www.cv-library.co.uk/", "United Kingdom", "search_link"),
  S("uk-find-a-job", "UK Government Find a Job", "https://www.gov.uk/find-a-job", "United Kingdom", "search_link", undefined, undefined, "government"),
  S("eures", "EURES", "https://eures.europa.eu/", "European Union", "search_link", undefined, "EU job mobility portal. Many roles require EU/EEA work rights.", "government"),
  S("stepstone-de", "StepStone Germany", "https://www.stepstone.de/", "Germany", "search_link"),
  S("arbeitsagentur", "German Federal Employment Agency", "https://www.arbeitsagentur.de/jobsuche/", "Germany", "public_api",
    "https://www.arbeitsagentur.de/jobsuche/suche?was={q}", "Public Jobsuche API is documented by the community (bund.dev). Connector not built yet.", "government"),
  S("xing", "XING Jobs", "https://www.xing.com/jobs", "DACH", "search_link"),
  S("absolventa", "Absolventa", "https://www.absolventa.de/", "Germany", "search_link", undefined, "Graduate roles."),
  S("werk-nl", "Werk.nl", "https://www.werk.nl/", "Netherlands", "search_link", undefined, undefined, "government"),
  S("nvb", "Nationale Vacaturebank", "https://www.nationalevacaturebank.nl/", "Netherlands", "search_link"),
  S("jobbird", "Jobbird", "https://www.jobbird.com/", "Netherlands", "search_link"),

  // 5.8 US & Canada
  S("usajobs", "USAJobs", "https://www.usajobs.gov/", "United States", "requires_api_credentials",
    "https://www.usajobs.gov/search/results/?k={q}", "Free API key. Most roles require US citizenship.", "government"),
  S("dice", "Dice", "https://www.dice.com/", "United States", "search_link", "https://www.dice.com/jobs?q={q}"),
  S("builtin", "Built In", "https://builtin.com/jobs", "United States", "search_link"),
  S("workopolis", "Workopolis", "https://www.workopolis.com/", "Canada", "search_link"),
  S("jobbank-ca", "Canada Job Bank", "https://www.jobbank.gc.ca/", "Canada", "search_link",
    "https://www.jobbank.gc.ca/jobsearch/jobsearch?searchstring={q}", undefined, "government"),

  // 5.9 Remote
  S("weworkremotely", "We Work Remotely", "https://weworkremotely.com/", "Remote", "public_feed",
    "https://weworkremotely.com/remote-jobs/search?term={q}", "Public RSS feeds per category (Management & Finance, Sales & Marketing, Product, Customer Support).", "remote"),
  S("remoteok", "Remote OK", "https://remoteok.com/", "Remote", "public_api", undefined,
    "Public JSON feed of recent jobs. Terms require crediting Remote OK and linking back to its job page — the app does both.", "remote"),
  S("remote-co", "Remote.co", "https://remote.co/", "Remote", "search_link", undefined, undefined, "remote"),
  S("flexjobs", "FlexJobs", "https://www.flexjobs.com/", "Remote", "restricted", undefined, "Paid subscription required to view listings. Not integrated (budget rule).", "remote"),
  S("workingnomads", "Working Nomads", "https://www.workingnomads.com/", "Remote", "search_link", undefined, undefined, "remote"),
  S("himalayas", "Himalayas", "https://himalayas.app/", "Remote", "public_api", undefined, "Public search API; your search phrases are sent as queries.", "remote"),
  S("jobspresso", "Jobspresso", "https://jobspresso.co/", "Remote", "search_link", undefined, undefined, "remote"),

  // 5.10 Industry
  S("consultancy-eu", "Consultancy.eu", "https://www.consultancy.eu/jobs", "Europe", "search_link", undefined, "Consulting-industry roles.", "industry"),
  S("consulting-com", "Consulting.com", "https://www.consulting.com/", "Global", "search_link", undefined, undefined, "industry"),
  S("climatebase", "Climatebase", "https://climatebase.org/", "Global", "search_link", "https://climatebase.org/jobs?q={q}", "Climate & sustainability roles.", "industry"),
  S("terra-do", "Terra.do", "https://www.terra.do/", "Global", "search_link", undefined, undefined, "industry"),
  S("greenjobs-uk", "GreenJobs", "https://www.greenjobs.co.uk/", "United Kingdom", "search_link", undefined, undefined, "industry"),

  // 6.2 ATS platforms (company-level boards; discovered per employer)
  S("ats-greenhouse", "Greenhouse job boards", "https://boards.greenhouse.io/", "Per company", "public_api", undefined,
    "Documented public Job Board API (boards-api.greenhouse.io). Searches the employer boards listed under Employer career boards.", "ats"),
  S("ats-lever", "Lever job boards", "https://jobs.lever.co/", "Per company", "public_api", undefined,
    "Documented public Postings API (api.lever.co/v0/postings). Searches the employer boards listed under Employer career boards.", "ats"),
  S("ats-ashby", "Ashby job boards", "https://jobs.ashbyhq.com/", "Per company", "public_api", undefined,
    "Documented public Job Posting API. Searches the employer boards listed under Employer career boards.", "ats"),
  S("ats-smartrecruiters", "SmartRecruiters", "https://jobs.smartrecruiters.com/", "Per company", "public_api", undefined,
    "Public Posting API. Searches the employer boards listed under Employer career boards.", "ats"),
  S("ats-workable", "Workable", "https://apply.workable.com/", "Per company", "public_api", undefined,
    "Public widget/job endpoints per account. Connector not built yet — candidate for a later phase.", "ats"),
  S("ats-recruitee", "Recruitee", "https://recruitee.com/", "Per company", "public_api", undefined,
    "Public careers-site API per company. Connector not built yet — candidate for a later phase.", "ats"),
  S("ats-personio", "Personio", "https://www.personio.com/", "Per company", "public_feed", undefined,
    "Public XML job feed per company. Connector not built yet — candidate for a later phase.", "ats"),
  S("ats-workday", "Workday", "https://www.workday.com/", "Per company", "careers_page", undefined,
    "No documented public API; use the company careers page.", "ats"),
  S("ats-icims", "iCIMS", "https://www.icims.com/", "Per company", "careers_page", undefined, "No documented public API.", "ats"),
  S("ats-oracle", "Oracle Recruiting", "https://www.oracle.com/", "Per company", "careers_page", undefined, "No documented public API.", "ats"),
  S("ats-successfactors", "SAP SuccessFactors", "https://www.sap.com/", "Per company", "careers_page", undefined, "No documented public API.", "ats"),
  S("ats-jobvite", "Jobvite", "https://www.jobvite.com/", "Per company", "careers_page", undefined, "No documented public API.", "ats"),

  // Always available
  S("manual-import", "Manual import (paste URL or description)", "about:manual", "Any", "manual_import", undefined,
    "Paste a job link or description from any site you have open.", "job_board"),
];

/**
 * Sources with an implemented connector (src/connectors). Only these may be shown as
 * "Fully integrated". Each was exercised against the live public endpoint on the date given.
 */
export const IMPLEMENTED_CONNECTORS: Record<string, { connectorKey: string; testedOn: string }> = {
  "ats-greenhouse": { connectorKey: "ats-greenhouse", testedOn: "2026-12-04" },
  "ats-lever": { connectorKey: "ats-lever", testedOn: "2026-12-04" },
  "ats-ashby": { connectorKey: "ats-ashby", testedOn: "2026-12-04" },
  "ats-smartrecruiters": { connectorKey: "ats-smartrecruiters", testedOn: "2026-12-04" },
  remoteok: { connectorKey: "remoteok", testedOn: "2026-12-04" },
  himalayas: { connectorKey: "himalayas", testedOn: "2026-12-04" },
  weworkremotely: { connectorKey: "weworkremotely", testedOn: "2026-12-04" },
};

/**
 * Starter employer boards. Each token was confirmed to return a public job listing on
 * 2026-12-04; boards that 404 are re-checked on every search and flagged if they disappear.
 * Large consulting firms (McKinsey, BCG, Bain, Deloitte, EY, Accenture…) do not publish a
 * public ATS API and are therefore not here — use their careers pages or manual import.
 */
export const STARTER_BOARDS: { provider: string; token: string; company: string; website: string; note: string }[] = [
  { provider: "greenhouse", token: "capco", company: "Capco", website: "https://www.capco.com", note: "Consulting" },
  { provider: "greenhouse", token: "charlesriverassociates", company: "Charles River Associates", website: "https://www.crai.com", note: "Consulting" },
  { provider: "ashby", token: "watershed", company: "Watershed", website: "https://watershed.com", note: "Sustainability" },
  { provider: "ashby", token: "sylvera", company: "Sylvera", website: "https://www.sylvera.com", note: "Sustainability" },
  { provider: "ashby", token: "sweep", company: "Sweep", website: "https://www.sweep.net", note: "Sustainability" },
  { provider: "lever", token: "patch", company: "Patch", website: "https://www.patch.io", note: "Sustainability" },
  { provider: "greenhouse", token: "stripe", company: "Stripe", website: "https://stripe.com", note: "Technology" },
  { provider: "greenhouse", token: "airbnb", company: "Airbnb", website: "https://www.airbnb.com", note: "Technology" },
  { provider: "greenhouse", token: "databricks", company: "Databricks", website: "https://www.databricks.com", note: "Technology" },
  { provider: "greenhouse", token: "gitlab", company: "GitLab", website: "https://about.gitlab.com", note: "Technology" },
  { provider: "greenhouse", token: "cloudflare", company: "Cloudflare", website: "https://www.cloudflare.com", note: "Technology" },
  { provider: "greenhouse", token: "anthropic", company: "Anthropic", website: "https://www.anthropic.com", note: "Technology" },
  { provider: "greenhouse", token: "figma", company: "Figma", website: "https://www.figma.com", note: "Technology" },
  { provider: "greenhouse", token: "twilio", company: "Twilio", website: "https://www.twilio.com", note: "Technology" },
  { provider: "greenhouse", token: "okta", company: "Okta", website: "https://www.okta.com", note: "Technology" },
  { provider: "greenhouse", token: "datadog", company: "Datadog", website: "https://www.datadoghq.com", note: "Technology" },
  { provider: "greenhouse", token: "mongodb", company: "MongoDB", website: "https://www.mongodb.com", note: "Technology" },
  { provider: "lever", token: "palantir", company: "Palantir", website: "https://www.palantir.com", note: "Technology" },
  { provider: "lever", token: "spotify", company: "Spotify", website: "https://www.spotify.com", note: "Technology" },
  { provider: "ashby", token: "openai", company: "OpenAI", website: "https://openai.com", note: "Technology" },
  { provider: "ashby", token: "notion", company: "Notion", website: "https://www.notion.so", note: "Technology" },
  { provider: "ashby", token: "ramp", company: "Ramp", website: "https://ramp.com", note: "Technology" },
  { provider: "ashby", token: "linear", company: "Linear", website: "https://linear.app", note: "Technology" },
  { provider: "smartrecruiters", token: "BoschGroup", company: "Bosch Group", website: "https://www.bosch.com", note: "Engineering" },
  { provider: "smartrecruiters", token: "Ubisoft2", company: "Ubisoft", website: "https://www.ubisoft.com", note: "Technology" },
];
