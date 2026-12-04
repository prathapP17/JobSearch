import { readResumeFile } from "@/modules/resume/service";

/** Streams the untouched original file back to the user (download only, never inline). */
export async function GET(_req: Request, ctx: RouteContext<"/api/resumes/[id]/file">) {
  const { id } = await ctx.params;
  const file = readResumeFile(id);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(file.buf), {
    headers: {
      "content-type": file.row.mimeType,
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.row.originalFilename)}`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
