"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cancelSearch, startSearch } from "@/modules/job-discovery/search-runner";
import { getActiveSearchProfile, saveSearchProfile } from "@/modules/preferences/service";
import { setShortlisted } from "@/modules/job-discovery/jobs-query";
import { importFromPaste, importFromUrl, type ImportOutcome, type PastedJob } from "@/modules/job-discovery/manual-import";
import { explainMatch, rescoreJobs, reverifyJob } from "@/modules/job-intelligence/service";
import { logError } from "@/lib/log";

const isId = (v: string) => /^[0-9a-f-]{36}$/.test(v);

export async function startSearchAction(sourceKeys: string[]): Promise<{ sessionId?: string; error?: string }> {
  try {
    const keys = sourceKeys.filter((k) => /^[\w-]{1,80}$/.test(k)).slice(0, 200);
    const profile = getActiveSearchProfile();
    // Remember the selection on the active search profile.
    saveSearchProfile(profile.id, profile.name, { ...profile.criteria, sourceKeys: keys });
    const sessionId = startSearch({ criteria: { ...profile.criteria, sourceKeys: keys }, sourceKeys: keys, searchProfileId: profile.id });
    return { sessionId };
  } catch (e) {
    logError("search.start", e);
    return { error: (e as Error).message };
  }
}

export async function cancelSearchAction(sessionId: string) {
  if (isId(sessionId)) cancelSearch(sessionId);
}

export async function toggleShortlistAction(f: FormData) {
  const id = String(f.get("id") ?? "");
  if (!isId(id)) return;
  setShortlisted(id, f.get("value") === "1");
  revalidatePath("/jobs", "layout");
  revalidatePath("/");
}

export type ImportState = (ImportOutcome & { at: number }) | null;

export async function importUrlAction(_p: ImportState, f: FormData): Promise<ImportState> {
  const r = await importFromUrl(String(f.get("url") ?? ""));
  if (r.ok) {
    rescoreJobs([r.jobId]);
    revalidatePath("/", "layout");
    redirect(`/jobs/${r.jobId}?imported=${r.created ? "new" : "existing"}`);
  }
  return { ...r, at: Date.now() };
}

export async function importPasteAction(_p: ImportState, f: FormData): Promise<ImportState> {
  const field = (k: keyof PastedJob) => String(f.get(k) ?? "");
  const r = importFromPaste({
    title: field("title"), companyName: field("companyName"), location: field("location"), url: field("url"),
    description: field("description"), postedAt: field("postedAt"), employmentType: field("employmentType"), salaryText: field("salaryText"),
  });
  if (r.ok) {
    rescoreJobs([r.jobId]);
    revalidatePath("/", "layout");
    redirect(`/jobs/${r.jobId}?imported=${r.created ? "new" : "existing"}`);
  }
  return { ...r, at: Date.now() };
}

export async function deleteImportedJobAction(f: FormData) {
  const id = String(f.get("id") ?? "");
  if (!isId(id)) return;
  const { deleteManualJob } = await import("@/modules/job-discovery/jobs-query");
  if (deleteManualJob(id)) {
    revalidatePath("/", "layout");
    redirect("/jobs");
  }
}

export async function rescoreAllAction() {
  rescoreJobs();
  revalidatePath("/", "layout");
}

export async function reverifyJobAction(_p: { status?: string; detail?: string; error?: string } | null, f: FormData) {
  const id = String(f.get("id") ?? "");
  if (!isId(id)) return { error: "Invalid job" };
  try {
    const r = await reverifyJob(id);
    rescoreJobs([id]);
    revalidatePath(`/jobs/${id}`);
    return r;
  } catch (e) {
    logError("job.reverify", e, { job: id });
    return { error: (e as Error).message };
  }
}

export async function explainMatchAction(jobId: string) {
  if (!isId(jobId)) return null;
  try {
    return await explainMatch(jobId);
  } catch (e) {
    logError("explainMatch", e);
    return null;
  }
}
