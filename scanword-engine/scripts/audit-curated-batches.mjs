import { readFileSync } from 'node:fs';
import { auditCuratedBatches } from '../src/lexicon.js';

const root = new URL('../../data/', import.meta.url);
const batchFiles = [
  'scanword-curated-batch-001.json',
  'scanword-curated-batch-002.json'
];
const batches = batchFiles.map(file => JSON.parse(readFileSync(new URL(file, root), 'utf8')));
const audit = auditCuratedBatches(batches);
const warningCounts = {};
for (const record of audit.pending) {
  for (const warning of record.reviewWarnings) {
    warningCounts[warning] = (warningCounts[warning] ?? 0) + 1;
  }
}
const rejectedByCode = {};
for (const record of audit.rejected) {
  for (const code of record.errors) {
    rejectedByCode[code] = (rejectedByCode[code] ?? 0) + 1;
  }
}
const contentSafetyPendingCount = audit.pending.filter(record =>
  record.reviewWarnings?.includes('CONTENT_SAFETY_REVIEW_REQUIRED')
).length;
const contentSafetyRejectedCount = audit.rejected.filter(record =>
  record.errors?.includes('CONTENT_SAFETY_REJECTED')
).length;

if (audit.batchIssues.length > 0) {
  process.exitCode = 1;
}
console.log(JSON.stringify({
  source: batchFiles,
  policy: 'Editorially reviewed candidates remain pending until lexical source verification; invalid records are rejected.',
  ...audit.stats,
  pendingWarningCounts: warningCounts,
  rejectedByCode,
  batchIssues: audit.batchIssues,
  rejectedCount: audit.rejected.length,
  contentSafetyPendingCount,
  contentSafetyRejectedCount
}, null, 2));
