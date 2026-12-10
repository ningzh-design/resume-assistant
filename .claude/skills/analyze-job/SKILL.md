---
name: analyze-job
description: Analyze one job posting in the Resume Assistant workspace and say whether to apply. Use when the user gives a job URL or pasted posting and asks to analyze it, whether it is a fit, whether it is worth applying, or "should I apply".
argument-hint: <job URL or pasted posting>
model: opus
effort: high
---

# Analyze a job

Rules: root `CLAUDE.md`, the Reply Contract in the root `AGENTS.md`, `starter-workspace/AGENTS.md`, `starter-workspace/workflows/import-analysis.md` and `starter-workspace/templates/evidence-analysis.md` (Parts 1–2). The workspace already holds the candidate's facts and resumes; never ask for a resume upload. Script paths below are relative to `starter-workspace/`.

1. **Capture the posting.** Open the official posting in a browser (Claude in Chrome or the built-in browser), read the page text, and save the whole job-detail text (intro, duties, requirements, schedule or pay, application instructions, footer; expand any tabs) to `starter-workspace/tmp/<company>-<role>-visible.txt`. Without a browser, run `npm --prefix starter-workspace run search-jobs -- careers "<url>" --detail --format plain`. If both fail, ask the user to paste the posting. Do not use WebFetch for the text.
2. **Import.** `npm --prefix starter-workspace run import-job -- "<url>" --browser-text "tmp/<file>.txt"` (for pasted text without a URL, save it to a file and import that file). Note the folder it prints.
3. **History check.** If the import reports a prior match (a logged application, or an analysed folder or analysis-only record not in the log), show the date, status and resume path or folder, say whether it was submitted or only analysed, and ask whether to continue. Stop until the user answers.
**The one goal** (`starter-workspace/AGENTS.md`, The One Goal: An Interview): the analysis answers whether this application can win an interview, what would win it and what would most likely screen it out. Judge every step by that.

4. **Requirement Inventory.** Read `job-posting.txt` from top to bottom. In `applications/<folder>/job-analysis.md`, list the posting's sections, then one row per condition (R1, R2 …) with a short quote, where it appears, level (Must / Core / Should / Verify) and kind (capability / eligibility / application). Look for conditions outside the requirements list (title, intro, schedule, application instructions, footer), and derive Musts from mandatory wording when the posting is loose. Name the two to four screening-decisive rows on the Role Snapshot line "Top screening requirements" (`evidence-analysis.md` §1.5).
5. **Triage.** Fill the `triage` block using `starter-workspace/templates/triage.md` and the inventory, then run `npm --prefix starter-workspace run triage -- "applications/<folder>/job-analysis.md" --update-state`. For `skip`, reply with the reason and stop.
6. **Evidence cards** (Tiers A/B/C) for every Must and Core capability row (Tier A: also Should). Fill in the company context in the Role Snapshot first. For each row:
   - search every source: the `evidence-map.md` rows (including boundary rows), then `npm --prefix starter-workspace run find-evidence -- "<term>" "<synonym>" …`, then open only the matched headings. Do not stop at the lane base or the first match.
   - list every distinct candidate (work, co-op, client and independent projects, academic work, awards, credentials, user-confirmed skills) with its source;
   - choose the primary evidence that best proves the requirement to this employer (directness, fit with the company's domain, users and setting, ownership, proof of use, cost), and say why the others are backup;
   - set the strength (direct / partial / transferable / gap). For partial or transferable, write the bridge: what is missing → nearest evidence → why it transfers → limit → what the resume may and must not say.
   Put every other row in Compact Checks. List Must/Core gaps under Missing Or Risky Requirements. Fill ATS Keywords from the cards. Write the Role Snapshot line "Interview case": `win` (decisive rows met + any differentiator) and `screen-out` (the most likely rejection reason and what the resume does about it). If a card changes `coreMatch` or reveals a hard-screen gap, update the triage block and rerun triage.
7. **Check.** `npm --prefix starter-workspace run check-analysis -- "applications/<folder>/job-analysis.md"`; fix what it reports.
8. **Reply with the verdict block only** (Reply Contract), in the user's language: the verdict with tier and lane, the Must-haves line (Must/Core counts by strength), 2–3 matches led by the screening-decisive rows (the `win`), 1–2 gaps with the `screen-out` reason first (and the bridge for a transferable row), facts to confirm plus any standing rule that costs interview chance on this job, then "Tailor the resume for this job?". Add the cover-letter question only if the posting requires a letter.
   - If the user already asked for tailoring, continue with the `tailor-resume` steps instead of asking.
   - No interview, networking, outreach, portfolio, salary or career advice.
