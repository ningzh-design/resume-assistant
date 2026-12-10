# Resume Assistant Workflow Reference

Use this standalone fallback only when a workspace has no complete local `AGENTS.md`. Do not load it in addition to a complete local phase router. Where a command below does not exist in the workspace, do the step by hand and say so.

## Purpose

Find a small set of current job leads when requested, decide which postings deserve effort, then create truthful, job-specific English resumes from a complete posting, a reusable fact base and a lane base resume. Optional outputs include cover letters, compare previews and application tracking. One criterion ranks above the rest: whether this employer invites the candidate to an interview.

## Invariants

- Use verified facts only; never invent or upgrade history, evidence, credentials, metrics, status or authorization.
- The resume lives in the workspace. Never ask the user to upload one.
- Preserve user edits and keep each job under one `applications/{yyyy-mm-dd-company-role}/` folder.
- Never edit a lane base or shared base HTML/CSS for one application.
- Respect the declared template and page target; the starter default is one North American Letter page.
- Use semantic selectable text and real links; explain ATS risk for visually complex layouts.
- Read one active application by default; do not scan or bulk-migrate historical folders.
- Never send applications, emails or messages; draft them.

## Setup

Before the first job, build a truthful modular fact base and the lane base resumes (`base/lanes/<lane>/index.html`). Start from an existing resume, confirmed work history, intake answers or a custom-template reference. Use `master/master-data/00-index.md` as the authoritative router. Copy `private-rules.example.md` to `.private-rules.md`, edit `workspace.config.json`, and create the search-directions files from `templates/job-search-directions-template.md`.

Treat working copies as private. Do not publish filled facts, contacts, application records, imported postings, generated documents or private rules.

## Search

When the user asks to find jobs, run one search direction per batch from the user's `reports/job-search-query-library.md`, keep it personal and low-volume, and present a triaged shortlist in chat. Treat results as leads, do not create application files, record the batch date in `reports/job-search-rotation.md`, and wait for the user to select a posting.

## Capture And Import

For every HTTP/HTTPS job URL, open the page in the browser, capture the complete visible job-detail text, remove page chrome and import the original URL with `--browser-text`. URL-only import is forbidden. If capture is incomplete, ask for pasted visible text.

Application folders hold:

- `job-posting.txt`: the complete cleaned posting;
- `job-analysis.md`: Requirement Inventory, triage block, evidence cards and Resume Plan;
- `workflow-state.json`: source, stage, decisions, template target, checks and outputs.

Older folders with another schema remain supported and are not migrated.

## History Check

Before analysis, compare the current URL, company and role against `application-log.md` with the read-only checker (`npm run check-history -- "applications/{folder}"`; new imports record it automatically). Continue when no match exists. When a prior match exists, show the date, status, URL and stored resume or folder, then require an explicit stop/continue decision. The check never authorizes edits to the log or historical files.

## Inventory, Triage And Evidence

1. **Requirement Inventory.** Read the whole posting and number every condition (R1, R2 …) with a level (Must / Core / Should / Verify) and a kind (capability / eligibility / application). Name the two to four rows the first screen will be decided on.
2. **Triage** (about five minutes): resolve the knockouts, score the six signals (core match, differentiator, seniority fit, freshness, competition, warm path) and run `npm run triage -- "applications/{folder}/job-analysis.md" --update-state`. Tier A = full tailoring and a cold read; B = targeted edits; C = light reuse while fresh; skip = stop and give the reason.
3. **Evidence cards** (tiers A, B, C) for every Must and Core capability row: search every fact module (`npm run find-evidence -- "<term>" …`), list all candidates, choose the evidence that best proves the requirement to this employer, and mark it direct / partial / transferable / gap. For partial or transferable evidence write the bridge and its limit. Gaps stay explicit.
4. Run `npm run check-analysis -- "applications/{folder}/job-analysis.md"`.

When a focused evidence question produces a reusable confirmed fact, update the most specific module and the evidence-map entry, record it and report it. Confirm volunteered durable facts outside that flow.

## Verdict And Gates

Reply in the user's language with a short verdict block only: verdict (apply / worth a try / do not apply) with tier and lane; Must-have counts by strength; the 2–3 decisive matches with the chosen evidence; 1–2 gaps, the likeliest screen-out reason first; facts the user must confirm; then the question whether to tailor the resume. No other advice.

Unless explicitly waived:

1. The tailoring question after the verdict (skipped when the user already asked for tailoring; `skip` always stops).
2. Confirmation of `cover-letter.md` before rendering cover-letter HTML/PDF.

Compare is optional and non-blocking. Application-log work requires explicit tracking intent or a supplied status.

## Tailor And Validate

Copy the triaged lane base with `npm run start-resume -- "applications/{folder}"`. Before editing, record in the Resume Plan:

- the **Summary Map**: each supported Must and Core row mapped to a qualification line with its own proof phrase; never cover a gap;
- the **Entry And Bullet Plan**: an entry claim per entry and, for every bullet, its role, the rows it covers and a specific reader takeaway; a lead bullet first, later bullets building on it;
- the **Top-Third Gate**: job location, header location, the decisive rows placed in the first two qualification lines, the posting's own terms for them, the term the first entry shares with those lines, and a dated ten-second check of the rendered page.

Edit within the tier's scope from confirmed evidence only. Preserve formal employers, titles, dates, locations, semantic structure and real links. Follow the line counts in `.private-rules.md`. Apply `$humanizer` to changed prose under the workspace guardrails, then recheck facts and keywords.

Run:

```bash
npm run check-analysis -- "applications/{folder}/job-analysis.md" --stage resume
npm run check-ats -- "applications/{folder}/{file}.html"
npm run verify-layout -- "applications/{folder}/{file}.html" -v
npm run export-pdf -- "applications/{folder}/{file}.html"
```

For overflow, replace the weakest or longest bullet with a shorter complete contribution, merge or remove the least relevant entry, and only then tighten application-local gaps within the allowed set. Never clip or hide content, reduce global font size or side padding, or silently change the page target.

Export is fail-closed: it reruns the checks, verifies embedded fonts and balances top and bottom whitespace on a one-page resume. Confirm the PDF exists, has the declared page count and selectable text, and shows the right employer and role. For Tier A, have a fresh reader who sees only the posting and the resume report what the page communicates, and fix mismatches with the plan.

Generate compare only when requested:

```bash
npm run compare -- "applications/{folder}/{file}.html"
```

## Cover Letter

Write one when required, requested, or clearly useful on a Tier A posting. The letter complements the resume and does not restate it. Default: one Letter page, three body blocks, 160–260 body words, as a one-thread narrative (Mode A) or an opening, two or three contextual bullets and a close (Mode B). Show an outline first. Open with a direct hook rather than "I am applying for…", keep at least one concrete verified stake in the proof, and end with a short forward-looking close.

Run `$humanizer` on every letter after it is written, then record the pass:

```bash
npm run humanizer-gate -- stamp "applications/{folder}/cover-letter.md" --note "what changed"
```

Any later edit needs a new pass and a new stamp. After the user confirms the text:

```bash
npm run cover-letter -- "applications/{folder}/cover-letter.md" --role "Role Title" --company "Company Name"
npm run verify-layout -- "applications/{folder}/cover-letter.html" -v
npm run export-pdf -- "applications/{folder}/cover-letter.html"
```

Match explicit format overrides with renderer options and verify names, evidence, links, layout, PDF path and actual page count.

## Application Log And Delivery

Update tracking only from explicit intent or status and never infer `Submitted`. Preserve manual edits and make the narrow authorized update. `npm run funnel` summarizes outcomes by lane, channel, posting age and tier for review.

Report the tier and lane base, the application URL, the files produced, check results and page count, what changed, and remaining factual risks.
