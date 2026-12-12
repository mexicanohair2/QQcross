import { readFileSync } from 'node:fs';
import { auditProductionLexicon } from '../src/lexicon.js';

const dictionaryUrl = new URL('../../data/scanword-dictionary.json', import.meta.url);
const source = JSON.parse(readFileSync(dictionaryUrl, 'utf8'));
const audit = auditProductionLexicon(source);
const warningCounts = {};

for (const record of audit.pending) {
  for (const warning of record.reviewWarnings) {
    warningCounts[warning] = (warningCounts[warning] ?? 0) + 1;
  }
}

console.log(JSON.stringify({
  source: 'data/scanword-dictionary.json',
  policy: 'Legacy entries are never promoted without verified source and editorial approval.',
  ...audit.stats,
  pendingWarningCounts: warningCounts
}, null, 2));
