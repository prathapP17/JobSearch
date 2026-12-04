import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, ExternalLink, PenLine, Trash2 } from "lucide-react";
import { getApplication, STATUS_ORDER } from "@/modules/applications/service";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/types/domain";
import { PURPOSES, type Channel } from "@/modules/outreach/generate";
import { formatDate, formatDateTime } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, Notice, PageHeader, buttonClass } from "@/components/shared/ui";
import { ConfirmSubmit } from "@/components/shared/confirm-submit";
import { CONTACT_KIND_LABEL } from "@/components/companies/badges";
import { ApplicationDetailsForm, InteractionForm, InterviewForm } from "@/components/applications/forms";
import {
  addInteractionAction, addInterviewAction, deleteApplicationAction, deleteInterviewAction, interviewOutcomeAction, setStatusAction, updateApplicationAction,
} from "../actions";

export const metadata = { title: "Application" };

const DIRECTION: Record<string, string> = { outbound: "You →", inbound: "← Them", internal: "Note" };

export default async function ApplicationPage({ params, searchParams }: PageProps<"/applications/[id]">) {
  await connection();
  const { id } = await params;
  const sp = await searchParams;
  const d = getApplication(id);
  if (!d) notFound();
  const { application: a, job, interactions, interviews, drafts, contacts } = d;
  const contactOptions = contacts.filter((k) => k.kind !== "phone").map((k) => ({ id: k.id, label: [k.name ?? CONTACT_KIND_LABEL[k.kind], k.email].filter(Boolean).join(" · ") }));
  const idx = STATUS_ORDER.indexOf(a.status as ApplicationStatus);

  return (
    <>
      <Link href="/applications" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text"><ArrowLeft size={14} />Application Tracker</Link>
      {sp.existing && <div className="mb-4"><Notice tone="info">You were already tracking this job — here is the existing record. Duplicate applications are prevented.</Notice></div>}
      <PageHeader
        title={a.jobTitle}
        description={<span>{a.companyId ? <Link className="hover:underline" href={`/companies/${a.companyId}`}>{a.employerName}</Link> : a.employerName}{a.dateDiscovered ? ` · discovered ${formatDate(a.dateDiscovered)}` : ""}{a.dateApplied ? ` · applied ${formatDate(a.dateApplied)}` : ""}</span>}
        actions={<>
          {job && <Link href={`/jobs/${job.id}`} className={buttonClass("secondary")}>Job details</Link>}
          {job && <Link href={`/jobs/${job.id}/interview`} className={buttonClass("secondary")}>Interview prep</Link>}
          {a.applicationUrl && <a href={a.applicationUrl} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary")}>Application page<ExternalLink size={12} /></a>}
          {a.companyId && <Link href={`/outreach/new?companyId=${a.companyId}${job ? `&jobId=${job.id}` : ""}`} className={buttonClass("primary")}><PenLine size={14} />Write a message</Link>}
        </>}
      />

      <Card className="mb-6">
        <CardBody>
          <form action={setStatusAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={a.id} />
            <span className="text-sm font-medium">Status</span>
            <div className="flex flex-wrap gap-1">
              {STATUS_ORDER.map((s, i) => (
                <button key={s} name="status" value={s}
                  className={`rounded-md border px-2 py-1 text-[12.5px] ${s === a.status ? "border-accent bg-accent text-accent-text" : i < idx && !["rejected", "withdrawn", "archived"].includes(s) ? "border-accent/40 bg-accent-soft text-accent" : "border-border hover:bg-surface-2"}`}>
                  {APPLICATION_STATUSES[s]}
                </button>
              ))}
            </div>
          </form>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Timeline" description="Every interaction and status change, newest first." />
            <CardBody className="space-y-4">
              {interactions.length ? (
                <ol className="space-y-3 border-l border-border pl-4">
                  {interactions.map((x) => (
                    <li key={x.id} className="text-sm">
                      <p className="text-xs text-muted">{formatDateTime(x.occurredAt)} · {x.type} · {DIRECTION[x.direction] ?? x.direction}</p>
                      <p>{x.summary}</p>
                      {x.content && <details className="mt-1 text-[13px]"><summary className="cursor-pointer text-muted">Show content</summary><pre className="mt-1 whitespace-pre-wrap font-sans">{x.content}</pre></details>}
                    </li>
                  ))}
                </ol>
              ) : <p className="text-sm text-muted">No interactions yet.</p>}
              <details><summary className="cursor-pointer text-[13px] font-medium">Record an interaction</summary><div className="mt-3"><InteractionForm action={addInteractionAction} id={a.id} contacts={contactOptions} /></div></details>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Interviews" />
            <CardBody className="space-y-4">
              {interviews.length ? (
                <ul className="space-y-3">
                  {interviews.map((iv) => (
                    <li key={iv.id} className="rounded-md border border-border p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{iv.scheduledAt ? formatDateTime(iv.scheduledAt) : "Date not set"}</span>
                        {iv.format && <Badge>{iv.format}</Badge>}
                        {iv.interviewers && <span className="text-muted">with {iv.interviewers}</span>}
                        <form action={deleteInterviewAction} className="ml-auto"><input type="hidden" name="interviewId" value={iv.id} /><input type="hidden" name="applicationId" value={a.id} /><button className="text-muted hover:text-danger" aria-label="Delete interview"><Trash2 size={13} /></button></form>
                      </div>
                      {iv.notes && <p className="mt-1 text-[13px] text-muted">{iv.notes}</p>}
                      <form action={interviewOutcomeAction} className="mt-2 flex gap-2">
                        <input type="hidden" name="interviewId" value={iv.id} /><input type="hidden" name="applicationId" value={a.id} />
                        <input name="outcome" defaultValue={iv.outcome ?? ""} placeholder="Outcome / reflections" className="h-8 flex-1 rounded-md border border-border-strong bg-surface px-2 text-[13px]" aria-label="Interview outcome" />
                        <button className={buttonClass("secondary", "sm")}>Save</button>
                      </form>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">No interviews recorded.</p>}
              <details><summary className="cursor-pointer text-[13px] font-medium">Add an interview</summary><div className="mt-3"><InterviewForm action={addInterviewAction} id={a.id} /></div></details>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Messages and cover letters" />
            <CardBody>
              {drafts.length ? (
                <ul className="divide-y divide-border text-sm">
                  {drafts.map((x) => (
                    <li key={x.id} className="flex flex-wrap items-center gap-2 py-2">
                      <Link href={`/outreach/${x.id}`} className="font-medium hover:underline">{PURPOSES[x.channel as Channel]?.[x.purpose] ?? x.purpose}</Link>
                      <Badge tone={x.status === "sent_manually" ? "success" : x.status === "copied" ? "info" : "neutral"}>{x.status === "sent_manually" ? `Sent by you ${x.sentAt ? formatDate(x.sentAt) : ""}` : x.status === "copied" ? "Copied" : "Draft"}</Badge>
                      <span className="ml-auto text-xs text-muted">{formatDate(x.updatedAt)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">No messages yet.</p>}
              {a.companyId && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={`/outreach/new?companyId=${a.companyId}${job ? `&jobId=${job.id}` : ""}&channel=email`} className={buttonClass("secondary", "sm")}>Email</Link>
                  <Link href={`/outreach/new?companyId=${a.companyId}${job ? `&jobId=${job.id}` : ""}&channel=linkedin`} className={buttonClass("secondary", "sm")}>LinkedIn message</Link>
                  <Link href={`/outreach/new?companyId=${a.companyId}${job ? `&jobId=${job.id}` : ""}&channel=cover_letter`} className={buttonClass("secondary", "sm")}>Cover letter</Link>
                </div>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <CardBody><ApplicationDetailsForm action={updateApplicationAction} a={a} contacts={contactOptions} /></CardBody>
          </Card>
          <form action={deleteApplicationAction}><input type="hidden" name="id" value={a.id} />
            <ConfirmSubmit message="Stop tracking this application? Its timeline and interviews will be deleted."><Trash2 size={14} />Stop tracking</ConfirmSubmit></form>
        </div>
      </div>
    </>
  );
}
