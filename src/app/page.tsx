import Link from "next/link";
import { ensureScoresCurrent } from "@/modules/job-intelligence/service";
import { connection } from "next/server";
import { CheckCircle2, Circle, Search } from "lucide-react";
import { sql, type SQL } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { getDb } from "@/database/client";
import * as t from "@/database/schema";
import { getProfile } from "@/modules/candidate/service";
import { profileChecklist } from "@/modules/candidate/completeness";
import { listResumes } from "@/modules/resume/service";
import { getActiveSearchProfile, listSources } from "@/modules/preferences/service";
import { INTEGRATION_STATUSES } from "@/types/domain";
import { Badge, Card, CardBody, CardHeader, PageHeader, Stat, buttonClass } from "@/components/shared/ui";
import { countryName } from "@/lib/countries";
import { followUpsDue } from "@/modules/applications/service";
import { analytics } from "@/modules/insights/analytics";
import { JobsMap } from "@/components/charts/jobs-map";
import { formatDate } from "@/lib/format";

const count = (table: SQLiteTable, where?: SQL) =>
  getDb().select({ n: sql<number>`count(*)` }).from(table).where(where).get()?.n ?? 0;

export default async function OverviewPage() {
  await connection();
  ensureScoresCurrent();
  const profile = getProfile().data;
  const resumes = listResumes();
  const check = profileChecklist(profile, resumes.length > 0);
  const search = getActiveSearchProfile();
  const sources = listSources();
  const automated = sources.filter((s) => s.connectorKey).length;

  const stats = {
    jobs: count(t.job),
    excellent: count(t.jobMatch, sql`${t.jobMatch.classification} = 'Excellent Match'`),
    strong: count(t.jobMatch, sql`${t.jobMatch.classification} = 'Strong Match'`),
    shortlisted: count(t.job, sql`${t.job.isShortlisted} = 1`),
    companies: count(t.company),
    contacts: count(t.contact),
    applied: count(t.application, sql`${t.application.dateApplied} is not null`),
    interviews: count(t.interview),
    offers: count(t.application, sql`${t.application.status} = 'offer_received'`),
    sessions: count(t.searchSession),
  };
  const c = search.criteria;
  const due = followUpsDue(2);
  const geo = analytics();
  const where = c.worldwide
    ? `Worldwide${c.excludedCountries.length ? ` (excluding ${c.excludedCountries.length})` : ""}`
    : c.includeCountries.map(countryName).slice(0, 4).join(", ") + (c.includeCountries.length > 4 ? ` +${c.includeCountries.length - 4}` : "");

  return (
    <>
      <PageHeader
        title="Overview"
        description="Your job search at a glance. Every number here comes from data stored on this computer."
        actions={<Link href="/jobs" className={buttonClass("primary")}><Search size={16} />Search Now</Link>}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
        <Stat label="Opportunities" value={stats.jobs} hint={stats.sessions ? `${stats.sessions} searches` : "No searches yet"} />
        <Stat label="Excellent matches" value={stats.excellent} />
        <Stat label="Strong matches" value={stats.strong} />
        <Stat label="Shortlisted" value={stats.shortlisted} />
        <Stat label="Companies" value={stats.companies} />
        <Stat label="Contacts" value={stats.contacts} />
        <Stat label="Applications" value={stats.applied} />
        <Stat label="Interviews" value={stats.interviews} />
        <Stat label="Offers" value={stats.offers} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {due.length > 0 && (
          <Card className="lg:col-span-3">
            <CardHeader title="Follow-ups due" description="Applications whose follow-up date is today, overdue, or within two days." actions={<Link href="/applications" className={buttonClass("secondary", "sm")}>Tracker</Link>} />
            <ul className="divide-y divide-border">
              {due.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2 px-5 py-2.5 text-sm">
                  <Link href={`/applications/${a.id}`} className="font-medium hover:underline">{a.jobTitle}</Link>
                  <span className="text-muted">· {a.employerName}</span>
                  <Badge tone={a.followUpAt! <= new Date().toISOString() ? "warning" : "info"} className="ml-auto">{formatDate(a.followUpAt!)}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card className="lg:col-span-2">
          <CardHeader title="Profile readiness" description="Matching quality depends on an accurate, reviewed profile."
            actions={<Link href="/profile" className={buttonClass("secondary", "sm")}>Open profile</Link>} />
          <CardBody>
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-accent" style={{ width: `${check.score}%` }} />
              </div>
              <span className="tabular text-sm font-medium">{check.score}%</span>
            </div>
            <ul className="mt-4 grid gap-1.5 sm:grid-cols-2">
              {check.items.map((i) => (
                <li key={i.label} className="flex items-center gap-2 text-sm">
                  {i.done ? <CheckCircle2 size={15} className="text-success" /> : <Circle size={15} className="text-muted" />}
                  <span className={i.done ? "" : "text-muted"}>{i.label}</span>
                </li>
              ))}
            </ul>
            {(check.unverified > 0 || check.lowConfidence > 0) && (
              <p className="mt-4 text-[13px] text-muted">
                {check.unverified > 0 && <><Badge tone="warning">{check.unverified} unverified</Badge> items come from your project brief and haven&apos;t been matched to a resume. </>}
                {check.lowConfidence > 0 && <><Badge tone="warning">{check.lowConfidence} low-confidence</Badge> extracted items need review.</>}
              </p>
            )}
            {!resumes.length && (
              <Link href="/resumes" className={buttonClass("primary", "sm") + " mt-4"}>Upload your resume</Link>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Active search profile" actions={<Link href="/preferences" className={buttonClass("secondary", "sm")}>Edit</Link>} />
          <CardBody className="space-y-2 text-sm">
            <p className="font-medium">{search.name}</p>
            <p><span className="text-muted">Where: </span>{where || "No countries selected"}</p>
            <p><span className="text-muted">Categories: </span>{c.categories.length}</p>
            <p><span className="text-muted">Career levels: </span>{c.careerLevels.join(", ") || "Any"}</p>
            <p><span className="text-muted">Posted within: </span>{c.postedWithinDays ? `${c.postedWithinDays} days` : "Any time"}</p>
          </CardBody>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader title="Where your opportunities are" description={geo.sampleSize ? `${geo.sampleSize} active jobs in ${geo.byCountry.length} countries${geo.remoteNoCountry ? ` (+${geo.remoteNoCountry} remote without a country)` : ""}. Click a country to see its jobs.` : "Run a search to see where your opportunities are."}
            actions={<Link href="/insights" className={buttonClass("secondary", "sm")}>All insights</Link>} />
          <CardBody>{geo.sampleSize ? <JobsMap counts={geo.byCountry} /> : <p className="text-sm text-muted">No jobs yet.</p>}</CardBody>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader title="Job sources" description="Honest integration status. Nothing is counted as searched until a connector actually runs."
            actions={<Link href="/sources" className={buttonClass("secondary", "sm")}>Manage sources</Link>} />
          <CardBody className="flex flex-wrap gap-2 text-sm">
            <Badge tone={automated ? "success" : "neutral"}>{automated} automated connectors working</Badge>
            {Object.entries(
              sources.reduce<Record<string, number>>((a, s) => ({ ...a, [s.integrationStatus]: (a[s.integrationStatus] ?? 0) + 1 }), {}),
            ).map(([k, n]) => (
              <Badge key={k}>{INTEGRATION_STATUSES[k as keyof typeof INTEGRATION_STATUSES] ?? k}: {n}</Badge>
            ))}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
