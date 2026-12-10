import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(TEST_DIR, "..");

function runImport(args) {
  return spawnSync(process.execPath, ["scripts/import-job.mjs", ...args], {
    cwd: WORKSPACE,
    encoding: "utf8",
  });
}

async function withTempDir(callback) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "resume-import-test-"));
  try {
    await callback(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("job extraction helpers can be imported without running the CLI", () => {
  const result = spawnSync(process.execPath, [
    "--input-type=module",
    "--eval",
    `const helpers = await import(${JSON.stringify(new URL("../scripts/import-job.mjs", import.meta.url).href)});
     console.log(JSON.stringify(Object.keys(helpers)));`,
  ], { cwd: WORKSPACE, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.stderr, "");
  assert.deepEqual(JSON.parse(result.stdout), [
    "extractJobPosting", "extractStructuredJobs", "formatEmploymentType",
    "formatLocation", "formatSalary", "htmlToText",
  ]);
});

test("v3 import separates source, analysis, and workflow state with pending triage", async () => {
  await withTempDir(async (outputRoot) => {
    const result = runImport([
      "scripts/fixtures/sample-job.html",
      "--out-root",
      outputRoot,
      "--date",
      "2026-07-09",
    ]);
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const application = path.join(outputRoot, "2026-07-09-acme-studio-product-designer");
    const [analysis, source, rawState] = await Promise.all([
      readFile(path.join(application, "job-analysis.md"), "utf8"),
      readFile(path.join(application, "job-posting.txt"), "utf8"),
      readFile(path.join(application, "workflow-state.json"), "utf8"),
    ]);
    const state = JSON.parse(rawState);
    const triageBlock = analysis.match(/```triage\s*\n([\s\S]*?)\n```/)?.[1];
    const historyBlock = analysis.match(/```history-check\s*\n([\s\S]*?)\n```/)?.[1];

    assert.match(analysis, /workflow-version: 3/);
    assert.match(analysis, /## Triage/);
    assert.match(analysis, /## Resume Plan/);
    assert.match(analysis, /<!-- evidence-analysis: 2 -->/);
    assert.match(analysis, /## Requirement Inventory[\s\S]*## Triage[\s\S]*## Evidence Analysis[\s\S]*### Summary Map[\s\S]*### Entry And Bullet Plan/);
    assert.doesNotMatch(analysis, /Evidence And Placement Matrix/);
    assert.match(analysis, /## Outreach/);
    assert.doesNotMatch(analysis, /analysis-score/);
    assert.ok(triageBlock, "imported analysis must include one triage block");
    assert.ok(historyBlock, "imported analysis must include one history-check block");
    const history = JSON.parse(historyBlock);
    assert.equal(history.status, "complete");
    assert.equal(history.matchType, "none");
    assert.deepEqual(history.matches, []);
    assert.equal(history.userDecision, "not-required");
    const triage = JSON.parse(triageBlock);
    assert.equal(triage.version, 1);
    assert.equal(triage.signals.coreMatch.score, null);
    assert.equal(triage.plannedChannel, null);
    assert.doesNotMatch(analysis, /## Full Job Description/);
    assert.match(source, /Product Designer/);
    assert.equal(state.workflowVersion, 3);
    assert.equal(state.stage, "imported");
    assert.deepEqual(state.historyCheck, history);
    assert.equal(state.analysisScoring, undefined);
    assert.equal(state.triage.status, "pending");
    assert.equal(state.triage.tier, "untriaged");
    assert.equal(state.tracking.warmContact, "none");
    assert.equal(state.template.lane, null);
    assert.equal(state.decisions.analysisConfirmed, false);
    assert.equal(state.decisions.tailoringMode, "full");
    assert.equal(state.decisions.coldRead, "auto");
    assert.equal(state.template.resumePages, 1);
    assert.deepEqual(state.outputs, {
      jobPosting: "job-posting.txt",
      jobAnalysis: "job-analysis.md",
      workflowState: "workflow-state.json",
    });
  });
});

test("keyword inference does not treat training or email as AI", async () => {
  await withTempDir(async (outputRoot) => {
    const sourcePath = path.join(outputRoot, "training-role.txt");
    await writeFile(
      sourcePath,
      `Training Program Designer\nAcme Learning\n\nDesign and maintain training materials, email communications, documentation, workshops, and accessible learning experiences for cross-functional teams. The role includes prototyping course flows, usability testing, stakeholder reviews, and responsive content delivery.`,
      "utf8",
    );

    const result = runImport([
      sourcePath,
      "--out-root",
      outputRoot,
      "--date",
      "2026-07-09",
      "--company",
      "Acme Learning",
      "--role",
      "Training Program Designer",
    ]);
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const analysis = await readFile(
      path.join(outputRoot, "2026-07-09-acme-learning-training-program-designer", "job-analysis.md"),
      "utf8",
    );
    const shouldUse = analysis.match(/### Should Use\n\n([\s\S]*?)\n\n### Optional/)?.[1] || "";
    assert.doesNotMatch(shouldUse, /^- AI$/m);
  });
});

test("truncated descriptions remain partial while the complete source is preserved", async () => {
  await withTempDir(async (outputRoot) => {
    const sourcePath = path.join(outputRoot, "long-role.txt");
    const longDescription = `Long Role\nAcme\n\n${"Detailed responsibility and qualification. ".repeat(700)}`;
    await writeFile(sourcePath, longDescription, "utf8");

    const result = runImport([
      sourcePath,
      "--out-root",
      outputRoot,
      "--date",
      "2026-07-09",
      "--company",
      "Acme",
      "--role",
      "Long Role",
    ]);
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const application = path.join(outputRoot, "2026-07-09-acme-long-role");
    const state = JSON.parse(await readFile(path.join(application, "workflow-state.json"), "utf8"));
    const source = await readFile(path.join(application, "job-posting.txt"), "utf8");
    assert.equal(state.job.extractionStatus, "partial");
    assert.ok(source.length > 20000);
  });
});
