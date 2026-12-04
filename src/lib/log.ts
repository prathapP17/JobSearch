import fs from "node:fs";
import path from "node:path";
import { dataDir } from "./paths";

/**
 * Local error log (spec §21: error logging). One JSON object per line in data/logs/errors.log,
 * rotated at 1 MB. Never leaves this computer and never contains resume text.
 */
const MAX_BYTES = 1024 * 1024;

function logFile() {
  const dir = path.join(dataDir(), "logs");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return path.join(dir, "errors.log");
}

export function logError(scope: string, error: unknown, context: Record<string, string | number | null | undefined> = {}) {
  try {
    const file = logFile();
    if (fs.existsSync(file) && fs.statSync(file).size > MAX_BYTES) fs.renameSync(file, file.replace(/\.log$/, ".1.log"));
    const e = error instanceof Error ? error : new Error(String(error));
    const entry = { at: new Date().toISOString(), scope, message: e.message.slice(0, 500), context };
    fs.appendFileSync(file, JSON.stringify(entry) + "\n", { mode: 0o600 });
  } catch {
    // Logging must never break the app.
  }
}

export interface LogEntry { at: string; scope: string; message: string; context: Record<string, unknown> }

export function recentErrors(limit = 30): LogEntry[] {
  try {
    const lines = fs.readFileSync(logFile(), "utf8").trim().split("\n").filter(Boolean);
    return lines.slice(-limit).reverse().map((l) => JSON.parse(l) as LogEntry);
  } catch {
    return [];
  }
}

export function clearErrors() {
  try { fs.rmSync(logFile(), { force: true }); } catch { /* ignore */ }
}
