"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Mail, Send, Sparkles, Wand2 } from "lucide-react";
import type { Channel, Fact, MessageOutput, Tone } from "@/modules/outreach/generate";
import type { ComposeInput } from "@/modules/outreach/service";
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, Notice, Select, Textarea } from "@/components/shared/ui";
import { cn } from "@/lib/cn";

type ComposeResult = (MessageOutput & { notes: string[] }) | { error: string };

export interface ComposerProps {
  draftId: string | null;
  initial: { channel: Channel; purpose: string; tone: Tone; contactId: string | null; mentionWorkAuthorisation: boolean; subject: string | null; body: string; factsUsed: Fact[]; status: string; generator: string };
  companyId: string;
  companyName: string;
  job: { id: string; title: string } | null;
  contacts: { id: string; label: string; email: string | null }[];
  purposes: Record<Channel, Record<string, string>>;
  tones: Record<Tone, string>;
  aiAvailable: boolean;
  actions: {
    compose: (i: ComposeInput) => Promise<ComposeResult>;
    save: (i: ComposeInput & { id?: string | null; subject: string | null; body: string; generator: string; factsUsed: Fact[] }) => Promise<{ id?: string; error?: string }>;
    copied: (id: string) => Promise<void>;
    sent: (id: string) => Promise<{ ok?: boolean; error?: string }>;
    refine: (body: string, tone: string) => Promise<{ ok: true; body: string; generator?: string } | { ok: false; reason: string }>;
  };
}

const CHANNEL_LABEL: Record<Channel, string> = { email: "Email", linkedin: "LinkedIn message", cover_letter: "Cover letter" };

export function Composer(p: ComposerProps) {
  const router = useRouter();
  const [channel, setChannel] = useState<Channel>(p.initial.channel);
  const [purpose, setPurpose] = useState(p.initial.purpose);
  const [tone, setTone] = useState<Tone>(p.initial.tone);
  const [contactId, setContactId] = useState(p.initial.contactId ?? "");
  const [mentionAuth, setMentionAuth] = useState(p.initial.mentionWorkAuthorisation);
  const [subject, setSubject] = useState(p.initial.subject ?? "");
  const [body, setBody] = useState(p.initial.body);
  const [facts, setFacts] = useState<Fact[]>(p.initial.factsUsed);
  const [limit, setLimit] = useState<number | null>(channel === "linkedin" && purpose === "connection_request" ? 300 : null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const [generator, setGenerator] = useState(p.initial.generator);
  const [status, setStatus] = useState(p.initial.status);
  const [draftId, setDraftId] = useState(p.draftId);
  const [message, setMessage] = useState<{ tone: "success" | "danger" | "info"; text: string } | null>(null);
  const [aiProposal, setAiProposal] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const input = (): ComposeInput => ({ companyId: p.companyId, jobId: p.job?.id ?? null, contactId: contactId || null, channel, purpose, tone, mentionWorkAuthorisation: mentionAuth });
  const placeholders = [...new Set(body.match(/\[[^\]]{3,160}\]/g) ?? [])];
  const contact = p.contacts.find((c) => c.id === contactId);

  const generate = () => start(async () => {
    setMessage(null);
    setAiProposal(null);
    const r = await p.actions.compose(input());
    if ("error" in r) return setMessage({ tone: "danger", text: r.error });
    setSubject(r.subject ?? "");
    setBody(r.body);
    setFacts(r.factsUsed);
    setLimit(r.limit);
    setWarnings(r.warnings);
    setNotes(r.notes);
    setGenerator("template");
  });

  const save = async (): Promise<string | null> => {
    const r = await p.actions.save({ ...input(), id: draftId, subject: channel === "email" ? subject : null, body, generator, factsUsed: facts });
    if (r.error || !r.id) { setMessage({ tone: "danger", text: r.error ?? "Could not save." }); return null; }
    if (!draftId) { setDraftId(r.id); router.replace(`/outreach/${r.id}`); }
    return r.id;
  };

  const copy = () => start(async () => {
    const text = channel === "email" && subject ? `Subject: ${subject}\n\n${body}` : body;
    await navigator.clipboard.writeText(text);
    const id = await save();
    if (id) { await p.actions.copied(id); setStatus((s) => (s === "draft" ? "copied" : s)); }
    setMessage({ tone: "success", text: placeholders.length ? `Copied — remember to fill in ${placeholders.length} placeholder${placeholders.length > 1 ? "s" : ""}.` : "Copied to clipboard. Paste it into your email or LinkedIn and send it yourself." });
  });

  const markSent = () => start(async () => {
    const id = await save();
    if (!id) return;
    const r = await p.actions.sent(id);
    if (r.error) return setMessage({ tone: "danger", text: r.error });
    setStatus("sent_manually");
    setMessage({ tone: "success", text: "Recorded as sent by you, in this employer's history." });
    router.refresh();
  });

  const refine = () => start(async () => {
    setAiProposal(null);
    const r = await p.actions.refine(body, tone);
    if (!r.ok) return setMessage({ tone: "info", text: `Local AI suggestion not used: ${r.reason}` });
    setAiProposal(r.body);
    setGenerator(r.generator ?? "ollama");
  });

  const mailto = channel === "email" && contact?.email
    ? `mailto:${encodeURIComponent(contact.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : null;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <CardHeader title="Message" description={`To ${contact?.label ?? `${p.companyName} (no contact selected)`}${p.job ? ` · about ${p.job.title}` : ""}`}
            actions={<Badge tone={status === "sent_manually" ? "success" : status === "copied" ? "info" : "neutral"}>{status === "sent_manually" ? "Sent by you" : status === "copied" ? "Copied" : draftId ? "Saved draft" : "Unsaved"}</Badge>} />
          <CardBody className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Type">
                <Select value={channel} onChange={(e) => { const c = e.target.value as Channel; setChannel(c); setPurpose(Object.keys(p.purposes[c])[0]); }}>
                  {(Object.keys(CHANNEL_LABEL) as Channel[]).map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
                </Select>
              </Field>
              <Field label="Purpose">
                <Select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
                  {Object.entries(p.purposes[channel]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
              <Field label="Tone">
                <Select value={tone} onChange={(e) => setTone(e.target.value as Tone)}>{Object.entries(p.tones).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select>
              </Field>
              <Field label="Recipient">
                <Select value={contactId} onChange={(e) => setContactId(e.target.value)}>
                  <option value="">{p.companyName} (general)</option>
                  {p.contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </Select>
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={mentionAuth} onChange={(e) => setMentionAuth(e.target.checked)} />
              State honestly that I would need visa sponsorship (when the role requires it)
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={generate} disabled={pending}><Wand2 size={14} />{body ? "Regenerate" : "Generate draft"}</Button>
              {p.aiAvailable && body && <Button onClick={refine} disabled={pending}><Sparkles size={14} />Refine wording with local AI</Button>}
            </div>

            {channel === "email" && (
              <Field label="Subject" htmlFor="o-subj"><Input id="o-subj" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
            )}
            <Field label={<span className="flex items-center justify-between gap-2">Message<span className={cn("tabular text-xs font-normal", limit && body.length > limit ? "text-danger" : "text-muted")}>{body.length}{limit ? ` / ${limit}` : ""} characters</span></span>} htmlFor="o-body">
              <Textarea id="o-body" rows={channel === "cover_letter" ? 22 : 14} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Choose the options above and press Generate draft." className="font-[inherit]" />
            </Field>
            {limit && body.length > limit && <Notice tone="danger">LinkedIn connection notes are limited to {limit} characters — shorten it before sending.</Notice>}

            {aiProposal && (
              <div className="rounded-md border border-accent/40 p-3">
                <p className="mb-1 text-[13px] font-medium">Local AI suggestion (checked: adds no new facts, numbers, names or links)</p>
                <pre className="whitespace-pre-wrap font-sans text-sm">{aiProposal}</pre>
                <div className="mt-2 flex gap-2"><Button size="sm" variant="primary" onClick={() => { setBody(aiProposal); setAiProposal(null); }}>Use this wording</Button><Button size="sm" onClick={() => setAiProposal(null)}>Keep mine</Button></div>
              </div>
            )}

            {message && <Notice tone={message.tone}>{message.text}</Notice>}
            <div className="flex flex-wrap gap-2 border-t border-border pt-3">
              <Button onClick={() => start(async () => { if (await save()) setMessage({ tone: "success", text: "Draft saved." }); })} disabled={pending || !body}><Check size={14} />Save draft</Button>
              <Button onClick={copy} disabled={pending || !body}><Copy size={14} />Copy to clipboard</Button>
              {mailto && <a href={mailto} onClick={() => { void save(); }} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3.5 text-sm font-medium hover:bg-surface-2"><Mail size={14} />Open in my email app</a>}
              <Button onClick={markSent} disabled={pending || !body || status === "sent_manually"} title="Record that you sent this yourself"><Send size={14} />I sent this myself</Button>
            </div>
            <p className="text-xs text-muted">This app never sends anything. “Open in my email app” only prepares a draft in your own email program — you review and press send there.</p>
          </CardBody>
        </Card>
      </div>

      <div className="space-y-6">
        {(placeholders.length > 0 || warnings.length > 0 || notes.length > 0) && (
          <Card>
            <CardHeader title="Before you send" />
            <CardBody className="space-y-2 text-[13px]">
              {placeholders.length > 0 && <div><p className="font-medium">Fill in {placeholders.length} placeholder{placeholders.length > 1 ? "s" : ""}:</p><ul className="mt-1 list-disc space-y-0.5 pl-5">{placeholders.map((x) => <li key={x}>{x}</li>)}</ul></div>}
              {[...warnings, ...notes].map((w) => <Notice key={w} tone="warning">{w}</Notice>)}
            </CardBody>
          </Card>
        )}
        <Card>
          <CardHeader title="Facts used" description="Every factual statement comes from one of these. Nothing else is claimed." />
          <CardBody>
            {facts.length ? (
              <ul className="space-y-2 text-[13px]">
                {facts.map((f, i) => (
                  <li key={i}><p className="text-xs text-muted">{f.label} · {f.source.startsWith("http") ? <a className="hover:underline" href={f.source} target="_blank" rel="noopener noreferrer">source</a> : f.source}</p><p>{f.value}</p></li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Generate a draft to see the facts it uses.</p>}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
