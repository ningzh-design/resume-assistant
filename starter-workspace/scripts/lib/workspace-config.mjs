// Per-candidate settings for the scripts, read from workspace.config.json in the
// workspace root. Nothing about one person is written into the scripts themselves:
// edit the JSON file instead.
//
//   headerLocation.default        header location for a remote or unspecified job and
//                                 for the lane bases, e.g. "Vancouver, BC"
//   headerLocation.areas[]        { value, places[] }: a job whose location names one of
//                                 `places` gets the header location `value`. When places
//                                 of two areas match, the longest place name wins
//                                 ("North Vancouver" beats "Vancouver"). A job anywhere
//                                 else gets "<City, Prov> (Self-relocating)" or
//                                 "Relocating to <City, Prov> in <Month>".
//   restrictedExperience.locationPattern
//                                 regular expression (case-insensitive) tested against the
//                                 .entry-meta text of each experience entry. A match marks
//                                 the entry as restricted experience: it needs an evidence
//                                 card with "Restricted evidence: stronger/only … resume".
//                                 Empty string = the rule is off.
//   restrictedExperience.exemptLanes[]
//                                 lanes where restricted experience is the normal content
//                                 and is not checked.
//   portfolio.hosts[]             hostnames of the candidate's portfolio site
//   portfolio.projectHosts{}      hostname → project name, for live project sites linked
//                                 from resume entries
//   mail.accounts[]               macOS Mail account names or addresses for `mail-scan`;
//                                 empty = every account in Mail
//
// The file path can be replaced with the RESUME_WORKSPACE_CONFIG environment variable
// (tests use this), and every helper that depends on the settings also accepts a
// config object as a parameter.

import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

export const CONFIG_ENV = "RESUME_WORKSPACE_CONFIG";
export const DEFAULT_CONFIG_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "workspace.config.json");

const strings = (value) => (Array.isArray(value) ? value.filter((item) => typeof item === "string").map((item) => item.trim()).filter(Boolean) : []);

// Fills in every key, so callers never test for missing sections. Throws on values
// that cannot work (a bad regular expression, an area without a value).
export function normalizeWorkspaceConfig(raw = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const header = source.headerLocation || {};
  const areas = (Array.isArray(header.areas) ? header.areas : []).map((area, index) => {
    const value = typeof area?.value === "string" ? area.value.trim() : "";
    if (!value) throw new Error(`workspace config: headerLocation.areas[${index}] needs a "value".`);
    return Object.freeze({ value, places: Object.freeze(strings(area.places).map((place) => place.toLowerCase().replace(/\s+/g, " "))) });
  });
  const defaultLocation = typeof header.default === "string" ? header.default.trim() : "";
  const restricted = source.restrictedExperience || {};
  const locationPattern = typeof restricted.locationPattern === "string" ? restricted.locationPattern.trim() : "";
  if (locationPattern) {
    try {
      new RegExp(locationPattern, "i");
    } catch (error) {
      throw new Error(`workspace config: restrictedExperience.locationPattern is not a valid regular expression (${error.message}).`);
    }
  }
  const portfolio = source.portfolio || {};
  const projectHosts = {};
  if (portfolio.projectHosts && typeof portfolio.projectHosts === "object" && !Array.isArray(portfolio.projectHosts)) {
    for (const [host, name] of Object.entries(portfolio.projectHosts)) {
      if (typeof name === "string" && name.trim()) projectHosts[host.trim().toLowerCase()] = name.trim();
    }
  }
  return Object.freeze({
    headerLocation: Object.freeze({ default: defaultLocation, areas: Object.freeze(areas) }),
    restrictedExperience: Object.freeze({ locationPattern, exemptLanes: Object.freeze(strings(restricted.exemptLanes)) }),
    portfolio: Object.freeze({ hosts: Object.freeze(strings(portfolio.hosts).map((host) => host.toLowerCase())), projectHosts: Object.freeze(projectHosts) }),
    mail: Object.freeze({ accounts: Object.freeze(strings(source.mail?.accounts)) }),
  });
}

const cache = new Map();

export function workspaceConfigPath() {
  const override = process.env[CONFIG_ENV];
  return override ? path.resolve(override) : DEFAULT_CONFIG_PATH;
}

// The settings in force. A missing file gives the empty defaults (no fixed header
// locations, restricted-experience rule off, no tracked hosts, every mail account).
export function loadWorkspaceConfig(configPath = workspaceConfigPath()) {
  const resolved = path.resolve(configPath);
  if (cache.has(resolved)) return cache.get(resolved);
  let raw = {};
  try {
    raw = JSON.parse(readFileSync(resolved, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw new Error(`Cannot read ${resolved}: ${error.message}`);
  }
  const config = normalizeWorkspaceConfig(raw);
  cache.set(resolved, config);
  return config;
}

// Fixed header-location values: the default first, then each area's value.
export function headerLocationValues(config = loadWorkspaceConfig()) {
  const { default: fallback, areas } = config.headerLocation;
  return [...new Set([fallback, ...areas.map((area) => area.value)].filter(Boolean))];
}

export function restrictedLocationRegex(config = loadWorkspaceConfig()) {
  const { locationPattern } = config.restrictedExperience;
  return locationPattern ? new RegExp(locationPattern, "i") : null;
}
