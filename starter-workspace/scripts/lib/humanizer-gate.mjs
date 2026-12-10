// Cover-letter Humanizer gate.
//
// Every cover letter must go through the humanizer skill after it is written and before it is
// rendered or exported. The skill runs in the agent, so a script cannot watch it run; what the
// script can do is refuse to render or export a letter whose current text has no recorded pass.
// The record is bound to the SHA-256 of cover-letter.md: any later edit makes the record stale
// and the pass has to be repeated.
import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export const STATE_FILE = "workflow-state.json";

export function hashLetter(markdown) {
  const normalized = String(markdown).replace(/\r\n/g, "\n").replace(/[ \t]+$/gm, "").trim();
  return createHash("sha256").update(normalized, "utf8").digest("hex");
}

async function readState(statePath) {
  try {
    const parsed = JSON.parse(await readFile(statePath, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error(`${STATE_FILE} could not be read: ${error.message}`);
  }
}

// Returns { enforced, ok, reason, sha256, record }. The gate is enforced for every letter that
// lives in an application folder (a folder with workflow-state.json).
export async function inspectHumanizerGate(markdownPath) {
  const statePath = path.join(path.dirname(markdownPath), STATE_FILE);
  const state = await readState(statePath);
  if (!state) return { enforced: false, ok: true, reason: "no workflow-state.json beside the letter" };

  const sha256 = hashLetter(await readFile(markdownPath, "utf8"));
  const record = state.coverLetterChecks && typeof state.coverLetterChecks === "object"
    ? state.coverLetterChecks.humanizer
    : null;
  if (!record || typeof record !== "object" || !record.sha256) {
    return { enforced: true, ok: false, sha256, record: null, reason: "no Humanizer pass is recorded for this letter" };
  }
  if (record.sha256 !== sha256) {
    return {
      enforced: true,
      ok: false,
      sha256,
      record,
      reason: `the letter changed after the Humanizer pass recorded on ${record.ranAt || "an unknown date"}`,
    };
  }
  return { enforced: true, ok: true, sha256, record, reason: "current text matches the recorded pass" };
}

export async function assertHumanizerGate(markdownPath) {
  const result = await inspectHumanizerGate(markdownPath);
  if (result.ok) return result;
  const relative = path.relative(process.cwd(), markdownPath) || markdownPath;
  throw new Error(
    `Humanizer gate: ${result.reason}. Invoke the humanizer skill on the letter body ` +
      "(templates/humanizer-resume-guardrails.md, plain-English mode), save the result, then run " +
      `npm run humanizer-gate -- stamp "${relative}" and try again. There is no flag to skip this gate.`,
  );
}

export async function stampHumanizerGate(markdownPath, { skill = "humanizer", note = "" } = {}) {
  const statePath = path.join(path.dirname(markdownPath), STATE_FILE);
  const state = await readState(statePath);
  if (!state) throw new Error(`No ${STATE_FILE} beside ${markdownPath}; the letter must be in an application folder.`);

  const sha256 = hashLetter(await readFile(markdownPath, "utf8"));
  const checks = state.coverLetterChecks && typeof state.coverLetterChecks === "object" ? state.coverLetterChecks : {};
  const record = { skill, ranAt: new Date().toISOString(), sha256, ...(note ? { note } : {}) };
  const next = { ...state, updatedAt: new Date().toISOString(), coverLetterChecks: { ...checks, humanizer: record } };
  const temporary = `${statePath}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  await rename(temporary, statePath);
  return record;
}
