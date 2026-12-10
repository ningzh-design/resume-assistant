---
name: resume-assistant
description: Find current job leads and tailor verified, job-specific English resumes and cover letters from a Resume Assistant workspace. Use for low-volume job search, job capture, triage and analysis, target resume HTML/CSS, ATS and layout checks, PDFs, cover letters, application tracking, reusable facts, or workspace setup without inventing experience.
---

# Resume Assistant

## Instruction Loading

1. Look for local `AGENTS.md` files: the folder root (Reply Contract) and `starter-workspace/AGENTS.md` or the workspace's own `AGENTS.md` (working rules and phase router).
2. If local instructions exist, follow their phase router. Do not also load `references/resume-assistant-workflow.md` by default.
3. Open the fallback reference only when local instructions are absent or incomplete, or explicitly route to it.
4. If a local `.private-rules.md` exists, read it for resume and letter writing and keep it private.
5. Load only the files needed for the active phase; do not front-load the whole workflow.

## Core Contract

- **One goal.** Analysis and tailoring are judged by whether this employer invites the candidate to an interview. Coverage, records and passing checks are means. Verified facts are the boundary.
- Use verified candidate facts only. Never invent or upgrade employers, titles, dates, locations, tools, credentials, metrics, outcomes, seniority, work authorization, or application status.
- The resume already exists in the workspace (fact base, lane bases, application folders). Never ask the user to upload, attach or paste one.
- Treat automated search output as discovery leads only; keep job-board use personal and low-volume. Search one direction per batch, using the directions in the user's `reports/job-search-query-library.md`.
- Preserve user edits. Keep job-specific files under one active `applications/{yyyy-mm-dd-company-role}/` folder; never edit a lane base or the shared CSS for one job.
- For HTTP/HTTPS job URLs, capture the complete visible job-detail text through the browser and import the original URL with `--browser-text`. URL-only import is not allowed.
- Before analysis, run the workspace's read-only history check; a prior match requires an explicit stop/continue decision and never authorizes a log write.
- Every imported job gets a full-text Requirement Inventory and a triage (`npm run triage`) before any drafting. The tier sets the effort: A = full tailoring and a cold read; B = targeted edits; C = light reuse; skip = stop and say why.
- At tiers A, B and C every Must and Core requirement gets an evidence card: all candidates found with `npm run find-evidence`, the choice for this employer, its strength, and a bridge for partial or transferable evidence. Unsupported requirements remain explicit gaps.
- Tailoring starts from the triaged lane base (`npm run start-resume`) and from a recorded plan: Summary Map, Entry And Bullet Plan and Top-Third Gate. The top third of the page must show the screening-decisive requirements.
- Respect the workspace's declared template and page target. The starter default is one North American Letter page in the bundled Source Sans 3 fonts; line counts and other standing preferences come from `.private-rules.md`.
- Run `check-analysis`, `check-ats`, `verify-layout` and `export-pdf` against the same declared target. Never clip or hide content, shrink global fonts or change the page target to force a pass.
- Cover letters complement the resume and never restate it: one Letter page, three body blocks, 160–260 body words, outline first. Run `$humanizer` on every letter after writing and before rendering, and record it with `npm run humanizer-gate -- stamp`; the render and export commands refuse a letter without a matching record.

## Gates And Replies

Two gates apply unless explicitly waived:

1. The verdict reply after analysis, which ends by asking whether to tailor the resume (skipped when the user already asked for tailoring; never skipped into tailoring for `skip`).
2. Confirmation of the cover-letter text before rendering HTML/PDF.

The analysis reply is the short verdict block of the Reply Contract and nothing else: verdict with tier and lane, Must-have coverage, decisive matches, the most likely screen-out reason, facts to confirm. Add no interview, networking, portfolio, salary or career advice unless asked. Compare previews are optional and non-blocking. Update application tracking only from explicit user intent or status; never infer `Submitted`. Never send applications, emails or messages.

## Standard Route

1. Complete setup when `npm run doctor` reports starter placeholders or the fact base, lane bases, `.private-rules.md`, `workspace.config.json` or search-directions files are missing (`FIRST-TIME-SETUP.md`).
2. When job discovery is requested, run one direction's batch and stop at a triaged shortlist.
3. Capture and import the selected posting into one active application folder; resolve the history check.
4. Write the Requirement Inventory, run triage, write evidence cards for A/B/C, run `check-analysis`, and reply with the verdict.
5. On a yes: copy the lane base, record the plan and the Top-Third Gate, and edit within the tier's scope from verified evidence.
6. Humanize changed prose, run the analysis, ATS and layout checks, run the cold read for Tier A, export the PDF and verify the actual page count.
7. If a letter is needed: outline, draft, humanizer pass and stamp, confirmation, render, verify, export.
8. Update tracking only from explicit intent or status.

## Delivery

Report in a few lines: tier and lane base used, the job's application URL, the files produced, what changed, check results and page count, remaining gaps, and any standing rule that cost interview chance on this job with the alternative for the user to decide.
