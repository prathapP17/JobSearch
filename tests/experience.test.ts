import { describe, expect, it } from "vitest";
import { assessExperience, inferEmploymentType, parseDate } from "@/modules/job-intelligence/experience";
import { candidateFacts } from "@/modules/job-intelligence/candidate";
import { emptyProfile } from "@/modules/candidate/defaults";
import type { CandidateProfileData, ExperienceEntry } from "@/types/domain";

const now = new Date("2026-12-04T00:00:00Z");
const role = (p: Partial<ExperienceEntry>): ExperienceEntry => ({ id: Math.random().toString(36), source: "user_confirmed", title: "Analyst", company: "Co", location: "", startDate: "", endDate: "", isCurrent: false, responsibilities: [], achievements: [], ...p });
const edu = (degree: string, startDate: string, endDate: string) => ({ id: degree, source: "user_confirmed" as const, degree, institution: "", location: "", startDate, endDate, status: "completed" });

describe("experience assessment", () => {
  it("reproduces the owner's case: year-only roles overlapping full-time study are not professional experience", () => {
    const p: CandidateProfileData = { ...emptyProfile(),
      education: [edu("Bachelor of Engineering", "2020", "2024"), edu("Master of Business Administration", "2024", "2026")],
      experience: [
        role({ title: "Freelance Data Analyst", company: "Self-employed", startDate: "2025", endDate: "2026" }),
        role({ title: "Client Services Associate", startDate: "2023", endDate: "2025" }),
        role({ title: "Content Strategist", startDate: "2022", endDate: "2023" }),
      ] };
    const b = assessExperience(p, now);
    expect(b.professionalYears).toBe(0);
    expect(b.roles.every((r) => r.counted === "during_study")).toBe(true);
    expect(b.duringStudyYears).toBeGreaterThan(3);
    expect(b.confidence).toBe("low"); // year-only dates
    expect(b.summary).toMatch(/approximate/);
    // The old method would have reported about 4 years; the confirmed total still wins.
    const withConfirmed = assessExperience({ ...p, experienceYearsConfirmed: 0.5 }, now);
    expect(withConfirmed.usedYears).toBe(0.5);
    expect(withConfirmed.usedSource).toMatch(/confirmed/);
  });

  it("separates internships and part-time work and never double-counts overlaps", () => {
    const p: CandidateProfileData = { ...emptyProfile(), experience: [
      role({ title: "Business Analyst", startDate: "Jan 2024", endDate: "Dec 2024" }),
      role({ title: "Data Analyst", startDate: "Jun 2024", endDate: "Jun 2025" }), // overlaps → merged
      role({ title: "Strategy Intern", startDate: "Jun 2023", endDate: "Aug 2023" }),
      role({ title: "Part-time Tutor", startDate: "Jan 2022", endDate: "Dec 2022" }),
    ] };
    const b = assessExperience(p, now);
    expect(b.professionalYears).toBe(1.5);
    expect(b.internshipYears).toBe(0.3);
    expect(b.partTimeYears).toBe(1);
    expect(b.confidence).toBe("medium"); // types were inferred or assumed
  });

  it("lets your explicit type override the study-overlap rule", () => {
    const p: CandidateProfileData = { ...emptyProfile(), education: [edu("MBA", "2024", "2026")],
      experience: [role({ startDate: "Jan 2025", endDate: "Dec 2025", employmentType: "full_time" })] };
    const b = assessExperience(p, now);
    expect(b.roles[0]).toMatchObject({ counted: "professional", typeSource: "you" });
    expect(b.professionalYears).toBe(1);
    expect(b.confidence).toBe("high");
  });

  it("infers types only from explicit wording", () => {
    expect(inferEmploymentType("Summer Intern", "Acme")).toBe("internship");
    expect(inferEmploymentType("Analyst", "Self-employed")).toBe("freelance");
    expect(inferEmploymentType("Associate", "Acme")).toBeNull();
    expect(parseDate("2025")).toEqual({ m: 2025 * 12, precision: "year" });
  });

  it("feeds the confirmed figure (or the professional estimate) into matching", () => {
    const p: CandidateProfileData = { ...emptyProfile(), education: [edu("MBA", "2024", "2026")], experience: [role({ startDate: "2024", endDate: "2026" })] };
    expect(candidateFacts(p, null).years).toBe(0);
    expect(candidateFacts({ ...p, experienceYearsConfirmed: 1.5 }, null).years).toBe(1.5);
  });
});
