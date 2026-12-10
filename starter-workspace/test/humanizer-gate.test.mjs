import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { inspectHumanizerGate, stampHumanizerGate } from "../scripts/lib/humanizer-gate.mjs";
import { runHumanizerGateIfNeeded } from "../scripts/export-resume-pdf.mjs";

const execFileAsync = promisify(execFile);
const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(TEST_DIR, "..");
const FIXTURES = path.join(TEST_DIR, "fixtures");
const COVER_SCRIPT = path.join(WORKSPACE, "scripts", "generate-cover-letter-html.mjs");

async function applicationFolder(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "humanizer-gate-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const letter = path.join(directory, "cover-letter.md");
  await copyFile(path.join(FIXTURES, "cover-letter-valid.md"), letter);
  await writeFile(path.join(directory, "workflow-state.json"), `${JSON.stringify({ workflowVersion: 3, stage: "resume-exported" })}\n`);
  return { directory, letter };
}

const render = (letter) => execFileAsync(process.execPath, [
  COVER_SCRIPT, letter, "--role", "Product Designer", "--company", "Northstar", "--min-words", "220", "--max-words", "300",
], { cwd: WORKSPACE });

test("render refuses a letter with no recorded Humanizer pass", async (t) => {
  const { directory, letter } = await applicationFolder(t);
  await assert.rejects(render(letter), /Humanizer gate: no Humanizer pass is recorded/);
  await assert.rejects(readFile(path.join(directory, "cover-letter.html")), /ENOENT/);
});

test("a stamp passes the gate and any later edit makes it stale", async (t) => {
  const { directory, letter } = await applicationFolder(t);
  await stampHumanizerGate(letter);
  assert.equal((await inspectHumanizerGate(letter)).ok, true);
  await render(letter);
  const state = JSON.parse(await readFile(path.join(directory, "workflow-state.json"), "utf8"));
  assert.equal(state.coverLetterChecks.humanizer.skill, "humanizer");
  assert.equal(state.coverLetterChecks.html, "generated");

  const text = await readFile(letter, "utf8");
  await writeFile(letter, text.replace("Northstar", "Northstar Labs"), "utf8");
  const stale = await inspectHumanizerGate(letter);
  assert.equal(stale.ok, false);
  assert.match(stale.reason, /changed after the Humanizer pass/);
  await assert.rejects(render(letter), /Humanizer gate/);
});

test("PDF export checks the same record through the Markdown beside the HTML", async (t) => {
  const { directory, letter } = await applicationFolder(t);
  const htmlPath = path.join(directory, "cover-letter.html");
  await writeFile(htmlPath, '<main class="cover-letter">Letter</main>', "utf8");
  await assert.rejects(runHumanizerGateIfNeeded(htmlPath), /Humanizer gate/);
  await stampHumanizerGate(letter);
  assert.equal((await runHumanizerGateIfNeeded(htmlPath)).ok, true);
  await rm(letter);
  await assert.rejects(runHumanizerGateIfNeeded(htmlPath), /cannot be verified/);
});
