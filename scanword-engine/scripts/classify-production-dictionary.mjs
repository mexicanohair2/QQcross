import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyDictionaryBatch } from '../src/dictionary-audit.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../');
const inputPath = resolve(root, 'data/scanword-dictionary.json');
const outputPath = resolve(root, 'artifacts/scanword-dictionary-classification.json');
const sourceText = readFileSync(inputPath, 'utf8');
const sourceHash = createHash('sha256').update(sourceText).digest('hex');
const dictionary = JSON.parse(sourceText);
const report = classifyDictionaryBatch(dictionary, {
  batchId: 'production-dictionary-' + sourceHash.slice(0, 12),
  sourceHash
});

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({
  batchId: report.batchId,
  inputRecords: report.inputRecords,
  uniqueNormalizedAnswers: report.uniqueNormalizedAnswers,
  counts: report.counts,
  reportPath: 'artifacts/scanword-dictionary-classification.json',
  verificationPolicy: 'Only source/licence evidence plus recorded human semantic review can produce verified.'
}, null, 2));
