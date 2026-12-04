/** Company type (spec §8) inferred from stated facts, with the basis recorded. */

export const COMPANY_TYPES = [
  "Consulting firm", "Multinational corporation", "Technology firm", "Engineering firm", "Financial institution",
  "Conglomerate", "Holding company", "Startup", "Sustainability-focused business", "Government organisation", "Other relevant employer",
] as const;
export type CompanyType = (typeof COMPANY_TYPES)[number];

export function inferCompanyType(i: {
  name: string; industry: string | null; description: string | null; wikidataTypes: string[]; wikidataIndustries: string[];
  employees: number | null; foundedYear: number | null; countries: number;
}): { type: CompanyType; basis: string } | null {
  const text = [i.industry, i.description, ...i.wikidataTypes, ...i.wikidataIndustries].filter(Boolean).join(" ").toLowerCase();
  const rules: [CompanyType, RegExp, string][] = [
    ["Government organisation", /\b(government agency|public body|ministry|state-owned|government organization)\b/, "a government classification"],
    ["Consulting firm", /\b(consult\w*|advisory|professional services)\b/, "its consulting / advisory industry"],
    ["Sustainability-focused business", /\b(sustainab\w*|climate|carbon|renewable|clean energy|decarboni[sz]ation|esg)\b/, "its sustainability focus"],
    ["Financial institution", /\b(bank\w*|financial services|insurance|asset management|investment|fintech|payments?)\b/, "its financial-services industry"],
    ["Conglomerate", /\bconglomerate\b/, "a conglomerate classification"],
    ["Holding company", /\bholding company\b/, "a holding-company classification"],
    ["Engineering firm", /\b(engineering|automotive|industrial|manufactur\w*|electrical)\b/, "its engineering / industrial industry"],
    ["Technology firm", /\b(software|technology|information technology|saas|cloud|internet|platform)\b/, "its technology industry"],
  ];
  for (const [type, re, basis] of rules) {
    if (!re.test(text)) continue;
    if (type === "Technology firm" && i.foundedYear && i.foundedYear >= new Date().getFullYear() - 10 && (i.employees ?? 0) < 500) {
      return { type: "Startup", basis: `founding year ${i.foundedYear}${i.employees ? ` and ~${i.employees} employees` : ""}` };
    }
    if ((i.employees ?? 0) >= 10_000 && i.countries >= 3 && type === "Technology firm") return { type: "Multinational corporation", basis: `~${i.employees!.toLocaleString("en-GB")} employees in ${i.countries}+ countries` };
    return { type, basis };
  }
  if ((i.employees ?? 0) >= 10_000 && i.countries >= 3) return { type: "Multinational corporation", basis: `~${i.employees!.toLocaleString("en-GB")} employees in ${i.countries}+ countries` };
  return null;
}
