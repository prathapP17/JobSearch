"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Check, ExternalLink, Loader2, Plus, Search } from "lucide-react";
import { Badge, Button, Field, Input, Notice, Select, Textarea } from "@/components/shared/ui";
import { CountryPicker } from "@/components/forms/pickers";
import type { DiscoveredEmployer, WikidataCandidate } from "@/services/wikidata";
import type { ResearchResult } from "@/modules/company-intelligence/research";

type S = { ok?: boolean; error?: string; message?: string } | null;
type FormAction = (p: S, f: FormData) => Promise<S>;

export function AddCompanyForm({ action }: { action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Input name="name" required placeholder="Employer name" className="min-w-48 flex-1" aria-label="Employer name" />
        <Input name="website" placeholder="Official website (optional)" className="min-w-48 flex-1" aria-label="Official website" />
        <Button type="submit" variant="primary" disabled={pending}><Plus size={14} />Add</Button>
      </div>
      {state?.error && <Notice tone="danger">{state.error}</Notice>}
    </form>
  );
}

export function DiscoverPanel({ industries, initialCountries, discover, add, existingQids }: {
  industries: Record<string, string>;
  initialCountries: string[];
  discover: (industry: string, countries: string[]) => Promise<{ results?: DiscoveredEmployer[]; error?: string }>;
  add: (e: DiscoveredEmployer) => Promise<{ id?: string; error?: string; existed?: boolean }>;
  existingQids: string[];
}) {
  const router = useRouter();
  const [industry, setIndustry] = useState(Object.keys(industries)[0]);
  const [countries, setCountries] = useState(initialCountries);
  const [results, setResults] = useState<DiscoveredEmployer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set(existingQids));
  const [pending, start] = useTransition();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start gap-3">
        <Field label="Industry" className="w-56"><Select value={industry} onChange={(e) => setIndustry(e.target.value)}>{Object.entries(industries).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Countries (headquarters or registration)" className="min-w-64 flex-1"><CountryPicker value={countries} onChange={setCountries} /></Field>
      </div>
      <div>
        <Button variant="primary" disabled={pending || !countries.length} onClick={() => start(async () => {
          setError(null);
          const r = await discover(industry, countries);
          if (r.error) setError(r.error); else setResults(r.results ?? []);
        })}>{pending ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}Find employers</Button>
      </div>
      <p className="text-xs text-muted">Searches Wikidata (free, community-maintained) for companies in that industry with an official website, <strong>headquartered or registered</strong> in the chosen countries. Global firms appear under their home country — for example McKinsey and BCG under the United States, PwC and EY under the United Kingdom — even if they have large offices where you want to work. Results are ranked by how widely documented they are. Check each one yourself: being listed is not an endorsement or a sign they are hiring.</p>
      {error && <Notice tone="danger">{error}</Notice>}
      {results && (
        results.length === 0 ? <p className="text-sm text-muted">No matching employers are documented on Wikidata for these countries.</p> : (
          <ul className="max-h-96 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {results.map((e) => (
              <li key={e.qid} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{e.label} <span className="text-xs font-normal text-muted">{e.countries.join(", ")}{e.employees ? ` · ~${e.employees.toLocaleString("en-GB")} employees` : ""}</span></p>
                  <p className="truncate text-xs text-muted">{e.description ?? "No description"} · <a className="hover:underline" href={e.website} target="_blank" rel="noopener noreferrer">{e.website.replace(/^https?:\/\//, "")}</a> · <a className="hover:underline" href={`https://www.wikidata.org/wiki/${e.qid}`} target="_blank" rel="noopener noreferrer">Wikidata</a></p>
                </div>
                {added.has(e.qid) ? <Badge tone="success"><Check size={11} />In your list</Badge> : (
                  <Button size="sm" onClick={async () => { const r = await add(e); if (!r.error) { setAdded(new Set([...added, e.qid])); router.refresh(); } }}><Plus size={13} />Add</Button>
                )}
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  );
}

export function ResearchPanel({ companyId, hasWebsite, companyName, research, searchByName }: {
  companyId: string;
  hasWebsite: boolean;
  companyName: string;
  research: (id: string, qid?: string) => Promise<ResearchResult | { error: string }>;
  searchByName: (name: string) => Promise<{ candidates?: WikidataCandidate[]; error?: string }>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [result, setResult] = useState<ResearchResult | { error: string } | null>(null);
  const [nameResults, setNameResults] = useState<WikidataCandidate[] | null>(null);
  const run = (qid?: string) => start(async () => { setResult(await research(companyId, qid)); router.refresh(); });

  const ambiguous = result && "wikidata" in result && result.wikidata.status === "ambiguous" ? result.wikidata.candidates ?? [] : [];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => run()} disabled={pending}>{pending ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}{pending ? "Researching…" : "Research this employer"}</Button>
        {!hasWebsite && (
          <Button onClick={() => start(async () => { const r = await searchByName(companyName); setNameResults(r.candidates ?? []); if (r.error) setResult({ error: r.error }); })} disabled={pending}>Find on Wikidata by name</Button>
        )}
      </div>
      <p className="text-xs text-muted">Reads public facts from Wikidata (matched by official website) and up to six pages of the employer&apos;s own website (home, careers, graduate / MBA, contact), where robots.txt allows. Only contact details the employer publishes are recorded — addresses are never guessed.</p>
      {result && "error" in result && <Notice tone="danger">{result.error}</Notice>}
      {result && "message" in result && <Notice tone="success">{result.message}</Notice>}
      {ambiguous.length > 0 && <CandidateList title="Several Wikidata entries use this website — which is this employer?" candidates={ambiguous} onPick={(q) => run(q)} />}
      {nameResults && (nameResults.length ? <CandidateList title={`Wikidata entries named like “${companyName}” — choose only if you are sure it is this employer`} candidates={nameResults} onPick={(q) => { setNameResults(null); run(q); }} /> : <p className="text-sm text-muted">No Wikidata entries found by that name.</p>)}
    </div>
  );
}

function CandidateList({ title, candidates, onPick }: { title: string; candidates: WikidataCandidate[]; onPick: (qid: string) => void }) {
  return (
    <div className="rounded-md border border-border p-3">
      <p className="mb-2 text-[13px] font-medium">{title}</p>
      <ul className="space-y-1.5">
        {candidates.map((c) => (
          <li key={c.qid} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{c.label}</span><span className="text-xs text-muted">{c.description ?? ""}</span>
            <a href={`https://www.wikidata.org/wiki/${c.qid}`} target="_blank" rel="noopener noreferrer" className="text-xs text-accent hover:underline">{c.qid}<ExternalLink size={10} className="ml-0.5 inline" /></a>
            <Button size="sm" className="ml-auto" onClick={() => onPick(c.qid)}>This one</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CompanyEditForm({ action, c }: { action: FormAction; c: { id: string; website: string | null; careersUrl: string | null; jobSearchUrl: string | null; linkedinUrl: string | null; notes: string | null } }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={c.id} />
      <Field label="Official website" htmlFor="c-web"><Input id="c-web" name="website" defaultValue={c.website ?? ""} placeholder="https://" /></Field>
      <Field label="Careers page" htmlFor="c-car"><Input id="c-car" name="careersUrl" defaultValue={c.careersUrl ?? ""} placeholder="https://" /></Field>
      <Field label="Job search page" htmlFor="c-js"><Input id="c-js" name="jobSearchUrl" defaultValue={c.jobSearchUrl ?? ""} placeholder="https://" /></Field>
      <Field label="LinkedIn company page" htmlFor="c-li" className="sm:col-span-2"><Input id="c-li" name="linkedinUrl" defaultValue={c.linkedinUrl ?? ""} placeholder="https://www.linkedin.com/company/…" /></Field>
      <Field label="Your notes" htmlFor="c-notes" className="sm:col-span-2"><Textarea id="c-notes" name="notes" rows={3} defaultValue={c.notes ?? ""} /></Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" disabled={pending}>Save</Button>
        {state?.error && <span className="text-sm text-danger">{state.error}</span>}
        {state?.ok && <span className="text-sm text-success">{state.message}</span>}
      </div>
    </form>
  );
}

export function ContactForm({ action, companyId }: { action: FormAction; companyId: string }) {
  const [state, formAction, pending] = useActionState(action, null);
  return (
    <form action={formAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="companyId" value={companyId} />
      <Field label="Name" htmlFor="k-name"><Input id="k-name" name="name" /></Field>
      <Field label="Position" htmlFor="k-pos"><Input id="k-pos" name="position" placeholder="e.g. Talent Acquisition Partner" /></Field>
      <Field label="Professional email" htmlFor="k-email"><Input id="k-email" name="email" type="email" /></Field>
      <Field label="Public LinkedIn profile" htmlFor="k-li"><Input id="k-li" name="linkedinUrl" placeholder="https://www.linkedin.com/in/…" /></Field>
      <Field label="Where you found it" htmlFor="k-src" className="sm:col-span-2" hint="The public page that shows this contact. Used to check and record where it came from.">
        <Input id="k-src" name="sourceUrl" placeholder="https://" />
      </Field>
      <Field label="Notes" htmlFor="k-notes" className="sm:col-span-2"><Input id="k-notes" name="notes" /></Field>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button type="submit" variant="primary" disabled={pending}><Plus size={14} />Add contact</Button>
        {state?.error && <span className="text-sm text-danger">{state.error}</span>}
        {state?.ok && <span className="text-sm text-success">{state.message}</span>}
      </div>
      <p className="text-xs text-muted sm:col-span-2">Never enter a guessed address (such as firstname.lastname@company.com). Added contacts are marked “not independently verified” until checked against a public page.</p>
    </form>
  );
}

export function ContactChecks({ id, hasEmail, hasSource, action }: { id: string; hasEmail: boolean; hasSource: boolean; action: FormAction }) {
  const [state, formAction, pending] = useActionState(action, null);
  if (!hasEmail) return null;
  return (
    <form action={formAction} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="id" value={id} />
      <button name="kind" value="domain" className="rounded border border-border px-1.5 py-0.5 text-xs hover:bg-surface-2" disabled={pending}>Check email domain</button>
      {hasSource && <button name="kind" value="page" className="rounded border border-border px-1.5 py-0.5 text-xs hover:bg-surface-2" disabled={pending}>Verify on source page</button>}
      {pending && <Loader2 size={12} className="animate-spin text-muted" />}
      {state?.message && <span className="text-xs text-muted">{state.message}</span>}
      {state?.error && <span className="text-xs text-danger">{state.error}</span>}
    </form>
  );
}

export function CompanyLink({ id, name }: { id: string; name: string }) {
  return <Link href={`/companies/${id}`} className="font-medium hover:underline">{name}</Link>;
}

/** Priority picker that saves as soon as you change it. */
export function PrioritySelect({ id, value, action }: { id: string; value: number; action: (f: FormData) => Promise<void> }) {
  const [pending, start] = useTransition();
  return (
    <Select aria-label="Priority" className="min-w-[6.5rem] text-xs" defaultValue={String(value)} disabled={pending}
      onChange={(e) => { const f = new FormData(); f.set("id", id); f.set("priority", e.target.value); start(() => action(f)); }}>
      <option value="2">Top</option><option value="1">High</option><option value="0">Normal</option>
    </Select>
  );
}
