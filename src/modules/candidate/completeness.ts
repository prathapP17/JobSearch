import type { CandidateProfileData } from "@/types/domain";

export function profileChecklist(p: CandidateProfileData, hasResume: boolean) {
  const items = [
    { label: "Resume uploaded", done: hasResume },
    { label: "Name", done: !!p.personal.name.value },
    { label: "Email", done: !!p.personal.email.value },
    { label: "Location", done: !!p.personal.location.value },
    { label: "Professional summary", done: !!p.personal.summary.value },
    { label: "Education", done: p.education.length > 0 },
    { label: "Work experience", done: p.experience.length > 0 },
    { label: "At least 5 skills", done: p.skills.length >= 5 },
    { label: "Languages", done: p.languages.length > 0 },
  ];
  const all = [...p.education, ...p.experience, ...p.skills, ...p.languages, ...p.certifications, ...p.projects, ...p.industries];
  const scalars = [...Object.values(p.personal), p.careerObjectives];
  const unverified = all.filter((x) => x.source === "user_stated").length + scalars.filter((s) => s.source === "user_stated").length;
  const lowConfidence = all.filter((x) => x.source === "resume" && (x.confidence ?? 1) < 0.6).length +
    scalars.filter((s) => s.source === "resume" && (s.confidence ?? 1) < 0.6).length;
  const score = Math.round((items.filter((i) => i.done).length / items.length) * 100);
  return { items, score, unverified, lowConfidence };
}
