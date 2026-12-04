"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  addInteraction, addInterview, addManualApplication, deleteApplication, deleteInterview, setInterviewOutcome, setStatus, trackJob, updateApplication,
} from "@/modules/applications/service";

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);
const g = (f: FormData, k: string) => String(f.get(k) ?? "");
type S = { ok?: boolean; error?: string; message?: string } | null;
const msg = (e: unknown) => (e instanceof TypeError ? "Enter a valid web address." : (e as Error).message);
const refresh = (id?: string) => { revalidatePath("/applications", "layout"); revalidatePath("/"); if (id) revalidatePath(`/applications/${id}`); revalidatePath("/jobs", "layout"); };

export async function trackJobAction(f: FormData) {
  const jobId = f.get("jobId");
  if (!isId(jobId)) return;
  const r = trackJob(jobId);
  refresh(r.id);
  redirect(`/applications/${r.id}${r.existed ? "?existing=1" : ""}`);
}

export async function addManualAction(_p: S, f: FormData): Promise<S> {
  let id: string;
  try {
    id = addManualApplication({ employerName: g(f, "employerName"), jobTitle: g(f, "jobTitle"), applicationUrl: g(f, "applicationUrl") }).id;
  } catch (e) {
    return { error: msg(e) };
  }
  refresh(id);
  redirect(`/applications/${id}`);
}

export async function setStatusAction(f: FormData) {
  const id = f.get("id");
  if (!isId(id)) return;
  setStatus(id, g(f, "status"));
  refresh(id);
}

export async function updateApplicationAction(_p: S, f: FormData): Promise<S> {
  const id = f.get("id");
  if (!isId(id)) return { error: "Invalid application" };
  try {
    updateApplication(id, {
      contactId: g(f, "contactId"), contactMethod: g(f, "contactMethod"), salaryExpectation: g(f, "salaryExpectation"), offerDetails: g(f, "offerDetails"),
      followUpAt: g(f, "followUpAt"), outcome: g(f, "outcome"), notes: g(f, "notes"), dateApplied: g(f, "dateApplied"), applicationUrl: g(f, "applicationUrl"),
    });
    refresh(id);
    return { ok: true, message: "Saved." };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function addInteractionAction(_p: S, f: FormData): Promise<S> {
  const id = f.get("id");
  if (!isId(id)) return { error: "Invalid application" };
  try {
    addInteraction(id, { type: g(f, "type"), direction: g(f, "direction"), occurredAt: g(f, "occurredAt"), summary: g(f, "summary"), content: g(f, "content"), contactId: g(f, "contactId") });
    refresh(id);
    return { ok: true, message: "Recorded." };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function addInterviewAction(_p: S, f: FormData): Promise<S> {
  const id = f.get("id");
  if (!isId(id)) return { error: "Invalid application" };
  try {
    addInterview(id, { scheduledAt: g(f, "scheduledAt"), format: g(f, "format"), interviewers: g(f, "interviewers"), notes: g(f, "notes") });
    refresh(id);
    return { ok: true, message: "Interview added." };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function interviewOutcomeAction(f: FormData) {
  const id = f.get("interviewId");
  if (isId(id)) setInterviewOutcome(id, g(f, "outcome"));
  refresh(String(f.get("applicationId")));
}

export async function deleteInterviewAction(f: FormData) {
  const id = f.get("interviewId");
  if (isId(id)) deleteInterview(id);
  refresh(String(f.get("applicationId")));
}

export async function deleteApplicationAction(f: FormData) {
  const id = f.get("id");
  if (!isId(id)) return;
  deleteApplication(id);
  refresh();
  redirect("/applications");
}
