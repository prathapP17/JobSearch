import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { restoreBackup } from "@/services/storage/data-management";

export async function POST(request: Request) {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a backup file." }, { status: 400 });
  if (file.size > 500 * 1024 * 1024) return NextResponse.json({ error: "Backup file is too large." }, { status: 413 });
  try {
    const { safetyBackup } = await restoreBackup(Buffer.from(await file.arrayBuffer()));
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, safetyBackup: safetyBackup.split(/[\\/]/).pop() });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
