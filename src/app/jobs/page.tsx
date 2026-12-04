import Link from "next/link";
import { connection } from "next/server";
import { History, Import, RefreshCw, SearchX } from "lucide-react";
import { getActiveSearchProfile, listSources } from "@/modules/preferences/service";
import { latestSession, isRunning } from "@/modules/job-discovery/search-runner";
import { jobFacets, listJobs, parseJobFilters } from "@/modules/job-discovery/jobs-query";
import { criteriaQueries } from "@/modules/job-discovery/filter";
import { defaultLocation } from "@/modules/job-discovery/external-links";
import { listBoards } from "@/modules/job-discovery/boards";
import { CONNECTORS } from "@/connectors";
import { MATCH_CLASSES, SPONSORSHIP_STATUSES } from "@/types/domain";
import { EMPLOYMENT_TYPES } from "@/modules/preferences/taxonomy";
import { countryName } from "@/lib/countries";
import { Card, EmptyState, Input, PageHeader, Select, buttonClass } from "@/components/shared/ui";
import { SearchPanel, type PanelSource } from "@/components/jobs/search-panel";
import { JobCard } from "@/components/jobs/job-card";
import { cancelSearchAction, rescoreAllAction, startSearchAction } from "./actions";
import { currentCandidateFacts, ensureScoresCurrent } from "@/modules/job-intelligence/service";
import { Notice } from "@/components/shared/ui";

export const metadata = { title: "Find Jobs" };

const DEFAULT_LINK_SOURCES = ["linkedin", "indeed", "naukri", "iimjobs", "google-jobs"];

export default async function JobsPage({ searchParams }: PageProps<"/jobs">) {
  await connection();
  ensureScoresCurrent();
  const sp = await searchParams;
  const f = parseJobFilters(sp);
  const profile = getActiveSearchProfile();
  const boards = listBoards().filter((b) => b.isEnabled);
  // ATS platforms without a connector are vendor homepages, not job searches — leave them out of link-outs.
  const sources = listSources().filter((s) => s.isEnabled && s.integrationStatus !== "manual_import" && (s.category !== "ats" || s.connectorKey));
  const panelSources: PanelSource[] = sources.map((s) => {
    const automated = !!s.connectorKey && CONNECTORS.some((c) => c.sourceKey === s.key);
    const provider = s.key.startsWith("ats-") ? s.key.slice(4) : null;
    const n = provider ? boards.filter((b) => b.provider === provider).length : 0;
    return {
      key: s.key, name: s.name, region: s.region, automated, template: s.searchUrlTemplate, url: s.url,
      detail: provider ? `${n} employer board${n === 1 ? "" : "s"}` : s.key === "remoteok" || s.key === "weworkremotely" ? "Public remote-jobs feed" : s.key === "himalayas" ? "Remote jobs, searched by your titles" : undefined,
    };
  }).filter((s) => !(s.automated && s.key.startsWith("ats-") && s.detail?.startsWith("0 ")));
  const saved = profile.criteria.sourceKeys.filter((k) => panelSources.some((s) => s.key === k));
  const initialSelected = saved.length ? saved : [...panelSources.filter((s) => s.automated).map((s) => s.key), ...DEFAULT_LINK_SOURCES.filter((k) => panelSources.some((s) => s.key === k))];

  const last = latestSession();
  const latest = last ? {
    id: last.id, status: last.status, running: isRunning(last.id), resultsCount: last.resultsCount, newCount: last.newCount,
    duplicatesRemoved: last.duplicatesRemoved, filteredOut: last.filteredOut, sourceResults: last.sourceResults, links: last.links,
    error: last.error, startedAt: last.startedAt, finishedAt: last.finishedAt,
  } : null;

  const { items, total, page, pageSize } = listJobs(f);
  const cand = currentCandidateFacts();
  const yearsNote = cand.years === null
    ? "Match scores cannot compare experience or seniority yet: your profile has no dated work history."
    : cand.usedResumeFallback || /approximate/.test(cand.yearsBasis)
      ? `Match scores treat you as having about ${cand.years} years of experience (${cand.yearsBasis}).`
      : null;
  const facets = jobFacets();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const qs = (patch: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...patch })) if (v !== undefined && v !== "" && typeof v !== "object") p.set(k, String(v));
    return `/jobs?${p.toString()}`;
  };
  const filtered = Object.keys(sp).some((k) => !["page", "sort"].includes(k));

  return (
    <>
      <PageHeader title="Find Jobs" description="Genuine vacancies from sources this app can search, plus links for the sites it cannot."
        actions={<>
          <Link href="/jobs/import" className={buttonClass("secondary")}><Import size={15} />Import a job</Link>
          <Link href="/jobs/sessions" className={buttonClass("secondary")}><History size={15} />Search history</Link>
          <form action={rescoreAllAction}><button className={buttonClass("secondary")} title="Re-score all jobs against your current profile, preferences and weights (runs locally)"><RefreshCw size={15} />Recalculate matches</button></form>
        </>} />

      {yearsNote && (
        <div className="mb-4">
          <Notice tone="warning">
            {yearsNote} If that is not right, <Link className="underline" href="/profile">confirm your total experience on My Profile</Link>
            {cand.usedResumeFallback && <> or <Link className="underline" href="/resumes">review your resume</Link></>} — scores update automatically.
          </Notice>
        </div>
      )}

      <SearchPanel sources={panelSources} initialSelected={initialSelected} profileName={profile.name}
        queries={criteriaQueries(profile.criteria)} location={defaultLocation(profile.criteria)} latest={latest}
        start={startSearchAction} cancel={cancelSearchAction} />

      <form className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-2 rounded-lg border border-border bg-surface p-3" action="/jobs">
        <Input name="q" defaultValue={f.q} placeholder="Title, company or location" className="col-span-2" aria-label="Search jobs" />
        <Select name="country" defaultValue={f.country ?? ""} aria-label="Country">
          <option value="">All countries</option>
          {facets.countries.map((c) => <option key={c.country} value={c.country!}>{countryName(c.country!)} ({c.n})</option>)}
        </Select>
        <Select name="source" defaultValue={f.source ?? ""} aria-label="Source">
          <option value="">All sources</option>
          {facets.sources.map((s) => <option key={s.key} value={s.key}>{s.name} ({s.n})</option>)}
        </Select>
        <Select name="posted" defaultValue={String(f.posted ?? "")} aria-label="Posted within">
          <option value="">Any posting date</option>
          {[1, 3, 7, 14, 30].map((d) => <option key={d} value={d}>Posted in last {d} day{d > 1 ? "s" : ""}</option>)}
        </Select>
        <Select name="match" defaultValue={f.matchClass ?? ""} aria-label="Match class">
          <option value="">Any match</option>
          {MATCH_CLASSES.map((m) => <option key={m}>{m}</option>)}
        </Select>
        <Select name="eligibility" defaultValue={f.eligibility ?? ""} aria-label="Employment eligibility">
          <option value="">Any eligibility</option>
          <option value="eligible">Eligible (work rights / remote open to you)</option>
          <option value="sponsorship">Needs sponsorship</option>
          <option value="blocked">Not eligible / restricted</option>
          <option value="unknown">Eligibility unknown</option>
        </Select>
        <Select name="sponsorship" defaultValue={f.sponsorship ?? ""} aria-label="Sponsorship">
          <option value="">Any sponsorship statement</option>
          {Object.entries(SPONSORSHIP_STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select name="arrangement" defaultValue={f.arrangement ?? ""} aria-label="Work arrangement">
          <option value="">Any arrangement</option>
          {["On-site", "Hybrid", "Remote"].map((a) => <option key={a}>{a}</option>)}
        </Select>
        <Select name="type" defaultValue={f.type ?? ""} aria-label="Employment type">
          <option value="">Any type</option>
          {EMPLOYMENT_TYPES.filter((t) => t !== "Permanent").map((t) => <option key={t}>{t}</option>)}
        </Select>
        <Select name="status" defaultValue={f.status} aria-label="Listing status">
          <option value="active">Active listings</option>
          <option value="removed">Removed / expired</option>
          <option value="all">All listings</option>
        </Select>
        <Select name="sort" defaultValue={f.sort} aria-label="Sort">
          <option value="match">Best match</option>
          <option value="posted">Newest posting date</option>
          <option value="discovered">Recently discovered</option>
          <option value="title">Title A–Z</option>
        </Select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="shortlisted" value="1" defaultChecked={f.shortlisted} />Shortlisted only</label>
        <div className="col-span-full flex justify-end gap-2">
          <button className={buttonClass("primary")}>Apply filters</button>
          {filtered && <Link href="/jobs" className={buttonClass("ghost")}>Clear</Link>}
        </div>
        {f.session && <input type="hidden" name="session" value={f.session} />}
      </form>

      <div className="mt-4 flex items-center justify-between text-sm text-muted">
        <span className="tabular">{total.toLocaleString()} job{total === 1 ? "" : "s"}{f.session ? " from the selected search" : ""}{facets.total !== total && !f.session ? ` (of ${facets.total.toLocaleString()} active)` : ""}</span>
        {f.session && <Link className="text-accent hover:underline" href="/jobs">Show all jobs</Link>}
      </div>

      <div className="mt-3 space-y-3">
        {items.length === 0 ? (
          <Card>
            <EmptyState icon={<SearchX size={28} />} title={facets.total ? "No jobs match these filters" : "No jobs yet"}>
              {facets.total ? "Try removing a filter." : "Press Search Now to search the connected sources, or import a job you found elsewhere."}
            </EmptyState>
          </Card>
        ) : items.map((j) => <JobCard key={j.id} j={j} />)}
      </div>

      {pages > 1 && (
        <nav className="mt-5 flex items-center justify-center gap-2 text-sm" aria-label="Pagination">
          {page > 1 && <Link className={buttonClass("secondary", "sm")} href={qs({ page: page - 1 })}>Previous</Link>}
          <span className="tabular text-muted">Page {page} of {pages}</span>
          {page < pages && <Link className={buttonClass("secondary", "sm")} href={qs({ page: page + 1 })}>Next</Link>}
        </nav>
      )}
    </>
  );
}
