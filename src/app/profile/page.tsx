import Link from "next/link";
import { connection } from "next/server";
import { getProfile } from "@/modules/candidate/service";
import { profileChecklist } from "@/modules/candidate/completeness";
import { listResumes } from "@/modules/resume/service";
import { ProfileEditor } from "@/components/forms/profile-editor";
import { Notice, PageHeader, buttonClass } from "@/components/shared/ui";
import { saveProfileAction } from "./actions";

export const metadata = { title: "My Profile" };

export default async function ProfilePage() {
  await connection();
  const profile = getProfile();
  const resumes = listResumes();
  const check = profileChecklist(profile.data, resumes.length > 0);
  return (
    <>
      <PageHeader
        title="My Profile"
        description="Your uploaded resume is the authoritative source. Every field shows where it came from; anything you edit is marked as confirmed by you."
        actions={<Link href="/resumes" className={buttonClass("secondary")}>Resume library</Link>}
      />
      <ProfileEditor
        initial={profile.data}
        onSave={saveProfileAction}
        banner={
          !resumes.length ? (
            <Notice tone="warning" title="No resume uploaded yet">
              The details below come from your project brief and are marked &ldquo;Stated · unverified&rdquo;. <Link className="underline" href="/resumes">Upload your resume</Link> to extract and verify them.
            </Notice>
          ) : check.unverified > 0 ? (
            <Notice tone="warning">{check.unverified} item(s) are still marked unverified. Confirm or remove them once you have checked them.</Notice>
          ) : undefined
        }
      />
    </>
  );
}
