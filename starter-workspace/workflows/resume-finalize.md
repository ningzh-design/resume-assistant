# Resume Tailoring And Finalization Phase (workflow v3)

Read this file after the user says yes to tailoring (or asked for tailoring in the first place), or when fixing an existing target resume. The resume to edit is always in this workspace; never ask the user to upload one (Reply Contract in the root `AGENTS.md`). v2 folders that carry an `analysis-score` block follow `workflows/legacy/resume-finalize-v2.md`.

Purpose (`AGENTS.md`, The One Goal: An Interview): the tailored resume exists to get this employer to invite the candidate to an interview. Every edit is judged by whether it makes the ATS filter, the recruiter's ten-second scan or the hiring manager's read more likely to end in that invitation. The plan starts from the Role Snapshot lines "Top screening requirements" and "Interview case": the page must deliver the `win` in its top third and deal with the `screen-out` reason as far as the facts allow.

Order: start from the lane base → Summary Map → Entry And Bullet Plan → write → writing checks → Humanizer → ATS → cold read (Tier A, or on request) → layout → PDF. The summary and every bullet are planned from the evidence cards before any sentence is written (`templates/evidence-analysis.md`, Parts 3–4).

## Read First

- The active folder's `job-analysis.md` (Requirement Inventory, Triage, Role Snapshot, Evidence Analysis cards and Compact Checks, ATS Keywords, Resume Plan) and `workflow-state.json`
- `templates/evidence-analysis.md`, Parts 3–4
- The lane base named by `triage.lane`: `base/lanes/<lane>/index.html`
- `.private-rules.md` (writing, layout and truth rules)
- `templates/humanizer-resume-guardrails.md`
- `templates/cold-read.md` for Tier A or on request
- Only the fact-module headings cited on the cards

A folder whose `job-analysis.md` has no `<!-- evidence-analysis: N -->` marker was analysed before evidence cards existed. For a revision, keep its existing matrix. For new tailoring work in it, add the Requirement Inventory, cards and Resume Plan first, then add the marker.

## Start From The Lane Base

```bash
npm run start-resume -- "applications/{folder}"
```

This copies the lane base and `styles.css` into the folder as `{Name}-{Role}-{Company}.html`, retitles it, tags every portfolio link with `utm_source=resume&utm_medium=pdf&utm_campaign=<folder name>&utm_content=<page>` (recorded in `tracking.portfolioUtm`) and records `outputs.resumeHtml`. Keep those tagged links when editing; `export-pdf` re-tags any portfolio or project-site link that lacks them (the hosts listed in `workspace.config.json` → `portfolio.hosts` and `portfolio.projectHosts`), for resumes and cover letters alike (`utm_source=cover-letter`). The visible link text stays the bare portfolio domain (`alexmorgan.example` in the starter). When the portfolio has more than one landing page, the header Portfolio link points to the one that fits the job (the lane base sets the default): check it against the job and change only the `href` when the job leans the other way (`.private-rules.md`, Portfolio Link By Direction). It refuses to overwrite an existing resume or to start a `skip` job. Each lane base already passes the strict rules (one page, untitled two-line Profile, exactly four two-line qualifications, one-line bullets) and contains only verified facts. Tailoring edits content inside that shell; it does not rebuild it.

All lanes: the template uses bundled static `Source Sans 3` TrueType fonts (`base/fonts/`, enforced as `CID TrueType` with no `Type 3` fallback), a centered single-column three-row header (Bold Name → Semibold dark `.role` → single-line `.contact-list` separated by `|`, LinkedIn shown as its full address, for example `linkedin.com/in/alex-morgan-example`, in the default header of five items or fewer, with `.contact-list-compact` when a longer location item pushes the row past `540px`, and shortening LinkedIn display text to `LinkedIn` with full `href` if still over `540px`; when a sixth item such as a second social account is added, the social links show their names (`LinkedIn`, `Instagram`) with full `href`s; no `Portfolio:`/`LinkedIn:`/`Email:`/`Phone:` prefixes), 3-tier vertical spacing (`8px` sections > `5px` experience entries > `2px` bullets), bold uppercase `h2` headings with no rule underneath and a `0.75px` `#e2e8f0` hairline (`h2::after`) running from the heading text to the right edge (never `text-transform: capitalize`), italic organization lines with `tabular-nums` right-aligned dates, short project-link anchors (`<a>Project Name</a> | Context`, never wrapping the whole `.entry-meta` line in `<a>`), and single-line Certification rows (`<h3>Cert <span class="cert-issuer">— Issuer</span></h3>` + right-aligned date in `.entry-heading`). The first contact item (`<li class="contact-location">`) follows the header-location rule, whose values come from `workspace.config.json` → `headerLocation`: the `value` of the area whose `places` include the job's city (starter example: `Vancouver, BC` for a Vancouver job, `Burnaby, BC` for a job elsewhere in Metro Vancouver), `headerLocation.default` (`Vancouver, BC`) for remote or unspecified roles, and `<City, Prov> (Self-relocating)` or `Relocating to <City, Prov> in <Month>` for a job in any other city. Never write a generic `Open to relocation`. Education and experience `.entry-meta` locations remain the true historical locations (`.private-rules.md`, Entry And Header Layout). Do not add a `Location:` label or a second relocation line to the header. For `ip-analysis` and experience-driven, multi-degree, or non-design/non-media roles, place **Experience before Education** so primary work evidence sits in the top third. A local co-op, internship or job that the private rules give priority stays in the first two experience entries with two or three bullets (`.private-rules.md`, Local Employment Priority).

The lane bases replace `base/index.html` as the starting point. `base/index.html` stays as a wider content pool of approved wording to borrow from; it is not send-ready.

## Plan The Summary (Summary Map)

Fill `### Summary Map` in the Resume Plan before writing Q1–Q4:

1. Take every Must and Core capability row whose card is not a gap. Each needs a main Q with its own proof phrase.
2. Four or fewer rows: one Q per row. Fewer than four: the spare Q goes to the strongest supported Should row or differentiator. More than four: group rows that share evidence or a work area; each covered row still needs its own proof phrase inside the Q. Rows that cannot fit go on the `Not in summary` line with the reason and where they are proven instead.
3. Use the evidence chosen on each card, but write the Q at capability level: what the candidate can do and at what level (independently, end to end, for a real client, in a workplace team, shipped, years), with screened tool names and no project, client or employer names, storylines or single-project numbers. Generalise without inflating (a client stays singular; course, independent and proposal work keeps its nature). A recognised name stays only under the known-name exception, recorded on the `Known names kept` line. Order Q1–Q4 by screening weight: the supported screening-decisive rows go in Q1–Q2, and the first entry below backs them. State each row at its full true strength; keep the qualifiers the facts need and add no others.
4. Never cover a gap row. A partial or transferable row appears only at its real level (for example "Figma (primary), Adobe XD (basic)").
5. Name the entry and bullet below that backs each Q.

Wording, the four-item and two-line limits and the information-choice table are in `.private-rules.md` (Summary Of Qualifications).

## Plan Every Bullet (Entry And Bullet Plan)

Fill `### Entry And Bullet Plan` before editing any entry:

1. Decide which entries appear and in what order. Apply the local internship/work priority in `.private-rules.md` (Local Employment Priority) first: retain the prioritized local entry by default and select its most relevant contributions before trimming project detail. Its workplace delivery and feedback evidence is not automatically removed as unrelated-industry work. Earlier-career or unrelated-industry entries (including restricted experience) stay only when they prove a Must/Core row or a differentiator the posting values, more strongly than or differently from the recent evidence; otherwise remove the whole entry (`templates/evidence-analysis.md` §4.1). A restricted-experience entry kept on a resume outside the exempt lanes takes the two-part heading `<recorded project role or functional description that fits the job> / <formal title>`, and the conditional degrees are listed when the posting requires a university degree or a bank, government or education employer's posting mentions one (`.private-rules.md`, Restricted Experience). For each entry kept, write an **entry claim**: what this experience proves for this job as a whole (capability, setting, level, rows). The bullets must add up to it.
2. **Structure each entry** (`templates/evidence-analysis.md` §4.2): B1 is the `lead`, the main contribution and scope. Every later bullet is a `detail`, `step`, `quality`, `result` or `extension` and names the earlier bullet it builds on. Default order: lead → detail or step (in working order) → quality → result. Later bullets name the same work object as the lead so the link is visible. A bullet that cannot build on anything in the entry is replaced, or kept as an `extension` only when it proves another requirement that matters and the link is stated.
3. Give every bullet in the final resume a row, including lane-base bullets kept unchanged: role, builds on, action (`keep`, `rewrite`, `new`, `remove`), the rows it covers, and the reader takeaway: the specific conclusion a recruiter should draw ("Can … for … at …").
4. A kept bullet that covers no row of this job is replaced with evidence for an uncovered or weakly covered requirement, or removed. Two bullets with the same takeaway are merged or one is replaced.
5. Write each new or rewritten bullet from its takeaway and its role: contribution + recipient or context + supported use or result (`.private-rules.md`, Experience Bullets). The takeaway itself is not copied into the resume.
6. **Read-through test** per entry: read the heading and bullets in order, alone, and write down what they prove. If it differs from the entry claim, reorder, rewrite or remove.

## Edit Scope By Tier

| Tier | What to change | Typical time (analysis + tailoring) |
| --- | --- | --- |
| A | Header role, Profile keep/omit/rewrite, Q1–Q4 from the Summary Map, any bullet; add or swap entries when a card shows stronger evidence | 60–90 min including outreach |
| B | Header role; the Q1–Q4 items the Summary Map needs; bullet reordering within entries; up to three bullet swaps or rewrites, chosen from the rows the plan marks as uncovered, off-purpose or unlinked, with a missing lead fixed first | 30–45 min |
| C | Header role; only the Q lines the Summary Map shows missing a supported Must or Core row; supported Must Use keywords in existing sentences; bullets reordered within an entry so the lead comes first; one new lead where an entry has none; whole earlier-career or unrelated-industry entries removed when they fail the inclusion test; otherwise bullets stay unless one contradicts the posting | 15–25 min |

Rules that hold at every tier:

- The tier scope is a time budget, not a ceiling on what the interview needs. If a supported screening-decisive row is not visible in the header role, Q1–Q2 or the first entry, fix that at any tier, and note the extra edit in the Resume Plan.
- When two true options compete for the same space, the one that does more for the interview case stays.
- Formal titles, employers, dates, locations and credentials stay exactly as in the fact base. A header role is a target title, not a past title. One recorded form adds to a title: the two-part heading of a restricted-experience entry on a resume outside the exempt lanes, `<recorded project role or functional description> / <formal title>` (`.private-rules.md`, Restricted Experience).
- New wording must trace to a fact file through its card and plan row. Record new or changed claims in the Resume Plan.
- Keep the lane's page target (one page). Move to two pages only with a recorded reason; then follow the multi-page footer rule in `.private-rules.md`.
- When a swap makes a line too long, choose different evidence or a shorter complete contribution. Do not shrink fonts, spacing or margins, clip, hide, or drop the recipient/value to squeeze a line.

## Writing Checks (all tiers)

Before Humanizer and again after final edits:

1. **Summary against the map:** exactly four Q items; each opens with a bold capability label; each covered row has its own capability phrase, as planned; no project, client or employer name outside the recorded exceptions, no single-project numbers, no inflated generalisation; reading only the four Qs gives the overall capability picture; no Q implies a gap row; each Q can be confirmed in the entry named in the map.
2. **Bullets against the plan:** every bullet has a plan row with a specific takeaway; read the line alone and check that it leads to that takeaway; read each entry's bullets in order and check that they build its entry claim (lead first, each later bullet visibly linked); each states a complete contribution, who it served and a supported result or use; no task lists; no outcome without a source; direct/transferable/academic/independent boundaries preserved.
2a. **Hiring-manager cringe check & trivial-detail ban (all tiers, including `keep` bullets):** lane-base bullets are never exempt from review. Read every single bullet in the final HTML on its own and ask: *"Would a hiring manager see this as real professional contribution, or as padding with a five-minute micro-tweak?"* Any bullet that only describes a local UI tweak (e.g. enlarging thumbnails, changing font size or button colour, moving a single link, adding one gallery block)—even with a `to/for` purpose clause—fails immediately. Rewrite it at deliverable/iteration level or delete it; fewer strong bullets always beat padding.
2b. **Pass-through hygiene check (all tiers):** confirm (a) every experience entry has at least one bullet (no heading-only shells); (b) no unexplained internal acronyms (an employer's system or program abbreviation) appear anywhere on the page; (c) Q1–Q4 open with the capability/action verb right after `<strong>...:</strong>`, placing honest qualifiers (`course project`, `co-op`, the country of earlier work) naturally later in the sentence; (d) no blank `.entry-meta` location `<p></p>`; and (e) the centered header's `.contact-list` stays on one line with `<li class="contact-location">` as the first item (no `Location:` prefix), holding the value the header-location rule gives for the job (`workspace.config.json` → `headerLocation`; `<City, Prov> (Self-relocating)` or `Relocating to <City, Prov> in <Month>` for a job outside the configured areas). `verify-layout` enforces the structural rules, including the header location's position and allowed formats, blocks self-praise and stock phrases (*proven track record*, *results-driven*, *passionate* and similar) in the Profile and Q1–Q4, and warns on the other quality patterns.
3. **Profile:** keep only when it explains a background-to-role connection the qualifications do not; at most two printed lines; omit the whole block otherwise.
4. **Top-Third 10-second gate (cover the rest of the page):** look only at the top third of the page (centered header role + the `.contact-location` item, optional Profile, the four bold Q labels with Q1–Q2, and the first entry's heading and lead bullet). Confirm in 10 seconds: (a) target identity and the location item (the configured value for the job's area, otherwise `<City, Prov> (Self-relocating)` or `Relocating to <City, Prov> in <Month>`) are immediately clear; (b) the 2–3 screening-decisive JD requirements are visible in Q1–Q2 using the posting's own supported terms (not generic synonyms); (c) no AI-sounding filler or self-praise slows the scan; and (d) the first entry's lead bullet immediately backs the Q1–Q2 claim with concrete delivery. If any check fails, reorder or rewrite before going on. Then check that the page does what the plan said about the `screen-out` reason. **Record the gate:** fill the six lines under `### Top-Third Gate` in the Resume Plan (`templates/evidence-analysis.md`, Part 5): lines 1–5 with the plan before editing, the `10-second check: pass YYYY-MM-DD` line after looking at the rendered top third. The plan check below and `export-pdf` compare those lines with `job-posting.txt`, the Summary Map, the bullet plan and the resume HTML, and stop when the header location breaks the city rule, a decisive row is not covered in Q1–Q2, a recorded JD term is missing from the posting or from Q1–Q2, or the first entry's heading and first two bullets share no recorded term with Q1–Q2. A JD term that appears nowhere below the summary gives a warning; report it in the handoff instead of adding an unsupported bullet.
5. **Plan check:**

```bash
npm run check-analysis -- "applications/{folder}/job-analysis.md" --stage resume
```

Tier C keeps most bullets as `keep`, so the line-level parts of checks 2 and 3 apply mainly to lines it changed; the entry structure and checks 1, 4 and 5 apply in full.

## Humanizer Gate

For any changed candidate prose (Profile, qualifications, bullets, cover letter): list protected facts, metrics, names and Must Use terms; run the humanizer skill in neutral professional mode with no invented anecdotes or opinions; reject edits that change protected content; record scope and result in `job-analysis.md`. Unchanged lane-base sentences do not need to be re-run. After Humanizer, reread each changed line against its plan row: the takeaway and the proof phrase must survive.

## ATS Gate

```bash
npm run check-ats -- "applications/{folder}/{file}.html"
```

`full` mode (Tier A/B) needs every supported Must Use term to appear naturally. `light-reuse` (Tier C) records missing terms as an accepted visibility risk. Unsupported / Do Not Use terms always block. Rerun after content changes.

## Cold Read (Tier A by default, otherwise on request)

Replaces the scored recruiter review of the v2 flow (`templates/cold-read.md`).

1. Give a fresh reader only `job-posting.txt` and the resume HTML: a subagent or new agent with no other context (Claude Code ships a `cold-reader` subagent in `.claude/agents/`). Save its answer as `cold-read.md`.
2. Compare it with the plan in `### Cold Read` under the Resume Plan: positioning, top three capabilities, noise and doubts, key requirements, decision.
3. Fix mismatches through the Summary Map, entry claims and bullets, then rerun the writing checks. There is no score, no hash binding and no export gate; the cold read is not repeated after small fixes.

## Layout Gate

```bash
npm run verify-layout -- "applications/{folder}/{file}.html" -v
```

`verify-layout` measures the resume in Chrome's print layout, the same browser, stylesheet, page size and 1.25 print zoom that `export-pdf` prints with: it reports each Profile, qualification and bullet's rendered line count, and the page count of a real print (`Measured: Chrome print layout`). Its result is the PDF's result, so fix what it reports before export and do not re-edit content that passed it. Only when no Chrome can run (a shell without a browser, Node older than 22) or with `--estimate` does it fall back to the Pretext/Canvas estimate (`Measured: Canvas estimate`); treat that as approximate and check the PDF. The estimate measures bullets several pixels narrower than Chrome, so a bullet can pass it and then wrap in the PDF.

The HTML preview shows one Letter page at the preview scale. Content that would print on a second page is tinted below a red line; nothing is tinted when the page fits.

`export-pdf` then counts real printed lines as a final check: it reads the Profile, every qualification and every experience bullet from the HTML and fails if one exceeds its limit in the PDF text, whatever the section headings are called. Confirm in the exported PDF that the Profile is at most two lines, each qualification is exactly two lines, each bullet is one line and no line ends in a single orphan word.

Overflow order: (1) replace the weakest or longest bullet with a shorter complete contribution (the plan row whose takeaway does least for the interview case goes first); (2) merge or remove the least relevant entry for this job; (3) only then tighten application-local gaps within the allowed tiered set (`2px–6px`, preserving sections > entries > bullets). Update the plan rows for any bullet you change. If two focused revisions do not fix the same conflict, report the trade-off to the user. Never change base CSS, side padding, font size or page target to force a pass.

**Equal top and bottom whitespace, top capped at the side margin (one-page resumes; `.private-rules.md`, Entry And Header Layout).** In the final PDF the whitespace above the first ink must equal the whitespace below the last ink, within 1.5 pt, unless that would put the top above 52.88 pt (the 0.73 in side margin). On such a loose page the top sits at 52.88 pt and the remaining whitespace stays at the bottom. `export-pdf` measures the rendered page (`pdftoppm`) and, when needed, moves only the application-local `@page resume` top margin (the screen `.resume` padding-top follows at ÷ 1.25), re-renders and rechecks page count and line limits. Content, fonts, gaps, side padding and the 37.5px bottom margin do not change. Do not balance by adding or removing content. Each export first resets a margin left by an earlier export to the base 42.5px and balances again for the current content, so a revision that fits the page is not pushed onto a second page by the old margin; `verify-layout` measures from the same base margin. If `pdftoppm` is unavailable, export warns; then inspect the page image and adjust the same `@page resume` top margin by hand.

## PDF Gate

```bash
npm run export-pdf -- "applications/{folder}/{file}.html"
```

Export is fail-closed: it reruns ATS, the resume-stage analysis check (for marked folders) and layout, enforces `pdffonts` (`CID TrueType` / `TrueType`, embedded, ToUnicode, zero `Type 3` fonts, and every font is Source Sans 3 when the stylesheet declares it; if `pdffonts` is not installed the check is skipped with a warning), then balances top and bottom whitespace on a one-page resume and records the result in `checks.verticalBalance`. If balancing changes the page count or a line limit, it restores `styles.css` and stops. Confirm the PDF exists, has the declared page count, has selectable text, clean embedded fonts and working links, shows the right employer and role, has top and bottom whitespace that follow the rule above, and has no footer on a one-page resume. Keep the last approved PDF until a new export passes. A Chrome launch failure is an environment problem, not an overflow.

## Handoff

Report in a few lines: tier, the lane base used, the application URL (from `job-analysis.md` / `workflow-state.json`), what changed, remaining gaps, any standing rule that cost interview chance on this job with the alternative (for the user to decide), check results (including the measured top and bottom whitespace), the PDF path and page count. Then:

- cover letter: `workflows/cover-letter.md` when the posting requires one, the user asks, or Tier A recommends it;
- Tier A only: one closing line may offer to draft a contact message (`workflows/follow-up-review.md#warm-path`); act only if the user says yes;
- no interview, networking, portfolio or career advice in the handoff unless the user asks;
- the application log changes only when the user reports a submission or asks for tracking.
