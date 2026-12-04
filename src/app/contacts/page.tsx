import Link from "next/link";
import { connection } from "next/server";
import { Users } from "lucide-react";
import { listContacts } from "@/modules/company-intelligence/contacts";
import { CONTACT_VERIFICATION_STATUSES } from "@/types/domain";
import { formatDate } from "@/lib/format";
import { Card, EmptyState, Notice, PageHeader, Select, buttonClass } from "@/components/shared/ui";
import { CONTACT_KIND_LABEL, ContactStatusBadge } from "@/components/companies/badges";
import { listDrafts } from "@/modules/outreach/service";
import { PURPOSES, type Channel } from "@/modules/outreach/generate";
import { Badge, CardHeader } from "@/components/shared/ui";
import { deleteDraftAction } from "@/app/outreach/actions";

export const metadata = { title: "Contacts & Outreach" };

export default async function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  await connection();
  const sp = await searchParams;
  const status = typeof sp.status === "string" ? sp.status : "";
  const all = listContacts();
  const contacts = status ? all.filter((c) => c.verificationStatus === status) : all;
  const drafts = listDrafts();
  return (
    <>
      <PageHeader title="Contacts & Outreach" description="Every recruitment contact you have, with its source and verification status." />
      <div className="mb-4"><Notice tone="info">Write messages from any job, employer or application (“Write a message”). Nothing is ever sent automatically — you copy each message and send it yourself.</Notice></div>

      <Card className="mb-6">
        <CardHeader title="Messages" description={`${drafts.length} draft${drafts.length === 1 ? "" : "s"} and sent message${drafts.length === 1 ? "" : "s"}`} />
        {drafts.length === 0 ? <p className="px-5 py-4 text-sm text-muted">No messages yet.</p> : (
          <ul className="divide-y divide-border">
            {drafts.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-2 px-5 py-2.5 text-sm">
                <Link href={`/outreach/${d.id}`} className="font-medium hover:underline">{PURPOSES[d.channel as Channel]?.[d.purpose] ?? d.purpose}</Link>
                <span className="text-muted">· {d.companyName}</span>
                <Badge tone={d.status === "sent_manually" ? "success" : d.status === "copied" ? "info" : "neutral"}>{d.status === "sent_manually" ? "Sent by you" : d.status === "copied" ? "Copied" : "Draft"}</Badge>
                {!!d.placeholders?.length && d.status !== "sent_manually" && <Badge tone="warning">{d.placeholders.length} to fill in</Badge>}
                <span className="ml-auto text-xs text-muted">{formatDate(d.updatedAt)}</span>
                <form action={deleteDraftAction}><input type="hidden" name="id" value={d.id} /><button className="text-xs text-muted hover:text-danger">Delete</button></form>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <form className="mb-3 flex gap-2" action="/contacts">
        <Select name="status" defaultValue={status} className="max-w-sm" aria-label="Verification status">
          <option value="">All statuses ({all.length})</option>
          {Object.entries(CONTACT_VERIFICATION_STATUSES).map(([k, v]) => <option key={k} value={k}>{v} ({all.filter((c) => c.verificationStatus === k).length})</option>)}
        </Select>
        <button className={buttonClass("secondary")}>Filter</button>
      </form>
      <Card>
        {contacts.length === 0 ? <EmptyState icon={<Users size={28} />} title="No contacts yet">Open an employer and run “Research this employer”, or add contacts you find yourself.</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-muted">
                <tr><th className="px-4 py-2 font-medium">Employer</th><th className="px-3 py-2 font-medium">Contact</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Source</th><th className="px-4 py-2 font-medium">Checked</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {contacts.map((k) => (
                  <tr key={k.id} className="align-top">
                    <td className="px-4 py-2.5">{k.companyId ? <Link href={`/companies/${k.companyId}#contacts`} className="font-medium hover:underline">{k.companyName}</Link> : "—"}</td>
                    <td className="px-3 py-2.5">
                      <p>{k.name ?? CONTACT_KIND_LABEL[k.kind] ?? k.kind}{k.position && <span className="text-muted"> · {k.position}</span>}</p>
                      <p className="font-mono text-xs">{k.email ?? k.phone ?? (k.contactFormUrl ? "Contact form" : k.linkedinUrl ? "LinkedIn profile" : "")}</p>
                    </td>
                    <td className="px-3 py-2.5"><ContactStatusBadge status={k.verificationStatus} /></td>
                    <td className="max-w-56 truncate px-3 py-2.5 text-xs">{k.sourceUrl?.startsWith("http") ? <a href={k.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">{k.sourceUrl.replace(/^https?:\/\//, "")}</a> : "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-muted">{k.dateChecked ? formatDate(k.dateChecked) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
