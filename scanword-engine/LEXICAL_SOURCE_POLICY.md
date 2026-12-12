# QQCross lexical source policy

## Purpose

This policy defines what evidence is sufficient to move a curated Russian lexeme from editorial review into the generation-eligible lexicon. Frequency data and corpus occurrence are useful signals, but neither proves spelling normativity or a word's meaning.

## Source hierarchy and evidence scope

1. **Normative spelling reference — Академос (Institute of the Russian Language, V. V. Vinogradov RAS).**
   - Canonical resource: https://orfo.ruslang.ru/
   - Word search: https://orfo.ruslang.ru/search/word
   - The resource describes itself as the official academic orthographic resource and successor to the academic Russian spelling dictionary.
   - Suitable evidence: standard spelling and lemma/headword status.
   - Not sufficient alone: a complete explanatory definition or scanword clue validation.

2. **Official normative dictionary catalogue — Institute of the Russian Language, V. V. Vinogradov RAS.**
   - Catalogue: https://ruslang.ru/normativnyje_slovari
   - Use the specific dictionary that matches the claim being checked (spelling, synonyms, antonyms, etc.).
   - The catalogue identifies dictionaries published under the applicable Russian Government directives. Record the exact dictionary title and article/page reference.

3. **Explanatory dictionaries hosted or catalogued by Gramota.ru.**
   - Dictionary library: https://gramota.ru/biblioteka
   - The library lists explanatory and specialist dictionaries, including the Big Explanatory Dictionary edited by S. A. Kuznetsov and subject-specific dictionaries.
   - Suitable evidence: lexical meaning, part of speech, usage labels and sense distinctions, when the exact article is available.
   - Record the dictionary title and the exact headword/sense; a general portal homepage is not an article citation.

4. **Academic explanatory dictionaries and publications of the Institute of the Russian Language.**
   - Institute resources: https://ruslang.ru/online
   - Use the exact dictionary/article where available. Record edition, volume/page or stable online article URL.

5. **National Corpus of the Russian Language (НКРЯ).**
   - Portal: https://ruscorpora.ru/
   - Suitable evidence: attested usage, context, register and frequency-like observations.
   - Not a substitute for a normative spelling dictionary or explanatory dictionary. Corpus presence does not automatically make a rare, dialectal, obsolete or proper-name form suitable for a general scanword.

## Minimum evidence required for generation eligibility

A candidate must have traceable, individually checked evidence for both:
- spelling: the exact lemma is attested in an appropriate normative spelling reference;
- meaning: an explanatory dictionary article supports the intended sense and part of speech.

For each evidence item, retain:
- exact source title;
- HTTPS URL to the resource or article;
- exact article/headword/sense reference (and edition/page if applicable);
- a human verification flag set only after opening and checking that exact entry;
- reviewer identity (`verifiedBy`) and an exact ISO-8601 verification timestamp (`verifiedAt`);
- the evidence scope (spelling or meaning).

If one source genuinely supports both scopes, it may be recorded once with both scopes. Otherwise, record separate evidence items. Do not copy a homepage URL and mark it as an article citation.

A source citation is not enough by itself to admit a record. The lexicon entry must also contain the reviewed meaning text and a valid difficulty level from 1 through 5. Missing meaning or difficulty keeps the record pending until editorial data is completed.

## Editorial checks remain separate

A separate content-safety review must explicitly approve an entry before it can enter the generator. The supported states are `pending`, `approved` and `rejected`; pending stays out of generation, rejected is an error, and unknown states are invalid. This decision is not inferred from dictionary citations or frequency evidence.

Dictionary evidence does not establish that:
- the clue is clear, concise and unambiguous;
- the candidate is appropriate for the intended audience;
- the word is suitable for the scanword's difficulty;
- the clue does not reveal the answer;
- the word is not a duplicate.

These remain independent editorial and automated checks.

## Rejected evidence patterns

Do not treat any of the following as sufficient lexical-source verification:
- a frequency-list match;
- a corpus hit without a dictionary article;
- a search-engine snippet;
- a source name with no exact URL and article reference;
- a URL that was never opened and checked;
- a boolean verified flag without recorded evidence scope;
- an automatically generated or guessed definition.

## Current implementation boundary

The current curated batches contain frequency-corpus evidence, not individual dictionary citations. Therefore they remain pending source verification. No record is promoted solely because it appears in the DetCorpus top-50,000 list.
