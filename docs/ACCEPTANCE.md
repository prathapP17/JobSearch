# Final acceptance walkthrough (spec §24)

Status on 4 December 2026. Each step lists where it lives in the app and how it was verified. "Browser" means exercised in the running app; "tests" means covered by automated tests (`npm test`, 151 passing; `npm run test:live`, 8 passing). No step requires a paid subscription.

| # | Step | Where | Verified |
|---|---|---|---|
| 1 | Open the application locally | `npm run dev` → http://localhost:3100 (binds to 127.0.0.1 only) | Browser; a foreign Host header returns 403 (Phase 1) |
| 2 | Upload a resume | Resume Library | Browser and API, with PDF and DOCX; a disguised file is rejected (Phase 1); tests |
| 3 | Review the extracted profile | Resume Library → review | Browser: per-field source and confidence (Phase 1) |
| 4 | Correct candidate information | My Profile / review screen | Browser: an edited field becomes "Confirmed by you" (Phase 1) |
| 5 | Select job categories | Job Preferences → search profile | Browser: saved and persisted after reload (Phase 1) |
| 6 | Select countries | Job Preferences (worldwide, regions, preferred, excluded) | Browser (Phase 1) |
| 7 | Configure compensation preferences | Job Preferences → Career preferences | Tests (validation, saving, use in scoring) |
| 8 | Set India as current work-authorisation country | Seeded by default; Job Preferences | Tests (seed, eligibility) |
| 9 | Configure sponsorship preferences | Job Preferences → Work authorisation | Tests: all 10 eligibility statuses, expired authorisations ignored |
| 10 | Select job websites | Find Jobs → Change sources | Browser (Phase 2) |
| 11 | Start a manual worldwide search | Find Jobs → Search Now | Browser, live: 9,072 listings from 7 sources → 201 kept in 28 s (Phase 2) |
| 12 | View genuine vacancies from connected sources | Find Jobs | Browser; every job keeps its source records |
| 13 | Identify employers with no matching vacancy | Hidden Opportunities (types B–D) | Browser (Phase 4); tests |
| 14 | Filter and shortlist opportunities | Find Jobs filters, Shortlist button | Browser (Phases 2–3) |
| 15 | Review AI match scores | Job cards and job page | Browser, on real data (Phase 3); tests |
| 16 | Understand why a job matches or not | Job page → Match analysis | Browser (Phase 3) |
| 17 | Open verified job details | Job page; "Re-check listing now" | Browser: re-check confirmed via the SmartRecruiters API (Phase 3) |
| 18 | Visit the official company website | Job page / employer page → Website | Browser (Phase 4) |
| 19 | Visit the actual application page | "Apply" / "Apply on the original site" | Browser (Phase 2) |
| 20 | Identify legitimate recruitment contacts | Employer page → Research; Contacts | Browser: Watershed contact@ verified on its own site (Phase 4); tests |
| 21 | Generate tailored emails and LinkedIn messages | Write a message / Generate outreach | Browser, with your real profile (Phase 5); tests |
| 22 | Review the messages | Composer, with the "Facts used" and "Before you send" panels | Browser (Phase 5) |
| 23 | Copy them for manual use | Composer → Copy to clipboard; copy buttons on answers | Implemented and visible. The clipboard write needs a real user click, so automated browser testing could not perform it. |
| 24 | Track applications | Track application → Application Tracker | Browser (Phase 5); tests |
| 25 | Record employer interactions | Application timeline; "I sent this myself" | Browser and tests (Phase 5) |
| 26 | Analyse job search performance | Career Insights; Overview map | Browser, with your data (Phase 6); tests |
| 27 | Export data | Settings → JSON export and backup; Jobs, Skills-gap and Applications CSVs | Browser and HTTP (Phases 1, 5, 6); tests |

## Known limitations (all external or deliberate)

- LinkedIn, Indeed, Glassdoor, Naukri and most national job boards permit no automated access. They are available as external links and manual import only.
- Large consulting firms (McKinsey, BCG, Bain, Deloitte, EY, Accenture) publish no public job-system API. Use their careers pages with Import a job.
- Some employer sites (Capco, for example) block automated reading. Company facts then come from Wikidata, and contacts from links you open yourself.
- Ollama-based rewording is implemented and tested with a simulated model only (Ollama is not installed here).
- Weekly trend charts appear once your data spans at least two weeks.
