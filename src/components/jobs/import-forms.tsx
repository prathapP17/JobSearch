"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button, Card, CardBody, CardHeader, Field, Input, Notice, Select, Textarea } from "@/components/shared/ui";
import type { ImportState } from "@/app/jobs/actions";

type Action = (p: ImportState, f: FormData) => Promise<ImportState>;

export function ImportForms({ urlAction, pasteAction }: { urlAction: Action; pasteAction: Action }) {
  const [urlState, urlFormAction, urlPending] = useActionState(urlAction, null);
  const [pasteState, pasteFormAction, pastePending] = useActionState(pasteAction, null);
  const pasteRef = useRef<HTMLDivElement>(null);
  const prefill = urlState && !urlState.ok && urlState.needsPaste ? urlState.prefill ?? {} : {};
  useEffect(() => {
    if (urlState && !urlState.ok && urlState.needsPaste) pasteRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [urlState]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Import from a link" description="Employer job pages on Greenhouse, Lever, Ashby and SmartRecruiters are read through their official APIs. Other pages are read only if they publish structured job data and allow automated access." />
        <CardBody>
          <form action={urlFormAction} className="flex flex-wrap gap-2">
            <Input name="url" type="url" required placeholder="https://…" className="min-w-0 flex-1" aria-label="Job link" />
            <Button type="submit" variant="primary" disabled={urlPending}>{urlPending ? "Reading…" : "Import"}</Button>
          </form>
          {urlState && !urlState.ok && <div className="mt-3"><Notice tone={urlState.needsPaste ? "warning" : "danger"}>{urlState.reason}</Notice></div>}
        </CardBody>
      </Card>

      <div ref={pasteRef}>
        <Card>
          <CardHeader title="Paste a job description" description="For any site — including LinkedIn, Indeed and Naukri. Only what you enter is saved; nothing is filled in for you." />
          <CardBody>
            <form key={urlState?.at ?? 0} action={pasteFormAction} className="grid gap-3 sm:grid-cols-2">
              <Field label="Job title *" htmlFor="i-title"><Input id="i-title" name="title" required defaultValue={prefill.title ?? ""} /></Field>
              <Field label="Employer *" htmlFor="i-co"><Input id="i-co" name="companyName" required /></Field>
              <Field label="Location" htmlFor="i-loc"><Input id="i-loc" name="location" placeholder="e.g. Dubai, United Arab Emirates" /></Field>
              <Field label="Link to the original listing" htmlFor="i-url"><Input id="i-url" name="url" type="url" defaultValue={prefill.url ?? ""} /></Field>
              <Field label="Posting date (if shown)" htmlFor="i-date"><Input id="i-date" name="postedAt" type="date" /></Field>
              <Field label="Employment type" htmlFor="i-type">
                <Select id="i-type" name="employmentType" defaultValue=""><option value="">Not stated</option>{["Full-time", "Part-time", "Contract", "Internship", "Graduate programme", "Temporary"].map((t) => <option key={t}>{t}</option>)}</Select>
              </Field>
              <Field label="Salary (as written)" htmlFor="i-sal" className="sm:col-span-2"><Input id="i-sal" name="salaryText" placeholder="Leave empty if not disclosed" /></Field>
              <Field label="Job description" htmlFor="i-desc" className="sm:col-span-2"><Textarea id="i-desc" name="description" rows={10} /></Field>
              <div className="flex items-center gap-3 sm:col-span-2">
                <Button type="submit" variant="primary" disabled={pastePending}>{pastePending ? "Saving…" : "Save job"}</Button>
                {pasteState && !pasteState.ok && <span className="text-sm text-danger">{pasteState.reason}</span>}
              </div>
            </form>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
