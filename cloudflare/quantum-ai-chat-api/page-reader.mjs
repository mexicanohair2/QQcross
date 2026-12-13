import { getBuiltInSites } from "./site-registry.mjs";

const MAX_PAGE_CHARS = 12000;
const MAX_URL_CHARS = 2048;
const MAX_QUERY_CHARS = 240;

function cleanPageText(value) {
  if (typeof value !== "string") return "";
  return value
    .replace(/<\s*(script|style|noscript)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_PAGE_CHARS);
}

function allowedHost(hostname) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return getBuiltInSites().some(({ domain }) => host === domain || host.endsWith("." + domain));
}

/**
 * Page extraction is intentionally limited to HTTPS hosts in the server-owned
 * built-in registry. This avoids turning the Worker into an arbitrary URL
 * fetcher and reduces SSRF/open-redirect exposure.
 */
export function validatePageReadRequest(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Invalid page-read request.");
  }
  if (Object.keys(input).some((key) => !["url", "query"].includes(key))) {
    throw new TypeError("Unexpected page-read field.");
  }
  if (typeof input.url !== "string" || input.url.length > MAX_URL_CHARS) {
    throw new TypeError("Invalid page URL.");
  }
  let url;
  try { url = new URL(input.url); } catch { throw new TypeError("Invalid page URL."); }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password ||
      (url.port && url.port !== "443") || !allowedHost(url.hostname)) {
    throw new TypeError("This source is not available for in-app reading.");
  }
  if (url.hash) url.hash = "";
  const query = input.query === undefined ? "" : input.query;
  if (typeof query !== "string" || query.length > MAX_QUERY_CHARS) {
    throw new TypeError("Invalid page-read query.");
  }
  return { url: url.href, query: query.trim() };
}

export function normalizePageExtraction(raw, requestedUrl) {
  const requested = new URL(requestedUrl);
  const item = Array.isArray(raw?.results) ? raw.results[0] : null;
  if (!item || typeof item !== "object" || typeof item.raw_content !== "string") {
    return { url: requested.href, domain: requested.hostname, content: "", available: false };
  }
  let returned;
  try { returned = new URL(item.url); } catch {
    return { url: requested.href, domain: requested.hostname, content: "", available: false };
  }
  if (returned.protocol !== "https:" || returned.hostname.toLowerCase() !== requested.hostname.toLowerCase() ||
      returned.username || returned.password) {
    return { url: requested.href, domain: requested.hostname, content: "", available: false };
  }
  const content = cleanPageText(item.raw_content);
  return {
    url: returned.href,
    domain: returned.hostname.toLowerCase(),
    content,
    available: content.length > 0,
    truncated: item.raw_content.length > MAX_PAGE_CHARS,
    trustLevel: "untrusted_external_data"
  };
}
