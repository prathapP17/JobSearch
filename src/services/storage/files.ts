import "server-only";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { uploadsDir } from "@/lib/paths";

/** Stored files get random names; the user's filename is kept only in the database. */
export function saveUpload(buf: Buffer, ext: string): { storedFilename: string; sha256: string } {
  const safeExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 5);
  const storedFilename = `${crypto.randomUUID()}.${safeExt}`;
  fs.writeFileSync(resolveUpload(storedFilename), buf, { mode: 0o600 });
  return { storedFilename, sha256: crypto.createHash("sha256").update(buf).digest("hex") };
}

/** Resolve a stored filename inside the uploads folder, refusing path traversal. */
export function resolveUpload(storedFilename: string): string {
  const base = uploadsDir();
  const full = path.resolve(base, storedFilename);
  if (path.dirname(full) !== base || !/^[0-9a-f-]{36}\.[a-z0-9]{1,5}$/.test(storedFilename)) {
    throw new Error("Invalid stored file name");
  }
  return full;
}

export function readUpload(storedFilename: string): Buffer {
  return fs.readFileSync(resolveUpload(storedFilename));
}

export function deleteUpload(storedFilename: string): void {
  try {
    fs.unlinkSync(resolveUpload(storedFilename));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
  }
}
