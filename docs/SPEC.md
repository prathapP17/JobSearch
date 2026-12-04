# Specification summary

Condensed from the owner's master development specification (December 2026). Section numbers match the original. Long lists, such as the job sources, career categories and levels, live in code and are referenced instead of repeated:

- Job source catalogue (§5): `src/database/sources-catalog.ts`
- Career categories, levels, employment types, arrangements (§4): `src/modules/preferences/taxonomy.ts`
- Status vocabularies (§4.7, §9.1, §10.2, §11, §13): `src/types/domain.ts`

## 1. Fixed configuration (do not re-ask)

| Setting | Value |
|---|---|
| Search approach | Advertised vacancies + unadvertised company opportunities |
| Salary priority | Balanced: salary, career development, realistic opportunities |
| Outreach | Formal applications + direct HR / employer outreach |
| Budget | Free services and open-source only |
| Search frequency | Manual, user-initiated only |
| Deployment | Local computer (localhost) |
| Work authorisation | India only |
| Geography | Worldwide |
| Language | English |
| Career direction | Consulting and Business Transformation |

- **Budget:** no paid APIs, job-board subscriptions, scraping services, databases or mandatory cloud AI. Free tiers must have their limits documented and be optional. Never incur charges.
- **Manual search:** a prominent "Search Now" button. No scheduled or background searches, polling, auto-applications or auto-messages. Show progress and support cancellation.
- **Local:** no cloud hosting, cloud database or external auth. The architecture should allow cloud deployment later.

## 2. Candidate profile

The uploaded resume is the authoritative source. Initial context from the owner (to be verified against the resume): MBA (RMIT University, Melbourne), BE Electrical & Electronics Engineering, less than 2 years' experience (marketing, client relations, BD, content, coordination, startups), skills listed in the brief, English, based in India, work rights in India only. Never invent experience, skills, qualifications or achievements. Manually entered data must be identifiable as user-confirmed. Never claim foreign work eligibility without evidence.

## 3. Resume upload and profile builder

- Accept PDF, DOCX, DOC, TXT. Extract contact details, summary, education, employment (titles, dates, responsibilities, achievements), skills, software, certifications, languages, projects, industries.
- Show extraction confidence. Mark anything not found as unavailable and never fill it with an assumption. The user reviews and corrects before saving.
- Editable, locally saved profile with preferences, work authorisation and relocation.
- Multiple resume versions (general MBA, consulting, BA, PM, BD, sustainability). Later, pick the best one per job. Never modify an original without approval.

## 4. Job preferences

Multi-select categories, titles, countries and industries, plus custom titles, keywords and excluded keywords. Career level is assessed from actual responsibilities, not title alone. Employment types and work arrangements. Geography: worldwide by default, countries, regions, cities, preferred (prioritised) and excluded countries, and an interactive world map. Compensation: min / preferred / ideal, currency (INR default for comparison, original always preserved), period, bonus, commission, equity, relocation and benefits. Never invent salary. Show "Not Disclosed" and never reject a job for it. Sponsorship has 7 classifications. Missing information is never treated as yes or no. Remote roles are not assumed to accept India-based applicants.

## 5. Source directory

Each source has an honest integration status. A source is never marked integrated until its connector is implemented and tested. Users can add sources.

## 6. Discovery engine

Use, in priority order: official public APIs, authorised feeds, public ATS job-board interfaces, official careers pages, permitted public pages, user-initiated external searches, and manual URL or description import. Respect ToS, rate limits, robots.txt and authentication. Never bypass CAPTCHA, logins, paywalls or anti-bot systems. No private LinkedIn data and no unauthorised browser automation. Link-out must not be presented as automated integration. ATS candidates: Greenhouse, Lever, Ashby, SmartRecruiters, Workable, Recruitee, Personio, plus others only if they offer a documented or permitted method. Filters cover every listed dimension, with saved searches. Every search creates a session with honest per-source reporting: searched, link-only, failed, counts, duplicates and errors.

## 7. Advertised vs hidden opportunities

Two connected systems. Labels: **A** confirmed advertised vacancy · **B** company recruiting for related roles · **C** relevant employer, no confirmed vacancy · **D** speculative, requires outreach. AI-suggested roles are never presented as real vacancies.

## 8. Company intelligence

Official name, website, careers site, HQ, countries, industry, activities, size (where verifiable), type, divisions, programmes, vacancies and LinkedIn page. Companies can be shortlisted independently of jobs.

## 9. HR / recruitment contacts

Find legitimate contacts: careers or HR emails, recruiters, hiring managers, contact forms and official phone numbers. **Never invent or pattern-guess emails.** A guessed address is never "verified". Store name, position, company, email, LinkedIn URL, source URL, verification status and date checked. Statuses: verified on official site · publicly listed professional · public LinkedIn profile · official contact form · available but unverified · none found. No private or personal contact details.

## 10. Matching

A 0–100 score from more than keyword matching. Default weights: skills 25, education 15, experience 15, responsibilities/direction 15, seniority 10, industry 5, location 5, compensation and growth 10. Weights are configurable, and salary stays balanced. Explain each result: strengths, matching skills and experience, missing skills, gaps, concerns and next step. Classes: Excellent, Strong, Potential, Stretch, Poor. **Professional match, eligibility, sponsorship and data confidence are shown separately**, and a job is never auto-rejected for needing sponsorship.

## 11. Verification and accuracy (non-negotiable)

Each job stores its original URL, employer source, publication date, discovery date, last verified date, application URL and verification status (Active – Verified, Active – Not Independently Verified, Expired, Removed, Verification Failed, Unable to Access). Never treat an indexing date as the publication date. Information states: Disclosed, Not disclosed, Not found, Not assessed, Unable to verify. Duplicates are grouped under a canonical record with every source reference kept, and similar titles at different employers are not merged.

## 12. Outreach and applications

Personalised emails (HR, TA, hiring managers, department heads, executives, speculative), LinkedIn messages within the character limits, tone choices, cover letters, resume suggestions, application answers, interview prep and company summaries. No exaggeration or fabrication. **Nothing is sent or submitted automatically.** Copy to clipboard only.

## 13. Application tracker

15 statuses, full field list, interaction history per company, duplicate-application prevention and manual updates.

## 14. Dashboard

Metrics, a world map with filters, and charts by country, category, industry, salary, match score, stage, response rate and source usefulness. No fabricated analytics. Show sample sizes and data periods.

## 15. Career intelligence

Skills gap analysis (demonstrated / needs stronger evidence / missing / optional) with free resources. Career paths labelled as estimates. Interview prep with STAR answers based only on real experience.

## 16. UI

Navigation: Overview, Find Jobs, Explore Companies, Hidden Opportunities, My Profile, Resume Library, Job Preferences, Contacts & Outreach, Application Tracker, Career Insights, Job Sources, Settings. Clean and responsive, with light and dark themes, empty, loading and error states. Every button must work. Job cards show title, company, country, salary, posted date, type, match score, sponsorship and verification, with View, Shortlist, Apply, Find Contacts and Generate Outreach actions.

## 17–19. Architecture and data model

Next.js + TypeScript + Tailwind, SQLite with migrations, local file storage, a provider-independent AI layer (Ollama optional, deterministic fallback), and modular connectors. Data model entities: CandidateProfile, Resume, ResumeVersion, Skill, CandidateSkill, JobPreference, SearchProfile, SearchSession, Job, JobSource, JobSourceRecord, Company, CompanyCareerPage, Contact, ContactVerification, JobMatch, Application, EmployerInteraction, OutreachDraft, Interview, Reminder, UserSetting. All are implemented in `src/database/schema.ts`.

## 20. Privacy and security

Local storage, input validation, secure file handling, no public exposure, no external resume uploads, no telemetry, no secrets in Git, env vars for keys, resume and profile deletion, export, and backup/restore. Single user. Document what leaves the computer when an optional service is used.

## 21. Performance

Handle thousands of jobs: pagination, server-side filtering, indexes, timeouts, rate limiting, bounded retries, error logging, cancellation, progress and partial results. One failing source must never break a search.

## 22–24. Testing, roadmap and acceptance

Test the underlying functionality, not just the UI. Phases: 1 Foundation · 2 Discovery · 3 Job intelligence · 4 Company and contacts · 5 Outreach and applications · 6 Analytics · 7 Optimisation. The final acceptance test is the 27-step workflow from resume upload to data export, all without a paid subscription.

## 25. Never / always

**Never:** fabricate jobs, companies, salaries, recruiters, emails or links. Never claim unsupported integrations or that restricted sites were searched, misrepresent work authorisation, contact employers or submit applications automatically, or use paid services without permission.

**Always:** preserve provenance, identify missing data, show verification status, separate real vacancies from speculative ones, respect access restrictions, keep personal data local, make every feature functional, and test before declaring completion.

At the end of each phase, report: what was implemented, what is fully functional, what is incomplete, external limitations, tests performed, setup requirements, and the next phase.
