# Resume Assistant — instructions for Claude

A job-search workspace for one candidate, usable from Claude Code and from Codex. The `AGENTS.md` files are the single source of rules for both tools; this file adds what Claude needs. Read the imported files before any job, resume or search work.

@AGENTS.md
@starter-workspace/AGENTS.md

## Working in this folder

- The resume project is `starter-workspace/`. Run its scripts from this folder with `npm --prefix starter-workspace run <script> -- <args>`. Paths inside `<args>` are relative to `starter-workspace/`, for example `"applications/<folder>/job-analysis.md"`.
- Load only the phase workflow that `starter-workspace/AGENTS.md` routes to, plus `starter-workspace/.private-rules.md` for resume and letter writing.
- Project commands (skills in `.claude/skills/`): `/find-jobs [direction]`, `/analyze-job <url or pasted text>`, `/tailor-resume [folder]`, `/cover-letter [folder]`, `/humanizer`. Subagents in `.claude/agents/`: `cold-reader`, `fact-checker`.
- Never send emails, messages or applications; draft them for the user. Do not commit or push a filled workspace unless the user asks (`AGENTS.md`, Workspace Rules).

## Model and effort per stage

Project commands and subagents set their own model and effort in their frontmatter, so Claude Code switches automatically when one runs:

| Stage | Command / subagent | Model · effort |
| --- | --- | --- |
| Find jobs | `/find-jobs` | Sonnet · medium |
| Analyze and triage a job | `/analyze-job` | Opus · high |
| Tailor or revise a resume | `/tailor-resume` | Opus · high |
| Cover letter | `/cover-letter` | Opus · high |
| Humanizer pass | `/humanizer` | Sonnet · medium |
| Cold read | `cold-reader` | Sonnet · medium |
| Fact check | `fact-checker` | Opus · high |

Work outside these commands: application-log updates and `npm run funnel` → Sonnet · low (Haiku is enough); outcome reviews and strategy changes → Opus · high; changes to workflow rules or multi-file refactors → Opus · xhigh. `/tailor-resume` always runs at Opus · high; Tier C edits are small, so the extra cost is small. Where frontmatter is not applied (for example a chat app that reaches this folder through a connected computer), pick the model and effort by hand from this table.

## Workflow terms and what to use in Claude

The workflow files were written for more than one agent. Where they use the terms on the left, use the tools on the right.

| Workflow text | In Claude |
| --- | --- |
| "in-app browser", "browser-visible text" | Open the posting with Claude in Chrome or the built-in browser, read the page text, and save the job-detail part to `starter-workspace/tmp/<slug>-visible.txt`. If no browser is available: `npm --prefix starter-workspace run search-jobs -- careers "<url>" --detail --format plain` (local Crawl4AI, installed with `npm --prefix starter-workspace run setup-crawl4ai`). If both fail, ask the user to paste the posting. Do not use WebFetch for posting text: it returns a summary, not the full text. |
| `$humanizer` | The `humanizer` skill, applied under `starter-workspace/templates/humanizer-resume-guardrails.md`. For every cover letter it is mandatory: call the skill with the Skill tool after the letter is written and before render or export, every time, then `npm --prefix starter-workspace run humanizer-gate -- stamp "applications/<folder>/cover-letter.md"`; any later edit needs a new call and a new stamp. `cover-letter` and `export-pdf` refuse a letter without a matching record. |
| "spawn a fresh reviewer agent" / cold read | The `cold-reader` subagent. Give it only the paths of `job-posting.txt` and the resume HTML (`starter-workspace/templates/cold-read.md`). |
| Codex sandbox, `require_escalated`, `NETWORK_DISABLED` | Not used in Claude. If a network command fails, report the error. |
| Job-board searches beyond the CLI | Follow the route `starter-workspace/workflows/job-search.md` gives for that board. Never solve a verification or CAPTCHA page and never work around a block; stop that source for the round and say so. If a connector the workflow names is not connected, say so and use the fallback it names. |
| Updating `application-log.md` from email | Only when the user asks. `npm --prefix starter-workspace run mail-scan -- --since <YYYY-MM-DDTHH:MM>` reads the mailboxes listed in `starter-workspace/workspace.config.json` → `mail.accounts`; a mail connector, when connected, is a second source for the same window. Keep the log format unchanged and never infer `Submitted`. |

## Exporting PDFs

`verify-layout` and `export-pdf` measure and print with Chrome or Chromium. In a shell that has none, `verify-layout` falls back to a Canvas estimate (`Measured: Canvas estimate`), so its line counts are approximate, and `export-pdf` cannot run. Export where a Chromium exists (`CHROME_BIN=<chromium path> npm run export-pdf -- ...` from `starter-workspace/`), and if the application folder was copied to another machine for that, copy both the PDF and the folder's `styles.css` back: export may move the top margin to balance the page's top and bottom whitespace. If the folder cannot be reached at all, say so; never ask the user to upload a resume.
