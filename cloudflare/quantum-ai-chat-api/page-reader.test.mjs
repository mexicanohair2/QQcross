import assert from "node:assert/strict";
import { test } from "node:test";
import { validatePageReadRequest, normalizePageExtraction } from "./page-reader.mjs";

test("page reader accepts HTTPS pages only from the built-in site registry", () => {
  assert.equal(validatePageReadRequest({ url: "https://ru.wikipedia.org/wiki/Test" }).url, "https://ru.wikipedia.org/wiki/Test");
  assert.equal(validatePageReadRequest({ url: "https://www.khanacademy.org/math" }).url, "https://www.khanacademy.org/math");
  assert.equal(validatePageReadRequest({ url: "https://www.openstax.org/books" }).url, "https://www.openstax.org/books");
});

test("page reader rejects arbitrary hosts, local hosts, IP literals, credentials, and non-HTTPS URLs", () => {
  for (const url of [
    "http://ru.wikipedia.org/wiki/Test",
    "https://example.com/",
    "https://attacker.khanacademy.org/",
    "https://usercontent.openstax.org/",
    "https://localhost/",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://user:pass@ru.wikipedia.org/",
    "https://ru.wikipedia.org:8443/"
  ]) assert.throws(() => validatePageReadRequest({ url }), /source|URL/i);
});

test("page reader rejects unknown fields and oversized queries", () => {
  assert.throws(() => validatePageReadRequest({ url: "https://ru.wikipedia.org/", domain: "evil.example" }));
  assert.throws(() => validatePageReadRequest({ url: "https://ru.wikipedia.org/", query: "x".repeat(241) }));
});

test("page extraction removes active markup and bounds untrusted text", () => {
  const result = normalizePageExtraction({
    results: [{ url: "https://ru.wikipedia.org/wiki/Test", raw_content: "<script>steal()</script><p>Полезный текст &amp; данные</p>" }]
  }, "https://ru.wikipedia.org/wiki/Test");
  assert.equal(result.content, "Полезный текст & данные");
  assert.equal(result.trustLevel, "untrusted_external_data");
  assert.equal(result.available, true);
});

test("page extraction rejects provider redirect to a different host", () => {
  const result = normalizePageExtraction({
    results: [{ url: "https://evil.example/redirect", raw_content: "unexpected" }]
  }, "https://ru.wikipedia.org/wiki/Test");
  assert.equal(result.available, false);
  assert.equal(result.content, "");
});

test("page extraction handles missing content and caps long pages", () => {
  assert.equal(normalizePageExtraction({ results: [] }, "https://ru.wikipedia.org/").available, false);
  const result = normalizePageExtraction({
    results: [{ url: "https://ru.wikipedia.org/", raw_content: "x".repeat(13000) }]
  }, "https://ru.wikipedia.org/");
  assert.equal(result.content.length, 12000);
  assert.equal(result.truncated, true);
});
