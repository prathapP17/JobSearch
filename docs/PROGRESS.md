# Progress report

## Phase 8: Job search accuracy, employer coverage and matching (complete, 4 December 2026)

Status labels: **Tested** = implemented and tested · **Not live-tested** = implemented but not tested against the real service · **Link-out** = link-out only · **Not implemented** · **Blocked externally**.

### 1. What was implemented

**Candidate profile accuracy**

| Item | Status |
|---|---|
| Experience broken down by type of work (full-time, freelance, part-time, internship, volunteer), set by you or inferred from the title and labelled as inferred | Tested |
| Roles that mostly overlap full-time study are counted as "during study", not as professional experience, unless you mark them full-time | Tested |
| Overlapping roles merged, never double-counted; year-only dates lower the confidence | Tested |
| Your confirmed total always wins and is never changed automatically; a warning shows when the estimate differs | Tested (your confirmed value, 0 years, is untouched) |
| My Profile shows the estimate, its confidence, the figure used for matching and its source, and a per-role list | Tested (browser) |

On your real profile, the old calculation gave 4.1 years. The new one gives 0 professional years plus 4.1 years during study, with low confidence because the dates give only the year.

**Matching intelligence** (`src/modules/job-intelligence`)

| Item | Status |
|---|---|
| Role-family classification (consulting, transformation, strategy, business analysis, project, operations, sales / BD, marketing, HR, sustainability, finance, data analysis, engineering-technical, and unrelated families such as software, ML, healthcare, legal, design) | Tested |
| Unrelated professions are always Poor Match; post-MBA roles are capped at Stretch when you are short of the years they expect | Tested |
| A role can't be Excellent when you have fewer than its stated years | Tested |
| Entry-level and graduate wording sets entry seniority (when there are no people-management duties) | Tested |
| "X or Y" requirement lines count as one alternative group | Tested |
| Transferable skills (for example Power BI towards Tableau) earn 40% credit, are shown separately and never count as skills you have | Tested |
| Education relevance with no stated requirement: MBA for business roles; engineering degree for technical, business-facing roles (only when the listing says enough) | Tested |
| Multi-skill reading of fragmented resume skill strings ("Data & Analytics Microsoft Power BI") without changing your profile | Tested |
| Role type and transferable skills shown in Match analysis | Tested (browser) |
| "Explain in plain English": a deterministic summary of the breakdown | Tested (browser) |
| Optional rewording of that summary by local Ollama, rejected if it adds any number, name, link or email | Not live-tested (Ollama not installed; tested with a simulated model) |
| Stored matches recalculate automatically once when the scoring rules change | Tested (browser: 204 matches recalculated) |

**Measured improvement:** an evaluation set of 24 hand-assessed vacancies (`tests/fixtures/match-eval.ts`, four tiers from good to poor) runs in every `npm test`.

| | Before | After |
|---|---|---|
| Vacancies in an acceptable class | 83% | **100%** |
| Pairs ordered correctly by tier | 88% | **90%** |

The test fails if accuracy drops below 95% or ordering below 88%.

**Recommended defaults** (defined once in `src/modules/candidate/defaults.ts`)

| Item | Status |
|---|---|
| "Apply recommended defaults" on Job Preferences sets: worldwide; English listings; consulting / transformation first, plus strategy, business analysis, project, HR and sustainability; graduate to analyst levels; 30 days. It fills the form only; your titles, keywords, countries, cities and sources are kept, and nothing is saved until you press Save | Tested (browser) |
| Listing-language filter: listings in other languages are dropped only when the language is clear; unclear ones are always kept | Tested. On your 204 stored jobs: 195 English, 6 German, 2 Dutch, 1 unclear; all 8 non-English ones checked by hand |
| Jobs needing sponsorship stay discoverable; eligibility is shown, never used to drop a listing | Tested |

**Employer coverage** (`src/database/employers-catalog.ts`, checked 4 December 2026)

| Employer | How vacancies are found | Status |
|---|---|---|
| Roland Berger | SmartRecruiters public API (208 postings) | Tested (live) |
| PA Consulting | SmartRecruiters public API (189) | Tested (live) |
| Baringa | Greenhouse public API (100) | Tested (live) |
| Elixirr Consulting | Greenhouse public API (18) | Tested (live) |
| Thoughtworks | Ashby public API (38) | Tested (live) |
| Bosch Group | SmartRecruiters public API (5,110; already a starter board) | Tested (live) |
| McKinsey, BCG (Phenom), Bain, Deloitte, EY (Yello for campus), PwC, KPMG, Accenture (Workday), Kearney (Yello), Oliver Wyman (Marsh McLennan site), Capgemini, IBM, Hitachi, Siemens, Schneider Electric | Official careers and job-search pages, verified to load; open them and use Import a job | Link-out |
| Automatic search of Workday, Phenom, Yello or the firms' own sites | No published public job API | Blocked externally |

Rejected during checking:
- A Lever board named "oliverwyman" lists unrelated jobs (Account Executive and Software Engineer in San Francisco).
- Boards named "proxima" and "kepler" belong to other companies.

No board identifier was guessed into the catalogue. The live test `tests/live/connectors.live.ts` checks that every catalogue board still returns postings under the employer's own name.

**Employer management and recruitment intelligence**

| Item | Status |
|---|---|
| Explore Companies: priority (top / high / normal), on / off, "vacancies via" (searched automatically or careers page), job-search link, and filters for both | Tested (browser) |
| Higher-priority employers' boards are searched first; switched-off employers are left out of searches and hidden opportunities | Tested |
| Seed runs once, fills only empty fields, never overwrites your edits, and doesn't bring back employers you removed | Tested |
| Research follows graduate, student, campus and MBA pages, and recognises MBA programmes ("MBA internship", "post-MBA associate") | Tested (live: Roland Berger, MBA internship found) |
| LinkedIn search links: campus recruiters, graduate recruitment, consulting recruiters, heads of transformation and heads of strategy, plus the company people page when the LinkedIn page is known | Link-out (the app never reads LinkedIn) |
| Contacts grouped as Verified (employer's own site), Publicly listed, and Unavailable (what wasn't published) | Tested (browser) |
| Hidden opportunities ranked by your priority, then realistic entry (programmes, consulting), then international reach, with the reasons shown; engineering employers now count as relevant | Tested |

### 2. What is fully functional

Everything marked "Tested" above, plus all earlier features. Existing data was preserved: migration `0005` only adds columns, and a backup is taken first.

### 3. What remains incomplete

- **Ollama explanations and rewording:** not tested with a real model.
- **"Company recruiting" (type B):** uses the board's total open postings, not a count of related openings.
- **Resume parser:** still produces fragmented skill strings. Matching works around this, but the parser itself was not changed.
- **Recommended defaults:** not applied to your saved search profile. That is your choice: Job Preferences → Apply recommended defaults → Save.
- **Ordering:** 90% pairwise. The HR analyst vacancy still scores above some tier-1 roles in the evaluation set.

### 4. External limitations

- Workday, Phenom, Yello, SuccessFactors and the firms' own careers sites publish no public job API, so the big consulting firms remain careers-page employers.
- McKinsey's home page and PwC's careers page sometimes refuse automated checks.
- LinkedIn is link-out only.

### 5. Tests performed

| Command | Result |
|---|---|
| `npm test` | 171 passing, including the matching evaluation and unit tests for every new scoring rule |
| `npm run test:live` | 9 passing, including all six catalogue boards |
| `npm run lint`, `npm run typecheck`, `npm run build` | Clean |

Browser checks on your real data:
- Explore Companies: priority saved and restored.
- Hidden Opportunities ranking.
- Job page: role type, transferable skills and explanation.
- Job Preferences defaults panel.
- My Profile experience card.
- Roland Berger research.
- Duplicate check: two same-title Capco jobs are separate London and Edinburgh postings.

### 6. Setup requirements

None new. Migration `0005` and the employer seed apply automatically on start.

### 7. Next phase (suggested)

- Count related openings per board for type B.
- Improve the resume parser's skill splitting.
- Test Ollama with a real local model.
- Grow the evaluation set with real vacancies you judge yourself.

## Phase 7: Optimisation (complete, 4 December 2026)

### 1. What was implemented

- **Performance, measured with 5,000 synthetic jobs (`npm run test:perf`):**
  - **Sponsorship classifier rewritten** to find the key phrase before extracting context. It now takes 41 ms instead of 2.4 s per 5,000 jobs, with identical results. Storing 5,000 new jobs now takes 2.7 s instead of 7.6 s.
  - **Indexes added** (migration `0004_indexes`) on job application link, discovery date and contact email.
  - **Already fast:**

    | Operation (5,000 jobs) | Time |
    |---|---|
    | Job list and filters | 2–34 ms |
    | Analytics | 61 ms |
    | Re-scoring all jobs | 1.2 s |
    | Skills gap | about 230 ms |
- **Security review:**
  - **Server-side request forgery guard:** every outbound address is resolved and refused if it points to this computer or a private network (IPv4, IPv6 and mapped ranges). Redirects are followed manually, with each hop checked. Embedded credentials and non-web schemes are refused, and a refusal is never retried.
  - **Security headers:** framing denied, no-sniff, `no-referrer` (external sites learn nothing about the local app), a restrictive Permissions-Policy, and same-origin opener.
  - **Re-confirmed:**
    - binding to 127.0.0.1;
    - Host-header and cross-site POST blocking;
    - upload type and size validation;
    - path-traversal guards;
    - spreadsheet-formula escaping in every CSV;
    - no raw HTML rendering of listing content;
    - `npm audit`: 0 known vulnerabilities in production dependencies.
- **Reliability:**
  - **Local error log** (`data/logs/errors.log`, owner-only, rotated at 1 MB) for search, connector, research, re-check, import and upload failures. It is shown under Settings → Diagnostics, with record counts and database size.
  - **Automatic safety copy** of the database before any new migration is applied.
- **UI refinement:**
  - **Small countries on the map:** Singapore, Hong Kong, Bahrain, Malta and others now appear as markers at their real locations, with hover and click.
  - **Weekly discovery trend:** shown only once the data spans at least two weeks.
  - **No horizontal overflow at 375 px:** every page was checked at phone width, and the two that overflowed (Preferences and Settings) were fixed, along with the same grid protection on all two-column pages.
- **Documentation:**
  - [USER_GUIDE.md](USER_GUIDE.md): the end-to-end workflow.
  - [ARCHITECTURE.md](ARCHITECTURE.md): layers, decisions, data model, testing and performance.
  - [ACCEPTANCE.md](ACCEPTANCE.md): all 27 steps, with where each lives and how it was verified.
  - An updated README.

### 2. What is fully functional

All 27 acceptance steps (see ACCEPTANCE.md). Step 23's clipboard write is implemented, but needs a real user click and could not be automated.

### 3. What remains incomplete

- **No real-model test of Ollama rewording.** Ollama is not installed here; it is tested with a simulated model.
- **No trend chart yet:** it appears automatically once your data spans two weeks.
- **Connectors not built:** Workable, Recruitee, Personio, the German Federal Employment Agency, and the optional free-key APIs (Adzuna, Reed, USAJobs). These are possible future additions.

### 4. External limitations

These are unchanged from earlier phases:

- no permitted automated access to LinkedIn, Indeed and similar boards;
- no public job-system APIs at large consulting firms;
- some employer sites block automated reading;
- the Wikidata query budget.

### 5. Tests performed

- **`npm test`: 151 passing (9 test files).** The 22 new tests cover:
  - SSRF ranges;
  - DNS-based refusal;
  - checked redirects and no retry on refusal;
  - safe redirects;
  - import refusing internal hosts;
  - the error log;
  - the pre-migration backup;
  - small-country map markers.
- **`npm run test:live`: 8 passing**, with real DNS and redirects through the new guard.
- **`npm run test:perf`:** as above.
- **Lint, typecheck and production build:** all succeed.
- **Browser:**
  - every page at 375 px width;
  - Settings → Diagnostics;
  - the framing header confirmed (the app refuses to be framed, even by itself);
  - migration 0004 applied to your database while the app was running.

### 6. Installation and configuration

Nothing new: `npm install`, then `npm run dev`. Optional extras: Ollama for local AI wording, and free API keys for future optional connectors.

### 7. Next steps (optional)

The specified phases are complete. Possible additions:

- the remaining ATS connectors (Workable, Recruitee, Personio);
- optional free-key APIs (Adzuna, Reed, USAJobs);
- trend analytics once you have several weeks of searches;
- testing Ollama rewording with a real local model.

---

## Phase 6: Analytics and career intelligence (complete, 4 December 2026)

### 1. What was implemented

- **World map (Overview and Career Insights):** active jobs by country on a one-hue sequential scale, re-stepped for dark mode. Hover shows the country and count; click opens that country's jobs. A legend and a list view are included.
  - The map uses bundled Natural Earth outlines (world-atlas, d3-geo), so no map service is contacted.
  - Remote jobs with no country, and jobs with no stated country, are counted separately and never placed on the map.
- **Search analytics (Career Insights → Search analytics):**
  - **Filters:** country, role category, industry, minimum match score, disclosed salary, and eligibility.
  - **Charts:** jobs by country, role category and industry; match classes; match-score distribution; disclosed salary in INR (midpoint of the stated range, annualised, at ECB rates); employment eligibility; applications by stage; recruitment response rate (replies you recorded ÷ applications you contacted); and the most useful job sources (ranked by Excellent and Strong matches found, average score, and roles tracked).
  - **Honest figures:** every chart shows its sample size (n), the page shows the discovery period, and nothing is estimated.
- **Skills gap (§15.1):**
  - **Demand:** the skills requested across your relevant vacancies (those not rated a poor match), with share, and required vs preferred counts.
  - **Status for each skill:**
    - *Already demonstrated:* in your resume and shown in a role description.
    - *Needs stronger evidence:* stated only, or listed but not shown in any role.
    - *Missing.*
    - *Optional advantage:* mostly asked for as preferred.
  - **For every gap:** a practical portfolio project and free resources. Every link was checked live on 4 December 2026, with notes where certificates or exams are paid. Paid certifications are never presented as required.
- **Career paths (§15.2):** seven tracks (management consulting, business transformation, corporate strategy, business management, programme management, senior business analysis, international BD), shown with stages, typical experience and what to build.
  - **Labelled as guidance:** "General guidance, not a rule".
  - **Evidence from your data:** the number of matching vacancies in your list per stage, and the median experience they ask for (with n).
  - **"You are here":** an estimate from your confirmed experience.
- **Interview preparation (§15.3)** for any job ("Interview prep" on job and application pages):
  - **Questions:** role-specific ones from the listing's required skills and responsibilities; technical and business questions typical for the role type (consulting cases, BA, data, PM, sustainability, BD, transformation); and five behavioural questions.
  - **STAR outlines:** the Action is one of your real bullets (verbatim), and the Result is your own achievement or a placeholder ("include a number only if it is real"). Situation and Task stay as placeholders.
  - **Also included:** a company overview of verified facts with sources, questions to ask the interviewer, and a print button.
- **Exports:** Jobs CSV (score, class, data confidence, eligibility, sponsorship, verification, salary as disclosed, sources and links) and Skills-gap CSV. Both guard against spreadsheet formula injection.
- **Fix:** INR salaries now show even before exchange rates are downloaded, since they need no conversion.

### 2. What is fully functional

All 27 steps of the final acceptance test now work without a paid subscription:

- **Step 26** (analyse job search performance) is new in this phase.
- **Step 27** (export data) now covers the full JSON export, the database backup, and the applications, jobs and skills-gap CSVs.

### 3. What remains incomplete (Phase 7 candidates)

- **Small countries on the map:** Singapore, Hong Kong and similar are too small for the 1:110m outlines. They appear in the country list but are not visible on the map.
- **Career-path counts:** these use title matching, so unusual titles may be missed.
- **Fallback resources:** skills without curated guidance (e.g. Asana) fall back to general free platforms (Coursera audit, edX).
- **No trend-over-time charts yet:** all jobs so far were discovered on one day, so a time series would mislead. They should be added once there is data from several weeks.

### 4. External limitations

- **Unverifiable links:** PMI, the World Bank and OpenLearn block automated link checks, so they were left out of the resource list rather than recommended unverified.
- **Salary skew:** salary analytics cover only listings that disclose pay (29 of 204 at the time of testing), mostly from US employers, so the distribution is skewed towards high salaries. The chart states this.

### 5. Tests performed

- **`npm test`: 129 passing.** The 10 new tests cover:
  - role categories;
  - map bins and real country shapes (IN, AE, GB, US, AU, DE);
  - analytics counts, filters, sample sizes, salary bins, source usefulness and response rate from stored data;
  - skills-gap scope (poor matches excluded) and honest classification;
  - resources attached only to gaps, all over HTTPS;
  - career-path evidence (counts and median) and the "you are here" estimate;
  - parsing responsibilities from listings;
  - STAR outlines using real bullets and never a title;
  - interview question sets.
- **Lint, typecheck and production build:** all succeed.
- **In the app, with your data (204 jobs):**
  - the Overview map (24 countries coloured, India tooltip "26 jobs");
  - all analytics charts;
  - the skills gap (stakeholder management and project management flagged as needing evidence, Agile and SQL missing);
  - career paths ("you are here" at entry stage from your confirmed 0 years);
  - interview prep;
  - both CSV exports;
  - no console errors.
- **Fixes from that run:**
  - salary bins extended beyond ₹80 L, because most disclosed pay is international;
  - title-like lines in your profile are no longer used as STAR actions.

### 6. Installation and configuration

Run `npm install` to fetch the four new open-source map packages (ISC/MIT licences). No accounts or keys are needed.

### 7. Next phase

**Phase 7: Optimisation.**

- A UI refinement pass.
- Performance with thousands of jobs (indexes, pagination checks, caching analytics).
- A reliability and security review.
- Trend charts once multi-week data exists.
- Finer map detail for small countries.
- Full documentation and a final acceptance walkthrough.

---

## Phase 5: Outreach and applications (complete, 4 December 2026)

### 1. What was implemented

- **Message composer** (“Write a message” on jobs, employers and applications, plus “Generate outreach” on job cards):
  - **Emails (8 purposes):** apply for an advertised role, recruiter or talent-acquisition introduction, hiring manager, department head, executive, speculative approach, follow-up, and thank-you.
  - **LinkedIn (6 purposes):** connection request (kept under the 300-character limit, with a live counter), recruiter, hiring manager, informational interview, follow-up, and thank-you.
  - **Cover letters.**
  - **Tones:** the six tones from the spec.
- **Built only from verified facts:** your saved profile (degrees, most recent role, evidenced skills, achievements in your own words), the job (title, skills it asks for that you have) and the employer's sourced description.
  - **Facts used:** each fact appears beside the draft with its source.
  - **Placeholders:** anything unknown becomes a highlighted [placeholder]. Nothing is invented; a test checks that every number in a message comes from a recorded fact.
  - **Work authorisation:** stated honestly when a role needs sponsorship. You can untick it.
- **Never sent automatically:**
  - **Copy to clipboard.**
  - **"Open in my email app":** prepares a draft in your own email program; you review it and send it there.
  - **"I sent this myself":** records the message in the employer's history and moves the application to Contacted. It is refused while placeholders remain unfilled.
- **Optional local-AI rewording (Ollama):** a suggestion is shown only if it passes a check — no new numbers, emails, links or names, and no removed placeholders. Otherwise the template wording is kept.
- **Application support on each job page:**
  - **Resume suggestions:**
    - which of your resumes to use;
    - skill ordering in the listing's wording;
    - bullets to strengthen ("add a number only if you have a real one");
    - skills needing evidence;
    - honest handling of gaps ("add only if you genuinely have it").
  - **Suggested answers** to common questions: about you, why this company, why you fit, sponsorship (answered honestly), salary (from your preferences, or a placeholder) and start date. Each can be copied.
- **Application Tracker:**
  - **Board:** all 15 statuses with counts, search, manual entry for roles found elsewhere, and CSV export (with spreadsheet-formula protection).
  - **"Track application" on jobs:** each job can be tracked only once. Manual duplicates are refused (same employer and title, or same link).
  - **Application page:**
    - status bar;
    - timeline of every interaction and status change;
    - record emails, calls, meetings and notes (in either direction);
    - interviews with outcomes (adding one moves the status to Interview Scheduled);
    - messages and cover letters;
    - details: date applied (set automatically), follow-up date, contact person and method, salary expectation, offer details, outcome and notes.
- **Employer pages:** interaction history and drafts.
- **Contacts & Outreach:** a list of every draft and sent message.
- **Overview:** "Follow-ups due" (today, overdue, or within two days).
- **Database:** migration `0003_outreach`.

### 2. What is fully functional

Acceptance steps 21–25:

- generate tailored emails and LinkedIn messages;
- review them;
- copy them for manual use;
- track applications;
- record employer interactions.

Step 27 (export data) now also includes an applications CSV. Steps 1–25 and 27 work; step 26 (analyse search performance) is Phase 6.

### 3. What remains incomplete

- **Interview preparation and career analytics** are Phase 6 (§15).
- **Local-AI rewording** is implemented and tested with a simulated model, but not with a real one, because Ollama is not installed on this computer.
- **Reminders** appear on Overview only; there are no system notifications, by design (manual use only).

### 4. External limitations

- **Employer descriptions:** when an employer's site blocks automated reading (Capco, for example), no verified description is stored. The "why this company" line is then left as a placeholder for you to write.
- **LinkedIn limits:** connection notes are limited to 300 characters. LinkedIn may also limit how many personalised invitations free accounts can send each month.

### 5. Tests performed

- **`npm test`: 119 passing.** The 20 new tests cover:
  - messages built from facts only (every number traceable to a fact, achievements quoted verbatim);
  - placeholders instead of guesses;
  - the sponsorship line on and off;
  - connection requests within 300 characters even for very long names;
  - tone and purpose variants;
  - cover-letter structure;
  - the AI guard rejecting new numbers, emails, names or removed placeholders, and falling back when a model invents;
  - honest answers and gap advice;
  - skill and degree cleaning, and wording for self-employment;
  - tracker: track-once, status logging, date applied, no automatic moves backwards, interviews advancing the status, duplicate refusal, follow-ups due, CSV injection guard;
  - drafts: saving, refusing "sent" while placeholders remain, then recording and advancing to Contacted.
- **Lint, typecheck and production build:** all succeed.
- **In the app, with your real profile:**
  - application support on a Capco Business Analyst role;
  - track → write → generate → save → "sent" refused while a placeholder remained;
  - a LinkedIn note at 162 of 300 characters;
  - the tracker and CSV export;
  - no console errors.
  - The test application and draft were deleted afterwards.
- **Fixes from that run:**
  - duplicate and garbled skills and degrees from your extracted resume are now cleaned;
  - product names keep their capitals;
  - self-employment reads naturally;
  - degree grammar ("a … from …").

### 6. Installation and configuration

Nothing new. Set salary expectations in Job Preferences so the salary answer can be filled in.

### 7. Next phase

**Phase 6: Analytics and career intelligence.**

- The dashboard world map and charts (jobs by country, category and industry; salary and match distributions; pipeline and response rates; most useful sources), with sample sizes shown.
- Skills-gap analysis against relevant vacancies, with free learning resources.
- Career-path guidance.
- Interview preparation for shortlisted roles (STAR answers from your real experience).
- Reports and exports.

---

## Phase 4: Company and contact discovery (complete, 4 December 2026)

### 1. What was implemented

- **Explore Companies:** every employer you track, with type, opportunity class, open roles, matching roles, contact count and a shortlist toggle. Filters for name, type, opportunity and shortlist. You can add any employer by name, with or without a website.
- **Discover employers:** search Wikidata (free, community-maintained) by industry (management consulting, financial services, IT, renewable energy, automotive/engineering) and country. Results are ranked by notability; add the ones you want. Nothing is added automatically.
- **Company profile pages (§8), each fact linked to its source:** description, industry, type, headquarters, countries of operation, size, founding year, graduate and entry-level programmes, Wikidata item, careers page and LinkedIn page.
  - **Inferred company type:** the 11 spec categories (consulting firm, multinational, startup, sustainability-focused and so on). Type is labelled "inferred", with its basis.
  - **Vacancies:** current vacancies with match score, eligibility and verification. When none match, the open-posting count from the employer's job board is shown.
- **Research this employer (user-initiated):**
  - **Wikidata, matched by official website:** "Capco" by name returns the video-game company Capcom, so matching is by website instead. When several entries share a website, you choose. Without a website, a name search shows candidates for you to confirm.
  - **The employer's own site:** up to five pages (home, careers, contact, about), each checked against robots.txt. The app reads organisation data, careers, contact and LinkedIn links, programmes, and the email addresses, `tel:` phone numbers and contact forms the company publishes.
  - **Research log:** every page checked is listed with its outcome.
- **Recruitment contacts (§9):**
  - **Recording:** every contact stores kind, value, source URL, status (the 6 spec statuses), date checked, and a full verification history.
  - **Accepted:**
    - Role mailboxes (careers@, talent@, hr@, info@) published on the official domain.
    - Named-person addresses, but only from careers or contact pages, next to recruitment wording.
    - Emails published in the employer's own job listings.
  - **Excluded:**
    - Placeholder names (jane.doe and similar).
    - Irrelevant mailboxes (privacy, press, sales, support, noreply).
    - Other domains and personal webmail.
  - **Never generated:** email addresses are never guessed or built from a name pattern.
  - **Add a contact you found:** a public LinkedIn profile becomes "Public LinkedIn profile". Anything else starts as "not independently verified" until "Verify on source page" finds it on the company's own site.
  - **Check email domain:** a DNS MX lookup, explicitly labelled as not proving the mailbox exists.
  - **LinkedIn search links** for talent acquisition, recruiters, HR and strategy leaders. They open in your browser; the app never reads LinkedIn.
- **Hidden Opportunities (§7.2):** employers grouped as B (recruiting, but nothing matching you yet), C (relevant employer, no vacancy) and D (relevant, with an official contact channel, or marked by you for direct outreach).
  - Each shows why it is relevant: your direction, existing work rights, preferred countries, programmes or your shortlist.
  - Roles you could ask about are labelled "Suggestions — not advertised vacancies".
  - Each has a step-by-step approach built from the employer's real channels.
- **Contacts & Outreach page:** every contact across employers, filterable by verification status.
- **Find contacts buttons** on job cards and job detail pages, linking to the employer's contacts.
- **Database:** migration `0002_companies`, applied automatically to running apps.

### 2. What is fully functional

Acceptance steps 13 (employers with no matching vacancy), 18 (official company website) and 20 (legitimate recruitment contacts) now work, alongside steps 1–19.

### 3. What remains incomplete

- **Coverage depends on research:** C/D hidden opportunities appear once employers are researched, shortlisted or marked for outreach. Relevance is never assumed. Currently there are 8 B-type employers and 35 employers with fitting vacancies.
- **Message drafting** (emails, LinkedIn messages, cover letters) is Phase 5.
- **Contacts are not re-checked automatically.** Use the buttons on each contact.

### 4. External limitations

- **Sites that disallow automated access:** many large employers' sites, Capco's included, are skipped by the research step, and the log says so. Facts then come from Wikidata only, and contacts must come from their careers page or LinkedIn, which you open yourself.
- **Discovery coverage:** Wikidata records where a company is headquartered or registered, not where it has offices. Global firms appear under their home country (McKinsey and BCG under the US, PwC and EY under the UK). Coverage of smaller firms varies.
- **Wikidata query budget:** Wikidata's public endpoint limits query time per client and can be slow or briefly unavailable. Queries are kept light: about 3–5 seconds for discovery, about 1 second for a website match. During testing, heavier query designs timed out and briefly triggered throttling, which is why discovery now uses two light queries and a locally cached country table. Overload errors are reported plainly.
- **LinkedIn:** link-out and manual entry only, as required.

### 5. Tests performed

- **`npm test`: 99 passing.** The 14 new tests cover:
  - domain handling;
  - mailbox classification and filtering;
  - own-domain and no-webmail rules;
  - named-person acceptance only in recruiting context (with placeholders rejected);
  - phones only from `tel:` links;
  - careers, contact, ATS, LinkedIn, organisation data, forms and programme detection;
  - company-type inference;
  - A–D classification and explanations;
  - full research with a mocked network: Wikidata applied with provenance, only published contacts stored (demo and press addresses excluded), statuses, verification history, and no duplicates on re-run;
  - an ambiguous Wikidata match is not applied;
  - robots.txt blocking is respected;
  - contact validation (webmail refused, LinkedIn URL rules), and verify-on-page upgrading only when the address is found on the official domain;
  - two-query discovery, with ranking and removal of dissolved or unlabelled items;
  - friendly overload errors.
- **`npm run test:live`:** includes a live Wikidata website-match check (Capco, not Capcom).
- **Lint, typecheck and production build:** all succeed.
- **Live trials:**
  - research on copies of your data (Capco skipped by robots.txt; Watershed contact@ found; Stripe matched on Wikidata) exposed and fixed a false "contact" taken from a product demo on Stripe's homepage;
  - discovery: India/UAE/Singapore in 5 s, US/UK in 3 s;
  - in the app: Watershed researched, with its contact shown with source, status and domain check;
  - Hidden Opportunities, Contacts, company pages and "Find contacts" navigation;
  - no console errors.

### 6. Installation and configuration

Nothing new.

### 7. Next phase

**Phase 5: Outreach and applications.**

- Email, LinkedIn message and cover-letter generation with tone choices, built from verified company and job facts and your real profile, with copy to clipboard.
- The application tracker (15 statuses), interaction history, follow-ups and interviews.
- Duplicate-application protection.

---

## Phase 3: Job intelligence (complete, 4 December 2026)

### 1. What was implemented

- **Professional match score (0–100):** deterministic and explainable, using your configurable weights (defaults from §10.1).
  - **Skills:** required and preferred skills are read from the listing's sections. Generic soft skills count half. Listings that name fewer than three skills count for less.
  - **Education:** level, field and MBA preference.
  - **Experience:** required years compared with yours.
  - **Responsibilities and career direction:** title compared with your target roles, plus overlap between your experience and the role's themes.
  - **Seniority:** inferred from required years and people-management duties first. A more senior title can lift the level by at most one step.
  - **Industry, location, and compensation & growth:** undisclosed pay is never counted against a role.
- **Nothing guessed:** components without data are marked "not assessed" and left out. When less than 75% of the weighting can be assessed, the score is pulled towards neutral and the explanation says so.
- **Five classes:** Excellent, Strong, Potential, Stretch and Poor.
  - Thin data caps the class at Potential.
  - A role two or more levels above your experience, or asking for 3+ more years than you have, is classed as **Stretch Opportunity**. It is never rejected.
- **Explanations for every job:** a recommended next step, a bar per component with its reasons, why the role suits you, gaps, matching and missing skills (required and preferred), potential concerns, and the best of your resumes for the role when you have several.
- **Separate indicators (§10.3):** Professional Match Score, Employment Eligibility, Sponsorship (what the listing says, with a quote) and Data Confidence. Eligibility never changes the professional score; a test enforces this.
- **Employment eligibility:** 10 statuses, based on your recorded work rights, any unexpired extra authorisations, the job's country, explicit sponsorship statements and remote location requirements.
- **Salary:** pay written in descriptions is extracted only when it sits next to pay wording, with checks against revenue figures and budgets. The original text is kept.
- **INR conversion:** uses European Central Bank reference rates (free, no key), with the rate, source and date shown. AED, SAR, QAR, BHD and OMR are converted through their official US-dollar pegs.
- **Verification:**
  - Jobs past their stated closing date become *Expired*.
  - "Re-check listing now" verifies a job through the employer's API (Greenhouse, Lever, Ashby, SmartRecruiters), or by loading its page where permitted. A page that loads is never treated as proof of an open vacancy.
- **Your experience figure:** "Total professional experience (confirmed by you)" on My Profile overrides the figure calculated from role dates. Year-only dates are flagged as approximate. If your profile has no work history, scoring uses your primary resume's extracted roles, and says so on every affected job.
- **Automatic re-scoring:** after each search, import, profile or resume save, preference or search-profile change, weight change and rate update. All 201 jobs re-score in about 0.2 seconds, entirely locally.
- **UI:**
  - Job cards show score, class, eligibility, sponsorship, data confidence and pay in INR.
  - New filters for match class and eligibility, plus a "Best match" sort (class, then score).
  - A "Recalculate matches" button.
  - A notice on Find Jobs saying which experience figure scoring uses.
  - The search panel is collapsed into a one-line summary.
  - A currency card in Settings.

### 2. What is fully functional

Acceptance steps 15–16 (review AI match scores, and understand why a job matches or not) now work, alongside steps 1–14 and 17–19.

### 3. What remains incomplete — and needs your input

- **Your resume has not been reviewed and applied to your profile.** Your profile still holds only the brief's stated skills and education. Until you review it, scoring reads roles and skills from the unreviewed resume extraction.
- **Your experience is read as about 4.1 years.** The resume gives whole years only, for roles between 2022 and 2026, some overlapping your studies. Your brief said under two years.
  - Please confirm your total on My Profile.
  - In a test on a copy of your data with 1.5 years confirmed, senior and principal roles moved to Stretch, and Excellent matches fell from 18 to 5 (Capco management-consultant and graduate-programme roles came to the top).
- **No local AI model** is used; the scoring is rule-based. Optional Ollama refinement of explanations is a possible later enhancement.
- **Matching is literal.** Skill matching uses a curated lexicon of about 90 skills. Skills phrased very differently in a listing may be missed. Unusual requirements are visible in the full description.

### 4. External limitations

- **Exchange rates:** ECB rates are published on working days only (the date is always shown). Currencies outside the ECB set and the five pegs (for example KWD) are not converted; the original currency is kept.
- **Listings that state little:** many state no years, education or skills, so those components are "not assessed". This is reflected in Data Confidence rather than guessed.

### 5. Tests performed

- **`npm test`: 85 passing.** The 30 new tests cover:
  - salary extraction, including rejecting revenue figures and budgets;
  - ECB parsing, cross rates, pegs and annualising pay periods;
  - required vs preferred skills, years (ignoring company history), education with MBA preference, and seniority with experience outranking title;
  - growth signals;
  - resume date parsing, overlapping roles, approximate dates, the confirmed-experience override and the resume fallback;
  - every eligibility status, including expired extra authorisations;
  - scoring: alignment, eligibility kept out of the score, seniority and experience penalties, not-assessed exclusion, thin-data caps, few-skill damping, salary handling, configurable weights, the Stretch cap and class thresholds;
  - an end-to-end re-score of stored jobs (written-pay extraction, eligibility, expiry, best-match sort).
- **Lint, typecheck and production build:** all succeed.
- **Your real data:**
  - dry runs on database copies to calibrate (which found and fixed over-generous seniority mapping, soft-skill inflation and thin-score outliers);
  - live re-scoring in the app;
  - rates downloaded from the ECB;
  - best-match sorting;
  - the job detail analysis;
  - re-checking a SmartRecruiters job (*Active – Verified*);
  - no console errors on the changed pages.

### 6. Installation and configuration

Nothing new. Optionally set salary expectations in Job Preferences, so disclosed pay can be compared.

### 7. Next phase

**Phase 4: Company and contact discovery.**

- Company profiles with sourced fields.
- Hidden opportunities (types B–D).
- Official careers and contact channels.
- Recruitment contacts with source URLs and the six verification statuses, never with guessed email addresses.

---

## Phase 2: Job discovery (complete, 4 December 2026)

### 1. What was implemented

- **Search Now:** searches run only when you start one. Each run is a search session with live per-source progress, cancellation and partial results while it runs. Only one search can run at a time. Sessions interrupted by an app restart are closed with an honest note.
- **7 working connectors** (`src/connectors`):
  - **Employer ATS boards:** Greenhouse, Lever, Ashby and SmartRecruiters public job APIs. Jobs from these are the employer's own listings, so they are marked *Active – Verified* when fetched.
  - **Remote feeds:** Remote OK (credited and linked back as its terms require), Himalayas (search API) and We Work Remotely (RSS). Jobs from these are marked *Active – Not Independently Verified*.
- **Employer career boards:** 25 starter boards, each confirmed to exist on 4 December 2026. They cover consulting (Capco, Charles River Associates), sustainability (Watershed, Sylvera, Sweep, Patch) and technology and engineering firms with strategy, operations and analyst roles. Add any Greenhouse, Lever, Ashby or SmartRecruiters employer by pasting its careers URL. The app checks the board exists before adding it, and records each board's status after every search.
- **Filtering on your criteria:** title phrases from your categories and titles (with light stemming), include and exclude keywords, countries, excluded countries, cities, work arrangement, employment type and posting window. Unknown values are kept, never assumed. Remote roles that explicitly restrict applicants to other countries are dropped. Remote roles with no stated restriction are kept, with a note not to assume they accept applicants in India.
- **Normalisation:** HTML descriptions are converted to safe plain text. Locations are parsed to country and city (unknown stays unknown). Employment type and arrangement are normalised.
  - **Dates:** the publication date is stored only from a genuine publication field, and the field name is recorded (for example Greenhouse `first_published`, not `updated_at`). Once set, the posting date is never overwritten.
- **Duplicates:** the same employer, title and place from different sources are grouped under one canonical job, with every source listing kept. Matching on application URL also requires the same employer, so similar titles at different employers are never merged.
- **Removed listings:** when a complete re-fetch of an employer board no longer lists a posting, that listing is marked removed. A job becomes *Removed* only when every source has stopped listing it.
- **Sponsorship (evidence-only):** explicit statements in the listing set *offered*, *unavailable* or *citizenship/security restricted*, and the sentence is quoted as evidence. Jobs in a country where you hold work rights get *Work rights available in India*. Silence stays *Not mentioned*.
- **External search links:** 74 sites that cannot be searched automatically (LinkedIn, Indeed, Naukri, SEEK and others) get prefilled links built from your search phrases. You can switch the phrase, and the links are never counted as searched.
- **Manual import:**
  - Paste a job URL. Greenhouse, Lever, Ashby and SmartRecruiters job URLs are read through the employer's API. Other pages are read only if robots.txt allows it and the page publishes schema.org `JobPosting` data.
  - LinkedIn, Indeed, Glassdoor, Naukri, SEEK and similar sites are never fetched; you paste the details instead.
  - Pasting saves only what you enter. Imported jobs can be deleted.
- **UI:**
  - **Find Jobs:** server-side filters (text, country, source, posting date, eligibility, arrangement, type, listing status, shortlisted, sort), pagination, and the job cards from §16.2.
  - **Job detail:** the full description, key facts with information states, eligibility evidence, verification status, and every source listing with its dates.
  - **Search history and session reports.**
  - **Job Sources:** employer board management.
- **Reliability:** request timeouts, at most one retry (on network errors, 5xx or 429), politeness spacing per host, a response size cap, and up to 3 sources in parallel. A failing board or feed is reported and never stops the search.
- **Database:** migration `0001_discovery`. A running app now applies new migrations without a restart.

### 2. What is fully functional

Acceptance steps 10–12 and 14 now work end to end, alongside steps 1–9:

- select job websites;
- start a manual worldwide search;
- view genuine vacancies from successfully connected sources;
- filter and shortlist.

Step 17 (open verified job details) and step 19 (visit the actual application page) also work. Step 18 (visit the official company website) works for the starter-board employers.

A live run with your default profile:

| Measure | Result |
|---|---|
| Time | 28 seconds |
| Listings fetched | 9,072 from 7 sources |
| Kept for your criteria | 201 |
| Duplicates grouped | 6 |
| Source errors | 0 |

### 3. What remains incomplete

- **Match scores** show "not assessed" until Phase 3. Many kept roles are senior; scoring will rank them, as the spec forbids rejecting on title alone.
- **Find Contacts and Generate Outreach** buttons are not shown on job cards yet (Phases 4–5) rather than shown broken.
- **Workable, Recruitee, Personio and the German Federal Employment Agency API** are catalogued but have no connector yet.
- **Adzuna, Reed and USAJobs** (free API keys) are not connected yet. They will be optional.
- **Salary text inside descriptions** isn't parsed yet. Salary shows when the source provides structured pay (Lever, Ashby, Himalayas, Remote OK, schema.org pages); otherwise it shows "Not Disclosed".
- **INR conversion** isn't available yet. Salaries keep their original currency.
- **External search-link templates** are still marked unverified, since several of those sites block automated checks. Links without a template open the homepage.
- **Large SmartRecruiters boards** (over 500 postings, such as Bosch) are searched with your phrases rather than listed in full, so removal detection doesn't apply to them. Full descriptions are fetched for at most 40 matching postings per board.

### 4. External limitations

- **Large consulting firms:** McKinsey, BCG, Bain, Deloitte, EY, Accenture, Kearney, Oliver Wyman and similar firms have no public ATS API (they use Workday or in-house systems). Use their careers pages with Import a job.
- **LinkedIn, Indeed, Glassdoor, Naukri, SEEK and most national boards:** no permitted automated access, so they are link-out and paste only.
- **Remote OK:** returns only its most recent ~100 jobs, and its terms require crediting it and linking back.
- **Himalayas:** search returns 20 results per phrase, and up to 10 phrases are used.
- **Coverage:** jobs depend on the employer boards in your list, so add the employers you care about.

### 5. Tests performed

- **`npm test`: 55 passing (offline):**
  - location parsing;
  - sponsorship classification (including that silence is never yes or no);
  - remote eligibility;
  - the criteria filter (stemming, exclusions, countries, arrangements, posting window, unknown values kept);
  - HTML-to-text and date sanity;
  - robots.txt longest-match rules and external-link templates;
  - Remote OK, We Work Remotely and schema.org parsers;
  - ATS URL detection;
  - storage (provenance, cross-source grouping, posting dates never overwritten, different employers never merged);
  - removal only when every source stops listing a job;
  - server-side filters and pagination;
  - a full search session with a fake connector (honest partial status, per-source errors, link-out sources recorded separately);
  - the one-search-at-a-time lock and cancellation.
- **`npm run test:live`: 7 passing** against the real endpoints. Every connector returned jobs with publication dates.
- **Lint, typecheck and `npm run build`:** all succeed.
- **In the running app:**
  - a real search completed with per-source progress and a session report;
  - filters worked, and Capco jobs in India showed *Active – Verified* and *Work rights available in India*;
  - importing a Greenhouse URL went through the API and was recognised as an existing job;
  - a LinkedIn URL was refused and the paste form opened prefilled;
  - a pasted job was marked *Not Independently Verified*, with sponsorship read from its text;
  - adding boards: a non-existent board, a non-ATS site and a duplicate were each rejected, and a real board was added;
  - delete worked for imported jobs and boards;
  - client navigation across all new pages produced no console errors.
- **Test clean-up:** the test job, test board and extra import record were removed from your database afterwards.

### 6. Installation and configuration

No new requirements. Run `npm run dev`; the new migration applies automatically, even to an app that is already running. To check that the connectors still work against live endpoints, run `npm run test:live`.

### 7. Next phase

**Phase 3: Job intelligence.**

- The 0–100 professional match score with your configurable weights, assessed with resume skills against job requirements.
- Seniority judged from responsibilities and required experience.
- The Excellent / Strong / Potential / Stretch / Poor classes, with an explanation for each result.
- Data confidence, with professional fit shown separately from eligibility.
- Salary extraction from descriptions, and INR conversion with source and date.
- Expiry checks for closing dates, and re-verification of individual jobs.

---

## Phase 1: Foundation (complete, 4 December 2026)

### 1. What was implemented

- **Application shell:** Next.js 16 app with the 12-item navigation from the spec, light and dark themes, responsive layout (with a mobile menu), and loading, error and empty states.
- **Database:** SQLite with Drizzle ORM. All 22 entities from §19, with indexes and uniqueness constraints (one application per job, one source record per external id). Migrations apply automatically on start. An idempotent seed adds the source catalogue, your stated profile context, default preferences and match weights.
- **Resume upload and extraction:** PDF (pdf.js via unpdf), DOCX (mammoth), DOC (word-extractor) and TXT. File type is checked by content, not only the extension. Limit is 10 MB. Files are stored unchanged under random names with owner-only permissions. A rule-based parser extracts name, email, phone, location, LinkedIn, summary, education, dated roles (with responsibilities and achievements), skills, certifications, languages and projects, with per-section and overall confidence and warnings.
- **Review workflow:** after upload, a review screen merges the extraction with your existing profile. Values you confirmed earlier are kept, and stated items backed by the resume become resume-sourced. You correct anything, then save. Nothing is saved without your action.
- **Profile:** every field and list item shows its provenance: *From resume · confidence*, *Confirmed by you*, *Stated · unverified*, or *Not found*. Editing or clicking "Confirm" marks an item as confirmed by you.
- **Resume library:** multiple versions with a type (general, consulting, BA, PM, BD, sustainability, other), a primary resume, rename, re-run extraction, download the original, delete (removes the stored file too) and duplicate detection.
- **Job preferences:** multiple named search profiles (create, duplicate, activate, delete) covering categories with per-title narrowing, custom titles, include and exclude keywords, career levels, employment types, work arrangements, worldwide or country selection with one-click regions, preferred countries in priority order, excluded countries, cities, industries and posting window. Career preferences cover compensation (min, preferred, ideal, currency, period, priority and extras), work authorisation (India by default, sponsorship needed elsewhere, evidenced extra rights) and relocation.
- **Job sources:** the full §5 catalogue: 78 job sites (eFinancialCareers appears twice in the spec and is stored once), 12 ATS platforms from §6.2, and manual import. Each has an honest status, a separate "Connector: Not implemented" indicator, an enable/disable toggle, and the ability to add or remove your own sources.
- **Settings:** optional local AI (Ollama, loopback addresses only, with automatic fallback), configurable match weights (must total 100), JSON export of all tables, database backup and download, validated restore (with an automatic safety backup first), and delete all data.
- **Security:** binds to 127.0.0.1 and rejects non-local Host headers (DNS rebinding) and cross-site POSTs. Path-traversal checks on file routes. Next.js telemetry is disabled. `data/` is git-ignored.

### 2. What is fully functional

Steps 1–10 of the final acceptance workflow, except "select job websites" (source selection per search arrives with Phase 2): open locally, upload a resume, review the extraction, correct it, select categories and countries, configure compensation, set India work rights, configure sponsorship, export data.

### 3. What remains incomplete

- Find Jobs, Companies, Hidden Opportunities, Contacts, Applications and Insights are clearly marked *Not built yet* placeholders (Phases 2–6).
- The interactive **world map** for country selection is deferred to Phase 6, where it is shared with the analytics map. Country selection works through the searchable selector.
- **OCR** for scanned (image-only) PDFs is not supported. The app warns you and suggests uploading a DOCX or TXT file instead.
- The parser is rule-based. Unusual resume layouts (multi-column PDFs, tables) may extract with lower confidence, which is why the review step exists. Using Ollama to refine extraction is planned as an optional improvement.
- Prefilled search-link templates in the catalogue are marked *unverified* until they are checked in Phase 2.

### 4. External limitations

- LinkedIn, Indeed, Glassdoor, Google Jobs and most national job boards have no permitted free API. They will be offered only as external search links and manual import.
- Adzuna, Jooble, Reed and USAJobs offer free API keys with rate limits. They will be optional connectors that activate only if you add a key.
- FlexJobs requires a paid subscription and is marked Restricted.
- Workday, iCIMS, Oracle, SuccessFactors and Jobvite have no documented public job API. Only company careers pages will be used.

### 5. Tests performed

- `npm test`: 24 passing tests.
  - Parser: real generated PDF and DOCX files, file-signature validation (disguised files rejected), field extraction, roles, skills, languages, and no invented data for absent sections.
  - Services against a temporary database: honest seed (no source marked integrated), upload, extraction, merge, save, primary and delete (including file removal), user-confirmed values preserved, invalid data rejected, preferences validation, search profile lifecycle, user-source protection, JSON export of 22 tables, backup and restore with a safety copy, corrupt restore rejected, delete-all with reseed, and Ollama locked to loopback.
- `npm run lint`, `tsc --noEmit` and `npm run build` all succeed.
- Manual checks in the browser against the running app:
  - PDF and DOCX uploads extracted at about 79% confidence; a fake PDF was rejected.
  - Cross-origin POST returned 403, a foreign Host header returned 403, and the server listens on 127.0.0.1 only.
  - Review → edit → save marked the edited field as confirmed.
  - Search profile edits persisted after reload.
  - Client navigation across all pages produced no console errors, in both light and dark themes.

### 6. Installation and configuration

Node.js 22+. Run `npm install`, then `npm run dev`, then open http://localhost:3100. No accounts or keys are needed. Ollama is optional (see README).

### 7. Next phase

**Phase 2: Job discovery.**

- Search sessions with a Search Now button, progress, cancellation and honest per-source reporting.
- Connectors for the public Greenhouse, Lever, Ashby and SmartRecruiters job-board APIs, using a curated list of employer boards that you can extend.
- Remote OK, Himalayas and We Work Remotely feeds.
- Optional Adzuna, Reed and USAJobs connectors (only with free keys).
- Verified external search links.
- Manual import of a job URL or pasted description.
- Job normalisation and duplicate grouping.
- Source selection per search.
