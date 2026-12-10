#!/usr/bin/env node
// Structural check of the requirement inventory, evidence cards and resume plan in
// job-analysis.md (templates/evidence-analysis.md). It confirms the work was
// recorded and cross-referenced; it cannot judge whether an evidence choice is good.
// Files without an `<!-- evidence-analysis: N -->` marker (v1/v2 and early v3
// folders) are reported as legacy and not checked. Format 2 (2026-09-26) adds the
// entry structure: entry claims and a lead bullet that the other bullets build on.

import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import * as cheerio from "cheerio";
import { containsTerm, describeHeaderLocations, expectedHeaderLocation, isAllowedHeaderLocation, matchesExpectedHeaderLocation, quotedTerms } from "./lib/top-third.mjs";
import { loadWorkspaceConfig, restrictedLocationRegex } from "./lib/workspace-config.mjs";

export const ANALYSIS_MARKER = /<!--\s*evidence-analysis:\s*([12])\s*-->/;
export const LEVELS = Object.freeze(["Must", "Core", "Should", "Verify"]);
export const KINDS = Object.freeze(["capability", "eligibility", "application"]);
export const STRENGTHS = Object.freeze(["direct", "partial", "transferable", "gap"]);
export const BULLET_ACTIONS = Object.freeze(["keep", "rewrite", "new", "remove"]);
export const BULLET_ROLES = Object.freeze(["lead", "detail", "step", "quality", "result", "extension"]);
export const STAGES = Object.freeze(["analysis", "resume"]);
// Applications dated from this day must record the Top-Third Gate before export.
export const TOP_THIRD_GATE_FROM = "2026-12-03";

const PLACEHOLDER = /\bTODO\b/i;
const EMPTY_VALUE = /^(?:[—–-]+|none|n\/a)?(?:\s|$)/i;
const GENERIC_TAKEAWAY = [
  /^(?:it\s+)?(?:shows?|demonstrates?|highlights?|proves?|reflects?)\s+(?:my\s+|strong\s+|relevant\s+|good\s+)?(?:skills?|abilit(?:y|ies)|experience|capabilit(?:y|ies)|expertise|value|competence)\b/i,
];

export function extractSection(markdown, heading, level = 2) {
  const lines = markdown.split(/\r?\n/);
  const prefix = `${"#".repeat(level)} `;
  const start = lines.findIndex((line) => line.startsWith(prefix) && line.slice(prefix.length).trim().toLowerCase().startsWith(heading.toLowerCase()));
  if (start === -1) return null;
  const stop = new RegExp(`^#{1,${level}}\\s`);
  let end = start + 1;
  while (end < lines.length && !stop.test(lines[end])) end += 1;
  return lines.slice(start + 1, end).join("\n");
}

function splitCells(line) {
  const cells = [];
  let current = "";
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === "\\" && line[index + 1] === "|") {
      current += "|";
      index += 1;
    } else if (char === "|") {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  if (cells[0] === "") cells.shift();
  if (cells.at(-1) === "") cells.pop();
  return cells;
}

export function parseTable(text) {
  if (!text) return null;
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim().startsWith("|"));
  if (start === -1) return null;
  const tableLines = [];
  for (let index = start; index < lines.length && lines[index].trim().startsWith("|"); index += 1) {
    tableLines.push(lines[index].trim());
  }
  const headers = splitCells(tableLines[0]).map((cell) => cell.toLowerCase().replace(/\s+/g, " "));
  const rows = tableLines
    .slice(1)
    .filter((line) => !/^\|?[\s:|-]+\|?$/.test(line))
    .map((line) => splitCells(line));
  return { headers, rows };
}

function column(table, ...names) {
  return table.headers.findIndex((header) => names.some((name) => header.startsWith(name)));
}

function cell(row, index) {
  return index >= 0 ? (row[index] ?? "").trim() : "";
}

export function rowIds(text) {
  return [...new Set([...(text || "").matchAll(/\bR(\d+)\b/g)].map((match) => `R${match[1]}`))];
}

function isFilled(value) {
  return Boolean(value) && !PLACEHOLDER.test(value) && !EMPTY_VALUE.test(value.trim());
}

function normalizeChoice(value, allowed) {
  const found = allowed.find((option) => option.toLowerCase() === value.trim().toLowerCase());
  return found || null;
}

export function parseInventory(markdown) {
  const section = extractSection(markdown, "Requirement Inventory");
  if (section === null) return { section: null, rows: [], sectionsScanned: "" };
  const table = parseTable(section);
  const sectionsScanned = section.match(/^-\s*Sections scanned:\s*(.*)$/m)?.[1]?.trim() || "";
  if (!table) return { section, rows: [], sectionsScanned };
  const idCol = column(table, "id");
  const reqCol = column(table, "requirement");
  const whereCol = column(table, "where");
  const levelCol = column(table, "level");
  const kindCol = column(table, "kind");
  const rows = table.rows.map((row) => ({
    id: cell(row, idCol),
    requirement: cell(row, reqCol),
    where: cell(row, whereCol),
    levelRaw: cell(row, levelCol),
    kindRaw: cell(row, kindCol),
    level: normalizeChoice(cell(row, levelCol), LEVELS),
    kind: normalizeChoice(cell(row, kindCol), KINDS),
  }));
  return { section, rows, sectionsScanned };
}

export function parseCards(markdown) {
  const section = extractSection(markdown, "Evidence Analysis");
  if (section === null) return { section: null, cards: [] };
  const cards = [];
  let card = null;
  let field = null;
  for (const line of section.split(/\r?\n/)) {
    const heading = line.match(/^###\s+(.*)$/);
    if (heading) {
      const id = heading[1].match(/^(R\d+)\b/)?.[1];
      card = id ? { id, title: heading[1].trim(), fields: {}, candidates: [] } : null;
      if (card) cards.push(card);
      field = null;
      continue;
    }
    if (!card) continue;
    const top = line.match(/^-\s+([A-Za-z][A-Za-z ]*?):\s*(.*)$/);
    if (top) {
      field = top[1].trim().toLowerCase();
      card.fields[field] = top[2].trim();
      continue;
    }
    const sub = line.match(/^\s{2,}[-*]\s+(.+)$/);
    if (sub && field === "candidates") card.candidates.push(sub[1].trim());
  }
  return { section, cards };
}

export function parseCompactChecks(markdown) {
  const section = extractSection(markdown, "Evidence Analysis");
  const sub = section === null ? null : extractSection(section, "Compact Checks", 3);
  const table = parseTable(sub);
  if (!table) return [];
  const idCol = column(table, "id");
  const statusCol = column(table, "status");
  const evidenceCol = column(table, "evidence");
  const handledCol = column(table, "handled");
  return table.rows.map((row) => ({
    id: cell(row, idCol),
    status: cell(row, statusCol),
    evidence: cell(row, evidenceCol),
    handledBy: cell(row, handledCol),
  }));
}

export function parseResumePlan(markdown) {
  const section = extractSection(markdown, "Resume Plan");
  if (section === null) return { section: null, summary: null, notInSummary: "", bullets: null };
  // Searched in the whole file: a "## Cover Letter" section added inside the plan must not hide them.
  const summarySection = extractSection(markdown, "Summary Map", 3);
  const bulletSection = extractSection(markdown, "Entry And Bullet Plan", 3);
  const summaryTable = parseTable(summarySection);
  const bulletTable = parseTable(bulletSection);
  let summary = null;
  if (summaryTable) {
    const qCol = column(summaryTable, "q");
    const labelCol = column(summaryTable, "label");
    const coversCol = column(summaryTable, "covers");
    const proofCol = column(summaryTable, "capability", "proof");
    const evidenceCol = column(summaryTable, "evidence");
    const backedCol = column(summaryTable, "backed");
    summary = summaryTable.rows.map((row) => ({
      q: cell(row, qCol),
      label: cell(row, labelCol),
      covers: cell(row, coversCol),
      proof: cell(row, proofCol),
      evidence: cell(row, evidenceCol),
      backedBy: cell(row, backedCol),
    }));
  }
  let bullets = null;
  if (bulletTable) {
    const entryCol = column(bulletTable, "entry");
    const bCol = column(bulletTable, "b#", "bullet");
    const roleCol = column(bulletTable, "role");
    const buildsCol = column(bulletTable, "builds");
    const actionCol = column(bulletTable, "action");
    const coversCol = column(bulletTable, "covers");
    const takeawayCol = column(bulletTable, "reader takeaway", "takeaway");
    const evidenceCol = column(bulletTable, "evidence");
    bullets = bulletTable.rows.map((row) => ({
      entry: cell(row, entryCol),
      bullet: cell(row, bCol),
      roleRaw: cell(row, roleCol),
      role: normalizeChoice(cell(row, roleCol), BULLET_ROLES),
      buildsOn: cell(row, buildsCol),
      hasRoleColumn: roleCol >= 0,
      actionRaw: cell(row, actionCol),
      action: normalizeChoice(cell(row, actionCol), BULLET_ACTIONS),
      covers: cell(row, coversCol),
      takeaway: cell(row, takeawayCol),
      evidence: cell(row, evidenceCol),
    }));
  }
  const notInSummary = (summarySection || "").match(/^-\s*Not in summary:\s*(.*)$/m)?.[1]?.trim() || "";
  const knownNames = parseKnownNames((summarySection || "").match(/^-\s*Known names kept:\s*(.*)$/m)?.[1] || "");
  const entryClaims = new Map();
  for (const match of (bulletSection || "").matchAll(/^-\s*Entry claim\s*[·:-]\s*(.+?):\s*(.*)$/gm)) {
    entryClaims.set(entryKey(match[1]), match[2].trim());
  }
  return { section, summary, notInSummary, bullets, entryClaims, knownNames };
}

function parseKnownNames(line) {
  const value = line.trim();
  if (!value || /^none\b/i.test(value) || PLACEHOLDER.test(value)) return [];
  return value
    .split(/[;,]/)
    .map((part) => part.replace(/\(.*$/, "").replace(/\s+in\s+Q\d.*$/i, "").trim())
    .filter(Boolean);
}

const GENERIC_ORGANISATIONS = new Set(["Self-Employed", "Freelance", "Independent", "Personal Project", "Independent Project"]);

// Names of the units and projects behind the experience entries: the first part of
// each entry's meta line and any linked project name. These belong in the entries,
// not in the Profile or Summary of Qualifications (.private-rules.md).
export function entryNames(html) {
  const $ = cheerio.load(html);
  const root = $(".resume").first().length ? $(".resume").first() : $("body");
  const names = new Set();
  const add = (raw) => {
    for (let part of String(raw).split(/\s+for\s+|[()]/)) {
      part = part.replace(/\s+/g, " ").replace(/,?\s*(Co\.,?\s*Ltd\.?|Ltd\.?|Inc\.?|LLC|LLP)$/i, "").trim();
      if (!part || !/^[A-Z0-9]/.test(part) || GENERIC_ORGANISATIONS.has(part)) continue;
      names.add(part);
      const words = part.split(" ");
      if (words.length > 2 && /^[A-Za-z0-9]/.test(words[1])) names.add(words.slice(0, 2).join(" "));
      if (words.length > 1 && /[A-Z].*[A-Z]/.test(words[0]) && words[0].length >= 3) names.add(words[0]);
    }
  };
  root.find("section:not(.section-skills):not(.section-education):not(.section-certification) .entry").each((_, entry) => {
    const meta = $(entry).find(".entry-meta p").first();
    add(meta.text().split("|")[0]);
    meta.find("a").each((__, link) => add($(link).text().split("|")[0]));
  });
  return [...names];
}

// Restricted experience: experience entries the candidate keeps off the resume by
// default (.private-rules.md, Restricted Experience). An entry counts when its
// .entry-meta text matches restrictedExperience.locationPattern in
// workspace.config.json; an empty pattern turns the rule off. Education is not checked here.
export function restrictedEntries(html, config = loadWorkspaceConfig()) {
  const pattern = restrictedLocationRegex(config);
  if (!pattern) return [];
  const $ = cheerio.load(html);
  const root = $(".resume").first().length ? $(".resume").first() : $("body");
  const found = [];
  root.find("section:not(.section-skills):not(.section-education):not(.section-certification) .entry").each((_, entry) => {
    if (pattern.test($(entry).find(".entry-meta").text())) found.push($(entry).find("h3").first().text().trim());
  });
  return found;
}

export function summaryNameIssues(html, knownNames = []) {
  const $ = cheerio.load(html);
  const root = $(".resume").first().length ? $(".resume").first() : $("body");
  const allowed = knownNames.map((name) => name.toLowerCase());
  const names = entryNames(html).filter((name) => !allowed.some((known) => known.includes(name.toLowerCase()) || name.toLowerCase().includes(known)));
  const issues = [];
  const scan = (label, text) => {
    const found = names.filter((name) => new RegExp(`(^|[^A-Za-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9]|$)`).test(text));
    for (const name of found.filter((name) => !found.some((other) => other !== name && other.includes(name)))) {
      issues.push(`${label} names "${name}"; write the capability and its level there and leave project, client and employer names to the entries (or record a known-name exception).`);
    }
  };
  root.find(".summary").each((_, element) => scan("Profile", $(element).text()));
  root.find(".section-skills li").each((index, element) => scan(`Q${index + 1}`, $(element).text()));
  return issues;
}

function entryKey(name) {
  return (name || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function isWeakTakeaway(text) {
  const value = (text || "").trim();
  if (!isFilled(value)) return true;
  if (GENERIC_TAKEAWAY.some((pattern) => pattern.test(value))) return true;
  const words = value.split(/\s+/).filter(Boolean).length;
  // Scripts written without spaces between words are counted by character.
  const unspaced = (value.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length;
  return words < 6 && unspaced < 10;
}

function strengthOf(card) {
  const value = (card?.fields.strength || "").trim().toLowerCase();
  return STRENGTHS.find((strength) => value.startsWith(strength)) || null;
}

// "Restricted evidence: stronger (…)" or "only (…)": the card relies on restricted experience.
const RESTRICTED_USED = /^(?:stronger|only)\b/i;

export function requiresCard(row, tier) {
  if (row.kind !== "capability") return false;
  if (row.level === "Must" || row.level === "Core") return true;
  return tier === "A" && row.level === "Should";
}

export function countResumeBullets(html) {
  const $ = cheerio.load(html);
  const root = $(".resume").first().length ? $(".resume").first() : $("body");
  return root.find("section:not(.section-skills) .entry li").length;
}

export function validateAnalysis(markdown, { tier = "B", stage = "analysis", resumeBullets = null, resumeHtml = null, format = 2, lane = "", postingText = null, topThirdRequired = false, config = loadWorkspaceConfig() } = {}) {
  const errors = [];
  const warnings = [];
  const add = (where, message) => errors.push(`${where}: ${message}`);

  const inventory = parseInventory(markdown);
  if (inventory.section === null) {
    add("Requirement Inventory", "section is missing.");
    return { ok: false, errors, warnings, summary: null };
  }
  if (!isFilled(inventory.sectionsScanned)) {
    add("Requirement Inventory", "record the posting sections scanned (the whole posting, not only the requirements list).");
  }
  if (inventory.rows.length === 0) add("Requirement Inventory", "the table has no requirement rows.");

  const rows = new Map();
  for (const row of inventory.rows) {
    const where = `Requirement Inventory ${row.id || "(row without ID)"}`;
    if (!/^R\d+$/.test(row.id)) {
      add(where, "IDs must look like R1, R2 …");
      continue;
    }
    if (rows.has(row.id)) add(where, "duplicate ID.");
    rows.set(row.id, row);
    if (!isFilled(row.requirement)) add(where, "quote the requirement.");
    if (!isFilled(row.where)) add(where, "record where in the posting it appears.");
    if (!row.level) add(where, `level must be one of ${LEVELS.join(", ")} (found "${row.levelRaw}").`);
    if (!row.kind) add(where, `kind must be one of ${KINDS.join(", ")} (found "${row.kindRaw}").`);
  }

  const counts = { rows: rows.size, byLevel: {}, byKind: {}, mustCore: { total: 0, direct: 0, partial: 0, transferable: 0, gap: 0 } };
  for (const row of rows.values()) {
    if (row.level) counts.byLevel[row.level] = (counts.byLevel[row.level] || 0) + 1;
    if (row.kind) counts.byKind[row.kind] = (counts.byKind[row.kind] || 0) + 1;
  }

  if (tier === "skip") {
    return { ok: errors.length === 0, errors, warnings, summary: counts };
  }

  const { section: evidenceSection, cards } = parseCards(markdown);
  if (evidenceSection === null) {
    add("Evidence Analysis", "section is missing.");
    return { ok: false, errors, warnings, summary: counts };
  }
  const cardById = new Map();
  for (const card of cards) {
    const where = `Evidence card ${card.id}`;
    if (cardById.has(card.id)) add(where, "duplicate card.");
    cardById.set(card.id, card);
    if (!rows.has(card.id)) add(where, "no matching row in the Requirement Inventory.");
    if (PLACEHOLDER.test(card.title)) add(where, "replace the TODO in the heading.");
    const strength = strengthOf(card);
    if (!strength) {
      add(where, `Strength must start with one of ${STRENGTHS.join(", ")}.`);
      continue;
    }
    if (!isFilled(card.fields["hiring purpose"])) add(where, "state the hiring purpose (JD / inferred / unknown).");
    if (!isFilled(card.fields.search)) add(where, "record the search (evidence-map rows and find-evidence terms).");
    if (card.candidates.some((candidate) => PLACEHOLDER.test(candidate))) add(where, "a candidate line still contains TODO.");
    if (strength !== "gap") {
      if (card.candidates.length === 0) add(where, "list every distinct candidate as an indented E# line.");
      if (!isFilled(card.fields.choice)) add(where, "explain the choice: primary evidence and why it beats the other candidates for this employer.");
      if (!isFilled(card.fields.proves)) add(where, "state what the evidence proves (confirmed result / confirmed use / design intent / unknown).");
    }
    const restricted = (card.fields["restricted evidence"] || "").trim();
    if (RESTRICTED_USED.test(restricted) && !/\b(resume|cover letter|omit)\b/i.test(restricted)) {
      add(where, "Restricted evidence marked stronger or only needs a placement: resume, cover letter or omit, with the reason.");
    }
    if ((strength === "partial" || strength === "transferable") && !isFilled(card.fields.bridge)) {
      add(where, `${strength} evidence needs a Bridge line (gap → nearest evidence → why it transfers → limit → resume may / must not say).`);
    }
    const row = rows.get(card.id);
    if (row && (row.level === "Must" || row.level === "Core") && row.kind === "capability") {
      counts.mustCore.total += 1;
      counts.mustCore[strength] += 1;
      if (strength === "gap") {
        const missing = extractSection(markdown, "Missing Or Risky Requirements") || "";
        if (!rowIds(missing).includes(card.id)) add(where, "a Must/Core gap must be listed under Missing Or Risky Requirements.");
      }
    }
  }

  const compact = parseCompactChecks(markdown);
  const compactById = new Map(compact.filter((row) => /^R\d+$/.test(row.id)).map((row) => [row.id, row]));
  for (const id of compactById.keys()) {
    if (!rows.has(id)) add(`Compact Checks ${id}`, "no matching row in the Requirement Inventory.");
  }
  for (const row of rows.values()) {
    if (!row.level || !row.kind) continue;
    if (requiresCard(row, tier)) {
      if (!cardById.has(row.id)) add(`Evidence card ${row.id}`, `missing; every ${tier === "A" ? "Must, Core and Should" : "Must and Core"} capability row needs a card at Tier ${tier}.`);
    } else if (!cardById.has(row.id)) {
      const check = compactById.get(row.id);
      if (!check) add(`Compact Checks ${row.id}`, "missing; every row without a card needs a compact check.");
      else if (!isFilled(check.status)) add(`Compact Checks ${row.id}`, "record the status (met / partial / gap / verify / n/a).");
    }
  }

  if (stage === "resume") {
    validateResumePlan(markdown, { rows, cardById, compactById, add, warnings, resumeBullets, resumeHtml, format });
    validateTopThirdGate(markdown, { rows, cardById, compactById, add, warnings, resumeHtml, postingText, required: topThirdRequired, config });
    if (typeof resumeHtml === "string" && !config.restrictedExperience.exemptLanes.includes(lane)) {
      const entries = restrictedEntries(resumeHtml, config);
      const justified = cards.some((card) => RESTRICTED_USED.test((card.fields["restricted evidence"] || "").trim()) && /\bresume\b/i.test(card.fields["restricted evidence"]));
      if (entries.length > 0 && !justified) {
        const message = `the resume shows restricted experience (${entries.join("; ")}) but no evidence card records "Restricted evidence: stronger/only → resume". Remove the entry, or record why this job needs it (.private-rules.md, Restricted Experience).`;
        if (format >= 2) add("Restricted experience", message);
        else warnings.push(`Restricted experience: ${message}`);
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings, summary: counts };
}

function rowStrength(id, cardById, compactById) {
  const card = cardById.get(id);
  if (card) return strengthOf(card);
  const status = (compactById.get(id)?.status || "").trim().toLowerCase();
  return status.startsWith("gap") ? "gap" : status ? "other" : null;
}

function validateResumePlan(markdown, { rows, cardById, compactById, add, warnings, resumeBullets, resumeHtml, format }) {
  const plan = parseResumePlan(markdown);
  if (plan.section === null) {
    add("Resume Plan", "section is missing.");
    return;
  }
  if (!plan.summary) {
    add("Summary Map", "table is missing.");
  } else {
    const qs = plan.summary.map((row) => row.q.toUpperCase());
    if (plan.summary.length !== 4 || ["Q1", "Q2", "Q3", "Q4"].some((q) => !qs.includes(q))) {
      add("Summary Map", "needs exactly four rows, Q1–Q4.");
    }
    const covered = new Set();
    for (const row of plan.summary) {
      const where = `Summary Map ${row.q || "(row)"}`;
      if (!isFilled(row.label)) add(where, "give the capability label.");
      const ids = rowIds(row.covers);
      if (ids.length === 0) add(where, "list the requirement rows it covers (R#).");
      if (!isFilled(row.proof)) add(where, "give the capability phrase for each covered row.");
      if (!isFilled(row.evidence)) add(where, "name the evidence used.");
      if (!isFilled(row.backedBy)) add(where, "name the entry or bullet below that backs it.");
      const proofIds = rowIds(row.proof);
      for (const id of ids) {
        covered.add(id);
        const requirement = rows.get(id);
        if (!requirement) {
          add(where, `${id} is not in the Requirement Inventory.`);
          continue;
        }
        if (rowStrength(id, cardById, compactById) === "gap") add(where, `${id} is a gap; the summary must not cover it.`);
        if (requirement.kind && requirement.kind !== "capability") {
          warnings.push(`${where}: ${id} is an ${requirement.kind} row; those usually belong in Compact Checks, not the summary.`);
        }
        if (isFilled(row.proof) && !proofIds.includes(id)) add(where, `${id} needs its own capability phrase (write "${id} …" in the capability phrase column).`);
      }
    }
    const notInSummary = new Set(rowIds(plan.notInSummary));
    for (const row of rows.values()) {
      if (row.kind !== "capability" || (row.level !== "Must" && row.level !== "Core")) continue;
      const strength = rowStrength(row.id, cardById, compactById);
      if (!strength || strength === "gap") continue;
      if (!covered.has(row.id) && !notInSummary.has(row.id)) {
        add("Summary Map", `${row.id} (${row.level}, ${strength}) is not covered by any Q; cover it or list it on the "Not in summary" line with the reason.`);
      }
    }
  }

  if (!plan.bullets || plan.bullets.length === 0) {
    add("Entry And Bullet Plan", "table is missing or empty; every bullet in the resume needs a row.");
    return;
  }
  const takeaways = new Map();
  for (const bullet of plan.bullets) {
    const where = `Bullet plan ${bullet.entry || "(entry)"} ${bullet.bullet || ""}`.trim();
    if (!isFilled(bullet.entry)) add(where, "name the entry.");
    if (!bullet.action) {
      add(where, `action must be one of ${BULLET_ACTIONS.join(", ")} (found "${bullet.actionRaw}").`);
      continue;
    }
    if (bullet.action === "remove") continue;
    const ids = rowIds(bullet.covers);
    if (ids.length === 0) add(where, "list the requirement rows (R#) this bullet proves; a bullet that covers none should be replaced or removed.");
    for (const id of ids) if (!rows.has(id)) add(where, `${id} is not in the Requirement Inventory.`);
    if (isWeakTakeaway(bullet.takeaway)) {
      add(where, 'write a specific reader takeaway ("Can … for … at …"), not a generic "shows skills".');
    } else {
      const key = bullet.takeaway.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      if (takeaways.has(key)) add(where, `same takeaway as ${takeaways.get(key)}; merge or replace one of them.`);
      else takeaways.set(key, where);
    }
    if (!isFilled(bullet.evidence)) add(where, "name the evidence source and boundary.");
  }
  if (typeof resumeHtml === "string") {
    for (const issue of summaryNameIssues(resumeHtml, plan.knownNames)) {
      if (format >= 2) add("Summary names", issue);
      else warnings.push(issue);
    }
  }
  if (format >= 2) {
    validateEntryStructure(plan.bullets, plan.entryClaims, add, rows);
  } else {
    warnings.push("Entry structure not checked (analysis format 1): add Role and Builds on columns and one entry claim per entry, then set the marker to <!-- evidence-analysis: 2 -->.");
  }
  if (Number.isInteger(resumeBullets)) {
    const planned = plan.bullets.filter((bullet) => bullet.action && bullet.action !== "remove").length;
    if (planned < resumeBullets) {
      add("Entry And Bullet Plan", `the resume has ${resumeBullets} experience bullets but the plan has ${planned} rows (removed rows not counted); every bullet, including kept lane-base bullets, needs a row.`);
    } else if (planned > resumeBullets) {
      warnings.push(`Entry And Bullet Plan has ${planned} rows but the resume shows ${resumeBullets} experience bullets; mark dropped bullets as remove.`);
    }
  }
}

// Bullets of one entry must read as one piece of work: a lead first, then bullets that
// each build on an earlier one (templates/evidence-analysis.md §4.2).
function validateEntryStructure(bullets, entryClaims, add, requirementRows) {
  const entries = new Map();
  let previousKey = null;
  for (const bullet of bullets) {
    if (!bullet.action || bullet.action === "remove") continue;
    const key = entryKey(bullet.entry);
    if (!key) continue;
    if (!entries.has(key)) entries.set(key, { name: bullet.entry.trim(), rows: [] });
    else if (key !== previousKey) add(`Bullet plan ${bullet.entry.trim()}`, "rows of one entry must stay together, in resume order.");
    entries.get(key).rows.push(bullet);
    previousKey = key;
  }
  for (const [key, { name, rows: entryRows }] of entries) {
    const claim = entryClaims.get(key);
    if (!claim) add(`Entry claim ${name}`, `missing; add "- Entry claim · ${name}: …" saying what this experience proves for the job as a whole.`);
    else if (isWeakTakeaway(claim)) add(`Entry claim ${name}`, "state the capability, setting and level the entry proves, not a generic phrase.");
    else if (!rowIds(claim).some((id) => requirementRows.has(id))) {
      add(`Entry claim ${name}`, "name the requirement rows (R#) this entry proves; an entry that proves none of them, such as an unrelated earlier-career role, is removed.");
    }
    if (entryRows[0].hasRoleColumn === false) {
      add(`Bullet plan ${name}`, "add Role and Builds on columns (lead / detail / step / quality / result / extension).");
      continue;
    }
    if (entryRows[0].role !== "lead") {
      add(`Bullet plan ${name} ${entryRows[0].bullet}`, "the first bullet must be the lead: the main contribution and scope that the other bullets build on.");
    }
    if (entryRows.filter((row) => row.role === "lead").length > 1) {
      add(`Bullet plan ${name}`, "has more than one lead; keep one and link the others as detail, step, quality, result or extension.");
    }
    const earlier = new Set();
    entryRows.forEach((row, index) => {
      const where = `Bullet plan ${name} ${row.bullet}`.trim();
      if (!row.role) add(where, `role must be one of ${BULLET_ROLES.join(", ")} (found "${row.roleRaw}").`);
      if (index > 0 && row.role && row.role !== "lead") {
        const target = row.buildsOn.match(/\bB\d+\b/i)?.[0]?.toUpperCase();
        if (!target || !earlier.has(target)) {
          add(where, "name the earlier bullet of this entry it builds on (for example B1); a bullet unrelated to the rest of the entry should be replaced, or linked as an extension.");
        }
      }
      earlier.add(row.bullet.trim().toUpperCase());
    });
  }
}

// The top third of the page as a recruiter meets it: header role and location, the
// first two qualification items, and the first experience entry down to its second bullet.
export function topThirdOf(html) {
  const $ = cheerio.load(html);
  const root = $(".resume").first().length ? $(".resume").first() : $("body");
  const text = (node) => $(node).text().replace(/\s+/g, " ").trim();
  const contactItems = root.find("header .contact-list > li");
  const qs = root.find(".section-skills li").toArray().map(text);
  const entry = root.find("section:not(.section-skills):not(.section-education):not(.section-certification) .entry").first();
  return {
    role: text(root.find("header .role").first()),
    firstContactIsLocation: contactItems.first().hasClass("contact-location"),
    location: text(root.find("header .contact-list > li.contact-location").first()),
    q12: qs.slice(0, 2).join(" "),
    firstEntryTitle: text(entry.find("h3").first()),
    firstEntryTop: [text(entry.find(".entry-heading")), text(entry.find(".entry-meta")), ...entry.find("li").slice(0, 2).toArray().map(text)].join(" "),
    belowSummary: root.find("section:not(.section-skills)").toArray().map(text).join(" "),
  };
}

export function parseTopThirdGate(markdown) {
  const section = extractSection(markdown, "Top-Third Gate", 3);
  if (section === null) return null;
  const field = (label) => section.match(new RegExp(`^-\\s*${label}\\s*:\\s*(.*)$`, "mi"))?.[1]?.trim() || "";
  return {
    jobLocation: field("Job location"),
    headerLocation: field("Header location").replace(/`/g, "").trim(),
    decisive: field("Decisive rows in Q1[–-]Q2"),
    jdTerms: field("JD terms in Q1[–-]Q2"),
    handoff: field("Lead handoff"),
    check: field("10-second check"),
  };
}

// Top-Third Gate (.private-rules.md, Top-Third Tailoring; workflows/resume-finalize.md, Writing Checks 4).
// The gate records what the top third must show for this job; every recorded item is
// then compared with the plan, the posting text and the resume HTML.
function validateTopThirdGate(markdown, { rows, cardById, compactById, add, warnings, resumeHtml, postingText, required, config }) {
  const gate = parseTopThirdGate(markdown);
  const where = "Top-Third Gate";
  if (gate === null) {
    if (required) add(where, "section is missing from the Resume Plan; record job location, header location, decisive rows, JD terms, lead handoff and the 10-second check (templates/evidence-analysis.md, Part 5).");
    return;
  }
  const top = typeof resumeHtml === "string" ? topThirdOf(resumeHtml) : null;
  const plan = parseResumePlan(markdown);

  // 1. Identity and location.
  if (!isFilled(gate.jobLocation)) add(where, "Job location: write the posting's city, or Remote / unspecified.");
  if (!isAllowedHeaderLocation(gate.headerLocation, config)) {
    add(where, `Header location must be one of ${describeHeaderLocations(config)}.`);
  } else if (isFilled(gate.jobLocation)) {
    const expected = expectedHeaderLocation(gate.jobLocation, config);
    if (!matchesExpectedHeaderLocation(gate.jobLocation, gate.headerLocation, config)) {
      add(where, `Header location "${gate.headerLocation}" does not follow the rule for job location "${gate.jobLocation}"; it should be "${expected}".`);
    }
  }
  if (top) {
    if (!isFilled(top.role)) add(where, "the resume header has no target role (.role).");
    if (!top.firstContactIsLocation) add(where, 'the first item of the resume contact row is not <li class="contact-location">.');
    else if (top.location !== gate.headerLocation) add(where, `the resume header shows "${top.location}" but the gate records "${gate.headerLocation}".`);
  }

  // 2. Decisive rows sit in Q1–Q2.
  const decisive = rowIds(gate.decisive);
  const topScreening = rowIds(markdown.match(/^-\s*Top screening requirements\s*:\s*(.*)$/mi)?.[1] || "");
  const supported = (id) => rows.has(id) && rows.get(id).kind === "capability" && rowStrength(id, cardById, compactById) !== "gap";
  const minimum = topScreening.length > 0 ? Math.max(1, Math.min(2, topScreening.filter(supported).length)) : 2;
  if (decisive.length < minimum || decisive.length > 3) {
    add(where, `Decisive rows in Q1–Q2: name ${minimum === 2 ? "two or three" : "one to three"} supported screening-decisive rows (R#); found ${decisive.length}.`);
  }
  const q12Covers = new Set((plan.summary || []).filter((row) => /^Q[12]$/i.test(row.q)).flatMap((row) => rowIds(row.covers)));
  for (const id of decisive) {
    if (!rows.has(id)) add(where, `${id} is not in the Requirement Inventory.`);
    else if (!supported(id)) add(where, `${id} is a gap or not a capability row; a decisive row placed in Q1–Q2 needs evidence.`);
    else if (!q12Covers.has(id)) add(where, `${id} is named decisive but the Summary Map covers it in neither Q1 nor Q2.`);
    if (topScreening.length > 0 && !topScreening.includes(id)) add(where, `${id} is not on the Role Snapshot line "Top screening requirements"; decisive rows come from that line.`);
  }

  // 3. Q1–Q2 use the posting's own terms for each decisive row.
  const termsById = new Map();
  for (const part of gate.jdTerms.split(";")) {
    const terms = quotedTerms(part);
    for (const id of rowIds(part)) termsById.set(id, [...(termsById.get(id) || []), ...terms]);
  }
  for (const id of decisive) {
    if ((termsById.get(id) || []).length === 0) add(where, `JD terms in Q1–Q2: give at least one quoted posting term for ${id} (R# "term"; …).`);
  }
  const allTerms = [...new Set([...termsById.values()].flat())];
  if (allTerms.length > 0 && typeof postingText !== "string") warnings.push(`${where}: job-posting.txt was not read, so the JD terms were not compared with the posting.`);
  for (const term of allTerms) {
    if (typeof postingText === "string" && !containsTerm(postingText, term)) add(where, `JD term "${term}" is not in job-posting.txt; use the posting's own wording.`);
    if (top && !containsTerm(top.q12, term)) add(where, `JD term "${term}" is not in Q1 or Q2 of the resume.`);
    else if (top && !containsTerm(top.belowSummary, term)) warnings.push(`${where}: "${term}" is claimed in Q1–Q2 but appears nowhere below the summary; name the entry or credential that proves it, or tell the user it has no entry record.`);
  }

  // 4. The first entry's opening lines pick up the Q1–Q2 claim.
  const handoffTerms = quotedTerms(gate.handoff);
  if (handoffTerms.length === 0) add(where, 'Lead handoff: quote at least one term that appears both in Q1–Q2 and in the first entry\'s heading or first two bullets.');
  if (top) {
    for (const term of handoffTerms) {
      if (!containsTerm(top.q12, term)) add(where, `Lead handoff term "${term}" is not in Q1 or Q2 of the resume.`);
      if (!containsTerm(top.firstEntryTop, term)) add(where, `Lead handoff term "${term}" is not in the heading or first two bullets of the first entry (${top.firstEntryTitle || "none found"}).`);
    }
  }
  const live = (plan.bullets || []).filter((row) => row.action !== "remove");
  if (live.length > 0 && decisive.length > 0) {
    const firstEntry = entryKey(live[0].entry);
    const lead = live.find((row) => entryKey(row.entry) === firstEntry && row.role === "lead") || live[0];
    if (!rowIds(lead.covers).some((id) => decisive.includes(id))) {
      add(where, `the lead bullet of the first entry in the Entry And Bullet Plan (${live[0].entry} ${lead.bullet}) covers none of the decisive rows ${decisive.join(", ")}; put the main evidence first or rewrite the lead. The plan lists entries in page order.`);
    }
  }

  // 5. The look itself: a person reads the top third of the rendered page.
  if (!/^pass\b.*\b\d{4}-\d{2}-\d{2}\b/i.test(gate.check)) add(where, "10-second check: after reading only the top third of the rendered page, write `pass YYYY-MM-DD`; fix the page first if any of the four points fails.");
}

async function readState(directory) {
  try {
    return JSON.parse(await readFile(path.join(directory, "workflow-state.json"), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error(`workflow-state.json is not valid JSON: ${error.message}`);
  }
}

function tierFromState(state) {
  const tier = state?.triage?.tier;
  return ["A", "B", "C", "skip"].includes(tier) ? tier : null;
}

async function readResumeHtml(resumePath) {
  if (!resumePath) return null;
  try {
    return await readFile(resumePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function resolveAnalysisPath(input) {
  const resolved = path.resolve(input);
  const info = await stat(resolved);
  if (info.isDirectory()) return path.join(resolved, "job-analysis.md");
  if (resolved.endsWith(".md")) return resolved;
  return path.join(path.dirname(resolved), "job-analysis.md");
}

function parseArgs(argv) {
  const args = { input: "", stage: "analysis", tier: "", resume: "", json: false, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--help" || arg === "-h") args.help = true;
    else if (arg === "--json") args.json = true;
    else if (arg === "--stage") args.stage = argv[++index] || "";
    else if (arg.startsWith("--stage=")) args.stage = arg.slice(8);
    else if (arg === "--resume") args.resume = argv[++index] || "";
    else if (arg.startsWith("--resume=")) args.resume = arg.slice(9);
    else if (arg === "--tier") args.tier = argv[++index] || "";
    else if (arg.startsWith("--tier=")) args.tier = arg.slice(7);
    else if (!arg.startsWith("--") && !args.input) args.input = arg;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!STAGES.includes(args.stage)) throw new Error(`--stage must be one of ${STAGES.join(", ")}.`);
  if (args.tier && !["A", "B", "C", "skip"].includes(args.tier)) throw new Error("--tier must be A, B, C or skip.");
  return args;
}

function printHelp() {
  console.log(`Usage:
  npm run check-analysis -- <applications/<folder>[/job-analysis.md | /<resume>.html]> [--stage analysis|resume] [--resume <html>] [--tier A|B|C|skip] [--json]

Checks the structure described in templates/evidence-analysis.md:
  analysis  Requirement Inventory (whole posting scanned, every row classified),
            an evidence card for every required row (candidates, choice,
            strength, bridge for partial/transferable, purpose), and a compact
            check for every other row; Must/Core gaps listed as risks.
  resume    also the Summary Map (Q1–Q4, every supported Must/Core row covered
            with its own proof phrase or explained, no gap covered) and the
            Entry And Bullet Plan (every bullet has rows and a specific takeaway;
            the plan must have a row for every experience bullet in the resume:
            --resume, an .html input, or outputs.resumeHtml in workflow-state),
            and the Top-Third Gate: header location by the city rule, two or
            three decisive rows covered in Q1–Q2, the posting's own terms in
            Q1–Q2, the first entry's opening lines picking up those claims, and
            a dated 10-second check. Required for applications dated
            ${TOP_THIRD_GATE_FROM} or later and for any not yet exported.

The tier comes from workflow-state.json (override with --tier). Files without
an <!-- evidence-analysis: N --> marker are legacy and are not checked;
format 1 files skip the entry-structure check with a warning.
PDF export runs the resume stage automatically for marked files.`);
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
  if (args.help || !args.input) {
    printHelp();
    process.exitCode = args.help ? 0 : 2;
    return;
  }

  let analysisPath;
  let markdown;
  let tier;
  let resumeBullets = null;
  let resumeHtml = null;
  let lane = "";
  let postingText = null;
  let topThirdRequired = false;
  try {
    analysisPath = await resolveAnalysisPath(args.input);
    markdown = await readFile(analysisPath, "utf8");
    const directory = path.dirname(analysisPath);
    const state = await readState(directory);
    tier = args.tier || tierFromState(state);
    lane = state?.triage?.lane || state?.template?.lane || "";
    if (args.stage === "resume") {
      const resumePath = args.resume
        || (args.input.endsWith(".html") ? args.input : "")
        || (typeof state?.outputs?.resumeHtml === "string" ? path.join(directory, state.outputs.resumeHtml) : "");
      resumeHtml = await readResumeHtml(resumePath ? path.resolve(resumePath) : "");
      resumeBullets = resumeHtml === null ? null : countResumeBullets(resumeHtml);
      postingText = await readResumeHtml(path.join(directory, typeof state?.source?.path === "string" ? state.source.path : "job-posting.txt"));
      const applicationDate = state?.applicationDate || path.basename(directory).match(/^\d{4}-\d{2}-\d{2}/)?.[0] || "";
      // Resumes exported before the gate existed keep passing; a gate that is present is always checked.
      topThirdRequired = applicationDate >= TOP_THIRD_GATE_FROM || (Boolean(state) && state.stage !== "resume-exported" && Boolean(applicationDate));
    }
  } catch (error) {
    console.error(`Analysis check failed: ${error.message}`);
    process.exitCode = 2;
    return;
  }

  const marker = ANALYSIS_MARKER.exec(markdown);
  if (!marker) {
    const message = "Legacy analysis format (no <!-- evidence-analysis: N --> marker); structure not checked.";
    if (args.json) console.log(JSON.stringify({ ok: true, legacy: true, errors: [], warnings: [message] }, null, 2));
    else console.log(message);
    return;
  }
  if (!tier) {
    console.error("Analysis check failed: triage has not been run (no tier in workflow-state.json). Run npm run triage first, or pass --tier.");
    process.exitCode = 1;
    return;
  }

  const result = validateAnalysis(markdown, { tier, stage: args.stage, resumeBullets, resumeHtml, format: Number(marker[1]), lane, postingText, topThirdRequired });
  if (args.json) {
    console.log(JSON.stringify({ ...result, tier, stage: args.stage, legacy: false }, null, 2));
  } else {
    const s = result.summary;
    console.log(`Analysis check (stage=${args.stage}, tier=${tier}): ${result.ok ? "PASS" : "FAIL"}`);
    if (s) {
      const levels = LEVELS.filter((level) => s.byLevel[level]).map((level) => `${level} ${s.byLevel[level]}`).join(", ");
      const kinds = KINDS.filter((kind) => s.byKind[kind]).map((kind) => `${kind} ${s.byKind[kind]}`).join(", ");
      console.log(`Requirements: ${s.rows} (${levels || "none classified"}) · ${kinds || "no kinds"}`);
      if (tier !== "skip") {
        const m = s.mustCore;
        console.log(`Must/Core capability: ${m.total} · direct ${m.direct} · partial ${m.partial} · transferable ${m.transferable} · gap ${m.gap}`);
      }
    }
    for (const error of result.errors) console.error(`- ${error}`);
    for (const warning of result.warnings) console.log(`Warning: ${warning}`);
  }
  if (!result.ok) process.exitCode = 1;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
