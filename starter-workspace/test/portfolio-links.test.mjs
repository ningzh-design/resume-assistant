import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { tagPortfolioLinksIfNeeded } from "../scripts/export-resume-pdf.mjs";
import { portfolioLinks, tagPortfolioLinks, tagUrl } from "../scripts/lib/portfolio-links.mjs";
import { collectCampaigns, toCsv } from "../scripts/portfolio-campaigns.mjs";
import { normalizeWorkspaceConfig } from "../scripts/lib/workspace-config.mjs";

// Portfolio and project hosts come from a test config, not the shipped workspace.config.json.
process.env.RESUME_WORKSPACE_CONFIG = fileURLToPath(new URL("./fixtures/workspace.config.json", import.meta.url));

const HTML = `<a href="https://alexmorgan.example">alexmorgan.example</a>
<a href="https://alexmorgan.example/caption-studio#top">Caption Studio</a>
<a href="https://www.linkedin.com/in/alex-morgan-example/">Alex Morgan</a>
<a href="mailto:alex.morgan@example.com">alex.morgan@example.com</a>`;

test("only portfolio links are tagged, with the link position as utm_content", () => {
  const { html, count } = tagPortfolioLinks(HTML, { campaign: "2026-09-26-acme-designer" });
  assert.equal(count, 2);
  assert.match(html, /href="https:\/\/alexmorgan\.example\/\?utm_source=resume&amp;utm_medium=pdf&amp;utm_campaign=2026-09-26-acme-designer&amp;utm_content=portfolio">alexmorgan\.example<\/a>/);
  assert.match(html, /caption-studio\?utm_source=resume&amp;utm_medium=pdf&amp;utm_campaign=2026-09-26-acme-designer&amp;utm_content=caption-studio#top"/);
  assert.match(html, /href="https:\/\/www\.linkedin\.com\/in\/alex-morgan-example\/"/);
  assert.match(html, /href="mailto:alex\.morgan@example\.com"/);
});

test("tagging again replaces the old campaign instead of stacking parameters", () => {
  const once = tagPortfolioLinks(HTML, { campaign: "old-folder" }).html;
  const twice = tagPortfolioLinks(once, { campaign: "new-folder", source: "cover-letter" }).html;
  const [root] = portfolioLinks(twice);
  assert.equal(root.searchParams.getAll("utm_campaign").join(), "new-folder");
  assert.equal(root.searchParams.get("utm_source"), "cover-letter");
  assert.equal(tagUrl("https://example.com/x", { campaign: "c" }), "https://example.com/x");
});

test("own project sites are tagged with the project name as utm_content", () => {
  const tidepool = new URL(tagUrl("https://tidepool.example", { campaign: "c" }));
  assert.equal(tidepool.searchParams.get("utm_content"), "tidepool-site");
  assert.equal(tidepool.searchParams.get("utm_campaign"), "c");
  const captions = new URL(tagUrl("https://www.captionstudio.example/pricing/", { campaign: "c" }));
  assert.equal(captions.searchParams.get("utm_content"), "caption-studio-site-pricing");
});

test("tracked hosts can be passed in; with none configured nothing is tagged", () => {
  const config = normalizeWorkspaceConfig({ portfolio: { hosts: ["Portfolio.Example"], projectHosts: { "app.example": "app-site" } } });
  const { html, count } = tagPortfolioLinks('<a href="https://portfolio.example/work">w</a><a href="https://app.example">a</a><a href="https://alexmorgan.example">x</a>', { campaign: "c", config });
  assert.equal(count, 2);
  assert.match(html, /portfolio\.example\/work\?[^"]*utm_content=work"/);
  assert.match(html, /app\.example\/\?[^"]*utm_content=app-site"/);
  assert.match(html, /href="https:\/\/alexmorgan\.example"/);
  assert.equal(portfolioLinks(html, config).length, 2);

  const none = normalizeWorkspaceConfig({});
  assert.equal(tagPortfolioLinks(HTML, { campaign: "c", config: none }).count, 0);
  assert.deepEqual(portfolioLinks(HTML, none), []);
});

test("export tags application files and records the campaign; other files are left alone", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "portfolio-links-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const folder = path.join(root, "applications", "2026-09-26-acme-designer");
  await mkdir(folder, { recursive: true });
  const htmlPath = path.join(folder, "resume.html");
  await writeFile(htmlPath, HTML, "utf8");
  await writeFile(path.join(folder, "workflow-state.json"), JSON.stringify({ job: { company: "Acme", role: "Designer" }, stage: "resume-drafted", outputs: { resumeHtml: "resume.html" } }), "utf8");

  const result = await tagPortfolioLinksIfNeeded(htmlPath, "resume");
  assert.equal(result.tagged, 2);
  const state = JSON.parse(await readFile(path.join(folder, "workflow-state.json"), "utf8"));
  assert.deepEqual(state.tracking.portfolioUtm, { source: "resume", medium: "pdf", campaign: "2026-09-26-acme-designer" });
  assert.equal((await tagPortfolioLinksIfNeeded(htmlPath, "resume")).changed, false);

  const rows = await collectCampaigns(root);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].taggedLinks, 2);
  assert.match(toCsv(rows), /^campaign,applicationDate,company,role/);

  const outside = path.join(root, "base", "index.html");
  await mkdir(path.dirname(outside), { recursive: true });
  await writeFile(outside, HTML, "utf8");
  assert.equal((await tagPortfolioLinksIfNeeded(outside, "resume")).tagged, 0);
  assert.equal(await readFile(outside, "utf8"), HTML);
});
