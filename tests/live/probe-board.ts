import { getJson } from "@/services/http";

const first = (e: string) => e.split(/\s+/)[0].toLowerCase();

/** Live probe of a public board: posting count and whether the employer's name appears in the response. */
export async function probeBoardPublic(provider: string, token: string, employer?: string) {
  const t = encodeURIComponent(token);
  if (provider === "smartrecruiters") {
    const d = await getJson<{ totalFound: number; content: { company?: { name?: string } }[] }>(`https://api.smartrecruiters.com/v1/companies/${t}/postings?limit=1`);
    const name = d.content[0]?.company?.name ?? null;
    return { count: d.totalFound, name, mentions: !!name && (!employer || name.toLowerCase().includes(first(employer))) };
  }
  if (provider === "greenhouse") {
    const d = await getJson<{ jobs: { company_name?: string }[] }>(`https://boards-api.greenhouse.io/v1/boards/${t}/jobs`);
    const name = d.jobs[0]?.company_name ?? null;
    return { count: d.jobs.length, name, mentions: !!name };
  }
  if (provider === "ashby") {
    const d = await getJson<{ jobs: { descriptionPlain?: string }[] }>(`https://api.ashbyhq.com/posting-api/job-board/${t}`);
    return { count: d.jobs.length, name: null, mentions: d.jobs.some((j) => (j.descriptionPlain ?? "").toLowerCase().includes(token.toLowerCase())) };
  }
  const d = await getJson<unknown[]>(`https://api.lever.co/v0/postings/${t}?mode=json`);
  return { count: d.length, name: null, mentions: d.length > 0 };
}
