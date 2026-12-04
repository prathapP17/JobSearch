import { NextResponse } from "next/server";
import { getSession, isRunning } from "@/modules/job-discovery/search-runner";

/** Progress for an initiated search (polled by the Find Jobs page while it runs). */
export async function GET(_req: Request, ctx: RouteContext<"/api/search/[id]">) {
  const { id } = await ctx.params;
  const s = getSession(id);
  if (!s) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({
    id: s.id, status: s.status, running: isRunning(s.id), startedAt: s.startedAt, finishedAt: s.finishedAt,
    resultsCount: s.resultsCount, newCount: s.newCount, duplicatesRemoved: s.duplicatesRemoved, filteredOut: s.filteredOut,
    sourceResults: s.sourceResults, links: s.links, error: s.error,
  }, { headers: { "cache-control": "no-store" } });
}
