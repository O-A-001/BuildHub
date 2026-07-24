# Phase 0 — Discovery (Кашфиёт / Исследование)

> Роадмап-марҳилаи сифрум (нол). Пеш аз ягон сатри production-код. Ҳадаф — **тасдиқ ё рад кардани фарзияҳо (validation гипотез)**, на сохтани маҳсулот.
> Санаи ҳуҷҷат: 2026-07-25 · Статус: `active` · Тахминии давомнокӣ: 4–6 ҳафта.

Пайвандҳои марбут:
- Vision → [../00-vision/](../00-vision/)
- Discovery-плани муфассал → [../01-research/discovery-plan.md](../01-research/discovery-plan.md)
- Саволҳои интервью → [../01-research/interview-questions.md](../01-research/interview-questions.md)
- Пилот → [../01-research/pilot-plan.md](../01-research/pilot-plan.md)
- Фарзияҳои бозор → [../01-research/market-assumptions.md](../01-research/market-assumptions.md)
- Competitor framework → [../01-research/competitor-framework.md](../01-research/competitor-framework.md)
- Assumptions (глобалӣ) → [../ASSUMPTIONS.md](../ASSUMPTIONS.md)
- Open Questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Objective (Ҳадаф)

Тасдиқ кардани он, ки **BuildHub Core** (марҳилаи 1) масъалаи воқеӣ ва дарднокеро (боль клиента) барои ширкатҳои сохтмонӣ ва девелоперони Тоҷикистон ҳал мекунад, ва ин ки онҳо ҳозиранд барои он пул диҳанд — **пеш аз** он ки ба сохтани платформаи гарон сармоягузорӣ кунем.

Натиҷаи муваффақ = ҷавоби асосноки «идома медиҳем / қатъ мекунем / pivot» (go / no-go / pivot) бо далелҳои сифрӣ ва миқдорӣ, на бо тахмин.

Се савол, ки Discovery бояд ба онҳо ҷавоб диҳад:
1. **Problem-fit** — оё раванди фурӯш/шахматка/CRM-и ҳозираи ширкатҳо воқеан вайрон аст (Excel + WhatsApp + дафтар)? Дарди аз ҳама шадид дар куҷост?
2. **Solution-fit** — оё модели пешниҳодшудаи домен (Project→Building→Block→Entrance→Floor→Unit, Booking≠Contract≠Sale) ба воқеияти корӣ мувофиқ аст?
3. **Willingness-to-pay** — оё лоақал 3 ширкат ҳозиранд design-partner шаванд ва барои MVP пул/уҳдадорӣ диҳанд?

---

## 2. Scope (Доираи кор)

Discovery = **research + interviews + pilot readiness + фарзия-валидатсия**. Доираи амал:

| # | Блоки кор | Мазмун |
|---|-----------|--------|
| S1 | Problem discovery interviews | 10–15 интервью бо нақшҳои гуногун (директор, фурӯш, маркетинг, бухгалтер, харидор) |
| S2 | Process mapping | Харитаи раванди «as-is» фурӯш аз Lead то Contract/Payment дар 3–5 ширкат |
| S3 | Artifact collection | Ҷамъоварии Excel-шахматкаҳо, шаблонҳои шартнома, ҷадвали пардохт, прайс-лист (намунаҳои воқеӣ) |
| S4 | Competitor / substitute scan | Таҳлили алтернативаҳо: Excel, 1С, Bitrix24, Profitbase, macro-CRM-ҳо |
| S5 | Hypothesis validation | Санҷиши рӯйхати фарзияҳо (поён §12) бо метрика ва criterion |
| S6 | Domain model check | Санҷиши истилоҳот/иерархия бо клиентҳои воқеӣ ([../GLOSSARY.md](../GLOSSARY.md)) |
| S7 | Pilot recruitment | Ҷалби 2–3 design-partner барои марҳилаи баъдӣ |
| S8 | Concept test | Санҷиши prototype-и паст-fidelity (clickable/Figma ё коғазӣ) — бе backend |

---

## 3. Out of scope (Берун аз доира)

Дар Discovery **ҳаргиз** ин корҳо иҷро намешаванд:

- ❌ Ягон production backend/frontend код (Django/DRF/Next.js). Танҳо throwaway prototype иҷозат аст.
- ❌ Database schema-и ниҳоӣ, migration, деплой. → ниг. [../05-data/migration-strategy.md](../05-data/migration-strategy.md) (марҳилаи баъд).
- ❌ Инфрасохтор, CI/CD, S3/MinIO setup → [../10-infrastructure/](../10-infrastructure/).
- ❌ Тарҳрезии ниҳоии API/эндпоинтҳо → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md).
- ❌ Ҳама чизи NOT-MVP: AI, ecosystem/marketplace, банкҳо, ипотека, суғурта, микросервисҳо, BIM, blockchain.
- ❌ Тасмимҳои техникии қатъӣ (онҳо аллакай дар [../DECISIONS.md](../DECISIONS.md) qайд шудаанд — Discovery онҳоро **зери шубҳа** мегирад, аммо тағйир намедиҳад).
- ❌ Ба кор гирифтани команда/scaling — фақат discovery-команда (2–3 нафар).

---

## 4. Dependencies (Вобастагиҳо)

| Вобастагӣ | Ҳолат | Эзоҳ |
|-----------|-------|------|
| Дастрасӣ ба 3–5 ширкати сохтмонӣ | **Blocking** | Бе интервью-объект Discovery иҷро намешавад → Open Question [OQ-D01] |
| Vision-и тасдиқшуда | Ready | [../00-vision/](../00-vision/) |
| Discovery-плани базавӣ | Ready | [../01-research/discovery-plan.md](../01-research/discovery-plan.md) |
| Interview guide/скрипт | Ready | [../01-research/interview-questions.md](../01-research/interview-questions.md) |
| Забон: тоҷикӣ + русӣ барои интервью | Ready | Модератор дузабона лозим |
| NDA/розигии сабти интервью | **Needed** | Ҳуқуқӣ — пеш аз сабт |
| Абзорҳо: Figma/Miro, Notion/Sheets, диктофон | Needed | Low-cost |

**Downstream** (кӣ ба Discovery вобаста аст): Phase 1 (Foundation/Core) наметавонад оғоз шавад то Definition of Done-и Phase 0 (§13) баста нашавад.

---

## 5. Deliverables (Натиҷаҳо/Артефактҳо)

| ID | Артефакт | Куҷо нигоҳ дошта мешавад |
|----|----------|--------------------------|
| D1 | **Interview synthesis report** — findings, quotes, pain ranking | [../01-research/](../01-research/) |
| D2 | **As-is process map** (Lead→Contract→Payment) диаграмма | [../01-research/](../01-research/) + [../diagrams/](../diagrams/) |
| D3 | **Hypothesis validation matrix** — ҳар фарзия: тасдиқ/рад/номаълум | ин файл §12 + [../ASSUMPTIONS.md](../ASSUMPTIONS.md) |
| D4 | **Domain terminology validation** — тасдиқи GLOSSARY бо воқеият | навсозии [../GLOSSARY.md](../GLOSSARY.md) |
| D5 | **Competitor/substitute matrix** | [../01-research/competitor-framework.md](../01-research/competitor-framework.md) |
| D6 | **Pilot partner shortlist + LOI/уҳдадорӣ** | [../01-research/pilot-plan.md](../01-research/pilot-plan.md) |
| D7 | **Concept test results** (prototype feedback) | [../01-research/](../01-research/) |
| D8 | **Go/No-go/Pivot decision memo** | навсозии [../DECISIONS.md](../DECISIONS.md) + [../14-decisions/](../14-decisions/) |
| D9 | **Updated Open Questions** (кушода/басташуда) | [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) |

---

## 6. Database changes (Тағйироти базаи додаҳо)

**Ҳеҷ.** Phase 0 ягон схемаи PostgreSQL, table, migration ё `company_id` тенант-модел намесозад.

Танҳо иҷозат: **research-repository** (масалан Airtable/Google Sheets/Notion) барои сабти:
- Рӯйхати ширкатҳо ва статуси интервью (research CRM, на product data);
- Артефактҳои ҷамъшуда (Excel-шахматка намунаҳо);
- Ин **берун аз** архитектураи product аст, tenant-isolation ба он дахл надорад.

> Тарҳи ниҳоии data-model → [../05-data/data-model-overview.md](../05-data/data-model-overview.md) (Phase 1+). Multi-tenancy (shared DB + shared schema, `company_id` дар ҳар сатр) → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md).

---

## 7. APIs

**Ҳеҷ product API** дар ин марҳила сохта намешавад. `/api/v1/` эҷод намешавад.

Истиснои иҷозатдодашуда: истифодаи API-и third-party танҳо барои research-абзорҳо (masalan Typeform/Figma export) — ин ба [../06-api/api-principles.md](../06-api/api-principles.md) тобеъ нест.

---

## 8. Screens (Экранҳо)

Ягон экрани production сохта намешавад. Иҷозат — **throwaway prototype** (low/mid-fidelity):

| Prototype-экран | Ҳадафи санҷиш | Fidelity |
|-----------------|---------------|----------|
| Chessboard (шахматка) view | оё намоиши Building→Entrance→Floor→Unit бо ранги статус фаҳмо аст? | mid (Figma clickable) |
| Unit card + status | оё истилоҳ Booking/Contract/Sale ба корбар равшан аст? | mid |
| Lead → Client → Booking flow | оё воронка/ҳолатҳо ба раванди воқеӣ мувофиқ? | low (paper/Figma) |
| Basic dashboard | кадом 3–5 метрика барои директор муҳиманд? | low (mock) |

- Prototype **бе backend, бе auth, бе real data**.
- Барандаи ниҳоии frontend → [../09-frontend/](../09-frontend/) (Phase 1+).
- Design-system ва token дар ин марҳила **сохта намешаванд** — фақат sketch.

---

## 9. Security (Амният)

Гарчанде product-код нест, Discovery бо **маълумоти ҳассоси шахсӣ ва тиҷоратӣ** кор мекунад (PII харидорон, нархҳо, шартномаҳо).

Талаботи ҳатмӣ:
- **Розигӣ (consent) + NDA** пеш аз сабти интервью ё гирифтани Excel-и воқеӣ.
- **Анонимизатсия (обезличивание)** — дар синтез-ҳисобот номҳои шахсӣ/ширкат бо код иваз шаванд (Company A, Client #12).
- **Минимизатсияи додаҳо** — фақат он чи барои таҳлил лозим аст ҷамъ карда шавад; рақами телефон/паспорт лозим нест.
- **Нигоҳдории бехатар** — research-репозиторий бо дастрасии маҳдуд (танҳо discovery-команда), 2FA.
- **Ҳазфи додаҳо** баъди Discovery — намунаҳои воқеии Excel/шартнома нест карда шаванд, агар partner тавофуқ накарда бошад.

> Ин ба принсипҳои глобалӣ мувофиқ аст: [../08-security/data-protection.md](../08-security/data-protection.md), [../08-security/security-overview.md](../08-security/security-overview.md). Threat-model-и product → [../08-security/threat-model.md](../08-security/threat-model.md) (Phase 1+; агар нест — Open Question).

---

## 10. Tests (Санҷишҳо)

Дар Phase 0 «test» = **валидатсияи фарзия ва research quality**, на unit/integration test.

| Test-намуд | Мазмун | Меъёр |
|------------|--------|-------|
| Interview coverage | лоақал 10 интервью, ≥3 нақш | quota пур шуд |
| Saturation check | findings такрор мешаванд, чизи нав кам | 2 интервьюи охирин ≤10% insight нав |
| Concept test | ≥5 корбар prototype-ро санҷиданд | task success ≥70% бе роҳнамоӣ |
| Terminology test | оё корбарон истилоҳро дуруст мефаҳманд | ≥80% Booking≠Contract-ро дуруст мегӯянд |
| Pricing test | savol-и willingness-to-pay | ≥3 «ҳа, пул медиҳам» |
| Triangulation | ҳар finding аз ≥2 манбаъ тасдиқ | bias кам |

Product test-strategy (unit/e2e/coverage) → [../11-quality/](../11-quality/) (Phase 1+).

---

## 11. Acceptance criteria (Меъёрҳои қабул)

Phase 0 қабулшуда ҳисобида мешавад, агар **ҳама** зерин иҷро шаванд:

- [ ] ≥10 интервьюи баландсифат гузаронида ва синтез шуд (D1).
- [ ] Раванди «as-is» Lead→Contract→Payment барои ≥3 ширкат харита шуд (D2).
- [ ] Ҳар фарзияи §12 статуси возеҳ дорад: `confirmed` / `rejected` / `inconclusive` (D3).
- [ ] Истилоҳоти калидӣ (Lead/Client/Customer, Booking/Contract/Sale, иерархия) бо воқеият тасдиқ ё ислоҳ шуд (D4).
- [ ] Матрисаи competitor/substitute пур шуд (D5).
- [ ] ≥2 design-partner бо уҳдадории хаттӣ/LOI ҷалб шуд (D6).
- [ ] Concept test натиҷа дод: task success ≥70% (D7).
- [ ] Memo-и Go/No-go/Pivot бо далел навишта ва дар DECISIONS сабт шуд (D8).
- [ ] OPEN_QUESTIONS навсозӣ шуд — саволҳои блокгар ҳал ё escalate шуданд (D9).

---

## 12. Hypothesis validation — фарзияҳо (ядрои Discovery)

Ҳар фарзия бо **criterion**-и қобили санҷиш. Ин ҷадвал = артефакти асосии D3.

| ID | Фарзия (Hypothesis) | Меъёри тасдиқ (validation criterion) | Метод | Статус |
|----|---------------------|--------------------------------------|-------|--------|
| H1 | Ширкатҳо шахматкаро дар Excel идора мекунанд ва ин хатогӣ/дубляж меорад | ≥70% интервью-объект Excel + дарди дубляж/версия зикр мекунанд | Interview S1/S2 | ⬜ pending |
| H2 | «Double-booking» (як Unit ба ду харидор) мушкили воқеӣ аст | ≥3 ширкат ҳодисаи воқеӣ нақл мекунанд | Interview | ⬜ |
| H3 | Иерархияи Project→Building→Block→Entrance→Floor→Unit ба воқеият мувофиқ аст | ≥80% бе ислоҳи ҷиддӣ тасдиқ мекунанд | Domain check S6 | ⬜ |
| H4 | Фарқияти Booking/Contract/Sale барои корбар маънодор аст | ≥80% дар concept test дуруст ҷудо мекунанд | Concept test S8 | ⬜ |
| H5 | Approval-и discount раванди дарднок ва ғайрирасмӣ аст | ≥5 объект jараёни тасдиқи тахфифро мушкил мешуморанд | Interview | ⬜ |
| H6 | Customer Portal (харидор нақшаи пардохти худро мебинад) арзиш меорад | ≥50% харидорон/фурӯшандаҳо талаб мекунанд | Interview + concept | ⬜ |
| H7 | Ширкатҳо барои чунин система пул медиҳанд (willingness-to-pay) | ≥3 «ҳа» + ≥2 LOI | Pricing test S5 | ⬜ |
| H8 | Забони TJ+RU кофист (забони дигар MVP-ро блок намекунад) | ≤1 объект забони сеюмро талаби ҳатмӣ мешуморад | Interview | ⬜ |
| H9 | Excel-import критикист барои onboarding (миграцияи додаҳои мавҷуда) | ≥60% онро шарти воридшавӣ мешуморанд | Interview | ⬜ |

> Фарзияҳои рад/тасдиқшуда ба [../ASSUMPTIONS.md](../ASSUMPTIONS.md) ва ҳангоми зарурат [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) кӯчонида мешаванд.

Ҳар як **тасмим дар бораи метод** rationale/trade-off/risk/alternative дорад:

- **Тасмим: interview + concept test, на survey васеъ.**
  - *Rationale:* бозори ниша (ширкатҳои сохтмонии ТҶ) хурд аст; чуқурии сифрӣ > паҳнои миқдорӣ.
  - *Trade-off:* натиҷа statistically significant нест; bias-и интихоб имконпазир.
  - *Risk:* n-и хурд метавонад ба хулосаи нодуруст барад → mitigation: triangulation аз ≥2 манбаъ.
  - *Alternative:* survey-и калон рад шуд — response rate паст ва depth намедиҳад дар ин ниша.

- **Тасмим: throwaway prototype, на MVP-и воқеӣ барои санҷиш.**
  - *Rationale:* фарзияро арзон ва зуд месанҷад бе сармояи муҳандисӣ.
  - *Trade-off:* prototype рафтори воқеии performance/edge-case-ро нишон намедиҳад.
  - *Risk:* фикри «муҳандисӣ карда шуд» — mitigation: возеҳ throwaway эълон кардан.
  - *Alternative:* сохтани MVP-и воқеӣ рад шуд — гарон ва пеш аз validation хатарнок.

---

## 13. Definition of Done (Таърифи анҷом)

Phase 0 **тамом** аст, вақте ки:

1. Ҳама Acceptance criteria (§11) сабз ✅.
2. Ҳама 9 фарзия (§12) статуси ниҳоӣ доранд (ҳеҷ `pending`).
3. Артефактҳои D1–D9 сохта ва дар ҷои дурусти репозиторий ҷойгир шуданд.
4. Memo-и **Go / No-go / Pivot** имзо ва дар [../DECISIONS.md](../DECISIONS.md) сабт шуд.
5. Ба Phase 1 (Foundation/Core) «handoff pack» омода: pain-priority list, validated domain glossary, pilot-partner-ҳо, MVP-scope-и ислоҳшуда.
6. Ҳама research-PII мутобиқи §9 архив/ҳазф шуд.

> Агар натиҷа **No-go** ё **Pivot** бошад — ин ҳам муваффақияти Discovery аст: сарфаи хароҷоти сохтани маҳсулоти нодуруст.

---

## 14. Risks (Хатарҳо)

| ID | Хатар | Эҳтимол | Таъсир | Mitigation |
|----|-------|---------|--------|------------|
| R1 | Дастрасӣ ба ширкатҳо нест/суст | Middle | High (блокгар) | Пешакӣ ҷалб, шабакаи шахсӣ, ҳавасмандӣ барои интервью |
| R2 | Confirmation bias — фақат гӯш кардани он чи мехоҳем | Middle | High | Скрипти сохтории интервью, savol-и кушода, модератори холис |
| R3 | Объектҳо willingness-to-pay-ро аз рӯи адаб муболиға мекунанд | High | Middle | LOI/уҳдадории воқеӣ талаб кардан, на «шояд» |
| R4 | Prototype хеле сайқалёфта → фикри тайёр будани маҳсулот | Low | Middle | Fidelity-и паст, эълони throwaway |
| R5 | Sample-и якранг (танҳо ширкатҳои калон) | Middle | Middle | Segmentation: хурд/миёна/калон, минтақа гуногун |
| R6 | Domain-model нодуруст тасдиқ (H3/H4) вале дар код қатӣ шуда | Middle | High | Барвақт санҷидан, GLOSSARY-ро зинда нигоҳ доштан |
| R7 | Scope creep — оғози код дар миёни Discovery | Middle | High | Out-of-scope (§3) қатъӣ, gate-и DoD |
| R8 | Мушкили ҳуқуқӣ/PII ҳангоми ҷамъи Excel воқеӣ | Low | High | NDA + анонимизатсия + минимизатсия (§9) |

> Хатарҳои сатҳи product/security → [../08-security/](../08-security/). Ин ҷадвал танҳо хатарҳои марҳилаи Discovery-ро дар бар мегирад.

---

## 15. Releases — тақсим ба релизҳои хурд (итератсияҳо)

Discovery ба 4 sprint-и хурд (spnot-release) тақсим мешавад. Ҳар кадом натиҷаи қобили санҷиш дорад.

### R0.1 — Setup & recruitment (Ҳафтаи 1)
- Омодасозии абзорҳо (Figma/Miro/Sheets, диктофон, NDA-шаблон).
- Тасдиқи interview guide → [../01-research/interview-questions.md](../01-research/interview-questions.md).
- Ҷалб ва банақшагирии ≥10 интервью.
- **Exit:** тақвими интервью пур, NDA тайёр. (Аз R1 §Dependency)

### R0.2 — Problem discovery (Ҳафтаи 2–3)
- Гузаронидани интервью S1, харитаи process S2, ҷамъи артефакт S3.
- Санҷиши H1, H2, H5, H8, H9.
- **Exit:** synthesis-и аввалия (D1), process-map draft (D2), saturation-check оғоз.

### R0.3 — Solution & concept test (Ҳафтаи 3–4)
- Сохтани throwaway prototype (§8), гузаронидани concept test S8.
- Санҷиши H3, H4, H6 (domain-model + terminology + portal).
- Санҷиши competitor S4 → D5.
- **Exit:** concept-test натиҷа (D7), тасдиқи GLOSSARY (D4).

### R0.4 — Validation & decision (Ҳафтаи 5–6)
- Pricing/willingness test S5 → H7; ҷалби LOI аз pilot-partner S7 → D6.
- Пур кардани hypothesis-matrix ниҳоӣ (D3).
- Навиштани Go/No-go/Pivot memo (D8) + навсозии OPEN_QUESTIONS (D9).
- **Exit / DoD gate:** §13 пурра.

| Release | Ҳафта | Ҳадафи асосӣ | Фарзияҳо |
|---------|-------|--------------|----------|
| R0.1 | 1 | Setup + recruitment | — |
| R0.2 | 2–3 | Problem discovery | H1,H2,H5,H8,H9 |
| R0.3 | 3–4 | Solution + concept | H3,H4,H6 |
| R0.4 | 5–6 | Validation + decision | H7 (+ ҳама ниҳоӣ) |

---

## 16. Open questions (Саволҳои кушода)

Инҳо ба [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) сабт мешаванд (агар аллакай набошанд):

- **[OQ-D01]** Оё дастрасии кофӣ ба 3–5 ширкати сохтмонӣ барои интервью таъмин аст? (blocking-и R0.1)
- **[OQ-D02]** Сегменти асосии ҳадаф — девелопери калон ё ширкати хурди сохтмонӣ? (ба MVP-scope таъсир мекунад)
- **[OQ-D03]** Оё Customer Portal (H6) дар MVP лозим аст ё ба Phase 2 гузарад? — вобаста ба натиҷаи Discovery.
- **[OQ-D04]** Меъёри миқдории «Go» дақиқ чист (масалан ≥N LOI, ≥$X)? — бо stakeholder тасдиқ шавад.
- **[OQ-D05]** Оё намунаҳои Excel-шахматкаи воқеиро ширкатҳо (H9) медиҳанд ё маҳрамият монеъ мешавад?

> Assumption: давомнокии 4–6 ҳафта ва n=10–15 интервью **тахмин** аст, на факти тасдиқшуда — метавонад вобаста ба R1 тағйир ёбад.
