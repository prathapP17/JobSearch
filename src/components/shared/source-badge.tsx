import type { FieldSource } from "@/types/domain";
import { Badge, type Tone } from "./ui";

export function confidenceTone(c: number): Tone {
  return c >= 0.75 ? "success" : c >= 0.5 ? "warning" : "danger";
}

export function ConfidenceBadge({ value, label = "Confidence" }: { value: number; label?: string }) {
  const pct = Math.round(value * 100);
  const word = value >= 0.75 ? "High" : value >= 0.5 ? "Medium" : "Low";
  return <Badge tone={confidenceTone(value)} title={`${label}: ${pct}%`}>{word} · {pct}%</Badge>;
}

const MAP: Record<FieldSource, { tone: Tone; text: string; title: string }> = {
  resume: { tone: "info", text: "From resume", title: "Extracted automatically from your resume — please review" },
  user_confirmed: { tone: "success", text: "Confirmed by you", title: "Entered or reviewed by you" },
  user_stated: { tone: "warning", text: "Stated · unverified", title: "From your project brief; not yet matched to an uploaded resume" },
  unavailable: { tone: "neutral", text: "Not found", title: "Could not be extracted. Nothing has been assumed." },
};

export function SourceBadge({ source, confidence }: { source: FieldSource; confidence?: number }) {
  const m = MAP[source];
  const pct = source === "resume" && confidence !== undefined ? ` · ${Math.round(confidence * 100)}%` : "";
  const tone = source === "resume" && confidence !== undefined && confidence < 0.6 ? "warning" : m.tone;
  return <Badge tone={tone} title={m.title}>{m.text}{pct}</Badge>;
}
