import Link from "next/link";
import { connection } from "next/server";
import { Download, KanbanSquare } from "lucide-react";
import { listApplications, statusCounts, STATUS_ORDER } from "@/modules/applications/service";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/types/domain";
import { formatDate } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, EmptyState, Input, PageHeader, buttonClass } from "@/components/shared/ui";
import { EligibilityBadge, MatchBadge } from "@/components/jobs/status-badges";
import { ManualApplicationForm } from "@/components/applications/forms";
import { cn } from "@/lib/cn";
import { addManualAction, setStatusAction } from "./actions";

export const metadata = { title: "Application Tracker" };

export default async function ApplicationsPage({ searchParams }: PageProps<"/applications">) {
  await connection();
  const sp = await searchParams;
  const status = typeof sp.status === "string" && (STATUS_ORDER as string[]).includes(sp.status) ? sp.status : undefined;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const counts = statusCounts();
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const apps = listApplications({ status, q });
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <PageHeader title="Application Tracker" description="Every opportunity you are pursuing, from first look to outcome."
        actions={<a href="/api/applications/export" className={buttonClass("secondary")}><Download size={15} />Export CSV</a>} />

      <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
        <Link href="/applications" className={cn("shrink-0 rounded-md border px-2.5 py-1.5 text-[13px]", !status ? "border-accent bg-accent-soft text-accent" : "border-border hover:bg-surface-2")}>All <span className="tabular">{total}</span></Link>
        {STATUS_ORDER.map((s) => (
          <Link key={s} href={`/applications?status=${s}`} className={cn("shrink-0 rounded-md border px-2.5 py-1.5 text-[13px]", status === s ? "border-accent bg-accent-soft text-accent" : "border-border hover:bg-surface-2", !counts[s] && "opacity-60")}>
            {APPLICATION_STATUSES[s]} <span className="tabular">{counts[s]}</span>
          </Link>
        ))}
      </div>

      <Card className="mb-4">
        <CardHeader title="Track a role found elsewhere" description="For jobs in your list, use “Track application” on the job instead." />
        <CardBody><ManualApplicationForm action={addManualAction} /></CardBody>
      </Card>

      <form className="mb-3 flex gap-2" action="/applications">
        {status && <input type="hidden" name="status" value={status} />}
        <Input name="q" defaultValue={q} placeholder="Search employer or title" className="max-w-xs" aria-label="Search applications" />
        <button className={buttonClass("secondary")}>Search</button>
      </form>

      <Card>
        {apps.length === 0 ? <EmptyState icon={<KanbanSquare size={28} />} title={total ? "Nothing in this view" : "No applications yet"}>{total ? "Choose another status." : "Open a job you like and press “Track application”."}</EmptyState> : (
          <ul className="divide-y divide-border">
            {apps.map((a) => {
              const due = a.followUpAt && a.followUpAt.slice(0, 10) <= today;
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/applications/${a.id}`} className="font-medium hover:underline">{a.jobTitle}</Link>
                    <p className="text-[13px] text-muted">{a.employerName}{a.dateApplied ? ` · applied ${formatDate(a.dateApplied)}` : ""}{a.contactName ? ` · contact: ${a.contactName}` : ""}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {a.score !== null && <MatchBadge score={a.score} classification={a.cls} />}
                      {a.eligibility && <EligibilityBadge status={a.eligibility} />}
                      {a.followUpAt && <Badge tone={due ? "warning" : "neutral"}>Follow up {due ? "due" : ""} {formatDate(a.followUpAt)}</Badge>}
                    </div>
                  </div>
                  <form action={setStatusAction} className="flex items-center gap-1.5">
                    <input type="hidden" name="id" value={a.id} />
                    <select name="status" defaultValue={a.status} aria-label="Status" className="h-8 rounded-md border border-border-strong bg-surface px-2 text-[13px]">
                      {STATUS_ORDER.map((s) => <option key={s} value={s}>{APPLICATION_STATUSES[s as ApplicationStatus]}</option>)}
                    </select>
                    <button className={buttonClass("secondary", "sm")}>Update</button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
