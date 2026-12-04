# Architecture

A single-user Next.js application with a local SQLite database. There is no cloud service, account or paid API. The layers are separated so that a hosted deployment could be added later by swapping the storage layer and adding authentication, without rewriting the domain logic.

```
Browser (localhost:3100)
   │  pages (server components) · server actions · route handlers
   ▼
src/app ──────────────► src/modules (domain logic, server-only)
                          candidate · resume · preferences · settings
                          job-discovery · job-intelligence · company-intelligence
                          outreach · applications · insights
                               │                 │
                               ▼                 ▼
                     src/connectors        src/services
                     (one per source)      http (guarded fetch) · ai (Ollama, optional)
                                           currency (ECB) · wikidata · storage
                               │
                               ▼
                     src/database (Drizzle schema, migrations, seed) → data/career.db
```

## Key decisions

| Area | Decision | Why |
|---|---|---|
| Runtime | Next.js 16 App Router with Cache Components. Pages call `connection()` before reading SQLite, and each route has a `loading.tsx`. | Fresh data on every request, with no stale prerendering of personal data. |
| Database | SQLite (better-sqlite3) with Drizzle ORM. Migrations apply on start, a backup is taken before each new migration, and a running app picks up new migrations. | Local, zero-cost, transactional, and fast enough for tens of thousands of jobs. |
| Network | Every outbound request goes through `services/http`: a private-address guard (SSRF), redirects checked hop by hop, per-host spacing, timeouts, at most one retry, a size cap, and robots.txt checks for page fetches. | Data from feeds and pasted links must never reach your own computer or network. |
| Connectors | Each source implements `Connector.run()` and yields units (a board or feed). It is listed as integrated only when registered **and** in `IMPLEMENTED_CONNECTORS`; a test enforces this. | Honest integration status. |
| Scoring | Deterministic rules: requirement extraction (role family, entry or post-MBA wording, alternative skills), then candidate facts (experience by type of work, with your confirmed total winning), then weighted components with transferable-skill credit and class caps. Components without data are excluded, and eligibility is kept separate from the score. A 24-vacancy evaluation set guards quality, and `SCORING_VERSION` triggers one automatic re-score when the rules change. | Explainable, reproducible, measurable, and works without AI. |
| Employers | Verified employers are defined once in `src/database/employers-catalog.ts`, with evidence, and seeded once. A board is listed only if its public API returned postings under the employer's name; others are careers-page employers. Priority orders board searches, and an off switch removes an employer from searches and hidden opportunities. | Coverage without fabricated identifiers. |
| Defaults | Recommended search settings live in `RECOMMENDED_SEARCH` (`candidate/defaults.ts`). Other modules read only your saved preferences. | One place to change; nothing hardcoded elsewhere. |
| Messages | Template generation from facts gathered by `gatherFacts`, with every fact recorded. Optional Ollama rewording must pass `validateRefinement`. | No invented claims, ever. |
| Contacts | Only channels published on a public page, with source, status, date checked and verification history. | Spec §9: no guessed emails. |
| Charts | Server-rendered SVG and HTML following the dataviz method: one-hue sequential map, single-series bars, value labels, tooltips and table views. | Accessible, with no chart dependency. The map uses bundled Natural Earth outlines. |
| Privacy | Bound to 127.0.0.1. A Host check (blocks DNS rebinding), cross-site POSTs blocked, security headers, and Next.js telemetry off. Personal data stays in `data/` with owner-only permissions. | A local tool holding a resume. |

## Data model

The 22 tables are in `src/database/schema.ts`. The core flow:

```
SearchSession → JobSourceRecord (provenance, unit, removedAt)
                    → Job (canonical, deduplicated) → JobMatch (score, breakdown)
                                                    → Application → EmployerInteraction / Interview / OutreachDraft
Company ← Job · Contact (+ ContactVerification) · CompanyCareerPage (ATS boards)
```

## Testing

| Command | What it runs |
|---|---|
| `npm test` | 171 offline unit and integration tests, including the matching evaluation (fails below 95% class accuracy or 88% tier ordering). Each uses a temporary database, a mocked network and a stubbed DNS. |
| `npm run test:live` | Each connector, a Wikidata match, and every catalogue employer board, against the real endpoints. |
| `npm run test:perf` | Timings with 5,000 jobs (see below). |

Measured on 4 December 2026:

| Operation (5,000 jobs) | Time |
|---|---|
| Store all jobs | 2.7 s |
| Re-score all jobs | 1.2 s |
| List and filter a page | 2–34 ms |
| Analytics | 61 ms |
| Skills gap | about 230 ms |
