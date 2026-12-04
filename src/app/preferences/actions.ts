"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import {
  activateSearchProfile, createSearchProfile, deleteSearchProfile, saveJobPreference, saveSearchProfile,
} from "@/modules/preferences/service";
import { rescoreJobs } from "@/modules/job-intelligence/service";
import type { SaveResult } from "@/components/forms/profile-editor";

const fail = (e: unknown): SaveResult => ({
  ok: false,
  error: e instanceof ZodError ? `Invalid values: ${e.issues.slice(0, 3).map((i) => `${i.path.join(".")} (${i.message})`).join("; ")}` : (e as Error).message,
});
const idOf = (f: FormData) => {
  const v = String(f.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(v)) throw new Error("Invalid id");
  return v;
};

export async function saveJobPreferenceAction(data: unknown): Promise<SaveResult> {
  try {
    saveJobPreference(data);
    rescoreJobs();
    revalidatePath("/", "layout");
    return { ok: true, message: "Career preferences saved." };
  } catch (e) {
    return fail(e);
  }
}

export async function saveSearchProfileAction(id: string, name: string, criteria: unknown): Promise<SaveResult> {
  try {
    saveSearchProfile(id, name, criteria);
    rescoreJobs();
    revalidatePath("/", "layout");
    return { ok: true, message: "Search profile saved." };
  } catch (e) {
    return fail(e);
  }
}

export async function createSearchProfileAction(f: FormData) {
  const copy = String(f.get("copyFrom") ?? "") || undefined;
  const p = createSearchProfile(String(f.get("name") ?? ""), copy);
  redirect(`/preferences?profile=${p.id}`);
}

export async function activateSearchProfileAction(f: FormData) {
  activateSearchProfile(idOf(f));
  rescoreJobs();
  revalidatePath("/", "layout");
}

export async function deleteSearchProfileAction(f: FormData) {
  deleteSearchProfile(idOf(f));
  redirect("/preferences");
}
