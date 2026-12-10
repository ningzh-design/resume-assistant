# Cover Letter Phase

Use when the employer requires a letter, the user requests one, or on a **Tier A optional posting** where a short 160–200 word letter removes a key hiring risk or adds decisive context: (1) out-of-area relocation (self-funded relocation, a realistic start date, real local ties), (2) a career switch with a strong transferable bridge, or (3) a high-signal differentiator (`.private-rules.md`, Differentiators) that the resume alone does not fully put in context. Tier B/C optional letters do not need to be generated automatically.

A cover letter complements the resume; it does not summarize it. A narrative letter makes one argument only: the link between what this job most needs and one trait of the candidate. Letters choose between two employer-fit modes (Mode A narrative vs. Mode B structured match), open with a direct hook rather than a stock "I am applying for…" formula, keep concrete stakes in the proof, and target 160–260 words.

## Inputs And Constraints

Read:

- the posting text (`job-posting.txt`) and the analysis (confirmed for Tier A), including its evidence cards and their bridge notes;
- the current tailored resume HTML;
- `.private-rules.md` (Positioning And Voice, Cover Letters), `templates/cover-letter-writing-guidelines.md`, and `templates/voice-style-guide.md` (the candidate's own voice reference, once filled in);
- for the trait and its case(s): the reasoning, trade-off and takeaway headings of the relevant project or experience module, or `career-story.md` (`npm run find-evidence`). Do not reload the entire fact base. The career story (and a portfolio About page that tells it) is background for the agent, not letter content.

Default format: one Letter page, **3 body blocks** (Mode A: 3 prose paragraphs; Mode B: opening paragraph + 2–3 contextual bullet points + closing paragraph), **160–260 body words**. Honor an explicit current override and pass matching renderer arguments.

## Plan Before Any English Prose

1. **Choose the mode for this employer:**
   - **Mode A (default — One-Thread Narrative):** UX/AI product, design, creative, startup, and craft/judgment-driven roles.
   - **Mode B (Structured Match):** banking, government, public sector, university/school board, and checklist-driven corporate operations/training/compliance roles where screeners verify 2–3 distinct requirements in 15–30 seconds.
2. **Do a 2-minute company/product check** (when web/public info is available): inspect the employer's site, product, audience, or recent public initiative for **one concrete, verifiable observation** that grounds X or W. Never invent company familiarity or write generic mission praise; if nothing concrete is found, ground X cleanly in the posting's own wording.
3. **Read the job for its central need (X) — or 2–3 decisive needs for Mode B.** From the posting's own wording (and the company observation when found), state in one sentence what is hard about this job or what kind of person it needs: for example "keeping five food brands consistent across social, email, web and print without a shared system", not "website, social media and sales materials". Quote the posting phrase it rests on.
4. **Find the trait (Y) and case with stakes (Z) — or 2–3 contextual proof points for Mode B.** A trait is a way of working, a habit of judgment or a standard for trade-offs. Search the fact base and conversation for a decision, a reason or a lesson that shows the trait **plus at least one verified concrete scale, constraint, or confirmed effect** (so the proof has real weight, not abstract philosophy). Prefer material the resume and portfolio do not already state verbatim. Find two or three candidate X–Y pairs for Mode A when the material allows.
5. **List what is already said elsewhere.** From the resume HTML and the portfolio (case pages and the About page narrative): the Summary claims, each bullet's exact wording, tool lists, deliverable lists, and the career-transition story. This is the do-not-restate list.
6. **Write the plan line(s):**
   - Mode A: write the thread sentence for each candidate: "This job most needs X; I work in way Y (seen in Z, with stakes S); so here I would do W." W is the trait applied to one concrete task named in the posting.
   - Mode B: write the opening angle and 2–3 requirement-to-judgment proof points (each naming the employer problem, the candidate's approach/judgment, and a concrete stake—not copied resume bullets).
   - If no solid plan can be written from verified material, say what is missing and ask; do not draft around it.
7. **Show the outline in the user's language and wait for the user's choice** (skip only when the user already gave the outline or waived this step):
   - recommended mode (Mode A or Mode B) and why;
   - company/product check finding (or `none / posting only`);
   - the two or three thread sentences with case Z and stakes S (Mode A), or the 2–3 structured match points (Mode B);
   - one line per block for the recommended option;
   - decisions for the user: a reason for this employer, if they have one (never invent one); whether restricted experience may be used in this letter when an evidence card marks `Restricted evidence: … → cover letter`.
8. **Restricted experience stays out of the letter by default** (`.private-rules.md`, Cover Letters and Restricted Experience). No tenure, employers or career-change story from it unless the lane is listed in `restrictedExperience.exemptLanes` or the user said yes in step 7. When approved outside those lanes, apply five restraint rules to avoid **mismatch** or **overqualification / flight-risk** alarms:
   - **Admission (3 scenarios only):** include only when recent proof alone cannot carry (a) direct domain literacy (e.g., the employer's industry pipeline, an enterprise knowledge platform, large-organization internal communications), (b) enterprise-scale cross-team cadence, or (c) workplace maturity. Never use it for evidence the private rules mark as outdated, or for basic craft skills.
   - **Dosage & position:** lead with recent proof first, then use the restricted experience as a **1–2 sentence supporting witness (≤ 1/3 of P2)** (up to about half of P2 only for tight domain-match roles, pivoting right back to current work). Never open a paragraph with it.
   - **Action over title, execution scale over tenure:** avoid unrelated formal titles and avoid flexing total tenure (`nine years`) or broad scope (`five business units`) on junior/associate/coordinator postings. Describe the actual hands-on work and concrete cadence in target-team language while keeping the true place transparent.
   - **Calmly neutralize entry-level motive:** when applying for a junior/associate/coordinator role, use half a sentence to frame the retraining as an intentional choice for hands-on work where prior cross-team habits reduce onboarding friction—never write a defensive `"Although I am overqualified…"` apology.
   - **Resume transparency alignment:** if the experience is omitted from the resume, prefer a natural reference (`in an earlier corporate role in <city>`) and name a company only when it adds clear industry trust; if it is on the resume, build on that exact functional role's reasoning without repeating the bullets.
   - A Must row that belongs on the resume is never moved into the letter.

## Draft

9. **Address a specific person or team when known** (e.g. `Dear <Hiring Manager Name>,` or `Dear <Specific Team> Hiring Team,`), otherwise `Dear <Company> Hiring Team,`.
    - **Header links:** the LinkedIn link shows the full address, written like `[linkedin.com/in/alex-morgan-example](https://www.linkedin.com/in/alex-morgan-example/)`, never the short label `LinkedIn`. The resume header's shortening rule does not apply to letters. The portfolio label is the bare domain (`alexmorgan.example`).
10. **Write the 3 body blocks:**
    - **Mode A (3 linked paragraphs):**
      - **P1 (35–55 words):** **Do not open with `"I am applying for the [Role] position."`** Open directly with a concrete observation about the job's real-world friction or the company's context (X), fold the role name naturally into sentence 1 or 2, and state how you work (Y). Add the user's own reason for this employer here when one exists. No summary of the posting.
      - **P2 (about half the body):** the one case Z told as reasoning: what the situation was, why the candidate chose this way and not another, what it confirmed, **anchored by at least one concrete verified stake/scale** (problem size, constraint, or confirmed use/effect). Not a deliverable or tool list.
      - **P3 (40–65 words):** what the trait would look like on one concrete task at this employer (W); the practical facts this posting needs (authorization, location, relocation, start), only when relevant, current and verified; a **concise, peer-level forward close** (e.g. offering to walk through how you would approach a specific task—avoiding both cold `"Thank you for reading."` and stock clichés).
    - **Mode B (Structured Match — 3 body blocks):**
      - **Block 1 (P1, 35–50 words):** Direct hook on the role's core operational/business challenge (never `"I am applying for..."`), naming the role and your overarching angle.
      - **Block 2 (2–3 Markdown bullets `- ...`, ~90–140 words total):** Each bullet maps one decisive posting requirement to how you think/work on it with one concrete verified stake or context—providing the "why/how" the resume cannot, never copy-pasting resume bullets.
      - **Block 3 (P3, 35–55 words):** Practical facts (authorization, location, relocation, start) + concise peer-level forward close.
    - **Out-of-area / cross-province roles (both modes):** Do not describe the candidate as local to a city they do not live in. Explicitly state **self-funded relocation** (no relocation assistance required) and readiness to relocate and start within 3–4 weeks when true; if the candidate has genuine, verified **local ties** (family/friends, prior residence/study, or a concrete settlement plan—never fabricated), note it in half a sentence to reduce employer flight-risk concern.
11. **Link the paragraphs (Mode A).** The first sentence of P2 and of P3 picks up the idea the previous paragraph ended on. Every sentence must answer "what does this add to the thread sentence?"; cut the ones that cannot.
12. **Anchors.** The letter may name one project or experience, two at most (up to three distinct anchors in Mode B if each maps to a separate bullet), so the reader can find it on the resume or portfolio. Do not restate resume bullet wording, tool lists, or deliverable lists.
13. **Gaps.** Do not volunteer what is missing. A gap bridge appears only when a Must gap is sure to be asked about and the letter has a real bridge: one sentence, what already exists that connects, never as a paragraph opening, never two gaps in one letter.
14. **Record** a `## Cover Letter` section after the `## Resume Plan` (v3 folders; v2 folders use their Cover Letter Strategy section). Mark an irrelevant field not applicable instead of manufacturing content.
    - Mode (`Mode A` or `Mode B`) and reason; company/product check observation (or `none`).
    - Thread sentence (X, Y, Z, stakes S, W) and the posting phrase X rests on (or Mode B requirement-to-judgment map); the alternatives shown and the user's choice (with date).
    - Do-not-restate: the main resume and portfolio claims from step 5, in one or two lines.
    - Reason for this employer: the user's own words, or `none given`.
    - Restricted experience: `not used`, or the user's approval (with date) and the sentence it covers.
    - Anchors; sources (fact headings, card bridges, user answers with date); practical facts used; active format.

## Mandatory Humanizer Gate

Every cover letter goes through the humanizer skill after it is written and before it is rendered or exported. No letter is exempt: short letters, rewrites, letters the user dictated, and small wording changes after confirmation all count.

1. **Invoke the skill for this letter.** Call the installed `humanizer` skill the way the agent's app invokes skills (a skill tool call or its slash/dollar command). Applying its rules from memory, or relying on a pass made earlier in the conversation for another draft, does not count.
2. Run it on the final body text under `templates/humanizer-resume-guardrails.md`, plain-English mode, and save the result to `cover-letter.md`.
3. Record the pass: `npm run humanizer-gate -- stamp "applications/{folder}/cover-letter.md" --note "<what the pass changed, or 'no change needed'>"`. Run this only after step 1 has actually happened. The record stores the SHA-256 of the letter.
4. **Any edit after the stamp makes it stale** (user corrections, layout fixes, overlap fixes): invoke the skill again on the new text and stamp again.
5. `npm run cover-letter` and `npm run export-pdf` refuse a letter in an application folder whose current text has no matching record. There is no skip flag; do not edit `workflow-state.json` by hand to pass it.
6. Write the `Humanizer:` line in the `## Cover Letter` section of `job-analysis.md` (skill path or version, date, what changed).

The draft shown to the user for confirmation is the text after this pass.

## Edit And Confirm

Invoke the humanizer skill (mandatory, see the gate above) on the body under `templates/humanizer-resume-guardrails.md`, in plain-English mode: remove signs of AI-assisted writing and keep the candidate's own reasoning. Use a supplied candidate-owned sample as the voice reference (the user's own finished letters count); otherwise use plain, restrained English. Protect facts, terminology, contacts, block/word limits and the argument chain.

Then review eight things together:

1. Opening hook & close: P1 does not open with `"I am applying for…"` / `"Your posting says…"`; P3 ends with a concise, peer-level forward close rather than a cold `"Thank you for reading."` or stock cliché.
2. One thread (Mode A) or clear match (Mode B): after reading once, a reader can immediately state why this candidate fits this job.
3. Removal & links (Mode A): removing any paragraph breaks the argument; the first sentence of P2 and P3 continues the previous paragraph's last idea without a topic jump or bare "also".
4. Concrete stakes, nothing regurgitated: P2 (or Mode B bullets) includes real, verified scale/constraints/effects while avoiding copied resume bullet wording, tool lists, or deliverable lists.
5. Restricted experience is absent unless the record shows the exempt-lane exception or the user's approval for this letter.
6. Plain English with no AI-collaboration signs left (list in `templates/cover-letter-writing-guidelines.md`); it sounds like the candidate speaking to a future colleague.
7. Factual and format accuracy; 3 body blocks, 160–260 words (unless explicitly overridden); the employer name is not the only job-specific element.
8. Out-of-area relocation (when applicable) explicitly states self-funded relocation and 3–4 week readiness (plus any verified local ties).

Rewrite failed passages and recheck changed prose. After two unproductive revisions, identify the exact missing evidence or conflicting constraint; do not loop on synonyms or invent a story. Save Markdown and obtain its confirmation unless the user has waived the gate. An already applicable confirmation is sufficient; a material later content change requires renewed review of that change.

## Render And Verify

```bash
npm run humanizer-gate -- check "applications/{folder}/cover-letter.md"
npm run cover-letter -- "applications/{folder}/cover-letter.md" --role "Role Title" --company "Company Name"
npm run verify-layout -- "applications/{folder}/cover-letter.html" -v
npm run export-pdf -- "applications/{folder}/cover-letter.html"
```

The renderer defaults to 3 body blocks (Mode A: 3 paragraphs; Mode B: P1 + bullet list + P3) and **160–260 words**. It also compares the letter with the resume named by `outputs.resumeHtml` in `workflow-state.json` (or `--resume <file>`) and warns about sentences that reuse resume numbers or five-word phrases. A warning does not stop rendering. Resolve each flagged sentence (rewrite it, or keep it only if it is a deliberate anchor/stake that adds reasoning the resume lacks) and record the result in the `## Cover Letter` section.

Use the application-local stylesheet and current reusable cover template. For an explicit custom format, pass its actual template/page/word parameters consistently. The exported PDF must be one page; if it is not, cut content, never shrink type or margins. Verify correct recipient/company/role, non-empty HTML/PDF, actual page count, links, spelling and visible layout. If Markdown changed after rendering, treat the HTML and PDF as stale and regenerate both.

Record actual paths and artifact-sync/check results in analysis. Continue to `workflows/follow-up-review.md` for submission readiness; file generation never means Submitted.
