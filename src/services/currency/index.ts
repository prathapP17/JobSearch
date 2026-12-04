import "server-only";
import { getSetting, setSetting } from "@/modules/settings/service";
import { httpGet } from "@/services/http";
import { parseEcbXml, type FxRates } from "./rates";

export * from "./rates";

const ECB_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml";

export function getRates(): FxRates | null {
  return getSetting<FxRates | null>("fxRates", null);
}

/** Downloads the European Central Bank reference rates (free, no key). Only called on a user action. */
export async function refreshRates(): Promise<FxRates> {
  const r = await httpGet(ECB_URL, { timeoutMs: 20_000, retries: 1 });
  if (r.status !== 200) throw new Error(`ECB returned HTTP ${r.status}`);
  const rates = parseEcbXml(r.text);
  setSetting("fxRates", rates);
  return rates;
}

/** Refreshes when rates are missing or older than maxAgeDays. Failures leave existing rates in place. */
export async function ensureRates(maxAgeDays = 7): Promise<FxRates | null> {
  const current = getRates();
  if (current && Date.now() - new Date(current.fetchedAt).getTime() < maxAgeDays * 86_400_000) return current;
  try {
    return await refreshRates();
  } catch {
    return current;
  }
}
