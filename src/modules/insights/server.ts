import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/database/client";
import { resume } from "@/database/schema";
import { getProfile } from "@/modules/candidate/service";
import type { ExperienceEntry } from "@/types/domain";

/** Your roles for interview examples: the saved profile, or the primary resume if the profile has none. */
export function candidateExperience(): { experience: ExperienceEntry[]; fromResume: boolean } {
  const row = getProfile();
  if (row.data.experience.length || !row.primaryResumeId) return { experience: row.data.experience, fromResume: false };
  const r = getDb().select({ extraction: resume.extraction }).from(resume).where(eq(resume.id, row.primaryResumeId)).get();
  return { experience: r?.extraction?.profile.experience ?? [], fromResume: !!r?.extraction?.profile.experience.length };
}
