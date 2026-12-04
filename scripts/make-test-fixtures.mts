/** Writes fictional test resumes (PDF, DOCX, TXT) to the folder given as the first argument. */
import fs from "node:fs";
import path from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { Document, Packer, Paragraph } from "docx";
import { SAMPLE_RESUME } from "../tests/fixtures/sample-resume.ts";

const out = path.resolve(process.argv[2] ?? "tmp-fixtures");
fs.mkdirSync(out, { recursive: true });
const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
const page = pdf.addPage([595, 842]);
let y = 810;
for (const l of SAMPLE_RESUME.replace(/•/g, "-").split("\n")) { page.drawText(l, { x: 40, y, size: 10, font }); y -= 14; }
fs.writeFileSync(path.join(out, "test-resume.pdf"), await pdf.save());
const doc = new Document({ sections: [{ children: SAMPLE_RESUME.split("\n").map((t) => new Paragraph(t)) }] });
fs.writeFileSync(path.join(out, "test-resume.docx"), await Packer.toBuffer(doc));
fs.writeFileSync(path.join(out, "test-resume.txt"), SAMPLE_RESUME);
fs.writeFileSync(path.join(out, "fake.pdf"), "this is not a pdf");
console.log(`Fixtures written to ${out}`);
