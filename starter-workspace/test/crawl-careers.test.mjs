import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { collectCrawledJobs, parseCrawlArgs } from "../scripts/crawl-careers.mjs";

const seed = "https://acme.example/careers";
const now = new Date("2026-09-12T12:00:00Z");
const options = (...args) => parseCrawlArgs([seed, ...args]);
const vacancies = (output) => [...output.results, ...output.remainingCandidates];
function posting(overrides = {}) {
  return {
    "@type": "JobPosting", title: "Product Designer",
    hiringOrganization: { name: "Acme" },
    description: "<p>Design accessible products and test them with customers.</p>",
    jobLocation: { address: { addressLocality: "Vancouver", addressCountry: "CA" } },
    ...overrides,
  };
}
function page(jobs = [], overrides = {}) {
  return {
    url: seed, finalUrl: seed, success: true, statusCode: 200,
    fetchedAt: now.toISOString(), markdown: "Career opportunities",
    html: `<script type="application/ld+json">${JSON.stringify({ "@graph": jobs }).replace(/</g, "\\u003c")}</script>`,
    links: { internal: [], external: [] }, ...overrides,
  };
}

test("careers arguments enforce small page budgets and safe URL inputs", () => {
  assert.equal(options("--max-pages", "10").maxPages, 10);
  assert.equal(options("--detail", "--max-pages", "10").maxPages, 1);
  assert.equal(options("--jobage", "0").jobage, 0);
  for (const args of [
    ["--max-pages", "11"], ["--max-pages", "0"], ["--limit", "11"],
    ["--jobage", "366"], ["--wait-for", "js:() => true"],
  ]) assert.throws(() => options(...args));
  for (const url of ["file:///tmp/jobs.html", "https://user:secret@acme.example/jobs"])
    assert.throws(() => parseCrawlArgs([url]));
});

test("detail batches deduplicate URLs, preserve requisitions and bound total attempts", () => {
  const first = `${seed}/designer?gh_jid=1`;
  const second = `${seed}/designer?gh_jid=2`;
  const batch = parseCrawlArgs([first, `${first}&utm_source=board#apply`, second, "--detail"]);
  assert.equal(batch.urls.length, 2);
  assert.equal(batch.maxPages, 2);
  assert.match(batch.urls[1], /gh_jid=2/);
  assert.throws(() => parseCrawlArgs([first, second]));
  assert.throws(() => parseCrawlArgs([first, "file:///tmp/private", "--detail"]));
  assert.throws(() => parseCrawlArgs([...Array.from({ length: 6 }, (_, i) => `${seed}/${i}`), "--detail"]));
});

test("detail enrichment retains original posting times and failed URLs", () => {
  const urls = [`${seed}/designer`, `${seed}/blocked`];
  const output = collectCrawledJobs([
    page([posting({ datePosted: "2026-09-11T15:30:00-04:00" })], { url: urls[0], finalUrl: urls[0] }),
    page([], { url: urls[1], success: false, statusCode: 403 }),
  ], parseCrawlArgs([...urls, "--detail"]), now);
  assert.equal(output.meta.status, "partial");
  assert.deepEqual(output.meta.seedUrls, urls);
  assert.equal(output.meta.pagesCrawled, 2);
  assert.equal(output.results[0].datePosted, "2026-09-11T15:30:00-04:00");
  assert.equal(output.results[0].verification, "official-unverified");
  assert.equal(output.meta.warnings[0].url, urls[1]);
});

test("list-page postings remain distinct even when both URLs point to the job board", () => {
  const jobs = [
    posting({ title: "Product Designer", url: seed, identifier: { value: "DES-1" } }),
    posting({ title: "Software Engineer", url: seed, identifier: { value: "ENG-2" } }),
  ];
  const results = vacancies(collectCrawledJobs([page(jobs)], options(), now));
  assert.deepEqual(results.map((job) => job.title), ["Product Designer", "Software Engineer"]);
  assert.equal(new Set(results.map((job) => job.id)).size, 2);
});

test("the complete job body survives extraction beyond the importer's analysis excerpt", () => {
  const description = `${"Accessible workflow design requirement. ".repeat(600)}FINAL REQUIRED QUALIFICATION`;
  const output = collectCrawledJobs([page([posting({ description })])], options(), now);
  assert.equal(vacancies(output)[0].description, description);
});

test("HTML entities inside valid JSON-LD strings cannot erase the posting", () => {
  const output = collectCrawledJobs([page([posting({
    description: "<p>Explain &quot;why&quot; in design reviews.</p>",
  })])], options(), now);
  assert.equal(vacancies(output).length, 1);
  assert.equal(vacancies(output)[0].description, 'Explain "why" in design reviews.');
});

test("Greenhouse detail extraction uses the posting containers and excludes application fields", () => {
  const url = "https://job-boards.greenhouse.io/acme/jobs/123";
  const headerLocation = '<div class="job__location"><svg></svg><div>San Francisco, CA • New York, NY</div></div>';
  const html = `<title>Job Application for Brand Designer at Acme</title>
    <meta property="og:title" content="Brand Designer">
    <div class="job__header"><div class="job__title"><h1>Brand Designer</h1>${headerLocation}</div></div>
    <div class="job__description body"><p>At Acme, we believe in hiring people who learn.</p>
      <h2>Responsibilities</h2><div><p>${"Design products and research accessible workflows. ".repeat(8)}</p></div>
      <div class="job__pay-ranges"><p>Annual Base Salary Range:</p><p>$127,000 - $269,000 USD</p></div>
      <p>FINAL POSTING REQUIREMENT</p></div>
    <form><h2>Apply for this job</h2><label>Location (City) *</label><input name="location">
      <h2>Voluntary Self-Identification</h2><p>APPLICATION FORM ONLY</p></form>`;
  const collect = (content) => vacancies(collectCrawledJobs([
    page([], { url, finalUrl: url, html: content }),
  ], parseCrawlArgs([url, "--detail"]), now))[0];
  const job = collect(html);
  assert.equal(job.title, "Brand Designer");
  assert.equal(job.company, "Acme");
  assert.equal(job.location, "San Francisco, CA • New York, NY");
  assert.match(job.description, /\$127,000 - \$269,000 USD/);
  assert.match(job.description, /FINAL POSTING REQUIREMENT/);
  assert.doesNotMatch(job.description, /APPLICATION FORM ONLY|Voluntary Self-Identification|Location \(City\)/);
  const unknown = collect(html.replace("Job Application for Brand Designer at Acme", "Careers").replace(headerLocation, ""));
  assert.equal(unknown.company, null, "a hiring sentence is not evidence of a company name");
  assert.equal(unknown.location, null, "an application field is not a work location");
});

test("ordinary career pages stay review leads and do not become invented vacancies", () => {
  const output = collectCrawledJobs([page([], {
    html: "<main><h1>Careers at Acme</h1><p>Explore our teams.</p></main>",
    links: { internal: [], external: [
      { href: "https://ats.example/jobs/123", text: "Designer opening" },
      { href: "javascript:alert('job')", text: "Apply" },
    ] },
  })], options(), now);
  assert.equal(vacancies(output).length, 0);
  assert.equal(output.pagesForReview.length, 1);
  assert.deepEqual(output.discoveredLinks.map((link) => link.url), ["https://ats.example/jobs/123"]);
});

test("detail fallback cannot report empty or sign-in pages as successful job extraction", () => {
  for (const html of ["", "<h1>Sign in to continue</h1><p>Email and password required.</p>"]) {
    const output = collectCrawledJobs([page([], { html, markdown: "" })], options("--detail"), now);
    assert.equal(vacancies(output).length, 0, "non-posting page must not create a vacancy");
    assert.notEqual(output.meta.status, "ok", "unusable extraction must not appear successful");
  }
});

test("a closed detail posting stays available for review without becoming an open lead", () => {
  const html = `<main><h1>Product Designer</h1><p>This position is no longer available.</p>
    <h2>Requirements</h2><p>${"Previously the role involved design, research, and collaboration. ".repeat(8)}</p></main>`;
  const output = collectCrawledJobs([page([], { html, markdown: "This position is no longer available." })], options("--detail"), now);
  assert.equal(vacancies(output).length, 0);
  assert.equal(output.pagesForReview.length, 1);
  assert.match(output.pagesForReview[0].text, /no longer available/);
});

test("expiry and crawl failures preserve honest empty and partial result states", () => {
  const output = collectCrawledJobs([
    page([
      posting({ url: "/jobs/expired", validThrough: "2026-09-11" }),
      posting({ url: "/jobs/today", validThrough: "2026-09-12" }),
    ]),
    page([], { url: "https://acme.example/jobs/blocked", success: false, statusCode: 403, error: "Forbidden" }),
  ], options(), now);
  assert.equal(output.meta.status, "partial");
  assert.equal(output.meta.expired, 1);
  assert.equal(vacancies(output)[0].url, "https://acme.example/jobs/today");
  assert.equal(output.meta.warnings[0].error, "Forbidden");
  assert.equal(collectCrawledJobs([page([], { success: false, error: "robots denied" })], options(), now).meta.status, "failed");
});

test("careers help stays offline and sandbox denial is an error rather than empty results", () => {
  const script = fileURLToPath(new URL("../scripts/search-linkedin-jobs.mjs", import.meta.url));
  const env = { ...process.env, CODEX_SANDBOX: "seatbelt", CODEX_SANDBOX_NETWORK_DISABLED: "1" };
  const help = spawnSync(process.execPath, [script, "careers", "--help"], { env, encoding: "utf8", timeout: 5000 });
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /Crawl4AI/);
  const blocked = spawnSync(process.execPath, [script, "careers", seed], { env, encoding: "utf8", timeout: 5000 });
  assert.equal(blocked.status, 1);
  assert.equal(blocked.stdout, "");
  assert.equal(JSON.parse(blocked.stderr).code, "NETWORK_DISABLED");
});
