import "server-only";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema";
import { backupsDir, dbPath, migrationsDir } from "@/lib/paths";
import { seedDatabase } from "./seed";

export type Db = BetterSQLite3Database<typeof schema>;

type Holder = { db?: Db; sqlite?: Database.Database; journalStamp?: string };
// Survive Next.js dev hot reloads without opening a new handle every edit.
const holder = globalThis as unknown as { __careerDb?: Holder };
holder.__careerDb ??= {};

/**
 * Before applying new migrations to an existing database, keep a copy in data/backups
 * so an update can never cost you data.
 */
export function backupBeforeMigrating(sqlite: Database.Database, file: string) {
  try {
    const journal = JSON.parse(fs.readFileSync(path.join(migrationsDir(), "meta", "_journal.json"), "utf8")) as { entries: unknown[] };
    const hasTable = sqlite.prepare("select 1 from sqlite_master where type='table' and name='__drizzle_migrations'").get();
    if (!hasTable) return; // brand-new database: nothing to protect
    const applied = (sqlite.prepare("select count(*) n from __drizzle_migrations").get() as { n: number }).n;
    if (applied >= journal.entries.length) return;
    sqlite.pragma("wal_checkpoint(TRUNCATE)");
    const target = path.join(backupsDir(), `pre-migration-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
    fs.copyFileSync(file, target);
    fs.chmodSync(target, 0o600);
  } catch {
    // A failed safety copy must not stop the app from starting.
  }
}

export function openDatabase(file: string): { db: Db; sqlite: Database.Database } {
  const sqlite = new Database(file);
  fs.chmodSync(file, 0o600); // personal data: owner read/write only
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  backupBeforeMigrating(sqlite, file);
  migrate(db, { migrationsFolder: migrationsDir() });
  seedDatabase(db);
  return { db, sqlite };
}

/** Changes when migrations are added, so a long-running process picks up new ones without a restart. */
function journalStamp(): string {
  try {
    const st = fs.statSync(path.join(migrationsDir(), "meta", "_journal.json"));
    return `${st.mtimeMs}:${st.size}`;
  } catch {
    return "none";
  }
}

export function getDb(): Db {
  const h = holder.__careerDb!;
  const stamp = journalStamp();
  if (!h.db) {
    const opened = openDatabase(dbPath());
    h.db = opened.db;
    h.sqlite = opened.sqlite;
    h.journalStamp = stamp;
  } else if (h.journalStamp !== stamp) {
    backupBeforeMigrating(h.sqlite!, dbPath());
    migrate(h.db, { migrationsFolder: migrationsDir() });
    seedDatabase(h.db);
    h.journalStamp = stamp;
  }
  return h.db;
}

export function getSqlite(): Database.Database {
  getDb();
  return holder.__careerDb!.sqlite!;
}

/** Close the handle (used by restore so the file can be swapped). */
export function closeDatabase(): void {
  const h = holder.__careerDb!;
  h.sqlite?.close();
  h.db = undefined;
  h.sqlite = undefined;
}
