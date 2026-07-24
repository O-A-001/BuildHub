# Pilot Plan (1–2 ширкат) — BuildHub

> **Status:** Draft v0.1 · **Last updated:** 2026-07-25 · **Owner:** Product/Research (Assumption) 
> Нақшаи пилоти BuildHub Core бо 1–2 ширкати воqеӣ: критерияҳои интихоб, онбординг, метрика, exit criteria ва риск. 
> Пилот **пас аз** discovery ([discovery-plan.md](./discovery-plan.md)) ва **дар давоми/пас аз** сохтани MVP-и ҳадди аққал иҷро мешавад. Ин validation-и воqеӣ дар шароити истеҳсолӣ (production) аст, на демо.

## Contents
- [Purpose ва гипотезаи пилот](#purpose-ва-гипотезаи-пилот)
- [Scope (чӣ дар пилот ҳаст ва нест)](#scope-чӣ-дар-пилот-ҳаст-ва-нест)
- [Критерияҳои интихоби ширкат](#критерияҳои-интихоби-ширкат)
- [Модели пилот (paid/free, муддат)](#модели-пилот-paidfree-муддат)
- [Онбординг (onboarding)](#онбординг-onboarding)
- [Метрикаҳо (success metrics)](#метрикаҳо-success-metrics)
- [Exit criteria (success / failure / kill)](#exit-criteria-success--failure--kill)
- [Ҷадвал (timeline)](#ҷадвал-timeline)
- [Модели дастгирӣ ва feedback loop](#модели-дастгирӣ-ва-feedback-loop)
- [Риск ва mitigations](#риск-ва-mitigations)
- [Ҳуқуқ, маълумот ва бехатарӣ](#ҳуқуқ-маълумот-ва-бехатарӣ)
- [Open questions](#open-questions)
- [Acceptance criteria](#acceptance-criteria)

---

## Purpose ва гипотезаи пилот

Пилот ба **як савол** ҷавоб медиҳад: *Оё як ширкати воqеӣ метавонад BuildHub-ро ба ҷои Excel/incumbent барои ҷараёни асосии худ (шахматка → CRM → бронь → шартнома → пардохт) истифода барад ва аз он арзиш бигирад?*

**Гипотезаи асосии пилот (H-Pilot):** агар ширкат воҳидҳо, нарх ва муштариёни худро ба BuildHub ворид кунад, тими фурӯш дар давоми ~4 ҳафта **бронҳо ва пардохтҳои воqеиро** дар система (на дар Excel) идора мекунад ва ба он такя мекунад. 
- *Success signal:* фаъолияти воqеӣ (real bookings/payments) дар система + такрори корбарӣ (retention) + омодагӣ ба пардохт. 
- *Kill signal:* ширкат пас аз онбординг ба Excel бармегардад (shadow spreadsheet).

Ин гипотезаҳои H1–H7-и [discovery-plan.md](./discovery-plan.md)-ро дар амал месанҷад ва фарзияҳои MA-* -и [market-assumptions.md](./market-assumptions.md)-ро (SMS, забон, курс, рассрочка) дар шароити воqеӣ тасдиқ мекунад.

## Scope (чӣ дар пилот ҳаст ва нест)

**Дар доира — ядрои MVP:** Company setup, Users/Roles/Permissions, Property hierarchy (Project→Building→Block→Entrance→Floor→Unit), Unit pricing, Chessboard, CRM (Leads/Clients/Activities), Booking, Discount approval, Contract, Payment schedule/Payments/Receipts, Excel import, Basic dashboard, Notifications, Audit log, TJ+RU, Responsive web. Customer Portal (basic) — **опсионалӣ** дар пилот (агар ширкат омода бошад).

**Берун аз доира:** ҳама чизи NOT-IN-MVP (AI, ecosystem, bank/mortgage integration, advanced accounting), ва анбор агар discovery LG-6-ро паст баҳо диҳад.

> **Assumption:** пеш аз пилот, ядро (chessboard + booking + payment schedule) ба дараҷаи **корношоямии воqеӣ (usable, on real data)** расидааст. Агар не — пилот бармаҳал аст.

## Критерияҳои интихоби ширкат

Мо **1–2 ширкат** мегирем (2 барои муқоиса, вале на бештар — high-touch). Ҳадаф: "design partner", на "мизоҷи миқёсӣ".

**Must-have (ҳатмӣ):**
- Мувофиқ ба ICP (S2 — девелопери миёна: 2–5 лоиҳа, тими фурӯш 3–8, ≥1 бинои фаъоли фурӯш) — нигаред [discovery-plan.md](./discovery-plan.md#сегментҳо-segments).
- **Лоиҳаи фаъоли фурӯш** ҳозир (воҳидҳои воqеӣ дар ҳоли бронь/фурӯш) — то ки маълумоти воqеӣ бошад.
- Соҳиб/тасмимгиранда **шахсан ҳомӣ (champion)** аст ва вақт медиҳад.
- Омодагӣ ба **тағйири раванд** ва додани feedback-и рӯирост.
- Маълумоти феълӣ дар **Excel** (барои санҷиши Excel import).

**Nice-to-have:**
- Ду шаҳри гуногун (Душанбе + Хуҷанд) барои муқоиса.
- Ду профили гуногун: яке "Excel-heavy", дигаре "amoCRM/1C" — барои санҷиши migration аз ду incumbent.
- Омодагӣ ба санҷиши Customer Portal бо харидорони воqеӣ (SMS/OTP — MA-14).

**Red flags (эҳтиёт шав):**
- Ширкати хеле калон/бюрократӣ (sales cycle дароз, тасмим пароканда) — барои пилоти босуръат номувофиқ.
- "Фақат ройгон санҷем" бе champion ва бе омодагии ворид кардани маълумот.
- Талаботи фаврии feature-ҳои NOT-IN-MVP ҳамчун шарт.
- Маълумоти феълии бетартиб, ки ворид кардан ғайриимкон аст.

**Ду ширкат ё як?** 
- *1 ширкат:* тамаркузи амиқтар, дастгирии беҳтар, вале хатари n=1 (натиҷа ба хусусияти ҳамон ширкат вобаста). 
- *2 ширкат:* triangulation, муқоиса, вале сарбории дастгирӣ ду баробар. 
- **Тавсия (фарзия):** 2 ширкат агар манбаъ иҷозат диҳад, вале дуюмӣ бо 1–2 ҳафта таъхир (staggered), то дарсҳои якумӣ татбиқ шаванд.

## Модели пилот (paid/free, муддат)

| Ҷанба | Тавсия (фарзия) | Rationale / trade-off |
|---|---|---|
| Нарх | **Symbolic/discounted paid** (на комилан ройгон) | Пардохт = сигнали воqеии WTP (MA-4). Trade-off: monetary friction метавонад recruit-ро сахт кунад → варианти "ройгон дар пилот, вале ӯҳдадории пардохт пас аз success". Risk: ройгон = commitment паст, feedback заиф. |
| Муддат | **4–8 ҳафта** фаъол | Кофӣ барои дидани сикли booking→payment; на он қадар дароз, ки resource бисӯзад. |
| Ӯҳдадорӣ | Design-partner agreement (кӯтоҳ): вақти онбординг, feedback ҳарҳафтаина, иҷозати истифодаи маълумот (anonymized) | Интизориҳоро возеҳ мекунад; риски "ширкат ғайб мезанад"-ро кам мекунад. |
| Exclusivity | Не | Мо намехоҳем worکflow-и онҳоро гаравгон гирем; онҳо метавонанд Excel-ро параллел нигоҳ доранд (вале мо retention-ро чен мекунем). |

## Онбординг (onboarding)

Ҳадафи онбординг: **Time-to-First-Value (TTFV)** -ро кӯтоҳ кун — то ширкат аввалин бронь/пардохти воqеиро дар система бубинад.

**Марҳилаҳо:**
1. **Kickoff (рӯзи 0):** муайян кардани champion, лоиҳаи пилот, нақшҳо (Owner/Sales/PM/Accountant), интизориҳо ва метрика.
2. **Company & data setup (ҳафтаи 1):**
 - Сохтани Company (tenant), Users, Roles/Permissions (нигаред [../02-product/user-roles.md](../02-product/user-roles.md)).
 - **Excel import** воҳидҳо ва нарх → property hierarchy + chessboard. Ин аввалин санҷиши воqеии Excel import (MVP feature) аст.
 - Санҷиши маълумот: шумораи воҳид, нарх, вазъ мувофиқат мекунад?
3. **Live chessboard (ҳафтаи 1–2):** тими фурӯш chessboard-и воqеиро мебинад; вазъро (озод/бронь/фурӯхта) синхрон мекунад.
4. **Раванди воqеӣ (ҳафтаи 2+):** бронҳои нав, тахфиф ва тасдиқ, шартнома, ҷадвали пардохт ва пардохтҳо **дар система** сабт мешаванд, на дар Excel.
5. **Customer Portal (опсионалӣ, ҳафтаи 3+):** 1–2 харидори воqеӣ тавассути phone+OTP ворид мешаванд (санҷиши MA-14/MA-15 SMS).

**Артефактҳои онбординг:**
- Checklist-и онбординг (per company).
- Роҳнамои кӯтоҳи нақш-муҳор (RU/TJ).
- "Migration map": сутунҳои Excel → майдонҳои BuildHub (feed ба [../05-data/entity-catalog.md](../05-data/entity-catalog.md)).

> **Риски онбординг:** агар Excel-и ширкат хеле бетартиб бошад, import вақти зиёд мегирад ва TTFV дароз мешавад — R-P4.

## Метрикаҳо (success metrics)

Пилот бо "маъқул шуд" чен намешавад, балки бо **рафтор ва натиҷа**. Ҳадафҳо (target) фарзиявӣ мебошанд — пеш аз оғоз бо ширкат мувофиқа карда мешаванд.

### Activation (фаъолшавӣ)
- **TTFV:** аз kickoff то аввалин бронь/пардохти воqеӣ дар система. *Target (фарзия): ≤14 рӯз.*
- % воҳидҳои лоиҳаи пилот, ки воqеан ба система ворид шудаанд. *Target: ≥90%.*

### Adoption / retention (қабул ва такрор)
- **WAU/нақшҳои калидӣ:** фурӯш ва муҳосиб ҳафтае ≥X бор фаъол. *Target: фурӯш ≥4 рӯз/ҳафта.*
- **Бронҳои воqеӣ дар система** дар давоми пилот (адад > 0 ва афзоянда).
- **Payments сабтшуда дар система** (адад > 0).
- **Shadow-Excel ratio:** чӣ қадар корро ҳанӯз дар Excel мекунанд (аз рӯи interview/мушоҳида). *Target: коҳишёбанда.*

### Value (арзиш) — сигналҳои гипотеза
- Ҳодисаҳои **double-booking пешгирӣшуда** (H1) — қиссаҳои воqеӣ.
- Дидани **дебиторка/просрочка** осонтар шуд? (H2) — вақти тайёр кардани рӯйхати қарздорон пеш/баъд.
- **Discount approval** воqеан тавассути система гузашт? (H3) — % тахфифҳои сабтшуда бо тасдиқ.

### Reliability (боэътимодӣ) — production readiness сигнал (на даъво)
- Ягон **cross-tenant data leak** (CRITICAL — нигаред [../08-security/threat-model.md](../08-security/threat-model.md)) — бояд **сифр** бошад.
- Ягон **money/stock invariant violation** (ledger-like, immutable — нигаред [../05-data/invariants.md](../05-data/invariants.md)) — бояд **сифр** бошад.
- Uptime/ошкоршавии bug-и critical дар давоми пилот.
- **OTP deliverability ва латентӣ** (MA-15) — % расида, вақти миёна.

### Satisfaction
- Willingness-to-pay/continue: оё пас аз пилот пардохт/идома медиҳанд?
- Willingness-to-recommend: оё ба ҳамкор тавсия медиҳанд (recruit → пилоти оянда)?

## Exit criteria (success / failure / kill)

Пеш аз оғоз мувофиқа мешавад, то ки натиҷа ба тафсири субъективӣ вобаста набошад.

**✅ Success (пилот муваффақ):**
- Ширкат раванди асосиро (booking→contract→payment) дар система идора мекунад, на дар Excel (shadow-Excel коҳишёбанда/сифр);
- ≥1 нақши калидӣ ҳарҳафта фаъол (retention);
- Бронҳо ва пардохтҳои воqеӣ дар система > 0;
- Сифр cross-tenant leak ва сифр money invariant violation;
- Ширкат омодаи **пардохт/идома** аст (WTP тасдиқ).

**⚠️ Partial (омехта — persevere & fix):**
- Арзиш аён аст, вале қабул нопурра (масалан фурӯш истифода мебарад, муҳосиб не) ё bug-ҳои ислоҳшаванда монеъ шуданд → рӯйхати ислоҳ + давоми кӯтоҳ.

**🛑 Failure / kill:**
- Ширкат пас аз онбординг ба Excel бармегардад ва система-ро тарк мекунад;
- TTFV аз ~4 ҳафта зиёд бе аломати арзиш;
- Ягон **critical**: cross-tenant leak ё money invariant violation → фавран pause, root-cause, пеш аз идома;
- WTP сифр: "истифода мекунем, вале ҳаргиз пул намедиҳем".

> **Қоидаи critical:** ҳама гуна cross-tenant data exposure ё money/ledger violation = **stop-the-line**. Ин ба тасмимҳои асосии multi-tenancy ва money model дахл дорад ва набояд "минбаъд дуруст мешавад" ҳисоб шавад.

## Ҷадвал (timeline)

Ҳафтаҳо нисбӣ (P1 = оғози пилот). Фарзия: ядрои MVP омода.

| Ҳафта | Фаъолият | Milestone |
|---|---|---|
| P0 | Интихоб ва тавофуқи design-partner; муайян кардани метрика/target | Agreement + baseline (вазъи Excel феълӣ) |
| P1 | Company/Users/Roles setup; **Excel import**; тасдиқи маълумот | Chessboard-и воqеӣ зинда |
| P2 | Раванди воqеӣ: бронҳо, тахфиф/тасдиқ, шартнома | Аввалин booking воqеӣ дар система (TTFV) |
| P3 | Payment schedule + пардохтҳо + receipts; dashboard | Аввалин payment воqеӣ; dashboard истифода |
| P3–P4 | Customer Portal (опсионалӣ): phone+OTP бо харидорони воqеӣ | Санҷиши SMS/OTP (MA-15) |
| P4–P6 | Истифодаи муттасил; мушоҳида; ислоҳи bug | Retention/adoption metrics ҷамъ |
| P6–P8 | Ҷамъбаст: metrics vs exit criteria; қарори go/no-go | Pilot report + qaрор |

> Агар 2 ширкат: дуюмӣ бо ~1–2 ҳафта таъхир (staggered), то дарсҳои якумӣ (onboarding, import) татбиқ шаванд.

## Модели дастгирӣ ва feedback loop

- **Ченали мустақим:** гурӯҳи WhatsApp/Telegram бо champion ва нақшҳои калидӣ (мувофиқи MA-22 — канали воqеии муошират).
- **Weekly check-in:** 30–45 дақ ҳарҳафта — чӣ кор кард, чӣ не, кадом Excel ҳанӯз истифода мешавад (shadow-Excel).
- **Bug triage:** critical (cross-tenant/money) = фавран; дигар = приоритизатсия.
- **Сабт:** ҳар feedback → issue + пайванд ба гипотеза/assumption. Дарсҳо → навсозии [../ASSUMPTIONS.md](../ASSUMPTIONS.md), [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md), [../02-product/business-rules.md](../02-product/business-rules.md).
- **In-product signals:** audit_log ([../08-security/threat-model.md](../08-security/threat-model.md) / audit decision) барои дидани фаъолияти воqеӣ (кӣ чӣ кард), на танҳо гуфтаҳо.

## Риск ва mitigations

| # | Риск | Таъсир | Роҳи коҳиш |
|---|---|---|---|
| R-P1 | **Shadow Excel** — ширкат параллел Excel-ро нигоҳ медорад ва пурра намегузарад | Validation-и бардурӯғ | Chen кардани shadow-ratio; сабаби ҳар shadow-usage; TTFV кӯтоҳ |
| R-P2 | **Champion ғайб мезанад** (банд/бетафовут) | Пилот мемирад | Design-partner agreement; ≥2 champion; weekly commitment |
| R-P3 | **n=1 bias** — натиҷа хоси ҳамон ширкат | Хулосаи нодуруст | 2 ширкати гуногун (шаҳр/incumbent); triangulation бо discovery |
| R-P4 | **Excel-и бетартиб** — import вақтхарҷ | TTFV дароз | Migration map; тозакунии пешакӣ; template-и import |
| R-P5 | **Critical bug** дар money/tenant isolation | Эътимод/зарар | Stop-the-line; тести invariant пеш аз пилот; audit_log |
| R-P6 | **SMS/OTP ноил намешавад** (MA-15) | Customer Portal кор намекунад | Тести deliverability пеш аз портал; fallback канал (Open Question) |
| R-P7 | **Feature creep** — ширкат feature-ҳои NOT-IN-MVP талаб мекунад | Scope мешиканад | Scope agreement; "signal" сабт кун, вале иҷро не |
| R-P8 | **Sunk-cost bias** — идомаи пилоти нобарор аз рӯи умед | Исрофи вақт | Exit criteria-и пешакӣ; qaрори go/no-go дар P6–P8 |
| R-P9 | **Курс (FX) noise** — шартномаи USD/пардохти TJS | Хатои пул | Тасмими возеҳ кай rate сабт мешавад (MA-OQ-4); тест бо кейси воqеӣ |

## Ҳуқуқ, маълумот ва бехатарӣ

- **Маълумоти воqеии тиҷорӣ** (муштарӣ, нарх, шартнома) дар пилот истифода мешавад → tenant isolation ва RBAC бояд аз рӯзи 1 кор кунанд (нигаред [../08-security/threat-model.md](../08-security/threat-model.md)).
- Иҷозати истифодаи маълумот барои беҳбудӣ **anonymized** ва бо ризоияти хаттӣ.
- Нусхабардорӣ (backup) ва имкони содироти маълумот (data export) ба ширкат — то ки "lock-in trap" эҳсос накунанд ва боварӣ дошта бошанд.
- Ҳангоми Customer Portal: маълумоти шахсии харидорон (телефон) → минимализатсия ва ҳифз.

## Open questions

- P-OQ-1: Пилот paid бошад ё free? Кадомаш сигнали WTP-и беҳтар медиҳад бе куштани recruit? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- P-OQ-2: 1 ширкат ё 2? Оё resource барои 2-ро high-touch кофист?
- P-OQ-3: Target-ҳои воqеии метрика (TTFV, WAU) чанд бошанд — пеш аз пилот бо ширкат мувофиқа.
- P-OQ-4: Ҳадди аққали ядрои MVP барои пилот кадом аст (chessboard+booking+payment кофист ё contract ҳам ҳатмист)?
- P-OQ-5: Customer Portal дар пилоти аввал ҳаст ё ба пилоти дуюм мемонад?

## Acceptance criteria

Ин пилот "иҷрошуда" ҳисобида мешавад, вақте ки:
- [ ] 1–2 design-partner интихоб ва тавофуқ шуд, бо baseline ва target-и метрика;
- [ ] Онбординг анҷом ёфт: Excel import + chessboard-и воqеӣ зинда;
- [ ] Дар давоми пилот бронҳо ва пардохтҳои воqеӣ дар система сабт шуданд (> 0);
- [ ] Метрикаҳо ҷамъ ва бо exit criteria муқоиса шуданд;
- [ ] Сифр cross-tenant leak ва сифр money invariant violation тасдиқ шуд;
- [ ] Қарори возеҳи **go / persevere / kill** бо далел қабул шуд;
- [ ] Дарсҳо ба [../ASSUMPTIONS.md](../ASSUMPTIONS.md), [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md), [../DECISIONS.md](../DECISIONS.md) ворид шуданд.

---

### Related documents
- [discovery-plan.md](./discovery-plan.md) — гипотезаҳо H1–H7, сегментҳо, ICP
- [market-assumptions.md](./market-assumptions.md) — MA-* (SMS, забон, курс, рассрочка)
- [interview-questions.md](./interview-questions.md) — саволҳо барои feedback loop
- [competitor-framework.md](./competitor-framework.md) — incumbent ки пилот аз он мегузарад
- [../02-product/user-roles.md](../02-product/user-roles.md) · [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · [../05-data/invariants.md](../05-data/invariants.md) · [../08-security/threat-model.md](../08-security/threat-model.md) · [../DECISIONS.md](../DECISIONS.md)
