#!/usr/bin/env node

/*
Adapted from the linkedin-search CLI in MadsLorentzen/ai-job-search.

MIT License

Copyright (c) 2026 Mads Lorentzen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/

import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath, pathToFileURL } from "node:url";
import { companyMatches, parseApplicationLog, tokenSimilarity } from "./check-application-history.mjs";
import { entryLevelVerdict } from "./lib/entry-level.mjs";

// Early applications get read; default searches to the last week (workflow v3).
const DEFAULT_JOBAGE_DAYS = 7;
const execFileAsync = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_LOG = path.join(ROOT, "application-log.md");

export const SEARCH_URL =
  "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search";
export const DETAIL_URL =
  "https://www.linkedin.com/jobs-guest/jobs/api/jobPosting";

const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const FORMATS = new Set(["json", "table", "plain"]);
const WORK_MODES = new Set(["remote", "hybrid", "onsite", "on-site"]);

export function loadApplicationLog(logPath = DEFAULT_LOG) {
  try {
    if (!fs.existsSync(logPath)) return [];
    const content = fs.readFileSync(logPath, "utf8");
    return parseApplicationLog(content);
  } catch {
    return [];
  }
}

export function matchApplicationLog(job, logRows) {
  if (!logRows || logRows.length === 0) return { applied: false };
  const candidateUrls = [
    job.url,
    job.applyUrl,
    ...(job.listings?.flatMap((l) => [l.url, l.applyUrl]) || []),
  ]
    .map(canonicalJobUrl)
    .filter(Boolean);

  for (const row of logRows) {
    const rowUrl = canonicalJobUrl(row["Job URL"] || row.url || "");
    const rowCompany = row.Company || row.company || "";
    const rowRole = row.Role || row.role || "";
    const rowId = row.ID || row.id || "";
    const rowStatus = row["Application Status"] || row.status || "";
    const rowResult = row.Result || row.result || "";
    const rowDate = row["Application Date"] || row.applicationDate || "";

    if (rowUrl && candidateUrls.includes(rowUrl)) {
      return {
        applied: true,
        id: rowId,
        matchType: "exact-url",
        company: rowCompany,
        role: rowRole,
        status: rowStatus,
        result: rowResult,
        applicationDate: rowDate,
      };
    }
    if (job.company && rowCompany && companyMatches(job.company, rowCompany)) {
      const jobTitle = normalizeSearchText(job.title);
      const normalizedRowRole = normalizeSearchText(rowRole);
      if (jobTitle && normalizedRowRole) {
        if (jobTitle === normalizedRowRole) {
          return {
            applied: true,
            id: rowId,
            matchType: "company-role",
            company: rowCompany,
            role: rowRole,
            status: rowStatus,
            result: rowResult,
            applicationDate: rowDate,
          };
        }
        if (tokenSimilarity(job.title, rowRole) >= 0.65) {
          return {
            applied: true,
            id: rowId,
            matchType: "same-company-similar-role",
            company: rowCompany,
            role: rowRole,
            status: rowStatus,
            result: rowResult,
            applicationDate: rowDate,
          };
        }
      }
    }
  }
  return { applied: false };
}

export function preflightScreening(job) {
  // ponytail: regex flags need body review for negation and preferred requirements; keep legacy field names for callers.
  const text = `${job.title || ""} ${job.description || ""}`.toLowerCase();
  const title = (job.title || "").toLowerCase();

  // 1. Entry-level gate: title level and required years.
  // seniorityRisk keeps its legacy name; true means the posting is above entry level.
  const entryLevel = entryLevelVerdict({ title: job.title || "", description: job.description || "" });
  const seniorityRisk = entryLevel.status === "skip";

  // 2. Possible mandatory French; a separate preferred clause does not cancel it.
  const frenchMandatoryPattern = /\b(?:french\s+(?:is\s+)?(?:required|essential|mandatory)|bilingual\s*(?:\([^)]*\))?\s*(?:is\s+)?(?:required|essential|mandatory)|must\s+be\s+bilingual|exigences?\s*:\s*français|bilinguisme\s+obligatoire|imperative\s*:\s*french|fluency\s+in\s+french\s+is\s+required)\b/i;
  const frenchMandatory = frenchMandatoryPattern.test(text);

  // 3. Driver's License & Vehicle Required
  const licensePattern = /\b(?:valid\s+(?:(?:g|class\s*g)\s+)?driver['’]?s?\s*licen[sc]e|valid\s+(?:g|class\s*g)\s*licen[sc]e|access\s+to\s+(?:a\s+)?(?:reliable\s+)?vehicle|reliable\s+transportation\s+required|own\s+vehicle\s+required)\b/i;
  const licenseRequired = licensePattern.test(text);

  // 4. Security Clearance / Citizenship Required
  const clearancePattern = /\b(?:secret\s+(?:security\s+)?clearance|top\s+secret|canadian\s+citizenship\s+required|reliability\s+status\s+required\s+\(\s*5\s*\+\s*years\s+resident\))\b/i;
  const clearanceRequired = clearancePattern.test(text);

  // Text flags cannot establish current vacancy status or candidate eligibility.
  let suggestedAction = "Review";
  if (seniorityRisk) {
    suggestedAction = "Exclude";
  } else if (frenchMandatory || clearanceRequired || licenseRequired) {
    suggestedAction = "Verify";
  }

  return {
    seniorityRisk,
    entryLevel: { status: entryLevel.status, reason: entryLevel.reason },
    frenchMandatory,
    licenseRequired,
    clearanceRequired,
    suggestedAction,
  };
}

function writeError(error, code, sources) {
  process.stderr.write(`${JSON.stringify({ error, code, ...(sources ? { sources } : {}) })}\n`);
}

function errorDetails(error) {
  const messages = [];
  let code;
  for (let cause = error; cause && messages.length < 4; cause = cause.cause) {
    code = cause.code ?? code;
    messages.push(cause instanceof Error ? cause.message : String(cause));
  }
  return { error: messages.join(": "), code: code ?? "SOURCE_FAILED" };
}

export function assertNetworkAccess(env = process.env) {
  // The network flag can remain inherited after escalation; only a sandbox enforces it.
  if (env.CODEX_SANDBOX && env.CODEX_SANDBOX_NETWORK_DISABLED === "1") {
    throw Object.assign(new Error(
      "Network access is disabled in this Codex sandbox. Rerun the same command with network permission (require_escalated), or in a terminal with network access (Claude sessions do not use this sandbox). This is not an empty job search.",
    ), { code: "NETWORK_DISABLED" });
  }
}

function numericEntity(codePoint) {
  return codePoint >= 0 && codePoint <= 0x10ffff
    ? String.fromCodePoint(codePoint)
    : "";
}

function decodeHtmlEntities(text) {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, value) => numericEntity(Number.parseInt(value, 10)))
    .replace(/&#[xX]([0-9a-fA-F]+);/g, (_, value) =>
      numericEntity(Number.parseInt(value, 16)),
    )
    .replace(/&nbsp;/g, " ");
}

function cleanInline(html) {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function cleanBlock(html) {
  return decodeHtmlEntities(
    html
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/(p|li|ul|ol|div|h\d)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function normalizeSearchText(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function extractTitleTerms(query = "") {
  return [...query.matchAll(/title\s*:\s*"([^"]+)"/gi)].map((match) =>
    normalizeSearchText(match[1]),
  );
}

export function platformQuery(query = "", source) {
  if (source !== "linkedin") return query;
  return query.replace(/title\s*:\s*(?=")/gi, "");
}

export function matchesTitleQuery(job, query) {
  const terms = extractTitleTerms(query);
  if (terms.length === 0) return true;
  const title = normalizeSearchText(job.title);
  return terms.some((term) => ` ${title} `.includes(` ${term} `));
}

export function normalizeLocation(value) {
  const aliases = new Map([
    ["ab", "alberta"],
    ["bc", "british columbia"],
    ["mb", "manitoba"],
    ["nb", "new brunswick"],
    ["nl", "newfoundland and labrador"],
    ["ns", "nova scotia"],
    ["nt", "northwest territories"],
    ["nu", "nunavut"],
    ["on", "ontario"],
    ["pe", "prince edward island"],
    ["pei", "prince edward island"],
    ["qc", "quebec"],
    ["sk", "saskatchewan"],
    ["yt", "yukon"],
    ["ca", "canada"],
  ]);
  return normalizeSearchText(value)
    .split(" ")
    .map((part) => aliases.get(part) ?? part)
    .join(" ");
}

export function extractDivContent(html, className) {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const openMatch = new RegExp(
    `<div[^>]*class="[^"]*${escaped}[^"]*"[^>]*>`,
    "i",
  ).exec(html);
  if (!openMatch) return null;

  let cursor = openMatch.index + openMatch[0].length;
  let depth = 1;
  while (depth > 0 && cursor < html.length) {
    const nextOpen = html.indexOf("<div", cursor);
    const nextClose = html.indexOf("</div>", cursor);
    if (nextClose === -1) return null;
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth += 1;
      cursor = nextOpen + 4;
    } else {
      depth -= 1;
      cursor = nextClose + 6;
    }
  }

  return html.slice(openMatch.index + openMatch[0].length, cursor - 6);
}

export function parseJobCards(html) {
  const results = [];
  const chunks = html.split(/data-entity-urn="urn:li:jobPosting:/).slice(1);

  for (const chunk of chunks) {
    const id = chunk.match(/^(\d+)/)?.[1];
    if (!id) continue;

    const link = chunk.match(
      /class="base-card__full-link[^"]*"[^>]*href="([^"]+)"/i,
    )?.[1];
    const titleHtml =
      chunk.match(
        /class="base-search-card__title"[^>]*>([\s\S]*?)<\/h3>/i,
      )?.[1] ??
      chunk.match(/class="sr-only"[^>]*>([\s\S]*?)<\/span>/i)?.[1];
    if (!titleHtml) continue;

    const companyHtml = chunk.match(
      /class="base-search-card__subtitle"[^>]*>([\s\S]*?)<\/h4>/i,
    )?.[1];
    const companyLink = companyHtml?.match(/href="([^"]+)"/i)?.[1];
    const locationHtml = chunk.match(
      /class="job-search-card__location"[^>]*>([\s\S]*?)<\/span>/i,
    )?.[1];
    const date = chunk.match(
      /class="job-search-card__listdate[^"]*"[^>]*datetime="([^"]+)"/i,
    )?.[1];

    results.push({
      id,
      source: "linkedin",
      title: cleanInline(titleHtml),
      company: companyHtml ? cleanInline(companyHtml) || null : null,
      companyUrl: companyLink
        ? decodeHtmlEntities(companyLink).split("?")[0]
        : null,
      location: locationHtml ? cleanInline(locationHtml) || null : null,
      date: date || null,
      url: link
        ? decodeHtmlEntities(link).split("?")[0]
        : `https://www.linkedin.com/jobs/view/${id}`,
    });
  }

  return results;
}

export function parseJobDetail(html, id) {
  const titleHtml = html.match(
    /class="(?:top-card-layout__title|topcard__title)[^"]*"[^>]*>([\s\S]*?)<\/h[12]>/i,
  )?.[1];
  const organization = html.match(
    /class="topcard__org-name-link[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i,
  );
  const locationHtml = html.match(
    /class="topcard__flavor topcard__flavor--bullet"[^>]*>([\s\S]*?)<\/span>/i,
  )?.[1];
  const descriptionHtml =
    extractDivContent(html, "show-more-less-html__markup") ??
    extractDivContent(html, "description__text");

  const criteria = {};
  const criterionPattern =
    /class="description__job-criteria-subheader"[^>]*>([\s\S]*?)<\/h3>[\s\S]*?class="description__job-criteria-text[^"]*"[^>]*>([\s\S]*?)<\/span>/gi;
  let match;
  while ((match = criterionPattern.exec(html)) !== null) {
    criteria[cleanInline(match[1]).toLowerCase()] = cleanInline(match[2]);
  }

  const applyUrl = html.match(
    /class="topcard__link[^"]*"[^>]*href="([^"]+)"/i,
  )?.[1];

  return {
    id,
    source: "linkedin",
    title: titleHtml ? cleanInline(titleHtml) : "(untitled)",
    company: organization ? cleanInline(organization[2]) || null : null,
    companyUrl: organization
      ? decodeHtmlEntities(organization[1]).split("?")[0]
      : null,
    location: locationHtml ? cleanInline(locationHtml) || null : null,
    date: null,
    url: `https://www.linkedin.com/jobs/view/${id}`,
    description: descriptionHtml ? cleanBlock(descriptionHtml) || null : null,
    seniority: criteria["seniority level"] ?? null,
    employmentType: criteria["employment type"] ?? null,
    jobFunction: criteria["job function"] ?? null,
    industries: criteria.industries ?? null,
    applyUrl: applyUrl ? decodeHtmlEntities(applyUrl) : null,
  };
}

export function buildSearchUrl(options) {
  const params = new URLSearchParams();
  if (options.query) params.set("keywords", platformQuery(options.query, "linkedin"));
  params.set("location", options.location);
  if (options.jobage > 0) params.set("f_TPR", `r${options.jobage * 86400}`);
  const workType = {
    onsite: "1",
    "on-site": "1",
    remote: "2",
    hybrid: "3",
  }[options.remote];
  if (workType) params.set("f_WT", workType);
  params.set("start", String((options.page - 1) * 10));
  return `${SEARCH_URL}?${params.toString()}`;
}

// LinkedIn's guest search returns 10 cards per page. Fetch further pages while a page comes
// back full, up to options.pages (default 3), pausing between requests to keep volume low.
export const LINKEDIN_PAGE_SIZE = 10;
export const DEFAULT_LINKEDIN_PAGES = 3;
export const MAX_LINKEDIN_PAGES = 5;

export async function fetchLinkedinPages(options, {
  fetchPage = (input) => fetchHtml(buildSearchUrl(input)).then(parseJobCards),
  pauseMs = 1500,
} = {}) {
  const pages = options.pages ?? DEFAULT_LINKEDIN_PAGES;
  const firstPage = options.page ?? 1;
  const jobs = [];
  let pagesFetched = 0;
  let lastPageFull = false;
  for (let page = firstPage; page < firstPage + pages; page += 1) {
    if (pagesFetched > 0 && pauseMs > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs));
    const cards = await fetchPage({ ...options, page });
    pagesFetched += 1;
    jobs.push(...cards);
    lastPageFull = cards.length >= LINKEDIN_PAGE_SIZE;
    if (!lastPageFull) break;
  }
  return Object.assign(jobs, { pagesFetched, lastPageFull });
}

export function buildIndeedOptions(options) {
  return {
    siteName: "indeed",
    searchTerm: platformQuery(options.query, "indeed"),
    location: options.location,
    countryIndeed: "Canada",
    resultsWanted: options.limit,
    offset: (options.page - 1) * 10,
    hoursOld: options.jobage > 0 ? options.jobage * 24 : undefined,
    isRemote: options.remote === "remote",
    descriptionFormat: "markdown",
    verbose: 0,
  };
}

export function normalizeIndeedJob(job) {
  return {
    id: job.id ?? job.jobUrl,
    source: "indeed",
    title: job.title ?? "(untitled)",
    company: job.company ?? null,
    companyUrl: job.companyUrl ?? null,
    location: job.location ?? null,
    date: job.datePosted ? String(job.datePosted).slice(0, 10) : null,
    url: job.jobUrl,
    applyUrl: job.jobUrlDirect ?? null,
    description: job.description ?? null,
    employmentType: job.jobType ?? null,
    isRemote: job.isRemote ?? null,
  };
}

export async function fetchIndeedJobs(options, execute = execFileAsync) {
  // ts-jobspy 2.0.3 logs API failures and returns []; isolate its stderr from other sources.
  const { stdout, stderr } = await execute(process.execPath, [
    "--input-type=module", "-e",
    'import { scrapeJobs } from "ts-jobspy"; console.log(JSON.stringify(await scrapeJobs(JSON.parse(process.argv[1]))));',
    JSON.stringify(buildIndeedOptions(options)),
  ], {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    timeout: 60_000,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (stderr.trim()) {
    throw Object.assign(new Error(stderr.trim()), { code: classifyIndeedError(stderr) });
  }
  const jobs = JSON.parse(stdout);
  if (!Array.isArray(jobs)) {
    throw Object.assign(new Error("Indeed returned an invalid job list"), { code: "INDEED_API_FAILED" });
  }
  return jobs.map(normalizeIndeedJob);
}

export function classifyIndeedError(message = "") {
  if (/status code 403|\b403\b|forbidden|cloudflare|additional verification/i.test(message)) return "INDEED_BLOCKED";
  if (/status code 429|\b429\b|too many requests/i.test(message)) return "INDEED_RATE_LIMITED";
  return "INDEED_API_FAILED";
}

// After Indeed refuses automated access, stop sending it requests for a while.
// The marker holds only a timestamp and reason, never search results.
export const INDEED_STATUS_PATH = path.join(ROOT, ".tmp", "indeed-status.json");
const INDEED_COOLDOWN_HOURS = { INDEED_BLOCKED: 24, INDEED_RATE_LIMITED: 6 };

export function readIndeedCooldown(statusPath = INDEED_STATUS_PATH, now = new Date()) {
  try {
    const status = JSON.parse(fs.readFileSync(statusPath, "utf8"));
    const until = Date.parse(status.until);
    if (Number.isFinite(until) && until > now.getTime()) return status;
  } catch {}
  return null;
}

export function writeIndeedCooldown(code, statusPath = INDEED_STATUS_PATH, now = new Date()) {
  const hours = INDEED_COOLDOWN_HOURS[code];
  if (!hours) return null;
  const status = { code, at: now.toISOString(), until: new Date(now.getTime() + hours * 3_600_000).toISOString() };
  try {
    fs.mkdirSync(path.dirname(statusPath), { recursive: true });
    fs.writeFileSync(statusPath, `${JSON.stringify(status, null, 2)}\n`);
  } catch {}
  return status;
}

const INDEED_BLOCKED_HELP =
  "Indeed refused the automated request (HTTP 403: its anti-bot protection). This is Indeed blocking scripted access, not a query error, and the workspace does not try to get around it. " +
  "Use Indeed job-alert emails instead: save them and run `npm run search-jobs -- alerts <file-or-folder>`. Open any single Indeed posting in a browser as usual.";

export function inferWorkMode(job) {
  if (job.workModeHint) return job.workModeHint;
  const text = String(job.description ?? "").toLowerCase().replace(/[*_]/g, "");
  const location = String(job.location ?? "").toLowerCase();
  const hints = new Set();
  const denied = new Set();
  for (const [mode, word] of [["remote", "remote"], ["hybrid", "hybrid"], ["onsite", "on[ -]?site|in[ -]?office"]]) {
    // ponytail: conservative English role/location phrases; unrecognized wording needs visible-body review.
    const negative = new RegExp(`\\b(?:not|no|isn['’]t)\\s+(?:(?:a|an|fully|available|eligible|for)\\s+)*(?:${word})\\b|\\b(?:${word})\\s+(?:work|working)\\s+(?:is\\s+)?(?:not|isn['’]t)\\s+(?:available|permitted|allowed|offered)`, "i");
    if (negative.test(text)) denied.add(mode);
    const phrase = new RegExp(`\\b(?:${word})\\s+(?:role|position|job|work(?:ing)?\\s+(?:model|arrangement|schedule))\\b|\\b(?:role|position|job|location|work (?:mode|model|arrangement))\\s*(?:is|:)\\s*(?:fully\\s+)?(?:${word})\\b`, "i");
    if (new RegExp(`\\b(?:${word})\\b`, "i").test(location) || (!denied.has(mode) && phrase.test(text))) hints.add(mode);
  }
  if (job.isRemote === true) hints.add("remote");
  if (hints.size > 1 || [...hints].some((mode) => denied.has(mode))) return "conflict";
  return [...hints][0] ?? (denied.has("remote") ? "non-remote" : "unknown");
}

export function matchesWorkMode(job, workMode) {
  if (!workMode) return true;
  const hint = inferWorkMode(job);
  if (hint === "unknown" || hint === "conflict") return true;
  if (hint === "non-remote") return workMode !== "remote";
  return hint === (workMode === "on-site" ? "onsite" : workMode);
}

export function matchesRecency(date, days, now = new Date()) {
  if (days === 0 || !date) return true;
  const posted = Date.parse(`${String(date).slice(0, 10)}T00:00:00Z`);
  const today = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return Number.isFinite(posted) && posted >= today - days * 86_400_000;
}

export function canonicalJobUrl(value) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    const linkedinId = /(^|\.)linkedin\.com$/.test(url.hostname) && url.pathname.match(/\/jobs\/view\/(?:.*-)?(\d+)\/?$/)?.[1];
    if (linkedinId) return `https://www.linkedin.com/jobs/view/${linkedinId}`;
    if (/(^|\.)indeed\.[a-z.]+$/.test(url.hostname) && url.searchParams.has("jk")) return `https://www.indeed.com/viewjob?jk=${url.searchParams.get("jk")}`;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^utm_|^tracking|^(gh_src|source|referrer|refId|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
    }
    url.searchParams.sort();
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    // General careers pages identify an employer, not a vacancy. Keep job-identifying query parameters.
    if (!url.search && /^(?:\/|.*\/(?:careers|jobs|search|openings|apply))$/i.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function sameJob(a, b) {
  const aUrls = [a.applyUrl, a.url].map(canonicalJobUrl).filter(Boolean);
  const bUrls = [b.applyUrl, b.url].map(canonicalJobUrl).filter(Boolean);
  if (aUrls.some((url) => bUrls.includes(url))) return true;

  const aApply = canonicalJobUrl(a.applyUrl);
  const bApply = canonicalJobUrl(b.applyUrl);
  if (aApply && bApply && aApply !== bApply) {
    try {
      const uA = new URL(aApply);
      const uB = new URL(bApply);
      if (uA.hostname === uB.hostname) {
        const idA = uA.searchParams.get("jobId") || uA.searchParams.get("id");
        const idB = uB.searchParams.get("jobId") || uB.searchParams.get("id");
        if (idA && idB && idA !== idB) return false;
      }
    } catch {}
  }

  const compA = normalizeSearchText(a.company);
  const compB = normalizeSearchText(b.company);
  const titleA = normalizeSearchText(a.title);
  const titleB = normalizeSearchText(b.title);

  if (a.source && a.source === b.source && a.id && b.id) {
    if (a.id === b.id) return true;
    if (compA && compB && titleA && titleB && compA === compB && titleA === titleB) {
      const locA = normalizeLocation(a.location);
      const locB = normalizeLocation(b.location);
      if (locA && locB && locA !== locB) {
        return true;
      }
    }
    return false;
  }

  if (compA && compB && (compA === compB || companyMatches(a.company, b.company))) {
    if (titleA && titleB && (titleA === titleB || tokenSimilarity(a.title, b.title) >= 0.85)) {
      return true;
    }
  }

  const key = (job) => [normalizeSearchText(job.company), normalizeSearchText(job.title), normalizeLocation(job.location)];
  const aKey = key(a);
  return aKey.every(Boolean) && aKey.join("|") === key(b).join("|");
}

export function mergeJobLists(jobLists, limit = Infinity) {
  const groups = [];
  const length = Math.max(0, ...jobLists.map((jobs) => jobs.length));
  // ponytail: pairwise identity checks for at most one page per source; index identities if this bound grows.
  for (let index = 0; index < length; index += 1) {
    for (const jobs of jobLists) {
      const job = jobs[index];
      if (!job) continue;
      const group = groups.find((items) => items.some((item) => sameJob(item, job)));
      if (group) group.push(job);
      else groups.push([job]);
    }
  }
  return groups.slice(0, limit).map((items) => {
    const locations = [...new Set(items.map((job) => job.location).filter(Boolean))];
    const modes = new Set(items.map(inferWorkMode).filter((mode) => mode !== "unknown"));
    if (modes.has("onsite") || modes.has("hybrid")) modes.delete("non-remote");
    return {
      ...items[0],
      description: items.map((job) => job.description).filter(Boolean).sort((a, b) => b.length - a.length)[0] ?? null,
      applyUrl: items.find((job) => job.applyUrl)?.applyUrl ?? null,
      location: locations.join("; ") || null,
      locations,
      workModeHint: modes.size > 1 ? "conflict" : [...modes][0] ?? "unknown",
      listings: items.map(({ id, source, title, url, applyUrl, location, date }) => ({ id, source, title, url, applyUrl, location, date })),
    };
  });
}

export function isSearchSaturated(mergedCount, limit) {
  return limit > 0 && mergedCount >= limit;
}

export function prepareSearchResults(jobLists, options = {}) {
  const limit = options.limit ?? 10;
  const candidates = mergeJobLists(jobLists);

  // Annotate each candidate with preflight screening
  for (const job of candidates) {
    job.preflight = preflightScreening(job);
  }

  // Check application log
  const logRows = options.applicationLog
    ? options.applicationLog
    : options.logPath !== false
      ? loadApplicationLog(options.logPath || DEFAULT_LOG)
      : [];

  if (logRows.length > 0) {
    for (const job of candidates) {
      const match = matchApplicationLog(job, logRows);
      if (match && match.applied) {
        job.alreadyApplied = true;
        job.historyMatch = match;
      } else {
        job.alreadyApplied = false;
      }
    }
  } else {
    for (const job of candidates) {
      job.alreadyApplied = false;
    }
  }

  const reviewable = candidates.filter((job) =>
    job.listings.some((listing) => matchesRecency(listing.date, options.jobage ?? 0)) &&
    job.listings.some((listing) => matchesTitleQuery(listing, options.query)) &&
    matchesWorkMode(job, options.remote),
  );

  const appliedCandidates = reviewable.filter((job) => job.alreadyApplied);
  const unappliedCandidates = reviewable.filter((job) => !job.alreadyApplied);

  const pool = options.includeApplied ? reviewable : unappliedCandidates;

  // Above-entry postings are excluded by default and kept
  // apart in aboveEntryCandidates so the count stays visible; --include-senior lists them last.
  const nonSenior = pool.filter((job) => !job.preflight?.seniorityRisk);
  const aboveEntryCandidates = pool.filter((job) => job.preflight?.seniorityRisk);
  const resultsPool = options.includeSenior ? [...nonSenior, ...aboveEntryCandidates] : nonSenior;

  return {
    results: resultsPool.slice(0, limit),
    remainingCandidates: resultsPool.slice(limit),
    appliedCandidates,
    aboveEntryCandidates: options.includeSenior ? [] : aboveEntryCandidates,
    candidateStats: {
      retrieved: jobLists.reduce((sum, jobs) => sum + jobs.length, 0),
      unique: candidates.length,
      filtered: candidates.length - reviewable.length,
      reviewable: reviewable.length,
      needsWorkModeReview: reviewable.filter((job) => ["unknown", "conflict", "non-remote"].includes(job.workModeHint)).length,
      alreadyApplied: appliedCandidates.length,
      seniorityRiskCount: reviewable.filter((job) => job.preflight?.seniorityRisk).length,
      frenchMandatoryCount: reviewable.filter((job) => job.preflight?.frenchMandatory).length,
      licenseRequiredCount: reviewable.filter((job) => job.preflight?.licenseRequired).length,
    },
  };
}

async function fetchHtml(url) {
  assertNetworkAccess();
  let delay = 500;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const response = await fetch(url, {
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
        "X-Requested-With": "XMLHttpRequest",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
    });

    if (response.status === 404) return "";
    if (response.status !== 429 && response.status < 500) {
      if (!response.ok) {
        throw new Error(`Request failed: ${response.status} ${response.statusText}`);
      }
      return response.text();
    }
    if (attempt === 3) {
      throw new Error(`Request failed: ${response.status} ${response.statusText}`);
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay *= 2;
  }
  return "";
}

function parseInteger(name, value, minimum, maximum) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    throw Object.assign(new Error(`--${name} must be an integer`), {
      code: "BAD_ARG",
    });
  }
  const parsed = Number.parseInt(value, 10);
  if (parsed < minimum || parsed > maximum) {
    throw Object.assign(
      new Error(`--${name} must be between ${minimum} and ${maximum}`),
      { code: "BAD_ARG" },
    );
  }
  return parsed;
}

export function parseCliArgs(argv) {
  const aliases = { q: "query", l: "location", n: "limit", h: "help" };
  const allowed = new Set([
    "query",
    "location",
    "jobage",
    "remote",
    "page",
    "limit",
    "pages",
    "format",
    "help",
    "include-applied",
    "exclude-senior",
    "include-senior",
    "log",
    "out",
    "sources",
  ]);
  const positionals = [];
  const flags = {};

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument.startsWith("-")) {
      positionals.push(argument);
      continue;
    }
    const rawName = argument.replace(/^-+/, "");
    const name = aliases[rawName] ?? rawName;
    if (!allowed.has(name)) {
      throw Object.assign(new Error(`Unknown option: ${argument}`), {
        code: "BAD_ARG",
      });
    }
    if (name === "help") {
      flags.help = true;
      continue;
    }
    if (name === "include-applied") {
      flags.includeApplied = true;
      continue;
    }
    if (name === "exclude-senior") {
      flags.excludeSenior = true;
      continue;
    }
    if (name === "include-senior") {
      flags.includeSenior = true;
      continue;
    }
    const value = argv[index + 1];
    if (!value || value.startsWith("-")) {
      throw Object.assign(new Error(`${argument} requires a value`), {
        code: "BAD_ARG",
      });
    }
    flags[name] = value;
    index += 1;
  }

  const command = positionals[0];
  if (!command || flags.help) return { command, help: true };
  if (!["search", "detail", "screen"].includes(command)) {
    throw Object.assign(new Error(`Unknown command: ${command}`), {
      code: "BAD_CMD",
    });
  }
  if (command === "screen") {
    if (positionals.length < 2) {
      throw Object.assign(new Error("screen requires search JSON files, posting .txt files or LinkedIn ids"), { code: "NO_ID" });
    }
    const format = flags.format ?? "plain";
    if (!["json", "plain"].includes(format)) {
      throw Object.assign(new Error("--format must be json or plain"), { code: "BAD_ARG" });
    }
    return { command, inputs: positionals.slice(1), format, out: flags.out ? path.resolve(flags.out) : null };
  }
  if (command === "detail") {
    if (!positionals[1]) {
      throw Object.assign(new Error("detail requires an <id|url>"), {
        code: "NO_ID",
      });
    }
    if (positionals.length > 2) {
      throw Object.assign(new Error("detail accepts one <id|url>"), {
        code: "BAD_ARG",
      });
    }
    const format = flags.format ?? "json";
    if (!["json", "plain"].includes(format)) {
      throw Object.assign(new Error("--format must be json or plain"), {
        code: "BAD_ARG",
      });
    }
    return { command, id: positionals[1], format };
  }

  if (!flags.location) {
    throw Object.assign(new Error("search requires --location/-l"), {
      code: "NO_LOCATION",
    });
  }
  const format = flags.format ?? "json";
  if (!FORMATS.has(format)) {
    throw Object.assign(new Error("--format must be json, table, or plain"), {
      code: "BAD_ARG",
    });
  }
  if (flags.remote && !WORK_MODES.has(flags.remote.toLowerCase())) {
    throw Object.assign(
      new Error("--remote must be remote, hybrid, onsite, or on-site"),
      { code: "BAD_ARG" },
    );
  }

  const sources = flags.sources ? flags.sources.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean) : null;
  if (sources && (sources.length === 0 || sources.some((value) => !["linkedin", "indeed"].includes(value)))) {
    throw Object.assign(new Error("--sources must list linkedin and/or indeed, comma-separated"), { code: "BAD_ARG" });
  }

  return {
    command,
    query: flags.query,
    location: flags.location,
    sources: sources ?? ["linkedin", "indeed"],
    sourcesExplicit: Boolean(sources),
    jobage: flags.jobage ? parseInteger("jobage", flags.jobage, 0, 365) : DEFAULT_JOBAGE_DAYS,
    remote: flags.remote?.toLowerCase(),
    page: flags.page ? parseInteger("page", flags.page, 1, 100) : 1,
    limit: flags.limit ? parseInteger("limit", flags.limit, 0, MAX_LINKEDIN_PAGES * LINKEDIN_PAGE_SIZE) : DEFAULT_LINKEDIN_PAGES * LINKEDIN_PAGE_SIZE,
    pages: flags.pages ? parseInteger("pages", flags.pages, 1, MAX_LINKEDIN_PAGES) : DEFAULT_LINKEDIN_PAGES,
    format,
    includeApplied: Boolean(flags.includeApplied),
    excludeSenior: !flags.includeSenior,
    includeSenior: Boolean(flags.includeSenior),
    logPath: flags.log ? path.resolve(flags.log) : DEFAULT_LOG,
  };
}

function normalizeJobId(value) {
  return (
    value.match(/urn:li:jobPosting:(\d+)/)?.[1] ??
    value.match(/\/(\d{6,})(?:\/|\?|$)/)?.[1] ??
    value.match(/^(\d{6,})$/)?.[1] ??
    null
  );
}

function renderTable(jobs) {
  if (jobs.length === 0) return "No results.";
  const header = ["SOURCE", "ID", "TITLE", "COMPANY", "FLAGS", "LOCATION", "DATE"];
  const rows = jobs.map((job) => {
    const flags = [];
    if (job.alreadyApplied) flags.push("APPLIED");
    if (job.preflight?.frenchMandatory) flags.push("FRENCH");
    if (job.preflight?.licenseRequired) flags.push("LIC/VEHICLE?");
    if (job.preflight?.clearanceRequired) flags.push("CLEARANCE?");
    if (job.preflight?.seniorityRisk) flags.push("SENIOR");
    return [
      job.source,
      job.id,
      job.title,
      job.company ?? "-",
      flags.join(",") || job.preflight?.suggestedAction || "Review",
      job.location ?? "-",
      job.date ?? "-",
    ];
  });
  const widths = header.map((value, column) =>
    Math.min(
      44,
      Math.max(value.length, ...rows.map((row) => String(row[column]).length)),
    ),
  );
  return [header, ...rows]
    .map((row) =>
      row
        .map((value, column) =>
          String(value).slice(0, widths[column]).padEnd(widths[column]),
        )
        .join("  ")
        .trimEnd(),
    )
    .join("\n");
}

export async function runSearch(options, {
  linkedin = (input) => fetchLinkedinPages(input),
  indeed = fetchIndeedJobs,
  indeedStatusPath = INDEED_STATUS_PATH,
} = {}) {
  if (options.limit > 0) assertNetworkAccess();
  const requested = options.sources ?? ["linkedin", "indeed"];
  const cooldown = requested.includes("indeed") && !options.sourcesExplicit ? readIndeedCooldown(indeedStatusPath) : null;
  const skipped = new Map();
  if (options.limit === 0) {
    skipped.set("linkedin", "skipped").set("indeed", "skipped");
  } else {
    for (const source of ["linkedin", "indeed"]) if (!requested.includes(source)) skipped.set(source, "skipped");
    if (cooldown) skipped.set("indeed", "skipped-blocked");
  }
  const run = (source, fn) => (skipped.has(source) ? Promise.resolve([]) : fn(options));
  const [linkedinResult, indeedResult] = await Promise.allSettled([run("linkedin", linkedin), run("indeed", indeed)]);
  const sourceErrors = [
    ["linkedin", linkedinResult],
    ["indeed", indeedResult],
  ]
    .filter(([, result]) => result.status === "rejected")
    .map(([source, result]) => ({
      source,
      ...errorDetails(result.reason),
    }));
  for (const failure of sourceErrors) {
    if (failure.source !== "indeed") continue;
    if (failure.code === "INDEED_BLOCKED" || failure.code === "INDEED_RATE_LIMITED") {
      writeIndeedCooldown(failure.code, indeedStatusPath);
      failure.help = INDEED_BLOCKED_HELP;
    }
  }
  const attempted = ["linkedin", "indeed"].filter((source) => !skipped.has(source));
  if (attempted.length > 0 && sourceErrors.length === attempted.length) {
    throw Object.assign(new Error(attempted.length === 2 ? "LinkedIn and Indeed searches both failed" : `${attempted[0]} search failed and no other source ran`), {
      code: "SOURCE_FAILED",
      sources: sourceErrors,
    });
  }
  const linkedinJobs = linkedinResult.status === "fulfilled" ? linkedinResult.value : [];
  const indeedJobs = indeedResult.status === "fulfilled" ? indeedResult.value : [];
  const { results: jobs, remainingCandidates, appliedCandidates = [], aboveEntryCandidates = [], candidateStats } = prepareSearchResults([indeedJobs, linkedinJobs], options);
  const reviewable = [...jobs, ...remainingCandidates];
  const sourceStats = Object.fromEntries([
    ["linkedin", linkedinJobs, (linkedinJobs.pagesFetched ?? 1) * LINKEDIN_PAGE_SIZE],
    ["indeed", indeedJobs, options.limit],
  ].map(([source, rawJobs, requested]) => [source, {
    status: skipped.get(source) ?? (sourceErrors.some((error) => error.source === source) ? "failed" : "ok"),
    retrieved: rawJobs.length,
    afterFilter: reviewable.reduce((sum, job) => sum + job.listings.filter((listing) => listing.source === source).length, 0),
    upstreamLimitReached: requested > 0 && rawJobs.length >= requested,
  }]));
  const upstreamLimitReached = Object.values(sourceStats).some((stats) => stats.upstreamLimitReached);
  const saturated = isSearchSaturated(candidateStats.reviewable, options.limit);
  const bySource = Object.fromEntries(
    ["linkedin", "indeed"].map((source) => [
      source,
      jobs.filter((job) => job.source === source).length,
    ]),
  );

  const payload = {
    meta: {
      status: options.limit === 0 ? "skipped" : sourceErrors.length > 0 || skipped.size > 0 ? "partial" : "ok",
      count: jobs.length,
      page: options.page,
      bySource,
      sourceStats,
      candidateStats,
      appliedFiltered: appliedCandidates.length,
      aboveEntryFiltered: aboveEntryCandidates.length,
      upstreamLimitReached,
      saturated,
      verificationRequired: [
        "applicationStatus",
        "employmentType",
        "workMode",
      ],
      ...(sourceErrors.length > 0 ? { warnings: sourceErrors } : {}),
      ...(cooldown ? { indeedCooldown: { ...cooldown, help: INDEED_BLOCKED_HELP } } : {}),
    },
    results: jobs,
    remainingCandidates,
    appliedCandidates,
    aboveEntryCandidates,
  };

  if (options.format === "table") {
    process.stdout.write(`${renderTable(jobs)}\n`);
  } else if (options.format === "plain") {
    process.stdout.write(
      `${jobs
        .map((job) => {
          const flags = [];
          if (job.alreadyApplied) flags.push("[ALREADY APPLIED]");
          if (job.preflight?.frenchMandatory) flags.push("[VERIFY FRENCH]");
          if (job.preflight?.licenseRequired) flags.push("[VERIFY LICENCE/VEHICLE]");
          if (job.preflight?.clearanceRequired) flags.push("[VERIFY CLEARANCE]");
          if (job.preflight?.seniorityRisk) flags.push("[ABOVE ENTRY LEVEL]");
          const flagStr = flags.length ? ` ${flags.join(" ")}` : "";
          return `[${job.source}] ${job.title}${flagStr}\n${job.company ?? "-"} | ${job.location ?? "-"} | ${job.date ?? "-"}\n${job.url}`;
        })
        .join("\n\n")}\n`,
    );
  } else {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  }
  if (options.format !== "json") {
    if (upstreamLimitReached) {
      process.stderr.write(
        `${JSON.stringify({ warning: "A source reached its requested limit; this does not establish unique-candidate coverage or fit", code: "UPSTREAM_LIMIT_REACHED" })}\n`,
      );
    }
    if (aboveEntryCandidates.length > 0) {
      process.stderr.write(
        `${JSON.stringify({ warning: `${aboveEntryCandidates.length} above-entry-level titles excluded (JSON aboveEntryCandidates); years in the body are checked with the screen command`, code: "ABOVE_ENTRY_EXCLUDED" })}\n`,
      );
    }
    if (remainingCandidates.length > 0) {
      process.stderr.write(
        `${JSON.stringify({ warning: `${remainingCandidates.length} additional candidates retained in JSON remainingCandidates; review them before shortlisting`, code: "ADDITIONAL_CANDIDATES" })}\n`,
      );
    }
    if (options.remote) {
      process.stderr.write(
        `${JSON.stringify({ warning: "Work mode and employment type require full-posting verification", code: "METADATA_UNVERIFIED" })}\n`,
      );
    }
    for (const warning of sourceErrors) {
      writeError(`${warning.source}: ${warning.error}${warning.help ? ` ${warning.help}` : ""}`, warning.code ?? "SOURCE_FAILED");
    }
    if (cooldown) {
      writeError(`indeed: skipped until ${cooldown.until} after ${cooldown.code}. ${INDEED_BLOCKED_HELP} Pass --sources linkedin,indeed to try again sooner.`, "INDEED_SKIPPED");
    }
  }
  return payload;
}

async function runDetail(options) {
  const id = normalizeJobId(options.id);
  if (!id) {
    throw Object.assign(new Error(`Could not parse a job ID from "${options.id}"`), {
      code: "BAD_ID",
    });
  }
  const html = await fetchHtml(`${DETAIL_URL}/${id}`);
  if (!html) {
    throw Object.assign(new Error("Job not found"), { code: "NOT_FOUND" });
  }
  const job = parseJobDetail(html, id);
  if (options.format === "plain") {
    process.stdout.write(
      [
        job.title,
        `${job.company ?? "-"} | ${job.location ?? "-"}`,
        job.seniority ? `Seniority: ${job.seniority}` : null,
        job.employmentType ? `Employment: ${job.employmentType}` : null,
        job.jobFunction ? `Function: ${job.jobFunction}` : null,
        job.industries ? `Industries: ${job.industries}` : null,
        `Entry level: ${entryLevelVerdict(job).status.toUpperCase()} (${entryLevelVerdict(job).reason})`,
        "",
        job.description ?? "(no description)",
        "",
        `URL: ${job.url}`,
        job.applyUrl ? `Apply: ${job.applyUrl}` : null,
      ]
        .filter((line) => line !== null)
        .join("\n") + "\n",
    );
  } else {
    process.stdout.write(`${JSON.stringify(job, null, 2)}\n`);
  }
}

// screen: read each lead's body and apply the entry-level gate.
// Inputs: search JSON files (results + remainingCandidates are screened; applied and
// already-excluded leads are skipped), posting text files saved from a browser
// (tmp/<slug>-visible.txt; first line = title) and LinkedIn ids or URLs.
export async function runScreen(options, { fetchDetail = (id) => fetchHtml(`${DETAIL_URL}/${id}`).then((html) => (html ? parseJobDetail(html, id) : null)), pauseMs = 1200, write = (text) => process.stdout.write(text) } = {}) {
  const leads = new Map();
  for (const input of options.inputs) {
    if (/\.json$/i.test(input)) {
      const data = JSON.parse(fs.readFileSync(input, "utf8"));
      const list = Array.isArray(data) ? data : [...(data.results ?? []), ...(data.remainingCandidates ?? [])];
      for (const job of list) if (job?.id && !leads.has(String(job.id))) leads.set(String(job.id), { id: String(job.id), title: job.title, company: job.company, url: job.url, description: job.description ?? null, source: job.source ?? "linkedin" });
    } else if (/\.(txt|md)$/i.test(input)) {
      const text = fs.readFileSync(input, "utf8");
      const title = text.split(/\r?\n/).find((line) => line.trim())?.trim() ?? path.basename(input);
      leads.set(input, { id: input, title, company: null, url: input, description: text, source: "text" });
    } else {
      const id = normalizeJobId(input);
      if (!id) throw Object.assign(new Error(`Could not parse a job ID from "${input}"`), { code: "BAD_ID" });
      if (!leads.has(id)) leads.set(id, { id, title: "", company: null, url: `https://www.linkedin.com/jobs/view/${id}`, description: null, source: "linkedin" });
    }
  }
  const verdicts = [];
  let fetched = 0;
  for (const lead of leads.values()) {
    let job = lead;
    const titleOnly = entryLevelVerdict({ title: lead.title ?? "" });
    if (titleOnly.status !== "skip" && !lead.description && lead.source === "linkedin") {
      if (fetched > 0 && pauseMs > 0) await new Promise((resolve) => setTimeout(resolve, pauseMs));
      fetched += 1;
      const detail = await fetchDetail(lead.id).catch((error) => ({ error: error.message }));
      if (detail && !detail.error) job = { ...lead, ...detail, title: detail.title || lead.title, company: detail.company || lead.company };
    }
    const verdict = entryLevelVerdict({ title: job.title ?? "", description: job.description ?? "" });
    verdicts.push({ id: lead.id, title: job.title, company: job.company, url: job.url ?? lead.url, status: verdict.status, reason: verdict.reason, description: job.description ?? null });
  }
  const order = { pass: 0, unknown: 1, skip: 2 };
  verdicts.sort((a, b) => order[a.status] - order[b.status]);
  const summary = { pass: 0, unknown: 0, skip: 0 };
  for (const item of verdicts) summary[item.status] += 1;
  if (options.out) fs.writeFileSync(options.out, `${JSON.stringify({ summary, verdicts }, null, 2)}\n`);
  if (options.format === "json") {
    write(`${JSON.stringify({ summary, verdicts: verdicts.map(({ description, ...rest }) => rest) }, null, 2)}\n`);
  } else {
    write(`${verdicts.map((item) => `${item.status.toUpperCase().padEnd(7)} ${item.company ?? "-"} — ${item.title ?? "-"}\n        ${item.reason}\n        ${item.url}`).join("\n")}\n\npass ${summary.pass} · unknown ${summary.unknown} · skip ${summary.skip}${options.out ? ` · bodies saved to ${options.out}` : ""}\n`);
  }
  return { summary, verdicts };
}

export async function runAlerts(argv, { logPath = DEFAULT_LOG, write = (text) => process.stdout.write(text) } = {}) {
  const { collectAlertFiles, extractJobsFromFile } = await import("./job-alerts.mjs");
  const inputs = [];
  let format = "json";
  let includeApplied = false;
  let jobage = 0;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--help" || argument === "-h") {
      write(ALERTS_HELP);
      return 0;
    }
    if (argument === "--format") format = argv[++index];
    else if (argument === "--include-applied") includeApplied = true;
    else if (argument === "--jobage") jobage = parseInteger("jobage", argv[++index], 0, 365);
    else if (argument.startsWith("-")) throw Object.assign(new Error(`Unknown option: ${argument}`), { code: "BAD_ARG" });
    else inputs.push(argument);
  }
  if (!["json", "plain"].includes(format)) throw Object.assign(new Error("--format must be json or plain"), { code: "BAD_ARG" });
  if (inputs.length === 0) throw Object.assign(new Error("alerts requires at least one saved alert email file or folder"), { code: "NO_INPUT" });

  const files = collectAlertFiles(inputs);
  const perFile = files.map((file) => ({ file: path.basename(file), jobs: extractJobsFromFile(file) }));
  const jobs = perFile.flatMap((entry) => entry.jobs);
  const { results, remainingCandidates, appliedCandidates = [], candidateStats } = prepareSearchResults([jobs], {
    limit: Math.max(jobs.length, 1),
    jobage,
    includeApplied,
    logPath,
  });
  const payload = {
    meta: {
      status: "ok",
      source: "alert-email",
      files: perFile.map((entry) => ({ file: entry.file, jobs: entry.jobs.length })),
      count: results.length,
      candidateStats,
      appliedFiltered: appliedCandidates.length,
      verificationRequired: ["officialPosting", "applicationStatus", "workMode", "fullDescription"],
      note: "Alert emails give title, company and location only. Open each official posting in a browser and import it with --browser-text before triage.",
    },
    results,
    remainingCandidates,
    appliedCandidates,
  };
  if (format === "plain") {
    write(`${results.map((job) => `[${job.source} alert] ${job.title}${job.alreadyApplied ? " [ALREADY APPLIED]" : ""}\n${job.company ?? "-"} | ${job.location ?? "-"} | received ${job.date ?? "-"}\n${job.url}`).join("\n\n")}\n`);
  } else {
    write(`${JSON.stringify(payload, null, 2)}\n`);
  }
  return 0;
}

const ALERTS_HELP = `Read saved job-alert emails (Indeed or LinkedIn) instead of querying Indeed.

Usage:
  npm run search-jobs -- alerts <file-or-folder>... [--format json|plain] [--jobage N] [--include-applied]

Accepts .eml (saved message), .html/.htm, .mhtml or .txt. Folders are read for those
extensions. Jobs are deduplicated by Indeed jk / LinkedIn job ID and checked against
application-log.md. No request is sent to Indeed or LinkedIn.
`;

const HELP = `Search LinkedIn and Indeed Canada job listings (personal, low-volume use only).

Usage:
  npm run search-jobs -- search -q "<role>" -l "<location>" [options]
  npm run search-jobs -- detail <linkedin-id|url> [--format json|plain]
  npm run search-jobs -- screen <search.json|posting.txt|linkedin-id ...> [--format plain|json] [--out file.json]
                       Reads each lead's body and applies the entry-level gate: required
                       experience must be at most 2 years, or a range topping out at 3.
  npm run search-jobs -- careers <employer-url> [--detail] [--max-pages 3]
  npm run search-jobs -- careers --help
  npm run search-jobs -- alerts <saved-alert-emails> [--format json|plain]

Search options:
  --query, -q          Role or keywords; title:"..." is local OR title filtering
  --location, -l       Required location string
  --jobage             Posted within 0-365 days; default 7. Use 0 for no date limit (older leads
                       are rarely worth a tailored application).
  --remote             remote | hybrid | onsite (unknown/conflicting hints require review)
  --page               Page number per source, 1-100
  --limit, -n          Primary result limit, 0-50 (default 30); JSON retains already fetched overflow
  --pages              LinkedIn pages of 10 to fetch while each page comes back full, 1-5
                       (default 3, 1.5 s pause between pages)
  --format             json | table | plain
  --include-applied    Include jobs already in application-log.md (default: filtered out)
  --include-senior     Also list titles above entry level (senior, lead, manager, II, intermediate ...);
                       by default they are excluded and kept in JSON aboveEntryCandidates
  --exclude-senior     Accepted for old commands; exclusion is now the default
  --log <path>         Path to custom application-log.md (defaults to workspace log)
  --sources <list>     linkedin,indeed (default both). After Indeed answers 403 the CLI skips
                       Indeed for 24 hours; list indeed explicitly to try again sooner.
`;

export async function main(argv = process.argv.slice(2)) {
  try {
    if (argv[0] === "careers") return await (await import("./crawl-careers.mjs")).main(argv.slice(1));
    if (argv[0] === "alerts") return await runAlerts(argv.slice(1));
    const options = parseCliArgs(argv);
    if (options.help) {
      process.stdout.write(HELP);
      return 0;
    }
    if (options.command === "search") await runSearch(options);
    else if (options.command === "screen") await runScreen(options);
    else await runDetail(options);
    return 0;
  } catch (error) {
    writeError(errorDetails(error).error, error.code ?? error.cause?.code ?? "SEARCH_FAILED", error.sources);
    return 1;
  }
}

const directPath = process.argv[1]
  ? pathToFileURL(path.resolve(process.argv[1])).href
  : "";
if (import.meta.url === directPath) {
  main().then((code) => { process.exitCode = code; });
}
