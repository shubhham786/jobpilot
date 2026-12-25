# JobPilot: a Chrome extension that finds jobs and reviews them with AI

JobPilot checks the career pages of 50+ companies every day, scores each opening against **your CVs**, keeps an application tracker and fills application forms for you (you always click Submit yourself). Version 2 adds an **AI review** of any job page with Gemini.

- **Session 1 (EAG V4):** the extension itself. Matching is keyword based and runs in your browser.
- **Session 2 (EAG V4):** the AI review, with streaming, checked JSON, one retry, and the same tasks run on two models.

![AI review](screenshot-ai.png)

## Session 2: the AI review

Open a job page and click **AI review** in the popup. Gemini compares the posting with your CV and returns a verdict, a fit score, what you have, what you are missing and a short cover note.

| Assignment step | Where it is |
|---|---|
| Connect to Gemini Flash | [`lib/gemini.js`](lib/gemini.js) |
| Streaming: the reply appears while it arrives | `streamOnce` in [`lib/gemini.js`](lib/gemini.js), live preview in [`ai.js`](ai.js) |
| JSON that follows a schema | `REVIEW_SCHEMA` in [`lib/schema.js`](lib/schema.js) |
| Validate every reply | `checkReply` in [`lib/schema.js`](lib/schema.js) |
| Retry once, with the error message | `reviewJob` in [`lib/review.js`](lib/review.js) |
| Same tasks on two models | [`lib/tasks.js`](lib/tasks.js), [`lib/benchmark.js`](lib/benchmark.js) |

**The check has two parts.** First the schema: types, allowed values, missing or extra fields. Then the facts: every quote must really be in the CV or the posting, and the verdict must agree with the score. If the second try fails too, the extension says it has no reliable review instead of showing a bad one.

To see a retry, tick **Break the first reply on purpose**. It damages the first reply before the check, so the error and the corrected second reply are easy to follow.

### Results

| Model | Success | Valid JSON, first try | Valid JSON, after retry | First text | Full reply | Cost per 1,000 reviews |
| --- | --- | --- | --- | --- | --- | --- |
| gemini-3.1-flash-lite (2 not run) | 34/34 (100%) | 32/34 (94%) | 34/34 (100%) | 5.2 s | 6.0 s | $0.86 |
| gemini-3.5-flash-lite | 36/36 (100%) | 36/36 (100%) | 36/36 (100%) | 2.0 s | 2.5 s | $0.84 |

12 made-up jobs, three rounds on 25 Dec 2026, so 36 reviews per model. [Full table and definitions](results/benchmark.md), [raw replies](results/benchmark.json).

- **Gemini 3.5 Flash-Lite** was valid on the first try every time.
- **Gemini 3.1 Flash-Lite** failed the check twice on the first try. The one retry, with the error message, fixed both. Two more of its calls never finished within 60 seconds, so they are counted as "not run".
- Both models got every finished task right, so this task set does not separate them on quality.
- Speed depends on how busy Gemini is. The 3.1 model was unusually slow during this run, and the larger `gemini-3.8-flash` was too busy to test.

Run it yourself on the **Compare models** tab, or put `GEMINI_API_KEY=your-key` in `.env` and run `node bench/run.mjs 3` for three rounds. Run the tests with `node --test`.

### Privacy

The API key stays in this browser's storage and is left out of backups. An AI review sends the CV text and the posting to Google, after email addresses, phone numbers and links are removed from the CV. Nothing is sent to Gemini until you click.

## What it does

| Feature | How it works |
|---|---|
| **Multiple CV profiles** | Make one CV per kind of role (e.g. "GenAI engineer", "Backend"). Upload a PDF/TXT or paste. Skills are detected automatically (≈130 skills + aliases, e.g. "GenAI" = "generative ai", "Postgres" = "postgresql"). Add extra keywords or remove wrong ones. |
| **Location filter (country + city)** | Each CV profile has Cities, Countries and an "include remote jobs" box. If you fill them, only openings in those places are shown, counted and notified. Leave them empty to see jobs anywhere. It understands messy feed text: "Bangalore, KA, India" = Bengaluru, Gurgaon = Gurugram, "Remote - India" counts as India, "San Francisco, CA" is California (not Canada), "Texas Remote" is the US. The Jobs tab has an "Other locations" box to peek outside your filter. Portal and careers searches use your city (or country). |
| **Best CV per job** | Every opening is scored 0–100 against each CV. The Jobs list shows the best-fitting CV, the skills you have (green) and the skills the job asks for that you don't list (grey). |
| **Tailor a CV for a job** | "Tailor CV" builds a version of your CV for that opening: matching skills first, a role-specific summary, and a private note listing gaps. Save it as a new CV profile, copy it, or download it. It never invents experience. |
| **Company watch list** | 52 companies are read from their public job-board feeds (Greenhouse, Lever, Ashby, Workable, SmartRecruiters): Anthropic, OpenAI, Perplexity, Cohere, Hugging Face, Databricks, Sarvam AI, Stripe, Figma, Notion, Swiggy, Meesho, Paytm, CRED, Groww and more. 14 companies with no public feed (Google, Microsoft, Amazon, Meta, Apple, NVIDIA, Flipkart, Razorpay, Zerodha, PhonePe, Mistral…) get a one-click careers search. You can add any company. |
| **Daily check + notification** | Checks once a day at the hour you choose and shows a notification with new matches. A NEW badge marks openings that appeared since the last check. |
| **Job portals** | One-click prefilled searches on LinkedIn, Naukri, Indeed, Glassdoor, Wellfound, Instahyre, Google Jobs and Cutshort, using your CV's target roles and locations. |
| **Score & save this job** | On any job page (LinkedIn, Naukri, a company site…), the popup reads the posting, scores it against your CV, suggests a better-fitting CV if you have one, and saves it to the tracker. |
| **Apply assist** | "Apply" opens the application page. In the popup, "Fill application form" fills name, email, phone, LinkedIn, GitHub, notice period, CTC and more from your CV profile, highlights what it filled, and **never submits**. Then "Mark applied". |
| **Tracker** | Saved → Applying → Applied → Interview → Offer / Rejected, with dates, notes, no duplicates, CSV export. |

## Install (2 minutes)

1. Download this repository (Code → Download ZIP) and unzip it.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the unzipped folder.
5. For AI reviews, open **AI review** in the dashboard and paste a free [Gemini API key](https://aistudio.google.com/apikey).
6. Pin JobPilot from the puzzle-piece menu. The dashboard opens on the CV profiles tab.

## First use

1. **CV profiles** tab: upload your CV PDF, name the profile (e.g. "GenAI engineer"), add target roles (`GenAI Engineer, AI Engineer, ML Engineer`), cities (`Bengaluru, Hyderabad`), countries (`India`) and tick "include remote jobs" if you want them. Fill the "details for application forms" boxes. Click **Save**.
2. Add a second profile for another kind of role if you like (the **+ New** button copies your personal details).
3. Click **Check now** (top right). The first scan reads about 10,000 openings and takes about a minute.
4. **Jobs** tab: filter by CV, company, location, min score, or "New only". Use **Tailor CV**, **Save**, **Apply**.

## Honest limits

- The daily check runs only while Chrome is open. If Chrome was closed at check time, Chrome runs it the next time it opens.
- The daily matching is keyword based, not AI: it's quick, free and private, but it doesn't understand meaning. Tune with extra keywords, removed keywords and "exclude titles with" (e.g. `Principal, Director, Intern`).
- Location rules: with cities set, a job must be in one of them (or be a remote job open to your countries, if you ticked remote). With only countries set, any city in those countries counts. A job that just says "Remote" with no country is shown when remote is ticked. Unknown small towns without a country name may be missed; add the country to catch them.
- Workable and SmartRecruiters feeds don't include job descriptions, so those openings are scored by title and location only.
- LinkedIn, Naukri, Indeed etc. are never scraped or automated (that breaks their terms and gets accounts blocked). You search with one click and use "Score & save this job" on the page you're viewing.
- Form filling covers normal text fields. Dropdowns, custom questions and the CV file upload are left for you. It never clicks Submit.
- Company feed names can change. The Companies tab shows each company's last result, and you can test and add new ones.

## Files

```
manifest.json      MV3 manifest (permissions: storage, alarms, notifications, activeTab, scripting + 5 job-board API hosts)
background.js      daily alarm, check runner, notifications
popup.html/js      quick view: this page, top matches, portals
dashboard.html/js  full app: jobs, CV profiles, companies, portals, tracker, settings
ai.html/js         AI review and model comparison
lib/gemini.js      one streamed Gemini call, prices
lib/schema.js      reply schema, validation, live preview of unfinished JSON
lib/review.js      ask, check, retry once
lib/tasks.js       the 12 tasks; lib/benchmark.js runs them, lib/report.js builds the table
lib/matcher.js     skill dictionary, scoring, best CV, tailored CV
lib/location.js    country / city / remote matching (city aliases, country codes, US states)
lib/sources.js     Greenhouse / Lever / Ashby / Workable / SmartRecruiters readers
lib/companies.js   default companies, job portal URL templates
lib/checker.js     full check: fetch, score, keep matches, mark new
lib/pagescripts.js read a job page, fill a form (injected only when you click)
vendor/            pdf.js 3.11 (Apache-2.0) for reading PDF CVs
test/              unit tests (node test/matcher.test.mjs, node test/location.test.mjs)
```
