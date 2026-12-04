import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Server-side request forgery guard: the app fetches addresses that come from job feeds,
 * company websites and links you paste, so every hostname is resolved and refused if it points
 * at this computer or a private network (routers, NAS, other local services).
 */

function v4Private(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}

export function isPrivateAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return v4Private(ip);
  if (kind === 6) {
    const x = ip.toLowerCase();
    const mapped = x.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return v4Private(mapped[1]);
    return x === "::" || x === "::1" || /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || x.startsWith("ff") || x.startsWith("64:ff9b:");
  }
  return true; // not an IP at all → treat as unsafe
}

type Resolver = (host: string) => Promise<string[]>;
const systemResolver: Resolver = async (host) => (await lookup(host, { all: true, verbatim: true })).map((a) => a.address);
let resolver: Resolver = systemResolver;

/** For tests only: replace DNS resolution. */
export function setAddressResolver(r: Resolver | null) {
  resolver = r ?? systemResolver;
}

export class UnsafeAddressError extends Error {}

export async function assertPublicUrl(raw: string): Promise<URL> {
  const u = new URL(raw);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new UnsafeAddressError("Only web addresses are supported.");
  if (u.username || u.password) throw new UnsafeAddressError("Addresses with embedded credentials are not fetched.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  if (isIP(host)) addresses = [host];
  else {
    if (/(^|\.)(localhost|local|internal|lan|home|corp)$/i.test(host)) throw new UnsafeAddressError("Local network addresses are not fetched.");
    try {
      addresses = await resolver(host);
    } catch {
      throw new UnsafeAddressError(`Could not find the website ${host}.`);
    }
  }
  if (!addresses.length || addresses.some(isPrivateAddress)) {
    throw new UnsafeAddressError("This address points to your own computer or a private network, so it was not fetched.");
  }
  return u;
}
