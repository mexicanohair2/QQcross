import test from "node:test";
import assert from "node:assert/strict";
import { normalizeSearchResponse } from "./search-contract.mjs";

test("normalizes a valid result and derives its domain from the URL", () => {
  const result = normalizeSearchResponse({
    query: "  пример  ",
    results: [{
      title: "Заголовок",
      url: "https://www.example.org/page",
      description: "Краткое описание"
    }]
  }, { providerId: "brave" });

  assert.equal(result.query, "пример");
  assert.equal(result.providerId, "brave");
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].domain, "example.org");
  assert.equal(result.results[0].snippet, "Краткое описание");
  assert.equal("verified" in result.results[0], false);
});

test("rejects unsafe schemes and malformed URLs", () => {
  const result = normalizeSearchResponse({
    results: [
      { title: "Script", url: "javascript:alert(1)" },
      { title: "Data", url: "data:text/html,hello" },
      { title: "Insecure HTTP", url: "http://example.org" },
      { title: "Broken", url: "not a url" },
      { title: "Valid", url: "https://example.org" }
    ]
  });
  assert.deepEqual(result.results.map((item) => item.title), ["Valid"]);
});

test("rejects URLs containing embedded credentials", () => {
  const result = normalizeSearchResponse({
    results: [{ title: "Credential URL", url: "https://user:pass@example.org/path" }]
  });
  assert.equal(result.results.length, 0);
});

test("drops entries without a title or a valid URL", () => {
  const result = normalizeSearchResponse({
    results: [
      { title: "", url: "https://example.org" },
      { title: "No URL" },
      { title: "Valid", url: "https://example.org" }
    ]
  });
  assert.equal(result.results.length, 1);
});

test("strips markup and control characters from visible text", () => {
  const result = normalizeSearchResponse({
    results: [{
      title: "<b>Useful</b>\n page",
      url: "https://example.org",
      snippet: "<script>bad()</script> Safe&nbsp; snippet"
    }]
  });
  assert.equal(result.results[0].title, "Useful page");
  assert.equal(result.results[0].snippet, "Safe snippet");
});

test("deduplicates identical normalized URLs", () => {
  const result = normalizeSearchResponse({
    results: [
      { title: "First", url: "https://example.org/a" },
      { title: "Duplicate", url: "https://example.org/a" },
      { title: "Other", url: "https://example.org/b" }
    ]
  });
  assert.deepEqual(result.results.map((item) => item.title), ["First", "Other"]);
});

test("caps result count at the requested limit and hard maximum", () => {
  const results = Array.from({ length: 25 }, (_, index) => ({
    title: "Result " + index,
    url: "https://example.org/" + index
  }));
  assert.equal(normalizeSearchResponse({ results }, { maxResults: 3 }).results.length, 3);
  assert.equal(normalizeSearchResponse({ results }, { maxResults: 99 }).results.length, 20);
});

test("caps title and snippet lengths", () => {
  const result = normalizeSearchResponse({
    results: [{ title: "T".repeat(300), url: "https://example.org", snippet: "S".repeat(800) }]
  });
  assert.equal(result.results[0].title.length, 180);
  assert.equal(result.results[0].snippet.length, 500);
});

test("accepts only parseable publication dates", () => {
  const result = normalizeSearchResponse({
    results: [
      { title: "Valid date", url: "https://example.org/1", publishedDate: "2026-12-13" },
      { title: "Invalid date", url: "https://example.org/2", publishedDate: "recently-ish" }
    ]
  });
  assert.equal(result.results[0].publishedAt, "2026-12-13");
  assert.equal("publishedAt" in result.results[1], false);
});

test("accepts only safe thumbnail URLs", () => {
  const result = normalizeSearchResponse({
    results: [
      { title: "Good", url: "https://example.org/1", thumbnailUrl: "https://cdn.example.org/image.jpg" },
      { title: "Bad", url: "https://example.org/2", thumbnailUrl: "javascript:alert(1)" }
    ]
  });
  assert.equal(result.results[0].thumbnailUrl, "https://cdn.example.org/image.jpg");
  assert.equal("thumbnailUrl" in result.results[1], false);
});

test("limits cursor and warning payloads", () => {
  const result = normalizeSearchResponse({
    nextCursor: "c".repeat(501),
    warnings: ["<b>Provider warning</b>", " ", "w2", "w3", "w4", "w5", "w6"]
  });
  assert.equal(result.nextCursor, null);
  assert.deepEqual(result.warnings, ["Provider warning", "w2", "w3", "w4", "w5"]);
});

test("normalizes provider identifier and query length", () => {
  const result = normalizeSearchResponse({
    query: "q".repeat(1200),
    providerId: "../../unexpected"
  });
  assert.equal(result.query.length, 1000);
  assert.equal(result.providerId, "unknown");
});

test("handles malformed top-level provider payloads safely", () => {
  assert.deepEqual(normalizeSearchResponse(null), {
    query: "",
    providerId: "unknown",
    results: [],
    nextCursor: null,
    warnings: []
  });
  assert.equal(normalizeSearchResponse({ results: "not-an-array" }).results.length, 0);
});
