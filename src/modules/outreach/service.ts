import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/database/client";
import { application, company, employerInteraction, outreachDraft } from "@/database/schema";
import { getAiProvider } from "@/services/ai";
import { advanceStatus } from "@/modules/applications/service";
import { gatherFacts } from "./facts";
import { generateMessage, PURPOSES, TONES, type Channel, type MessageOutput, type Tone } from "./generate";
import { refineDraft } from "./refine";

export interface ComposeInput {
  companyId: string;
  jobId: string | null;
  contactId: string | null;
  channel: Channel;
  purpose: string;
  tone: Tone;
  mentionWorkAuthorisation: boolean;
}

export function validateCompose(i: ComposeInput) {
  if (!(i.channel in PURPOSES)) throw new Error("Unknown channel");
  if (!(i.purpose in PURPOSES[i.channel])) throw new Error("Unknown purpose for this channel");
  if (!(i.tone in TONES)) throw new Error("Unknown tone");
}

export function compose(i: ComposeInput): MessageOutput & { notes: string[] } {
  validateCompose(i);
  const { notes, ...facts } = gatherFacts({ companyId: i.companyId, jobId: i.jobId, contactId: i.contactId });
  const out = generateMessage({ ...facts, channel: i.channel, purpose: i.purpose, tone: i.tone, mentionWorkAuthorisation: i.mentionWorkAuthorisation });
  return { ...out, notes };
}

export function saveDraft(i: ComposeInput & { id?: string | null; subject: string | null; body: string; generator: string; factsUsed: MessageOutput["factsUsed"]; }) {
  validateCompose(i);
  const db = getDb();
  const body = i.body.slice(0, 20_000);
  const placeholders = [...new Set(body.match(/\[[^\]]{3,160}\]/g) ?? [])];
  const app = i.jobId ? db.select({ id: application.id }).from(application).where(eq(application.jobId, i.jobId)).get() : undefined;
  const values = {
    companyId: i.companyId, jobId: i.jobId, contactId: i.contactId, applicationId: app?.id ?? null, channel: i.channel, purpose: i.purpose, tone: i.tone,
    subject: i.subject?.slice(0, 300) ?? null, body, generator: i.generator, factsUsed: i.factsUsed, placeholders,
  };
  if (i.id) {
    db.update(outreachDraft).set(values).where(eq(outreachDraft.id, i.id)).run();
    return i.id;
  }
  return db.insert(outreachDraft).values(values).returning({ id: outreachDraft.id }).get().id;
}

export function getDraft(id: string) {
  return getDb().select().from(outreachDraft).where(eq(outreachDraft.id, id)).get() ?? null;
}

export function listDrafts(f: { companyId?: string } = {}) {
  return getDb().select({ d: outreachDraft, companyName: company.name }).from(outreachDraft)
    .leftJoin(company, eq(company.id, outreachDraft.companyId))
    .where(f.companyId ? eq(outreachDraft.companyId, f.companyId) : undefined)
    .orderBy(desc(outreachDraft.updatedAt)).all().map((r) => ({ ...r.d, companyName: r.companyName }));
}

export function markCopied(id: string) {
  const d = getDraft(id);
  if (d && d.status === "draft") getDb().update(outreachDraft).set({ status: "copied" }).where(eq(outreachDraft.id, id)).run();
}

/** You sent it yourself — record it in the employer history and move the application forward. */
export function markSentManually(id: string) {
  const db = getDb();
  const d = getDraft(id);
  if (!d) throw new Error("Draft not found");
  if (d.status === "sent_manually") return;
  if (d.placeholders?.length) throw new Error(`Fill in the placeholders first: ${d.placeholders.slice(0, 2).join(", ")}`);
  const at = new Date().toISOString();
  db.update(outreachDraft).set({ status: "sent_manually", sentAt: at }).where(eq(outreachDraft.id, id)).run();
  const label = PURPOSES[d.channel as Channel]?.[d.purpose] ?? d.purpose;
  db.insert(employerInteraction).values({
    companyId: d.companyId, applicationId: d.applicationId, contactId: d.contactId, type: d.channel === "cover_letter" ? "application" : d.channel,
    direction: "outbound", occurredAt: at, summary: `${d.channel === "cover_letter" ? "Cover letter" : d.channel === "email" ? "Email" : "LinkedIn"}: ${label}${d.subject ? ` — “${d.subject}”` : ""} (sent by you)`, content: d.body,
  }).run();
  if (d.applicationId) advanceStatus(d.applicationId, d.channel === "cover_letter" ? "application_prepared" : "contacted");
}

export function deleteDraft(id: string) {
  getDb().delete(outreachDraft).where(eq(outreachDraft.id, id)).run();
}

export async function aiAvailable() {
  return !!(await getAiProvider());
}

export async function refineWithAi(body: string, tone: string) {
  const provider = await getAiProvider();
  if (!provider) return { ok: false as const, reason: "No local AI model is set up (Settings → AI assistance)." };
  const r = await refineDraft(provider, body, tone);
  return r.ok ? { ...r, generator: provider.name } : r;
}
