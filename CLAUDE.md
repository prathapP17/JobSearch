@AGENTS.md

# Project: Career Intelligence (local job search platform)

Read `docs/SPEC.md` (requirements) and `docs/PROGRESS.md` (phase status) before changing anything. The owner builds this in phases. At the end of each phase, update `docs/PROGRESS.md` using the 7-part report format in SPEC §25.

## Non-negotiable rules

- Never fabricate jobs, companies, salaries, recruiters, emails or application links. Never pattern-guess an email address.
- Never mark a source as integrated (`connectorKey` / `fully_integrated`) until its connector is implemented and tested. Link-outs are not integrations.
- Never bypass logins, CAPTCHAs, paywalls or anti-bot controls. Do not scrape LinkedIn.
- No paid APIs as hard dependencies. Free-key APIs must be optional.
- No scheduled or background searches. No automatic sending or submitting of anything.
- Personal data stays in `data/` (git-ignored). Never send resume or profile content to external services. The AI adapter only allows loopback Ollama.
- Keep provenance on every profile field (`FieldSource`) and on every job and contact.

## Conventions

- Next.js 16 with Cache Components: server pages that read SQLite call `await connection()` first, and each such route has its own `loading.tsx` (sibling navigations need it).
- Domain logic lives in `src/modules/*/service.ts` (server-only). Pages call services, and mutations go through server actions (`actions.ts`) or route handlers for file uploads.
- After editing `src/database/schema.ts`, run `npm run db:generate`. Migrations apply at startup.
- Connectors live in `src/connectors` and must be registered in `src/connectors/index.ts` **and** listed in `IMPLEMENTED_CONNECTORS` (`src/database/sources-catalog.ts`). A test enforces that the two match. Add a case to `tests/live/connectors.live.ts` and run `npm run test:live` before listing one.
- Match scoring (`src/modules/job-intelligence/scoring.ts`) is deterministic. Unassessable components are excluded, never guessed. Eligibility and sponsorship never enter the professional score. Any scoring change needs a test in `tests/intelligence.test.ts`.
- Contacts: never generate or pattern-guess email addresses. Record only channels published on a public page, with `sourceUrl`, `verificationStatus`, `dateChecked` and a `contact_verification` row. Named-person emails are accepted only from careers/contact pages next to recruitment wording (product demos use fictional names). Personal webmail is refused.
- Wikidata: match companies by official website (`findByWebsite`), never by name alone; ambiguous matches go to the user. Keep queries light (Wikidata enforces a per-client query-time budget) and use one query per user action.
- Outreach (`src/modules/outreach`): messages are built only from facts in `gatherFacts`, each recorded in `factsUsed`. Unknowns become `[bracketed placeholders]`. Never add claims, numbers or achievements. Any AI rewording must pass `validateRefinement`. Nothing is ever sent by the app.
- Analytics and insights show only figures computed from stored data, always with sample size and period. Career-path stages are labelled general guidance. Free resources in `src/modules/insights/resources.ts` must be checked live before adding. Charts follow the dataviz skill: one-hue sequential map, single-series bars, value labels, tooltip and a table view.
- Never use an indexing or "updated" date as `postedAt`. Record the source field in `postedAtField`.
- Run `npm test`, `npm run lint` and `npm run typecheck` before claiming work is done. Verify UI changes in the running app (port 3100, `.claude/launch.json`).
