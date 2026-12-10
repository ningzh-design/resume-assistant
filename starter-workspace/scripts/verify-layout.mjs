#!/usr/bin/env node

/**
 * CLI Layout Verifier for Resumes and Cover Letters
 * Measures line wrapping, height and page count in Chrome's print layout, the same
 * layout export-pdf prints (scripts/lib/print-layout.mjs). When no Chrome can run
 * (a linked device shell, Node < 22) or `--estimate` is given, it falls back to the
 * @chenglou/pretext Canvas estimate, which is only approximate.
 */

import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createMetricsCanvas } from "./lib/metrics-canvas.mjs";
import { measurePrintLayout } from "./lib/print-layout.mjs";
import { readPageMargin } from "./lib/vertical-balance.mjs";
import { SELF_PRAISE_PATTERNS, describeHeaderLocationRule, describeHeaderLocations, isAllowedHeaderLocation } from "./lib/top-third.mjs";
import * as cheerio from "cheerio";
import { prepare, layout, prepareWithSegments, layoutWithLines } from "@chenglou/pretext";

const WORKSPACE_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BASE_STYLESHEET = path.join(WORKSPACE_ROOT, "base", "styles.css");
const BASE_FONTS_DIR = path.join(WORKSPACE_ROOT, "base", "fonts");

// Rendered lines from Chrome, keyed by element; empty when the estimate is used.
const RENDERED = { lines: new Map(), indexOf: new Map(), $: null };

// 0. Prefer the native canvas module; register bundled static Source Sans 3 faces so
// Canvas estimates match the bundled PDF fonts even when the font is not installed
// system-wide. Fall back to bundled metrics if the native canvas binary cannot load.
let createCanvas = createMetricsCanvas;
export let MEASUREMENT_BACKEND = "bundled-roboto-metrics";
try {
  const canvasModule = await import("canvas");
  createCanvas = canvasModule.createCanvas;
  if (typeof canvasModule.registerFont === "function") {
    const bundledFaces = [
      ["SourceSans3-Regular.ttf", { family: "Source Sans 3", weight: "400", style: "normal" }],
      ["SourceSans3-It.ttf", { family: "Source Sans 3", weight: "400", style: "italic" }],
      ["SourceSans3-Medium.ttf", { family: "Source Sans 3", weight: "500", style: "normal" }],
      ["SourceSans3-Semibold.ttf", { family: "Source Sans 3", weight: "600", style: "normal" }],
      ["SourceSans3-Bold.ttf", { family: "Source Sans 3", weight: "700", style: "normal" }],
    ];
    for (const [fileName, descriptor] of bundledFaces) {
      const fontPath = path.join(BASE_FONTS_DIR, fileName);
      try {
        await stat(fontPath);
        canvasModule.registerFont(fontPath, descriptor);
      } catch {
        // Optional when running against an isolated fixture without base/fonts.
      }
    }
  }
  MEASUREMENT_BACKEND = "canvas";
} catch {
  if (process.env.VERIFY_LAYOUT_QUIET_FALLBACK !== "1") {
    console.error("Note: native canvas module unavailable here; measuring with bundled metrics (estimate, no kerning). The exported PDF remains authoritative.");
  }
}

// 1. Mock OffscreenCanvas globally so @chenglou/pretext can run in Node.js
global.OffscreenCanvas = class OffscreenCanvas {
  constructor(width, height) {
    return createCanvas(width, height);
  }
};

// 2. Global Layout Constants (from styles.css)
const PAGE_HEIGHT_BUDGET = 842; // px

const RESUME_WIDTH = 620;
const RESUME_PADDING_X = 40;
const RESUME_PADDING_Y = 32;
const RESUME_CONTENT_WIDTH = RESUME_WIDTH - 2 * RESUME_PADDING_X; // 540px
const RESUME_CONTENT_HEIGHT_BUDGET = PAGE_HEIGHT_BUDGET - 2 * RESUME_PADDING_Y; // 778px

const COVER_WIDTH = 579;
const COVER_PADDING_X = 54;
const COVER_PADDING_Y = 44;
const COVER_CONTENT_WIDTH = COVER_WIDTH - 2 * COVER_PADDING_X; // 471px
const COVER_CONTENT_HEIGHT_BUDGET = PAGE_HEIGHT_BUDGET - 2 * COVER_PADDING_Y; // 754px

const COVER_CONTACT_WIDTH = 240;
const COVER_HEADER_MIN_HEIGHT = 104;
const COVER_BODY_MARGIN_TOP = 24;
const COVER_NAME_FONT_SIZE = 16;
const COVER_NAME_LINE_HEIGHT = 24;
const COVER_NAME_FONT_WEIGHT = 500;
const COVER_TITLE_FONT_SIZE = 14;
const COVER_TITLE_LINE_HEIGHT = 20;
const COVER_TITLE_FONT_WEIGHT = 500;
const COVER_BODY_FONT_SIZE = 12;
const COVER_BODY_LINE_HEIGHT = 16;
const COVER_BODY_MARGIN = 16;
const COVER_LIST_INDENT = 18;
const COVER_LIST_ITEM_GAP = 8;
const COVER_SIGNOFF_MARGIN = 20;

const DEFAULT_FONT_FAMILY = '"Source Sans 3", Arial, sans-serif';
const MEASURE_CANVAS = createCanvas(1, 1);
const MEASURE_CONTEXT = MEASURE_CANVAS.getContext("2d");

main().catch((error) => {
  console.error(`Layout verification failed: ${error.message}`);
  process.exit(1);
});

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || !args.htmlPath) {
    printHelp();
    process.exit(args.help ? 0 : 1);
  }

  const htmlPath = path.resolve(args.htmlPath);
  await assertFile(htmlPath, "HTML file");

  const html = await readFile(htmlPath, "utf8");
  const $ = cheerio.load(html);
  const cssSources = await loadCssSources($, htmlPath);

  // Check if it's a resume or a cover letter
  const isResume = $(".resume").length > 0;
  const isCoverLetter = $(".cover-letter").length > 0;

  if (!isResume && !isCoverLetter) {
    throw new Error(
      "Could not detect a .resume or .cover-letter container in the HTML file."
    );
  }

  if (isResume && $(".resume-body > section.section").length === 0) {
    throw new Error(
      "No measurable resume sections were found. Default and custom templates must expose .resume-body > section.section hooks, or be validated directly in the exported PDF.",
    );
  }
  if (isCoverLetter && $(".cover-letter-body").length === 0) {
    throw new Error(
      "No measurable .cover-letter-body was found. Keep the layout hook in custom templates or validate the exported PDF directly.",
    );
  }

  const measured = args.estimate ? null : await measureInBrowser(htmlPath, $, isResume, args.pages);

  let result;
  if (measured) {
    result = {
      totalHeight: measured.totalHeight,
      details: [
        { name: "Page Margins (Top+Bottom)", height: measured.marginsHeight },
        ...measured.sections.map((section) => ({ name: section.name, height: section.height })),
      ],
    };
  } else if (isResume) {
    result = verifyResume($, args.verbose, cssSources);
  } else {
    result = verifyCoverLetter($, args.verbose);
  }

  const policyIssues = [
    ...(isResume ? collectResumePolicyIssues($, cssSources, args) : []),
    ...collectOrphanLineIssues($, isResume ? "resume" : "cover-letter", cssSources),
  ];
  const contentQualityWarnings = isResume ? collectContentQualityWarnings($, cssSources) : [];
  const { totalHeight, details } = result;
  const pageHeightBudget = (measured ? measured.pageHeight : PAGE_HEIGHT_BUDGET) * args.pages;
  let overflow = totalHeight - pageHeightBudget;
  // A real print decides the page count; heights only say how much room is left.
  if (measured) overflow = measured.pageCount > args.pages ? Math.max(overflow, 0.1) : Math.min(overflow, 0);

  console.log("\n========================================");
  console.log(`Layout Verification: ${path.basename(htmlPath)}`);
  console.log(`Type: ${isResume ? "Resume" : "Cover Letter"}`);
  console.log(`Template Mode: ${args.templateMode}`);
  console.log(`Page Target: ${args.pages} page(s)`);
  console.log(`Measured: ${measured ? `Chrome print layout (same as the PDF; ${measured.pageCount} printed page(s))` : "Canvas estimate (approximate; the exported PDF decides)"}`);
  console.log(`Total Height: ${totalHeight.toFixed(1)}px (Budget: ${Number(pageHeightBudget.toFixed(1))}px)`);
  console.log("========================================");

  if (args.verbose) {
    console.log("\nHeight Breakdown:");
    details.forEach((d) => {
      console.log(`- ${d.name.padEnd(25)}: ${d.height.toFixed(1)}px`);
    });
  }

  if (policyIssues.length > 0) {
    console.warn("\nLayout Policy Issues:");
    policyIssues.forEach((issue) => {
      console.warn(`- ${issue}`);
    });
  }

  if (contentQualityWarnings.length > 0) {
    console.warn("\nContent Quality Warnings (review before export):");
    contentQualityWarnings.forEach((warning) => {
      console.warn(`- ${warning}`);
    });
  }

  if (overflow > 0 || policyIssues.length > 0) {
    if (overflow <= 0) {
      console.warn(
        `\nHEIGHT CHECK PASSED, BUT POLICY CHECK FAILED: Remaining space: ${Math.abs(overflow).toFixed(1)}px.`,
      );
      process.exit(1);
    }

    console.warn(measured
      ? `\nOVERFLOW WARNING: Chrome prints ${measured.pageCount} page(s); the limit is ${args.pages} (over by about ${overflow.toFixed(1)}px).`
      : `\nOVERFLOW WARNING: Exceeded ${args.pages}-page limit by ${overflow.toFixed(1)}px.`);
    const linesOver = Math.ceil(overflow / 14);
    console.warn(
      `   Approximately ${linesOver} line(s) of text exceed the configured one-page design budget.`
    );
    console.warn(
      `   Action required: Trim/shorten bullet points, compress summary, or reduce wordings.`
    );
    process.exit(1);
  } else if (measured) {
    console.log(`\nLAYOUT CHECK PASSED (Chrome print layout): Remaining space: ${Math.abs(overflow).toFixed(1)}px. Line breaks and page count were measured in the layout export-pdf prints.`);
    process.exit(0);
  } else {
    console.log(`\nPRECHECK PASSED (estimate): Remaining space: ${Math.abs(overflow).toFixed(1)}px. Browser PDF pagination is authoritative; this is not a page-count guarantee.`);
    process.exit(0);
  }
}

// One-page resumes are measured from the base `@page resume` top margin, because
// export-pdf resets a previously balanced margin to it before printing and balancing.
async function measureInBrowser(htmlPath, $, isResume, pages) {
  let topMarginPx = null;
  if (isResume && pages === 1) {
    try {
      topMarginPx = readPageMargin(await readFile(BASE_STYLESHEET, "utf8"))?.top ?? null;
    } catch {
      topMarginPx = null;
    }
  }
  try {
    const measured = await measurePrintLayout(htmlPath, { topMarginPx });
    $("*").each((index, element) => RENDERED.indexOf.set(element, index));
    RENDERED.lines = measured.lines;
    RENDERED.$ = $;
    return measured;
  } catch (error) {
    if (process.env.VERIFY_LAYOUT_QUIET_FALLBACK !== "1") {
      console.error(`Note: Chrome print layout could not be measured (${error.message}); using the Canvas estimate. Check line breaks in the exported PDF.`);
    }
    return null;
  }
}

// Chrome's rendered lines for this element, when they were measured and the element
// is the one Chrome saw (same tag and text); otherwise null.
function renderedLinesFor(element) {
  if (!element || RENDERED.lines.size === 0) return null;
  const entry = RENDERED.lines.get(RENDERED.indexOf.get(element));
  if (!entry || entry.tag !== element.name) return null;
  const text = RENDERED.$(element).text().replace(/\s+/g, " ").trim();
  return entry.text === text ? entry.lines : null;
}

async function loadCssSources($, htmlPath) {
  const cssSources = [];
  const htmlDir = path.dirname(htmlPath);

  $("link[rel~='stylesheet']").each((_, el) => {
    const href = $(el).attr("href") || "";
    if (!href) return;

    if (/^https?:\/\//i.test(href)) {
      cssSources.push({
        label: href,
        path: "",
        inline: false,
        remote: true,
        text: "",
      });
      return;
    }

    const hrefWithoutHash = href.split("#")[0].split("?")[0];
    if (!hrefWithoutHash) return;

    cssSources.push({
      label: href,
      path: path.resolve(htmlDir, hrefWithoutHash),
      inline: false,
      remote: false,
      text: "",
    });
  });

  $("style").each((index, el) => {
    cssSources.push({
      label: `<style> block ${index + 1}`,
      path: "",
      inline: true,
      remote: false,
      text: $(el).html() || "",
    });
  });

  for (const source of cssSources) {
    if (source.inline) continue;
    if (source.remote) {
      throw new Error(`Remote stylesheet cannot be measured safely: ${source.label}`);
    }
    try {
      source.text = await readFile(source.path, "utf8");
    } catch (error) {
      throw new Error(`Stylesheet could not be read: ${source.label} (${error.message})`);
    }
  }

  if (cssSources.length === 0) {
    throw new Error("No stylesheet was found. Layout verification requires a readable local stylesheet or inline CSS.");
  }

  return cssSources;
}

function parseArgs(argv) {
  const args = {
    htmlPath: "",
    verbose: false,
    help: false,
    pages: 1,
    templateMode: "default",
    allowedGaps: ["2px", "3px", "4px", "5px", "6px"],
    estimate: process.env.VERIFY_LAYOUT_BACKEND === "estimate",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg === "--estimate") {
      args.estimate = true;
    } else if (arg === "--verbose" || arg === "-v") {
      args.verbose = true;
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
      args.templateMode = parseTemplateMode(next);
      index += 1;
    } else if (arg.startsWith("--template-mode=")) {
      args.templateMode = parseTemplateMode(arg.slice("--template-mode=".length));
    } else if (arg === "--allowed-gaps") {
      const next = argv[index + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("--allowed-gaps requires a comma-separated list such as 2px,4px.");
      }
      args.allowedGaps = parseAllowedGaps(next);
      index += 1;
    } else if (arg.startsWith("--allowed-gaps=")) {
      args.allowedGaps = parseAllowedGaps(arg.slice("--allowed-gaps=".length));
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
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || String(parsed) !== String(value).trim()) {
    throw new Error(`${optionName} must be a positive integer.`);
  }
  return parsed;
}

function parseTemplateMode(value) {
  if (value === "default" || value === "custom") return value;
  throw new Error("--template-mode must be default or custom.");
}

function parseAllowedGaps(value) {
  const gaps = String(value)
    .split(/[,\s]+/)
    .map(normalizeLength)
    .filter(Boolean);

  if (gaps.length === 0) {
    throw new Error("--allowed-gaps requires at least one CSS length.");
  }

  return gaps;
}

function printHelp() {
  console.log(`Usage:
  node scripts/verify-layout.mjs <target-file.html> [options]

Options:
  --verbose, -v      Print a detailed height breakdown of each section
  --pages <number>   Set the page-count target. Defaults to 1
  --template-mode    default or custom. Defaults to default
  --custom-template  Alias for --template-mode custom
  --allowed-gaps     Comma-separated default-template gap values. Defaults to 2px,3px,4px,5px,6px
  --estimate         Skip Chrome and use the Canvas estimate (also VERIFY_LAYOUT_BACKEND=estimate)
  --help, -h         Show this help message

Examples:
  node scripts/verify-layout.mjs base/index.html -v
  node scripts/verify-layout.mjs applications/2026-01-15-example-co-product-designer/resume.html -v --pages 2 --custom-template
  node scripts/verify-layout.mjs applications/2026-01-15-example-co-product-designer/resume.html -v --allowed-gaps 2px,4px
  node scripts/verify-layout.mjs applications/2026-01-15-example-co-product-designer/resume.html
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

/**
 * Measures the height of text using pretext with the specified parameters
 */
function getTextHeight(text, width, fontSize, lineHeight, weight = "normal", options = {}) {
  const normalizedText = text.replace(/\s+/g, " ").trim();
  if (!normalizedText) return 0;

  const weightPrefix = weight === "normal" || weight === 400 ? "" : `${weight} `;
  const fontSpec = `${weightPrefix}${fontSize}px ${DEFAULT_FONT_FAMILY}`;
  
  try {
    const handle = prepare(normalizedText, fontSpec, { letterSpacing: options.letterSpacing || 0 });
    const result = layout(handle, width - boldPrefixExtra(options.boldPrefix, fontSize), lineHeight);
    return result.height;
  } catch (err) {
    // Fallback calculation in case of canvas issues
    const charsPerLine = Math.floor(width / (fontSize * 0.5));
    const lines = Math.ceil(normalizedText.length / charsPerLine) || 1;
    return lines * lineHeight;
  }
}

function getTextWidth(text, fontSize, weight = "normal") {
  const normalizedText = normalizeText(text);
  if (!normalizedText) return 0;

  const weightPrefix = weight === "normal" || weight === 400 ? "" : `${weight} `;
  MEASURE_CONTEXT.font = `${weightPrefix}${fontSize}px ${DEFAULT_FONT_FAMILY}`;
  return MEASURE_CONTEXT.measureText(normalizedText).width;
}

function getTextLines(text, width, fontSize, lineHeight, weight = "normal", options = {}) {
  const normalizedText = text.replace(/\s+/g, " ").trim();
  if (!normalizedText) return [];

  const weightPrefix = weight === "normal" || weight === 400 ? "" : `${weight} `;
  const fontSpec = `${weightPrefix}${fontSize}px ${DEFAULT_FONT_FAMILY}`;

  try {
    const handle = prepareWithSegments(normalizedText, fontSpec, { letterSpacing: options.letterSpacing || 0 });
    const result = layoutWithLines(handle, width - boldPrefixExtra(options.boldPrefix, fontSize), lineHeight);
    return result.lines.map((line) => normalizeRenderedLine(line.text)).filter(Boolean);
  } catch {
    return [];
  }
}

// A bold label ("Brand systems:") is wider than the regular text the estimate measures;
// it always sits on the first line, so that line has less room.
function boldPrefixExtra(prefix, fontSize) {
  const label = normalizeText(prefix || "");
  if (!label) return 0;
  return Math.max(0, getTextWidth(label, fontSize, 700) - getTextWidth(label, fontSize, "normal"));
}

// Estimate inputs for a body-text element: letter-spacing and a leading bold label.
function bodyTextOptions($, element, letterSpacing) {
  const $first = $(element).children("strong, b").first();
  const leadsWithLabel = $first.length > 0 && normalizeText($(element).text()).startsWith(normalizeText($first.text()));
  return { letterSpacing, boldPrefix: leadsWithLabel ? $first.text() : "" };
}

function collectOrphanLineIssues($, documentType, cssSources = []) {
  if (documentType === "resume") {
    return collectResumeOrphanLineIssues($, cssSources);
  }

  if (documentType === "cover-letter") {
    return collectCoverLetterOrphanLineIssues($);
  }

  return [];
}

function collectResumeOrphanLineIssues($, cssSources = []) {
  const issues = [];
  const compactSplitHeader = $("header.resume-header .identity-block").length > 0;
  const { fontSize: bodyFontSize, lineHeight: bodyLineHeight, letterSpacing: bodyTracking } = getResumeBodyTypography(cssSources);

  const $header = $("header.resume-header");
  if ($header.length > 0) {
    const roleWidth = compactSplitHeader
      ? getCompactHeaderIdentityWidth(cssSources)
      : RESUME_CONTENT_WIDTH;
    collectTextBlockOrphanLineIssues(issues, {
      label: "Header role",
      element: $header.find(".role").get(0),
      text: $header.find(".role").text() || "",
      width: roleWidth,
      fontSize: 16,
      lineHeight: 22,
      weight: 500,
    });
  }

  const $profileParagraphs = $("section.section-profile p, section.summary p, p.summary");
  $profileParagraphs.each((index, el) => {
    collectTextBlockOrphanLineIssues(issues, {
      label: `Profile paragraph ${index + 1}`,
      element: el,
      text: $(el).text() || "",
      width: RESUME_CONTENT_WIDTH - 16,
      fontSize: bodyFontSize,
      lineHeight: bodyLineHeight,
      weight: "normal",
      maxLines: 2,
      ...bodyTextOptions($, el, bodyTracking),
    });
  });

  $(".resume-body > section.section").each((sectionIndex, sectionEl) => {
    const $section = $(sectionEl);
    const sectionName = normalizeText($section.find("> h2").first().text()) || `Section ${sectionIndex + 1}`;
    const isCert = $section.hasClass("section-certification");
    const isExperience = /experience|work/i.test(sectionName) || $section.hasClass("section-experience");
    const isSummary = /summary|qualification/i.test(sectionName);

    $section.find("> .entry").each((entryIndex, entryEl) => {
      const $entry = $(entryEl);
      const entryName =
        normalizeText($entry.find("> .entry-heading h3, > h3").first().text()) ||
        `entry ${entryIndex + 1}`;

      const $heading = $entry.find("> .entry-heading").first();
      if ($heading.length > 0) {
        collectTextBlockOrphanLineIssues(issues, {
          label: `${sectionName} / ${entryName} heading`,
          element: $heading.find("h3").get(0),
          text: lineCheckText($, $heading.find("h3").first()),
          width: RESUME_CONTENT_WIDTH - 96,
          fontSize: 14,
          lineHeight: 19,
          weight: 500,
        });
      }

      const $directTitle = $entry.find("> h3").first();
      if ($directTitle.length > 0) {
        collectTextBlockOrphanLineIssues(issues, {
          label: `${sectionName} / ${entryName} title`,
          element: $directTitle.get(0),
          text: lineCheckText($, $directTitle),
          width: RESUME_CONTENT_WIDTH,
          fontSize: 14,
          lineHeight: 19,
          weight: 500,
        });
      }

      const $metaTitle = $entry.find("> .entry-meta p:first-child").first();
      if ($metaTitle.length > 0) {
        collectTextBlockOrphanLineIssues(issues, {
          label: `${sectionName} / ${entryName} role line`,
          element: $metaTitle.get(0),
          text: $metaTitle.text() || "",
          width: RESUME_CONTENT_WIDTH - 136,
          fontSize: 12,
          lineHeight: 15.6,
          weight: "normal",
        });
      }

      $entry.find("> ul > li").each((bulletIndex, liEl) => {
        let maxLines = 3;
        if (isExperience) {
          maxLines = 1;
        } else if (isSummary) {
          maxLines = 2;
        }

        collectTextBlockOrphanLineIssues(issues, {
          label: `${sectionName} / ${entryName} bullet ${bulletIndex + 1}`,
          element: liEl,
          text: $(liEl).text() || "",
          width: RESUME_CONTENT_WIDTH - 15,
          fontSize: bodyFontSize,
          lineHeight: bodyLineHeight,
          weight: "normal",
          maxLines,
          ...bodyTextOptions($, liEl, bodyTracking),
        });
      });

      $entry.find("> p").each((pIndex, pEl) => {
        collectTextBlockOrphanLineIssues(issues, {
          label: `${sectionName} / ${entryName} paragraph ${pIndex + 1}`,
          element: pEl,
          text: $(pEl).text() || "",
          width: RESUME_CONTENT_WIDTH,
          fontSize: bodyFontSize,
          lineHeight: bodyLineHeight,
          weight: "normal",
          maxLines: 3,
        });
      });
    });

    $section.find("> .skill-group").each((groupIndex, groupEl) => {
      const $group = $(groupEl);
      const groupName = normalizeText($group.find("h3").first().text()) || `skill group ${groupIndex + 1}`;

      collectTextBlockOrphanLineIssues(issues, {
        label: `${sectionName} / ${groupName} heading`,
        element: $group.find("h3").get(0),
        text: $group.find("h3").first().text() || "",
        width: RESUME_CONTENT_WIDTH,
        fontSize: 14,
        lineHeight: 19,
        weight: 500,
      });

      collectTextBlockOrphanLineIssues(issues, {
        label: `${sectionName} / ${groupName} text`,
        element: groupEl,
        text: $group.find("p").text() || "",
        width: RESUME_CONTENT_WIDTH,
        fontSize: bodyFontSize,
        lineHeight: bodyLineHeight,
        weight: "normal",
      });
    });

    if (isCert) {
      $section.find("> p").each((certIndex, certEl) => {
        collectTextBlockOrphanLineIssues(issues, {
          label: `${sectionName} paragraph ${certIndex + 1}`,
          element: certEl,
          text: $(certEl).text() || "",
          width: RESUME_CONTENT_WIDTH,
          fontSize: 14,
          lineHeight: 19,
          weight: 500,
        });
      });
    }
  });

  return issues;
}

function collectCoverLetterOrphanLineIssues($) {
  const issues = [];
  const $body = $(".cover-letter-body");

  $body.find("> h2").each((index, el) => {
    collectTextBlockOrphanLineIssues(issues, {
      label: `Cover letter heading ${index + 1}`,
      element: el,
      text: $(el).text() || "",
      width: COVER_CONTENT_WIDTH,
      fontSize: COVER_TITLE_FONT_SIZE,
      lineHeight: COVER_TITLE_LINE_HEIGHT,
      weight: COVER_TITLE_FONT_WEIGHT,
    });
  });

  $body.find("> p").each((index, el) => {
    collectTextBlockOrphanLineIssues(issues, {
      label: `Cover letter paragraph ${index + 1}`,
      element: el,
      text: $(el).text() || "",
      width: COVER_CONTENT_WIDTH,
      fontSize: COVER_BODY_FONT_SIZE,
      lineHeight: COVER_BODY_LINE_HEIGHT,
      weight: "normal",
    });
  });

  $body.find("> ul > li").each((index, el) => {
    collectTextBlockOrphanLineIssues(issues, {
      label: `Cover letter bullet ${index + 1}`,
      element: el,
      text: $(el).text() || "",
      width: COVER_CONTENT_WIDTH - COVER_LIST_INDENT,
      fontSize: COVER_BODY_FONT_SIZE,
      lineHeight: COVER_BODY_LINE_HEIGHT,
      weight: "normal",
    });
  });

  return issues;
}

function collectTextBlockOrphanLineIssues(issues, block) {
  const lines = renderedLinesFor(block.element)
    ?? getTextLines(block.text, block.width, block.fontSize, block.lineHeight, block.weight, block);

  if (block.maxLines && lines.length > block.maxLines) {
    issues.push(
      `${block.label} renders as ${lines.length} lines; the configured maximum is ${block.maxLines}. Shorten or split the evidence before delivery.`,
    );
  }

  if (lines.length <= 1) return;

  lines.forEach((line, index) => {
    const isTrailing = index === lines.length - 1;
    if (!isOrphanWordLine(line, isTrailing)) return;

    issues.push(
      `Orphan word line in ${block.label}: rendered line ${index + 1}/${lines.length} is "${line}". Revise the preceding wording so no wrapped line contains only one word or a short orphan fragment.`,
    );
  });
}

function getCompactHeaderIdentityWidth(cssSources) {
  const headerGap = getExactSelectorPx(cssSources, ".resume-header", "gap", 24);
  const contactWidth = getExactSelectorPx(cssSources, ".contact-list", "min-width", 170);
  return Math.max(1, RESUME_CONTENT_WIDTH - headerGap - contactWidth);
}

function lineCheckText($, element) {
  const $element = $(element);
  const $links = $element.children("a");

  if ($links.length > 0) {
    return $links
      .map((_, linkEl) => normalizeText($(linkEl).text()))
      .get()
      .filter(Boolean)
      .join(" ");
  }

  return normalizeText($element.text());
}

function isOrphanWordLine(line, isTrailing = false) {
  const normalized = normalizeRenderedLine(line)
    .replace(/^[•*\-–—]+\s*/u, "")
    .trim();

  if (!normalized || /^[\p{P}\p{S}]+$/u.test(normalized)) return false;

  const tokens = extractWordTokens(normalized);
  if (tokens.length === 1) return true;
  if (isTrailing && tokens.length === 2 && normalized.length <= 15) return true;

  return false;
}

function extractWordTokens(value) {
  return (
    value.match(/[\p{L}\p{N}]+(?:[’'/-][\p{L}\p{N}]+)*/gu) || []
  );
}

function normalizeRenderedLine(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function collectResumePolicyIssues($, cssSources, args) {
  const issues = [];

  issues.push(...collectCssPolicyIssues(cssSources, args.templateMode, args.allowedGaps, args.pages));
  if (args.pages === 1 && $("footer, [role='contentinfo'], .resume-footer").toArray().some(element => $(element).text().trim())) {
    issues.push("One-page resumes must not contain footer text or page numbers; remove the footer element.");
  }

  issues.push(...collectContactRowIssues($, cssSources));
  issues.push(...collectResumeContentPolicyIssues($, args));

  return issues;
}

function collectResumeContentPolicyIssues($, args) {
  const issues = [];
  const defaultMode = args.templateMode === "default";

  // 1. Header location item:
  // first item of the contact row, class contact-location, no "Location:" label, a value allowed by workspace.config.json.
  $("header.resume-header .contact-list .contact-label").each((_, el) => {
    if (/^location\s*:?$/i.test(normalizeText($(el).text()))) {
      issues.push('Header location must not use a "Location:" label; write the value alone in <li class="contact-location"> as the first contact item.');
    }
  });
  const $contactItems = $("header.resume-header .contact-list > li");
  const $location = $contactItems.filter(".contact-location");
  if ($location.length > 1) {
    issues.push("Header contact row has more than one .contact-location item; keep one, first in the row.");
  } else if ($location.length === 1) {
    const value = normalizeText($location.text());
    if (!$contactItems.first().hasClass("contact-location")) {
      issues.push("Header location (.contact-location) must be the first item of the contact row, before the phone number.");
    }
    if (!isAllowedHeaderLocation(value)) {
      issues.push(`Header location "${value}" is not allowed. Use ${describeHeaderLocations()}: ${describeHeaderLocationRule()}.`);
    }
  }

  // 1a. Self-praise and stock phrases in the top third (Profile and Q1–Q4) block export.
  const topThirdProse = [
    ...$("section.section-profile p, p.summary").toArray().map((el, idx) => ({ label: `Profile paragraph ${idx + 1}`, text: normalizeText($(el).text()) })),
    ...$(".section-skills ul > li").toArray().map((el, idx) => ({ label: `Summary Q${idx + 1}`, text: normalizeText($(el).text()) })),
  ];
  for (const { label, text } of topThirdProse) {
    for (const pattern of SELF_PRAISE_PATTERNS) {
      if (pattern.regex.test(text)) {
        issues.push(`${label} contains self-praise or a stock phrase ("${pattern.label}"); state the capability and its evidence instead (.private-rules.md, Top-Third Tailoring).`);
      }
    }
  }

  // 2. Summary of Qualifications structure (default mode: exactly 4 items, each with a <strong> label)
  const $skillsSection = $(".resume-body > section.section-skills").first();
  if (defaultMode && $skillsSection.length > 0) {
    const $skillItems = $skillsSection.find("ul > li");
    if ($skillItems.length !== 4) {
      issues.push(`Summary of Qualifications must have exactly 4 items; found ${$skillItems.length}.`);
    }
    $skillItems.each((idx, liEl) => {
      const $strong = $(liEl).children("strong").first();
      if ($strong.length === 0 || !normalizeText($strong.text())) {
        issues.push(`Summary of Qualifications item ${idx + 1} must open with a <strong> capability label.`);
      }
    });
  }

  // 3. No heading-only experience shells (every .section-experience .entry must have >= 1 bullet)
  const $expEntries = $(".resume-body > section.section-experience > .entry");
  $expEntries.each((idx, entryEl) => {
    const $entry = $(entryEl);
    const title = normalizeText($entry.find(".entry-heading h3, h3").first().text()) || `Experience entry ${idx + 1}`;
    const bulletCount = $entry.find("> ul > li").length;
    if (bulletCount === 0) {
      issues.push(`Experience entry "${title}" has no bullets (heading-only shell); add a lead bullet or remove the entry.`);
    }
  });

  return issues;
}

const TRIVIAL_MICRO_DETAIL_PATTERNS = [
  { label: "enlarged/enlarging", regex: /\benlarg(?:ed|ing)\b/i },
  { label: "thumbnail(s)", regex: /\bthumbnails?\b/i },
  { label: "font size", regex: /\bfont[- ]sizes?\b/i },
  { label: "button color/colour", regex: /\bbutton\s+colo(?:u)?rs?\b/i },
  { label: "moved link/button", regex: /\bmoved\b.{0,24}\b(?:links?|buttons?)\b/i },
  { label: "changed color/colour", regex: /\bchanged\b.{0,20}\bcolo(?:u)?rs?\b/i },
  { label: "added a photo gallery", regex: /\badd(?:ed)?\s+a\s+photo\s+gallery\b/i },
  { label: "adjusted spacing/padding/margin", regex: /\badjusted\b.{0,20}\b(?:spacing|padding|margins?)\b/i },
  { label: "fixed typo", regex: /\bfixed\b.{0,15}\btypos?\b/i },
  { label: "resized logo/image/icon", regex: /\bresized\b.{0,20}\b(?:logos?|images?|icons?)\b/i },
  { label: "tweaked", regex: /\btweak(?:ed|ing)\b/i },
  { label: "swapped/replaced icon", regex: /\b(?:swapped|replaced)\b.{0,20}\bicons?\b/i },
];

const QUALIFIER_FIRST_Q_PATTERNS = [
  /^In a (?:course|solo|school|class|student)\b/i,
  /^In the same co-op\b/i,
  /^In a co-op\b/i,
  /^As primary designer of a course\b/i,
];

const CLICHE_FILLER_PATTERNS = [
  { label: "grounded in", regex: /\bgrounded in\b/i },
  { label: "unique blend", regex: /\bunique blend\b/i },
  { label: "seamless(ly)", regex: /\bseamless(?:ly)?\b/i },
  { label: "transformative", regex: /\btransformative\b/i },
  { label: "Skilled in", regex: /\bSkilled in\b/ },
];

function collectContentQualityWarnings($, cssSources = []) {
  const warnings = [];
  const { fontSize: bodyFontSize, lineHeight: bodyLineHeight, letterSpacing: bodyTracking } = getResumeBodyTypography(cssSources);

  // 1. Trivial micro-detail patterns & blank entry locations in experience entries
  $(".section-experience .entry").each((_, entryEl) => {
    const $entry = $(entryEl);
    const entryTitle = normalizeText($entry.find(".entry-heading h3").first().text()) || "Experience entry";
    $entry.find("ul > li").each((idx, liEl) => {
      const text = normalizeText($(liEl).text());
      const hits = TRIVIAL_MICRO_DETAIL_PATTERNS
        .filter((pattern) => pattern.regex.test(text))
        .map((pattern) => pattern.label);
      if (hits.length > 0) {
        warnings.push(`${entryTitle} bullet ${idx + 1} matched trivial-detail pattern (${hits.join(", ")}): "${text}"`);
      }
    });

    const $metaPs = $entry.find("> .entry-meta > p");
    if ($metaPs.length >= 2 && !normalizeText($metaPs.eq(1).text())) {
      warnings.push(`${entryTitle} has a blank location <p></p> in .entry-meta; add the location (city and province or state) for consistency.`);
    }
  });

  // 2. Summary of Qualifications: qualifier-first openings, 1-line underfill, and cliché filler
  $(".section-skills ul > li").each((idx, liEl) => {
    const $li = $(liEl);
    const fullText = normalizeText($li.text());
    const labelText = normalizeText($li.children("strong").first().text());
    const bodyAfterLabel = labelText ? fullText.slice(labelText.length).trim() : fullText;

    if (QUALIFIER_FIRST_Q_PATTERNS.some((pattern) => pattern.test(bodyAfterLabel))) {
      warnings.push(`Summary Q${idx + 1} opens with a qualifier ("${bodyAfterLabel.slice(0, 40)}..."); lead with the capability/action verb and place the qualifier later for the 10-second scan.`);
    }

    const lines = renderedLinesFor(liEl)
      ?? getTextLines(fullText, RESUME_CONTENT_WIDTH - 15, bodyFontSize, bodyLineHeight, "normal", bodyTextOptions($, liEl, bodyTracking));
    if (lines.length === 1) {
      warnings.push(`Summary Q${idx + 1} renders as 1 line; Summary of Qualifications items should fill 2 lines with concrete capability evidence.`);
    }

    for (const pattern of CLICHE_FILLER_PATTERNS) {
      if (pattern.regex.test(fullText)) {
        warnings.push(`Summary Q${idx + 1} contains promotional/AI cliché "${pattern.label}"; replace with concrete evidence.`);
      }
    }
  });

  // 3. Profile cliché filler
  $("section.section-profile p, p.summary").each((idx, pEl) => {
    const text = normalizeText($(pEl).text());
    for (const pattern of CLICHE_FILLER_PATTERNS) {
      if (pattern.regex.test(text)) {
        warnings.push(`Profile paragraph ${idx + 1} contains promotional/AI cliché "${pattern.label}"; replace with concrete evidence.`);
      }
    }
  });

  return warnings;
}

function collectContactRowIssues($, cssSources) {
  const issues = [];
  const $contact = $("header.resume-header .contact-list");
  if ($contact.length === 0) return issues;
  const compactSplitHeader = $("header.resume-header .identity-block").length > 0;
  const contactStyle = getContactRowMeasurementStyle(cssSources);

  const items = $contact
    .find("> li")
    .map((_, el) => ({
      text: normalizeText($(el).text()),
      labelText: normalizeText($(el).find(".contact-label").text()),
    }))
    .get()
    .filter((item) => item.text);

  const totalTextWidth = items.reduce(
    (sum, item) => sum + getContactItemTextWidth(item, contactStyle),
    0,
  );
  const totalGapWidth = Math.max(0, items.length - 1) * contactStyle.itemGap;
  const totalWidth = totalTextWidth + totalGapWidth;

  if (!compactSplitHeader && totalWidth > RESUME_CONTENT_WIDTH) {
    issues.push(
      `Contact row is ${totalWidth.toFixed(1)}px wide but only ${RESUME_CONTENT_WIDTH}px is available. Keep it on one line by shortening visible text, especially LinkedIn, while preserving href targets.`,
    );
  }

  for (const { label, text } of cssSources) {
    for (const rule of findCssRules(text)) {
      if (!selectorHas(rule.selector, "contact-list")) continue;

      const flexWrap = getDeclaration(rule.declarations, "flex-wrap");
      const whiteSpace = getDeclaration(rule.declarations, "white-space");

      if (flexWrap && !/^nowrap\b/i.test(flexWrap)) {
        issues.push(
          `${label}: .contact-list must use flex-wrap: nowrap so contact information stays on one line.`,
        );
      }

      if (whiteSpace && !/^nowrap\b/i.test(whiteSpace)) {
        issues.push(
          `${label}: .contact-list must use white-space: nowrap so contact information stays on one line.`,
        );
      }
    }
  }

  return issues;
}

function getContactItemTextWidth(item, contactStyle) {
  const baseWidth = getTextWidth(item.text, contactStyle.fontSize, "normal");
  if (!item.labelText) return baseWidth;

  const labelNormalWidth = getTextWidth(item.labelText, contactStyle.fontSize, "normal");
  const labelActualWidth = getTextWidth(
    item.labelText,
    contactStyle.fontSize,
    contactStyle.labelWeight,
  );

  return baseWidth + labelActualWidth - labelNormalWidth;
}

function getContactRowMeasurementStyle(cssSources) {
  const style = {
    fontSize: 10,
    itemGap: 14,
    labelWeight: 500,
  };

  for (const { text } of cssSources) {
    for (const rule of findCssRules(text)) {
      if (selectorIsExactContactList(rule.selector)) {
        const fontSize = parsePxLength(getDeclaration(rule.declarations, "font-size"));
        const gap = parsePxLength(getDeclaration(rule.declarations, "gap"));
        if (fontSize !== null) style.fontSize = fontSize;
        if (gap !== null) style.itemGap = gap;
      }

      if (selectorIsContactListSiblingItem(rule.selector)) {
        const marginLeft = parsePxLength(getDeclaration(rule.declarations, "margin-left"));
        if (marginLeft !== null) style.itemGap = marginLeft;
      }

      if (selectorIsExactContactLabel(rule.selector)) {
        const fontWeight = parseFontWeight(getDeclaration(rule.declarations, "font-weight"));
        if (fontWeight !== null) style.labelWeight = fontWeight;
      }
    }
  }

  return style;
}

function getExactSelectorPx(cssSources, selector, property, fallback) {
  let result = fallback;

  for (const { text } of cssSources) {
    for (const rule of findCssRules(text)) {
      const matchesSelector = rule.selector
        .split(",")
        .map((part) => part.trim())
        .some((part) => part === selector);
      if (!matchesSelector) continue;

      const parsed = parsePxLength(getDeclaration(rule.declarations, property));
      if (parsed !== null) result = parsed;
    }
  }

  return result;
}

function getResumeBodyTypography(cssSources) {
  let fontSize = 11.733333;
  let lineHeight = 15.2;
  let letterSpacing = 0;
  let titleSize = 14;
  let titleLineHeight = 19;

  for (const { text } of cssSources) {
    for (const rule of findCssRules(text)) {
      const matchesResume = rule.selector
        .split(",")
        .map((part) => part.trim())
        .some((part) => part === ".resume" || part === ":root");
      if (!matchesResume) continue;

      const size = parsePxLength(getDeclaration(rule.declarations, "--resume-type-body-size"));
      if (size !== null) fontSize = size;
      const lh = parsePxLength(getDeclaration(rule.declarations, "--resume-type-body-line-height"));
      if (lh !== null) lineHeight = lh;
      const tracking = parsePxLength(getDeclaration(rule.declarations, "--resume-type-body-tracking"));
      if (tracking !== null) letterSpacing = tracking;
      const tSize = parsePxLength(getDeclaration(rule.declarations, "--resume-type-title-size"));
      if (tSize !== null) titleSize = tSize;
      const tLh = parsePxLength(getDeclaration(rule.declarations, "--resume-type-title-line-height"));
      if (tLh !== null) titleLineHeight = tLh;
    }
  }

  return { fontSize, lineHeight, letterSpacing, titleSize, titleLineHeight };
}

function collectCssPolicyIssues(cssSources, templateMode = "default", allowedGaps = ["2px", "3px", "4px", "5px", "6px"], pages = 1) {
  const issues = [];
  const defaultTemplateMode = templateMode === "default";

  for (const source of cssSources) {
    const label = source.label || "CSS";
    const css = stripCssComments(source.text || "");

    // Reject active footer declarations even if a later rule overrides them.
    // Remove the source declaration so reused one-page templates stay footer-free.
    if (pages === 1) {
      for (const match of css.matchAll(/@bottom-(?:left-corner|left|center|right-corner|right)\s*\{([^{}]*)\}/gi)) {
        const content = getDeclaration(match[1], "content").replace(/\s*!important\s*$/i, "");
        if (content && !/^(?:none|normal|""|'')$/i.test(content)) {
          issues.push(`${label}: one-page resumes must not contain footer text or page numbers; remove the @bottom-* content declaration.`);
        }
      }
    }

    if (defaultTemplateMode && source.inline && css.trim()) {
      issues.push(
        `${label}: inline <style> blocks are not allowed for target resume layout. Edit the application folder's styles.css copy instead.`,
      );
    }

    if (/@media\s+print[\s\S]*height\s*:\s*842px[\s\S]*overflow\s*:\s*hidden/i.test(css)) {
      issues.push(
        `${label}: do not combine @media print height: 842px with overflow: hidden; it clips bottom padding/content instead of proving the configured page fit.`,
      );
    }

    for (const rule of findCssRules(css)) {
      const selector = rule.selector;
      const declarations = rule.declarations;

      if (selectorIsResume(selector)) {
        const padding = getDeclaration(declarations, "padding");
        const paddingLeft = getDeclaration(declarations, "padding-left");
        const paddingRight = getDeclaration(declarations, "padding-right");
        const height = getDeclaration(declarations, "height");
        const overflow = getDeclaration(declarations, "overflow");

        if (defaultTemplateMode && padding && !resumeSidePaddingIsValid(padding)) {
          issues.push(
            `${label}: .resume side padding must remain 40px; found padding: ${padding}.`,
          );
        }

        if (defaultTemplateMode && paddingLeft && normalizeLength(paddingLeft) !== "40px") {
          issues.push(`${label}: .resume padding-left must remain 40px; found ${paddingLeft}.`);
        }

        if (defaultTemplateMode && paddingRight && normalizeLength(paddingRight) !== "40px") {
          issues.push(`${label}: .resume padding-right must remain 40px; found ${paddingRight}.`);
        }

        if (/^hidden\b/i.test(overflow)) {
          issues.push(
            `${label}: .resume must not use overflow: hidden; it can conceal overflow instead of proving the configured page fit.`,
          );
        }

        if (/^842px$/i.test(normalizeLength(height)) && /^hidden\b/i.test(overflow)) {
          issues.push(
            `${label}: .resume must not use height: 842px with overflow: hidden; use verification and content compression instead of clipping.`,
          );
        }
      }

      if (defaultTemplateMode && selectorUsesVerticalSpacing(selector)) {
        for (const property of ["margin-top", "margin-bottom"]) {
          const value = getDeclaration(declarations, property);
          if (value && !isZeroLength(value)) {
            issues.push(
              `${label}: ${selector.trim()} must not use ${property}: ${value}; use existing flex gap controls only.`,
            );
          }
        }
      }

      if (defaultTemplateMode && /(^|,)\s*(\.section\s+h2|h2)([#.:,\s>+~]|$)/.test(selector)) {
        const textTransform = getDeclaration(declarations, "text-transform");
        if (/^capitalize\b/i.test(textTransform)) {
          issues.push(
            `${label}: ${selector.trim()} must not use text-transform: capitalize (turns "of" into "Of" in English headings); use uppercase or explicit title case in HTML.`,
          );
        }
      }

      if (defaultTemplateMode && selectorUsesOptimizedGap(selector)) {
        const gap = getDeclaration(declarations, "gap");
        if (gap && !gapValueIsAllowed(gap, allowedGaps)) {
          issues.push(
            `${label}: ${selector.trim()} uses gap: ${gap}; target resume optimization gaps must be exactly ${formatAllowedGaps(allowedGaps)}.`,
          );
        }
      }
    }
  }

  return issues;
}

function findCssRules(css) {
  const rules = [];
  const rulePattern = /([^{}]+)\{([^{}]*)\}/g;
  let match;

  while ((match = rulePattern.exec(stripCssComments(css)))) {
    const selector = match[1].trim();
    if (!selector || selector.startsWith("@")) continue;

    rules.push({
      selector,
      declarations: match[2].trim(),
    });
  }

  return rules;
}

function getDeclaration(declarations, property) {
  const pattern = new RegExp(`(?:^|;)\\s*${escapeRegExp(property)}\\s*:\\s*([^;]+)`, "i");
  const match = declarations.match(pattern);
  return match ? match[1].trim() : "";
}

function selectorHas(selector, className) {
  return new RegExp(`(^|[\\s,>+~])\\.${escapeRegExp(className)}([\\s,.#:>+~]|$)`).test(selector);
}

function selectorIsExactContactList(selector) {
  return selector
    .split(",")
    .map((part) => part.trim())
    .some((part) => part === ".contact-list");
}

function selectorIsContactListSiblingItem(selector) {
  return selector
    .split(",")
    .map((part) => part.trim())
    .some((part) => /^\.contact-list\s+li\s*\+\s*li$/.test(part));
}

function selectorIsExactContactLabel(selector) {
  return selector
    .split(",")
    .map((part) => part.trim())
    .some((part) => part === ".contact-label");
}

function selectorIsResume(selector) {
  return /(^|,)\s*\.resume([#.:,\s>+~]|$)/.test(selector);
}

function selectorUsesVerticalSpacing(selector) {
  return /(^|,)\s*(\.section(?:[-\w]*)?|\.entry|\.skill-group|ul)([#.:,\s>+~]|$)/.test(selector);
}

function selectorUsesOptimizedGap(selector) {
  return /(^|,)\s*(\.section(?:[-\w]*)?|\.entry|\.skill-group)([#.:,\s>+~]|$)/.test(selector);
}

function resumeSidePaddingIsValid(value) {
  const parts = value.split(/\s+/).map(normalizeLength).filter(Boolean);
  if (parts.length === 0) return false;

  const right = parts.length === 1 ? parts[0] : parts[1];
  const left = parts.length <= 2 ? right : parts[3] || parts[1];

  return right === "40px" && left === "40px";
}

function gapValueIsAllowed(value, allowedGaps = ["2px", "3px", "4px", "5px", "6px"]) {
  const parts = value.split(/\s+/).map(normalizeLength).filter(Boolean);
  const allowed = new Set(allowedGaps.map(normalizeLength));
  return parts.length > 0 && parts.every((part) => allowed.has(part));
}

function formatAllowedGaps(allowedGaps) {
  return allowedGaps.map(normalizeLength).join(" or ");
}

function isZeroLength(value) {
  const normalized = normalizeLength(value);
  return normalized === "0" || normalized === "0px" || normalized === "0rem" || normalized === "0em";
}

function normalizeLength(value = "") {
  return String(value)
    .trim()
    .replace(/!important$/i, "")
    .trim()
    .toLowerCase();
}

function parsePxLength(value = "") {
  const normalized = normalizeLength(value);
  if (normalized === "0") return 0;
  const match = normalized.match(/^(-?\d+(?:\.\d+)?)px$/);
  return match ? Number.parseFloat(match[1]) : null;
}

function parseFontWeight(value = "") {
  const normalized = normalizeLength(value);
  if (normalized === "normal") return "normal";
  if (normalized === "bold") return 700;

  const parsed = Number.parseInt(normalized, 10);
  return Number.isInteger(parsed) ? parsed : null;
}

function stripCssComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Verify Resume Height (.resume)
 */
function verifyResume($, verbose, cssSources = []) {
  const details = [];
  const {
    fontSize: bodyFontSize,
    lineHeight: bodyLineHeight,
    letterSpacing: bodyTracking,
    titleSize,
    titleLineHeight,
  } = getResumeBodyTypography(cssSources);
  const topGap = getExactSelectorPx(cssSources, ".resume", "gap", 8);
  const bodyGap = getExactSelectorPx(cssSources, ".resume-body", "gap", 8);
  const defaultSectionGap = getExactSelectorPx(cssSources, ".section", "gap", 2);
  const entryGap = getExactSelectorPx(cssSources, ".entry", "gap", 2);
  const skillGroupGap = getExactSelectorPx(cssSources, ".skill-group", "gap", 2);
  const compactSplitHeader = $("header.resume-header .identity-block").length > 0;

  // 1. Padding
  let currentHeight = RESUME_PADDING_Y * 2;
  details.push({ name: "Page Padding (Top+Bottom)", height: RESUME_PADDING_Y * 2 });

  // 2. Resume Gap
  // Elements: header.resume-header, section.summary, div.resume-body (if they exist)
  const topElements = $(".resume > header.resume-header, .resume > section.summary, .resume > div.resume-body");
  const topGaps = Math.max(0, topElements.length - 1) * topGap;
  currentHeight += topGaps;
  if (topGaps > 0) {
    details.push({ name: `Main Flex Gaps (gap: ${topGap}px)`, height: topGaps });
  }

  // 3. Header height
  const $header = $("header.resume-header");
  if ($header.length > 0) {
    let headerHeight = 0;

    if (compactSplitHeader) {
      const headerGap = getExactSelectorPx(cssSources, ".resume-header", "gap", 24);
      const contactWidth = getExactSelectorPx(cssSources, ".contact-list", "min-width", 170);
      const contactGap = getExactSelectorPx(cssSources, ".contact-list", "gap", 2);
      const identityWidth = Math.max(1, RESUME_CONTENT_WIDTH - headerGap - contactWidth);
      const h1Text = $header.find("h1").text() || "";
      const h1FontSize = getExactSelectorPx(cssSources, ".resume-header h1", "font-size", 32);
      const h1LineHeight = getExactSelectorPx(cssSources, ".resume-header h1", "line-height", Math.round(h1FontSize * 1.15));
      const h1Height = getTextHeight(h1Text, identityWidth, h1FontSize, h1LineHeight, 500);
      const $role = $header.find(".role");
      const roleFontSize = getExactSelectorPx(cssSources, ".role", "font-size", 16);
      const roleLineHeight = getExactSelectorPx(cssSources, ".role", "line-height", 20);
      const roleMarginTop = getExactSelectorPx(cssSources, ".role", "margin-top", 0);
      const roleHeight = $role.length > 0
        ? roleMarginTop + getTextHeight($role.text(), identityWidth, roleFontSize, roleLineHeight, 500)
        : 0;
      const identityHeight = h1Height + roleHeight;

      const contactItemCount = $header.find(".contact-list > li").length;
      const contactHeight = contactItemCount > 0
        ? 2 + contactItemCount * 14 + Math.max(0, contactItemCount - 1) * contactGap
        : 0;

      headerHeight = Math.max(identityHeight, contactHeight);
    } else {
      const headerGap = getExactSelectorPx(cssSources, ".resume-header", "gap", 4);
      const headerPaddingBottom = getExactSelectorPx(cssSources, ".resume-header", "padding-bottom", 0);
      const h1FontSize = getExactSelectorPx(cssSources, ".resume-header h1", "font-size", 28);
      const h1LineHeight = getExactSelectorPx(cssSources, ".resume-header h1", "line-height", 38);
      const roleFontSize = getExactSelectorPx(cssSources, ".role", "font-size", 16);
      const roleLineHeight = getExactSelectorPx(cssSources, ".role", "line-height", 22);
      const contactLineHeight = getExactSelectorPx(cssSources, ".contact-list", "line-height", 14);
      const contactMarginTop = getExactSelectorPx(cssSources, ".contact-list", "margin-top", 8);

      // h1 (Name)
      const h1Text = $header.find("h1").text() || "";
      const h1Height = getTextHeight(h1Text, RESUME_CONTENT_WIDTH, h1FontSize, h1LineHeight, 500);
      headerHeight += h1Height;

      // role
      const $role = $header.find(".role");
      if ($role.length > 0) {
        headerHeight += headerGap;
        const roleHeight = getTextHeight($role.text(), RESUME_CONTENT_WIDTH, roleFontSize, roleLineHeight, 400);
        headerHeight += roleHeight;
      }

      // contact-list
      const $contact = $header.find(".contact-list");
      if ($contact.length > 0) {
        headerHeight += headerGap + contactMarginTop;
        headerHeight += contactLineHeight;
      }

      headerHeight += headerPaddingBottom;
    }

    currentHeight += headerHeight;
    details.push({ name: "Header Section", height: headerHeight });
  }

  // 4. Summary height (if outside .resume-body)
  const $summary = $("section.summary");
  if ($summary.length > 0) {
    let summaryHeight = 16; // padding: 8px on all sides (top+bottom = 16px)
    const summaryInnerWidth = RESUME_CONTENT_WIDTH - 16; // padding-left/right: 8px

    $summary.find("p").each((i, el) => {
      const pText = $(el).text() || "";
      const pHeight = getTextHeight(pText, summaryInnerWidth, bodyFontSize, bodyLineHeight, "normal");
      summaryHeight += pHeight;
    });

    currentHeight += summaryHeight;
    details.push({ name: "Summary Section", height: summaryHeight });
  }

  // 5. Resume Body sections
  const $body = $(".resume-body");
  if ($body.length > 0) {
    const $sections = $body.find("> section.section");
    
    // Body Flex Gaps
    const bodyGaps = Math.max(0, $sections.length - 1) * bodyGap;
    currentHeight += bodyGaps;
    if (bodyGaps > 0) {
      details.push({ name: `Body Section Gaps (gap: ${bodyGap}px)`, height: bodyGaps });
    }

    // Process each section
    $sections.each((sIdx, secEl) => {
      const $sec = $(secEl);
      const isEdu = $sec.hasClass("section-education");
      const isSkills = $sec.hasClass("section-skills");
      const isCert = $sec.hasClass("section-certification");
      let secGap = defaultSectionGap;
      if (isEdu) secGap = getExactSelectorPx(cssSources, ".section-education", "gap", secGap);
      if (isSkills) secGap = getExactSelectorPx(cssSources, ".section-skills", "gap", secGap);
      if (isCert) secGap = getExactSelectorPx(cssSources, ".section-certification", "gap", secGap);
      if ($sec.hasClass("section-experience")) secGap = getExactSelectorPx(cssSources, ".section-experience", "gap", secGap);

      let secHeight = 0;

      // Section Title (h2)
      const h2Text = $sec.find("> h2").text() || "";
      if (h2Text) {
        const h2Height = getTextHeight(h2Text, RESUME_CONTENT_WIDTH, 10, 14, 700); // 10px, Chrome normal line-height
        secHeight += h2Height;
      }

      // Children inside section (e.g. .entry, .skill-group, p)
      const $children = $sec.find("> .entry, > .skill-group, > p").filter((i, el) => {
        // filter out children of sub-elements to avoid double counting
        return $(el).parent().is($sec);
      });

      // Gaps between entries
      const childrenGaps = Math.max(0, $children.length - 1) * secGap;
      secHeight += childrenGaps;

      // Process children
      $children.each((cIdx, childEl) => {
        const $child = $(childEl);

        if ($child.hasClass("entry")) {
          // Entry structure
          let entryHeight = 0;
          
          // Gap inside entry, read from the active stylesheet.
          const entryComponents = $child.find("> .entry-heading, > h3, > .entry-meta, > ul, > p");
          const entryGaps = Math.max(0, entryComponents.length - 1) * entryGap;
          entryHeight += entryGaps;

          // heading
          const $heading = $child.find("> .entry-heading");
          if ($heading.length > 0) {
            const h3Text = $heading.find("h3").text() || "";
            // Available width: title occupies most of width, assume location/date takes ~96px max
            const titleWidth = RESUME_CONTENT_WIDTH - 96;
            const certSize = isCert ? bodyFontSize : titleSize;
            const certLh = isCert ? bodyLineHeight : titleLineHeight;
            const h3Height = getTextHeight(h3Text, titleWidth, certSize, certLh, 600);
            entryHeight += h3Height;
          }

          // direct h3 used by compact entries such as Education
          const $directTitle = $child.find("> h3");
          if ($directTitle.length > 0) {
            const h3Text = $directTitle.text() || "";
            const certSize = isCert ? bodyFontSize : titleSize;
            const certLh = isCert ? bodyLineHeight : titleLineHeight;
            const h3Height = getTextHeight(h3Text, RESUME_CONTENT_WIDTH, certSize, certLh, 600);
            entryHeight += h3Height;
          }

          // meta
          const $meta = $child.find("> .entry-meta");
          if ($meta.length > 0) {
            const titleText = $meta.find("p:first-child").text() || "";
            // available width for title is total width minus ~120px for date
            const metaTitleWidth = RESUME_CONTENT_WIDTH - 136;
            const metaTitleHeight = getTextHeight(titleText, metaTitleWidth, bodyFontSize, bodyLineHeight, "normal");
            entryHeight += metaTitleHeight;
          }

          // list (ul > li)
          const $ul = $child.find("> ul");
          if ($ul.length > 0) {
            const listWidth = RESUME_CONTENT_WIDTH - 15; // padding-left: 15px
            // Flex list spacing is additional to each item's line box.
            let listGap = getExactSelectorPx(cssSources, "ul", "gap", 0);
            if (isSkills) listGap = getExactSelectorPx(cssSources, ".section-skills ul", "gap", listGap);
            if ($sec.hasClass("section-experience")) listGap = getExactSelectorPx(cssSources, ".section-experience ul", "gap", listGap);
            const listItems = $ul.find("> li");
            let listHeight = Math.max(0, listItems.length - 1) * listGap;
            $ul.find("> li").each((lIdx, liEl) => {
              const liText = $(liEl).text() || "";
              const liHeight = getTextHeight(liText, listWidth, bodyFontSize, bodyLineHeight, "normal", bodyTextOptions($, liEl, bodyTracking));
              listHeight += liHeight;
            });
            entryHeight += listHeight;
          }

          // direct paragraphs inside entry (e.g. skills section)
          const $entryPs = $child.find("> p");
          if ($entryPs.length > 0) {
            let pHeightTotal = 0;
            $entryPs.each((pIdx, pEl) => {
              const pText = $(pEl).text() || "";
              pHeightTotal += getTextHeight(pText, RESUME_CONTENT_WIDTH, bodyFontSize, bodyLineHeight, "normal");
            });
            entryHeight += pHeightTotal;
          }

          secHeight += entryHeight;

        } else if ($child.hasClass("skill-group")) {
          // Skill Group structure
          let groupHeight = skillGroupGap;
          
          const h3Text = $child.find("h3").text() || "";
          const h3Height = getTextHeight(h3Text, RESUME_CONTENT_WIDTH, 14, 19, 500); // 14px, Chrome normal line-height
          
          const pText = $child.find("p").text() || "";
          const pHeight = getTextHeight(pText, RESUME_CONTENT_WIDTH, bodyFontSize, bodyLineHeight, "normal");

          groupHeight += h3Height + pHeight;
          secHeight += groupHeight;

        } else if (isCert) {
          // Certification paragraph
          const pText = $child.text() || "";
          const pHeight = getTextHeight(pText, RESUME_CONTENT_WIDTH, 14, 19, 500); // 14px, Chrome normal line-height
          secHeight += pHeight;
        } else if ($sec.hasClass("section-profile") || $child.hasClass("summary")) {
          // Profile paragraph with padding: 8px (top+bottom: 16px)
          const pText = $child.text() || "";
          const pHeight = getTextHeight(pText, RESUME_CONTENT_WIDTH - 16, bodyFontSize, bodyLineHeight, "normal") + 16;
          secHeight += pHeight;
        } else {
          // generic fallback paragraph
          const pText = $child.text() || "";
          const pHeight = getTextHeight(pText, RESUME_CONTENT_WIDTH, bodyFontSize, bodyLineHeight, "normal");
          secHeight += pHeight;
        }
      });

      // add section title to children gap
      if (h2Text) {
        secHeight += secGap;
      }

      currentHeight += secHeight;
      const sectionName = h2Text || ($sec.hasClass("section-profile") ? "Profile" : `Section ${sIdx + 1}`);
      details.push({ name: `Section: ${sectionName}`, height: secHeight });
    });
  }

  return { totalHeight: currentHeight, budget: PAGE_HEIGHT_BUDGET, details };
}

/**
 * Verify Cover Letter Height (.cover-letter)
 */
function verifyCoverLetter($, verbose) {
  const details = [];

  // 1. Padding
  let currentHeight = COVER_PADDING_Y * 2;
  details.push({ name: "Page Padding (Top+Bottom)", height: COVER_PADDING_Y * 2 });

  // 2. Header Section
  const $header = $(".cover-letter-header");
  let headerHeight = COVER_HEADER_MIN_HEIGHT;
  
  if ($header.length > 0) {
      const $contact = $header.find(".cover-contact");
    if ($contact.length > 0) {
      const h1Text = $contact.find("h1").text() || "";
      const h1Height = getTextHeight(
        h1Text,
        COVER_CONTACT_WIDTH,
        COVER_NAME_FONT_SIZE,
        COVER_NAME_LINE_HEIGHT,
        COVER_NAME_FONT_WEIGHT,
      );
      
      // Calculate <p> lines height (split by <br />)
      const pHtml = $contact.find("p").html() || "";
      const lines = pHtml.split(/<br\s*\/?>/gi).map(line => line.replace(/<[^>]+>/g, "").trim()).filter(Boolean);
      const pHeight = lines.length * COVER_BODY_LINE_HEIGHT;
      
      const calculatedContactHeight = h1Height + 4 + pHeight; // margin-top: 4px
      headerHeight = Math.max(COVER_HEADER_MIN_HEIGHT, calculatedContactHeight);
    }
  }
  currentHeight += headerHeight;
  details.push({ name: "Header Section (min-height)", height: headerHeight });

  // 3. Margin top to body
  currentHeight += COVER_BODY_MARGIN_TOP;
  details.push({ name: "Header-to-Body Margin", height: COVER_BODY_MARGIN_TOP });

  // 4. Body Content
  const $body = $(".cover-letter-body");
  if ($body.length > 0) {
    let bodyHeight = 0;

    // h2 (Application for position...)
    const $h2 = $body.find("> h2");
    if ($h2.length > 0) {
      const h2Text = $h2.text() || "";
      const h2Height = getTextHeight(
        h2Text,
        COVER_CONTENT_WIDTH,
        COVER_TITLE_FONT_SIZE,
        COVER_TITLE_LINE_HEIGHT,
        COVER_TITLE_FONT_WEIGHT,
      );
      bodyHeight += h2Height;
    }

    // Children: paragraphs <p> and lists <ul>
    const $children = $body.find("> p, > ul, > .cover-signoff");
    
    $children.each((i, el) => {
      const $child = $(el);

      if ($child.hasClass("cover-signoff")) {
        // Signoff block
        let signoffHeight = COVER_SIGNOFF_MARGIN;
        const $signoffPs = $child.find("> p");
        
        $signoffPs.each((idx, pEl) => {
          const pText = $(pEl).text() || "";
          const pHeight = getTextHeight(
            pText,
            COVER_CONTENT_WIDTH,
            COVER_BODY_FONT_SIZE,
            COVER_BODY_LINE_HEIGHT,
            "normal",
          );
          signoffHeight += pHeight;
          if (idx > 0) {
            signoffHeight += 4; // .cover-signoff p + p { margin-top: 4px; }
          }
        });
        
        bodyHeight += signoffHeight;

      } else if (el.name === "p") {
        // Body Paragraph
        const pText = $child.text() || "";
        const pHeight = getTextHeight(
          pText,
          COVER_CONTENT_WIDTH,
          COVER_BODY_FONT_SIZE,
          COVER_BODY_LINE_HEIGHT,
          "normal",
        );
        bodyHeight += pHeight + COVER_BODY_MARGIN;

      } else if (el.name === "ul") {
        // Bullet List
        let listHeight = COVER_BODY_MARGIN;
        const listWidth = COVER_CONTENT_WIDTH - COVER_LIST_INDENT;
        const $lis = $child.find("> li");
        
        $lis.each((idx, liEl) => {
          const liText = $(liEl).text() || "";
          const liHeight = getTextHeight(
            liText,
            listWidth,
            COVER_BODY_FONT_SIZE,
            COVER_BODY_LINE_HEIGHT,
            "normal",
          );
          listHeight += liHeight;
          if (idx > 0) {
            listHeight += COVER_LIST_ITEM_GAP;
          }
        });
        
        bodyHeight += listHeight;
      }
    });

    currentHeight += bodyHeight;
    details.push({ name: "Letter Body Section", height: bodyHeight });
  }

  return { totalHeight: currentHeight, budget: PAGE_HEIGHT_BUDGET, details };
}
