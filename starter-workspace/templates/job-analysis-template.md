# Job Analysis - {{COMPANY}} {{ROLE}}

<!-- workflow-version: 3 -->
<!-- evidence-analysis: 2 -->

## Status

- State file: `workflow-state.json`; stage: imported
- Order: Requirement Inventory → Triage (`npm run triage -- "{{TASK_DIR}}/job-analysis.md" --update-state`) → Evidence Analysis → `npm run check-analysis -- "{{TASK_DIR}}/job-analysis.md"` → verdict reply. Standard: `templates/evidence-analysis.md`
- Depth after triage: evidence cards for every Must and Core capability row at Tiers A, B and C (Tier A also Should rows); skip = stop after triage
- Chat reply after analysis: the verdict block from the Reply Contract in the root `AGENTS.md`, in the user's language, ending with "Tailor the resume for this job?"; no interview, outreach or portfolio advice
- Job source file: `job-posting.txt` (read it for triage and analysis; later phases use this file instead)

## Job Source

- Original source: {{SOURCE}}
- Final source URL: {{FINAL_URL}}
- Source type: {{SOURCE_TYPE}}
- Captured via: {{FETCHED_VIA}}
- Captured date: {{APPLICATION_DATE}}
- Application folder: `{{TASK_DIR}}/`
- Source SHA-256: `{{SOURCE_SHA256}}`
- Extraction status: {{EXTRACTION_STATUS}}

## Job Posting Information

- Company: {{COMPANY}}
- Job title: {{ROLE}}
- Location: {{LOCATION}}
- Workplace type: {{WORKPLACE_TYPE}}
- Employment type: {{EMPLOYMENT_TYPE}}
- Salary / pay range: {{SALARY}}
- Date posted: {{DATE_POSTED}}
- Valid through / closing date: {{VALID_THROUGH}}
- Seniority level: {{SENIORITY}}
- Job function: {{JOB_FUNCTION}}
- Industry: {{INDUSTRY}}

## Extraction Notes

{{EXTRACTION_NOTES}}

## Historical Application Check

Read-only check against `application-log.md`. If `matches` is non-empty, stop and ask the user whether to continue; set `userDecision` to `continue` or `stop`. `pending` cannot pass triage.

```history-check
{{HISTORY_CHECK_JSON}}
```

## Requirement Inventory

Every tier, before triage. Read the whole of `job-posting.txt`, not only the requirements list (`templates/evidence-analysis.md`, Part 1). One row per condition that can be judged on its own; keep AND/OR, minimums and levels exactly.

- Sections scanned: TODO (the posting's own headings, in order)
- Conditions found outside the requirements list: TODO (R# + where) / none
- Posting style: structured / loose (Musts derived from: TODO)

| ID | Requirement (short quote) | Where | Level | Kind |
| --- | --- | --- | --- | --- |
| R1 | TODO | TODO | Must / Core / Should / Verify | capability / eligibility / application |

## Triage

Five-minute screen before any writing. Follow `templates/triage.md`. Use the Requirement Inventory, `.private-rules.md` and `master/master-data/00-index.md` only; do not open detailed fact modules yet. Knockouts come from the inventory, including conditions found outside the requirements list. Every reason must be specific (a posting quote, a fact-file name or an observation). Unknown knockouts are resolved by reading the posting again or asking the user, never by guessing.

```triage
{
  "version": 1,
  "lane": "TODO: ai-product | learning-content | design-comms | ip-analysis",
  "knockouts": {
    "postingClosed": null,
    "frenchRequired": null,
    "citizenshipOrClearance": null,
    "driverLicenceOrVehicle": null,
    "workAuthorization": null,
    "locationInfeasible": null,
    "directExperienceGap": null
  },
  "knockoutNotes": "",
  "signals": {
    "coreMatch": { "score": null, "reason": "TODO" },
    "differentiator": { "score": null, "reason": "TODO" },
    "seniorityFit": { "score": null, "reason": "TODO" },
    "freshness": { "score": null, "reason": "TODO" },
    "competition": { "score": null, "reason": "TODO" },
    "warmPath": { "score": null, "reason": "TODO" }
  },
  "postedDate": {{POSTED_DATE_JSON}},
  "applicantSignal": "",
  "plannedChannel": null,
  "userOverride": false,
  "overrideReason": ""
}
```

Triage result (copy from the command output): lane / total / tier / policy.

## Role Snapshot

All tiers. Six short lines, no essays. They carry the answer to the one question behind the analysis: can this application win an interview, with what, and what would screen it out.

- Company context (source): industry, product or service, who the role serves, team and stage. Used to choose evidence. Tier A reads the employer site; Tier B at most five minutes; Tier C uses the posting's own About text.
- What this hire must deliver in the first months (JD-explicit or inferred + basis):
- Top screening requirements (the 2–4 screening-decisive rows, R# + quote + why the screen turns on them; `templates/evidence-analysis.md` §1.5):
- Differentiator to lead with (from `.private-rules.md`, Differentiators; for example AI tools / a second language / shipped product / campaign), or none:
- Biggest gap and how the resume handles it (state it, bridge it, or leave it):
- Interview case (after the cards) — win: why this employer would interview the candidate (decisive rows met + differentiator) · screen-out: the most likely reason for rejection at the screen and what the resume does about it:

## Evidence Analysis

Tiers A, B and C (`templates/evidence-analysis.md`, Part 2). One card per Must and Core capability row (Tier A: also Should capability rows). Search every fact module with `npm run find-evidence -- "<term>" "<synonym>"`, list every distinct candidate, then choose. Rows without a card go into Compact Checks.

### R1 · TODO short name · Must
- Hiring purpose: TODO (JD / inferred from … / unknown)
- Search: TODO (evidence-map rows; find-evidence terms)
- Candidates:
  - E1 TODO — action + deliverable + who it served · file § heading · direct / partial / transferable · type
- Choice: TODO — primary (and support), why it fits this employer better than the other candidates
- Strength: TODO direct / partial / transferable / gap
- Bridge: — (partial or transferable: gap → nearest evidence → why it transfers → limit → resume may say / must not say)
- Restricted evidence: not needed / stronger (how) → resume / cover letter / omit / only (why) → resume / cover letter / omit
- Proves: TODO (confirmed result / confirmed use / design intent / unknown + source)

### Compact Checks

| ID | Status | Evidence or fact (source) | Handled by |
| --- | --- | --- | --- |
| R2 | met / partial / gap / verify / n/a | TODO | header / Education / Certification / application form / cover letter / not on resume |

Coverage (Must and Core capability rows): TODO total · direct · partial · transferable · gap. Triage revised after the cards: no / yes (signal, old → new, reason).

## ATS Keywords

### Must Use

- TODO: reviewed, supported keywords that must appear naturally (full tailoring).

### Should Use

{{SUGGESTED_KEYWORDS}}

### Optional

- TODO: low-priority synonyms only when natural.

### Unsupported / Do Not Use

- TODO: tools, credentials, tenure or domain claims the candidate must not make.

## Resume Plan

Filled when the user wants the resume tailored (`templates/evidence-analysis.md`, Parts 3–4). Plan from the evidence cards before writing.

- Lane base: `base/lanes/<lane>/index.html` (copied with `npm run start-resume -- "{{TASK_DIR}}"`)
- Header role: keep lane title / use posting title (only when truthful as a target title)
- Profile: keep / omit + one-line reason citing R# and fact source
- Page target: 1 (lane bases are one page); 2 only with a recorded reason
- Cover letter: required by posting / recommended (Tier A) / not needed

### Summary Map

Every Must and Core capability row that is not a gap has a main Q with its own capability phrase, or is listed on the Not in summary line with the reason. A gap row is never covered. Qs state capability and level without project, client or employer names (known-name exception recorded below); specifics live in the entries.

| Q | Label | Covers | Capability phrase per R# | Evidence | Backed below by |
| --- | --- | --- | --- | --- | --- |
| Q1 | TODO | R1 | R1 "TODO" | TODO | TODO entry B# |
| Q2 | TODO | TODO | TODO | TODO | TODO |
| Q3 | TODO | TODO | TODO | TODO | TODO |
| Q4 | TODO | TODO | TODO | TODO | TODO |

- Not in summary: none / R# (reason; where it is proven instead)
- Known names kept: none / <name> in Q# (recognised by this employer because …; answers R#)

### Entry And Bullet Plan

Entry claims: one line per entry, in resume order. Each says what the entry proves for this job as a whole; its bullets, read in order, must build that picture (`templates/evidence-analysis.md` §4.2).

- Entry claim · TODO entry: TODO (capability, setting, level; R#)

One row per bullet in the final resume, including kept lane-base bullets, grouped by entry in resume order. B1 of each entry is the `lead` (main contribution and scope); every other bullet is `detail`, `step`, `quality`, `result` or `extension` and names the earlier bullet it builds on. The reader takeaway is what the recruiter should conclude from that line; it is not copied into the resume.

| Entry | B# | Role | Builds on | Action | Covers | Reader takeaway | Evidence / boundary |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TODO | B1 | lead | — | keep / rewrite / new / remove | R1 | TODO: Can … for … at … | TODO |
| TODO | B2 | detail / step / quality / result / extension | B1 | keep / rewrite / new / remove | TODO | TODO | TODO |

### Top-Third Gate

Lines 1–5 are written with the plan, before the page is edited; line 6 after the page is rendered. `npm run check-analysis -- … --stage resume` and `export-pdf` compare every line with `job-posting.txt`, the plan above and the resume HTML, and stop on a mismatch (`templates/evidence-analysis.md`, Part 5).

- Job location: TODO city, province / Remote / unspecified
- Header location: TODO the `workspace.config.json` → `headerLocation` value for the job's area (starter example `Vancouver, BC` / `Burnaby, BC`) / `<City, Prov> (Self-relocating)` / `Relocating to <City, Prov> in <Month>`
- Decisive rows in Q1–Q2: TODO R#, R# (two or three rows from "Top screening requirements" that have evidence)
- JD terms in Q1–Q2: TODO R# "posting term"; R# "posting term"
- Lead handoff: TODO "term that appears in Q1–Q2 and in the first entry's heading or first two bullets"
- 10-second check: TODO pass YYYY-MM-DD

## Outreach

Fill only if the user asked for a contact message (offered in one line after a Tier A export). Not part of the analysis reply. Follow `workflows/follow-up-review.md#warm-path`.

- Person or team found (public source only; never guess emails):
- Connection: referral / alumni / former colleague / community / hiring manager post / none
- Draft message: saved here; the user sends it
- Status: not started / drafted / sent by user on YYYY-MM-DD / replied

## Missing Or Risky Requirements

List every Must or Core row whose strength is gap, and any partial or transferable row that could change the verdict.

- Requirement (R#, strength):
- Risk:
- Question for user:
- Reusable fact confirmed by user: yes / no; fact module and evidence map updated:

## User Decisions

- Tailoring question: asked / confirmed (user said yes) / waived (user asked for tailoring up front)
- Cover letter: required / requested / not required
- Compare preview: not requested / generate
- Application log: not requested / explicitly authorized update

## Validation And Outputs

- Triage: pending
- Analysis check (`check-analysis`, analysis stage / resume stage): pending
- Target HTML / CSS: pending
- ATS result: pending
- Cold read (`templates/cold-read.md`; Tier A default, otherwise on request): pending / done (mismatches fixed: …) / not requested
- Layout (`verify-layout`) and rendered inspection: pending
- PDF path and actual page count: pending
- Humanizer and fact recheck after final edits: pending
