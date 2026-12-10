import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  classifyIndeedError,
  fetchIndeedJobs,
  matchesRecency,
  normalizeIndeedJob,
  parseCliArgs,
  readIndeedCooldown,
  runAlerts,
  writeIndeedCooldown,
} from "../scripts/search-linkedin-jobs.mjs";
import { decodeQuotedPrintable, extractJobsFromFile, identifyJobLink } from "../scripts/job-alerts.mjs";

const searchScript = new URL("../scripts/search-linkedin-jobs.mjs", import.meta.url);
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");

test("Indeed 403 and 429 responses are classified, not reported as generic failures", async () => {
  assert.equal(classifyIndeedError("[ERROR] Indeed API error: Request failed with status code 403"), "INDEED_BLOCKED");
  assert.equal(classifyIndeedError("Indeed API error: Request failed with status code 429"), "INDEED_RATE_LIMITED");
  assert.equal(classifyIndeedError("Indeed API error: getaddrinfo ENOTFOUND apis.indeed.com"), "INDEED_API_FAILED");
  const options = parseCliArgs(["search", "-l", "Canada", "-q", "Figma", "--limit", "1"]);
  await assert.rejects(
    fetchIndeedJobs(options, async () => ({ stdout: "[]", stderr: "[ERROR] Indeed API error: Request failed with status code 403" })),
    { code: "INDEED_BLOCKED" },
  );
});

test("Indeed dates are day-level so the default seven-day window keeps fresh jobs", () => {
  const job = normalizeIndeedJob({ id: "in-1", title: "Designer", jobUrl: "https://ca.indeed.com/viewjob?jk=1", datePosted: "2026-09-24T14:05:00.000Z" });
  assert.equal(job.date, "2026-09-24");
  assert.equal(matchesRecency("2026-09-24T14:05:00.000Z", 7, new Date("2026-09-25T12:00:00Z")), true);
  assert.equal(matchesRecency("2026-09-01", 7, new Date("2026-09-25T12:00:00Z")), false);
});

test("--sources validates its list and marks an explicit choice", () => {
  const defaults = parseCliArgs(["search", "-l", "Canada"]);
  assert.deepEqual(defaults.sources, ["linkedin", "indeed"]);
  assert.equal(defaults.sourcesExplicit, false);
  const linkedinOnly = parseCliArgs(["search", "-l", "Canada", "--sources", "linkedin"]);
  assert.deepEqual(linkedinOnly.sources, ["linkedin"]);
  assert.equal(linkedinOnly.sourcesExplicit, true);
  assert.throws(() => parseCliArgs(["search", "-l", "Canada", "--sources", "glassdoor"]), { code: "BAD_ARG" });
});

test("cooldown marker expires and records only a code and times", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "indeed-cooldown-"));
  try {
    const statusPath = path.join(directory, "indeed-status.json");
    const now = new Date("2026-09-25T12:00:00Z");
    writeIndeedCooldown("INDEED_BLOCKED", statusPath, now);
    const status = JSON.parse(await readFile(statusPath, "utf8"));
    assert.deepEqual(Object.keys(status).sort(), ["at", "code", "until"]);
    assert.equal(readIndeedCooldown(statusPath, new Date("2026-09-26T11:00:00Z")).code, "INDEED_BLOCKED");
    assert.equal(readIndeedCooldown(statusPath, new Date("2026-09-26T13:00:00Z")), null);
    assert.equal(writeIndeedCooldown("INDEED_API_FAILED", statusPath, now), null);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

function runSearchChild(script, statusPath) {
  return spawnSync(process.execPath, ["--input-type=module", "-e", `
    import { runSearch, parseCliArgs } from ${JSON.stringify(searchScript.href)};
    const [statusPath, argsJson, mode] = process.argv.slice(1);
    let indeedCalls = 0;
    try {
      const payload = await runSearch(parseCliArgs(JSON.parse(argsJson)), {
        indeedStatusPath: statusPath,
        linkedin: async () => {
          if (mode === 'linkedin-fails') throw Object.assign(new Error('fetch failed'), { code: 'ENOTFOUND' });
          return [{ id: 'li-1', source: 'linkedin', title: 'Designer', url: 'https://www.linkedin.com/jobs/view/12345678', date: null }];
        },
        indeed: async () => {
          indeedCalls += 1;
          throw Object.assign(new Error('Indeed API error: Request failed with status code 403'), { code: 'INDEED_BLOCKED' });
        },
      });
      console.error(JSON.stringify({ indeedCalls }));
    } catch (error) {
      console.log(JSON.stringify({ thrown: error.code, indeedCalls }));
    }
  `, statusPath, JSON.stringify(script.args), script.mode ?? ""], {
    encoding: "utf8",
    env: { ...process.env, CODEX_SANDBOX: "" },
    timeout: 10000,
  });
}

test("a 403 keeps LinkedIn results, explains the block, and skips Indeed on the next run", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "indeed-run-"));
  try {
    const statusPath = path.join(directory, "indeed-status.json");
    const args = ["search", "-l", "Canada", "--limit", "5", "--jobage", "0", "--format", "json", "--log", path.join(directory, "none.md")];

    const first = runSearchChild({ args }, statusPath);
    assert.equal(first.status, 0, first.stderr);
    const firstPayload = JSON.parse(first.stdout);
    assert.equal(firstPayload.meta.status, "partial");
    assert.equal(firstPayload.meta.sourceStats.indeed.status, "failed");
    assert.equal(firstPayload.meta.warnings[0].code, "INDEED_BLOCKED");
    assert.match(firstPayload.meta.warnings[0].help, /alerts/);
    assert.equal(firstPayload.results[0].id, "li-1");
    assert.equal(JSON.parse(await readFile(statusPath, "utf8")).code, "INDEED_BLOCKED");

    const second = runSearchChild({ args }, statusPath);
    const secondPayload = JSON.parse(second.stdout);
    assert.equal(secondPayload.meta.sourceStats.indeed.status, "skipped-blocked");
    assert.equal(secondPayload.meta.indeedCooldown.code, "INDEED_BLOCKED");
    assert.match(second.stderr, /"indeedCalls":0/);

    const forced = runSearchChild({ args: [...args, "--sources", "linkedin,indeed"] }, statusPath);
    assert.match(forced.stderr, /"indeedCalls":1/);

    const bothDown = runSearchChild({ args, mode: "linkedin-fails" }, statusPath);
    assert.equal(JSON.parse(bothDown.stdout).thrown, "SOURCE_FAILED");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("job links are recognised through tracking redirects", () => {
  assert.deepEqual(identifyJobLink("https://ca.indeed.com/rc/clk/dl?jk=0123456789ABCDEF&from=ja"), {
    source: "indeed",
    key: "0123456789abcdef",
    url: "https://ca.indeed.com/viewjob?jk=0123456789abcdef",
  });
  assert.equal(
    identifyJobLink("https://cts.indeed.com/v3/x?url=https%3A%2F%2Fca.indeed.com%2Fpagead%2Fclk%3Fjk%3Dabcdef0123456789").key,
    "abcdef0123456789",
  );
  assert.equal(identifyJobLink("https://www.linkedin.com/comm/jobs/view/4471234567/?trackingId=x").key, "4471234567");
  assert.equal(identifyJobLink("https://ca.indeed.com/jobs?q=designer"), null);
  assert.equal(decodeQuotedPrintable("jk=3D23=\nab caf=C3=A9"), "jk=23ab café");
});

test("saved Indeed alert emails yield deduplicated jobs with title, company and location", () => {
  const jobs = extractJobsFromFile(path.join(FIXTURES, "indeed-alert.eml"));
  assert.deepEqual(
    jobs.map((job) => [job.source, job.title, job.company, job.location, job.date]),
    [
      ["indeed", "Junior UX Designer", "Skyline Staffing", "Toronto, ON", "2026-09-24"],
      ["indeed", "Graphic Designer", "Acme Print Co.", "Vancouver, BC", "2026-09-24"],
      ["linkedin", "Product Designer", "Example Commerce", "Canada (Remote)", "2026-09-24"],
    ],
  );
  const textJobs = extractJobsFromFile(path.join(FIXTURES, "indeed-alert.txt"));
  assert.equal(textJobs.length, 1);
  assert.equal(textJobs[0].url, "https://ca.indeed.com/viewjob?jk=abcdef0123456789");
});

test("alerts command checks the application log and never needs the network", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "alerts-"));
  try {
    const logPath = path.join(directory, "application-log.md");
    await writeFile(
      logPath,
      [
        "| ID | Application Date | Company | Role | Location | Work Arrangement | Salary Range | Job URL | Job Content Summary | Resume PDF | Application Method | Application Status | Follow-up Notes | Recruiter Feedback | Result | Last Updated | Updated By |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        "| 1 | 2026-09-16 | Skyline Staffing | Junior UX Designer | Toronto | Hybrid | - | https://ca.indeed.com/viewjob?jk=0123456789abcdef | UX | - | Indeed Apply | Submitted | - | - | - | 2026-09-16 | User |",
      ].join("\n"),
      "utf8",
    );
    let output = "";
    const code = await runAlerts([path.join(FIXTURES, "indeed-alert.eml")], { logPath, write: (text) => { output += text; } });
    assert.equal(code, 0);
    const payload = JSON.parse(output);
    assert.equal(payload.meta.source, "alert-email");
    assert.deepEqual(payload.results.map((job) => job.title).sort(), ["Graphic Designer", "Product Designer"]);
    assert.equal(payload.appliedCandidates[0].title, "Junior UX Designer");

    const env = { ...process.env, CODEX_SANDBOX: "seatbelt", CODEX_SANDBOX_NETWORK_DISABLED: "1" };
    const child = spawnSync(process.execPath, [fileURLToPath(searchScript), "alerts", path.join(FIXTURES, "indeed-alert.txt"), "--format", "plain"], { encoding: "utf8", env, timeout: 5000 });
    assert.equal(child.status, 0, child.stderr);
    assert.match(child.stdout, /\[indeed alert\]/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
