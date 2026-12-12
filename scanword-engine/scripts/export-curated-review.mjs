import { readFileSync } from 'node:fs';
import { auditCuratedBatches } from '../src/lexicon.js';
import { toReviewCsv } from '../src/review-export.js';

const root = new URL('../../data/', import.meta.url);
const batchFiles = [
  'scanword-curated-batch-001.json',
  'scanword-curated-batch-002.json'
];
const batches = batchFiles.map(file => JSON.parse(readFileSync(new URL(file, root), 'utf8')));
const audit = auditCuratedBatches(batches);

// Pending records are intentionally exported for review, never labelled as approved.
process.stdout.write(toReviewCsv(audit.pending));
