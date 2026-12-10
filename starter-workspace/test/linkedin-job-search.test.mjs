import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  assertNetworkAccess,
  buildIndeedOptions,
  buildSearchUrl,
  canonicalJobUrl,
  extractTitleTerms,
  extractDivContent,
  fetchIndeedJobs,
  inferWorkMode,
  isSearchSaturated,
  matchesRecency,
  matchesTitleQuery,
  matchesWorkMode,
  mergeJobLists,
  normalizeIndeedJob,
  normalizeLocation,
  parseCliArgs,
  parseJobCards,
  parseJobDetail,
  platformQuery,
  preflightScreening,
  matchApplicationLog,
  prepareSearchResults,
} from "../scripts/search-linkedin-jobs.mjs";

const searchScript = new URL("../scripts/search-linkedin-jobs.mjs", import.meta.url);

function card(id, title, company = "Acme") {
  return `<li>
    <div data-entity-urn="urn:li:jobPosting:${id}">
      <a class="base-card__full-link" href="https://www.linkedin.com/jobs/view/${id}?tracking=1"></a>
      <h3 class="base-search-card__title">${title}</h3>
      <h4 class="base-search-card__subtitle"><a href="https://www.linkedin.com/company/acme">${company}</a></h4>
      <span class="job-search-card__location">Toronto, Ontario</span>
      <time class="job-search-card__listdate" datetime="2026-07-29"></time>
    </div>
  </li>`;
}

test("search cards decode entities and normalize URLs", () => {
  const [job] = parseJobCards(card("4430123456", "Product &#x26; Visual Designer", "Caf&#233;"));
  assert.equal(job.title, "Product & Visual Designer");
  assert.equal(job.source, "linkedin");
  assert.equal(job.company, "Café");
  assert.equal(job.location, "Toronto, Ontario");
  assert.equal(job.url, "https://www.linkedin.com/jobs/view/4430123456");
});

test("title queries post-filter full-text noise", () => {
  const query =
    '(title:"Content Coordinator" OR title:"Digital Marketing Coordinator")';
  assert.deepEqual(extractTitleTerms(query), [
    "content coordinator",
    "digital marketing coordinator",
  ]);
  assert.equal(
    matchesTitleQuery({ title: "Social Media & Content Coordinator" }, query),
    true,
  );
  assert.equal(matchesTitleQuery({ title: "Sales Manager" }, query), false);
  assert.equal(
    matchesTitleQuery({ title: "Product Designer II" }, 'title:"Product Designer I"'),
    false,
  );
  assert.equal(
    matchesTitleQuery({ title: "Sales Manager" }, "marketing AND SaaS"),
    true,
  );
  assert.equal(
    platformQuery(query, "linkedin"),
    '("Content Coordinator" OR "Digital Marketing Coordinator")',
  );
  assert.equal(platformQuery(query, "indeed"), query);
});

test("Canadian location aliases normalize for cross-source deduplication", () => {
  assert.equal(
    normalizeLocation("Montréal, QC, CA"),
    normalizeLocation("Montreal, Quebec, Canada"),
  );
  assert.equal(
    normalizeLocation("Toronto, ON, CA"),
    normalizeLocation("Toronto, Ontario, Canada"),
  );
});

test("detail parsing preserves nested description content", () => {
  const html = `<h1 class="topcard__title">Product Designer</h1>
    <div class="description__text">
      <div>Requirements:</div>
      <ul><li>Design complex workflows</li></ul>
      <div>About us:</div>
      <p>We build software.</p>
    </div>`;
  assert.ok(extractDivContent(html, "description__text"));
  const job = parseJobDetail(html, "4430123456");
  assert.match(job.description, /Requirements:/);
  assert.match(job.description, /Design complex workflows/);
  assert.match(job.description, /We build software/);
});

test("search arguments validate low-volume limits", () => {
  const options = parseCliArgs([
    "search",
    "-q",
    "Product Designer",
    "-l",
    "Toronto, Ontario, Canada",
    "--jobage",
    "7",
    "--remote",
    "hybrid",
    "--limit",
    "10",
  ]);
  assert.equal(options.limit, 10);
  assert.throws(
    () =>
      parseCliArgs([
        "search",
        "-l",
        "Toronto, Ontario, Canada",
        "--limit",
        "60",
      ]),
    /between 0 and 50/,
  );
  const defaults = parseCliArgs(["search", "-l", "Canada"]);
  assert.equal(defaults.limit, 30);
  assert.equal(defaults.pages, 3);
  assert.throws(() => parseCliArgs(["search", "-l", "Canada", "--pages", "6"]), /between 1 and 5/);
});

test("LinkedIn paging continues while pages come back full and stops at the page cap", async () => {
  const { fetchLinkedinPages } = await import("../scripts/search-linkedin-jobs.mjs");
  const page = (n, count) => Array.from({ length: count }, (_, i) => ({ id: `${n}-${i}`, title: "Designer" }));
  const requested = [];
  const partial = await fetchLinkedinPages({ page: 1, pages: 3 }, { pauseMs: 0, fetchPage: async ({ page: p }) => { requested.push(p); return page(p, p === 2 ? 4 : 10); } });
  assert.deepEqual(requested, [1, 2]);
  assert.equal(partial.length, 14);
  assert.equal(partial.pagesFetched, 2);
  assert.equal(partial.lastPageFull, false);
  const capped = await fetchLinkedinPages({ page: 1, pages: 3 }, { pauseMs: 0, fetchPage: async ({ page: p }) => page(p, 10) });
  assert.equal(capped.length, 30);
  assert.equal(capped.lastPageFull, true);
});

test("search URL maps recency, workplace, and page filters", () => {
  const url = new URL(
    buildSearchUrl({
      query: "Product Designer",
      location: "Toronto, Ontario, Canada",
      jobage: 7,
      remote: "remote",
      page: 2,
    }),
  );
  assert.equal(url.searchParams.get("keywords"), "Product Designer");
  assert.equal(url.searchParams.get("location"), "Toronto, Ontario, Canada");
  assert.equal(url.searchParams.get("f_TPR"), "r604800");
  assert.equal(url.searchParams.get("f_WT"), "2");
  assert.equal(url.searchParams.get("start"), "10");
});

test("LinkedIn receives title phrases without the local title prefix", () => {
  const url = new URL(
    buildSearchUrl({
      query: '(title:"Product Designer" OR title:"UX Designer") AND SaaS',
      location: "Canada",
      jobage: 7,
      page: 1,
    }),
  );
  assert.equal(
    url.searchParams.get("keywords"),
    '("Product Designer" OR "UX Designer") AND SaaS',
  );
});

test("Indeed options and fields map into the shared result shape", () => {
  const options = buildIndeedOptions({
    query: "Product Designer",
    location: "Toronto, Ontario, Canada",
    jobage: 3,
    remote: "remote",
    page: 2,
    limit: 10,
  });
  assert.equal(options.countryIndeed, "Canada");
  assert.equal(options.hoursOld, 72);
  assert.equal(options.offset, 10);
  assert.equal(options.resultsWanted, 10);

  const job = normalizeIndeedJob({
    id: "in-abc",
    title: "Junior Product Designer",
    company: "Acme",
    location: "Toronto, ON, CA",
    datePosted: "2026-08-04",
    jobUrl: "https://ca.indeed.com/viewjob?jk=abc",
    jobUrlDirect: "https://acme.example/jobs/abc",
    description: "Remote role with 0-2 years of experience.",
    jobType: "fulltime",
    isRemote: true,
  });
  assert.equal(job.source, "indeed");
  assert.equal(job.date, "2026-08-04");
  assert.equal(job.applyUrl, "https://acme.example/jobs/abc");
  assert.match(job.description, /0-2 years/);
  assert.equal(matchesWorkMode(job, "remote"), true);
  assert.equal(
    matchesWorkMode(
      { ...job, isRemote: false, description: "Hybrid role" },
      "hybrid",
    ),
    true,
  );
  assert.equal(
    matchesWorkMode(
      { ...job, isRemote: false, description: "Onsite role" },
      "onsite",
    ),
    true,
  );
  assert.equal(
    matchesRecency(job.date, 3, new Date("2026-08-04T18:00:00Z")),
    true,
  );
  assert.equal(
    matchesRecency("2026-07-30", 3, new Date("2026-08-04T18:00:00Z")),
    false,
  );
});

test("combined results alternate sources, deduplicate, and honor the total limit", () => {
  const duplicate = {
    id: "li-1",
    source: "linkedin",
    title: "Junior Product Designer",
    company: "Acme",
    location: "Toronto, Ontario, Canada",
  };
  const indeed = {
    ...duplicate,
    id: "in-1",
    source: "indeed",
    location: "Toronto, ON, CA",
    description: "Full JD",
  };
  const linkedinOnly = {
    id: "li-2",
    source: "linkedin",
    title: "UX Designer",
    company: "Beta",
    location: "Vancouver, BC, CA",
  };
  const jobs = mergeJobLists([[indeed], [duplicate, linkedinOnly]], 2);
  assert.deepEqual(jobs.map((job) => job.source), ["indeed", "linkedin"]);
  assert.deepEqual(jobs.map((job) => job.id), ["in-1", "li-2"]);
});

test("saturation requires unique reviewable candidates, not a full upstream page", () => {
  assert.equal(isSearchSaturated(3, 10), false);
  assert.equal(isSearchSaturated(9, 10), false);
  assert.equal(isSearchSaturated(10, 10), true);
  assert.equal(isSearchSaturated(0, 0), false);
});

test("already fetched candidates beyond the primary limit retain their descriptions", () => {
  const lists = ["indeed", "linkedin"].map((source) => Array.from({ length: 10 }, (_, i) => ({
    id: `${source}-${i}`, source, title: `Design ${i}`, company: source,
    location: "Toronto", description: `Candidate body ${source}-${i}`,
  })));
  const output = prepareSearchResults(lists, { limit: 10, jobage: 0 });
  assert.equal(output.results.length, 10);
  assert.equal(output.remainingCandidates.length, 10);
  assert.equal(output.remainingCandidates.at(-1).description, "Candidate body linkedin-9");
  assert.equal(new Set([...output.results, ...output.remainingCandidates].map((job) => job.id)).size, 20);
  assert.equal(output.candidateStats.reviewable, 20);
  assert.equal(output.candidateStats.retrieved, 20);
});

test("vacancy URLs preserve requisition queries and remove only tracking data", () => {
  assert.equal(canonicalJobUrl("https://acme.example/careers/?utm_source=board"), null);
  assert.equal(canonicalJobUrl("https://acme.example/apply?jobId=123&utm_source=board#top"), "https://acme.example/apply?jobId=123");
  assert.notEqual(canonicalJobUrl("https://acme.example/apply?jobId=123"), canonicalJobUrl("https://acme.example/apply?jobId=456"));
  assert.equal(canonicalJobUrl("https://ca.linkedin.com/jobs/view/designer-4430123456?trackingId=abc"), "https://www.linkedin.com/jobs/view/4430123456");
  assert.equal(canonicalJobUrl("https://ca.indeed.com/viewjob?jk=abc&utm_source=x"), "https://www.indeed.com/viewjob?jk=abc");
  const detail = parseJobDetail('<a class="topcard__link" href="https://acme.example/apply?jobId=123&amp;source=linkedin">Apply</a>', "4430123456");
  assert.equal(detail.applyUrl, "https://acme.example/apply?jobId=123&source=linkedin");
});

test("identity-based deduplication retains location, title, and source evidence", () => {
  const first = { id: "a", source: "indeed", company: "Acme", title: "Visual Designer", location: "Toronto", applyUrl: "https://acme.example/apply?jobId=123&utm_source=indeed" };
  const second = { ...first, id: "b", source: "linkedin", title: "Graphic Designer", location: "Vancouver", applyUrl: "https://acme.example/apply?source=linkedin&jobId=123", description: "Full body from the duplicate" };
  const { results, candidateStats } = prepareSearchResults([[first], [second]], { limit: 10, query: 'title:"Graphic Designer"' });
  assert.equal(results.length, 1);
  assert.deepEqual(results[0].locations, ["Toronto", "Vancouver"]);
  assert.deepEqual(results[0].listings.map((job) => job.id), ["a", "b"]);
  assert.equal(results[0].description, second.description);
  assert.equal(candidateStats.unique, 1);
  assert.equal(mergeJobLists([[first, { ...first, location: "Waterloo" }]]).length, 1);
  assert.equal(mergeJobLists([[first], [{ ...second, applyUrl: "https://acme.example/apply?jobId=456", location: first.location, title: first.title }]]).length, 2);
  assert.equal(mergeJobLists([[{ ...first, applyUrl: null }, { ...first, id: "other", applyUrl: null }]]).length, 2);
  assert.equal(mergeJobLists([[{ ...first, applyUrl: "https://acme.example/careers" }], [{ ...second, applyUrl: "https://acme.example/careers", id: first.id }]]).length, 2);
});

test("remote contradictions stay reviewable while definite incompatible modes are filtered", () => {
  const jobs = [
    { id: "conflict", isRemote: true, description: "This is not a remote role." },
    { id: "onsite", isRemote: false, description: "This role is onsite in Toronto." },
    { id: "unknown", isRemote: false },
    { id: "location-conflict", location: "Canada Remote", description: "Remote work is not available." },
    { id: "company-text", description: "Our remote and hybrid teams collaborate. Remote work experience is an asset." },
    { id: "negated", description: "This is not an onsite role. This role is remote." },
  ].map((job) => ({ source: "indeed", title: "Designer", ...job }));
  assert.deepEqual(jobs.map(inferWorkMode), ["conflict", "onsite", "unknown", "conflict", "unknown", "remote"]);
  const { results, candidateStats } = prepareSearchResults([jobs], { limit: 10, remote: "remote" });
  assert.deepEqual(results.map((job) => job.id), ["conflict", "unknown", "location-conflict", "company-text", "negated"]);
  assert.equal(candidateStats.filtered, 1);
  assert.equal(candidateStats.needsWorkModeReview, 4);
  const contradictory = mergeJobLists([[jobs[0]], [{ ...jobs[0], isRemote: false, description: "Onsite role" }]])[0];
  assert.equal(contradictory.workModeHint, "conflict");
  assert.equal(matchesWorkMode(contradictory, "remote"), true);
  const compatible = mergeJobLists([[jobs[1]], [{ ...jobs[1], description: "This is not a remote role." }]])[0];
  assert.equal(compatible.workModeHint, "onsite");
});

test("searches default to the last seven days", () => {
  const options = parseCliArgs(["search", "-l", "Canada"]);
  assert.equal(options.jobage, 7);
  assert.equal(new URL(buildSearchUrl(options)).searchParams.get("f_TPR"), "r604800");
  assert.equal(buildIndeedOptions(options).hoursOld, 168);
});

test("explicit --jobage 0 keeps older leads for official-status review", () => {
  const options = parseCliArgs(["search", "-l", "Canada", "--jobage", "0"]);
  assert.equal(options.jobage, 0);
  assert.equal(new URL(buildSearchUrl(options)).searchParams.has("f_TPR"), false);
  assert.equal(buildIndeedOptions(options).hoursOld, undefined);
  assert.equal(prepareSearchResults([[{ id: "old", source: "indeed", date: "2020-01-01" }]], options).results.length, 1);
});

test("network preflight distinguishes an active sandbox from an inherited flag", () => {
  assert.throws(() => assertNetworkAccess({ CODEX_SANDBOX: "seatbelt", CODEX_SANDBOX_NETWORK_DISABLED: "1" }), { code: "NETWORK_DISABLED" });
  assert.doesNotThrow(() => assertNetworkAccess({ CODEX_SANDBOX_NETWORK_DISABLED: "1" }));
  assert.doesNotThrow(() => assertNetworkAccess({ CODEX_SANDBOX: "seatbelt", CODEX_SANDBOX_NETWORK_DISABLED: "0" }));
});

test("Indeed failures cannot masquerade as empty or partial success", async () => {
  const options = parseCliArgs(["search", "-l", "Canada", "-q", "Figma", "--limit", "1"]);
  for (const stdout of ["[]", '[{"title":"Partial result"}]']) {
    await assert.rejects(fetchIndeedJobs(options, async () => ({ stdout, stderr: "[ERROR] Indeed API error: getaddrinfo ENOTFOUND apis.indeed.com" })), { code: "INDEED_API_FAILED" });
  }
  assert.deepEqual(await fetchIndeedJobs(options, async () => ({ stdout: "[]", stderr: "" })), []);
  const jobs = await fetchIndeedJobs(options, async (command, args, config) => {
    const input = JSON.parse(args.at(-1));
    assert.equal(command, process.execPath);
    assert.equal(input.countryIndeed, "Canada");
    assert.equal(input.verbose, 0);
    assert.equal(input.resultsWanted, 1);
    assert.equal(config.timeout, 60_000);
    return { stdout: '[{"id":"in-1","title":"Designer","jobUrl":"https://ca.indeed.com/viewjob?jk=1"}]', stderr: "" };
  });
  assert.equal(jobs[0].source, "indeed");
  assert.equal(jobs[0].title, "Designer");
  await assert.rejects(fetchIndeedJobs(options, async () => ({ stdout: "{}", stderr: "" })), { code: "INDEED_API_FAILED" });
});

test("sandboxed CLI fails clearly while help and zero-limit searches stay offline", () => {
  const env = { ...process.env, CODEX_SANDBOX: "seatbelt", CODEX_SANDBOX_NETWORK_DISABLED: "1" };
  for (const args of [["search", "-l", "Canada"], ["detail", "4430123456"]]) {
    const child = spawnSync(process.execPath, [fileURLToPath(searchScript), ...args], { encoding: "utf8", env, timeout: 5000 });
    assert.equal(child.status, 1);
    assert.equal(child.stdout, "");
    const failure = JSON.parse(child.stderr);
    assert.equal(failure.code, "NETWORK_DISABLED");
    assert.match(failure.error, /require_escalated/);
  }
  const zero = spawnSync(process.execPath, [fileURLToPath(searchScript), "search", "-l", "Canada", "--limit", "0"], { encoding: "utf8", env, timeout: 5000 });
  assert.equal(zero.status, 0);
  assert.equal(JSON.parse(zero.stdout).meta.status, "skipped");
  const help = spawnSync(process.execPath, [fileURLToPath(searchScript), "--help"], { encoding: "utf8", env, timeout: 5000 });
  assert.equal(help.status, 0);
});

test("source failures preserve causes and distinguish partial from complete failure", () => {
  for (const mode of ["partial", "failed"]) {
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import { runSearch, parseCliArgs } from ${JSON.stringify(searchScript.href)};
      const options = parseCliArgs(['search', '-l', 'Canada']);
      try {
        await runSearch(options, {
          indeedStatusPath: '/nonexistent-resume-assistant/indeed-status.json',
          linkedin: async () => { throw new TypeError('fetch failed', {cause: Object.assign(new Error('DNS lookup failed'), {code: 'ENOTFOUND'})}); },
          indeed: async () => {
            if (process.argv[1] === 'failed') throw Object.assign(new Error('Indeed API error'), {code: 'INDEED_API_FAILED'});
            return [{id: 'in-1', source: 'indeed', title: 'Designer'}];
          }
        });
      } catch (error) {
        console.log(JSON.stringify({code: error.code, sources: error.sources}));
      }
    `, mode], { encoding: "utf8", env: { ...process.env, CODEX_SANDBOX: "" }, timeout: 5000 });
    assert.equal(child.status, 0, child.stderr);
    const output = JSON.parse(child.stdout);
    if (mode === "partial") {
      assert.equal(output.meta.status, "partial");
      assert.equal(output.meta.sourceStats.linkedin.status, "failed");
      assert.equal(output.meta.sourceStats.indeed.status, "ok");
      assert.equal(output.results[0].id, "in-1");
      assert.equal(output.meta.warnings[0].code, "ENOTFOUND");
      assert.match(output.meta.warnings[0].error, /fetch failed: DNS lookup failed/);
    } else {
      assert.equal(output.code, "SOURCE_FAILED");
      assert.deepEqual(output.sources.map((source) => source.code), ["ENOTFOUND", "INDEED_API_FAILED"]);
    }
  }
});

test("preflightScreening identifies hard barriers and seniority risks", () => {
  const frenchReq = preflightScreening({
    title: "Content Designer",
    description: "Bilingual English and French required for this role.",
  });
  assert.equal(frenchReq.frenchMandatory, true);
  assert.equal(frenchReq.suggestedAction, "Verify");

  const frenchAsset = preflightScreening({
    title: "Content Designer",
    description: "French is considered an asset but not mandatory.",
  });
  assert.equal(frenchAsset.frenchMandatory, false);
  assert.notEqual(frenchAsset.suggestedAction, "Exclude");

  const licenseReq = preflightScreening({
    title: "Media Producer",
    description: "Candidates must have a valid G driver's license and access to a reliable vehicle.",
  });
  assert.equal(licenseReq.licenseRequired, true);
  assert.equal(licenseReq.suggestedAction, "Verify");

  const clearanceReq = preflightScreening({
    title: "UX Analyst",
    description: "Must hold a valid Government of Canada Secret Security Clearance.",
  });
  assert.equal(clearanceReq.clearanceRequired, true);
  assert.equal(clearanceReq.suggestedAction, "Verify");

  const seniorTitle = preflightScreening({
    title: "Senior UX Designer",
    description: "Lead our product design team.",
  });
  assert.equal(seniorTitle.seniorityRisk, true);
  assert.equal(seniorTitle.suggestedAction, "Exclude");

  const seniorTenure = preflightScreening({
    title: "UX Designer",
    description: "Requires minimum 6+ years of relevant design experience.",
  });
  assert.equal(seniorTenure.seniorityRisk, true);
  assert.equal(seniorTenure.suggestedAction, "Exclude");

  const juniorRole = preflightScreening({
    title: "Junior Web Designer",
    description: "Looking for an entry level designer with Figma and HTML skills. 1-2 years experience.",
  });
  assert.equal(juniorRole.seniorityRisk, false);
  assert.equal(juniorRole.frenchMandatory, false);
  assert.equal(juniorRole.licenseRequired, false);
  assert.equal(juniorRole.clearanceRequired, false);
  assert.equal(juniorRole.suggestedAction, "Review");
});

test("matchApplicationLog identifies exact URLs, company-role pairs, and non-matches", () => {
  const sampleLog = [
    { id: "APP-001", company: "Harbour Foods", role: "Graphic Designer", url: "https://harbourfoods.example/job/123", status: "Interview" },
    { id: "APP-002", company: "Open Fields Project", role: "WordPress Designer", url: "https://openfields.example/jobs", status: "Screen" },
  ];

  const matchUrl = matchApplicationLog(
    { url: "https://harbourfoods.example/job/123?tracking=abc", company: "Harbour Foods Canada", title: "Designer" },
    sampleLog,
  );
  assert.equal(matchUrl.applied, true);
  assert.equal(matchUrl.id, "APP-001");
  assert.equal(matchUrl.matchType, "exact-url");

  const matchCompanyRole = matchApplicationLog(
    { url: "https://other.com/job/999", company: "Open Fields Project", title: "WordPress Designer" },
    sampleLog,
  );
  assert.equal(matchCompanyRole.applied, true);
  assert.equal(matchCompanyRole.id, "APP-002");
  assert.equal(matchCompanyRole.matchType, "company-role");

  const noMatch = matchApplicationLog(
    { url: "https://newcompany.com/job/1", company: "New Co", title: "Product Designer" },
    sampleLog,
  );
  assert.equal(noMatch.applied, false);
});

test("mergeJobLists deduplicates multi-location postings of the same company and title", () => {
  const list1 = [
    { id: "li-1", company: "Example Trade Agency", title: "Senior UX Content Designer", location: "Vancouver, BC", source: "linkedin" },
  ];
  const list2 = [
    { id: "li-2", company: "Example Trade Agency", title: "Senior UX Content Designer", location: "Toronto, ON", source: "linkedin" },
  ];
  const merged = mergeJobLists([list1, list2]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, "li-1");
  assert.deepEqual(merged[0].locations, ["Vancouver, BC", "Toronto, ON"]);
});

test("prepareSearchResults separates applied candidates and respects exclude-senior flag", () => {
  const sampleLog = [
    { id: "APP-001", company: "Harbour Foods", role: "Graphic Designer", url: "https://harbourfoods.example/job/123", status: "Interview" },
  ];
  const jobs = [
    { id: "j1", title: "Junior Web Designer", company: "Acme Corp", url: "https://acme.example/j1", location: "Vancouver, BC", source: "linkedin" },
    { id: "j2", title: "Staff UX Architect", company: "Beta Corp", url: "https://beta.com/j2", location: "Toronto, ON", source: "linkedin" },
    { id: "j3", title: "Graphic Designer", company: "Harbour Foods", url: "https://harbourfoods.example/job/123", location: "Vancouver, BC", source: "linkedin" },
  ];

  // Default behavior: applied candidate j3 separated into appliedCandidates
  const defaultPrepared = prepareSearchResults([jobs], { limit: 10, applicationLog: sampleLog });
  assert.deepEqual(defaultPrepared.results.map((j) => j.id), ["j1"]);
  assert.deepEqual(defaultPrepared.aboveEntryCandidates.map((j) => j.id), ["j2"]);
  assert.equal(defaultPrepared.appliedCandidates.length, 1);
  assert.equal(defaultPrepared.appliedCandidates[0].id, "j3");

  // With includeApplied: true
  const includeApplied = prepareSearchResults([jobs], { limit: 10, applicationLog: sampleLog, includeApplied: true });
  assert.equal(includeApplied.results.length, 2);

  // includeSenior lists above-entry titles last instead of excluding them
  const includeSenior = prepareSearchResults([jobs], { limit: 10, applicationLog: sampleLog, includeSenior: true });
  assert.deepEqual(includeSenior.results.map((j) => j.id), ["j1", "j2"]);
  assert.equal(includeSenior.aboveEntryCandidates.length, 0);

  // excludeSenior (old flag) behaves like the default
  const excludeSenior = prepareSearchResults([jobs], { limit: 10, applicationLog: sampleLog, excludeSenior: true });
  assert.equal(excludeSenior.results.length, 1);
  assert.equal(excludeSenior.results[0].id, "j1");
});

test("entry-level gate: required years above 2 (or ranges past 3) and senior titles are excluded", async () => {
  const { entryLevelVerdict } = await import("../scripts/lib/entry-level.mjs");
  const verdict = (description, title = "Graphic Designer") => entryLevelVerdict({ title, description }).status;
  // Examples from the 2026-11-15 shortlist the user rejected
  assert.equal(verdict("· 4–5 years of relevant work experience in graphic design, digital marketing or a comparable role."), "skip");
  assert.equal(verdict("Work Experience: Minimum 5 years of experience in graphic design and typeset."), "skip");
  assert.equal(verdict("3–5 years of experience in marketing strategy, campaign development, or integrated communications."), "skip");
  assert.equal(verdict("Three (3) to five (5) years’ experience in professional writing, marketing and/or communications experience, is required."), "skip");
  assert.equal(verdict("Trois années d’expérience pratique dans un rôle de communications."), "skip");
  assert.equal(verdict("Minimum 3 years of instructional design and eLearning development experience"), "skip");
  assert.equal(verdict("Proven experience (3 to 5 years) in communications."), "skip");
  // Entry level passes
  assert.equal(verdict("1-3 years of experience in marketing, communications, or a related field."), "pass");
  assert.equal(verdict("Expérience de un à trois ans dans le domaine du soutien numérique."), "pass");
  assert.equal(verdict("0–2 years of design experience; new graduates welcome."), "pass");
  assert.equal(verdict("2 years’ experience in project coordination"), "pass");
  // Not candidate experience, or only an asset
  assert.equal(verdict("For a Secret Clearance, verification of background information over a period of 10 years is required."), "unknown");
  assert.equal(verdict("For over 40 years we have served Canadians."), "unknown");
  assert.equal(verdict("5+ years of agency experience is considered an asset. 1-2 years of design experience."), "pass");
  assert.equal(verdict("Diploma or Certificate Program (2-3 years)."), "unknown");
  assert.equal(verdict("Minimum two years of experience in communications or marketing; experience in a professional services environment is an asset."), "pass");
  assert.equal(verdict("3+ years of design experience required; agency experience is an asset."), "skip");
  assert.equal(verdict(""), "unknown");
  // Titles
  assert.equal(verdict("", "Communications Lead"), "skip");
  assert.equal(verdict("", "Visual Designer II"), "skip");
  assert.equal(verdict("", "Marketing Content Manager"), "skip");
  assert.equal(verdict("", "Intermediate Designer"), "skip");
  assert.equal(verdict("", "Junior Graphic Designer"), "unknown");
  assert.equal(verdict("", "Assistant Manager, Marketing"), "unknown");
});

test("screen reads bodies and sorts pass, unknown and skip", async () => {
  const { runScreen } = await import("../scripts/search-linkedin-jobs.mjs");
  const bodies = {
    "1111111": { title: "Marketing Coordinator", company: "A", description: "1-3 years of experience in marketing." },
    "2222222": { title: "Graphic Designer", company: "B", description: "3-5 years of professional graphic design experience." },
  };
  let out = "";
  const { summary, verdicts } = await runScreen(
    { inputs: ["1111111", "2222222", "https://www.linkedin.com/jobs/view/3333333"], format: "plain", out: null },
    { fetchDetail: async (id) => bodies[id] ?? null, pauseMs: 0, write: (text) => { out += text; } },
  );
  assert.deepEqual(summary, { pass: 1, unknown: 1, skip: 1 });
  assert.deepEqual(verdicts.map((item) => item.status), ["pass", "unknown", "skip"]);
  assert.match(out, /pass 1 · unknown 1 · skip 1/);
});



test("preflight flags contradictory requirements for review and never certifies an empty lead", () => {
  const conflict = preflightScreening({title: "Designer", description: "French is required for client workshops. French is preferred in another team."});
  assert.equal(conflict.frenchMandatory, true);
  assert.equal(conflict.suggestedAction, "Verify");
  assert.equal(preflightScreening({title: "Junior Designer"}).suggestedAction, "Review");
  assert.equal(preflightScreening({description: "A valid driver's license is preferred."}).suggestedAction, "Verify");
});
