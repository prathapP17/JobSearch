import { ShieldCheck, ShieldQuestion, ShieldX, BadgeCheck, CircleDashed, CircleX } from "lucide-react";
import { ELIGIBILITY_STATUSES, SPONSORSHIP_STATUSES, VERIFICATION_STATUSES, type EligibilityStatus, type SponsorshipStatus, type VerificationStatus } from "@/types/domain";
import { Badge, type Tone } from "@/components/shared/ui";

const SPONSOR_TONE: Record<SponsorshipStatus, Tone> = {
  india_work_rights: "success", sponsorship_offered: "success", sponsorship_possible: "info", not_mentioned: "neutral",
  sponsorship_unavailable: "danger", citizenship_restricted: "danger", unknown: "neutral",
};

export function SponsorshipBadge({ status, evidence }: { status: string; evidence?: string | null }) {
  const s = status as SponsorshipStatus;
  const Icon = SPONSOR_TONE[s] === "success" ? ShieldCheck : SPONSOR_TONE[s] === "danger" ? ShieldX : ShieldQuestion;
  return (
    <Badge tone={SPONSOR_TONE[s] ?? "neutral"} title={evidence ? `From the listing: “${evidence}”` : "Eligibility based only on what the listing states"}>
      <Icon size={11} />{SPONSORSHIP_STATUSES[s] ?? status}
    </Badge>
  );
}

const VERIFY_TONE: Record<VerificationStatus, Tone> = {
  active_verified: "success", active_not_verified: "warning", expired: "danger", removed: "danger", verification_failed: "danger", unable_to_access: "neutral",
};
const VERIFY_HELP: Record<VerificationStatus, string> = {
  active_verified: "Listed on the employer's own job system when last checked",
  active_not_verified: "Seen on a job board or imported; not confirmed on the employer's own system",
  expired: "Past its closing date",
  removed: "No longer listed by the source when last checked",
  verification_failed: "Checking the listing failed",
  unable_to_access: "The listing could not be accessed",
};

export function VerificationBadge({ status }: { status: string }) {
  const s = status as VerificationStatus;
  const Icon = s === "active_verified" ? BadgeCheck : s === "active_not_verified" ? CircleDashed : CircleX;
  return <Badge tone={VERIFY_TONE[s] ?? "neutral"} title={VERIFY_HELP[s]}><Icon size={11} />{VERIFICATION_STATUSES[s] ?? status}</Badge>;
}

export const SESSION_TONE: Record<string, Tone> = { running: "info", completed: "success", partial: "warning", failed: "danger", cancelled: "neutral" };

const CLASS_TONE: Record<string, Tone> = {
  "Excellent Match": "success", "Strong Match": "success", "Potential Match": "info", "Stretch Opportunity": "warning", "Poor Match": "neutral",
};

/** Professional fit only — eligibility is shown separately by design. */
export function MatchBadge({ score, classification, large }: { score: number | null; classification: string | null; large?: boolean }) {
  if (score === null || !classification) return <Badge title="Not scored yet">Match: not scored</Badge>;
  return (
    <span className={`inline-flex items-center gap-1.5 ${large ? "text-base" : ""}`} title="Professional match score (0–100). Excludes visa eligibility.">
      <span className={`tabular rounded px-1.5 py-0.5 font-semibold ${large ? "text-lg" : "text-[13px]"} ${CLASS_TONE[classification] === "success" ? "bg-success-soft text-success" : CLASS_TONE[classification] === "info" ? "bg-info-soft text-info" : CLASS_TONE[classification] === "warning" ? "bg-warning-soft text-warning" : "bg-neutral-soft text-muted"}`}>{score}</span>
      <span className={`${large ? "text-sm" : "text-[12.5px]"} font-medium`}>{classification}</span>
    </span>
  );
}

const ELIG_TONE: Record<string, Tone> = {
  eligible_home: "success", eligible_other: "success", remote_accepts_you: "success", sponsorship_offered: "info", sponsorship_possible: "info",
  sponsorship_unconfirmed: "warning", not_eligible: "danger", restricted: "danger", remote_restricted: "danger", unknown: "neutral",
};

export function EligibilityBadge({ status, detail }: { status: string | null; detail?: string }) {
  const s = (status ?? "unknown") as EligibilityStatus;
  return <Badge tone={ELIG_TONE[s] ?? "neutral"} title={detail ?? "Employment eligibility — separate from the match score"}>{ELIGIBILITY_STATUSES[s] ?? s}</Badge>;
}

export function DataConfidenceBadge({ value }: { value: string | null }) {
  if (!value) return null;
  const tone: Tone = value === "high" ? "success" : value === "medium" ? "info" : "warning";
  return <Badge tone={tone} title="How much of the listing could be assessed against your profile">Data confidence: {value}</Badge>;
}
