import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  copyFile,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { hashLetter } from "../scripts/lib/humanizer-gate.mjs";

const execFileAsync = promisify(execFile);
const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(TEST_DIR, "..");
const FIXTURES = path.join(TEST_DIR, "fixtures");
const COMPARE_SCRIPT = path.join(
  WORKSPACE,
  "scripts",
  "generate-compare-preview.mjs",
);
const COVER_SCRIPT = path.join(
  WORKSPACE,
  "scripts",
  "generate-cover-letter-html.mjs",
);

async function runScript(scriptPath, args) {
  return execFileAsync(process.execPath, [scriptPath, ...args], {
    cwd: WORKSPACE,
    maxBuffer: 2 * 1024 * 1024,
  });
}

async function expectFailure(promise, pattern) {
  try {
    await promise;
    assert.fail("Expected command to fail.");
  } catch (error) {
    assert.match(`${error.stderr || ""}\n${error.stdout || ""}`, pattern);
  }
}

async function withTempDirectory(callback) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "resume-assistant-test-"));
  try {
    return await callback(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function extractCompareData(html) {
  const match = html.match(
    /<script id="compare-data" type="application\/json">([\s\S]*?)<\/script>/,
  );
  assert.ok(match, "compare JSON should be embedded in the preview");
  return JSON.parse(match[1]);
}

test("compare includes the base/target section union and updates optional state", async () => {
  await withTempDirectory(async (directory) => {
    const basePath = path.join(directory, "base.html");
    const targetPath = path.join(directory, "resume.html");
    const outputPath = path.join(directory, "compare.html");
    const statePath = path.join(directory, "workflow-state.json");
    await Promise.all([
      copyFile(path.join(FIXTURES, "compare-base.html"), basePath),
      copyFile(path.join(FIXTURES, "compare-target.html"), targetPath),
      writeFile(
        statePath,
        `${JSON.stringify({
          workflowVersion: 2,
          stage: "resume-written",
          decisions: { compare: "requested" },
          checks: { layout: "passed" },
        })}\n`,
      ),
    ]);

    await runScript(COMPARE_SCRIPT, [
      targetPath,
      "--base",
      basePath,
      "--output",
      outputPath,
    ]);

    const data = extractCompareData(await readFile(outputPath, "utf8"));
    const sectionNames = data.sections.map((section) => section.name);
    assert.ok(sectionNames.includes("Personal Project"));
    assert.ok(sectionNames.includes("Selected Product"));
    assert.ok(
      sectionNames.indexOf("Selected Product") < sectionNames.indexOf("Experience"),
    );

    const state = JSON.parse(await readFile(statePath, "utf8"));
    assert.equal(state.decisions.compare, "generated");
    assert.equal(state.checks.compare, "passed");
    assert.equal(state.outputs.compare, "compare.html");
    assert.equal((await readdir(directory)).some((name) => name.endsWith(".tmp")), false);
  });
});

test("compare refuses to overwrite either resume input", async () => {
  const targetPath = path.join(FIXTURES, "compare-target.html");
  const original = await readFile(targetPath, "utf8");

  await expectFailure(
    runScript(COMPARE_SCRIPT, [
      targetPath,
      "--base",
      path.join(FIXTURES, "compare-base.html"),
      "--output",
      targetPath,
    ]),
    /output must differ from the target resume/i,
  );
  assert.equal(await readFile(targetPath, "utf8"), original);
});

test("cover generator applies a custom template and updates optional state", async () => {
  await withTempDirectory(async (directory) => {
    const inputPath = path.join(directory, "cover-letter.md");
    const outputPath = path.join(directory, "cover-letter.html");
    const statePath = path.join(directory, "workflow-state.json");
    const validDraft = await readFile(path.join(FIXTURES, "cover-letter-valid.md"), "utf8");
    await Promise.all([
      copyFile(path.join(FIXTURES, "cover-letter-valid.md"), inputPath),
      writeFile(
        statePath,
        `${JSON.stringify({
          workflowVersion: 2,
          stage: "resume-exported",
          checks: { pdf: "passed" },
          // The Humanizer gate needs a recorded pass for the current text.
          coverLetterChecks: { humanizer: { skill: "humanizer", ranAt: "2026-11-18T00:00:00.000Z", sha256: hashLetter(validDraft) } },
        })}\n`,
      ),
    ]);

    await runScript(COVER_SCRIPT, [
      inputPath,
      "--template",
      path.join(FIXTURES, "custom-cover-template.html"),
      "--role",
      "Product Designer",
      "--company",
      "Northstar",
      "--min-words", "220", "--max-words", "300",
      "--output",
      outputPath,
    ]);

    const html = await readFile(outputPath, "utf8");
    assert.match(html, /data-template="custom-fixture"/);
    assert.match(html, /Product Designer — Northstar/);
    assert.match(html, /Clinic Desk/);
    assert.doesNotMatch(html, /\{\{[^}]+\}\}/);

    const state = JSON.parse(await readFile(statePath, "utf8"));
    assert.equal(state.stage, "cover-letter-rendered");
    assert.deepEqual(state.checks, { pdf: "passed" });
    assert.deepEqual(state.coverLetterChecks, {
      humanizer: { skill: "humanizer", ranAt: "2026-11-18T00:00:00.000Z", sha256: hashLetter(validDraft) },
      html: "generated",
      bodyWords: 248,
      paragraphs: 3,
      resumeOverlap: "not-checked",
    });
    assert.equal(state.outputs.coverLetterMarkdown, "cover-letter.md");
    assert.equal(state.outputs.coverLetterHtml, "cover-letter.html");
    assert.equal((await readdir(directory)).some((name) => name.endsWith(".tmp")), false);
  });
});

test("cover generator rejects non-three-paragraph drafts", async () => {
  await withTempDirectory(async (directory) => {
    await expectFailure(
      runScript(COVER_SCRIPT, [
        path.join(FIXTURES, "cover-letter-four-paragraphs.md"),
        "--role",
        "Product Designer",
        "--company",
        "Northstar",
        "--min-words",
        "1",
        "--max-words",
        "100",
        "--output",
        path.join(directory, "cover-letter.html"),
      ]),
      /exactly 3 body paragraphs; found 4/i,
    );

    const outputPath = path.join(directory, "four-paragraph-cover-letter.html");
    await runScript(COVER_SCRIPT, [
      path.join(FIXTURES, "cover-letter-four-paragraphs.md"),
      "--role",
      "Product Designer",
      "--company",
      "Northstar",
      "--paragraphs",
      "4",
      "--min-words",
      "1",
      "--max-words",
      "100",
      "--output",
      outputPath,
    ]);
    const html = await readFile(outputPath, "utf8");
    assert.match(html, /This fourth paragraph deliberately violates/);
  });
});

test("cover generator enforces default word limits and supports explicit overrides", async () => {
  await withTempDirectory(async (directory) => {
    const outputPath = path.join(directory, "cover-letter.html");
    const commonArgs = [
      path.join(FIXTURES, "cover-letter-short.md"),
      "--role",
      "Product Designer",
      "--company",
      "Northstar",
      "--output",
      outputPath,
    ];

    await expectFailure(runScript(COVER_SCRIPT, commonArgs), /body word count.*160-260/i);
    await runScript(COVER_SCRIPT, [
      ...commonArgs,
      "--min-words",
      "1",
      "--max-words",
      "100",
    ]);
    assert.match(await readFile(outputPath, "utf8"), /This short opening/);
  });
});

test("cover default accepts 160–260 words and preserves output outside that range", async () => {
  await withTempDirectory(async (directory) => {
    const inputPath = path.join(directory, "cover-letter.md");
    const outputPath = path.join(directory, "cover-letter.html");
    const draft = await readFile(path.join(FIXTURES, "cover-letter-short.md"), "utf8");
    const args = [inputPath, "--role", "Product Designer", "--company", "Northstar", "--output", outputPath];
    for (const words of [160, 260, 159, 261]) {
      const paragraphs = [50, 50, words - 100].map((count) => Array(count).fill("Evidence").join(" ")).join("\n\n");
      await writeFile(inputPath, draft.replace(/Dear Hiring Team,[\s\S]*?Sincerely,/, `Dear Hiring Team,\n\n${paragraphs}\n\nSincerely,`));
      if (words === 160 || words === 260) {
        const result = await runScript(COVER_SCRIPT, args);
        assert.match(result.stdout, new RegExp(`\\(${words} body words\\)`));
      } else {
        const previous = await readFile(outputPath, "utf8");
        await expectFailure(runScript(COVER_SCRIPT, args), /body word count.*160-260/i);
        assert.equal(await readFile(outputPath, "utf8"), previous);
      }
    }
  });
});

test("cover generator renders Mode B bullet block with bold lead-ins as ul/li", async () => {
  await withTempDirectory(async (directory) => {
    const inputPath = path.join(directory, "cover-letter-mode-b.md");
    const outputPath = path.join(directory, "cover-letter-mode-b.html");
    const draft = await readFile(path.join(FIXTURES, "cover-letter-short.md"), "utf8");
    const modeBBody = [
      "Rolling out a new internal platform across busy teams fails when training reads like software specs, which is why I am applying for the Coordinator role at Northstar.",
      [
        "- **Staff adoption under time pressure:** In a campus-wide rollout, I broke dense procedures into task-level reference guides so staff could finish routine work without filing support tickets.",
        "- **Cross-team handoff:** Working alongside analysts and content leads, I turned recurring user questions into reusable templates rather than one-off fixes.",
      ].join("\n"),
      "I am based in Vancouver, already work a hybrid schedule, and can start within three weeks of an offer. I would be glad to walk through how I would structure onboarding guides for your team.",
    ].join("\n\n");
    await writeFile(
      inputPath,
      draft.replace(/Dear Hiring Team,[\s\S]*?Sincerely,/, `Dear Operations Hiring Team,\n\n${modeBBody}\n\nSincerely,`),
    );

    const result = await runScript(COVER_SCRIPT, [
      inputPath,
      "--role",
      "Operations Coordinator",
      "--company",
      "Northstar",
      "--min-words",
      "80",
      "--max-words",
      "260",
      "--output",
      outputPath,
    ]);
    assert.match(result.stdout, /\(\d+ body words\)/);
    const html = await readFile(outputPath, "utf8");
    assert.match(html, /<ul>[\s\S]*<li><strong>Staff adoption under time pressure:<\/strong>/);
    assert.match(html, /<li><strong>Cross-team handoff:<\/strong>/);
  });
});

test("cover generator validates contact and role/company fields", async () => {
  await withTempDirectory(async (directory) => {
    const inputPath = path.join(directory, "invalid-contact.md");
    const shortDraft = await readFile(
      path.join(FIXTURES, "cover-letter-short.md"),
      "utf8",
    );
    await writeFile(inputPath, shortDraft.replace("casey@example.ca", ""));

    await expectFailure(
      runScript(COVER_SCRIPT, [
        inputPath,
        "--role",
        "Product Designer",
        "--company",
        "Northstar",
        "--min-words",
        "1",
        "--max-words",
        "100",
      ]),
      /contact email is missing or invalid/i,
    );

    await expectFailure(
      runScript(COVER_SCRIPT, [
        path.join(FIXTURES, "cover-letter-short.md"),
        "--min-words",
        "1",
        "--max-words",
        "100",
        "--output",
        path.join(directory, "missing-role.html"),
      ]),
      /role is missing/i,
    );
  });
});

test("cover generator refuses input/output collisions", async () => {
  const inputPath = path.join(FIXTURES, "cover-letter-short.md");
  const original = await readFile(inputPath, "utf8");
  await expectFailure(
    runScript(COVER_SCRIPT, [
      inputPath,
      "--role",
      "Product Designer",
      "--company",
      "Northstar",
      "--min-words",
      "1",
      "--max-words",
      "100",
      "--output",
      inputPath,
    ]),
    /output must differ from the Markdown input/i,
  );
  assert.equal(await readFile(inputPath, "utf8"), original);
});

test("cover generator flags sentences that restate resume bullets", async () => {
  const { findResumeOverlap } = await import(COVER_SCRIPT);
  const resumeText =
    "Cleaned and analyzed 12,000+ data records to find duplicate customer accounts. " +
    "Developed Captivate simulations covering 18 system functions for staff training.";
  const findings = findResumeOverlap(
    [
      "I am applying for the Analyst role. My support work in 2019 taught me to read complex systems.",
      "I cleaned and analyzed 12,000+ data records to support decisions. That work showed me why clear rules matter.",
      "I built 18 simulations for the team.",
    ],
    resumeText,
  );

  assert.equal(findings.length, 2);
  assert.equal(findings[0].paragraph, 2);
  assert.deepEqual(findings[0].numbers, ["12000"]);
  assert.deepEqual(findings[0].phrases, ["cleaned and analyzed 12 000 data records to"]);
  assert.equal(findings[1].paragraph, 3);
  assert.deepEqual(findings[1].numbers, ["18"]);
  assert.deepEqual(findings[1].phrases, []);
});
