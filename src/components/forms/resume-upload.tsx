"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Upload } from "lucide-react";
import { Button, Field, Input, Notice, Select } from "@/components/shared/ui";

export function ResumeUpload({ kinds }: { kinds: Record<string, string> }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [kind, setKind] = useState("general");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!file) return setError("Choose a file first.");
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.set("file", file);
    body.set("label", label);
    body.set("kind", kind);
    try {
      const res = await fetch("/api/resumes", { method: "POST", body });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Upload failed");
      router.push(`/resumes/${json.id}${json.duplicateOf ? `?duplicate=${json.duplicateOf.id}` : ""}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { setFile(f); setError(null); } }}
        className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border-strong px-6 py-8 text-center hover:bg-surface-2"
      >
        <Upload size={22} className="text-muted" />
        <p className="mt-2 text-sm font-medium">{file ? file.name : "Drop your resume here or click to choose"}</p>
        <p className="mt-0.5 text-xs text-muted">PDF, DOCX, DOC or TXT · up to 10 MB · stored only on this computer</p>
        <input ref={input} type="file" className="hidden" accept=".pdf,.docx,.doc,.txt"
          onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); }} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Label (optional)" htmlFor="r-label"><Input id="r-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Consulting resume — Dec 2026" /></Field>
        <Field label="Resume type" htmlFor="r-kind">
          <Select id="r-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {Object.entries(kinds).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Field>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      <Button variant="primary" onClick={submit} disabled={busy || !file}>{busy ? "Uploading and extracting…" : "Upload and extract"}</Button>
    </div>
  );
}
