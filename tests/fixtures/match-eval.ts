/**
 * Matching evaluation set. Each vacancy was assessed by hand for a candidate like the
 * owner: MBA (completed) + Bachelor of Electrical & Electronics Engineering, under two years of
 * professional experience, skills in analysis, Excel, Power BI, marketing, client relations,
 * business development and project coordination, based in India.
 *
 * tier: 1 = realistic strong fit · 2 = worth considering · 3 = stretch (too senior / key gaps) · 4 = poor fit
 * accept: the match classes considered correct for that vacancy.
 * Employers are fictional; the texts are written to resemble real listings.
 */
import type { CandidateProfileData, MatchClass } from "@/types/domain";
import { emptyProfile } from "@/modules/candidate/defaults";

export interface EvalVacancy {
  id: string;
  title: string;
  country: string | null;
  isRemote?: boolean;
  tier: 1 | 2 | 3 | 4;
  accept: MatchClass[];
  description: string;
  note: string;
}

const GOOD: MatchClass[] = ["Excellent Match", "Strong Match"];
const MID: MatchClass[] = ["Strong Match", "Potential Match"];
const STRETCH: MatchClass[] = ["Stretch Opportunity", "Potential Match"];
const POOR: MatchClass[] = ["Poor Match", "Stretch Opportunity"];

export const EVAL_VACANCIES: EvalVacancy[] = [
  { id: "ba-grad", title: "Graduate Business Analyst", country: "IN", tier: 1, accept: GOOD, note: "Entry BA, skills match, MBA a plus",
    description: "About the role\nJoin our graduate programme as a Business Analyst.\nResponsibilities\n• Gather requirements from stakeholders and document processes\n• Build reports and dashboards in Power BI and Microsoft Excel\n• Support project coordination and client presentations\nRequirements\n• 0-2 years of experience\n• Bachelor's degree in business, engineering or related field; MBA a plus\n• Strong Excel and stakeholder management skills\nWhat we offer\n• Structured training and mentorship" },
  { id: "assoc-transformation", title: "Associate Consultant – Business Transformation", country: "AE", tier: 1, accept: GOOD, note: "Entry consulting, transformation, MBA welcome",
    description: "The role\nSupport business transformation programmes for clients across the Middle East.\nResponsibilities\n• Analyse client operations and identify process improvement opportunities\n• Prepare presentations and recommendations for senior stakeholders\n• Track project progress and benefits\nRequirements\n• Recent graduate or MBA with up to 2 years of experience\n• Excellent Microsoft Excel and PowerPoint skills\n• Strong analytical and communication skills\nWhat we offer\n• Career progression and mentorship\nVisa sponsorship is available for the right candidate." },
  { id: "strategy-analyst", title: "Strategy Analyst (Early Careers)", country: "SG", tier: 1, accept: GOOD, note: "Early-careers strategy",
    description: "What you'll do\n• Conduct market research and competitor analysis\n• Build business cases and financial analysis in Excel\n• Present insights to the strategy team\nRequirements\n• 1+ years of experience in strategy, consulting or business analysis\n• Bachelor's degree; MBA preferred\n• Advanced Microsoft Excel\nEarly careers programme with rotations." },
  { id: "mgmt-trainee", title: "Management Trainee – Business Operations", country: "IN", tier: 1, accept: GOOD, note: "Trainee programme",
    description: "Management Trainee Programme\nRotate across operations, strategy and commercial teams.\nResponsibilities\n• Analyse operational performance using data and Excel\n• Coordinate cross-functional projects\nRequirements\n• MBA graduates from 2025-2026\n• 0-1 years of experience\n• Strong communication and problem solving\nWhat we offer: structured training, leadership development programme." },
  { id: "bd-associate", title: "Business Development Associate", country: "GB", tier: 1, accept: GOOD, note: "Entry BD, CRM, client relations",
    description: "Responsibilities\n• Identify and qualify new business opportunities\n• Maintain client relationships and CRM records\n• Support marketing campaigns and proposals\nRequirements\n• 1 year of experience in business development, sales or marketing\n• Familiarity with CRM tools such as HubSpot or Salesforce\n• Excellent client relationship management skills" },
  { id: "esg-analyst", title: "Sustainability Analyst", country: "NL", tier: 1, accept: GOOD, note: "Sustainability + analysis",
    description: "About the role\nSupport our ESG reporting and sustainability strategy.\nResponsibilities\n• Collect and analyse sustainability data in Excel and Power BI\n• Prepare ESG reporting disclosures\nRequirements\n• 0-2 years of experience\n• Degree in business, engineering or environmental studies\n• Interest in sustainability and ESG\nNice to have\n• GHG accounting knowledge" },
  { id: "project-coord", title: "Junior Project Coordinator", country: "IN", tier: 1, accept: GOOD, note: "Entry coordination",
    description: "Responsibilities\n• Coordinate project schedules, meetings and documentation\n• Prepare status reports for stakeholders\nRequirements\n• 0-1 years of experience\n• Microsoft Excel and project management fundamentals\n• Bachelor's degree" },
  { id: "pmo-analyst", title: "PMO Analyst", country: "DE", tier: 2, accept: MID, note: "Some gaps (Jira, Agile), 2 yrs",
    description: "Responsibilities\n• Maintain programme plans, RAID logs and reporting\n• Support portfolio governance\nRequirements\n• 2+ years of experience in a PMO or project role\n• Jira, MS Project and Agile methods\n• Excellent Excel and Power BI reporting" },
  { id: "tech-consultant", title: "Consultant – Technology Consulting", country: "GB", tier: 2, accept: [...MID, "Stretch Opportunity"], note: "Mid-level consulting, SQL gap",
    description: "Responsibilities\n• Deliver technology consulting engagements\n• Map business processes and gather requirements\nRequirements\n• 2-4 years of experience in consulting or business analysis\n• SQL and process mapping\n• Stakeholder management" },
  { id: "marketing-analyst", title: "Marketing Analyst", country: "AU", tier: 2, accept: MID, note: "Marketing fits, SQL/GA gaps",
    description: "Responsibilities\n• Analyse campaign performance and digital marketing data\n• Build dashboards for the marketing team\nRequirements\n• 1-3 years of experience in marketing analytics\n• Google Analytics, SQL and Excel\n• Strong communication" },
  { id: "data-analyst", title: "Data Analyst", country: "CA", tier: 2, accept: [...MID, "Stretch Opportunity"], note: "Analysis fits; SQL, Python, Tableau required",
    description: "Requirements\n• 1-2 years of experience as a data analyst\n• SQL, Python and Tableau\n• Microsoft Excel\nResponsibilities\n• Analyse business data and build dashboards" },
  { id: "hr-analyst", title: "HR Analyst – People Analytics", country: "IE", tier: 2, accept: MID, note: "People-oriented analysis",
    description: "Responsibilities\n• Analyse workforce data and prepare HR reports\n• Support talent acquisition and workforce planning\nRequirements\n• 1-2 years of experience\n• Advanced Excel and Power BI\n• Stakeholder management" },
  { id: "presales-energy", title: "Pre-Sales Consultant – Energy Solutions", country: "AE", tier: 2, accept: MID, note: "Engineering background transferable",
    description: "Responsibilities\n• Support sales of energy management and electrical solutions\n• Prepare technical proposals and client presentations\nRequirements\n• Bachelor's degree in electrical engineering\n• 2 years of experience in pre-sales, business development or technical sales\n• Strong client relationship skills" },
  { id: "senior-consultant", title: "Senior Consultant – Strategy", country: "US", tier: 3, accept: STRETCH, note: "Too senior",
    description: "Requirements\n• 4-6 years of experience in management consulting\n• MBA preferred\n• Lead workstreams and client workshops\nResponsibilities\n• Lead analysis teams and develop strategy recommendations" },
  { id: "transformation-mgr", title: "Transformation Manager", country: "GB", tier: 3, accept: POOR.concat("Potential Match"), note: "6+ years, manages team",
    description: "Responsibilities\n• Lead enterprise transformation programmes\n• Manage a team of 6 consultants and analysts\nRequirements\n• 6+ years of experience in transformation or change management\n• Stakeholder management at executive level" },
  { id: "senior-ba", title: "Senior Business Analyst", country: "AU", tier: 3, accept: STRETCH, note: "5+ years",
    description: "Requirements\n• 5+ years of experience as a business analyst\n• SQL and Agile delivery\n• Stakeholder management\nResponsibilities\n• Lead requirements for complex programmes" },
  { id: "post-mba-associate", title: "Post-MBA Associate", country: "US", tier: 3, accept: STRETCH, note: "Needs 3+ years pre-MBA",
    description: "Requirements\n• MBA from a leading business school\n• At least 3 years of professional experience prior to your MBA\n• Outstanding problem solving\nResponsibilities\n• Lead client workstreams in strategy engagements" },
  { id: "programme-mgr", title: "Programme Manager", country: "SG", tier: 3, accept: POOR, note: "8+ years",
    description: "Requirements\n• 8+ years of experience managing programmes\n• PMP or Prince2\n• Budget ownership and people management\nResponsibilities\n• Manage a team of project managers across the region" },
  { id: "swe", title: "Senior Software Engineer", country: "US", tier: 4, accept: POOR, note: "Different field",
    description: "Requirements\n• 5+ years of software engineering experience\n• Python, AWS, Kubernetes and distributed systems\nResponsibilities\n• Design and build backend services" },
  { id: "dir-strategy", title: "Director of Corporate Strategy", country: "GB", tier: 4, accept: POOR, note: "12+ years",
    description: "Requirements\n• 12+ years of experience in corporate strategy or consulting\n• Lead a team of strategy managers\n• Board-level communication" },
  { id: "ml-engineer", title: "Staff Machine Learning Engineer", country: "US", tier: 4, accept: POOR, note: "Different field",
    description: "Requirements\n• 8+ years building machine learning systems\n• Python, PyTorch and large-scale data pipelines" },
  { id: "nurse", title: "Registered Nurse", country: "AU", tier: 4, accept: POOR, note: "Unrelated",
    description: "Requirements\n• Registration with the nursing board\n• 2+ years of clinical experience in a hospital\nResponsibilities\n• Provide patient care" },
  { id: "head-sales", title: "Head of Sales EMEA", country: "DE", tier: 4, accept: POOR, note: "10+ years, leads region",
    description: "Requirements\n• 10+ years of enterprise sales experience\n• Manage a team of regional sales directors\n• Proven quota attainment" },
  { id: "bi-intern", title: "Business Intelligence Intern", country: "IN", tier: 1, accept: GOOD, note: "Internship, Power BI",
    description: "Internship\nResponsibilities\n• Build Power BI dashboards and Excel reports\nRequirements\n• Currently studying or recent graduate\n• Power BI and Microsoft Excel" },
];

/** A candidate modelled on the owner's profile (real skills as extracted, fragments included). */
export function evalCandidate(): CandidateProfileData {
  const p = emptyProfile();
  const s = (name: string) => ({ id: name, source: "user_confirmed" as const, name, category: "business" as const });
  p.education = [
    { id: "mba", source: "user_confirmed", degree: "Master of Business Administration (MBA)", institution: "University", location: "", startDate: "2024", endDate: "2026", status: "completed" },
    { id: "be", source: "user_confirmed", degree: "Bachelor of Engineering (Electrical and Electronics)", institution: "Engineering College", location: "", startDate: "2020", endDate: "2024", status: "completed" },
  ];
  p.experience = [
    { id: "r1", source: "user_confirmed", title: "Freelance Data Analyst", company: "Self-employed", location: "", startDate: "2025", endDate: "2026", isCurrent: false,
      responsibilities: ["Built Power BI dashboards and Excel models for small retail clients", "Scoped problems with clients and explained findings in plain business terms"], achievements: [] },
    { id: "r2", source: "user_confirmed", title: "Client Services Associate", company: "Retail company", location: "", startDate: "2023", endDate: "2025", isCurrent: false,
      responsibilities: ["Managed day-to-day communication with clients and coordinated with internal teams", "Planned social and digital marketing content"], achievements: [] },
    { id: "r3", source: "user_confirmed", title: "Content Strategist", company: "Startup", location: "", startDate: "2022", endDate: "2023", isCurrent: false,
      responsibilities: ["Wrote web content and supported business development research"], achievements: [] },
  ];
  p.skills = [
    "Data & Analytics Microsoft Power BI", "Microsoft Excel (advanced", "Tools & Methods Python (basic scripting", "project management fundamentals",
    "CRM basics", "Stakeholder management", "client relationship building", "analytical problem solving", "Business analysis", "Business development",
    "Marketing", "Client relationship management", "Data analysis", "Sustainability", "Strategic thinking", "documentation and status reporting",
  ].map(s);
  p.experienceYearsConfirmed = 1;
  return p;
}
