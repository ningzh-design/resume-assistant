import test from "node:test";
import assert from "node:assert/strict";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE = path.resolve(TEST_DIR, "..");
// Header-location values come from a test config, except where a test checks the
// shipped lane bases against the shipped workspace.config.json.
const TEST_CONFIG = path.join(TEST_DIR, "fixtures", "workspace.config.json");
process.env.RESUME_WORKSPACE_CONFIG = TEST_CONFIG;

// These tests pin the Canvas estimate; the Chrome print-layout tests are at the end.
function verify(htmlPath, ...args) {
  return spawnSync(process.execPath, ["scripts/verify-layout.mjs", htmlPath, ...args], {
    cwd: WORKSPACE,
    encoding: "utf8",
    env: { ...process.env, VERIFY_LAYOUT_BACKEND: "estimate" },
  });
}

function verifyInChrome(htmlPath, ...args) {
  return spawnSync(process.execPath, ["scripts/verify-layout.mjs", htmlPath, ...args], {
    cwd: WORKSPACE,
    encoding: "utf8",
    env: { ...process.env, VERIFY_LAYOUT_BACKEND: "", VERIFY_LAYOUT_QUIET_FALLBACK: "" },
  });
}

async function chromeAvailable() {
  try {
    const { findChrome } = await import("../scripts/lib/print-layout.mjs");
    await findChrome();
    return typeof WebSocket === "function";
  } catch {
    return false;
  }
}

// A lane base used as a page scaffold: its header location is set to the test config's
// default, so these tests do not depend on what the shipped lane bases say.
const SCAFFOLD_LOCATION = '<li class="contact-location">Vancouver, BC</li>';
async function laneScaffold(lane) {
  const html = await readFile(path.join(WORKSPACE, "base", "lanes", lane, "index.html"), "utf8");
  const scaffold = html.replace(/<li class="contact-location">[^<]*<\/li>/, SCAFFOLD_LOCATION);
  assert.ok(scaffold.includes(SCAFFOLD_LOCATION), `${lane} lane base has no <li class="contact-location"> item`);
  return scaffold;
}
const FIRST_EXPERIENCE_BULLET = /(<section class="section section-experience">[\s\S]*?<ul>\s*)<li>[\s\S]*?<\/li>/;

async function withTempDir(callback) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "resume-layout-test-"));
  try {
    await callback(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("default base resume remains measurable even when content exceeds the target", () => {
  const result = verify("base/index.html");
  assert.match(result.stdout, /Total Height: \d+\.\d+px/);
  assert.doesNotMatch(result.stderr, /Layout verification failed:/);
  assert.doesNotMatch(result.stdout + result.stderr, /one-page resumes must not contain footer/i);
});

test("missing local CSS fails instead of using silent defaults", async () => {
  await withTempDir(async (directory) => {
    const htmlPath = path.join(directory, "resume.html");
    await writeFile(
      htmlPath,
      `<!doctype html><link rel="stylesheet" href="missing.css"><article class="resume"><div class="resume-body"><section class="section"><h2>Experience</h2><div class="entry"><h3>Role</h3></div></section></div></article>`,
      "utf8",
    );
    const result = verify(htmlPath);
    assert.notEqual(result.status, 0);
    assert.match(`${result.stdout}${result.stderr}`, /Stylesheet could not be read/);
  });
});

test("Profile is optional and its wrapping estimate rejects a third line on either page target", async () => {
  await withTempDir(async (directory) => {
    const htmlPath = path.join(directory, "resume.html");
    await writeFile(path.join(directory, "styles.css"), `.resume{width:620px;padding:32px 40px;gap:4px}.resume-body,.section,.entry{gap:2px}`);
    const shortProfile = "Mapped complex requirements into clear guidance for users and teams. Applied research and content design to support practical learning materials.";
    const longProfile = shortProfile + " Structured technical findings and documented decisions for teams preparing guidance and reviewing requirements.";
    for (const pages of [1, 2]) {
      for (const profile of ["", shortProfile, longProfile]) {
        await writeFile(htmlPath, `<link rel="stylesheet" href="styles.css"><article class="resume"><div class="resume-body">${profile ? `<section class="section section-profile"><p class="summary">${profile}</p></section>` : ""}<section class="section"><h2>Education</h2><div class="entry"><h3>Design Diploma</h3></div></section></div></article>`);
        const result = verify(htmlPath, "--pages", String(pages));
        const output = result.stdout + result.stderr;
        if (profile === longProfile) {
          assert.notEqual(result.status, 0, output);
          assert.match(output, /Profile paragraph 1 renders as 3 lines; the configured maximum is 2/);
        } else {
          assert.equal(result.status, 0, output);
        }
      }
    }
  });
});

test("one-page experience bullets over one rendered line fail policy validation", async () => {
  await withTempDir(async (directory) => {
    const htmlPath = path.join(directory, "resume.html");
    const cssPath = path.join(directory, "styles.css");
    await writeFile(
      cssPath,
      `.resume{width:620px;padding:32px 40px;display:flex;flex-direction:column;gap:8px}.resume-body,.section,.entry{display:flex;flex-direction:column;gap:2px}`,
      "utf8",
    );
    await writeFile(
      htmlPath,
      `<!doctype html><link rel="stylesheet" href="styles.css"><article class="resume"><div class="resume-body"><section class="section"><h2>Experience</h2><div class="entry"><h3>Role</h3><ul><li>${"Detailed product design evidence with business context and measurable workflow value ".repeat(12)}</li></ul></div></section></div></article>`,
      "utf8",
    );
    const result = verify(htmlPath);
    assert.notEqual(result.status, 0);
    assert.match(`${result.stdout}${result.stderr}`, /configured maximum is 1/);
  });
});

test("precheck counts list and experience-section gaps from the active CSS", async () => {
  await withTempDir(async (directory) => {
    const htmlPath = path.join(directory, "resume.html");
    const cssPath = path.join(directory, "styles.css");
    const css = `.resume{width:620px;padding:32px 40px;gap:4px}.resume-body,.section,.entry{gap:2px}`;
    await writeFile(htmlPath, `<link rel="stylesheet" href="styles.css"><article class="resume"><div class="resume-body"><section class="section section-experience"><h2>Experience</h2>${[3,2].map(n => `<div class="entry"><h3>Role</h3><ul>${"<li>Created guides for staff.</li>".repeat(n)}</ul></div>`).join("")}</section></div></article>`);
    await writeFile(cssPath, css);
    const before = verify(htmlPath);
    await writeFile(cssPath, css + `/* Active template spacing */ .section-experience{gap:4px}.section-experience ul{display:flex;flex-direction:column;gap:4px}`);
    const after = verify(htmlPath);
    assert.equal(before.status, 0, before.stderr);
    assert.equal(after.status, 0, after.stderr);
    const height = result => Number(result.stdout.match(/Total Height: ([\d.]+)px/)[1]);
    // Three list gaps × 4px, two section gaps × (4px - 2px).
    assert.equal(height(after) - height(before), 16);
    assert.match(after.stdout, /PRECHECK PASSED \(estimate\)/);
  });
});

test("list spacing can turn an apparent one-page fit into an early overflow failure", async () => {
  await withTempDir(async (directory) => {
    const htmlPath = path.join(directory, "resume.html");
    const cssPath = path.join(directory, "styles.css");
    const css = `.resume{width:620px;padding:32px 40px;gap:4px}.resume-body,.section,.entry{gap:2px}`;
    const entry = `<div class="entry"><h3>Role</h3><ul>${"<li>Created guides for staff.</li>".repeat(4)}</ul></div>`;
    await writeFile(htmlPath, `<link rel="stylesheet" href="styles.css"><article class="resume"><div class="resume-body"><section class="section section-experience"><h2>Experience</h2>${entry.repeat(9)}</section></div></article>`);
    await writeFile(cssPath, css);
    assert.equal(verify(htmlPath).status, 0);
    await writeFile(cssPath, css + `.section-experience ul{display:flex;flex-direction:column;gap:4px}`);
    const result = verify(htmlPath);
    assert.equal(result.status, 1);
    assert.match(`${result.stdout}${result.stderr}`, /OVERFLOW WARNING/);
  });
});

test("one-page resumes reject footer content; empty footers and multi-page templates remain valid", async () => {
  await withTempDir(async directory => {
    const htmlPath = path.join(directory, "resume.html");
    const cssPath = path.join(directory, "styles.css");
    const html = `<link rel="stylesheet" href="styles.css"><article class="resume"><div class="resume-body"><section class="section"><h2>Experience</h2><div class="entry"><h3>Designer</h3></div></section></div></article>`;
    await writeFile(htmlPath, html);
    for (const content of ['"Alex Morgan | email | " counter(page) " / " counter(pages)', '"Contact" !important']) {
      await writeFile(cssPath, `@media print { @page resume { @bottom-center { content: ${content}; } } }`);
      for (const args of [[], ["--custom-template"]]) {
        const result = verify(htmlPath, ...args);
        assert.equal(result.status, 1);
        assert.match(result.stdout + result.stderr, /one-page resumes must not contain footer/);
      }
      assert.equal(verify(htmlPath, "--pages", "2").status, 0);
    }
    for (const content of ['none', 'normal', '""']) {
      await writeFile(cssPath, `@page resume { @bottom-center { content: ${content}; } }`);
      assert.equal(verify(htmlPath).status, 0);
    }
    await writeFile(htmlPath, html + '<footer>Alex Morgan | 1 / 1</footer>');
    const result = verify(htmlPath);
    assert.equal(result.status, 1);
    assert.match(result.stdout + result.stderr, /One-page resumes must not contain footer/);
  });
});

// 2026-09-27: the Canvas estimate measured bullets 8–23px narrower than Chrome, so this
// bullet passed as one line and then wrapped in the PDF. Chrome mode measures the print.
test("Chrome print layout catches a bullet the Canvas estimate used to pass as one line", { skip: !(await chromeAvailable()) && "Chrome not available" }, async () => {
  await withTempDir(async (directory) => {
    await copyFile(path.join(WORKSPACE, "base", "styles.css"), path.join(directory, "styles.css"));
    const base = await laneScaffold("design-comms");
    assert.match(base, FIRST_EXPERIENCE_BULLET);
    const lane = base.replace(FIRST_EXPERIENCE_BULLET, "$1<li>Designed the logo, visual system and five-page responsive website for a neighbourhood bakery.</li>");
    const bullet = FIRST_EXPERIENCE_BULLET;
    const htmlPath = path.join(directory, "resume.html");

    await writeFile(htmlPath, lane);
    const fits = verifyInChrome(htmlPath);
    assert.equal(fits.status, 0, fits.stdout + fits.stderr);
    assert.match(fits.stdout, /Measured: Chrome print layout .*1 printed page/);
    assert.match(fits.stdout, /LAYOUT CHECK PASSED \(Chrome print layout\)/);

    await writeFile(htmlPath, lane.replace(bullet, "$1<li>Designed the bakery's logo, visual system and five-page responsive website from an open brief in May 2026 for their spring launch.</li>"));
    const wraps = verifyInChrome(htmlPath);
    assert.equal(wraps.status, 1);
    assert.match(wraps.stdout + wraps.stderr, / bullet 1 renders as 2 lines; the configured maximum is 1/);
  });
});

test("Chrome print layout reports a second printed page", { skip: !(await chromeAvailable()) && "Chrome not available" }, async () => {
  await withTempDir(async (directory) => {
    await copyFile(path.join(WORKSPACE, "base", "styles.css"), path.join(directory, "styles.css"));
    const lane = await laneScaffold("design-comms");
    const htmlPath = path.join(directory, "resume.html");
    const extra = "<li>Designed printable quick-reference guides in InDesign for new-staff onboarding and customer support.</li>".repeat(5);
    await writeFile(htmlPath, lane.replace(/(<section class="section section-experience">[\s\S]*?<ul>)/, `$1${extra}`));
    const result = verifyInChrome(htmlPath);
    assert.equal(result.status, 1);
    assert.match(result.stdout + result.stderr, /OVERFLOW WARNING: Chrome prints 2 page\(s\); the limit is 1/);
  });
});

test("content policy checks catch empty experience shells, a header Location label, self-praise and weak content", async () => {
  await withTempDir(async (directory) => {
    await copyFile(path.join(WORKSPACE, "base", "styles.css"), path.join(directory, "styles.css"));
    const htmlPath = path.join(directory, "resume.html");
    const badResume = `<!doctype html><html><head><meta name="resume-lane" content="design-comms" /><link rel="stylesheet" href="styles.css"></head><body><article class="resume">
      <header class="resume-header">
        <div class="identity-block"><h1>Alex Morgan</h1><p class="role">Designer</p></div>
        <ul class="contact-list"><li><span class="contact-label">Location:</span> Vancouver, BC</li></ul>
      </header>
      <div class="resume-body">
        <section class="section section-skills"><h2>Summary of Qualifications</h2><div class="entry"><ul>
          <li><strong>Design:</strong> In a course project, built posters with a unique blend of skills and a proven track record.</li>
          <li><strong>Web:</strong> Built pages for a client.</li>
          <li><strong>Tools:</strong> Used Illustrator and Photoshop.</li>
        </ul></div></section>
        <section class="section section-experience"><h2>Experience</h2>
          <div class="entry"><div class="entry-heading"><h3>Empty Role</h3><p>2025</p></div><div class="entry-meta"><p>Org</p><p>Vancouver, BC</p></div></div>
          <div class="entry"><div class="entry-heading"><h3>Independent Product Designer</h3><p>2026</p></div><div class="entry-meta"><p>Tidepool</p><p></p></div><ul><li>Built reusable invoice templates for small repair shops.</li></ul></div>
          <div class="entry"><div class="entry-heading"><h3>E-learning Co-op</h3><p>2025</p></div><div class="entry-meta"><p>Pacific Coast College Studio Project</p><p>Vancouver, BC</p></div><ul><li>Built onboarding modules and enlarged thumbnails.</li></ul></div>
        </section>
      </div></article></body></html>`;
    await writeFile(htmlPath, badResume, "utf8");
    const result = verify(htmlPath);
    const out = result.stdout + result.stderr;
    assert.equal(result.status, 1, out);
    assert.match(out, /must not use a "Location:" label/);
    assert.match(out, /Summary Q1 contains self-praise or a stock phrase \("proven track record"\)/);
    assert.match(out, /Summary of Qualifications must have exactly 4 items/);
    assert.match(out, /has no bullets \(heading-only shell\)/);
    assert.match(out, /Content Quality Warnings/);
    assert.match(out, /opens with a qualifier/);
    assert.match(out, /unique blend/);
    assert.match(out, /blank location/);
    assert.match(out, /trivial-detail pattern/);
  });
});

test("header location must be the first contact item and follow allowed local or self-relocating formats", async () => {
  await withTempDir(async (directory) => {
    await copyFile(path.join(WORKSPACE, "base", "styles.css"), path.join(directory, "styles.css"));
    const base = await laneScaffold("design-comms");
    const htmlPath = path.join(directory, "resume.html");
    const item = SCAFFOLD_LOCATION;

    await writeFile(htmlPath, base.replace(item, '<li class="contact-location">Burlington, ON</li>'), "utf8");
    const city = verify(htmlPath);
    assert.equal(city.status, 1, city.stdout + city.stderr);
    assert.match(city.stdout + city.stderr, /Header location "Burlington, ON" is not allowed\. Use "Vancouver, BC", "Burnaby, BC", "<City, Prov> \(Self-relocating\)", or "Relocating to <City, Prov> in <Month>"/);
    assert.match(city.stdout + city.stderr, /"Burnaby, BC" for a job in Burnaby, Richmond, Surrey or the other places listed for it/);

    await writeFile(htmlPath, base.replace(item, '<li class="contact-location">Burnaby, BC</li>'), "utf8");
    const area = verify(htmlPath);
    assert.doesNotMatch(area.stdout + area.stderr, /Header location/);

    await writeFile(htmlPath, base.replace(item, '<li class="contact-location">Open to relocation</li>'), "utf8");
    const generic = verify(htmlPath);
    assert.equal(generic.status, 1, generic.stdout + generic.stderr);
    assert.match(generic.stdout + generic.stderr, /Header location "Open to relocation" is not allowed/);

    await writeFile(htmlPath, base.replace(item, '<li class="contact-location">Toronto, ON (Self-relocating)</li>'), "utf8");
    const selfReloc = verify(htmlPath);
    assert.doesNotMatch(selfReloc.stdout + selfReloc.stderr, /Header location/);

    await writeFile(htmlPath, base.replace(item, '<li class="contact-location">Relocating to Calgary, AB in May</li>'), "utf8");
    const timedReloc = verify(htmlPath);
    assert.doesNotMatch(timedReloc.stdout + timedReloc.stderr, /Header location/);

    const moved = base.replace(item, "").replace("</ul>", `${item}</ul>`);
    await writeFile(htmlPath, moved, "utf8");
    const last = verify(htmlPath);
    assert.equal(last.status, 1, last.stdout + last.stderr);
    assert.match(last.stdout + last.stderr, /must be the first item of the contact row/);
  });
});

test("section h2 rejects text-transform: capitalize to prevent Summary Of Qualifications bug", async () => {
  await withTempDir(async (directory) => {
    const htmlPath = path.join(directory, "resume.html");
    const cssPath = path.join(directory, "styles.css");
    await writeFile(
      cssPath,
      `.resume{width:620px;padding:34px 40px 30px;gap:5px}.resume-body{gap:8px}.section{gap:3px}.entry{gap:2px}.section h2{text-transform:capitalize}`,
      "utf8",
    );
    await writeFile(
      htmlPath,
      `<!doctype html><link rel="stylesheet" href="styles.css"><article class="resume"><div class="resume-body"><section class="section"><h2>Summary of Qualifications</h2><div class="entry"><h3>Designer</h3></div></section></div></article>`,
      "utf8",
    );
    const result = verify(htmlPath);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout + result.stderr, /must not use text-transform: capitalize/);
  });
});

test("all four lane base resumes pass layout and content policy checks with zero warnings", () => {
  for (const lane of ["ai-product", "design-comms", "learning-content", "ip-analysis"]) {
    const result = spawnSync(process.execPath, ["scripts/verify-layout.mjs", `base/lanes/${lane}/index.html`], {
      cwd: WORKSPACE,
      encoding: "utf8",
      env: { ...process.env, VERIFY_LAYOUT_BACKEND: "estimate", RESUME_WORKSPACE_CONFIG: "" },
    });
    const out = result.stdout + result.stderr;
    assert.equal(result.status, 0, `${lane} failed:\n${out}`);
    assert.doesNotMatch(out, /Layout Policy Issues:/, `${lane} had policy issues:\n${out}`);
    assert.doesNotMatch(out, /Content Quality Warnings/, `${lane} had quality warnings:\n${out}`);
  }
});
