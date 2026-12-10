#!/usr/bin/env node
// Five-minute application triage (workflow v3).
// Replaces the E/S/A priority score for new applications. The v2 checker
// (check-application-priority.mjs) stays available for legacy folders.

import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { parseHistoryDocument, validateHistoryCheck } from "./check-application-priority.mjs";

const TRIAGE_BLOCK_PATTERN = /```triage\s*\n([\s\S]*?)\n```/g;

export const LANES = Object.freeze({
  "ai-product": "AI product / UX design (incl. product roles at AI or small companies)",
  "learning-content": "E-learning, training and digital content",
  "design-comms": "Digital, graphic and communications design",
  "ip-analysis": "Patent, IP and technology analysis",
});

export const KNOCKOUT_KEYS = Object.freeze([
  "postingClosed",
  "frenchRequired",
  "citizenshipOrClearance",
  "driverLicenceOrVehicle",
  "workAuthorization",
  "locationInfeasible",
  "directExperienceGap",
]);

export const SIGNAL_KEYS = Object.freeze([
  "coreMatch",
  "differentiator",
  "seniorityFit",
  "freshness",
  "competition",
  "warmPath",
]);

export const CHANNELS = Object.freeze([
  "company-ats",
  "linkedin-easy-apply",
  "indeed-apply",
  "email",
  "referral",
  "other",
]);

export const TIER_POLICY = Object.freeze({
  A: { tailoringMode: "full", timeBudgetMinutes: [60, 90], coverLetter: "recommended", outreach: "offer-after-export", coldRead: "default" },
  B: { tailoringMode: "full", timeBudgetMinutes: [30, 45], coverLetter: "if-required", outreach: "on-request", coldRead: "on-request" },
  C: { tailoringMode: "light-reuse", timeBudgetMinutes: [15, 25], coverLetter: "if-required", outreach: "on-request", coldRead: "on-request" },
  skip: { tailoringMode: "none", timeBudgetMinutes: [0, 0], coverLetter: "none", outreach: "none", coldRead: "on-request" },
});

const LOW_YIELD_CHANNELS = new Set(["indeed-apply", "linkedin-easy-apply"]);

class TriageStructureError extends Error {}

export function parseTriageDocument(markdown) {
  const matches = [...markdown.matchAll(TRIAGE_BLOCK_PATTERN)];
  if (matches.length !== 1) {
    throw new TriageStructureError(`Expected exactly one fenced triage block; found ${matches.length}.`);
  }
  let triage;
  try {
    triage = JSON.parse(matches[0][1]);
  } catch (error) {
    throw new TriageStructureError(`triage block is not valid JSON: ${error.message}`);
  }
  if (!isPlainObject(triage)) throw new TriageStructureError("triage block must contain one JSON object.");
  return triage;
}

export function daysBetween(fromDate, toDate) {
  const from = Date.parse(`${fromDate}T00:00:00Z`);
  const to = Date.parse(`${toDate}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return null;
  return Math.round((to - from) / 86400000);
}

export function expectedFreshness(postingAgeDays) {
  if (postingAgeDays === null || postingAgeDays === undefined) return 0;
  if (postingAgeDays <= 3) return 2;
  if (postingAgeDays <= 10) return 1;
  return 0;
}

export function computeTier({ total, coreMatch, freshness, knockedOut, userOverride }) {
  let tier;
  if (coreMatch === 0) tier = "skip";
  else if (total >= 9 && coreMatch === 2) tier = "A";
  else if (total >= 6) tier = "B";
  else if (total >= 4 && freshness >= 1) tier = "C";
  else tier = "skip";

  if (knockedOut && !userOverride) return { tier: "skip", stretch: false };
  // A user-approved stretch never earns more than the lightest paid effort.
  if (knockedOut && userOverride) return { tier: "C", stretch: true };
  if (tier === "skip" && userOverride) return { tier: "C", stretch: true };
  return { tier, stretch: false };
}

export function validateTriage(triage, { analysisDate } = {}) {
  const errors = [];
  const warnings = [];
  const addError = (fieldPath, message) => errors.push({ path: fieldPath, message });

  if (triage.version !== 1) addError("triage.version", "Triage version must be 1.");
  if (!Object.hasOwn(LANES, triage.lane)) {
    addError("triage.lane", `Use one of: ${Object.keys(LANES).join(", ")}.`);
  }

  if (!isPlainObject(triage.knockouts)) {
    addError("triage.knockouts", "knockouts must be an object.");
  } else {
    for (const key of KNOCKOUT_KEYS) {
      if (typeof triage.knockouts[key] !== "boolean") {
        addError(`triage.knockouts.${key}`, "Resolve every knockout to true or false; unknown means read the posting or ask.");
      }
    }
    for (const key of Object.keys(triage.knockouts)) {
      if (!KNOCKOUT_KEYS.includes(key)) addError(`triage.knockouts.${key}`, "Unknown knockout key.");
    }
  }

  let total = 0;
  const scores = {};
  if (!isPlainObject(triage.signals)) {
    addError("triage.signals", "signals must be an object.");
  } else {
    for (const key of SIGNAL_KEYS) {
      const signal = triage.signals[key];
      if (!isPlainObject(signal)) {
        addError(`triage.signals.${key}`, "Each signal needs { score, reason }.");
        continue;
      }
      if (![0, 1, 2].includes(signal.score)) addError(`triage.signals.${key}.score`, "Score must be 0, 1 or 2.");
      if (typeof signal.reason !== "string" || signal.reason.trim().length < 8 || /^todo/i.test(signal.reason.trim())) {
        addError(`triage.signals.${key}.reason`, "Give a short, specific reason (posting quote, fact source or observation).");
      }
      scores[key] = [0, 1, 2].includes(signal.score) ? signal.score : 0;
      total += scores[key];
    }
    for (const key of Object.keys(triage.signals)) {
      if (!SIGNAL_KEYS.includes(key)) addError(`triage.signals.${key}`, "Unknown signal key.");
    }
  }

  let postingAgeDays = null;
  if (triage.postedDate !== null && triage.postedDate !== undefined && triage.postedDate !== "") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(triage.postedDate))) {
      addError("triage.postedDate", "Use YYYY-MM-DD or null when the posting date is unknown.");
    } else if (analysisDate) {
      postingAgeDays = daysBetween(triage.postedDate, analysisDate);
      if (postingAgeDays !== null && postingAgeDays < 0) {
        addError("triage.postedDate", "Posted date is after the analysis date.");
      }
    }
  }
  if (isPlainObject(triage.signals?.freshness) && [0, 1, 2].includes(triage.signals.freshness.score)) {
    const expected = expectedFreshness(postingAgeDays);
    const hasDate = postingAgeDays !== null;
    if (hasDate && triage.signals.freshness.score !== expected) {
      addError(
        "triage.signals.freshness.score",
        `Posting age is ${postingAgeDays} day(s); freshness must be ${expected} (≤3 days = 2, 4–10 = 1, older = 0).`,
      );
    }
    if (!hasDate && triage.signals.freshness.score > 1) {
      addError("triage.signals.freshness.score", "Unknown posting date cannot score 2; record postedDate or use 0–1 with a reason.");
    }
  }

  if (!CHANNELS.includes(triage.plannedChannel)) {
    addError("triage.plannedChannel", `Use one of: ${CHANNELS.join(", ")}.`);
  } else if (LOW_YIELD_CHANNELS.has(triage.plannedChannel)) {
    warnings.push(
      "Planned channel is a quick-apply board. In the June–September 2026 log, 1 of 38 Indeed/Easy Apply submissions advanced (company sites: 6 of 114); apply on the employer's own site when one exists and record the channel.",
    );
  }
  if (typeof triage.applicantSignal !== "string") addError("triage.applicantSignal", "Use a string; empty when not shown.");
  if (typeof triage.userOverride !== "boolean") addError("triage.userOverride", "userOverride must be true or false.");
  if (triage.userOverride === true && (typeof triage.overrideReason !== "string" || triage.overrideReason.trim().length < 8)) {
    addError("triage.overrideReason", "Record the user's reason for applying despite a knockout or low score.");
  }

  const knockedOutKeys = isPlainObject(triage.knockouts)
    ? KNOCKOUT_KEYS.filter((key) => triage.knockouts[key] === true)
    : [];
  if (knockedOutKeys.length > 0 && (typeof triage.knockoutNotes !== "string" || triage.knockoutNotes.trim().length < 8)) {
    addError("triage.knockoutNotes", "Quote the posting line behind each knockout.");
  }

  const { tier, stretch } = computeTier({
    total,
    coreMatch: scores.coreMatch ?? 0,
    freshness: scores.freshness ?? 0,
    knockedOut: knockedOutKeys.length > 0,
    userOverride: triage.userOverride === true,
  });
  const policy = TIER_POLICY[tier];
  if (tier === "C" && !stretch && (scores.freshness ?? 0) === 0) {
    warnings.push("Tier C roles are worth applying to only while fresh.");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    computed: {
      lane: triage.lane,
      total,
      scores,
      tier,
      stretch,
      knockouts: knockedOutKeys,
      postingAgeDays,
      ...policy,
    },
  };
}

export async function updateStateWithTriage(analysisPath, triage, computed, historyCheck, analysisDate) {
  const statePath = path.join(path.dirname(analysisPath), "workflow-state.json");
  let state;
  try {
    state = JSON.parse(await readFile(statePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return { updated: false, warning: "workflow-state.json not found; triage validated only." };
    throw new TriageStructureError(`workflow-state.json is not valid JSON: ${error.message}`);
  }

  const decisions = isPlainObject(state.decisions) ? state.decisions : {};
  const next = {
    ...state,
    updatedAt: new Date().toISOString(),
    historyCheck,
    triage: {
      version: 1,
      status: "complete",
      triagedAt: analysisDate,
      lane: computed.lane,
      total: computed.total,
      scores: computed.scores,
      tier: computed.tier,
      stretch: computed.stretch,
      knockouts: computed.knockouts,
      userOverride: triage.userOverride === true,
      tailoringMode: computed.tailoringMode,
      timeBudgetMinutes: computed.timeBudgetMinutes,
      coverLetter: computed.coverLetter,
      outreach: computed.outreach,
    },
    tracking: {
      ...(isPlainObject(state.tracking) ? state.tracking : {}),
      postedDate: triage.postedDate || null,
      postingAgeDays: computed.postingAgeDays,
      applicantSignal: triage.applicantSignal || "",
      plannedChannel: triage.plannedChannel,
    },
    template: {
      ...(isPlainObject(state.template) ? state.template : {}),
      lane: computed.lane,
    },
    decisions: {
      ...decisions,
      tailoringMode: computed.tailoringMode === "none" ? decisions.tailoringMode || "full" : computed.tailoringMode,
      coldRead: computed.coldRead,
    },
    checks: {
      ...(isPlainObject(state.checks) ? state.checks : {}),
      coldRead: computed.coldRead === "default" ? "pending" : "not-requested",
    },
  };

  const tempDirectory = await mkdtemp(path.join(path.dirname(statePath), ".triage-state-"));
  const tempPath = path.join(tempDirectory, "workflow-state.json");
  try {
    await writeFile(tempPath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
    await rename(tempPath, statePath);
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
  return { updated: true, warning: "" };
}

function parseArgs(argv) {
  const args = { analysisPath: "", updateState: false, json: false, date: "", help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--update-state") args.updateState = true;
    else if (arg === "--json") args.json = true;
    else if (arg === "--date") args.date = argv[++index] || "";
    else if (arg.startsWith("--date=")) args.date = arg.slice(7);
    else if (!arg.startsWith("--") && !args.analysisPath) args.analysisPath = arg;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (args.date && !/^\d{4}-\d{2}-\d{2}$/.test(args.date)) throw new Error("--date must use YYYY-MM-DD.");
  return args;
}

function printHelp() {
  console.log(`Usage:
  node scripts/triage.mjs <applications/.../job-analysis.md> [--update-state] [--date YYYY-MM-DD] [--json]

Validates the fenced \`triage\` block and the history check, computes the
0–12 total, the tier (A / B / C / skip) and the effort policy, and with
--update-state writes them to workflow-state.json.

Fill the Requirement Inventory first (templates/evidence-analysis.md); for
A / B / C, evidence cards follow and npm run check-analysis checks them.

Tiers:  A ≥ 9 with coreMatch 2   → full tailoring and a cold read
        B ≥ 6                   → targeted edits to a lane base
        C ≥ 4 and fresh         → lane base with light edits, 15–25 minutes
        skip                    → any knockout, coreMatch 0 or low score
`);
}

function localDate() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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
  if (args.help || !args.analysisPath) {
    printHelp();
    process.exitCode = args.help ? 0 : 2;
    return;
  }

  const analysisPath = path.resolve(args.analysisPath);
  let markdown;
  let triage;
  let history;
  try {
    markdown = await readFile(analysisPath, "utf8");
    history = parseHistoryDocument(markdown);
    triage = parseTriageDocument(markdown);
  } catch (error) {
    console.error(`Triage failed: ${error.message}`);
    process.exitCode = 2;
    return;
  }

  const historyResult = validateHistoryCheck(history.check);
  if (!historyResult.ok) {
    console.error("Historical application check must be resolved first:");
    for (const error of historyResult.errors) console.error(`- ${error.path}: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const analysisDate = args.date || localDate();
  const result = validateTriage(triage, { analysisDate });
  if (!result.ok) {
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else {
      console.error("Triage check failed:");
      for (const error of result.errors) console.error(`- ${error.path}: ${error.message}`);
    }
    process.exitCode = 1;
    return;
  }

  let stateResult = { updated: false, warning: "" };
  if (args.updateState) {
    stateResult = await updateStateWithTriage(analysisPath, triage, result.computed, history.check, analysisDate);
  }

  if (args.json) {
    console.log(JSON.stringify({ ...result, stateUpdated: stateResult.updated }, null, 2));
    return;
  }
  const c = result.computed;
  const scoreLine = SIGNAL_KEYS.map((key) => `${key}=${c.scores[key]}`).join(" ");
  console.log(`Triage: lane=${c.lane} total=${c.total}/12 tier=${c.tier}${c.stretch ? " (user-approved stretch)" : ""}`);
  console.log(`Signals: ${scoreLine}`);
  if (c.knockouts.length) console.log(`Knockouts: ${c.knockouts.join(", ")}`);
  if (c.postingAgeDays !== null) console.log(`Posting age at triage: ${c.postingAgeDays} day(s)`);
  console.log(
    `Policy: tailoring=${c.tailoringMode} budget=${c.timeBudgetMinutes.join("–")} min cover-letter=${c.coverLetter} outreach=${c.outreach} cold-read=${c.coldRead}`,
  );
  if (c.tier === "skip") console.log("Recommendation: do not prepare materials. Record the reason in job-analysis.md and move on.");
  if (c.tier !== "skip") console.log('Next: write an evidence card for every Must and Core capability row (templates/evidence-analysis.md), run npm run check-analysis, then reply with the verdict block from the Reply Contract (root AGENTS.md) and ask whether to tailor the resume for this job, unless the user already asked for tailoring.');
  else console.log("Next: reply with the skip reason in one or two lines (Reply Contract, root AGENTS.md).");
  for (const warning of result.warnings) console.log(`Warning: ${warning}`);
  if (stateResult.updated) console.log("Updated workflow-state.json triage, tracking, template.lane and decisions.");
  if (stateResult.warning) console.log(stateResult.warning);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
