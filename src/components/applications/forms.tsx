"use client";
import { useActionState } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/shared/ui";

type S = { ok?: boolean; error?: string; message?: string } | null;
type A = (p: S, f: FormData) => Promise<S>;

function Status({ state }: { state: S }) {
  if (!state) return null;
  return state.error ? <span className="text-sm text-danger">{state.error}</span> : <span className="text-sm text-success">{state.message}</span>;
}

export function ManualApplicationForm({ action }: { action: A }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Input name="employerName" required placeholder="Employer" className="min-w-40 flex-1" aria-label="Employer" />
        <Input name="jobTitle" required placeholder="Job title" className="min-w-40 flex-1" aria-label="Job title" />
        <Input name="applicationUrl" placeholder="Application link (optional)" className="min-w-48 flex-1" aria-label="Application link" />
        <Button type="submit" variant="primary" disabled={pending}>Track</Button>
      </div>
      <Status state={state} />
    </form>
  );
}

const toLocal = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 10) : "");

export function ApplicationDetailsForm({ action, a, contacts }: {
  action: A;
  a: { id: string; contactId: string | null; contactMethod: string | null; salaryExpectation: string | null; offerDetails: string | null; followUpAt: string | null; outcome: string | null; notes: string | null; dateApplied: string | null; applicationUrl: string | null };
  contacts: { id: string; label: string }[];
}) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={a.id} />
      <Field label="Date applied" htmlFor="a-applied"><Input id="a-applied" name="dateApplied" type="date" defaultValue={toLocal(a.dateApplied)} /></Field>
      <Field label="Follow up on" htmlFor="a-fu" hint="Shown on Overview when due"><Input id="a-fu" name="followUpAt" type="date" defaultValue={toLocal(a.followUpAt)} /></Field>
      <Field label="Contact person" htmlFor="a-contact">
        <Select id="a-contact" name="contactId" defaultValue={a.contactId ?? ""}><option value="">None</option>{contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>
      </Field>
      <Field label="Contact method" htmlFor="a-method"><Input id="a-method" name="contactMethod" defaultValue={a.contactMethod ?? ""} placeholder="e.g. Applied online, email to careers@" /></Field>
      <Field label="Application link" htmlFor="a-url" className="sm:col-span-2"><Input id="a-url" name="applicationUrl" defaultValue={a.applicationUrl ?? ""} /></Field>
      <Field label="Salary expectation given" htmlFor="a-sal"><Input id="a-sal" name="salaryExpectation" defaultValue={a.salaryExpectation ?? ""} /></Field>
      <Field label="Final outcome" htmlFor="a-out"><Input id="a-out" name="outcome" defaultValue={a.outcome ?? ""} /></Field>
      <Field label="Offer details" htmlFor="a-offer" className="sm:col-span-2"><Textarea id="a-offer" name="offerDetails" rows={2} defaultValue={a.offerDetails ?? ""} /></Field>
      <Field label="Notes" htmlFor="a-notes" className="sm:col-span-2"><Textarea id="a-notes" name="notes" rows={4} defaultValue={a.notes ?? ""} /></Field>
      <div className="flex items-center gap-3 sm:col-span-2"><Button type="submit" variant="primary" disabled={pending}>Save details</Button><Status state={state} /></div>
    </form>
  );
}

export function InteractionForm({ action, id, contacts }: { action: A; id: string; contacts: { id: string; label: string }[] }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-4">
      <input type="hidden" name="id" value={id} />
      <Field label="Type"><Select name="type" defaultValue="email">{["email", "linkedin", "call", "meeting", "application", "note"].map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}</Select></Field>
      <Field label="Direction"><Select name="direction" defaultValue="outbound"><option value="outbound">I contacted them</option><option value="inbound">They contacted me</option><option value="internal">Note to self</option></Select></Field>
      <Field label="When"><Input name="occurredAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></Field>
      <Field label="With"><Select name="contactId" defaultValue=""><option value="">—</option>{contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
      <Field label="Summary" className="sm:col-span-4"><Input name="summary" required placeholder="e.g. Recruiter replied asking for availability" /></Field>
      <Field label="Details (optional)" className="sm:col-span-4"><Textarea name="content" rows={3} /></Field>
      <div className="flex items-center gap-3 sm:col-span-4"><Button type="submit" disabled={pending}>Add to timeline</Button><Status state={state} /></div>
    </form>
  );
}

export function InterviewForm({ action, id }: { action: A; id: string }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Date and time"><Input name="scheduledAt" type="datetime-local" /></Field>
      <Field label="Format"><Select name="format" defaultValue="Video"><option>Video</option><option>Phone</option><option>In person</option><option>Assessment centre</option><option>Case interview</option></Select></Field>
      <Field label="Interviewers"><Input name="interviewers" /></Field>
      <Field label="Notes" className="sm:col-span-3"><Textarea name="notes" rows={2} /></Field>
      <div className="flex items-center gap-3 sm:col-span-3"><Button type="submit" disabled={pending}>Add interview</Button><Status state={state} /></div>
    </form>
  );
}
