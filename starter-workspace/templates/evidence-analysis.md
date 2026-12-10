# Requirement And Evidence Standard (workflow v3)

This standard turns a posting into numbered requirements, finds every piece of verified evidence for each one, chooses the evidence that best proves it to this employer, and then plans the Summary of Qualifications and every experience bullet from that choice.

**The one goal (`AGENTS.md`, The One Goal: An Interview):** all of this exists so that this employer invites the candidate to an interview. Each step below is judged by that: the inventory finds what the screen will be decided on, the cards pick the evidence a screener is most likely to accept, and the plan puts that evidence where a ten-second scan sees it. Complete records are a means; when completeness and the interview chance pull apart, the interview chance wins and the trade-off is recorded.

- Parts 1–2 run during analysis (`workflows/import-analysis.md`).
- Parts 3–4 run when the user wants the resume tailored (`workflows/resume-finalize.md`).
- Truth rules, wording rules and line limits stay in `.private-rules.md`. This file decides how the analysis is done and recorded; it never widens what may be claimed.
- `npm run check-analysis` checks that the work is recorded and cross-referenced: every required row has a card, the summary covers every supported Must, every bullet has a purpose, and every entry opens with a lead that the other bullets build on. It cannot judge whether a choice is good.

Why every tier gets cards: most jobs are Tier B or C. When the detailed evidence rules apply only to Tier A and retrieval stops at the lane base, the evidence behind the summary and bullets of most applications is never written down.

## Depth By Tier

The tier changes how much of the resume is edited, not whether the required conditions are analysed.

| Tier | Requirement Inventory | Evidence cards | Compact Checks | Summary Map | Entry And Bullet Plan |
| --- | --- | --- | --- | --- | --- |
| A | every condition | Must, Core and Should capability rows | all other rows | yes | every bullet |
| B | every condition | Must and Core capability rows | all other rows | yes | every bullet |
| C | every condition | Must and Core capability rows | all other rows | yes | every bullet (most rows `keep`) |
| skip | every condition (this is how hidden knockouts are found) | none | none | none | none |

## Part 1 — Requirement Inventory (before triage)

### 1.1 Scan the whole posting

Read `job-posting.txt` from top to bottom. Conditions often sit outside the requirements list:

| Where | Typical hidden condition |
| --- | --- |
| Title | Senior, Bilingual, a named tool or platform |
| Intro / About the role | "you will be our first designer", team size, the product the hire works on |
| Responsibilities | a named tool ("build courses in Articulate Rise"), an output type, an audience |
| How we work / schedule | onsite days, travel, hours, shifts, time zone |
| Pay / contract | part-time, contract length, start date |
| Application instructions | portfolio link, cover letter, a question to answer, work samples |
| Footer | language, citizenship or clearance, location, licence |

Record the posting's own section headings in `Sections scanned`, and list every condition found outside the requirements list.

Loose postings: when there is no requirements list, or the list is thin and the duties carry the real demands, derive Must rows from mandatory wording anywhere in the text. Write `Posting style: loose` and name the phrases used.

### 1.2 Level

- **Must**: written as mandatory anywhere in the posting: must, required, minimum, essential, need to, you have, you bring, you will need, only candidates who, applications without X will not be considered. A condition repeated in several sections is Must even if one mention is soft.
- **Core**: one of the two to four duties that make up most of the job (listed first, repeated, or named in the title). Core rows are treated like Must for evidence and for the summary. Other duties become rows only when they add a distinct skill; then they are Should.
- **Should**: asset, preferred, nice to have, bonus, a plus, ideally, familiarity with.
- **Verify**: ambiguous or contradictory wording. Record the question; do not decide it silently.

Do not turn culture words ("passionate", "team player") into Must unless the posting screens for them concretely. Do not downgrade a mandatory condition because it is outside the requirements heading.

### 1.3 Kind

- **capability**: something the candidate must be able to do or have done: a skill, tool, method, domain knowledge, type of output, or years in a function. Capability rows get evidence cards and summary coverage.
- **eligibility**: a yes/no status: work authorization, location or onsite days, schedule, travel, driver's licence, clearance, language as a condition, degree or credential, start date. Check it against `profile.md` and `education-certification.md` in Compact Checks. It appears on the resume only where the resume already carries it (header, Education, Certification).
- **application**: what the application must include: portfolio link, cover letter, questions, work samples.

A language or a degree is a capability when the work itself uses it (Spanish for a localization role; an engineering degree for a technical analyst role). Choose the kind by how the employer will screen it.

### 1.4 Split and merge

- Split parallel conditions that can be judged separately: "Figma and Adobe Creative Suite" becomes two rows; "Illustrator, Photoshop and InDesign" becomes one row per tool when each is a screen.
- Keep alternatives in one row with the OR: "3+ years in UX or a related field", "degree or equivalent experience".
- Keep minimums, levels and exceptions exactly: "advanced", "working knowledge", "at least 2 years".
- Merge the same condition repeated in two sections into one row and list both locations.

Row format: `| R# | short quote | where (section + item) | Must / Core / Should / Verify | capability / eligibility / application |`

### 1.5 Screening-decisive rows

Not every Must weighs the same at the screen. Name the two to four rows the first screen will most likely be decided on, and record them with the reason on the Role Snapshot line "Top screening requirements" (R# + quote). Signs: the words of the job title; a condition repeated in several sections; the first items of the requirements list; a named tool, platform or credential; a years statement; a domain or audience the posting keeps returning to; a knockout question in the application form. These rows get the most care in the cards, lead the verdict's match and gap lines, set Q1–Q2 and the first entry, and are what the cold reader is expected to find.

## Part 2 — Evidence Cards (after triage; tiers A, B and C)

One card per row that the depth table requires. Every other row goes into Compact Checks.

### 2.1 Hiring purpose

One line: what the employer needs this for (who it helps, what work it enables, what risk it controls). Mark it `JD` when the posting says so, `inferred from <duty or company fact>`, or `unknown`. Use the company context in the Role Snapshot (industry, product or service, users, team and stage). Never present an inference as the company's stated problem.

### 2.2 Search every source

1. Build search terms: the posting's words, their synonyms, the underlying action and the category. Examples: "stakeholder management" → stakeholder, client, interview, feedback, workshop, presented; "Adobe XD" → Adobe XD, XD, prototyp, Figma, Sketch.
2. Read the `evidence-map.md` rows for those terms, including boundary rows (user-confirmed "no experience" records).
3. Run `npm run find-evidence -- "<term>" "<synonym>" …`. It searches every fact module in `master/master-data/`, not only the modules routed for the lane, and prints each hit with file, heading, line and a `[boundary]` flag.
4. Open only the matched sections. The lane base and `base/index.html` are approved wording to borrow, not the limit of the search.

Evidence types to consider: employment, co-op, freelance or client work, independent project, academic or applied project, volunteer or community work, awards and recognition (they prove only what they recognised), education and credentials, user-confirmed skill notes, recorded feedback.

Do not stop at the first match. Merge records of the same fact from different files into one candidate and cite the most specific file. Record the terms searched. "No record found" means the fact base is silent, not that the candidate cannot do it; when the answer could change the verdict or the plan, ask one focused question (`workflows/import-analysis.md`, Evidence Integrity).

### 2.3 Candidates

One line per distinct candidate:

`E# <entry or project> — <action + deliverable + who it served> · <file § heading> · <direct / partial / transferable> · <type>`

Put ownership limits in the line (contributor or lead, academic or paid, proposal or launched).

### 2.4 Choice: the evidence that best proves the requirement to this employer

Compare all candidates, then pick one primary and at most one support. The question is which candidate is most likely to make this employer's screener count the requirement as met and want to talk to the candidate; the five factors below are how to judge that, not a score to add up. Weigh in this order unless the posting says otherwise:

1. **Directness**: the same task, tool or output as the requirement, at the level asked.
2. **Fit with this employer**: domain or industry; who the users are (learners, the public, internal staff, B2B clients, consumers); the setting (agency and clients, in-house product, public sector, startup, enterprise); scale; and what this employer's reviewers will recognise (for example a public-sector client for a nonprofit, a named industry tool for a company that sells it).
3. **Ownership**: the candidate's own part is clear (sole, lead, primary designer), not only a team outcome.
4. **Proof of use or result**: a recorded result, a confirmed use of the deliverable, or at least a clear audience. Design intent ranks below confirmed use.
5. **Cost**: it can be said truthfully in one bullet line or one summary phrase.

Do not automatically prefer the newest, the local, the biggest number or the most famous name. The Choice line says why the primary wins and why each other candidate is support, backup or not used.

### 2.5 Strength and bridge

- **direct**: the evidence shows the same capability at the level asked.
- **partial**: the same capability, but less than asked: a lower level ("basic familiarity"), smaller scope, academic instead of professional, or shorter tenure.
- **transferable**: no record of this exact skill, tool or domain, but real evidence of the same underlying capability elsewhere.
- **gap**: nothing supports it, or the user has confirmed not having it.

For partial and transferable rows, the Bridge line reads:

`gap: <exactly what is missing> → nearest evidence: <E#> → why it transfers: <shared task or concept> → limit: <what differs> → resume may say: <…>; must not say: <…>`

When quick uptake matters, cite a recorded case of learning a tool on the job (for example a practice module built in the first week of a co-op, recorded in `experience/current-role.md`). Never write "quick learner" without such a record.

Example: the posting requires Adobe XD; Figma is the candidate's main tool.

- Strength: partial (`skills.md`: Adobe XD basic familiarity; no project record)
- Bridge: gap: no XD project work → nearest evidence: E1 Figma prototypes for the Cedar Street Bakery site and the Trailhead Notes app (direct) → why it transfers: both are UI design tools built on artboards, components and click-through prototypes → limit: no XD files or XD-specific features delivered → resume may say "Figma (primary), Adobe XD (basic)"; must not say "proficient in Adobe XD" or list XD as a project tool.

A bridge never satisfies a credential, licence, required language, clearance or a firm minimum of years. Those stay gaps in the verdict even when the underlying skill transfers.

### 2.5a Restricted evidence

Restricted experience is experience the candidate keeps off the resume by default, for example an earlier career in another country or an unrelated field. What counts as restricted is defined in `.private-rules.md` (Restricted Experience); `workspace.config.json` → `restrictedExperience` holds the location pattern the checks use and the exempt lanes. When the candidate has defined none (empty pattern), write `Restricted evidence: not needed` on every card and skip the rest of this section.

On every card, compare the best unrestricted candidate with the best restricted candidate by strength and record one of:

- `not needed`: unrestricted evidence is at least as strong. The restricted candidates stay listed on the card but are not used.
- `stronger (…)`: restricted evidence is clearly stronger for this row (say how, e.g. professional work vs a course project) → decide placement.
- `only (…)`: nothing unrestricted covers this row (e.g. years of professional experience, enterprise requirements analysis) → decide placement.

Placement for the last two: `resume` when the row is Must, Core or a hard screen (one minimal entry, only the bullets for this row, with its true location; on a resume outside the exempt lanes the heading is `<recorded project role or functional description that fits the job> / <formal title>`, `.private-rules.md`, Restricted Experience); `cover letter` when it is a Should row or differentiator and the posting accepts a letter; `omit` otherwise. The lanes listed in `restrictedExperience.exemptLanes` (example value `["ip-analysis"]`) are the standing exception: there the restricted experience is core evidence and goes on the resume. Evidence the private rules mark as outdated (for example tool experience from several years ago in a fast-moving field) never counts as current evidence, restricted or not.

### 2.6 Proves

The value a recruiter should see, labelled confirmed result, confirmed use, design intent or unknown, with its source. State a result only when a source records it.

### Card format

```
### R3 · Figma prototyping · Must
- Hiring purpose: build click-through prototypes the client team can review (JD)
- Search: evidence-map "Figma"; find-evidence "figma" "prototyp" "wirefram"
- Candidates:
  - E1 Cedar Street Bakery site — desktop and mobile Figma prototypes the owner reviewed · projects/featured-project.md § Process · direct · independent client
  - E2 Trailhead Notes — app flows and components in Figma · experience/additional-background.md § Evidence · direct · independent product
- Choice: E1 primary — a client reviewed it, closest to this agency's client work; E2 backup (product UI, less relevant to a brand studio)
- Strength: direct
- Bridge: —
- Restricted evidence: not needed
- Proves: confirmed use — the owner's feedback on the first prototype led to three changes (projects/featured-project.md § Outcome)
```

For a gap: `- Candidates: none found` (name the boundary record if there is one), `- Choice: —`, `- Strength: gap`, and list the row under Missing Or Risky Requirements.

### Compact Checks

One row per requirement without a card:

`| R# | met / partial / gap / verify / n/a | evidence or fact (source) | handled by: header / Education / Certification / application form / cover letter / not on resume |`

### After the cards

1. Count the Must and Core capability rows by strength. The verdict reply reports these counts.
2. Re-check triage. If the cards show that the central work is only partial or transferable (`coreMatch` 2 → 1), or reveal a hard screen that is a gap (a named credential or licence, or firm minimum years with no "or equivalent" → `directExperienceGap`), update the triage block, rerun `npm run triage`, and say so in the verdict.
3. Write the **interview case** on the Role Snapshot line of that name, in two parts: `win:` why this employer would interview the candidate (the decisive rows met and at what strength, plus the differentiator, if any, that a typical applicant lacks); `screen-out:` the single most likely reason the application is rejected at the screen, and what the resume does about it (state it, bridge it, or nothing can be done). If no honest `win` can be written, the verdict is at most "Worth a try"; say so. The verdict reply is built from these two parts.
4. Run `npm run check-analysis -- "applications/<folder>/job-analysis.md"`.

## Part 3 — Summary Map (tailoring)

The Summary of Qualifications is the capability layer; the entries below are the evidence layer. After four lines a recruiter should know what the candidate can do for this job and at what level; which project, client and deliverables prove it is left to the entries. Plan it from the cards before writing any Q.

**How a Q is written** (full rules in `.private-rules.md`, Summary Of Qualifications):

- Capability label, then what the candidate can do (it may generalise across entries), at what level or scope (independently, end to end, for a real client, in a workplace team, shipped to real users, years), and what kind of value it brings.
- No project, product, client, employer or school names, no project storylines, no deliverable lists and no single-project numbers or results; those go to the entry named in "Backed below by". Tool, method and standard names the posting screens for stay, with their level.
- **No inflation:** the generalised claim must hold for every piece of evidence behind it: singular stays singular (a client, not clients); course, independent, co-op and proposal work keeps its nature; took part does not become led.
- **Known-name exception:** a name the target employer will recognise may stay when it answers a Must, Core or differentiator row and a category word would clearly weaken it (at most one per Q); record it on the `Known names kept` line. Own project and product names never qualify.

Example. Evidence: a bakery website with logo, colour system and five pages, reviewed by the owner. Not: "Designed the Cedar Street Bakery logo, warm two-colour palette and five-page site." Instead: "Brand and web design: Delivered a complete brand identity and working website to a real client, from logo and colour system to pages." The logo source, palette and page count go in the entry's bullets.

1. List the Must and Core capability rows whose strength is not gap. The summary must cover every one of them.
2. Four rows or fewer: one Q per row (one-to-one). Fewer than four: use the spare Q for the strongest supported Should row or differentiator.
3. More than four: group rows that share evidence or a work area so that each Q covers one group. Inside the Q, every covered row needs its own proof phrase; a label or a tool name alone does not cover a row. Rows that still do not fit go on the `Not in summary` line, with where they are proven instead (a bullet, Education) and why.
4. Order Q1–Q4 by screening weight: the requirement most likely to be screened first comes first. The screening-decisive rows (§1.5) that have evidence are covered in Q1–Q2, and the first entry below backs them; a recruiter who stops after the header, two Qs and one entry should already have the `win` part of the interview case.
5. A Q never covers a gap row. A partial or transferable row appears only in wording that states its real level.
6. Eligibility and application rows are not summary material; they stay in Compact Checks.
7. Every Q is backed below: name the entry (and bullet) where the recruiter can confirm it.
8. Each covered row gets its own **capability phrase** inside the Q: the words that tell the recruiter this requirement is met and at what level. A label or a tool name alone does not cover a row; a project name is not a capability phrase.

Wording rules, the four-item and two-line limits and the information-choice table are in `.private-rules.md` (Summary Of Qualifications).

```
| Q | Label | Covers | Capability phrase per R# | Evidence | Backed below by |
| --- | --- | --- | --- | --- | --- |
| Q1 | Training content development | R1, R2 | R1 "self-paced software training built in Adobe Captivate in a workplace production team"; R2 "step-by-step simulations and quick-reference guides for staff learning a new system" | E1 experience/current-role.md § Evidence | Harbourline co-op B1, B2 |

- Not in summary: R7 (partial; shown as peer QA in Harbourline co-op B3; no live facilitation recorded)
- Known names kept: none
```

## Part 4 — Entry And Bullet Plan (tailoring)

Every bullet in the final resume exists to make the recruiter conclude one specific thing that answers a requirement, and the bullets of one entry, read in order, add up to one picture of what that experience proves for this job. A list of unrelated one-liners does not: the reader sees tasks, not a capability.

### 4.1 Entries and entry claims

1. Decide which entries appear and in what order. **Restricted-experience entries** appear only when a card records `Restricted evidence: stronger` or `only` with placement `resume`, or the lane is listed in `restrictedExperience.exemptLanes`; include only the bullets for those rows. **Other earlier-career or unrelated-industry entries** appear only when their entry claim covers a Must or Core row, or a differentiator the posting values (`.private-rules.md`, Differentiators), and the entry proves it more strongly than, or differently from, the recent work, co-op and project evidence. A link that rests only on communication, collaboration, stakeholder or project-management skills does not qualify; prove those with recent evidence. An entry that fails is removed whole, at every tier including C; do not keep a heading-only shell. When the background still matters to the posting, half a sentence in the Profile is the most it gets. Titles come from the fact base only; never invent one. A restricted-experience entry on a resume outside the exempt lanes uses the two-part heading `<recorded project role or functional description that fits the job> / <formal title>` (example: `Reporting Dashboard Project Lead / Operations Analyst`), with the employment dates and the true location; when the project role covered only part of them, the first bullet gives the project's length and the Resume Plan records the real dates and the fact source. If the fact base holds no fitting role, ask the user and record the answer before using it (`.private-rules.md`, Restricted Experience and Experience Bullets). **Conditional degrees** (degrees the private rules list only when a posting calls for them) go in Education on any lane when the posting requires a university degree, or when a bank or other financial institution, a government or public-sector body, or a university, college or school board mentions a degree in the posting; record it on the degree row of Compact Checks as `handled by: Education (conditional degrees listed)`.
2. Write an **entry claim** for each entry: one sentence on what this experience proves for this job as a whole: the capability, the setting and the level, with the rows it covers. Example: "Harbourline co-op: can turn a new enterprise system into self-paced training that staff can use, in a production team with QA (R2, R5, R11)." The claim is the picture the bullets must build; it is not copied into the resume.

### 4.2 Bullet structure inside an entry

Every bullet gets a **role** and says what it **builds on**:

| Role | What the bullet does | Builds on |
| --- | --- | --- |
| `lead` | The overview: the main contribution, for whom, at what scope. Always the first bullet; exactly one per entry. A one-bullet entry has only a lead. | — |
| `detail` | a key part, method or decision inside the lead's work | the lead (or an earlier detail) |
| `step` | the next stage of the same work, in working order (research → design → build → test → launch) | the previous stage |
| `quality` | how the work was checked or improved: review, testing, feedback, iteration | the bullet whose work it checked |
| `result` | the use, feedback or outcome of the lead's work | the bullet whose work produced it |
| `extension` | the same capability applied to a second area of the same role (for example, training others on the method) | the bullet whose capability it extends |

Rules:

- **Default order: lead → detail or step (in working order) → quality → result.** Put a result earlier only when it is the strongest match for this job, and say so in the plan.
- **Visible links.** A later bullet names the same work object as the lead (the simulations, the site, the campaign) or an obvious part of it, so the reader can see that it belongs to the same work. Do not repeat the full project name.
- **Multi-project roles** (consulting, a role that supported many business lines): the lead states the role's scope (for example, "Managed 12 of 20 client analysis projects for retail, logistics and manufacturing clients"); the following bullets are representative projects chosen for this job, each marked `detail`.
- **Unrelated work.** A bullet that cannot build on any earlier bullet in the entry is replaced, unless it proves a separate requirement that matters. In that case mark it `extension` and make the link visible (same method, same audience, same role). One bullet never joins two unrelated tasks.
- **The lead matches the entry claim.** If the strongest line for this job is a detail, write a lead above it instead of promoting the detail.
- **Read-through test.** Read the entry heading and its bullets in order, without the summary, and write down what they prove. If that differs from the entry claim, or a bullet adds nothing new to the picture, reorder, rewrite or remove.

### 4.3 Bullet rows and takeaways

1. **Every bullet gets a row**, whether kept from the lane base, rewritten, new or removed: role, builds on, the rows it covers and the reader takeaway.
2. **Reader takeaway**: one sentence from the recruiter's side, "Can / Has <specific work> for <whom or what context> at <level or scale>", naming the capability the requirement asks for. "Shows design skills" or "demonstrates experience" do not pass, in any language. The takeaway is for planning; it is not copied into the resume.
3. **Then write the bullet** as contribution + recipient or context + supported use or result (`.private-rules.md`, Experience Bullets), and check that a recruiter reading only that line would reach the takeaway, and that the line fits its role in the entry.
4. Two bullets with the same takeaway: merge them or replace one. A bullet that covers no row: replace it with evidence for an uncovered or weakly covered requirement, or remove it to free space. When space is short, the bullet whose takeaway does least for the interview case goes first, however well it reads.
5. The summary and the bullets divide the work: the Q states the conclusion with the minimum proof; the entry's lead and its supporting bullets give the specific contribution, scope and use that make it credible. Repeating a project name or a number is fine; repeating the sentence is not.

```
- Entry claim · Harbourline co-op: can turn a new enterprise system into self-paced training staff can use, in a production team with QA (R2, R5, R11)

| Entry | B# | Role | Builds on | Action | Covers | Reader takeaway | Evidence / boundary |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Harbourline co-op | B1 | lead | — | keep | R2 | Can build Captivate simulations that teach staff a new system step by step | experience/current-role.md § Evidence; co-op, not full-time |
| Harbourline co-op | B2 | detail | B1 | new | R5 | Can condense the same system tasks into short quick-reference guides | experience/current-role.md § Evidence; guide count unconfirmed |
| Harbourline co-op | B3 | quality | B1 | rewrite | R11 | Checks training modules against timing and clarity standards through peer QA | experience/current-role.md § Responsibilities |
```

Action is `keep`, `rewrite`, `new` or `remove`. A removed row needs no role, builds-on or takeaway. Rows of one entry stay together, in resume order.

## Part 5 — Top-Third Gate (tailoring)

The rule (`.private-rules.md`, Top-Third Tailoring): a recruiter who reads only the header, Q1–Q2 and the opening of the first entry must already see who this is, where they are, and that the two or three requirements the screen is decided on are met. The gate turns that into six recorded lines under `### Top-Third Gate` in the Resume Plan. Lines 1–5 are written with the plan, before editing; line 6 after the page is rendered.

| Line | What to write | What the check compares it with |
| --- | --- | --- |
| Job location | The posting's city and province, or `Remote` / `unspecified` | Used to work out the header location |
| Header location | The value `workspace.config.json` → `headerLocation` gives for the job's city: the `value` of the area whose `places` include it (starter example: Vancouver → `Vancouver, BC`; the rest of Metro Vancouver → `Burnaby, BC`); `headerLocation.default` (`Vancouver, BC`) for a remote or unspecified job; `<City, Prov> (Self-relocating)` or `Relocating to <City, Prov> in <Month>` for any other city | The value the rule gives for the job location; the first contact item `<li class="contact-location">` in the resume |
| Decisive rows in Q1–Q2 | Two or three R# from the Role Snapshot line "Top screening requirements" that have evidence (one is accepted only when fewer than two of those rows have evidence) | Each row is in the inventory, is not a gap, is on the "Top screening requirements" line, and is in the `Covers` cell of Q1 or Q2 in the Summary Map |
| JD terms in Q1–Q2 | For each decisive row, at least one quoted term in the posting's own words: `R2 "Microsoft Excel"; R3 "SharePoint"` | Each term is in `job-posting.txt` and in Q1 or Q2 of the resume. A term that appears nowhere below the summary gives a warning: name the proof below, or report to the user that the claim has no entry record |
| Lead handoff | At least one quoted term that Q1–Q2 and the first entry share | Each term is in Q1 or Q2 and in the first experience entry's heading, meta line or first two bullets; the lead bullet of the first entry in the Entry And Bullet Plan covers a decisive row |
| 10-second check | `pass YYYY-MM-DD`, written after looking at only the top third of the rendered page (PDF page image or browser preview) | The word `pass` and a date |

Rules for filling it in:

1. A term counts only when the posting uses it and the fact base supports it. Do not pick a term because it is easy to match; pick the ones a recruiter or a keyword filter will look for first (tool, platform, method, deliverable or credential names).
2. Never move a term into Q1–Q2 or a lead bullet to satisfy the gate when no fact supports it. If a decisive row has evidence only in `skills.md` and no entry can show it, keep the Q claim at its true level, leave the warning in place and report it in the handoff.
3. The 10-second check has four points: (a) target role and location are clear at once; (b) the decisive requirements are visible in Q1–Q2 in the posting's words; (c) no self-praise or stock phrases (`verify-layout` blocks the listed ones in the Profile and Q1–Q4); (d) the first one or two lines of the first entry back the Q1–Q2 claim with a concrete deliverable. If one fails, fix the page, then write the line.
4. Any later edit to the header, Q1–Q2, the entry order or the first entry's first two bullets is checked again at export, because the check reads the current HTML.

```
### Top-Third Gate

- Job location: Richmond, BC (hybrid)
- Header location: Burnaby, BC
- Decisive rows in Q1–Q2: R2, R3
- JD terms in Q1–Q2: R2 "Microsoft Excel", "trackers"; R3 "SharePoint"
- Lead handoff: "SharePoint"; "quick-reference guides"
- 10-second check: pass 2026-12-03
```

