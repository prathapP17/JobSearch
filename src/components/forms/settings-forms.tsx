"use client";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Notice, Select } from "@/components/shared/ui";

type R = { ok?: boolean; error?: string; message?: string } | null;
type Action = (p: R, f: FormData) => Promise<R>;

function Result({ state }: { state: R }) {
  if (!state) return null;
  return state.error ? <Notice tone="danger">{state.error}</Notice> : <span className="text-sm text-success">{state.message}</span>;
}

export function AiSettingsForm({ action, initial, models }: { action: Action; initial: { provider: string; ollamaUrl: string; model: string }; models: string[] }) {
  const [state, formAction, pending] = useActionState(action, null);
  const [provider, setProvider] = useState(initial.provider);
  return (
    <form action={formAction} className="space-y-4">
      <div className="space-y-2 text-sm">
        <label className="flex items-start gap-2"><input type="radio" name="provider" value="none" checked={provider === "none"} onChange={() => setProvider("none")} className="mt-1" />
          <span><span className="font-medium">Built-in rules and templates</span><br /><span className="text-muted">Always available. No AI model, no downloads, nothing leaves this computer.</span></span></label>
        <label className="flex items-start gap-2"><input type="radio" name="provider" value="ollama" checked={provider === "ollama"} onChange={() => setProvider("ollama")} className="mt-1" />
          <span><span className="font-medium">Local AI via Ollama (optional, free)</span><br /><span className="text-muted">Runs an open model on this computer. Falls back to built-in rules if unavailable.</span></span></label>
      </div>
      {provider === "ollama" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Ollama address" hint="Must be a local address"><Input name="ollamaUrl" defaultValue={initial.ollamaUrl} /></Field>
          <Field label="Model" hint={models.length ? `${models.length} installed` : "No installed models detected"}>
            {models.length ? (
              <Select name="model" defaultValue={initial.model}>
                <option value="">Select a model…</option>
                {models.map((m) => <option key={m}>{m}</option>)}
              </Select>
            ) : <Input name="model" defaultValue={initial.model} placeholder="e.g. llama3.1:8b" />}
          </Field>
        </div>
      )}
      {provider === "none" && <input type="hidden" name="ollamaUrl" value={initial.ollamaUrl} />}
      <div className="flex items-center gap-3"><Button type="submit" variant="primary" disabled={pending}>Save AI settings</Button><Result state={state} /></div>
    </form>
  );
}

const WEIGHT_LABELS: Record<string, string> = {
  skills: "Skills compatibility", education: "Education and qualifications", experience: "Relevant experience",
  responsibilities: "Responsibilities and career direction", seniority: "Seniority compatibility", industry: "Industry compatibility",
  location: "Location compatibility", compensationGrowth: "Compensation and career growth",
};

export function WeightsForm({ action, initial }: { action: Action; initial: Record<string, number> }) {
  const [state, formAction, pending] = useActionState(action, null);
  const [w, setW] = useState(initial);
  const sum = Object.values(w).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
  return (
    <form action={formAction} className="space-y-3">
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        {Object.keys(WEIGHT_LABELS).map((k) => (
          <label key={k} className="flex items-center justify-between gap-3 text-sm">
            <span>{WEIGHT_LABELS[k]}</span>
            <span className="flex items-center gap-1">
              <Input name={k} type="number" min={0} max={100} step={1} className="tabular w-20 text-right" value={w[k] ?? 0}
                onChange={(e) => setW({ ...w, [k]: Number(e.target.value) })} />%
            </span>
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <span className={`tabular text-sm ${sum === 100 ? "text-success" : "text-warning"}`}>Total: {sum}%{sum !== 100 && " (must equal 100)"}</span>
        <Button type="submit" variant="primary" disabled={pending || sum !== 100}>Save weights</Button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function RestoreForm() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function restore() {
    if (!file || !confirm("Replace all current data with this backup? A safety backup of your current data is made first.")) return;
    setBusy(true);
    const body = new FormData();
    body.set("file", file);
    const res = await fetch("/api/backups/restore", { method: "POST", body });
    const json = await res.json();
    setBusy(false);
    setMsg(res.ok ? { ok: true, text: `Restored. Previous data saved as ${json.safetyBackup}.` } : { ok: false, text: json.error });
    if (res.ok) router.refresh();
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" accept=".db" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" aria-label="Backup file" />
        <Button onClick={restore} disabled={!file || busy}>{busy ? "Restoring…" : "Restore backup"}</Button>
      </div>
      {msg && <Notice tone={msg.ok ? "success" : "danger"}>{msg.text}</Notice>}
    </div>
  );
}

export function RefreshRatesForm({ action }: { action: () => Promise<R> }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <Button type="submit" disabled={pending}>{pending ? "Downloading…" : "Update exchange rates now"}</Button>
      <Result state={state} />
    </form>
  );
}
