# Independent Recruiter Review Rubric

Use this for a Tier A role (workflow v3), a validated `priority-apply` role (v2 folders), or when the user explicitly requests recruiter review.

## Reviewer Boundary

Act as the hiring-side screener, not the resume writer. Read the complete posting and current resume only. Do not use the writer's Candidate Fit, Application Priority, intended strategy, private fact base, or earlier review. Do not edit files or infer experience that is not visible in the resume.

This review has `reviewScope: "resume-execution-only"` and `fitReassessed: false`. It judges whether the current document exposes supported evidence. It cannot downgrade the triage tier, Candidate Fit, Priority Band, or the application action. A genuine analysis error must be reassessed separately against the fact base.

## Score

- Core signal visibility: `0–30`
- Evidence quality and credibility: `0–25`
- Recruiter screenability: `0–20`
- Role-specific clarity: `0–15`
- Risk and gap handling: `0–10`

The total must equal the five scores.

- `PASS`: total `80–100` and no critical gap.
- `REVISE`: total `65–79`, or a fixable critical visibility gap at any score. This is a resume result, not a statement that the candidate is unsuitable.
- `FAIL`: total below `65`, a central factual mismatch, or a hard screening failure. This remains blocking.

Judge whether the resume itself makes the match visible within a short recruiter scan. ATS keyword presence alone is not evidence.

Scan the entire posting for independently testable necessary conditions, including those outside requirements headings. Preserve AND/OR, equivalent qualifications, thresholds, proficiency and negation; distinguish explicit necessity, core duties, preferences and ambiguity. Check each necessary condition against an exact supported phrase in the four grouped qualifications and corresponding lower evidence. Report partial/absent/unclear coverage rather than inferring that a group label covers every condition. This judges visible resume execution only, not private evidence availability or Candidate Fit.

For Summary of Qualifications, first read the labels, then the full statements: do they expose distinct employer priorities and concrete evidence contexts, with appropriate claim boundaries? Concrete work, outputs and users can identify the evidence without repeating software/project/employer names; do not demand a proper name in every bullet. Check whether included names add screening or role-context value, or crowd out useful contribution details. Follow central claims to the lower experience/project or credential and check that it supplies useful supporting detail. Flag generic self-ratings, repetitive themes, unsupported summaries, missing evidence destinations, or a central requirement obscured by peripheral strengths. Use the existing visibility/credibility/screenability dimensions; do not add another score or treat four strong bullets as proof that all job requirements are met.

For each central responsibility, identify the hiring purpose from the posting, distinguishing explicit purpose from inference. Check whether the visible experience shows a specific contribution, its recipient/context, and a relevant result or use. Tools, task lists and quantities alone do not establish value; generic benefit language does not repair the omission. Qualifications and eligibility screens should be checked directly, without forcing a work-value claim.

Read each important experience as a whole as well as bullet by bullet. The main relevant contribution and responsibility scope must remain visible; a list of tiny operations does not pass merely because every item includes a purpose phrase. Operational details are useful when they demonstrate a key skill, judgment, constraint or effect. Flag fragmented asset/task lists that obscure the actual work, while also rejecting unsupported upgrades to strategy, leadership, ownership or business impact. Treat this as part of the existing evidence and visibility assessment, not a new score.

For every retained experience bullet, state the concrete capability, judgment or responsibility a recruiter could reasonably infer from its visible evidence. Flag bullets whose takeaway is vague, unrelated to the role, duplicated, or stronger than the evidence. Do not request the writer's intended takeaway or private candidate comparison; assess what the resume actually communicates.

Evaluate the meaning of the candidate's wording: a stated design purpose is not proof of an achieved result, delivery is not adoption, and scale is not impact. Do not assume missing outcomes or validate private facts you cannot see. Cite the exact bullet or entry that lacks a clear value connection. Treat a fixable absence of value on a central requirement as a critical visibility gap (`REVISE` unless a `FAIL` condition applies), even when keywords and total score would otherwise pass.

## Required Machine-Readable Block

Save exactly one block in `recruiter-review.md`:

```recruiter-review
{
  "version": 2,
  "reviewerMode": "independent-recruiter-agent",
  "trigger": "tier-a",
  "reviewScope": "resume-execution-only",
  "fitReassessed": false,
  "postingReviewed": true,
  "resumeReviewed": true,
  "postingSha256": "SHA-256 of job-posting.txt",
  "resumeSha256": "SHA-256 of the reviewed resume.html",
  "scores": {
    "coreSignalVisibility": 0,
    "evidenceQuality": 0,
    "recruiterScreenability": 0,
    "roleSpecificClarity": 0,
    "riskHandling": 0
  },
  "total": 0,
  "verdict": "FAIL",
  "criticalGaps": [],
  "requiredChanges": []
}
```

Use `trigger: "tier-a"` for v3 Tier A, `"priority-apply"` for v2 folders, and `"user-requested"` when the user asks for a review of any other role. After the block, add one concise table covering requirement, hiring purpose/basis, visible bullet evidence, value/claim boundary, and missing connection; then no more than five prioritized changes. Do not request the writer's private analysis (evidence cards, Summary Map or bullet plan).

Compute both hashes from the files actually supplied to the reviewer. Any later posting or resume change invalidates the review and requires a fresh agent.

## Verdict Handling

- `PASS`: continue.
- `REVISE` with `light-reuse` or `title-only`: the selected mode accepts the documented visibility risk for this reviewed resume; it never accepts unsupported claims.
- `REVISE` with `full`: revise supported content, or proceed only after explicit risk acceptance bound to the current `resumeSha256` is recorded in workflow state.
- `FAIL`: stop in every mode. Risk acceptance cannot override it.

Never change `fitReassessed` to true inside this review. If the writer confirms that the analysis classified evidence incorrectly, return to analysis, rescore Candidate Fit and Application Priority, and obtain a new review after the resume changes.
