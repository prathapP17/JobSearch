import fs from "node:fs";
import { resolveBackup } from "@/services/storage/data-management";

export async function GET(_req: Request, ctx: RouteContext<"/api/backups/[name]">) {
  const { name } = await ctx.params;
  let file: string;
  try {
    file = resolveBackup(name);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  return new Response(new Uint8Array(fs.readFileSync(file)), {
    headers: {
      "content-type": "application/vnd.sqlite3",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
