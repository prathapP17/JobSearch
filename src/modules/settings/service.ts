import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/database/client";
import { userSetting } from "@/database/schema";
import { DEFAULT_MATCH_WEIGHTS } from "@/modules/candidate/defaults";

export interface AiSettings {
  provider: "none" | "ollama";
  ollamaUrl: string;
  model: string;
}

export function getSetting<T>(key: string, fallback: T): T {
  const row = getDb().select().from(userSetting).where(eq(userSetting.key, key)).get();
  return (row?.value as T) ?? fallback;
}

export function setSetting(key: string, value: unknown) {
  getDb().insert(userSetting).values({ key, value })
    .onConflictDoUpdate({ target: userSetting.key, set: { value, updatedAt: new Date().toISOString() } }).run();
}

export const getAiSettings = () =>
  getSetting<AiSettings>("ai", { provider: "none", ollamaUrl: "http://127.0.0.1:11434", model: "" });

export const getMatchWeights = () => getSetting<Record<string, number>>("matchWeights", DEFAULT_MATCH_WEIGHTS);
