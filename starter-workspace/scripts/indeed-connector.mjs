#!/usr/bin/env node
// Shared ledger for the Indeed connector (Claude's search_jobs / get_job_details tools).
//
// Indeed limits the connector per account, across every Claude session. Once
// the account is limited, every further call is refused for a long time (in
// observed lockouts still refused after 92 minutes and 60+ retries), although
// each error says "Try again in N seconds". Retrying is useless, and sessions
// cannot see each other's calls. This ledger lets every session see the calls already spent
// and a lockout another session ran into.
//
// It stores timestamps and counts only, never search results.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const LEDGER_PATH = path.join(ROOT, ".tmp", "indeed-connector.json");

export const WINDOW_HOURS = 24; // calls older than this no longer count
export const DAILY_BUDGET = 24; // smallest number of calls a fresh account allowed before a lockout was 26
export const ROUND_BUDGET = 8; // search_jobs calls for one search round
export const LOCK_HOURS = 3; // wait after a refusal before one probe call

const HOUR = 3_600_000;

export function readLedger(ledgerPath = LEDGER_PATH) {
  try {
    const data = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
    return { calls: Array.isArray(data.calls) ? data.calls : [], limitedAt: data.limitedAt ?? null };
  } catch {
    return { calls: [], limitedAt: null };
  }
}

function writeLedger(ledger, ledgerPath) {
  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
  fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
}

export function status(ledgerPath = LEDGER_PATH, now = new Date()) {
  const ledger = readLedger(ledgerPath);
  const since = now.getTime() - WINDOW_HOURS * HOUR;
  const used = ledger.calls
    .filter((call) => Date.parse(call.at) > since)
    .reduce((sum, call) => sum + call.count, 0);
  const limitedAt = ledger.limitedAt ? Date.parse(ledger.limitedAt) : NaN;
  const lockedUntil = Number.isFinite(limitedAt) ? limitedAt + LOCK_HOURS * HOUR : 0;
  const locked = lockedUntil > now.getTime();
  const remaining = Math.max(0, DAILY_BUDGET - used);
  let allowed;
  let advice;
  if (locked) {
    allowed = 0;
    advice = `Locked: Indeed refused a call at ${ledger.limitedAt}. Make no connector calls before ${new Date(lockedUntil).toISOString()}. Use the alert emails (Route 2) for Indeed coverage in this round.`;
  } else if (remaining === 0) {
    // The budget is this ledger's own caution, not Indeed's rule, so one probe is still allowed.
    allowed = 1;
    advice = `The ${WINDOW_HOURS}-hour budget is spent. At most one search_jobs call as a probe; if it is refused, run "log --limited" and stop. Use the alert emails (Route 2) for the rest.`;
  } else if (Number.isFinite(limitedAt)) {
    allowed = Math.min(ROUND_BUDGET, remaining);
    advice = `The last lockout has passed. Send one search_jobs call first; if it is refused, run "log --limited" and stop. Otherwise up to ${allowed} calls, one at a time.`;
  } else {
    allowed = Math.min(ROUND_BUDGET, remaining);
    advice = `Up to ${allowed} search_jobs calls, one at a time.`;
  }
  return {
    locked,
    lockedUntil: locked ? new Date(lockedUntil).toISOString() : null,
    lastLimitedAt: ledger.limitedAt,
    usedLast24h: used,
    dailyBudget: DAILY_BUDGET,
    allowedThisRound: allowed,
    advice,
  };
}

export function logCalls(count, ledgerPath = LEDGER_PATH, now = new Date()) {
  const ledger = readLedger(ledgerPath);
  const since = now.getTime() - 7 * 24 * HOUR;
  ledger.calls = ledger.calls.filter((call) => Date.parse(call.at) > since);
  ledger.calls.push({ at: now.toISOString(), count });
  writeLedger(ledger, ledgerPath);
  return status(ledgerPath, now);
}

export function logLimited(ledgerPath = LEDGER_PATH, now = new Date()) {
  const ledger = readLedger(ledgerPath);
  ledger.limitedAt = now.toISOString();
  writeLedger(ledger, ledgerPath);
  return status(ledgerPath, now);
}

const HELP = `Indeed connector ledger (shared by all Claude sessions in this workspace)

  npm run indeed-connector -- status          Before any connector call: is the account locked, how many calls are left
  npm run indeed-connector -- log --ok <n>    After n successful search_jobs / get_job_details calls
  npm run indeed-connector -- log --limited   After a "Rate limit exceeded" answer: stop calling, do not retry

Rules: one call at a time (never in parallel); at most ${ROUND_BUDGET} search_jobs calls per round and
${DAILY_BUDGET} calls in ${WINDOW_HOURS} hours; read postings in the browser instead of get_job_details;
after a refusal make no call for ${LOCK_HOURS} hours, then one probe.`;

function main(argv) {
  const [command, flag, value] = argv;
  if (command === "status") return console.log(JSON.stringify(status(), null, 2));
  if (command === "log" && flag === "--limited") return console.log(JSON.stringify(logLimited(), null, 2));
  if (command === "log" && flag === "--ok") {
    const count = Number(value);
    if (!Number.isInteger(count) || count < 1) {
      console.error("log --ok needs a positive whole number of calls");
      process.exit(2);
    }
    return console.log(JSON.stringify(logCalls(count), null, 2));
  }
  console.log(HELP);
  if (command && command !== "help" && command !== "--help") process.exit(2);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
