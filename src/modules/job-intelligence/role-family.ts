/**
 * Role-family classification from the job title (and, if needed, the description).
 * Used to judge career direction and to stop unrelated professions ranking as good fits.
 */
export type RoleFamily =
  | "consulting" | "transformation" | "strategy" | "business_analysis" | "project_pmo" | "operations" | "bd_sales"
  | "marketing" | "hr_people" | "sustainability" | "data_analytics" | "finance"
  | "software_engineering" | "data_science_ml" | "engineering_technical" | "healthcare" | "legal" | "design" | "other";

export const ROLE_FAMILY_LABEL: Record<RoleFamily, string> = {
  consulting: "Consulting", transformation: "Business transformation", strategy: "Strategy", business_analysis: "Business analysis",
  project_pmo: "Project / programme management", operations: "Business operations", bd_sales: "Business development & sales",
  marketing: "Marketing", hr_people: "HR & people", sustainability: "Sustainability & ESG", data_analytics: "Data & analytics",
  finance: "Finance", software_engineering: "Software engineering", data_science_ml: "Data science / machine learning",
  engineering_technical: "Engineering (technical)", healthcare: "Healthcare", legal: "Legal", design: "Design", other: "Other",
};

/** Families outside business careers — never treated as a fit for this candidate profile's direction. */
export const UNRELATED_FAMILIES: RoleFamily[] = ["software_engineering", "data_science_ml", "healthcare", "legal", "design"];

const RULES: [RoleFamily, RegExp][] = [
  ["healthcare", /\b(nurse|nursing|physician|doctor|clinical|pharmacist|therapist|dentist|medical officer|caregiver)\b/i],
  ["legal", /\b(lawyer|solicitor|attorney|paralegal|legal counsel|counsel)\b/i],
  ["data_science_ml", /\b(machine learning|ml engineer|data scientist|ai engineer|research scientist|deep learning)\b/i],
  ["software_engineering", /\b(software|frontend|front-end|backend|back-end|full[- ]?stack|devops|sre|site reliability|mobile engineer|ios|android) (engineer|developer)\b|\b(software engineer|developer|programmer)\b|\bstaff engineer\b/i],
  ["design", /\b(ux|ui|product|graphic|visual) designer\b|\bdesigner\b/i],
  ["sustainability", /\b(sustainab\w*|esg|climate|carbon|decarboni[sz]\w*|environmental)\b/i],
  ["transformation", /\b(transformation|change management|change manager|change analyst)\b/i],
  ["consulting", /\b(consultant|consulting|advisory|associate consultant)\b/i],
  ["strategy", /\b(strategy|strategic|corporate development)\b/i],
  ["project_pmo", /\b(project|programme|program|pmo|portfolio)\s*(manager|coordinator|analyst|officer|lead|management)?\b/i],
  ["business_analysis", /\b(business analyst|business systems analyst|process analyst|requirements analyst|functional analyst)\b/i],
  ["hr_people", /\b(hr|human resources|people (and|&) culture|talent acquisition|recruit\w*|people analytics|workforce|learning (and|&) development)\b/i],
  ["data_analytics", /\b(data analyst|bi analyst|business intelligence|analytics|insights analyst|reporting analyst)\b/i],
  ["bd_sales", /\b(business development|sales|account (manager|executive)|partnerships?|pre-?sales|key account|commercial)\b/i],
  ["marketing", /\b(marketing|brand|growth|content|communications|seo|campaign)\b/i],
  ["operations", /\b(operations|management trainee|business operations|general management|graduate programme|trainee)\b/i],
  ["finance", /\b(finance|financial analyst|accountant|accounting|audit|fp&a|treasury|tax)\b/i],
  ["engineering_technical", /\b(electrical|mechanical|civil|chemical|electronics|hardware|field|process|automation|controls) engineer\b/i],
];

export function roleFamily(title: string, description = ""): RoleFamily {
  for (const [f, re] of RULES) if (re.test(title)) return f;
  // Generic titles ("Analyst", "Associate"): fall back to the opening of the description.
  if (/^(senior |junior |lead )?(analyst|associate|specialist|executive|officer)\b/i.test(title.trim())) {
    const head = description.slice(0, 600);
    for (const [f, re] of RULES) if (!UNRELATED_FAMILIES.includes(f) && re.test(head)) return f;
  }
  if (/\banalyst\b/i.test(title)) return "business_analysis";
  return "other";
}

/** Which families each preference category targets. */
export const CATEGORY_FAMILIES: Record<string, RoleFamily[]> = {
  consulting: ["consulting", "transformation", "strategy"],
  "business-management": ["operations", "strategy", "bd_sales"],
  "project-management": ["project_pmo"],
  "business-analysis": ["business_analysis", "data_analytics"],
  "sales-bd": ["bd_sales"],
  marketing: ["marketing"],
  hr: ["hr_people"],
  sustainability: ["sustainability"],
  "tech-business": ["consulting", "business_analysis", "bd_sales", "project_pmo"],
};

export function targetFamilies(categories: string[]): Set<RoleFamily> {
  return new Set(categories.flatMap((c) => CATEGORY_FAMILIES[c] ?? []));
}
