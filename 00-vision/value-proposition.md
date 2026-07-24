# BuildHub — Value Proposition (Арзиши пешниҳодӣ)

> Ин ҷо арзиши воқеӣ аз рӯи персона (пеш аз / баъд аз) ва тафовут аз рақибон муайян мешавад.
> Мушкилот → [problem-statement.md](problem-statement.md) · Дурнамо → [product-vision.md](product-vision.md)
> Роҳҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md)

---

## 1. Purpose (Мақсади ҳуҷҷат)

Ин ҳуҷҷат нишон медиҳад, ки BuildHub барои **ҳар як персона** чӣ арзиши мушаххас меоварад — на "хуб мешавад", балки "пеш аз чӣ буд, баъд аз чӣ мешавад". Он ҳамчун асос барои messaging (фурӯш/маркетинг), prioritization-и feature ва санҷиши он хизмат мекунад, ки оё ҳар персона сабаби равшани истифода дорад. Ҳар арзиш ба мушкилоти реша (P1–P6 дар [problem-statement.md](problem-statement.md)) ва ба ваъдаи асосӣ ([product-vision.md](product-vision.md) §3) пайваст мешавад.

## 2. Core value statement (Изҳороти арзиши марказӣ)

> **BuildHub тамоми давраи фурӯши амволи ғайриманқулро — Lead → Client → Booking → Contract → Payment → Handover — ба як манбаи ягонаи ҳақиқат табдил медиҳад, ки шаффоф, назоратшаванда ва ба домейни TJ/CIS мутобиқ аст.**

Формулаи арзиш барои ҳар персона: **[персона] метавонад [натиҷа] бидуни [дарди кӯҳна], зеро [қобилияти BuildHub].**

## 3. Value by persona (Арзиш аз рӯи персона)

Ҳар ҷадвал: **Пеш аз (Excel/WhatsApp) → Баъд аз (BuildHub) → Арзиши ченшаванда**, бо истинод ба мушкилоти реша.

### 3.1 Owner / Director (соҳиб / директор)
**Кор:** қарори стратегӣ, назорати умумии фурӯш ва пул.

| Пеш аз | Баъд аз | Мушкилоти ҳалшуда |
|--------|---------|--------------------|
| Ба ҳисоботи дастии Excel интизор мешавад, маълумот кӯҳна | Dashboard-и real-time: воронка, бронь, пардохт, қарз | P5 |
| Намедонад чанд Lead гум шуд | Conversion funnel ченшаванда (Lead→Client→Sale) | P2 |
| Пул дар куҷост — норавшан | Ҳолати пардохт ва overdue дар як намуд | P4 |

- **Value statement:** Owner метавонад ҳолати воқеии бизнесро дар вақти воқеӣ бинад, бидуни интизории ҳисоботи дастӣ, зеро BuildHub маълумоти фурӯш ва пардохтро дар як dashboard ҷамъ мекунад.
- **North-star пайванд:** GMV managed on platform → [product-vision.md](product-vision.md) §4.

### 3.2 Sales Manager (менеҷери фурӯш)
**Кор:** кор бо Lead/Client, бронькунӣ, пешбурди фурӯш.

| Пеш аз | Баъд аз | Мушкилоти ҳалшуда |
|--------|---------|--------------------|
| Lead дар WhatsApp/хотира гум мешавад | CRM бо Activity ва пайгирӣ (follow-up reminders) | P2 |
| Double-booking баъд кашф мешавад | Booking бо qulфи системавӣ — double-booking = 0 | P3 |
| Кор бо чанд Excel, версияҳои гуногун | Як Chessboard (шахматка)-и ягона, real-time | P1 |
| Тахфифро ғайрирасмӣ медиҳад | Discount approval workflow-и расмӣ | назорати P4 |

- **Value statement:** Sales Manager метавонад як Unit-ро бо кафолати набудани double-booking бронь кунад ва ягон Lead-ро гум накунад, зеро BuildHub Booking-ро бо concurrency lock идора мекунад ва воронкаро пайгирӣ мекунад.
- **Пайванд:** [../02-product/business-rules.md](../02-product/business-rules.md) (booking/discount rules).

### 3.3 Project Manager (PM)
**Кор:** ҳамоҳангсозии объект, пайвасти фурӯш бо иҷро.

| Пеш аз | Баъд аз | Мушкилоти ҳалшуда |
|--------|---------|--------------------|
| Маълумоти объект пароканда | Иерархияи ягона: Project → Building → … → Unit | P1 |
| Ҳолати Unit-ҳо норавшан | Chessboard бо ҳолати ҳар Unit (free/booked/sold) | P1, P5 |
| Ҳамоҳангсозӣ дастӣ | Notifications ва audit log-и марказӣ | P5 |

- **Value statement:** PM метавонад ҳолати ҳамаи объектҳо ва Unit-ҳоро дар як иерархияи сохторӣ бинад, зеро BuildHub домейни амволи ғайриманқулро расман моделсозӣ мекунад.
- **Эзоҳ:** пайвасти пурра ба прогресси майдон (construction progress) дар **Phase 2 — Operations** меояд, на MVP.

### 3.4 Foreman (прораб / бригадир)
**Кор:** иҷрои корҳо дар майдони сохтмон (site).

| Пеш аз | Баъд аз (Phase 2) | Мушкилоти ҳалшуда |
|--------|--------------------|--------------------|
| Прогресс дар коғаз/WhatsApp | Гузориши прогресс ба система, пайваст ба Unit/Building | P5 |
| Фурӯш аз воқеияти майдон ҷудо | Owner прогресси ҳақиқиро дар баrobari фурӯш мебинад | P5 |

- **Value statement (Phase 2):** Foreman метавонад прогресси воқеии сохтмонро сабт кунад, ки бевосита ба фурӯш ва dashboard-и Owner пайваст мешавад.
- **Ҳушдор (scope):** Foreman дар **MVP персонаи асосӣ нест** — арзиши пурраи ӯ дар Phase 2 (Operations) фаъол мешавад. Дар MVP ба таври минималӣ (read-only ё маҳдуд) дида мешавад. Ниг. [product-vision.md](product-vision.md) §5.

### 3.5 Accountant (муҳосиб)
**Кор:** сабт ва оштии пардохтҳо (payment reconciliation).

| Пеш аз | Баъд аз | Мушкилоти ҳалшуда |
|--------|---------|--------------------|
| Пардохтҳо дар дафтар/Excel-и алоҳида | Payment ба Contract ва Payment schedule пайваст | P4 |
| Оштӣ дастӣ, хатои ҳисоб | Сабтҳои ledger-like, immutable; ислоҳ = reversal (сторно) | P4 |
| Квитансия дастӣ | Receipt (квитансия) аз система | P4 |
| Пул бо float, хатои курс | Decimal, currency-aware (TJS default, USD) | P4 |

- **Value statement:** Accountant метавонад ба дурустии ҳисобот бовар кунад ва оштиро осон гузаронад, зеро BuildHub пардохтҳоро ledger-like ва immutable нигоҳ медорад ва ислоҳ танҳо бо reversal (сторно) — на таҳрири хомӯш — иҷро мешавад.
- **Пайванд:** invariants → [../05-data/invariants.md](../05-data/invariants.md); status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 3.6 Customer (харидор бо portal access)
**Кор:** дидани ҳолати объект ва графики пардохти худ. (Customer = Client-е ки харид/брон кард ва portal дорад → [../GLOSSARY.md](../GLOSSARY.md).)

| Пеш аз | Баъд аз | Мушкилоти ҳалшуда |
|--------|---------|--------------------|
| Ҳар савол — занг ба менеҷер | Customer Portal: ҳолати объект, графики пардохт | P6 |
| Норавшании пардохт | Payment schedule ва Receipt-ҳои худро мебинад | P6, P4 |
| Ноаниқии прогресс | Ҳолати объект (basic) дар portal | P6 |

- **Value statement:** Customer метавонад графики пардохт ва ҳолати объекти худро мустақил бинад, бидуни занг ба менеҷер, зеро BuildHub Customer Portal-и амни ба он Client маҳдудшударо (own-record scope) фароҳам меоварад.
- **Ҳушдор (scope):** Customer Portal дар MVP **basic** аст; функсияи васеъ дар марҳилаҳои баъдӣ.

## 4. Value summary matrix (Ҷамъбасти арзиш)

| Персона | Дарди асосӣ (P#) | Арзиши калидӣ | Марҳила |
|---------|-------------------|----------------|---------|
| Owner | P5, P4 | Real-time dashboard, назорати пул | Phase 1 |
| Sales Manager | P2, P3, P1 | CRM, no double-booking, chessboard | Phase 1 |
| PM | P1, P5 | Иерархияи объект, ҳолати Unit | Phase 1 (пурра дар P2) |
| Foreman | P5 | Прогресси майдон → фурӯш | **Phase 2** |
| Accountant | P4 | Ledger-like payment, сторно | Phase 1 |
| Customer | P6 | Portal: пардохт ва ҳолати объект | Phase 1 (basic) |

## 5. Differentiation from competitors (Тафовут аз рақибон)

Мо BuildHub-ро дар муқобили се алтернатива позитсия мекунем:

| Меъёр | Excel + WhatsApp | Generic CRM | ERP-и калон (1C/SAP) | **BuildHub** |
|-------|------------------|-------------|----------------------|--------------|
| Домейни амлок (Project→…→Unit, Chessboard) | Не | Не (бояд сохт) | Қисман, мураккаб | **Ҳа, native** |
| Booking бо concurrency lock | Не | Заиф | Ҳа, вале вазнин | **Ҳа** |
| Payment ledger-like + сторно | Не | Не | Ҳа | **Ҳа** |
| Localization TJ + RU | — | Одатан не | Кам | **Ҳа** |
| Customer Portal | Не | Кам | Кам | **Ҳа (basic)** |
| Онбординг ва нарх барои SMB TJ/CIS | Ройгон вале вайрон | Осон вале ноком | Гарон, вазнин | **Мутобиқ, домейнӣ** |
| Multi-tenant SaaS | — | Ҳа | Одатан не | **Ҳа** |

- **Тафовути марказӣ:** BuildHub на "CRM-и дигар" ва на "ERP-и вазнин" аст — балки **системаи домейнии фурӯши амволи ғайриманқул барои бозори TJ/CIS**, ки Chessboard, Booking, Payment schedule ва localization-ро аз рӯзи аввал мефаҳмад.

> **Positioning statement:** "Барои девелоперони TJ/CIS, ки бо Excel ва WhatsApp фурӯшро идора мекунанд, BuildHub системаи ягонаест, ки Lead-ро гум намекунад, double-booking-ро пешгирӣ мекунад ва пулро назорат мекунад — бар хилофи CRM-и универсалӣ ё ERP-и вазнин, он ба домейни амлок ва забони маҳаллӣ мутобиқ аст."

> **Rationale/trade-off/risk/alternative:**
> - **Rationale:** Тафовут аз рӯи домейн + localization устувортар аз тафовут аз рӯи нарх ё feature аст.
> - **Trade-off:** Focus ба TJ/CIS бозори аввалро маҳдуд мекунад (vs global).
> - **Risk:** Рақиби маҳаллӣ метавонад ҳамин позитсияро гирад; бартарии мо — иҷрои домейнии амиқ ва зудӣ.
> - **Alternative (рад шуд):** " Arzon-тар аз ҳама" (нарх ҳамчун тафовут) — рад шуд, зеро ба ҷанги нарх ва арзиши пасти дарк меоварад.

## 6. What we DON'T promise (Он чи ваъда намедиҳем)

Барои эътимоднокӣ, мо арзишҳоеро, ки ҳоло ваъда **намедиҳем**, равшан мегӯем:

- Advanced accounting/андоз — BuildHub муҳосибаи пурраро иваз намекунад (Phase-и баъдӣ / интеграция).
- AI/forecasting — дар MVP нест (→ Phase 3).
- Интеграцияи бонкӣ/ипотека — дар MVP нест (→ Phase 4). Пардохт бо тасдиқи дастӣ сабт мешавад.
- Mobile app — future (ҳамон API).

> Ҳеҷ чиз бидуни далел "production-ready" ё "автоматии пурра" гуфта намешавад. Ниг. [product-vision.md](product-vision.md) §8.

## 7. Assumptions & Open questions

- **Assumption A-VAL-1:** Ҳар персона (§3) сабаби мустақили истифода дорад — бояд дар pilot тасдиқ шавад.
- **Assumption A-VAL-2:** Customer Portal (§3.6) арзиши воқеӣ дорад, на танҳо "хуб мебуд" (заиф, санҷиданӣ).
- **OQ-VAL-1:** Кадом персона "champion" (харидори асосии қарор) аст — Owner ё Sales Manager? Ин messaging-ро муайян мекунад.
- **OQ-VAL-2:** Оё тафовути localization (§5) ба қадри кофӣ қавӣ аст ё feature-и домейнӣ муҳимтар аст?

→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)

## 8. Acceptance criteria (Меъёри қабули ин ҳуҷҷат)

- [ ] Ҳар персона (Owner/Sales/PM/Foreman/Accountant/Customer) арзиши "пеш аз/баъд аз"-и мушаххас дорад.
- [ ] Ҳар арзиш ба мушкилоти реша (P1–P6) пайваст аст.
- [ ] Тафовут аз ҳар се алтернатива (Excel, generic CRM, ERP) равшан аст.
- [ ] Positioning statement дар messaging истифода мешавад.
- [ ] Он чи ваъда намедиҳем (§6) ба scope-и [product-vision.md](product-vision.md) §8 мувофиқ аст.

## 9. Related documents

- Мушкилот (P1–P6) → [problem-statement.md](problem-statement.md)
- Дурнамо ва north-star → [product-vision.md](product-vision.md)
- Роҳҳо → [../02-product/user-roles.md](../02-product/user-roles.md)
- Қоидаҳои бизнес → [../02-product/business-rules.md](../02-product/business-rules.md)
- Invariants (payment/booking) → [../05-data/invariants.md](../05-data/invariants.md)
