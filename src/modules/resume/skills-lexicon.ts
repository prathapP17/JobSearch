import type { SkillCategory } from "@/types/domain";

/**
 * Known skills used to (a) categorise skills listed in a resume and (b) spot skills
 * mentioned in the body text. Matching is word-boundary based; ambiguous short
 * tokens (e.g. "R") are only accepted from an explicit skills section.
 */
interface LexiconEntry {
  name: string;
  category: SkillCategory;
  patterns: RegExp[];
}

const w = (s: string) => new RegExp(`(?<![A-Za-z])${s}(?![A-Za-z])`, "i");

const software: [string, string[]][] = [
  ["Microsoft Excel", ["ms excel", "microsoft excel", "excel"]],
  ["Power BI", ["power ?bi"]],
  ["Tableau", ["tableau"]],
  ["Microsoft PowerPoint", ["powerpoint", "ms powerpoint"]],
  ["Microsoft Word", ["ms word", "microsoft word"]],
  ["Microsoft Project", ["ms project", "microsoft project"]],
  ["Microsoft Office", ["ms office", "microsoft office", "office 365", "microsoft 365"]],
  ["SQL", ["sql", "mysql", "postgresql"]],
  ["Python", ["python"]],
  ["SAP", ["sap"]],
  ["Salesforce", ["salesforce"]],
  ["HubSpot", ["hubspot"]],
  ["Zoho CRM", ["zoho"]],
  ["Jira", ["jira"]],
  ["Asana", ["asana"]],
  ["Trello", ["trello"]],
  ["Google Analytics", ["google analytics"]],
  ["Google Workspace", ["google workspace", "g suite", "google sheets"]],
  ["Canva", ["canva"]],
  ["Figma", ["figma"]],
  ["AutoCAD", ["autocad"]],
  ["MATLAB", ["matlab"]],
  ["SPSS", ["spss"]],
  ["Visio", ["visio"]],
  ["Notion", ["notion"]],
  ["WordPress", ["wordpress"]],
];

const business: [string, string[]][] = [
  ["Project management", ["project management", "managing projects"]],
  ["Project coordination", ["project coordination", "coordinated projects?"]],
  ["Stakeholder management", ["stakeholder management", "stakeholder engagement"]],
  ["Business analysis", ["business analysis"]],
  ["Strategic planning", ["strategic planning", "strategy development"]],
  ["Strategic thinking", ["strategic thinking"]],
  ["Market research", ["market research", "market analysis"]],
  ["Business development", ["business development"]],
  ["Client relationship management", ["client relationship management", "client relations", "client relationships?", "customer relationship management"]],
  ["Data analysis", ["data analysis", "data analytics", "analysing data", "analyzing data"]],
  ["Financial analysis", ["financial analysis"]],
  ["Financial modelling", ["financial model(l)?ing"]],
  ["Process improvement", ["process improvement", "process optimi[sz]ation"]],
  ["Change management", ["change management"]],
  ["Negotiation", ["negotiation"]],
  ["Sales", ["sales"]],
  ["Digital marketing", ["digital marketing"]],
  ["Social media marketing", ["social media marketing", "social media"]],
  ["Content development", ["content development", "content creation", "content writing"]],
  ["SEO", ["seo", "search engine optimi[sz]ation"]],
  ["Marketing", ["marketing"]],
  ["Sustainability", ["sustainability"]],
  ["ESG", ["esg"]],
  ["Agile", ["agile"]],
  ["Scrum", ["scrum"]],
  ["Lean", ["lean six sigma", "lean management"]],
  ["Six Sigma", ["six sigma"]],
  ["Supply chain management", ["supply chain"]],
  ["Operations management", ["operations management"]],
  ["Risk management", ["risk management"]],
  ["Budgeting", ["budgeting"]],
  ["Forecasting", ["forecasting"]],
  ["Business transformation", ["business transformation"]],
  ["Digital transformation", ["digital transformation"]],
  ["Consulting", ["consulting"]],
  ["Presentation skills", ["presentation skills", "presentations"]],
  ["Communication", ["communication skills", "communication"]],
  ["Leadership", ["leadership"]],
  ["Team management", ["team management", "managed a team"]],
  ["Problem solving", ["problem[- ]solving"]],
  ["Research", ["research"]],
  ["Event management", ["event management"]],
  ["Customer service", ["customer service"]],
];

export const SKILL_LEXICON: LexiconEntry[] = [
  ...software.map(([name, ps]) => ({ name, category: "software" as const, patterns: ps.map(w) })),
  ...business.map(([name, ps]) => ({ name, category: "business" as const, patterns: ps.map(w) })),
];

const TECHNICAL = /\b(python|java|javascript|sql|r|c\+\+|html|css|machine learning|statistics|electrical|electronics|circuit|plc|scada|matlab|autocad|engineering)\b/i;

export function categoriseSkill(name: string): SkillCategory {
  const hit = SKILL_LEXICON.find((e) => e.name.toLowerCase() === name.toLowerCase() || e.patterns.some((p) => p.test(name)));
  if (hit) return hit.category;
  if (TECHNICAL.test(name)) return "technical";
  return "business";
}
