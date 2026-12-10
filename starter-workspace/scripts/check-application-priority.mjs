#!/usr/bin/env node

import { mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const EVIDENCE_CREDITS = Object.freeze({
  "direct-professional": 100,
  "shipped-independent-or-coop": 80,
  transferable: 50,
  "coursework-or-familiarity": 25,
  unsupported: 0,
});

const DEDUCTION_POINTS = Object.freeze({
  "transferable-only-must": 15,
  "material-screening-gap": 10,
  "minor-or-preferred-gap": 5,
});

const HARD_GATE_KEYS = Object.freeze([
  "postingUsable",
  "roleActionable",
  "workAuthorization",
  "locationFeasible",
  "requiredLanguageLicenseSchedule",
  "nonnegotiableCorePlatform",
]);

const TOP_LEVEL_KEYS_V1 = Object.freeze([
  "version",
  "status",
  "analysisDate",
  "factCutoffDate",
  "scoringMode",
  "targetLane",
  "hardGates",
  "topSignals",
  "evidenceFit",
  "screenabilityDeductions",
  "screenabilityCap",
  "screenabilityCapReason",
  "screenability",
  "strategicAlignment",
  "strategicAlignmentReason",
  "priority",
  "tier",
  "regularPoolEligible",
  "hardStop",
  "hardStopReasons",
  "userOverride",
  "action",
  "timeBudgetMinutes",
]);

const TOP_LEVEL_KEYS_V2 = Object.freeze([
  "version",
  "status",
  "analysisDate",
  "factCutoffDate",
  "scoringMode",
  "targetLane",
  "tailoringMode",
  "hardGates",
  "topSignals",
  "evidenceFit",
  "screenabilityDeductions",
  "screenabilityCap",
  "screenabilityCapReason",
  "screenability",
  "candidateFit",
  "fitTier",
  "strategicAlignment",
  "strategicAlignmentReason",
  "applicationPriority",
  "priorityBand",
  "regularPoolEligible",
  "hardStop",
  "hardStopReasons",
  "userOverride",
  "action",
  "timeBudgetMinutes",
]);

const ALLOWED_CAPS = new Set([40, 45, 55, 60]);
const SCORE_BLOCK_PATTERN = /```analysis-score\s*\r?\n([\s\S]*?)\r?\n```/g;
const HISTORY_BLOCK_PATTERN = /```history-check\s*\r?\n([\s\S]*?)\r?\n```/g;
const PLACEHOLDER_PATTERN = /\b(?:TODO|TBD)\b|\[placeholder\]/i;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

class ScoreStructureError extends Error {
  constructor(message) {
    super(message);
    this.name = "ScoreStructureError";
  }
}

function parseArgs(argv) {
  const args = {
    analysisPath: "",
    updateState: false,
    json: false,
    help: false,
  };

  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--update-state") args.updateState = true;
    else if (arg === "--json") args.json = true;
    else if (arg.startsWith("-")) throw new ScoreStructureError(`Unknown option: ${arg}`);
    else if (!args.analysisPath) args.analysisPath = arg;
    else throw new ScoreStructureError(`Unexpected argument: ${arg}`);
  }

  return args;
}

function printHelp() {
  console.log(`Usage:
  node scripts/check-application-priority.mjs <job-analysis.md> [--update-state] [--json]

Options:
  --update-state  Mirror the verified score into workflow-state.json when present.
  --json          Emit stable JSON output.
  --help          Show this help.

The command is fail-closed. A pending, unscored, contradictory, or arithmetically
incorrect score cannot pass the pre-confirmation application-priority node.
The command also fails closed when the mandatory read-only historical application
check is missing, incomplete, or has an unresolved prior-application match.
`);
}

function extractMarkdownSection(markdown, heading) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (start < 0) throw new ScoreStructureError(`Missing required section: ## ${heading}`);

  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^##\s+/.test(lines[index])) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end).join("\n");
}

function parseScoreDocument(markdown) {
  let section;
  try {
    section = extractMarkdownSection(markdown, "Candidate Fit And Application Priority Score");
  } catch {
    section = extractMarkdownSection(markdown, "Application Priority Score");
  }
  const matches = [...section.matchAll(SCORE_BLOCK_PATTERN)];
  if (matches.length !== 1) {
    throw new ScoreStructureError(
      `Expected exactly one fenced analysis-score block in Application Priority Score; found ${matches.length}.`,
    );
  }

  let score;
  try {
    score = JSON.parse(matches[0][1]);
  } catch (error) {
    throw new ScoreStructureError(`analysis-score block is not valid JSON: ${error.message}`);
  }

  if (!isPlainObject(score)) {
    throw new ScoreStructureError("analysis-score block must contain one JSON object.");
  }
  return { score, section };
}

function parseHistoryDocument(markdown) {
  const section = extractMarkdownSection(markdown, "Historical Application Check");
  const matches = [...section.matchAll(HISTORY_BLOCK_PATTERN)];
  if (matches.length !== 1) {
    throw new ScoreStructureError(
      `Expected exactly one fenced history-check block in Historical Application Check; found ${matches.length}.`,
    );
  }

  let check;
  try {
    check = JSON.parse(matches[0][1]);
  } catch (error) {
    throw new ScoreStructureError(`history-check block is not valid JSON: ${error.message}`);
  }
  if (!isPlainObject(check)) {
    throw new ScoreStructureError("history-check block must contain one JSON object.");
  }
  return { check, section };
}

function validateHistoryCheck(check) {
  const errors = [];
  const addError = (code, fieldPath, message) => errors.push({ code, path: fieldPath, message });
  const allowedMatchTypes = new Set(["none", "exact-url", "company-role", "same-company-similar-role"]);
  const allowedDecisions = new Set(["not-required", "pending", "continue", "stop"]);

  if (check.version !== 1) addError("version", "historyCheck.version", "History-check version must be 1.");
  if (check.status !== "complete") {
    addError("history_incomplete", "historyCheck.status", "Historical application check must be complete before analysis.");
  }
  validateDate(check.checkedAt, "historyCheck.checkedAt", addError);
  requireText(check.company, "historyCheck.company", addError);
  requireText(check.role, "historyCheck.role", addError);
  if (typeof check.currentSource !== "string") {
    addError("type", "historyCheck.currentSource", "currentSource must be a string; it may be empty for a local source.");
  }
  if (!allowedMatchTypes.has(check.matchType)) {
    addError("enum", "historyCheck.matchType", "Use none, exact-url, company-role, or same-company-similar-role.");
  }
  if (!Array.isArray(check.matches)) {
    addError("type", "historyCheck.matches", "matches must be an array.");
  }
  if (typeof check.requiresUserDecision !== "boolean") {
    addError("type", "historyCheck.requiresUserDecision", "requiresUserDecision must be true or false.");
  }
  if (!allowedDecisions.has(check.userDecision)) {
    addError("enum", "historyCheck.userDecision", "Use not-required, pending, continue, or stop.");
  }

  const matches = Array.isArray(check.matches) ? check.matches : [];
  for (const [index, match] of matches.entries()) {
    const itemPath = `historyCheck.matches[${index}]`;
    if (!isPlainObject(match)) {
      addError("type", itemPath, "Each historical match must be an object.");
      continue;
    }
    if (!allowedMatchTypes.has(match.matchType) || match.matchType === "none") {
      addError("enum", `${itemPath}.matchType`, "Historical matches must use exact-url, company-role, or same-company-similar-role.");
    }
    requireText(match.company, `${itemPath}.company`, addError);
    requireText(match.role, `${itemPath}.role`, addError);
    if (match.applicationDate) validateDate(match.applicationDate, `${itemPath}.applicationDate`, addError);
  }

  if (matches.length === 0) {
    if (check.matchType !== "none") addError("history_consistency", "historyCheck.matchType", "Use none when matches is empty.");
    if (check.requiresUserDecision !== false) addError("history_consistency", "historyCheck.requiresUserDecision", "No-match checks do not require a decision.");
    if (check.userDecision !== "not-required") addError("history_consistency", "historyCheck.userDecision", "Use not-required when no prior match exists.");
  } else {
    if (check.matchType === "none") addError("history_consistency", "historyCheck.matchType", "A non-empty match list cannot use none.");
    if (check.requiresUserDecision !== true) addError("history_consistency", "historyCheck.requiresUserDecision", "Historical matches require an explicit user decision.");
    if (check.userDecision === "pending") {
      addError("history_pending", "historyCheck.userDecision", "Stop before analysis and ask the user whether to continue or stop.");
    } else if (check.userDecision === "stop") {
      addError("history_stop", "historyCheck.userDecision", "The user chose not to continue this duplicate or reposted application.");
    } else if (check.userDecision !== "continue") {
      addError("history_decision", "historyCheck.userDecision", "Use continue only after the user explicitly authorizes analysis despite the match.");
    }
  }

  return { ok: errors.length === 0, errors };
}

function validatePriorityScore(score, section = "") {
  const errors = [];
  const addError = (code, fieldPath, message) => errors.push({ code, path: fieldPath, message });

  validateExactKeys(score, score.version === 2 ? TOP_LEVEL_KEYS_V2 : TOP_LEVEL_KEYS_V1, "score", addError);
  if (![1, 2].includes(score.version)) addError("version", "score.version", "Scoring version must be 1 or 2.");

  if (score.status !== "complete") {
    addError(
      score.status === "unscored" ? "unscored" : "pending",
      "score.status",
      "Scoring status must be complete before analysis confirmation and resume rewriting.",
    );
    return { ok: false, errors, computed: null };
  }

  if (PLACEHOLDER_PATTERN.test(section)) {
    addError("placeholder", "Application Priority Score", "Replace every scoring placeholder before validation.");
  }

  validateDate(score.analysisDate, "score.analysisDate", addError);
  validateDate(score.factCutoffDate, "score.factCutoffDate", addError);
  if (
    ISO_DATE_PATTERN.test(String(score.analysisDate || "")) &&
    ISO_DATE_PATTERN.test(String(score.factCutoffDate || "")) &&
    score.factCutoffDate > score.analysisDate
  ) {
    addError("date_order", "score.factCutoffDate", "Fact cutoff date cannot be after the analysis date.");
  }
  if (!["current-fit", "historical-at-application"].includes(score.scoringMode)) {
    addError("enum", "score.scoringMode", "Use current-fit or historical-at-application.");
  }
  requireText(score.targetLane, "score.targetLane", addError);
  if (score.version === 2 && !["full", "light-reuse", "title-only"].includes(score.tailoringMode)) {
    addError("enum", "score.tailoringMode", "Use full, light-reuse, or title-only.");
  }

  const hardGateValues = validateHardGates(score.hardGates, addError);
  const computedHardStop = hardGateValues.some((value) => value === false);
  if (score.hardStop !== computedHardStop) {
    addError("hard_stop", "score.hardStop", `Expected ${computedHardStop} from hardGates.`);
  }
  validateStringArray(score.hardStopReasons, "score.hardStopReasons", addError);
  if (computedHardStop && (!Array.isArray(score.hardStopReasons) || score.hardStopReasons.length === 0)) {
    addError("hard_stop_reason", "score.hardStopReasons", "Record at least one hard-stop reason.");
  }
  if (!computedHardStop && Array.isArray(score.hardStopReasons) && score.hardStopReasons.length > 0) {
    addError("hard_stop_reason", "score.hardStopReasons", "Hard-stop reasons must be empty when all gates pass.");
  }

  const evidence = computeEvidenceFit(score.topSignals, addError);
  validateIntegerScore(score.evidenceFit, "score.evidenceFit", addError);
  if (evidence.value !== null && score.evidenceFit !== evidence.value) {
    addError("evidence_math", "score.evidenceFit", `Expected ${evidence.value} from the five weighted signals.`);
  }

  const screenability = computeScreenability(score, addError);
  validateIntegerScore(score.screenability, "score.screenability", addError);
  if (screenability.value !== null && score.screenability !== screenability.value) {
    addError("screenability_math", "score.screenability", `Expected ${screenability.value} after deductions and cap.`);
  }

  validateIntegerScore(score.strategicAlignment, "score.strategicAlignment", addError);
  requireText(score.strategicAlignmentReason, "score.strategicAlignmentReason", addError);
  if (typeof score.userOverride !== "boolean") {
    addError("type", "score.userOverride", "userOverride must be true or false.");
  }

  const numericComponents = [score.evidenceFit, score.screenability, score.strategicAlignment].every(isIntegerScore);
  const decision = score.version === 2
    ? validateV2Decision(score, computedHardStop, numericComponents, addError)
    : validateV1Decision(score, computedHardStop, numericComponents, addError);

  return {
    ok: errors.length === 0,
    errors,
    computed: decision === null
      ? null
      : {
          evidenceFit: evidence.value,
          screenability: screenability.value,
          strategicAlignment: isIntegerScore(score.strategicAlignment) ? score.strategicAlignment : null,
          ...decision,
          hardStop: computedHardStop,
          hardStopReasons: Array.isArray(score.hardStopReasons) ? score.hardStopReasons : [],
          screenabilityCap: score.screenabilityCap ?? null,
          userOverride: score.userOverride === true,
        },
  };
}

function validateV1Decision(score, hardStop, numericComponents, addError) {
  const priority = numericComponents
    ? Math.round(0.5 * score.evidenceFit + 0.3 * score.screenability + 0.2 * score.strategicAlignment)
    : null;
  validateIntegerScore(score.priority, "score.priority", addError);
  if (priority !== null && score.priority !== priority) {
    addError("priority_math", "score.priority", `Expected ${priority} from 0.50E + 0.30S + 0.20A.`);
  }

  const tier = priority === null
    ? null
    : hardStop || priority < 60
      ? "Skip"
      : priority >= 80
        ? "A"
        : priority >= 70
          ? "B"
          : "C";
  if (score.tier !== tier) addError("tier", "score.tier", `Expected ${tier ?? "a computable tier"}.`);

  const regularPoolEligible = priority !== null
    ? !hardStop && priority >= 70 && score.evidenceFit >= 70 && score.screenability >= 50
    : null;
  validateRegularPool(score.regularPoolEligible, regularPoolEligible, addError);

  const action = computeAction({
    hardStop,
    priority,
    tier,
    regularPool: regularPoolEligible,
    userOverride: score.userOverride,
  });
  validateActionAndBudget(score, action, addError);
  return {
    priority,
    tier,
    regularPoolEligible,
    action,
    timeBudgetMinutes: timeBudgetForAction(action),
  };
}

function validateV2Decision(score, hardStop, numericComponents, addError) {
  const candidateFit = numericComponents ? computeCandidateFit(score.evidenceFit, score.screenability) : null;
  const fitTier = numericComponents ? computeFitTier(candidateFit, score.evidenceFit, score.screenability) : null;
  const applicationPriority = numericComponents
    ? Math.round(0.5 * score.evidenceFit + 0.3 * score.screenability + 0.2 * score.strategicAlignment)
    : null;
  const priorityBand = applicationPriority === null ? null : scoreBand(applicationPriority);

  validateIntegerScore(score.candidateFit, "score.candidateFit", addError);
  if (candidateFit !== null && score.candidateFit !== candidateFit) {
    addError("candidate_fit_math", "score.candidateFit", `Expected ${candidateFit} from (5E + 3S) / 8.`);
  }
  if (score.fitTier !== fitTier) addError("fit_tier", "score.fitTier", `Expected ${fitTier ?? "a computable fit tier"}.`);

  validateIntegerScore(score.applicationPriority, "score.applicationPriority", addError);
  if (applicationPriority !== null && score.applicationPriority !== applicationPriority) {
    addError("priority_math", "score.applicationPriority", `Expected ${applicationPriority} from 0.50E + 0.30S + 0.20A.`);
  }
  if (score.priorityBand !== priorityBand) {
    addError("priority_band", "score.priorityBand", `Expected ${priorityBand ?? "a computable priority band"}.`);
  }

  const regularPoolEligible = fitTier !== null && priorityBand !== null
    ? !hardStop && bandRank(fitTier) >= bandRank("B") && bandRank(priorityBand) >= bandRank("B")
    : null;
  validateRegularPool(score.regularPoolEligible, regularPoolEligible, addError);

  const action = computeV2Action({ hardStop, fitTier, priorityBand, regularPoolEligible, userOverride: score.userOverride });
  validateActionAndBudget(score, action, addError);
  return {
    candidateFit,
    fitTier,
    applicationPriority,
    priorityBand,
    regularPoolEligible,
    action,
    timeBudgetMinutes: timeBudgetForAction(action),
  };
}

function validateRegularPool(actual, expected, addError) {
  if (typeof actual !== "boolean") {
    addError("type", "score.regularPoolEligible", "regularPoolEligible must be true or false.");
  } else if (expected !== null && actual !== expected) {
    addError("regular_pool", "score.regularPoolEligible", `Expected ${expected} from hard gates and component floors.`);
  }
}

function validateActionAndBudget(score, action, addError) {
  if (score.action !== action) addError("action", "score.action", `Expected ${action}.`);
  const timeBudget = timeBudgetForAction(action);
  if (!sameNumberPair(score.timeBudgetMinutes, timeBudget)) {
    addError("time_budget", "score.timeBudgetMinutes", `Expected [${timeBudget.join(", ")}] minutes for ${action}.`);
  }
}

function validateHardGates(hardGates, addError) {
  if (!isPlainObject(hardGates)) {
    addError("type", "score.hardGates", "hardGates must be an object.");
    return HARD_GATE_KEYS.map(() => null);
  }
  validateExactKeys(hardGates, HARD_GATE_KEYS, "score.hardGates", addError);
  return HARD_GATE_KEYS.map((key) => {
    const value = hardGates[key];
    if (typeof value !== "boolean") {
      addError("hard_gate_unknown", `score.hardGates.${key}`, "Resolve every hard gate to true or false.");
      return null;
    }
    return value;
  });
}

function computeEvidenceFit(topSignals, addError) {
  if (!Array.isArray(topSignals) || topSignals.length !== 5) {
    addError("signal_count", "score.topSignals", "Provide exactly five top hiring signals.");
    return { value: null };
  }

  let weightedCredits = 0;
  let weightTotal = 0;
  const names = new Set();

  topSignals.forEach((item, index) => {
    const itemPath = `score.topSignals[${index}]`;
    if (!isPlainObject(item)) {
      addError("type", itemPath, "Each top signal must be an object.");
      return;
    }
    validateExactKeys(item, ["signal", "weight", "evidenceType", "source"], itemPath, addError);
    requireText(item.signal, `${itemPath}.signal`, addError);
    requireText(item.source, `${itemPath}.source`, addError);
    if (typeof item.signal === "string") {
      const normalized = item.signal.trim().toLowerCase();
      if (names.has(normalized)) addError("duplicate_signal", `${itemPath}.signal`, "Top hiring signals must be unique.");
      names.add(normalized);
    }
    if (![1, 2, 3].includes(item.weight)) {
      addError("signal_weight", `${itemPath}.weight`, "Signal weight must be 1, 2, or 3.");
    }
    if (!Object.hasOwn(EVIDENCE_CREDITS, item.evidenceType)) {
      addError(
        "evidence_type",
        `${itemPath}.evidenceType`,
        `Use one of: ${Object.keys(EVIDENCE_CREDITS).join(", ")}.`,
      );
    }
    if ([1, 2, 3].includes(item.weight) && Object.hasOwn(EVIDENCE_CREDITS, item.evidenceType)) {
      weightedCredits += item.weight * EVIDENCE_CREDITS[item.evidenceType];
      weightTotal += item.weight;
    }
  });

  return { value: weightTotal > 0 ? Math.round(weightedCredits / weightTotal) : null };
}

function computeScreenability(score, addError) {
  const deductions = score.screenabilityDeductions;
  if (!Array.isArray(deductions)) {
    addError("type", "score.screenabilityDeductions", "screenabilityDeductions must be an array.");
    return { value: null };
  }

  let deductionTotal = 0;
  deductions.forEach((item, index) => {
    const itemPath = `score.screenabilityDeductions[${index}]`;
    if (!isPlainObject(item)) {
      addError("type", itemPath, "Each screenability deduction must be an object.");
      return;
    }
    validateExactKeys(item, ["rule", "reason"], itemPath, addError);
    if (!Object.hasOwn(DEDUCTION_POINTS, item.rule)) {
      addError("deduction_rule", `${itemPath}.rule`, `Use one of: ${Object.keys(DEDUCTION_POINTS).join(", ")}.`);
    } else {
      deductionTotal += DEDUCTION_POINTS[item.rule];
    }
    requireText(item.reason, `${itemPath}.reason`, addError);
  });

  const cap = score.screenabilityCap;
  if (cap !== null && !ALLOWED_CAPS.has(cap)) {
    addError("screenability_cap", "score.screenabilityCap", "Cap must be null, 40, 45, 55, or 60.");
  }
  if (cap !== null) requireText(score.screenabilityCapReason, "score.screenabilityCapReason", addError);
  if (cap === null && typeof score.screenabilityCapReason !== "string") {
    addError("type", "score.screenabilityCapReason", "screenabilityCapReason must be a string.");
  }

  const raw = Math.max(0, 100 - deductionTotal);
  return { value: cap === null || !ALLOWED_CAPS.has(cap) ? raw : Math.min(raw, cap) };
}

function computeAction({ hardStop, priority, tier, regularPool, userOverride }) {
  if (userOverride === true && regularPool === false) return "user-override";
  if (hardStop || priority === null || priority < 60 || tier === "Skip") return "skip";
  if (regularPool && tier === "A") return "priority-apply";
  if (regularPool && tier === "B") return "targeted-apply";
  return "conditional";
}

function computeCandidateFit(evidenceFit, screenability) {
  return Math.round((5 * evidenceFit + 3 * screenability) / 8);
}

function computeFitTier(candidateFit, evidenceFit, screenability) {
  if (candidateFit >= 80 && evidenceFit >= 80 && screenability >= 70) return "A";
  if (candidateFit >= 70 && evidenceFit >= 70 && screenability >= 60) return "B";
  if (candidateFit >= 60 && evidenceFit >= 60 && screenability >= 50) return "C";
  return "Low";
}

function scoreBand(score) {
  if (score >= 80) return "A";
  if (score >= 70) return "B";
  if (score >= 60) return "C";
  return "Low";
}

function bandRank(band) {
  return { Low: 0, C: 1, B: 2, A: 3 }[band] ?? -1;
}

function computeV2Action({ hardStop, fitTier, priorityBand, regularPoolEligible, userOverride }) {
  if (userOverride === true && regularPoolEligible === false) return "user-override";
  if (hardStop || bandRank(fitTier) <= 0 || bandRank(priorityBand) <= 0) return "skip";
  if (fitTier === "A" && priorityBand === "A") return "priority-apply";
  if (bandRank(fitTier) >= bandRank("B") && bandRank(priorityBand) >= bandRank("B")) return "targeted-apply";
  return "conditional";
}

function timeBudgetForAction(action) {
  if (action === "priority-apply") return [45, 90];
  if (action === "targeted-apply") return [30, 45];
  if (action === "conditional" || action === "user-override") return [0, 20];
  return [0, 0];
}

function validateExactKeys(value, expectedKeys, fieldPath, addError) {
  if (!isPlainObject(value)) return;
  const actual = Object.keys(value);
  for (const key of expectedKeys) {
    if (!actual.includes(key)) addError("missing_field", `${fieldPath}.${key}`, "Required field is missing.");
  }
  for (const key of actual) {
    if (!expectedKeys.includes(key)) addError("unknown_field", `${fieldPath}.${key}`, "Unknown field for this scoring version.");
  }
}

function validateDate(value, fieldPath, addError) {
  if (!ISO_DATE_PATTERN.test(String(value || ""))) {
    addError("date", fieldPath, "Use an ISO date in YYYY-MM-DD format.");
  }
}

function validateIntegerScore(value, fieldPath, addError) {
  if (!isIntegerScore(value)) addError("score_range", fieldPath, "Use an integer from 0 to 100.");
}

function isIntegerScore(value) {
  return Number.isInteger(value) && value >= 0 && value <= 100;
}

function requireText(value, fieldPath, addError) {
  if (typeof value !== "string" || !value.trim() || PLACEHOLDER_PATTERN.test(value)) {
    addError("text", fieldPath, "Provide non-placeholder text.");
  }
}

function validateStringArray(value, fieldPath, addError) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || !item.trim())) {
    addError("type", fieldPath, "Use an array of non-empty strings.");
  }
}

function sameNumberPair(value, expected) {
  return Array.isArray(value) && value.length === 2 && value[0] === expected[0] && value[1] === expected[1];
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function updateWorkflowState(analysisPath, score, computed, historyCheck = null) {
  const statePath = path.join(path.dirname(analysisPath), "workflow-state.json");
  let raw;
  try {
    raw = await readFile(statePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return { updated: false, warning: "workflow-state.json not found; validated legacy analysis only." };
    throw error;
  }

  let state;
  try {
    state = JSON.parse(raw);
  } catch (error) {
    throw new ScoreStructureError(`workflow-state.json is not valid JSON: ${error.message}`);
  }

  const next = {
    ...state,
    updatedAt: new Date().toISOString(),
    ...(historyCheck ? { historyCheck } : {}),
    decisions: score.version === 2
      ? {
          ...(state.decisions && typeof state.decisions === "object" ? state.decisions : {}),
          tailoringMode: score.tailoringMode,
        }
      : state.decisions,
    checks: {
      ...(state.checks && typeof state.checks === "object" ? state.checks : {}),
      recruiterReview:
        computed.action === "priority-apply" || state.decisions?.recruiterReview === "required"
          ? "pending"
          : "not-required",
    },
    analysisScoring: score.version === 2
      ? {
          version: 2,
          status: "complete",
          analysisDate: score.analysisDate,
          factCutoffDate: score.factCutoffDate,
          scoringMode: score.scoringMode,
          targetLane: score.targetLane,
          tailoringMode: score.tailoringMode,
          evidenceFit: computed.evidenceFit,
          screenability: computed.screenability,
          candidateFit: computed.candidateFit,
          fitTier: computed.fitTier,
          strategicAlignment: computed.strategicAlignment,
          applicationPriority: computed.applicationPriority,
          priorityBand: computed.priorityBand,
          regularPoolEligible: computed.regularPoolEligible,
          hardStop: computed.hardStop,
          hardStopReasons: computed.hardStopReasons,
          screenabilityCap: computed.screenabilityCap,
          userOverride: computed.userOverride,
          action: computed.action,
          timeBudgetMinutes: computed.timeBudgetMinutes,
        }
      : {
          version: 1,
          status: "complete",
          analysisDate: score.analysisDate,
          factCutoffDate: score.factCutoffDate,
          scoringMode: score.scoringMode,
          targetLane: score.targetLane,
          evidenceFit: computed.evidenceFit,
          screenability: computed.screenability,
          strategicAlignment: computed.strategicAlignment,
          priority: computed.priority,
          tier: computed.tier,
          regularPoolEligible: computed.regularPoolEligible,
          hardStop: computed.hardStop,
          hardStopReasons: computed.hardStopReasons,
          screenabilityCap: computed.screenabilityCap,
          userOverride: computed.userOverride,
          action: computed.action,
          timeBudgetMinutes: computed.timeBudgetMinutes,
        },
  };

  const tempDirectory = await mkdtemp(path.join(path.dirname(statePath), ".priority-state-"));
  const tempPath = path.join(tempDirectory, "workflow-state.json");
  try {
    await writeFile(tempPath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
    await rename(tempPath, statePath);
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
  return { updated: true, warning: "" };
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
  let scoreDocument;
  let historyDocument;
  try {
    const markdown = await readFile(analysisPath, "utf8");
    historyDocument = parseHistoryDocument(markdown);
    scoreDocument = parseScoreDocument(markdown);
  } catch (error) {
    const result = { ok: false, errors: [{ code: "structure", path: analysisPath, message: error.message }], computed: null };
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else console.error(`Priority check failed: ${error.message}`);
    process.exitCode = 2;
    return;
  }

  const historyResult = validateHistoryCheck(historyDocument.check);
  if (!historyResult.ok) {
    const failed = { ok: false, errors: historyResult.errors, computed: null };
    if (args.json) console.log(JSON.stringify(failed, null, 2));
    else {
      console.error("Historical application check failed:");
      for (const error of historyResult.errors) console.error(`- ${error.path}: ${error.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const result = validatePriorityScore(scoreDocument.score, scoreDocument.section);
  if (!result.ok) {
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else {
      console.error("Application priority check failed:");
      for (const error of result.errors) console.error(`- ${error.path}: ${error.message}`);
    }
    process.exitCode = 1;
    return;
  }

  let stateResult = { updated: false, warning: "" };
  if (args.updateState) {
    try {
      stateResult = await updateWorkflowState(
        analysisPath,
        scoreDocument.score,
        result.computed,
        historyDocument.check,
      );
    } catch (error) {
      const failed = {
        ...result,
        ok: false,
        errors: [{ code: "state", path: path.join(path.dirname(analysisPath), "workflow-state.json"), message: error.message }],
      };
      if (args.json) console.log(JSON.stringify(failed, null, 2));
      else console.error(`Priority score passed, but workflow state update failed: ${error.message}`);
      process.exitCode = 2;
      return;
    }
  }

  const output = { ...result, stateUpdated: stateResult.updated, warnings: stateResult.warning ? [stateResult.warning] : [] };
  if (args.json) console.log(JSON.stringify(output, null, 2));
  else {
    const score = result.computed;
    console.log(
      scoreDocument.score.version === 2
        ? `Application priority passed: E=${score.evidenceFit} S=${score.screenability} Fit=${score.candidateFit} FitTier=${score.fitTier} A=${score.strategicAlignment} ApplicationPriority=${score.applicationPriority} PriorityBand=${score.priorityBand} Action=${score.action}`
        : `Application priority passed: E=${score.evidenceFit} S=${score.screenability} A=${score.strategicAlignment} Priority=${score.priority} Tier=${score.tier} Action=${score.action}`,
    );
    console.log(
      historyDocument.check.matches.length > 0
        ? `Historical application check passed with explicit continue decision (${historyDocument.check.matches.length} match(es)).`
        : "Historical application check passed: no prior match.",
    );
    if (stateResult.updated) console.log("Updated workflow-state.json analysisScoring.");
    if (stateResult.warning) console.log(stateResult.warning);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();

export {
  DEDUCTION_POINTS,
  EVIDENCE_CREDITS,
  HARD_GATE_KEYS,
  computeAction,
  computeCandidateFit,
  computeFitTier,
  computeV2Action,
  parseHistoryDocument,
  parseScoreDocument,
  timeBudgetForAction,
  updateWorkflowState,
  validateHistoryCheck,
  validatePriorityScore,
};
