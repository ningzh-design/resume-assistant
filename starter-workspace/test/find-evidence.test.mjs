import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { formatReport, isBoundaryLine, searchEvidence, snippet } from "../scripts/find-evidence.mjs";

const WORKSPACE_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SCRIPT = path.join(WORKSPACE_ROOT, "scripts/find-evidence.mjs");

async function factBase(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "find-evidence-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "projects"));
  await writeFile(path.join(root, "evidence-map.md"), [
    "# Evidence Map",
    "## Quick Keyword Evidence Index",
    "| Figma | Figma prototypes for the café website | `projects/cafe.md` |",
    "| Axure | The user confirmed no Axure hands-on experience. Do not claim Axure. | `skills.md` |",
  ].join("\n"), "utf8");
  await writeFile(path.join(root, "skills.md"), "# Skills\n## Tools\n- Figma\n- Adobe XD (basic familiarity)\n", "utf8");
  await writeFile(path.join(root, "projects/cafe.md"), [
    "# Café Website",
    "## Verified Fact Summary",
    "- Built desktop and mobile prototypes in Figma and shared them with the owner.",
    "### Feedback",
    "- The owner's feedback on the first prototype led to two layout changes.",
  ].join("\n"), "utf8");
  await writeFile(path.join(root, "projects/cafe-case-study-notes.md"), "# Notes\n- Figma writing advice only\n", "utf8");
  return root;
}

test("search covers every fact module, keeps headings and skips writing notes", async (t) => {
  const root = await factBase(t);
  const report = await searchEvidence({ root, terms: ["figma", "prototyp", "adobe xd", "sketch"] });
  const files = report.results.map((result) => result.file);
  assert.deepEqual(files, ["evidence-map.md", "skills.md", "projects/cafe.md"]);
  assert.equal(report.filesSearched, 3);
  const cafe = report.results.find((result) => result.file === "projects/cafe.md");
  assert.equal(cafe.hits[0].heading, "Café Website > Verified Fact Summary");
  assert.deepEqual(cafe.hits[0].terms, ["figma", "prototyp"]);
  assert.equal(cafe.hits[1].heading, "Verified Fact Summary > Feedback");
  assert.deepEqual(report.termsWithoutHits, ["sketch"]);
});

test("user-confirmed limits are flagged as boundaries", async (t) => {
  const root = await factBase(t);
  const report = await searchEvidence({ root, terms: ["axure"] });
  assert.equal(report.results[0].hits[0].boundary, true);
  assert.equal(isBoundaryLine("- Built desktop and mobile prototypes in Figma."), false);
  assert.equal(isBoundaryLine("Public launch is not confirmed."), true);
  const text = formatReport(report);
  assert.match(text, /\[boundary\] \[axure\]/);
});

test("long lines are shortened around the first match", () => {
  const line = `${"a".repeat(300)} Figma ${"b".repeat(300)}`;
  const short = snippet(line, 300, 80);
  assert.ok(short.length <= 82);
  assert.match(short, /Figma/);
});

test("CLI prints hits and names terms with no record", async (t) => {
  const root = await factBase(t);
  const result = spawnSync(process.execPath, [SCRIPT, "figma", "jira", "--root", root], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /projects\/cafe\.md \(1\)/);
  assert.match(result.stdout, /No record for: "jira"/);
  const empty = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  assert.equal(empty.status, 2);
});
