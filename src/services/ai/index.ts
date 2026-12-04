import "server-only";
import { getAiSettings } from "@/modules/settings/service";

/**
 * Provider-independent AI interface. The app never requires a paid AI service:
 * - "none": deterministic rules and templates only (always available)
 * - "ollama": a model running locally via Ollama (free, optional, stays on this computer)
 */
export interface AiProvider {
  name: string;
  generate(prompt: string, opts?: { system?: string; temperature?: number; signal?: AbortSignal }): Promise<string>;
}

export interface AiStatus {
  provider: "none" | "ollama";
  reachable: boolean;
  models: string[];
  selectedModel: string;
  message: string;
}

/** Only loopback addresses are allowed so prompts (which may contain resume text) never leave this computer. */
export function isLoopbackUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return ["127.0.0.1", "localhost", "[::1]", "::1"].includes(u.hostname) && /^https?:$/.test(u.protocol);
  } catch {
    return false;
  }
}

export async function checkOllama(baseUrl: string): Promise<{ reachable: boolean; models: string[]; error?: string }> {
  if (!isLoopbackUrl(baseUrl)) return { reachable: false, models: [], error: "Ollama URL must be a local address." };
  try {
    const res = await fetch(new URL("/api/tags", baseUrl), { signal: AbortSignal.timeout(2500), cache: "no-store" });
    if (!res.ok) return { reachable: false, models: [], error: `Ollama responded with HTTP ${res.status}` };
    const json = (await res.json()) as { models?: { name: string }[] };
    return { reachable: true, models: (json.models ?? []).map((m) => m.name) };
  } catch {
    return { reachable: false, models: [], error: "Ollama is not running at this address." };
  }
}

export async function getAiStatus(): Promise<AiStatus> {
  const s = getAiSettings();
  const probe = await checkOllama(s.ollamaUrl);
  let message: string;
  if (s.provider === "none") {
    message = probe.reachable
      ? `Ollama detected with ${probe.models.length} model(s). Enable it below to use local AI.`
      : "Using built-in rules and templates. No AI model is required.";
  } else if (!probe.reachable) {
    message = `${probe.error} The app falls back to built-in rules and templates.`;
  } else if (!s.model || !probe.models.includes(s.model)) {
    message = "Ollama is running, but no installed model is selected. Falling back to built-in rules.";
  } else {
    message = `Using local model ${s.model}.`;
  }
  return { provider: s.provider, reachable: probe.reachable, models: probe.models, selectedModel: s.model, message };
}

/** Returns a usable local provider, or null → callers must use their deterministic fallback. */
export async function getAiProvider(): Promise<AiProvider | null> {
  const s = getAiSettings();
  if (s.provider !== "ollama" || !s.model || !isLoopbackUrl(s.ollamaUrl)) return null;
  const probe = await checkOllama(s.ollamaUrl);
  if (!probe.reachable || !probe.models.includes(s.model)) return null;
  return {
    name: `ollama:${s.model}`,
    async generate(prompt, opts = {}) {
      const res = await fetch(new URL("/api/generate", s.ollamaUrl), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ model: s.model, prompt, system: opts.system, stream: false, options: { temperature: opts.temperature ?? 0.3 } }),
        signal: opts.signal ?? AbortSignal.timeout(120_000),
      });
      if (!res.ok) throw new Error(`Ollama error HTTP ${res.status}`);
      return ((await res.json()) as { response: string }).response;
    },
  };
}
