/**
 * Career paths (spec §15.2). The stages and "typical experience" ranges are general guidance —
 * common patterns that vary by employer and country — and are labelled as such in the UI.
 * The counts and medians next to each stage come from YOUR stored vacancies, with sample sizes.
 */
import type { JobWithReqs } from "./job-reqs";

export interface Stage { title: string; match: RegExp; typicalYears: [number, number | null]; build: string }
export interface Track { id: string; label: string; stages: Stage[] }

export const TRACKS: Track[] = [
  {
    id: "consulting", label: "Management consulting",
    stages: [
      { title: "Business Analyst / Associate Consultant", match: /\b(business analyst|associate consultant|consulting analyst|analyst,? consulting|junior consultant)\b/i, typicalYears: [0, 2], build: "Structured problem solving, Excel/PowerPoint, client communication; practise cases." },
      { title: "Consultant", match: /^(?!.*\b(senior|principal|lead|manager)\b).*\bconsultant\b/i, typicalYears: [2, 4], build: "Own workstreams, run client workshops, develop an industry or functional angle." },
      { title: "Senior Consultant", match: /\bsenior consultant\b/i, typicalYears: [3, 6], build: "Lead analysis teams, shape proposals, deepen sector expertise." },
      { title: "Manager / Engagement Manager", match: /\b(engagement manager|consulting manager|manager,? consulting|project leader)\b/i, typicalYears: [5, 9], build: "Run engagements end to end, manage client relationships and teams." },
      { title: "Principal / Senior Manager / Director", match: /\b(principal|senior manager|director|associate partner)\b/i, typicalYears: [8, null], build: "Sell work, build a practice, develop people." },
    ],
  },
  {
    id: "transformation", label: "Business transformation",
    stages: [
      { title: "Transformation / PMO Analyst", match: /\b(transformation analyst|pmo analyst|change analyst|transformation associate)\b/i, typicalYears: [0, 2], build: "Programme governance, reporting, stakeholder tracking, change basics." },
      { title: "Transformation / Change Consultant", match: /\b(transformation consultant|change consultant|change management (consultant|specialist))\b/i, typicalYears: [2, 5], build: "Lead change workstreams, process redesign, adoption plans." },
      { title: "Transformation Manager", match: /\b(transformation manager|change manager|transformation lead)\b/i, typicalYears: [5, 9], build: "Own transformation programmes, benefits tracking, executive communication." },
      { title: "Head of Transformation", match: /\b(head of (business )?transformation|transformation director|chief transformation)\b/i, typicalYears: [10, null], build: "Set the transformation agenda across the organisation." },
    ],
  },
  {
    id: "strategy", label: "Corporate strategy",
    stages: [
      { title: "Strategy Analyst", match: /\bstrategy (analyst|associate)\b|\bstrategic planning analyst\b/i, typicalYears: [0, 3], build: "Market analysis, financial modelling, crisp executive memos." },
      { title: "Strategy Manager", match: /\bstrategy manager\b|\bmanager,? (corporate )?strategy\b/i, typicalYears: [4, 8], build: "Lead planning cycles, business cases and M&A screening." },
      { title: "Director / Head of Strategy", match: /\b(director|head) of (corporate )?strategy\b|\bstrategy director\b/i, typicalYears: [9, null], build: "Shape company strategy with the executive team." },
    ],
  },
  {
    id: "management", label: "Business management",
    stages: [
      { title: "Management Trainee / Business Operations Analyst", match: /\b(management trainee|graduate programme|business operations (analyst|associate)|operations analyst)\b/i, typicalYears: [0, 2], build: "Rotations across functions, operational metrics, process ownership." },
      { title: "Operations / Business Manager", match: /\b(operations manager|business manager|business operations manager)\b/i, typicalYears: [3, 7], build: "Own a P&L line or function, lead teams, run operating reviews." },
      { title: "General Manager / Country Manager", match: /\b(general manager|country manager|managing director)\b/i, typicalYears: [10, null], build: "Full P&L responsibility across functions." },
    ],
  },
  {
    id: "programme", label: "Programme management",
    stages: [
      { title: "Project Coordinator", match: /\b(project|program|programme) coordinator\b/i, typicalYears: [0, 2], build: "Plans, RAID logs, reporting; tools like Jira or MS Project." },
      { title: "Project Manager", match: /^(?!.*\b(senior|technical)\b).*\bproject manager\b/i, typicalYears: [2, 5], build: "Deliver projects end to end; consider a free Scrum or project-management course." },
      { title: "Programme Manager", match: /\b(program|programme) manager\b/i, typicalYears: [5, 10], build: "Coordinate multiple projects, benefits and senior stakeholders." },
      { title: "Portfolio / PMO Head", match: /\b(head of pmo|pmo (head|director|lead)|portfolio manager)\b/i, typicalYears: [10, null], build: "Govern the portfolio and investment decisions." },
    ],
  },
  {
    id: "analysis", label: "Senior business analysis",
    stages: [
      { title: "Business Analyst", match: /^(?!.*\b(senior|lead|principal)\b).*\bbusiness analyst\b/i, typicalYears: [0, 3], build: "Requirements, process mapping, data analysis (SQL/Power BI)." },
      { title: "Senior Business Analyst", match: /\bsenior business analyst\b/i, typicalYears: [3, 7], build: "Lead requirements for complex initiatives, mentor analysts." },
      { title: "Lead / Principal Business Analyst", match: /\b(lead|principal) business analyst\b/i, typicalYears: [7, null], build: "Own analysis practice, shape solution direction." },
    ],
  },
  {
    id: "bd", label: "International business development",
    stages: [
      { title: "Business Development Associate / Executive", match: /\bbusiness development (associate|executive|representative)\b|\bsales development representative\b/i, typicalYears: [0, 2], build: "Prospecting, CRM discipline, market research, proposals." },
      { title: "Business Development Manager", match: /\bbusiness development manager\b|\bpartnerships manager\b/i, typicalYears: [3, 7], build: "Own a territory or segment, close partnerships." },
      { title: "Regional / Head of Business Development", match: /\b(head of business development|regional business development|director,? business development|vp,? business development)\b/i, typicalYears: [8, null], build: "Lead international growth and a BD team." },
    ],
  },
];

export interface StageEvidence { jobs: number; withYears: number; medianYears: number | null }

const median = (v: number[]) => {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export function careerPaths(jobs: JobWithReqs[], years: number | null) {
  return TRACKS.map((t) => ({
    ...t,
    stages: t.stages.map((s) => {
      const matched = jobs.filter((j) => s.match.test(j.title));
      const yrs = matched.map((j) => j.req.minYears).filter((y): y is number => y !== null);
      const evidence: StageEvidence = { jobs: matched.length, withYears: yrs.length, medianYears: median(yrs) };
      const [lo, hi] = s.typicalYears;
      const youAreHere = years !== null && years >= lo && (hi === null || years < hi);
      return { title: s.title, typicalYears: s.typicalYears, build: s.build, evidence, youAreHere };
    }),
  }));
}
