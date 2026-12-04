const DAY = 86_400_000;

export function relativeDate(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "";
  const d = new Date(iso).getTime();
  const days = Math.floor((now - d) / DAY);
  if (days < 0) return formatDate(iso);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  if (days < 365) return `${Math.floor(days / 30)} month${days >= 60 ? "s" : ""} ago`;
  return formatDate(iso);
}

export const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const formatDateTime = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Salary exactly as disclosed — original currency, never converted or estimated here. */
export function formatSalary(j: { salaryMin: number | null; salaryMax: number | null; salaryCurrency: string | null; salaryPeriod: string | null; salaryText: string | null }): string | null {
  if (j.salaryMin || j.salaryMax) {
    const fmt = (n: number) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(n);
    const range = j.salaryMin && j.salaryMax && j.salaryMin !== j.salaryMax ? `${fmt(j.salaryMin)}–${fmt(j.salaryMax)}` : fmt((j.salaryMin || j.salaryMax)!);
    const period = j.salaryPeriod ? ` / ${j.salaryPeriod.replace(/ly$/, "").replace(/^per[_ ]/, "").toLowerCase()}` : "";
    return `${j.salaryCurrency ?? ""} ${range}${period}`.trim();
  }
  return j.salaryText;
}

/** Indian-style amounts: 12.5 L (lakh) / 1.2 Cr (crore). */
export function formatLakh(inr: number): string {
  if (inr >= 1e7) return `${(inr / 1e7).toFixed(inr >= 1e8 ? 0 : 1)} Cr`;
  if (inr >= 1e5) return `${(inr / 1e5).toFixed(inr >= 1e6 ? 0 : 1)} L`;
  return new Intl.NumberFormat("en-IN").format(Math.round(inr));
}
