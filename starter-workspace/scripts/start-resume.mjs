#!/usr/bin/env node
// Copy the lane base resume chosen at triage into an application folder,
// using the standard "{Name}-{Role}-{Company}.html" filename.

import { copyFile, readFile, stat, writeFile, mkdtemp, rename, rm } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { LANES } from "./triage.mjs";
import { campaignForFolder, tagPortfolioLinks } from "./lib/portfolio-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export function laneBasePath(lane, root = ROOT) {
  return path.join(root, "base", "lanes", lane);
}

export function cleanComponent(value) {
  return String(value || "")
    .replace(/[\\/:*?"<>|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resumeFileName({ name, role, company }) {
  return `${cleanComponent(name)}-${cleanComponent(role)}-${cleanComponent(company)}.html`;
}

export function retitle(html, { name, role }) {
  return html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(name)} - ${escapeHtml(role)} Resume</title>`);
}

function escapeHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function startResume(folder, { lane: laneOverride = "", force = false, root = ROOT } = {}) {
  const folderPath = path.resolve(root, folder);
  const statePath = path.join(folderPath, "workflow-state.json");
  const state = JSON.parse(await readFile(statePath, "utf8"));

  const lane = laneOverride || state?.triage?.lane || state?.template?.lane || "";
  if (!Object.hasOwn(LANES, lane)) {
    throw new Error(`No lane recorded. Run triage first or pass --lane (${Object.keys(LANES).join(", ")}).`);
  }
  if (!force && state?.triage && state.triage.status !== "complete") {
    throw new Error("Triage is still pending. Run npm run triage -- <job-analysis.md> --update-state first.");
  }
  if (!force && state?.triage?.tier === "skip") {
    throw new Error("Triage tier is skip. Do not prepare materials unless the user explicitly overrides (then use --force).");
  }

  const baseDir = laneBasePath(lane, root);
  const baseHtml = await readFile(path.join(baseDir, "index.html"), "utf8");
  const nameMatch = /<h1>([^<]+)<\/h1>/.exec(baseHtml);
  const name = nameMatch ? nameMatch[1].trim() : "Resume";
  const role = state?.job?.role || "Role";
  const company = state?.job?.company || "Company";
  const fileName = resumeFileName({ name, role, company });
  const target = path.join(folderPath, fileName);
  const targetCss = path.join(folderPath, "styles.css");

  if (!force && (await exists(target))) {
    throw new Error(`${fileName} already exists. Edit it in place, or pass --force to replace it with the lane base.`);
  }

  // Tag portfolio links with this application's campaign so its PDF is traceable in analytics.
  const portfolioUtm = { source: "resume", medium: "pdf", campaign: campaignForFolder(folderPath) };
  const tagged = tagPortfolioLinks(retitle(baseHtml, { name, role }), portfolioUtm);
  await writeFile(target, tagged.html, "utf8");
  if (force || !(await exists(targetCss))) {
    await copyFile(path.join(baseDir, "styles.css"), targetCss);
  }

  const next = {
    ...state,
    updatedAt: new Date().toISOString(),
    template: { ...(state.template || {}), lane, resumeMode: "default", resumePages: 1 },
    tracking: { ...(state.tracking || {}), resumeVariant: lane, portfolioUtm },
    outputs: { ...(state.outputs || {}), resumeHtml: fileName, styles: "styles.css" },
  };
  const tempDirectory = await mkdtemp(path.join(folderPath, ".start-resume-"));
  try {
    const tempPath = path.join(tempDirectory, "workflow-state.json");
    await writeFile(tempPath, `${JSON.stringify(next, null, 2)}\n`, "utf8");
    await rename(tempPath, statePath);
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
  return { lane, fileName, target, campaign: portfolioUtm.campaign };
}

async function main() {
  const argv = process.argv.slice(2);
  const args = { folder: "", lane: "", force: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") {
      console.log(`Usage: npm run start-resume -- <applications/folder> [--lane LANE] [--force]

Copies base/lanes/<lane>/index.html and styles.css into the folder as
"{Name}-{Role}-{Company}.html". The lane comes from triage unless --lane is given.
Lanes: ${Object.keys(LANES).join(", ")}`);
      return;
    }
    if (arg === "--force") args.force = true;
    else if (arg === "--lane") args.lane = argv[++index] || "";
    else if (arg.startsWith("--lane=")) args.lane = arg.slice(7);
    else if (!args.folder) args.folder = arg;
  }
  if (!args.folder) {
    console.error("Pass the application folder.");
    process.exitCode = 2;
    return;
  }
  try {
    const result = await startResume(args.folder, args);
    console.log(`Created ${path.relative(ROOT, result.target)} from base/lanes/${result.lane}/`);
    console.log(`Portfolio links tagged: utm_source=resume utm_medium=pdf utm_campaign=${result.campaign}`);
    console.log("Next: edit only what this job needs (header role, Q1–Q4 order/wording, 1–3 bullets), then run check-ats, verify-layout and export-pdf.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
