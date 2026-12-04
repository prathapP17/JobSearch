import Link from "next/link";

export interface BarDatum { key: string; label: string; n: number; href?: string; note?: string }

/**
 * Horizontal bars for one series: thin marks with rounded data-ends, value labels at the end,
 * a hover tooltip (title) and a table view underneath. One series → no legend; the card title names it.
 */
export function BarList({ data, unit = "jobs", total, tableLabel = "Show as table", emptyText = "No data yet." }: {
  data: BarDatum[];
  unit?: string;
  total?: number;
  tableLabel?: string;
  emptyText?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.n));
  if (!data.some((d) => d.n > 0)) return <p className="text-sm text-muted">{emptyText}</p>;
  return (
    <div>
      <ul className="space-y-1.5">
        {data.map((d) => {
          const pct = total ? Math.round((100 * d.n) / total) : null;
          const tip = `${d.label}: ${d.n} ${unit}${pct !== null ? ` (${pct}%)` : ""}${d.note ? ` — ${d.note}` : ""}`;
          const label = d.href ? <Link href={d.href} className="hover:underline">{d.label}</Link> : d.label;
          return (
            <li key={d.key} className="group grid grid-cols-[minmax(7rem,34%)_1fr] items-center gap-3 text-[13px]" title={tip}>
              <span className="truncate text-text/85">{label}</span>
              <span className="flex items-center gap-2">
                <span className="h-2.5 rounded-r-[4px] bg-[var(--viz-1)] transition-opacity group-hover:opacity-80" style={{ width: `${Math.max(d.n ? 1.5 : 0, (88 * d.n) / max)}%` }} />
                <span className="tabular shrink-0 text-text/85">{d.n}{pct !== null && <span className="text-muted"> · {pct}%</span>}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs text-muted hover:text-text">{tableLabel}</summary>
        <table className="mt-1 w-full text-xs">
          <thead className="text-left text-muted"><tr><th className="py-1 font-medium">Item</th><th className="py-1 text-right font-medium">Count</th>{total ? <th className="py-1 text-right font-medium">Share</th> : null}</tr></thead>
          <tbody>{data.map((d) => <tr key={d.key} className="border-t border-border"><td className="py-1">{d.label}</td><td className="tabular py-1 text-right">{d.n}</td>{total ? <td className="tabular py-1 text-right">{Math.round((100 * d.n) / total)}%</td> : null}</tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}
