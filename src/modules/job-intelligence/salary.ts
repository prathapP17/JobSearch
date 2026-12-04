/**
 * Reads pay information that is explicitly written in a job description.
 * Only figures next to pay wording are used; nothing is estimated.
 */
export interface ExtractedSalary {
  min: number;
  max: number | null;
  currency: string;
  period: "annual" | "monthly" | "hourly" | null;
  text: string;
}

const SYMBOLS: Record<string, string> = { "$": "USD", "US$": "USD", "£": "GBP", "€": "EUR", "₹": "INR", "A$": "AUD", "AU$": "AUD", "C$": "CAD", "CA$": "CAD", "S$": "SGD", "NZ$": "NZD", "¥": "JPY", "HK$": "HKD" };
const CODES = "USD|GBP|EUR|INR|AUD|CAD|SGD|NZD|JPY|AED|SAR|QAR|CHF|HKD|MYR|SEK|NOK|DKK|PLN|ZAR|BRL|MXN|KWD|BHD|OMR|Rs\\.?";
const CUR = `(?:US\\$|AU\\$|CA\\$|NZ\\$|HK\\$|A\\$|C\\$|S\\$|[$£€₹¥]|(?:${CODES})\\s?)`;
const NUM = "(\\d{1,3}(?:[,\\s]\\d{2,3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)\\s*([kKmM]|lpa|LPA|lakhs?|Lakhs?|L(?=\\b))?";
const RANGE = new RegExp(`(${CUR})\\s?${NUM}(?:\\s*(?:-|–|—|to)\\s*(${CUR})?\\s?${NUM})?`, "g");
const PAY_CONTEXT = /\b(salary|salaries|compensation|pay|base|range|ctc|package|remuneration|per annum|p\.a\.|annual|per year|a year|\/yr|\/year|per month|monthly|per hour|hourly|\/hr|lpa|ote|earnings|wage)\b/i;

function toNumber(raw: string, unit: string | undefined): number {
  let n = Number(raw.replace(/[,\s]/g, ""));
  const u = unit?.toLowerCase();
  if (u === "k") n *= 1_000;
  else if (u === "m") n *= 1_000_000;
  else if (u === "lpa" || u?.startsWith("lakh") || u === "l") n *= 100_000;
  return n;
}

function currencyOf(token: string): string | null {
  const t = token.trim().replace(/\s+/g, "");
  if (SYMBOLS[t]) return SYMBOLS[t];
  if (/^Rs\.?$/i.test(t)) return "INR";
  return /^[A-Z]{3}$/.test(t) ? t : null;
}

function periodOf(context: string, unit: string | undefined): ExtractedSalary["period"] {
  if (unit && /lpa/i.test(unit)) return "annual";
  if (/\b(per hour|hourly|\/\s?hr|an hour)\b/i.test(context)) return "hourly";
  if (/\b(per month|monthly|\/\s?mo(nth)?|a month|p\.m\.)\b/i.test(context)) return "monthly";
  if (/\b(per annum|p\.a\.|annual(ly)?|per year|a year|\/\s?yr|\/\s?year|yearly|ctc|lpa|ote)\b/i.test(context)) return "annual";
  return null;
}

export function extractSalary(description: string | null | undefined): ExtractedSalary | null {
  if (!description) return null;
  const text = description.replace(/ /g, " ");
  for (const m of text.matchAll(RANGE)) {
    const start = Math.max(0, m.index! - 160);
    const context = text.slice(start, m.index! + m[0].length + 60);
    if (!PAY_CONTEXT.test(context)) continue;
    const currency = currencyOf(m[1]) ?? (m[4] ? currencyOf(m[4]) : null);
    if (!currency) continue;
    const min = toNumber(m[2], m[3]);
    const max = m[5] ? toNumber(m[5], m[6] ?? m[3]) : null;
    if (!Number.isFinite(min) || min <= 0) continue;
    const period = periodOf(context, m[3] ?? m[6]);
    // Reject numbers that are clearly not pay (e.g. "$5M revenue", years, team sizes).
    const annualised = period === "hourly" ? min * 2080 : period === "monthly" ? min * 12 : min;
    if (currency !== "INR" && currency !== "JPY" && (annualised < 5_000 || annualised > 2_000_000)) continue;
    if (max !== null && (max < min || max > min * 5)) continue;
    const sentenceStart = text.lastIndexOf("\n", m.index!) + 1;
    const sentenceEnd = text.indexOf("\n", m.index! + m[0].length);
    const snippet = text.slice(sentenceStart, sentenceEnd === -1 ? undefined : sentenceEnd).trim().slice(0, 240);
    return { min, max, currency, period, text: snippet };
  }
  return null;
}
