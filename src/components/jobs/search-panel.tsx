"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleAlert, CircleX, ExternalLink, Loader2, Search, Square, Clock } from "lucide-react";
import type { SourceRunResult } from "@/types/domain";
import { Badge, Button, Card, CardBody, CardHeader, Notice, Select } from "@/components/shared/ui";
import { cn } from "@/lib/cn";

export interface PanelSource {
  key: string;
  name: string;
  region: string;
  automated: boolean;
  detail?: string;
  template: string | null;
  url: string;
}

interface SessionState {
  id: string;
  status: string;
  running: boolean;
  resultsCount: number;
  newCount: number;
  duplicatesRemoved: number;
  filteredOut: number;
  sourceResults: SourceRunResult[];
  links: { sourceKey: string; name: string; url: string }[];
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const fill = (t: string, q: string, l: string) => t.replace(/\{q\}/g, encodeURIComponent(q)).replace(/\{l\}/g, encodeURIComponent(l)).replace(/\{qslug\}/g, slug(q));

export function SearchPanel({ sources, initialSelected, profileName, queries, location, latest, start, cancel }: {
  sources: PanelSource[];
  initialSelected: string[];
  profileName: string;
  queries: string[];
  location: string;
  latest: SessionState | null;
  start: (keys: string[]) => Promise<{ sessionId?: string; error?: string }>;
  cancel: (id: string) => Promise<void>;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [session, setSession] = useState<SessionState | null>(latest);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [showLinkSources, setShowLinkSources] = useState(false);
  const [showSources, setShowSources] = useState(initialSelected.length === 0);
  const [query, setQuery] = useState(queries[0] ?? "");
  const lastRefresh = useRef(0);

  const automated = sources.filter((s) => s.automated);
  const linkOnly = sources.filter((s) => !s.automated);
  const toggle = (k: string) => setSelected((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));

  const poll = useCallback(async (id: string) => {
    const res = await fetch(`/api/search/${id}`, { cache: "no-store" });
    if (!res.ok) return null;
    const s = (await res.json()) as SessionState;
    setSession(s);
    // Show partial results while the search runs (throttled), and final results when done.
    if (!s.running || Date.now() - lastRefresh.current > 6000) {
      lastRefresh.current = Date.now();
      router.refresh();
    }
    return s;
  }, [router]);

  useEffect(() => {
    if (!session?.running) return;
    const t = setInterval(() => { void poll(session.id); }, 1500);
    return () => clearInterval(t);
  }, [session?.id, session?.running, poll]);

  const run = () =>
    startTransition(async () => {
      setError(null);
      const r = await start(selected);
      if (r.error || !r.sessionId) return setError(r.error ?? "Could not start the search.");
      setSession({ id: r.sessionId, status: "running", running: true, resultsCount: 0, newCount: 0, duplicatesRemoved: 0, filteredOut: 0, sourceResults: [], links: [], error: null, startedAt: new Date().toISOString(), finishedAt: null });
      await poll(r.sessionId);
    });

  const linkRows = useMemo(() => linkOnly.filter((s) => selected.includes(s.key)), [linkOnly, selected]);
  const running = !!session?.running;

  return (
    <Card>
      <CardHeader
        title="Search Now"
        description={<>Uses your active search profile <Link className="underline" href="/preferences">{profileName}</Link>. Searches run only when you start them.</>}
        actions={running ? (
          <Button variant="danger" onClick={() => session && cancel(session.id).then(() => poll(session.id))}><Square size={14} />Cancel search</Button>
        ) : (
          <Button variant="primary" onClick={run} disabled={pending || !selected.length}>
            {pending ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}Search Now
          </Button>
        )}
      />
      <CardBody className="space-y-5">
        {error && <Notice tone="danger">{error}</Notice>}
        {queries.length === 0 && <Notice tone="warning">Your search profile has no categories, titles or keywords. <Link className="underline" href="/preferences">Add some</Link> before searching.</Notice>}

        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-muted">
            Sources: <span className="font-medium text-text">{automated.filter((s) => selected.includes(s.key)).length} searched automatically</span>
            {" · "}<span className="font-medium text-text">{linkRows.length} external links</span>
          </span>
          <button className="text-accent hover:underline" onClick={() => setShowSources(!showSources)}>{showSources ? "Hide sources" : "Change sources"}</button>
        </div>

        {showSources && (
          <div className="space-y-4 rounded-md border border-border p-3">
            <div>
              <p className="mb-2 text-[13px] font-medium">Searched automatically <span className="font-normal text-muted">— public APIs and feeds this app can read</span></p>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {automated.map((s) => (
                  <label key={s.key} className={cn("flex items-start gap-2 rounded-md border px-2.5 py-2 text-sm", selected.includes(s.key) ? "border-accent/50 bg-accent-soft/40" : "border-border")}>
                    <input type="checkbox" className="mt-0.5" checked={selected.includes(s.key)} onChange={() => toggle(s.key)} disabled={running} />
                    <span><span className="font-medium">{s.name}</span>{s.detail && <span className="block text-xs text-muted">{s.detail}</span>}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <button className="text-[13px] font-medium hover:underline" onClick={() => setShowLinkSources(!showLinkSources)}>
                External search links ({linkRows.length} of {linkOnly.length} selected) {showLinkSources ? "▴" : "▾"}
              </button>
              <p className="text-xs text-muted">Sites like LinkedIn, Indeed and Naukri cannot be searched automatically. Selected ones get a prefilled link you open yourself — they are never counted as searched.</p>
              {showLinkSources && (
                <div className="mt-2 grid max-h-64 gap-1 overflow-y-auto rounded-md border border-border p-2 sm:grid-cols-2 lg:grid-cols-3">
                  {linkOnly.map((s) => (
                    <label key={s.key} className="flex items-center gap-2 text-[13px]">
                      <input type="checkbox" checked={selected.includes(s.key)} onChange={() => toggle(s.key)} disabled={running} />
                      <span className="truncate">{s.name}</span><span className="ml-auto shrink-0 text-xs text-muted">{s.region}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {session && <Progress session={session} />}

        {linkRows.length > 0 && (
          <div className="rounded-md border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-medium">Open these searches yourself</p>
              {queries.length > 1 && (
                <Select className="h-8 w-64 text-[13px]" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search phrase for links">
                  {queries.map((q) => <option key={q}>{q}</option>)}
                </Select>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {linkRows.map((s) => {
                const href = s.template && query ? fill(s.template, query, location) : s.url;
                return (
                  <a key={s.key} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md border border-border-strong px-2 py-1 text-[13px] hover:bg-surface-2"
                    title={s.template ? "Prefilled search — link format not yet verified" : "Opens the site's homepage — search there manually"}>
                    {s.name}<ExternalLink size={11} className="text-muted" />{!s.template && <span className="text-[11px] text-muted">home</span>}
                  </a>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted">Found something? Use <Link href="/jobs/import" className="underline">Import a job</Link> to add it here.</p>
          </div>
        )}
      </CardBody>
    </Card>
  );
}

const STATUS_ICON: Record<string, React.ReactNode> = {
  pending: <Clock size={14} className="text-muted" />,
  running: <Loader2 size={14} className="animate-spin text-accent" />,
  success: <CheckCircle2 size={14} className="text-success" />,
  partial: <CircleAlert size={14} className="text-warning" />,
  failed: <CircleX size={14} className="text-danger" />,
  cancelled: <CircleX size={14} className="text-muted" />,
};

function Progress({ session }: { session: SessionState }) {
  const [open, setOpen] = useState(false);
  const auto = session.sourceResults.filter((r) => r.mode === "automated");
  const linkCount = session.sourceResults.filter((r) => r.mode === "link_out").length;
  const tone = session.running ? "info" : session.status === "completed" ? "success" : session.status === "cancelled" ? "neutral" : "warning";
  const label = session.running ? "Searching…" : { completed: "Completed", partial: "Completed with some errors", failed: "Failed", cancelled: "Cancelled" }[session.status] ?? session.status;
  return (
    <div className="rounded-md border border-border">
      <div className={cn("flex flex-wrap items-center gap-2 px-3 py-2 text-sm", (session.running || open) && "border-b border-border")}>
        <Badge tone={tone}>{label}</Badge>
        <span className="tabular text-muted">{session.resultsCount} matching jobs · {session.newCount} new · {session.duplicatesRemoved} duplicates grouped · {session.filteredOut} filtered out</span>
        <span className="ml-auto flex gap-3">
          {!session.running && <button className="text-xs text-accent hover:underline" onClick={() => setOpen(!open)}>{open ? "Hide sources" : "Per-source results"}</button>}
          <Link href={`/jobs/sessions/${session.id}`} className="text-xs text-accent hover:underline">Session report</Link>
        </span>
      </div>
      {session.error && <p className="px-3 py-2 text-sm text-danger">{session.error}</p>}
      {(session.running || open) && <ul className="divide-y divide-border text-[13px]">
        {auto.map((r) => (
          <li key={r.sourceKey} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
            {STATUS_ICON[r.status] ?? null}
            <span className="font-medium">{r.name}</span>
            {r.units && r.units.total > 0 && r.status === "running" && <span className="tabular text-muted">{r.units.done}/{r.units.total}</span>}
            <span className="tabular ml-auto text-muted">{r.fetchedCount ?? 0} fetched → {r.resultsCount} kept</span>
            {!!r.errors?.length && <span className="w-full pl-6 text-xs text-warning">{r.errors.length} error{r.errors.length > 1 ? "s" : ""}: {r.errors.slice(0, 2).join("; ")}{r.errors.length > 2 ? "…" : ""}</span>}
          </li>
        ))}
        {linkCount > 0 && <li className="px-3 py-1.5 text-muted">{linkCount} external site{linkCount > 1 ? "s" : ""}: link provided only — not searched</li>}
      </ul>}
    </div>
  );
}
