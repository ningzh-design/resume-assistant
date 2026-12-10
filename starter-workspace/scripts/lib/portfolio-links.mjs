// UTM tags on portfolio links, so each application's PDF shows up separately in the
// site analytics (GA4 / Umami). Clicks from a PDF carry no referrer and would
// otherwise count as Direct traffic. Only links to the portfolio domain and to the
// candidate's own project sites change; the visible link text stays as written.
//
//   utm_source   resume | cover-letter
//   utm_medium   pdf
//   utm_campaign the application folder name, e.g. 2026-01-15-example-co-product-designer
//   utm_content  which link was clicked: "portfolio" for the site root, else the page slug;
//                on a project site, the project name ("example-app-site"), plus the page slug
//
// The portfolio hosts and the live project sites (host → project name) come from
// workspace.config.json → portfolio.hosts and portfolio.projectHosts. Every function
// takes the settings as `options.config`; without it the workspace file is used.

import { loadWorkspaceConfig } from "./workspace-config.mjs";

function portfolioSettings(config) {
  return (config || loadWorkspaceConfig()).portfolio;
}

export function isTrackedHost(hostname, config) {
  const host = hostname.toLowerCase();
  const { hosts, projectHosts } = portfolioSettings(config);
  return hosts.includes(host) || Object.hasOwn(projectHosts, host);
}
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content"];
const HREF = /(\bhref\s*=\s*)(["'])(https?:\/\/[^"']+)\2/gi;

export function linkContent(url, config) {
  const slug = url.pathname.replace(/^\/+|\/+$/g, "").replace(/\//g, "-");
  const { projectHosts } = portfolioSettings(config);
  const host = url.hostname.toLowerCase();
  const project = Object.hasOwn(projectHosts, host) ? projectHosts[host] : null;
  if (project) return slug ? `${project}-${slug}` : project;
  return slug || "portfolio";
}

export function tagUrl(href, { campaign, source = "resume", medium = "pdf", config }) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (!isTrackedHost(url.hostname, config)) return href;
  for (const key of UTM_KEYS) url.searchParams.delete(key);
  url.searchParams.set("utm_source", source);
  url.searchParams.set("utm_medium", medium);
  url.searchParams.set("utm_campaign", campaign);
  url.searchParams.set("utm_content", linkContent(url, config));
  return url.toString();
}

export function tagPortfolioLinks(html, options) {
  if (!options?.campaign) throw new Error("A campaign (the application folder name) is required.");
  let count = 0;
  const next = html.replace(HREF, (whole, prefix, quote, href) => {
    const decoded = href.replace(/&amp;/g, "&");
    const tagged = tagUrl(decoded, options);
    if (tagged === decoded) return whole;
    count += 1;
    return `${prefix}${quote}${tagged.replace(/&/g, "&amp;")}${quote}`;
  });
  return { html: next, count };
}

export function portfolioLinks(html, config) {
  const links = [];
  for (const match of html.matchAll(HREF)) {
    const href = match[3].replace(/&amp;/g, "&");
    try {
      const url = new URL(href);
      if (isTrackedHost(url.hostname, config)) links.push(url);
    } catch {
      // not a URL
    }
  }
  return links;
}

// The application folder name is the campaign: unique, dated and readable in reports.
export function campaignForFolder(folderPath) {
  return String(folderPath).split(/[\\/]/).filter(Boolean).pop() || "";
}
