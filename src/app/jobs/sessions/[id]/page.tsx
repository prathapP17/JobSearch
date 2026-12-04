import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { getSession } from "@/modules/job-discovery/search-runner";
import { criteriaPhrases } from "@/modules/job-discovery/filter";
import { countryName } from "@/lib/countries";
import { formatDateTime } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, PageHeader, Stat, buttonClass } from "@/components/shared/ui";
import { SESSION_TONE } from "@/components/jobs/status-badges";

export const metadata = { title: "Search report" };

export default async function SessionPage({ params }: PageProps<"/jobs/sessions/[id]">) {
  await connection();
  const { id } = await params;
  const s = getSession(id);
  if (!s) notFound();
  const auto = s.sourceResults.filter((r) => r.mode === "automated");
  const links = s.sourceResults.filter((r) => r.mode === "link_out");
  const c = s.criteria;
  const phrases = criteriaPhrases(c);
  const duration = s.finishedAt ? Math.round((new Date(s.finishedAt).getTime() - new Date(s.startedAt).getTime()) / 1000) : null;

  return (
    <>
      <Link href="/jobs/sessions" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text"><ArrowLeft size={14} />Search history</Link>
      <PageHeader title={`Search of ${formatDateTime(s.startedAt)}`}
        description={<span className="flex items-center gap-2"><Badge tone={SESSION_TONE[s.status] ?? "neutral"}>{s.status}</Badge>{duration !== null && <span>took {duration}s</span>}</span>}
        actions={<Link className={buttonClass("primary")} href={`/jobs?session=${s.id}&status=all`}>View jobs from this search</Link>} />
      {s.error && <p className="mb-4 text-sm text-danger">{s.error}</p>}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Matching jobs" value={s.resultsCount} />
        <Stat label="New to you" value={s.newCount} />
        <Stat label="Duplicates grouped" value={s.duplicatesRemoved} hint="Same job from another source" />
        <Stat label="Filtered out" value={s.filteredOut} hint="Didn't match your criteria" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <Card className="lg:col-span-2">
          <CardHeader title="Sources searched automatically" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-muted"><tr><th className="px-5 py-2 font-medium">Source</th><th className="px-3 py-2 font-medium">Result</th><th className="px-3 py-2 text-right font-medium">Fetched</th><th className="px-3 py-2 text-right font-medium">Kept</th><th className="px-5 py-2 text-right font-medium">New</th></tr></thead>
              <tbody className="divide-y divide-border">
                {auto.map((r) => (
                  <tr key={r.sourceKey} className="align-top">
                    <td className="px-5 py-2.5">
                      <p className="font-medium">{r.name}</p>
                      {r.units && <p className="text-xs text-muted">{r.units.done}/{r.units.total} boards or feeds{r.durationMs ? ` · ${Math.round(r.durationMs / 1000)}s` : ""}</p>}
                      {[...(r.errors ?? []), ...(r.error ? [r.error] : [])].map((e) => <p key={e} className="mt-0.5 text-xs text-warning">{e}</p>)}
                    </td>
                    <td className="px-3 py-2.5"><Badge tone={SESSION_TONE[r.status === "success" ? "completed" : r.status] ?? "neutral"}>{r.status}</Badge></td>
                    <td className="tabular px-3 py-2.5 text-right">{r.fetchedCount ?? 0}</td>
                    <td className="tabular px-3 py-2.5 text-right">{r.resultsCount}</td>
                    <td className="tabular px-5 py-2.5 text-right">{r.newCount ?? 0}</td>
                  </tr>
                ))}
                {!auto.length && <tr><td colSpan={5} className="px-5 py-4 text-muted">No automated sources were selected.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Criteria used" />
            <CardBody className="space-y-1.5 text-[13px]">
              <p><span className="text-muted">Where: </span>{c.worldwide ? "Worldwide" : c.includeCountries.map(countryName).join(", ")}{c.excludedCountries.length ? ` (excluding ${c.excludedCountries.map(countryName).join(", ")})` : ""}</p>
              <p><span className="text-muted">Titles: </span>{phrases.length} {phrases.length ? `(${phrases.slice(0, 6).join(", ")}${phrases.length > 6 ? "…" : ""})` : ""}</p>
              {c.keywords.length > 0 && <p><span className="text-muted">Keywords: </span>{c.keywords.join(", ")}</p>}
              {c.excludedKeywords.length > 0 && <p><span className="text-muted">Excluded: </span>{c.excludedKeywords.join(", ")}</p>}
              <p><span className="text-muted">Posted within: </span>{c.postedWithinDays ? `${c.postedWithinDays} days` : "any time"}</p>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Not searched — links provided" description="These sites were not searched by this app." />
            <CardBody>
              {links.length ? (
                <ul className="space-y-1 text-[13px]">
                  {s.links.map((l) => (
                    <li key={l.sourceKey}><a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">{l.name}<ExternalLink size={11} /></a></li>
                  ))}
                </ul>
              ) : <p className="text-[13px] text-muted">None selected.</p>}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
