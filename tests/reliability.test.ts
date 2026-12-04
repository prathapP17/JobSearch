import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "career-rel-"));
process.env.CAREER_DATA_DIR = dir;

describe("error log", () => {
  it("records, lists newest first, and clears", async () => {
    const { logError, recentErrors, clearErrors } = await import("@/lib/log");
    logError("search.source", new Error("Board not found (404)"), { source: "ats-greenhouse" });
    logError("company.research", "Timed out", { company: "x" });
    const e = recentErrors();
    expect(e.map((x) => x.scope)).toEqual(["company.research", "search.source"]);
    expect(e[1]).toMatchObject({ message: "Board not found (404)", context: { source: "ats-greenhouse" } });
    expect(fs.statSync(path.join(dir, "logs", "errors.log")).mode & 0o777).toBe(0o600);
    clearErrors();
    expect(recentErrors()).toEqual([]);
  });
});

describe("pre-migration backup", () => {
  it("copies an existing database when migrations are pending, and not otherwise", async () => {
    const { backupBeforeMigrating } = await import("@/database/client");
    const file = path.join(dir, "old.db");
    const db = new Database(file);
    db.exec("create table __drizzle_migrations (id integer primary key, hash text, created_at numeric); insert into __drizzle_migrations (hash) values ('a');");
    const before = fs.existsSync(path.join(dir, "backups")) ? fs.readdirSync(path.join(dir, "backups")).length : 0;
    backupBeforeMigrating(db, file);
    const after = fs.readdirSync(path.join(dir, "backups")).filter((f) => f.startsWith("pre-migration-"));
    expect(after.length).toBe(before + 1);

    const fresh = new Database(path.join(dir, "fresh.db"));
    backupBeforeMigrating(fresh, path.join(dir, "fresh.db")); // brand-new database: nothing to protect
    expect(fs.readdirSync(path.join(dir, "backups")).filter((f) => f.startsWith("pre-migration-")).length).toBe(after.length);
  });
});
