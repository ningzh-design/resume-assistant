---
name: cover-letter
description: Write, confirm and export a cover letter for a job in the Resume Assistant workspace. Use for a cover letter request, or when a posting requires a letter and the user agrees.
argument-hint: [application folder name, optional]
model: opus
effort: high
---

# Cover letter

Rules: `starter-workspace/workflows/cover-letter.md`, `starter-workspace/.private-rules.md` (Cover Letters: 3 body blocks, 160–260 body words, one Letter page), `starter-workspace/templates/cover-letter-writing-guidelines.md`.

The letter complements the resume and portfolio without repeating them. Choose **Mode A** (default: one-thread narrative for UX/AI/design/creative/startup roles) or **Mode B** (structured match: opening + 2–3 contextual proof bullets + close for banking/gov/edu/checklist corporate roles). Restricted experience (`.private-rules.md`, Restricted Experience) stays out unless the role is in a lane listed in `restrictedExperience.exemptLanes` or the user approves it for this letter. For **Tier A optional postings**, proactively recommend a crisp 160–200 word letter when relocation, a career-switch bridge, or a key differentiator needs context.

1. Use the application folder of the job in this conversation (ask in one line if unclear). Read its `job-posting.txt`, `job-analysis.md` (including evidence-card bridges) and the current resume HTML. Search the fact base (`find-evidence`) for design reasoning, trade-offs, takeaways, and concrete stakes. Do a 2-minute check of the employer's public site/product when available for one verifiable observation.
2. Plan before any English prose (`workflows/cover-letter.md`, Plan Before Any English Prose): pick Mode A or Mode B; note the company/product check finding; write 2–3 candidate thread sentences with stakes S (`X -> Y via Z/S -> W`) for Mode A, or 2–3 requirement-to-judgment bullets for Mode B; build the do-not-restate list (resume and portfolio). **Show the outline in the user's language** (mode choice, company observation, candidate options, one line per block, and user decisions on employer reason / restricted experience) **and wait for the user's choice**, unless the user already gave the outline or waived it.
3. Draft `applications/<folder>/cover-letter.md` in simple, plain English as 3 body blocks (160–260 words): P1 opens with a direct hook (never `"I am applying for…"` / `"Your posting says…"`); P2 (or Mode B bullets) pairs reasoning with at least one concrete verified stake/scale; P3 applies the trait to their task (Mode A), adds only relevant practical facts that are true (for an out-of-area role: relocation at the candidate's own cost, start readiness, verified local ties), and ends with a concise, peer-level forward close (not cold `"Thank you for reading."`). No volunteered gaps. Run the review checklist in `templates/cover-letter-writing-guidelines.md`. Record the `## Cover Letter` section in `job-analysis.md`.
4. **Mandatory, never skipped: invoke the `humanizer` skill with the Skill tool** on the letter body, in plain-English mode under `templates/humanizer-resume-guardrails.md`, and remove the AI-collaboration signs in the guidelines. Applying the rules from memory or reusing an earlier invocation for another draft does not count. Save the result, then record it: `npm --prefix starter-workspace run humanizer-gate -- stamp "applications/<folder>/cover-letter.md" --note "<what changed>"`. Show the humanized draft. **Stop for the user's confirmation.**
   - Any edit after the stamp (user changes, layout or overlap fixes) makes it stale: invoke the skill again and stamp again. This applies to every letter, including short ones and rewrites.
5. After confirmation: the render and export commands refuse a letter without a matching Humanizer record (no skip flag). `npm --prefix starter-workspace run cover-letter -- "applications/<folder>/cover-letter.md" --role "<Role>" --company "<Company>"`. Resolve any resume-overlap warning, then run `verify-layout` and `export-pdf` on `cover-letter.html`; the PDF must be one page.
6. Report the PDF path and check results in a few lines.
