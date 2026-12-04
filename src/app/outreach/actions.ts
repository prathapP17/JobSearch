"use server";
import { revalidatePath } from "next/cache";
import { compose, deleteDraft, markCopied, markSentManually, refineWithAi, saveDraft, type ComposeInput } from "@/modules/outreach/service";
import type { MessageOutput } from "@/modules/outreach/generate";

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);
const clean = (i: ComposeInput): ComposeInput => {
  if (!isId(i.companyId)) throw new Error("Choose an employer");
  return { ...i, jobId: isId(i.jobId) ? i.jobId : null, contactId: isId(i.contactId) ? i.contactId : null, mentionWorkAuthorisation: !!i.mentionWorkAuthorisation };
};
const refresh = () => { revalidatePath("/contacts"); revalidatePath("/applications", "layout"); revalidatePath("/companies", "layout"); };

export async function composeAction(i: ComposeInput): Promise<(MessageOutput & { notes: string[] }) | { error: string }> {
  try {
    return compose(clean(i));
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function saveDraftAction(i: ComposeInput & { id?: string | null; subject: string | null; body: string; generator: string; factsUsed: MessageOutput["factsUsed"] }): Promise<{ id?: string; error?: string }> {
  try {
    const id = saveDraft({ ...clean(i), id: isId(i.id) ? i.id : null, subject: i.subject, body: i.body, generator: i.generator.startsWith("ollama:") ? i.generator.slice(0, 80) : "template", factsUsed: (i.factsUsed ?? []).slice(0, 40) });
    refresh();
    return { id };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function markCopiedAction(id: string) {
  if (isId(id)) { markCopied(id); refresh(); }
}

export async function markSentAction(id: string): Promise<{ ok?: boolean; error?: string }> {
  if (!isId(id)) return { error: "Save the draft first." };
  try {
    markSentManually(id);
    refresh();
    return { ok: true };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function refineAction(body: string, tone: string) {
  try {
    return await refineWithAi(body.slice(0, 20_000), tone);
  } catch (e) {
    return { ok: false as const, reason: `Local AI failed: ${(e as Error).message}` };
  }
}

export async function deleteDraftAction(f: FormData) {
  const id = f.get("id");
  if (isId(id)) { deleteDraft(id); refresh(); }
}
