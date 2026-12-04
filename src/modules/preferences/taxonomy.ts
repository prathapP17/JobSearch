/** Job-preference vocabularies (spec §4). Ids are stable; labels are display text. */

export interface CareerCategory {
  id: string;
  label: string;
  titles: string[];
}

export const CAREER_CATEGORIES: CareerCategory[] = [
  {
    id: "consulting",
    label: "Consulting and strategy",
    titles: [
      "Management Consultant", "Strategy Consultant", "Business Consultant", "Business Transformation",
      "Corporate Strategy", "Technology Consultant", "Digital Transformation", "Operations Consultant",
      "Sustainability Consultant", "Risk and Advisory", "Change Management", "Organisational Transformation",
    ],
  },
  {
    id: "business-management",
    label: "Business and management",
    titles: [
      "Business Management", "General Management", "Business Development", "International Business",
      "Corporate Development", "Commercial Management", "Business Operations", "Strategic Planning",
      "Process Improvement", "Partnerships", "Market Expansion",
    ],
  },
  {
    id: "project-management",
    label: "Project management",
    titles: [
      "Project Manager", "Project Coordinator", "Program Coordinator", "Program Manager", "PMO Analyst",
      "PMO Coordinator", "Implementation Coordinator", "Transformation Project Coordinator",
    ],
  },
  {
    id: "business-analysis",
    label: "Business analysis",
    titles: [
      "Business Analyst", "Business Intelligence Analyst", "Strategy Analyst", "Operations Analyst",
      "Commercial Analyst", "Management Analyst", "Process Analyst", "Data Analyst", "Business Systems Analyst",
    ],
  },
  {
    id: "sales-bd",
    label: "Sales and business development",
    titles: [
      "Business Development Associate", "Business Development Executive", "Business Development Manager",
      "International Sales", "Corporate Sales", "Account Manager", "Account Executive", "Key Account Manager",
      "Strategic Partnerships", "Sales Operations",
    ],
  },
  {
    id: "marketing",
    label: "Marketing",
    titles: [
      "Marketing Executive", "Marketing Analyst", "Marketing Manager", "Digital Marketing", "Product Marketing",
      "Brand Strategy", "Market Research", "Growth Marketing",
    ],
  },
  {
    id: "hr",
    label: "Human resources",
    titles: [
      "HR Analyst", "People and Culture", "Talent Acquisition", "HR Business Partner",
      "Organisational Development", "Workforce Planning",
    ],
  },
  {
    id: "sustainability",
    label: "Sustainability",
    titles: [
      "Sustainability Analyst", "ESG Analyst", "Sustainability Consultant", "Corporate Sustainability",
      "Sustainability Strategy", "ESG Reporting", "Sustainability Project Manager",
    ],
  },
  {
    id: "tech-business",
    label: "Technology and engineering-related business roles",
    titles: [
      "Technology Consultant", "IT Business Analyst", "Technology Project Coordinator",
      "Technical Business Development", "Pre-Sales Consultant", "Solutions Consultant",
      "Enterprise Solutions", "Digital Transformation Analyst",
    ],
  },
];

export const CAREER_LEVELS = [
  "Internship", "Graduate", "Graduate Trainee", "Entry-level", "Junior", "Associate", "Analyst",
  "Executive", "Specialist", "Management Trainee", "Graduate Development Programme",
  "Leadership Development Programme", "Mid-level", "Manager",
];

export const EMPLOYMENT_TYPES = [
  "Full-time", "Permanent", "Contract", "Part-time", "Internship", "Graduate programme",
  "Traineeship", "Temporary", "Freelance",
];

export const WORK_ARRANGEMENTS = [
  "On-site", "Hybrid", "Remote", "International remote", "Relocation-supported",
];

export const COMPENSATION_EXTRAS = [
  { id: "bonus", label: "Bonus" },
  { id: "commission", label: "Commission" },
  { id: "equity", label: "Equity" },
  { id: "relocation_allowance", label: "Relocation allowance" },
  { id: "benefits", label: "Additional benefits" },
];

export const INDUSTRIES = [
  "Consulting", "Technology", "Financial Services", "Energy & Utilities", "Engineering",
  "Manufacturing", "Healthcare", "Retail & Consumer", "Telecommunications", "Government & Public Sector",
  "Sustainability & Climate", "Education", "Logistics & Supply Chain", "Media & Marketing",
  "Real Estate & Construction", "Non-profit",
];

export const CURRENCIES = [
  "INR", "USD", "EUR", "GBP", "AUD", "NZD", "SGD", "AED", "SAR", "QAR", "JPY", "CAD", "CHF",
  "HKD", "MYR", "SEK", "NOK", "DKK",
];
