import "server-only";
import { assertPublicUrl, UnsafeAddressError } from "./address-guard";

export { UnsafeAddressError } from "./address-guard";

export const USER_AGENT = "CareerIntelligence/0.1 (personal, locally run job search tool; manual searches only)";

export class HttpError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

const lastHit = new Map<string, number>();
const MIN_INTERVAL_MS = 400; // politeness spacing per host

async function spaceRequests(host: string, signal?: AbortSignal) {
  const wait = (lastHit.get(host) ?? 0) + MIN_INTERVAL_MS - Date.now();
  lastHit.set(host, Math.max(Date.now(), (lastHit.get(host) ?? 0) + MIN_INTERVAL_MS));
  if (wait > 0) await sleep(wait, signal);
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(new HttpError("Cancelled"));
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(t); reject(new HttpError("Cancelled")); }, { once: true });
  });
}

export interface FetchOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  /** One retry on network errors / 5xx / 429. Never retries indefinitely. */
  retries?: number;
  headers?: Record<string, string>;
  maxBytes?: number;
}

export async function httpGet(url: string, opts: FetchOptions = {}): Promise<{ status: number; text: string; url: string; contentType: string }> {
  const u = new URL(url);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new HttpError("Only web addresses are supported");
  const retries = opts.retries ?? 1;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (opts.signal?.aborted) throw new HttpError("Cancelled");
    await spaceRequests(u.host, opts.signal);
    const timeout = AbortSignal.timeout(opts.timeoutMs ?? 20_000);
    const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;
    try {
      // Follow redirects ourselves so every hop is checked against the private-address guard.
      let current = url;
      let res: Response | null = null;
      for (let hop = 0; hop <= 5; hop++) {
        await assertPublicUrl(current);
        res = await fetch(current, {
          signal,
          redirect: "manual",
          cache: "no-store",
          headers: { "user-agent": USER_AGENT, accept: "application/json, application/xml, text/html;q=0.9, */*;q=0.5", ...opts.headers },
        });
        const loc = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
        if (!loc) break;
        if (hop === 5) throw new HttpError("Too many redirects");
        current = new URL(loc, current).toString();
      }
      res = res!;
      if ((res.status >= 500 || res.status === 429) && attempt < retries) {
        lastErr = new HttpError(`HTTP ${res.status}`, res.status);
        await sleep(res.status === 429 ? 3000 : 1000, opts.signal);
        continue;
      }
      const max = opts.maxBytes ?? 40 * 1024 * 1024;
      const len = Number(res.headers.get("content-length") ?? 0);
      if (len > max) throw new HttpError("Response too large");
      const text = await res.text();
      if (text.length > max) throw new HttpError("Response too large");
      return { status: res.status, text, url: current, contentType: res.headers.get("content-type") ?? "" };
    } catch (e) {
      if (opts.signal?.aborted) throw new HttpError("Cancelled");
      if (e instanceof UnsafeAddressError) throw e; // never retried
      lastErr = (e as Error).name === "TimeoutError" ? new HttpError("Timed out") : e;
      if (attempt < retries) await sleep(1000, opts.signal);
    }
  }
  throw lastErr instanceof Error ? lastErr : new HttpError("Request failed");
}

export async function getJson<T>(url: string, opts: FetchOptions = {}): Promise<T> {
  const r = await httpGet(url, opts);
  if (r.status === 404) throw new HttpError("Not found (404)", 404);
  if (r.status >= 400) throw new HttpError(`HTTP ${r.status}`, r.status);
  try {
    return JSON.parse(r.text) as T;
  } catch {
    throw new HttpError("Response was not valid JSON");
  }
}

/* ---------------- robots.txt (for page fetches) ---------------- */

const robotsCache = new Map<string, { at: number; rules: { allow: boolean; path: string }[] }>();

export function parseRobots(txt: string): { allow: boolean; path: string }[] {
  const rules: { allow: boolean; path: string }[] = [];
  let applies = false;
  let inAgents = false;
  for (const raw of txt.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const [, field, value] = m;
    if (field.toLowerCase() === "user-agent") {
      if (!inAgents) applies = false;
      inAgents = true;
      if (value.trim() === "*" || /careerintelligence/i.test(value)) applies = true;
      continue;
    }
    inAgents = false;
    if (!applies) continue;
    if (field.toLowerCase() === "disallow" && value) rules.push({ allow: false, path: value.trim() });
    if (field.toLowerCase() === "allow" && value) rules.push({ allow: true, path: value.trim() });
  }
  return rules;
}

const ruleMatches = (rulePath: string, path: string) => {
  const re = new RegExp("^" + rulePath.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\\\$$/, "$"));
  return re.test(path);
};

export function robotsAllows(rules: { allow: boolean; path: string }[], path: string): boolean {
  let best: { allow: boolean; path: string } | null = null;
  for (const r of rules) if (ruleMatches(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  return best ? best.allow : true;
}

export async function checkRobots(url: string, signal?: AbortSignal): Promise<boolean> {
  const u = new URL(url);
  const cached = robotsCache.get(u.origin);
  let rules = cached && Date.now() - cached.at < 3_600_000 ? cached.rules : null;
  if (!rules) {
    try {
      const r = await httpGet(`${u.origin}/robots.txt`, { signal, timeoutMs: 8000, retries: 0, maxBytes: 512 * 1024 });
      rules = r.status === 200 ? parseRobots(r.text) : [];
    } catch {
      rules = [];
    }
    robotsCache.set(u.origin, { at: Date.now(), rules });
  }
  return robotsAllows(rules, u.pathname + u.search);
}
