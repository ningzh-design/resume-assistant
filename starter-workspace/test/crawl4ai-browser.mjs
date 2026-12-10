// Optional installed-browser check: npm run test:crawl4ai (only local HTTP traffic).
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { parseCrawlArgs, searchCareers } from "../scripts/crawl-careers.mjs";

const requests = [];
const job = { "@type": "JobPosting", title: "Test Product Designer", hiringOrganization: { name: "Local Fixture" },
  jobLocation: { address: { addressLocality: "Vancouver", addressRegion: "BC", addressCountry: "Canada" } },
  description: `<h2>Requirements</h2><p>${"Design accessible workflows and review prototypes with users. ".repeat(8)}JavaScript loaded this job.</p>` };
const server = createServer((request, response) => {
  requests.push(request.url);
  if (request.url === "/robots.txt") {
    response.writeHead(200, { "Content-Type": "text/plain" });
    response.end("User-agent: *\nDisallow: /careers/blocked\n");
    return;
  }
  response.setHeader("Content-Type", "text/html");
  if (request.url === "/careers") {
    const links = `<a href="/careers/missing">Job missing</a><a href="/careers/job">Designer job</a><a href="/careers/extra">Another job</a><a href="http://localhost:${server.address().port}/careers/external">External job</a>`;
    response.end(`<html><body><h1>Careers</h1><main></main><script>setTimeout(() => document.querySelector('main').innerHTML = ${JSON.stringify(links)}, 100)</script></body></html>`);
  } else if (request.url === "/careers/job") {
    response.end(`<html><body><h1>Test Product Designer</h1><main>${job.description}</main><script>setTimeout(() => { const s = document.createElement('script'); s.type = 'application/ld+json'; s.textContent = ${JSON.stringify(JSON.stringify(job))}; document.head.appendChild(s); }, 100)</script></body></html>`);
  } else {
    response.writeHead(404);
    response.end("<html><body><h1>Not found</h1></body></html>");
  }
});

try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const output = await searchCareers(parseCrawlArgs([`${base}/careers`, "--max-pages", "3", "-q", "designer", "-l", "Vancouver"]));
  assert.equal(output.meta.pagesCrawled, 3, "failed pages must count toward the budget");
  assert.equal(output.meta.status, "partial");
  assert.equal(output.meta.warnings.length, 1);
  assert.equal(output.results.length, 1);
  assert.match(output.results[0].description, /JavaScript loaded this job/);
  assert.equal(output.results[0].fetchedVia, "crawl4ai");
  assert.ok(output.discoveredLinks.some((link) => link.url.includes("/careers/external")));
  assert.ok(!requests.includes("/careers/extra"), "do not fetch beyond the page budget");
  assert.ok(!requests.includes("/careers/external"), "do not follow cross-origin links");
  const blocked = await searchCareers(parseCrawlArgs([`${base}/careers/blocked`, "--detail"]));
  assert.equal(blocked.meta.status, "failed");
  assert.equal(blocked.results.length, 0);
  assert.ok(!requests.includes("/careers/blocked"), "respect robots.txt before fetching");
  const beforeBatch = requests.length;
  const batch = await searchCareers(parseCrawlArgs([
    `${base}/careers/job`, `${base}/careers/job#apply`, `${base}/careers/missing`,
    `http://localhost:${server.address().port}/careers/job`, "--detail",
  ]));
  assert.equal(batch.meta.pagesCrawled, 3);
  assert.equal(batch.meta.status, "partial");
  assert.equal(batch.meta.warnings.length, 1);
  assert.equal(batch.results.length, 2, "each explicitly requested origin is captured");
  assert.equal(requests.slice(beforeBatch).filter((url) => url === "/careers/job").length, 2, "duplicate URL is captured only once per origin");
  assert.ok(batch.meta.elapsedMs > 0);
  console.log("Crawl4AI browser check passed: dynamic jobs, detail batches, deduplication, page budget, failures, cross-origin links, robots.txt.");
} finally {
  server.closeAllConnections();
  server.close();
}
