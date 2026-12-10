# Humanizer Guardrails For Job Materials

Use the installed `humanizer` Skill as a language-editing gate after an evidence-first draft. Record the version actually loaded; if none is declared, record its path instead of assuming a version.

Humanizer may improve rhythm, specificity of phrasing, sentence variety, and candidate voice. It must not change the evidence model, application strategy, document structure, or validation requirements.

## Allowed Scope

- Resume: retained Profile, Summary of Qualifications sentences, and candidate-authored project/experience prose. Preserve the Profile keep/omit decision and its distinct role; do not reintroduce an omitted section.
- Cover letter: salutation, body prose, and signoff wording when appropriate.
- Voice calibration: for cover letters, use `templates/voice-style-guide.md` (filled in from the candidate's own writing) as the default voice reference alongside any supplied sample. If it is still unfilled and no sample is supplied, use restrained, professional English rather than inventing a personality.

Do not run Humanizer on names, contact details, links, formal employers, formal job titles, dates, locations, credentials, certifications, section headings, compact Skills lists, role/company names, or machine-readable workflow data.

## Protected Content

Before the pass, make a compact checklist of:

- every verified fact, metric, outcome, tool, credential, date, and evidence boundary in scope;
- each necessary condition's exact qualification coverage and factual qualifiers; each experience bullet's intended recruiter takeaway, selected proof, contribution/context and value connection to its mapped hiring purpose; preserve the distinction between achieved results, confirmed uses and intended purposes;
- every supported ATS `Must Use` term and any exact product, platform, domain, or method wording;
- every verified cover-letter observation, judgment, trade-off, work preference, transition reason, and candidate-specific detail;
- the active constraints from `.private-rules.md`: optional Profile, two short sentences in one plain paragraph when kept, maximum two final printed lines for the entire Profile; exactly four qualification bullets at two rendered lines each; experience bullets one rendered line and at most four per entry; cover letter three body blocks (Mode A: three prose paragraphs; Mode B: opening paragraph + 2–3 contextual bullets + closing paragraph), 160–260 body words and one Letter page.
- Use actual rendering, not fixed character quotas. Do not add filler after keywords or shrink meaningful evidence to meet a guessed character width. Preserve the active one-or-two-page target.

Humanizer changes language only. It must not add anecdotes, opinions, humor, tangents, uncertainty, casual fragments, unsupported specificity, company research, or new claims. For resumes, disable the Skill's optional personality-and-soul additions. For cover letters, warmth may come only from the candidate's verified details and demonstrated voice; preserve those human signals instead of replacing them with polished corporate phrasing. Cover letters use plain-English mode: short sentences, common words, one idea per sentence, and removal of the AI-collaboration signs listed in `templates/cover-letter-writing-guidelines.md`. Protect the thread sentence, the links between paragraphs (the opening sentence of P2 and P3) and the user's own reasons; do not smooth them into generic motivation, and do not reintroduce resume bullet wording the draft deliberately left out. Enforce the posture recorded in `.private-rules.md` (Positioning And Voice): plainspoken, simple, modest, and accessible English. Reject both over-claiming and self-deprecation. Strip out pretentious AI/corporate cliches (`grounded in`, `deliberately pairing that analytical foundation with`, `affinity for`, `seamless`, `leverage`, `versatile`, `dynamic`, `robust`, `unique blend`).

## Required Sequence

1. Draft from confirmed evidence anchors first.
2. Snapshot protected content and ATS terms.
3. Invoke the humanizer skill in neutral professional mode only on the allowed prose.
4. Review the diff. Reject any unsupported addition or protected-token change instead of rationalizing it.
5. Recheck facts, the Writing Checks in `workflows/resume-finalize.md` (v2 folders: the Qualifications Scan Check and Experience Value Check in `workflows/legacy/resume-finalize-v2.md`), ATS coverage, active word/paragraph limits, and layout after accepted edits. Reject edits that lose an independently required condition, change a bullet's proof purpose, turn a complete contribution back into a task/count list, or replace specific value with a generic benefit.
6. Export or present the document only after its normal workflow gates pass.

Do not optimize for AI-detector scores or promise that text will bypass detection. The goal is clear, credible, candidate-specific English.

Record the Skill version, edited scope, voice sample used or `Not provided`, protected-fact result, ATS regression result, and layout recheck in `job-analysis.md`.
