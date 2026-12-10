import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  parseHistoryDocument,
  parseScoreDocument,
  updateWorkflowState,
  validateHistoryCheck,
  validatePriorityScore,
} from "../scripts/check-application-priority.mjs";

function validHistoryCheck() {
  return {
    version: 1,
    status: "complete",
    checkedAt: "2026-07-10",
    company: "Acme Studio",
    role: "Product Designer",
    currentSource: "https://example.com/jobs/123",
    matchType: "none",
    matches: [],
    requiresUserDecision: false,
    userDecision: "not-required",
  };
}

function validScore() {
  return {
    version: 1,
    status: "complete",
    analysisDate: "2026-07-10",
    factCutoffDate: "2026-07-10",
    scoringMode: "current-fit",
    targetLane: "AI and complex-workflow product design",
    hardGates: {
      postingUsable: true,
      roleActionable: true,
      workAuthorization: true,
      locationFeasible: true,
      requiredLanguageLicenseSchedule: true,
      nonnegotiableCorePlatform: true,
    },
    topSignals: [
      {
        signal: "End-to-end product design",
        weight: 3,
        evidenceType: "direct-professional",
        source: "master/master-data/projects/example.md#End-to-end delivery",
      },
      {
        signal: "Shipped web product",
        weight: 3,
        evidenceType: "shipped-independent-or-coop",
        source: "master/master-data/projects/example.md#Launch",
      },
      {
        signal: "Cross-functional collaboration",
        weight: 2,
        evidenceType: "direct-professional",
        source: "master/master-data/experience/example.md#Collaboration",
      },
      {
        signal: "Enterprise workflow analysis",
        weight: 2,
        evidenceType: "transferable",
        source: "master/master-data/experience/example.md#Workflow analysis",
      },
      {
        signal: "Advanced component properties",
        weight: 1,
        evidenceType: "coursework-or-familiarity",
        source: "master/master-data/skills.md#Figma",
      },
    ],
    evidenceFit: 79,
    screenabilityDeductions: [
      { rule: "material-screening-gap", reason: "One direct-tenure screen remains." },
      { rule: "minor-or-preferred-gap", reason: "One secondary domain preference is missing." },
    ],
    screenabilityCap: null,
    screenabilityCapReason: "",
    screenability: 85,
    strategicAlignment: 90,
    strategicAlignmentReason: "Directly strengthens the confirmed primary target lane.",
    priority: 83,
    tier: "A",
    regularPoolEligible: true,
    hardStop: false,
    hardStopReasons: [],
    userOverride: false,
    action: "priority-apply",
    timeBudgetMinutes: [45, 90],
  };
}

function validScoreV2() {
  const legacy = validScore();
  const {
    priority: _priority,
    tier: _tier,
    ...common
  } = legacy;
  return {
    ...common,
    version: 2,
    tailoringMode: "full",
    candidateFit: 81,
    fitTier: "B",
    applicationPriority: 83,
    priorityBand: "A",
    action: "targeted-apply",
    timeBudgetMinutes: [30, 45],
  };
}

function analysisMarkdown(score, history = validHistoryCheck()) {
  return `# Job Analysis

## Historical Application Check

\`\`\`history-check
${JSON.stringify(history, null, 2)}
\`\`\`

## Application Priority Score

\`\`\`analysis-score
${JSON.stringify(score, null, 2)}
\`\`\`

### Scoring Notes

- Top-five signal selection and evidence rationale: Five central signals are weighted against verified anchors.
- Screenability deductions/cap rationale: One tenure risk and one secondary preference gap are counted once.
- Strategic alignment rationale: The role compounds the primary product-design lane.
- Hard-gate and required user-confirmation notes: All gates are resolved.
- Final recommendation: Apply according to the validated action and time budget.

## Experience Order Analysis
`;
}

test("completed no-match history preflight passes", () => {
  const document = parseHistoryDocument(analysisMarkdown(validScore()));
  const result = validateHistoryCheck(document.check);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
});

test("historical match stays blocked until the user explicitly continues", () => {
  const history = validHistoryCheck();
  history.matchType = "company-role";
  history.matches = [{
    matchType: "company-role",
    applicationDate: "2026-06-24",
    company: "Acme Studio",
    role: "Product Designer",
    status: "Submitted",
    result: "-",
    jobUrl: "https://example.com/jobs/old",
    resumePdf: "applications/old/resume.pdf",
  }];
  history.requiresUserDecision = true;
  history.userDecision = "pending";

  let result = validateHistoryCheck(history);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.code === "history_pending"));

  history.userDecision = "continue";
  result = validateHistoryCheck(history);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
});

test("valid E/S/A score is recalculated from evidence and screenability inputs", () => {
  const document = parseScoreDocument(analysisMarkdown(validScore()));
  const result = validatePriorityScore(document.score, document.section);

  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.computed, {
    evidenceFit: 79,
    screenability: 85,
    strategicAlignment: 90,
    priority: 83,
    tier: "A",
    regularPoolEligible: true,
    hardStop: false,
    hardStopReasons: [],
    screenabilityCap: null,
    userOverride: false,
    action: "priority-apply",
    timeBudgetMinutes: [45, 90],
  });
});

test("v2 strategic alignment cannot promote a B candidate fit to priority-apply", () => {
  const score = validScoreV2();
  score.strategicAlignment = 100;
  score.applicationPriority = 85;
  const document = parseScoreDocument(analysisMarkdown(score));
  const result = validatePriorityScore(document.score, document.section);

  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.computed.candidateFit, 81);
  assert.equal(result.computed.fitTier, "B");
  assert.equal(result.computed.applicationPriority, 85);
  assert.equal(result.computed.priorityBand, "A");
  assert.equal(result.computed.action, "targeted-apply");
});

test("formula and declared Tier mismatches fail closed", () => {
  const score = validScore();
  score.priority = 88;
  score.tier = "B";

  const document = parseScoreDocument(analysisMarkdown(score));
  const result = validatePriorityScore(document.score, document.section);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.code === "priority_math"));
  assert.ok(result.errors.some((error) => error.code === "tier"));
});

test("screenability cap can make a numeric B score conditional", () => {
  const score = validScore();
  score.screenabilityDeductions = [];
  score.screenabilityCap = 45;
  score.screenabilityCapReason = "Unsupported Staff-level direct-design tenure applies the documented cap.";
  score.screenability = 45;
  score.priority = 71;
  score.tier = "B";
  score.regularPoolEligible = false;
  score.action = "conditional";
  score.timeBudgetMinutes = [0, 20];

  const document = parseScoreDocument(analysisMarkdown(score));
  const result = validatePriorityScore(document.score, document.section);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.computed.regularPoolEligible, false);
  assert.equal(result.computed.action, "conditional");
});

test("hard-gate failure overrides a high weighted total", () => {
  const score = validScore();
  score.hardGates.workAuthorization = false;
  score.hardStop = true;
  score.hardStopReasons = ["Required work authorization is not supported."];
  score.tier = "Skip";
  score.regularPoolEligible = false;
  score.action = "skip";
  score.timeBudgetMinutes = [0, 0];

  const document = parseScoreDocument(analysisMarkdown(score));
  const result = validatePriorityScore(document.score, document.section);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.computed.priority, 83);
  assert.equal(result.computed.tier, "Skip");
  assert.equal(result.computed.regularPoolEligible, false);
});

test("pending score and placeholders cannot pass", () => {
  const score = validScore();
  score.status = "pending";
  const result = validatePriorityScore(score, "## Application Priority Score\nTODO");
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.code === "pending"));
});

test("verified score mirrors into workflow state without advancing stage", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "resume-priority-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const analysisPath = path.join(directory, "job-analysis.md");
  const statePath = path.join(directory, "workflow-state.json");
  const score = validScore();
  const document = parseScoreDocument(analysisMarkdown(score));
  const result = validatePriorityScore(document.score, document.section);
  assert.equal(result.ok, true);

  await writeFile(analysisPath, analysisMarkdown(score), "utf8");
  await writeFile(
    statePath,
    `${JSON.stringify({
      workflowVersion: 2,
      stage: "imported",
      decisions: { analysisConfirmed: false, analysisConfirmation: "pending" },
      analysisScoring: { status: "pending" },
    })}\n`,
    "utf8",
  );

  const history = validHistoryCheck();
  const update = await updateWorkflowState(analysisPath, score, result.computed, history);
  assert.equal(update.updated, true);
  const state = JSON.parse(await readFile(statePath, "utf8"));
  assert.equal(state.stage, "imported");
  assert.deepEqual(state.decisions, { analysisConfirmed: false, analysisConfirmation: "pending" });
  assert.equal(state.analysisScoring.status, "complete");
  assert.equal(state.analysisScoring.priority, 83);
  assert.equal(state.analysisScoring.action, "priority-apply");
  assert.deepEqual(state.historyCheck, history);
});

test("verified v2 score mirrors explicit fit and application-priority fields", async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "resume-priority-v2-test-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const analysisPath = path.join(directory, "job-analysis.md");
  const statePath = path.join(directory, "workflow-state.json");
  const score = validScoreV2();
  const document = parseScoreDocument(analysisMarkdown(score));
  const result = validatePriorityScore(document.score, document.section);
  assert.equal(result.ok, true, JSON.stringify(result.errors));

  await writeFile(analysisPath, analysisMarkdown(score), "utf8");
  await writeFile(
    statePath,
    `${JSON.stringify({
      workflowVersion: 2,
      stage: "imported",
      decisions: { analysisConfirmed: false, analysisConfirmation: "pending", tailoringMode: "full" },
      analysisScoring: { version: 2, status: "pending" },
    })}\n`,
    "utf8",
  );

  const update = await updateWorkflowState(analysisPath, score, result.computed, validHistoryCheck());
  assert.equal(update.updated, true);
  const state = JSON.parse(await readFile(statePath, "utf8"));
  assert.equal(state.stage, "imported");
  assert.equal(state.analysisScoring.version, 2);
  assert.equal(state.analysisScoring.candidateFit, 81);
  assert.equal(state.analysisScoring.fitTier, "B");
  assert.equal(state.analysisScoring.applicationPriority, 83);
  assert.equal(state.analysisScoring.priorityBand, "A");
  assert.equal(state.analysisScoring.action, "targeted-apply");
  assert.equal(Object.hasOwn(state.analysisScoring, "tier"), false);
  assert.equal(Object.hasOwn(state.analysisScoring, "priority"), false);
});
