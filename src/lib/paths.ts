import path from "node:path";
import fs from "node:fs";

/**
 * All personal data lives under one local folder (default ./data, git-ignored).
 * Override with CAREER_DATA_DIR to keep it elsewhere on this computer.
 */
export function dataDir(): string {
  const dir = path.resolve(/*turbopackIgnore: true*/ process.env.CAREER_DATA_DIR ?? path.join(process.cwd(), "data"));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export function dbPath(): string {
  return process.env.CAREER_DB_PATH
    ? path.resolve(/*turbopackIgnore: true*/ process.env.CAREER_DB_PATH)
    : path.join(dataDir(), "career.db");
}

export function uploadsDir(): string {
  const dir = path.join(dataDir(), "uploads");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export function backupsDir(): string {
  const dir = path.join(dataDir(), "backups");
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export function migrationsDir(): string {
  return path.join(/*turbopackIgnore: true*/ process.cwd(), "drizzle");
}
