import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/shared/ui";
import { ImportForms } from "@/components/jobs/import-forms";
import { importPasteAction, importUrlAction } from "../actions";

export const metadata = { title: "Import a job" };

export default function ImportPage() {
  return (
    <>
      <Link href="/jobs" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-text"><ArrowLeft size={14} />Find Jobs</Link>
      <PageHeader title="Import a job" description="Add a vacancy you found anywhere. Imported jobs are marked “Not independently verified” unless read from the employer's own system." />
      <ImportForms urlAction={importUrlAction} pasteAction={importPasteAction} />
    </>
  );
}
