import test from "node:test";
import assert from "node:assert/strict";
import {
  getBuiltInSites,
  getBuiltInSite,
  resolveSiteScopes
} from "./site-registry.mjs";

test("exposes fifteen built-in sites with stable IDs", () => {
  const sites = getBuiltInSites();
  assert.equal(sites.length, 15);
  assert.deepEqual(sites.map((site) => site.id), [
    "wikipedia-ru", "wiktionary-ru", "gramota-ru", "big-encyclopedia",
    "khan-academy", "resh-school", "internet-urok", "stepik", "phet",
    "openstax", "britannica", "nasa", "mdn", "python-docs", "github-docs"
  ]);
});

test("reader host allowlists contain exact HTTPS hosts and no wildcard subdomains", () => {
  for (const site of getBuiltInSites()) {
    assert.ok(Array.isArray(site.readerHosts) && site.readerHosts.length > 0);
    for (const host of site.readerHosts) {
      assert.match(host, /^[a-z0-9.-]+$/);
      assert.ok(host === site.domain || host === "www." + site.domain);
    }
  }
});

test("every registry entry uses an HTTPS home URL on its declared domain", () => {
  for (const site of getBuiltInSites()) {
    const url = new URL(site.homeUrl);
    assert.equal(url.protocol, "https:");
    assert.ok(url.hostname === site.domain || url.hostname.endsWith("." + site.domain));
  }
});

test("returns a defensive copy for registry lookups", () => {
  const site = getBuiltInSite("wikipedia-ru");
  site.domain = "attacker.example";
  site.readerHosts.push("attacker.example");
  assert.equal(getBuiltInSite("wikipedia-ru").domain, "ru.wikipedia.org");
  assert.deepEqual(getBuiltInSite("wikipedia-ru").readerHosts, ["ru.wikipedia.org"]);
  assert.equal(getBuiltInSite("missing"), null);
});

test("empty or omitted site IDs mean global search", () => {
  assert.deepEqual(resolveSiteScopes([]), []);
  assert.deepEqual(resolveSiteScopes(undefined), []);
});

test("resolves only known site IDs to server-owned domains", () => {
  assert.deepEqual(resolveSiteScopes(["wikipedia-ru", "mdn"]), [
    { id: "wikipedia-ru", domain: "ru.wikipedia.org", category: "reference" },
    { id: "mdn", domain: "developer.mozilla.org", category: "technology" }
  ]);
});

test("deduplicates repeated site IDs without changing order", () => {
  assert.deepEqual(resolveSiteScopes(["mdn", "mdn", "phet"]), [
    { id: "mdn", domain: "developer.mozilla.org", category: "technology" },
    { id: "phet", domain: "phet.colorado.edu", category: "learning" }
  ]);
});

test("rejects arbitrary domains and unknown IDs", () => {
  assert.throws(() => resolveSiteScopes(["attacker.example"]), /Unknown built-in site ID/);
  assert.throws(() => resolveSiteScopes(["https://example.com"]), /Unknown built-in site ID/);
});

test("rejects malformed selection payloads and oversized lists", () => {
  assert.throws(() => resolveSiteScopes("wikipedia-ru"), /Invalid built-in site selection/);
  assert.throws(() => resolveSiteScopes(Array(16).fill("mdn")), /Invalid built-in site selection/);
  assert.throws(() => resolveSiteScopes([null]), /Unknown built-in site ID/);
});
