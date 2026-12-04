import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { eq } from "drizzle-orm";
import { getDb } from "@/database/client";
import { company, contact, job } from "@/database/schema";
import { aiAvailable } from "@/modules/outreach/service";
import { PURPOSES, TONES, type Channel, type Fact, type Tone } from "@/modules/outreach/generate";
import { CONTACT_KIND_LABEL } from "@/components/companies/badges";
import { PageHeader } from "@/components/shared/ui";
import { Composer } from "./composer";
import { composeAction, markCopiedAction, markSentAction, refineAction, saveDraftAction } from "@/app/outreach/actions";

export async function ComposerPage({ draftId, companyId, jobId, initial }: {
  draftId: string | null;
  companyId: string;
  jobId: string | null;
  initial: { channel: Channel; purpose: string; tone: Tone; contactId: string | null; mentionWorkAuthorisation: boolean; subject: string | null; body: string; factsUsed: Fact[]; status: string; generator: string };
}) {
  const db = getDb();
  const co = db.select({ id: company.id, name: company.name }).from(company).where(eq(company.id, companyId)).get();
  if (!co) return <p>Employer not found.</p>;
  const j = jobId ? db.select({ id: job.id, title: job.title }).from(job).where(eq(job.id, jobId)).get() ?? null : null;
  const contacts = db.select().from(contact).where(eq(contact.companyId, companyId)).all()
    .filter((k) => k.kind !== "phone")
    .map((k) => ({ id: k.id, email: k.email, label: [k.name ?? CONTACT_KIND_LABEL[k.kind] ?? k.kind, k.position, k.email ?? (k.contactFormUrl ? "contact form" : k.linkedinUrl ? "LinkedIn" : null)].filter(Boolean).join(" · ") }));
  return (
    <>
      <Link href={j ? `/jobs/${j.id}` : `/companies/${co.id}`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text"><ArrowLeft size={14} />{j ? j.title : co.name}</Link>
      <PageHeader title={draftId ? "Edit message" : "Write a message"} description={`To ${co.name}. Drafts are built only from verified facts — review, edit and send them yourself.`} />
      <Composer draftId={draftId} initial={initial} companyId={co.id} companyName={co.name} job={j} contacts={contacts}
        purposes={PURPOSES} tones={TONES} aiAvailable={await aiAvailable()}
        actions={{ compose: composeAction, save: saveDraftAction, copied: markCopiedAction, sent: markSentAction, refine: refineAction }} />
    </>
  );
}
