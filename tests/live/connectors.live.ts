/** Live checks against real public endpoints. Run with `npm run test:live` (needs internet). */
import { describe, expect, it } from "vitest";
import { fetchAshby, fetchGreenhouse, fetchLever, fetchSmartRecruiters, enrichSmartRecruiters } from "@/connectors/ats";
import { mapRemoteOk, mapHimalayas, parseWwrRss } from "@/connectors/feeds";
import { getJson, httpGet } from "@/services/http";
import type { NormalizedJob } from "@/modules/job-discovery/types";

const signal = new AbortController().signal;
const board = (token: string, companyName: string) => ({ id: "x", token, companyName, companyId: "x" });

function check(name: string, jobs: NormalizedJob[]) {
  expect(jobs.length, `${name} returned no jobs`).toBeGreaterThan(0);
  for (const j of jobs) {
    expect(j.title).toBeTruthy();
    expect(j.companyName).toBeTruthy();
    expect(j.sourceUrl).toMatch(/^https?:\/\//);
  }
  const withDate = jobs.filter((j) => j.postedAt).length;
  const withDesc = jobs.filter((j) => j.description).length;
  const withCountry = jobs.filter((j) => j.country).length;
  const s = jobs[0];
  console.log(`${name}: ${jobs.length} jobs · dates ${withDate} · descriptions ${withDesc} · countries ${withCountry}\n  e.g. ${s.title} | ${s.companyName} | ${s.location} → ${s.country ?? "?"} | posted ${s.postedAt} (${s.postedAtField}) | ${s.employmentType ?? "-"} / ${s.workArrangement ?? "-"}`);
}

describe("live Wikidata", () => {
  it("matches an employer by official website, not by name", async () => {
    const { findByWebsite } = await import("@/services/wikidata");
    const c = await findByWebsite("https://www.capco.com");
    expect(c.map((x) => x.qid)).toContain("Q5034538"); // Capco — not Capcom
  });
});

describe("live connectors", () => {
  it("Greenhouse (Capco)", async () => {
    const jobs = await fetchGreenhouse(board("capco", "Capco"), signal);
    check("greenhouse", jobs);
    expect(jobs.every((j) => j.fromEmployerSystem)).toBe(true);
  });
  it("Lever (Spotify)", async () => check("lever", await fetchLever(board("spotify", "Spotify"), signal)));
  it("Ashby (Linear)", async () => check("ashby", await fetchAshby(board("linear", "Linear"), signal)));
  it("SmartRecruiters (Ubisoft, with detail enrichment)", async () => {
    const { jobs } = await fetchSmartRecruiters(board("Ubisoft2", "Ubisoft"), signal, ["analyst"]);
    check("smartrecruiters", jobs);
    const e = await enrichSmartRecruiters(jobs[0], "Ubisoft2", signal);
    expect(e.description?.length ?? 0).toBeGreaterThan(50);
  });
  it("Remote OK", async () => {
    const data = await getJson<unknown[]>("https://remoteok.com/api", { signal });
    check("remoteok", mapRemoteOk(data.slice(1) as never));
  });
  it("Himalayas search", async () => {
    const data = await getJson<{ jobs: never[] }>("https://himalayas.app/jobs/api/search?q=business%20analyst", { signal });
    check("himalayas", mapHimalayas(data.jobs));
  });
  it("We Work Remotely RSS", async () => {
    const r = await httpGet("https://weworkremotely.com/categories/remote-management-and-finance-jobs.rss", { signal });
    check("weworkremotely", parseWwrRss(r.text));
  });
});

describe("live employer catalogue boards", () => {
  it("every catalogue board returns postings under the employer's own name", async () => {
    const { MAJOR_EMPLOYERS } = await import("@/database/employers-catalog");
    const { probeBoardPublic } = await import("./probe-board");
    for (const e of MAJOR_EMPLOYERS.filter((x) => x.board)) {
      const r = await probeBoardPublic(e.board!.provider, e.board!.token, e.name);
      console.log(`${e.name}: ${e.board!.provider}/${e.board!.token} → ${r.count} postings · named “${r.name ?? "-"}”`);
      expect(r.count, `${e.name} board is empty`).toBeGreaterThan(0);
      expect(r.mentions, `${e.name} board does not name the employer`).toBe(true);
    }
  }, 120_000);
});
