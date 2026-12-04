import Link from "next/link";
import { connection } from "next/server";
import { History } from "lucide-react";
import { listSessions } from "@/modules/job-discovery/search-runner";
import { formatDateTime } from "@/lib/format";
import { Badge, Card, EmptyState, PageHeader } from "@/components/shared/ui";
import { SESSION_TONE } from "@/components/jobs/status-badges";

export const metadata = { title: "Search history" };


export default async function SessionsPage() {
  await connection();
  const sessions = listSessions(100);
  return (
    <>
      <PageHeader title="Search history" description="Every search you started, with an honest per-source report." />
      <Card>
        {!sessions.length ? <EmptyState icon={<History size={28} />} title="No searches yet">Start one from Find Jobs.</EmptyState> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs text-muted">
                <tr><th className="px-5 py-2 font-medium">Started</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Sources searched</th><th className="px-3 py-2 text-right font-medium">Matching</th><th className="px-3 py-2 text-right font-medium">New</th><th className="px-5 py-2 text-right font-medium">Duplicates</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sessions.map((s) => {
                  const auto = s.sourceResults.filter((r) => r.mode === "automated");
                  const ok = auto.filter((r) => r.status === "success" || r.status === "partial").length;
                  return (
                    <tr key={s.id}>
                      <td className="px-5 py-2.5"><Link className="font-medium hover:underline" href={`/jobs/sessions/${s.id}`}>{formatDateTime(s.startedAt)}</Link></td>
                      <td className="px-3 py-2.5"><Badge tone={SESSION_TONE[s.status] ?? "neutral"}>{s.status}</Badge></td>
                      <td className="tabular px-3 py-2.5 text-muted">{ok} of {auto.length} automated · {s.sourceResults.length - auto.length} link-only</td>
                      <td className="tabular px-3 py-2.5 text-right">{s.resultsCount}</td>
                      <td className="tabular px-3 py-2.5 text-right">{s.newCount}</td>
                      <td className="tabular px-5 py-2.5 text-right">{s.duplicatesRemoved}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
