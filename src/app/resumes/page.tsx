import Link from "next/link";
import { connection } from "next/server";
import { FileText, Star } from "lucide-react";
import { listResumes, RESUME_KINDS } from "@/modules/resume/service";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, buttonClass } from "@/components/shared/ui";
import { ConfidenceBadge } from "@/components/shared/source-badge";
import { ResumeUpload } from "@/components/forms/resume-upload";
import { setPrimaryAction } from "./actions";

export const metadata = { title: "Resume Library" };

const fmtSize = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const fmtDate = (s: string) => new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export default async function ResumesPage() {
  await connection();
  const resumes = listResumes();
  return (
    <>
      <PageHeader title="Resume Library"
        description="Keep several versions (general, consulting, business analyst…). Original files are never modified." />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader title="Upload a resume" description="Text is extracted locally — no file leaves this computer." />
          <CardBody><ResumeUpload kinds={RESUME_KINDS} /></CardBody>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title="Your resumes" description="The primary resume is used for matching unless a better-suited version is chosen for a job." />
          {!resumes.length ? (
            <EmptyState icon={<FileText size={28} />} title="No resumes yet">Upload your resume to build and verify your profile.</EmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {resumes.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <FileText size={18} className="shrink-0 text-muted" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/resumes/${r.id}`} className="truncate font-medium hover:underline">{r.label}</Link>
                      {r.isPrimary && <Badge tone="accent"><Star size={11} />Primary</Badge>}
                      {r.extractionStatus === "failed" ? <Badge tone="danger">Extraction failed</Badge>
                        : r.extraction && <ConfidenceBadge value={r.extraction.overallConfidence} label="Extraction confidence" />}
                      {!r.appliedToProfileAt && r.extractionStatus !== "failed" && <Badge tone="warning">Not reviewed</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {RESUME_KINDS[r.kind as keyof typeof RESUME_KINDS] ?? r.kind} · {r.originalFilename} · {fmtSize(r.sizeBytes)} · uploaded {fmtDate(r.createdAt)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {!r.isPrimary && (
                      <form action={setPrimaryAction}><input type="hidden" name="id" value={r.id} />
                        <button className={buttonClass("ghost", "sm")}>Make primary</button></form>
                    )}
                    <Link href={`/resumes/${r.id}`} className={buttonClass("secondary", "sm")}>{r.appliedToProfileAt ? "Open" : "Review"}</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
