# Resume Rewrite And Finalization Phase

Read this file only after analysis confirmation, or when diagnosing/finalizing an existing target resume.

## Read First

- Confirmed `applications/{folder}/job-analysis.md`
- Current `base/index.html` and `base/styles.css`, the approved starting point for every future tailored resume
- The same folder's `workflow-state.json`, when present
- Existing application-local resume HTML from `outputs.resumeHtml` (legacy fallback: `resume.html`) and `styles.css`, if present
- `master/master-data/00-index.md`
- Only source headings/modules referenced by the confirmed evidence plan
- `templates/humanizer-resume-guardrails.md`
- `templates/legacy/recruiter-review-rubric.md` when the review trigger applies
- `templates/header-style-options.md`: fixed layout reuse and callable HTML/CSS blocks for every default-template draft

Do not reload the full fact base or complete job posting unless the confirmed analysis is missing necessary context. The independent recruiter reviewer is the narrow exception: it must read the complete `job-posting.txt` because it judges only what an external recruiter can see.

The path supplied by the user or prior import is the active application boundary. Do not inspect other application folders to infer strategy or status. Legacy folders without `workflow-state.json` remain valid and do not require migration just to finalize a resume.

For a new v2 folder whose state contains `analysisScoring`, require `analysisScoring.status: complete` and a passing `npm run check-priority -- "applications/{folder}/job-analysis.md"` result before rewriting. If scoring is pending, contradictory, or Unscored, return to `workflows/import-analysis.md`. Historical folders with no scoring block or state field remain compatible and are not retroactively blocked or migrated.

Read `analysisScoring.tailoringMode` and keep the three conclusions separate: Candidate Fit describes the candidate, Application Priority decides effort, and Resume Execution evaluates only the current resume. A later `REVISE` does not alter the first two.

For full tailoring, confirm that the analysis includes the whole-posting condition inventory, all relevant candidate evidence and company/role-based comparisons, exact necessary-condition coverage in four qualification groups, and a planned recruiter takeaway for each experience bullet. Complete missing reasoning through `workflows/import-analysis.md` before drafting; do not silently fall back to the first familiar project. This uses the existing analysis decision, not an extra approval gate.

## Fixed Layout Reuse

For the default template, copy the approved files and use the existing classes through `templates/header-style-options.md`. Reuse is the default, not a new design decision on each application. The current base CSS is the single style source; the code blocks demonstrate its use. A user-approved custom template keeps its own recorded design.

| Part | Reuse directly | Tailor only within this boundary |
| --- | --- | --- |
| Page and visual styles | Letter print setup, Roboto, colors, type scale, side padding, compact split header, link and entry styles | Keep the confirmed page target; use only permitted application-local spacing adjustments or an explicit design change |
| Header | Name, current contact details and links, identity/contact alignment | Truthful bridge role, document title and output filename; refresh contact facts only from a confirmed update |
| Section structure | Optional untitled Profile, then Summary of Qualifications, Education, experience/project area, final Certification; existing layout hooks | Apply the analysis keep/omit decision for Profile; select evidence and truthful grouping/order within the experience area; preserve the remaining section order |
| Education and certification | Current approved education block and certificate block, including metadata | Change only for a confirmed fact/preference update; do not substitute unrelated qualifications |
| Experience entry structure | Formal title, organization, verified dates/location, canonical project links, heading/meta rows | Choose entries and write their purpose-linked contribution bullets; `Present` is a factual status to verify, not a permanent template value |
| Candidate prose | HTML containers, list/label markup and the writing constraints in `.private-rules.md` | Retained Profile, qualification labels/sentences, experience bullets and keyword placement follow the current evidence/value matrix |

Before drafting, identify the dynamic fields in the section plan. Copy stable blocks rather than regenerating their facts. Reusing a sentence is allowed only when its evidence, hiring purpose and current line budget still fit.

In full tailoring, replace inherited base prose that does not meet current rules before validation: the reviewed base contained a three-sentence Profile, five unlabelled qualifications and long experience bullets. Preserve the visual shell, not those old content shapes. Reduced modes keep their agreed scope and record unresolved issues; do not silently rewrite extra sections.

Record the layout source, reused blocks and any local CSS adjustment/reason under Template And Layout in `job-analysis.md`. Before export, compare the fixed areas with the base, check stable facts and links, remove every snippet placeholder, and run the existing content/layout/PDF gates. Reusing CSS does not prove the new wording fits.

## Create And Rewrite

1. Record a section-level modification plan and `tailoringMode` in `job-analysis.md`; it is not a confirmation gate.
2. Copy the current `base/index.html` to `applications/{folder}/{Name}-{Role}-{Company}.html` and `base/styles.css` to the local `styles.css` when target files do not yet exist. Use Fixed Layout Reuse and the copy/markup blocks in `templates/header-style-options.md`; do not overwrite an existing target or reset its CSS. Export the PDF with the same basename. Follow Approved Base And History in `.private-rules.md`; do not start from an archived template or an older application's layout.
3. Preserve existing user edits, semantic structure, real links, template hierarchy, and the application-local stylesheet reference.
4. Rewrite from the matrix's compared-and-selected evidence and hiring-purpose/value strategy. Before each experience bullet, state its intended recruiter takeaway in the analysis: what capability, judgment or responsibility should the reader understand, supported by which evidence and requirement IDs? Record the entry/B# on the same matrix rows. Write the contribution that proves that takeaway, rather than copying whichever factual detail fits one line. Keep formal employers, titles, dates, and locations truthful; use a bridge headline/summary instead of altering history.
5. Update the analysis with changed sections and output paths.

Apply the confirmed mode:

- `full`: implement the evidence-placement plan and optimize all central supported signals.
- `light-reuse`: keep the current base structure and make only the small supported changes requested. Relevant prior wording may be reused after checking it against verified facts and current base rules. This accepts weaker signal visibility, not invented claims.
- `title-only`: change only the truthful bridge title requested. This accepts the largest visibility risk; formal past titles and unsupported terms remain unchanged or absent.

Reduced tailoring never authorizes a false claim, an Unsupported / Do Not Use term, or an altered employer, formal title, date, metric, credential, or tool.

For a v2 folder, also set `stage: resume-drafted` and record `outputs.resumeHtml` and `outputs.resumeCss` after the local files exist. The export helper later records final resume checks, PDF path, and page count.

All command examples below use `resume.html` as a placeholder. Substitute the actual named HTML path from `outputs.resumeHtml`, quote paths containing spaces, and keep analysis/preview references synchronized when a file is renamed.

Write a credibility summary, not a mini case study. Prioritize the supported hiring signals in Summary of Qualifications and central project/experience evidence; use Profile only for the distinct background-to-role connection selected in analysis. This is a writing priority, not a replacement for the approved base section order. Follow `.private-rules.md`: qualification bullets are exactly four, each exactly two printed lines; experience bullets stay on one printed line, at most four per entry. Preserve these limits through evidence selection and concise syntax. Character counts are estimates, not an additional rule.

## Profile Keep/Omit Check

Implement the recorded decision under `.private-rules.md`. If a full rewrite's older analysis lacks it, complete the decision from the existing matrix before drafting; no separate approval gate is needed. Reduced modes preserve their agreed edit scope and record any unresolved Profile issue.

- `keep`: explain the specific, evidence-backed background-to-role connection in two short plain-text sentences within one untitled paragraph. The entire Profile must occupy no more than two lines in the final PDF. It must add information beyond the four qualifications and preserve transferable-experience boundaries.
- `omit`: remove the entire `.section-profile` block, including its empty container; Summary of Qualifications becomes the first body section. Do not hide the Profile with CSS. Place any necessary supported positioning/keywords naturally in the planned remaining sections.
- After Humanizer and compression, recheck purpose, repetition and line count. If the useful connection cannot fit without losing a factual qualifier or stronger evidence, reselect the point or omit the Profile and update the analysis decision. Do not shrink fonts/padding, clip text, or keep filler to satisfy a word estimate.

## Qualifications Scan Check

Draft the selected supporting experience evidence first, then express the necessary conditions in the four planned qualification groups. This is an authoring sequence, not a change to displayed section order. Follow `.private-rules.md`: related conditions may share Q1–Q4, but each needs its own exact supporting phrase and evidence mapping. Do not assemble the section by shortening four unrelated base bullets or dropping conditions to fit four themes.

Check the draft before Humanizer and again after final layout compression:

1. **Labels and coverage:** Do four coherent capability groups make employer priorities visible? Check every necessary condition against its exact supporting phrase, preserving AND/OR, thresholds and proficiency. A broad label or one named tool does not establish all conditions grouped beneath it. Replace vague/duplicated groups without silently losing required coverage.
2. **Qualifications only:** Does each statement show what the candidate did, enough context, and a supported use/result? Apply the general information-selection rules under Summary Of Qualifications in `.private-rules.md`: distinguish whole-resume keyword needs from summary placement, protect factual qualifiers, and compare each tool/name/context/method/number with the more useful supported information that could occupy its space. Use the recorded keep, shorten, move-below or omit decision; do not require a software or proper name per bullet. The reader must not need Profile or the private fact base to understand the claim.
3. **Follow the evidence:** Can the reader find the corresponding lower experience/project or credential through the described work, output or context? Exact project names are not required in the summary; full names and attribution remain in lower entries and the analysis. Does the lower entry add useful detail rather than repeat the entire qualification? Reusing an anchor or decisive metric is acceptable; unsupported synthesis across projects is not.
4. **Check the omissions:** Are necessary conditions unsupported, partially addressed, unclear, or excluded by space? Record each status and disclose unresolved trade-offs under the existing analysis decision. Evidence appearing only below is not completed summary coverage; peripheral strengths cannot stand in for missing mandatory evidence. Other core/preferred requirements may remain below with recorded reasons.
5. **Rendered check:** Exactly four bullets, each exactly two printed lines, with only the capability label bold. The first part should identify the capability and action; the rest should make its context/value clear. Do not force a sentence split with manual line breaks or sacrifice evidence to a word-count guess.

Record the scan result and any unresolved visibility issue in `job-analysis.md`. This is a routine writing check, not a timed recruiter study, new score, additional approval gate, or automatic request for an independent reviewer. Reduced modes preserve their agreed scope and record unresolved weaknesses.

## Experience Value Check

For every drafted or revised experience/project bullet, check the following before Humanizer and again on the final wording after layout compression. In full tailoring, review every retained bullet, including unchanged base copy. Reduced modes retain their agreed edit scope; record unresolved value-visibility weaknesses rather than silently expanding it.

1. **Purpose and trace:** What specifically should the recruiter understand after this bullet, and which requirement IDs, hiring purpose and selected evidence justify that takeaway? Compare the final visible wording with the planned conclusion; an intention recorded only in the analysis does not pass. If the link or evidence comparison is missing, complete it from verified sources before rewriting. Merge/delete bullets with no distinct proof purpose; do not invent accomplishments.
2. **Contribution:** What complete work contribution did the candidate personally make, and for which user, client, product or team? Apply the granularity rules in `.private-rules.md`: keep a small operation only when it proves a relevant skill, judgment, constraint or important effect. Do not choose a trivial task simply because it fits one line. Clear entry context may supply the recipient/domain; the reader must not need the private analysis to understand it.
3. **Value:** What source-backed result, use or intended purpose makes that contribution relevant to the hiring need? The visible wording must show this connection, not leave it entirely in `job-analysis.md`. A tool list, delivery count, large project scale, or generic "supported success" is insufficient by itself.
4. **Claim boundary:** Does the wording preserve `verified outcome`, `confirmed use` or `intended purpose`? `To support` does not mean `improved`; delivered does not mean adopted; team results do not imply sole ownership. Do not add efficiency, revenue, quality or satisfaction gains without evidence. If the use/value is unknown, retrieve the relevant source or record the gap and omit/reselect the claim; ask for missing evidence only when material.
5. **Compression:** Select the complete contribution and its appropriate level of summary before shortening words. Consolidate operations from the same supported work unit and remove redundant tools, process detail, low-value counts or weaker evidence before removing the recipient or value. Do not upgrade the candidate's scope or join unrelated tasks into a compressed list. If the supported contribution cannot fit the standing line limit, record the specific trade-off rather than return to a task-only bullet or silently relax the limit.

Then read each important experience as a whole: is its main role-relevant contribution and scope visible, and does each further bullet add a distinct reason to believe the candidate can do the target work? A set of individually specific, purpose-labelled microtasks can still fail this check. Merge redundant asset/task bullets and retain meaningful decision or result evidence. Lower entries may restate the main contribution with useful added proof; do not force them into smaller operations merely to avoid overlap with Qualifications.

Update the matrix's actual placement/wording and the Experience value review result in `job-analysis.md`. This is a writing check for every tailoring task, independent of whether recruiter review is triggered; keyword and layout passes cannot certify it.

## Humanizer Writing Gate

Run after the evidence-first draft and before ATS/layout validation:

1. List the verified facts, metrics, formal labels, exact links, and supported ATS `Must Use` terms touched by the draft.
2. Invoke the humanizer skill in neutral professional mode only on retained Profile, Summary of Qualifications sentences and candidate-authored project/experience prose. Do not process headings, Skills lists, contact data, employers, titles, dates, locations, credentials, or workflow data.
3. Disable personality additions for resume copy: no invented anecdotes, opinions, humor, tangents, uncertainty, casual fragments, or new specificity.
4. Review the diff against `templates/humanizer-resume-guardrails.md`. Reject edits that alter protected content or evidence boundaries.
5. Record the Humanizer version, edited scope, voice sample status, and protected-fact result in `job-analysis.md`.

Any accepted Humanizer edit is a content change and must pass the Qualifications Scan Check, Experience Value Check, and the ATS and layout gates below.

## ATS Gate

Run after writing:

```bash
npm run check-ats -- "applications/{folder}/resume.html"
```

In `full` mode, the resume is not final until every supported Must Use term appears naturally. In `light-reuse` or `title-only`, missing supported Must Use terms are recorded visibility risks accepted by the selected mode; a missing ATS section or any Unsupported / Do Not Use term still blocks. Never force an unsupported term into any mode. Rerun ATS after later content changes.

## Independent Recruiter Review Gate

Run this gate only when either condition is true:

- validated application-priority action is `priority-apply`; or
- the user explicitly requests recruiter review for this application.

Record an explicit request as `decisions.recruiterReview: "required"` in `workflow-state.json`. For all other applications, record `Not required` and do not spawn a reviewer automatically.

When required:

1. Spawn a fresh reviewer agent that did not draft or edit the resume. Give it only `job-posting.txt`, the current rendered/text resume, and `templates/legacy/recruiter-review-rubric.md`; do not give it fit/priority scores, the fact base, intended positioning, or a prior conclusion.
2. Require a v2 review with `reviewScope: "resume-execution-only"` and `fitReassessed: false`. The reviewer maps central requirements to visible evidence, distinguishes evidence from inference/absence, scores the rubric, and returns `PASS`, `REVISE`, or `FAIL`.
3. Save the result as `applications/{folder}/recruiter-review.md` with one fenced `recruiter-review` JSON block plus concise evidence notes.
4. Run `npm run check-recruiter-review -- "applications/{folder}/resume.html" --update-state`.
5. On `PASS`, continue. On `REVISE`, change only supported content, rerun Humanizer/ATS, and use a fresh reviewer when the selected mode permits those edits. `REVISE` is a current-resume visibility result, never a fit or priority downgrade.
6. In `light-reuse` and `title-only`, the selected mode itself accepts a current-hash `REVISE` visibility risk. In `full`, proceeding on `REVISE` requires explicit `decisions.recruiterReviewRiskAccepted: true` bound to the current `resumeSha256`; record the acceptance rather than rewriting the verdict. `FAIL` always blocks.
7. If review exposes a genuine error in the confirmed evidence classification, return to `workflows/import-analysis.md`, explicitly reassess the facts, and rerun scoring. The reviewer must not perform that reassessment.

PDF export reruns this check and fails closed unless the current resume has `PASS` or an allowed hash-bound `REVISE` risk acceptance. `FAIL`, stale hashes, missing files, unsupported claims, and malformed review data remain blocking.

## Layout Gate

Default one-page Letter template:

```bash
npm run verify-layout -- "applications/{folder}/resume.html" -v
```

Custom or multi-page template:

```bash
npm run verify-layout -- "applications/{folder}/resume.html" -v --pages N --custom-template
```

Check height, horizontal overflow, contact wrapping, unsafe CSS, side padding, gaps, bullet lines, and visible rendering. A height pass does not override another policy failure. Automated checks mainly enforce upper bounds: manually verify the four qualification bullets occupy exactly two printed lines, experience bullets occupy one line, and no orphan word remains. Do not claim these exact counts passed solely from a successful exit code.

The Canvas/Pretext result is a fast estimate, not browser pagination. Run the normal PDF export as soon as the first complete draft passes the precheck, before spending time on visual balancing. Browser CSS layout, font shaping and fragmentation can differ from the estimate; actual PDF page count remains authoritative.

Use this exact overflow order:

1. Fix bullets failing the Experience Value Check or the standing strict one-line experience / two-line qualification limits; preserve the purpose/value connection when shortening.
2. **Compact-header exception:** on a one-page default template still using the centered header, apply the compact split header first when the header materially causes overflow; rerun layout.
3. Shorten near-wrap text, integrate supported terms into existing qualification sentences, then merge or remove the weakest evidence; rerun ATS and layout.
4. Only after content is concise, change application-local default-template gaps to `4px`, then `2px`; rerun layout.
5. Recheck after a material change. If two focused revisions do not solve the same conflict, report the exact evidence/layout trade-off instead of repeating edits. Do not silently relax the strict limits or page target.

Do not change base CSS, side padding, global font size, or page target to force a pass. Do not use inline layout overrides, fixed section heights, print hiding, clipping, or `.resume { overflow: hidden; }`. The compact header is the only layout-first exception to content-before-spacing compression. Preserve a custom template's own spacing system unless redesign was requested.

## Vertical Balance Gate

After ATS and layout height pass, inspect the rendered PDF or page image before delivery. If the bottom whitespace is visibly larger than the top whitespace, shift the application-local resume content block downward until the top and bottom whitespace are visually balanced, keeping the top whitespace slightly smaller than the bottom whitespace.

Use this only as a final visual-balancing refinement. Do not add weak content just to fill the page. Do not reduce side padding, shrink text, clip content, hide content, or create overflow. After any downward shift, rerun layout verification, re-export the PDF, confirm the page count, and inspect the rendered page again.

## Compare Preference

Compare preview is optional and never blocks finalization. Follow a recorded preference. If the user requested it, run:

```bash
npm run compare -- "applications/{folder}/resume.html"
```

Verify `compare.html` exists and record its path. If the preference is absent, record `Compare preview: Not requested` and continue without a separate pause. Regenerate a requested compare after material resume changes.

## PDF Gate

After ATS and layout pass:

```bash
npm run export-pdf -- "applications/{folder}/resume.html"
```

For a one-page resume, require no footer text or page numbers. The layout gate rejects footer elements and active CSS `@bottom-*` content; inspect the final PDF bottom margin as well. Browser `--no-pdf-header-footer` does not disable CSS page-margin content.

Treat export as fail-closed. Confirm the PDF exists, is non-empty, and its actual page count matches the declared Letter/custom target. If export or page count fails, correct the HTML/CSS, rerun ATS/layout with the same options, regenerate any requested compare, and export again.

Inspect the final PDF and record the entire Profile's actual line count in `job-analysis.md`: omitted or at most two lines, for both one- and two-page resumes. The Pretext upper-bound check is an estimate, not proof of final printed wrapping. A third Profile line requires revision and re-export before delivery.

On a page-count mismatch, inspect the retained `*.pdf.pagination-failed.pdf` diagnostic (never submit it) to identify the actual break before revising content. Do not repeatedly retry unchanged HTML, shrink fonts, or substitute a different PDF layout engine to claim the HTML template passed. A Chrome launch error or SIGABRT is an environment failure, not proof of overflow: resolve execution permissions through the supported approval mechanism before changing document content. Preserve the last approved PDF until browser export passes.

## Handoff

Record Candidate Fit/Fit Tier, Application Priority/Priority Band/action, tailoring mode, Resume Execution verdict/risk acceptance, ATS, layout, compare, PDF path, and page count in `job-analysis.md`. If a cover letter is required or requested, load `workflows/cover-letter.md`; otherwise record `Not requested / Not required`. Use `workflows/follow-up-review.md` for submission readiness and feedback. Load `workflows/application-log.md` only when tracking is requested or a status was supplied.
