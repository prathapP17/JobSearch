"use server";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { saveProfile } from "@/modules/candidate/service";
import { markAppliedToProfile } from "@/modules/resume/service";
import { rescoreJobs } from "@/modules/job-intelligence/service";
import type { SaveResult } from "@/components/forms/profile-editor";

function failure(e: unknown): SaveResult {
  if (e instanceof ZodError) return { ok: false, error: `Some fields are invalid: ${e.issues.slice(0, 3).map((i) => i.path.join(".")).join(", ")}` };
  return { ok: false, error: (e as Error).message || "Could not save." };
}

export async function saveProfileAction(data: unknown): Promise<SaveResult> {
  try {
    saveProfile(data);
    const r = rescoreJobs();
    revalidatePath("/", "layout");
    return { ok: true, message: `Profile saved on this computer.${r.scored ? ` ${r.scored} job matches updated.` : ""}` };
  } catch (e) {
    return failure(e);
  }
}

export async function applyResumeToProfileAction(resumeId: string, data: unknown): Promise<SaveResult> {
  try {
    saveProfile(data);
    markAppliedToProfile(resumeId);
    const r = rescoreJobs();
    revalidatePath("/", "layout");
    return { ok: true, message: `Profile updated from this resume.${r.scored ? ` ${r.scored} job matches updated.` : ""}` };
  } catch (e) {
    return failure(e);
  }
}
