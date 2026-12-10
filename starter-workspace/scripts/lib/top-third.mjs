// Shared data and helpers for the top-third rule (.private-rules.md, Top-Third Tailoring;
// workflows/resume-finalize.md, Writing Checks 4). verify-layout uses the header-location
// values and the banned self-praise list; check-analysis uses them for the Top-Third Gate.

import { headerLocationValues, loadWorkspaceConfig } from "./workspace-config.mjs";

// Fixed header-location values come from workspace.config.json → headerLocation: the
// default (remote or unspecified jobs) and one value per configured area.
export function headerLocations(config = loadWorkspaceConfig()) {
  return headerLocationValues(config);
}

// The allowed values as a phrase for messages: `"A", "B", "<City, Prov> (Self-relocating)", or …`.
export function describeHeaderLocations(config = loadWorkspaceConfig()) {
  return [...headerLocations(config).map((item) => `"${item}"`), '"<City, Prov> (Self-relocating)"', 'or "Relocating to <City, Prov> in <Month>"'].join(", ");
}

// How each fixed value is chosen, for messages: `"A" for a job in a, b; "B" for …`.
export function describeHeaderLocationRule(config = loadWorkspaceConfig()) {
  const { default: fallback, areas } = config.headerLocation;
  const parts = areas.map((area) => `"${area.value}" for a job in ${area.places.slice(0, 3).map(titleCase).join(", ")}${area.places.length > 3 ? " or the other places listed for it" : ""}`);
  if (fallback) parts.push(`"${fallback}" for a remote or unspecified job`);
  parts.push('"<City, Prov> (Self-relocating)" or "Relocating to <City, Prov> in <Month>" for a job in any other city');
  return `${parts.join("; ")} (workspace.config.json, headerLocation)`;
}

function titleCase(place) {
  return place.replace(/(^|[\s-])\p{L}/gu, (letter) => letter.toUpperCase());
}

const PROVINCE_CODES = new Map([
  ["on", "ON"], ["ontario", "ON"],
  ["bc", "BC"], ["british columbia", "BC"],
  ["ab", "AB"], ["alberta", "AB"],
  ["qc", "QC"], ["quebec", "QC"], ["québec", "QC"],
  ["mb", "MB"], ["manitoba", "MB"],
  ["sk", "SK"], ["saskatchewan", "SK"],
  ["ns", "NS"], ["nova scotia", "NS"],
  ["nb", "NB"], ["new brunswick", "NB"],
  ["nl", "NL"], ["newfoundland and labrador", "NL"], ["newfoundland", "NL"],
  ["pe", "PE"], ["pei", "PE"], ["prince edward island", "PE"],
  ["yt", "YT"], ["yukon", "YT"],
  ["nt", "NT"], ["northwest territories", "NT"],
  ["nu", "NU"], ["nunavut", "NU"],
]);

// "<City>, <2–3 letter province, state or region code>".
const CITY_REGION = String.raw`[\p{L}][\p{L}\s.'-]{1,40},\s*[A-Z]{2,3}`;
const CITY_REGION_RE = new RegExp(`^${CITY_REGION}$`, "u");
const SELF_RELOCATING_RE = new RegExp(String.raw`^(${CITY_REGION})\s+\(Self-relocating\)$`, "u");
const RELOCATING_IN_MONTH_RE = new RegExp(String.raw`^Relocating to\s+(${CITY_REGION})\s+in\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)(?:\s+20\d{2})?$`, "u");

export function isSelfRelocatingHeaderLocation(value) {
  const text = String(value || "").trim();
  return SELF_RELOCATING_RE.test(text) || RELOCATING_IN_MONTH_RE.test(text);
}

// With no fixed values configured, any plain "<City, Prov>" is accepted.
export function isAllowedHeaderLocation(value, config = loadWorkspaceConfig()) {
  const text = String(value || "").trim();
  const fixed = headerLocations(config);
  if (fixed.includes(text) || isSelfRelocatingHeaderLocation(text)) return true;
  return fixed.length === 0 && CITY_REGION_RE.test(text);
}

function parseCityProvince(jobLocation) {
  const cleaned = String(jobLocation || "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/,\s*(?:canada|usa|united states)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const match = cleaned.match(/([\p{L}][\p{L}\s.'-]{1,40}),\s*([A-Za-zÀ-ÿ\s]+)$/u);
  if (!match) return null;
  const city = match[1].trim();
  const region = match[2].trim();
  const code = PROVINCE_CODES.get(region.toLowerCase().replace(/\s+/g, " ")) || (/^[A-Z]{2,3}$/.test(region) ? region : null);
  if (!code) return null;
  return `${city}, ${code}`;
}

function placeIndex(text, place) {
  const match = new RegExp(`(^|[^\\p{L}])${place.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "u").exec(text);
  return match ? match.index : -1;
}

// The configured area a job location falls in. When places of several areas match
// ("North Vancouver" also contains "Vancouver"), the longest place name wins.
function matchArea(text, config) {
  let best = null;
  for (const area of config.headerLocation.areas) {
    for (const place of area.places) {
      if (placeIndex(text, place) === -1) continue;
      if (!best || place.length > best.place.length) best = { area, place };
    }
  }
  return best?.area || null;
}

// Header location for a job location: the configured value for a job in one of the
// configured areas, the default for a remote or unspecified job, and
// "<City, Prov> (Self-relocating)" (or "Relocating to <City, Prov> in <Month>") for
// anywhere else. A named city wins over the word "remote" (hybrid and
// remote-with-office postings name both).
export function expectedHeaderLocation(jobLocation, config = loadWorkspaceConfig()) {
  const text = String(jobLocation || "").toLowerCase().replace(/\s+/g, " ").trim();
  const area = matchArea(text, config);
  if (area) return area.value;
  if (!text || /\b(remote|unspecified|not specified|not stated|not disclosed|anywhere|nationwide|canada-wide|work from home)\b/.test(text)) return config.headerLocation.default;
  const cityProv = parseCityProvince(jobLocation);
  return cityProv ? `${cityProv} (Self-relocating)` : "<City, Prov> (Self-relocating)";
}

export function matchesExpectedHeaderLocation(jobLocation, headerLocation, config = loadWorkspaceConfig()) {
  const value = String(headerLocation || "").trim();
  if (!isAllowedHeaderLocation(value, config)) return false;
  const expected = expectedHeaderLocation(jobLocation, config);
  // No default configured: a remote or unspecified job accepts any allowed value.
  if (!expected) return true;
  if (headerLocations(config).includes(expected)) return value === expected;
  if (!isSelfRelocatingHeaderLocation(value)) return false;
  const cityProv = parseCityProvince(jobLocation);
  if (!cityProv) return true;
  const headerCity = (value.match(SELF_RELOCATING_RE)?.[1] || value.match(RELOCATING_IN_MONTH_RE)?.[1] || "").replace(/\s+/g, " ").toLowerCase();
  return headerCity === cityProv.replace(/\s+/g, " ").toLowerCase();
}

// Self-praise and stock phrases that never belong in the Profile or Q1–Q4. The rule
// names "proven track record, passionate, results-driven" as examples; the rest are
// the same kind of unsupported self-assessment.
export const SELF_PRAISE_PATTERNS = Object.freeze([
  { label: "proven track record", regex: /\b(?:proven\s+)?track record\b/i },
  { label: "results-driven", regex: /\bresults?[- ](?:driven|oriented|focused)\b/i },
  { label: "passionate", regex: /\bpassion(?:ate)?\b/i },
  { label: "highly motivated", regex: /\b(?:highly|self)[- ]motivated\b/i },
  { label: "detail-oriented", regex: /\bdetail[- ]oriented\b/i },
  { label: "hard-working", regex: /\bhard[- ]?working\b/i },
  { label: "team player", regex: /\bteam player\b/i },
  { label: "self-starter", regex: /\bself[- ]starter\b/i },
  { label: "fast learner", regex: /\b(?:fast|quick)\s+learner\b/i },
  { label: "strong work ethic", regex: /\bstrong work ethic\b/i },
  { label: "excellent communication skills", regex: /\b(?:excellent|exceptional|outstanding)\s+(?:communication|interpersonal)\s+skills\b/i },
  { label: "think outside the box", regex: /\boutside the box\b/i },
  { label: "go-getter", regex: /\bgo[- ]getter\b/i },
]);

function plain(text) {
  return String(text || "").toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ");
}

// True when `term` appears in `text`, ignoring case, spacing and punctuation between
// its words ("Share Point" matches "SharePoint"; "e-mail" matches "email"). Short terms
// such as "AI" must stand as whole words.
export function containsTerm(text, term) {
  const haystack = plain(text);
  const tokens = plain(term).match(/[\p{L}\p{N}+#]+/gu) || [];
  if (tokens.length === 0) return false;
  const escaped = tokens.map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const bounded = new RegExp(`(?<![\\p{L}\\p{N}])${escaped.join("[^\\p{L}\\p{N}]*")}(?![\\p{L}\\p{N}])`, "u");
  if (bounded.test(haystack)) return true;
  const squeezed = tokens.join("");
  return squeezed.length >= 6 && haystack.replace(/[^\p{L}\p{N}+#]/gu, "").includes(squeezed);
}

export function quotedTerms(text) {
  return [...String(text || "").matchAll(/["“]([^"”]+)["”]/g)].map((match) => match[1].trim()).filter(Boolean);
}
