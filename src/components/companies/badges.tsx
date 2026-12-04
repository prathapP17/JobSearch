import { CONTACT_VERIFICATION_STATUSES, OPPORTUNITY_TYPES, type ContactVerificationStatus, type OpportunityType } from "@/types/domain";
import { Badge, type Tone } from "@/components/shared/ui";

const OPP_TONE: Record<OpportunityType, Tone> = { advertised: "success", company_recruiting: "info", relevant_employer: "accent", speculative: "warning" };

export function OpportunityBadge({ type }: { type: OpportunityType | null }) {
  if (!type) return <Badge title="Not currently relevant to your search">Not classified</Badge>;
  return <Badge tone={OPP_TONE[type]}>{OPPORTUNITY_TYPES[type]}</Badge>;
}

const CONTACT_TONE: Record<ContactVerificationStatus, Tone> = {
  verified_official_site: "success", public_professional: "info", public_linkedin: "info", official_contact_form: "accent", unverified: "warning", none_found: "neutral",
};

export function ContactStatusBadge({ status }: { status: string }) {
  const s = status as ContactVerificationStatus;
  return <Badge tone={CONTACT_TONE[s] ?? "neutral"}>{CONTACT_VERIFICATION_STATUSES[s] ?? status}</Badge>;
}

export const CONTACT_KIND_LABEL: Record<string, string> = {
  recruitment_email: "Recruitment email", general_email: "General enquiries email", person: "Named contact",
  contact_form: "Official contact form", phone: "Telephone", linkedin: "LinkedIn profile",
};

export const INTEGRATION_METHOD: Record<string, { label: string; tone: Tone; hint: string }> = {
  ats_api: { label: "Searched automatically", tone: "success", hint: "Its public job board is searched when you press Search Now." },
  careers_page: { label: "Careers page", tone: "neutral", hint: "No public job API. Open its job search yourself and use Import a job." },
  manual: { label: "Manual", tone: "neutral", hint: "Track it by hand." },
};

export function IntegrationBadge({ method, platform }: { method: string | null; platform?: string | null }) {
  const m = method ? INTEGRATION_METHOD[method] : null;
  return <Badge tone={m?.tone ?? "neutral"} title={[m?.hint, platform ? `Platform: ${platform}` : null].filter(Boolean).join(" ")}>{m?.label ?? "Not set"}</Badge>;
}
