"use client";
import { useState, useTransition, type ReactNode } from "react";
import { Check, Plus, Trash2, X } from "lucide-react";
import type {
  CandidateProfileData, EducationEntry, ExperienceEntry, SimpleEntry, SkillCategory, SkillEntry, Sourced,
} from "@/types/domain";
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, Select, Textarea } from "@/components/shared/ui";
import { SourceBadge } from "@/components/shared/source-badge";
import { cn } from "@/lib/cn";
import { assessExperience, EMPLOYMENT_TYPE_LABEL, inferEmploymentType } from "@/modules/job-intelligence/experience";

export type SaveResult = { ok: true; message?: string } | { ok: false; error: string };

const uid = () => crypto.randomUUID();
const confirmed = <T extends { source: string; confidence?: number }>(x: T): T => ({ ...x, source: "user_confirmed", confidence: undefined });

type PersonalKey = keyof CandidateProfileData["personal"];
const PERSONAL: { key: PersonalKey; label: string; type?: string; long?: boolean }[] = [
  { key: "name", label: "Full name" },
  { key: "email", label: "Email", type: "email" },
  { key: "phone", label: "Phone", type: "tel" },
  { key: "location", label: "Location" },
  { key: "linkedinUrl", label: "LinkedIn URL", type: "url" },
  { key: "summary", label: "Professional summary", long: true },
];

export function ProfileEditor({ initial, onSave, saveLabel = "Save profile", banner }: {
  initial: CandidateProfileData;
  onSave: (data: CandidateProfileData) => Promise<SaveResult>;
  saveLabel?: string;
  banner?: ReactNode;
}) {
  const [data, setData] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<{ tone: "success" | "danger"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const update = (fn: (d: CandidateProfileData) => CandidateProfileData) => {
    setData((d) => fn(structuredClone(d)));
    setDirty(true);
    setStatus(null);
  };

  const setScalar = (key: PersonalKey | "careerObjectives", value: string) =>
    update((d) => {
      const next: Sourced<string> = value.trim() ? { value, source: "user_confirmed" } : { value: null, source: "unavailable" };
      if (key === "careerObjectives") d.careerObjectives = next;
      else d.personal[key] = next;
      return d;
    });

  const save = () =>
    start(async () => {
      const res = await onSave(data);
      if (res.ok) {
        setDirty(false);
        setStatus({ tone: "success", text: res.message ?? "Saved." });
      } else setStatus({ tone: "danger", text: res.error });
    });

  return (
    <div className="space-y-6 pb-24">
      {banner}

      <Card>
        <CardHeader title="Personal and professional information" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          {PERSONAL.map(({ key, label, type, long }) => {
            const f = data.personal[key];
            const labelEl = <span className="flex items-center gap-2">{label}<SourceBadge source={f.source} confidence={f.confidence} /></span>;
            return (
              <Field key={key} label={labelEl} className={long ? "sm:col-span-2" : ""} htmlFor={`p-${key}`}>
                {long ? (
                  <Textarea id={`p-${key}`} value={f.value ?? ""} rows={4} onChange={(e) => setScalar(key, e.target.value)} placeholder="Not found — add if you wish" />
                ) : (
                  <Input id={`p-${key}`} type={type ?? "text"} value={f.value ?? ""} onChange={(e) => setScalar(key, e.target.value)} placeholder="Not found — add if you wish" />
                )}
              </Field>
            );
          })}
          <Field className="sm:col-span-2" htmlFor="p-obj"
            label={<span className="flex items-center gap-2">Career objectives<SourceBadge source={data.careerObjectives.source} /></span>}>
            <Textarea id="p-obj" rows={3} value={data.careerObjectives.value ?? ""} onChange={(e) => setScalar("careerObjectives", e.target.value)} />
          </Field>
        </CardBody>
      </Card>

      <ListCard<EducationEntry>
        title="Education"
        items={data.education}
        onChange={(items) => update((d) => ({ ...d, education: items }))}
        make={() => ({ id: uid(), source: "user_confirmed", degree: "", institution: "", location: "", startDate: "", endDate: "", status: "completed" })}
        render={(e, set) => (
          <div className="grid gap-3 sm:grid-cols-6">
            <Field label="Degree / qualification" className="sm:col-span-3"><Input value={e.degree} onChange={(x) => set({ degree: x.target.value })} /></Field>
            <Field label="Institution" className="sm:col-span-3"><Input value={e.institution} onChange={(x) => set({ institution: x.target.value })} placeholder="Not found" /></Field>
            <Field label="Location" className="sm:col-span-2"><Input value={e.location} onChange={(x) => set({ location: x.target.value })} /></Field>
            <Field label="Start"><Input value={e.startDate} onChange={(x) => set({ startDate: x.target.value })} /></Field>
            <Field label="End"><Input value={e.endDate} onChange={(x) => set({ endDate: x.target.value })} /></Field>
            <Field label="Status" className="sm:col-span-2">
              <Select value={e.status} onChange={(x) => set({ status: x.target.value })}>
                <option value="completed">Completed</option>
                <option value="in_progress">In progress</option>
                <option value="unknown">Unknown</option>
              </Select>
            </Field>
          </div>
        )}
      />

      <ExperienceYearsCard data={data} onChange={(v) => update((d) => ({ ...d, experienceYearsConfirmed: v }))} />

      <ListCard<ExperienceEntry>
        title="Professional experience"
        items={data.experience}
        onChange={(items) => update((d) => ({ ...d, experience: items }))}
        make={() => ({ id: uid(), source: "user_confirmed", title: "", company: "", location: "", startDate: "", endDate: "", isCurrent: false, responsibilities: [], achievements: [] })}
        render={(e, set) => (
          <div className="grid gap-3 sm:grid-cols-6">
            <Field label="Job title" className="sm:col-span-3"><Input value={e.title} onChange={(x) => set({ title: x.target.value })} placeholder="Not found" /></Field>
            <Field label="Employer" className="sm:col-span-3"><Input value={e.company} onChange={(x) => set({ company: x.target.value })} placeholder="Not found" /></Field>
            <Field label="Location" className="sm:col-span-2"><Input value={e.location} onChange={(x) => set({ location: x.target.value })} /></Field>
            <Field label="Start"><Input value={e.startDate} onChange={(x) => set({ startDate: x.target.value })} /></Field>
            <Field label="End"><Input value={e.endDate} disabled={e.isCurrent} onChange={(x) => set({ endDate: x.target.value })} /></Field>
            <label className="flex items-end gap-2 pb-2 text-sm">
              <input type="checkbox" checked={e.isCurrent} onChange={(x) => set({ isCurrent: x.target.checked, endDate: x.target.checked ? "Present" : "" })} />
              Current
            </label>
            <Field label="Type of work" hint={e.employmentType ? undefined : inferEmploymentType(e.title, e.company) ? `Inferred: ${EMPLOYMENT_TYPE_LABEL[inferEmploymentType(e.title, e.company)!]}` : "Not set"}>
              <Select value={e.employmentType ?? ""} onChange={(x) => set({ employmentType: (x.target.value || null) as ExperienceEntry["employmentType"] })}>
                <option value="">Not set</option>
                {Object.entries(EMPLOYMENT_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Responsibilities" hint="One per line" className="sm:col-span-6">
              <Textarea rows={Math.max(3, e.responsibilities.length + 1)} value={e.responsibilities.join("\n")}
                onChange={(x) => set({ responsibilities: x.target.value.split("\n") })} />
            </Field>
            <Field label="Achievements" hint="One per line. Only include results you can evidence." className="sm:col-span-6">
              <Textarea rows={Math.max(2, e.achievements.length + 1)} value={e.achievements.join("\n")}
                onChange={(x) => set({ achievements: x.target.value.split("\n") })} />
            </Field>
          </div>
        )}
      />

      <SkillsCard skills={data.skills} onChange={(skills) => update((d) => ({ ...d, skills }))} />

      {([
        ["certifications", "Certifications", "Issuer / date"],
        ["languages", "Languages", "Proficiency"],
        ["projects", "Projects", "Description"],
        ["industries", "Industry experience", "Notes"],
      ] as const).map(([key, title, detailLabel]) => (
        <ListCard<SimpleEntry>
          key={key}
          title={title}
          compact
          items={data[key]}
          onChange={(items) => update((d) => ({ ...d, [key]: items }))}
          make={() => ({ id: uid(), source: "user_confirmed", name: "", detail: "" })}
          render={(e, set) => (
            <div className="grid gap-3 sm:grid-cols-5">
              <Field label="Name" className="sm:col-span-2"><Input value={e.name} onChange={(x) => set({ name: x.target.value })} /></Field>
              <Field label={detailLabel} className="sm:col-span-3"><Input value={e.detail} onChange={(x) => set({ detail: x.target.value })} /></Field>
            </div>
          )}
        />
      ))}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 backdrop-blur lg:left-60">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <span role="status" className={cn("mr-auto text-sm", status?.tone === "danger" ? "text-danger" : status ? "text-success" : "text-muted")}>
            {status?.text ?? (dirty ? "Unsaved changes" : "All changes saved")}
          </span>
          <Button variant="primary" onClick={save} disabled={pending}>{pending ? "Saving…" : saveLabel}</Button>
        </div>
      </div>
    </div>
  );
}

function ListCard<T extends { id: string; source: CandidateProfileData["skills"][number]["source"]; confidence?: number }>({
  title, items, onChange, make, render, compact,
}: {
  title: string;
  items: T[];
  onChange: (items: T[]) => void;
  make: () => T;
  render: (item: T, set: (patch: Partial<T>) => void) => ReactNode;
  compact?: boolean;
}) {
  const setItem = (i: number, patch: Partial<T>) => onChange(items.map((x, j) => (j === i ? confirmed({ ...x, ...patch }) : x)));
  const unconfirmed = items.filter((x) => x.source !== "user_confirmed").length;
  return (
    <Card>
      <CardHeader
        title={<span className="flex items-center gap-2">{title}<Badge>{items.length}</Badge></span>}
        actions={
          <>
            {unconfirmed > 0 && (
              <Button size="sm" variant="ghost" onClick={() => onChange(items.map(confirmed))} title="Mark every item in this section as reviewed by you">
                <Check size={14} />Confirm all
              </Button>
            )}
            <Button size="sm" onClick={() => onChange([...items, make()])}><Plus size={14} />Add</Button>
          </>
        }
      />
      <CardBody className={cn("space-y-3", compact && "space-y-2")}>
        {!items.length && <p className="text-sm text-muted">Nothing recorded. Add an entry if it applies to you.</p>}
        {items.map((item, i) => (
          <div key={item.id} className="rounded-md border border-border p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <SourceBadge source={item.source} confidence={item.confidence} />
              <div className="flex gap-1">
                {item.source !== "user_confirmed" && (
                  <Button size="sm" variant="ghost" onClick={() => setItem(i, {})} title="Mark as reviewed"><Check size={14} />Confirm</Button>
                )}
                <Button size="sm" variant="ghost" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={14} /></Button>
              </div>
            </div>
            {render(item, (patch) => setItem(i, patch))}
          </div>
        ))}
      </CardBody>
    </Card>
  );
}

function ExperienceYearsCard({ data, onChange }: { data: CandidateProfileData; onChange: (v: number | null) => void }) {
  const b = assessExperience(data);
  const confirmed = data.experienceYearsConfirmed ?? null;
  const COUNTED: Record<string, string> = { professional: "Professional", internship: "Internship", part_time: "Part-time", volunteer: "Volunteer", during_study: "During study", undated: "Not counted" };
  return (
    <Card>
      <CardHeader title="Total professional experience" description="Used to judge experience and seniority for every job. Your confirmed total always takes priority and is never changed automatically." />
      <CardBody className="space-y-4">
        <div className="flex flex-wrap items-end gap-6">
          <div>
            <p className="text-xs text-muted">Estimated from your roles</p>
            <p className="tabular text-lg font-semibold">{b.professionalYears === null ? "—" : `${b.professionalYears} years`} <span className="text-xs font-normal text-muted">({b.confidence} confidence)</span></p>
            <p className="max-w-md text-xs text-muted">{b.summary}</p>
          </div>
          <Field label={<span className="flex items-center gap-2">Your confirmed total{confirmed !== null && <SourceBadge source="user_confirmed" />}</span>} hint="Count only professional work you would describe to an employer. Leave empty to use the estimate." htmlFor="p-years">
            <div className="flex items-center gap-2">
              <Input id="p-years" type="number" min={0} max={60} step={0.5} className="w-28" value={confirmed ?? ""} placeholder="e.g. 1.5"
                onChange={(e) => onChange(e.target.value === "" ? null : Math.max(0, Math.min(60, Number(e.target.value))))} />
              <span className="text-sm text-muted">years</span>
            </div>
          </Field>
        </div>
        <p className="text-[13px]"><span className="text-muted">Used for matching: </span><span className="font-medium">{b.usedYears === null ? "not available" : `${b.usedYears} years`}</span> <span className="text-muted">— {b.usedSource}.</span>
          {confirmed !== null && b.professionalYears !== null && Math.abs(confirmed - b.professionalYears) >= 1 && <span className="text-warning"> The estimate differs from your confirmed total; your total is kept.</span>}</p>
        {b.roles.length > 0 && (
          <ul className="divide-y divide-border rounded-md border border-border text-[13px]">
            {b.roles.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
                <span className="font-medium">{r.title || "Untitled role"}</span>
                <span className="text-muted">{EMPLOYMENT_TYPE_LABEL[r.type]}{r.typeSource === "you" ? "" : r.typeSource === "inferred" ? " (inferred)" : " (assumed)"}</span>
                <Badge tone={r.counted === "professional" ? "success" : r.counted === "undated" ? "neutral" : "info"}>{COUNTED[r.counted]}</Badge>
                {r.months !== null && <span className="tabular text-xs text-muted">{Math.round((r.months / 12) * 10) / 10} yrs{r.precision === "year" ? " (year-only dates)" : ""}</span>}
                <span className="w-full text-xs text-muted">{r.note}</span>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

const CATEGORY_LABEL: Record<SkillCategory, string> = { business: "Business", technical: "Technical", software: "Software", other: "Other" };

function SkillsCard({ skills, onChange }: { skills: SkillEntry[]; onChange: (s: SkillEntry[]) => void }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<SkillCategory>("business");
  const add = () => {
    const n = name.trim();
    if (!n || skills.some((s) => s.name.toLowerCase() === n.toLowerCase())) return;
    onChange([...skills, { id: uid(), source: "user_confirmed", name: n, category }]);
    setName("");
  };
  const tone = (s: SkillEntry) =>
    s.source === "user_confirmed" ? "border-success/40" : s.source === "user_stated" ? "border-warning/50 border-dashed" : (s.confidence ?? 1) < 0.6 ? "border-warning/50" : "border-info/40";

  return (
    <Card>
      <CardHeader
        title={<span className="flex items-center gap-2">Skills<Badge>{skills.length}</Badge></span>}
        description="Click a skill to confirm it. Solid green = confirmed, blue = from resume, amber = low confidence, dashed = stated but unverified."
        actions={skills.some((s) => s.source !== "user_confirmed") ? (
          <Button size="sm" variant="ghost" onClick={() => onChange(skills.map(confirmed))}><Check size={14} />Confirm all</Button>
        ) : undefined}
      />
      <CardBody>
        {(["business", "software", "technical", "other"] as SkillCategory[]).map((cat) => {
          const list = skills.filter((s) => s.category === cat);
          if (!list.length) return null;
          return (
            <div key={cat} className="mb-3">
              <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">{CATEGORY_LABEL[cat]}</p>
              <div className="flex flex-wrap gap-1.5">
                {list.map((s) => (
                  <span key={s.id} className={cn("inline-flex items-center rounded-md border bg-surface text-[13px]", tone(s))} title={s.evidence ?? undefined}>
                    <button className="px-2 py-1" onClick={() => onChange(skills.map((x) => (x.id === s.id ? confirmed(x) : x)))}>
                      {s.name}{s.source === "user_confirmed" && <Check size={12} className="ml-1 inline text-success" />}
                    </button>
                    <button aria-label={`Remove ${s.name}`} className="border-l border-border px-1.5 py-1 text-muted hover:text-danger" onClick={() => onChange(skills.filter((x) => x.id !== s.id))}>
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          );
        })}
        {!skills.length && <p className="mb-3 text-sm text-muted">No skills recorded.</p>}
        <div className="flex flex-wrap gap-2">
          <Input className="max-w-xs" value={name} placeholder="Add a skill" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())} />
          <Select className="w-36" value={category} onChange={(e) => setCategory(e.target.value as SkillCategory)}>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
          <Button onClick={add}><Plus size={14} />Add skill</Button>
        </div>
      </CardBody>
    </Card>
  );
}
