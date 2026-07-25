# Discovery Plan — BuildHub

> **Status:** Draft v0.1 · **Last updated:** 2026-07-25 · **Owner:** Product/Research (Assumption — то таъини масъул) 
> **Марҳила:** Pre-build discovery (пеш аз коди Phase 1 / BuildHub Core). 
> Ин ҳуҷҷат нақшаи таҳқиқи муштариёнро (customer discovery) муайян мекунад: чиро мехоҳем биомӯзем, аз кӣ, чӣ тавр ва бо кадом мисоъда (риск).

## Contents
- [Purpose](#purpose)
- [Scope](#scope)
- [Ҳадафҳои омӯзиш (Learning goals)](#ҳадафҳои-омӯзиш-learning-goals)
- [Гипотезаҳо (Hypotheses)](#гипотезаҳо-hypotheses)
- [Сегментҳо (Segments)](#сегментҳо-segments)
- [Actors / иштирокчиён](#actors--иштирокчиён)
- [Усулҳо (Methods)](#усулҳо-methods)
- [Ҷадвал (Timeline)](#ҷадвал-timeline)
- [Метрикаҳо ва critical evidence](#метрикаҳо-ва-critical-evidence)
- [Deliverables (натиҷаҳо)](#deliverables-натиҷаҳо)
- [Риск ва bias (risks & mitigations)](#риск-ва-bias-risks--mitigations)
- [Ethics / privacy](#ethics--privacy)
- [Open questions](#open-questions)
- [Acceptance criteria](#acceptance-criteria)

---

## Purpose

Пеш аз он ки як сатр коди BuildHub Core навишта шавад, мо бояд тасдиқ (validate) кунем, ки:
1. Дарди воқеӣ (real pain) дар идоракунии фурӯш, бронь ва сохтмон дар ширкатҳои сохтмонии Тоҷикистон вуҷуд дорад ва он ба қадри кофӣ шадид аст, ки барояш пул диҳанд;
2. Ҳалли пешниҳодшуда (Property hierarchy + Chessboard + CRM + Booking/Contract/Payment) ба ҷараёни воқеии кории онҳо мувофиқ аст;
3. Модели терминологии мо (нигаред [../GLOSSARY.md](../GLOSSARY.md): Lead ≠ Client ≠ Customer, Booking ≠ Contract ≠ Sale) бо забони воқеии бозор мувофиқат мекунад.

Ин discovery **фарзияҳоро месанҷад, на features меfурӯшад**. Принсипи роҳнамо — «The Mom Test»: дар бораи **рафтори гузашта ва воқеӣ** пурсидан, на дар бораи хоҳиши фарзӣ ("оё шумо инро мехаред?").

**Ин ҳуҷҷат чиро намекунад:** UI/UX тестинг, тарҳи нарх (pricing design — фақат сигнали WTP), ё интихоби пилот (нигаред [pilot-plan.md](./pilot-plan.md)).

## Scope

**Дар доира (in scope):**
- Ширкатҳои сохтмонӣ ва девелоперони амволи ғайриманқул (residential ва mixed-use) дар Тоҷикистон, бо тамаркуз ба Душанбе, Хуҷанд, Бохтар, Кӯлоб.
- Ҷараёнҳои Phase 1 MVP: property hierarchy, chessboard, CRM/Leads/Clients, Booking, Discount approval, Contract, Payment schedule/Payments, анбор (сатҳи ибтидоӣ), Customer Portal.
- Наqшҳо (roles): Owner, Sales, PM, Foreman (прораб), Accountant — нигаред [interview-questions.md](./interview-questions.md).

**Берун аз доира (out of scope) барои ин марҳила:**
- Хусусиятҳои NOT-IN-MVP: AI, ecosystem/marketplace, bank/mortgage/insurance integration, BIM, advanced accounting. Онҳо метавонанд ҳамчун "signal" қайд шаванд, вале мо онҳоро тасдиқ намекунем.
- Бозорҳои берун аз Тоҷикистон (Ӯзбекистон, Қирғизистон) — фақат ҳамчун Assumption барои Phase 2+ (нигаред [market-assumptions.md](./market-assumptions.md)).

## Ҳадафҳои омӯзиш (Learning goals)

| # | Савол (чиро бояд донем) | Чаро муҳим (қарори вобаста) |
|---|---|---|
| LG-1 | Ҳоло ширкатҳо шахматка ва фурӯшро дар чӣ нигоҳ медоранд? (Excel/1C/amoCRM/дафтар) | Тасдиқи incumbent → стратегияи migration, Excel import (MVP) |
| LG-2 | Кӣ дар ширкат қарори "харидан"-ро мегирад ва бюҷаро идора мекунад? | ICP + sales motion + WTP |
| LG-3 | Ҷараёни Booking→Contract→Payment дар воқеъ чӣ гуна кор мекунад ва кай мешиканад? | Тасдиқи domain model ([../05-data/status-transitions.md](../05-data/status-transitions.md)) |
| LG-4 | Тахфиф (скидка) чӣ тавр тасдиқ мешавад? Кӣ иҷозат медиҳад? | Discount approval workflow, [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) |
| LG-5 | Пул дар кадом асъор ва бо кадом роҳ ҳаракат мекунад? (TJS/USD, нақд/интиқол) | Money model (Decimal, currency-aware), receipts |
| LG-6 | Анбор ва масолеҳ (материалы) чӣ қадар дарди воқеӣ аст ё нах? | Приоритети warehouse дар MVP scope |
| LG-7 | Ҳозиршавии интернет/дастгоҳ дар офис ва дар объект (стройка) чӣ гуна аст? | Offline/mobile талабот, [market-assumptions.md](./market-assumptions.md) |

## Гипотезаҳо (Hypotheses)

Ҳар гипотеза формати санҷидашаванда дорад: **изҳорот → сигнали тасдиқ (validation signal) → сигнали радкунӣ (kill signal)**. Гипотезаи радшуда ба [../ASSUMPTIONS.md](../ASSUMPTIONS.md) ё [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) кӯчонида мешавад.

### Проблема (Problem hypotheses)
- **H1 — Chessboard chaos.** Ширкатҳои дорои ≥1 бинои бисёрошёна вазъи воҳидҳоро (озод/бронь/фурӯхта) дар Excel нигоҳ медоранд ва ин боиси **double-booking** ё нархи нодуруст мешавад. 
 *Validate:* ≥6 аз 10 ширкат ҳодисаи воқеии ихтилофи бронь/нархро нақл мекунанд. 
 *Kill:* аксарият мегӯянд "ҳеҷ мушкил нест, ҳама дар сар/дафтар аст" ва ягон ҳодиса нақл намекунанд.
- **H2 — Payment schedule drift.** Ҷадвали пардохти рассрочка (график рассрочки) дастӣ пайгирӣ мешавад ва қарзи муштариён (дебиторка) норавшан аст. 
 *Validate:* ≥5 аз 10 нишон медиҳанд, ки ҳисоби қарз вақтхарҷ ё хатогинок аст. 
 *Kill:* аксар бо 1C ё банк ин масъаларо ҳалшуда медонанд.
- **H3 — Discount approval invisible.** Тахфиф аксаран шифоҳӣ/чат тасдиқ мешавад, бе сабти расмӣ, ки ба соҳиб зарар мезанад. 
 *Validate:* ≥5 аз 10 мисоли "тахфифи беиҷозат/фаромӯшшуда"-ро нақл мекунанд. 
 *Kill:* аксар протсесси расмии тасдиқ доранд ва ба он қаноатманданд.

### Ҳал / бозор (Solution & market hypotheses)
- **H4 — Excel-и вусъатёфта, на ERP.** Харидорон системаи **сабук ва аз Excel муҳоҷиратшаванда**-ро мехоҳанд, на ERP-и вазнин ба монанди 1C. 
 *Validate:* дар teardown-и рақибон ([competitor-framework.md](./competitor-framework.md)) 1C "вазнин/гарон/сусти setup" номида мешавад. 
 *Kill:* аксар аллакай 1C-ро дӯст медоранд ва фақат ба он васл шудан мехоҳанд.
- **H5 — WTP вуҷуд дорад.** Ширкати миёна ҳозир аст ≥ [ФАРЗИЯ] моҳона барои чунин система пардохт кунад (нигаред WTP band дар [market-assumptions.md](./market-assumptions.md)). 
 *Validate:* нархи феълии ки ҳозир барои CRM/1C/аутсорс медиҳанд ошкор мешавад ва бо band мувофиқ аст. 
 *Kill:* "мо ҳаргиз барои software пул намедиҳем" аз аксарият.
- **H6 — Забон.** Интерфейси русӣ барои корбарони офисӣ кофист; тоҷикӣ барои Customer Portal ва public catalog арзиши воқеӣ дорад. 
 *Validate:* менеҷерон бо русӣ роҳат, вале харидорон тоҷикиро талаб мекунанд. 
 *Kill:* офис ҳам тоҷикии пурраи ERP-ро талаб мекунад (→ приоритети i18n тағйир меёбад).
- **H7 — Decision-maker = соҳиб.** Дар ширкати хурду миёна қарори харид ба системаро **соҳиб/бунёдгузор** мегирад, на IT ё менеҷер. 
 *Validate:* ≥7 аз 10 тасдиқ мекунанд, ки соҳиб тасмим мегирад. 
 *Kill:* қарор пароканда/бюрократӣ аст (→ sales cycle-и дарозтар).

> Ҳар гипотезаи тасдиқ/радшуда бояд ба [../DECISIONS.md](../DECISIONS.md) ё ADR (нигаред [../14-decisions/](../14-decisions/)) ҳамчун asos пайваст шавад.

## Сегментҳо (Segments)

Мо **бо андоза ва навъи фаъолият** сегмент мекунем, зеро дард ва WTP фарқ мекунанд.

| Сегмент | Тавсиф | Тахминӣ (Assumption) | Приоритети discovery |
|---|---|---|---|
| S1 — Микро-девелопер | 1 лоиҳа, 1–2 бино, фурӯш дастӣ | Chessboard/Excel | Миёна (шояд too small for WTP) |
| S2 — Девелопери миёна | 2–5 лоиҳа, чанд бино/блок, тими фурӯш 2–8 нафар | **ICP-и аслӣ** | **Баланд** |
| S3 — Девелопери калон | ≥5 лоиҳа, шӯъбаҳои алоҳида, эҳтимол аллакай 1C/CRM | Бюрократӣ, sales cycle дароз | Миёна |
| S4 — Агентии фурӯш / брокер | Воҳидҳои ширкатҳои дигарро мефурӯшад | Модели дигар (шояд Phase 2) | Паст (signal-only) |
| S5 — Пудратчии сохтмонӣ (танҳо сохтмон, бе фурӯш) | Тамаркуз ба анбор/бригада, на CRM | Warehouse-heavy | Паст–миёна (барои LG-6) |

**Target barои ин round:** ~10–14 интервю, ба таври ғолиб S2, бо 2–3 аз S3 ва 2 аз S5 барои муқоиса.

**ICP (Ideal Customer Profile) — фарзияи ибтидоӣ:** девелопери миёна (S2) дар Душанбе/Хуҷанд, 2–5 лоиҳаи residential фаъол, тими фурӯши 3–8 нафар, ҳоло дар Excel/amoCRM, соҳиб тасмимгиранда.

## Actors / иштирокчиён

Дар як ширкат мо мехоҳем **зиёда аз як нақш**-ро интервю кунем, то ки ҳақиқат аз чанд нуқтаи назар тасдиқ (triangulation) шавад:

- **Owner / бунёдгузор** — стратегия, пул, тасмими харид.
- **Sales / менеҷери фурӯш** — CRM, Lead, бронь, тахфиф (нигаред [interview-questions.md](./interview-questions.md#sales--менеҷери-фурӯш)).
- **PM / роҳбари лоиҳа** — марҳилаҳои сохтмон, тайёрии воҳид ба фурӯш.
- **Foreman / прораб (устокор)** — объект, анбор, масолеҳ, бригада.
- **Accountant / муҳосиб** — пардохт, receipt (квитансия), рассрочка, асъор.

## Усулҳо (Methods)

| Усул | Ҳадаф | Ҳаҷм (target) | Артефактҳо |
|---|---|---|---|
| **Problem interview** (проблемное интервью, 45–60 дақ) | LG-1..LG-7, H1–H7 | 10–14 нафар | audio (бо иҷозат), interview notes |
| **Contextual inquiry** (наблюдение на месте) — тамошои корбар ҳангоми кор | Дидани воқеии Excel/1C, chessboard | 3–4 ширкат | screenshots (бо иҷозат), ҷараёни воқеӣ |
| **Artifact analysis** — таҳлили файлҳои воқеӣ | Сохтори маълумот (Excel columns, шаблони шартнома, график) | ≥5 намунаи Excel/шартнома | anonymized samples → мебарояд ба [../05-data/entity-catalog.md](../05-data/entity-catalog.md) |
| **Competitor teardown** | H4, gaps, нарх (фарзия) | 5 маҳсулот | [competitor-framework.md](./competitor-framework.md) |
| **JTBD framing** (Jobs To Be Done) | "барои кадом кор система-ро киро мекунанд" | ҳамроҳи интервю | job statements |

**Қоидаҳои интервю (The Mom Test):**
- Дар бораи **гузашта ва мушаххас** пурс: "Бори охир ки бронь ихтилоф кард, чӣ шуд?" — на "оё чунин мешавад?".
- **Ҳалро наfурӯш**, feedback-и хушомадро ба назар нагир ("идеяат хуб аст" = сигнали холӣ).
- Дар бораи **пул** ва **вақт** мушаххас пурс (чанд соат/ҳафта, чанд сомонӣ).
- Ба **workaround**-ҳо диққат деҳ — онҳо дарди воқеиро нишон медиҳанд.

## Ҷадвал (Timeline)

Фарзия: тими 1–2 нафара, part-time. Ҳафтаҳо нисбӣ (W1 = оғоз).

| Ҳафта | Фаъолият | Milestone |
|---|---|---|
| W1 | Тайёрӣ: recruit list, скрипт, consent form, competitor desk research | Interview guide тайёр ([interview-questions.md](./interview-questions.md)) |
| W2–W3 | 6–8 problem interview + 2 contextual inquiry | Батчи 1 synthesis |
| W3 | Mid-point review: гипотезаҳоро аз нав баҳо деҳ (pivot/persevere) | Гипотезаҳои радшуда → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) |
| W4 | 4–6 интервюи иловагӣ (пур кардани сегментҳои камнамоён) | Батчи 2 |
| W4 | Competitor teardown ниҳоӣ | [competitor-framework.md](./competitor-framework.md) пур |
| W5 | Synthesis: affinity mapping, персонаж, JTBD, тасдиқ/радди H1–H7 | Discovery report |
| W5 | Интихоби пилот аз рӯи натиҷа | → [pilot-plan.md](./pilot-plan.md) |

> **Assumption:** дастрасӣ ба ширкатҳо тавассути шабакаи шахсӣ/муаррифӣ. Агар recruit суст равад, timeline тӯл мекашад — нигаред R-3.

## Метрикаҳо ва critical evidence

Discovery бо "оё маъқул шуд" чен намешавад, балки бо **evidence**:
- **Completion:** ≥10 интервюи анҷомёфта, ≥3 контекстӣ, ≥5 артефакти воқеӣ.
- **Saturation:** нуқтае ки интервюҳои нав дарди наверо ошкор намекунанд (тахминан 8–12).
- **Гипотеза-ҳо:** ҳар H1–H7 ҳолати возеҳ гирад — **Validated / Invalidated / Inconclusive**.
- **WTP signal:** ≥ нисфи ICP рақами воqеии "ҳозир чанд медиҳем"-ро ошкор кунад.
- **Ҷумлаи мушкилӣ:** ≥3 иқтибоси мустақим (verbatim) барои ҳар гипотезаи тасдиқшуда.

## Deliverables (натиҷаҳо)

1. **Discovery report** — синтез, тасдиқ/радди гипотезаҳо, персонажҳо, JTBD.
2. Навсозии [../ASSUMPTIONS.md](../ASSUMPTIONS.md) ва [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
3. Feed ба [../02-product/business-rules.md](../02-product/business-rules.md) ва [../05-data/entity-catalog.md](../05-data/entity-catalog.md) (сохтори воqеии маълумот).
4. Тасдиқ/тасҳеҳи истилоҳот дар [../GLOSSARY.md](../GLOSSARY.md).
5. Даромадгоҳ ба [pilot-plan.md](./pilot-plan.md) (интихоби 1–2 ширкат).

## Риск ва bias (risks & mitigations)

| # | Риск | Таъсир | Роҳи коҳиш (mitigation) |
|---|---|---|---|
| R-1 | **Confirmation bias** — мо танҳо сигнали тасдиқро мешунавем | Маҳсулоти нодуруст | Скрипти Mom Test, савол дар бораи гузашта, kill-signal-ҳои возеҳ, ду тафсиргар |
| R-2 | **Sampling bias** — ҳама аз як шабака/як шаҳр | ICP-и нодуруст | Ҳадди аққал 2 шаҳр, S2+S3+S5 омехта |
| R-3 | **Access / recruit** — ширкатҳо ҷавоб намедиҳанд | Timeline мешиканад | Муаррифии шахсӣ, ҳавасмандкунӣ (хулосаи бозор ройгон), 2 канали recruit |
| R-4 | **Забон/тарҷума** — нозукиҳо гум мешаванд | Талаботи нодуруст | Интервю бо забони роҳати респондент (тоҷикӣ/русӣ), сабт бо иҷозат |
| R-5 | **Solution pitching** — мусоҳиба ба демо табдил меёбад | Feedback-и бардурӯғи мусбат | Демо манъ то synthesis; фақат савол |
| R-6 | **Vanity metrics** — "маъқул шуд"-ро ҳамчун validation гирифтан | Қарори нодуруст | Танҳо behavior/пул/вақт ба ҳисоб; opinion ≠ evidence |
| R-7 | **Gatekeeper** — фақат менеҷер, соҳиб дастнорас | WTP норавшан | Пофишорӣ барои ≥1 сӯҳбат бо тасмимгиранда |
| R-8 | **Privacy** — маълумоти тиҷории ҳассос (нарх, муштарӣ) | Эътимод/ҳуқуқ | Consent, anonymize, нигаред [Ethics](#ethics--privacy) |

## Ethics / privacy

- **Consent** пеш аз сабт (audio/screenshot). Респондент метавонад дар ҳар лаҳза бас кунад.
- Маълумоти тиҷорӣ (нарх, номи муштарӣ, рақами шартнома) **anonymize** мешавад пеш аз нигоҳдорӣ ва дар ягон ҳуҷҷати умумӣ ошкор намешавад.
- Файлҳои воqеии Excel/шартнома фақат ҳамчун "сохтор" таҳлил мешаванд, на маҳтаво; нусхаи хом ба репозиторий гузошта намешавад.
- Ин ба муносибати умумии BuildHub бо маълумоти ҳассос мувофиқ аст — нигаред [../08-security/threat-model.md](../08-security/threat-model.md).

## Open questions

- OQ-1: ICP аслӣ S2 аст ё бозори воqеӣ ба S3 (калон) моил аст? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- OQ-2: Оё анбор/масолеҳ (LG-6) ба Phase 1 дохил бошад ё ба Phase 2 гузарад?
- OQ-3: Дараҷаи воqеии эҳтиёҷ ба Customer Portal аз тарафи харидорон чӣ қадар аст?
- OQ-4: Кадом канали recruit самараноктар аст (муаррифӣ vs ассотсиатсияи сохтмончиён)?

## Acceptance criteria

Ин discovery plan иҷрошуда ҳисобида мешавад, вақте ки:
- [ ] ≥10 интервю + ≥3 contextual inquiry + ≥5 артефакт ҷамъ шуд;
- [ ] ҳар гипотеза H1–H7 ҳолати Validated/Invalidated/Inconclusive гирифт, бо ≥1 иқтибоси мустақим;
- [ ] ICP тасдиқ ё тасҳеҳ шуд;
- [ ] [../ASSUMPTIONS.md](../ASSUMPTIONS.md) ва [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) навсозӣ шуданд;
- [ ] пешниҳоди пилот (1–2 ширкат) ба [pilot-plan.md](./pilot-plan.md) дода шуд.

---

### Related documents
- [interview-questions.md](./interview-questions.md) — саволҳо аз рӯи нақш
- [competitor-framework.md](./competitor-framework.md) — таҳлили рақибон
- [market-assumptions.md](./market-assumptions.md) — фарзияҳои бозор
- [pilot-plan.md](./pilot-plan.md) — нақшаи пилот
- [../GLOSSARY.md](../GLOSSARY.md) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · [../DECISIONS.md](../DECISIONS.md)
