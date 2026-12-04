import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, ExternalLink, Globe, Star } from "lucide-react";
import { getJobDetail } from "@/modules/job-discovery/jobs-query";
import { countryName } from "@/lib/countries";
import { formatDate, formatDateTime, formatSalary, relativeDate } from "@/lib/format";
import { INFORMATION_STATES, OPPORTUNITY_TYPES, type OpportunityType } from "@/types/domain";
import { Badge, Card, CardBody, CardHeader, Notice, PageHeader, buttonClass } from "@/components/shared/ui";
import { EligibilityBadge, MatchBadge, SponsorshipBadge, VerificationBadge } from "@/components/jobs/status-badges";
import { deleteImportedJobAction, reverifyJobAction, toggleShortlistAction } from "../actions";
import { getMatch, ensureScoresCurrent } from "@/modules/job-intelligence/service";
import { assessEligibility } from "@/modules/job-intelligence/eligibility";
import { getJobPreference } from "@/modules/preferences/service";
import { MatchAnalysis } from "@/components/jobs/match-analysis";
import { ApplicationSupport } from "@/components/jobs/application-support";
import { applicationForJob } from "@/modules/applications/service";
import { trackJobAction } from "@/app/applications/actions";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/types/domain";
import { KanbanSquare, PenLine } from "lucide-react";
import { ReverifyButton } from "@/components/jobs/reverify-button";
import { formatLakh } from "@/lib/format";
import { ConfirmSubmit } from "@/components/shared/confirm-submit";
import { Trash2 } from "lucide-react";

export const metadata = { title: "Job details" };

function Fact({ label, value, state = "not_found" }: { label: string; value: React.ReactNode; state?: keyof typeof INFORMATION_STATES }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm">{value ?? <span className="text-muted">{INFORMATION_STATES[state]}</span>}</dd>
    </div>
  );
}

export default async function JobDetailPage({ params, searchParams }: PageProps<"/jobs/[id]">) {
  await connection();
  ensureScoresCurrent();
  const { id } = await params;
  const sp = await searchParams;
  const d = getJobDetail(id);
  if (!d) notFound();
  const { job: j, records, company } = d;
  const salary = formatSalary(j);
  const match = getMatch(j.id);
  const elig = assessEligibility(j, getJobPreference().data.workAuthorisation);
  const inr = match?.breakdown.salaryInr ?? null;
  const app = applicationForJob(j.id);
  const place = [j.city, j.country ? countryName(j.country) : null].filter(Boolean).join(", ");

  return (
    <>
      <Link href="/jobs" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text"><ArrowLeft size={14} />Find Jobs</Link>
      {sp.imported && (
        <div className="mb-4"><Notice tone="success">{sp.imported === "new" ? "Job imported." : "This job was already in your list — it has been updated, and the new source is recorded."}</Notice></div>
      )}
      <PageHeader
        title={j.title}
        description={<span className="text-[15px] text-text/85">{j.companyName}{j.location ? ` · ${j.location}` : ""}</span>}
        actions={<>
          <form action={toggleShortlistAction}>
            <input type="hidden" name="id" value={j.id} /><input type="hidden" name="value" value={j.isShortlisted ? "0" : "1"} />
            <button className={buttonClass(j.isShortlisted ? "primary" : "secondary")}><Star size={14} fill={j.isShortlisted ? "currentColor" : "none"} />{j.isShortlisted ? "Shortlisted" : "Shortlist"}</button>
          </form>
          {app ? (
            <Link href={`/applications/${app.id}`} className={buttonClass("secondary")}><KanbanSquare size={14} />{APPLICATION_STATUSES[app.status as ApplicationStatus]}</Link>
          ) : (
            <form action={trackJobAction}><input type="hidden" name="jobId" value={j.id} /><button className={buttonClass("secondary")}><KanbanSquare size={14} />Track application</button></form>
          )}
          {company && <Link href={`/outreach/new?jobId=${j.id}`} className={buttonClass("secondary")}><PenLine size={14} />Write a message</Link>}
          <Link href={`/jobs/${j.id}/interview`} className={buttonClass("secondary")}>Interview prep</Link>
          {company && <Link href={`/companies/${company.id}#contacts`} className={buttonClass("secondary")}>Find contacts</Link>}
          {company?.website && <a href={company.website} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}><Globe size={14} />Company website</a>}
          {j.applicationUrl && <a href={j.applicationUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("primary")}>Apply on the original site<ExternalLink size={13} /></a>}
          {records.every((r) => r.sourceKey === "manual-import") && (
            <form action={deleteImportedJobAction}><input type="hidden" name="id" value={j.id} />
              <ConfirmSubmit message="Delete this imported job?"><Trash2 size={14} />Delete</ConfirmSubmit></form>
          )}
        </>}
      />

      <div className="mb-6 flex flex-wrap gap-1.5">
        <Badge tone="accent">{OPPORTUNITY_TYPES[j.opportunityType as OpportunityType] ?? j.opportunityType}</Badge>
        <VerificationBadge status={j.verificationStatus} />
        <SponsorshipBadge status={j.sponsorshipStatus} evidence={j.sponsorshipEvidence} />
        <MatchBadge score={match?.score ?? null} classification={match?.classification ?? null} />
        <EligibilityBadge status={elig.status} detail={elig.detail} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="space-y-6 lg:col-span-2">
          <MatchAnalysis m={match} jobId={j.id} />
          {company && <ApplicationSupport companyId={company.id} jobId={j.id} breakdown={match?.breakdown ?? null} />}
          <Card>
            <CardHeader title="Job description" description="As published by the source. Not edited or summarised." />
            <CardBody>
              {j.description ? <div className="whitespace-pre-wrap text-[14px] leading-relaxed">{j.description}</div>
                : <p className="text-sm text-muted">The source did not provide a description. Open the original listing to read it.</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Where this job was found" description="Every listing is kept, including duplicates from other sites." />
            <ul className="divide-y divide-border">
              {records.map((r) => (
                <li key={r.id} className="px-5 py-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{r.sourceName}</span>
                    {r.removedAt ? <Badge tone="danger">No longer listed since {formatDate(r.removedAt)}</Badge> : <Badge tone="success">Listed</Badge>}
                    {r.sourceUrl.startsWith("http") && (
                      <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-accent hover:underline">
                        {r.sourceKey === "remoteok" ? "View on Remote OK" : "View original listing"}<ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    First found {formatDateTime(r.fetchedAt)}{r.lastSeenAt ? ` · last seen ${formatDateTime(r.lastSeenAt)}` : ""}{r.externalId && !r.externalId.startsWith("http") ? ` · source ID ${r.externalId}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Key facts" />
            <CardBody>
              <dl className="grid grid-cols-2 gap-4">
                <Fact label="Employer" value={j.companyName} />
                <Fact label="Location" value={place || j.location || (j.isRemote ? "Remote" : null)} />
                <Fact label="Work arrangement" value={j.workArrangement} />
                <Fact label="Employment type" value={j.employmentType} />
                <Fact label="Salary" value={salary} state="not_disclosed" />
                <Fact label="Department" value={j.department} />
                <Fact label="Posted" value={j.postedAt ? <span title={j.postedAtField ?? undefined}>{formatDate(j.postedAt)} <span className="text-muted">({relativeDate(j.postedAt)})</span></span> : null} />
                <Fact label="Closing date" value={j.deadline ? formatDate(j.deadline) : null} />
                <Fact label="Seniority (as stated)" value={j.seniority} />
                <Fact label="Discovered" value={formatDate(j.discoveredAt)} />
              </dl>
              {j.postedAtField && <p className="mt-3 text-xs text-muted">Posting date source: {j.postedAtField}. Indexing or update dates are never used as the posting date.</p>}
              {inr && j.salaryCurrency !== "INR" && (
                <p className="mt-2 text-[13px]">
                  ≈ ₹{[inr.minInr, inr.maxInr].filter(Boolean).map((v) => formatLakh(v!)).join("–")}{inr.periodKnown ? " a year" : ""}
                  <span className="block text-xs text-muted">Converted at {inr.rate.toFixed(2)} INR per {j.salaryCurrency}{inr.annualised ? ", annualised from the stated period" : ""}{!inr.periodKnown ? "; pay period not stated" : ""}. Source: {inr.source}.</span>
                </p>
              )}
              {j.salaryState === "disclosed" && j.salaryText && j.salaryMin !== null && <p className="mt-1 text-xs text-muted">As written: “{j.salaryText}”</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Employment eligibility" description="Separate from the match score." />
            <CardBody className="space-y-2 text-sm">
              <EligibilityBadge status={elig.status} />
              <p className="text-[13px] text-muted">{elig.detail}</p>
              <div className="border-t border-border pt-2">
                <p className="mb-1 text-xs text-muted">What the listing says about sponsorship</p>
                <SponsorshipBadge status={j.sponsorshipStatus} evidence={j.sponsorshipEvidence} />
                {j.sponsorshipEvidence
                  ? <blockquote className="mt-1.5 border-l-2 border-border-strong pl-3 text-[13px] text-muted">“{j.sponsorshipEvidence}”</blockquote>
                  : <p className="mt-1 text-[13px] text-muted">Nothing explicit. That is not a yes or a no.</p>}
              </div>
              {j.remoteRestrictions?.length ? <p className="text-[13px]">Remote applicants must be in: <strong>{j.remoteRestrictions.join(", ")}</strong></p> : null}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Verification" />
            <CardBody className="space-y-1 text-[13px]">
              <VerificationBadge status={j.verificationStatus} />
              <p className="text-muted">{j.lastVerifiedAt ? `Last checked ${formatDateTime(j.lastVerifiedAt)}.` : "Not checked against the employer's own system."}</p>
              <ReverifyButton id={j.id} action={reverifyJobAction} />
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
