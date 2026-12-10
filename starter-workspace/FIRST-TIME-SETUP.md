# First-Time Setup Checklist

Use this checklist to turn a fresh copy of the starter into your own workspace, or to rebuild one. The starter ships with a fictional sample candidate (Alex Morgan, Vancouver, BC) in the fact base, the lane bases and `workspace.config.json`; setup replaces all of it with your verified facts. Agent-side details are in `workflows/setup.md`. Once setup is done, routine jobs start at `workflows/import-analysis.md`.

You can do each step yourself or ask the agent to do it with you ("set up my resume workspace").

## 1. Install And Check

From the workspace root (`starter-workspace/`), with Node.js 20.18.1 or later:

```bash
npm install
npm run doctor
```

`doctor` reports what is still missing: starter placeholders, lane bases that fail layout, a lane stylesheet that differs from `base/styles.css`, or missing tools. Google Chrome or Chromium is needed for exact layout measurement and PDF export; poppler (`pdftoppm`, `pdffonts`) is needed for the whitespace and font checks. Run `npm run doctor` again after each step below.

## 2. Create Your Private Rules

```bash
cp private-rules.example.md .private-rules.md
```

`.private-rules.md` is git-ignored and holds your standing preferences: positioning and voice, Profile and Summary of Qualifications rules, strict line counts, header and entry layout, the Top-Third Tailoring rule, Restricted Experience, portfolio links and cover-letter limits. Read it through and edit every section that describes the sample candidate. Keep the section names, because the workflows cite them.

If you have a writing sample in your own voice, fill in `templates/voice-style-guide.md`; the cover-letter phase reads it.

## 3. Edit `workspace.config.json`

The scripts read per-candidate settings from this file:

| Key | What to set |
| --- | --- |
| `headerLocation.default` | The location shown first in the resume header for local, remote and unspecified jobs (starter value `Vancouver, BC`) |
| `headerLocation.areas` | One entry per header value with the places it covers, for example `Vancouver, BC` for jobs in Vancouver and `Burnaby, BC` for the rest of Metro Vancouver. A job in any other city takes `<City, Prov> (Self-relocating)` or `Relocating to <City, Prov> in <Month>` |
| `restrictedExperience.locationPattern` | A pattern that matches the location text of experience you keep off the resume by default (for example an earlier career in another country). Leave it empty to turn the rule off |
| `restrictedExperience.exemptLanes` | Lanes whose resumes may show that experience freely, for example `["ip-analysis"]` |
| `portfolio.hosts`, `portfolio.projectHosts` | Your portfolio domain(s) and any separate project hosts, used for link checks and the `utm_campaign` tags on PDF links |
| `mail.accounts` | Mail accounts `npm run mail-scan` may read when you ask the agent to reconcile the application log; leave empty if you do not use it |

## 4. Choose Inputs

Give the agent at least one fact source:

- an existing resume in PDF, DOCX, HTML/CSS, screenshot/image or Figma form;
- a completed `USER-INTAKE.md`;
- pasted, confirmed work history, projects, education, skills, target roles and contact details.

Choose a template path:

- the default one-page North American Letter template (single column, ATS-safe, bundled Source Sans 3); or
- a custom template rebuilt from HTML/CSS, PDF, DOCX, a screenshot or image, Figma, exported CSS or design notes (`templates/custom-template-intake.md`).

Record your preferences in `USER-INTAKE.md`: target market and language, role families and industries, location and remote/hybrid preferences, work authorization (only if you choose to record it), page targets, whether cover letters are written by default, and the ATS-risk choice for a complex design.

## 5. Fill The Fact Base (`master/master-data/`)

1. Read `master/master-resume.md` and `master/master-data/00-index.md`.
2. Use the module filenames the index lists; when you add a module, add it to the index.
3. Put contact, positioning, target-role and location facts in the profile module.
4. Put verified skills, tools, methods and languages in the skills module, each with its real proficiency level.
5. Put projects, experience, education and certifications in their most specific modules. Record formal titles, employers, dates and locations exactly, and label employment, co-op, independent, volunteer and academic work as such.
6. Add concise keyword/alias → source file → heading routes to `evidence-map.md`, including boundary rows for things you must not claim.

Keep long narratives and case studies separate from resume-ready summaries. Never let the agent infer employers, titles, dates, tools, metrics, outcomes, work authorization or credentials: only facts you confirm become durable.

## 6. Rewrite The Four Lane Bases (`base/lanes/`)

Each lane base is a send-ready one-page resume for one family of roles, and every application starts as a copy of one. The starter's lanes are `ai-product`, `learning-content`, `design-comms` and `ip-analysis`, written for the sample candidate.

1. Decide what each lane means for you (`templates/triage.md`, Lanes). The four folder names are fixed in the scripts; if a lane does not fit your search, repurpose it and note its meaning in `.private-rules.md` and `templates/triage.md`.
2. Rewrite each `base/lanes/<lane>/index.html` from your fact base: name, header role, contact row with the header location first, Profile, Summary of Qualifications, experience, education, skills and certifications. Follow the line rules in `.private-rules.md`.
3. Do not edit a lane's `styles.css`; each must stay identical to `base/styles.css`. If you change the shared stylesheet, copy it into every lane folder in the same edit.
4. Replace the starter content in `base/index.html` too. It is a wider pool of approved wording, not a send-ready resume.
5. Check each lane:

```bash
npm run verify-layout -- base/lanes/ai-product/index.html -v
npm run verify-layout -- base/lanes/learning-content/index.html -v
npm run verify-layout -- base/lanes/design-comms/index.html -v
npm run verify-layout -- base/lanes/ip-analysis/index.html -v
```

For a custom template, rebuild the source as semantic HTML/CSS with selectable text and real links (never one image), keep the reusable output in `base/index.html`, `base/styles.css` and, when applicable, `base/cover-letter-template.html`, and review reading order, icons, tables, columns, charts, skill bars, portraits, QR codes, image text, contrast and absolute positioning. Record whether you chose an ATS-first adaptation, a visual-faithful design with accepted parsing risk, or the default template. Custom or multi-page bases are verified with `--pages N --custom-template`.

## 7. Create Your Search Directions

Job search runs one direction per batch, and the directions are yours. `templates/job-search-directions-template.md` holds the format for both files:

- `reports/job-search-query-library.md`: your directions (a handful works best), the lane each one triages against, and the queries and locations for each;
- `reports/job-search-rotation.md`: one row per direction with the date it was last searched.

Create the `reports/` folder and write both files from the template. They are git-ignored. Without them the agent will not run a search.

## 8. Verify Setup

```bash
npm run audit
npm run doctor
```

Use `npm run serve` only when a browser preview is useful. Setup is ready when the sample candidate and explicit starter placeholders are gone from the fact base, the lane bases and the config; fact routes use the current index; template and page preferences are recorded; and the checks pass.

## 9. Start The First Job

For an HTTP/HTTPS posting, capture the complete visible job-detail text in a browser (Claude in Chrome or the built-in browser in Claude; the in-app browser in Codex) and save it before import:

```bash
npm run import-job -- "https://example.com/jobs/role" --browser-text "tmp/job-visible.txt"
```

URL-only import is disabled. If browser capture is unavailable, paste the visible description into a file and use that for `--browser-text`. In Claude Code you can simply run `/analyze-job <url>`. The agent then follows `workflows/import-analysis.md` and ends with the verdict and the question whether to tailor the resume.
