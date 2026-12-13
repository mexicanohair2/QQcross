const MAX_TEXT = 1000;
const MAX_TITLE = 180;
const MAX_SNIPPET = 500;
const MAX_CURSOR = 500;
const MAX_RESULTS = 20;

function cleanText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value
    .replace(/<\s*(script|style)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function safeHttpUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (!url.hostname || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function normalizeDate(value) {
  if (typeof value !== "string" || value.length > 40) return undefined;
  const clean = value.trim();
  if (!clean || !Number.isFinite(Date.parse(clean))) return undefined;
  return clean;
}

function normalizeProviderId(value) {
  if (typeof value !== "string") return "unknown";
  const clean = value.trim().toLowerCase();
  return /^[a-z0-9_-]{1,32}$/.test(clean) ? clean : "unknown";
}

/**
 * Convert an untrusted search-provider response into the small, stable
 * contract consumed by the Cloudlet UI. Invalid results are dropped.
 * This function performs no network access and makes no verification claim.
 */
export function normalizeSearchResponse(raw, options = {}) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const requestedLimit = Number.isInteger(options.maxResults) ? options.maxResults : 10;
  const maxResults = Math.max(1, Math.min(MAX_RESULTS, requestedLimit));
  const query = cleanText(options.query ?? source.query ?? "", MAX_TEXT);
  const providerId = normalizeProviderId(options.providerId ?? source.providerId);
  const inputResults = Array.isArray(source.results) ? source.results : [];
  const results = [];
  const seen = new Set();

  for (const item of inputResults) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const title = cleanText(item.title, MAX_TITLE);
    const parsedUrl = safeHttpUrl(item.url);
    if (!title || !parsedUrl) continue;

    const canonicalUrl = parsedUrl.href;
    if (seen.has(canonicalUrl)) continue;
    seen.add(canonicalUrl);

    const domain = parsedUrl.hostname.toLowerCase().replace(/^www\./, "");
    const snippet = cleanText(item.snippet ?? item.description ?? item.content, MAX_SNIPPET);
    const result = {
      title,
      url: canonicalUrl,
      domain,
      snippet
    };

    const publishedAt = normalizeDate(item.publishedAt ?? item.publishedDate ?? item.published_date);
    if (publishedAt) result.publishedAt = publishedAt;

    const thumbnail = safeHttpUrl(item.thumbnailUrl ?? item.thumbnail_url);
    if (thumbnail) result.thumbnailUrl = thumbnail.href;

    const language = cleanText(item.language, 16);
    if (/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(language)) result.language = language;

    const resultType = cleanText(item.type, 32);
    if (resultType) result.type = resultType;

    results.push(result);
    if (results.length >= maxResults) break;
  }

  const cursor = typeof source.nextCursor === "string" && source.nextCursor.length <= MAX_CURSOR
    ? source.nextCursor
    : null;
  const warnings = Array.isArray(source.warnings)
    ? source.warnings.map((value) => cleanText(value, 180)).filter(Boolean).slice(0, 5)
    : [];

  return {
    query,
    providerId,
    results,
    nextCursor: cursor,
    warnings
  };
}
