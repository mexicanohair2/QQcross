import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { canonicalAnswerKey } from '../src/dictionary.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../');
const sourcePath = resolve(root, 'data/scanword-dictionary.json');
const auditPath = resolve(root, 'scanword-engine/scripts/audit-production-dictionary.mjs');

test('canonical lexical identity folds Е/Ё and keeps empty input empty', () => {
  assert.equal(canonicalAnswerKey('ЁЛКА'), 'ЕЛКА');
  assert.equal(canonicalAnswerKey('ЕЛКА'), 'ЕЛКА');
  assert.equal(canonicalAnswerKey(''), '');
});

test('production audit counts lexical duplicates using Е/Ё identity and excludes empty answers', () => {
  const source = JSON.parse(readFileSync(sourcePath, 'utf8'));
  const normalized = source
    .map(item => canonicalAnswerKey(item?.answer))
    .filter(Boolean);
  const counts = new Map();

  for (const answer of normalized) {
    counts.set(answer, (counts.get(answer) ?? 0) + 1);
  }

  const expectedDuplicateGroups = [...counts.values()].filter(count => count > 1).length;
  const expectedDuplicateRecords = normalized.length - counts.size;
  const output = execFileSync(process.execPath, [auditPath], {
    cwd: root,
    encoding: 'utf8'
  });
  const report = JSON.parse(output);

  assert.equal(report.rawRecords, source.length);
  assert.equal(report.duplicateAnswerGroups, expectedDuplicateGroups);
  assert.equal(report.duplicateAnswerRecords, expectedDuplicateRecords);
});
