import { connection } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/database/client";
import { job } from "@/database/schema";
import { PURPOSES, type Channel } from "@/modules/outreach/generate";
import { ComposerPage } from "@/components/outreach/composer-page";

export const metadata = { title: "Write a message" };

export default async function NewOutreachPage({ searchParams }: PageProps<"/outreach/new">) {
  await connection();
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);
  const jobId = s("jobId");
  const companyId = s("companyId") ?? (jobId ? getDb().select({ c: job.companyId }).from(job).where(eq(job.id, jobId)).get()?.c ?? null : null);
  if (!companyId) return <p>Open this from a job or an employer page.</p>;
  const channel = (s("channel") && s("channel")! in PURPOSES ? s("channel") : "email") as Channel;
  const purpose = s("purpose") && s("purpose")! in PURPOSES[channel] ? s("purpose")! : jobId && channel === "email" ? "apply_advertised" : Object.keys(PURPOSES[channel])[0];
  return <ComposerPage draftId={null} companyId={companyId} jobId={jobId}
    initial={{ channel, purpose, tone: "friendly", contactId: s("contactId"), mentionWorkAuthorisation: true, subject: null, body: "", factsUsed: [], status: "draft", generator: "template" }} />;
}
