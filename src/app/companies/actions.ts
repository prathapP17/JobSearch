"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  addCompany, deleteCompany, searchWikidataByName, setCompanyFlag, setCompanyPriority, updateCompanyBasics,
} from "@/modules/company-intelligence/service";
import { researchCompany, type ResearchResult } from "@/modules/company-intelligence/research";
import { addContact, checkEmailDomain, deleteContact, verifyOnPage } from "@/modules/company-intelligence/contacts";
import { discoverEmployers, type DiscoveredEmployer, type WikidataCandidate } from "@/services/wikidata";
import { logError } from "@/lib/log";

const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);
const msg = (e: unknown) => (e instanceof TypeError ? "Enter a valid web address." : (e as Error).message);
const refresh = (id?: string) => {
  revalidatePath("/companies", "layout");
  revalidatePath("/hidden-opportunities");
  revalidatePath("/contacts");
  if (id) revalidatePath(`/companies/${id}`);
};

export async function researchCompanyAction(id: string, qid?: string): Promise<ResearchResult | { error: string }> {
  if (!isId(id) || (qid && !/^Q\d+$/.test(qid))) return { error: "Invalid request" };
  try {
    const r = await researchCompany(id, { qid });
    refresh(id);
    return r;
  } catch (e) {
    logError("company.research", e, { company: id });
    return { error: msg(e) };
  }
}

export async function toggleCompanyFlagAction(f: FormData) {
  const id = f.get("id");
  const flag = f.get("flag");
  if (!isId(id) || (flag !== "isShortlisted" && flag !== "isOutreachTarget" && flag !== "isEnabled")) return;
  setCompanyFlag(id, flag, f.get("value") === "1");
  refresh(id);
}

type S = { ok?: boolean; error?: string; message?: string } | null;

export async function addCompanyAction(_p: S, f: FormData): Promise<S> {
  try {
    const r = addCompany({ name: String(f.get("name") ?? ""), website: String(f.get("website") ?? "") });
    refresh();
    if (r.existed) return { error: "That employer is already in your list." };
  } catch (e) {
    return { error: msg(e) };
  }
  redirect("/companies");
}

export async function addDiscoveredAction(e: DiscoveredEmployer): Promise<{ id?: string; error?: string; existed?: boolean }> {
  try {
    const r = addCompany({ name: e.label, website: e.website, wikidataId: e.qid });
    refresh();
    return r;
  } catch (err) {
    return { error: msg(err) };
  }
}

export async function discoverAction(industry: string, countries: string[]): Promise<{ results?: DiscoveredEmployer[]; error?: string }> {
  try {
    return { results: await discoverEmployers({ industry, countries, limit: 60 }) };
  } catch (e) {
    logError("company.discover", e, { industry });
    return { error: msg(e) };
  }
}

export async function searchWikidataAction(name: string): Promise<{ candidates?: WikidataCandidate[]; error?: string }> {
  try {
    return { candidates: await searchWikidataByName(name) };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function updateCompanyAction(_p: S, f: FormData): Promise<S> {
  const id = f.get("id");
  if (!isId(id)) return { error: "Invalid company" };
  try {
    updateCompanyBasics(id, {
      website: String(f.get("website") ?? ""), careersUrl: String(f.get("careersUrl") ?? ""), jobSearchUrl: String(f.get("jobSearchUrl") ?? ""),
      linkedinUrl: String(f.get("linkedinUrl") ?? ""), notes: String(f.get("notes") ?? ""),
    });
    refresh(id);
    return { ok: true, message: "Saved." };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function deleteCompanyAction(f: FormData) {
  const id = f.get("id");
  if (!isId(id)) return;
  deleteCompany(id);
  refresh();
  redirect("/companies");
}

export async function addContactAction(_p: S, f: FormData): Promise<S> {
  const companyId = f.get("companyId");
  if (!isId(companyId)) return { error: "Invalid company" };
  try {
    const g = (k: string) => String(f.get(k) ?? "");
    addContact({ companyId, name: g("name"), position: g("position"), email: g("email"), linkedinUrl: g("linkedinUrl"), sourceUrl: g("sourceUrl"), notes: g("notes") });
    refresh(companyId);
    return { ok: true, message: "Contact added." };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function contactCheckAction(_p: S, f: FormData): Promise<S> {
  const id = f.get("id");
  const kind = f.get("kind");
  if (!isId(id)) return { error: "Invalid contact" };
  try {
    if (kind === "domain") return { ok: true, message: await checkEmailDomain(id) };
    const r = await verifyOnPage(id);
    refresh();
    return { ok: true, message: r.note };
  } catch (e) {
    return { error: msg(e) };
  }
}

export async function deleteContactAction(f: FormData) {
  const id = f.get("id");
  if (!isId(id)) return;
  deleteContact(id);
  refresh();
}

export async function setPriorityAction(f: FormData) {
  const id = f.get("id");
  const p = Number(f.get("priority"));
  if (!isId(id) || ![0, 1, 2].includes(p)) return;
  setCompanyPriority(id, p);
  refresh(id);
}
