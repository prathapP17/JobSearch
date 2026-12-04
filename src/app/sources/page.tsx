import { connection } from "next/server";
import { ExternalLink } from "lucide-react";
import { listSources } from "@/modules/preferences/service";
import { BOARD_PROVIDERS, listBoards } from "@/modules/job-discovery/boards";
import { CONNECTORS } from "@/connectors";
import { AddBoardForm } from "@/components/forms/add-board-form";
import { formatDateTime } from "@/lib/format";
import { INTEGRATION_STATUSES, type IntegrationStatus } from "@/types/domain";
import { Badge, Card, CardBody, CardHeader, Notice, PageHeader, buttonClass, type Tone } from "@/components/shared/ui";
import { AddSourceForm } from "@/components/forms/add-source-form";
import { addBoardAction, addSourceAction, deleteSourceAction, removeBoardAction, toggleBoardAction, toggleSourceAction } from "./actions";

export const metadata = { title: "Job Sources" };

const STATUS_TONE: Record<IntegrationStatus, Tone> = {
  fully_integrated: "success", public_api: "info", public_feed: "info", careers_page: "accent", search_link: "neutral",
  manual_import: "neutral", requires_auth: "warning", requires_api_credentials: "warning", restricted: "danger", unavailable: "danger",
};
const CATEGORY_LABEL: Record<string, string> = {
  job_board: "Job boards", government: "Government portals", remote: "Remote job boards", industry: "Industry-specific", ats: "Applicant tracking systems (per company)",
};

export default async function SourcesPage() {
  await connection();
  const sources = listSources();
  const boards = listBoards();
  const BOARD_TONE: Record<string, Tone> = { ok: "success", empty: "neutral", not_found: "danger", error: "warning", unchecked: "neutral" };
  const groups = Object.keys(CATEGORY_LABEL).map((k) => ({ key: k, items: sources.filter((s) => s.category === k) })).filter((g) => g.items.length);

  return (
    <>
      <PageHeader title="Job Sources" description={`${sources.length} sources. Status shows what each source offers; “Connector” shows whether this app can search it automatically yet.`} />
      <div className="mb-6">
        <Notice tone="info" title={`${CONNECTORS.length} automated connectors are working`}>
          Greenhouse, Lever, Ashby and SmartRecruiters (for the employer boards below), plus the Remote OK, Himalayas and We Work Remotely feeds.
          Sites without a permitted automated method — including LinkedIn, Indeed and Glassdoor — are offered only as external search links and manual import.
          Login walls, CAPTCHAs and anti-bot controls are never bypassed.
        </Notice>
      </div>

      <Card className="mb-6">
        <CardHeader title="Employer career boards" description={`${boards.length} employers searched through their own public job systems. Results from these are marked “Active – Verified”.`} />
        <CardBody className="border-b border-border">
          <AddBoardForm action={addBoardAction} />
          <p className="mt-2 text-xs text-muted">Works for employers whose careers site runs on Greenhouse, Lever, Ashby or SmartRecruiters (check the address of their job pages). Many large consulting firms use Workday or in-house systems with no public API — use Import a job for those.</p>
        </CardBody>
        <div className="max-h-[28rem] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 border-b border-border bg-surface text-left text-xs text-muted">
              <tr><th className="px-5 py-2 font-medium">Employer</th><th className="px-3 py-2 font-medium">System</th><th className="px-3 py-2 font-medium">Last check</th><th className="px-5 py-2 text-right font-medium">Use</th></tr>
            </thead>
            <tbody className="divide-y divide-border">
              {boards.map((b) => (
                <tr key={b.id} className={b.isEnabled ? "" : "opacity-60"}>
                  <td className="px-5 py-2">
                    <a href={b.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">{b.companyName}</a>
                    {b.industry && <span className="ml-2 text-xs text-muted">{b.industry}</span>}
                  </td>
                  <td className="px-3 py-2 text-muted">{BOARD_PROVIDERS[b.provider!]?.label} · {b.token}</td>
                  <td className="px-3 py-2">
                    <Badge tone={BOARD_TONE[b.status] ?? "neutral"} title={b.statusDetail ?? undefined}>
                      {b.status === "ok" ? `${b.jobCount} open postings` : b.status === "not_found" ? "Board not found" : b.status === "empty" ? "No open postings" : b.status === "error" ? "Error" : "Not checked yet"}
                    </Badge>
                    {b.lastCheckedAt && <span className="ml-2 text-xs text-muted">{formatDateTime(b.lastCheckedAt)}</span>}
                  </td>
                  <td className="px-5 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <form action={toggleBoardAction}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="enabled" value={b.isEnabled ? "0" : "1"} />
                        <button className={buttonClass(b.isEnabled ? "secondary" : "ghost", "sm")}>{b.isEnabled ? "Enabled" : "Disabled"}</button></form>
                      <form action={removeBoardAction}><input type="hidden" name="id" value={b.id} /><button className={buttonClass("ghost", "sm")}>Remove</button></form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="space-y-6">
        {groups.map((g) => (
          <Card key={g.key}>
            <CardHeader title={CATEGORY_LABEL[g.key]} description={`${g.items.length} sources`} />
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border text-left text-xs text-muted">
                  <tr><th className="px-5 py-2 font-medium">Source</th><th className="px-3 py-2 font-medium">Region</th><th className="px-3 py-2 font-medium">Status</th><th className="px-3 py-2 font-medium">Connector</th><th className="px-3 py-2 font-medium">Search link</th><th className="px-5 py-2 text-right font-medium">Use</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {g.items.map((s) => (
                    <tr key={s.id} className={s.isEnabled ? "" : "opacity-60"}>
                      <td className="px-5 py-2.5">
                        <div className="flex items-center gap-1.5 font-medium">
                          {s.url.startsWith("http") ? <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{s.name}</a> : s.name}
                          {s.url.startsWith("http") && <ExternalLink size={12} className="text-muted" />}
                          {s.isUserAdded && <Badge tone="accent">Added by you</Badge>}
                        </div>
                        {s.notes && <p className="mt-0.5 max-w-md text-xs text-muted">{s.notes}</p>}
                      </td>
                      <td className="px-3 py-2.5 text-muted">{s.region}</td>
                      <td className="px-3 py-2.5"><Badge tone={STATUS_TONE[s.integrationStatus as IntegrationStatus] ?? "neutral"}>{INTEGRATION_STATUSES[s.integrationStatus as IntegrationStatus] ?? s.integrationStatus}</Badge></td>
                      <td className="px-3 py-2.5">{s.connectorKey ? <Badge tone="success">Working</Badge> : <span className="text-xs text-muted">Not implemented</span>}</td>
                      <td className="px-3 py-2.5 text-xs text-muted">{s.searchUrlTemplate ? "Prefilled (unverified)" : s.url.startsWith("http") ? "Homepage only" : "—"}</td>
                      <td className="px-5 py-2.5 text-right">
                        <div className="flex justify-end gap-1">
                          <form action={toggleSourceAction}>
                            <input type="hidden" name="id" value={s.id} /><input type="hidden" name="enabled" value={s.isEnabled ? "0" : "1"} />
                            <button className={buttonClass(s.isEnabled ? "secondary" : "ghost", "sm")} aria-pressed={s.isEnabled}>{s.isEnabled ? "Enabled" : "Disabled"}</button>
                          </form>
                          {s.isUserAdded && (
                            <form action={deleteSourceAction}><input type="hidden" name="id" value={s.id} />
                              <button className={buttonClass("ghost", "sm")}>Remove</button></form>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}

        <Card>
          <CardHeader title="Add a source" description="Any job site, company careers page or portal you use. It will be offered as a link-out or manual import." />
          <CardBody><AddSourceForm action={addSourceAction} /></CardBody>
        </Card>
      </div>
    </>
  );
}
