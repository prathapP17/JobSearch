/**
 * Related skills that transfer partially. A candidate who has one member of a family gets
 * partial credit for another — always labelled "transferable", never as a skill they have.
 */
export const SKILL_FAMILIES: string[][] = [
  ["power bi", "tableau", "looker", "data visualisation"],
  ["jira", "asana", "trello", "microsoft project", "project management"],
  ["salesforce", "hubspot", "zoho crm", "crm", "client relationship management"],
  ["agile", "scrum"],
  ["esg", "esg reporting", "sustainability", "ghg accounting", "carbon markets"],
  ["digital marketing", "marketing", "social media marketing", "seo", "content development", "google analytics"],
  ["microsoft excel", "google workspace", "financial modelling"],
  ["business analysis", "requirements gathering", "process mapping", "process improvement"],
  ["stakeholder management", "client relationship management", "communication"],
  ["market research", "strategic planning", "business case development"],
];

export const TRANSFER_CREDIT = 0.4;

/** The skill(s) the candidate has that transfer to `wanted`, or null. */
export function transferableFrom(wanted: string, has: (key: string) => boolean): string | null {
  for (const fam of SKILL_FAMILIES) {
    if (!fam.includes(wanted)) continue;
    const from = fam.find((k) => k !== wanted && has(k));
    if (from) return from;
  }
  return null;
}
