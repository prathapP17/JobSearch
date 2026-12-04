import Link from "next/link";
import { ExternalLink, MapPin, Star } from "lucide-react";
import type { JobListItem } from "@/modules/job-discovery/jobs-query";
import { countryName } from "@/lib/countries";
import { formatLakh, formatSalary, relativeDate } from "@/lib/format";
import { Badge, buttonClass } from "@/components/shared/ui";
import { DataConfidenceBadge, EligibilityBadge, MatchBadge, SponsorshipBadge, VerificationBadge } from "./status-badges";
import type { SalaryInInr } from "@/types/domain";
import { toggleShortlistAction } from "@/app/jobs/actions";

export function JobCard({ j }: { j: JobListItem }) {
  const salary = formatSalary(j);
  const inr: SalaryInInr | null = j.salaryInr ? JSON.parse(j.salaryInr) : null;
  const inrText = inr && j.salaryCurrency !== "INR" && (inr.minInr || inr.maxInr)
    ? `≈ ₹${[inr.minInr, inr.maxInr].filter(Boolean).map((v) => formatLakh(v!)).join("–")}${inr.periodKnown ? " / year" : ""}`
    : null;
  const place = [j.location, j.country && !j.location?.includes(countryName(j.country)) ? countryName(j.country) : null].filter(Boolean).join(" · ");
  return (
    <article className="rounded-lg border border-border bg-surface px-4 py-3.5">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="min-w-0 flex-1">
          <Link href={`/jobs/${j.id}`} className="text-[15px] font-semibold hover:underline">{j.title}</Link>
          <p className="text-sm text-text/85">{j.companyName}</p>
        </div>
        <MatchBadge score={j.matchScore} classification={j.matchClass} />
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1"><MapPin size={13} className="shrink-0" /><span className="line-clamp-1">{place || (j.isRemote ? "Remote" : "Location not stated")}{j.isRemote && place && !/remote/i.test(place) ? " · Remote" : ""}</span></span>
        <span className={salary ? "text-text/85" : ""}>
          {salary ?? "Salary: Not Disclosed"}
          {inrText && <span className="text-muted" title={`Converted at ${inr!.rate.toFixed(2)} INR per unit — ${inr!.source}`}> ({inrText})</span>}
        </span>
        <span title={j.postedAt ? new Date(j.postedAt).toISOString().slice(0, 10) : "The source did not publish a posting date"}>
          {j.postedAt ? `Posted ${relativeDate(j.postedAt)}` : "Posting date not found"}
        </span>
        <span>{j.employmentType ?? "Type not stated"}{j.workArrangement ? ` · ${j.workArrangement}` : ""}</span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <EligibilityBadge status={j.eligibilityStatus} />
        <SponsorshipBadge status={j.sponsorshipStatus} />
        <DataConfidenceBadge value={j.dataConfidence} />
        <VerificationBadge status={j.verificationStatus} />
        {j.remoteRestrictions?.length ? (
          <Badge tone="warning" title={`Applicant location requirement stated by the listing: ${j.remoteRestrictions.join(", ")}`}>
            Applicants in: {j.remoteRestrictions.slice(0, 4).join(", ")}{j.remoteRestrictions.length > 4 ? ` +${j.remoteRestrictions.length - 4} more` : ""}
          </Badge>
        ) : null}
        <span className="ml-auto text-xs text-muted" title="Where this job was found">{j.sources}{j.sourceCount > 1 ? ` (${j.sourceCount} listings)` : ""}</span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`/jobs/${j.id}`} className={buttonClass("secondary", "sm")}>View details</Link>
        <form action={toggleShortlistAction}>
          <input type="hidden" name="id" value={j.id} /><input type="hidden" name="value" value={j.isShortlisted ? "0" : "1"} />
          <button className={buttonClass(j.isShortlisted ? "primary" : "secondary", "sm")} aria-pressed={j.isShortlisted}>
            <Star size={13} fill={j.isShortlisted ? "currentColor" : "none"} />{j.isShortlisted ? "Shortlisted" : "Shortlist"}
          </button>
        </form>
        {j.companyId && <Link href={`/companies/${j.companyId}#contacts`} className={buttonClass("secondary", "sm")}>Find contacts</Link>}
        {j.companyId && <Link href={`/outreach/new?jobId=${j.id}`} className={buttonClass("secondary", "sm")}>Generate outreach</Link>}
        {j.applicationUrl ? (
          <a href={j.applicationUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}>Apply<ExternalLink size={12} /></a>
        ) : (
          <span className={buttonClass("ghost", "sm") + " cursor-not-allowed opacity-60"} title="No application link was provided by the source">No apply link</span>
        )}
      </div>
    </article>
  );
}
