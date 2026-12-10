import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { access, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildCoverage, extractResumeText } from "../scripts/check-ats-keywords.mjs";

import {
  assertSafeOutputPath,
  findPdfFontIssues,
  parseArgs,
  parsePdfFontsOutput,
  parsePdfPageCount,
  resolveLayoutOptions,
  runLayoutVerification,
  updateWorkflowStateAfterExport,
  validatePdfPageCount,
} from "../scripts/export-resume-pdf.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.dirname(TEST_DIR);
const EXPORT_SCRIPT = path.join(WORKSPACE_ROOT, "scripts/export-resume-pdf.mjs");
const ATS_SCRIPT = path.join(WORKSPACE_ROOT, "scripts/check-ats-keywords.mjs");

test("PDF font embedding check accepts CID TrueType and blocks Type 3 or unembedded fonts", () => {
  const cleanOut = [
    "name                                 type              encoding         emb sub uni object ID",
    "------------------------------------ ----------------- ---------------- --- --- --- ---------",
    "AAAAAA+SourceSans3-Bold              CID TrueType      Identity-H       yes yes yes      4  0",
    "BAAAAA+SourceSans3-Regular           CID TrueType      Identity-H       yes yes yes      5  0",
  ].join("\n");
  const cleanRows = parsePdfFontsOutput(cleanOut);
  assert.equal(cleanRows.length, 2);
  assert.deepEqual(findPdfFontIssues(cleanRows), []);

  const badOut = [
    "name                                 type              encoding         emb sub uni object ID",
    "------------------------------------ ----------------- ---------------- --- --- --- ---------",
    "AAAAAA+Roboto-Regular                Type 3            Custom           yes yes yes      4  0",
    "Helvetica                            Type 1            Standard         no  no  no       5  0",
  ].join("\n");
  const badIssues = findPdfFontIssues(parsePdfFontsOutput(badOut));
  assert.equal(badIssues.length, 3);
  assert.match(badIssues[0], /Type 3/);
  assert.match(badIssues[1], /not embedded/);
  assert.match(badIssues[2], /ToUnicode/);
});

test("PDF font check requires the bundled family when the stylesheet declares it", () => {
  const rows = parsePdfFontsOutput([
    "name                                 type              encoding         emb sub uni object ID",
    "------------------------------------ ----------------- ---------------- --- --- --- ---------",
    "AAAAAA+SourceSans3-Bold              CID TrueType      Identity-H       yes yes yes      4  0",
    "BAAAAA+ArialMT                       CID TrueType      Identity-H       yes yes yes      5  0",
  ].join("\n"));
  assert.deepEqual(findPdfFontIssues(rows), []);
  const issues = findPdfFontIssues(rows, { expectedFamily: "Source Sans 3" });
  assert.equal(issues.length, 1);
  assert.match(issues[0], /ArialMT.*not Source Sans 3/);
  assert.equal(findPdfFontIssues(rows.slice(0, 1), { expectedFamily: "Source Sans 3" }).length, 0);
  assert.equal(findPdfFontIssues([], { expectedFamily: "Source Sans 3" }).length, 1);
});

test("ATS recognizes sentence endings without confusing technical tokens", () => {
  for (const [keyword, text, present] of [
    ["Figma", "Created prototypes in Figma.", true],
    ["Figma", "Created prototypes in Figma, then tested them.", true],
    ["Figma", "Used Figmatic and figma.com links.", false],
    ["Node.js", "Built a service with Node.js.", true],
    ["Node", "Built a service with Node.js.", false],
    [".NET", "Built a service with .NET.", true],
    ["C++", "Implemented a tool in C++.", true],
    ["C", "Implemented a tool in C++.", false],
    ["C#", "Implemented a tool in C#.", true],
  ]) {
    const coverage = buildCoverage({ must: [keyword], should: [], optional: [], careful: [keyword] }, extractResumeText(`<main class="resume">${text}</main>`));
    assert.equal(coverage.groups.must[0].present, present, `${keyword}: ${text}`);
    assert.equal(coverage.presentUnsupported.length, present ? 1 : 0);
  }
});

async function temporaryDirectory(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "resume-export-test-"));
  t.after(() => rm(directory, { force: true, recursive: true }));
  return directory;
}

function runCli(scriptPath, args) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: WORKSPACE_ROOT,
    encoding: "utf8",
  });
}

test("PDF export is fail-closed when layout verification fails", async (t) => {
  const directory = await temporaryDirectory(t);
  const htmlPath = path.join(directory, "resume.html");
  const outputPath = path.join(directory, "resume.pdf");
  const previousPdf = "previous-pdf-remains-intact";

  await writeFile(
    htmlPath,
    `<!doctype html>
<html>
  <head><style>.resume { gap: 8px; }</style></head>
  <body><main class="resume"><header class="resume-header"><h1>Test Candidate</h1></header></main></body>
</html>`,
    "utf8",
  );
  await writeFile(outputPath, previousPdf, "utf8");

  const result = runCli(EXPORT_SCRIPT, [htmlPath, "--output", outputPath]);

  assert.notEqual(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stderr, /Layout verification failed/);
  assert.equal(await readFile(outputPath, "utf8"), previousPdf);
});

test("input/output path protection runs before export and preserves the HTML", async (t) => {
  const directory = await temporaryDirectory(t);
  const htmlPath = path.join(directory, "resume.html");
  const html = '<main class="resume">Original HTML</main>';
  await writeFile(htmlPath, html, "utf8");

  await assert.rejects(
    assertSafeOutputPath(htmlPath, htmlPath),
    /Input and output paths must be different/,
  );

  const result = runCli(EXPORT_SCRIPT, [htmlPath, "--output", htmlPath]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Input and output paths must be different/);
  assert.equal(await readFile(htmlPath, "utf8"), html);
});

test("layout options support CLI aliases and are forwarded unchanged", () => {
  const args = parseArgs([
    "resume.html",
    "--pages=2",
    "--custom-template",
    "--allowed-gaps",
    "1px,3px",
  ]);
  assert.equal(args.pages, 2);
  assert.equal(args.templateMode, "custom");
  assert.deepEqual(args.allowedGaps, ["1px", "3px"]);

  let invocation;
  runLayoutVerification(
    "/tmp/resume.html",
    { pages: 2, templateMode: "custom", allowedGaps: ["1px", "3px"] },
    {
      verifyScript: "/tmp/verify-layout.mjs",
      spawnSyncImpl(command, forwardedArgs, options) {
        invocation = { command, forwardedArgs, options };
        return { status: 0, signal: null };
      },
    },
  );

  assert.equal(invocation.command, process.execPath);
  assert.deepEqual(invocation.forwardedArgs, [
    "/tmp/verify-layout.mjs",
    "/tmp/resume.html",
    "--pages",
    "2",
    "--template-mode",
    "custom",
    "--allowed-gaps",
    "1px,3px",
  ]);
  assert.deepEqual(invocation.options, { stdio: "inherit" });
});

// Restored 2026-09-27 from the surviving fragments of the original test (the
// original body was lost while removing the recruiter-review test).
test("workflow state supplies cover-letter layout defaults", async (t) => {
  const directory = await temporaryDirectory(t);
  const htmlPath = path.join(directory, "cover-letter.html");
  await writeFile(htmlPath, '<main class="cover-letter">Letter</main>', "utf8");
  await writeFile(
    path.join(directory, "workflow-state.json"),
    JSON.stringify({
      template: {
        resumeMode: "default",
        resumePages: 1,
        coverLetterMode: "custom",
        coverLetterPages: 2,
        allowedGaps: ["2px", "4px"],
      },
    }),
    "utf8",
  );

  assert.deepEqual(await resolveLayoutOptions(htmlPath), {
    documentType: "coverLetter",
    pages: 2,
    templateMode: "custom",
    allowedGaps: ["2px", "4px"],
  });
  assert.equal((await resolveLayoutOptions(htmlPath, { pages: 1 })).pages, 1);
});

test("successful export state is merged and marked passed atomically", async (t) => {
  const directory = await temporaryDirectory(t);
  const htmlPath = path.join(directory, "resume.html");
  const statePath = path.join(directory, "workflow-state.json");
  await writeFile(htmlPath, '<main class="resume">Resume</main>', "utf8");
  await writeFile(
    statePath,
    `${JSON.stringify({
      workflowVersion: 2,
      stage: "rewritten",
      decisions: { compare: "skip" },
      checks: { ats: "pending", layout: "pending", pdf: "pending", pdfPages: null },
    })}\n`,
    "utf8",
  );

  const pdfPath = path.join(directory, "resume.pdf");
  assert.equal(
    await updateWorkflowStateAfterExport(htmlPath, "resume", pdfPath, 2),
    true,
  );
  const state = JSON.parse(await readFile(statePath, "utf8"));
  assert.equal(state.workflowVersion, 2);
  assert.deepEqual(state.decisions, { compare: "skip" });
  assert.equal(state.stage, "resume-exported");
  assert.deepEqual(state.checks, {
    ats: "passed",
    layout: "passed",
    pdf: "passed",
    pdfPages: 2,
  });
  assert.deepEqual(state.outputs, { resumePdf: "resume.pdf" });
  assert.match(state.updatedAt, /^\d{4}-\d{2}-\d{2}T/);
});

test("cover-letter export records separate checks without changing resume ATS state", async (t) => {
  const directory = await temporaryDirectory(t);
  const htmlPath = path.join(directory, "cover-letter.html");
  const statePath = path.join(directory, "workflow-state.json");
  await writeFile(htmlPath, '<main class="cover-letter">Letter</main>', "utf8");
  await writeFile(
    statePath,
    `${JSON.stringify({
      workflowVersion: 2,
      stage: "resume-exported",
      checks: { ats: "passed", layout: "passed", pdf: "passed", pdfPages: 1 },
    })}\n`,
    "utf8",
  );

  const pdfPath = path.join(directory, "cover-letter.pdf");
  assert.equal(
    await updateWorkflowStateAfterExport(htmlPath, "coverLetter", pdfPath, 1),
    true,
  );
  const state = JSON.parse(await readFile(statePath, "utf8"));
  assert.deepEqual(state.checks, {
    ats: "passed",
    layout: "passed",
    pdf: "passed",
    pdfPages: 1,
  });
  assert.equal(state.stage, "cover-letter-exported");
  assert.deepEqual(state.coverLetterChecks, {
    layout: "passed",
    pdf: "passed",
    pdfPages: 1,
  });
  assert.deepEqual(state.outputs, { coverLetterPdf: "cover-letter.pdf" });
});

test("pure-Node PDF page-count helper reads the page tree", () => {
  const pdf = Buffer.from(`%PDF-1.4
1 0 obj
<< /Type /Pages /Kids [2 0 R 3 0 R] /Count 2 >>
endobj
2 0 obj
<< /Type /Page /Parent 1 0 R >>
endobj
3 0 obj
<< /Type /Page /Parent 1 0 R >>
endobj
%%EOF`, "latin1");

  assert.equal(parsePdfPageCount(pdf), 2);
  assert.throws(
    () => parsePdfPageCount(Buffer.from("%PDF-1.7\n%%EOF", "latin1")),
    /No readable PDF page tree/,
  );
});

test("page-count mismatch retains a diagnostic PDF without touching the deliverable", async (t) => {
  const directory = await temporaryDirectory(t);
  const generated = path.join(directory, "temporary.pdf");
  const diagnostic = path.join(directory, "resume.pdf.pagination-failed.pdf");
  const deliverable = path.join(directory, "resume.pdf");
  const pdf = "%PDF-1.4\n1 0 obj\n<< /Type /Pages /Count 2 >>\nendobj\n%%EOF";
  await writeFile(generated, pdf);
  await writeFile(deliverable, "previous approved PDF");
  await assert.rejects(validatePdfPageCount(generated, 1, { diagnosticPath: diagnostic }), /non-deliverable diagnostic PDF/);
  assert.equal(await readFile(diagnostic, "utf8"), pdf);
  assert.equal(await readFile(deliverable, "utf8"), "previous approved PDF");
});

test("ATS check fails when an unsupported keyword is visibly present", async (t) => {
  const directory = await temporaryDirectory(t);
  const resumePath = path.join(directory, "resume.html");
  const analysisPath = path.join(directory, "job-analysis.md");
  const reportPath = path.join(directory, "ats-report.md");

  await writeFile(
    analysisPath,
    `## ATS Keywords

### Must Use

- User research

### Unsupported / Do Not Use

- Kubernetes
`,
    "utf8",
  );
  await writeFile(
    resumePath,
    `<!doctype html><html><body><main class="resume">
      <section class="summary"><p>User research shaped the product direction.</p></section>
      <section><h2>Skills</h2><p>Kubernetes</p></section>
    </main></body></html>`,
    "utf8",
  );
  await writeFile(
    path.join(directory, "workflow-state.json"),
    `${JSON.stringify({ decisions: { tailoringMode: "light-reuse" } })}\n`,
    "utf8",
  );

  const result = runCli(ATS_SCRIPT, [
    resumePath,
    "--analysis",
    analysisPath,
    "--report",
    reportPath,
  ]);

  assert.notEqual(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stderr, /Remove every Unsupported \/ Do Not Use keyword/);
  assert.match(await readFile(reportPath, "utf8"), /Unsupported Keyword Removal Required/);
});

test("ATS check does not treat the A in A/B testing as a standalone keyword", async (t) => {
  const directory = await temporaryDirectory(t);
  const resumePath = path.join(directory, "resume.html");
  const analysisPath = path.join(directory, "job-analysis.md");

  await writeFile(
    analysisPath,
    "## ATS Keywords\n\n### Must Use\n\n- Video editing\n\n### Unsupported / Do Not Use\n\n- A/B testing\n",
    "utf8",
  );
  await writeFile(
    resumePath,
    '<main class="resume"><section class="summary">Video editing for a community project.</section></main>',
    "utf8",
  );

  const result = runCli(ATS_SCRIPT, [resumePath, "--analysis", analysisPath]);
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
});

test("light-reuse and title-only accept missing Must Use visibility warnings", async (t) => {
  for (const tailoringMode of ["light-reuse", "title-only"]) {
    await t.test(tailoringMode, async (t) => {
      const directory = await temporaryDirectory(t);
      const resumePath = path.join(directory, "resume.html");
      const analysisPath = path.join(directory, "job-analysis.md");
      const reportPath = path.join(directory, "ats-report.md");
      await writeFile(
        analysisPath,
        "## ATS Keywords\n\n### Must Use\n\n- User research\n- Kubernetes\n",
        "utf8",
      );
      await writeFile(
        resumePath,
        '<main class="resume"><section class="summary">User research</section></main>',
        "utf8",
      );
      await writeFile(
        path.join(directory, "workflow-state.json"),
        `${JSON.stringify({ decisions: { tailoringMode } })}\n`,
        "utf8",
      );

      const result = runCli(ATS_SCRIPT, [
        resumePath,
        "--analysis",
        analysisPath,
        "--report",
        reportPath,
      ]);
      assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
      assert.match(result.stderr, /Accepted visibility warning/);
      assert.match(await readFile(reportPath, "utf8"), /Pass with accepted visibility warnings/);
    });
  }
});

test("light reuse still blocks when the analysis has no Must Use section", async (t) => {
  const directory = await temporaryDirectory(t);
  const resumePath = path.join(directory, "resume.html");
  const analysisPath = path.join(directory, "job-analysis.md");
  await writeFile(analysisPath, "## ATS Keywords\n\n### Should Use\n\n- User research\n", "utf8");
  await writeFile(resumePath, '<main class="resume">User research</main>', "utf8");
  await writeFile(
    path.join(directory, "workflow-state.json"),
    `${JSON.stringify({ decisions: { tailoringMode: "light-reuse" } })}\n`,
    "utf8",
  );

  const result = runCli(ATS_SCRIPT, [resumePath, "--analysis", analysisPath]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Add a reviewed '## ATS Keywords' section/);
});

test("hidden content neither satisfies Must Use nor triggers unsupported coverage", async (t) => {
  const directory = await temporaryDirectory(t);
  const resumePath = path.join(directory, "resume.html");
  const analysisPath = path.join(directory, "job-analysis.md");
  const reportPath = path.join(directory, "ats-report.md");

  await writeFile(
    analysisPath,
    `## ATS Keywords

### Must Use

- Kubernetes

### Unsupported / Do Not Use

- Terraform
`,
    "utf8",
  );
  await writeFile(
    resumePath,
    `<!doctype html><html><body><main class="resume">
      <script>Kubernetes Terraform</script>
      <style>.keyword::after { content: "Kubernetes Terraform"; }</style>
      <p hidden>Kubernetes Terraform</p>
      <p aria-hidden="true">Kubernetes Terraform</p>
      <p style="display: none">Kubernetes Terraform</p>
      <p class="sr-only">Kubernetes Terraform</p>
      <section class="summary"><p>Visible product design experience.</p></section>
    </main></body></html>`,
    "utf8",
  );

  const result = runCli(ATS_SCRIPT, [
    resumePath,
    "--analysis",
    analysisPath,
    "--report",
    reportPath,
  ]);
  const report = await readFile(reportPath, "utf8");

  assert.notEqual(result.status, 0);
  assert.match(report, /\| Must Use \| Kubernetes \| Missing \|/);
  assert.match(report, /\| Unsupported \/ Do Not Use \| Terraform \| Missing \|/);
  assert.doesNotMatch(report, /Unsupported Keyword Removal Required/);
  await access(reportPath);
});
