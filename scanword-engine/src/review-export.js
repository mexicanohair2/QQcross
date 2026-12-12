const COLUMNS = [
  'record_id', 'batch_number', 'record_number', 'answer', 'length',
  'clue', 'clue_score', 'meaning', 'category', 'difficulty',
  'frequency_status', 'frequency_lemma', 'absolute_frequency', 'ipm',
  'source_status', 'editorial_approved', 'review_warnings'
];

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const isList = Array.isArray(value);
  const text = isList ? value.join('; ') : String(value);
  return isList || /[",\r\n]/u.test(text)
    ? '"' + text.replaceAll('"', '""') + '"'
    : text;
}

/** Export pending lexicon records for human source and semantic review. */
export function toReviewCsv(records) {
  const rows = [COLUMNS.join(',')];
  for (const record of Array.isArray(records) ? records : []) {
    const idMatch = String(record?.id ?? '').match(/^curated-(\d+)-(\d+)-/u);
    const evidence = record?.frequencyEvidence ?? {};
    const values = [
      record?.id,
      idMatch?.[1] ?? '',
      idMatch?.[2] ?? '',
      record?.answer,
      record?.length,
      record?.clue,
      record?.clueScore,
      record?.meaning,
      record?.category,
      record?.difficulty,
      evidence.status,
      evidence.lemma,
      evidence.absolute_frequency,
      evidence.ipm,
      record?.sourceVerified === true ? 'verified' : 'pending',
      record?.editorialApproved === true ? 'yes' : 'no',
      record?.reviewWarnings
    ];
    rows.push(values.map(csvCell).join(','));
  }
  return rows.join('\n') + '\n';
}
