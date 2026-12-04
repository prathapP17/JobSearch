import Link from "next/link";
import { connection } from "next/server";
import { CheckCircle2 } from "lucide-react";
import { getActiveSearchProfile, getJobPreference, getSearchProfile, listSearchProfiles } from "@/modules/preferences/service";
import { JobPreferenceForm, SearchProfileForm } from "@/components/forms/preference-forms";
import { Badge, Card, CardBody, CardHeader, Input, PageHeader, buttonClass } from "@/components/shared/ui";
import { ConfirmSubmit } from "@/components/shared/confirm-submit";
import { cn } from "@/lib/cn";
import {
  activateSearchProfileAction, createSearchProfileAction, deleteSearchProfileAction, saveJobPreferenceAction, saveSearchProfileAction,
} from "./actions";

export const metadata = { title: "Job Preferences" };

export default async function PreferencesPage({ searchParams }: PageProps<"/preferences">) {
  await connection();
  const sp = await searchParams;
  const profiles = listSearchProfiles();
  const requested = typeof sp.profile === "string" ? getSearchProfile(sp.profile) : undefined;
  const current = requested ?? getActiveSearchProfile();
  const pref = getJobPreference();

  return (
    <>
      <PageHeader title="Job Preferences" description="Save several search profiles (e.g. “Consulting – Gulf”, “Sustainability – Europe”) and switch between them." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr] [&>*]:min-w-0">
        <div className="space-y-4">
          <Card>
            <CardHeader title="Search profiles" />
            <ul className="p-2">
              {profiles.map((p) => (
                <li key={p.id}>
                  <Link href={`/preferences?profile=${p.id}`}
                    className={cn("flex items-center gap-2 rounded-md px-2.5 py-2 text-sm", p.id === current.id ? "bg-accent-soft font-medium text-accent" : "hover:bg-surface-2")}>
                    <span className="flex-1 truncate">{p.name}</span>
                    {p.isActive && <Badge tone="success">Active</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardBody className="space-y-3">
              {!current.isActive && (
                <form action={activateSearchProfileAction}>
                  <input type="hidden" name="id" value={current.id} />
                  <button className={buttonClass("primary", "sm") + " w-full"}><CheckCircle2 size={14} />Use for next search</button>
                </form>
              )}
              <form action={createSearchProfileAction} className="space-y-2">
                <Input name="name" placeholder="New profile name" aria-label="New profile name" />
                <div className="flex gap-2">
                  <button className={buttonClass("secondary", "sm")}>New</button>
                  <button name="copyFrom" value={current.id} className={buttonClass("secondary", "sm")}>Duplicate current</button>
                </div>
              </form>
              {profiles.length > 1 && (
                <form action={deleteSearchProfileAction}>
                  <input type="hidden" name="id" value={current.id} />
                  <ConfirmSubmit message={`Delete the search profile “${current.name}”?`}>Delete this profile</ConfirmSubmit>
                </form>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <SearchProfileForm key={current.id} id={current.id} initialName={current.name} initial={current.criteria} onSave={saveSearchProfileAction} />
          <JobPreferenceForm initial={pref.data} onSave={saveJobPreferenceAction} />
        </div>
      </div>
    </>
  );
}
