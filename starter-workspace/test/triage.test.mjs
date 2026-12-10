import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  computeTier,
  expectedFreshness,
  parseTriageDocument,
  updateStateWithTriage,
  validateTriage,
} from "../scripts/triage.mjs";
import { resumeFileName, startResume } from "../scripts/start-resume.mjs";

const WORKSPACE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// start-resume tags portfolio links; the tracked hosts come from a test config.
process.env.RESUME_WORKSPACE_CONFIG = path.join(WORKSPACE, "test/fixtures/workspace.config.json");

function signal(score, reason = "Specific reason from the posting") {
  return { score, reason };
}

function validTriage(overrides = {}) {
  return {
    version: 1,
    lane: "ai-product",
    knockouts: {
      postingClosed: false,
      frenchRequired: false,
      citizenshipOrClearance: false,
      driverLicenceOrVehicle: false,
      workAuthorization: false,
      locationInfeasible: false,
      directExperienceGap: false,
    },
    knockoutNotes: "",
    signals: {
      coreMatch: signal(2),
      differentiator: signal(2),
      seniorityFit: signal(2),
      freshness: signal(2),
      competition: signal(1),
      warmPath: signal(0),
    },
    postedDate: "2026-09-24",
    applicantSignal: "",
    plannedChannel: "company-ats",
    userOverride: false,
    overrideReason: "",
    ...overrides,
  };
}

function historyCheck() {
  return {
    version: 1,
    status: "complete",
    checkedAt: "2026-09-25",
    company: "Acme",
    role: "Product Designer",
    currentSource: "https://example.com/jobs/1",
    matchType: "none",
    matches: [],
    requiresUserDecision: false,
    userDecision: "not-required",
  };
}

function analysisMarkdown(triage, history = historyCheck()) {
  return `# Job Analysis\n\n## Historical Application Check\n\n\`\`\`history-check\n${JSON.stringify(history, null, 2)}\n\`\`\`\n\n## Triage\n\n\`\`\`triage\n${JSON.stringify(triage, null, 2)}\n\`\`\`\n`;
}

test("a strong, fresh, differentiated role is Tier A with full tailoring and outreach", () => {
  const result = validateTriage(validTriage(), { analysisDate: "2026-09-25" });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.computed.total, 9);
  assert.equal(result.computed.tier, "A");
  assert.equal(result.computed.tailoringMode, "full");
  assert.equal(result.computed.outreach, "offer-after-export");
  assert.equal(result.computed.coldRead, "default");
  assert.equal(result.computed.postingAgeDays, 1);
});

test("tier thresholds follow the documented policy", () => {
  assert.equal(computeTier({ total: 9, coreMatch: 1, freshness: 2, knockedOut: false, userOverride: false }).tier, "B");
  assert.equal(computeTier({ total: 6, coreMatch: 1, freshness: 0, knockedOut: false, userOverride: false }).tier, "B");
  assert.equal(computeTier({ total: 5, coreMatch: 1, freshness: 1, knockedOut: false, userOverride: false }).tier, "C");
  assert.equal(computeTier({ total: 5, coreMatch: 1, freshness: 0, knockedOut: false, userOverride: false }).tier, "skip");
  assert.equal(computeTier({ total: 10, coreMatch: 0, freshness: 2, knockedOut: false, userOverride: false }).tier, "skip");
});

test("any knockout skips unless the user overrides, and an override is capped at Tier C", () => {
  const knocked = validTriage({
    knockouts: { ...validTriage().knockouts, frenchRequired: true },
    knockoutNotes: "Posting: 'Bilingualism (English and French) is required.'",
  });
  const skipped = validateTriage(knocked, { analysisDate: "2026-09-25" });
  assert.equal(skipped.ok, true, JSON.stringify(skipped.errors));
  assert.equal(skipped.computed.tier, "skip");
  assert.deepEqual(skipped.computed.knockouts, ["frenchRequired"]);

  const overridden = validateTriage(
    { ...knocked, userOverride: true, overrideReason: "User wants to try; French is listed as required." },
    { analysisDate: "2026-09-25" },
  );
  assert.equal(overridden.computed.tier, "C");
  assert.equal(overridden.computed.stretch, true);
});

test("knockouts must be resolved and explained", () => {
  const unresolved = validTriage({ knockouts: { ...validTriage().knockouts, workAuthorization: null } });
  assert.equal(validateTriage(unresolved, { analysisDate: "2026-09-25" }).ok, false);

  const unexplained = validTriage({ knockouts: { ...validTriage().knockouts, postingClosed: true }, knockoutNotes: "" });
  const result = validateTriage(unexplained, { analysisDate: "2026-09-25" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.path === "triage.knockoutNotes"));
});

test("freshness must match the recorded posting date", () => {
  assert.equal(expectedFreshness(0), 2);
  assert.equal(expectedFreshness(3), 2);
  assert.equal(expectedFreshness(4), 1);
  assert.equal(expectedFreshness(10), 1);
  assert.equal(expectedFreshness(11), 0);
  assert.equal(expectedFreshness(null), 0);

  const stale = validTriage({ postedDate: "2026-09-01" });
  const result = validateTriage(stale, { analysisDate: "2026-09-25" });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.path === "triage.signals.freshness.score"));

  const unknownDate = validTriage({ postedDate: null });
  assert.equal(validateTriage(unknownDate, { analysisDate: "2026-09-25" }).ok, false);
  const unknownDateLow = validTriage({ postedDate: null, signals: { ...validTriage().signals, freshness: signal(1, "Board shows 'Reposted 1 week ago'") } });
  assert.equal(validateTriage(unknownDateLow, { analysisDate: "2026-09-25" }).ok, true);
});

test("placeholder reasons, unknown lanes and missing channels fail", () => {
  const placeholder = validTriage({ signals: { ...validTriage().signals, coreMatch: { score: null, reason: "TODO" } } });
  assert.equal(validateTriage(placeholder, { analysisDate: "2026-09-25" }).ok, false);
  assert.equal(validateTriage(validTriage({ lane: "TODO" }), { analysisDate: "2026-09-25" }).ok, false);
  assert.equal(validateTriage(validTriage({ plannedChannel: null }), { analysisDate: "2026-09-25" }).ok, false);
});

test("quick-apply channels validate with a warning", () => {
  const result = validateTriage(validTriage({ plannedChannel: "indeed-apply" }), { analysisDate: "2026-09-25" });
  assert.equal(result.ok, true);
  assert.ok(result.warnings.some((warning) => /quick-apply/.test(warning)));
});

test("parseTriageDocument requires exactly one block", () => {
  assert.throws(() => parseTriageDocument("no block"), /exactly one fenced triage block/);
  const markdown = analysisMarkdown(validTriage());
  assert.equal(parseTriageDocument(markdown).lane, "ai-product");
});

test("triage --update-state writes tier, tracking, lane and cold-read policy", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "triage-state-"));
  try {
    const analysisPath = path.join(directory, "job-analysis.md");
    await writeFile(analysisPath, analysisMarkdown(validTriage()), "utf8");
    await writeFile(
      path.join(directory, "workflow-state.json"),
      JSON.stringify({ workflowVersion: 3, stage: "imported", decisions: { tailoringMode: "full" }, checks: {}, template: { resumePages: 1 } }),
      "utf8",
    );
    const result = spawnSync(process.execPath, ["scripts/triage.mjs", analysisPath, "--update-state", "--date", "2026-09-25"], {
      cwd: WORKSPACE,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /tier=A/);
    const state = JSON.parse(await readFile(path.join(directory, "workflow-state.json"), "utf8"));
    assert.equal(state.triage.tier, "A");
    assert.equal(state.triage.lane, "ai-product");
    assert.equal(state.template.lane, "ai-product");
    assert.equal(state.tracking.postingAgeDays, 1);
    assert.equal(state.tracking.plannedChannel, "company-ats");
    assert.equal(state.decisions.coldRead, "default");
    assert.equal(state.checks.coldRead, "pending");
    assert.deepEqual((await readdir(directory)).filter((name) => name.startsWith(".triage-state-")), []);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("triage refuses to run while a history match is pending", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "triage-history-"));
  try {
    const history = {
      ...historyCheck(),
      matchType: "company-role",
      matches: [{ matchType: "company-role", company: "Acme", role: "Product Designer", applicationDate: "2026-08-01" }],
      requiresUserDecision: true,
      userDecision: "pending",
    };
    const analysisPath = path.join(directory, "job-analysis.md");
    await writeFile(analysisPath, analysisMarkdown(validTriage(), history), "utf8");
    const result = spawnSync(process.execPath, ["scripts/triage.mjs", analysisPath, "--date", "2026-09-25"], { cwd: WORKSPACE, encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Historical application check must be resolved/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("Tier B/C states run a cold read only on request", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "triage-b-"));
  try {
    const analysisPath = path.join(directory, "job-analysis.md");
    await writeFile(path.join(directory, "workflow-state.json"), JSON.stringify({ decisions: {}, checks: {} }), "utf8");
    const triage = validTriage({ signals: { ...validTriage().signals, differentiator: signal(0) } });
    const result = validateTriage(triage, { analysisDate: "2026-09-25" });
    assert.equal(result.computed.tier, "B");
    await updateStateWithTriage(analysisPath, triage, result.computed, historyCheck(), "2026-09-25");
    const state = JSON.parse(await readFile(path.join(directory, "workflow-state.json"), "utf8"));
    assert.equal(state.decisions.coldRead, "on-request");
    assert.equal(state.checks.coldRead, "not-requested");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("start-resume copies the lane base with the standard filename and refuses skips", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "start-resume-"));
  try {
    const laneDir = path.join(root, "base", "lanes", "design-comms");
    await mkdir(laneDir, { recursive: true });
    await writeFile(path.join(laneDir, "index.html"), '<html><head><title>x</title></head><body><h1>Alex Morgan</h1><a href="https://alexmorgan.example">alexmorgan.example</a><a href="https://www.linkedin.com/in/x/">LinkedIn</a></body></html>', "utf8");
    await writeFile(path.join(laneDir, "styles.css"), ".resume{}", "utf8");
    const folder = path.join(root, "applications", "2026-09-25-acme-designer");
    await mkdir(folder, { recursive: true });
    const state = {
      job: { company: "Acme / Co", role: "Graphic Designer" },
      triage: { status: "complete", tier: "B", lane: "design-comms" },
      template: {},
    };
    await writeFile(path.join(folder, "workflow-state.json"), JSON.stringify(state), "utf8");

    const result = await startResume(folder, { root });
    assert.equal(result.fileName, "Alex Morgan-Graphic Designer-Acme Co.html");
    const html = await readFile(path.join(folder, result.fileName), "utf8");
    assert.match(html, /<title>Alex Morgan - Graphic Designer Resume<\/title>/);
    assert.equal(await readFile(path.join(folder, "styles.css"), "utf8"), ".resume{}");
    const next = JSON.parse(await readFile(path.join(folder, "workflow-state.json"), "utf8"));
    assert.equal(next.outputs.resumeHtml, result.fileName);
    assert.equal(next.tracking.resumeVariant, "design-comms");
    assert.deepEqual(next.tracking.portfolioUtm, { source: "resume", medium: "pdf", campaign: "2026-09-25-acme-designer" });
    assert.match(html, /href="https:\/\/alexmorgan\.example\/\?utm_source=resume&amp;utm_medium=pdf&amp;utm_campaign=2026-09-25-acme-designer&amp;utm_content=portfolio">alexmorgan\.example</);
    assert.match(html, /href="https:\/\/www\.linkedin\.com\/in\/x\/"/);
    assert.doesNotMatch(await readFile(path.join(laneDir, "index.html"), "utf8"), /utm_/);
    await assert.rejects(() => startResume(folder, { root }), /already exists/);

    await writeFile(path.join(folder, "workflow-state.json"), JSON.stringify({ ...state, triage: { ...state.triage, tier: "skip" } }), "utf8");
    await assert.rejects(() => startResume(folder, { root, force: false }), /tier is skip/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("resume filenames keep normal spaces inside components", () => {
  assert.equal(resumeFileName({ name: "Alex Morgan", role: "UX/UI Designer", company: "Acme" }), "Alex Morgan-UX UI Designer-Acme.html");
});

test("every lane base exists with an identical copy of the shared stylesheet", async () => {
  const shared = await readFile(path.join(WORKSPACE, "base", "styles.css"), "utf8");
  for (const lane of ["ai-product", "learning-content", "design-comms", "ip-analysis"]) {
    const html = await readFile(path.join(WORKSPACE, "base", "lanes", lane, "index.html"), "utf8");
    const css = await readFile(path.join(WORKSPACE, "base", "lanes", lane, "styles.css"), "utf8");
    assert.equal(css, shared, `${lane} styles.css must match base/styles.css`);
    assert.match(html, new RegExp(`<meta name="resume-lane" content="${lane}"`));
    assert.equal((html.match(/<section class="section section-skills">[\s\S]*?<\/section>/)[0].match(/<li>/g) || []).length, 4, `${lane} needs exactly four qualifications`);
    assert.doesNotMatch(html, /TODO|\{\{/);
  }
});
