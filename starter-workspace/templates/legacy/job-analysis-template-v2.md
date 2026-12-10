# Job Analysis - {{COMPANY}} {{ROLE}}

<!-- workflow-version: 2 -->

## Workflow State

- State file: `workflow-state.json`
- Current stage: imported
- Analysis status: pending
- Historical application check: complete / incomplete; resolve any match before analysis
- Candidate Fit / Application Priority scoring: pending
- Resume Execution: not assessed until a target resume exists
- Analysis confirmation: pending
- Modification plan: present after analysis confirmation; not a separate gate unless the user requests one
- Job source file: `job-posting.txt`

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

Read `job-posting.txt` only during import review and analysis. Later resume, layout, PDF, and log phases should use the decisions below instead of reloading the full posting.

## Historical Application Check

This mandatory pre-analysis check is read-only. It may read `application-log.md` and only the specific historical application folder referenced by a match; it must not update the log or historical artifacts. If `matches` is non-empty, stop before fit, ATS, evidence, or priority analysis. Ask the user whether to stop or continue, then change `userDecision` to `stop` or `continue`. `pending` cannot pass the priority checker.

```history-check
{{HISTORY_CHECK_JSON}}
```

## Job Summary

TODO: Summarize the role's purpose, top hiring signals, role level, and product or business context.

Keep conclusions distinct: Candidate Fit describes the candidate's verified evidence, Application Priority decides application effort, and Resume Execution later judges only the current resume.

## Company Research Signals

- Research mode: off / standard / deep
- Company website or careers page reviewed: yes / no / not accessible
- Product, service, customer, or business context:
- Context sources/date and evidence-selection implications: verified observation / inference / unknown; no invented employer requirements:
- Repeated company or role language worth reflecting:
- Same-role signals reviewed: yes / no / not accessible
- Signals intentionally excluded as unsupported or generic:

## Evidence And Placement Matrix

Use this as the single requirement, hiring-purpose, priority, evidence, value, ATS, and placement matrix. Follow `workflows/import-analysis.md` for the analysis sequence. Do not duplicate the same analysis in separate tables.

Scan the complete posting, not only named requirements sections. Split independently testable conditions, preserving AND/OR, equivalents, thresholds, proficiency, negation and exceptions. Record source short quotes/locations and whether necessity is explicit, a core duty, a preference or unclear. Do not treat all duties as hard gates or limit the inventory to five scoring signals/four qualifications.

For each condition record all relevant evidence found, including work, projects, awards and credentials, with source anchors and boundaries. Compare the candidates against the condition and sourced employer context before choosing primary/supporting evidence; record why alternatives were not selected. Deduplicate repeated facts, not independent conditions. Only supported claims enter the resume; absent/partial/unverified evidence stays explicit.

Necessary conditions map individually to an exact phrase within Q1–Q4; related conditions share a qualification bullet, not an unsupported blanket claim. Keep exactly four bullets of two printed lines each. Every planned experience bullet has a specific intended recruiter takeaway, requirement IDs and selected evidence. Use the cells below for the mappings, not a second evidence table.

- Retrieval coverage: indexed source families and relevant headings searched; terms/action aliases used; unresolved sources:
- Scan reconciliation: sections checked, duplicate conditions merged, AND/OR groups, uncertain/conflicting requirements:
- Evidence availability: fully checked / partial retrieval; no record found vs partial support vs unverified:

| Requirement / ID / Source / Logic | Priority | Necessity And Priority Basis | Hiring Purpose / Company Context | All Relevant Candidate Evidence / Sources | Selected Evidence / Comparison | Supported Value / Type | Qualification And Experience Placement | Reader Takeaway And Writing Strategy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R1 — TODO: atomic condition + source quote/location; threshold or AND/OR group if relevant | Must / Should / Optional / Verify | Explicit necessity / core duty / preference / unclear + source-based rationale | Who needs what work/decision/risk addressed; JD-explicit / inferred + basis / unknown; relevant sourced employer context | All relevant evidence refs: action/output/recipient or award/credential + source heading; direct/transferable/partial and scope limits; deduplicate repeated facts | Primary + necessary supplement; why best for this condition/company; each alternative's backup/non-selection reason; unsupported/partial gap | Verified outcome / confirmed use / intended purpose / unknown + source and connection to hiring purpose | Q# + exact supporting phrase or explicit gap/conflict; lower entry/B# or credential | B# takeaway: recruiter should understand a specific capability/judgment/responsibility -> proposed English contribution; claim boundary and details intentionally omitted |

## ATS Keywords

### Must Use

- TODO: Add reviewed, supported keywords that must appear naturally in the target resume.

### Should Use

{{SUGGESTED_KEYWORDS}}

### Optional

- TODO: Add low-priority synonyms or secondary tools only when natural.

### Unsupported / Do Not Use

- TODO: Add unsupported tools, seniority claims, credentials, or experience that must not appear in the resume.

## Missing Or Risky Requirements

- Requirement:
- Risk:
- Question for user:
- Reusable fact confirmed by user: yes / no
- Fact base module updated:
- Evidence map updated: yes / no

## Candidate Fit And Application Priority Score

Complete this node after the evidence/risk analysis and before analysis confirmation. Follow `templates/legacy/application-priority-scoring.md`, replace every scoring placeholder, then run the required priority check.

```analysis-score
{
  "version": 2,
  "status": "pending",
  "analysisDate": null,
  "factCutoffDate": null,
  "scoringMode": "current-fit",
  "targetLane": "",
  "tailoringMode": "full",
  "hardGates": {
    "postingUsable": null,
    "roleActionable": null,
    "workAuthorization": null,
    "locationFeasible": null,
    "requiredLanguageLicenseSchedule": null,
    "nonnegotiableCorePlatform": null
  },
  "topSignals": [],
  "evidenceFit": null,
  "screenabilityDeductions": [],
  "screenabilityCap": null,
  "screenabilityCapReason": "",
  "screenability": null,
  "strategicAlignment": null,
  "strategicAlignmentReason": "",
  "candidateFit": null,
  "fitTier": "Unscored",
  "applicationPriority": null,
  "priorityBand": "Unscored",
  "regularPoolEligible": null,
  "hardStop": null,
  "hardStopReasons": [],
  "userOverride": false,
  "action": "pending",
  "timeBudgetMinutes": null
}
```

For each completed `topSignals` item use:

```json
{"signal":"Hiring signal","weight":3,"evidenceType":"shipped-independent-or-coop","source":"master/master-data/file.md#Verified heading"}
```

For each `screenabilityDeductions` item use:

```json
{"rule":"material-screening-gap","reason":"One root screening risk; do not double count it"}
```

### Scoring Notes

- Top-five signal selection and evidence rationale: TODO
- Screenability deductions/cap rationale: TODO
- Candidate Fit and component-floor rationale: TODO
- Strategic alignment rationale: TODO
- Application Priority, lower-band action, and tailoring-mode rationale: TODO
- Hard-gate and required user-confirmation notes: TODO
- Final recommendation: TODO

## Experience Order Analysis

- Top hiring signals:
- Reverse chronological option:
- Relevance-led option:
- Recency versus relevance decision:
- Recommended section order and truthful section label:
- ATS or recruiter-readability risk:

## Writing Strategy

- Tailoring mode: full / light-reuse / title-only
- Reduced-tailoring visibility risk accepted: no / yes / not applicable
- Core fit signal:
- Profile decision: keep / omit; job-specific reason:
- Profile role if kept: hiring question / non-obvious background-to-role connection; matrix IDs and fact source anchors:
- Profile added value beyond qualifications and space trade-off; if omitted, destination of necessary supported positioning/keywords:
- Project focus:
- Experience focus: entry/B# -> requirement IDs -> selected evidence -> intended recruiter takeaway -> complete contribution and claim boundary; main contribution/scope per important entry, no bullet without a distinct proof purpose:
- Evidence selection: reference each condition's complete candidate pool, primary/supplementary choice and company/role-based comparison; do not repeat the pool or select only familiar projects:
- Value boundaries and unanswered evidence questions: achieved results vs confirmed uses vs intended purposes; unsupported outcomes to avoid:
- Summary of Qualifications: exactly four groups of related necessary conditions, two printed lines each; group rationale and ordering; reference every necessary condition's exact Q# phrase, selected proof and retained lower entry/credential:
- Necessary-condition coverage reconciliation: covered / partial / unsupported / unclear / space conflict for each relevant matrix ID; no silent omission; other core/preferred conditions placed below or omitted with reason:
- Target headline / bridge wording:
- Formal experience titles, employers, dates, and locations unchanged: yes / no
- Public-profile consistency checked: yes / no / not accessible
- Evidence intentionally omitted:
- Human voice constraints:
- Humanizer scope: retained Profile / qualifications / evidence bullets / cover letter / not needed
- Humanizer version and voice sample: pending / Not provided
- Protected facts and ATS terms snapshotted: pending
- Bullet hierarchy and rendered line budget:

## Cover Letter Strategy

- Required or requested: yes / no
- Active format and confirmation/render rule:
- One unanswered hiring question:
- Primary purpose: experience translation / capability proof / concern clarification / why this work now
- Primary proof source and heading:
- Candidate-owned opening anchor:
- Compact work scene: people/setting -> friction/decision -> action/judgment -> practical value
- Paragraph chain: P1 claim -> P2 proof -> P3 role value/close
- Paragraph handoffs: P1/P2 shared subject or problem; P2/P3 evidence-to-value link
- Candidate-specific detail 1:
- Candidate-specific detail 2:
- Verified observation, judgment, trade-off, or work preference:
- Useful information added beyond the resume:
- Role/company connection: work problem / audience / industry / team stage / public project / why this work / product use / not needed
- Voice calibration: formal regulated / corporate professional / creative conversational
- Product-use claim verified, if used: yes / no / not used
- Material concern to address: none / specify
- Concrete interview handoff: project / decision / trade-off / transition / portfolio / not natural
- Consolidated writing review: job-specific purpose / verified proof / useful added context / natural coherent English / fact and format accuracy
- Rewrite required and completed: pending

## Template And Layout

- Resume template mode: default / custom
- Fixed layout source: current `base/index.html` + `base/styles.css`; reuse blocks from `templates/header-style-options.md` / declared custom template
- Stable blocks reused: header/contact, Education, Certification, selected experience metadata
- Dynamic fields: bridge role/document title, optional Profile per analysis decision, qualifications, experience selection/grouping/bullets
- Local CSS adjustments: none / selector + original value + new value + reason; preserve fixed styles
- Resume page target: 1 or 2; choose and record the actual integer before drafting
- Cover letter template mode: default / custom
- Cover letter page target: 1
- ATS template risk choice: default / ATS-first adaptation / visual-faithful
- Contact treatment: compact split from current base / explicit custom-template choice
- Side padding unchanged: yes / no
- Allowed default-template gaps: 2px, 4px
- Layout compression order: validate bullet quality -> compact header when appropriate -> shorten weak or near-threshold copy -> allowed gap adjustment -> remove only low-value evidence
- Print clipping avoided: yes / no

## User Decisions

- Analysis confirmed: no
- Separate modification-plan confirmation requested by user: no
- Compare preference: not requested / generate / skip (non-blocking)
- Cover letter: auto / requested / not required
- Tailoring mode: full / light-reuse / title-only
- Recruiter review: auto (`priority-apply` only) / required by user / not required
- Full-mode recruiter-review risk acceptance: not requested / accepted for current resume hash
- Application log: not requested / explicitly authorized update / skip

## Validation And Outputs

- Candidate Fit / Fit Tier: pending
- Application Priority / Priority Band: pending
- Application action: pending
- Target HTML: pending
- Target CSS: pending
- ATS report: pending
- ATS result: pending
- Resume Execution review trigger: pending / priority-apply / user-requested / not required
- Resume Execution scope / fit reassessed: `resume-execution-only` / false / pending
- Resume Execution report / score / verdict: pending / not required
- Resume Execution risk acceptance: pending / not required
- Humanizer pass: pending / passed / not needed
- Humanizer fact and ATS regression check: pending / passed / not needed
- Requirement-purpose-evidence-value mapping: pending (whole posting scanned; atomic conditions and logic preserved; all relevant recorded evidence retrieved/compared; context-based selections and retrieval limits explicit)
- Experience value review: pending (every final bullet has requirement IDs, selected proof and an intended recruiter takeaway supported by visible wording; contribution/context/value and main scope survive Humanizer and compression)
- Qualifications scan review: pending (every necessary condition maps to an exact supported phrase or explicit partial/gap/conflict; four related-condition groups of two printed lines; lower entries substantiate and add detail)
- Fixed layout reuse check: pending (stable blocks/styles match current base or recorded permitted changes; no authoring placeholders remain)
- Profile check: omitted with no empty section / retained with distinct role and no qualification repetition; final PDF line count: pending / not applicable (maximum two for the entire Profile)
- Layout result: pending
- Compare preview: pending / not requested
- Resume PDF: pending
- Resume PDF pages: pending
- Strict rendered line counts and bullet count: pending (visual verification required)
- Submission readiness: deadline/status, required format/attachments, final filename, portfolio link
- Submission status: not inferred from generated files
- Cover letter Markdown / HTML / PDF: pending / not requested
- Cover letter artifact sync: pending / not requested
- Application log: not updated
- Remaining factual risks:
