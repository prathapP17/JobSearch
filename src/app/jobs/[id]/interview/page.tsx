import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { PrintButton } from "@/components/shared/print-button";
import { getJobDetail } from "@/modules/job-discovery/jobs-query";
import { extractRequirements } from "@/modules/job-intelligence/requirements";
import { interviewPrep, type PrepQuestion } from "@/modules/insights/interview";
import { candidateExperience } from "@/modules/insights/server";
import { countryName } from "@/lib/countries";
import { Card, CardBody, CardHeader, Notice, PageHeader } from "@/components/shared/ui";
import { CopyButton } from "@/components/shared/copy-button";

export const metadata = { title: "Interview preparation" };

function QuestionList({ items }: { items: PrepQuestion[] }) {
  return (
    <ol className="space-y-3">
      {items.map((x, i) => (
        <li key={i} className="rounded-md border border-border p-3">
          <p className="text-sm font-medium">{x.q}</p>
          <p className="text-xs text-muted">{x.why}</p>
          {x.star && (
            <div className="mt-2 space-y-1 rounded bg-surface-2 p-2.5 text-[13px]">
              <div className="flex items-center justify-between gap-2"><p className="text-xs font-medium text-muted">STAR outline{x.star.basedOn ? ` — from your role as ${x.star.basedOn}` : ""}</p>
                <CopyButton text={`Situation: ${x.star.situation}\nTask: ${x.star.task}\nAction: ${x.star.action}\nResult: ${x.star.result}`} /></div>
              <p><span className="font-medium">S</span> {x.star.situation}</p>
              <p><span className="font-medium">T</span> {x.star.task}</p>
              <p><span className="font-medium">A</span> {x.star.action}</p>
              <p><span className="font-medium">R</span> {x.star.result}</p>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

export default async function InterviewPrepPage({ params }: PageProps<"/jobs/[id]/interview">) {
  await connection();
  const { id } = await params;
  const d = getJobDetail(id);
  if (!d) notFound();
  const { job: j, company: c } = d;
  const req = extractRequirements({ title: j.title, description: j.description, companyIndustry: c?.industry });
  const { experience, fromResume } = candidateExperience();
  const prep = interviewPrep({ title: j.title, description: j.description, req, companyName: j.companyName, programmes: c?.programmes ?? [], experience });
  const prov = c?.provenance ?? {};
  const facts: [string, string | null | undefined, string | undefined][] = [
    ["What they do", c?.description, prov.description], ["Industry", c?.industry, prov.industry], ["Type", c?.companyType, prov.companyType],
    ["Headquarters", c?.headquarters, prov.headquarters], ["Size", c?.sizeText, prov.sizeText],
    ["Countries", c?.countries?.length ? c.countries.map(countryName).join(", ") : null, prov.countries],
    ["Programmes", c?.programmes?.length ? c.programmes.join("; ") : null, prov.programmes],
  ];

  return (
    <>
      <Link href={`/jobs/${j.id}`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text print:hidden"><ArrowLeft size={14} />{j.title}</Link>
      <PageHeader title={`Interview preparation: ${j.title}`} description={`${j.companyName}. Questions come from the listing; example answers are outlines built from your own experience.`}
        actions={<PrintButton />} />
      <div className="mb-6 space-y-2">
        <Notice tone="warning">Never present an outline as fact until you have filled in the [placeholders] with what really happened. Results should include numbers only if they are real.</Notice>
        {fromResume && <Notice tone="info">Your profile has no work history yet, so examples come from your primary resume. Review it in Resume Library.</Notice>}
        {!experience.length && <Notice tone="info">Add your roles and responsibilities on My Profile so answers can be built from your real experience.</Notice>}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="space-y-6 lg:col-span-2">
          <Card><CardHeader title="Role-specific questions" description="Based on the skills and responsibilities in this listing." /><CardBody><QuestionList items={prep.roleQuestions} /></CardBody></Card>
          {prep.technical.length > 0 && <Card><CardHeader title="Technical and business questions" description="Typical for this kind of role — practise answering out loud." /><CardBody><QuestionList items={prep.technical} /></CardBody></Card>}
          <Card><CardHeader title="Behavioural questions" description="Answer in STAR format: Situation, Task, Action, Result." /><CardBody><QuestionList items={prep.behavioural} /></CardBody></Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Company overview" description="Verified facts only, each with its source." />
            <CardBody>
              <dl className="space-y-2.5 text-sm">
                {facts.map(([label, value, src]) => (
                  <div key={label}><dt className="text-xs text-muted">{label}</dt><dd>{value ?? <span className="text-muted">Not found</span>}{value && src?.startsWith("http") && <a href={src} target="_blank" rel="noopener noreferrer" className="ml-1 text-[11px] text-muted hover:underline">source</a>}</dd></div>
                ))}
              </dl>
              {c && !c.researchedAt && <p className="mt-3 text-xs text-muted"><Link className="underline" href={`/companies/${c.id}`}>Research this employer</Link> to fill in more facts.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Questions to ask them" />
            <CardBody><ul className="list-disc space-y-1.5 pl-5 text-[13px]">{prep.ask.map((q) => <li key={q}>{q}</li>)}</ul></CardBody>
          </Card>
          {prep.responsibilities.length > 0 && (
            <Card>
              <CardHeader title="What the role involves" description="From the listing." />
              <CardBody><ul className="list-disc space-y-1 pl-5 text-[13px]">{prep.responsibilities.map((r) => <li key={r}>{r}</li>)}</ul></CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
