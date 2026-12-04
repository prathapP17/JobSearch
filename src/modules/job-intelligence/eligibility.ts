import type { EligibilityStatus, JobPreferenceData } from "@/types/domain";
import { remoteEligibility } from "@/modules/job-discovery/classify";
import { countryName } from "@/lib/countries";

/**
 * Employment eligibility, kept separate from the professional match score (spec §10.3).
 * Uses only your recorded work rights and what the listing explicitly states.
 */
export function assessEligibility(
  job: { country: string | null; isRemote: boolean; remoteRestrictions: string[] | null; sponsorshipStatus: string },
  auth: JobPreferenceData["workAuthorisation"],
  today = new Date(),
): { status: EligibilityStatus; detail: string } {
  const home = auth.currentCountries;
  const other = auth.otherAuthorisations.filter((o) => !o.validUntil || new Date(o.validUntil) >= today).map((o) => o.country);

  if (job.sponsorshipStatus === "citizenship_restricted") return { status: "restricted", detail: "The listing restricts the role to citizens or requires a security clearance." };

  if (job.isRemote && !job.country) {
    const accepted = home.some((c) => remoteEligibility(job.remoteRestrictions, c, countryName(c)) === "accepted");
    if (accepted) return { status: "remote_accepts_you", detail: `Applicants in ${home.map(countryName).join(", ")} are within the stated location requirement.` };
    if (job.remoteRestrictions?.length) return { status: "remote_restricted", detail: `The listing limits applicants to: ${job.remoteRestrictions.join(", ")}.` };
    return { status: "unknown", detail: "Remote role with no stated applicant-location requirement. Confirm it accepts applicants in India before applying." };
  }

  if (!job.country) return { status: "unknown", detail: "The job's country could not be determined from the listing." };
  if (home.includes(job.country)) return { status: "eligible_home", detail: `You hold work rights in ${countryName(job.country)}.` };
  if (other.includes(job.country)) return { status: "eligible_other", detail: `Based on the ${countryName(job.country)} authorisation recorded in your preferences.` };

  if (!auth.sponsorshipNeededElsewhere) return { status: "unknown", detail: "Your preferences say you may not need sponsorship here; confirm your work rights." };
  switch (job.sponsorshipStatus) {
    case "sponsorship_offered": return { status: "sponsorship_offered", detail: "The listing states visa sponsorship is available." };
    case "sponsorship_possible": return { status: "sponsorship_possible", detail: "The listing suggests sponsorship or relocation support may be possible. Confirm with the employer." };
    case "sponsorship_unavailable": return { status: "not_eligible", detail: "The listing states it will not sponsor or requires existing work rights." };
    default: return { status: "sponsorship_unconfirmed", detail: `You would need sponsorship for ${countryName(job.country)}, and the listing does not mention it. That is not a refusal — ask the employer.` };
  }
}
