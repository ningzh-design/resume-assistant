# Resume Assistant

A workspace for running a job search with an AI coding agent. The agent finds leads, decides which postings are worth the effort, tailors a resume and (when needed) a cover letter from verified facts only, and exports checked PDFs. It works with Claude Code and with Codex.

This repository ships:

- `starter-workspace/`: the template workspace (rules, phase workflows, a fact-base template, four sample lane resumes, the resume and cover-letter HTML/CSS templates, and the Node scripts that check and export them);
- `AGENTS.md`, `CLAUDE.md` and `.claude/`: the entry rules, Claude Code project commands (`/find-jobs`, `/analyze-job`, `/tailor-resume`, `/cover-letter`, `/humanizer`) and two subagents (`cold-reader`, `fact-checker`);
- `codex-skills/resume-assistant/`: an installable Codex skill that routes into the same workspace rules.

The starter content describes a fictional sample candidate, Alex Morgan. Setup replaces it with your own verified facts.

![Resume Assistant workflow overview](starter-workspace/docs/workflow-overview-image2.png)

## Repository Roles

| Location | Responsibility |
| --- | --- |
| `AGENTS.md` | Reply Contract: verdict-first analysis replies, never ask for a resume upload, no unrequested advice |
| `CLAUDE.md`, `.claude/` | Claude Code entry file, project commands, subagents and permissions |
| `codex-skills/resume-assistant/` | Minimal Codex skill contract and a fallback reference for folders without local rules |
| `starter-workspace/AGENTS.md` | Working rules and the phase router |
| `starter-workspace/workflows/` | Setup, job search, import and analysis, resume finalization, cover letter, tracking and review |
| `starter-workspace/templates/` | Triage and evidence standards, analysis and letter templates, search-directions template |
| `starter-workspace/master/` | Reusable verified fact base |
| `starter-workspace/base/` | Shared stylesheet, bundled fonts, cover-letter template and the lane base resumes under `base/lanes/` |
| `starter-workspace/workspace.config.json` | Per-candidate settings the scripts read: header locations, restricted experience, portfolio hosts, mail accounts |
| `starter-workspace/applications/` | One private folder per job (git-ignored) |

## Create A Private Workspace

Requirements: Node.js 20.18.1 or later (22 or later for exact print-layout measurement), Google Chrome or Chromium for layout measurement and PDF export, and optionally poppler (`pdftoppm`, `pdffonts`, `pdfinfo`) for the whitespace and font checks.

Copy the repository without its Git history to a private folder, then install and check:

```bash
rsync -a --exclude .git --exclude node_modules ./ ~/Documents/my-resume-assistant/
cd ~/Documents/my-resume-assistant/starter-workspace
npm install
npm run doctor
```

Then follow `starter-workspace/FIRST-TIME-SETUP.md`. In short: copy `private-rules.example.md` to `.private-rules.md` and edit it, edit `workspace.config.json`, fill `master/master-data/`, rewrite the four lane bases, and create your search-directions files from `templates/job-search-directions-template.md`.

### Claude Code

Open Claude Code at the root of your private copy. `CLAUDE.md` imports both `AGENTS.md` files, and the commands in `.claude/skills/` become available. Scripts run from the root as `npm --prefix starter-workspace run <script> -- <args>`.

### Codex

Open Codex at the root of your private copy; it reads the `AGENTS.md` files directly. To make the skill available in every folder, install it:

```bash
mkdir -p ~/.codex/skills/resume-assistant
cp -R codex-skills/resume-assistant/. ~/.codex/skills/resume-assistant/
```

The installed skill is a copy. Reinstall after changing the repository's skill files, then start a new Codex task. The cover-letter gate also needs a `humanizer` skill in Codex (`$humanizer`); the copy under `.claude/skills/humanizer/` is the same third-party skill with its own license.

## The v3 Flow

The single criterion for every step is whether this employer invites the candidate to an interview. Coverage, records and checks are means to that; verified facts are the boundary.

1. **Lanes.** Instead of one base resume, the workspace keeps four one-page lane bases under `base/lanes/` (the starter's example lanes are `ai-product`, `learning-content`, `design-comms` and `ip-analysis`). Each is a send-ready starting point for one family of roles.
2. **Search, one direction per batch.** You define your search directions and their queries in `reports/job-search-query-library.md`; each search batch covers exactly one direction, shows a triaged shortlist in chat and stops. `reports/job-search-rotation.md` records which direction was searched when.
3. **Import and history check.** The complete visible posting text is captured in a browser and imported with its URL. A read-only check against `application-log.md` surfaces earlier applications and reposts.
4. **Requirement Inventory.** The agent reads the whole posting, not only the requirements list, and numbers every condition (R1, R2 …) with a level (Must / Core / Should / Verify) and a kind (capability / eligibility / application).
5. **Five-minute triage.** Knockouts plus six 0–2 signals give a tier: **A** (full tailoring and a cold read), **B** (targeted edits), **C** (light reuse while the posting is fresh) or **skip** (stop and say why). The tier sizes the effort; it is not an interview probability.
6. **Evidence cards.** For tiers A, B and C, every Must and Core requirement gets a card: all candidate evidence found across the fact base (`npm run find-evidence`), the one chosen for this employer, its strength (direct / partial / transferable / gap) and, for a transferable skill, the bridge and its limit.
7. **Verdict.** The analysis reply is a short fixed block: apply / worth a try / do not apply, the Must-have coverage, the decisive matches, the most likely screen-out reason, and one question: tailor the resume?
8. **Tailoring from a plan.** `npm run start-resume` copies the triaged lane base. The Summary Map ties each qualification line to supported requirements, and every bullet gets a recorded purpose before it is written.
9. **Top-Third Gate.** The header, the first two qualification lines and the opening of the first entry must show the two or three requirements the screen is decided on, in the posting's own words. Six recorded lines are checked against the posting, the plan and the resume HTML by `check-analysis --stage resume` and `export-pdf`.
10. **Layout and PDF checks.** `verify-layout` measures Chrome's print layout (the PDF's own layout): page count, line counts per Profile, qualification and bullet, and the header location. `export-pdf` is fail-closed: it reruns the analysis, ATS-keyword and layout checks, verifies that the bundled static Source Sans 3 fonts are embedded as TrueType with no Type 3 fallback, and balances top and bottom whitespace on a one-page resume.
11. **Cover letters.** Written when required, requested, or useful on a Tier A posting. The letter complements the resume rather than restating it: 160–260 words in three body blocks on one Letter page, as a one-thread narrative (Mode A) or a structured match (Mode B), with an outline confirmed first. Every letter passes the humanizer skill before render; `npm run humanizer-gate -- stamp` records the pass against the letter's SHA-256, and the render and export commands refuse a letter without a matching record.
12. **Tracking and review.** The application log changes only on your explicit request; a generated PDF never means "submitted". `npm run funnel` reports conversion by lane, channel, posting age and tier so the search directions and lane bases can be adjusted from outcomes.

The agent pauses for you at two points by default: the verdict question after analysis, and the cover-letter text before it is rendered. Nothing is ever sent or submitted by the agent.

## Templates

The default template is a single-column, ATS-safe Letter page with a centered header, set in the bundled Source Sans 3 fonts. Strict line counts and other standing preferences live in your `.private-rules.md`.

The agent can also rebuild a reusable template from HTML/CSS, PDF, DOCX, a screenshot or image, a Figma reference, exported CSS or design notes. The result should use semantic selectable text and real links, not an image-only page. Review multi-column reading order, icon-only labels, tables, charts, skill bars, portraits, QR codes, image text and heavy absolute positioning before adopting a visually complex template.

![Resume template preview](starter-workspace/docs/base-resume-template.png)

## Privacy

Treat every filled working copy as private. Before publishing anything derived from one, check for real facts, contact details, portfolio links, job text, browser captures, generated files, application records, private rules, temporary files and research reports.

`.gitignore` keeps `starter-workspace/.private-rules.md`, `applications/`, `reports/` and `tmp/` out of commits, but it is a safety layer, not a guarantee: your fact base, lane bases and `workspace.config.json` are tracked files. Work in a private copy, create public changes from a clean checkout, and review staged files explicitly.

Automated job-board access may conflict with a platform's terms of service. Keep searches personal and low-volume, and treat search output as leads, not verified facts.

## License

MIT. See `LICENSE`.

- The Source Sans 3 fonts in `starter-workspace/base/fonts/` are licensed under the SIL Open Font License 1.1 (`starter-workspace/base/fonts/OFL.txt`).
- The `humanizer` skill in `.claude/skills/humanizer/` is third-party software under its own `LICENSE` in that folder.
- The optional employer-page crawler uses Crawl4AI. This product includes software developed by UncleCode (https://x.com/unclecode) as part of the Crawl4AI project (https://github.com/unclecode/crawl4ai). See its [license and attribution requirement](https://github.com/unclecode/crawl4ai/blob/v0.9.3/LICENSE).
