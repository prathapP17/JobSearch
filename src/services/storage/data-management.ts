import "server-only";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { getDb, getSqlite, closeDatabase } from "@/database/client";
import * as schema from "@/database/schema";
import { backupsDir, dbPath, uploadsDir } from "@/lib/paths";
import { getTableName } from "drizzle-orm";

const TABLES = [
  schema.candidateProfile, schema.resume, schema.resumeVersion, schema.skill, schema.candidateSkill,
  schema.jobPreference, schema.searchProfile, schema.searchSession, schema.jobSource, schema.company,
  schema.companyCareerPage, schema.job, schema.jobSourceRecord, schema.jobMatch, schema.contact,
  schema.contactVerification, schema.application, schema.employerInteraction, schema.outreachDraft,
  schema.interview, schema.reminder, schema.userSetting,
];

/** Full JSON export of every table (resume files themselves are not embedded). */
export function exportAllData() {
  const db = getDb();
  const tables: Record<string, unknown[]> = {};
  for (const t of TABLES) tables[getTableName(t)] = db.select().from(t).all();
  return { exportedAt: new Date().toISOString(), format: "career-intelligence-export/v1", tables };
}

const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

/** Consistent online snapshot of the SQLite database into data/backups. */
export async function createBackup(): Promise<string> {
  const file = path.join(backupsDir(), `career-${stamp()}.db`);
  await getSqlite().backup(file);
  fs.chmodSync(file, 0o600);
  return file;
}

export function listBackups() {
  return fs.readdirSync(backupsDir())
    .filter((f) => f.endsWith(".db"))
    .map((f) => ({ name: f, size: fs.statSync(path.join(backupsDir(), f)).size }))
    .sort((a, b) => b.name.localeCompare(a.name));
}

export function resolveBackup(name: string): string {
  if (!/^[\w.-]+\.db$/.test(name)) throw new Error("Invalid backup name");
  const full = path.join(backupsDir(), name);
  if (!fs.existsSync(full)) throw new Error("Backup not found");
  return full;
}

const REQUIRED_TABLES = ["candidate_profile", "resume", "job", "job_source", "application", "__drizzle_migrations"];

/** Validate an uploaded .db, snapshot the current database, then swap the file in. */
export async function restoreBackup(buf: Buffer): Promise<{ safetyBackup: string }> {
  if (buf.subarray(0, 16).toString("latin1") !== "SQLite format 3\u0000") throw new Error("Not a SQLite database file.");
  const tmp = path.join(backupsDir(), `incoming-${stamp()}.db`);
  fs.writeFileSync(tmp, buf, { mode: 0o600 });
  try {
    const probe = new Database(tmp, { readonly: true, fileMustExist: true });
    const names = new Set((probe.prepare("select name from sqlite_master where type='table'").all() as { name: string }[]).map((r) => r.name));
    const ok = probe.pragma("integrity_check", { simple: true });
    probe.close();
    const missing = REQUIRED_TABLES.filter((t) => !names.has(t));
    if (missing.length) throw new Error(`Not a backup from this app (missing: ${missing.join(", ")}).`);
    if (ok !== "ok") throw new Error("Backup failed SQLite integrity check.");
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    throw e;
  }
  const safetyBackup = await createBackup();
  closeDatabase();
  const target = dbPath();
  for (const suffix of ["-wal", "-shm"]) fs.rmSync(target + suffix, { force: true });
  fs.renameSync(tmp, target);
  getDb(); // reopen + apply any newer migrations
  return { safetyBackup };
}

/** Permanently removes the database and uploaded resumes (backups folder is kept). */
export function deleteAllData() {
  closeDatabase();
  const target = dbPath();
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(target + suffix, { force: true });
  fs.rmSync(uploadsDir(), { recursive: true, force: true });
  getDb(); // recreate empty, seeded database
}
