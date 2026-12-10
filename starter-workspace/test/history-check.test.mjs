import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  checkApplicationHistory,
  parseApplicationLog,
} from "../scripts/check-application-history.mjs";

const LOG = `# Resume Application Log

| ID | Application Date | Company | Role | Location | Work Arrangement | Salary Range | Job URL | Job Content Summary | Resume PDF | Application Method | Application Status | Follow-up Notes | Recruiter Feedback | Result | Last Updated | Updated By |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-06-24 | Brightline Technologies | Product Designer | Canada | Remote | $50,000 - $70,000 | https://www.linkedin.com/jobs/view/4407656187/?tracking=old | Product design | applications/old/resume.pdf | Online | Submitted | - | - | - | 2026-06-24 | User |
| 2 | 2026-06-26 | Acme Studio | UX Researcher | Toronto | Hybrid | Not disclosed | https://example.com/jobs/ux | Research | applications/acme/resume.pdf | Online | Rejected | - | - | Rejected | 2026-06-27 | User |
`;

const TEST_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function withLog(callback, markdown = LOG) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "resume-history-test-"));
  const logPath = path.join(directory, "application-log.md");
  await writeFile(logPath, markdown, "utf8");
  try {
    await callback(logPath);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("application log parser preserves the fields used for duplicate checks", () => {
  const rows = parseApplicationLog(LOG);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].Company, "Brightline Technologies");
  assert.equal(rows[0]["Application Status"], "Submitted");
});

test("different source URLs still match the same normalized company and role without writing the log", async () => {
  await withLog(async (logPath) => {
    const before = await readFile(logPath, "utf8");
    const result = await checkApplicationHistory({
      logPath,
      company: "Brightline Technologies",
      role: "Product Designer",
      currentSource: "https://recruiter.example/jobs/943",
      checkedAt: "2026-07-13",
    });
    const after = await readFile(logPath, "utf8");

    assert.equal(after, before, "history check must be read-only");
    assert.equal(result.status, "complete");
    assert.equal(result.matchType, "company-role");
    assert.equal(result.matches.length, 1);
    assert.equal(result.matches[0].status, "Submitted");
    assert.equal(result.requiresUserDecision, true);
    assert.equal(result.userDecision, "pending");
  });
});

test("tracking-only URL differences are classified as an exact URL match", async () => {
  await withLog(async (logPath) => {
    const result = await checkApplicationHistory({
      logPath,
      company: "Brightline Technologies",
      role: "Product Designer",
      currentSource: "https://www.linkedin.com/jobs/view/4407656187/?newTracking=1",
      checkedAt: "2026-07-13",
    });
    assert.equal(result.matchType, "exact-url");
    assert.equal(result.matches[0].matchType, "exact-url");
  });
});

test("unmatched company and role pass without a user decision", async () => {
  await withLog(async (logPath) => {
    const result = await checkApplicationHistory({
      logPath,
      company: "New Company",
      role: "Learning Designer",
      currentSource: "https://example.com/jobs/new",
      checkedAt: "2026-07-13",
    });
    assert.equal(result.matchType, "none");
    assert.deepEqual(result.matches, []);
    assert.equal(result.requiresUserDecision, false);
    assert.equal(result.userDecision, "not-required");
  });
});

test("Indeed job keys distinguish unrelated viewjob URLs while ignoring tracking parameters", async () => {
  const indeedLog = LOG.replace(
    "https://example.com/jobs/ux",
    "https://ca.indeed.com/viewjob?jk=old-job-key&from=share",
  );

  await withLog(async (logPath) => {
    const unrelated = await checkApplicationHistory({
      logPath,
      company: "Cedar Health Connect",
      role: "Social Media Coordinator",
      currentSource: "https://ca.indeed.com/viewjob?jk=new-job-key",
      checkedAt: "2026-08-18",
    });
    assert.equal(unrelated.matchType, "none");

    const sameJob = await checkApplicationHistory({
      logPath,
      company: "Different Company Name",
      role: "Different Role Name",
      currentSource: "https://ca.indeed.com/viewjob?jk=old-job-key&from=appshare",
      checkedAt: "2026-08-18",
    });
    assert.equal(sameJob.matchType, "exact-url");
  }, indeedLog);
});

async function writeFolder(root, name, job, extra = {}) {
  const directory = path.join(root, "applications", name);
  await mkdir(directory, { recursive: true });
  await writeFile(
    path.join(directory, "workflow-state.json"),
    JSON.stringify({ stage: "resume-exported", applicationDate: name.slice(0, 10), job, triage: { tier: "B" }, ...extra }),
  );
  return directory;
}

test("analysed folders and analysis-only records that the log does not cover are prior matches", async () => {
  await withLog(async (logPath) => {
    const root = path.dirname(logPath);
    await writeFolder(root, "2026-09-06-northwind-studio-jr-designer", {
      company: "NORTHWIND Studio", role: "Jr. Designer", source: "https://www.northwindstudio.example/career/jr-designer",
    });
    const current = await writeFolder(root, "2026-09-25-northwind-studio-jr-designer", {
      company: "NORTHWIND Studio", role: "Jr. Designer", source: "https://www.northwindstudio.example/career/jr-designer",
    });
    // Linked from the log's Resume PDF column: reported once, through the log row.
    await writeFolder(root, "acme", { company: "Acme Studio", role: "UX Researcher", source: "https://example.com/jobs/ux" });
    await mkdir(path.join(root, "applications", "analysis-only-records"), { recursive: true });
    await writeFile(
      path.join(root, "applications", "analysis-only-records", "2026-06-18-lumenpay-staff-product-designer.md"),
      "- Original job link: https://job-boards.greenhouse.io/lumenpay/jobs/7711523003\n- Company: Lumenpay\n- Job title: Staff Product Designer\n",
    );

    const repeat = await checkApplicationHistory({
      logPath, excludeFolder: current, company: "NORTHWIND Studio", role: "Jr. Designer",
      currentSource: "https://www.northwindstudio.example/career/jr-designer?utm_source=x", checkedAt: "2026-09-25",
    });
    assert.equal(repeat.matches.length, 1, "the current folder is excluded");
    assert.equal(repeat.matchType, "exact-url");
    assert.equal(repeat.matches[0].source, "folder");
    assert.equal(repeat.matches[0].applicationDate, "2026-09-06");
    assert.equal(repeat.matches[0].folder, path.relative(path.resolve(TEST_ROOT), path.join(root, "applications", "2026-09-06-northwind-studio-jr-designer")));
    assert.match(repeat.matches[0].status, /^Analysed \(stage resume-exported, Tier B\); not in application log$/);
    assert.equal(repeat.userDecision, "pending");

    const logged = await checkApplicationHistory({
      logPath, company: "Acme Studio", role: "UX Researcher", currentSource: "https://example.com/jobs/ux", checkedAt: "2026-09-25",
    });
    assert.deepEqual(logged.matches.map((match) => match.source), ["log"]);

    const record = await checkApplicationHistory({
      logPath, company: "Lumenpay", role: "Staff Product Designer", currentSource: "", checkedAt: "2026-09-25",
    });
    assert.equal(record.matchType, "company-role");
    assert.equal(record.matches[0].source, "analysis-record");
    assert.equal(record.matches[0].applicationDate, "2026-06-18");
  });
});

test("job IDs in the query string separate postings; a shared listing page needs the company", async () => {
  await withLog(async (logPath) => {
    const root = path.dirname(logPath);
    const adp = "https://workforcenow.adp.com/mascsr/default/mdf/recruitment/recruitment.html";
    await writeFolder(root, "2026-09-21-example-childrens-charity-website-coordinator", {
      company: "Example Childrens Charity", role: "Website Coordinator", source: `${adp}?cid=b15d&jobId=945850&source=LR`,
    });
    await writeFolder(root, "2026-07-27-maple-bites-social-media-content-creator", {
      company: "Maple Bites Inc", role: "Social Media Content Creator", source: "https://careers.pacificcoastcollege.example/myAccount/careerEmployment/postings.htm",
    });

    const otherAdpJob = await checkApplicationHistory({
      logPath, company: "Lakehead Media", role: "Digital Content Coordinator",
      currentSource: `${adp}?cid=4be0&jobId=598439&source=IN`, checkedAt: "2026-09-27",
    });
    assert.equal(otherAdpJob.matchType, "none");

    const sameAdpJob = await checkApplicationHistory({
      logPath, company: "Unknown company", role: "Coordinator",
      currentSource: `${adp}?jobId=945850&cid=b15d&source=IN`, checkedAt: "2026-09-27",
    });
    assert.equal(sameAdpJob.matchType, "exact-url");

    const sharedListing = await checkApplicationHistory({
      logPath, company: "Sunny Day Studio", role: "Virtual Assistant",
      currentSource: "https://careers.pacificcoastcollege.example/myAccount/careerEmployment/postings.htm", checkedAt: "2026-09-10",
    });
    assert.equal(sharedListing.matchType, "none");
  });
});
