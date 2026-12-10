import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  balanceVerticalWhitespace,
  balancedTopMargin,
  editableStylesheet,
  inkRowBounds,
  isBalanced,
  isCapped,
  targetTopWhitespace,
  TOP_WHITESPACE_CAP_PT,
  parsePgm,
  readPageMargin,
  resetTopMargin,
  withTopMargin,
} from "../scripts/lib/vertical-balance.mjs";

const WORKSPACE_ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BASE_DIR = path.join(WORKSPACE_ROOT, "base");

function pgm(width, rows) {
  const header = Buffer.from(`P5\n# test\n${width} ${rows.length}\n255\n`, "latin1");
  const pixels = Buffer.alloc(width * rows.length, 255);
  rows.forEach((ink, y) => {
    if (ink) pixels[y * width + 1] = 40;
  });
  return Buffer.concat([header, pixels]);
}

test("ink rows are found in a binary PGM", () => {
  const image = parsePgm(pgm(4, [false, false, true, false, true, false, false, false]));
  assert.equal(image.width, 4);
  assert.equal(image.height, 8);
  assert.deepEqual(inkRowBounds(image), { first: 2, last: 4 });
  assert.equal(inkRowBounds(parsePgm(pgm(3, [false, false]))), null);
  assert.throws(() => parsePgm(Buffer.from("P2\n1 1\n255\n0")), /binary PGM/);
});

test("the base stylesheet's page margin is read and only the top moves", async () => {
  const css = await readFile(path.join(BASE_DIR, "styles.css"), "utf8");
  assert.deepEqual(readPageMargin(css), { top: 42.5, right: "0", bottom: "37.5px", left: "0" });
  const next = withTopMargin(css, 58.17);
  assert.match(next, /@page resume \{\s*size: Letter;\s*margin: 58\.17px 0 37\.5px;/);
  assert.match(next, /\n\.resume \{[^}]*padding: 46\.54px 40px 30px;/);
  // The print-only .resume rule and the cover-letter shell are untouched.
  assert.match(next, /  \.resume \{\n    page: resume;[^}]*padding-top: 0;/);
  assert.match(next, /padding: 44px 54px;/);
  assert.equal(next.length - css.length, "58.17px".length - "42.5px".length + "46.54px".length - "34px".length);
});

test("balancing moves the content by half the difference", () => {
  const measurement = { topPt: 33.5, bottomPt: 57 };
  assert.equal(isBalanced(measurement), false);
  // 11.75 pt down = 15.67 CSS px added to the top margin.
  assert.equal(balancedTopMargin(42.5, measurement), 58.17);
  assert.equal(balancedTopMargin(42.5, { topPt: 45, bottomPt: 41 }), 39.83);
  assert.equal(isBalanced({ topPt: 45, bottomPt: 46.5 }), true);
});

test("on a loose page the top stops at the side margin and the slack stays below", () => {
  assert.equal(TOP_WHITESPACE_CAP_PT, 52.88);
  // Full enough page: the midpoint is under the cap, so the rule is still equal sides.
  assert.equal(isCapped({ topPt: 33.5, bottomPt: 57 }), false);
  assert.equal(targetTopWhitespace({ topPt: 33.5, bottomPt: 57 }), 45.25);
  // Loose page: midpoint 62.5 pt is over the cap.
  const loose = { topPt: 35, bottomPt: 90 };
  assert.equal(isCapped(loose), true);
  assert.equal(targetTopWhitespace(loose), 52.88);
  assert.equal(isBalanced(loose), false);
  // 17.88 pt down = 23.84 CSS px, not the 36.67 px that equal sides would need.
  assert.equal(balancedTopMargin(42.5, loose), 66.34);
  assert.equal(isBalanced({ topPt: 53, bottomPt: 72 }), true);
  // Equal sides on a loose page are no longer accepted: the top is 9.6 pt too low.
  assert.equal(isBalanced({ topPt: 62.5, bottomPt: 62.5 }), false);
  assert.equal(balancedTopMargin(79.17, { topPt: 62.5, bottomPt: 62.5 }), 66.34);
});

async function applicationFixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "vertical-balance-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const folder = path.join(root, "applications", "2026-09-26-acme");
  await mkdir(folder, { recursive: true });
  const htmlPath = path.join(folder, "resume.html");
  await writeFile(htmlPath, '<link rel="stylesheet" href="styles.css" /><main class="resume"></main>', "utf8");
  await writeFile(path.join(folder, "styles.css"), await readFile(path.join(BASE_DIR, "styles.css"), "utf8"), "utf8");
  return { root, htmlPath, stylesheetPath: path.join(folder, "styles.css") };
}

test("only an application's own stylesheet is editable, never the lane bases", async (t) => {
  const { htmlPath, stylesheetPath } = await applicationFixture(t);
  assert.equal(await editableStylesheet(htmlPath, BASE_DIR), stylesheetPath);
  assert.equal(await editableStylesheet(path.join(BASE_DIR, "lanes/ai-product/index.html"), BASE_DIR), null);
});

test("an unbalanced page is fixed through the local stylesheet and re-rendered", async (t) => {
  const { stylesheetPath } = await applicationFixture(t);
  const measurements = [{ topPt: 33.5, bottomPt: 57 }, { topPt: 45, bottomPt: 45.5 }];
  let renders = 0;
  const logs = [];
  const result = await balanceVerticalWhitespace({
    pdfPath: "unused.pdf",
    stylesheetPath,
    render: async () => { renders += 1; },
    measure: async () => measurements.shift(),
    log: (message) => logs.push(message),
    warn: (message) => logs.push(message),
  });
  assert.equal(renders, 1);
  assert.deepEqual(result, { status: "adjusted", topPt: 45, bottomPt: 45.5, topMarginPx: 58.17 });
  assert.equal(readPageMargin(await readFile(stylesheetPath, "utf8")).top, 58.17);
  assert.match(logs[0], /42\.5px → 58\.17px/);
});

test("a failed re-render restores the stylesheet", async (t) => {
  const { stylesheetPath } = await applicationFixture(t);
  const before = await readFile(stylesheetPath, "utf8");
  await assert.rejects(
    balanceVerticalWhitespace({
      pdfPath: "unused.pdf",
      stylesheetPath,
      render: async () => { throw new Error("PDF has 2 pages; expected 1."); },
      measure: async () => ({ topPt: 33.5, bottomPt: 57 }),
      log: () => {},
      warn: () => {},
    }),
    /styles\.css was restored\. PDF has 2 pages/,
  );
  assert.equal(await readFile(stylesheetPath, "utf8"), before);
});

test("balanced, unmeasurable and non-application pages are reported without edits", async () => {
  const quiet = { log: () => {}, warn: () => {}, render: async () => assert.fail("must not re-render") };
  assert.equal((await balanceVerticalWhitespace({ ...quiet, pdfPath: "x", stylesheetPath: "y", measure: async () => ({ topPt: 45, bottomPt: 45.5 }) })).status, "passed");
  assert.equal((await balanceVerticalWhitespace({ ...quiet, pdfPath: "x", stylesheetPath: "y", measure: async () => null })).status, "not-measured");
  assert.equal((await balanceVerticalWhitespace({ ...quiet, pdfPath: "x", stylesheetPath: null, measure: async () => ({ topPt: 30, bottomPt: 60 }) })).status, "unbalanced");
});

test("a margin balanced for an earlier draft is reset to the base before the next export", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "balance-reset-"));
  try {
    const baseCss = await readFile(path.join(BASE_DIR, "styles.css"), "utf8");
    const baseTop = readPageMargin(baseCss).top;
    const stylesheet = path.join(directory, "styles.css");
    const stale = withTopMargin(baseCss, 82.17);
    await writeFile(stylesheet, stale);
    const logs = [];
    const restore = await resetTopMargin(stylesheet, path.join(BASE_DIR, "styles.css"), { log: (line) => logs.push(line) });
    const reset = await readFile(stylesheet, "utf8");
    assert.equal(readPageMargin(reset).top, baseTop);
    assert.match(reset, new RegExp(`padding: ${Math.round((baseTop / 1.25) * 100) / 100}px 40px 30px`));
    assert.match(logs[0], /was 82.17px/);
    await restore();
    assert.equal(await readFile(stylesheet, "utf8"), stale);
    await writeFile(stylesheet, baseCss);
    assert.equal(await resetTopMargin(stylesheet, path.join(BASE_DIR, "styles.css"), { log: () => {} }), null);
    assert.equal(await resetTopMargin(null, path.join(BASE_DIR, "styles.css")), null);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
