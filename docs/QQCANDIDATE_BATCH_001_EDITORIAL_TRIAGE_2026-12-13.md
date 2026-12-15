# QQCross — Candidate batch 001 editorial triage

- Date: 2026-12-13
- Source: `candidate_batch_001_net_new.csv` and `candidate_batch_001_reconciled.json`
- Scope: 14 net-new answer candidates; answer-level reconciliation was already performed against production, seed_v0_2, core_001 and core_002.
- Status: editorial suggestions only. No entry is promoted to `verified`.
- Production impact: none.

## Decision summary

| Measure | Result |
|---|---:|
| Net-new candidates reviewed | 14 |
| Candidate answers with obvious spelling/lexical red flags in this pass | 0 |
| Clue sets with recommended wording changes | 9 |
| Entries with ambiguity/precision notes | Several; see record-level notes |
| Externally dictionary-checked in this pass | 2 spot checks |
| Fully lexically certified | 0 |
| Editorially certified | 0 |

“0 obvious red flags” is an editorial screening observation, not proof that every lemma, sense, or inflection has been certified. External checks were limited to the Gramota.ru dictionary entries for **горошек** and **козырёк**. The other 12 entries still require authoritative lookup. Source definitions were not copied into QQCross.

## Record-level review

| Answer | Editorial assessment | Recommended clue 1 | Recommended clue 2 |
|---|---|---|---|
| ГОРОШЕК | Keep. Clue 2 is context-dependent: Olivier salad is familiar but not a definition. | Зелёные семена гороха, которые употребляют в пищу. | Какой продукт добавляют в салат «Оливье» вместе с картофелем и другими ингредиентами? |
| КОЗЫРЁК | Keep. The current clues are clear; distinguish the cap visor from a building awning if the category later broadens. | Выступающая часть головного убора, защищающая глаза от солнца. | Какая часть кепки выступает надо лбом? |
| КОСМОС | Keep. The first clue is precise enough for a basic game; the second is a useful association. | Пространство за пределами земной атмосферы. | Где движутся планеты, звёзды и космические аппараты? |
| МЕДУЗА | Revise. “Transparent” is not universal; “no bones” is a weak defining clue. | Водное животное с мягким студенистым телом и щупальцами. | Какое морское животное имеет зонтиковидное тело и щупальца? |
| МОЛНИЯ | Keep. First clue is direct; second is vivid but not a strict definition. | Яркая вспышка, сопровождающая электрический разряд в атмосфере во время грозы. | Что можно увидеть в грозовом небе перед раскатом грома? |
| ОДУВАНЧИК | Keep with minor refinement. The white seed head appears after flowering, not immediately after the flower. | Растение с жёлтым соцветием, после цветения образующее пушистую головку семян. | Как называется растение, семена которого разлетаются от лёгкого дуновения? |
| ПЕРЧАТКА | Keep. Clue 1 distinguishes it from a mitten; clue 2 is useful. | Предмет одежды, закрывающий кисть и имеющий отдельное отделение для каждого пальца. | Что надевают на руку в холодную погоду, если каждый палец находится отдельно? |
| РОМАШКА | Keep. “Often shown in children's drawings” is cultural association, not a definition. | Растение с цветочной корзинкой, обычно с белыми краевыми цветками и жёлтой серединой. | Какой цветок часто изображают с белыми лепестками вокруг жёлтой середины? |
| СКВОРЕЦ | Revise clue 2. Seasonal return and use of nest boxes are not universal for every bird. | Певчая птица, часто гнездящаяся в скворечниках. | Какая птица дала название деревянному домику для привлечения птиц? |
| СОБОЛЬ | Revise. “Valuable fur” is evaluative and centers the animal on its pelt. | Хищное млекопитающее семейства куньих, обитающее преимущественно в лесах Северной Азии. | Какой представитель куньих живёт в сибирской тайге? |
| ФИЛИН | Keep. “Ears” should remain in quotation marks or be replaced with “пучки перьев”: these are not external ears. | Крупная сова с заметными пучками перьев по бокам головы. | Какая большая сова известна перьевыми «ушками»? |
| ХОМЯК | Keep. Both clues are accurate for many species; avoid implying every species is a pet. | Небольшой грызун, у многих видов которого есть защёчные мешки. | Какой грызун переносит корм в защёчных мешках? |
| ЧЕРНИКА | Revise clue 2. “Berry used for jam and pies” is too broad and fits many berries. | Лесное растение с тёмно-синими съедобными ягодами. | Какая ягода растёт на низком лесном кустарничке и часто окрашивает пальцы в тёмный цвет? |
| ЩАВЕЛЬ | Keep clue 1. Clue 2 is too broad because green soup can be made with different greens. | Листовое растение с кисловатым вкусом, которое используют в пищу. | Какую кисловатую зелень часто добавляют в зелёные щи? |

## External source spot checks

- **Горошек** — Gramota.ru search result includes the noun entry and identifies the edible green seeds as one of its meanings: https://gramota.ru/poisk?query=%D0%BF%D0%BE%D1%80%D0%BE%D1%88%D0%BA%D0%B0&simple=0
- **Козырёк** — Gramota.ru Meta Dictionary lists the headword, masculine gender, declension, and meanings including the projecting part of a head covering: https://gramota.ru/meta/kozyrek

These two checks support the lexical plausibility and sense selection only. They do not certify every proposed clue or license the reuse of source text. For the remaining 12 words, external dictionary checks remain open.

## QA disposition

1. Keep all 14 records in candidate status.
2. Use the revised clue proposals as editorial drafts, not approved production content.
3. Before any promotion, record a source entry for each lemma and independently check spelling, part of speech, selected sense, and clue uniqueness.
4. Check clue fit in the actual 8×12 generator, including whether each question is short enough for its clue cell.
5. Keep provenance and source licensing review separate from lexical correctness.

## Important limitation

This review is an AI-assisted editorial pass over the supplied candidate text. It is not an independent human linguistic review. No claims of independent approval, legal clearance, or production readiness are made.
