import { NextResponse, type NextRequest } from "next/server";

/**
 * Local-only guard. The app holds personal data and has no login, so it only answers
 * requests addressed to this computer (blocks DNS-rebinding style access), and rejects
 * cross-site state-changing requests.
 */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function proxy(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "").toLowerCase();
  if (!LOCAL_HOSTS.has(host) && !host.endsWith(".localhost")) {
    return new NextResponse("This application only accepts local connections.", { status: 403 });
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    const site = request.headers.get("sec-fetch-site");
    const origin = request.headers.get("origin");
    const sameOrigin = origin ? new URL(origin).host === request.headers.get("host") : site !== "cross-site";
    if (!sameOrigin || site === "cross-site") {
      return new NextResponse("Cross-site request blocked.", { status: 403 });
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
