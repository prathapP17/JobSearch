import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, Download, RefreshCw, Star, Trash2 } from "lucide-react";
import { getResume, RESUME_KINDS } from "@/modules/resume/service";
import { getProfile } from "@/modules/candidate/service";
import { mergeExtraction } from "@/modules/candidate/merge";
import { ProfileEditor } from "@/components/forms/profile-editor";
import { Badge, Card, CardBody, CardHeader, Input, Notice, PageHeader, Select, buttonClass } from "@/components/shared/ui";
import { ConfidenceBadge } from "@/components/shared/source-badge";
import { ConfirmSubmit } from "@/components/shared/confirm-submit";
import { applyResumeToProfileAction } from "@/app/profile/actions";
import { deleteResumeAction, reextractAction, setPrimaryAction, updateResumeMetaAction } from "../actions";

export const metadata = { title: "Review resume" };

const SECTION_LABELS: Record<string, string> = {
  name: "Name", email: "Email", phone: "Phone", location: "Location", summary: "Summary", education: "Education",
  experience: "Experience", skills: "Skills", certifications: "Certifications", languages: "Languages", projects: "Projects",
};

export default async function ResumeReviewPage({ params, searchParams }: PageProps<"/resumes/[id]">) {
  await connection();
  const { id } = await params;
  const sp = await searchParams;
  const r = getResume(id);
  if (!r) notFound();
  const draft = r.extraction ? mergeExtraction(getProfile().data, r.extraction.profile) : null;

  return (
    <>
      <Link href="/resumes" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text"><ArrowLeft size={14} />Resume library</Link>
      <PageHeader
        title={r.label}
        description={`${r.originalFilename} — original file stored unchanged on this computer.`}
        actions={
          <>
            <a href={`/api/resumes/${r.id}/file`} className={buttonClass("secondary", "sm")}><Download size={14} />Download original</a>
            <form action={reextractAction}><input type="hidden" name="id" value={r.id} />
              <button className={buttonClass("secondary", "sm")}><RefreshCw size={14} />Re-run extraction</button></form>
            {!r.isPrimary && (
              <form action={setPrimaryAction}><input type="hidden" name="id" value={r.id} />
                <button className={buttonClass("secondary", "sm")}><Star size={14} />Make primary</button></form>
            )}
            <form action={deleteResumeAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="redirect" value="1" />
              <ConfirmSubmit message="Delete this resume and its stored file permanently? Your saved profile is not affected.">
                <Trash2 size={14} />Delete
              </ConfirmSubmit></form>
          </>
        }
      />

      {sp.duplicate && <div className="mb-4"><Notice tone="warning">This file is identical to a resume you uploaded earlier. You may want to delete one of them.</Notice></div>}

      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Details" />
          <CardBody>
            <form action={updateResumeMetaAction} className="space-y-3">
              <input type="hidden" name="id" value={r.id} />
              <Input name="label" defaultValue={r.label} aria-label="Label" />
              <Select name="kind" defaultValue={r.kind} aria-label="Resume type">
                {Object.entries(RESUME_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <button className={buttonClass("secondary", "sm")}>Save details</button>
            </form>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Extraction result"
            actions={r.extraction ? <ConfidenceBadge value={r.extraction.overallConfidence} label="Overall extraction confidence" /> : <Badge tone="danger">Failed</Badge>} />
          <CardBody className="space-y-3">
            {r.extractionStatus === "failed" && (
              <Notice tone="danger" title="Text could not be extracted">{r.extractionError ?? "Unknown error"}. Enter your details on the Profile page instead.</Notice>
            )}
            {r.extraction && (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(r.extraction.sectionConfidence).map(([k, v]) => (
                    <Badge key={k} tone={v === 0 ? "neutral" : v >= 0.75 ? "success" : v >= 0.5 ? "warning" : "danger"}>
                      {SECTION_LABELS[k] ?? k}: {v === 0 ? "not found" : `${Math.round(v * 100)}%`}
                    </Badge>
                  ))}
                </div>
                {r.extraction.warnings.map((w) => <Notice key={w} tone="warning">{w}</Notice>)}
              </>
            )}
            {r.extractedText && (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted hover:text-text">Show extracted text ({r.extractedText.length.toLocaleString()} characters)</summary>
                <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap rounded-md bg-surface-2 p-3 font-mono text-xs">{r.extractedText}</pre>
              </details>
            )}
          </CardBody>
        </Card>
      </div>

      {draft && (
        <ProfileEditor
          initial={draft}
          onSave={applyResumeToProfileAction.bind(null, r.id)}
          saveLabel="Save reviewed details to profile"
          banner={
            <Notice tone="info" title="Review before saving">
              Below is your profile merged with what was extracted from this resume. Values you confirmed earlier are kept.
              Check every item marked &ldquo;From resume&rdquo;, correct anything wrong, then save. Nothing is saved until you do.
              {r.appliedToProfileAt && <> Last applied {new Date(r.appliedToProfileAt).toLocaleString("en-GB")}.</>}
            </Notice>
          }
        />
      )}
    </>
  );
}
