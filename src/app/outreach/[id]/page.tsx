import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getDraft } from "@/modules/outreach/service";
import type { Channel, Tone } from "@/modules/outreach/generate";
import { ComposerPage } from "@/components/outreach/composer-page";

export const metadata = { title: "Edit message" };

export default async function DraftPage({ params }: PageProps<"/outreach/[id]">) {
  await connection();
  const { id } = await params;
  const d = getDraft(id);
  if (!d || !d.companyId) notFound();
  return <ComposerPage draftId={d.id} companyId={d.companyId} jobId={d.jobId}
    initial={{ channel: d.channel as Channel, purpose: d.purpose, tone: d.tone as Tone, contactId: d.contactId, mentionWorkAuthorisation: true, subject: d.subject, body: d.body, factsUsed: d.factsUsed ?? [], status: d.status, generator: d.generator }} />;
}
