import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { uploadResume } from "@/modules/resume/service";
import { MAX_RESUME_BYTES, ResumeFileError } from "@/modules/resume/extract-text";
import { logError } from "@/lib/log";

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected a file upload." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
  if (file.size > MAX_RESUME_BYTES) return NextResponse.json({ error: "File is larger than 10 MB." }, { status: 413 });
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const { resume, duplicateOf } = await uploadResume({
      filename: file.name,
      buf,
      label: String(form.get("label") ?? ""),
      kind: String(form.get("kind") ?? "general"),
    });
    revalidatePath("/", "layout");
    return NextResponse.json({
      id: resume.id,
      extractionStatus: resume.extractionStatus,
      extractionError: resume.extractionError,
      duplicateOf: duplicateOf ? { id: duplicateOf.id, label: duplicateOf.label } : null,
    });
  } catch (e) {
    if (e instanceof ResumeFileError) return NextResponse.json({ error: e.message }, { status: 400 });
    logError("resume.upload", e);
    return NextResponse.json({ error: "Upload failed. The file was not processed." }, { status: 500 });
  }
}
