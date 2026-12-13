import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyDictionaryBatch } from '../src/dictionary-audit.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../');
const inputPath = resolve(root, 'data/scanword-dictionary.json');
const outputPath = resolve(root, 'artifacts/scanword-dictionary-classification.json');
const dictionary = JSON.parse(readFileSync(inputPath, 'utf8'));
const report = classifyDictionaryBatch(dictionary, {
  batchId: 'production-dictionary-' + readFileSync(inputPath, 'utf8').length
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
