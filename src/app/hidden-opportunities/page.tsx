import Link from "next/link";
import { ensureScoresCurrent } from "@/modules/job-intelligence/service";
import { connection } from "next/server";
import { Compass } from "lucide-react";
import { listCompanies } from "@/modules/company-intelligence/service";
import { OPPORTUNITY_TYPES, type OpportunityType } from "@/types/domain";
import { Badge, Card, CardBody, EmptyState, Notice, PageHeader, buttonClass } from "@/components/shared/ui";
import { OpportunityBadge } from "@/components/companies/badges";
import { cn } from "@/lib/cn";

export const metadata = { title: "Hidden Opportunities" };

const ORDER: OpportunityType[] = ["company_recruiting", "speculative", "relevant_employer"];

export default async function HiddenOpportunitiesPage({ searchParams }: PageProps<"/hidden-opportunities">) {
  await connection();
  ensureScoresCurrent();
  const sp = await searchParams;
  const filter = typeof sp.type === "string" && (ORDER as string[]).includes(sp.type) ? (sp.type as OpportunityType) : null;
  const all = listCompanies();
  const hidden = all.filter((c) => c.opportunity.type && c.opportunity.type !== "advertised");
  const shown = filter ? hidden.filter((c) => c.opportunity.type === filter) : hidden;
  const counts = Object.fromEntries(ORDER.map((t) => [t, hidden.filter((c) => c.opportunity.type === t).length]));
  const advertised = all.filter((c) => c.opportunity.type === "advertised").length;

  return (
    <>
      <PageHeader title="Hidden Opportunities" description="Employers worth approaching even though they have no advertised vacancy that fits you. Within each type, your priority employers come first, then those with realistic entry routes and international reach." />
      <div className="mb-4">
        <Notice tone="info">
          Suggested roles on this page are <strong>ideas for what to ask about — not advertised vacancies</strong>. {advertised} employer{advertised === 1 ? " has" : "s have"} confirmed vacancies that fit you — see <Link className="underline" href="/companies?opportunity=advertised">those employers</Link> or <Link className="underline" href="/jobs">Find Jobs</Link>.
        </Notice>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/hidden-opportunities" className={cn(buttonClass(filter ? "ghost" : "secondary", "sm"))}>All ({hidden.length})</Link>
        {ORDER.map((t) => <Link key={t} href={`/hidden-opportunities?type=${t}`} className={buttonClass(filter === t ? "secondary" : "ghost", "sm")}>{OPPORTUNITY_TYPES[t]} ({counts[t]})</Link>)}
      </div>

      {shown.length === 0 ? (
        <Card><EmptyState icon={<Compass size={28} />} title="No hidden opportunities yet">
          Shortlist employers, research them, or discover employers by industry on <Link className="underline" href="/companies">Explore Companies</Link>. Employers become relevant when they match your direction, operate where you can work, or run early-career programmes.
        </EmptyState></Card>
      ) : (
        <div className="space-y-3">
          {shown.sort((a, b) => ORDER.indexOf(a.opportunity.type!) - ORDER.indexOf(b.opportunity.type!) || b.opportunity.rank - a.opportunity.rank).map((c) => (
            <Card key={c.id}>
              <CardBody className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/companies/${c.id}`} className="text-[15px] font-semibold hover:underline">{c.name}</Link>
                  {c.companyType && <Badge>{c.companyType}</Badge>}
                  <span className="ml-auto"><OpportunityBadge type={c.opportunity.type} /></span>
                </div>
                <ul className="list-disc space-y-0.5 pl-5 text-[13px]">{c.opportunity.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                {c.opportunity.suggestedRoles.length > 0 && (
                  <p className="text-[13px]"><span className="text-muted">Could ask about (suggestion, not a vacancy): </span>{c.opportunity.suggestedRoles.join(" · ")}</p>
                )}
                {c.opportunity.rankReasons.length > 0 && <p className="text-xs text-muted">Listed higher because: {c.opportunity.rankReasons.join(" · ")}</p>}
                <p className="text-[13px] text-muted">First step: {c.opportunity.approach[0]}</p>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/companies/${c.id}`} className={buttonClass("secondary", "sm")}>Open employer</Link>
                  <Link href={`/companies/${c.id}#contacts`} className={buttonClass("secondary", "sm")}>Contacts ({c.signals.contactChannels.length})</Link>
                  {c.careersUrl && <a href={c.careersUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("ghost", "sm")}>Careers page</a>}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
