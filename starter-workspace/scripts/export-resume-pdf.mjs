#!/usr/bin/env node

import { copyFile, mkdtemp, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { balanceVerticalWhitespace, editableStylesheet, resetTopMargin } from "./lib/vertical-balance.mjs";
import { findChrome } from "./lib/print-layout.mjs";
import * as cheerio from "cheerio";
import { campaignForFolder, tagPortfolioLinks } from "./lib/portfolio-links.mjs";
import { assertHumanizerGate } from "./lib/humanizer-gate.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const BASE_DIR = path.join(path.dirname(SCRIPT_DIR), "base");
const VERIFY_LAYOUT_SCRIPT = path.join(SCRIPT_DIR, "verify-layout.mjs");
const CHECK_ATS_SCRIPT = path.join(SCRIPT_DIR, "check-ats-keywords.mjs");
const CHECK_ANALYSIS_SCRIPT = path.join(SCRIPT_DIR, "check-analysis.mjs");
const EVIDENCE_ANALYSIS_MARKER = /<!--\s*evidence-analysis:\s*[12]\s*-->/;

if (isDirectExecution()) {
  main().catch((error) => {
    console.error(`PDF export failed: ${error.message}`);
    process.exit(1);
  });
}

export async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || !args.htmlPath) {
    printHelp();
    process.exit(args.help ? 0 : 1);
  }

  const htmlPath = path.resolve(args.htmlPath);
  await assertFile(htmlPath, "HTML input");

  const layoutOptions = await resolveLayoutOptions(htmlPath, args);
  const outputPath = path.resolve(
    args.outputPath || (await defaultPdfOutputPath(htmlPath)),
  );
  await assertSafeOutputPath(htmlPath, outputPath);

  await tagPortfolioLinksIfNeeded(htmlPath, layoutOptions.documentType);
  await runAtsKeywordCheckIfNeeded(htmlPath);
  if (layoutOptions.documentType === "resume") {
    await runAnalysisCheckIfNeeded(htmlPath);
  }
  if (layoutOptions.documentType === "coverLetter") {
    await runHumanizerGateIfNeeded(htmlPath);
  }
  runLayoutVerification(htmlPath, layoutOptions);

  const chromePath = await findChrome();
  let stagingDir = "";
  let actualPageCount = 0;
  let verticalBalance = null;
  let restoreStylesheet = null;
  const onePageResume = layoutOptions.documentType === "resume" && layoutOptions.pages === 1;

  try {
    stagingDir = await mkdtemp(
      path.join(path.dirname(outputPath), ".resume-pdf-export-"),
    );
    const temporaryOutputPath = path.join(stagingDir, path.basename(outputPath));

    // Each render uses a fresh browser profile, so a rebalanced stylesheet is never cached.
    const render = async () => {
      await rm(temporaryOutputPath, { force: true });
      const userDataDir = await mkdtemp(path.join(os.tmpdir(), "resume-pdf-chrome-"));
      try {
        await runChrome(chromePath, chromeFlags(userDataDir, temporaryOutputPath, htmlPath), temporaryOutputPath);
      } finally {
        await cleanupChromeProfile(userDataDir);
      }
      await assertFile(temporaryOutputPath, "Temporary PDF output");
      actualPageCount = await validatePdfPageCount(
        temporaryOutputPath,
        layoutOptions.pages,
        { diagnosticPath: `${outputPath}.pagination-failed.pdf` },
      );
      validatePdfFonts(temporaryOutputPath, {
        expectedFamily: await expectedPdfFontFamily(htmlPath),
      });
      if (onePageResume) {
        await validatePdfRenderedLines(temporaryOutputPath, htmlPath);
      }
    };

    const stylesheetPath = onePageResume ? await editableStylesheet(htmlPath, BASE_DIR) : null;
    restoreStylesheet = await resetTopMargin(stylesheetPath, path.join(BASE_DIR, "styles.css"));
    await render();
    if (onePageResume) {
      verticalBalance = await balanceVerticalWhitespace({
        pdfPath: temporaryOutputPath,
        stylesheetPath,
        render,
      });
    }

    // The temporary file lives on the output filesystem, so rename replaces an
    // older PDF atomically only after every gate has passed.
    await rename(temporaryOutputPath, outputPath);
    await assertFile(outputPath, "PDF output");
    await updateWorkflowStateAfterExport(
      htmlPath,
      layoutOptions.documentType,
      outputPath,
      actualPageCount,
      verticalBalance ? { verticalBalance } : {},
    );
  } catch (error) {
    // A failed export leaves the stylesheet as it was before this run.
    if (restoreStylesheet) await restoreStylesheet();
    throw error;
  } finally {
    if (stagingDir) {
      await rm(stagingDir, { force: true, recursive: true });
    }
  }

  console.log(
    `Created ${path.relative(process.cwd(), outputPath)} (${actualPageCount} page(s))`,
  );
}

function chromeFlags(userDataDir, outputPath, htmlPath) {
  return [
    "--headless=new",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-breakpad",
    "--disable-crash-reporter",
    "--disable-sync",
    "--no-first-run",
    "--no-default-browser-check",
    "--no-sandbox",
    "--no-pdf-header-footer",
    "--allow-file-access-from-files",
    "--run-all-compositor-stages-before-draw",
    "--virtual-time-budget=1000",
    `--user-data-dir=${userDataDir}`,
    `--print-to-pdf=${outputPath}`,
    pathToFileURL(htmlPath).href,
  ];
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  return pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
}

export async function resolveLayoutOptions(htmlPath, cliArgs = {}) {
  const html = await readFile(htmlPath, "utf8");
  const documentType = /\bclass=["'][^"']*\bcover-letter\b/i.test(html)
    ? "coverLetter"
    : "resume";
  const state = await readWorkflowState(path.dirname(htmlPath));
  const template = state?.template && typeof state.template === "object"
    ? state.template
    : {};

  const stateMode = documentType === "coverLetter"
    ? template.coverLetterMode
    : template.resumeMode;
  const statePages = documentType === "coverLetter"
    ? template.coverLetterPages
    : template.resumePages;

  return {
    documentType,
    pages: cliArgs.pages ?? parseOptionalPositiveInteger(
      statePages,
      `workflow-state.json template.${documentType}Pages`,
    ) ?? 1,
    templateMode: cliArgs.templateMode || parseOptionalTemplateMode(
      stateMode,
      `workflow-state.json template.${documentType}Mode`,
    ) || "default",
    allowedGaps: cliArgs.allowedGaps || parseOptionalAllowedGaps(
      template.allowedGaps,
      "workflow-state.json template.allowedGaps",
    ) || ["2px", "3px", "4px", "5px", "6px"],
  };
}

async function readWorkflowState(htmlDir) {
  const statePath = path.join(htmlDir, "workflow-state.json");

  try {
    const source = await readFile(statePath, "utf8");
    const parsed = JSON.parse(source);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("the root value must be an object");
    }
    return parsed;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    if (error instanceof SyntaxError) {
      throw new Error(`Invalid workflow state JSON: ${statePath}: ${error.message}`);
    }
    if (error.message === "the root value must be an object") {
      throw new Error(`Invalid workflow state JSON: ${statePath}: ${error.message}`);
    }
    throw error;
  }
}

export async function updateWorkflowStateAfterExport(
  htmlPath,
  documentType,
  pdfPath,
  pdfPages,
  extraChecks = {},
) {
  const htmlDir = path.dirname(htmlPath);
  const statePath = path.join(htmlDir, "workflow-state.json");
  const state = await readWorkflowState(htmlDir);
  if (!state) return false;
  const outputs = state.outputs && typeof state.outputs === "object"
    ? state.outputs
    : {};
  const relativePdfPath = path.relative(htmlDir, pdfPath).split(path.sep).join("/");

  const nextState = documentType === "coverLetter"
    ? {
        ...state,
        updatedAt: new Date().toISOString(),
        stage: "cover-letter-exported",
        coverLetterChecks: {
          ...(state.coverLetterChecks && typeof state.coverLetterChecks === "object"
            ? state.coverLetterChecks
            : {}),
          layout: "passed",
          pdf: "passed",
          pdfPages,
        },
        outputs: {
          ...outputs,
          coverLetterPdf: relativePdfPath,
        },
      }
    : {
        ...state,
        updatedAt: new Date().toISOString(),
        stage: "resume-exported",
        checks: {
          ...(state.checks && typeof state.checks === "object" ? state.checks : {}),
          ats: "passed",
          layout: "passed",
          pdf: "passed",
          pdfPages,
          ...extraChecks,
        },
        outputs: {
          ...outputs,
          resumePdf: relativePdfPath,
        },
      };

  let stagingDir = "";
  try {
    stagingDir = await mkdtemp(path.join(htmlDir, ".workflow-state-update-"));
    const temporaryStatePath = path.join(stagingDir, "workflow-state.json");
    await writeFile(
      temporaryStatePath,
      `${JSON.stringify(nextState, null, 2)}\n`,
      "utf8",
    );
    await rename(temporaryStatePath, statePath);
  } finally {
    if (stagingDir) {
      await rm(stagingDir, { force: true, recursive: true });
    }
  }

  return true;
}

export function runLayoutVerification(
  htmlPath,
  options,
  { spawnSyncImpl = spawnSync, verifyScript = VERIFY_LAYOUT_SCRIPT } = {},
) {
  const verifyArgs = [
    verifyScript,
    htmlPath,
    "--pages",
    String(options.pages),
    "--template-mode",
    options.templateMode,
    "--allowed-gaps",
    options.allowedGaps.join(","),
  ];

  console.log("Running automated layout verification...");
  const result = spawnSyncImpl(process.execPath, verifyArgs, { stdio: "inherit" });

  if (result.error) {
    throw new Error(`Layout verification could not start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const reason = result.signal
      ? `signal ${result.signal}`
      : `exit code ${result.status ?? "unknown"}`;
    throw new Error(
      `Layout verification failed (${reason}). PDF export was stopped; fix the layout and rerun export.`,
    );
  }

  return result;
}

async function runAtsKeywordCheckIfNeeded(htmlPath) {
  const html = await readFile(htmlPath, "utf8");
  const isResume = /\bclass=["'][^"']*\bresume\b/i.test(html);
  const isCoverLetter = /\bclass=["'][^"']*\bcover-letter\b/i.test(html);

  if (!isResume || isCoverLetter) {
    return;
  }

  const htmlDir = path.dirname(htmlPath);
  const analysisPath = path.join(htmlDir, "job-analysis.md");
  const isApplicationResume = htmlPath.split(path.sep).includes("applications");

  if (!(await fileExists(analysisPath))) {
    if (isApplicationResume) {
      throw new Error(
        `job-analysis.md not found beside target resume. ATS keyword check is mandatory before PDF export: ${analysisPath}`,
      );
    }

    console.warn("Skipping ATS keyword check because no job-analysis.md was found beside this non-application resume.");
    return;
  }

  console.log("Running ATS keyword coverage check...");
  const result = spawnSync(process.execPath, [CHECK_ATS_SCRIPT, htmlPath, "--analysis", analysisPath], {
    stdio: "inherit",
  });

  if (result.error) {
    throw new Error(`ATS keyword check could not start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error("ATS keyword check failed. Rewrite the resume and rerun the check before exporting PDF.");
  }
}

// Every application PDF carries portfolio links tagged with its folder name, so site
// analytics can tell which resume or letter a visit came from. Folders started before
// this existed are tagged on their next export. Lane bases and base/ are never changed.
export async function tagPortfolioLinksIfNeeded(htmlPath, documentType) {
  const htmlDir = path.dirname(path.resolve(htmlPath));
  if (!htmlDir.split(path.sep).includes("applications")) return { tagged: 0 };
  const html = await readFile(htmlPath, "utf8");
  const source = documentType === "coverLetter" ? "cover-letter" : "resume";
  const utm = { source, medium: "pdf", campaign: campaignForFolder(htmlDir) };
  const result = tagPortfolioLinks(html, utm);
  if (result.html !== html) {
    await writeFile(htmlPath, result.html, "utf8");
    console.log(`Portfolio links tagged for analytics: utm_source=${source} utm_campaign=${utm.campaign} (${result.count} link(s)).`);
  }
  const state = await readWorkflowState(htmlDir);
  if (state) {
    const key = source === "resume" ? "portfolioUtm" : "coverLetterPortfolioUtm";
    const current = state.tracking?.[key];
    if (current?.campaign !== utm.campaign || current?.source !== source) {
      const next = { ...state, tracking: { ...(state.tracking || {}), [key]: utm } };
      await writeFile(path.join(htmlDir, "workflow-state.json"), `${JSON.stringify(next, null, 2)}\n`, "utf8");
    }
  }
  return { tagged: result.count, changed: result.html !== html, utm };
}

// Mandatory Humanizer pass for cover letters. The letter's
// Markdown source sits beside the HTML with the same base name; export refuses a letter whose
// current text has no recorded pass (scripts/lib/humanizer-gate.mjs). No skip flag.
export async function runHumanizerGateIfNeeded(htmlPath) {
  const markdownPath = htmlPath.replace(/\.html?$/i, ".md");
  try {
    await stat(markdownPath);
  } catch {
    const statePath = path.join(path.dirname(htmlPath), "workflow-state.json");
    try {
      await stat(statePath);
    } catch {
      return { skipped: true };
    }
    throw new Error(`Humanizer gate: ${path.basename(markdownPath)} was not found beside the letter HTML, so the Humanizer pass cannot be verified. Keep the Markdown source in the application folder.`);
  }
  console.log("Checking the cover letter's Humanizer record...");
  return assertHumanizerGate(markdownPath);
}

// Applications analysed with templates/evidence-analysis.md carry a marker; for them the
// summary map and bullet plan must be complete before export. Older folders are skipped.
export async function runAnalysisCheckIfNeeded(
  htmlPath,
  { spawnSyncImpl = spawnSync, analysisScript = CHECK_ANALYSIS_SCRIPT } = {},
) {
  const analysisPath = path.join(path.dirname(htmlPath), "job-analysis.md");
  const markdown = await readOptionalFile(analysisPath);
  if (!EVIDENCE_ANALYSIS_MARKER.test(markdown)) return { skipped: true };

  console.log("Checking the requirement inventory, evidence cards and resume plan...");
  const result = spawnSyncImpl(
    process.execPath,
    [analysisScript, analysisPath, "--stage", "resume", "--resume", htmlPath],
    { stdio: "inherit" },
  );
  if (result.error) {
    throw new Error(`Analysis check could not start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error("Resume plan is incomplete: every supported Must/Core requirement needs a summary line and every bullet a recorded purpose, and the Top-Third Gate must match the posting, the plan and the page (templates/evidence-analysis.md, Parts 3–5). Update job-analysis.md or the resume, then export again.");
  }
  return { skipped: false, result };
}

async function fileExists(filePath) {
  try {
    const result = await stat(filePath);
    return result.isFile();
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

export function parseArgs(argv) {
  const args = {
    htmlPath: "",
    outputPath: "",
    pages: null,
    templateMode: "",
    allowedGaps: null,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg.startsWith("--output=")) {
      args.outputPath = arg.slice("--output=".length);
    } else if (arg === "--output" || arg === "-o") {
      args.outputPath = argv[++index] || "";
    } else if (arg === "--custom-template") {
      args.templateMode = "custom";
    } else if (arg === "--pages" || arg === "--max-pages") {
      const next = argv[index + 1];
      if (!next || next.startsWith("-")) {
        throw new Error(`${arg} requires a positive integer.`);
      }
      args.pages = parsePositiveInteger(next, arg);
      index += 1;
    } else if (arg.startsWith("--pages=")) {
      args.pages = parsePositiveInteger(arg.slice("--pages=".length), "--pages");
    } else if (arg.startsWith("--max-pages=")) {
      args.pages = parsePositiveInteger(arg.slice("--max-pages=".length), "--max-pages");
    } else if (arg === "--template-mode") {
      const next = argv[index + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("--template-mode requires default or custom.");
      }
      args.templateMode = parseTemplateMode(next, "--template-mode");
      index += 1;
    } else if (arg.startsWith("--template-mode=")) {
      args.templateMode = parseTemplateMode(
        arg.slice("--template-mode=".length),
        "--template-mode",
      );
    } else if (arg === "--allowed-gaps") {
      const next = argv[index + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("--allowed-gaps requires a comma-separated list such as 2px,4px.");
      }
      args.allowedGaps = parseAllowedGaps(next, "--allowed-gaps");
      index += 1;
    } else if (arg.startsWith("--allowed-gaps=")) {
      args.allowedGaps = parseAllowedGaps(
        arg.slice("--allowed-gaps=".length),
        "--allowed-gaps",
      );
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!args.htmlPath) {
      args.htmlPath = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  return args;
}

function parsePositiveInteger(value, optionName) {
  const source = String(value).trim();
  if (!/^[1-9]\d*$/.test(source)) {
    throw new Error(`${optionName} must be a positive integer.`);
  }

  const parsed = Number(source);
  if (!Number.isSafeInteger(parsed)) {
    throw new Error(`${optionName} must be a safe positive integer.`);
  }
  return parsed;
}

function parseOptionalPositiveInteger(value, optionName) {
  if (value === undefined || value === null || value === "") return null;
  return parsePositiveInteger(value, optionName);
}

function parseTemplateMode(value, optionName) {
  if (value === "default" || value === "custom") return value;
  throw new Error(`${optionName} must be default or custom.`);
}

function parseOptionalTemplateMode(value, optionName) {
  if (value === undefined || value === null || value === "") return "";
  return parseTemplateMode(value, optionName);
}

function parseAllowedGaps(value, optionName) {
  const source = Array.isArray(value) ? value.join(",") : String(value);
  const gaps = source
    .split(/[,\s]+/)
    .map((gap) => gap.trim().toLowerCase())
    .filter(Boolean);

  if (gaps.length === 0) {
    throw new Error(`${optionName} requires at least one CSS length.`);
  }
  if (gaps.some((gap) => !/^(?:0|\d+(?:\.\d+)?(?:px|rem|em|pt|mm|cm|in))$/.test(gap))) {
    throw new Error(`${optionName} must contain CSS lengths such as 2px,4px.`);
  }

  return [...new Set(gaps)];
}

function parseOptionalAllowedGaps(value, optionName) {
  if (value === undefined || value === null || value === "") return null;
  if (Array.isArray(value) && value.length === 0) return null;
  return parseAllowedGaps(value, optionName);
}

function printHelp() {
  console.log(`Usage:
  node scripts/export-resume-pdf.mjs <target-resume.html> [options]

Options:
  --output, -o FILE      PDF output path. Defaults to an upload-friendly name
                         when job-analysis.md is available.
  --pages N              Required PDF page count. Defaults to workflow state or 1.
  --template-mode MODE   Layout mode: default or custom.
  --custom-template      Alias for --template-mode custom.
  --allowed-gaps LIST    Comma-separated default-template gap values.
  --help, -h             Show this help.

For application resumes, PDF export automatically runs the ATS keyword coverage
check against the same folder's job-analysis.md before layout verification and export.
When explicit layout options are omitted, workflow-state.json beside the HTML supplies
resume/cover-letter template mode, page target, and allowed gaps when available.

Examples:
  node scripts/export-resume-pdf.mjs applications/2026-01-15-example-co-product-designer/resume.html
  node scripts/export-resume-pdf.mjs resume.html --output resume.pdf
`);
}

async function assertFile(filePath, label) {
  try {
    const info = await stat(filePath);
    if (!info.isFile() || info.size === 0) {
      throw new Error();
    }
  } catch {
    throw new Error(`${label} not found or empty: ${filePath}`);
  }
}

async function defaultPdfOutputPath(htmlPath) {
  const uploadName = await uploadFriendlyPdfName(htmlPath);
  if (uploadName) {
    return path.join(path.dirname(htmlPath), uploadName);
  }

  const replaced = htmlPath.replace(/\.html?$/i, ".pdf");
  return replaced === htmlPath ? `${htmlPath}.pdf` : replaced;
}

export async function assertSafeOutputPath(htmlPath, outputPath) {
  const resolvedInput = path.resolve(htmlPath);
  const resolvedOutput = path.resolve(outputPath);

  if (resolvedInput === resolvedOutput) {
    throw new Error("Input and output paths must be different; refusing to overwrite the HTML input.");
  }

  const inputInfo = await stat(resolvedInput);
  let outputInfo;
  try {
    outputInfo = await stat(resolvedOutput);
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }

  if (outputInfo.isDirectory()) {
    throw new Error(`PDF output path is a directory: ${resolvedOutput}`);
  }

  const [realInput, realOutput] = await Promise.all([
    realpath(resolvedInput),
    realpath(resolvedOutput),
  ]);
  const sameFile = realInput === realOutput || (
    inputInfo.dev === outputInfo.dev && inputInfo.ino === outputInfo.ino
  );

  if (sameFile) {
    throw new Error("Input and output paths must be different; refusing to overwrite the HTML input.");
  }
}

export function parsePdfPageCount(pdfData) {
  const source = Buffer.isBuffer(pdfData)
    ? pdfData.toString("latin1")
    : String(pdfData || "");
  const pageTreeCounts = [];
  const objectPattern = /(?:^|[\r\n])\s*\d+\s+\d+\s+obj\b([\s\S]*?)\bendobj\b/g;

  for (const match of source.matchAll(objectPattern)) {
    const objectBody = match[1].replace(/\bstream\b[\s\S]*?\bendstream\b/g, "");
    if (!/\/Type\s*\/Pages\b/.test(objectBody)) continue;
    const countMatch = objectBody.match(/\/Count\s+(\d+)\b/);
    if (countMatch) pageTreeCounts.push(Number(countMatch[1]));
  }

  if (pageTreeCounts.length > 0) {
    return Math.max(...pageTreeCounts);
  }

  const pageObjects = source.match(/\/Type\s*\/Page\b/g) || [];
  if (pageObjects.length > 0) {
    return pageObjects.length;
  }

  throw new Error(
    "No readable PDF page tree was found. The pure-Node validator supports uncompressed /Type /Pages /Count dictionaries or /Type /Page objects.",
  );
}

export async function validatePdfPageCount(pdfPath, expectedPages, { diagnosticPath } = {}) {
  let actualPages;
  try {
    actualPages = parsePdfPageCount(await readFile(pdfPath));
  } catch (error) {
    throw new Error(
      `Could not verify PDF page count, so export was stopped: ${error.message}`,
    );
  }

  if (actualPages !== expectedPages) {
    if (diagnosticPath) await copyFile(pdfPath, diagnosticPath);
    throw new Error(
      `PDF page-count check failed: expected ${expectedPages}, generated ${actualPages}. The previous PDF, if any, was preserved.` +
      (diagnosticPath ? ` Inspect the non-deliverable diagnostic PDF: ${diagnosticPath}. Check the page break before changing content; the Canvas precheck is only an estimate.` : ""),
    );
  }

  return actualPages;
}

async function uploadFriendlyPdfName(htmlPath) {
  const taskDir = path.dirname(htmlPath);
  const analysisPath = path.join(taskDir, "job-analysis.md");
  const analysis = await readOptionalFile(analysisPath);
  const profile = await readOptionalFile(path.resolve("master/master-data/profile.md"));
  if (!analysis) return "";

  const name = fieldValue(profile, "Name") || "Applicant";
  const company = fieldValue(analysis, "Company");
  const role = fieldValue(analysis, "Job title") || fieldValue(analysis, "Role");
  if (!name || !company || !role) return "";

  const documentType = /cover-letter/i.test(path.basename(htmlPath))
    ? "Cover Letter"
    : "Resume";
  const parts = [name, role, company, documentType].map(slugForUploadName);

  return `${parts.filter(Boolean).join("-")}.pdf`;
}

async function readOptionalFile(filePath) {
  try {
    return await readFile(filePath, "utf8");
  } catch {
    return "";
  }
}

function fieldValue(markdown, label) {
  if (!markdown) return "";

  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = markdown.match(new RegExp(`^-\\s*${escaped}:\\s*(.+)$`, "im"));
  return match ? match[1].trim().replace(/`/g, "") : "";
}

function slugForUploadName(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

function runChrome(chromePath, flags, outputPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(chromePath, flags, {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    let stdout = "";
    let settled = false;
    let lastSize = 0;
    let stableChecks = 0;

    const finish = (callback) => {
      if (settled) return;
      settled = true;
      clearInterval(checkPdf);
      clearTimeout(timeout);
      callback();
    };

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    const checkPdf = setInterval(async () => {
      try {
        const info = await stat(outputPath);
        if (info.size > 0 && info.size === lastSize) {
          stableChecks += 1;
        } else {
          stableChecks = 0;
          lastSize = info.size;
        }

        if (stableChecks >= 3) {
          child.kill("SIGTERM");
          finish(resolve);
        }
      } catch {
        // PDF is not ready yet.
      }
    }, 500);

    const timeout = setTimeout(() => {
      child.kill("SIGTERM");
      finish(() =>
        reject(new Error(`Chrome timed out before PDF export completed. ${formatChromeOutput(stdout, stderr)}`)),
      );
    }, 45000);

    child.on("error", (error) => finish(() => reject(error)));
    child.on("exit", (code, signal) => {
      if (settled) return;

      if (code === 0) {
        finish(resolve);
      } else {
        const reason = signal ? `signal ${signal}` : `code ${code}`;
        finish(() =>
          reject(new Error(`Chrome exited with ${reason}. Browser failure is not evidence of content overflow; check browser execution permissions before editing the resume. ${formatChromeOutput(stdout, stderr)}`)),
        );
      }
    });
  });
}

function formatChromeOutput(stdout, stderr) {
  return [stdout.trim(), stderr.trim()].filter(Boolean).join("\n").trim();
}

async function cleanupChromeProfile(userDataDir) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await rm(userDataDir, { force: true, recursive: true });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}

export function parsePdfFontsOutput(stdout) {
  const rows = [];
  let inTable = false;
  for (const rawLine of String(stdout || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^-{3,}/.test(line)) {
      inTable = true;
      continue;
    }
    if (!inTable) continue;
    const match = /^(?<name>\S+)\s+(?<type>.+?)\s+(?<encoding>\S+)\s+(?<emb>yes|no)\s+(?<sub>yes|no)\s+(?<uni>yes|no)\s+\d+\s+\d+$/.exec(line);
    if (!match?.groups) continue;
    rows.push({
      name: match.groups.name,
      type: match.groups.type.trim(),
      encoding: match.groups.encoding,
      emb: match.groups.emb === "yes",
      sub: match.groups.sub === "yes",
      uni: match.groups.uni === "yes",
    });
  }
  return rows;
}

// The template's stylesheet names its bundled font. When the application's
// styles.css declares that @font-face, every font in the PDF must be that
// family: a font file that failed to load makes Chrome print in the Arial
// fallback, which is embedded TrueType and would pass the other checks.
// Folders that still carry an older stylesheet return null (no name check).
export const BUNDLED_FONT_FAMILY = "Source Sans 3";

export async function expectedPdfFontFamily(htmlPath) {
  try {
    const css = await readFile(path.join(path.dirname(htmlPath), "styles.css"), "utf8");
    const declared = /@font-face\s*\{[^}]*font-family:\s*["']?Source Sans 3["']?/i.test(css);
    return declared ? BUNDLED_FONT_FAMILY : null;
  } catch {
    return null;
  }
}

function pdfFontFamilyKey(name) {
  return String(name || "").replace(/^[A-Z]{6}\+/, "").replace(/[\s_-]/g, "").toLowerCase();
}

export function findPdfFontIssues(rows, { expectedFamily = null } = {}) {
  const issues = [];
  if (expectedFamily) {
    const expectedKey = pdfFontFamilyKey(expectedFamily);
    if (rows.length === 0) {
      issues.push(`No fonts found in the PDF; expected embedded ${expectedFamily}.`);
    }
    for (const row of rows) {
      if (!pdfFontFamilyKey(row.name).startsWith(expectedKey)) {
        issues.push(
          `Font "${row.name}" is not ${expectedFamily}; the bundled font did not load (check the @font-face paths in styles.css and that base/fonts/ exists) or the page uses another font.`,
        );
      }
    }
  }
  for (const row of rows) {
    if (/^type\s*3$/i.test(row.type)) {
      issues.push(
        `Embedded font "${row.name}" is Type 3 (${row.encoding}); use static TrueType (.ttf) fonts from base/fonts/ so ATS parsers and Windows viewers render CID TrueType cleanly.`,
      );
    }
    if (!row.emb) {
      issues.push(`Font "${row.name}" is not embedded (emb=no); every resume PDF font must be embedded.`);
    }
    if (!row.uni) {
      issues.push(`Font "${row.name}" lacks a ToUnicode map (uni=no); text extraction may fail in ATS.`);
    }
  }
  return issues;
}

export function validatePdfFonts(pdfPath, { spawnSyncImpl = spawnSync, expectedFamily = null, warn = console.error } = {}) {
  const check = spawnSyncImpl("pdffonts", ["-v"], { encoding: "utf8" });
  if (check.error) {
    warn("WARNING: pdffonts (poppler) is not installed, so the PDF font check was skipped. Run pdffonts on the PDF where poppler exists before sending it.");
    return null;
  }

  const result = spawnSyncImpl("pdffonts", [pdfPath], { encoding: "utf8" });
  if (result.status !== 0) {
    warn("WARNING: pdffonts could not read the PDF, so the PDF font check was skipped.");
    return null;
  }

  const rows = parsePdfFontsOutput(result.stdout);
  const issues = findPdfFontIssues(rows, { expectedFamily });
  if (issues.length > 0) {
    throw new Error(
      `PDF font embedding check failed:\n- ${issues.join("\n- ")}`,
    );
  }
  return rows;
}

async function validatePdfRenderedLines(pdfPath, htmlPath) {
  const check = spawnSync("pdftotext", ["-v"]);
  if (check.error) return; // pdftotext not available in environment

  const result = spawnSync("pdftotext", ["-layout", pdfPath, "-"]);
  if (result.status !== 0) return;

  const text = result.stdout.toString();
  const expected = htmlPath ? expectedPrintLines(await readFile(htmlPath, "utf8")) : [];
  const issues = expected.length > 0
    ? countPrintLineIssues(text, expected)
    : findPrintLineIssues(text);
  if (issues.length > 0) {
    throw new Error(
      `PDF print line policy check failed:\n${issues.join("\n\n")}\n\nAdjust character counts to meet single-line / two-line budgets.`,
    );
  }
}

// The HTML says what each Profile, qualification and experience bullet contains, so
// their printed line counts can be read from the PDF text whatever the section
// headings are called.
export function expectedPrintLines(html) {
  const $ = cheerio.load(html);
  const root = $(".resume").first();
  if (!root.length) return [];
  const clean = (element) => $(element).text().replace(/\s+/g, " ").trim();
  const items = [];
  root.find(".summary").each((_, element) => {
    items.push({ kind: "Profile", text: clean(element), maxLines: 2 });
  });
  root.find(".section-skills li").each((_, element) => {
    items.push({ kind: "Summary of Qualifications bullet", text: clean(element), maxLines: 2 });
  });
  root.find("section:not(.section-skills) .entry li").each((_, element) => {
    items.push({ kind: "Experience bullet", text: clean(element), maxLines: 1 });
  });
  return items.filter((item) => item.text.length > 0);
}

export function countPrintLineIssues(text, expected) {
  const squash = (value) => value.replace(/\s+/g, "");
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const issues = [];
  let cursor = 0;
  for (const item of expected) {
    const target = squash(item.text);
    const opening = target.slice(0, Math.min(20, target.length));
    let start = -1;
    for (let index = cursor; index < lines.length; index += 1) {
      if (squash(lines[index]).startsWith(opening)) {
        start = index;
        break;
      }
    }
    if (start === -1) continue;
    let consumed = "";
    let end = start;
    while (end < lines.length && consumed.length < target.length) {
      consumed += squash(lines[end]);
      end += 1;
    }
    // Count only when the printed text really is this item; otherwise it cannot be aligned.
    if (!consumed.startsWith(target)) continue;
    const printed = end - start;
    if (printed > item.maxLines) {
      const rule = item.maxLines === 1 ? "strictly single-line required" : `at most ${item.maxLines} lines`;
      issues.push(`${item.kind} wraps to ${printed} lines in print (${rule}):\n  "${item.text}"`);
    }
    cursor = end;
  }
  return issues;
}

// Fallback for custom templates without the standard classes.
// A qualification starts with its bold label: a capitalised phrase before a colon,
// which may contain commas, slashes or ampersands ("Web, CMS and accessibility:").
const QUALIFICATION_LABEL = /^[A-Z][A-Za-z0-9\s&,/()'’+.-]{0,60}:/;

export function findPrintLineIssues(text) {
  const lines = text.split("\n");
  let inExperience = false;
  let inSummary = false;
  const issues = [];
  let currentBullet = [];
  let currentContext = "";

  function flushBullet() {
    if (currentBullet.length > 0) {
      if (currentContext === "experience" && currentBullet.length > 1) {
        issues.push(
          `Experience bullet wraps to ${currentBullet.length} lines in print (strictly single-line required):\n  "${currentBullet.join(" ")}"`,
        );
      }
      if (currentContext === "summary" && currentBullet.length > 2) {
        issues.push(
          `Summary of Qualifications bullet wraps to ${currentBullet.length} lines in print (strictly 2 lines required):\n  "${currentBullet.join(" ")}"`,
        );
      }
      currentBullet = [];
    }
  }

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (/^relevant experience/i.test(trimmed)) {
      flushBullet();
      inExperience = true;
      inSummary = false;
      continue;
    }
    if (/^education|^skills|^certifications/i.test(trimmed)) {
      flushBullet();
      inExperience = false;
      inSummary = false;
      continue;
    }
    if (/^summary of qualifications/i.test(trimmed)) {
      flushBullet();
      inSummary = true;
      inExperience = false;
      continue;
    }

    if (inExperience) {
      if (/jan\.|feb\.|mar\.|apr\.|may|jun\.|jul\.|aug\.|sep\.|oct\.|nov\.|dec\.|present|\d{4}/i.test(trimmed) && trimmed.includes("–")) {
        flushBullet();
        continue;
      }
      // A location line: ends with "<City>, <region code or country>".
      if (/,\s*(?:[A-Z]{2,3}|\p{Lu}\p{L}+(?:\s\p{Lu}\p{L}+)*)$/u.test(trimmed) && !trimmed.startsWith("•") && !trimmed.startsWith("-") && rawLine.search(/\S/) < 8) {
        flushBullet();
        continue;
      }

      if (trimmed.length > 0 && rawLine.search(/\S/) >= 2) {
        if (trimmed.startsWith("•") || trimmed.startsWith("-") || rawLine.search(/\S/) === 3) {
          flushBullet();
          currentContext = "experience";
          currentBullet.push(trimmed.replace(/^[•*\-–—]+\s*/, ""));
        } else if (currentBullet.length > 0) {
          currentBullet.push(trimmed);
        }
      }
    }

    if (inSummary) {
      if (trimmed.length > 0) {
        if (trimmed.startsWith("•") || QUALIFICATION_LABEL.test(trimmed)) {
          flushBullet();
          currentContext = "summary";
          currentBullet.push(trimmed.replace(/^[•*\-–—]+\s*/, ""));
        } else if (currentBullet.length > 0) {
          currentBullet.push(trimmed);
        }
      }
    }
  }
  flushBullet();
  return issues;
}
