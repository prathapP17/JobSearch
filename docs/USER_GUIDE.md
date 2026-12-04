# User guide

A practical walkthrough of a job search with Career Intelligence. Everything runs on your computer, and nothing is sent or applied for on your behalf.

## 1. Set up your profile (once)

1. **Resume Library → Upload a resume.** PDF, DOCX, DOC or TXT. The original file is stored unchanged in `data/uploads`.
2. **Review the extraction.** Every field shows where it came from (*From resume · %*, *Confirmed by you*, *Stated · unverified*, *Not found*). Correct anything wrong, then **Save reviewed details to profile**.
3. **My Profile.** Set **Total professional experience (confirmed by you)**. Match scores use it to judge experience and seniority. Add role responsibilities and achievements in your own words, because messages and interview answers are built from them.
4. **Job Preferences.**
   - **Search profile:** choose categories and titles, countries (worldwide by default), career levels and posting window.
   - **Career preferences:** set salary expectations (INR by default), work authorisation (India) and any other authorisation you can evidence.
5. **Settings (optional).** Adjust match weights, install a local AI model (Ollama), download exchange rates and make a backup.

## 2. Find jobs

1. **Find Jobs → Search Now.** The app searches the connected sources: employer job boards (Greenhouse, Lever, Ashby, SmartRecruiters) and the Remote OK, Himalayas and We Work Remotely feeds. Progress is shown per source, and you can cancel at any time.
2. Sites such as LinkedIn, Indeed and Naukri appear as **external search links**. Open them yourself; they are never counted as searched.
3. Found something elsewhere? Use **Import a job**: paste the link (employer job systems are read through their official APIs) or paste the description.
4. Filter by match class, eligibility, country, source, posting date and more. Sort by **Best match**.

### Reading a job

- **Professional match score (0–100) and class:** fit with your profile only. The breakdown on the job page explains every factor; "not assessed" means the listing did not say, and nothing was guessed.
- **Employment eligibility:** whether you can work there (your rights, sponsorship statements, remote location rules). It is kept separate from the score.
- **Sponsorship:** what the listing says, with the exact sentence quoted.
- **Verification:** *Active – Verified* means it is listed on the employer's own system. **Re-check listing now** confirms it again.

## 3. Research employers and contacts

1. **Explore Companies.** Add employers, or **Discover employers** by industry and country (from Wikidata). Global firms appear under their home country.
2. On an employer page, **Research this employer** reads Wikidata (matched by official website) and up to five pages of the employer's own site, where robots.txt allows. Every fact links to its source.
3. **Recruitment contacts** come only from what the employer publishes. Each shows its source, status and the date checked. Email addresses are never guessed. Use the LinkedIn search links to find people yourself, and add them with their public profile link.
4. **Hidden Opportunities** lists employers worth approaching without a matching vacancy. The suggested roles are ideas for what to ask about, not vacancies.

## 4. Apply and follow up

1. On a job, press **Track application**. It now appears in the **Application Tracker** with all 15 statuses.
2. **Write a message:** an email, LinkedIn message or cover letter in your chosen tone. Fill in every [placeholder], check the "Facts used" panel, then **Copy** or **Open in my email app**. Send it yourself, then press **I sent this myself** so it is recorded.
3. **Application support** on each job page gives resume suggestions and copyable answers to common questions.
4. **Interview prep** on each job gives questions from the listing and STAR outlines built from your own bullets.
5. Record replies, calls and interviews on the application's timeline. Set a follow-up date and it will appear under **Follow-ups due** on Overview.

## 5. Learn from your data

- **Career Insights → Search analytics:** the map and charts, each showing its sample size.
- **Skills gap:** what employers ask for, compared with your evidenced skills, with free resources and project ideas.
- **Career paths:** typical progressions, plus evidence from your own vacancies.
- **Exports:** a jobs CSV, a skills-gap CSV and an applications CSV. Use Settings for a full JSON export and database backups.

## Your data

Everything is stored in the `data/` folder:

| Folder or file | Contents |
|---|---|
| `career.db` | Your database |
| `uploads/` | Your resumes |
| `backups/` | Database backups |
| `logs/` | The error log |

Settings → Delete all data removes everything except backups.
