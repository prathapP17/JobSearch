import { gatherFacts } from "@/modules/outreach/facts";
import { resumeTips, suggestedAnswers } from "@/modules/outreach/support";
import { getJobPreference } from "@/modules/preferences/service";
import { getProfile } from "@/modules/candidate/service";
import type { MatchBreakdown } from "@/types/domain";
import { Badge, Card, CardBody, CardHeader } from "@/components/shared/ui";
import { CopyButton } from "@/components/shared/copy-button";

const TIP_LABEL = { resume_choice: "Resume", order: "Order", strengthen: "Strengthen", evidence: "Evidence", gap: "Gap" } as const;

export function ApplicationSupport({ companyId, jobId, breakdown }: { companyId: string; jobId: string; breakdown: MatchBreakdown | null }) {
  const { notes, ...facts } = gatherFacts({ companyId, jobId });
  const c = getJobPreference().data.compensation;
  const fmt = (n: number) => new Intl.NumberFormat("en-IN").format(n);
  const salaryText = c.minimum !== null || c.preferred !== null
    ? `${c.currency} ${[c.minimum, c.preferred].filter((x): x is number => x !== null).map(fmt).join("–")} ${c.period === "annual" ? "per year" : c.period === "monthly" ? "per month" : "per hour"}`
    : null;
  const answers = suggestedAnswers(facts, { salaryText });
  const profile = getProfile().data;
  const stated = new Set(profile.skills.filter((s) => s.source === "user_stated").map((s) => s.name.toLowerCase()));
  const tips = breakdown ? resumeTips({
    matchingSkills: breakdown.matchingSkills,
    missingSkills: breakdown.missingSkills,
    optionalMissing: breakdown.optionalSkillsMissing ?? [],
    unverifiedMatching: breakdown.matchingSkills.filter((s) => stated.has(s.toLowerCase())),
    responsibilities: profile.experience.flatMap((e) => e.responsibilities),
    recommendedResume: breakdown.recommendedResume ?? null,
  }) : [];

  return (
    <Card>
      <CardHeader title="Application support" description="Built from your profile and this listing. Placeholders in [brackets] are for you to fill — nothing is invented." />
      <CardBody className="space-y-5">
        {notes.map((n) => <p key={n} className="text-xs text-warning">{n}</p>)}
        <div>
          <p className="mb-2 text-[13px] font-medium">Resume suggestions for this role</p>
          {tips.length ? (
            <ul className="space-y-1.5 text-[13px]">{tips.map((t, i) => <li key={i} className="flex gap-2"><Badge tone={t.kind === "gap" ? "warning" : t.kind === "evidence" ? "info" : "neutral"} className="shrink-0">{TIP_LABEL[t.kind]}</Badge><span>{t.text}</span></li>)}</ul>
          ) : <p className="text-[13px] text-muted">The listing names no skills to compare against.</p>}
          <p className="mt-2 text-xs text-muted">Your original resume files are never changed.</p>
        </div>
        <div>
          <p className="mb-2 text-[13px] font-medium">Suggested answers to common application questions</p>
          <ul className="space-y-3">
            {answers.map((a) => (
              <li key={a.question} className="rounded-md border border-border p-3">
                <div className="flex items-start justify-between gap-2"><p className="text-[13px] font-medium">{a.question}</p><CopyButton text={a.answer} /></div>
                <p className="mt-1 whitespace-pre-wrap text-[13px]">{a.answer}</p>
                {a.placeholders.length > 0 && <p className="mt-1 text-xs text-warning">Fill in: {a.placeholders.join(" · ")}</p>}
              </li>
            ))}
          </ul>
        </div>
      </CardBody>
    </Card>
  );
}
