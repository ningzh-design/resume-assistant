# Resume Assistant Workspace

This is the operator guide for a private Resume Assistant workspace: setup order, the daily flow and the commands. Agent policy lives in `AGENTS.md` (and the Reply Contract in `../AGENTS.md`); detailed execution is loaded one phase at a time from `workflows/`. First-run steps are in `FIRST-TIME-SETUP.md`.

The workspace ships with a fictional sample candidate, Alex Morgan, in the fact base, the lane bases and `workspace.config.json`. Replace all of it during setup.

## Daily Flow (workflow v3)

Four lanes each have a one-page base resume. Every job gets a five-minute triage first, and the tier decides how much effort it gets.

1. **Find jobs** (`workflows/job-search.md`): one search direction per batch, from the directions and queries you keep in `reports/job-search-query-library.md`; postings from the last 7 days by default; a triaged preview in chat.
2. **Import and history check:** `npm run import-job -- <url> --browser-text <file>`.
3. **Requirement Inventory:** the agent reads the whole posting (not only the requirements list) and splits every condition into R1, R2 …, each marked Must / Core / Should / Verify and capability / eligibility / application.
4. **Triage:** the agent fills the `triage` block and runs `npm run triage -- <job-analysis.md> --update-state`, which gives A / B / C / skip.
5. **Evidence cards, then the verdict:** for tiers A, B and C each Must and Core requirement gets a card. `npm run find-evidence` searches every fact file, all candidate evidence is listed, the best one for this employer is chosen and marked direct / partial / transferable / gap, with a bridge for transferable evidence (for example "asks for Adobe XD → shown through Figma prototypes; XD stated as basic"). `npm run check-analysis` checks the structure. The chat reply is always the short verdict block (apply / worth a try / do not apply, Must-have coverage, key matches and gaps) ending with "Tailor the resume for this job?". It carries no interview, networking or portfolio advice.
6. **Build the resume:** `npm run start-resume -- <folder>` copies the lane base. The agent writes the Summary Map (Q1–Q4 against the supported requirements), an entry claim per experience entry, a role and reader takeaway for every bullet, and the Top-Third Gate, then edits from that plan.
7. **Check and export:** humanizer pass → `check-analysis --stage resume` → `check-ats` → cold read (Tier A) → `verify-layout` → `export-pdf` (export reruns the checks).
8. **Contact message (optional):** after a Tier A export the agent asks in one line whether you want one drafted. You send it yourself (`templates/outreach-message.md`).
9. **Review:** `npm run funnel` reports progress rates by lane, channel, posting age, tier and warm contact.

The example private rules keep strict line counts: exactly four qualifications of two lines each, one-line experience bullets and a Profile of at most two lines. Cover letters are 160–260 words in three body blocks on one Letter page and complement the resume instead of restating it. Change these in `.private-rules.md` if you want other limits. Generating files is not applying.

## First Run

1. Follow `FIRST-TIME-SETUP.md`.
2. Provide an existing resume or template source, or complete `USER-INTAKE.md`.
3. Install dependencies and run the workspace checks:

```bash
npm install
npm run doctor
npm run audit
npm run verify-layout -- base/lanes/ai-product/index.html -v
```

Use `--pages N --custom-template` for a declared custom or multi-page template.

## Workspace Map

| Path | Purpose |
| --- | --- |
| `AGENTS.md` | Working rules and phase router |
| `.private-rules.md` | Your standing writing and layout rules (private, git-ignored; copied from `private-rules.example.md`) |
| `workspace.config.json` | Settings the scripts read: `headerLocation`, `restrictedExperience`, `portfolio`, `mail` |
| `workflows/` | Setup, discovery, analysis, resume and letter production, tracking, submission and outcome review |
| `base/lanes/` | Four one-page lane base resumes (`ai-product`, `learning-content`, `design-comms`, `ip-analysis`), each with a copy of the shared CSS |
| `base/` | Shared `styles.css`, bundled Source Sans 3 fonts (`fonts/`), cover-letter template, and `index.html` (a wider content pool, not send-ready) |
| `master/master-data/00-index.md` | Authoritative filenames and role-based fact routes |
| `master/master-data/` | Verified reusable profile, skill, project, experience and education facts |
| `templates/` | Triage and evidence standards, analysis, cover-letter, voice, custom-template and search-directions templates |
| `applications/` | One private folder per job |
| `reports/` | Your search-directions library, rotation record and other private notes (git-ignored) |
| `application-log.md` | Optional tracking table |
| `scripts/` | Local validation and artifact helpers |

Do not edit a lane base, `base/index.html` or `base/styles.css` for one job. Targeting belongs in the application's `{Name}-{Role}-{Company}.html` and its local `styles.css`.

## Find Jobs

Search directions are yours: create `reports/job-search-query-library.md` and `reports/job-search-rotation.md` from `templates/job-search-directions-template.md`. Each search batch runs one direction's queries and stops.

Search LinkedIn without an account or API key:

```bash
npm run search-jobs -- search -q '"Product Designer" OR "UX Designer"' -l "Vancouver, British Columbia, Canada" --sources linkedin --format json
```

Review both `results` and `remainingCandidates` in the JSON before shortlisting; the latter keeps overflow that was already fetched. Findings are shown in chat; no search report is saved.

The CLI can also query Indeed through `ts-jobspy`. If Indeed answers HTTP 403, that is Indeed blocking scripted access: the CLI reports `INDEED_BLOCKED`, keeps the LinkedIn results and skips Indeed for 24 hours (`--sources linkedin` skips it deliberately). Do not try to work around the block. `workflows/job-search.md` lists the other routes for Indeed, including reading saved job-alert emails:

```bash
npm run search-jobs -- alerts tmp/job-alerts --format plain
```

It accepts saved `.eml`, `.html`, `.mhtml` or `.txt` alert emails, deduplicates them, checks the application log and sends no request to the job board.

Retrieve one LinkedIn listing for quick triage:

```bash
npm run search-jobs -- detail 4430123456 --format plain
```

The search command combines the MIT-licensed `linkedin-search` CLI in `MadsLorentzen/ai-job-search` with `ts-jobspy`. Automated access may conflict with either platform's terms of service; use it only for personal, low-volume searches. Search output is a lead, not verified evidence. Open a selected URL in a browser and follow the normal import flow before analysis or resume work.

The command needs outbound network access. Inside a Codex sandbox it reports `NETWORK_DISABLED`: rerun with network permission there, or in a terminal with network access. No API key or proxy change is needed. JSON reports `meta.status` and a per-source status, so a failed source cannot be mistaken for a successful empty search.

### Employer And ATS Pages With Crawl4AI

Install the pinned Crawl4AI version and Chromium once, using an existing Python 3.10+:

```bash
npm run setup-crawl4ai
```

The installer creates `.venv-crawl4ai` and keeps browser downloads and caches in `.crawl4ai`; both are local runtime folders. Set `CRAWL4AI_PYTHON=/absolute/path/to/python3` before setup if automatic Python discovery fails. No LLM key or model download is needed.

Discover links and structured postings from a known employer page, or read one vacancy:

```bash
npm run search-jobs -- careers "https://company.example/careers/" --max-pages 1
npm run search-jobs -- careers "https://company.example/jobs/designer" --detail --format plain
npm run search-jobs -- careers "https://company.example/jobs/designer" "https://employer.example/jobs/content" --detail --format json
```

Start employer discovery with `--max-pages 1` (the default is 3; the range is 1–10). Discovery runs sequentially with a one-second interval and depth at most 2, respects robots.txt and follows only likely recruitment links on the seed origin. `--detail` accepts 1–5 explicit URLs and visits each once without expanding links. Cross-origin ATS URLs must be supplied explicitly in a later command.

JSON contains `results`, `remainingCandidates`, `discoveredLinks` and `pagesForReview`. A page without structured job data stays in `pagesForReview`; empty, sign-in and closed pages are kept for review rather than treated as open jobs; failed captures appear in `meta.warnings`. Crawler output is for discovery and quick reading: a selected posting still goes through capture and `import-job` before analysis. Browser capture is the normal source for `--browser-text`; when no browser is available, `careers "<url>" --detail --format plain` can supply the visible text of one known vacancy (`workflows/import-analysis.md`).

Run `npm run test:crawl4ai` after installation to check Chromium extraction against local synthetic pages. Standard `npm test` runs offline and does not need Crawl4AI.

This product includes software developed by UncleCode (https://x.com/unclecode) as part of the Crawl4AI project (https://github.com/unclecode/crawl4ai). See its [license and attribution requirement](https://github.com/unclecode/crawl4ai/blob/v0.9.3/LICENSE).

## Import A Job

For a job URL, open the page in a browser (Claude in Chrome or the built-in browser in Claude; the in-app browser in Codex), save the complete visible job-detail text without page navigation and unrelated content, then run:

```bash
npm run import-job -- "https://example.com/jobs/role" --browser-text "tmp/job-visible.txt"
```

`--browser-text` is mandatory for HTTP/HTTPS job URLs; URL-only import is disabled. If the browser cannot provide complete text, paste the visible description into a file and import that with the original URL.

For a new application, import produces:

- `job-posting.txt` with the complete cleaned posting;
- `job-analysis.md` with the Requirement Inventory, triage block, evidence cards and Resume Plan sections (`templates/evidence-analysis.md`);
- `workflow-state.json` with workflow version, phase, preferences, gates and check state.

Import also runs a read-only search of `application-log.md`. It checks both the normalized company and role and the canonical job URL, so a repost on another board is still surfaced. The log and older folders are never modified by this check. `--force` replaces the three control files together; inspect an existing folder before using it.

For an existing folder, run the same check explicitly:

```bash
npm run check-history -- "applications/2026-01-15-example-co-product-designer"
```

When a prior match is found, work stops until you choose whether to continue. Then the agent fills the Requirement Inventory and the `triage` block (`templates/triage.md`) and runs:

```bash
npm run triage -- "applications/2026-01-15-example-co-product-designer/job-analysis.md" --update-state
```

Triage resolves the knockouts and scores six 0–2 signals (core match, differentiator, seniority fit, freshness, competition, warm path). Tiers: **A** total ≥ 9 with a full core match, **B** ≥ 6, **C** ≥ 4 and fresh, otherwise **skip**. The tier sets the tailoring scope, time budget, cover-letter and outreach policy, and whether a cold read runs by default.

For A / B / C jobs the agent then writes an evidence card for every Must and Core requirement and checks the structure:

```bash
npm run find-evidence -- "adobe xd" "figma" "prototyp"
npm run check-analysis -- "applications/2026-01-15-example-co-product-designer/job-analysis.md"
```

`find-evidence` searches every fact module and flags recorded limits as `[boundary]`. `check-analysis` confirms the inventory, the cards and, with `--stage resume`, the Summary Map, the bullet plan and the Top-Third Gate; it checks structure, not judgement.

Folders created under workflow v1/v2 keep their `analysis-score` block; `npm run check-priority` still validates them (`templates/legacy/application-priority-scoring.md`).

## Build And Finalize A Resume

After the verdict and your yes, the agent copies the lane base, fills the Resume Plan in `job-analysis.md`, edits what the tier allows, then runs the checks:

```bash
npm run start-resume -- "applications/2026-01-15-example-co-product-designer"
npm run check-analysis -- "applications/2026-01-15-example-co-product-designer/job-analysis.md" --stage resume
npm run check-ats -- "applications/2026-01-15-example-co-product-designer/Alex Morgan-Product Designer-Example Co.html"
npm run verify-layout -- "applications/2026-01-15-example-co-product-designer/Alex Morgan-Product Designer-Example Co.html" -v
npm run export-pdf -- "applications/2026-01-15-example-co-product-designer/Alex Morgan-Product Designer-Example Co.html"
```

- **Top-Third Gate.** Six lines in the Resume Plan record the job location, the header location, the decisive requirements placed in Q1–Q2, the posting's own terms for them, the term the first entry shares with Q1–Q2, and a dated ten-second check of the rendered page. `check-analysis --stage resume` and `export-pdf` compare them with the posting, the plan and the HTML (`templates/evidence-analysis.md`, Part 5).
- **Header location.** The first contact item must be a value allowed by `workspace.config.json` → `headerLocation` for the job's city, or `<City, Prov> (Self-relocating)` / `Relocating to <City, Prov> in <Month>` for a job elsewhere. `verify-layout` checks it.
- **Layout.** `verify-layout` measures the page in Chrome's print layout, the same layout `export-pdf` prints, and reports line counts and page count. Without Chrome (or with `--estimate`) it falls back to an approximate Canvas estimate.
- **PDF.** `export-pdf` is fail-closed. It reruns the analysis, ATS and layout checks, requires the bundled Source Sans 3 fonts to be embedded as TrueType with no `Type 3` fonts (`pdffonts`; skipped with a warning when poppler is not installed), and on a one-page resume makes the top and bottom whitespace equal by moving only the application-local `@page resume` top margin, capped at the side margin on a loose page (`pdftoppm`). Lane bases are never adjusted.
- **Portfolio links.** Links to the hosts in `workspace.config.json` → `portfolio.hosts` get `utm_source=resume` (or `cover-letter`), `utm_medium=pdf`, `utm_campaign=<application folder>` and `utm_content=<page>`, set by `start-resume` and re-applied by `export-pdf`, so your site analytics can show which resume a visit came from (`npm run portfolio-campaigns`). Lane bases keep plain links.
- **Cold read.** Tier A resumes (and others on request) are read by a fresh reviewer that sees only the posting and the resume and reports the positioning, top three capabilities, noise and doubts; mismatches with the plan are fixed (`templates/cold-read.md`). It has no score and does not block export.

For a custom or multi-page template:

```bash
npm run verify-layout -- "applications/<folder>/<file>.html" -v --pages 2 --custom-template
```

Replace `2` with the declared target. Final output must pass ATS coverage, layout policy, PDF creation and the actual page-count check for the same target.

### Optional Compare Preview

Compare is non-blocking and generated only on request:

```bash
npm run compare -- "applications/<folder>/<file>.html"
```

## Cover Letter

A letter is written when the posting requires one, when you ask, or when the agent recommends a short one on a Tier A posting. The default is one Letter page, three body blocks and 160–260 body words: Mode A is a one-thread narrative in three paragraphs; Mode B is an opening, two or three contextual bullets and a close. The letter complements the resume and does not restate it.

The agent shows an outline first, drafts `cover-letter.md` from verified evidence, runs the humanizer skill on it, records the pass, and asks you to confirm the text:

```bash
npm run humanizer-gate -- stamp "applications/<folder>/cover-letter.md" --note "what the pass changed"
```

The record is bound to the letter's SHA-256, so any later edit needs a new humanizer pass and a new stamp. After your confirmation:

```bash
npm run cover-letter -- "applications/<folder>/cover-letter.md" --role "Role Title" --company "Company Name"
npm run verify-layout -- "applications/<folder>/cover-letter.html" -v
npm run export-pdf -- "applications/<folder>/cover-letter.html"
```

`cover-letter` and `export-pdf` refuse a letter without a matching humanizer record; there is no skip flag. If an application explicitly requires a different structure or length, add matching `--paragraphs`, `--min-words` and `--max-words` options to the render command. Use `--template path/to/template.html` for a compatible custom cover-letter template.

## All Commands

| Command | Purpose |
| --- | --- |
| `npm run doctor` | Check workspace readiness and first-run state |
| `npm run check:scripts` | Syntax-check every registered helper script |
| `npm test` | Run workflow regression tests |
| `npm run audit` | Run syntax checks, regression tests and doctor together |
| `npm run search-jobs -- …` | `search` job boards, read one LinkedIn `detail`, `screen` leads by experience level, read saved `alerts`, or use `careers` for employer/ATS pages |
| `npm run setup-crawl4ai` | Install the isolated Crawl4AI runtime and Chromium |
| `npm run test:crawl4ai` | Check installed Chromium against local synthetic job pages |
| `npm run import-job -- …` | Create or import a job folder |
| `npm run check-history -- …` | Read-only prior-application and repost check |
| `npm run triage -- …` | Validate the triage block, compute tier and effort policy, update state |
| `npm run find-evidence -- …` | Search every fact module for evidence terms, with headings and `[boundary]` flags (read-only) |
| `npm run check-analysis -- …` | Check the requirement inventory, evidence cards and (with `--stage resume`) the Summary Map, bullet plan and Top-Third Gate |
| `npm run start-resume -- …` | Copy the triaged lane base into an application folder with the standard filename |
| `npm run check-ats -- …` | Verify reviewed Must Use keyword coverage |
| `npm run verify-layout -- …` | Check page count, line counts, header location and layout policy |
| `npm run compare -- …` | Generate the optional base-vs-target preview |
| `npm run humanizer-gate -- …` | Record or check the humanizer pass for a cover letter |
| `npm run cover-letter -- …` | Render confirmed cover-letter Markdown |
| `npm run export-pdf -- …` | Export verified HTML to PDF |
| `npm run funnel` | Conversion by lane, channel, posting age, tier, warm contact and month (read-only) |
| `npm run portfolio-campaigns -- …` | List each application's portfolio-link `utm_campaign` with company, role, tier and stage |
| `npm run mail-scan -- …` | Read recent messages from the mailboxes in `workspace.config.json` → `mail.accounts` (macOS Mail) when you ask the agent to reconcile the application log |
| `npm run check-priority -- …` | Legacy: validate a v1/v2 priority score |
| `npm run serve` | Preview workspace files at `http://localhost:8000/` |

Run commands from this workspace root with the Node version declared in `package.json`. `npm run serve` binds to `127.0.0.1` and serves the current workspace directory; stop it after previewing.

## Confirmation And Tracking Rules

Only two default gates block progress:

1. the verdict reply after analysis, which asks whether to tailor the resume (skipped when you already asked for tailoring);
2. cover-letter text confirmation before its HTML/PDF.

The history check is mandatory before triage; your input is needed only when a prior match is found. Section plans, compare previews and application-log handling are not extra gates. The log changes only when you request tracking or provide a status. A generated PDF never means `Submitted`. Outreach messages are drafted, never sent, by the agent.

## Selective Fact Reading

The agent starts with `master/master-data/00-index.md` and the matching `evidence-map.md` rows, then runs `npm run find-evidence` so every module is searched, and opens only the matched headings. The search is complete; the reading is selective. Source file and heading anchors are recorded instead of copying long fact passages.

## Private Data

Keep facts, applications, generated files, notes and private rules private. `.private-rules.md`, `applications/`, `reports/` and `tmp/` are git-ignored, but the fact base, the lane bases and `workspace.config.json` are ordinary tracked files: if you keep your workspace under version control, use a private repository, and never push a filled workspace to a public one.
