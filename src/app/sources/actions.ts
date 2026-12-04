"use server";
import { revalidatePath } from "next/cache";
import { addUserSource, deleteUserSource, setSourceEnabled } from "@/modules/preferences/service";

export async function toggleSourceAction(f: FormData) {
  setSourceEnabled(String(f.get("id")), f.get("enabled") === "1");
  revalidatePath("/sources");
}

export async function addSourceAction(_prev: { error?: string; ok?: boolean } | null, f: FormData) {
  try {
    addUserSource({
      name: String(f.get("name") ?? ""), url: String(f.get("url") ?? ""), region: String(f.get("region") ?? ""),
      status: String(f.get("status") ?? ""), searchTemplate: String(f.get("search") ?? ""),
    });
    revalidatePath("/sources");
    return { ok: true };
  } catch (e) {
    return { error: e instanceof TypeError ? "Enter a valid web address (https://…)." : (e as Error).message };
  }
}

export async function deleteSourceAction(f: FormData) {
  deleteUserSource(String(f.get("id")));
  revalidatePath("/sources");
}

export async function addBoardAction(_prev: { error?: string; ok?: boolean; message?: string } | null, f: FormData) {
  const { addBoard } = await import("@/modules/job-discovery/boards");
  try {
    const r = await addBoard({ url: String(f.get("url") ?? ""), companyName: String(f.get("companyName") ?? "") });
    revalidatePath("/sources");
    revalidatePath("/jobs");
    return { ok: true, message: `Added ${r.companyName} — ${r.count} open posting${r.count === 1 ? "" : "s"} found.` };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function toggleBoardAction(f: FormData) {
  const { setBoardEnabled } = await import("@/modules/job-discovery/boards");
  setBoardEnabled(String(f.get("id")), f.get("enabled") === "1");
  revalidatePath("/sources");
}

export async function removeBoardAction(f: FormData) {
  const { removeBoard } = await import("@/modules/job-discovery/boards");
  removeBoard(String(f.get("id")));
  revalidatePath("/sources");
}
