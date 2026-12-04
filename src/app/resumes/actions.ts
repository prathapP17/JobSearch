"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteResume, reextractResume, setPrimaryResume, updateResumeMeta } from "@/modules/resume/service";

const id = (f: FormData) => {
  const v = String(f.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/.test(v)) throw new Error("Invalid resume id");
  return v;
};

export async function setPrimaryAction(f: FormData) {
  setPrimaryResume(id(f));
  revalidatePath("/", "layout");
}

export async function deleteResumeAction(f: FormData) {
  deleteResume(id(f));
  revalidatePath("/", "layout");
  if (f.get("redirect")) redirect("/resumes");
}

export async function updateResumeMetaAction(f: FormData) {
  updateResumeMeta(id(f), String(f.get("label") ?? ""), String(f.get("kind") ?? "other"));
  revalidatePath("/resumes", "layout");
}

export async function reextractAction(f: FormData) {
  await reextractResume(id(f));
  revalidatePath("/resumes", "layout");
}
