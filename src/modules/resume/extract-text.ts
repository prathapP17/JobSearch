/**
 * Plain-text extraction from resume files using local open-source libraries only.
 * Nothing is sent off this computer.
 *   PDF  → unpdf (Mozilla pdf.js)
 *   DOCX → mammoth
 *   DOC  → word-extractor (legacy binary Word)
 *   TXT  → UTF-8 decode
 */

export type ResumeFormat = "pdf" | "docx" | "doc" | "txt";

export const MAX_RESUME_BYTES = 10 * 1024 * 1024;

export class ResumeFileError extends Error {}

/** Detect format from magic bytes first, falling back to extension. Rejects mismatches. */
export function detectFormat(filename: string, buf: Buffer): ResumeFormat {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  const head = buf.subarray(0, 8);
  const isPdf = head.subarray(0, 5).toString("latin1") === "%PDF-";
  const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
  const isOle = head.equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));

  if (ext === "pdf") {
    if (!isPdf) throw new ResumeFileError("File has a .pdf extension but is not a valid PDF.");
    return "pdf";
  }
  if (ext === "docx") {
    if (!isZip) throw new ResumeFileError("File has a .docx extension but is not a valid Word document.");
    return "docx";
  }
  if (ext === "doc") {
    if (isOle) return "doc";
    if (isZip) return "docx"; // mis-named .docx
    throw new ResumeFileError("File has a .doc extension but is not a valid Word document.");
  }
  if (ext === "txt") {
    if (isPdf || isZip || isOle || buf.subarray(0, 4096).includes(0)) {
      throw new ResumeFileError("File has a .txt extension but contains binary data.");
    }
    return "txt";
  }
  throw new ResumeFileError("Unsupported file type. Upload a PDF, DOCX, DOC or TXT file.");
}

export async function extractText(format: ResumeFormat, buf: Buffer): Promise<string> {
  let text: string;
  switch (format) {
    case "pdf": {
      const { getDocumentProxy, extractText: pdfText } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buf));
      const result = await pdfText(pdf, { mergePages: false });
      text = (result.text as string[]).join("\n\n");
      break;
    }
    case "docx": {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer: buf });
      text = result.value;
      break;
    }
    case "doc": {
      const { default: WordExtractor } = await import("word-extractor");
      const extractor = new WordExtractor();
      const doc = await extractor.extract(buf);
      text = doc.getBody();
      break;
    }
    case "txt":
      text = buf.toString("utf8");
      break;
  }
  return normaliseText(text);
}

export function normaliseText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/ /g, " ")
    .replace(/[​-‍﻿]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
