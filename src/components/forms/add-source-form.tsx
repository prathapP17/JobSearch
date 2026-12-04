"use client";
import { useActionState } from "react";
import { Button, Field, Input, Notice, Select } from "@/components/shared/ui";

export function AddSourceForm({ action }: { action: (prev: { error?: string; ok?: boolean } | null, f: FormData) => Promise<{ error?: string; ok?: boolean }> }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <Field label="Name" htmlFor="s-name"><Input id="s-name" name="name" required /></Field>
      <Field label="Website" htmlFor="s-url"><Input id="s-url" name="url" type="url" required placeholder="https://" /></Field>
      <Field label="Region" htmlFor="s-region"><Input id="s-region" name="region" placeholder="e.g. Ireland" /></Field>
      <Field label="How it can be used" htmlFor="s-status">
        <Select id="s-status" name="status" defaultValue="search_link">
          <option value="search_link">Search link (open in browser)</option>
          <option value="careers_page">Official careers page</option>
          <option value="manual_import">Manual import only</option>
        </Select>
      </Field>
      <Field label="Search URL template (optional)" className="sm:col-span-2" htmlFor="s-search"
        hint="Use {q} for keywords and {l} for location, e.g. https://example.com/jobs?q={q}&where={l}">
        <Input id="s-search" name="search" />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Adding…" : "Add source"}</Button>
        {state?.ok && <span className="text-sm text-success">Source added.</span>}
      </div>
      {state?.error && <div className="sm:col-span-2"><Notice tone="danger">{state.error}</Notice></div>}
    </form>
  );
}
