# Import, Triage And Analysis Phase (workflow v3)

Read this file for job capture, import, triage and fit analysis. Order: capture → import → history check → requirement inventory → triage → evidence cards → analysis check → verdict reply that asks whether to tailor the resume (Reply Contract in the root `AGENTS.md`).

Purpose (`AGENTS.md`, The One Goal: An Interview): the analysis exists to answer whether this application can win an interview, what would win it and what would most likely screen it out. Every step serves that answer; a step that cannot change it is kept short.

The requirement and evidence method is `templates/evidence-analysis.md` (Parts 1–2). Every analysed job (Tiers A, B and C) gets an evidence card for each Must and Core requirement.

## Inputs

- Original job URL plus complete visible job text, or a pasted/local description
- `master/master-data/00-index.md`, `evidence-map.md` and `npm run find-evidence` for retrieval; detailed modules only at the matched headings
- `templates/evidence-analysis.md`, `templates/triage.md` and `.private-rules.md`
- The lane base chosen at triage: `base/lanes/<lane>/index.html` (approved wording, not the search boundary)
- `application-log.md` and the other application folders, read-only for the history check

## Capture And Import

For every HTTP/HTTPS job link, browser-visible text is mandatory. Open the official posting in a browser tool (whichever the agent's app provides), capture the main job text, remove page chrome, save it to a temporary text file, then run:

```bash
npm run import-job -- "https://example.com/jobs/role" --browser-text "/tmp/job-visible.txt"
```

Without a browser, `npm run search-jobs -- careers "<url>" --detail --format plain` (local Crawl4AI) can supply the visible text. Do not use a summarizing fetch tool: it returns a summary, not the posting. URL-only import is disabled. If none of these give the full text, ask the user to paste it and import that text with the original URL. `--force` replaces `job-posting.txt`, `job-analysis.md` and `workflow-state.json` together; inspect the folder first.

The capture must keep the whole posting, including the intro, benefits or schedule, application instructions and footer: requirements hide there (`templates/evidence-analysis.md` §1.1). If the page splits the posting across tabs or expanders, capture all of them.

The folder returned by import is the active application. Read only that folder unless the user asks for a comparison. Folders created before v3 keep their own schema (v1/v2 `analysis-score`, `check-priority`); v3 folders without an `<!-- evidence-analysis: N -->` marker keep their Evidence And Placement Matrix. Do not migrate either.

## History Check

Import runs a read-only check against `application-log.md` (submitted jobs) and against every analysed job the log does not cover: other `applications/` folders and `applications/analysis-only-records/` (exact URL, normalized company + role, same-company similar role). Each match carries `source` (`log`, `folder` or `analysis-record`); folder matches show `Analysed (stage …, Tier …); not in application log` and the folder path. A URL match needs a job ID in the URL (Indeed `jk`/`vjk`, ADP `jobId`, a numeric path) or the same company, so shared listing pages do not match. For an older folder run `npm run check-history -- "applications/{folder}"` and refresh the `history-check` block.

- No match: continue.
- Any match: stop, show the prior date, status and resume path or folder (say whether it was submitted or only analysed), and ask whether to continue. Record `continue` or `stop` in `userDecision`. Never infer a decision from a request to analyze.
- Do not edit the log or historical folders.

## Requirement Inventory (every job, before triage)

Fill `## Requirement Inventory` in `job-analysis.md` (`templates/evidence-analysis.md`, Part 1):

1. Read `job-posting.txt` from top to bottom and record the posting's own section headings in `Sections scanned`.
2. Split every condition that can be judged on its own into a row R1, R2 …; keep AND/OR, minimums and levels exactly; merge repeats.
3. Classify each row: level `Must / Core / Should / Verify`, kind `capability / eligibility / application`.
4. List the conditions found outside the requirements list. For a loose posting, say which mandatory phrases the Musts came from.
5. Name the two to four screening-decisive rows on the Role Snapshot line "Top screening requirements" (`templates/evidence-analysis.md` §1.5): the rows the first screen will most likely be decided on.

This takes a few minutes and feeds the knockouts, so it is done for every job, including jobs that end as `skip`.

## Triage (every job, about five minutes)

Fill the `triage` block in `job-analysis.md` using `templates/triage.md`: lane, seven knockouts, six 0–2 signals with specific reasons, `postedDate`, `applicantSignal` and `plannedChannel`. Read the Requirement Inventory and the fact index only; take knockouts from inventory rows wherever they appeared in the posting.

```bash
npm run triage -- "applications/{folder}/job-analysis.md" --update-state
```

The command validates the history check, checks freshness against the posting date, computes the tier and writes `triage`, `tracking`, `template.lane` and the tailoring mode into `workflow-state.json`.

- **skip:** tell the user the reason in one or two lines and stop. Do not research, write evidence cards or draft. A user override is recorded in the block (`userOverride`, `overrideReason`) and is capped at Tier C.
- **A / B / C:** continue with the evidence cards below. Ask a knockout question only when a material fact is unknown and the user can answer it (for example a licence date); leave employer policy as `Verify`.

## Evidence Cards (Tiers A, B and C)

Truth rules in `.private-rules.md` apply at every tier: only verified facts, formal titles and dates unchanged, gaps stay visible.

| Tier | Role Snapshot and company context | Evidence cards | Compact Checks | ATS Keywords |
| --- | --- | --- | --- | --- |
| A | yes; read the employer site and the product the role supports (record source and date) | every Must, Core and Should capability row | all other rows | full |
| B | yes; at most five minutes on the employer site | every Must and Core capability row | all other rows | full |
| C | yes; use the posting's own About text | every Must and Core capability row | all other rows | Must Use and Unsupported only |

For each required row, follow `templates/evidence-analysis.md` Part 2:

1. **Hiring purpose** from the posting and the company context.
2. **Search every source**: the matching `evidence-map.md` rows (including boundary rows), then `npm run find-evidence -- "<term>" "<synonym>" …` across all fact modules, then the matched sections only. Do not stop at the lane base or the first match; awards, applied projects and user-confirmed skill notes count.
3. **Candidates**: every distinct piece of evidence, one line each, with source and ownership limits.
4. **Choice**: the primary (and at most one support) that best proves the requirement to this employer, with the reason the others are backup or unused.
5. **Strength**: direct, partial, transferable or gap. Partial and transferable rows get a Bridge line (what is missing, nearest evidence, why it transfers, the limit, what the resume may and must not say).
5a. **Restricted evidence** (`templates/evidence-analysis.md` §2.5a): compare the best unrestricted and the best restricted candidate. Record `not needed`, `stronger` or `only`, and for the last two the placement (resume / cover letter / omit) with the reason. Evidence the private rules mark as outdated never counts as current evidence. The lanes listed in `restrictedExperience.exemptLanes` (`workspace.config.json`) are the standing exception. When the candidate has no restricted experience, the line is always `not needed`.
6. **Proves**: the recruiter-facing value and its evidence type.

Rows without a card go into Compact Checks (eligibility, application, Should rows at B/C, Verify).

Then:

- Count Must and Core capability rows by strength and fill the Coverage line.
- Re-check triage against the cards. If the central work turns out only partial or transferable, or a hard screen is a gap (named credential or licence, or a firm minimum of years the candidate does not meet; with the entry-level gate on, any required minimum of 3+ years), update the triage block, rerun `npm run triage`, and state the change in the verdict.
- Write the Role Snapshot line "Interview case" (`templates/evidence-analysis.md`, After the cards): `win` (the decisive rows met, at what strength, plus any differentiator a typical applicant lacks) and `screen-out` (the most likely reason for rejection at the screen and what the resume does about it). A decisive row that is a gap or only transferable is a triage matter: re-check `coreMatch` as above.
- Fill ATS Keywords from the cards: supported Must Use terms come from direct or partial rows; terms from gap rows go to Unsupported / Do Not Use.
- Run the structure check and fix what it reports:

```bash
npm run check-analysis -- "applications/{folder}/job-analysis.md"
```

The `## Resume Plan` (Summary Map, Entry And Bullet Plan) is filled only after the user says yes to tailoring (`workflows/resume-finalize.md`).

## Evidence Integrity And Updates

Unsupported requirements remain gaps and never enter the resume. If a missing requirement could change the tier or the plan, ask one focused evidence question. When the user answers with a concrete reusable fact:

1. update the most specific module named by `00-index.md`;
2. update the matching `evidence-map.md` entry;
3. record the update in `job-analysis.md` and redo the affected card;
4. tell the user what became durable.

Facts volunteered outside such a question need the user's confirmation before they are saved.

## Verdict Reply And Tailoring Question (all tiers)

End the analysis with the Reply Contract block in the root `AGENTS.md`, written in the user's language: the verdict (Apply / Worth a try / Do not apply) with tier and lane, the Must/Core coverage line from the cards, 2–3 matches, 1–2 gaps (name the bridge for a transferable row; name any row that needs restricted evidence and where it will go), any fact the user must confirm, and the question "Tailor the resume for this job?". Add the cover-letter question only when the posting requires a letter. Then stop and wait.

- The verdict is a judgement about the interview, built from the interview case: the match lines lead with the screening-decisive rows and the evidence chosen for them (the `win`), and the first gap line is the `screen-out` reason. Do not pad the block with rows that will not affect the screen.
- Verdict wording: Tier A/B → Apply; Tier C → Worth a try (with little effort); skip → Do not apply + the knockout or reason (no coverage line; no cards were written). When no honest `win` can be written, the wording is at most "Worth a try", whatever the tier.
- A standing rule that clearly lowers the interview chance for this job (for example a decisive row that only restricted experience covers, under the keep-it-off default) goes on the "Needs your confirmation" line with the cost and the alternative (`AGENTS.md`, The One Goal).
- If the user's request already asked for tailoring, show the same block and continue to `workflows/resume-finalize.md` without waiting (not for `skip`). Record `analysisConfirmation: waived` with the user's wording.
- The reply contains no interview, networking, outreach, portfolio, salary or career advice. The cards, Summary Map and bullet plan stay in `job-analysis.md`; mention them only if the user asks.
- A yes to the question is the analysis confirmation (`analysisConfirmation: confirmed`, stage `analysis-confirmed`).

## State

`workflow-state.json` stages for v3: `imported` → (`analysis-confirmed` for Tier A) → `resume-drafted` → `resume-exported`. Treat state as an index; verify important claims against the actual files.
