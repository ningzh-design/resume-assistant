#!/usr/bin/env node

import { randomUUID } from "node:crypto";
import {
  mkdir,
  readFile,
  realpath,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { extractResumeText } from "./check-ats-keywords.mjs";
import { assertHumanizerGate } from "./lib/humanizer-gate.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_TEMPLATE_PATH = path.join(ROOT, "base", "cover-letter-template.html");
const DEFAULT_MIN_WORDS = 160;
const DEFAULT_MAX_WORDS = 260;
const OVERLAP_PHRASE_WORDS = 5;
const OVERLAP_STOPWORDS = new Set([
  "a", "an", "and", "as", "at", "by", "for", "from", "i", "in", "into", "is",
  "it", "my", "of", "on", "or", "so", "that", "the", "their", "them", "this",
  "to", "was", "we", "were", "with", "your", "you", "our", "me", "be", "are",
]);
const OVERLAP_IGNORED_SECTIONS = /^(?:header|education|certifications?|education and certifications?)$/i;
const DEFAULT_PARAGRAPHS = 3;
const REQUIRED_TEMPLATE_PLACEHOLDERS = [
  "DOCUMENT_TITLE",
  "STYLES_HREF",
  "NAME",
  "EMAIL",
  "EMAIL_HREF",
  "PORTFOLIO",
  "PORTFOLIO_HREF",
  "LINKEDIN",
  "LINKEDIN_HREF",
  "PHONE",
  "LOCATION",
  "ROLE",
  "COMPANY",
  "SALUTATION",
  "BODY_PARAGRAPHS",
  "SIGNOFF",
];

if (isDirectExecution()) {
  main().catch((error) => {
    console.error(`Cover letter HTML generation failed: ${error.message}`);
    process.exit(1);
  });
}

function isDirectExecution() {
  if (!process.argv[1]) return false;
  return pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || !args.inputPath) {
    printHelp();
    process.exit(args.help ? 0 : 1);
  }

  validateWordRange(args.minWords, args.maxWords);

  const inputPath = path.resolve(args.inputPath);
  const outputPath = path.resolve(
    args.outputPath || defaultOutputPath(inputPath),
  );
  const templatePath = path.resolve(args.templatePath || DEFAULT_TEMPLATE_PATH);

  await assertFile(inputPath, "Cover letter Markdown");
  await assertFile(templatePath, "Cover letter HTML template");
  await assertDistinctOutputPath(outputPath, [
    { filePath: inputPath, label: "Markdown input" },
    { filePath: templatePath, label: "HTML template" },
  ]);
  // Mandatory Humanizer pass: no render without a recorded pass
  // for the current text. Enforced for letters in an application folder; no skip flag.
  await assertHumanizerGate(inputPath);
  await mkdir(path.dirname(outputPath), { recursive: true });

  const [markdown, template] = await Promise.all([
    readFile(inputPath, "utf8"),
    readFile(templatePath, "utf8"),
  ]);
  const letter = parseCoverLetter(markdown, args);
  const html = renderCoverLetter(
    template,
    letter,
    relativeStylesPath(outputPath),
  );

  const overlap = await checkResumeOverlap(inputPath, args.resumePath, letter);

  await atomicWriteFile(outputPath, html);
  await updateWorkflowStateAfterCoverLetter(inputPath, outputPath, letter, overlap);
  console.log(
    `Created ${path.relative(process.cwd(), outputPath)} (${letter.bodyWordCount} body words)`,
  );
  reportResumeOverlap(overlap);
}

function parseArgs(argv) {
  const args = {
    inputPath: "",
    outputPath: "",
    templatePath: "",
    role: "",
    company: "",
    resumePath: "",
    minWords: DEFAULT_MIN_WORDS,
    maxWords: DEFAULT_MAX_WORDS,
    paragraphs: DEFAULT_PARAGRAPHS,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--help" || arg === "-h") {
      args.help = true;
    } else if (arg === "--output" || arg === "-o") {
      args.outputPath = readOptionValue(argv, ++index, "--output");
    } else if (arg.startsWith("--output=")) {
      args.outputPath = arg.slice("--output=".length);
    } else if (arg === "--template") {
      args.templatePath = readOptionValue(argv, ++index, "--template");
    } else if (arg.startsWith("--template=")) {
      args.templatePath = arg.slice("--template=".length);
    } else if (arg === "--role") {
      args.role = readOptionValue(argv, ++index, "--role");
    } else if (arg.startsWith("--role=")) {
      args.role = arg.slice("--role=".length);
    } else if (arg === "--company") {
      args.company = readOptionValue(argv, ++index, "--company");
    } else if (arg.startsWith("--company=")) {
      args.company = arg.slice("--company=".length);
    } else if (arg === "--resume") {
      args.resumePath = readOptionValue(argv, ++index, "--resume");
    } else if (arg.startsWith("--resume=")) {
      args.resumePath = arg.slice("--resume=".length);
    } else if (arg === "--min-words") {
      args.minWords = parsePositiveInteger(
        readOptionValue(argv, ++index, "--min-words"),
        "--min-words",
      );
    } else if (arg.startsWith("--min-words=")) {
      args.minWords = parsePositiveInteger(
        arg.slice("--min-words=".length),
        "--min-words",
      );
    } else if (arg === "--max-words") {
      args.maxWords = parsePositiveInteger(
        readOptionValue(argv, ++index, "--max-words"),
        "--max-words",
      );
    } else if (arg.startsWith("--max-words=")) {
      args.maxWords = parsePositiveInteger(
        arg.slice("--max-words=".length),
        "--max-words",
      );
    } else if (arg === "--paragraphs") {
      args.paragraphs = parsePositiveInteger(
        readOptionValue(argv, ++index, "--paragraphs"),
        "--paragraphs",
      );
    } else if (arg.startsWith("--paragraphs=")) {
      args.paragraphs = parsePositiveInteger(
        arg.slice("--paragraphs=".length),
        "--paragraphs",
      );
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!args.inputPath) {
      args.inputPath = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  return args;
}

function readOptionValue(argv, index, optionName) {
  const value = argv[index];
  if (!value || value.startsWith("-")) {
    throw new Error(`${optionName} requires a value.`);
  }
  return value;
}

function parsePositiveInteger(value, optionName) {
  const normalized = String(value).trim();
  const parsed = Number.parseInt(normalized, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || String(parsed) !== normalized) {
    throw new Error(`${optionName} must be a positive integer.`);
  }
  return parsed;
}

function validateWordRange(minWords, maxWords) {
  if (minWords > maxWords) {
    throw new Error("--min-words cannot be greater than --max-words.");
  }
}

function printHelp() {
  console.log(`Usage:
  node scripts/generate-cover-letter-html.mjs <cover-letter.md> [options]

Options:
  --role ROLE           Role shown in the cover letter title.
  --company COMPANY     Company shown in the cover letter title.
  --template FILE       HTML template. Defaults to base/cover-letter-template.html.
  --resume FILE         Resume HTML to compare against. Defaults to outputs.resumeHtml
                        in the letter folder's workflow-state.json.
  --min-words NUMBER    Minimum body words. Defaults to ${DEFAULT_MIN_WORDS}.
  --max-words NUMBER    Maximum body words. Defaults to ${DEFAULT_MAX_WORDS}.
  --paragraphs NUMBER   Required body paragraphs. Defaults to ${DEFAULT_PARAGRAPHS}.
  --output, -o FILE     HTML output path. Defaults to the Markdown path with .html.
  --help, -h            Show this help.

The template must contain these {{PLACEHOLDER}} fields:
  ${REQUIRED_TEMPLATE_PLACEHOLDERS.join(", ")}

BODY_PARAGRAPHS is the only raw-HTML field. Every other field is HTML-escaped.

The letter should complement the resume, not restate it. Sentences that reuse a
resume number or a ${OVERLAP_PHRASE_WORDS}-word resume phrase are reported as warnings; rendering continues.

Example:
  node scripts/generate-cover-letter-html.mjs applications/example/cover-letter.md --role "Product Designer" --company "Company"
`);
}

function defaultOutputPath(inputPath) {
  return /\.md$/i.test(inputPath)
    ? inputPath.replace(/\.md$/i, ".html")
    : `${inputPath}.html`;
}

async function assertFile(filePath, label) {
  try {
    const info = await stat(filePath);
    if (!info.isFile() || info.size === 0) throw new Error();
  } catch {
    throw new Error(`${label} not found or empty: ${filePath}`);
  }
}

function parseCoverLetter(markdown, args) {
  const lines = String(markdown).replace(/\r\n?/g, "\n").split("\n");
  const salutationIndex = lines.findIndex((line) => /^Dear\b/i.test(line.trim()));
  if (salutationIndex < 0) {
    throw new Error('Cover letter must include a salutation beginning with "Dear".');
  }

  const signoffIndex = lines.findIndex((line, index) => {
    return index > salutationIndex && isSignoff(line);
  });
  if (signoffIndex < 0) {
    throw new Error(
      "Cover letter must include a signoff such as Sincerely, Best, or Regards.",
    );
  }

  const contact = parseContactHeader(lines.slice(0, salutationIndex));
  validateContact(contact);

  const paragraphs = parseBodyParagraphs(
    lines.slice(salutationIndex + 1, signoffIndex),
  );
  if (paragraphs.length !== args.paragraphs) {
    throw new Error(
      `Cover letter must contain exactly ${args.paragraphs} body paragraphs; found ${paragraphs.length}. Use --paragraphs only for an explicit format override.`,
    );
  }

  const bodyWordCount = countBodyWords(paragraphs);
  if (bodyWordCount < args.minWords || bodyWordCount > args.maxWords) {
    throw new Error(
      `Cover letter body word count is ${bodyWordCount}; expected ${args.minWords}-${args.maxWords}. Use --min-words/--max-words only for an explicit format override.`,
    );
  }

  const inferred = inferRoleAndCompany(paragraphs.join("\n\n"));
  const role = String(args.role || inferred.role || "").trim();
  const company = String(args.company || inferred.company || "").trim();
  validateRequiredText(role, "Role", ["role", "position"]);
  validateRequiredText(company, "Company", ["company", "company name"]);

  return {
    ...contact,
    salutation: lines[salutationIndex].trim(),
    signoff: lines[signoffIndex].trim(),
    role,
    company,
    paragraphs,
    bodyWordCount,
  };
}

function parseContactHeader(headerLines) {
  const lines = headerLines
    .map(cleanMarkdownLine)
    .filter(Boolean)
    .filter((line) => line !== "---");
  if (lines.length === 0) return emptyContact();

  let nameIndex = 0;
  if (/^cover letter\b/i.test(stripHeading(lines[0]))) {
    nameIndex = 1;
  }

  const name = stripHeading(lines[nameIndex] || "");
  const searchableLines = lines.slice(nameIndex + 1);
  const items = searchableLines
    .flatMap((line) => line.split("|"))
    .map((item) => item.trim())
    .filter(Boolean);
  const allContactText = searchableLines.join(" | ");
  const email = firstEmail(allContactText);
  const phone = items.find((item) => {
    return !item.includes("@") && !looksLikeWebAddress(item) && digitCount(item) >= 7;
  }) || "";
  const links = items.map(parseLinkItem).filter(Boolean);
  const portfolio = links.find((link) => !isLinkedInLink(link)) || emptyLink();
  const linkedin = links.find(isLinkedInLink) || emptyLink();
  const location = searchableLines.find((line) => {
    return (
      !firstEmail(line) &&
      digitCount(line) < 7 &&
      !looksLikeWebAddress(line) &&
      !looksLikeDate(line) &&
      !/^(?:to|recipient|hiring team|hiring manager)\b/i.test(line)
    );
  }) || "";

  return { name, location, email, phone, portfolio, linkedin };
}

function emptyContact() {
  return {
    name: "",
    location: "",
    email: "",
    phone: "",
    portfolio: emptyLink(),
    linkedin: emptyLink(),
  };
}

function emptyLink() {
  return { label: "", href: "" };
}

function cleanMarkdownLine(line) {
  return String(line).replace(/\s+$/, "").trim();
}

function stripHeading(line) {
  return String(line).replace(/^#+\s*/, "").trim();
}

function parseLinkItem(item) {
  const value = String(item).trim();
  const markdownLink = value.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/i);
  if (markdownLink) {
    return { label: markdownLink[1].trim(), href: markdownLink[2].trim() };
  }

  if (!looksLikeWebAddress(value) || value.includes("@")) return null;
  const rawAddress = value.match(/(?:https?:\/\/)?(?:www\.)?[A-Z0-9.-]+\.[A-Z]{2,}(?:\/[^\s|]*)?/i)?.[0] || "";
  if (!rawAddress) return null;
  return { label: rawAddress, href: toUrl(rawAddress) };
}

function isLinkedInLink(link) {
  return /linkedin\.com\//i.test(`${link.label} ${link.href}`);
}

function looksLikeWebAddress(value) {
  return /(?:https?:\/\/|www\.)?[A-Z0-9.-]+\.[A-Z]{2,}(?:\/[^\s|]*)?/i.test(
    String(value),
  );
}

function looksLikeDate(value) {
  return /^(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}$/i.test(
    String(value).trim(),
  );
}

function digitCount(value) {
  return (String(value).match(/\d/g) || []).length;
}

function firstEmail(value) {
  const match = String(value).match(
    /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  );
  return match ? match[0] : "";
}

function validateContact(contact) {
  validateRequiredText(contact.name, "Candidate name", ["your name", "name"]);
  validateRequiredText(contact.location, "Location", ["location"]);

  if (!contact.email || /example\.com|youremail/i.test(contact.email)) {
    throw new Error("Contact email is missing or invalid.");
  }
  if (!contact.phone || digitCount(contact.phone) < 7) {
    throw new Error("Contact phone is missing or invalid.");
  }
  validateContactLink(contact.portfolio, "Portfolio");
  validateContactLink(contact.linkedin, "LinkedIn");
  if (!isLinkedInLink(contact.linkedin)) {
    throw new Error("LinkedIn contact must use a linkedin.com URL.");
  }
}

function validateContactLink(link, label) {
  if (!link.label || !link.href) {
    throw new Error(`${label} contact is missing or invalid.`);
  }

  try {
    const parsed = new URL(link.href);
    if (!/^https?:$/.test(parsed.protocol) || !parsed.hostname.includes(".")) {
      throw new Error();
    }
  } catch {
    throw new Error(`${label} contact is missing or invalid.`);
  }
}

function validateRequiredText(value, label, placeholders = []) {
  const normalized = String(value).trim();
  const lowered = normalized.toLowerCase();
  const looksUnresolved =
    !normalized ||
    /\[[^\]]+\]|\{\{[^}]+\}\}/.test(normalized) ||
    placeholders.includes(lowered) ||
    /^(?:add|enter|insert)\b/i.test(normalized);

  if (looksUnresolved) {
    throw new Error(`${label} is missing or still contains a placeholder.`);
  }
}

function isSignoff(line) {
  return /^(?:Sincerely|Best|Best regards|Kind regards|Regards|Respectfully),?$/i.test(
    String(line).trim(),
  );
}

function isBulletBlock(block) {
  const lines = String(block)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return lines.length > 0 && lines.every((line) => /^[-*]\s+/.test(line));
}

function parseBulletItems(block) {
  return String(block)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.replace(/^[-*]\s+/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function parseBodyParagraphs(lines) {
  const source = lines.join("\n").trim();
  if (!source) return [];

  return source
    .split(/\n\s*\n+/)
    .map((block) => {
      const blockLines = block
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      if (blockLines.length > 0 && blockLines.every((line) => /^[-*]\s+/.test(line))) {
        return blockLines
          .map((line) => `- ${line.replace(/^[-*]\s+/, "").replace(/\s+/g, " ").trim()}`)
          .join("\n");
      }
      return blockLines
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    })
    .filter(Boolean);
}

function countBodyWords(paragraphs) {
  const plainText = paragraphs
    .join(" ")
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\((?:https?:\/\/)?[^)]+\)/g, "$1")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, " link ")
    .replace(/<[^>]+>/g, " ");
  return (
    plainText.match(/[\p{L}\p{N}]+(?:[’'/-][\p{L}\p{N}]+)*/gu) || []
  ).length;
}

function inferRoleAndCompany(text) {
  const patterns = [
    /(?:apply|applying|write to apply)\s+for\s+the\s+(.+?)\s+(?:role|position)\s+at\s+([A-Z0-9][A-Za-z0-9&.'’ -]*?)(?=[,.!?]|\s+(?:because|where|whose)\b|$)/i,
    /application\s+for\s+(?:the\s+)?(.+?)\s+(?:role|position)\s+at\s+([A-Z0-9][A-Za-z0-9&.'’ -]*?)(?=[,.!?]|\s+(?:because|where|whose)\b|$)/i,
  ];

  for (const pattern of patterns) {
    const match = String(text).match(pattern);
    if (match) {
      return { role: match[1].trim(), company: match[2].trim() };
    }
  }

  return {};
}

function renderCoverLetter(template, letter, stylesHref) {
  const body = letter.paragraphs
    .map((block) => {
      if (isBulletBlock(block)) {
        const items = parseBulletItems(block)
          .map((item) => `            <li>${formatInlineText(item)}</li>`)
          .join("\n");
        return `<ul>\n${items}\n          </ul>`;
      }
      return `<p>${formatInlineText(block)}</p>`;
    })
    .join("\n\n          ");
  const replacements = {
    DOCUMENT_TITLE: escapeHtml(
      `${letter.name} - ${letter.company} Cover Letter`,
    ),
    STYLES_HREF: escapeAttribute(stylesHref),
    NAME: escapeHtml(letter.name),
    EMAIL: escapeHtml(letter.email),
    EMAIL_HREF: escapeAttribute(`mailto:${letter.email}`),
    PORTFOLIO: escapeHtml(letter.portfolio.label),
    PORTFOLIO_HREF: escapeAttribute(letter.portfolio.href),
    LINKEDIN: escapeHtml(letter.linkedin.label),
    LINKEDIN_HREF: escapeAttribute(letter.linkedin.href),
    PHONE: escapeHtml(letter.phone),
    LOCATION: escapeHtml(letter.location),
    ROLE: escapeHtml(letter.role),
    COMPANY: escapeHtml(letter.company),
    SALUTATION: escapeHtml(letter.salutation),
    BODY_PARAGRAPHS: body,
    SIGNOFF: escapeHtml(letter.signoff),
  };

  return applyTemplate(template, replacements);
}

function applyTemplate(template, replacements) {
  const found = Array.from(
    String(template).matchAll(/\{\{\s*([A-Z][A-Z0-9_]*)\s*\}\}/g),
    (match) => match[1],
  );
  const foundSet = new Set(found);
  const missing = REQUIRED_TEMPLATE_PLACEHOLDERS.filter(
    (placeholder) => !foundSet.has(placeholder),
  );
  if (missing.length > 0) {
    throw new Error(`HTML template is missing placeholders: ${missing.join(", ")}`);
  }

  const unknown = Array.from(foundSet).filter(
    (placeholder) => !(placeholder in replacements),
  );
  if (unknown.length > 0) {
    throw new Error(`HTML template has unknown placeholders: ${unknown.join(", ")}`);
  }

  const rendered = String(template).replace(
    /\{\{\s*([A-Z][A-Z0-9_]*)\s*\}\}/g,
    (_match, placeholder) => replacements[placeholder],
  );
  const unresolved = rendered.match(/\{\{[^{}]+\}\}/g);
  if (unresolved) {
    throw new Error(
      `HTML template has unsupported placeholders: ${[...new Set(unresolved)].join(", ")}`,
    );
  }
  return rendered;
}

function relativeStylesPath(outputPath) {
  const relative = path.relative(
    path.dirname(outputPath),
    path.join(path.dirname(outputPath), "styles.css"),
  );
  return relative.startsWith(".") ? relative : `./${relative}`;
}

function toUrl(value) {
  const normalized = String(value).trim();
  if (/^https?:\/\//i.test(normalized)) return normalized;
  if (/^linkedin\.com\//i.test(normalized)) {
    return `https://www.${normalized}`;
  }
  return `https://${normalized}`;
}

function linkify(html) {
  return html.replace(
    /\b((?:https?:\/\/)?(?:www\.)?(?:linkedin\.com\/in\/[A-Za-z0-9_-]+|[A-Za-z0-9.-]+\.[A-Za-z]{2,})(?:\/[^\s<]*)?)\b/g,
    (value) => {
      const href = /^https?:\/\//i.test(value) ? value : `https://${value}`;
      return `<a href="${escapeAttribute(href)}">${value}</a>`;
    },
  );
}

function formatInlineText(value) {
  const links = [];
  const tokenPrefix = "__COVER_LINK_";
  const withTokens = String(value).replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    (_match, text, href) => {
      const token = `${tokenPrefix}${links.length}__`;
      links.push(`<a href="${escapeAttribute(href)}">${escapeHtml(text)}</a>`);
      return token;
    },
  );

  let html = linkify(escapeHtml(withTokens));
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  links.forEach((link, index) => {
    html = html.replace(`${tokenPrefix}${index}__`, link);
  });
  return html;
}

async function assertDistinctOutputPath(outputPath, inputs) {
  for (const input of inputs) {
    if (await pathsReferToSameFile(outputPath, input.filePath)) {
      throw new Error(
        `HTML output must differ from the ${input.label}: ${outputPath}`,
      );
    }
  }
}

async function pathsReferToSameFile(leftPath, rightPath) {
  if (path.resolve(leftPath) === path.resolve(rightPath)) return true;

  try {
    const [leftRealPath, rightRealPath] = await Promise.all([
      realpath(leftPath),
      realpath(rightPath),
    ]);
    return leftRealPath === rightRealPath;
  } catch {
    return false;
  }
}

async function atomicWriteFile(outputPath, contents) {
  const temporaryPath = path.join(
    path.dirname(outputPath),
    `.${path.basename(outputPath)}.${process.pid}.${randomUUID()}.tmp`,
  );

  try {
    await writeFile(temporaryPath, contents, { encoding: "utf8", flag: "wx" });
    await rename(temporaryPath, outputPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => {});
    throw error;
  }
}

async function checkResumeOverlap(inputPath, resumeArg, letter) {
  let resumePath = resumeArg ? path.resolve(resumeArg) : "";
  if (!resumePath) {
    const state = await readOptionalWorkflowState(
      path.join(path.dirname(inputPath), "workflow-state.json"),
    );
    const stateResume = state?.outputs?.resumeHtml;
    if (typeof stateResume === "string" && stateResume.trim()) {
      resumePath = path.join(path.dirname(inputPath), stateResume);
    }
  }
  if (!resumePath) return { status: "not-checked", reason: "no resume HTML found" };

  let resumeHtml;
  try {
    resumeHtml = await readFile(resumePath, "utf8");
  } catch {
    return { status: "not-checked", reason: `resume HTML not readable: ${resumePath}` };
  }

  const resumeText = extractResumeText(resumeHtml).sections
    .filter((section) => !OVERLAP_IGNORED_SECTIONS.test(section.name.trim()))
    .map((section) => section.text)
    .join(" ");
  const findings = findResumeOverlap(letter.paragraphs, resumeText);
  return {
    status: findings.length ? "warnings" : "clear",
    resume: relativeStatePath(path.dirname(inputPath), resumePath),
    findings,
  };
}

export function findResumeOverlap(paragraphs, resumeText) {
  const resumeTokens = overlapTokens(resumeText);
  const resumePhrases = new Set();
  for (let index = 0; index + OVERLAP_PHRASE_WORDS <= resumeTokens.length; index += 1) {
    resumePhrases.add(resumeTokens.slice(index, index + OVERLAP_PHRASE_WORDS).join(" "));
  }
  const resumeNumbers = new Set(significantNumbers(resumeText));

  const findings = [];
  paragraphs.forEach((paragraph, paragraphIndex) => {
    for (const sentence of splitSentences(plainLetterText(paragraph))) {
      const numbers = [...new Set(significantNumbers(sentence))].filter((value) =>
        resumeNumbers.has(value),
      );
      const phrases = matchedPhrases(overlapTokens(sentence), resumePhrases);
      if (numbers.length || phrases.length) {
        findings.push({ paragraph: paragraphIndex + 1, sentence, numbers, phrases });
      }
    }
  });
  return findings;
}

function plainLetterText(value) {
  return String(value)
    .replace(/^\s*[-*]\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\((?:https?:\/\/)?[^)]+\)/g, "$1")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, " ");
}

function splitSentences(text) {
  return String(text)
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-Z0-9"“‘(])/))
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function overlapTokens(text) {
  return (
    String(text)
      .toLowerCase()
      .replace(/[’']/g, "")
      .match(/[\p{L}\p{N}]+/gu) || []
  );
}

function significantNumbers(text) {
  const matches = String(text).match(/(?<![\p{L}\p{N}])\d[\d,]*(?:\.\d+)?\+?%?/gu) || [];
  return matches
    .map((value) => value.replace(/,(?=\d{3}\b)/g, "").replace(/[,.]+$/, ""))
    .filter((value) => {
      const digits = value.replace(/\D/g, "");
      if (/^(?:19|20)\d{2}$/.test(value)) return false;
      return digits.length >= 2 || /[+%]/.test(value);
    })
    .map((value) => value.replace(/\+$/, ""));
}

function matchedPhrases(tokens, resumePhrases) {
  const covered = new Array(tokens.length).fill(false);
  for (let index = 0; index + OVERLAP_PHRASE_WORDS <= tokens.length; index += 1) {
    const window = tokens.slice(index, index + OVERLAP_PHRASE_WORDS);
    const contentWords = window.filter((token) => !OVERLAP_STOPWORDS.has(token));
    if (contentWords.length < 2) continue;
    if (resumePhrases.has(window.join(" "))) {
      for (let offset = 0; offset < OVERLAP_PHRASE_WORDS; offset += 1) {
        covered[index + offset] = true;
      }
    }
  }

  const spans = [];
  let start = -1;
  covered.forEach((isCovered, index) => {
    if (isCovered && start < 0) start = index;
    if (!isCovered && start >= 0) {
      spans.push(tokens.slice(start, index).join(" "));
      start = -1;
    }
  });
  if (start >= 0) spans.push(tokens.slice(start).join(" "));
  return spans;
}

function reportResumeOverlap(overlap) {
  if (overlap.status === "not-checked") {
    console.log(`Resume overlap check skipped: ${overlap.reason}. Use --resume <file> to compare.`);
    return;
  }
  if (overlap.status === "clear") {
    console.log(`Resume overlap check: no resume numbers or ${OVERLAP_PHRASE_WORDS}-word resume phrases reused.`);
    return;
  }

  console.warn(
    `Resume overlap warning: ${overlap.findings.length} sentence(s) reuse resume content. Rewrite each as reasoning, or keep it as that paragraph's one anchor.`,
  );
  for (const finding of overlap.findings) {
    const reused = [
      ...finding.numbers.map((value) => `number ${value}`),
      ...finding.phrases.map((value) => `"${value}"`),
    ].join("; ");
    console.warn(`  P${finding.paragraph}: ${finding.sentence}`);
    console.warn(`      reuses: ${reused}`);
  }
}

async function updateWorkflowStateAfterCoverLetter(inputPath, outputPath, letter, overlap) {
  const stateDirectory = path.dirname(inputPath);
  const statePath = path.join(stateDirectory, "workflow-state.json");
  const state = await readOptionalWorkflowState(statePath);
  if (!state) return false;

  const coverLetterChecks = isPlainObject(state.coverLetterChecks)
    ? state.coverLetterChecks
    : {};
  const outputs = isPlainObject(state.outputs) ? state.outputs : {};
  const nextState = {
    ...state,
    stage: "cover-letter-rendered",
    updatedAt: new Date().toISOString(),
    coverLetterChecks: {
      ...coverLetterChecks,
      html: "generated",
      bodyWords: letter.bodyWordCount,
      paragraphs: letter.paragraphs.length,
      resumeOverlap: summarizeOverlap(overlap),
    },
    outputs: {
      ...outputs,
      coverLetterMarkdown: relativeStatePath(stateDirectory, inputPath),
      coverLetterHtml: relativeStatePath(stateDirectory, outputPath),
    },
  };

  await atomicWriteFile(statePath, `${JSON.stringify(nextState, null, 2)}\n`);
  return true;
}

function summarizeOverlap(overlap) {
  if (!overlap || overlap.status === "not-checked") return "not-checked";
  if (overlap.status === "clear") return "clear";
  const paragraphs = [...new Set(overlap.findings.map((finding) => `P${finding.paragraph}`))];
  return `warnings: ${overlap.findings.length} sentence(s) in ${paragraphs.join(", ")}`;
}

async function readOptionalWorkflowState(statePath) {
  try {
    const parsed = JSON.parse(await readFile(statePath, "utf8"));
    if (!isPlainObject(parsed)) {
      throw new Error("root value must be an object");
    }
    return parsed;
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new Error(`Invalid workflow state JSON: ${statePath}: ${error.message}`);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function relativeStatePath(stateDirectory, outputPath) {
  return path.relative(stateDirectory, outputPath).split(path.sep).join("/");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttribute(value) {
  return escapeHtml(value).replaceAll('"', "&quot;");
}
