# Job Discovery Phase (v2, legacy)

This is the older broad-coverage search flow, kept for reference alongside v2 application folders. New searches follow `workflows/job-search.md` (one direction per batch). The v2 strategy uses eight responsibility bundles (B1–B8), seven career directions (D1–D7), nationwide scope (no date restriction), automatic historical deduplication, preflight screening, and chat-only presentation.

## Purpose And Scope

Find active openings across the user's responsibility bundles (the starter example has eight, B1–B8: workflow/process analysis, user research/prototyping, AI-assisted content/design, learning materials/training, visual/multimedia, web IA/implementation, content/accessibility, and stakeholder communication). Keep unfamiliar job titles when actual duties match verified candidate capabilities.

- **Geography**: The areas and work modes recorded in `master/master-data/profile.md` (the starter example searches nationwide: onsite, hybrid, remote). Remote requires residency/timezone compatibility. Follow the user's stated city order.
- **Language**: Exclude jobs where a language the candidate does not work in (French in the Canadian example) is mandatory/essential or required for core duties. Keep roles where it is an asset; mark ambiguous bilingual requirements as `Verify`.
- **Current screening preferences**: Check authorization and expiry against the current profile instead of treating a workflow sentence as a fact source. Retain the user’s recorded exclusions (for example citizen-only or security-clearance roles and a mandatory driver's licence/vehicle). Distinguish these personal search choices from general legal eligibility; ambiguous or merely preferred requirements require verification.
- **Domain Focus**: Target the domains the user lists (starter example: design, digital media, instructional tech, web, and product analysis) and exclude the ones the user rules out.
- **Data Source**: Use `master/master-data/` for verified evidence, `reports/job-search-query-library.md` for queries, and `application-log.md` for application history.

## Career Direction Coverage (D1–D7)

D1–D7 map across bundles B1–B8 as a coverage checklist, not title whitelists:
- **D1 (Digital Learning / Instructional Tech)**: Software tutorials, training modules, Captivate/LMS content.
- **D2 (Product / Web Content & UX Writing)**: Information architecture, microcopy, documentation, onboarding flows.
- **D3 (Web / UI / Junior UX Design)**: Wireframes, Figma prototypes, responsive web design, design systems.
- **D4 (Brand / Graphic / Production Design)**: Marketing collateral, presentations, digital assets, visual systems.
- **D5 (Media / Photography / Video Production)**: Video editing (Premiere), event media, asset management.
- **D6 (AI-Assisted Knowledge & Content Workflows)**: Prompt-assisted synthesis, structured documentation, knowledge bases.
- **D7 (Junior Requirements / Workflow Analysis)**: User journeys, process mapping, requirements documentation. Transferable analytical background.

## Search Execution & CLI

Execute via `search-jobs` CLI (runs LinkedIn + Indeed):

```bash
npm run search-jobs -- search \
  --query '("wireframe" OR "user flows" OR prototype) AND Figma' \
  --location "Vancouver, BC" \
  --jobage 0 \
  --limit 10 \
  --format json
```

Key options:
- `--query` / `-q`: Short title/deliverable queries or at most two concept groups from `reports/job-search-query-library.md`. Assess tools, tenure and qualifications from the body; do not require Junior/Entry-level wording in discovery.
- `--location` / `-l`: Target a country or a specific city.
- `--remote`: `remote`, `hybrid`, or `onsite`. Conflicting or unstated modes remain `Verify`.
- `--jobage`: Default `0` (no date limit). Prioritize fresh roles, but retain older active roles still accepting submissions.
- `--limit`: 1–10 per source batch.
- `--page`: Starts at 1; use page 2 only under the bounded recovery rule below. A full first page is not complete coverage.
- `--include-applied`: Optional. By default, roles matched against `application-log.md` are automatically segregated into `appliedCandidates`.
- `--exclude-senior`: Accepted for old commands; the current CLI sets above-entry titles apart by default (`--include-senior` lists them).
- `--format json`: Recommended for complete review of `results`, `remainingCandidates`, and `appliedCandidates`.

### Strategy Execution SOP
1. **Scope first**: For a routine shortlist, start with the user’s current priority directions and expand when too few verified leads remain. For an explicitly comprehensive round, cover all bundles with nationwide and focused-location routes. Retain B1–B8/D1–D7 as the coverage checklist; do not claim exhaustive coverage from a partial round.
2. **Short-Query Recall Checks**: Full rounds add a few short title or tool queries from the query library (for example `"Graphic Designer"` and `"Multimedia Designer"` when D4/D5 are in scope); run them separately without Junior, tools or marketing-word constraints. Explicit narrower user scope takes precedence.
3. **Inspect All Unique Leads**: Review returned candidates in JSON, including `remainingCandidates` (overflow). First print compact identities, locations and flags for all three pools; then read selected bodies separately so large descriptions cannot hide later candidates through output truncation. Keep query/source, identity and review disposition in working context or temporary files, not new persistent reports.
4. **Preflight Screening**: Treat automatic flags as review prompts, not decisions. The CLI returns Review/Verify/Conditional, never certifies Apply or Exclude. Read the official body for mandatory versus preferred, negation and contradictions. Inspect `appliedCandidates` when the match could be a different requisition or only a draft; similar titles do not prove a duplicate submission.
5. **Location bridge**: Pair local/province discovery with at least one nationwide query without a work-mode filter for each searched priority direction; reuse an existing national route. National discovery does not broaden the user's final location scope: inspect official eligible offices before including a result. Do not discard a plausible multi-location role because its platform card names another city. Keep explicit user date restrictions; no date restriction remains the default.
6. **Bounded recovery**: After inspecting the complete returned pools, a priority route triggers recovery if a source reaches its limit, at least half its results are unrelated to the intended duties, or a known relevant vacancy is missing. Use at most two extra query/page/employer-search actions per round, after the scheduled short checks. For a relevant but full first page, inspect page 2 once; for noisy or repetitive results, use one simple title/deliverable or a relevant employer's official careers search instead of repeating the long query. Never go past page 2 automatically. Disclose unresolved coverage.

## Body-First Review & Qualification Gates

1. **Duties Over Titles**: Read actual duties first. Two evidence-backed duties justify further review, not an Apply verdict. Verify that they cover central outputs rather than two peripheral tasks.
2. **Experience Calibration (0–3 Years)**:
   - Routine discovery targets 0–3 years. Adjacent "3+ years" or "3–5 years" leads may be inspected, but their higher minimums remain explicit gaps unless verified experience meets them.
   - A requested minimum of three years is not automatically met by a 0–3-year search range. Compare the exact requirement with verified direct experience; strong duty overlap alone does not satisfy tenure.
   - Roles requiring $>3$ years may be explored as `Conditional` only when direct/transferable evidence and the posting’s flexibility justify it. Salary is not a proxy for seniority or a substitute for required experience.
3. **Tool Mapping**:
   - Check every named tool against `master/master-data/skills.md`. A verified primary tool satisfies a general requirement for that kind of tool (for example Figma for "UI prototyping tools"), but does NOT satisfy a mandatory requirement for a different named tool unless the posting accepts equivalents.
4. **Language & Work Eligibility**:
   - A mandatory language the candidate does not work in $\to$ `Exclude`. Asset/preferred $\to$ Retain. Unclear $\to$ `Verify`.
   - Citizen-only or a security clearance the candidate cannot hold $\to$ `Exclude`. A basic screening every hire passes $\to$ Retain (`Verify`/`Conditional`).
   - Mandatory driver's licence/vehicle the candidate lacks $\to$ `Exclude`.

## Identity, Status, And Tiers

- **Deduplication**: Prefer vacancy-specific canonical URL, source job ID or confirmed employer requisition ID. Company/title/location similarity is a review lead, not proof of the same submitted vacancy. Retain all locations and source IDs until official identity is resolved; report confirmed previously submitted hits separately from new leads.
- **Tiers**:
  - `Apply`: Active official posting, usable body, verified core duties supported, all mandatory gates met.
  - `Conditional`: Central outputs have relevant evidence, but an experience/tool/tenure gap requires an explicit stretch decision or employer clarification. Two peripheral matches alone are insufficient.
  - `Verify`: Unresolved body, unconfirmed official status, contradictory work mode, or missing residency/language specifics.
  - `Exclude`: Closed, duplicate application, mandatory language/licence/clearance barrier, or core duties outside the user's domains.

## Employer/ATS Discovery With Crawl4AI

Use Crawl4AI to enrich plausible platform leads before final browser verification:
1. Crawl only plausible leads with missing bodies or unconfirmed ATS URLs.
2. Batch up to 5 URLs: `careers <url-1> <url-2> ... --detail --format json`.
3. Verify original posting status and application controls on the primary ATS (Workday, Greenhouse, Lever, Taleo, etc.).
4. If blocked by anti-bot, 403, or CAPTCHA, record as `Verify` and open the page in a browser tool; never solve a CAPTCHA.

## Search Result Delivery

User preference: **Show search results directly in chat**. Do NOT create or update persistent search markdown/JSON report files unless the user explicitly requests a report artifact.

Present results concisely in chat using clean structured cards or tables:
- Status Tier (`Apply` / `Conditional` / `Verify`)
- Company & Job Title
- Direction (D1–D7) & Primary Deliverables
- Location & Work Mode (Remote / Hybrid / Onsite + Relocation note)
- Official Link & Preflight Notes (Gaps, assets, or screening flags)

## Route Into Resume Workflow

When the user selects a role to apply:
1. Open the job URL in a browser tool and capture complete visible text.
2. Load `workflows/import-analysis.md`.
3. Run import command with URL and `--browser-text`.
4. Proceed to historical verification, E/S/A priority scoring, and resume tailoring.
