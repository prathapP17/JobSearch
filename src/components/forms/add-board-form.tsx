"use client";
import { useActionState } from "react";
import { Button, Input, Notice } from "@/components/shared/ui";

type S = { error?: string; ok?: boolean; message?: string } | null;

export function AddBoardForm({ action }: { action: (p: S, f: FormData) => Promise<S> }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Input name="url" type="url" required placeholder="Careers page, e.g. https://job-boards.greenhouse.io/capco" className="min-w-0 flex-[2]" aria-label="Careers page address" />
        <Input name="companyName" placeholder="Employer name (optional)" className="min-w-0 flex-1" aria-label="Employer name" />
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Checking…" : "Add board"}</Button>
      </div>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
      {state?.ok && <Notice tone="success">{state.message}</Notice>}
    </form>
  );
}
