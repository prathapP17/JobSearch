import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { Document, Packer, Paragraph } from "docx";
import { detectFormat, extractText, ResumeFileError } from "@/modules/resume/extract-text";
import { parseResume } from "@/modules/resume/parse-resume";
import { SAMPLE_RESUME } from "./fixtures/sample-resume";

const ascii = SAMPLE_RESUME.replace(/•/g, "-");

async function makePdf(text: string): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([595, 842]);
  let y = 810;
  for (const line of text.split("\n")) {
    page.drawText(line, { x: 40, y, size: 10, font });
    y -= 14;
  }
  return Buffer.from(await pdf.save());
}

async function makeDocx(text: string): Promise<Buffer> {
  const doc = new Document({ sections: [{ children: text.split("\n").map((t) => new Paragraph(t)) }] });
  return Buffer.from(await Packer.toBuffer(doc));
}

describe("detectFormat", () => {
  it("accepts matching signatures", async () => {
    expect(detectFormat("cv.pdf", await makePdf("hi"))).toBe("pdf");
    expect(detectFormat("cv.docx", await makeDocx("hi"))).toBe("docx");
    expect(detectFormat("cv.txt", Buffer.from("hello"))).toBe("txt");
  });
  it("rejects disguised or unsupported files", () => {
    expect(() => detectFormat("cv.pdf", Buffer.from("not a pdf"))).toThrow(ResumeFileError);
    expect(() => detectFormat("cv.docx", Buffer.from("plain"))).toThrow(ResumeFileError);
    expect(() => detectFormat("cv.txt", Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d]))).toThrow(ResumeFileError);
    expect(() => detectFormat("cv.exe", Buffer.from("MZ"))).toThrow(ResumeFileError);
  });
});

describe("extractText", () => {
  it("reads PDF text", async () => {
    const text = await extractText("pdf", await makePdf(ascii));
    expect(text).toContain("RMIT University");
    expect(text).toContain("alex.morgan.test@example.com");
  });
  it("reads DOCX text", async () => {
    const text = await extractText("docx", await makeDocx(SAMPLE_RESUME));
    expect(text).toContain("Bright Ventures");
  });
});

describe("parseResume", () => {
  const r = parseResume(SAMPLE_RESUME, "txt");
  const p = r.profile;

  it("extracts identity and contact details", () => {
    expect(p.personal.name.value).toBe("Alex Morgan");
    expect(p.personal.email.value).toBe("alex.morgan.test@example.com");
    expect(p.personal.phone.value).toBe("+91 98765 43210");
    expect(p.personal.location.value).toBe("Chennai, India");
    expect(p.personal.linkedinUrl.value).toBe("https://linkedin.com/in/alex-morgan-test");
    expect(p.personal.summary.value).toMatch(/^MBA graduate/);
  });

  it("extracts education entries", () => {
    expect(p.education).toHaveLength(2);
    expect(p.education[0]).toMatchObject({ degree: "Master of Business Administration", institution: "RMIT University", location: "Melbourne, Australia", startDate: "2021", endDate: "2023" });
    expect(p.education[1]).toMatchObject({ institution: "Anna University", location: "Chennai, India", endDate: "2019" });
  });

  it("separates dated roles with responsibilities and achievements", () => {
    expect(p.experience).toHaveLength(2);
    const [a, b] = p.experience;
    expect(a).toMatchObject({ title: "Marketing and Client Relations Executive", company: "Acme Startups Pvt Ltd", startDate: "Jan 2024", endDate: "Present", isCurrent: true });
    expect(a.achievements).toEqual(["Increased qualified leads by 20% through targeted campaigns"]);
    expect(a.responsibilities).toHaveLength(2);
    expect(b).toMatchObject({ title: "Project Coordinator Intern", company: "Bright Ventures", startDate: "Jun 2022", endDate: "Dec 2022" });
    expect(b.responsibilities).toHaveLength(2);
  });

  it("extracts skills from the section and flags body mentions separately", () => {
    const names = p.skills.map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(["Business analysis", "Microsoft Excel", "Power BI"]));
    const scanned = p.skills.filter((s) => s.evidence);
    expect(scanned.every((s) => (s.confidence ?? 1) <= 0.5)).toBe(true);
    expect(p.skills.find((s) => s.name === "Power BI")?.category).toBe("software");
  });

  it("extracts languages with proficiency", () => {
    expect(p.languages.map((l) => [l.name, l.detail])).toEqual([["English", "Fluent"], ["Tamil", "Native"]]);
  });

  it("never invents data that is absent", () => {
    expect(p.certifications).toEqual([]);
    expect(p.projects).toEqual([]);
    expect(p.industries).toEqual([]);
    const blank = parseResume("Just some words without structure", "txt");
    expect(blank.profile.personal.name.source).toBe("unavailable");
    expect(blank.profile.personal.email.value).toBeNull();
    expect(blank.profile.experience).toEqual([]);
    expect(blank.overallConfidence).toBeLessThan(0.2);
    expect(blank.warnings.length).toBeGreaterThan(0);
  });

  it("reports reasonable confidence for a well-structured resume", () => {
    expect(r.overallConfidence).toBeGreaterThan(0.7);
  });
});
