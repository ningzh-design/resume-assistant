#!/usr/bin/env node
// Lookup table for site analytics: which application each utm_campaign value belongs
// to. Read-only. Join it with a GA4 / Umami export on the campaign column.

import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { portfolioLinks } from "./lib/portfolio-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COLUMNS = ["campaign", "applicationDate", "company", "role", "lane", "tier", "stage", "resumePdf", "taggedLinks"];

async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return null;
  }
}

export async function collectCampaigns(root = ROOT) {
  const applications = path.join(root, "applications");
  const rows = [];
  for (const folder of (await readdir(applications, { withFileTypes: true })).filter((entry) => entry.isDirectory())) {
    const directory = path.join(applications, folder.name);
    const state = await readJson(path.join(directory, "workflow-state.json"));
    if (!state) continue;
    const campaign = state.tracking?.portfolioUtm?.campaign;
    let taggedLinks = 0;
    if (state.outputs?.resumeHtml) {
      try {
        const html = await readFile(path.join(directory, state.outputs.resumeHtml), "utf8");
        taggedLinks = portfolioLinks(html).filter((url) => url.searchParams.get("utm_campaign") === folder.name).length;
      } catch {
        // resume not created yet
      }
    }
    if (!campaign && taggedLinks === 0) continue;
    rows.push({
      campaign: campaign || folder.name,
      applicationDate: state.applicationDate || folder.name.slice(0, 10),
      company: state.job?.company || "",
      role: state.job?.role || "",
      lane: state.triage?.lane || state.template?.lane || "",
      tier: state.triage?.tier || "",
      stage: state.stage || "",
      resumePdf: state.outputs?.resumePdf ? path.join("applications", folder.name, state.outputs.resumePdf) : "",
      taggedLinks,
    });
  }
  return rows.sort((a, b) => b.campaign.localeCompare(a.campaign));
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows) {
  return [COLUMNS.join(","), ...rows.map((row) => COLUMNS.map((key) => csvCell(row[key])).join(","))].join("\n") + "\n";
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(`Usage: npm run portfolio-campaigns [-- --csv <file>]

Lists every application whose resume carries portfolio links tagged with
utm_campaign=<folder name>, with company, role, lane, tier, stage and PDF.
In GA4 use Session campaign (Traffic acquisition); in Umami the UTM report.
--csv writes the table to a file for joining with an analytics export.`);
    return;
  }
  const rows = await collectCampaigns();
  const csvIndex = args.indexOf("--csv");
  if (csvIndex !== -1) {
    const out = path.resolve(args[csvIndex + 1] || "portfolio-campaigns.csv");
    await writeFile(out, toCsv(rows), "utf8");
    console.log(`Wrote ${rows.length} campaign(s) to ${out}`);
    return;
  }
  if (rows.length === 0) {
    console.log("No tagged applications yet. New resumes are tagged by start-resume; older ones on their next export.");
    return;
  }
  for (const row of rows) {
    console.log(`${row.campaign} | ${row.company} | ${row.role} | ${row.tier || "-"} | ${row.stage} | links ${row.taggedLinks}`);
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
