# Setup Phase

Read this file only for first-run onboarding, reusable fact-base work, or base-template creation. Return to `AGENTS.md` before changing phases.

## Read First

- `FIRST-TIME-SETUP.md`
- `USER-INTAKE.md` when manual intake is used
- `private-rules.example.md` and `workspace.config.json` for the personal rules and settings below
- `templates/custom-template-intake.md` when a custom design is requested
- `master/master-data/00-index.md` before adding reusable facts

Do not preload job-analysis, resume-finalization, cover-letter, or application-log instructions during setup.

## When Setup Is Required

Continue setup instead of tailoring a job when `npm run doctor` reports starter placeholders, the user has just copied the workspace, the reusable base is incomplete, or the fact base cannot support truthful claims.

Offer one concrete next input rather than saying only “fill the placeholders”:

- an existing resume in PDF, DOCX, HTML/CSS, screenshot/image, or Figma form;
- completed `USER-INTAKE.md` or pasted work/project/education/skill facts;
- a choice between the default ATS-first template and a custom template source.

## Fact-Base Setup

1. Read `master/master-data/00-index.md` and use the filenames that actually exist.
2. Put contact, positioning, target-role, and location facts in the profile module named by the index.
3. Put verified tools, methods, languages, and collaboration skills in the skills module.
4. Put project, experience, education, and certification facts in their most specific modules.
5. Add concise keyword-to-source-heading routes to the evidence map; do not duplicate whole narratives there.
6. Keep long career narratives, reflective reports, and case studies separate from resume-ready summaries.

Only user-confirmed facts become durable. Do not infer dates, titles, tools, metrics, outcomes, status, or work authorization from layout or generic prose.

## Personal Rules And Settings

These files hold what is specific to one candidate. Set them up once, with the user, before the first application:

1. **Private rules.** Copy `private-rules.example.md` to `.private-rules.md` and edit it. The copy is private and git-ignored; every workflow cites it by section name, so keep the headings and change the content: positioning and voice, differentiators, what counts as restricted experience and conditional degrees, local experience priority, portfolio links.
2. **`workspace.config.json`.** Replace the example persona's values: `headerLocation` (the default header location and the areas that map to a fixed value), `restrictedExperience` (the location pattern of entries kept off the resume by default and the exempt lanes; an empty pattern turns the rule off), `portfolio` (the portfolio host and project hosts whose links are tagged) and `mail.accounts` (accounts `mail-scan` may read, or an empty list).
3. **Voice guide.** Fill in `templates/voice-style-guide.md` from one or two pieces of the candidate's own writing. Until then cover letters use its plain-English defaults.
4. **Search directions.** Before the first job search, create `reports/job-search-query-library.md` and `reports/job-search-rotation.md` from `templates/job-search-directions-template.md` (`workflows/job-search.md`). Both stay private.

## Lane Base Resumes (v3)

Four one-page lane bases live in `base/lanes/{ai-product,learning-content,design-comms,ip-analysis}/index.html`, each with a byte-identical copy of `base/styles.css`. They are the starting point for every new application. `npm run doctor` fails when a lane stylesheet drifts from `base/styles.css`, and it runs `verify-layout` on every lane.

Change a lane base only when the user asks or after a funnel review shows a change is needed. Use verified facts only, keep the strict line rules, then run:

```bash
npm run verify-layout -- base/lanes/<lane>/index.html -v
npm run doctor
```

When `base/styles.css` changes, copy it into every lane folder in the same edit.

## Base Resume (content pool)

`base/index.html` is kept as a wider pool of approved wording and is not send-ready. For a fresh workspace, replace explicit starter placeholders in `base/index.html`: identity, truthful role positioning, contact links, summary, strongest evidence, relevant experience, education, skills, and certifications. Do not treat structural phrases such as “target role” or “strongest evidence” alone as placeholders; rely on `npm run doctor` and explicit starter text.

The current approved base supports one or two North American Letter pages; record the actual target and preserve the personal strict line limits. Keep it generic and reusable; job-specific targeting belongs in an application folder.

## Custom Template

Rebuild a supplied PDF, DOCX, screenshot, image, Figma reference, or design specification as semantic HTML/CSS with selectable text and real links. Keep reusable output in:

- `base/index.html`
- `base/styles.css`
- `base/cover-letter-template.html`, when applicable

Review icons, columns, tables, charts, skill bars, portraits, QR codes, image text, absolute positioning, contrast, font size, and reading order. If parsing risk is material, explain it and obtain the user's choice: ATS-first adaptation, visual-faithful design with accepted risk, or default template.

Record template mode, source type, resume page target, strict-page preference, cover-letter page target, ATS risk choice, and relevant structural notes in intake.

## Setup Verification

From the workspace root, run:

```bash
npm install
npm run audit
npm run verify-layout -- base/index.html -v
```

For a custom or multi-page template, add the declared `--pages N --custom-template` options. Fix explicit placeholders and blocking checks before starting a job. Use `npm run serve` only when visual browser inspection is useful.

## Completion

Setup is complete when reusable facts are truthful and routed by the index, the base template has no explicit starter placeholders, template/page preferences are recorded, and required checks pass. Then load `workflows/import-analysis.md` only when a target job is ready.
