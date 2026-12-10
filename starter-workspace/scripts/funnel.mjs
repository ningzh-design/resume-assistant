#!/usr/bin/env node
// Application funnel: which lanes, channels, tiers and posting ages turn into
// screens, assessments and interviews. Read-only: it never edits the log or
// any application folder.

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const POSITIVE_STATUSES = new Set(["recruiter screen", "screen", "assessment", "interview", "offer"]);
const ADVANCE_PATTERN =
  /(screening call|phone (?:screen|interview)|video interview|interview (?:invitation|invite|was invited|scheduled|completed)|(?:minute|introductory|intro|screening) call invitation|paid exercise|invited to (?:an? )?(?:interview|call|screen|assessment)|assessment invitation|asynchronous screening|shortlist(?:ed)?\b|automated ai interview)/i;
const NEGATION_PATTERN =
  /(not an interview or assessment invitation|not an interview invitation|no interview invitation|was not an interview|not an invitation|generic interview-process wording|not shortlisted|was not selected for (?:an? )?interview)/i;

export function parseApplicationLog(markdown) {
  const lines = markdown.split(/\r?\n/);
  let header = null;
  const rows = [];
  for (const line of lines) {
    if (/^\|\s*ID\s*\|\s*Application Date\s*\|/.test(line)) {
      header = splitRow(line);
      continue;
    }
    if (!header) continue;
    if (!line.startsWith("|")) {
      if (rows.length) header = null;
      continue;
    }
    if (/^\|\s*-{3}/.test(line)) continue;
    let cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split(" | ").map((cell) => cell.trim());
    if (cells.length !== header.length) cells = splitRow(line);
    if (cells.length < header.length) continue;
    const row = Object.fromEntries(header.map((key, index) => [key, cells[index] ?? ""]));
    if (!/^\d+$/.test(row.ID)) continue;
    rows.push(row);
  }
  return rows;
}

function splitRow(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

export function inferLane(role = "", summary = "") {
  const text = `${role}`.toLowerCase();
  if (/patent|intellectual property|\bip\b|competitive intelligence/.test(text)) return "ip-analysis";
  if (/learning|instructional|training|e-?learning|curriculum|documentation|technical writer|knowledge|ux writer|content design|content author/.test(text)) {
    return "learning-content";
  }
  if (/\bai\b|product design|product manager|product owner|product analyst|\bux\b|\bui\b|user experience|design engineer|researcher|workflow|enablement|implementation/.test(text)) {
    return "ai-product";
  }
  if (/graphic|designer|marketing|proposal|presentation|social|communications|media|brand|creative|creator|producer|visual|multimedia|content|digital/.test(text)) {
    return "design-comms";
  }
  return "other";
}

export function normalizeChannel(method = "", planned = "") {
  if (planned) return planned;
  const text = method.toLowerCase();
  if (/referr/.test(text)) return "referral";
  if (/easy apply/.test(text)) return "linkedin-easy-apply";
  if (/indeed/.test(text)) return "indeed-apply";
  if (/e-?mail|recruiter contact/.test(text)) return "email";
  if (/not extracted|unknown/.test(text)) return "unknown";
  return "company-ats";
}

export function classifyOutcome(row) {
  const status = (row["Application Status"] || "").trim().toLowerCase();
  const notes = `${row["Follow-up Notes"] || ""} ${row["Recruiter Feedback"] || ""}`;
  const advanced = POSITIVE_STATUSES.has(status) || (ADVANCE_PATTERN.test(notes) && !NEGATION_PATTERN.test(notes));
  const rejected = status === "rejected" || /^rejected|not selected/i.test(row.Result || "");
  return { advanced, rejected, current: status || "unknown" };
}

export function ageBucket(days) {
  if (days === null || days === undefined || Number.isNaN(days)) return "unknown";
  if (days <= 3) return "0–3 days";
  if (days <= 10) return "4–10 days";
  return "11+ days";
}

export async function buildRecords({ root = ROOT, logPath = path.join(root, "application-log.md") } = {}) {
  const rows = parseApplicationLog(await readFile(logPath, "utf8"));
  const records = [];
  for (const row of rows) {
    const folderMatch = /applications\/([^/\s]+)\//.exec(row["Resume PDF"] || "");
    let state = null;
    if (folderMatch) {
      try {
        state = JSON.parse(await readFile(path.join(root, "applications", folderMatch[1], "workflow-state.json"), "utf8"));
      } catch {
        state = null;
      }
    }
    const outcome = classifyOutcome(row);
    const lane = state?.triage?.lane || state?.template?.lane || inferLane(row.Role, row["Job Content Summary"]);
    records.push({
      id: Number(row.ID),
      date: row["Application Date"],
      month: /^\d{4}-\d{2}/.test(row["Application Date"]) ? row["Application Date"].slice(0, 7) : "unknown",
      company: row.Company,
      role: row.Role,
      lane,
      laneSource: state?.triage?.lane ? "triage" : "inferred",
      tier: state?.triage?.tier || (state?.analysisScoring?.priorityBand ? `legacy ${state.analysisScoring.priorityBand}` : "untriaged"),
      channel: normalizeChannel(row["Application Method"], state?.tracking?.plannedChannel),
      postingAge: ageBucket(state?.tracking?.postingAgeDays),
      warmContact: state?.tracking?.warmContact || "none recorded",
      ...outcome,
    });
  }
  return records;
}

export function summarize(records, key) {
  const groups = new Map();
  for (const record of records) {
    const name = record[key] ?? "unknown";
    const group = groups.get(name) || { name, n: 0, advanced: 0, rejected: 0 };
    group.n += 1;
    group.advanced += record.advanced ? 1 : 0;
    group.rejected += record.rejected ? 1 : 0;
    groups.set(name, group);
  }
  return [...groups.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

function pct(part, whole) {
  return whole ? `${Math.round((part / whole) * 100)}%` : "–";
}

export function renderMarkdown(records, { since = "" } = {}) {
  const advanced = records.filter((record) => record.advanced).length;
  const rejected = records.filter((record) => record.rejected).length;
  const lines = [
    `# Application Funnel`,
    "",
    `- Source: application-log.md${since ? ` (applications on or after ${since})` : ""}; generated ${new Date().toISOString().slice(0, 10)}`,
    `- Confirmed applications: ${records.length}; ever advanced (screen / assessment / interview / offer): ${advanced} (${pct(advanced, records.length)}); rejected: ${rejected}`,
    "- \"Advanced\" is read from status and notes; small groups cannot prove cause. Use this to choose the next experiment, not to predict an outcome.",
    "",
  ];
  const sections = [
    ["lane", "By lane"],
    ["channel", "By channel"],
    ["postingAge", "By posting age when triaged"],
    ["tier", "By triage tier"],
    ["warmContact", "By warm contact"],
    ["month", "By month"],
  ];
  for (const [key, title] of sections) {
    lines.push(`## ${title}`, "", "| Group | Applied | Advanced | Rate | Rejected |", "| --- | ---: | ---: | ---: | ---: |");
    for (const group of summarize(records, key)) {
      lines.push(`| ${group.name} | ${group.n} | ${group.advanced} | ${pct(group.advanced, group.n)} | ${group.rejected} |`);
    }
    lines.push("");
  }
  lines.push("## Advanced applications", "");
  for (const record of records.filter((item) => item.advanced)) {
    lines.push(`- #${record.id} ${record.date} ${record.company} — ${record.role} (${record.lane}, ${record.channel}, now ${record.current})`);
  }
  lines.push("");
  return lines.join("\n");
}

function parseArgs(argv) {
  const args = { since: "", out: "", json: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--json") args.json = true;
    else if (arg === "--since") args.since = argv[++index] || "";
    else if (arg.startsWith("--since=")) args.since = arg.slice(8);
    else if (arg === "--out") args.out = argv[++index] || "";
    else if (arg.startsWith("--out=")) args.out = arg.slice(6);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (args.since && !/^\d{4}-\d{2}-\d{2}$/.test(args.since)) throw new Error("--since must use YYYY-MM-DD.");
  return args;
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
  if (args.help) {
    console.log(`Usage: npm run funnel -- [--since YYYY-MM-DD] [--out reports/file.md] [--json]

Reads application-log.md plus each linked folder's workflow-state.json and
prints conversion by lane, channel, posting age, tier, warm contact and month.
Lanes come from triage when available and are inferred from the role title
for older applications. Nothing is written unless --out is given.`);
    return;
  }
  let records = await buildRecords();
  if (args.since) records = records.filter((record) => record.date >= args.since);
  if (args.json) {
    console.log(JSON.stringify(records, null, 2));
    return;
  }
  const markdown = renderMarkdown(records, { since: args.since });
  if (args.out) {
    await writeFile(path.resolve(ROOT, args.out), markdown, "utf8");
    console.log(`Wrote ${args.out}`);
  } else {
    console.log(markdown);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
