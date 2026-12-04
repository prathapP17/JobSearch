"use client";
import { useState, useTransition } from "react";
import { MessageSquareText } from "lucide-react";
import { Button } from "@/components/shared/ui";
import { explainMatchAction } from "@/app/jobs/actions";

/** Plain-English summary of the match, built from the breakdown (optionally reworded by your local model). */
export function ExplainMatch({ jobId }: { jobId: string }) {
  const [res, setRes] = useState<Awaited<ReturnType<typeof explainMatchAction>> | undefined>(undefined);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => start(async () => setRes(await explainMatchAction(jobId)))}>
        <MessageSquareText size={13} />{pending ? "Explaining…" : "Explain in plain English"}
      </Button>
      {res === null && <p className="text-xs text-danger">No explanation available for this job.</p>}
      {res && (
        <div className="rounded-md border border-border bg-surface-2/50 px-3 py-2.5 text-[13px]">
          <p className="whitespace-pre-line">{res.text}</p>
          <p className="mt-1.5 text-xs text-muted">
            {res.generator === "rules" ? "Written from the score breakdown by fixed rules (no AI)." : `Reworded by your local model (${res.generator}) and checked: no new facts, numbers or names.`}
            {res.note ? ` ${res.note}` : ""}
          </p>
        </div>
      )}
    </div>
  );
}
