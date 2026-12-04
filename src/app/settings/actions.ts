"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { setSetting } from "@/modules/settings/service";
import { isLoopbackUrl } from "@/services/ai";
import { createBackup, deleteAllData } from "@/services/storage/data-management";
import { DEFAULT_MATCH_WEIGHTS } from "@/modules/candidate/defaults";
import { rescoreJobs } from "@/modules/job-intelligence/service";
import { refreshRates } from "@/services/currency";

type R = { ok?: boolean; error?: string; message?: string } | null;

export async function saveAiSettingsAction(_p: R, f: FormData): Promise<R> {
  const provider = f.get("provider") === "ollama" ? "ollama" : "none";
  const ollamaUrl = String(f.get("ollamaUrl") ?? "").trim() || "http://127.0.0.1:11434";
  if (!isLoopbackUrl(ollamaUrl)) return { error: "For privacy the Ollama address must be on this computer (localhost / 127.0.0.1)." };
  setSetting("ai", { provider, ollamaUrl, model: String(f.get("model") ?? "").trim().slice(0, 100) });
  revalidatePath("/settings");
  return { ok: true, message: "AI settings saved." };
}

const weightsSchema = z.record(z.string(), z.number().int().min(0).max(100));

export async function saveWeightsAction(_p: R, f: FormData): Promise<R> {
  const weights: Record<string, number> = {};
  for (const k of Object.keys(DEFAULT_MATCH_WEIGHTS)) weights[k] = Number(f.get(k));
  const parsed = weightsSchema.safeParse(weights);
  if (!parsed.success) return { error: "Each weight must be a whole number from 0 to 100." };
  const sum = Object.values(weights).reduce((a, b) => a + b, 0);
  if (sum !== 100) return { error: `Weights must add up to 100 (currently ${sum}).` };
  setSetting("matchWeights", weights);
  const r = rescoreJobs();
  revalidatePath("/", "layout");
  return { ok: true, message: `Match weights saved. ${r.scored} job matches updated.` };
}

export async function resetWeightsAction() {
  setSetting("matchWeights", DEFAULT_MATCH_WEIGHTS);
  rescoreJobs();
  revalidatePath("/", "layout");
}

export async function createBackupAction() {
  await createBackup();
  revalidatePath("/settings");
}

export async function deleteAllDataAction(f: FormData) {
  if (f.get("confirm") !== "DELETE") throw new Error("Type DELETE to confirm.");
  deleteAllData();
  revalidatePath("/", "layout");
}

export async function refreshRatesAction(): Promise<R> {
  try {
    const r = await refreshRates();
    rescoreJobs();
    revalidatePath("/", "layout");
    return { ok: true, message: `Rates updated (${r.date}).` };
  } catch (e) {
    return { error: `Could not download rates: ${(e as Error).message}` };
  }
}

export async function clearErrorLogAction() {
  const { clearErrors } = await import("@/lib/log");
  clearErrors();
  revalidatePath("/settings");
}
