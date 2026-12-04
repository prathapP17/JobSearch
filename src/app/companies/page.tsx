import Link from "next/link";
import { ensureScoresCurrent } from "@/modules/job-intelligence/service";
import { connection } from "next/server";
import { Building2, Star } from "lucide-react";
import { listCompanies } from "@/modules/company-intelligence/service";
import { COMPANY_TYPES } from "@/modules/company-intelligence/classify";
import { DISCOVERY_INDUSTRIES } from "@/services/wikidata";
import { getActiveSearchProfile, getJobPreference } from "@/modules/preferences/service";
import { OPPORTUNITY_TYPES } from "@/types/domain";
import { countryName } from "@/lib/countries";
import { Badge, Card, CardBody, CardHeader, EmptyState, Input, PageHeader, Select, buttonClass } from "@/components/shared/ui";
import { IntegrationBadge, OpportunityBadge } from "@/components/companies/badges";
import { AddCompanyForm, DiscoverPanel, PrioritySelect } from "@/components/companies/company-forms";
import { addCompanyAction, addDiscoveredAction, discoverAction, setPriorityAction, toggleCompanyFlagAction } from "./actions";

export const metadata = { title: "Explore Companies" };

export default async function CompaniesPage({ searchParams }: PageProps<"/companies">) {
  await connection();
  ensureScoresCurrent();
  const sp = await searchParams;
  const g = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const all = listCompanies({ includeDisabled: true });
  const enabled = g("enabled") === "1" || g("enabled") === "0" ? (g("enabled") as "1" | "0") : undefined;
  const companies = listCompanies({ q: g("q"), type: g("type"), opportunity: g("opportunity"), shortlisted: g("shortlisted") === "1", method: g("method"), enabled, includeDisabled: true });
  const auto = all.filter((c) => c.integrationMethod === "ats_api" && c.isEnabled).length;
  const criteria = getActiveSearchProfile().criteria;
  const seedCountries = criteria.preferredCountries.length ? criteria.preferredCountries.slice(0, 5)
    : !criteria.worldwide && criteria.includeCountries.length ? criteria.includeCountries.slice(0, 5)
      : [...getJobPreference().data.workAuthorisation.currentCountries, "AE", "SG"];

  return (
    <>
      <PageHeader title="Explore Companies" description="Employers you are tracking — with sourced facts, open roles, and legitimate ways to contact them. Set a priority, or switch an employer off to leave it out of searches and hidden opportunities." />

      <div className="mb-6 space-y-6">
        <Card>
          <CardHeader title="Discover employers" description="Find real companies by industry and country, then add the ones you want to research." />
          <CardBody>
            <DiscoverPanel industries={Object.fromEntries(Object.entries(DISCOVERY_INDUSTRIES).map(([k, v]) => [k, v.label]))}
              initialCountries={seedCountries} discover={discoverAction} add={addDiscoveredAction}
              existingQids={all.map((c) => c.wikidataId).filter((x): x is string => !!x)} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Add an employer" description="Any company you want to track, with or without a vacancy." />
          <CardBody><AddCompanyForm action={addCompanyAction} /></CardBody>
        </Card>
      </div>

      <form className="mb-3 flex flex-wrap gap-2" action="/companies">
        <Input name="q" defaultValue={g("q")} placeholder="Search employers" className="max-w-xs" aria-label="Search employers" />
        <Select name="type" defaultValue={g("type") ?? ""} className="max-w-56" aria-label="Company type">
          <option value="">All types</option>{COMPANY_TYPES.map((t) => <option key={t}>{t}</option>)}
        </Select>
        <Select name="opportunity" defaultValue={g("opportunity") ?? ""} className="max-w-72" aria-label="Opportunity type">
          <option value="">All opportunity types</option>{Object.entries(OPPORTUNITY_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <Select name="method" defaultValue={g("method") ?? ""} className="max-w-56" aria-label="How vacancies are found">
          <option value="">Any vacancy source</option><option value="ats_api">Searched automatically</option><option value="careers_page">Careers page only</option><option value="none">Not set</option>
        </Select>
        <Select name="enabled" defaultValue={g("enabled") ?? ""} className="max-w-40" aria-label="On or off">
          <option value="">On and off</option><option value="1">On</option><option value="0">Off</option>
        </Select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="shortlisted" value="1" defaultChecked={g("shortlisted") === "1"} />Shortlisted</label>
        <button className={buttonClass("secondary")}>Filter</button>
      </form>

      <Card>
        {companies.length === 0 ? <EmptyState icon={<Building2 size={28} />} title="No employers match">Add an employer or discover some above.</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-muted">
                <tr><th className="px-4 py-2 font-medium">Employer</th><th className="px-3 py-2 font-medium">Type</th><th className="px-3 py-2 font-medium">Vacancies via</th><th className="px-3 py-2 font-medium">Priority</th><th className="px-3 py-2 font-medium">Opportunity</th><th className="px-3 py-2 text-right font-medium">Open roles</th><th className="px-3 py-2 text-right font-medium">Contacts</th><th className="px-4 py-2" /></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {companies.map((c) => (
                  <tr key={c.id} className={c.isEnabled ? "align-top" : "align-top opacity-60"}>
                    <td className="px-4 py-2.5">
                      <Link href={`/companies/${c.id}`} className="font-medium hover:underline">{c.name}</Link>
                      <p className="text-xs text-muted">{[c.headquarters, (c.countries ?? []).slice(0, 4).map(countryName).join(", ")].filter(Boolean).join(" · ") || (c.researchedAt ? "Location not published" : "Not researched yet")}</p>
                    </td>
                    <td className="px-3 py-2.5 text-muted">{c.companyType ?? c.industry ?? "—"}</td>
                    <td className="px-3 py-2.5">
                      <IntegrationBadge method={c.integrationMethod} platform={c.recruitmentPlatform} />
                      {c.jobSearchUrl && <a href={c.jobSearchUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block text-xs text-accent hover:underline">Job search ↗</a>}
                    </td>
                    <td className="px-3 py-2.5"><PrioritySelect id={c.id} value={c.priority} action={setPriorityAction} /></td>
                    <td className="px-3 py-2.5"><OpportunityBadge type={c.opportunity.type} /></td>
                    <td className="tabular px-3 py-2.5 text-right">{c.signals.activeJobs}{c.signals.goodJobs ? <span className="text-success"> ({c.signals.goodJobs} fit)</span> : ""}</td>
                    <td className="tabular px-3 py-2.5 text-right">{c.signals.contactChannels.length || <span className="text-muted">{c.contactsCheckedAt ? "none found" : "—"}</span>}</td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex justify-end gap-1">
                      <form action={toggleCompanyFlagAction}>
                        <input type="hidden" name="id" value={c.id} /><input type="hidden" name="flag" value="isEnabled" /><input type="hidden" name="value" value={c.isEnabled ? "0" : "1"} />
                        <button className={buttonClass("ghost", "sm")} title={c.isEnabled ? "On: included in searches and hidden opportunities" : "Off: left out of searches and hidden opportunities"}>{c.isEnabled ? "Switch off" : "Switch on"}</button>
                      </form>
                      <form action={toggleCompanyFlagAction}>
                        <input type="hidden" name="id" value={c.id} /><input type="hidden" name="flag" value="isShortlisted" /><input type="hidden" name="value" value={c.isShortlisted ? "0" : "1"} />
                        <button className={buttonClass(c.isShortlisted ? "primary" : "ghost", "sm")} aria-label={c.isShortlisted ? "Remove from shortlist" : "Shortlist"}><Star size={13} fill={c.isShortlisted ? "currentColor" : "none"} /></button>
                      </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-2 text-xs text-muted"><Badge>{companies.length}</Badge> of {all.length} employers shown · {auto} searched automatically when you press Search Now (via their public job boards). To remove an employer, open it and use Remove.</p>
    </>
  );
}
