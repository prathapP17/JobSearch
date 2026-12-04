import { connection } from "next/server";
import { Download } from "lucide-react";
import { getAiSettings, getMatchWeights } from "@/modules/settings/service";
import { getAiStatus } from "@/services/ai";
import { listBackups } from "@/services/storage/data-management";
import { dataDir, dbPath } from "@/lib/paths";
import { recentErrors } from "@/lib/log";
import fs from "node:fs";
import { sql } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { getDb } from "@/database/client";
import * as t from "@/database/schema";
import { formatDateTime } from "@/lib/format";
import { CONNECTORS } from "@/connectors";
import { Badge, Card, CardBody, CardHeader, Input, Notice, PageHeader, buttonClass } from "@/components/shared/ui";
import { AiSettingsForm, RefreshRatesForm, RestoreForm, WeightsForm } from "@/components/forms/settings-forms";
import { getRates, rateToInr, USD_PEGS } from "@/services/currency";
import { ConfirmSubmit } from "@/components/shared/confirm-submit";
import { clearErrorLogAction, createBackupAction, deleteAllDataAction, refreshRatesAction, resetWeightsAction, saveAiSettingsAction, saveWeightsAction } from "./actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await connection();
  const [status, ai, weights, backups] = [await getAiStatus(), getAiSettings(), getMatchWeights(), listBackups()];
  const fx = getRates();
  const errors = recentErrors(15);
  const db = getDb();
  const n = (tbl: SQLiteTable) => db.select({ n: sql<number>`count(*)` }).from(tbl).get()!.n;
  const dbSize = (() => { try { return fs.statSync(dbPath()).size + (fs.existsSync(dbPath() + "-wal") ? fs.statSync(dbPath() + "-wal").size : 0); } catch { return 0; } })();
  const sample = ["USD", "GBP", "EUR", "AUD", "SGD", "AED"];

  return (
    <>
      <PageHeader title="Settings" description="Everything is stored on this computer. No account, no cloud database, no telemetry." />
      <div className="space-y-6">
        <Card>
          <CardHeader title="AI assistance" description="Optional. The application works fully without any AI model or paid service."
            actions={<Badge className="whitespace-normal! text-left" tone={status.provider === "ollama" && status.reachable && status.selectedModel ? "success" : "neutral"}>{status.message}</Badge>} />
          <CardBody className="space-y-4">
            <AiSettingsForm action={saveAiSettingsAction} initial={ai} models={status.models} />
            <details className="text-sm">
              <summary className="cursor-pointer text-muted hover:text-text">How to install a local model (free)</summary>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px]">
                <li>Install Ollama from ollama.com (free, open source) and open it.</li>
                <li>In a terminal run <code className="rounded bg-surface-2 px-1">ollama pull llama3.1:8b</code> (about 5 GB; 8 GB+ RAM recommended). Smaller option: <code className="rounded bg-surface-2 px-1">llama3.2:3b</code>.</li>
                <li>Reload this page, choose &ldquo;Local AI via Ollama&rdquo; and select the model.</li>
              </ol>
              <p className="mt-2 text-[13px] text-muted">Prompts are sent only to the Ollama address above, which must be on this computer.</p>
            </details>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Match score weights" description="How the professional match score (0–100) is built. Eligibility and sponsorship are always shown separately and never folded into this score."
            actions={<form action={resetWeightsAction}><button className={buttonClass("ghost", "sm")}>Reset to defaults</button></form>} />
          <CardBody><WeightsForm action={saveWeightsAction} initial={weights} /></CardBody>
        </Card>

        <Card>
          <CardHeader title="Currency conversion" description="Foreign salaries keep their original currency and are also shown in INR (your comparison currency)." />
          <CardBody className="space-y-3 text-sm">
            {fx ? (
              <>
                <p>Source: <span className="font-medium">{fx.source}</span>, rates dated <span className="font-medium">{fx.date}</span> (downloaded {new Date(fx.fetchedAt).toLocaleString("en-GB")}).</p>
                <div className="flex flex-wrap gap-1.5">
                  {sample.map((c) => { const r = rateToInr(c, fx); return r ? <Badge key={c}>1 {c} = ₹{r.rate.toFixed(2)}</Badge> : null; })}
                </div>
                <p className="text-xs text-muted">{Object.keys(USD_PEGS).join(", ")} are not published by the ECB; they are converted through their official fixed US-dollar pegs.</p>
              </>
            ) : <p className="text-muted">No rates downloaded yet. They are fetched automatically during your next search (at most weekly), or now with the button below.</p>}
            <RefreshRatesForm action={refreshRatesAction} />
            <p className="text-xs text-muted">Downloads one public file from the European Central Bank. No personal data is sent.</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Your data" description={`Stored in ${dataDir()}`} />
          <CardBody className="space-y-6">
            <div className="flex flex-wrap gap-2">
              <a href="/api/export" className={buttonClass("secondary")}><Download size={15} />Export all data (JSON)</a>
              <form action={createBackupAction}><button className={buttonClass("secondary")}>Create database backup</button></form>
            </div>
            {backups.length > 0 && (
              <div>
                <p className="mb-1.5 text-[13px] font-medium">Backups on this computer</p>
                <ul className="divide-y divide-border rounded-md border border-border text-sm">
                  {backups.slice(0, 10).map((b) => (
                    <li key={b.name} className="flex items-center justify-between px-3 py-1.5">
                      <span className="font-mono text-xs">{b.name}</span>
                      <a className="text-xs text-accent hover:underline" href={`/api/backups/${encodeURIComponent(b.name)}`}>Download · {Math.ceil(b.size / 1024)} KB</a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <p className="mb-1.5 text-[13px] font-medium">Restore from a backup</p>
              <RestoreForm />
            </div>
            <div className="rounded-md border border-danger/30 p-4">
              <p className="text-sm font-medium text-danger">Delete all data</p>
              <p className="mt-0.5 text-[13px] text-muted">Permanently removes your profile, resumes (including stored files), preferences, jobs and applications. Backups in the backups folder are kept. Cannot be undone.</p>
              <form action={deleteAllDataAction} className="mt-3 flex flex-wrap items-center gap-2">
                <Input name="confirm" placeholder="Type DELETE" className="w-40" aria-label="Type DELETE to confirm" autoComplete="off" />
                <ConfirmSubmit message="Permanently delete all data? This cannot be undone.">Delete everything</ConfirmSubmit>
              </form>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Diagnostics" description="For troubleshooting. Nothing here is sent anywhere." />
          <CardBody className="space-y-4">
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge>Jobs: {n(t.job)}</Badge><Badge>Employers: {n(t.company)}</Badge><Badge>Contacts: {n(t.contact)}</Badge>
              <Badge>Applications: {n(t.application)}</Badge><Badge>Searches: {n(t.searchSession)}</Badge>
              <Badge>Database: {(dbSize / 1024 / 1024).toFixed(1)} MB</Badge>
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between"><p className="text-[13px] font-medium">Recent errors</p>
                {errors.length > 0 && <form action={clearErrorLogAction}><button className={buttonClass("ghost", "sm")}>Clear log</button></form>}</div>
              {errors.length ? (
                <ul className="max-h-64 space-y-1 overflow-y-auto rounded-md border border-border p-2 font-mono text-xs">
                  {errors.map((e, i) => <li key={i}><span className="text-muted">{formatDateTime(e.at)}</span> · {e.scope} · {e.message}{Object.keys(e.context).length ? <span className="text-muted"> {JSON.stringify(e.context)}</span> : null}</li>)}
                </ul>
              ) : <p className="text-sm text-muted">No errors recorded.</p>}
              <p className="mt-1 text-xs text-muted">Stored in {dataDir()}/logs (rotated at 1 MB). A copy of the database is also saved to the backups folder before any update changes its structure.</p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Privacy" />
          <CardBody>
            <Notice tone="success">
              <ul className="list-disc space-y-1 pl-4">
                <li>The app only accepts connections from this computer (localhost).</li>
                <li>Resumes, profile and all records are stored locally and are never uploaded anywhere.</li>
                <li>No analytics or telemetry. No automatic emails, messages or applications — ever.</li>
                <li>Searches contact public job sources only when you press Search Now. Your resume and personal details are never sent. What each connector sends:</li>
              </ul>
            </Notice>
            <ul className="mt-3 space-y-1 text-[13px]">
              {CONNECTORS.map((c) => <li key={c.key}><span className="font-medium">{c.name}:</span> <span className="text-muted">{c.dataSent}</span></li>)}
              <li><span className="font-medium">Import a job (link):</span> <span className="text-muted">One request to the page you entered (or the employer&apos;s job API). LinkedIn, Indeed, Glassdoor and similar sites are never fetched.</span></li>
            </ul>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
