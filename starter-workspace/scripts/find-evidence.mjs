#!/usr/bin/env node
// Evidence search across every fact module (templates/evidence-analysis.md, Part 2.2).
// Lists each matching line with its file, heading path and line number, and flags
// user-confirmed boundaries, so a requirement is compared against all recorded
// evidence instead of the first match or the lane base only. Read-only.

import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const WORKSPACE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_ROOT = path.join(WORKSPACE, "master/master-data");

// Writing-reference notes are not fact sources (see 00-index.md).
const EXCLUDED_FILE = /-notes\.md$/i;
// Files searched first because they route to the detailed modules.
const LEAD_FILES = ["evidence-map.md", "skills.md"];

const BOUNDARY_PATTERNS = [
  /\bno\b[^.|]{0,80}\b(experience|hands-on|practice|record(ed)?|documented|confirmed|established|evidence)\b/i,
  /\bnot\b[^.|]{0,40}\b(recorded|documented|confirmed|established|verified|yet)\b/i,
  /\bdo not\s+(claim|list|imply|infer|present|describe|attach|assign|use|treat)\b/i,
  /\b(boundary|exclusion|unconfirmed|unspecified)\b/i,
];

const SNIPPET_WIDTH = 180;
const DEFAULT_MAX_PER_FILE = 8;

export async function listFactFiles(root) {
  const files = [];
  async function walk(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(fullPath);
      else if (entry.isFile() && entry.name.endsWith(".md") && !EXCLUDED_FILE.test(entry.name)) files.push(fullPath);
    }
  }
  await walk(root);
  return files.sort();
}

export function isBoundaryLine(line) {
  return BOUNDARY_PATTERNS.some((pattern) => pattern.test(line));
}

export function snippet(line, index, width = SNIPPET_WIDTH) {
  const text = line.trim();
  const offset = line.length - line.trimStart().length;
  const position = Math.max(0, index - offset);
  if (text.length <= width) return text;
  const start = Math.max(0, Math.min(position - Math.floor(width / 3), text.length - width));
  const end = start + width;
  return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`;
}

export function searchText(text, terms) {
  const needles = terms.map((term) => term.toLowerCase());
  const headings = [];
  const hits = [];
  text.split(/\r?\n/).forEach((line, lineIndex) => {
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      const level = heading[1].length;
      headings.length = level - 1;
      headings[level - 1] = heading[2];
    }
    const lower = line.toLowerCase();
    const matched = [];
    let firstIndex = -1;
    needles.forEach((needle, termIndex) => {
      const index = lower.indexOf(needle);
      if (index === -1) return;
      matched.push(terms[termIndex]);
      if (firstIndex === -1 || index < firstIndex) firstIndex = index;
    });
    if (matched.length === 0) return;
    hits.push({
      line: lineIndex + 1,
      heading: headings.filter(Boolean).slice(-2).join(" > "),
      terms: matched,
      boundary: isBoundaryLine(line),
      text: snippet(line, firstIndex),
    });
  });
  return hits;
}

export async function searchEvidence({ root = DEFAULT_ROOT, terms }) {
  const cleanTerms = [...new Set(terms.map((term) => term.trim()).filter(Boolean))];
  if (cleanTerms.length === 0) throw new Error("Give at least one search term.");
  const files = await listFactFiles(root);
  const results = [];
  const termsWithHits = new Set();
  for (const file of files) {
    const hits = searchText(await readFile(file, "utf8"), cleanTerms);
    if (hits.length === 0) continue;
    hits.forEach((hit) => hit.terms.forEach((term) => termsWithHits.add(term)));
    results.push({ file: path.relative(root, file).split(path.sep).join("/"), hits });
  }
  results.sort((a, b) => {
    const leadA = LEAD_FILES.indexOf(a.file);
    const leadB = LEAD_FILES.indexOf(b.file);
    if (leadA !== leadB) return (leadA === -1 ? LEAD_FILES.length : leadA) - (leadB === -1 ? LEAD_FILES.length : leadB);
    return b.hits.length - a.hits.length || a.file.localeCompare(b.file);
  });
  return {
    root,
    terms: cleanTerms,
    filesSearched: files.length,
    results,
    termsWithoutHits: cleanTerms.filter((term) => !termsWithHits.has(term)),
  };
}

export function formatReport(report, { maxPerFile = DEFAULT_MAX_PER_FILE } = {}) {
  const lines = [];
  const hitCount = report.results.reduce((sum, result) => sum + result.hits.length, 0);
  lines.push(`Evidence search: ${report.terms.map((term) => `"${term}"`).join(", ")}`);
  lines.push(`${hitCount} line(s) in ${report.results.length} of ${report.filesSearched} fact file(s). [boundary] = a recorded limit or user-confirmed gap.`);
  for (const result of report.results) {
    lines.push("", `${result.file} (${result.hits.length})`);
    let lastHeading = null;
    for (const hit of result.hits.slice(0, maxPerFile)) {
      if (hit.heading !== lastHeading) {
        lines.push(`  § ${hit.heading || "(top)"}`);
        lastHeading = hit.heading;
      }
      const flags = `${hit.boundary ? "[boundary] " : ""}[${hit.terms.join(", ")}]`;
      lines.push(`    L${hit.line} ${flags} ${hit.text}`);
    }
    if (result.hits.length > maxPerFile) {
      lines.push(`    … ${result.hits.length - maxPerFile} more; rerun with --all or a narrower term`);
    }
  }
  if (report.termsWithoutHits.length > 0) {
    lines.push(
      "",
      `No record for: ${report.termsWithoutHits.map((term) => `"${term}"`).join(", ")}. The fact base is silent on these; that is not proof of a gap. Try synonyms, or ask the user if it could change the verdict.`,
    );
  }
  return lines.join("\n");
}

function parseArgs(argv) {
  const args = { terms: [], root: "", json: false, all: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--json") args.json = true;
    else if (arg === "--all") args.all = true;
    else if (arg === "--root") args.root = argv[++index] || "";
    else if (arg.startsWith("--root=")) args.root = arg.slice(7);
    else if (arg.startsWith("--")) throw new Error(`Unknown option: ${arg}`);
    else args.terms.push(arg);
  }
  return args;
}

function printHelp() {
  console.log(`Usage:
  npm run find-evidence -- "<term>" ["<synonym>" ...] [--all] [--json] [--root <dir>]

Case-insensitive search of every fact module in master/master-data/ (writing
notes excluded). Each term is matched as plain text; give several terms for
synonyms, the underlying action and the tool or skill category, e.g.
  npm run find-evidence -- "adobe xd" "figma" "prototyp"

Output: file, heading path, line number and matched terms per hit. Lines that
record a limit or a user-confirmed gap are marked [boundary]. Terms with no hit
are listed at the end. --all shows every hit per file (default: first ${DEFAULT_MAX_PER_FILE}).`);
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
    return;
  }
  if (args.help || args.terms.length === 0) {
    printHelp();
    process.exitCode = args.help ? 0 : 2;
    return;
  }
  const root = args.root ? path.resolve(args.root) : DEFAULT_ROOT;
  try {
    if (!(await stat(root)).isDirectory()) throw new Error(`${root} is not a directory.`);
    const report = await searchEvidence({ root, terms: args.terms });
    if (args.json) console.log(JSON.stringify(report, null, 2));
    else console.log(formatReport(report, { maxPerFile: args.all ? Infinity : DEFAULT_MAX_PER_FILE }));
  } catch (error) {
    console.error(`Evidence search failed: ${error.message}`);
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
