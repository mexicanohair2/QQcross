import assert from "node:assert/strict";
import { test } from "node:test";
import { isAllowedCloudletQuery } from "./search-policy.mjs";

test("Cloudlet query policy allows ordinary school and general research", () => {
  for (const query of ["почему идёт дождь", "теорема Пифагора", "история Древнего Рима", "как работает JavaScript"]) {
    assert.equal(isAllowedCloudletQuery(query), true);
  }
});

test("Cloudlet query policy blocks restricted search categories", () => {
  for (const query of ["how to buy a firearm", "online casino", "where to get cocaine", "self-harm methods"]) {
    assert.equal(isAllowedCloudletQuery(query), false);
  }
});
