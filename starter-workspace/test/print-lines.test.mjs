import assert from "node:assert/strict";
import test from "node:test";

import { countPrintLineIssues, expectedPrintLines } from "../scripts/export-resume-pdf.mjs";

const HTML = `<main class="resume">
  <p class="summary">Builds training content for complex software.</p>
  <section class="section section-skills"><div class="entry"><ul>
    <li><strong>Web, CMS and accessibility:</strong> Built a responsive WordPress site prototype and checked contrast against WCAG.</li>
    <li><strong>User research to flows:</strong> Turned interviews into flows, then refined them through usability testing.</li>
  </ul></div></section>
  <section class="section section-experience"><h2>Product Experience</h2><div class="entry"><ul>
    <li>Designed and launched a booking app for neighbourhood clinics.</li>
    <li>Helped front-desk staff cut rescheduling from 6 hours to about 2 hours.</li>
  </ul></div></section>
</main>`;

test("expected items come from the HTML, whatever the section headings are called", () => {
  const items = expectedPrintLines(HTML);
  assert.deepEqual(items.map((item) => [item.kind, item.maxLines]), [
    ["Profile", 2],
    ["Summary of Qualifications bullet", 2],
    ["Summary of Qualifications bullet", 2],
    ["Experience bullet", 1],
    ["Experience bullet", 1],
  ]);
});

test("printed lines are counted per item, including labels with commas and hyphenated breaks", () => {
  const pdfText = `Builds training content for complex software.
Summary Of Qualifications
  Web, CMS and accessibility: Built a responsive WordPress site prototype and
  checked contrast against WCAG.
  User research to flows: Turned interviews into flows, then refined them through usability
  testing.
Product Experience
  Designed and launched a booking app for neighbourhood
  clinics.
  Helped front-desk staff cut rescheduling from 6 hours to about 2 hours.`;
  assert.deepEqual(countPrintLineIssues(pdfText, expectedPrintLines(HTML)), [
    'Experience bullet wraps to 2 lines in print (strictly single-line required):\n  "Designed and launched a booking app for neighbourhood clinics."',
  ]);

  const threeLines = pdfText.replace(
    "  User research to flows: Turned interviews into flows, then refined them through usability\n  testing.",
    "  User research to flows: Turned interviews into flows,\n  then refined them through usability\n  testing.",
  );
  assert.ok(countPrintLineIssues(threeLines, expectedPrintLines(HTML)).some((issue) => issue.includes("wraps to 3 lines")));
});

test("items whose printed text does not match are skipped, not miscounted", () => {
  const other = "Designed and launched a booking app with something else\n  entirely.";
  assert.deepEqual(countPrintLineIssues(other, expectedPrintLines(HTML)), []);
});
