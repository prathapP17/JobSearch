/**
 * Free learning resources (spec §15.1). Every URL was checked live on 2026-12-04.
 * "Free" means free to learn; some providers charge for exams or certificates — noted where known.
 * Nothing here is mandatory, and no paid certification is recommended as required.
 */
export interface Resource { title: string; url: string; note: string }

const R = {
  msLearnPowerBi: { title: "Microsoft Learn — Power BI training paths", url: "https://learn.microsoft.com/en-us/training/powerplatform/power-bi", note: "Free learning paths. The PL-300 exam is paid and optional." },
  msLearnExcel: { title: "Microsoft Learn — Excel modules", url: "https://learn.microsoft.com/en-us/training/browse/?products=excel", note: "Free." },
  msExcelSupport: { title: "Microsoft Excel help & training", url: "https://support.microsoft.com/en-us/excel", note: "Free video tutorials." },
  msLearn: { title: "Microsoft Learn", url: "https://learn.microsoft.com/en-us/training/", note: "Free modules across Microsoft tools." },
  kaggleSql: { title: "Kaggle Learn — Intro to SQL", url: "https://www.kaggle.com/learn/intro-to-sql", note: "Free, hands-on, free certificate of completion." },
  khanSql: { title: "Khan Academy — Intro to SQL", url: "https://www.khanacademy.org/computing/computer-programming/sql", note: "Free." },
  kaggleLearn: { title: "Kaggle Learn (Python, Pandas, data visualisation)", url: "https://www.kaggle.com/learn", note: "Free, hands-on." },
  kagglePandas: { title: "Kaggle Learn — Pandas", url: "https://www.kaggle.com/learn/pandas", note: "Free." },
  kaggleViz: { title: "Kaggle Learn — Data visualisation", url: "https://www.kaggle.com/learn/data-visualization", note: "Free." },
  freeCodeCamp: { title: "freeCodeCamp", url: "https://www.freecodecamp.org/learn", note: "Free courses including data analysis with Python." },
  googleSkillshop: { title: "Google Skillshop (Google Analytics, Google Ads)", url: "https://skillshop.withgoogle.com/", note: "Free training and free certifications." },
  hubspot: { title: "HubSpot Academy (marketing, sales, CRM)", url: "https://academy.hubspot.com/courses", note: "Free courses and free certifications." },
  trailhead: { title: "Salesforce Trailhead", url: "https://trailhead.salesforce.com/", note: "Free learning; formal Salesforce certifications are paid." },
  uncc: { title: "UN CC:Learn — climate change courses", url: "https://www.uncclearn.org/", note: "Free self-paced courses with certificates." },
  ghg: { title: "GHG Protocol — standards", url: "https://ghgprotocol.org/standards", note: "The standards are free to read; their e-learning is separate." },
  skillsBuild: { title: "IBM SkillsBuild", url: "https://skillsbuild.org/", note: "Free courses (data, project management, AI)." },
  scrum: { title: "Scrum.org open assessments", url: "https://www.scrum.org/open-assessments", note: "Free practice assessments; the PSM certificate is paid and optional." },
  atlassian: { title: "Atlassian University (Jira, Confluence)", url: "https://university.atlassian.com/", note: "Free courses available." },
  tableau: { title: "Tableau Public", url: "https://public.tableau.com/", note: "Free software for building a public portfolio." },
  coursera: { title: "Coursera", url: "https://www.coursera.org/", note: "Many courses can be audited free; certificates are paid." },
  edx: { title: "edX", url: "https://www.edx.org/", note: "Many courses can be audited free; certificates are paid." },
  mitOcw: { title: "MIT OpenCourseWare", url: "https://ocw.mit.edu/", note: "Free course materials (e.g. strategy, operations, data)." },
  kaggleData: { title: "Kaggle datasets", url: "https://www.kaggle.com/datasets", note: "Free public datasets for portfolio projects." },
  owid: { title: "Our World in Data", url: "https://ourworldindata.org/", note: "Free, well-documented global data (energy, emissions, economics)." },
} satisfies Record<string, Resource>;

export interface SkillGuidance { resources: Resource[]; project: string }

/** Keyed by canonical skill name (lower case). */
const GUIDE: Record<string, SkillGuidance> = {
  "power bi": { resources: [R.msLearnPowerBi], project: "Build a Power BI dashboard from an Our World in Data dataset (e.g. energy mix by country) and share screenshots plus your data-model notes." },
  "microsoft excel": { resources: [R.msLearnExcel, R.msExcelSupport], project: "Model a simple business case in Excel (pivot tables, lookups, scenarios) from a Kaggle dataset and document your assumptions." },
  "sql": { resources: [R.kaggleSql, R.khanSql], project: "Answer five business questions with SQL on a public Kaggle dataset and publish the queries with short explanations." },
  "python": { resources: [R.kaggleLearn, R.freeCodeCamp], project: "Clean and analyse a public dataset with Pandas and summarise three findings for a non-technical reader." },
  "tableau": { resources: [R.tableau], project: "Publish one Tableau Public dashboard telling a clear business story." },
  "data analysis": { resources: [R.kagglePandas, R.kaggleViz], project: "Take one public dataset from question to recommendation: analysis, one chart, three-line executive summary." },
  "google analytics": { resources: [R.googleSkillshop], project: "Complete the free Google Analytics certification and describe how you would measure a campaign." },
  "digital marketing": { resources: [R.googleSkillshop, R.hubspot], project: "Write a one-page digital campaign plan with channels, budget split and KPIs for a real company you admire." },
  "marketing": { resources: [R.hubspot], project: "Analyse a competitor's positioning and write a one-page go-to-market recommendation." },
  "seo": { resources: [R.hubspot, R.googleSkillshop], project: "Audit a small website's SEO and list five prioritised fixes." },
  "salesforce": { resources: [R.trailhead], project: "Complete a Trailhead trail on Sales Cloud basics and describe a pipeline you would set up." },
  "hubspot": { resources: [R.hubspot], project: "Complete a free HubSpot Academy certification relevant to CRM or inbound sales." },
  "client relationship management": { resources: [R.hubspot, R.trailhead], project: "Document how you managed a client relationship end to end, as a short case study." },
  "business development": { resources: [R.hubspot], project: "Build a target-account list and outreach plan for one industry, with your rationale." },
  "project management": { resources: [R.skillsBuild, R.coursera], project: "Write a project charter, plan and risk log for a real or realistic project; show it in your portfolio." },
  "agile": { resources: [R.scrum, R.atlassian], project: "Run a small personal project in two-week sprints in Jira's free tier and write up what you learned." },
  "scrum": { resources: [R.scrum], project: "Take the free Scrum open assessment until you pass consistently." },
  "jira": { resources: [R.atlassian], project: "Set up a Jira board for a sample project with epics, stories and a sprint." },
  "stakeholder management": { resources: [R.coursera, R.edx], project: "Write a stakeholder map and communication plan for a change initiative you know well." },
  "business analysis": { resources: [R.skillsBuild, R.coursera], project: "Document requirements, a current/future process map and acceptance criteria for a real process." },
  "process improvement": { resources: [R.mitOcw, R.coursera], project: "Map a process you know, identify waste, and propose a measurable improvement." },
  "change management": { resources: [R.coursera, R.edx], project: "Write a change-impact assessment for a technology rollout case." },
  "strategic planning": { resources: [R.mitOcw], project: "Write a two-page strategy memo for a listed company: situation, options, recommendation." },
  "financial modelling": { resources: [R.mitOcw, R.coursera], project: "Build a three-statement or unit-economics model for a public company from its annual report." },
  "financial analysis": { resources: [R.mitOcw], project: "Analyse one company's annual report: margins, cash flow and three risks." },
  "market research": { resources: [R.coursera], project: "Size a market (top-down and bottom-up) and explain your assumptions." },
  "sustainability": { resources: [R.uncc, R.owid], project: "Write a short sustainability benchmark of two companies in the same sector using their public reports." },
  "esg": { resources: [R.uncc, R.ghg], project: "Summarise one company's ESG disclosures against a framework (e.g. GHG Protocol scopes)." },
  "esg reporting": { resources: [R.ghg, R.uncc], project: "Draft a mock emissions inventory (scopes 1–3) for a small business using public emission factors." },
  "ghg accounting": { resources: [R.ghg, R.uncc], project: "Calculate a simple scope 1 and 2 footprint for a fictional office and explain the method." },
  "carbon markets": { resources: [R.uncc], project: "Write a one-page explainer comparing compliance and voluntary carbon markets." },
  "digital transformation": { resources: [R.mitOcw, R.edx], project: "Analyse one company's digital transformation from public sources: goals, approach, results." },
  "consulting": { resources: [R.mitOcw], project: "Solve three practice cases out loud (market entry, profitability, operations) and write up one." },
  "forecasting": { resources: [R.kaggleLearn], project: "Forecast a simple public time series and explain the uncertainty." },
  "lean": { resources: [R.mitOcw], project: "Apply a value-stream map to a service process you know." },
  "six sigma": { resources: [R.mitOcw], project: "Run a small DMAIC exercise on a personal or workplace process." },
};

export function guidanceFor(skillKey: string): SkillGuidance {
  return GUIDE[skillKey] ?? {
    resources: [R.coursera, R.edx, R.msLearn].slice(0, 2),
    project: "Find one free course that covers this skill and complete a small project that demonstrates it.",
  };
}

export const ALL_RESOURCES = R;
