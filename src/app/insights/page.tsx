import Link from "next/link";
import { connection } from "next/server";
import { Download } from "lucide-react";
import { analytics, CATEGORY_LABEL, parseAnalyticsFilters } from "@/modules/insights/analytics";
import { activeJobRequirements } from "@/modules/insights/job-reqs";
import { skillsGap, GAP_LABEL, type GapClass } from "@/modules/insights/skills-gap";
import { careerPaths } from "@/modules/insights/career-paths";
import { currentCandidateFacts } from "@/modules/job-intelligence/service";
import { countryName } from "@/lib/countries";
import { formatDate } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, Notice, PageHeader, Select, Stat, buttonClass, type Tone } from "@/components/shared/ui";
import { BarList } from "@/components/charts/bar-list";
import { JobsMap } from "@/components/charts/jobs-map";
import { cn } from "@/lib/cn";

export const metadata = { title: "Career Insights" };

const TABS = [["analytics", "Search analytics"], ["skills", "Skills gap"], ["paths", "Career paths"]] as const;
const GAP_TONE: Record<GapClass, Tone> = { demonstrated: "success", needs_evidence: "info", missing: "warning", optional: "neutral" };

function Period({ p, n, what = "active jobs" }: { p: { from: string; to: string } | null; n: number; what?: string }) {
  return <span>Based on {n} {what}{p ? `, discovered ${formatDate(p.from)} – ${formatDate(p.to)}` : ""}.</span>;
}

export default async function InsightsPage({ searchParams }: PageProps<"/insights">) {
  await connection();
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? (sp.tab as string) : "analytics";

  return (
    <>
      <PageHeader title="Career Insights" description="What your own search data shows — every figure comes from jobs and applications stored on this computer, with its sample size."
        actions={<><a href="/api/jobs/export" className={buttonClass("secondary")}><Download size={15} />Jobs CSV</a><a href="/api/insights/skills" className={buttonClass("secondary")}><Download size={15} />Skills gap CSV</a></>} />
      <nav className="mb-6 flex gap-1 border-b border-border" aria-label="Insights sections">
        {TABS.map(([k, label]) => (
          <Link key={k} href={`/insights?tab=${k}`} className={cn("-mb-px border-b-2 px-3 py-2 text-sm", tab === k ? "border-accent font-medium text-accent" : "border-transparent text-muted hover:text-text")}>{label}</Link>
        ))}
      </nav>
      {tab === "analytics" && <AnalyticsTab sp={sp} />}
      {tab === "skills" && <SkillsTab />}
      {tab === "paths" && <PathsTab />}
    </>
  );
}

function AnalyticsTab({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const f = parseAnalyticsFilters(sp);
  const a = analytics(f);
  const filtered = a.sampleSize !== a.total;
  const q = (extra: Record<string, string>) => `/jobs?${new URLSearchParams({ ...(f.country ? { country: f.country } : {}), ...extra }).toString()}`;
  return (
    <div className="space-y-6">
      <form action="/insights" className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-3">
        <input type="hidden" name="tab" value="analytics" />
        <Select name="country" defaultValue={f.country ?? ""} className="w-44" aria-label="Country"><option value="">All countries</option>{a.facets.countries.map((c) => <option key={c} value={c}>{countryName(c)}</option>)}</Select>
        <Select name="category" defaultValue={f.category ?? ""} className="w-56" aria-label="Role category"><option value="">All role categories</option>{a.facets.categories.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c] ?? c}</option>)}</Select>
        <Select name="industry" defaultValue={f.industry ?? ""} className="w-48" aria-label="Industry"><option value="">All industries</option>{a.facets.industries.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select name="minScore" defaultValue={String(f.minScore ?? "")} className="w-40" aria-label="Minimum match score"><option value="">Any match score</option>{[50, 65, 80].map((n) => <option key={n} value={n}>Score {n}+</option>)}</Select>
        <Select name="salary" defaultValue={f.salary ?? ""} className="w-44" aria-label="Salary"><option value="">Any salary info</option><option value="disclosed">Salary disclosed</option></Select>
        <Select name="eligibility" defaultValue={f.eligibility ?? ""} className="w-48" aria-label="Sponsorship"><option value="">Any eligibility</option><option value="eligible">Eligible</option><option value="sponsorship">Needs sponsorship</option><option value="blocked">Not eligible</option></Select>
        <button className={buttonClass("primary")}>Apply</button>
        {filtered && <Link href="/insights" className={buttonClass("ghost")}>Clear</Link>}
      </form>

      <p className="text-sm text-muted"><Period p={a.period} n={a.sampleSize} />{filtered && ` (filtered from ${a.total}).`} {a.searches} search{a.searches === 1 ? "" : "es"} run in total.</p>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Jobs in view" value={a.sampleSize} />
        <Stat label="Excellent + Strong" value={a.byClass.filter((c) => /Excellent|Strong/.test(c.key)).reduce((x, c) => x + c.n, 0)} />
        <Stat label="Countries" value={a.byCountry.length} hint={a.remoteNoCountry ? `+${a.remoteNoCountry} remote without a country` : undefined} />
        <Stat label="Salary disclosed" value={a.salarySample} hint={a.sampleSize ? `${Math.round((100 * a.salarySample) / a.sampleSize)}% of jobs` : undefined} />
      </div>

      <Card>
        <CardHeader title="Where the jobs are" description={`Click a country to see its jobs. ${a.unknownCountry ? `${a.unknownCountry} jobs have no stated country; ` : ""}${a.remoteNoCountry ? `${a.remoteNoCountry} are remote without a country.` : ""}`} />
        <CardBody>
          <JobsMap counts={a.byCountry} />
          <details className="mt-3"><summary className="cursor-pointer text-xs text-muted hover:text-text">Show countries as a list</summary>
            <div className="mt-2"><BarList data={a.byCountry.map((c) => ({ ...c, label: countryName(c.key), href: `/jobs?country=${c.key}` }))} total={a.sampleSize} /></div></details>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Jobs discovered per week" description={a.weekly ? `n = ${a.sampleSize}, by the week each job was first found` : undefined} />
        <CardBody>{a.weekly ? <BarList data={a.weekly} total={a.sampleSize} /> : <p className="text-sm text-muted">Your data covers {a.spanDays} day{a.spanDays === 1 ? "" : "s"}. A weekly trend appears once it spans at least two weeks — showing one now would mislead.</p>}</CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardHeader title="Jobs by role category" description={`n = ${a.sampleSize}`} /><CardBody><BarList data={a.byCategory} total={a.sampleSize} /></CardBody></Card>
        <Card><CardHeader title="Jobs by industry" description={`n = ${a.sampleSize - a.industryUnknown} with a known industry (${a.industryUnknown} unknown)`} /><CardBody><BarList data={a.byIndustry} total={a.sampleSize - a.industryUnknown} emptyText="No industry is recorded yet — research employers to fill this in." /></CardBody></Card>
        <Card><CardHeader title="Match classes" description={`n = ${a.scoredSample} scored jobs`} /><CardBody><BarList data={a.byClass.map((c) => ({ ...c, href: q({ match: c.key }) }))} total={a.scoredSample} /></CardBody></Card>
        <Card><CardHeader title="Match score distribution" description={`n = ${a.scoredSample} scored jobs`} /><CardBody><BarList data={a.scoreBins} total={a.scoredSample} /></CardBody></Card>
        <Card><CardHeader title="Disclosed salary (annual, in INR)" description={`n = ${a.salarySample} of ${a.sampleSize} jobs — most listings do not disclose pay. Midpoint of the stated range, converted at ECB rates.`} /><CardBody><BarList data={a.salary} total={a.salarySample} emptyText="No jobs in view disclose an annual salary." /></CardBody></Card>
        <Card><CardHeader title="Employment eligibility" description={`n = ${a.sampleSize}`} /><CardBody><BarList data={a.byEligibility} total={a.sampleSize} /></CardBody></Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Applications by stage" description={`n = ${Object.values(a.stages).reduce((x, y) => x + y, 0)} tracked applications (all time)`} />
          <CardBody><BarList data={Object.entries(a.stages).filter(([, n]) => n > 0).map(([k, n]) => ({ key: k, label: k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()), n, href: `/applications?status=${k}` }))} unit="applications" emptyText="No applications tracked yet." /></CardBody>
        </Card>
        <Card>
          <CardHeader title="Recruitment response rate" description="Applications you contacted that received a reply you recorded." />
          <CardBody>
            {a.response.contacted ? (
              <p className="text-sm"><span className="tabular text-2xl font-semibold">{Math.round((100 * a.response.replied) / a.response.contacted)}%</span>
                <span className="ml-2 text-muted">{a.response.replied} of {a.response.contacted} contacted applications got a reply</span></p>
            ) : <p className="text-sm text-muted">No outreach recorded yet. Mark messages as sent and record replies on each application to see this.</p>}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Most useful job sources" description="Ranked by how many Excellent or Strong matches each source found for you." />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-xs text-muted"><tr><th className="px-5 py-2 font-medium">Source</th><th className="px-3 py-2 text-right font-medium">Jobs</th><th className="px-3 py-2 text-right font-medium">Excellent + Strong</th><th className="px-3 py-2 text-right font-medium">Average score</th><th className="px-5 py-2 text-right font-medium">Tracked</th></tr></thead>
            <tbody className="divide-y divide-border">
              {a.sources.map((s) => <tr key={s.name}><td className="px-5 py-2">{s.name}</td><td className="tabular px-3 py-2 text-right">{s.jobs}</td><td className="tabular px-3 py-2 text-right">{s.good}</td><td className="tabular px-3 py-2 text-right">{s.avgScore ?? "—"}</td><td className="tabular px-5 py-2 text-right">{s.tracked}</td></tr>)}
              {!a.sources.length && <tr><td colSpan={5} className="px-5 py-4 text-muted">No jobs in view.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function SkillsTab() {
  const g = skillsGap(activeJobRequirements(), currentCandidateFacts());
  return (
    <div className="space-y-6">
      <Notice tone="info">
        Based on {g.relevantJobs} relevant vacancies (not rated a poor match) of {g.totalJobs} active jobs; {g.withSkills} of them name recognisable skills.
        {g.period && ` Jobs discovered ${formatDate(g.period.from)} – ${formatDate(g.period.to)}.`} Resources are free to learn — certificates or exams may cost money and are never required.
      </Notice>
      <div className="flex flex-wrap gap-2">{g.counts.map((c) => <Badge key={c.cls} tone={GAP_TONE[c.cls]}>{GAP_LABEL[c.cls]}: {c.n}</Badge>)}</div>
      <Card>
        <CardHeader title="Skills employers ask for most" description="Share = percentage of relevant vacancies that mention the skill." />
        <ul className="divide-y divide-border">
          {g.rows.map((r) => (
            <li key={r.key} className="px-5 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{r.skill}</span>
                <Badge tone={GAP_TONE[r.cls]}>{GAP_LABEL[r.cls]}</Badge>
                <span className="ml-auto flex items-center gap-2 text-[13px]" title={`${r.jobs} of ${g.relevantJobs} vacancies (${r.required} required, ${r.optional} preferred)`}>
                  <span className="hidden h-2.5 w-32 overflow-hidden rounded-full bg-surface-2 sm:inline-block"><span className="block h-full rounded-r-[4px] bg-[var(--viz-1)]" style={{ width: `${r.share}%` }} /></span>
                  <span className="tabular text-text/85">{r.share}%</span><span className="tabular text-xs text-muted">({r.jobs})</span>
                </span>
              </div>
              <p className="mt-0.5 text-[13px] text-muted">{r.reason} {r.required} required · {r.optional} preferred.</p>
              {r.guidance && (
                <div className="mt-1.5 text-[13px]">
                  <p><span className="text-muted">Practical project: </span>{r.guidance.project}</p>
                  <p className="mt-0.5"><span className="text-muted">Free resources: </span>{r.guidance.resources.map((x, i) => <span key={x.url}>{i > 0 && " · "}<a href={x.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline" title={x.note}>{x.title}</a></span>)}</p>
                </div>
              )}
            </li>
          ))}
          {!g.rows.length && <li className="px-5 py-4 text-sm text-muted">No skills found in your vacancies yet — run a search first.</li>}
        </ul>
      </Card>
    </div>
  );
}

function PathsTab() {
  const cand = currentCandidateFacts();
  const tracks = careerPaths(activeJobRequirements(), cand.years);
  return (
    <div className="space-y-6">
      <Notice tone="warning" title="General guidance, not a rule">
        Stages and typical years are common patterns that vary widely by employer, country and individual. The counts beside each stage come from vacancies in your list, with the median experience those listings state.
        {cand.years !== null ? ` “You are here” uses ${cand.years} years of experience (${cand.yearsBasis.toLowerCase()}).` : " Add dated roles or confirm your total experience on My Profile to see where you are."}
      </Notice>
      <div className="grid gap-6 lg:grid-cols-2">
        {tracks.map((t) => (
          <Card key={t.id}>
            <CardHeader title={t.label} />
            <CardBody>
              <ol className="space-y-3">
                {t.stages.map((s, i) => (
                  <li key={s.title} className={cn("relative rounded-md border p-3", s.youAreHere ? "border-accent bg-accent-soft/50" : "border-border")}>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="tabular text-xs text-muted">{i + 1}</span>
                      <span className="text-sm font-medium">{s.title}</span>
                      {s.youAreHere && <Badge tone="accent">You are here (estimate)</Badge>}
                      <span className="ml-auto text-xs text-muted">Typically {s.typicalYears[0]}{s.typicalYears[1] !== null ? `–${s.typicalYears[1]}` : "+"} years</span>
                    </div>
                    <p className="mt-1 text-[13px] text-muted">{s.build}</p>
                    <p className="mt-1 text-xs">
                      {s.evidence.jobs ? <Link className="text-accent hover:underline" href={`/jobs?q=${encodeURIComponent(s.title.split(" / ")[0])}&status=active`}>{s.evidence.jobs} matching vacanc{s.evidence.jobs === 1 ? "y" : "ies"} in your list</Link> : <span className="text-muted">No matching vacancies in your list</span>}
                      {s.evidence.medianYears !== null && <span className="text-muted"> · listings ask for a median of {s.evidence.medianYears} years (n = {s.evidence.withYears})</span>}
                    </p>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
