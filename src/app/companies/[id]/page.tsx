import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, ExternalLink, Globe, Mail, Phone, Send, Star, Trash2, Users as Linkedin } from "lucide-react";
import { companyBoards, companyJobs, getCompanyDetail } from "@/modules/company-intelligence/service";
import { contactHistory, linkedinSearchLinks, listContacts } from "@/modules/company-intelligence/contacts";
import { companyInteractions } from "@/modules/applications/service";
import { listDrafts } from "@/modules/outreach/service";
import { PURPOSES, type Channel } from "@/modules/outreach/generate";
import { countryName } from "@/lib/countries";
import { formatDate, formatDateTime } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, PageHeader, buttonClass } from "@/components/shared/ui";
import { ConfirmSubmit } from "@/components/shared/confirm-submit";
import { CONTACT_KIND_LABEL, ContactStatusBadge, IntegrationBadge, OpportunityBadge } from "@/components/companies/badges";
import { CompanyEditForm, ContactChecks, ContactForm, ResearchPanel } from "@/components/companies/company-forms";
import { EligibilityBadge, MatchBadge, VerificationBadge } from "@/components/jobs/status-badges";
import {
  addContactAction, contactCheckAction, deleteCompanyAction, deleteContactAction, researchCompanyAction, searchWikidataAction,
  toggleCompanyFlagAction, updateCompanyAction,
} from "../actions";

export const metadata = { title: "Company" };

const CONTACT_GROUPS = [
  { title: "Verified", hint: "found on the employer's own website", statuses: ["verified_official_site", "official_contact_form"] },
  { title: "Publicly listed", hint: "found on a public page or added by you; not confirmed on the employer's site", statuses: ["public_professional", "public_linkedin", "unverified", "none_found"] },
];

function Source({ src }: { src?: string }) {
  if (!src) return null;
  return src.startsWith("http")
    ? <a href={src} target="_blank" rel="noopener noreferrer" className="ml-1 text-[11px] text-muted hover:text-accent hover:underline" title={src}>source</a>
    : <span className="ml-1 text-[11px] text-muted">({src})</span>;
}

function Fact({ label, value, src }: { label: string; value: React.ReactNode; src?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm">{value ?? <span className="text-muted">Not found</span>}{value ? <Source src={src} /> : null}</dd>
    </div>
  );
}

export default async function CompanyPage({ params }: PageProps<"/companies/[id]">) {
  await connection();
  const { id } = await params;
  const c = getCompanyDetail(id);
  if (!c) notFound();
  const prov = c.provenance ?? {};
  const jobs = companyJobs(id);
  const boards = companyBoards(id);
  const contacts = listContacts(id).map((k) => ({ ...k, history: contactHistory(k.id) }));
  const opp = c.opportunity;
  const interactions = companyInteractions(id);
  const drafts = listDrafts({ companyId: id });
  const flag = (name: "isShortlisted" | "isOutreachTarget", on: boolean, label: [string, string], icon: React.ReactNode) => (
    <form action={toggleCompanyFlagAction}>
      <input type="hidden" name="id" value={c.id} /><input type="hidden" name="flag" value={name} /><input type="hidden" name="value" value={on ? "0" : "1"} />
      <button className={buttonClass(on ? "primary" : "secondary")}>{icon}{on ? label[1] : label[0]}</button>
    </form>
  );

  return (
    <>
      <Link href="/companies" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text"><ArrowLeft size={14} />Explore Companies</Link>
      <PageHeader
        title={c.name}
        description={<span className="flex flex-wrap items-center gap-2"><OpportunityBadge type={opp.type} />{c.companyType && <Badge>{c.companyType}</Badge>}{c.researchedAt ? <span className="text-xs">Researched {formatDateTime(c.researchedAt)}</span> : <span className="text-xs">Not researched yet</span>}</span>}
        actions={<>
          {c.website && <a href={c.website} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}><Globe size={14} />Website</a>}
          {c.careersUrl && <a href={c.careersUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>Careers page<ExternalLink size={12} /></a>}
          {c.jobSearchUrl && c.jobSearchUrl !== c.careersUrl && <a href={c.jobSearchUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>Job search<ExternalLink size={12} /></a>}
          {c.linkedinUrl && <a href={c.linkedinUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}><Linkedin size={14} />LinkedIn</a>}
          {flag("isShortlisted", c.isShortlisted, ["Shortlist", "Shortlisted"], <Star size={14} fill={c.isShortlisted ? "currentColor" : "none"} />)}
          {flag("isOutreachTarget", c.isOutreachTarget, ["Mark for direct outreach", "Outreach target"], <Send size={14} />)}
          <Link href={`/outreach/new?companyId=${c.id}&purpose=${opp.type === "advertised" ? "recruiter_intro" : "speculative"}`} className={buttonClass("primary")}>Write a message</Link>
        </>}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Opportunity" description="How this employer fits your search (spec types A–D)." />
            <CardBody className="space-y-3 text-sm">
              <OpportunityBadge type={opp.type} />
              {opp.reasons.length ? <ul className="list-disc space-y-1 pl-5 text-[13px]">{opp.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
                : <p className="text-[13px] text-muted">No clear link to your search yet. Research the employer or shortlist it to track it.</p>}
              {opp.type && opp.type !== "advertised" && opp.suggestedRoles.length > 0 && (
                <div>
                  <p className="text-[13px] font-medium">Roles you could ask about <Badge tone="warning">Suggestions — not advertised vacancies</Badge></p>
                  <p className="mt-1 text-[13px] text-muted">{opp.suggestedRoles.join(" · ")}</p>
                </div>
              )}
              {opp.type && opp.type !== "advertised" && (
                <div>
                  <p className="text-[13px] font-medium">Suggested approach</p>
                  <ol className="mt-1 list-decimal space-y-1 pl-5 text-[13px]">{opp.approach.map((a) => <li key={a}>{a}</li>)}</ol>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Research" />
            <CardBody className="space-y-4">
              <ResearchPanel companyId={c.id} hasWebsite={!!c.website} companyName={c.name} research={researchCompanyAction} searchByName={searchWikidataAction} />
              {c.researchLog && c.researchLog.length > 0 && (
                <details className="text-sm">
                  <summary className="cursor-pointer text-muted hover:text-text">Pages checked in the last research ({c.researchLog.length})</summary>
                  <ul className="mt-2 space-y-1 text-xs">{c.researchLog.map((l, i) => <li key={i}><span className="font-mono">{l.url}</span> — {l.outcome}</li>)}</ul>
                </details>
              )}
            </CardBody>
          </Card>

          <Card>
            <div id="contacts" className="scroll-mt-20" />
            <CardHeader title="Recruitment contacts" description="Only legitimate, publicly listed channels. Every entry shows where it came from and when it was checked." />
            <CardBody className="space-y-4">
              {contacts.length === 0 && (
                <p className="text-sm text-muted">{c.contactsCheckedAt ? `No public contact identified (checked ${formatDate(c.contactsCheckedAt)}). Use the careers page or LinkedIn links below.` : "Not checked yet — run “Research this employer”."}</p>
              )}
              {CONTACT_GROUPS.map((g) => {
                const items = contacts.filter((k) => g.statuses.includes(k.verificationStatus));
                if (!items.length) return null;
                return (
                  <div key={g.title}>
                    <p className="mb-1 text-[13px] font-medium">{g.title} <span className="font-normal text-muted">· {g.hint}</span></p>
                    <ul className="divide-y divide-border rounded-md border border-border">
                      {items.map((k) => (
                    <li key={k.id} className="space-y-1.5 px-3 py-2.5 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        {k.email ? <Mail size={14} className="text-muted" /> : k.phone ? <Phone size={14} className="text-muted" /> : k.linkedinUrl ? <Linkedin size={14} className="text-muted" /> : <Globe size={14} className="text-muted" />}
                        <span className="font-medium">{k.name ?? CONTACT_KIND_LABEL[k.kind] ?? k.kind}</span>
                        {k.position && <span className="text-muted">{k.position}</span>}
                        <ContactStatusBadge status={k.verificationStatus} />
                        <form action={deleteContactAction} className="ml-auto"><input type="hidden" name="id" value={k.id} /><button className="text-muted hover:text-danger" aria-label="Delete contact"><Trash2 size={13} /></button></form>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
                        {k.email && <span className="font-mono">{k.email}</span>}
                        {k.phone && <span className="font-mono">{k.phone}</span>}
                        {k.contactFormUrl && <a href={k.contactFormUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Open contact form</a>}
                        {k.linkedinUrl && <a href={k.linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">LinkedIn profile</a>}
                      </div>
                      <p className="text-xs text-muted">
                        {CONTACT_KIND_LABEL[k.kind] ?? k.kind}{k.sourceUrl?.startsWith("http") && <> · source: <a href={k.sourceUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">{k.sourceUrl.replace(/^https?:\/\//, "").slice(0, 70)}</a></>}{k.dateChecked && ` · checked ${formatDate(k.dateChecked)}`}
                      </p>
                      <ContactChecks id={k.id} hasEmail={!!k.email} hasSource={!!k.sourceUrl?.startsWith("http")} action={contactCheckAction} />
                      {k.history.length > 0 && (
                        <details className="text-xs text-muted"><summary className="cursor-pointer">Verification history ({k.history.length})</summary>
                          <ul className="mt-1 space-y-0.5">{k.history.map((h) => <li key={h.id}>{formatDateTime(h.checkedAt)} — {h.method.replace(/_/g, " ")}: {h.notes}</li>)}</ul>
                        </details>
                      )}
                    </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
              {(c.contactsCheckedAt || contacts.length > 0) && (() => {
                const missing = [
                  !contacts.some((k) => k.kind === "recruitment_email") && "recruitment email address",
                  !contacts.some((k) => k.kind === "contact_form") && "official contact form",
                  !contacts.some((k) => k.kind === "person") && "named recruiter or hiring manager",
                ].filter(Boolean) as string[];
                return missing.length ? (
                  <p className="text-[13px] text-muted"><span className="font-medium text-text">Unavailable:</span> no {missing.join(", no ")} published on the pages checked. Addresses are never guessed.</p>
                ) : null;
              })()}
              <div>
                <p className="mb-1.5 text-[13px] font-medium">Find people on LinkedIn yourself</p>
                <div className="flex flex-wrap gap-1.5">
                  {linkedinSearchLinks(c.name, c.linkedinUrl).map((l) => <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md border border-border-strong px-2 py-1 text-[13px] hover:bg-surface-2">{l.label}<ExternalLink size={11} className="text-muted" /></a>)}
                </div>
                <p className="mt-1 text-xs text-muted">Opens LinkedIn in your browser. This app never reads LinkedIn — add people you find below with their public profile link.</p>
              </div>
              <details>
                <summary className="cursor-pointer text-[13px] font-medium">Add a contact you found</summary>
                <div className="mt-3"><ContactForm action={addContactAction} companyId={c.id} /></div>
              </details>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Interaction history" description="Messages you sent, replies, calls and status changes with this employer." />
            <CardBody className="space-y-3">
              {interactions.length ? (
                <ol className="space-y-2 border-l border-border pl-4 text-sm">
                  {interactions.slice(0, 30).map((x) => <li key={x.id}><p className="text-xs text-muted">{formatDateTime(x.occurredAt)} · {x.type}</p><p>{x.summary}</p></li>)}
                </ol>
              ) : <p className="text-sm text-muted">No interactions recorded yet.</p>}
              {drafts.length > 0 && (
                <div>
                  <p className="mb-1 text-[13px] font-medium">Drafts</p>
                  <ul className="space-y-1 text-[13px]">{drafts.map((d) => <li key={d.id}><Link className="text-accent hover:underline" href={`/outreach/${d.id}`}>{PURPOSES[d.channel as Channel]?.[d.purpose] ?? d.purpose}</Link> <span className="text-xs text-muted">· {d.status === "sent_manually" ? "sent by you" : d.status} · {formatDate(d.updatedAt)}</span></li>)}</ul>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Current vacancies in your list" description={boards.length ? `Searched through ${boards.length} employer job board${boards.length > 1 ? "s" : ""}.` : "From your searches and imports."} />
            {jobs.length === 0 ? <CardBody><p className="text-sm text-muted">No vacancies from this employer in your list.{boards.some((b) => (b.jobCount ?? 0) > 0) ? ` Its job board had ${boards.reduce((a, b) => a + (b.jobCount ?? 0), 0)} open postings at the last check, none matching your search.` : ""}</p></CardBody> : (
              <ul className="divide-y divide-border">
                {jobs.map((j) => (
                  <li key={j.id} className="flex flex-wrap items-center gap-2 px-5 py-2.5 text-sm">
                    <Link href={`/jobs/${j.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{j.title}</Link>
                    <span className="text-xs text-muted">{j.location}</span>
                    <MatchBadge score={j.score} classification={j.cls} />
                    <EligibilityBadge status={j.eligibilityStatus} />
                    <VerificationBadge status={j.verificationStatus} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Company profile" description="Each fact links to its source." />
            <CardBody>
              <dl className="space-y-3">
                <Fact label="What they do" value={c.description} src={prov.description} />
                <Fact label="Industry" value={c.industry} src={prov.industry} />
                <Fact label="Type" value={c.companyType} src={prov.companyType} />
                <Fact label="Headquarters" value={c.headquarters} src={prov.headquarters} />
                <Fact label="Countries of operation" value={c.countries?.length ? c.countries.map(countryName).join(", ") : null} src={prov.countries} />
                <Fact label="Size" value={c.sizeText} src={prov.sizeText} />
                <Fact label="Founded" value={c.foundedYear} src={prov.foundedYear} />
                <Fact label="How vacancies are found" value={<span className="inline-flex flex-wrap items-center gap-1.5"><IntegrationBadge method={c.integrationMethod} platform={c.recruitmentPlatform} />{c.recruitmentPlatform && <span className="text-[13px]">{c.recruitmentPlatform}</span>}</span>} src={prov.recruitmentPlatform} />
                <Fact label="Graduate and entry-level programmes" value={c.programmes?.length ? c.programmes.join("; ") : null} src={prov.programmes} />
                <Fact label="Wikidata" value={c.wikidataId ? <a className="text-accent hover:underline" href={`https://www.wikidata.org/wiki/${c.wikidataId}`} target="_blank" rel="noopener noreferrer">{c.wikidataId}</a> : null} />
              </dl>
              {prov.companyType && <p className="mt-3 text-xs text-muted">Company type is inferred, not stated by the company.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Edit details" />
            <CardBody><CompanyEditForm action={updateCompanyAction} c={c} /></CardBody>
          </Card>
          {jobs.length === 0 && (
            <form action={deleteCompanyAction}><input type="hidden" name="id" value={c.id} />
              <ConfirmSubmit message={`Remove ${c.name} and its contacts from your list?`}><Trash2 size={14} />Remove employer</ConfirmSubmit></form>
          )}
        </div>
      </div>
    </>
  );
}
