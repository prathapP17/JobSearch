# Career Intelligence

A private, locally hosted job search and career intelligence workspace. It runs on your own computer, stores everything locally, and works without any paid service or AI subscription.

> **Status:** Eight phases are complete. All 27 steps of the final acceptance test work without a paid subscription. Phase 8 added:
> - a more accurate experience calculation;
> - measured matching improvements (100% class accuracy on a 24-vacancy evaluation set);
> - 21 verified major employers, 6 of them searched through public job boards;
> - employer priorities and an on / off switch.
>
> | Document | Contents |
> |---|---|
> | [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | How to use it |
> | [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) | Acceptance walkthrough |
> | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How it is built |
> | [docs/PROGRESS.md](docs/PROGRESS.md) | Phase reports |

## Requirements

- Node.js 22 or newer (`node -v`)
- macOS, Linux or Windows
- Optional: [Ollama](https://ollama.com) for local AI assistance (free). The app works fully without it.

## Install and run

```bash
npm install
npm run dev
```

Open <http://localhost:3100>. The server listens on `127.0.0.1` only, so other devices on your network cannot reach it.

For a faster production build:

```bash
npm run build && npm start
```

## Your data

| What | Where |
|---|---|
| Database (profile, preferences, jobs, applications) | `data/career.db` (SQLite) |
| Uploaded resumes (stored unchanged, random file names) | `data/uploads/` |
| Backups | `data/backups/` |

`data/` is excluded from Git. To keep data elsewhere, set `CAREER_DATA_DIR=/path/to/folder`.

You can export, back up, restore and delete all data from **Settings**.

### What leaves this computer

Only when you press **Search Now** or import a job link:

| Connector | What is sent |
|---|---|
| Greenhouse, Lever, Ashby, SmartRecruiters | The employer board name (e.g. `capco`). SmartRecruiters boards with more than 500 postings also receive your search phrases. |
| Himalayas | Your search phrases (job titles and keywords) |
| Remote OK, We Work Remotely | Nothing beyond the request. The public feed is downloaded and filtered locally. |
| Import a job | One request to the link you entered, or to the employer's job API |
| Exchange rates | Downloads the public European Central Bank reference-rate file (at most weekly during a search, or from Settings). Nothing is sent. |
| Re-check listing | One request to the job's source (employer API or listing page) for that job |
| Research employer | Wikidata queries containing the employer's website address, and up to 6 pages of the employer's own website (home, careers, graduate / MBA and contact pages; only where robots.txt allows) |
| Discover employers | One Wikidata query with the industry and countries you chose |
| Check email domain | A DNS lookup of the email's domain (mail servers only — no email is sent) |

Every request is checked so it cannot reach your own computer or private network, even through a redirect. Your resume and profile are never sent anywhere. LinkedIn, Indeed, Glassdoor and similar sites are never fetched; they are offered as links you open yourself. Requests identify themselves as `CareerIntelligence/0.1`, are spaced per host, time out, and retry at most once. Next.js telemetry is disabled in the npm scripts.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the app at localhost:3100 |
| `npm test` | Run unit and service tests, including the matching evaluation (offline, uses a temporary database) |
| `npm run test:live` | Check every connector against the real public endpoints (needs internet) |
| `npm run test:perf` | Time the main operations with 5,000 synthetic jobs |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types and run TypeScript |
| `npm run db:generate` | Create a migration after editing `src/database/schema.ts` |

Migrations run automatically when the app starts.

## Optional: local AI with Ollama

1. Install Ollama from ollama.com and start it.
2. `ollama pull llama3.1:8b` (≈5 GB; 8 GB+ RAM recommended) or the smaller `llama3.2:3b`.
3. In **Settings → AI assistance**, choose *Local AI via Ollama* and select the model.

If Ollama is unavailable, the app automatically uses its built-in rules and templates.

## Project structure

```
src/
  app/            pages, server actions and API routes (Next.js App Router)
  components/     layout, shared UI and form components
  modules/        domain logic: candidate, resume, preferences, settings, job-discovery
  connectors/     one module per job source (ATS boards, public feeds)
  services/       ai (provider-independent), storage (files, backup/restore)
  database/       Drizzle schema, client, seed, source catalogue
  lib/ types/     helpers, country data, shared domain types
drizzle/          SQL migrations
tests/            Vitest tests and fixtures
docs/             specification and progress reports
```

Stack: Next.js 16, React 19, TypeScript, Tailwind CSS 4, SQLite (better-sqlite3) with Drizzle ORM, unpdf / mammoth / word-extractor for resume parsing, world-atlas + d3-geo + topojson-client for the map (Natural Earth outlines, bundled — no map service), Vitest.
