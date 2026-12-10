import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { DAILY_BUDGET, LOCK_HOURS, ROUND_BUDGET, logCalls, logLimited, status } from "../scripts/indeed-connector.mjs";

const HOUR = 3_600_000;
const tmpLedger = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "indeed-connector-")), "ledger.json");

test("an empty ledger allows one round", () => {
  const result = status(tmpLedger(), new Date("2026-11-12T12:00:00Z"));
  assert.equal(result.locked, false);
  assert.equal(result.usedLast24h, 0);
  assert.equal(result.allowedThisRound, ROUND_BUDGET);
});

test("calls count for 24 hours and cap the round", () => {
  const ledger = tmpLedger();
  const start = new Date("2026-11-12T12:00:00Z");
  logCalls(DAILY_BUDGET - 3, ledger, start);
  assert.equal(status(ledger, new Date(start.getTime() + HOUR)).allowedThisRound, 3);
  logCalls(3, ledger, new Date(start.getTime() + HOUR));
  assert.equal(status(ledger, new Date(start.getTime() + 2 * HOUR)).allowedThisRound, 1); // one probe only
  assert.equal(status(ledger, new Date(start.getTime() + 26 * HOUR)).usedLast24h, 0);
});

test("a refusal locks every session, then allows a probe", () => {
  const ledger = tmpLedger();
  const at = new Date("2026-11-12T21:08:00Z");
  const locked = logLimited(ledger, at);
  assert.equal(locked.locked, true);
  assert.equal(locked.allowedThisRound, 0);
  assert.equal(locked.lockedUntil, new Date(at.getTime() + LOCK_HOURS * HOUR).toISOString());
  const later = status(ledger, new Date(at.getTime() + (LOCK_HOURS + 1) * HOUR));
  assert.equal(later.locked, false);
  assert.match(later.advice, /one search_jobs call first/);
});
