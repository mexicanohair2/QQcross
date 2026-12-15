# A01 R3 — editorial triage and clue refinement

Date: 2026-12-13  
Source: Library file \`QQCross_dictionary_A01_editorial_review_R3.csv\` (53 records).  
Scope: editorial triage only. This document does **not** certify spelling, dictionary status, semantics, source rights, or production eligibility.

## Reproducible inventory

- Rows: **53**.
- Unique normalized answers (uppercase, Ё→Е): **53 / 53**.
- Duplicate normalized answers inside this batch: **0**.
- \`needs_review\`: **53**.
- External dictionary checks not completed: **53**.
- Semantic status not verified: **53**.
- Mechanical lint: **52** clean; **1** flagged.
- Proposed clues missing: **0**.

### Answer-length distribution

| Letters | Records |
|---:|---:|
| 3 | 5 |
| 4 | 18 |
| 5 | 12 |
| 6 | 14 |
| 7 | 4 |

## Priority findings

1. **Do not promote any of the 53 records.** Every row remains \`needs_review\`; external and semantic checks are still open.
2. **Resolve the single lint flag first:** \`чай\` has \`answer_root_in_derived_form\`. The current clue contains the answer root in an inflected adjective (\`чайного\`), which can reveal the answer. Rewrite and rerun lint before further review.
3. **Review polysemy explicitly:** \`дело\`, \`день\`, \`лицо\`, \`мир\`, \`земля\`, \`машина\`, \`история\`, \`голос\`, \`путь\`, \`язык\`, \`бумага\`, \`чай\`. Each clue must identify one intended sense without implying that it is the only meaning.
4. **Remove circular or subjective clues:** \`человек\` (near-circular wording), \`город\` (size/occupation criterion), \`собака\` (subjective loyalty/smell description), \`время\` (abstract construction).
5. **Keep category-specific terminology under review:** \`сила\` is tagged physics and needs a concise school-level definition; \`страна\` needs a definition that does not overstate sovereignty as a universal condition.

## Editorial revision proposals

These are proposed wording improvements, not externally verified definitions. They should replace the draft only after an editor confirms the intended sense.

| Answer | Proposed clue | Reason |
|---|---|---|
| время | Величина, которую измеряют часами и минутами. | Убирает тяжёлую конструкцию «то, что»; формулировка остаётся игровой. |
| дело | Занятие или работа, которой занимается человек. | Оставляет близкое бытовое значение; не смешивает его с «поступком». |
| друг | Человек, с которым поддерживают близкие и доверительные отношения. | Исправляет грамматику; не объявляет симпатию обязательным признаком. |
| вопрос | Высказывание, в котором запрашивают сведения или ответ. | Шире исходного «обращения к собеседнику» и не привязано к устному диалогу. |
| страна | Территория с населением, границами и собственной системой управления. | Не делает наличие полностью самостоятельного управления единственным критерием; всё ещё требует словарной сверки. |
| город | Населённый пункт, официально имеющий статус города. | Убирает спорный критерий размера и занятий жителей. |
| машина | Автомобиль с двигателем, предназначенный для перевозки людей или грузов. | Фиксирует автомобильное значение; не смешивает его с любым механизмом. |
| сила | В физике — мера механического взаимодействия тел. | Краткая школьная формулировка; сверить с принятой учебной терминологией. |
| голова | Часть тела, в которой находятся головной мозг и основные органы чувств. | Более информативно, чем одно перечисление мозга, глаз и ушей; не претендует на исчерпывающую анатомическую дефиницию. |
| телефон | Устройство для передачи информации на расстоянии. | Не ограничивает назначение передачей только голоса и сообщений. |
| магазин | Торговое предприятие или помещение, где продают товары. | Учитывает оба близких значения; в конкретной загадке выбрать одно. |
| чай | Горячий или охлаждённый напиток, который обычно заваривают. | Избегает производного «чайного», которое механический lint отметил как утечку корня ответа; точный смысл напитка требует сверки. |

## Recommended disposition

- Keep all 53 records in review state.
- Apply the \`чай\` clue rewrite and rerun the mechanical linter; do not waive the flag.
- For each polysemous answer, add an explicit \`intended_sense\` field to the editorial working file before lexical review.
- Verify each answer against a named authoritative Russian dictionary and record dictionary title, entry URL, checked sense, and review date.
- Only after lexical verification, run independent clue review for answer leakage, ambiguity, circularity, grammatical quality, and clue-to-answer uniqueness.
- Keep production JSON unchanged until license, lexical, editorial, and schema gates all pass.

## Limits

This pass measured the file and prepared editorial proposals. It did not consult external dictionaries, did not change the Library CSV, did not change candidate statuses, and did not modify the production dictionary.

## Next technical stage

Build a review worksheet with explicit \`intended_sense\`, dictionary citation, reviewer, and separate lexical/editorial decisions; then process the 53 rows in small batches without conflating mechanical cleanliness with semantic approval.
