import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  ageBucket,
  buildRecords,
  classifyOutcome,
  inferLane,
  normalizeChannel,
  parseApplicationLog,
  renderMarkdown,
  summarize,
} from "../scripts/funnel.mjs";

const HEADER =
  "| ID | Application Date | Company | Role | Location | Work Arrangement | Salary Range | Job URL | Job Content Summary | Resume PDF | Application Method | Application Status | Follow-up Notes | Recruiter Feedback | Result | Last Updated | Updated By |";
const DIVIDER = `|${" --- |".repeat(17)}`;

function row(values) {
  return `| ${values.join(" | ")} |`;
}

const LOG = [
  "# Resume Application Log",
  "",
  "| ID | Company | Role | Closed-page evidence |",
  "| --- | --- | --- | --- |",
  "| 1 | Other table | Ignored | yes |",
  "",
  HEADER,
  DIVIDER,
  row(["1", "2026-08-06", "FlowMind", "Marketing Coordinator", "Victoria", "Hybrid", "-", "https://x", "Marketing", "applications/2026-08-06-flowmind/resume.pdf", "Online (Rippling)", "Rejected", "A 15-minute screening call invitation arrived the same day.", "-", "Rejected", "2026-08-20", "Codex"]),
  row(["2", "2026-07-08", "Vertex Lab", "Product Designer", "Toronto", "Hybrid", "-", "https://y", "Design", "applications/2026-07-08-vertex-lab/resume.pdf", "Direct application", "Submitted", "Selected interview candidates would be contacted later; this was not an interview invitation.", "-", "-", "2026-07-08", "Codex"]),
  row(["3", "2026-08-19", "ScaleWorks", "AI Product Designer", "Toronto", "Remote", "-", "https://z", "AI", "-", "Indeed Apply", "Rejected", "Invited to answer asynchronous screening questions.", "-", "Rejected", "2026-09-24", "Codex"]),
  row(["4", "2026-09-10", "Summit IP", "IP Analyst", "Calgary", "Onsite", "-", "https://w", "IP", "applications/2026-09-10-summit-ip/resume.pdf", "Online (Workday)", "Assessment", "-", "-", "-", "2026-09-12", "User"]),
  row(["5", "2026-08-16", "Pixel Forge", "Jr. Product Designer, Web", "London", "Onsite", "-", "https://v", "Web", "-", "Online", "Rejected", "The application was not shortlisted.", "-", "Rejected", "2026-08-20", "Codex"]),
  "",
  "After the table.",
].join("\n");

test("parseApplicationLog reads only the main application table", () => {
  const rows = parseApplicationLog(LOG);
  assert.equal(rows.length, 5);
  assert.equal(rows[0].Company, "FlowMind");
  assert.equal(rows[3]["Application Status"], "Assessment");
});

test("advance detection uses status and notes, and respects explicit negations", () => {
  const rows = parseApplicationLog(LOG);
  assert.deepEqual(rows.map((item) => classifyOutcome(item).advanced), [true, false, true, true, false]);
  assert.deepEqual(rows.map((item) => classifyOutcome(item).rejected), [true, false, true, false, true]);
});

test("lane inference and channel normalization cover the four lanes", () => {
  assert.equal(inferLane("Patent Analyst"), "ip-analysis");
  assert.equal(inferLane("Learning Experience Designer"), "learning-content");
  assert.equal(inferLane("AI Designer"), "ai-product");
  assert.equal(inferLane("Junior UX/UI Designer"), "ai-product");
  assert.equal(inferLane("Graphic Designer"), "design-comms");
  assert.equal(inferLane("Digital Communications & Design Coordinator"), "design-comms");
  assert.equal(inferLane("Quality Control Specialist"), "other");
  assert.equal(normalizeChannel("Indeed Apply"), "indeed-apply");
  assert.equal(normalizeChannel("LinkedIn Easy Apply"), "linkedin-easy-apply");
  assert.equal(normalizeChannel("Online (Workday)"), "company-ats");
  assert.equal(normalizeChannel("Online (Workday)", "referral"), "referral");
  assert.equal(ageBucket(2), "0–3 days");
  assert.equal(ageBucket(7), "4–10 days");
  assert.equal(ageBucket(30), "11+ days");
  assert.equal(ageBucket(null), "unknown");
});

test("buildRecords prefers triage data from workflow-state.json", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "funnel-"));
  try {
    await writeFile(path.join(root, "application-log.md"), LOG, "utf8");
    const folder = path.join(root, "applications", "2026-09-10-summit-ip");
    await mkdir(folder, { recursive: true });
    await writeFile(
      path.join(folder, "workflow-state.json"),
      JSON.stringify({ triage: { lane: "ip-analysis", tier: "A" }, tracking: { postingAgeDays: 2, plannedChannel: "company-ats", warmContact: "messaged" } }),
      "utf8",
    );
    const records = await buildRecords({ root });
    const summit = records.find((record) => record.company === "Summit IP");
    assert.equal(summit.lane, "ip-analysis");
    assert.equal(summit.laneSource, "triage");
    assert.equal(summit.tier, "A");
    assert.equal(summit.postingAge, "0–3 days");
    assert.equal(summit.warmContact, "messaged");
    const byLane = summarize(records, "lane");
    assert.equal(byLane.find((group) => group.name === "ai-product").n, 3);
    const markdown = renderMarkdown(records);
    assert.match(markdown, /Confirmed applications: 5; ever advanced .*: 3 \(60%\)/);
    assert.match(markdown, /## By channel/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
