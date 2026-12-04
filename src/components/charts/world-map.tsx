"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export interface MapCountry { cc: string | null; name: string; d: string; n: number; bin: number }

/** Choropleth of job counts. Hover shows the count; click opens that country's jobs. */
export interface MapDot { cc: string; name: string; x: number; y: number; n: number; bin: number }

export function WorldMap({ width, height, countries, markers = [], bins, unit = "jobs", linkBase = "/jobs?country=" }: {
  width: number;
  height: number;
  countries: MapCountry[];
  markers?: MapDot[];
  bins: number[];
  unit?: string;
  linkBase?: string;
}) {
  const router = useRouter();
  const [hover, setHover] = useState<{ c: { name: string; n: number; cc: string | null }; x: number; y: number } | null>(null);
  const legend = bins.map((b, i) => {
    const lo = i === 0 ? 1 : bins[i - 1] + 1;
    return { bin: i + 1, label: lo === b ? String(b) : `${lo}–${b}` };
  });
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={`World map of ${unit} by country`}
        onMouseLeave={() => setHover(null)}>
        {countries.map((c, i) => (
          <path key={i} d={c.d} fill={`var(--seq-${c.bin})`} stroke="var(--surface)" strokeWidth={0.6}
            className={c.n ? "cursor-pointer transition-opacity hover:opacity-80" : ""}
            onMouseMove={(e) => {
              const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
              setHover({ c, x: e.clientX - r.left, y: e.clientY - r.top });
            }}
            onClick={() => { if (c.n && c.cc) router.push(`${linkBase}${c.cc}`); }}>
            <title>{`${c.name}: ${c.n} ${unit}`}</title>
          </path>
        ))}
        {markers.map((m) => (
          <circle key={m.cc} cx={m.x} cy={m.y} r={5} fill={`var(--seq-${m.bin})`} stroke="var(--surface)" strokeWidth={2} className="cursor-pointer"
            onMouseMove={(e) => {
              const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
              setHover({ c: m, x: e.clientX - r.left, y: e.clientY - r.top });
            }}
            onClick={() => router.push(`${linkBase}${m.cc}`)}>
            <title>{`${m.name}: ${m.n} ${unit}`}</title>
          </circle>
        ))}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute z-10 rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs shadow-md"
          style={{ left: Math.min(hover.x + 12, width), top: hover.y + 12 }}>
          <p className="font-medium">{hover.c.name}</p>
          <p className="tabular text-muted">{hover.c.n ? `${hover.c.n} ${unit}${hover.c.cc ? " · click to view" : ""}` : `No ${unit}`}</p>
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted" aria-hidden="true">
        <span className="flex items-center gap-1"><span className="inline-block h-3 w-4 rounded-sm" style={{ background: "var(--seq-0)" }} />None</span>
        {markers.length > 0 && <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-surface" style={{ background: "var(--seq-3)" }} />Small country</span>}
        {legend.map((l) => <span key={l.bin} className="flex items-center gap-1"><span className="inline-block h-3 w-4 rounded-sm" style={{ background: `var(--seq-${l.bin})` }} />{l.label}</span>)}
      </div>
    </div>
  );
}
