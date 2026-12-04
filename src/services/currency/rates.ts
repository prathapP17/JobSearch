/** Exchange-rate maths, kept free of I/O so it can be unit tested. */

export interface FxRates {
  /** EUR-based reference rates: 1 EUR = rate units. */
  eur: Record<string, number>;
  /** Date the rates apply to (from the source). */
  date: string;
  fetchedAt: string;
  source: string;
}

/**
 * Gulf currencies are not in the ECB set. They are pegged to the US dollar at fixed
 * official rates (units per USD), which are applied via the ECB USD rate.
 */
export const USD_PEGS: Record<string, { perUsd: number; note: string }> = {
  AED: { perUsd: 3.6725, note: "UAE dirham official USD peg" },
  SAR: { perUsd: 3.75, note: "Saudi riyal official USD peg" },
  QAR: { perUsd: 3.64, note: "Qatari riyal official USD peg" },
  BHD: { perUsd: 0.376, note: "Bahraini dinar official USD peg" },
  OMR: { perUsd: 0.3845, note: "Omani rial official USD peg" },
};

export function parseEcbXml(xml: string, now = new Date()): FxRates {
  const date = xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1];
  if (!date) throw new Error("ECB response did not contain a rates date");
  const eur: Record<string, number> = { EUR: 1 };
  for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) eur[m[1]] = Number(m[2]);
  if (!eur.INR || !eur.USD) throw new Error("ECB response is missing INR or USD");
  return { eur, date, fetchedAt: now.toISOString(), source: "European Central Bank euro reference rates" };
}

export interface Conversion {
  inr: number;
  /** INR per 1 unit of the original currency. */
  rate: number;
  source: string;
  date: string;
}

export function rateToInr(currency: string, fx: FxRates): { rate: number; source: string } | null {
  const c = currency.toUpperCase();
  if (c === "INR") return { rate: 1, source: "No conversion needed" };
  const inrPerEur = fx.eur.INR;
  if (fx.eur[c]) return { rate: inrPerEur / fx.eur[c], source: `${fx.source}, ${fx.date}` };
  const peg = USD_PEGS[c];
  if (peg && fx.eur.USD) return { rate: inrPerEur / fx.eur.USD / peg.perUsd, source: `${fx.source}, ${fx.date} (USD) and ${peg.note}` };
  return null;
}

/** Multiplier to annualise a pay period as written by a source (e.g. "monthly", Lever "per-hour-wage"). */
export function annualFactor(period: string | null | undefined): number | null {
  if (!period) return null;
  const p = period.toLowerCase();
  if (/hour/.test(p)) return 2080;
  if (/week/.test(p)) return 52;
  if (/day|daily/.test(p)) return 260;
  if (/month/.test(p)) return 12;
  if (/year|annual|annum/.test(p)) return 1;
  return null;
}

export function convertToInr(amount: number, currency: string, fx: FxRates): Conversion | null {
  const r = rateToInr(currency, fx);
  if (!r) return null;
  return { inr: Math.round(amount * r.rate), rate: r.rate, source: r.source, date: fx.date };
}
