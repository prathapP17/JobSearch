import "server-only";
import { and, asc, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "@/database/client";
import { application, company, contact, employerInteraction, interview, job, jobMatch, outreachDraft } from "@/database/schema";
import { APPLICATION_STATUSES, type ApplicationStatus } from "@/types/domain";
import { normalizeCompany, normalizeTitle } from "@/modules/job-discovery/text";

export const STATUS_ORDER = Object.keys(APPLICATION_STATUSES) as ApplicationStatus[];
const TERMINAL: ApplicationStatus[] = ["offer_received", "rejected", "withdrawn", "archived"];
const now = () => new Date().toISOString();

function logInteraction(v: { companyId: string | null; applicationId: string | null; type: string; summary: string; content?: string | null; direction?: string; contactId?: string | null; occurredAt?: string }) {
  getDb().insert(employerInteraction).values({
    companyId: v.companyId, applicationId: v.applicationId, contactId: v.contactId ?? null, type: v.type,
    direction: v.direction ?? "outbound", occurredAt: v.occurredAt ?? now(), summary: v.summary.slice(0, 500), content: v.content ?? null,
  }).run();
}

/** Tracks a job. Each job can only be tracked once (unique index + check). */
export function trackJob(jobId: string): { id: string; existed: boolean } {
  const db = getDb();
  const existing = db.select({ id: application.id }).from(application).where(eq(application.jobId, jobId)).get();
  if (existing) return { id: existing.id, existed: true };
  const j = db.select().from(job).where(eq(job.id, jobId)).get();
  if (!j) throw new Error("Job not found");
  const row = db.insert(application).values({
    jobId, companyId: j.companyId, employerName: j.companyName, jobTitle: j.title, applicationUrl: j.applicationUrl,
    status: j.isShortlisted ? "shortlisted" : "new", dateDiscovered: j.discoveredAt,
  }).returning({ id: application.id }).get();
  logInteraction({ companyId: j.companyId, applicationId: row.id, type: "note", direction: "internal", summary: `Started tracking “${j.title}”` });
  return { id: row.id, existed: false };
}

/** Manual entry for roles found elsewhere. Refuses an apparent duplicate. */
export function addManualApplication(input: { employerName: string; jobTitle: string; applicationUrl: string }): { id: string } {
  const db = getDb();
  const employerName = input.employerName.trim().slice(0, 200);
  const jobTitle = input.jobTitle.trim().slice(0, 200);
  if (!employerName || !jobTitle) throw new Error("Employer and job title are required.");
  let url: string | null = null;
  if (input.applicationUrl.trim()) {
    const u = new URL(input.applicationUrl.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Application link must be a web address.");
    url = u.toString();
  }
  const dup = db.select({ id: application.id, e: application.employerName, t: application.jobTitle, url: application.applicationUrl }).from(application).all()
    .find((a) => (normalizeCompany(a.e) === normalizeCompany(employerName) && normalizeTitle(a.t) === normalizeTitle(jobTitle)) || (url && a.url === url));
  if (dup) throw new Error(`You are already tracking “${dup.t}” at ${dup.e}.`);
  const normalizedName = normalizeCompany(employerName) || employerName.toLowerCase();
  db.insert(company).values({ name: employerName, normalizedName }).onConflictDoNothing({ target: company.normalizedName }).run();
  const co = db.select({ id: company.id }).from(company).where(eq(company.normalizedName, normalizedName)).get()!;
  const row = db.insert(application).values({ companyId: co.id, employerName, jobTitle, applicationUrl: url, status: "new", dateDiscovered: now() }).returning({ id: application.id }).get();
  logInteraction({ companyId: co.id, applicationId: row.id, type: "note", direction: "internal", summary: `Started tracking “${jobTitle}” (added manually)` });
  return { id: row.id };
}

export function listApplications(f: { status?: string; q?: string } = {}) {
  const db = getDb();
  return db.select({
    a: application, score: jobMatch.score, cls: jobMatch.classification, eligibility: job.eligibilityStatus,
    contactName: contact.name, contactEmail: contact.email,
  }).from(application)
    .leftJoin(job, eq(job.id, application.jobId))
    .leftJoin(jobMatch, and(eq(jobMatch.jobId, application.jobId), isNull(jobMatch.resumeId)))
    .leftJoin(contact, eq(contact.id, application.contactId))
    .where(f.status ? eq(application.status, f.status) : undefined)
    .orderBy(desc(application.updatedAt)).all()
    .filter((r) => !f.q || `${r.a.employerName} ${r.a.jobTitle}`.toLowerCase().includes(f.q.toLowerCase()))
    .map((r) => ({ ...r.a, score: r.score, cls: r.cls, eligibility: r.eligibility, contactName: r.contactName, contactEmail: r.contactEmail }));
}

export function statusCounts() {
  const rows = getDb().select({ s: application.status, n: sql<number>`count(*)` }).from(application).groupBy(application.status).all();
  return Object.fromEntries(STATUS_ORDER.map((s) => [s, rows.find((r) => r.s === s)?.n ?? 0])) as Record<ApplicationStatus, number>;
}

export function getApplication(id: string) {
  const db = getDb();
  const a = db.select().from(application).where(eq(application.id, id)).get();
  if (!a) return null;
  return {
    application: a,
    job: a.jobId ? db.select().from(job).where(eq(job.id, a.jobId)).get() ?? null : null,
    interactions: db.select().from(employerInteraction).where(eq(employerInteraction.applicationId, id)).orderBy(desc(employerInteraction.occurredAt)).all(),
    interviews: db.select().from(interview).where(eq(interview.applicationId, id)).orderBy(asc(interview.scheduledAt)).all(),
    drafts: db.select().from(outreachDraft).where(a.jobId ? eq(outreachDraft.jobId, a.jobId) : eq(outreachDraft.applicationId, id)).orderBy(desc(outreachDraft.updatedAt)).all(),
    contacts: a.companyId ? db.select().from(contact).where(eq(contact.companyId, a.companyId)).all() : [],
  };
}

export function applicationForJob(jobId: string) {
  return getDb().select({ id: application.id, status: application.status }).from(application).where(eq(application.jobId, jobId)).get() ?? null;
}

export function setStatus(id: string, status: string) {
  if (!(STATUS_ORDER as string[]).includes(status)) throw new Error("Unknown status");
  const db = getDb();
  const a = db.select().from(application).where(eq(application.id, id)).get();
  if (!a || a.status === status) return;
  const patch: Partial<typeof application.$inferInsert> = { status };
  if (status === "applied" && !a.dateApplied) patch.dateApplied = now();
  db.update(application).set(patch).where(eq(application.id, id)).run();
  logInteraction({ companyId: a.companyId, applicationId: id, type: "status", direction: "internal", summary: `Status: ${APPLICATION_STATUSES[a.status as ApplicationStatus] ?? a.status} → ${APPLICATION_STATUSES[status as ApplicationStatus]}` });
}

/** Moves an application forward (never backwards) — used when you mark a message as sent. */
export function advanceStatus(id: string, to: ApplicationStatus) {
  const a = getDb().select({ status: application.status }).from(application).where(eq(application.id, id)).get();
  if (a && STATUS_ORDER.indexOf(a.status as ApplicationStatus) < STATUS_ORDER.indexOf(to) && !TERMINAL.includes(a.status as ApplicationStatus)) setStatus(id, to);
}

export function updateApplication(id: string, input: Partial<Record<"contactId" | "contactMethod" | "salaryExpectation" | "offerDetails" | "followUpAt" | "outcome" | "notes" | "dateApplied" | "applicationUrl", string>>) {
  const patch: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) continue;
    const t = v.trim().slice(0, 4000);
    if (k === "contactId" && t && !/^[0-9a-f-]{36}$/.test(t)) continue;
    if ((k === "followUpAt" || k === "dateApplied") && t && Number.isNaN(new Date(t).getTime())) throw new Error("Invalid date");
    if (k === "applicationUrl" && t) {
      const u = new URL(t);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Application link must be a web address.");
    }
    patch[k] = t || null;
  }
  getDb().update(application).set(patch).where(eq(application.id, id)).run();
}

export function addInteraction(applicationId: string, v: { type: string; direction: string; occurredAt: string; summary: string; content: string; contactId: string }) {
  const a = getDb().select().from(application).where(eq(application.id, applicationId)).get();
  if (!a) throw new Error("Application not found");
  if (!v.summary.trim()) throw new Error("Add a short summary.");
  const at = v.occurredAt ? new Date(v.occurredAt) : new Date();
  if (Number.isNaN(at.getTime())) throw new Error("Invalid date");
  logInteraction({
    companyId: a.companyId, applicationId, type: ["email", "linkedin", "call", "meeting", "application", "note"].includes(v.type) ? v.type : "note",
    direction: v.direction === "inbound" ? "inbound" : v.direction === "internal" ? "internal" : "outbound",
    occurredAt: at.toISOString(), summary: v.summary.trim(), content: v.content.trim() || null, contactId: /^[0-9a-f-]{36}$/.test(v.contactId) ? v.contactId : null,
  });
}

export function addInterview(applicationId: string, v: { scheduledAt: string; format: string; interviewers: string; notes: string }) {
  const db = getDb();
  const at = v.scheduledAt ? new Date(v.scheduledAt) : null;
  if (at && Number.isNaN(at.getTime())) throw new Error("Invalid date");
  db.insert(interview).values({ applicationId, scheduledAt: at?.toISOString() ?? null, format: v.format.trim() || null, interviewers: v.interviewers.trim() || null, notes: v.notes.trim() || null }).run();
  advanceStatus(applicationId, "interview_scheduled");
}

export function setInterviewOutcome(interviewId: string, outcome: string) {
  getDb().update(interview).set({ outcome: outcome.trim().slice(0, 2000) || null }).where(eq(interview.id, interviewId)).run();
}

export function deleteInterview(interviewId: string) {
  getDb().delete(interview).where(eq(interview.id, interviewId)).run();
}

export function deleteApplication(id: string) {
  getDb().delete(application).where(eq(application.id, id)).run();
}

/** Applications whose follow-up date is today or earlier (or within `days`), excluding closed ones. */
export function followUpsDue(days = 0) {
  const limit = new Date(Date.now() + days * 86_400_000).toISOString();
  return getDb().select().from(application)
    .where(and(lte(application.followUpAt, limit), sql`${application.followUpAt} is not null`, sql`${application.status} not in ('offer_received','rejected','withdrawn','archived')`))
    .orderBy(asc(application.followUpAt)).all();
}

export function companyInteractions(companyId: string) {
  return getDb().select().from(employerInteraction).where(eq(employerInteraction.companyId, companyId)).orderBy(desc(employerInteraction.occurredAt)).all();
}

const csv = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Guard against spreadsheet formula injection.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function applicationsCsv(): string {
  const rows = listApplications();
  const header = ["Employer", "Job title", "Status", "Match score", "Match class", "Eligibility", "Date discovered", "Date applied", "Follow-up", "Contact", "Contact method", "Salary expectation", "Offer details", "Outcome", "Application link", "Notes"];
  const lines = rows.map((a) => [a.employerName, a.jobTitle, APPLICATION_STATUSES[a.status as ApplicationStatus] ?? a.status, a.score, a.cls, a.eligibility, a.dateDiscovered?.slice(0, 10), a.dateApplied?.slice(0, 10), a.followUpAt?.slice(0, 10), a.contactName ?? a.contactEmail, a.contactMethod, a.salaryExpectation, a.offerDetails, a.outcome, a.applicationUrl, a.notes].map(csv).join(","));
  return [header.join(","), ...lines].join("\n");
}

export function applicationIdsForJobs(jobIds: string[]) {
  if (!jobIds.length) return new Map<string, { id: string; status: string }>();
  return new Map(getDb().select({ jobId: application.jobId, id: application.id, status: application.status }).from(application).where(inArray(application.jobId, jobIds)).all().map((r) => [r.jobId!, { id: r.id, status: r.status }]));
}
