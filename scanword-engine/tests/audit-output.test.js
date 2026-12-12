import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const engineRoot = path.resolve(here, "..");
const auditScript = path.join(engineRoot, "scripts", "audit-production-dictionary.mjs");

test("production dictionary audit exposes aggregate data only", () => {
  const run = spawnSync(process.execPath, [auditScript], {
    cwd: engineRoot,
    encoding: "utf8",
    timeout: 30_000,
  });

  assert.equal(run.error, undefined, run.error?.message);
  assert.equal(run.status, 0, run.stderr || "dictionary audit failed");

  const report = JSON.parse(run.stdout);
  assert.equal(typeof report, "object");
  assert.notEqual(report, null);
  assert.equal(Array.isArray(report), false);

  const allowedTopLevelKeys = new Set([
    "source", "rawRecords", "playableUniqueEntries", "validVariants", "rejectedRecords",
    "rejectionCodes", "duplicateAnswerGroups", "duplicateAnswerRecords", "duplicateQuestionGroupsAcrossAnswers",
    "safeSharedImagePromptGroups", "suspiciousDuplicateQuestionGroups", "rawAnswerLengths",
    "entriesWithImages", "entriesMarkedLogic", "shortCluesUnder15Characters",
    "longCluesOver110Characters", "oneLetterAnswers", "answersOver11Letters",
    "emptyAnswers", "emptyClues", "invalidAnswerCharacters", "warningCounts",
  ]);
  const allowedWarningKeys = new Set([
    "duplicateAnswers", "duplicateQuestions", "shortQuestionReview",
  ]);

  assert.deepEqual(Object.keys(report).sort(), [...allowedTopLevelKeys].sort());
  assert.deepEqual(Object.keys(report.warningCounts).sort(), [...allowedWarningKeys].sort());

  const inspect = (value, location) => {
    if (typeof value === "number") {
      assert.equal(Number.isFinite(value), true, location);
      return;
    }

    if (typeof value === "string") {
      assert.equal(location, "report.source", "only the fixed source label may be textual");
      assert.equal(/[А-Яа-яЁё]/u.test(value), false, "source label must not contain candidate text");
      return;
    }

    assert.equal(typeof value, "object", `unexpected value type at ${location}`);
    assert.notEqual(value, null, `null is not an aggregate at ${location}`);
    assert.equal(Array.isArray(value), false, `arrays can expose individual records at ${location}`);

    for (const [key, nested] of Object.entries(value)) {
      assert.equal(/[А-Яа-яЁё]/u.test(key), false, `candidate-like object key at ${location}`);
      inspect(nested, `${location}.${key}`);
    }
  };

  inspect(report, "report");
});
