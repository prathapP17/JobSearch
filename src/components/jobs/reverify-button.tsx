"use client";
import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/shared/ui";
import { VERIFICATION_STATUSES, type VerificationStatus } from "@/types/domain";

type S = { status?: string; detail?: string; error?: string } | null;

export function ReverifyButton({ id, action }: { id: string; action: (p: S, f: FormData) => Promise<S> }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="space-y-1.5">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" disabled={pending}><RefreshCw size={13} className={pending ? "animate-spin" : ""} />{pending ? "Checking…" : "Re-check listing now"}</Button>
      {state?.error && <p className="text-xs text-danger">{state.error}</p>}
      {state?.status && <p className="text-xs text-muted">Result: <span className="font-medium text-text">{VERIFICATION_STATUSES[state.status as VerificationStatus] ?? state.status}</span>. {state.detail}</p>}
    </form>
  );
}
