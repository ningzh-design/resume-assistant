#!/usr/bin/env node
// Read job-alert emails that Indeed (and LinkedIn) send to the user, and turn
// them into search candidates. This replaces automated Indeed search when
// Indeed answers 403: the alerts are messages Indeed chose to send, so no
// request is made to Indeed here. Every lead still needs the official posting
// opened in a browser before import.

import fs from "node:fs";
import path from "node:path";
import * as cheerio from "cheerio";

const INDEED_KEY = /[?&](?:jk|vjk)=([0-9a-f]{16})\b/i;
const LINKEDIN_ID = /linkedin\.com\/(?:comm\/)?jobs\/view\/(?:[^/?#]*-)?(\d{8,})/i;
const GENERIC_LINK_TEXT = /^(view( this)? job|see (the )?job|apply( now)?|easily apply|view all jobs|see all jobs|more jobs|save|unsubscribe|learn more|details)$/i;
const NOISE_LINE =
  /^(new|easily apply|urgently hiring|responsive employer|just posted|hiring multiple candidates|apply now|view job|save|\d(\.\d)? ?★?|[\d.]+ out of 5 stars|.*\b(an hour|a year|a month|per hour|per year)\b.*|\$.*|today|\d+ days? ago|active \d+ days? ago|posted .*|promoted|actively recruiting|be an early applicant|.*applicants?)$/i;

export function decodeQuotedPrintable(text) {
  const bytes = [];
  const source = text.replace(/=\r?\n/g, "");
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === "=" && /^[0-9A-F]{2}$/i.test(source.slice(index + 1, index + 3))) {
      bytes.push(Number.parseInt(source.slice(index + 1, index + 3), 16));
      index += 2;
    } else {
      bytes.push(...Buffer.from(char, "utf8"));
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

function parseHeaders(block) {
  const headers = {};
  const unfolded = block.replace(/\r?\n[ \t]+/g, " ");
  for (const line of unfolded.split(/\r?\n/)) {
    const match = /^([A-Za-z-]+):\s*(.*)$/.exec(line);
    if (match) headers[match[1].toLowerCase()] = match[2];
  }
  return headers;
}

function decodeBody(body, headers) {
  const encoding = (headers["content-transfer-encoding"] || "").toLowerCase();
  if (encoding.includes("quoted-printable")) return decodeQuotedPrintable(body);
  if (encoding.includes("base64")) return Buffer.from(body.replace(/\s+/g, ""), "base64").toString("utf8");
  return body;
}

// Minimal MIME walk: returns { html, text, date, subject } for a saved .eml message.
export function parseEmail(raw) {
  const split = raw.search(/\r?\n\r?\n/);
  if (split < 0) return { html: "", text: raw, date: null, subject: "" };
  const headers = parseHeaders(raw.slice(0, split));
  const result = { html: "", text: "", date: parseMailDate(headers.date), subject: headers.subject || "" };

  const walk = (partHeaders, body) => {
    const type = (partHeaders["content-type"] || "text/plain").toLowerCase();
    const boundary = /boundary="?([^";]+)"?/i.exec(partHeaders["content-type"] || "")?.[1];
    if (type.startsWith("multipart/") && boundary) {
      const pieces = body.split(`--${boundary}`).slice(1);
      for (const piece of pieces) {
        if (piece.startsWith("--")) break;
        const trimmed = piece.replace(/^\r?\n/, "");
        const gap = trimmed.search(/\r?\n\r?\n/);
        if (gap < 0) continue;
        walk(parseHeaders(trimmed.slice(0, gap)), trimmed.slice(gap).replace(/^\r?\n\r?\n/, ""));
      }
      return;
    }
    const decoded = decodeBody(body, partHeaders);
    if (type.startsWith("text/html") && !result.html) result.html = decoded;
    else if (type.startsWith("text/plain") && !result.text) result.text = decoded;
  };
  walk(headers, raw.slice(split).replace(/^\r?\n\r?\n/, ""));
  return result;
}

function parseMailDate(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

function unwrapUrl(href) {
  let value = href || "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (INDEED_KEY.test(value) || LINKEDIN_ID.test(value)) break;
    try {
      const next = decodeURIComponent(value);
      if (next === value) break;
      value = next;
    } catch {
      break;
    }
  }
  return value;
}

export function identifyJobLink(href) {
  const value = unwrapUrl(href);
  const indeed = INDEED_KEY.exec(value)?.[1];
  if (indeed && /indeed\./i.test(value)) {
    return { source: "indeed", key: indeed.toLowerCase(), url: `https://ca.indeed.com/viewjob?jk=${indeed.toLowerCase()}` };
  }
  const linkedin = LINKEDIN_ID.exec(value)?.[1];
  if (linkedin) return { source: "linkedin", key: linkedin, url: `https://www.linkedin.com/jobs/view/${linkedin}` };
  return null;
}

function cleanText(value) {
  return String(value || "").replace(/ /g, " ").replace(/[ \t]+/g, " ").trim();
}

function blockLines($, element) {
  const $element = $(element);
  // Walk up to the smallest block that holds exactly one job key.
  let block = $element;
  for (let depth = 0; depth < 8; depth += 1) {
    const parent = block.parent();
    if (!parent.length || parent.is("body")) break;
    const keys = new Set(
      parent.find("a[href]").toArray().map((anchor) => identifyJobLink($(anchor).attr("href"))?.key).filter(Boolean),
    );
    if (keys.size > 1) break;
    block = parent;
  }
  const html = $.html(block)
    .replace(/<(br|p|div|td|tr|li|h\d)\b[^>]*>/gi, "\n$&")
    .replace(/<\/(p|div|td|tr|h\d|li|span|a|strong|b)>/gi, "$&\n");
  const text = cheerio.load(html).text();
  return text.split(/\n/).map(cleanText).filter(Boolean);
}

export function extractJobsFromHtml(html, { receivedDate = null, sourceFile = "" } = {}) {
  const $ = cheerio.load(html);
  const jobs = new Map();
  $("a[href]").each((_, anchor) => {
    const link = identifyJobLink($(anchor).attr("href"));
    if (!link) return;
    const anchorText = cleanText($(anchor).text());
    const existing = jobs.get(link.key);
    const lines = blockLines($, anchor);
    const title = anchorText && !GENERIC_LINK_TEXT.test(anchorText) && anchorText.length > 3
      ? anchorText
      : existing?.title || lines.find((line) => !GENERIC_LINK_TEXT.test(line) && !NOISE_LINE.test(line)) || null;
    if (existing && existing.title) return;
    const afterTitle = title ? lines.slice(lines.indexOf(title) + 1) : lines;
    const details = afterTitle.filter((line) => !NOISE_LINE.test(line) && !GENERIC_LINK_TEXT.test(line) && line !== title);
    jobs.set(link.key, {
      id: link.source === "indeed" ? `in-${link.key}` : link.key,
      source: link.source,
      title: title || "(title not found in alert)",
      company: details[0] || null,
      location: details[1] || null,
      date: receivedDate,
      url: link.url,
      applyUrl: null,
      description: null,
      via: "alert-email",
      alertFile: sourceFile,
    });
  });
  return [...jobs.values()];
}

export function extractJobsFromText(text, { receivedDate = null, sourceFile = "" } = {}) {
  const jobs = new Map();
  for (const match of text.matchAll(/https?:\/\/[^\s<>"')\]]+/g)) {
    const link = identifyJobLink(match[0]);
    if (!link || jobs.has(link.key)) continue;
    jobs.set(link.key, {
      id: link.source === "indeed" ? `in-${link.key}` : link.key,
      source: link.source,
      title: "(title not found in alert)",
      company: null,
      location: null,
      date: receivedDate,
      url: link.url,
      applyUrl: null,
      description: null,
      via: "alert-email",
      alertFile: sourceFile,
    });
  }
  return [...jobs.values()];
}

export function extractJobsFromFile(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const extension = path.extname(filePath).toLowerCase();
  const sourceFile = path.basename(filePath);
  if (extension === ".eml" || extension === ".mhtml" || /^(received|return-path|mime-version|from|date):/im.test(raw.slice(0, 2000))) {
    const email = parseEmail(raw);
    const options = { receivedDate: email.date, sourceFile };
    const fromHtml = email.html ? extractJobsFromHtml(email.html, options) : [];
    return fromHtml.length ? fromHtml : extractJobsFromText(email.text || raw, options);
  }
  if (extension === ".html" || extension === ".htm" || /<a\s[^>]*href=/i.test(raw)) {
    return extractJobsFromHtml(raw, { sourceFile });
  }
  return extractJobsFromText(raw, { sourceFile });
}

export function collectAlertFiles(inputs) {
  const files = [];
  for (const input of inputs) {
    const stat = fs.statSync(input);
    if (stat.isDirectory()) {
      for (const name of fs.readdirSync(input).sort()) {
        if (/\.(eml|html?|mhtml|txt)$/i.test(name)) files.push(path.join(input, name));
      }
    } else {
      files.push(input);
    }
  }
  return files;
}
