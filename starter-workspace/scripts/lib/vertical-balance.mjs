// Top and bottom whitespace for one-page tailored resumes (.private-rules.md, Entry And
// Header Layout). The whitespace is equal above and below
// until the top would grow past the side margin; from there the top stays at the side
// margin and the rest of the slack stays at the bottom, so a
// page with little content does not push the name down. The first PDF page is rasterised
// with pdftoppm; the first and last rows that contain ink give the visible whitespace.
// Only the application-local `@page resume` top margin moves (the screen preview's
// `.resume` padding-top follows it), so content, fonts, side padding and the bottom
// margin never change.

import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const BALANCE_TOLERANCE_PT = 1.5;
// The printed side margin: the 620px resume is zoomed 1.25 to 775px and centred on the
// 816px Letter page (20.5px each side), plus its 40px side padding at 1.25 (50px).
// 70.5 CSS px = 52.88 pt (0.73 in). The top whitespace never exceeds it.
export const TOP_WHITESPACE_CAP_PT = 52.88;
const RASTER_DPI = 144;
// 0 = black, 255 = white. Light divider rules and link underlines still count as ink.
const INK_THRESHOLD = 245;
const CSS_PX_PER_PT = 96 / 72;
// The print stylesheet zooms .resume by 1.25; its screen padding-top mirrors the page margin.
const PRINT_ZOOM = 1.25;
const PAGE_RULE = /@page\s+resume\s*\{([^}]*)\}/;
const SCREEN_RESUME_PADDING = /(^|\n)(\.resume\s*\{[^}]*?\bpadding\s*:\s*)([^;}]+)/;

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function formatPx(value) {
  return `${round(value)}px`;
}

function pxValue(token) {
  const match = /^(-?\d+(?:\.\d+)?)(px)?$/.exec(token || "");
  if (!match || (!match[2] && Number(match[1]) !== 0)) return null;
  return Number(match[1]);
}

export function parsePgm(buffer) {
  let offset = 0;
  const tokens = [];
  const isSpace = (byte) => byte === 0x20 || byte === 0x09 || byte === 0x0a || byte === 0x0d;
  while (tokens.length < 4) {
    while (offset < buffer.length && isSpace(buffer[offset])) offset += 1;
    if (buffer[offset] === 0x23) {
      while (offset < buffer.length && buffer[offset] !== 0x0a) offset += 1;
      continue;
    }
    const start = offset;
    while (offset < buffer.length && !isSpace(buffer[offset])) offset += 1;
    if (start === offset) throw new Error("Truncated PGM header.");
    tokens.push(buffer.toString("latin1", start, offset));
  }
  if (tokens[0] !== "P5") throw new Error(`Expected a binary PGM (P5); found ${tokens[0]}.`);
  const [width, height, maxValue] = tokens.slice(1).map(Number);
  if (!(width > 0 && height > 0) || !(maxValue > 0 && maxValue <= 255)) {
    throw new Error("Unsupported PGM size or bit depth.");
  }
  offset += 1;
  if (buffer.length < offset + width * height) throw new Error("PGM pixel data is truncated.");
  return { width, height, pixels: buffer.subarray(offset, offset + width * height) };
}

export function inkRowBounds({ width, height, pixels }, threshold = INK_THRESHOLD) {
  let first = -1;
  let last = -1;
  for (let y = 0; y < height; y += 1) {
    const row = pixels.subarray(y * width, (y + 1) * width);
    if (row.some((value) => value < threshold)) {
      if (first === -1) first = y;
      last = y;
    }
  }
  return first === -1 ? null : { first, last };
}

export async function measureVerticalWhitespace(pdfPath, { dpi = RASTER_DPI, spawnSyncImpl = spawnSync } = {}) {
  if (spawnSyncImpl("pdftoppm", ["-v"]).error) return null;
  const directory = await mkdtemp(path.join(os.tmpdir(), "resume-balance-"));
  try {
    const root = path.join(directory, "page");
    const result = spawnSyncImpl("pdftoppm", [
      "-f", "1", "-l", "1", "-r", String(dpi), "-gray", "-singlefile", pdfPath, root,
    ]);
    if (result.status !== 0) return null;
    const image = parsePgm(await readFile(`${root}.pgm`));
    const bounds = inkRowBounds(image);
    if (!bounds) return null;
    const ptPerPixel = 72 / dpi;
    return {
      topPt: round(bounds.first * ptPerPixel),
      bottomPt: round((image.height - 1 - bounds.last) * ptPerPixel),
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

// Where the first ink should sit: the midpoint (equal top and bottom) or the cap,
// whichever is smaller.
export function targetTopWhitespace(measurement, cap = TOP_WHITESPACE_CAP_PT) {
  return Math.min((measurement.topPt + measurement.bottomPt) / 2, cap);
}

export function isCapped(measurement, cap = TOP_WHITESPACE_CAP_PT) {
  return (measurement.topPt + measurement.bottomPt) / 2 > cap;
}

// Below the cap this is the old test, |bottom - top| <= tolerance, because the top is
// then within half the tolerance of the midpoint.
export function isBalanced(measurement, tolerance = BALANCE_TOLERANCE_PT, cap = TOP_WHITESPACE_CAP_PT) {
  return Math.abs(measurement.topPt - targetTopWhitespace(measurement, cap)) <= tolerance / 2;
}

// Moving the content by the distance to the target: half the difference when the page
// is balanced equally, less when the top stops at the cap.
export function balancedTopMargin(currentTopPx, measurement, cap = TOP_WHITESPACE_CAP_PT) {
  return round(currentTopPx + (targetTopWhitespace(measurement, cap) - measurement.topPt) * CSS_PX_PER_PT);
}

export function readPageMargin(css) {
  const rule = PAGE_RULE.exec(css);
  if (!rule) return null;
  const declaration = /(?:^|[;{\s])margin\s*:\s*([^;]+)/.exec(rule[1]);
  if (!declaration) return null;
  const [top, right = top, bottom = top, left = right] = declaration[1].trim().split(/\s+/);
  const topPx = pxValue(top);
  return topPx === null ? null : { top: topPx, right, bottom, left };
}

export function withTopMargin(css, topPx) {
  const margin = readPageMargin(css);
  if (!margin) throw new Error("styles.css has no `@page resume { margin: … }` rule to balance.");
  const value = [formatPx(topPx), margin.right, margin.bottom, ...(margin.left !== margin.right ? [margin.left] : [])].join(" ");
  const next = css.replace(PAGE_RULE, (block) => block.replace(/((?:^|[;{\s])margin\s*:\s*)[^;]+/, `$1${value}`));
  return next.replace(SCREEN_RESUME_PADDING, (whole, lead, prefix, padding) => {
    const parts = padding.trim().split(/\s+/);
    const [, right = parts[0], bottom = parts[0], left] = parts;
    return `${lead}${prefix}${[formatPx(topPx / PRINT_ZOOM), right, bottom, ...(left ? [left] : [])].join(" ")}`;
  });
}

// Only an application's own copy of styles.css is adjusted; lane bases under base/ are shared.
export async function editableStylesheet(htmlPath, baseDirectory) {
  const htmlDirectory = path.dirname(path.resolve(htmlPath));
  const relative = path.relative(path.resolve(baseDirectory), htmlDirectory);
  if (relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))) return null;
  const html = await readFile(htmlPath, "utf8");
  if (!/<link\b[^>]*\bhref=["']\.?\/?styles\.css["'][^>]*>/i.test(html)) return null;
  const stylesheetPath = path.join(htmlDirectory, "styles.css");
  try {
    return readPageMargin(await readFile(stylesheetPath, "utf8")) ? stylesheetPath : null;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

// A margin balanced for an earlier draft is stale after edits: kept, it can push a
// revised page onto a second page before balancing runs. Every export therefore starts
// from the base margin (verify-layout measures from it too). Returns a restore function,
// or null when nothing changed.
export async function resetTopMargin(stylesheetPath, baseStylesheetPath, { log = console.log } = {}) {
  if (!stylesheetPath) return null;
  const original = await readFile(stylesheetPath, "utf8");
  const current = readPageMargin(original);
  const base = readPageMargin(await readFile(baseStylesheetPath, "utf8"));
  if (!current || !base || current.top === base.top) return null;
  await writeFile(stylesheetPath, withTopMargin(original, base.top), "utf8");
  log(`Vertical balance: starting from the base @page resume top margin ${base.top}px (was ${current.top}px from an earlier export).`);
  return () => writeFile(stylesheetPath, original, "utf8");
}

export async function balanceVerticalWhitespace({
  pdfPath,
  stylesheetPath,
  render,
  measure = (file) => measureVerticalWhitespace(file),
  log = console.log,
  warn = console.warn,
  maxAttempts = 3,
}) {
  let measurement = await measure(pdfPath);
  if (!measurement) {
    warn("Vertical balance not measured (pdftoppm unavailable or blank page). Check the rendered page: top and bottom whitespace must be equal, or the top equal to the side margin when the page has spare room.");
    return { status: "not-measured" };
  }
  const describe = (m) => `top ${m.topPt} pt, bottom ${m.bottomPt} pt${
    isCapped(m) ? ` (top held at the ${TOP_WHITESPACE_CAP_PT} pt side margin; the rest stays at the bottom)` : ""
  }`;
  if (isBalanced(measurement)) {
    log(`Vertical balance passed: ${describe(measurement)}.`);
    return { status: "passed", ...measurement };
  }
  if (!stylesheetPath) {
    warn(`Vertical balance: ${describe(measurement)}. Not adjusted: only an application's local styles.css with an @page resume margin is balanced automatically.`);
    return { status: "unbalanced", ...measurement };
  }

  const original = await readFile(stylesheetPath, "utf8");
  const initialTop = readPageMargin(original).top;
  let css = original;
  try {
    for (let attempt = 1; attempt <= maxAttempts && !isBalanced(measurement); attempt += 1) {
      const nextTop = balancedTopMargin(readPageMargin(css).top, measurement);
      if (nextTop < 0) throw new Error(`Balancing would need a negative top margin (${nextTop}px).`);
      css = withTopMargin(css, nextTop);
      await writeFile(stylesheetPath, css, "utf8");
      await render();
      measurement = await measure(pdfPath);
      if (!measurement) throw new Error("Vertical balance could not be re-measured after moving the top margin.");
    }
    if (!isBalanced(measurement)) {
      throw new Error(`Top whitespace is still off its target after ${maxAttempts} adjustments (${describe(measurement)}).`);
    }
  } catch (error) {
    await writeFile(stylesheetPath, original, "utf8");
    throw new Error(`Vertical balance failed; styles.css was restored. ${error.message}`);
  }
  const topMarginPx = readPageMargin(css).top;
  log(`Vertical balance: moved the @page resume top margin ${initialTop}px → ${topMarginPx}px in styles.css; ${describe(measurement)}.`);
  return { status: "adjusted", ...measurement, topMarginPx };
}
