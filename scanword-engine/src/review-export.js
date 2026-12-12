const COLUMNS = [
  'record_id', 'batch_number', 'record_number', 'answer', 'length',
  'clue', 'clue_score', 'meaning', 'category', 'difficulty',
  'frequency_status', 'frequency_lemma', 'absolute_frequency', 'ipm',
  'source_status', 'source_names', 'source_urls', 'source_references',
  'source_scopes', 'verified_by', 'verified_at', 'editorial_approved', 'review_warnings'
];

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const isList = Array.isArray(value);
  const sanitize = item => {
    const text = String(item);
    // Prevent spreadsheet formula execution when a reviewer opens the CSV.
    return /^[\\s]*[=+@-]/u.test(text) ? "'" + text : text;
  };
  const text = isList ? value.map(sanitize).join('; ') : sanitize(value);
  return isList || /[",\\r\\n]/u.test(text)
    ? '"' + text.replaceAll('"', '""') + '"'
    : text;
}

/** Export pending lexicon records for human source and semantic review. */
export function toReviewCsv(records) {
  const rows = [COLUMNS.join(',')];
  for (const record of Array.isArray(records) ? records : []) {
    const idMatch = String(record?.id ?? '').match(/^curated-(\d+)-(\d+)-/u);
    const evidence = record?.frequencyEvidence ?? {};
    const sources = Array.isArray(record?.sources)
      ? record.sources
      : (record?.source ? [record.source] : []);
    const sourceField = key => sources.map(source => source?.[key] ?? '').filter(Boolean);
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
      sourceField('name'),
      sourceField('url'),
      sourceField('reference'),
      [...new Set(sources.flatMap(source => Array.isArray(source?.supports) ? source.supports : []))],
      sourceField('verifiedBy'),
      sourceField('verifiedAt'),
      record?.editorialApproved === true ? 'yes' : 'no',
      record?.reviewWarnings
    ];
    rows.push(values.map(csvCell).join(','));
  }
  return rows.join('\n') + '\n';
}
