import Link from "next/link";
import { ArrowRight, CircleAlert, CircleCheck, CircleMinus, FileText } from "lucide-react";
import type { MatchBreakdown } from "@/types/domain";
import { Badge, Card, CardBody, CardHeader } from "@/components/shared/ui";
import { DataConfidenceBadge, MatchBadge } from "./status-badges";
import { formatDateTime } from "@/lib/format";
import { ExplainMatch } from "./explain-match";

export function MatchAnalysis({ m, jobId }: { jobId?: string; m: { score: number; classification: string; dataConfidence: string; breakdown: MatchBreakdown; computedAt: string } | null }) {
  if (!m) {
    return (
      <Card>
        <CardHeader title="Match analysis" />
        <CardBody><p className="text-sm text-muted">Not scored yet. Matches are calculated after a search, an import or a profile change.</p></CardBody>
      </Card>
    );
  }
  const b = m.breakdown;
  return (
    <Card>
      <CardHeader
        title="Match analysis"
        description={`Professional fit against your profile — visa eligibility is assessed separately. Updated ${formatDateTime(m.computedAt)}.`}
        actions={<div className="flex flex-wrap items-center gap-2"><MatchBadge score={m.score} classification={m.classification} large /><DataConfidenceBadge value={m.dataConfidence} /></div>}
      />
      <CardBody className="space-y-5">
        <div className="rounded-md bg-accent-soft/60 px-3.5 py-2.5 text-sm">
          <p className="flex items-start gap-2"><ArrowRight size={15} className="mt-0.5 shrink-0 text-accent" /><span><span className="font-medium">Recommended next step: </span>{b.nextStep}</span></p>
        </div>
        {b.roleFamily && <p className="text-[13px]"><span className="text-muted">Role type (from the title and duties): </span><span className="font-medium">{b.roleFamily}</span></p>}

        <div className="space-y-2.5">
          {b.components.map((c) => (
            <div key={c.key}>
              <div className="flex items-center justify-between gap-2 text-[13px]">
                <span className="font-medium">{c.label} <span className="font-normal text-muted">· weight {c.weight}%</span></span>
                <span className="tabular">{c.assessed ? c.score : <span className="text-muted">not assessed</span>}</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
                {c.assessed && <div className={`h-full rounded-full ${c.score >= 75 ? "bg-success" : c.score >= 50 ? "bg-accent" : c.score >= 35 ? "bg-warning" : "bg-danger"}`} style={{ width: `${c.score}%` }} />}
              </div>
              {c.notes.length > 0 && <p className="mt-0.5 text-xs text-muted">{c.notes.join(" ")}</p>}
            </div>
          ))}
          {typeof b.assessedWeight === "number" && b.assessedWeight < 100 && (
            <p className="text-xs text-muted">The score uses the {b.assessedWeight}% of the weighting that could be assessed; the rest is left out rather than guessed.</p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <List title="Why it suits you" icon={<CircleCheck size={14} className="text-success" />} items={b.strengths} empty="No clear strengths identified from the listing." />
          <List title="Gaps" icon={<CircleMinus size={14} className="text-warning" />} items={[...b.gaps, ...(b.experienceGaps ?? [])]} empty="No gaps identified." />
        </div>

        {(b.matchingSkills.length > 0 || b.missingSkills.length > 0 || (b.optionalSkillsMissing?.length ?? 0) > 0 || (b.transferableSkills?.length ?? 0) > 0) && (
          <div className="space-y-1.5 text-[13px]">
            {b.matchingSkills.length > 0 && <p><span className="text-muted">Matching skills: </span>{b.matchingSkills.map((s) => <Badge key={s} tone="success" className="mr-1">{s}</Badge>)}</p>}
            {b.missingSkills.length > 0 && <p><span className="text-muted">Missing required skills: </span>{b.missingSkills.map((s) => <Badge key={s} tone="warning" className="mr-1">{s}</Badge>)}</p>}
            {(b.transferableSkills?.length ?? 0) > 0 && (
              <p><span className="text-muted">Partly transferable (partial credit, not counted as a skill you have): </span>{b.transferableSkills!.map((t) => `${t.from} → ${t.wanted}`).join(", ")}</p>
            )}
            {(b.optionalSkillsMatched?.length ?? 0) > 0 && <p><span className="text-muted">Preferred skills you have: </span>{b.optionalSkillsMatched!.join(", ")}</p>}
            {(b.optionalSkillsMissing?.length ?? 0) > 0 && <p><span className="text-muted">Preferred skills you lack: </span>{b.optionalSkillsMissing!.join(", ")}</p>}
          </div>
        )}

        {b.concerns.length > 0 && <List title="Potential concerns" icon={<CircleAlert size={14} className="text-danger" />} items={b.concerns} empty="" />}

        {jobId && <ExplainMatch jobId={jobId} />}

        {b.recommendedResume && (
          <p className="flex items-start gap-2 text-[13px]"><FileText size={14} className="mt-0.5 shrink-0 text-muted" />
            <span>Best resume for this role: <Link className="font-medium text-accent hover:underline" href={`/resumes/${b.recommendedResume.id}`}>{b.recommendedResume.label}</Link>. {b.recommendedResume.reason}</span>
          </p>
        )}
      </CardBody>
    </Card>
  );
}

function List({ title, icon, items, empty }: { title: string; icon: React.ReactNode; items: string[]; empty: string }) {
  return (
    <div>
      <p className="mb-1 text-[13px] font-medium">{title}</p>
      {items.length ? (
        <ul className="space-y-1 text-[13px]">{items.map((i) => <li key={i} className="flex gap-1.5"><span className="mt-0.5 shrink-0">{icon}</span>{i}</li>)}</ul>
      ) : <p className="text-[13px] text-muted">{empty}</p>}
    </div>
  );
}
