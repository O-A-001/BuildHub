# Success Metrics — Метрикаҳои муваффақият

> Ҷузъи `00-vision`. Ин ҳуҷҷат муайян мекунад, ки муваффақияти BuildHub Core (Phase 1) чӣ гуна **ченак** мешавад. Ҳар метрика бо **таъриф + формула + манбаъ + target** оварда шудааст. **Ҳамаи target-ҳо Assumption ҳастанд** (қаблан бо дата тасдиқ нашуда) ва бояд баъд аз baseline бознигарӣ шаванд — НЕ ҳамчун факти собитшуда.
>
> Персонаҳо → [target-users.md](./target-users.md) · Scope → [scope.md](./scope.md) · Принсипҳо → [product-principles.md](./product-principles.md) · Гузоришҳо → [../02-product/reports-catalog.md](../02-product/reports-catalog.md)

---

## 1. Purpose

Табдил додани «муваффақият»-и абстрактӣ ба **метрикаҳои ченшаванда**, ки:
- рафтори персонаҳои ҳадафро инъикос мекунанд ([target-users.md](./target-users.md));
- ба гардиши асосии арзиш (`lead → booking → contract → payment`) баста ҳастанд;
- барои қарорҳои product ҳамчун далел хизмат мекунанд.

Ин ҳуҷҷат **пайвандҳои аналитикӣ (event tracking)-и мушаххасро** муайян намекунад — он метрикаҳо ва мантиқи онҳоро муайян мекунад; пиёдасозии technical → [../02-product/reports-catalog.md](../02-product/reports-catalog.md) ва оянда analytics spec.

## 2. Тарзи хондани метрика

Ҳар метрика чунин сохтор дорад:
- **Таъриф** — метрика чиро ифода мекунад.
- **Формула** — чӣ гуна ҳисоб мешавад.
- **Манбаъ (entity)** — аз кадом объект/event гирифта мешавад (см. [../05-data/entity-catalog.md](../05-data/entity-catalog.md)).
- **Target (Assumption)** — ҳадафи ибтидоӣ; тамға `A-SM-xx`, бояд бо дата тасдиқ шавад ([../ASSUMPTIONS.md](../ASSUMPTIONS.md)).
- **Caveat** — хатари шарҳи нодуруст.

> **North Star Metric (пешниҳод):** **Ҳаҷми моҳонаи фаъолияти фурӯш, ки пурра дар BuildHub идора мешавад** — яъне шумораи unit-ҳое, ки роҳи `booking → contract → payment`-ро дар система (на дар Excel) тай мекунанд. Ин ҳам adoption ва ҳам арзиши воқеиро дар як рақам ҷамъ мекунад.
>
> **Assumption A-SM-00:** North Star дуруст интихоб шудааст; санҷиш баъд аз 2–3 tenant-и аввал.

## 3. Гурӯҳи A — Adoption & Activation (қабул)

### A1. Tenant activation rate
- **Таъриф:** ҳиссаи ширкатҳое, ки баъд аз онбординг ба ҳолати «фаъол» расиданд.
- **Меъёри «фаъол» (Assumption A-SM-01):** ҳадди ақал 1 Project + 1 Unit сохта + 1 Booking ё Contract дар 14 рӯзи аввал.
- **Формула:** `activated_tenants / onboarded_tenants` дар як давра.
- **Манбаъ:** Company, Project, Unit, Booking/Contract.
- **Target (A-SM-01):** ≥ 60% дар 30 рӯз. *(assumption)*
- **Caveat:** «сохтани дата» ≠ «истифодаи воқеӣ»; бо A2/D1 ҳамроҳ хонда шавад.

### A2. Seat activation (user adoption)
- **Таъриф:** ҳиссаи корбарони даъватшуда, ки воқеан login + ҳадди ақал 1 амали маънодор карданд.
- **Формула:** `active_users / invited_users` дар як tenant.
- **Манбаъ:** User, Activity, Audit log.
- **Target (A-SM-02):** ≥ 70% дар шӯъбаи фурӯш дар 30 рӯз. *(assumption)*
- **Caveat:** роли ғайрифаъол (масалан молия, ки моҳе як бор кор мекунад) метрикаро паст нишон медиҳад — аз рӯи роль сегмент кунед.

### A3. Feature adoption (chessboard, portal, import)
- **Таъриф:** истифодаи фичаҳои калидӣ (Chessboard, Excel import, Customer Portal).
- **Формула:** `tenants_using_feature / active_tenants`.
- **Манбаъ:** event/audit аз рӯи фича.
- **Target (A-SM-03):** Chessboard ≥ 80%, Portal ≥ 40% дар tenant-ҳои фаъол. *(assumption)*

## 4. Гурӯҳи B — Time-to-Value (вақт то арзиш)

### B1. Time-to-first-value (TTFV)
- **Таъриф:** вақт аз оғози онбординг то аввалин «арзиши воқеӣ» (аввалин Booking ё аввалин Payment сабтшуда).
- **Формула:** `ts(first_booking_or_payment) − ts(tenant_onboarded)`.
- **Манбаъ:** Company.created, Booking/Payment.created.
- **Target (A-SM-04):** медиана ≤ 7 рӯз. *(assumption)*
- **Caveat:** ба сифати онбординг ва воридоти дата (Excel import) вобаста аст; B2-ро низ бинед.

### B2. Time-to-data-loaded
- **Таъриф:** вақт то воридшавии структураи амволӣ (ҳадди ақал 1 лоиҳа бо unit-ҳо).
- **Формула:** `ts(first_units_bulk) − ts(tenant_onboarded)`.
- **Манбаъ:** Excel import job, Unit.
- **Target (A-SM-05):** медиана ≤ 3 рӯз. *(assumption)*
- **Caveat:** сифати Excel-и мизоҷ ба ин таъсир мерасонад (data quality берун аз назорати мо).

## 5. Гурӯҳи C — Core funnel (гардиши асосии фурӯш)

> Истилоҳ: Lead ≠ Client ≠ Customer; Booking ≠ Contract ≠ Sale (см. [../GLOSSARY.md](../GLOSSARY.md)). Ҳолатҳо → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### C1. Lead conversion rate
- **Таъриф:** ҳиссаи Lead-ҳое, ки то Booking (ё Client-и бо booking) расиданд.
- **Формула:** `leads_with_booking / total_leads` дар як cohort/давра.
- **Манбаъ:** Lead, Booking.
- **Target (A-SM-06):** ≥ 15% (barometр, не хатти сахт). *(assumption)*
- **Caveat:** аз сифати lead source вобаста аст; аз рӯи source сегмент кунед (см. [target-users.md](./target-users.md) — маркетолог).

### C2. Booking → Contract conversion
- **Таъриф:** ҳиссаи Booking-ҳое, ки ба Contract табдил ёфтанд (на бекор/эксайр шуданд).
- **Формула:** `contracts_from_booking / total_bookings` дар як давра.
- **Манбаъ:** Booking, Contract, status transitions.
- **Target (A-SM-07):** ≥ 50%. *(assumption)*
- **Caveat:** booking-и эксайршуда (мӯҳлаташ гузашта) конверсияро паст мекунад — ин сигнали хуб барои product (мӯҳлати booking дуруст аст?).

### C3. Contract → активатсияи пардохт
- **Таъриф:** ҳиссаи Contract-ҳое, ки ҳадди ақал 1 пардохти сабтшуда доранд.
- **Формула:** `contracts_with_payment / total_contracts`.
- **Манбаъ:** Contract, Payment.
- **Target (A-SM-08):** ≥ 90% дар 30 рӯзи баъди contract. *(assumption)*

### C4. Discount discipline (интизоми тахфиф)
- **Таъриф:** ҳиссаи тахфифҳое, ки тавассути **discount approval** гузаштанд (на берун аз система).
- **Формула:** `approved_discounts / total_discounts_applied`.
- **Манбаъ:** Discount approval workflow, Audit log.
- **Target (A-SM-09):** ≥ 95%. *(assumption)*
- **Caveat:** ин метрикаи **интизом/аудит** аст (принсипи 2 → [product-principles.md](./product-principles.md)), на фурӯш.

## 6. Гурӯҳи D — Engagement & Retention

### D1. DAU / MAU (stickiness)
- **Таъриф:** нисбати корбарони фаъоли рӯзона ба моҳона — чӣ қадар система «одатӣ» шудааст.
- **Формула:** `DAU / MAU` (миёнаи давра).
- **Манбаъ:** User sessions / Audit log.
- **Target (A-SM-10):** ≥ 0.3 барои роли фурӯш. *(assumption)*
- **Caveat:** роли гуногун ритми гуногун дорад (менеҷер ҳаррӯза, соҳиб ҳафтае чанд бор) — аз рӯи роль ҳисоб кунед, на умумӣ.

### D2. Tenant retention / churn
- **Таъриф:** ҳиссаи ширкатҳое, ки давра ба давра фаъол мемонанд (ё برعکс, мераванд).
- **Формула (retention):** `retained_tenants / tenants_at_period_start`; `churn = 1 − retention`.
- **Манбаъ:** Company activity, billing (оянда).
- **Target (A-SM-11):** моҳонаи logo churn ≤ 3%. *(assumption)*
- **Caveat:** дар Phase 1 намунаи tenant хурд аст — churn-и як tenant фоизи калон нишон медиҳад; абсолют низ пайгирӣ кунед.

### D3. Payment on-time rate
- **Таъриф:** ҳиссаи пардохтҳое, ки то мӯҳлати график (payment schedule) сабт шуданд.
- **Формула:** `payments_paid_on_or_before_due / total_scheduled_payments_due` дар як давра.
- **Манбаъ:** Payment schedule (due date), Payment (paid date).
- **Target (A-SM-12):** ≥ 70% (як показатели саломатии портфели tenant, на танҳо product). *(assumption)*
- **Caveat:** on-time ба рафтори харидор вобаста аст — ин метрика **арзиши product-ро** нишон медиҳад (система қарзро равшан мекунад), на танҳо натиҷаро.

## 7. Ҷадвали ҷамъбастӣ

| ID | Метрика | Формула (кӯтоҳ) | Target (Assumption) |
|---|---|---|---|
| A1 | Tenant activation | activated / onboarded | ≥ 60% / 30 рӯз |
| A2 | Seat activation | active_users / invited | ≥ 70% / 30 рӯз |
| A3 | Feature adoption | tenants_using / active | Chessboard ≥ 80% |
| B1 | TTFV | first_value − onboarded | медиана ≤ 7 рӯз |
| B2 | Time-to-data | first_units − onboarded | медиана ≤ 3 рӯз |
| C1 | Lead conversion | leads_with_booking / leads | ≥ 15% |
| C2 | Booking→Contract | contracts / bookings | ≥ 50% |
| C3 | Contract→Payment | with_payment / contracts | ≥ 90% / 30 рӯз |
| C4 | Discount discipline | approved / total_discounts | ≥ 95% |
| D1 | DAU/MAU | DAU / MAU | ≥ 0.3 (фурӯш) |
| D2 | Tenant retention | retained / start | churn ≤ 3%/моҳ |
| D3 | Payment on-time | on_time / due | ≥ 70% |

## 8. Anti-metrics / Guardrails (метрикаҳои муҳофизатӣ)

Инҳоро ҳамроҳ пайгирӣ мекунем, то ки бо таъқиби рақами боло арзишро вайрон накунем:
- **Reversal rate (сторно)** — шумораи reversal ба payment. Баландшавӣ = хатои data entry ё UX-и бад (принсипи no silent edits → [product-principles.md](./product-principles.md)). Пайванд: [../05-data/invariants.md](../05-data/invariants.md).
- **Tenant leak incidents** — бояд **0** бошад. Ҳар як инцидент CRITICAL (принсипи tenant isolation → [../08-security/threat-model.md](../08-security/threat-model.md)).
- **Booking conflict / double-sell attempts** — санҷиши дурустии lock (см. [../05-data/invariants.md](../05-data/invariants.md)); бояд ба хатои корбар (не data corruption) табдил шавад.
- **Excel import error rate** — фоизи сатрҳои radd-шуда; баланд бошад, adoption-ро мекушад.
- **P95 API latency / error rate** — саломатии техникӣ (см. [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md)).

## 9. Сегментатсияи ҳатмӣ

Ҳар метрикаи funnel/engagement бояд ҳадди ақал аз рӯи инҳо сегмент карда шавад, вагарна миёна фиреб медиҳад:
- **Аз рӯи роль** (фурӯш / молия / соҳиб) — ритми истифода фарқ мекунад.
- **Аз рӯи ҳаҷми tenant** (S/M/L, см. [target-users.md](./target-users.md)) — рафтор фарқ мекунад.
- **Аз рӯи lead source** (барои C1).
- **Аз рӯи cohort** (ширкатҳои дар як давра онбордшуда).

## 10. Assumptions

Ҳамаи target-ҳо (`A-SM-00 … A-SM-12`) Assumption ҳастанд ва **baseline** надоранд то оғози Phase 1. Онҳо бояд баъд аз 2–3 tenant-и аввал бознигарӣ шаванд. Феҳристи пурра → [../ASSUMPTIONS.md](../ASSUMPTIONS.md).

## 11. Open Questions

- Манбаи ягонаи «active user» чист — session, ё амали audit-шуда? (таъриф бояд қатъӣ шавад)
- Оoo billing дар Phase 1 ҳаст, ки retention/churn-ро дуруст ҳисоб кунем, ё proxy истифода мешавад?
- Onboarding-и tenant-ро аз кадом лаҳза «оғоз» ҳисоб мекунем (қарордод, ё аввалин login)?
- Оё North Star-и пешниҳодшуда (Section 2) қабул мешавад?

Ҳама → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 12. Пайвандҳо

- [target-users.md](./target-users.md) · [product-principles.md](./product-principles.md) · [scope.md](./scope.md)
- [../02-product/reports-catalog.md](../02-product/reports-catalog.md) · [../05-data/status-transitions.md](../05-data/status-transitions.md) · [../05-data/invariants.md](../05-data/invariants.md)
- [../12-roadmap/mvp.md](../12-roadmap/mvp.md) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
