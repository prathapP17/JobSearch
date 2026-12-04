"use client";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { COUNTRIES, REGIONS, countryName } from "@/lib/countries";
import { Button, Input } from "@/components/shared/ui";
import { cn } from "@/lib/cn";

export function ChipGroup({ options, value, onChange, label }: { options: readonly string[] | { id: string; label: string }[]; value: string[]; onChange: (v: string[]) => void; label?: string }) {
  const opts = options.map((o) => (typeof o === "string" ? { id: o, label: o } : o));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {opts.map((o) => {
        const on = value.includes(o.id);
        return (
          <button key={o.id} type="button" aria-pressed={on} onClick={() => toggle(o.id)}
            className={cn("rounded-full border px-2.5 py-1 text-[13px] transition-colors",
              on ? "border-accent bg-accent-soft font-medium text-accent" : "border-border-strong text-text/80 hover:bg-surface-2")}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function TagInput({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const parts = draft.split(",").map((s) => s.trim()).filter(Boolean).filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));
    if (parts.length) onChange([...value, ...parts]);
    setDraft("");
  };
  return (
    <div>
      <div className="flex gap-2">
        <Input value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <Button onClick={add} aria-label="Add"><Plus size={14} /></Button>
      </div>
      {value.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {value.map((v) => (
            <span key={v} className="inline-flex items-center gap-1 rounded-md bg-surface-2 py-0.5 pl-2 pr-1 text-[13px]">
              {v}
              <button aria-label={`Remove ${v}`} className="rounded p-0.5 text-muted hover:text-danger" onClick={() => onChange(value.filter((x) => x !== v))}><X size={12} /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Searchable multi-country selector with one-click region selection. */
export function CountryPicker({ value, onChange, ordered, showRegions = true }: { value: string[]; onChange: (v: string[]) => void; ordered?: boolean; showRegions?: boolean }) {
  const [q, setQ] = useState("");
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return COUNTRIES.filter((c) => !value.includes(c.code) && (c.name.toLowerCase().includes(s) || c.code.toLowerCase() === s)).slice(0, 8);
  }, [q, value]);
  const add = (codes: string[]) => onChange([...value, ...codes.filter((c) => !value.includes(c))]);
  const move = (i: number, d: -1 | 1) => {
    const next = [...value];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };

  return (
    <div>
      <div className="relative">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search countries…" aria-label="Search countries"
          onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) { e.preventDefault(); add([matches[0].code]); setQ(""); } }} />
        {matches.length > 0 && (
          <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border border-border bg-surface shadow-lg">
            {matches.map((c) => (
              <li key={c.code}>
                <button type="button" className="flex w-full justify-between px-3 py-1.5 text-left text-sm hover:bg-surface-2" onClick={() => { add([c.code]); setQ(""); }}>
                  {c.name}<span className="text-xs text-muted">{c.region}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {showRegions && (
        <div className="mt-2 flex flex-wrap gap-1">
          {Object.entries(REGIONS).map(([region, codes]) => (
            <button key={region} type="button" onClick={() => add(codes)} className="rounded border border-border px-1.5 py-0.5 text-xs text-muted hover:bg-surface-2 hover:text-text">
              + {region}
            </button>
          ))}
        </div>
      )}
      {value.length > 0 && (
        <div className={cn("mt-2", ordered ? "space-y-1" : "flex flex-wrap gap-1.5")}>
          {value.map((code, i) => (
            <span key={code} className={cn("inline-flex items-center gap-1 rounded-md bg-surface-2 py-0.5 pl-2 pr-1 text-[13px]", ordered && "flex w-full max-w-sm")}>
              {ordered && <span className="tabular w-5 text-xs text-muted">{i + 1}.</span>}
              <span className="flex-1">{countryName(code)}</span>
              {ordered && <>
                <button aria-label="Move up" disabled={i === 0} className="rounded p-0.5 text-muted hover:text-text disabled:opacity-30" onClick={() => move(i, -1)}><ArrowUp size={12} /></button>
                <button aria-label="Move down" disabled={i === value.length - 1} className="rounded p-0.5 text-muted hover:text-text disabled:opacity-30" onClick={() => move(i, 1)}><ArrowDown size={12} /></button>
              </>}
              <button aria-label={`Remove ${countryName(code)}`} className="rounded p-0.5 text-muted hover:text-danger" onClick={() => onChange(value.filter((x) => x !== code))}><X size={12} /></button>
            </span>
          ))}
          {value.length > 3 && <button className="text-xs text-muted underline" onClick={() => onChange([])}>Clear all</button>}
        </div>
      )}
    </div>
  );
}
