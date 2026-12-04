import { afterEach, describe, expect, it, vi } from "vitest";
import { assertPublicUrl, isPrivateAddress, setAddressResolver } from "@/services/http/address-guard";

afterEach(() => vi.unstubAllGlobals());

describe("private-address guard (SSRF)", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.20.0.5", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "fd00::1", "fe80::1", "::ffff:192.168.0.1"])("refuses %s", (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });
  it.each(["93.184.216.34", "8.8.8.8", "172.32.0.1", "2606:4700::1111"])("allows %s", (ip) => {
    expect(isPrivateAddress(ip)).toBe(false);
  });

  it("checks hostnames by what they resolve to", async () => {
    setAddressResolver(async (h) => (h === "rebind.example" ? ["93.184.216.34", "10.0.0.5"] : ["93.184.216.34"]));
    await expect(assertPublicUrl("https://rebind.example/x")).rejects.toThrow(/private network/);
    await expect(assertPublicUrl("https://ok.example/x")).resolves.toBeInstanceOf(URL);
    await expect(assertPublicUrl("http://localhost:3100/api/export")).rejects.toThrow(/Local network/);
    await expect(assertPublicUrl("http://[::1]/")).rejects.toThrow(/private network/);
    await expect(assertPublicUrl("https://user:pass@ok.example/")).rejects.toThrow(/credentials/);
    await expect(assertPublicUrl("file:///etc/passwd")).rejects.toThrow(/web addresses/);
    setAddressResolver(async (h) => (/^(localhost|.*\.internal)$/.test(h) ? ["127.0.0.1"] : ["93.184.216.34"]));
  });

  it("re-checks every redirect hop and never retries a refusal", async () => {
    const { httpGet } = await import("@/services/http");
    const fetchMock = vi.fn(async () => new Response("", { status: 302, headers: { location: "http://169.254.169.254/latest/meta-data/" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(httpGet("https://jobs.example/redirect", { retries: 2 })).rejects.toThrow(/private network/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("follows safe redirects and reports the final address", async () => {
    const { httpGet } = await import("@/services/http");
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async () => (n++ === 0 ? new Response("", { status: 301, headers: { location: "/new" } }) : new Response("ok"))));
    const r = await httpGet("https://jobs.example/old");
    expect(r.text).toBe("ok");
    expect(r.url).toBe("https://jobs.example/new");
  });
});

describe("job import refuses internal links", () => {
  it("does not fetch a link that resolves to this computer", async () => {
    process.env.CAREER_DATA_DIR ??= (await import("node:fs")).mkdtempSync((await import("node:path")).join((await import("node:os")).tmpdir(), "career-sec-"));
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { importFromUrl } = await import("@/modules/job-discovery/manual-import");
    const r = await importFromUrl("http://router.internal/admin");
    expect(r.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
