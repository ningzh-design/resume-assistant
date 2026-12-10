#!/usr/bin/env node

import path from "node:path";
import { execFile } from "node:child_process";
import { parseArgs, promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { extractJobPosting, extractStructuredJobs } from "./import-job.mjs";
import { assertNetworkAccess, canonicalJobUrl, extractTitleTerms, normalizeLocation, prepareSearchResults } from "./search-linkedin-jobs.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const execute = promisify(execFile);
const HELP = `Collect employer/ATS job leads with Crawl4AI (no LLM/API key).

Usage: npm run search-jobs -- careers <https-url> [options]
       npm run search-jobs -- careers <vacancy-url> [<vacancy-url> ...] --detail
  --detail          Read 1-5 explicit vacancies in one browser; no link expansion
  --max-pages       Crawl 1-10 pages on the seed domain (default 3, depth 2)
  --query, -q       All plain-text words in title/body, or title:"..." OR clauses
  --location, -l    Location text filter; unknown locations remain for review
  --remote          remote | hybrid | onsite | on-site
  --jobage          0-365 days; 0 means no date limit (default)
  --limit, -n       Primary results, 1-10 (default 10); JSON retains overflow
  --wait-for        CSS selector to await, e.g. "css:main .job"
  --format          json | plain (default json)
  --help, -h        Show help

Run npm run setup-crawl4ai first. Cross-origin links are returned for review.
Normal page redirects may load another origin; its links are not expanded.
Results require visible-posting verification before the normal import-job flow.
This product includes software developed by UncleCode (https://x.com/unclecode)
as part of the Crawl4AI project (https://github.com/unclecode/crawl4ai).
`;

function httpUrl(value, base) {
  try {
    const url = new URL(value, base);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function parseCrawlArgs(argv) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    detail: { type: "boolean", default: false },
    "max-pages": { type: "string", default: "3" },
    query: { type: "string", short: "q" },
    location: { type: "string", short: "l" },
    remote: { type: "string" },
    jobage: { type: "string", default: "0" },
    limit: { type: "string", short: "n", default: "10" },
    "wait-for": { type: "string" },
    format: { type: "string", default: "json" },
    help: { type: "boolean", short: "h" },
  } });
  if (values.help) return { help: true };
  const inputs = positionals.map((value) => httpUrl(value));
  if (!inputs.length || inputs.some((url) => !url)) throw new Error("careers requires HTTP(S) URLs without embedded credentials");
  if (inputs.length > (values.detail ? 5 : 1)) throw new Error("Use one discovery URL, or at most 5 vacancy URLs with --detail");
  const urls = [...new Map(inputs.map((url) => {
    const clean = new URL(url);
    clean.hash = "";
    return [canonicalJobUrl(clean.href) || clean.href, clean.href];
  })).values()];
  for (const [key, minimum, maximum] of [["max-pages", 1, 10], ["limit", 1, 10], ["jobage", 0, 365]]) {
    if (!/^\d+$/.test(values[key]) || Number(values[key]) < minimum || Number(values[key]) > maximum) {
      throw new Error(`--${key} must be an integer between ${minimum} and ${maximum}`);
    }
  }
  if (!["json", "plain"].includes(values.format)) throw new Error("--format must be json or plain");
  if (values.remote && !["remote", "hybrid", "onsite", "on-site"].includes(values.remote)) throw new Error("Invalid --remote work mode");
  if (values["wait-for"] && !/^css:\S/.test(values["wait-for"])) throw new Error("--wait-for must begin with css: followed by a selector");
  return { ...values, url: urls[0], urls, limit: Number(values.limit), jobage: Number(values.jobage),
    maxPages: values.detail ? urls.length : Number(values["max-pages"]), waitFor: values["wait-for"] };
}

export function collectCrawledJobs(pages, options, now = new Date()) {
  const jobs = [];
  const pagesForReview = [];
  const warnings = [];
  const discoveredLinks = new Map();
  let expired = 0;
  for (const page of pages) {
    const pageUrl = httpUrl(page.finalUrl || page.url);
    if (!page.success || (page.statusCode && page.statusCode >= 400) || !pageUrl) {
      warnings.push({ url: page.url, error: page.error || `HTTP ${page.statusCode || "failure"}` });
      continue;
    }
    for (const link of [...(page.links?.internal ?? []), ...(page.links?.external ?? [])]) {
      const url = httpUrl(link.href, pageUrl);
      if (url && /job|career|vacanc|position|opening|recruit/i.test(`${url} ${link.text ?? ""}`)) {
        discoveredLinks.set(url, { url, text: link.text || null });
      }
    }
    const structured = extractStructuredJobs(page.html);
    if (!structured.length && !options.detail) {
      pagesForReview.push({ url: pageUrl, fetchedAt: page.fetchedAt, reason: "No JobPosting data; inspect links or use --detail for a vacancy", text: page.markdown });
      continue;
    }
    for (const [index, data] of (structured.length ? structured : [null]).entries()) {
      // Parse each JSON-LD vacancy separately so list-page text cannot contaminate its JD.
      const html = data ? `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>` : page.html;
      const extracted = extractJobPosting(html, pageUrl);
      const description = extracted.sourceDescription || extracted.description || "";
      if (/no longer accepting applications|(?:this|the) (?:position|job|role) (?:is |has been )?(?:no longer available|closed|filled)/i.test(`${page.markdown ?? ""}\n${description}`)) {
        pagesForReview.push({ url: pageUrl, fetchedAt: page.fetchedAt, reason: "Page reports a closed or unavailable vacancy", text: page.markdown });
        continue;
      }
      if (!data && (!extracted.title || description.length < 200 || /^(?:sign in|log ?in|access denied|verify|checking|captcha)\b/i.test(extracted.title)
        || !/responsibilit|qualification|requirement|job description|about (?:the|this) (?:role|position)|what you(?:'|’)ll/i.test(description))) {
        pagesForReview.push({ url: pageUrl, fetchedAt: page.fetchedAt, reason: "Could not identify a usable vacancy body", text: page.markdown });
        continue;
      }
      const deadline = extracted.validThrough;
      const deadlineTime = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(deadline) ? `${deadline}T23:59:59.999Z` : deadline);
      if (Number.isFinite(deadlineTime) && deadlineTime < now.getTime()) { expired += 1; continue; }
      const structuredUrl = data?.url ? canonicalJobUrl(httpUrl(data.url, pageUrl)) : null;
      const vacancyUrl = (structured.length > 1 && structuredUrl === canonicalJobUrl(pageUrl) ? null : structuredUrl)
        || (structured.length <= 1 ? canonicalJobUrl(pageUrl) : null);
      jobs.push({
        id: vacancyUrl || `${pageUrl}#posting-${data?.identifier?.value ?? index}`,
        source: "crawl4ai", fetchedVia: "crawl4ai", fetchedAt: page.fetchedAt,
        pageUrl, url: vacancyUrl, applyUrl: null,
        title: extracted.title || "(untitled)", company: extracted.company || null,
        location: extracted.location || null, date: /^\d{4}-\d{2}-\d{2}/.exec(extracted.datePosted)?.[0] || null,
        datePosted: extracted.datePosted || null,
        description: description || null,
        employmentType: extracted.employmentType || null, salary: extracted.salary || null,
        validThrough: deadline || null,
        isRemote: data?.jobLocationType === "TELECOMMUTE" ? true : null,
        extractionStatus: extracted.status,
        verification: "official-unverified",
      });
    }
  }
  const filtered = jobs.filter((job) => {
    const words = extractTitleTerms(options.query).length ? [] : (options.query ?? "").toLocaleLowerCase().split(/\s+/).filter(Boolean);
    const text = `${job.title}\n${job.description ?? ""}`.toLocaleLowerCase();
    const location = normalizeLocation(job.location);
    return words.every((word) => text.includes(word)) && (!options.location || !location || normalizeLocation(options.location).split(" ").every((word) => ` ${location} `.includes(` ${word} `)));
  });
  const prepared = prepareSearchResults([filtered], options);
  return {
    meta: {
      status: warnings.length === pages.length ? "failed" : warnings.length || pagesForReview.length ? "partial" : "ok",
      source: "crawl4ai", seedUrl: options.url, seedUrls: options.urls || [options.url], pagesCrawled: pages.length,
      pageLimitReached: pages.length >= options.maxPages,
      count: prepared.results.length, extracted: jobs.length, expired,
      queryFiltered: jobs.length - filtered.length,
      candidateStats: prepared.candidateStats,
      verificationRequired: ["completeDescription", "applicationStatus", "datePosted", "employmentType", "workMode", "locationEligibility"],
      warnings,
    },
    results: prepared.results, remainingCandidates: prepared.remainingCandidates,
    pagesForReview, discoveredLinks: [...discoveredLinks.values()],
  };
}

export async function searchCareers(options) {
  assertNetworkAccess();
  const startedAt = Date.now();
  let stdout;
  try {
    const child = execute(path.join(ROOT, ".venv-crawl4ai/bin/python"), [path.join(ROOT, "scripts/crawl-careers.py")], {
      cwd: ROOT, timeout: (options.maxPages + 1) * 60000, maxBuffer: 32 * 1024 * 1024,
      env: { ...process.env, CRAWL4_AI_BASE_DIRECTORY: ROOT,
        PLAYWRIGHT_BROWSERS_PATH: path.join(ROOT, ".crawl4ai/browsers"),
        XDG_CACHE_HOME: path.join(ROOT, ".crawl4ai/cache") },
    });
    child.child.stdin.end(JSON.stringify(options));
    ({ stdout } = await child);
  } catch (error) {
    if (error.code === "ENOENT") throw new Error("Crawl4AI is not installed. Run npm run setup-crawl4ai first.");
    throw new Error(error.stderr?.trim() || error.message);
  }
  const pages = JSON.parse(stdout);
  if (!Array.isArray(pages) || !pages.length) throw new Error("Crawl4AI returned no page results; this is not a verified empty job board");
  const output = collectCrawledJobs(pages, options);
  output.meta.elapsedMs = Date.now() - startedAt;
  return output;
}

export async function main(argv) {
  try {
    const options = parseCrawlArgs(argv);
    if (options.help) { process.stdout.write(HELP); return 0; }
    const output = await searchCareers(options);
    if (options.format === "json") process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
    else {
      for (const job of [...output.results, ...output.remainingCandidates]) process.stdout.write(`${job.title}\n${job.company || "?"} | ${job.location || "?"} | ${job.verification}\n${job.url || job.pageUrl}\n${job.description || "(body missing)"}\n\n`);
      for (const page of output.pagesForReview) process.stdout.write(`Needs review: ${page.url}\n${page.text}\n\n`);
      for (const link of output.discoveredLinks) process.stdout.write(`Discovered: ${link.text || ""} ${link.url}\n`);
      process.stderr.write(`${JSON.stringify(output.meta)}\n`);
    }
    return output.meta.status === "failed" ? 1 : 0;
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ error: error.message, code: error.code || "CRAWL_FAILED" })}\n`);
    return 1;
  }
}
