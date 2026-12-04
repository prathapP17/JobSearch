import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/database/client";
import { candidateProfile, candidateSkill, skill } from "@/database/schema";
import type { CandidateProfileData } from "@/types/domain";
import { profileSchema } from "./validation";

export function getProfile() {
  const row = getDb().select().from(candidateProfile).limit(1).get();
  if (!row) throw new Error("Candidate profile missing — database seed did not run");
  return row;
}

export function saveProfile(input: unknown): CandidateProfileData {
  const data = profileSchema.parse(input) as CandidateProfileData;
  for (const e of data.experience) {
    e.responsibilities = e.responsibilities.map((r) => r.trim()).filter(Boolean);
    e.achievements = e.achievements.map((r) => r.trim()).filter(Boolean);
  }
  const db = getDb();
  const row = getProfile();
  db.transaction((tx) => {
    tx.update(candidateProfile).set({ data }).where(eq(candidateProfile.id, row.id)).run();
    // Keep the normalised skill tables in step for later matching queries.
    tx.delete(candidateSkill).run();
    const seen = new Set<string>();
    for (const s of data.skills) {
      const normalizedName = s.name.toLowerCase().replace(/\s+/g, " ").trim();
      if (!normalizedName || seen.has(normalizedName)) continue;
      seen.add(normalizedName);
      tx.insert(skill).values({ name: s.name.trim(), normalizedName, category: s.category })
        .onConflictDoNothing({ target: skill.normalizedName }).run();
      const sk = tx.select({ id: skill.id }).from(skill).where(eq(skill.normalizedName, normalizedName)).get()!;
      tx.insert(candidateSkill).values({ skillId: sk.id, source: s.source, evidence: s.evidence ?? null }).run();
    }
  });
  return data;
}

export function setPrimaryResumeOnProfile(resumeId: string | null) {
  const row = getProfile();
  getDb().update(candidateProfile).set({ primaryResumeId: resumeId }).where(eq(candidateProfile.id, row.id)).run();
}
