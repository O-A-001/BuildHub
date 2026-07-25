# Market Assumptions (TJ / минтақа) — BuildHub

> **Status:** Draft v0.1 · **Last updated:** 2026-07-25 · **Owner:** Product/Research (Assumption) 
> Ин ҳуҷҷат фарзияҳои бозорро (market assumptions) дар бораи Тоҷикистон ва минтақа ҷамъ меорад: андозаи бозор, willingness-to-pay (WTP), забон, инфрасохтори интернет/SMS ва пардохт. 
> **⚠️ Ҳама рақамҳо фарзия мебошанд, на факт.** Ҳар як assumption бо шиноса, эътимод (confidence) ва **тарзи санҷиш** қайд шудааст. Манбаи ягонаи ҳақиқат барои ҳолати расмии assumption → [../ASSUMPTIONS.md](../ASSUMPTIONS.md).

## Contents
- [Purpose](#purpose)
- [Чӣ тавр хондан (формат ва confidence)](#чӣ-тавр-хондан-формат-ва-confidence)
- [1. Андозаи бозор (market size)](#1-андозаи-бозор-market-size)
- [2. Willingness-to-pay (WTP)](#2-willingness-to-pay-wtp)
- [3. Забон (language)](#3-забон-language)
- [4. Инфрасохтори интернет ва дастгоҳ](#4-инфрасохтори-интернет-ва-дастгоҳ)
- [5. SMS / OTP](#5-sms--otp)
- [6. Пардохт ва асъор](#6-пардохт-ва-асъор)
- [7. Рафтори харид ва фурӯш](#7-рафтори-харид-ва-фурӯш)
- [Ҷамъбасти assumption-ҳо ва санҷиш](#ҷамъбасти-assumption-ҳо-ва-санҷиш)
- [Kill criteria (сигналҳои хатарнок)](#kill-criteria-сигналҳои-хатарнок)
- [Open questions](#open-questions)

---

## Purpose

Тасмимҳои маҳсулот ва меъморӣ (масалан: default currency = TJS, i18n = TJ+RU, SMS/OTP барои Customer, offline-tolerance) ба фарзияҳои бозор такя мекунанд. Ин ҳуҷҷат он фарзияҳоро **ошкор** мекунад, то ки:
1. Ҳеҷ тасмим ба "факти хаёлӣ" такя накунад;
2. Ҳар фарзияи хатарнок (assumption бо таъсири баланд + эътимоди паст) **аввал санҷида** шавад (риск-first discovery);
3. Discovery ([discovery-plan.md](./discovery-plan.md)) ва пилот ([pilot-plan.md](./pilot-plan.md)) ба ин фарзияҳо санҷиши мушаххас диҳанд.

## Чӣ тавр хондан (формат ва confidence)

Ҳар assumption формати зерин дорад:
- **ID:** `MA-#` (ба [../ASSUMPTIONS.md](../ASSUMPTIONS.md) пайваст).
- **Изҳорот:** фарзия бо забони содда.
- **Confidence:** 🔴 паст / 🟡 миёна / 🟢 баланд (эътимоди феълӣ, на дилхоҳ).
- **Impact:** таъсир ба тасмим агар нодуруст бошад (Low/Med/High).
- **Тарзи санҷиш:** чӣ тавр тасдиқ/рад мекунем.

**Приоритети санҷиш = Impact × (1 − Confidence).** Аввал фарзияи High-impact + паст-confidence.

---

## 1. Андозаи бозор (market size)

**MA-1 — Шумораи ширкатҳои ҳадаф.** 🔴 Impact: High 
Дар Тоҷикистон шумораи девелоперони фаъоли residential (ICP-и мо, S2) як бозори **тор (niche)** аст — тахминан даҳҳо то якчанд сад ширкат, бо тамаркуз дар Душанбе, Хуҷанд, Бохтар, Кӯлоб. Рақами дақиқ **номаълум**. 
*Санҷиш:* реестри давлатии сохтмон/иҷозатномаҳо, ассотсиатсияи сохтмончиён, тахтаҳои эълони нав-сохтмон (новостройки), шумориши лоиҳаҳои фаъол дар портали фурӯш.

**MA-2 — TAM/SAM/SOM (сохтори тахминӣ, бе рақам).** 🔴 Impact: High 
- **TAM:** ҳамаи ширкатҳои сохтмонӣ + агентиҳо + пудратчиён дар TJ. 
- **SAM:** девелоперони residential/mixed бо ≥1 бинои бисёрошёнаи фаъоли фурӯш (S2+S3). 
- **SOM (реалистӣ барои 12–18 моҳ):** чанд даҳ ширкат дар 1–2 шаҳр. 
*Санҷиш:* рақамҳоро аз MA-1 гир; SOM-ро аз натиҷаи пилот ([pilot-plan.md](./pilot-plan.md)) ва суръати recruit калибр кун. 
> **Assumption:** бозор барои "land grab" хурд аст → стратегияи high-touch (пилот, дастгирии наздик), на self-serve mass-market.

**MA-3 — Афзоиши бозор.** 🟡 Impact: Med 
Сохтмони residential дар Душанбе фаъол аст ва шумораи лоиҳаҳо меафзояд (фарзия аз мушоҳидаи умумӣ). 
*Санҷиш:* оморҳои давлатии сохтмон, шумориши краны/новостройки, interview бо девелоперон дар бораи нақшаҳои 12-моҳа.

## 2. Willingness-to-pay (WTP)

**MA-4 — WTP band (моҳона, per company).** 🔴 Impact: High 
Ширкати миёна (S2) ҳозир аст **маблағи мушаххаси моҳона** барои система пардохт кунад, ки он бо харҷи феълии CRM/1C/муҳосиб-аутсорс мутаносиб аст. Рақами дақиқ **номаълум — бояд аз бозор гирифта шавад**, на аз болои сар гузошта шавад. 
*Санҷиш:* дар interview бипурс "ҳозир барои software/1C/аутсорс чанд медиҳед?" (нигаред [interview-questions.md](./interview-questions.md#owner--соҳиб)), на "чанд медиҳед?". Нархи рақибонро (фарзия) аз [competitor-framework.md](./competitor-framework.md) гир.

**MA-5 — Модели нарх мувофиқтарин.** 🟡 Impact: Med 
Дар бозори TJ модели **per-project** ё **flat моҳона** аз per-seat фаҳмотар ва қобили қабултар аст (девелопер аз рӯи лоиҳа фикр мекунад, на аз рӯи seat). 
*Санҷиш:* дар interview аксуламали respondent ба вариантҳои нарх; муқоиса бо C1 (per-unit) дар [competitor-framework.md](./competitor-framework.md).

**MA-6 — Ҳассосияти нарх (price sensitivity).** 🟡 Impact: Med 
Бозор ба нарх ҳассос аст ва "software = харҷи иловагӣ" фикр мекунад; ROI бояд возеҳ бошад (камтар double-booking, дидани дебиторка). 
*Санҷиш:* interview — оё худ ба худ дар бораи ROI/сарфа гап мезананд ё фақат нарх муҳим аст.

**MA-7 — Буҷа ва тасмимгиранда.** 🟡 Impact: Med 
Қарори харид ба система ба **соҳиб/бунёдгузор** тааллуқ дорад (на IT/менеҷер), ва буҷаи алоҳидаи IT вуҷуд надорад (гипотезаи H7). 
*Санҷиш:* interview бо соҳиб; савол "кӣ ин тасмимро мегирад?".

## 3. Забон (language)

**MA-8 — Забони офисӣ = русӣ (бештар).** 🟡 Impact: High 
Корбарони офисӣ (менеҷер, муҳосиб, PM) бо интерфейси **русӣ** роҳат кор мекунанд; русӣ дар тиҷорат забони кории ғолиб аст. 
*Санҷиш:* interview — бо кадом забон software кор мекунанд; забони шартнома/квитансия.

**MA-9 — Тоҷикӣ барои Customer-facing.** 🟡 Impact: High 
Барои **Customer Portal, public catalog ва SMS/OTP** тоҷикӣ (кириллӣ) арзиши воqеӣ дорад — харидорон (Customer) на ҳама русиро роҳат мехонанд. 
*Санҷиш:* interview бо фурӯш дар бораи забони муоширати харидорон; A/B дар public catalog ҳангоми пилот. 
> **Impact ба тасмим:** i18n = TJ+RU аз аввал (MVP scope). Приоритет: UI-и офисӣ RU-first, Customer-facing TJ+RU. Агар MA-8 рад шавад (офис ҳам TJ мехоҳад) → приоритети тарҷумаи пурраи ERP боло меравад.

**MA-10 — Кириллӣ, на лотинӣ.** 🟢 Impact: Med 
Тоҷикии расмӣ бо алифбои **кириллӣ** навишта мешавад; UTF-8 ҳатмист (мувофиқи FILE RULES). 
*Санҷиш:* мушоҳидаи ҳуҷҷатҳои воqеӣ; ин фарзияи эътимоди баланд аст.

## 4. Инфрасохтори интернет ва дастгоҳ

**MA-11 — Интернети офисӣ кофӣ, вале объект заиф.** 🟡 Impact: High 
Дар офисҳои шаҳрӣ интернети broadband/4G дастрас аст; дар объекти сохтмон (стройка) пайвастшавӣ ноустувор ва бештар мобилӣ (4G/LTE) аст. 
*Санҷиш:* interview LG-7 ([interview-questions.md](./interview-questions.md#мавзӯъҳои-кӯндаланг-cross-cutting)); мушоҳида ҳангоми contextual inquiry. 
> **Impact:** BuildHub Core = web-first (online). Offline-first талаб карда намешавад барои офис. Барои корбарони объект (Foreman) — responsive web/mobile муҳим; offline sync = Open Question, эҳтимол Phase 2 (Flutter).

**MA-12 — Мобилӣ бартарӣ дорад (mobile-heavy).** 🟢 Impact: Med 
Дастрасӣ ба интернет бештар тавассути смартфон аст; бисёр корбарон компютери мизӣ надоранд, махсусан дар объект. 
*Санҷиш:* interview — "аз компютер кор мекунед ё телефон?". 
> **Impact:** Responsive web ҳатмист (MVP scope: "Responsive web"). Customer Portal бояд mobile-first бошад.

**MA-13 — Устувории тавонои барқ/шабака.** 🟡 Impact: Low–Med 
Қатъшавии кӯтоҳи барқ/интернет мумкин аст; система бояд ба session кӯтоҳ бардошт кунад (JWT refresh, retry). 
*Санҷиш:* interview; тасмими техникӣ (idempotency, optimistic locking) аллакай ин хатарро кам мекунад.

## 5. SMS / OTP

**MA-14 — SMS барои Customer auth ҳатмист.** 🟡 Impact: High 
Модели Customer = **phone + OTP** (мувофиқи Auth decision). Ин ба SMS-и боэътимод тавассути операторҳои TJ вобаста аст. 
*Санҷиш:* тадқиқи SMS gateway-ҳо/агрегаторҳои TJ; тестии deliverability ҳангоми пилот.

**MA-15 — Операторҳо ва gateway.** 🔴 Impact: High 
Операторҳои асосӣ (фарзия): **Tcell, Megafon Tajikistan, Babilon-Mobile, ZET-Mobile**. Ирсоли SMS-и оммавӣ/транзаксионӣ шояд ба sender ID ба қайдгирӣ, агрегатори маҳаллӣ, ё маҳдудияти танзимӣ ниёз дошта бошад. Ҷузъиёт **номаълум**. 
*Санҷиш:* тамос бо агрегаторҳо/операторҳо; ҳуҷҷатҳои A2P SMS; латентӣ ва нархи як SMS. 
> **Impact/Риск:** агар SMS ноустувор/гарон бошад, OTP-и Customer заиф мешавад → варианти fallback (масалан WhatsApp/Telegram OTP) ҳамчун Open Question. Ин ба [../08-security/threat-model.md](../08-security/threat-model.md) низ дахл дорад (SMS interception, OTP flooding).

**MA-16 — Нарх ва латентии SMS.** 🟡 Impact: Med 
Нархи як SMS ва латентии таҳвил ба UX-и login ва хароҷоти оперативӣ таъсир мекунад. 
*Санҷиш:* тарифи агрегатор; тести воqеӣ дар пилот (kill signal: OTP >30–60с ё ноил нашавӣ).

## 6. Пардохт ва асъор

**MA-17 — Асъор: TJS асосӣ, USD маъмул.** 🟢 Impact: High 
Пардохти дохилӣ бо **сомонӣ (TJS)**; вале нархи амволи ғайриманқул аксаран бо **USD** муайян/зикр мешавад ва бо TJS пардохт мешавад. Курс аҳамияти калон дорад. 
*Санҷиш:* interview муҳосиб ва фурӯш (нарх бо чӣ асъор?); мушоҳидаи шартномаҳо. 
> **Impact:** Money model = Decimal, currency-aware, default TJS, USD supported (мувофиқи decision). Хатари курс: FX rate барои шартномаи USD → пардохти TJS бояд идорашаванда бошад (Open Question: rate кай сабт мешавад — при брони/шартнома/пардохт?).

**MA-18 — Фарҳанги нақдӣ (cash-heavy).** 🟡 Impact: Med 
Қисми зиёди пардохтҳо нақдӣ ё интиқоли бонкӣ мебошад; receipt (квитансия) муҳим аст. 
*Санҷиш:* interview муҳосиб ("пул бо кадом роҳ меояд?"). 
> **Impact:** Payment records бояд усулҳои гуногун (нақд/интиқол/карт) дастгирӣ кунанд; receipt = feature-и муҳим.

**MA-19 — Пардохти рассрочка (installment) маъмул.** 🟡 Impact: High 
Фурӯши воҳид аксаран бо **рассрочка** (пардохти зинавӣ бидуни ипотека) сурат мегирад; ипотекаи бонкӣ камтар/берун аз MVP. 
*Санҷиш:* interview фурӯш/муҳосиб. 
> **Impact:** Payment schedule = feature-и марказии MVP; дебиторка/просрочка муҳим (гипотезаи H2).

**MA-20 — Интеграцияи пардохти онлайн (Alif/DC/Korti Milli) — signal, на MVP.** 🟡 Impact: Med 
Кошелекҳо/системаҳои маҳаллӣ (Alif Mobi, DC Wallet, Korti Milli, Amonatbonk) мавҷуданд, вале интеграцияи мустақим **берун аз MVP** аст (мувофиқи NOT-IN-MVP: "own payment gateway", "banks"). 
*Санҷиш:* interview — оё харидорон онлайн пардохтро талаб мекунанд ё нақд/интиқол кофист.

## 7. Рафтори харид ва фурӯш

**MA-21 — Фурӯш робита-муҳор (relationship-driven).** 🟡 Impact: Med 
Харид тавассути муоширати шахсӣ (занг, вохӯрӣ, WhatsApp), на self-serve онлайн. Public catalog = канали lead-gen, на канали фурӯши комил. 
*Санҷиш:* interview фурӯш — канали lead ва тарзи бастани фурӯш.

**MA-22 — WhatsApp/Telegram канали асосии муошират.** 🟡 Impact: Med 
Муоширати менеҷер-муштарӣ ва дохилӣ бештар тавассути WhatsApp/Telegram аст. 
*Санҷиш:* interview. 
> **Impact:** notification-ҳо (нигаред [../02-product/notification-matrix.md](../02-product/notification-matrix.md)) бояд ин воqеиятро ба назар гиранд; интеграцияи messenger = Open Question барои оянда.

## Ҷамъбасти assumption-ҳо ва санҷиш

| ID | Изҳорот (кӯтоҳ) | Conf | Impact | Санҷиш (аввалин қадам) |
|---|---|:--:|:--:|---|
| MA-1 | Шумораи девелоперон (niche) | 🔴 | High | Реестр/ассотсиатсия |
| MA-4 | WTP band моҳона | 🔴 | High | Interview "ҳозир чанд медиҳед?" |
| MA-15 | SMS gateway/операторҳо | 🔴 | High | Тамос бо агрегатор; тест дар пилот |
| MA-8 | Забони офис = RU | 🟡 | High | Interview забон |
| MA-9 | Customer-facing = TJ | 🟡 | High | Interview + A/B дар пилот |
| MA-11 | Объект интернет заиф | 🟡 | High | Interview LG-7 + мушоҳида |
| MA-14 | Customer auth = SMS OTP | 🟡 | High | Тести deliverability |
| MA-17 | TJS+USD, курс муҳим | 🟢 | High | Interview муҳосиб; шартнома |
| MA-19 | Рассрочка маъмул | 🟡 | High | Interview фурӯш/муҳосиб |
| MA-2 | TAM/SAM/SOM хурд | 🔴 | High | Аз MA-1 + пилот |
| MA-5 | Нарх per-project/flat | 🟡 | Med | Interview аксуламал |
| MA-12 | Mobile-heavy | 🟢 | Med | Interview дастгоҳ |
| MA-18 | Cash-heavy | 🟡 | Med | Interview муҳосиб |
| MA-20 | Пардохти онлайн = signal | 🟡 | Med | Interview талабот |
| MA-21/22 | Robesh-driven, WhatsApp | 🟡 | Med | Interview фурӯш |

> Ин ҷадвал бо [../ASSUMPTIONS.md](../ASSUMPTIONS.md) ҳамоҳанг мемонад: он ҷо ҳолати расмӣ (Open/Validated/Invalidated) ва масъул нигоҳ дошта мешавад; ин ҷо контексти бозорӣ ва тарзи санҷиш.

## Kill criteria (сигналҳои хатарнок)

Агар яке аз инҳо тасдиқ шавад, тасмими асосӣ бояд аз нав дида шавад:
- **MA-1/MA-2 kill:** агар шумораи ширкатҳои ҳадаф хеле кам бошад (масалан <15–20 реалистӣ) → бозор барои SaaS-и мустақил хурд; positioning ё сегментро тағйир деҳ (шояд агентиҳо, ё бозори минтақавӣ).
- **MA-4 kill:** агар аксарият "барои software пул намедиҳем" гӯянд → модели бизнес зери савол.
- **MA-15 kill:** агар SMS ноустувор/хеле гарон/танзими мушкил бошад → auth-и Customer бояд аз нав тарҳрезӣ шавад (fallback канал).
- **MA-11 kill:** агар корбарони калидӣ асосан офлайн дар объект бошанд ва web кор накунад → приоритети mobile/offline боло меравад (шояд Flutter-ро наздиктар кунад).

## Open questions

- MA-OQ-1: Рақами воqеии девелоперони фаъол дар TJ чанд аст? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- MA-OQ-2: WTP band-и воqеӣ (моҳона) чанд аст?
- MA-OQ-3: Кадом SMS gateway/агрегатор дар TJ боэътимод ва арзон аст? A2P маҳдудият чист?
- MA-OQ-4: Курси USD→TJS кай дар ҷараёни Booking/Contract/Payment сабт мешавад?
- MA-OQ-5: Оё офис интерфейси тоҷикии пурраи ERP-ро талаб мекунад ё RU кофист?
- MA-OQ-6: Оё харидорон онлайн-пардохтро талаб мекунанд ё нақд/интиқол дар MVP кофист?

---

### Related documents
- [discovery-plan.md](./discovery-plan.md) — гипотезаҳо, метод санҷиш
- [interview-questions.md](./interview-questions.md) — саволҳои WTP, забон, инфрасохтор
- [competitor-framework.md](./competitor-framework.md) — нарх ҳамчун фарзия
- [pilot-plan.md](./pilot-plan.md) — санҷиши воqеии SMS/забон/пардохт
- [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · [../08-security/threat-model.md](../08-security/threat-model.md) · [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
