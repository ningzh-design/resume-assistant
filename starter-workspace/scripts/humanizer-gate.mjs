#!/usr/bin/env node
// Records or checks the mandatory Humanizer pass for a cover letter.
//
//   npm run humanizer-gate -- stamp "applications/<folder>/cover-letter.md" [--note "<what changed>"]
//   npm run humanizer-gate -- check "applications/<folder>/cover-letter.md"
//
// Run `stamp` only after the humanizer skill has been invoked on the current letter body and its
// result saved. `cover-letter` (render) and `export-pdf` refuse a letter whose text has no
// matching stamp.
import path from "node:path";
import { inspectHumanizerGate, stampHumanizerGate } from "./lib/humanizer-gate.mjs";

const [command, file, ...rest] = process.argv.slice(2);

function usage(code) {
  console.log('Usage: npm run humanizer-gate -- <stamp|check> "applications/<folder>/cover-letter.md" [--note "<text>"]');
  process.exit(code);
}

if (!command || command === "--help" || command === "-h") usage(command ? 0 : 1);
if (!["stamp", "check"].includes(command) || !file) usage(1);

const markdownPath = path.resolve(file);
const noteIndex = rest.indexOf("--note");
const note = noteIndex >= 0 ? String(rest[noteIndex + 1] || "") : "";

try {
  if (command === "stamp") {
    const record = await stampHumanizerGate(markdownPath, { note });
    console.log(`Humanizer pass recorded for ${path.relative(process.cwd(), markdownPath)} (${record.sha256.slice(0, 12)}, ${record.ranAt}).`);
    console.log("Any later edit to the letter makes this record stale; rerun the humanizer skill and stamp again.");
  } else {
    const result = await inspectHumanizerGate(markdownPath);
    console.log(`Humanizer gate: ${result.ok ? "PASS" : "FAIL"} — ${result.reason}.`);
    process.exit(result.ok ? 0 : 1);
  }
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
