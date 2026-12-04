import "server-only";
import { desc, eq, ne } from "drizzle-orm";
import { getDb } from "@/database/client";
import { resume } from "@/database/schema";
import { saveUpload, deleteUpload, readUpload } from "@/services/storage/files";
import { setPrimaryResumeOnProfile } from "@/modules/candidate/service";
import { detectFormat, extractText, MAX_RESUME_BYTES, ResumeFileError, type ResumeFormat } from "./extract-text";
import { parseResume } from "./parse-resume";

export const RESUME_KINDS = {
  general: "General MBA resume",
  consulting: "Consulting resume",
  business_analyst: "Business Analyst resume",
  project_management: "Project Management resume",
  business_development: "Business Development resume",
  sustainability: "Sustainability resume",
  other: "Other",
} as const;
export type ResumeKind = keyof typeof RESUME_KINDS;

const MIME: Record<ResumeFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
  txt: "text/plain",
};

async function runExtraction(format: ResumeFormat, buf: Buffer) {
  try {
    const text = await extractText(format, buf);
    const extraction = parseResume(text, format);
    const status = !text ? "failed" : extraction.overallConfidence >= 0.5 ? "ok" : "partial";
    return { extractedText: text, extraction, extractionStatus: status, extractionError: text ? null : "No readable text found" };
  } catch (e) {
    return { extractedText: null, extraction: null, extractionStatus: "failed", extractionError: (e as Error).message.slice(0, 500) };
  }
}

export async function uploadResume(input: { filename: string; buf: Buffer; label?: string; kind?: string }) {
  const { filename, buf } = input;
  if (!buf.length) throw new ResumeFileError("The file is empty.");
  if (buf.length > MAX_RESUME_BYTES) throw new ResumeFileError("File is larger than 10 MB.");
  const safeName = filename.replace(/[\\/]/g, "_").slice(0, 200);
  const format = detectFormat(safeName, buf);
  const kind = input.kind && input.kind in RESUME_KINDS ? input.kind : "general";

  const db = getDb();
  const { storedFilename, sha256 } = saveUpload(buf, format);
  const duplicateOf = db.select({ id: resume.id, label: resume.label }).from(resume).where(eq(resume.sha256, sha256)).get();
  const result = await runExtraction(format, buf);
  const isFirst = !db.select({ id: resume.id }).from(resume).limit(1).get();

  const row = db.insert(resume).values({
    label: input.label?.trim().slice(0, 120) || safeName.replace(/\.[^.]+$/, ""),
    kind,
    originalFilename: safeName,
    storedFilename,
    mimeType: MIME[format],
    sizeBytes: buf.length,
    sha256,
    isPrimary: isFirst,
    ...result,
  }).returning().get();
  if (isFirst) setPrimaryResumeOnProfile(row.id);
  return { resume: row, duplicateOf };
}

export function listResumes() {
  return getDb().select({
    id: resume.id, label: resume.label, kind: resume.kind, originalFilename: resume.originalFilename,
    sizeBytes: resume.sizeBytes, mimeType: resume.mimeType, extractionStatus: resume.extractionStatus,
    isPrimary: resume.isPrimary, createdAt: resume.createdAt, appliedToProfileAt: resume.appliedToProfileAt,
    extraction: resume.extraction,
  }).from(resume).orderBy(desc(resume.isPrimary), desc(resume.createdAt)).all();
}

export function getResume(id: string) {
  return getDb().select().from(resume).where(eq(resume.id, id)).get();
}

export function readResumeFile(id: string) {
  const r = getResume(id);
  if (!r) return null;
  return { row: r, buf: readUpload(r.storedFilename) };
}

export async function reextractResume(id: string) {
  const file = readResumeFile(id);
  if (!file) throw new Error("Resume not found");
  const format = detectFormat(file.row.originalFilename, file.buf);
  const result = await runExtraction(format, file.buf);
  getDb().update(resume).set(result).where(eq(resume.id, id)).run();
}

export function updateResumeMeta(id: string, label: string, kind: string) {
  getDb().update(resume).set({
    label: label.trim().slice(0, 120) || "Untitled resume",
    kind: kind in RESUME_KINDS ? kind : "other",
  }).where(eq(resume.id, id)).run();
}

export function setPrimaryResume(id: string) {
  const db = getDb();
  db.transaction((tx) => {
    tx.update(resume).set({ isPrimary: false }).where(ne(resume.id, id)).run();
    tx.update(resume).set({ isPrimary: true }).where(eq(resume.id, id)).run();
  });
  setPrimaryResumeOnProfile(id);
}

export function markAppliedToProfile(id: string) {
  getDb().update(resume).set({ appliedToProfileAt: new Date().toISOString() }).where(eq(resume.id, id)).run();
}

/** Deletes the database row and the stored file. The profile itself is kept. */
export function deleteResume(id: string) {
  const db = getDb();
  const r = getResume(id);
  if (!r) return;
  db.delete(resume).where(eq(resume.id, id)).run();
  deleteUpload(r.storedFilename);
  if (r.isPrimary) {
    const next = db.select({ id: resume.id }).from(resume).orderBy(desc(resume.createdAt)).limit(1).get();
    if (next) setPrimaryResume(next.id);
    else setPrimaryResumeOnProfile(null);
  }
}
