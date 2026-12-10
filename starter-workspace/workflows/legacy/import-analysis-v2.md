# Import And Analysis Phase

Read this file only for job capture, import, fit analysis, or the analysis confirmation gate.

## Inputs

- Original job URL plus complete visible job-detail text, or a complete pasted/local description
- `master/master-resume.md`
- `master/master-data/00-index.md`
- `base/index.html`
- Existing `job-analysis.md`, if present
- Existing `job-posting.txt` and `workflow-state.json`, if present
- `application-log.md`, read-only for the mandatory historical preflight
- Relevant template and page preferences
- `templates/legacy/application-priority-scoring.md`

## Fast Triage Before Full Analysis

Read enough of the original posting to check vacancy status/deadline, central duties, location and explicit screening barriers. Use the existing history command with `--company`, `--role` and `--url` if duplication is already apparent. For a closed role or a confirmed excluded requirement, explain the reason before spending time on company research or a full E/S/A analysis. Only shortlisted/selected jobs enter the full workflow.

## Capture And Import

For every HTTP/HTTPS job link, browser-visible text is mandatory. Open the link, capture the main posting, remove page chrome and unrelated content, save it to a temporary text file, then run:

```bash
npm run import-job -- "https://example.com/jobs/role" --browser-text "/tmp/job-visible.txt"
```

Do not run URL-only import. If the browser cannot expose complete text, ask the user to paste or attach the visible description and use that saved text with `--browser-text` and the original URL. For a pasted description or local source without a URL, use the importer's supported local/text input.

Inspect an existing application folder before using `--force`; preserve user changes. Use lowercase kebab-case for `applications/{yyyy-mm-dd-company-role}/`.
`--force` replaces `job-posting.txt`, `job-analysis.md`, and `workflow-state.json` together; it is never a narrow analysis-only overwrite.

The current importer creates three control artifacts in the new active folder:

- `job-posting.txt`: complete cleaned posting text;
- `job-analysis.md`: compact analysis and the single Evidence And Placement Matrix, without a duplicated full job description;
- `workflow-state.json`: workflow version, active phase, gates/preferences, and check state.

Treat the folder returned by the import as the active application. Read only that folder during this task unless the user explicitly asks for cross-application comparison. Historical folders without the state file or with the posting embedded in analysis remain valid; do not bulk-migrate them. When a legacy folder is active, preserve its schema unless a narrow migration is necessary for the requested step.

The historical preflight is the narrow exception to this boundary: read `application-log.md` on every analysis and, only when a match is found, inspect the specific historical folder(s) referenced by those matching rows. Do not scan unrelated application folders.

For v2 folders, keep state transitions explicit:

- import writes `stage: imported` and `decisions.analysisConfirmation: pending`;
- import writes `analysisScoring.status: pending`; scoring is completed while the main stage remains `imported`;
- after explicit analysis confirmation, set `analysisConfirmed: true`, `analysisConfirmation: confirmed`, and `stage: analysis-confirmed`;
- after an explicit waiver, use `analysisConfirmation: waived` instead;
- after creating application-local resume files, set `stage: resume-drafted` and record their relative paths under `outputs`.

Later helpers record compare, cover-letter, and PDF outputs. Treat state as a compact index, not proof: verify important statuses against the actual artifacts.

## Mandatory Historical Application Preflight

Complete this node immediately after import and before Job Summary, company research, evidence retrieval, ATS analysis, or application-priority scoring.

New imports run the read-only check automatically and populate `## Historical Application Check`. For an existing or legacy folder run:

```bash
npm run check-history -- "applications/{folder}"
```

Then add or refresh the single fenced `history-check` block in `job-analysis.md` from the command result.

- `matches: []`: keep `matchType: none`, `requiresUserDecision: false`, and `userDecision: not-required`; continue.
- One or more matches: stop, show the prior application date, status/result, source URL, and resume path, and ask the user whether to stop or continue.
- Continue only after the user explicitly chooses `continue`. Record `stop` when the user does not want another application. Never infer a decision from a request to analyze a URL.
- Treat exact URL as strongest evidence, normalized company-plus-role as a likely repost/duplicate, and same-company title overlap as a possible match requiring review.
- Do not update `application-log.md`, historical status, or prior artifacts during this check.

`npm run check-priority` validates this block before validating E/S/A. Missing, incomplete, `pending`, or `stop` history results fail closed.

## Full Requirement Scan And Evidence Retrieval

1. Confirm the historical application preflight passed or has an explicit `continue` decision.
2. Read `master/master-resume.md` and `master/master-data/00-index.md`.
3. Read the entire posting, including introductory prose, responsibilities, requirements, work arrangements, footnotes and application instructions. Extract independently testable conditions even outside a Must Have/Requirements heading. Record source section/short quote and distinguish explicit necessity, core duties, preferences and uncertainty. Track submission instructions as such rather than inventing a candidate skill.
4. Split independent AND conditions, including separate tools and soft skills. Preserve OR alternatives/equivalent qualifications as a logical group, and retain thresholds, proficiency, exceptions and negation. Merge duplicate statements with all relevant source locations; flag conflicts rather than choosing the easier version. Do not turn every duty or repeated phrase into a hard screening gate.
5. Establish the employer context from the posting and accessible official company sources: products/services, users/clients, industry, team collaboration and delivery setting relevant to this role. Record source/date, distinguish observation from inference, and mark unknowns. Respect research-off/no-browse preferences by using available posting context. Company background informs evidence selection; it does not create extra mandatory requirements.
6. For each condition search the index, evidence map and all plausibly relevant indexed modules using exact terms, synonyms, actions and deliverables. Include employment, projects, co-op, academic/independent/volunteer work, awards, credentials and confirmed feedback. Role routes are starting points, not a one-or-two-module cap; do not stop at the first matching example. An award proves only what its documented basis supports.
7. Read relevant headings/paragraphs for every candidate match; follow detailed sources when needed to resolve meaning, outcomes or ownership. Do not load unrelated full case studies. Deduplicate the same fact repeated in summary/detail modules. Record all relevant candidates compactly with source anchors and boundaries, including alternatives not chosen, then compare them as specified below.
8. Record the searched source families, terms/aliases and unresolved sources in job-analysis.md. Distinguish no supporting record found, partial support and unverified evidence; do not claim an exhaustive search when material sources remain unread or unavailable. This is coverage of the available fact base, not a claim to know undocumented experience.

Never assume placeholder filenames. The current `00-index.md` is authoritative.

## Analysis Content

Use `templates/job-analysis-template.md` as the schema. Keep complete source text in `job-posting.txt`; complete at least:

- source, company, role, location/work mode, capture date, and posting completeness;
- concise job summary and company/role signals, or `Not accessible`;
- priority rationale for requirements listed early, repeated, mandatory, central to daily work, or likely used in screening;
- fit level, verified matches, transferable evidence, missing or risky requirements;
- three separate conclusions: Candidate Fit, Application Priority, and the later Resume Execution status;
- validated E, S, A, Candidate Fit/Fit Tier, Application Priority/Priority Band, hard gates, action, and time budget;
- Must Use, Should Use, Optional, and Unsupported ATS terms;
- a compact requirement-to-purpose-to-evidence-to-value matrix with source file and heading anchors and a concrete writing strategy;
- headline bridge and formal-title integrity;
- four complementary qualification groups covering the necessary conditions individually, with exact supporting phrases, selected evidence and lower experience/credential placements; uncovered/partial conditions remain explicit;
- Profile `keep / omit`, its distinct role and evidence basis under `.private-rules.md`, or the reason to omit;
- target sections, writing strategy, layout budget, template mode, North American Letter/custom page target, and ATS template risk;
- `tailoringMode`: `full`, `light-reuse`, or `title-only`, including the accepted visibility trade-off for reduced tailoring;
- output preferences, including compare preview when the user has stated one.

Account for every substantive requirement in the single Evidence And Placement Matrix, including gaps and intentional omissions. Coverage of the analysis is not a promise to claim every requirement in the resume. Distinguish mandatory requirements, main outputs and preferences; unsupported mandatory terms belong in gaps, never Must Use. Use one matrix rather than separate requirement, ATS, evidence, and placement tables. Keep each row compact and point to fact source headings instead of copying source prose.

Use company or public-profile signals only when accessible without inventing research or transmitting private data. Signals choose emphasis and tone; they do not create candidate facts.

### Requirement, Hiring Purpose, Evidence And Value

Complete these steps in the existing matrix before analysis confirmation. This covers every substantive requirement, not just the five scoring signals.

1. Assign a stable row ID (`R1`, `R2`, etc.) to every independently testable condition from the full scan. Record its source, necessity classification/basis and any AND/OR/equivalence group. Keep independent skills and mandatory qualifications distinct. Record importance separately from evidence strength; neither four summary groups nor five scoring signals limits the condition inventory.
2. Explain the hiring purpose: who needs what output, decision, workflow support or risk control from this responsibility. Mark the basis `JD-explicit`, `inferred` with the specific duty/context supporting it, or `unknown`. Restating the requirement or saying only "improve efficiency" is insufficient. Do not invent company problems, targets or internal conditions. For a credential or eligibility screen, record the screening purpose without forcing a work-value narrative.
3. Build each condition's candidate evidence pool from the retrieval step: compactly identify every relevant contribution, award, qualification or feedback item found, its source and what it proves. Include direct/transferable/partial status and domain, role, outcome and ownership limits. Do not list only the preferred project or use a shared keyword as proof. Reuse an evidence reference when it supports several conditions rather than counting repeated source files as different evidence.
4. Compare the pool, then select primary and necessary supporting evidence. Explain why it is the best proof for this company/role: directness and completeness, similarity of users/deliverables/context, personal responsibility, verifiable use/outcome, currency and space needed to explain the transfer. Record a concise reason for each alternative's backup/non-selection status. Do not mechanically pick the newest, local, largest-number or best-known example; avoid a new numeric score. One candidate is a valid result, but say so. Unsupported or partially supported conditions remain gaps.
5. State the value that the selected source actually supports and how it addresses this hiring purpose. Label it `verified outcome`, `confirmed use`, `intended purpose` or `unknown`; cite a separate source heading if needed. Counts establish scale unless an actual result is documented. A confirmed use can identify who used the output for which task or decision; an intended purpose cannot become an achieved improvement. Employer purpose and candidate outcome are separate claims.
6. Specify what to write and what the reader should conclude. For each planned experience bullet record `entry/B# -> requirement IDs -> selected evidence -> intended recruiter takeaway -> claim boundary -> proposed wording` in the existing placement/strategy cells. The takeaway must state a concrete capability, judgment or responsibility the evidence can demonstrate, not merely "show value" or "match the JD". Draft a complete contribution + recipient/context + supported value that makes that takeaway visible. Do not create one bullet per condition, asset or small task; several conditions may map to the same contribution. Credentials remain factual qualifications, not invented accomplishments.
7. Review against the complete posting and all candidate pools: every condition has a status; relevant alternatives were considered; selected proof and each planned reader takeaway are supported; necessary conditions map to an exact qualification phrase or an explicit gap/space conflict. Use the same row IDs in Writing Strategy rather than build another mapping table.

For a full tailoring or requested reanalysis of an active older application, complete the whole-posting scan and candidate-evidence comparison before drafting; preserve prior facts and decisions and flag any material change. A narrowly scoped edit uses only affected rows and must not claim full coverage. Do not bulk-migrate unrelated applications or add an approval gate beyond the existing analysis decision.

### Qualification Selection

Before deciding Profile, group the necessary conditions into exactly four complementary qualifications under `.private-rules.md`, each still exactly two printed lines. More than four conditions does not increase the bullet count: group related conditions by capability, work purpose or delivery context while keeping each condition independently traceable. Do not simply take four posting lines/tools/experiences/scoring signals. If there are fewer necessary conditions, use supported core duties or important preferences for useful remaining themes.

Use the existing Resume Placement and Rewrite Strategy cells to map each necessary condition to `Q1`–`Q4` and the exact phrase that addresses it, selected evidence and lower experience/credential. Check the reverse direction too: every claim must have a source. One label or tool cannot stand in for multiple independent requirements; OR alternatives remain alternatives, not newly mandatory skills. Preserve material factual qualifiers. Apply the general information-selection rules to nonessential names/details without removing required coverage. Distinguish employer-required conditions from the ATS Must Use keyword list: a supported keyword may belong elsewhere, but that alone does not satisfy a necessary condition's summary mapping. Record unsupported/partial conditions or an unresolved four-by-two-line space conflict explicitly; never claim complete mapping after silently moving a necessary condition below. Handle real trade-offs in the existing analysis decision, not a new standing gate.

### Profile Decision

After mapping the requirements and evidence, decide `keep / omit` under `.private-rules.md` and record it in Writing Strategy before analysis confirmation. For `keep`, identify the hiring question it answers, the non-obvious background-to-role connection, relevant matrix IDs/source anchors, and what it adds beyond the four qualifications. Reserve at most two final printed lines for the entire Profile. For `omit`, record why the bridge is unnecessary or weaker than the evidence it would displace, and where any necessary supported positioning/keywords will appear. The reusable Profile style does not make the section mandatory; this decision uses the existing analysis gate.

## Candidate Fit And Application Priority Node

Complete this required node after the evidence/risk analysis and before analysis confirmation. It is not a third user gate.

1. Resolve job validity, work authorization, location, required language/licence/schedule, and any non-negotiable core platform. For an unknown hard gate, inspect the posting and current facts first; ask a focused question only for a remaining material unknown; `false` creates a hard stop.
2. Select exactly five top hiring signals. Use job weights `3` for must/core screens, `2` for important supporting signals, and `1` for differentiators.
3. Assign verified evidence credit from `templates/legacy/application-priority-scoring.md`: direct professional/team `100`, shipped independent/co-op `80`, transferable `50`, coursework/familiarity `25`, unsupported `0`.
4. Calculate E and S, then `Candidate Fit = round((5E + 3S) / 8)`. Assign Fit Tier with component floors: A requires Fit `>=80`, E `>=80`, S `>=70`; B requires `70/70/60`; C requires `60/60/50`; otherwise Low.
5. Score A against the confirmed career direction, then calculate `Application Priority = round(0.50E + 0.30S + 0.20A)`. Assign numeric Priority Band A `80+`, B `70–79`, C `60–69`, or Low below `60`; a hard gate does not rewrite this diagnostic band.
6. Let the lower of Fit Tier and Priority Band determine `priority-apply`, `targeted-apply`, `conditional`, or `skip`; a hard stop overrides the action. Keep Candidate Fit and Application Priority unchanged when a later resume review returns `REVISE`.
7. Complete the unique v2 `analysis-score` block and scoring notes in `job-analysis.md`, then run:

```bash
npm run check-priority -- "applications/{folder}/job-analysis.md" --update-state
```

Do not present the analysis confirmation gate until both the historical preflight and this scoring check pass. `--update-state` mirrors the verified history result and score into `workflow-state.json` without advancing `stage`.

If the posting or a critical fact remains incomplete after available sources are checked, record `Unscored` and identify the missing input. Batch material questions together. Do not ask the candidate to guess an employer policy; keep that uncertainty for employer verification. If the action is `skip`, recommend against routine tailoring. The user may explicitly request a stretch application, but keep the original components, bands, hard-stop reasons, and `userOverride`; never raise a score to justify the override.

## Evidence Integrity And Updates

Unsupported requirements remain risks and must not enter the resume. If a missing requirement could change the recommendation, ask a focused evidence question.

When the user answers that analysis question with concrete reusable facts:

1. update the most specific module named by `00-index.md`;
2. update only the relevant evidence-map entry or heading;
3. record the source update in `job-analysis.md`;
4. tell the user what became durable.

If the user volunteers reusable facts outside a missing-evidence question, obtain confirmation before updating the fact base.

## Analysis Confirmation Gate

Present Candidate Fit, Application Priority/action, and the planned tailoring mode as separate conclusions, then stop before creating or editing target HTML. Explain that Resume Execution will be assessed only after a draft exists and cannot retroactively change fit without an explicit evidence reassessment. This is the first mandatory gate unless the user explicitly waived it. A general request to tailor is not itself a waiver; waiving the pause does not waive scoring.

When a historical match exists, the earlier explicit `continue` decision must already be recorded. The duplicate/repost decision may be collected alongside analysis preferences once the match is explained. Record it before proceeding; do not ask again when an applicable explicit continue decision already exists.

Bundle non-blocking preferences into the same message when useful: compare preview, cover-letter need, page target, and tracking preference. Do not add a separate modification-plan confirmation. After analysis confirmation, record/present the section plan and load `workflows/resume-finalize.md`.
