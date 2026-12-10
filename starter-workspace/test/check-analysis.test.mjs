import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { restrictedEntries, countResumeBullets, entryNames, isWeakTakeaway, parseCards, parseInventory, summaryNameIssues, topThirdOf, validateAnalysis } from "../scripts/check-analysis.mjs";
import { containsTerm, describeHeaderLocationRule, expectedHeaderLocation, headerLocations, isAllowedHeaderLocation, matchesExpectedHeaderLocation } from "../scripts/lib/top-third.mjs";
import { loadWorkspaceConfig, normalizeWorkspaceConfig } from "../scripts/lib/workspace-config.mjs";
import { runAnalysisCheckIfNeeded } from "../scripts/export-resume-pdf.mjs";

const WORKSPACE_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CHECK_SCRIPT = path.join(WORKSPACE_ROOT, "scripts/check-analysis.mjs");
// The header-location areas and the restricted-experience pattern come from a test
// config, not from the shipped workspace.config.json; spawned CLIs inherit the variable.
process.env.RESUME_WORKSPACE_CONFIG = path.join(WORKSPACE_ROOT, "test/fixtures/workspace.config.json");
const CONFIG = loadWorkspaceConfig();

const INVENTORY = `## Requirement Inventory

- Sections scanned: About us; What you'll do; What you bring; Nice to have; How to apply
- Conditions found outside the requirements list: R4 (How to apply), R5 (About us: hybrid Vancouver)
- Posting style: structured

| ID | Requirement (short quote) | Where | Level | Kind |
| --- | --- | --- | --- | --- |
| R1 | "Proficiency in Figma" | What you bring 1 | Must | capability |
| R2 | "Adobe XD" | What you bring 2 | Must | capability |
| R3 | "design and ship marketing web pages" | What you'll do 1 | Core | capability |
| R4 | "include a portfolio link" | How to apply | Must | application |
| R5 | "hybrid, 2 days in Vancouver" | About us | Must | eligibility |
| R6 | "After Effects" | Nice to have | Should | capability |
| R7 | "3+ years in an agency" | What you bring 3 | Must | capability |
`;

const CARDS = `## Evidence Analysis

### R1 · Figma · Must
- Hiring purpose: build page layouts the marketing team can review (JD)
- Search: evidence-map "Figma"; find-evidence "figma" "prototyp"
- Candidates:
  - E1 Harbour Lights — desktop and mobile Figma prototypes the owner reviewed · projects/harbour-lights.md § Verified Fact Summary · direct · independent client
  - E2 Caption Studio — editor flows in Figma · projects/caption-studio.md · direct · independent product
- Choice: E1 primary — client-reviewed web pages, closest to marketing pages; E2 backup
- Strength: direct
- Bridge: —
- Proves: confirmed use — owner feedback led to two layout changes (projects/harbour-lights.md)

### R2 · Adobe XD · Must
- Hiring purpose: work in the team's existing XD files (inferred from the tool list)
- Search: evidence-map "Adobe XD"; find-evidence "adobe xd" "prototyp"
- Candidates:
  - E1 skills.md — Adobe XD basic familiarity, no project record · skills.md § Tools and Technologies · partial · user-confirmed skill
- Choice: E1 only record; Figma work used as the bridge
- Strength: partial
- Bridge: gap: no XD project work → nearest evidence: Figma prototypes (R1 E1) → why it transfers: same artboard, component and prototype model → limit: no XD files delivered → resume may say "Adobe XD (basic)"; must not say "proficient in XD"
- Proves: design intent only; familiarity level stated as basic

### R3 · Marketing web pages · Core
- Hiring purpose: keep campaign landing pages shipping (JD)
- Search: find-evidence "wordpress" "landing" "website"
- Candidates:
  - E1 NTA campaign — responsive WordPress site staff can update without code · projects/transit-campaign.md · direct · applied academic project
- Choice: E1 primary — public-agency campaign site, closest to marketing pages
- Strength: direct
- Bridge: —
- Proves: confirmed use — delivered to NTA as part of the campaign package

### R7 · Agency tenure · Must
- Hiring purpose: work at agency pace without ramp-up (inferred from "3+ years in an agency")
- Search: evidence-map "agency"; find-evidence "agency" "client"
- Candidates: none found (evidence-map: graphic/digital design tenure boundary)
- Choice: —
- Strength: gap
- Bridge: —
- Proves: —

### Compact Checks

| ID | Status | Evidence or fact (source) | Handled by |
| --- | --- | --- | --- |
| R4 | met | alexmorgan.example (profile.md) | header |
| R5 | met | Vancouver hybrid accepted 2026-07-05 (profile.md) | not on resume |
| R6 | gap | no After Effects (skills.md) | not on resume |
`;

const MISSING = `## Missing Or Risky Requirements

- Requirement (R7, gap): 3+ years in an agency; not met.
`;

const PLAN = `## Resume Plan

- Header role: Digital Designer

### Summary Map

| Q | Label | Covers | Proof phrase per R# | Evidence | Backed below by |
| --- | --- | --- | --- | --- | --- |
| Q1 | Web and landing pages | R3 | R3 "built a responsive WordPress campaign site staff update without code" | NTA E1 | NTA B1 |
| Q2 | Figma prototyping | R1, R2 | R1 "clickable desktop and mobile Figma prototypes"; R2 "Adobe XD (basic)" | HL E1; skills.md | HL B1 |
| Q3 | Visual identity | R1 | R1 "logo and visual system in Figma" | HL | HL B2 |
| Q4 | Campaign design | R3 | R3 "posters, transit and social ads" | NTA | NTA B2 |

- Not in summary: none

### Entry And Bullet Plan

- Entry claim · NTA: can design a campaign and its website for a public-agency client team (R3)
- Entry claim · HL: can turn a loose client brief into reviewed Figma prototypes (R1)

| Entry | B# | Role | Builds on | Action | Covers | Reader takeaway | Evidence / boundary |
| --- | --- | --- | --- | --- | --- | --- | --- |
| NTA | B1 | lead | — | rewrite | R3 | Can build a campaign website that non-technical staff keep up to date | transit-campaign.md; applied project |
| NTA | B2 | detail | B1 | keep | R3 | Can adapt one campaign idea to posters, transit ads and social formats | transit-campaign.md |
| HL | B1 | lead | — | new | R1 | Can turn a loose client brief into Figma prototypes the client reviews | harbour-lights.md; independent client |
| HL | B2 | — | — | remove | — | — | — |
`;

const VALID = `# Job Analysis - Test\n\n<!-- workflow-version: 3 -->\n<!-- evidence-analysis: 2 -->\n\n${INVENTORY}\n${CARDS}\n${PLAN}\n${MISSING}`;

test("a complete analysis passes both stages and counts Must/Core strength", () => {
  const analysis = validateAnalysis(VALID, { tier: "B", stage: "analysis" });
  assert.deepEqual(analysis.errors, []);
  assert.equal(analysis.ok, true);
  assert.deepEqual(analysis.summary.mustCore, { total: 4, direct: 2, partial: 1, transferable: 0, gap: 1 });

  const resume = validateAnalysis(VALID, { tier: "B", stage: "resume" });
  assert.deepEqual(resume.errors, []);
});

test("the inventory parser keeps hidden conditions and their kinds", () => {
  const inventory = parseInventory(VALID);
  assert.equal(inventory.rows.length, 7);
  assert.equal(inventory.rows.find((row) => row.id === "R5").kind, "eligibility");
  assert.match(inventory.sectionsScanned, /How to apply/);
  const { cards } = parseCards(VALID);
  assert.equal(cards.find((card) => card.id === "R1").candidates.length, 2);
});

test("every Must and Core capability row needs a card; Tier A also needs Should cards", () => {
  const withoutCard = VALID.replace(/### R3 · Marketing web pages · Core[\s\S]*?(?=### R7)/, "");
  const result = validateAnalysis(withoutCard, { tier: "C", stage: "analysis" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.startsWith("Evidence card R3: missing")));

  const tierA = validateAnalysis(VALID, { tier: "A", stage: "analysis" });
  assert.ok(tierA.errors.some((error) => error.startsWith("Evidence card R6: missing")));
});

test("partial or transferable evidence without a bridge fails", () => {
  const noBridge = VALID.replace(/- Bridge: gap: no XD project work[^\n]*/, "- Bridge: —");
  const result = validateAnalysis(noBridge, { tier: "B" });
  assert.ok(result.errors.some((error) => error.includes("R2") && error.includes("Bridge")));
});

test("a direct card must list candidates and explain the choice", () => {
  const noCandidates = VALID.replace(/(### R3 · Marketing web pages · Core[\s\S]*?- Candidates:)\n  - E1 NTA[^\n]*/, "$1");
  const result = validateAnalysis(noCandidates, { tier: "B" });
  assert.ok(result.errors.some((error) => error.startsWith("Evidence card R3: list every distinct candidate")));
});

test("a Must gap must be listed as a risk", () => {
  const result = validateAnalysis(VALID.replace(MISSING, ""), { tier: "B" });
  assert.ok(result.errors.some((error) => error.includes("R7") && error.includes("Missing Or Risky")));
});

test("rows without a card need a compact check", () => {
  const result = validateAnalysis(VALID.replace(/\| R5 \| met[^\n]*\n/, ""), { tier: "B" });
  assert.ok(result.errors.some((error) => error.startsWith("Compact Checks R5: missing")));
});

test("the summary cannot cover a gap and must cover every supported Must", () => {
  const coversGap = VALID.replace('| Q3 | Visual identity | R1 | R1 "logo and visual system in Figma"', '| Q3 | Agency work | R7 | R7 "agency pace"');
  const gapResult = validateAnalysis(coversGap, { tier: "B", stage: "resume" });
  assert.ok(gapResult.errors.some((error) => error.includes("R7 is a gap")));

  const uncovered = VALID.replace('| Q2 | Figma prototyping | R1, R2 | R1 "clickable desktop and mobile Figma prototypes"; R2 "Adobe XD (basic)"', '| Q2 | Figma prototyping | R1 | R1 "clickable desktop and mobile Figma prototypes"');
  const uncoveredResult = validateAnalysis(uncovered, { tier: "B", stage: "resume" });
  assert.ok(uncoveredResult.errors.some((error) => error.includes("R2 (Must, partial) is not covered")));

  const explained = uncovered.replace("- Not in summary: none", "- Not in summary: R2 (basic only; listed in the HL bullet tools)");
  assert.deepEqual(validateAnalysis(explained, { tier: "B", stage: "resume" }).errors, []);
});

test("each covered row needs its own capability phrase", () => {
  const labelOnly = VALID.replace('R1 "clickable desktop and mobile Figma prototypes"; R2 "Adobe XD (basic)"', 'R1 "Figma and XD prototypes"');
  const result = validateAnalysis(labelOnly, { tier: "B", stage: "resume" });
  assert.ok(result.errors.some((error) => error.includes("R2 needs its own capability phrase")));
});

test("bullets need rows and a specific, distinct reader takeaway", () => {
  const generic = VALID.replace("Can adapt one campaign idea to posters, transit ads and social formats", "Shows design skills");
  assert.ok(validateAnalysis(generic, { tier: "B", stage: "resume" }).errors.some((error) => error.includes("specific reader takeaway")));

  const duplicate = VALID.replace("Can adapt one campaign idea to posters, transit ads and social formats", "Can build a campaign website that non-technical staff keep up to date");
  assert.ok(validateAnalysis(duplicate, { tier: "B", stage: "resume" }).errors.some((error) => error.includes("same takeaway")));

  const noRows = VALID.replace("| NTA | B2 | detail | B1 | keep | R3 |", "| NTA | B2 | detail | B1 | keep | — |");
  assert.ok(validateAnalysis(noRows, { tier: "B", stage: "resume" }).errors.some((error) => error.includes("NTA B2") && error.includes("R#")));
});

test("an entry opens with a lead and every other bullet builds on an earlier one", () => {
  const noLead = VALID.replace("| NTA | B1 | lead | — |", "| NTA | B1 | detail | — |");
  assert.ok(validateAnalysis(noLead, { tier: "B", stage: "resume" }).errors.some((error) => error.includes("NTA B1") && error.includes("must be the lead")));

  const unlinked = VALID.replace("| NTA | B2 | detail | B1 |", "| NTA | B2 | detail | — |");
  assert.ok(validateAnalysis(unlinked, { tier: "B", stage: "resume" }).errors.some((error) => error.includes("NTA B2") && error.includes("builds on")));

  const badRole = VALID.replace("| NTA | B2 | detail | B1 |", "| NTA | B2 | misc | B1 |");
  assert.ok(validateAnalysis(badRole, { tier: "B", stage: "resume" }).errors.some((error) => error.includes("role must be one of")));

  const noRowsInClaim = VALID.replace("reviewed Figma prototypes (R1)", "reviewed Figma prototypes");
  assert.ok(validateAnalysis(noRowsInClaim, { tier: "B", stage: "resume" }).errors.some((error) => error.startsWith("Entry claim HL: name the requirement rows")));

  const noClaim = VALID.replace(/- Entry claim · HL:[^\n]*\n/, "");
  assert.ok(validateAnalysis(noClaim, { tier: "B", stage: "resume" }).errors.some((error) => error.startsWith("Entry claim HL: missing")));

  const split = VALID.replace(
    "| HL | B1 | lead | — | new | R1 | Can turn a loose client brief into Figma prototypes the client reviews | harbour-lights.md; independent client |\n",
    "",
  ).replace(
    "| NTA | B2 | detail | B1 |",
    "| HL | B1 | lead | — | new | R1 | Can turn a loose client brief into Figma prototypes the client reviews | harbour-lights.md; independent client |\n| NTA | B2 | detail | B1 |",
  );
  assert.ok(validateAnalysis(split, { tier: "B", stage: "resume" }).errors.some((error) => error.includes("must stay together")));
});

test("format 1 analyses skip the entry structure with a warning", () => {
  const formatOne = VALID.replace("<!-- evidence-analysis: 2 -->", "<!-- evidence-analysis: 1 -->").replace("| NTA | B1 | lead | — |", "| NTA | B1 | detail | — |");
  const result = validateAnalysis(formatOne, { tier: "B", stage: "resume", format: 1 });
  assert.deepEqual(result.errors, []);
  assert.ok(result.warnings.some((warning) => warning.includes("Entry structure not checked")));
});

test("generic, unfinished and too-short takeaways are rejected", () => {
  assert.equal(isWeakTakeaway("Demonstrates relevant experience"), true);
  assert.equal(isWeakTakeaway("Can design pages"), true);
  assert.equal(isWeakTakeaway("TODO: Can … for … at …"), true);
  assert.equal(isWeakTakeaway("Can QA e-learning modules for timing and clarity before release"), false);
  // A takeaway in a script written without spaces is measured by characters, not words.
  assert.equal(isWeakTakeaway("\u3042".repeat(4)), true);
  assert.equal(isWeakTakeaway("\u3042".repeat(12)), false);
});

test("the plan needs a row for every experience bullet in the resume", async (t) => {
  const html = `<main class="resume"><section class="section section-skills"><div class="entry"><ul><li>Q1</li></ul></div></section>
    <section class="section"><div class="entry"><ul><li>a</li><li>b</li><li>c</li><li>d</li></ul></div></section></main>`;
  assert.equal(countResumeBullets(html), 4);
  const matching = validateAnalysis(VALID, { tier: "B", stage: "resume", resumeBullets: 3 });
  assert.deepEqual(matching.errors, []);
  const missing = validateAnalysis(VALID, { tier: "B", stage: "resume", resumeBullets: 6 });
  assert.ok(missing.errors.some((error) => error.includes("6 experience bullets but the plan has 3 rows")));

  const directory = await applicationFixture(t, VALID);
  await writeFile(path.join(directory, "resume.html"), html.replace("<li>d</li>", "<li>d</li><li>e</li>"), "utf8");
  const cli = spawnSync(process.execPath, [CHECK_SCRIPT, path.join(directory, "resume.html"), "--stage", "resume"], { encoding: "utf8" });
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /5 experience bullets but the plan has 3 rows/);
});

test("a cover-letter section inside the plan does not hide the summary map", () => {
  const withLetter = VALID.replace("### Summary Map", "## Cover Letter\n\n- Purpose: explain the XD bridge\n\n### Summary Map");
  assert.deepEqual(validateAnalysis(withLetter, { tier: "B", stage: "resume" }).errors, []);
});

test("skip needs only the inventory", () => {
  const inventoryOnly = `<!-- evidence-analysis: 1 -->\n\n${INVENTORY}`;
  assert.deepEqual(validateAnalysis(inventoryOnly, { tier: "skip" }).errors, []);
});

async function applicationFixture(t, analysis, tier = "B") {
  const directory = await mkdtemp(path.join(os.tmpdir(), "check-analysis-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(path.join(directory, "job-analysis.md"), analysis, "utf8");
  await writeFile(path.join(directory, "workflow-state.json"), JSON.stringify({ triage: { tier } }), "utf8");
  return directory;
}

test("CLI reads the tier from workflow-state and skips legacy files", async (t) => {
  const directory = await applicationFixture(t, VALID);
  const pass = spawnSync(process.execPath, [CHECK_SCRIPT, directory, "--stage", "resume"], { encoding: "utf8" });
  assert.equal(pass.status, 0, pass.stderr || pass.stdout);
  assert.match(pass.stdout, /stage=resume, tier=B\): PASS/);
  assert.match(pass.stdout, /Must\/Core capability: 4 · direct 2 · partial 1 · transferable 0 · gap 1/);

  const legacy = await applicationFixture(t, "# Job Analysis\n\n## Evidence And Placement Matrix\n");
  const skipped = spawnSync(process.execPath, [CHECK_SCRIPT, path.join(legacy, "job-analysis.md")], { encoding: "utf8" });
  assert.equal(skipped.status, 0);
  assert.match(skipped.stdout, /Legacy analysis format/);
});

test("the imported template is marked and fails until it is filled in", async (t) => {
  const template = await readFile(path.join(WORKSPACE_ROOT, "templates/job-analysis-template.md"), "utf8");
  assert.match(template, /<!-- evidence-analysis: 2 -->/);
  assert.doesNotMatch(template, /Evidence And Placement Matrix/);
  const result = validateAnalysis(template, { tier: "B", stage: "resume" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.startsWith("Requirement Inventory")));
});

test("PDF export runs the resume-stage check only for marked analyses", async (t) => {
  const marked = await applicationFixture(t, VALID);
  const calls = [];
  const outcome = await runAnalysisCheckIfNeeded(path.join(marked, "resume.html"), {
    analysisScript: "/tmp/check-analysis.mjs",
    spawnSyncImpl(command, args, options) {
      calls.push(args);
      return { status: 0, signal: null };
    },
  });
  assert.equal(outcome.skipped, false);
  assert.deepEqual(calls[0].slice(1), [path.join(marked, "job-analysis.md"), "--stage", "resume", "--resume", path.join(marked, "resume.html")]);

  await assert.rejects(
    runAnalysisCheckIfNeeded(path.join(marked, "resume.html"), { spawnSyncImpl: () => ({ status: 1, signal: null }) }),
    /Resume plan is incomplete/,
  );

  const legacy = await applicationFixture(t, "# Job Analysis\n");
  const skipped = await runAnalysisCheckIfNeeded(path.join(legacy, "resume.html"), {
    spawnSyncImpl: () => assert.fail("legacy folders must not be checked"),
  });
  assert.equal(skipped.skipped, true);
});

const NAMED_RESUME = `<main class="resume">
  <p class="summary">Background in technical support in Portugal at Lusotech.</p>
  <section class="section section-skills"><div class="entry"><ul>
    <li><strong>Campaigns:</strong> Designed a campaign for Northwind Transit Authority.</li>
    <li><strong>Brand:</strong> Delivered a complete identity to a real client.</li>
  </ul></div></section>
  <section class="section section-experience"><h2>Experience</h2>
    <div class="entry"><div class="entry-meta"><p>Pacific Coast College for Northwind Transit Authority | Campaign Proposal</p><p>Vancouver, BC</p></div><ul><li>a</li></ul></div>
    <div class="entry"><div class="entry-meta"><p><a href="https://alexmorgan.example/x">Harbour Lights | Café Website</a></p><p>Vancouver, BC</p></div><ul><li>b</li></ul></div>
    <div class="entry"><div class="entry-meta"><p>Lusotech | Technical Support</p><p>Lisbon, Portugal</p></div><ul><li>c</li></ul></div>
  </section>
</main>`;

// Restricted experience: entries whose location matches restrictedExperience.locationPattern.
const RULE_OFF = normalizeWorkspaceConfig({ headerLocation: CONFIG.headerLocation, restrictedExperience: { locationPattern: "", exemptLanes: [] } });

test("the summary and Profile may not name the units behind the entries, unless recorded as known names", () => {
  assert.deepEqual(entryNames(NAMED_RESUME).sort(), ["Pacific Coast College", "Pacific Coast", "Harbour Lights", "Lusotech", "Northwind Transit", "Northwind Transit Authority"].sort());
  const issues = summaryNameIssues(NAMED_RESUME);
  assert.equal(issues.length, 2);
  assert.ok(issues.some((issue) => issue.startsWith('Profile names "Lusotech"')));
  assert.ok(issues.some((issue) => issue.startsWith('Q1 names "Northwind Transit Authority"')));
  assert.deepEqual(summaryNameIssues(NAMED_RESUME, ["Northwind Transit Authority", "Lusotech"]), []);

  const withKnown = VALID.replace("- Not in summary: none", "- Not in summary: none\n- Known names kept: Northwind Transit Authority in Q1 (public-sector employer recognises it; answers R3)");
  const result = validateAnalysis(withKnown, { tier: "B", stage: "resume", resumeHtml: NAMED_RESUME, config: RULE_OFF });
  assert.deepEqual(result.errors.filter((error) => error.startsWith("Summary names")), ['Summary names: Profile names "Lusotech"; write the capability and its level there and leave project, client and employer names to the entries (or record a known-name exception).']);
});

const RESTRICTED_RESUME = `<main class="resume"><section class="section section-skills"><div class="entry"><ul><li><strong>A:</strong> b</li></ul></div></section>
  <section class="section section-experience"><h2>Experience</h2>
    <div class="entry"><h3>Support Engineer</h3><div class="entry-meta"><p>Lusotech</p><p>Lisbon, Portugal</p></div><ul><li>x</li></ul></div>
    <div class="entry"><h3>Co-op</h3><div class="entry-meta"><p>Pacific Coast College Studio Project</p><p>Vancouver, BC</p></div><ul><li>y</li></ul></div>
  </section></main>`;
const withRestrictedField = (value) => VALID.replace("### R3 · Marketing web pages · Core\n", `### R3 · Marketing web pages · Core\n- Restricted evidence: ${value}\n`);
const restrictedErrors = (markdown, options = {}) => validateAnalysis(markdown, { tier: "B", stage: "resume", resumeHtml: RESTRICTED_RESUME, ...options }).errors.filter((error) => error.startsWith("Restricted experience"));

test("restricted experience on the resume needs a card that places restricted evidence on the resume", () => {
  assert.deepEqual(restrictedEntries(RESTRICTED_RESUME, CONFIG), ["Support Engineer"]);
  const blocked = restrictedErrors(VALID);
  assert.equal(blocked.length, 1);
  assert.match(blocked[0], /Support Engineer/);
  assert.match(blocked[0], /Restricted evidence: stronger\/only → resume/);

  // A lane listed in restrictedExperience.exemptLanes is not checked.
  assert.deepEqual(restrictedErrors(VALID, { lane: "ip-analysis" }), []);
  assert.equal(restrictedErrors(VALID, { lane: "design-comms" }).length, 1);

  assert.deepEqual(restrictedErrors(withRestrictedField("only (years of professional web work) → resume")), []);
  assert.deepEqual(restrictedErrors(withRestrictedField("stronger (professional vs course) → resume")), []);
  assert.equal(restrictedErrors(withRestrictedField("not needed")).length, 1);
  assert.equal(restrictedErrors(withRestrictedField("stronger (professional vs course) → cover letter")).length, 1);

  const noPlacement = withRestrictedField("stronger (professional vs course)");
  assert.ok(validateAnalysis(noPlacement, { tier: "B", stage: "analysis" }).errors.some((error) => error.includes("needs a placement")));
});

test("format 1 analyses report restricted experience as a warning", () => {
  const formatOne = VALID.replace("<!-- evidence-analysis: 2 -->", "<!-- evidence-analysis: 1 -->");
  const result = validateAnalysis(formatOne, { tier: "B", stage: "resume", format: 1, resumeHtml: RESTRICTED_RESUME });
  assert.deepEqual(result.errors.filter((error) => error.startsWith("Restricted experience")), []);
  assert.ok(result.warnings.some((warning) => warning.startsWith("Restricted experience:")));
});

test("an empty location pattern turns the restricted-experience rule off", () => {
  assert.deepEqual(restrictedEntries(RESTRICTED_RESUME, RULE_OFF), []);
  assert.deepEqual(restrictedErrors(VALID, { config: RULE_OFF }), []);
  assert.throws(() => normalizeWorkspaceConfig({ restrictedExperience: { locationPattern: "(" } }), /not a valid regular expression/);
});

const GATE = `
### Top-Third Gate

- Job location: Vancouver, BC (hybrid)
- Header location: Vancouver, BC
- Decisive rows in Q1–Q2: R3, R1
- JD terms in Q1–Q2: R3 "marketing web pages"; R1 "Figma"
- Lead handoff: "WordPress"
- 10-second check: pass 2026-12-03
`;
const GATED = VALID.replace(MISSING, `${GATE}\n${MISSING}`);
const POSTING = "Digital Designer, Vancouver. You will design and ship marketing web pages. Proficiency in Figma. Adobe XD. 3+ years in an agency.";
const GATE_RESUME = `<article class="resume"><header class="resume-header"><h1>Alex Morgan</h1><p class="role">Digital Designer</p>
  <ul class="contact-list"><li class="contact-location">Vancouver, BC</li><li>604-555-0134</li></ul></header>
  <section class="section section-skills"><ul>
    <li><strong>Marketing web pages:</strong> Build responsive WordPress campaign sites staff update without code.</li>
    <li><strong>Figma prototyping:</strong> Deliver clickable desktop and mobile Figma prototypes; Adobe XD (basic).</li>
    <li><strong>Visual identity:</strong> Logo and visual system.</li><li><strong>Campaign design:</strong> Posters and social ads.</li>
  </ul></section>
  <section class="section section-experience">
    <div class="entry"><div class="entry-heading"><h3>Primary Designer</h3></div><div class="entry-meta"><p>Campaign Proposal</p></div><ul>
      <li>Built a responsive WordPress site that agency staff update without code.</li><li>Adapted the campaign to posters and social ads.</li></ul></div>
    <div class="entry"><div class="entry-heading"><h3>UX/UI Designer</h3></div><ul><li>Turned a client brief into reviewed Figma prototypes.</li></ul></div>
  </section></article>`;
const gateRun = (markdown, options = {}) => validateAnalysis(markdown, { tier: "B", stage: "resume", resumeHtml: GATE_RESUME, postingText: POSTING, ...options });
const gateErrors = (markdown, options) => gateRun(markdown, options).errors.filter((error) => error.startsWith("Top-Third Gate"));

test("header location follows the configured areas", () => {
  assert.equal(expectedHeaderLocation("Vancouver, BC"), "Vancouver, BC");
  assert.equal(expectedHeaderLocation("Kitsilano (hybrid)"), "Vancouver, BC");
  assert.equal(expectedHeaderLocation("Burnaby, British Columbia"), "Burnaby, BC");
  assert.equal(expectedHeaderLocation("Richmond, BC (hybrid)"), "Burnaby, BC");
  // The longest matching place wins: these also contain the word "Vancouver".
  assert.equal(expectedHeaderLocation("North Vancouver, BC"), "Burnaby, BC");
  assert.equal(expectedHeaderLocation("Metro Vancouver"), "Burnaby, BC");
  assert.equal(expectedHeaderLocation("Remote (Canada)"), "Vancouver, BC");
  assert.equal(expectedHeaderLocation("unspecified"), "Vancouver, BC");
  assert.equal(expectedHeaderLocation("Remote, with the team in Burnaby"), "Burnaby, BC");
  assert.equal(expectedHeaderLocation("Toronto, ON"), "Toronto, ON (Self-relocating)");
  assert.equal(expectedHeaderLocation("Kelowna, BC"), "Kelowna, BC (Self-relocating)");
  assert.equal(expectedHeaderLocation("Seattle, WA"), "Seattle, WA (Self-relocating)");
  assert.ok(matchesExpectedHeaderLocation("Calgary, AB", "Relocating to Calgary, AB in May"));
  assert.ok(matchesExpectedHeaderLocation("Toronto, Ontario (hybrid)", "Toronto, ON (Self-relocating)"));
  assert.ok(!matchesExpectedHeaderLocation("Toronto, ON", "Calgary, AB (Self-relocating)"));
  assert.ok(!matchesExpectedHeaderLocation("Toronto, ON", "Open to relocation"));
  assert.ok(!matchesExpectedHeaderLocation("Burnaby, BC", "Vancouver, BC"));
});

test("header-location values come from the config passed in", () => {
  const other = normalizeWorkspaceConfig({ headerLocation: { default: "Halifax, NS", areas: [{ value: "Halifax, NS", places: ["halifax"] }, { value: "Dartmouth, NS", places: ["dartmouth", "bedford"] }] } });
  assert.deepEqual(headerLocations(other), ["Halifax, NS", "Dartmouth, NS"]);
  assert.equal(expectedHeaderLocation("Bedford, NS", other), "Dartmouth, NS");
  assert.equal(expectedHeaderLocation("Remote", other), "Halifax, NS");
  assert.equal(expectedHeaderLocation("Vancouver, BC", other), "Vancouver, BC (Self-relocating)");
  assert.ok(isAllowedHeaderLocation("Dartmouth, NS", other));
  assert.ok(!isAllowedHeaderLocation("Vancouver, BC", other));
  assert.match(describeHeaderLocationRule(other), /"Dartmouth, NS" for a job in Dartmouth, Bedford/);

  // No fixed values configured: any plain "<City, Prov>" is accepted.
  const empty = normalizeWorkspaceConfig({});
  assert.ok(isAllowedHeaderLocation("Regina, SK", empty));
  assert.ok(!isAllowedHeaderLocation("Open to relocation", empty));
  assert.ok(matchesExpectedHeaderLocation("Remote", "Regina, SK", empty));
});

test("posting terms match across spacing and punctuation, and short terms need word boundaries", () => {
  assert.ok(containsTerm("files on the internal HUB/Share Point", "SharePoint"));
  assert.ok(containsTerm("Uses SharePoint daily", "Share Point"));
  assert.ok(containsTerm("build e-mail templates", "email templates"));
  assert.ok(!containsTerm("maintain the trackers", "AI"));
  assert.ok(containsTerm("fluent with AI agents", "AI"));
});

test("the top third is read from the header, Q1–Q2 and the first entry's first two bullets", () => {
  const top = topThirdOf(GATE_RESUME);
  assert.equal(top.location, "Vancouver, BC");
  assert.ok(top.firstContactIsLocation);
  assert.match(top.q12, /Figma prototypes/);
  assert.doesNotMatch(top.q12, /Posters/);
  assert.match(top.firstEntryTop, /WordPress/);
});

test("a complete Top-Third Gate passes, and a missing one fails only when required", () => {
  assert.deepEqual(gateRun(GATED).errors, []);
  assert.deepEqual(gateErrors(VALID), []);
  assert.ok(gateErrors(VALID, { topThirdRequired: true }).some((error) => error.includes("section is missing")));
});

test("Top-Third Gate checks the header location against the job location and the resume", () => {
  const wrongRule = GATED.replace("- Job location: Vancouver, BC (hybrid)", "- Job location: Richmond, BC");
  assert.ok(gateErrors(wrongRule).some((error) => error.includes('should be "Burnaby, BC"')));
  const notAllowed = GATED.replace("- Header location: Vancouver, BC", "- Header location: Toronto, ON");
  assert.ok(gateErrors(notAllowed).some((error) => error.includes('must be one of "Vancouver, BC", "Burnaby, BC", "<City, Prov> (Self-relocating)"')));
  const otherPage = gateErrors(GATED, { resumeHtml: GATE_RESUME.replace('<li class="contact-location">Vancouver, BC</li>', '<li class="contact-location">Burnaby, BC</li>') });
  assert.ok(otherPage.some((error) => error.includes('shows "Burnaby, BC"')));
  const notFirst = gateErrors(GATED, { resumeHtml: GATE_RESUME.replace('<li class="contact-location">Vancouver, BC</li><li>604-555-0134</li>', '<li>604-555-0134</li><li class="contact-location">Vancouver, BC</li>') });
  assert.ok(notFirst.some((error) => error.includes("first item")));
});

test("Top-Third Gate requires decisive rows that have evidence and sit in Q1–Q2", () => {
  const one = GATED.replace("- Decisive rows in Q1–Q2: R3, R1", "- Decisive rows in Q1–Q2: R3");
  assert.ok(gateErrors(one).some((error) => error.includes("two or three")));
  const gap = GATED.replace("- Decisive rows in Q1–Q2: R3, R1", "- Decisive rows in Q1–Q2: R3, R7").replace('R1 "Figma"', 'R7 "agency"');
  assert.ok(gateErrors(gap).some((error) => error.includes("R7 is a gap")));
  const elsewhere = GATED.replace("| Q2 | Figma prototyping | R1, R2 |", "| Q2 | Figma prototyping | R2 |").replace("| Q4 | Campaign design | R3 |", "| Q4 | Campaign design | R3, R1 |");
  assert.ok(gateErrors(elsewhere).some((error) => error.includes("R1 is named decisive but the Summary Map covers it in neither Q1 nor Q2")));
  const offLine = `${GATED}\n- Top screening requirements: R3 ("ship pages"), R2 ("Adobe XD")\n`;
  assert.ok(gateErrors(offLine).some((error) => error.includes('R1 is not on the Role Snapshot line')));
});

test("Top-Third Gate compares JD terms with the posting and with Q1–Q2", () => {
  const noTerm = GATED.replace('; R1 "Figma"', "");
  assert.ok(gateErrors(noTerm).some((error) => error.includes("quoted posting term for R1")));
  const invented = GATED.replace('R1 "Figma"', 'R1 "design systems"');
  const errors = gateErrors(invented);
  assert.ok(errors.some((error) => error.includes('"design systems" is not in job-posting.txt')));
  assert.ok(errors.some((error) => error.includes('"design systems" is not in Q1 or Q2')));
  const summaryOnly = gateRun(GATED.replace('R1 "Figma"', 'R1 "Adobe XD"'));
  assert.deepEqual(summaryOnly.errors, []);
  assert.ok(summaryOnly.warnings.some((warning) => warning.includes('"Adobe XD" is claimed in Q1–Q2 but appears nowhere below the summary')));
  assert.ok(gateRun(GATED, { postingText: null }).warnings.some((warning) => warning.includes("job-posting.txt was not read")));
});

test("Top-Third Gate requires the first entry to pick up the Q1–Q2 claim and a dated look", () => {
  const farDown = GATED.replace('- Lead handoff: "WordPress"', '- Lead handoff: "Figma prototypes"');
  assert.ok(gateErrors(farDown).some((error) => error.includes('"Figma prototypes" is not in the heading or first two bullets of the first entry (Primary Designer)')));
  const none = GATED.replace('- Lead handoff: "WordPress"', "- Lead handoff: TODO");
  assert.ok(gateErrors(none).some((error) => error.includes("Lead handoff: quote at least one term")));
  const offPurposeLead = GATED.replace("| NTA | B1 | lead | — | rewrite | R3 |", "| NTA | B1 | lead | — | rewrite | R2 |");
  assert.ok(gateErrors(offPurposeLead).some((error) => error.includes("covers none of the decisive rows")));
  const unchecked = GATED.replace("- 10-second check: pass 2026-12-03", "- 10-second check: TODO pass YYYY-MM-DD");
  assert.ok(gateErrors(unchecked).some((error) => error.includes("10-second check")));
});

test("CLI requires the gate for applications dated from 2026-12-03 and reads job-posting.txt", async (t) => {
  const write = async (analysis, state) => {
    const directory = await applicationFixture(t, analysis);
    await writeFile(path.join(directory, "workflow-state.json"), JSON.stringify({ triage: { tier: "B" }, ...state }), "utf8");
    await writeFile(path.join(directory, "resume.html"), GATE_RESUME, "utf8");
    await writeFile(path.join(directory, "job-posting.txt"), POSTING, "utf8");
    return spawnSync(process.execPath, [CHECK_SCRIPT, path.join(directory, "resume.html"), "--stage", "resume"], { encoding: "utf8" });
  };
  const fiveBullets = VALID; // the plan's bullet count is checked against the page separately
  const required = await write(fiveBullets, { applicationDate: "2026-12-03", stage: "resume-drafted" });
  assert.match(required.stderr, /Top-Third Gate: section is missing/);
  const exportedEarlier = await write(fiveBullets, { applicationDate: "2026-12-02", stage: "resume-exported" });
  assert.doesNotMatch(exportedEarlier.stderr, /Top-Third Gate/);
  const draftedEarlier = await write(fiveBullets, { applicationDate: "2026-12-02", stage: "resume-drafted" });
  assert.match(draftedEarlier.stderr, /Top-Third Gate: section is missing/);
  const complete = await write(GATED, { applicationDate: "2026-12-03", stage: "resume-drafted" });
  assert.doesNotMatch(complete.stderr, /Top-Third Gate/);
});
