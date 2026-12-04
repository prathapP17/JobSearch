import "server-only";
import { asc, eq, ne } from "drizzle-orm";
import { getDb } from "@/database/client";
import { jobPreference, searchProfile, jobSource } from "@/database/schema";
import type { JobPreferenceData, SearchCriteria } from "@/types/domain";
import { jobPreferenceSchema, searchCriteriaSchema } from "@/modules/candidate/validation";
import { defaultSearchCriteria } from "@/modules/candidate/defaults";

export function getJobPreference() {
  return getDb().select().from(jobPreference).limit(1).get()!;
}

export function saveJobPreference(input: unknown) {
  const data = jobPreferenceSchema.parse(input) as JobPreferenceData;
  const row = getJobPreference();
  getDb().update(jobPreference).set({ data }).where(eq(jobPreference.id, row.id)).run();
}

export function listSearchProfiles() {
  return getDb().select().from(searchProfile).orderBy(asc(searchProfile.createdAt)).all();
}

export function getSearchProfile(id: string) {
  return getDb().select().from(searchProfile).where(eq(searchProfile.id, id)).get();
}

export function getActiveSearchProfile() {
  const db = getDb();
  return db.select().from(searchProfile).where(eq(searchProfile.isActive, true)).get()
    ?? db.select().from(searchProfile).limit(1).get()!;
}

export function saveSearchProfile(id: string, name: string, criteria: unknown) {
  const parsed = searchCriteriaSchema.parse(criteria) as SearchCriteria;
  getDb().update(searchProfile).set({ name: name.trim().slice(0, 120) || "Untitled search", criteria: parsed })
    .where(eq(searchProfile.id, id)).run();
}

export function createSearchProfile(name: string, copyFromId?: string) {
  const src = copyFromId ? getSearchProfile(copyFromId) : undefined;
  return getDb().insert(searchProfile).values({
    name: name.trim().slice(0, 120) || "New search profile",
    criteria: src?.criteria ?? defaultSearchCriteria(),
  }).returning().get();
}

export function activateSearchProfile(id: string) {
  getDb().transaction((tx) => {
    tx.update(searchProfile).set({ isActive: false }).where(ne(searchProfile.id, id)).run();
    tx.update(searchProfile).set({ isActive: true }).where(eq(searchProfile.id, id)).run();
  });
}

export function deleteSearchProfile(id: string) {
  const all = listSearchProfiles();
  if (all.length <= 1) throw new Error("Keep at least one search profile.");
  const target = all.find((p) => p.id === id);
  getDb().delete(searchProfile).where(eq(searchProfile.id, id)).run();
  if (target?.isActive) activateSearchProfile(all.find((p) => p.id !== id)!.id);
}

export function listSources() {
  return getDb().select().from(jobSource).orderBy(asc(jobSource.category), asc(jobSource.region), asc(jobSource.name)).all();
}

export function setSourceEnabled(id: string, enabled: boolean) {
  getDb().update(jobSource).set({ isEnabled: enabled }).where(eq(jobSource.id, id)).run();
}

const USER_SOURCE_STATUSES = ["search_link", "manual_import", "careers_page"] as const;

export function addUserSource(input: { name: string; url: string; region: string; status: string; searchTemplate?: string }) {
  const name = input.name.trim().slice(0, 120);
  if (!name) throw new Error("Name is required.");
  const url = new URL(input.url.trim());
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("URL must start with https://");
  const status = (USER_SOURCE_STATUSES as readonly string[]).includes(input.status) ? input.status : "search_link";
  const searchUrlTemplate: string | null = input.searchTemplate?.trim() || null;
  if (searchUrlTemplate) {
    const t = new URL(searchUrlTemplate.replace(/\{(q|l|qslug)\}/g, "x"));
    if (t.protocol !== "https:" && t.protocol !== "http:") throw new Error("Search template must be a web address.");
  }
  const key = `user-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}-${crypto.randomUUID().slice(0, 6)}`;
  return getDb().insert(jobSource).values({
    key, name, url: url.toString(), region: input.region.trim().slice(0, 60) || "Custom", category: "job_board",
    integrationStatus: status, searchUrlTemplate, isUserAdded: true, notes: "Added by you.",
  }).returning().get();
}

export function deleteUserSource(id: string) {
  const row = getDb().select().from(jobSource).where(eq(jobSource.id, id)).get();
  if (!row?.isUserAdded) throw new Error("Only sources you added can be deleted.");
  getDb().delete(jobSource).where(eq(jobSource.id, id)).run();
}
