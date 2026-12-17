# QQCross curated batches 003–015 — second-pass editorial QA

Date: 2026-12-17  
Reviewed branch: `nexus/dictionary-curated-batch-003`  
Reviewed source commit: `36cf9a0734a6129a030fc4f0be7afcc91b0dfc3a`  
Scope: 182 records in `data/scanword-curated-batch-003.json` through `data/scanword-curated-batch-015.json`.

## Purpose and status boundary

This is a second-pass editorial screening of spelling, ordinary Russian usage, clue-to-answer fit, ambiguity and morphology. It is not an independent human review, academic lexicographic certification, or proof of provenance/licensing for every word.

All 182 source records in this 003–015 review scope remain `editorial_reviewed`. This report does not promote any record to `verified`, and does not change curated JSON data.

## Batch 003

| Answer | Result | Finding |
|---|---|---|
| КОСМОС | PASS | Common noun; clue is semantically appropriate. |
| ЛИСТОПАД | PASS | Standard noun; clue describes the usual autumn phenomenon. |
| КОМПОТ | PASS | Common noun; clue matches the fruit/berry drink. |
| РОМАШКА | PASS | Common noun; clue is a familiar, usable description. |
| МОЛОТОК | PASS | Standard noun; clue matches the hand tool. |
| ГОРИЗОНТ | PASS | Standard noun; clue gives the apparent boundary correctly. |
| ПЕРЧАТКА | PASS | Standard noun; description distinguishes a glove from a mitten. |
| СНЕГОВИК | PASS | Standard noun; clue matches the snow figure. |
| КАМЫШ | REVIEW | The clue says “высокое водное растение с прямым полым стеблем”. In everyday speech “камыш” is used loosely for several waterside plants, while botanical sources distinguish камыш and тростник. The official Moscow nature authority explicitly warns about this confusion and describes separate genera. The hollow-stem wording risks pointing to тростник rather than an unambiguous botanical камыш. Treat as a precision/ambiguity issue, not a confirmed spelling error. Suggested neutral clue: “Околоводное растение, часто образующее заросли у берегов водоёмов.” If the intended taxon is камыш озёрный, name that taxon in the editorial source and use a taxon-specific clue. |
| ПРИЧАЛ | PASS | Standard noun; clue matches a vessel mooring/berthing structure. |
| БАГАЖНИК | PASS | Common noun; clue selects the vehicle-luggage meaning. |
| СУМЕРКИ | PASS | Plural-only/common plural noun; clue correctly selects evening twilight. |
| ПРОСТЫНЯ | PASS | Standard noun; clue is semantically correct; wording could be tightened to “Ткань, которой застилают кровать.” |
| БЕЛОЧКА | PASS | Common diminutive/lexicalized form; clue is semantically suitable. Preserve its relationship to the base form “белка” in a future lemma-aware export. |

Batch 003 screening result: 13 PASS, 1 REVIEW.

## Batch 004

| Answer | Result | Finding |
|---|---|---|
| БЛЮДО | PASS | Standard noun; clue selects the tableware meaning. |
| БОТИНКИ | REVIEW | Correct common plural form, but not the canonical singular lemma; the dictionary form is “ботинок”. The clue's “часть голени” is also imprecise; “стопу и щиколотку” is safer. Keep only if plural answers are intentionally allowed and V2 stores lemma plus grammatical form. Do not silently normalize the crossword answer to singular. |
| ВЕТКА | PASS | Standard noun; clue matches a tree branch. |
| ВОДОПАД | PASS | Standard noun; clue is clear and semantically correct. |
| ВОЛЧОК | PASS | Standard noun; clue selects the spinning toy meaning. |
| ВЫСТАВКА | PASS | Standard noun; clue matches a public display of works or objects. |
| ГРАФИН | PASS | Standard noun; clue describes the serving vessel. |
| ДОЖДИК | PASS | Valid colloquial/diminutive noun; clue matches light or brief rain. |
| ДОРОЖКА | PASS | Standard noun; clue selects the path/track meaning. |
| ЗОНТИК | PASS | Standard noun; clue matches a rain umbrella. |
| ИГРУШКА | PASS | Standard noun; clue is clear. |
| КАМЕРА | PASS | Standard noun with several senses; clue disambiguates the photo/video device. |
| КИСТОЧКА | PASS | Standard noun; clue matches the painting tool. |
| КЛУМБА | PASS | Standard noun; clue matches a planted ornamental flower bed. |

Batch 004 screening result: 13 PASS, 1 REVIEW.

## Cross-batch findings

- 28/28 entries were inspected in this second-pass screening.
- 26 have no obvious spelling or clue-to-answer defect in this screening.
- 2 require follow-up: `КАМЫШ` (botanical precision) and `БОТИНКИ` (lemma/inflection metadata).
- These counts are screening outcomes, not external-source certification.
- The batches contain no per-record external lexicographic source references in their current shape. Therefore this review does not satisfy the evidence requirements for V2 `verified`.
- Existing status values remain unchanged.



## Batch 005

| Answer | Result | Finding |
|---|---|---|
| МОСТИК | PASS | Common noun; clue describes a small crossing structure. |
| МУЗЫКА | PASS | Standard noun; clue describes music as organized sound. |
| НАВЕС | PASS | Standard noun; clue matches a light shelter structure. |
| НАВОЛОЧКА | PASS | Standard noun; clue matches a removable pillow cover. |
| ОГОРОД | PASS | Standard noun; clue describes a vegetable-growing plot. |
| ПОЕЗДКА | PASS | Standard noun; clue covers a trip or transport journey. |
| ПОРОГ | PASS | Standard noun; clue selects the doorway threshold meaning. |
| РОЗЕТКА | PASS | Standard noun; clue selects the electrical wall outlet meaning. |
| СИРЕНЬ | PASS | Standard noun; clue matches the ornamental flowering shrub. |
| СТОЛИК | PASS | Common diminutive noun; clue matches a small table. |
| СТРОЙКА | PASS | Common noun; clue matches the process/site of construction. |
| СУНДУК | PASS | Standard noun; clue matches a strong storage chest. |
| ШКАФЧИК | PASS | Common diminutive noun; clue matches a small storage cabinet. |
| ШТОРА | PASS | Standard noun; clue matches a window curtain. |

Batch 005 screening result: 14 PASS.

## Updated cross-batch findings

- 42/42 entries were inspected in this second-pass screening across batches 003–005.
- 40 have no obvious spelling or clue-to-answer defect in this screening.
- 2 require follow-up: `КАМЫШ` (botanical precision) and `БОТИНКИ` (lemma/inflection metadata).
- These counts are screening outcomes, not external-source certification.
- The batches contain no per-record external lexicographic source references in their current shape. Therefore this review does not satisfy the evidence requirements for V2 `verified`.
- Existing status values remain unchanged.



## Batch 006

| Answer | Result | Finding |
|---|---|---|
| ГИРЛЯНДА | PASS | Standard noun; clue describes a string of lights/decorative elements. |
| ДРОВА | PASS | Plural-only/common plural noun; clue matches firewood. |
| ЁЛОЧКА | PASS | Common diminutive noun; clue selects a young or festive spruce. |
| ЖАЛЮЗИ | PASS | Plural-only noun; clue matches an adjustable slatted window covering. |
| ЗАПИСКА | PASS | Standard noun; clue describes a short written message. |
| ИЗБУШКА | PASS | Common diminutive noun; clue matches a small simple wooden house. |
| КАЛИТКА | PASS | Standard noun; clue describes a small gate in a fence. |
| КЛАДОВКА | PASS | Standard noun; clue matches a small storage room. |
| КОПИЛКА | PASS | Standard noun; clue matches a money-saving container. |
| ЛИСИЦА | PASS | Standard noun; clue is semantically appropriate. |
| ЛИМОНАД | PASS | Standard noun; clue matches a sweet soft drink. |
| МОРКОВКА | PASS | Common colloquial noun; clue matches the orange root vegetable. |
| ПЕЛЬМЕНЬ | PASS | Standard singular noun; clue describes the food item. |
| ТЕПЛИЦА | PASS | Standard noun; clue matches a warm plant-growing structure. |

Batch 006 screening result: 14 PASS.

## Updated cross-batch findings

- 56/56 entries were inspected in this second-pass screening across batches 003–006.
- 54 have no obvious spelling or clue-to-answer defect in this screening.
- 2 require follow-up: `КАМЫШ` (botanical precision) and `БОТИНКИ` (lemma/inflection metadata).
- These counts are screening outcomes, not external-source certification.
- The batches contain no per-record external lexicographic source references in their current shape. Therefore this review does not satisfy the evidence requirements for V2 `verified`.
- Existing status values remain unchanged.



## Batch 007

| Answer | Result | Finding |
|---|---|---|
| БАНТИК | PASS | Common diminutive noun; clue describes a decorative ribbon knot. |
| БЕТОН | PASS | Standard noun; clue describes a common concrete mixture. |
| БУДИЛЬНИК | PASS | Standard noun; clue matches an alarm clock. |
| ГРАЧ | PASS | Standard noun; clue matches a corvid bird that nests in colonies. |
| ДЕСЕРТ | PASS | Standard noun; clue describes a sweet course usually served after a meal. |
| ДИНОЗАВР | REVIEW | The clue calls the entire group “вымершая древняя рептилия”. The Natural History Museum states that birds evolved from theropod dinosaurs and are the only surviving dinosaur lineage; most dinosaurs, not all dinosaurs, went extinct. This is a factual precision issue. Suggested clue: “Древнее пресмыкающееся, большинство видов которого вымерло; современные птицы произошли от этой группы.” |
| КОРАБЛИК | PASS | Common diminutive noun; clue covers a small vessel or toy ship. |
| КРОТ | PASS | Standard noun; clue matches a burrowing mammal. |
| МИСКА | PASS | Standard noun; clue describes a deep bowl used for food. |
| ОБЛОЖКА | PASS | Standard noun; clue matches the protective outside of a book/notebook. |
| ПРИЧЕСКА | PASS | Standard noun; clue describes arranging/styling hair. |
| СОЛОВЕЙ | PASS | Standard noun; clue describes a songbird known for its vocal performance. |
| ТРАМПЛИН | PASS | Standard noun; clue matches a springboard/jump structure. |
| ШНУРОК | PASS | Standard noun; clue matches a thin lace used to tie footwear. |

Batch 007 screening result: 13 PASS, 1 REVIEW.

## Updated cross-batch findings

- 70/70 entries were inspected in this second-pass screening across batches 003–007.
- 67 have no obvious spelling or clue-to-answer defect in this screening.
- 3 require follow-up: `КАМЫШ` (botanical precision), `БОТИНКИ` (lemma/inflection metadata), and `ДИНОЗАВР` (scientific precision: birds are surviving dinosaurs).
- These counts are screening outcomes, not external-source certification.
- The batches contain no per-record external lexicographic source references in their current shape. Therefore this review does not satisfy the evidence requirements for V2 `verified`.
- Existing status values remain unchanged.



## Batch 008

| Answer | Result | Finding |
|---|---|---|
| БУЛОЧКА | PASS | Common diminutive noun; clue matches a small soft bread roll. |
| СНЕЖИНКА | PASS | Standard noun; clue describes an ice crystal formed in clouds and falling with snow. |
| ШМЕЛЬ | PASS | Standard noun; clue matches a large fuzzy pollinating insect. |
| КОВРИК | PASS | Common diminutive noun; clue describes a small floor covering. |
| СКВЕР | PASS | Standard noun; clue matches a small landscaped urban public area. |
| ЗУБР | PASS | Standard noun; clue describes the European bison. |
| КУЗНЕЧИК | PASS | Common diminutive noun; clue matches a jumping, stridulating insect. |
| МОЛНИЯ | PASS | Standard noun; clue selects the electrical flash during a thunderstorm. |
| МОРЯК | PASS | Standard noun; clue describes a person working aboard a ship. |
| ПЕСКАРЬ | PASS | Standard noun; clue describes a small freshwater bottom-dwelling fish. |
| ПИРАТ | PASS | Standard noun; clue matches a sea raider who attacks ships for plunder. |
| ПОВАР | PASS | Standard noun; clue describes a professional cook. |
| ПУГОВИЦА | PASS | Standard noun; clue matches a button fastened through a buttonhole. |
| РУКАВИЦА | PASS | Standard noun; clue correctly distinguishes a mitten from a glove by grouped fingers and a separate thumb. |

Batch 008 screening result: 14 PASS.

## Updated cross-batch findings

- 84/84 entries were inspected in this second-pass screening across batches 003–008.
- 81 have no obvious spelling or clue-to-answer defect in this screening.
- 3 require follow-up: `КАМЫШ` (botanical precision), `БОТИНКИ` (lemma/inflection metadata), and `ДИНОЗАВР` (scientific precision: birds are surviving dinosaurs).
- These counts are screening outcomes, not external-source certification.
- The batches contain no per-record external lexicographic source references in their current shape. Therefore this review does not satisfy the evidence requirements for V2 `verified`.
- Existing status values remain unchanged.



## Batch 009

| Answer | Result | Finding |
|---|---|---|
| ГРЕЧКА | PASS | Standard noun; clue describes buckwheat groats used as a side dish. |
| ДЫМОХОД | PASS | Standard noun; clue matches a smoke flue in a building. |
| КАЧАН | PASS | Standard noun; clue describes a compact head of cabbage or another leafy vegetable. |
| КОВШИК | PASS | Common diminutive noun; clue matches a small handled scoop/ladle. |
| КОЖУРА | PASS | Standard noun; clue describes the outer protective layer of fruit/vegetables. |
| КРЕСТ | PASS | Standard noun; clue describes a cross-shaped figure/object. |
| ЛЕДЕНЕЦ | PASS | Standard noun; clue matches a hard sugar sweet meant to be sucked. |
| ЛОСЬ | PASS | Standard noun; clue describes a large forest-dwelling cervid. |
| ПЕНЬ | PASS | Standard noun; clue matches the stump left after a tree is cut. |
| ПЕРЕУЛОК | PASS | Standard noun; clue describes a small urban street. |
| ПОВОЗКА | PASS | Standard noun; clue matches an animal-drawn wheeled vehicle. |
| РОЩА | PASS | Standard noun; clue describes a small grove or stand of trees. |
| СОВОК | PASS | Standard noun; clue selects the hand tool used to collect debris. |
| СПИЦА | PASS | Standard noun; clue matches a knitting needle. |

Batch 009 screening result: 14 PASS.

## Updated cross-batch findings

- 98/98 entries were inspected in this second-pass screening across batches 003–009.
- 95 have no obvious spelling or clue-to-answer defect in this screening.
- 3 require follow-up: `КАМЫШ` (botanical precision), `БОТИНКИ` (lemma/inflection metadata), and `ДИНОЗАВР` (scientific precision: birds are surviving dinosaurs).
- These counts are screening outcomes, not external-source certification.
- The batches contain no per-record external lexicographic source references in their current shape. Therefore this review does not satisfy the evidence requirements for V2 `verified`.
- Existing status values remain unchanged.



## Batch 010

| Answer | Result | Finding |
|---|---|---|
| ВЫДРА | PASS | Standard noun; clue describes a semi-aquatic swimming predator. |
| ГОЛЬФЫ | REVIEW | Valid plural answer for knee-high socks, but the singular lemma is “гольф”. Preserve the crossword answer if plural forms are allowed; store lemma/grammatical form explicitly in V2. Gramota's dictionary entry identifies the plural form. |
| ДРОЖЖИ | PASS | Plural-only noun; clue correctly describes yeast organisms used in baking. |
| ЗАПАС | PASS | Standard noun; clue describes something retained for future use. |
| ИНЖИР | PASS | Standard noun; clue matches the fig fruit. |
| КАПЮШОН | PASS | Standard noun; clue describes the hood of outerwear. |
| КОЛБАСА | PASS | Standard noun; clue describes a meat product prepared in a casing. |
| СЛИВА | PASS | Standard noun; clue describes a stone fruit with juicy flesh and smooth skin. |
| УЗОР | PASS | Standard noun; clue describes a decorative repeated design. |
| УПАКОВКА | PASS | Standard noun; clue describes material/container used to protect and transport goods. |
| ФИАЛКА | PASS | Standard noun; clue matches a small flowering plant often grown indoors. |
| ЧУДО | PASS | Standard noun; clue describes an extraordinary or surprising event. |
| ШКАТУЛКА | PASS | Standard noun; clue describes a small lidded storage box. |
| ШКОЛЬНИК | PASS | Standard noun; clue describes a pupil attending a general school. |

Batch 010 screening result: 13 PASS, 1 REVIEW.

## Updated cross-batch findings

- 112/112 entries were inspected in this second-pass screening across batches 003–010.
- 108 have no obvious spelling or clue-to-answer defect in this screening.
- 4 require follow-up: `КАМЫШ` (botanical precision), `БОТИНКИ` (lemma/inflection metadata), `ДИНОЗАВР` (scientific precision: birds are surviving dinosaurs), and `ГОЛЬФЫ` (lemma/inflection metadata).
- These counts are screening outcomes, not external-source certification.
- The batches contain no per-record external lexicographic source references in their current shape. Therefore this review does not satisfy the evidence requirements for V2 `verified`.
- Existing status values remain unchanged.



## Batch 011

| Answer | Result | Finding |
|---|---|---|
| ДАЧА | PASS | Standard noun; clue describes a country house/plot used for rest and gardening. |
| ДОЛОТО | PASS | Standard noun; clue matches a woodworking chisel. |
| ДРЕЛЬ | PASS | Standard noun; clue describes an electric drilling tool. |
| ДЫРКА | PASS | Common colloquial noun; clue matches a hole or small tear. |
| ЁЖИК | PASS | Common diminutive noun; clue describes a hedgehog. |
| ЖАРА | PASS | Standard noun; clue describes very hot air/weather. |
| ИКРА | PASS | Standard noun; clue selects fish roe as food. |
| КАРТОН | PASS | Standard noun; clue describes thick paperboard. |
| КВАС | PASS | Standard noun; clue describes a traditional fermented bread-based drink. |
| КЛЕЩ | PASS | Standard noun; clue matches a small arachnid that attaches to hosts. |
| КОНУС | PASS | Standard geometric noun; clue gives the circular base and single apex. |
| ЛУЖА | PASS | Standard noun; clue describes a small pool of water after rain or snowmelt. |
| МАТРЁШКА | PASS | Standard noun; clue describes a nested wooden doll. |
| МОРОЗИЛКА | PASS | Standard noun; clue describes a freezer compartment or appliance. |

Batch 011 screening result: 14 PASS.

## Updated cross-batch findings

- 126/126 entries were inspected in this second-pass screening across batches 003–011.
- 122 have no obvious spelling or clue-to-answer defect in this screening.
- 4 require follow-up: `КАМЫШ` (botanical precision), `БОТИНКИ` (lemma/inflection metadata), `ДИНОЗАВР` (scientific precision: birds are surviving dinosaurs), and `ГОЛЬФЫ` (lemma/inflection metadata).
- These counts are screening outcomes, not external-source certification.
- The batches contain no per-record external lexicographic source references in their current shape. Therefore this review does not satisfy the evidence requirements for V2 `verified`.
- Existing status values remain unchanged.



## Batch 012

| Answer | Result | Finding |
|---|---|---|
| БЛИНЧИК | PASS | Common diminutive noun; clue describes a thin pan-fried batter product. |
| БОБЁР | PASS | Standard noun; clue matches a large dam-building rodent. |
| БРОШЬ | PASS | Standard noun; clue describes a clasped clothing ornament. |
| ДОМИК | PASS | Common diminutive noun; clue describes a small detached dwelling. |
| КОПЫТО | PASS | Standard noun; clue matches the hard keratinized covering at the end of an ungulate's foot. |
| МЕШОК | PASS | Standard noun; clue describes a large flexible container. |
| МЯЧИК | PASS | Common diminutive noun; clue describes a small resilient ball. |
| ПЛИТКА | PASS | Standard noun; clue selects the floor/wall facing tile meaning. |
| ПОРОСЁНОК | PASS | Standard noun; clue describes a young domestic pig. |
| РЕЧКА | PASS | Common diminutive noun; clue describes a small natural watercourse. |
| СЕВЕР | PASS | Standard noun; clue correctly identifies the cardinal direction opposite south. |
| СЕНО | PASS | Standard noun; clue describes dried grass used as animal fodder. |
| СУББОТА | PASS | Standard noun; clue correctly places Saturday between Friday and Sunday. |
| ЦЕПЬ | PASS | Standard noun; clue describes connected metal links forming a flexible chain. |

Batch 012 screening result: 14 PASS.

## Batch 013

| Answer | Result | Finding |
|---|---|---|
| АВАРИЯ | PASS | Standard noun; clue describes an incident disrupting normal operation or causing damage. |
| БАНКА | PASS | Standard noun; clue describes a wide-necked storage container. |
| БИСЕР | PASS | Standard noun; clue describes small perforated beads. |
| БУЛКА | PASS | Standard noun; clue describes a small bread product. |
| БУТЕРБРОД | PASS | Standard noun; clue describes bread with a topping. |
| ВЕНИК | PASS | Standard noun; clue describes tied dry branches/stems used for sweeping. |
| ВЕШАЛКА | PASS | Standard noun; clue describes a clothes-hanging device. |
| ВИНТ | PASS | Standard noun; clue describes a threaded fastener. |
| ВИХРЬ | PASS | Standard noun; clue describes a rotating air movement. |
| ГАЗОН | PASS | Standard noun; clue describes a maintained grass-covered area. |
| ГРОМ | PASS | Standard noun; clue describes the sound associated with lightning in a thunderstorm. |
| ГУБКА | PASS | Standard noun; clue describes a soft porous cleaning item. |
| ЖЕЛТОК | PASS | Standard noun; clue correctly identifies the yellow part of an egg. |
| ЗЕФИР | PASS | Standard noun; clue describes a light fruit-purée confection. |

Batch 013 screening result: 14 PASS.

## Batch 014

| Answer | Result | Finding |
|---|---|---|
| ВОСК | PASS | Standard noun; clue describes wax used in candles and polishes. |
| ГОЛУБИКА | PASS | Standard noun; clue describes a dark-blue berry growing on low shrubs. |
| ДОЛИНА | PASS | Standard noun; clue describes an elongated lowland between hills or slopes. |
| ЗАЩИТА | PASS | Standard noun; clue describes actions or means of preventing harm. |
| ЗВОН | PASS | Standard noun; clue describes a clear ringing sound. |
| ИВА | PASS | Standard noun; clue describes a willow with flexible branches. |
| ИНЕЙ | PASS | Standard noun; clue describes ice crystals deposited on cold surfaces. |
| КАШТАН | PASS | Standard noun; clue selects the horse-chestnut tree/fruit meaning. |
| КОБРА | PASS | Standard noun; clue describes the characteristic hood display of a cobra. |
| КОРМУШКА | PASS | Standard noun; clue describes a device/container for feeding animals. |
| КРОНА | PASS | Standard noun; clue describes the branched upper part of a tree. |
| МЯТА | PASS | Standard noun; clue describes an aromatic herb used in food and drinks. |
| НАКЛЕЙКА | PASS | Standard noun; clue describes an adhesive-backed image or label. |
| НОТЫ | PASS | Plural form commonly used for written musical notation; clue matches the notation symbols. |

Batch 014 screening result: 14 PASS.

## Batch 015

| Answer | Result | Finding |
|---|---|---|
| БРУСОК | PASS | Standard noun; clue describes a small rectangular piece of solid material. |
| БУМАЖНИК | PASS | Standard noun; clue describes a wallet/case for banknotes and documents. |
| БУЛЬВАР | PASS | Standard noun; clue describes a broad tree-lined urban street or promenade. |
| ВАЛЬС | PASS | Standard noun; clue correctly identifies a partner dance in triple meter. |
| ВЕЛИКАН | PASS | Standard noun; clue describes an exceptionally large or strong person in tales. |
| ВОСХОД | PASS | Standard noun; clue describes the sun appearing above the horizon. |
| ВЫМПЕЛ | PASS | Standard noun; clue describes a small narrow flag used as a signal or marker. |
| ДОБЫЧА | PASS | Standard noun; clue selects the extraction-of-resources meaning. |
| ДОСУГ | PASS | Standard noun; clue describes free time after obligations. |
| ДРАМА | PASS | Standard noun; clue describes a dramatic literary work or performance with serious conflict. |
| ЖАВОРОНОК | PASS | Standard noun; clue describes a songbird known for singing in flight. |
| ЖАНР | PASS | Standard noun; clue describes a category of works sharing characteristics. |
| ЗАЛИВ | PASS | Standard noun; clue describes a part of a sea/ocean extending into land. |
| КАЛИНА | PASS | Standard noun; clue describes the shrub with white blossoms and red berry clusters. |

Batch 015 screening result: 14 PASS.

## Updated cross-batch findings

- 182/182 entries were inspected in this second-pass screening across batches 003–015.
- 178 have no obvious spelling or clue-to-answer defect in this screening.
- 4 require follow-up: `КАМЫШ` (botanical precision), `БОТИНКИ` (lemma/inflection metadata and clue wording), `ДИНОЗАВР` (scientific precision: birds are surviving dinosaurs), and `ГОЛЬФЫ` (lemma/inflection metadata).
- These counts are screening outcomes, not external-source certification.
- The batches contain no per-record external lexicographic source references in their current shape. Therefore this review does not satisfy the evidence requirements for V2 `verified`.
- Existing status values remain unchanged.

## Evidence consulted

- OpenRussian dataset licensing page: https://en.openrussian.org/dictionary-data
- OpenRussian data repository and attribution notes: https://github.com/Badestrand/russian-dictionary
- Official Moscow city nature authority, “Камыш, рогоз или тростник”: https://www.mos.ru/news/item/82358073/
- Natural History Museum, “Why are birds the only surviving dinosaurs?”: https://www.nhm.ac.uk/discover/why-are-birds-the-only-surviving-dinosaurs.html
- Gramota.ru, “ботинки” (singular/plural paradigm): https://gramota.ru/meta/botinki
- Gramota.ru, “гольфы” (dictionary entry): https://gramota.ru/meta/golfy

The Moscow source notes that “камыш” is often used colloquially for different waterside plants and distinguishes the botanical genera камыш, рогоз and тростник. It supports the ambiguity warning; it does not by itself establish the exact intended taxon in the curated record.

## Decision

Do not change source records or promote statuses in this pass. Route the four REVIEW items to the batch owner for wording, scientific-precision or lemma/inflection decisions. Keep all other records at their current `editorial_reviewed` status until their per-record provenance, licensing and V2 evidence requirements are met.


## Correction addendum — 2026-12-17

This addendum supersedes the earlier wording-only REVIEW findings where a targeted correction is now present in the curated data. The original screening remains a historical record of what was found before correction.

| Answer | Current action | Remaining gate |
|---|---|---|
| КАМЫШ | Clue narrowed to a tall perennial coastal plant of the sedge family; the unsupported “hollow stem” detail was removed. Evidence: MSU botanical key and the Moscow city note on confusion with reed. | Species-level precision is still limited; record remains `editorial_reviewed`. |
| БОТИНКИ | Clue now uses the dictionary-backed ankle-covering definition and no longer implies that covering part of the shin is typical. | Answer is plural; lemma is `БОТИНОК`. Current curated batch format has no explicit lemma/form fields, so morphology metadata remains an integration gate. |
| ДИНОЗАВР | Clue now reflects that modern birds are the surviving dinosaur lineage. | No promotion; scientific clue wording only was corrected. |
| ГОЛЬФЫ | Existing clue is semantically suitable. | Answer is plural of lemma `ГОЛЬФ`; preserve this distinction in the future V2 morphology fields. |
| НАСТОЛЬЕ | No source-data change. | Exact modern lexical meaning in the supplied clue remains unconfirmed; keep on hold. |

The three corrected records remain `editorial_reviewed`. No record has been promoted to `verified`. These source notes support the specific clue formulations only; they do not establish record-level licensing or complete provenance. The remaining V2 evidence and independent-review gates still apply.

Additional references:
- Moscow State University botanical identification key, genus Scirpus (камыш): https://herba.msu.ru/shipunov/school/botanika/veg_key.pdf
- Russian Language Institute, Anikin etymological dictionary entry for ботинки: https://etymolog.ruslang.ru/doc/anikin/Anikin-RES-IV.pdf
- Natural History Museum, birds as the surviving dinosaur lineage: https://www.nhm.ac.uk/discover/why-are-birds-the-only-surviving-dinosaurs.html


## Morphology follow-up — ГОЛЬФЫ

The earlier morphology REVIEW flag is resolved for the current answer form. The curated answer `ГОЛЬФЫ` is the nominative plural of the noun `ГОЛЬФ`; the existing clue (“Длинные носки, которые доходят почти до колена”) is compatible with the clothing sense. The record's source note now points to the Gramota Metaslovar entry: https://gramota.ru/meta/golfy.

This resolves the lemma/form question for this record only. It does not provide record-level licensing for the curated clue, does not certify the full V2 evidence gate, and does not change `editorial_reviewed` status. The `НАСТОЛЬЕ` hold remains unresolved.
