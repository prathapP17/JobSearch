"use client";
import { useState, useTransition, type ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { JobPreferenceData, SearchCriteria } from "@/types/domain";
import { SPONSORSHIP_STATUSES } from "@/types/domain";
import {
  CAREER_CATEGORIES, CAREER_LEVELS, COMPENSATION_EXTRAS, CURRENCIES, EMPLOYMENT_TYPES, INDUSTRIES, WORK_ARRANGEMENTS,
} from "@/modules/preferences/taxonomy";
import { COUNTRIES } from "@/lib/countries";
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, Notice, Select, Textarea } from "@/components/shared/ui";
import { ChipGroup, CountryPicker, TagInput } from "./pickers";
import type { SaveResult } from "./profile-editor";
import { cn } from "@/lib/cn";
import { RECOMMENDED_SUMMARY, withRecommendedSearch } from "@/modules/candidate/defaults";
import { LANGUAGE_LABEL } from "@/modules/job-discovery/language";

function SaveBar({ dirty, pending, status, onSave, label }: { dirty: boolean; pending: boolean; status: { ok: boolean; text: string } | null; onSave: () => void; label: string }) {
  return (
    <div className="flex items-center justify-end gap-3 border-t border-border px-5 py-3">
      <span role="status" className={cn("mr-auto text-sm", status ? (status.ok ? "text-success" : "text-danger") : "text-muted")}>
        {status?.text ?? (dirty ? "Unsaved changes" : "")}
      </span>
      <Button variant="primary" onClick={onSave} disabled={pending}>{pending ? "Saving…" : label}</Button>
    </div>
  );
}

function useSaver<T>(initial: T, save: (v: T) => Promise<SaveResult>) {
  const [value, setValue] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const update = (fn: (v: T) => T) => { setValue((v) => fn(structuredClone(v))); setDirty(true); setStatus(null); };
  const onSave = () => start(async () => {
    const r = await save(value);
    setStatus(r.ok ? { ok: true, text: r.message ?? "Saved." } : { ok: false, text: r.error });
    if (r.ok) setDirty(false);
  });
  return { value, update, dirty, status, pending, onSave };
}

const num = (s: string) => (s.trim() === "" ? null : Math.max(0, Number(s.replace(/[, ]/g, "")) || 0));

/* ------------------------------------------------------------------ */

export function JobPreferenceForm({ initial, onSave }: { initial: JobPreferenceData; onSave: (d: JobPreferenceData) => Promise<SaveResult> }) {
  const { value: d, update, ...s } = useSaver(initial, onSave);
  const c = d.compensation;
  const a = d.workAuthorisation;

  return (
    <Card>
      <CardHeader title="Career preferences" description="Compensation, work authorisation and relocation. Used to assess every opportunity." />
      <CardBody className="space-y-8">
        <section>
          <h3 className="mb-3 text-sm font-semibold">Compensation</h3>
          <div className="grid gap-3 sm:grid-cols-5">
            <Field label="Currency"><Select value={c.currency} onChange={(e) => update((v) => ({ ...v, compensation: { ...v.compensation, currency: e.target.value } }))}>
              {CURRENCIES.map((x) => <option key={x}>{x}</option>)}</Select></Field>
            <Field label="Period"><Select value={c.period} onChange={(e) => update((v) => ({ ...v, compensation: { ...v.compensation, period: e.target.value as JobPreferenceData["compensation"]["period"] } }))}>
              <option value="annual">Annual</option><option value="monthly">Monthly</option><option value="hourly">Hourly</option></Select></Field>
            {(["minimum", "preferred", "ideal"] as const).map((k) => (
              <Field key={k} label={k === "minimum" ? "Minimum acceptable" : k === "preferred" ? "Preferred" : "Ideal"}>
                <Input inputMode="numeric" value={c[k] ?? ""} placeholder="Not set"
                  onChange={(e) => update((v) => ({ ...v, compensation: { ...v.compensation, [k]: num(e.target.value) } }))} />
              </Field>
            ))}
          </div>
          {c.minimum !== null && c.preferred !== null && c.minimum > c.preferred && (
            <p className="mt-2 text-xs text-warning">Minimum is higher than preferred.</p>
          )}
          <Field label="Priority" className="mt-4" hint="Balanced is recommended: salary is weighed alongside growth, employer quality and realistic entry.">
            <ChipGroup value={[c.priority]} onChange={(x) => x.length && update((v) => ({ ...v, compensation: { ...v.compensation, priority: x[x.length - 1] as typeof c.priority } }))}
              options={[{ id: "balanced", label: "Balanced" }, { id: "growth", label: "Career growth first" }, { id: "entry", label: "Realistic entry first" }, { id: "salary", label: "Salary first" }]} />
          </Field>
          <Field label="Also interested in" className="mt-4">
            <ChipGroup options={COMPENSATION_EXTRAS} value={c.interestedIn} onChange={(x) => update((v) => ({ ...v, compensation: { ...v.compensation, interestedIn: x } }))} />
          </Field>
          <Field label="Benefits notes" className="mt-4">
            <Textarea rows={2} value={c.benefitsNotes} onChange={(e) => update((v) => ({ ...v, compensation: { ...v.compensation, benefitsNotes: e.target.value } }))} />
          </Field>
          <p className="mt-3 text-xs text-muted">Jobs without disclosed salary are shown as &ldquo;Not Disclosed&rdquo; and are never rejected for that reason. Foreign salaries keep their original currency; INR conversions will always show their source and date.</p>
        </section>

        <section>
          <h3 className="mb-1 text-sm font-semibold">Work authorisation and sponsorship</h3>
          <p className="mb-3 text-[13px] text-muted">Only list rights you hold and can evidence. Nothing here is assumed or inferred.</p>
          <Field label="Countries where you currently hold work rights">
            <CountryPicker value={a.currentCountries} showRegions={false} onChange={(x) => update((v) => ({ ...v, workAuthorisation: { ...v.workAuthorisation, currentCountries: x } }))} />
          </Field>
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={a.sponsorshipNeededElsewhere} onChange={(e) => update((v) => ({ ...v, workAuthorisation: { ...v.workAuthorisation, sponsorshipNeededElsewhere: e.target.checked } }))} />
            I need employer sponsorship in all other countries
          </label>

          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[13px] font-medium">Other evidenced authorisations (e.g. a graduate visa)</p>
              <Button size="sm" onClick={() => update((v) => ({ ...v, workAuthorisation: { ...v.workAuthorisation, otherAuthorisations: [...v.workAuthorisation.otherAuthorisations, { country: "AU", basis: "", validUntil: "" }] } }))}><Plus size={14} />Add</Button>
            </div>
            {!a.otherAuthorisations.length && <p className="text-sm text-muted">None recorded.</p>}
            {a.otherAuthorisations.map((o, i) => {
              const set = (patch: Partial<typeof o>) => update((v) => ({ ...v, workAuthorisation: { ...v.workAuthorisation, otherAuthorisations: v.workAuthorisation.otherAuthorisations.map((x, j) => (j === i ? { ...x, ...patch } : x)) } }));
              return (
                <div key={i} className="mb-2 grid items-end gap-2 sm:grid-cols-[1fr_2fr_1fr_auto]">
                  <Field label="Country"><Select value={o.country} onChange={(e) => set({ country: e.target.value })}>{COUNTRIES.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</Select></Field>
                  <Field label="Basis (visa / status)"><Input value={o.basis} onChange={(e) => set({ basis: e.target.value })} /></Field>
                  <Field label="Valid until"><Input type="date" value={o.validUntil} onChange={(e) => set({ validUntil: e.target.value })} /></Field>
                  <Button variant="ghost" aria-label="Remove" onClick={() => update((v) => ({ ...v, workAuthorisation: { ...v.workAuthorisation, otherAuthorisations: v.workAuthorisation.otherAuthorisations.filter((_, j) => j !== i) } }))}><Trash2 size={14} /></Button>
                </div>
              );
            })}
          </div>
          <Field label="Notes" className="mt-3"><Textarea rows={2} value={a.notes} onChange={(e) => update((v) => ({ ...v, workAuthorisation: { ...v.workAuthorisation, notes: e.target.value } }))} /></Field>

          <details className="mt-4 text-sm">
            <summary className="cursor-pointer text-muted hover:text-text">How each job&apos;s eligibility will be classified</summary>
            <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-[13px]">
              {Object.values(SPONSORSHIP_STATUSES).map((l) => <li key={l}>{l}</li>)}
            </ol>
            <p className="mt-2 text-[13px] text-muted">Missing information is never read as a yes or a no. Remote roles are not assumed to accept applicants based in India unless the listing says so.</p>
          </details>
        </section>

        <section>
          <h3 className="mb-3 text-sm font-semibold">Relocation</h3>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={d.relocation.willing} onChange={(e) => update((v) => ({ ...v, relocation: { ...v.relocation, willing: e.target.checked } }))} />
            Willing to relocate internationally
          </label>
          <Field label="Relocation notes" className="mt-3"><Textarea rows={2} value={d.relocation.notes} onChange={(e) => update((v) => ({ ...v, relocation: { ...v.relocation, notes: e.target.value } }))} /></Field>
        </section>
      </CardBody>
      <SaveBar {...s} label="Save career preferences" />
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-sm font-semibold">{title}</h3>
      {hint && <p className="mt-0.5 text-[13px] text-muted">{hint}</p>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function SearchProfileForm({ id, initialName, initial, onSave }: {
  id: string;
  initialName: string;
  initial: SearchCriteria;
  onSave: (id: string, name: string, c: SearchCriteria) => Promise<SaveResult>;
}) {
  const [name, setName] = useState(initialName);
  const { value: c, update, ...s } = useSaver(initial, (v) => onSave(id, name, v));
  const set = <K extends keyof SearchCriteria>(k: K, val: SearchCriteria[K]) => update((v) => ({ ...v, [k]: val }));
  const [expanded, setExpanded] = useState<string | null>(null);

  const totalTitles = CAREER_CATEGORIES.filter((cat) => c.categories.includes(cat.id))
    .reduce((n, cat) => n + (cat.titles.filter((t) => c.titles.includes(t)).length || cat.titles.length), 0) + c.customTitles.length;

  return (
    <Card>
      <CardHeader title="Search criteria" description="Select as many categories, titles and countries as you like." />
      <CardBody className="space-y-8">
        <div className="rounded-md border border-border bg-surface-2/40 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Recommended defaults for your profile</p>
            <Button type="button" size="sm" onClick={() => update((v) => withRecommendedSearch(v))}>Apply recommended defaults</Button>
          </div>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-muted">{RECOMMENDED_SUMMARY.map((x) => <li key={x}>{x}</li>)}</ul>
          <p className="mt-1.5 text-xs text-muted">Applying fills the form only; your titles, keywords, excluded and preferred countries, cities and sources are kept. Nothing changes until you save.</p>
        </div>

        <Field label="Profile name" htmlFor="sp-name"><Input id="sp-name" value={name} onChange={(e) => { setName(e.target.value); update((v) => v); }} className="max-w-md" /></Field>

        <Block title="Job categories and titles" hint={`Select categories; expand one to narrow it to specific titles (none selected = all titles). ${totalTitles} titles currently in scope.`}>
          <div className="grid gap-2 md:grid-cols-2">
            {CAREER_CATEGORIES.map((cat) => {
              const on = c.categories.includes(cat.id);
              const picked = cat.titles.filter((t) => c.titles.includes(t));
              return (
                <div key={cat.id} className={cn("rounded-md border p-2.5", on ? "border-accent/50 bg-accent-soft/40" : "border-border")}>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" id={`cat-${cat.id}`} checked={on}
                      onChange={(e) => set("categories", e.target.checked ? [...c.categories, cat.id] : c.categories.filter((x) => x !== cat.id))} />
                    <label htmlFor={`cat-${cat.id}`} className="flex-1 text-sm font-medium">{cat.label}</label>
                    <button className="text-xs text-muted hover:text-text" onClick={() => setExpanded(expanded === cat.id ? null : cat.id)}>
                      {picked.length ? `${picked.length} of ${cat.titles.length}` : `All ${cat.titles.length}`} ▾
                    </button>
                  </div>
                  {expanded === cat.id && (
                    <div className="mt-2.5">
                      <ChipGroup options={cat.titles} value={picked} label={`${cat.label} titles`}
                        onChange={(sel) => update((v) => ({
                          ...v,
                          titles: [...v.titles.filter((t) => !cat.titles.includes(t)), ...sel],
                          categories: sel.length && !v.categories.includes(cat.id) ? [...v.categories, cat.id] : v.categories,
                        }))} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <Field label="Custom job titles" className="mt-4"><TagInput value={c.customTitles} onChange={(x) => set("customTitles", x)} placeholder="e.g. Strategy & Operations Associate" /></Field>
        </Block>

        <Block title="Keywords">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Include keywords" hint="Matched in title or description"><TagInput value={c.keywords} onChange={(x) => set("keywords", x)} placeholder="e.g. ESG, transformation" /></Field>
            <Field label="Exclude keywords"><TagInput value={c.excludedKeywords} onChange={(x) => set("excludedKeywords", x)} placeholder="e.g. senior director, 10+ years" /></Field>
          </div>
        </Block>

        <Block title="Career level" hint="Seniority will be judged from actual responsibilities and experience required — not titles alone.">
          <ChipGroup options={CAREER_LEVELS} value={c.careerLevels} onChange={(x) => set("careerLevels", x)} label="Career levels" />
        </Block>

        <div className="grid gap-8 md:grid-cols-2">
          <Block title="Employment type"><ChipGroup options={EMPLOYMENT_TYPES} value={c.employmentTypes} onChange={(x) => set("employmentTypes", x)} label="Employment types" /></Block>
          <Block title="Work arrangement"><ChipGroup options={WORK_ARRANGEMENTS} value={c.workArrangements} onChange={(x) => set("workArrangements", x)} label="Work arrangements" /></Block>
        </div>

        <Block title="Geography">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={c.worldwide} onChange={(e) => set("worldwide", e.target.checked)} />
            Search worldwide <Badge tone="accent">Recommended</Badge>
          </label>
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            {!c.worldwide && (
              <Field label="Search in these countries">
                <CountryPicker value={c.includeCountries} onChange={(x) => set("includeCountries", x)} />
                {!c.includeCountries.length && <p className="mt-1 text-xs text-warning">Select at least one country, or switch back to worldwide.</p>}
              </Field>
            )}
            <Field label="Preferred countries (priority order)" hint="Ranked higher in results; does not restrict the search.">
              <CountryPicker value={c.preferredCountries} ordered showRegions={false} onChange={(x) => set("preferredCountries", x)} />
            </Field>
            <Field label="Excluded countries"><CountryPicker value={c.excludedCountries} showRegions={false} onChange={(x) => set("excludedCountries", x)} /></Field>
            <Field label="Cities"><TagInput value={c.cities} onChange={(x) => set("cities", x)} placeholder="e.g. Singapore, Dubai, Melbourne" /></Field>
          </div>
          <p className="mt-3 text-xs text-muted">An interactive world map will be added with the analytics dashboard (Phase 6).</p>
        </Block>

        <div className="grid gap-8 md:grid-cols-2">
          <Block title="Industries" hint="None selected = all industries."><ChipGroup options={INDUSTRIES} value={c.industries} onChange={(x) => set("industries", x)} label="Industries" /></Block>
          <Block title="Listing language" hint="Keeps listings in these languages. Listings whose language is unclear are always kept. None selected = any language.">
            <ChipGroup options={Object.entries(LANGUAGE_LABEL).map(([id, label]) => ({ id, label }))} value={c.listingLanguages ?? []} onChange={(x) => set("listingLanguages", x)} label="Listing languages" />
          </Block>
          <Block title="Posting date">
            <Select className="max-w-xs" value={c.postedWithinDays ?? ""} onChange={(e) => set("postedWithinDays", e.target.value ? Number(e.target.value) : null)}>
              <option value="">Any time</option>
              {[1, 3, 7, 14, 30, 60, 90].map((n) => <option key={n} value={n}>Last {n} day{n > 1 ? "s" : ""}</option>)}
            </Select>
          </Block>
        </div>

        {c.categories.length === 0 && !c.customTitles.length && !c.keywords.length && (
          <Notice tone="warning">No categories, titles or keywords are selected — a search would have nothing to look for.</Notice>
        )}
      </CardBody>
      <SaveBar {...s} label="Save search profile" />
    </Card>
  );
}
