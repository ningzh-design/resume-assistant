// Measures a resume or cover letter in Chrome's print layout: the same browser, page
// size, stylesheet and print zoom that export-pdf prints with. Line breaks, section
// heights and the page count therefore match the exported PDF instead of a Canvas
// estimate. The Canvas estimate under-measured every bullet by 8–23px (it ignored
// letter-spacing and bold labels), so bullets passed verify-layout and then wrapped in
// the PDF.

import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
  "google-chrome",
  "chromium",
  "chromium-browser",
  "chrome",
  ...playwrightChromiumCandidates(),
].filter(Boolean);

// Claude cloud workspaces ship Chromium through Playwright rather than on PATH.
function playwrightChromiumCandidates() {
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, "/opt/pw-browsers", path.join(os.homedir(), ".cache", "ms-playwright")].filter(Boolean);
  const found = [];
  for (const root of roots) {
    let entries = [];
    try {
      entries = readdirSync(root).filter((name) => /^chromium-\d+$/.test(name)).sort().reverse();
    } catch {
      continue;
    }
    for (const entry of entries) {
      found.push(path.join(root, entry, "chrome-linux", "chrome"));
      found.push(path.join(root, entry, "chrome-linux64", "chrome"));
    }
  }
  return found;
}

export async function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate.includes("/")) {
      try {
        await stat(candidate);
        return candidate;
      } catch {
        continue;
      }
    }
    if (await commandExists(candidate)) return candidate;
  }
  throw new Error("No Chrome-compatible browser found. Install Google Chrome/Chromium or set CHROME_BIN.");
}

function commandExists(command) {
  return new Promise((resolve) => {
    const child = spawn("command", ["-v", command], { shell: true, stdio: "ignore" });
    child.on("exit", (code) => resolve(code === 0));
    child.on("error", () => resolve(false));
  });
}

// Elements whose rendered lines the layout checks read.
const LINE_SELECTOR = "li, p, h1, h2, h3, .summary, .skill-group";

// Runs in the page. Returns rendered line texts per element (keyed by document-order
// index among all elements, which matches cheerio's `$("*")` order), plus heights.
function pageMeasurement(lineSelector, topMarginOverride) {
  const all = [...document.querySelectorAll("*")];
  const indexOf = new Map(all.map((element, index) => [element, index]));
  const root = document.querySelector(".resume") || document.querySelector(".cover-letter");
  if (!root) return null;

  const renderedLines = (element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const lines = [];
    let current = "";
    let lastTop = null;
    let lastHeight = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (let offset = 0; offset < node.length; offset += 1) {
        const character = node.data[offset];
        if (/\s/.test(character)) {
          current += " ";
          continue;
        }
        range.setStart(node, offset);
        range.setEnd(node, offset + 1);
        const rect = range.getClientRects()[0];
        if (!rect || rect.width === 0) continue;
        if (lastTop !== null && rect.top > lastTop + lastHeight / 2) {
          lines.push(current);
          current = "";
        }
        lastTop = rect.top;
        lastHeight = rect.height;
        current += character;
      }
    }
    lines.push(current);
    return lines.map((line) => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  };

  const lines = [];
  for (const element of root.querySelectorAll(lineSelector)) {
    lines.push({
      index: indexOf.get(element),
      tag: element.tagName.toLowerCase(),
      text: element.textContent.replace(/\s+/g, " ").trim(),
      lines: renderedLines(element),
    });
  }

  // Print zoom and the page box the root prints on.
  const style = getComputedStyle(root);
  const zoom = Number.parseFloat(style.zoom) || 1;
  const pageName = style.page && style.page !== "auto" ? style.page : "";
  const pageRules = [];
  const collect = (rules) => {
    for (const rule of rules) {
      if (rule instanceof CSSPageRule) pageRules.push(rule);
      else if (rule instanceof CSSMediaRule && (rule.media.mediaText === "" || /print|all/.test(rule.media.mediaText))) collect(rule.cssRules);
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      collect(sheet.cssRules);
    } catch {
      // A stylesheet that cannot be read does not describe the page.
    }
  }
  const pageValue = (property) => {
    let value = "";
    for (const rule of pageRules) {
      if (rule.selectorText === "" || rule.selectorText === pageName) {
        const declared = rule.style.getPropertyValue(property);
        if (declared) value = declared;
      }
    }
    return value;
  };
  const px = (value) => {
    const match = /^(-?\d*\.?\d+)(px|pt|in|mm|cm)?$/.exec(String(value).trim());
    if (!match) return 0;
    const factor = { px: 1, pt: 96 / 72, in: 96, mm: 96 / 25.4, cm: 96 / 2.54 }[match[2] || "px"];
    return Number(match[1]) * factor;
  };
  const size = pageValue("size").toLowerCase();
  const pageHeight = size.startsWith("a4") ? 1122.52 : size.startsWith("legal") ? 1344 : 1056;
  const marginTop = topMarginOverride ?? px(pageValue("margin-top"));
  const marginBottom = px(pageValue("margin-bottom"));

  // Natural content height: a min-height (the cover letter keeps 842px in print)
  // says nothing about fit.
  const savedMinHeight = root.style.minHeight;
  root.style.minHeight = "0";
  const rootHeight = root.getBoundingClientRect().height;
  const sections = [...root.querySelectorAll(":scope > header, :scope > .resume-body > section, :scope > .cover-letter-header, :scope > .cover-letter-body")].map((element) => ({
    name: (element.querySelector(":scope > h2")?.textContent || element.className || element.tagName).replace(/\s+/g, " ").trim(),
    height: element.getBoundingClientRect().height,
  }));
  root.style.minHeight = savedMinHeight;

  return { lines, zoom, pageHeight, marginTop, marginBottom, rootHeight, sections };
}

/**
 * Render `htmlPath` in headless Chrome and measure it in print layout.
 * `topMarginPx` replaces the `@page` top margin (export-pdf starts every one-page
 * resume from the base margin before it rebalances the whitespace).
 * Returns values in screen CSS px (print px ÷ print zoom), the page count of a real
 * print, and rendered lines keyed by element index.
 */
export async function measurePrintLayout(htmlPath, { topMarginPx = null, chromePath = null, timeoutMs = 30000 } = {}) {
  if (typeof WebSocket !== "function") {
    throw new Error("This Node version has no WebSocket client (Node 22+ is needed for browser measurement).");
  }
  const chrome = chromePath || (await findChrome());
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), "resume-layout-chrome-"));
  const child = spawn(chrome, [
    "--headless=new",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--disable-extensions",
    "--disable-background-networking",
    "--disable-sync",
    "--no-first-run",
    "--no-default-browser-check",
    "--no-sandbox",
    "--allow-file-access-from-files",
    "--remote-debugging-port=0",
    `--user-data-dir=${userDataDir}`,
    "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });

  let socket;
  const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
  try {
    const browserUrl = await new Promise((resolve, reject) => {
      let stderr = "";
      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
        const match = /DevTools listening on (ws:\/\/\S+)/.exec(stderr);
        if (match) resolve(match[1]);
      });
      child.on("error", reject);
      child.on("exit", (code) => reject(new Error(`Chrome exited (${code}) before DevTools started. ${stderr.trim()}`)));
    });
    const { host } = new URL(browserUrl);
    let pageTarget;
    for (let attempt = 0; attempt < 50 && !pageTarget; attempt += 1) {
      const targets = await (await fetch(`http://${host}/json/list`)).json();
      pageTarget = targets.find((target) => target.type === "page");
      if (!pageTarget) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!pageTarget) throw new Error("Chrome opened no page target.");

    socket = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", () => reject(new Error("Could not connect to Chrome DevTools.")), { once: true });
    });
    let nextId = 0;
    const pending = new Map();
    const listeners = new Map();
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) {
        const { resolve, reject } = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
        else resolve(message.result);
      } else if (message.method && listeners.has(message.method)) {
        listeners.get(message.method)(message.params);
      }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      nextId += 1;
      pending.set(nextId, { resolve, reject });
      socket.send(JSON.stringify({ id: nextId, method, params }));
    });
    const evaluate = async (expression) => {
      const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || "Page script failed.");
      return result.result.value;
    };

    await send("Page.enable");
    const loaded = new Promise((resolve) => listeners.set("Page.loadEventFired", resolve));
    await send("Page.navigate", { url: pathToFileURL(path.resolve(htmlPath)).href });
    await loaded;
    await evaluate("document.fonts.ready.then(() => true)");

    if (topMarginPx !== null) {
      await evaluate(`(() => {
        const style = document.createElement("style");
        style.textContent = "@media print { @page resume { margin-top: ${Number(topMarginPx)}px; } }";
        document.head.append(style);
        return true;
      })()`);
    }

    // The page count comes from a real print, exactly as export-pdf produces it.
    const pdf = await send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false });
    const pageCount = countPdfPages(Buffer.from(pdf.data, "base64"));

    await send("Emulation.setEmulatedMedia", { media: "print" });
    const measured = await evaluate(`(${pageMeasurement.toString()})(${JSON.stringify(LINE_SELECTOR)}, ${topMarginPx === null ? "null" : Number(topMarginPx)})`);
    if (!measured) throw new Error("No .resume or .cover-letter element was found in the rendered page.");

    const scale = measured.zoom;
    const marginsHeight = (measured.marginTop + measured.marginBottom) / scale;
    const contentHeight = measured.rootHeight / scale;
    return {
      backend: "chrome-print",
      chrome,
      pageCount,
      zoom: measured.zoom,
      pageHeight: measured.pageHeight / scale,
      marginsHeight,
      contentHeight,
      contentCapacity: measured.pageHeight / scale - marginsHeight,
      totalHeight: contentHeight + marginsHeight,
      sections: measured.sections.map((section) => ({ name: section.name, height: section.height / scale })),
      lines: new Map(measured.lines.map((entry) => [entry.index, entry])),
    };
  } finally {
    clearTimeout(timer);
    try {
      socket?.close();
    } catch {
      // Already closed.
    }
    child.kill("SIGTERM");
    await new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) resolve();
      else child.once("exit", resolve);
      setTimeout(resolve, 2000);
    });
    await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  }
}

function countPdfPages(buffer) {
  const source = buffer.toString("latin1");
  const counts = [...source.matchAll(/\/Type\s*\/Pages\b[^>]*?\/Count\s+(\d+)/g)].map((match) => Number(match[1]));
  if (counts.length > 0) return Math.max(...counts);
  const reversed = [...source.matchAll(/\/Count\s+(\d+)[^>]*?\/Type\s*\/Pages\b/g)].map((match) => Number(match[1]));
  if (reversed.length > 0) return Math.max(...reversed);
  return (source.match(/\/Type\s*\/Page\b/g) || []).length;
}
