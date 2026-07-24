# Phase — Intelligence (AI): Assistant · Scoring · Forecasting

> **Roadmap phase.** Ин ҳуҷҷат нақшаи иҷроии (delivery plan) қабати **Intelligence
> (AI)** аст: **assistant** (ёрдамчии дохилӣ), **scoring** (баҳодиҳии lead/риск), ва
> **forecasting** (пешбинии фурӯш/нақдина + тавсияи нарх). Ин ҷо **чӣ, бо кадом тартиб
> ва бо кадом критерияи қабул** сохта мешавад — на тавсифи домен (он дар
> [`analytics`](../03-domains/analytics.md)).
>
> Истилоҳ → [GLOSSARY](../GLOSSARY.md) · Қарорҳо → [DECISIONS](../DECISIONS.md) ·
> Assumptions → [ASSUMPTIONS](../ASSUMPTIONS.md) · Open Q → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

| | |
|---|---|
| **Phase** | Intelligence (AI) — дар [master-roadmap](./master-roadmap.md#4-ҷадвали-асосии-роадмап-phase-0-12) = **Phase 10** |
| **Status** | Draft · v0.1 |
| **Марҳилаи маҳсулот** | **Intelligence (Future)** — баъд аз Core (P1–6) ва Operations (P7–9) |
| **Domain (app)** | нав: `intelligence` (AI/ML) + такя ба [`analytics`](../03-domains/analytics.md) (data platform) |
| **Depends on** | P1–P9 — **датаи воқеӣ** (leads, bookings, contracts, payments, construction) |
| **Blocks** | ҳеҷ MVP-чиз; фақат Ecosystem (P11–12) метавонад AI-signal истеъмол кунад |

> **Assumption A-RM-AI-0 (numbering).** Дар [master-roadmap](./master-roadmap.md) қабати
> Intelligence = **Phase 10**; номи ин файл (`phase-11-ai`) конвенсияи репозиторӣ аст, на
> тағйири тартиб. Тартиби мантиқӣ бетағйир: AI **баъд аз** Operations. Ихтилоф → рафъ дар
> [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
>
> ⚠️ **AI ҳозир сохта НАМЕШАВАД.** Ин **NOT MVP** аст ([master-roadmap R-04](./master-roadmap.md),
> [../00-vision/scope.md](../00-vision/scope.md) Anti-scope). Ин ҳуҷҷат **нақшаи оянда** —
> то он даме, ки P7–P9 датаи кофӣ ҷамъ накунад, gate кушода намешавад.

---

## 1. Objective (Ҳадаф)

Дар охири ин phase ширкат (Tenant) ба қабати **Intelligence** дастрасӣ мегирад, ки **рӯи
датаи воқеии ҷамъшуда** (не сунъӣ) кор мекунад ва **ҳамеша tenant-isolated** аст:

1. **AI Assistant (ёрдамчии дохилӣ)** — саволи забони табиӣ (TJ/RU) ба дохили дата:
   «чанд unit дар моҳи гузашта фурӯхта шуд?», «кадом lead-ҳо гарм?», хулосаи ҳисоботӣ.
   Танҳо **read**, танҳо дар доираи scope-и корбар (RBAC).
2. **Lead scoring** — ба ҳар [Lead](../GLOSSARY.md) баҳо (0–100 + band Hot/Warm/Cold) —
   эҳтимоли табдил ба [Client](../GLOSSARY.md)/[Booking](../GLOSSARY.md), барои
   приоритети sales-команда.
3. **Sales / cashflow forecasting** — пешбинии фурӯши воҳид ва воридоти нақдина
   (аз [payment schedule](../03-domains/payments.md)) барои 1–6 моҳ, бо доираи эътимод.
4. **Price recommendation** — тавсияи нарх/дисконт барои Unit дар асоси таърих, талабот ва
   атрибут — ҳамчун **пешниҳод**, не автомат (қарори ниҳоӣ = одам + approval).
5. **Churn / risk scoring (opt)** — эҳтимоли таъхири пардохт/бекоршавии booking.

**Натиҷаи асосӣ (outcome):** тасмимҳо (приоритети lead, нарх, пешбинии кэш) аз **ҳиссиёт
ба дата** мегузаранд — вале AI **тавсиягар** аст, на тасмимгир: ҳар амали пул/status
ҳатман аз одам ва қабатҳои мавҷуда (approval, ledger) мегузарад.

**Метрикаи муваффақият (Assumption A-RM-AI-1, тасдиқ дар product/DS):**
- Lead scoring: AUC ≥ 0.70 дар holdout; калибрfront (calibration) назоратшаванда.
- Forecast: MAPE ≤ 20% дар уфуқи 1 моҳ (per active project).
- Assistant: ≥ 90% ҷавоб бе **tenant leak** ва бе амали навиштан (read-only guarantee).

---

## 2. Scope (Доираи phase — ба mini-release ҷудошуда)

Ин phase ба chunk-ҳои хурд (R1…R6) ҷудо шуда; ҳар кадом мустақил deploy/тест мешавад ва
арзиши алоҳида медиҳад. **Тартиб = вобастагии дата → модел → рӯй (UI).**

| Release | Ном | Мазмуни асосӣ | Такя |
|---|---|---|---|
| **R1** | Data platform / feature store | ETL аз OLTP → warehouse/read-store; feature table-ҳо; snapshot; PII-min | P1–P9 дата |
| **R2** | Lead scoring (batch) | модели baseline (эҳтимоли конверсия), score + band, эзоҳи омилҳо | R1 |
| **R3** | Forecasting | пешбинии фурӯш + cashflow (per project), доираи эътимод | R1 |
| **R4** | Price recommendation | тавсияи base/discount барои Unit, «why» (drivers) | R1, [pricing](../03-domains/properties.md) |
| **R5** | AI Assistant (read-only Q&A) | NL→структурӣ query дар доираи RBAC scope; grounding + guardrails | R1–R4 |
| **R6** | Feedback / MLOps loop | ретренинг, drift-monitoring, A/B, human-feedback, model registry | R2–R5 |

> **Тартиб (rationale):** R1 асос — бе feature store ва дата ягон модел маъно надорад
> ([master-roadmap P10 gate](./master-roadmap.md)). R2 (scoring) сода ва арзиши тез медиҳад
> (баҳодиҳии lead). R3/R4 моделҳои сериявӣ/регрессионӣ рӯи ҳамон feature store. R5 (Assistant)
> баъд, чунки хатари бехатарии баланд дорад ва аз натиҷаҳои R2–R4 фоида мебарад. R6 охирин —
> бе истифодабарии воқеӣ feedback нест.
> **Trade-off:** Assistant барвақт «wow» медиҳад, вале хатари tenant-leak/prompt-injection —
> бинобар ин **баъд аз** guardrail-и пухта. **Alternative (рад):** аввал Assistant — рад, чунки
> бе feature store ва бе тестшудаи isolation хатари маълумот баланд.

---

## 3. Out of scope (Берун аз доира — ҷудо нигоҳ дор)

- **Автоматикунонии тасмимҳои пул/status** — AI **ҳеҷ гоҳ** нархро автомат намегузорад, booking
  намекунад, дисконтро тасдиқ намекунад. Ин домени [approvals](../03-domains/approvals.md),
  [contracts](../03-domains/contracts.md), [payments](../03-domains/payments.md) — AI танҳо
  **пешниҳод** мегузорад ба queue-и одам.
- **Микросервисҳо барои AI** — ҳоло **НЕ** ([DECISIONS](../DECISIONS.md), modular monolith).
  Модел-serving метавонад **алоҳида process/worker** бошад (не микросервиси домен) — ниг.
  [future-service-extraction](../04-architecture/future-service-extraction.md); қарори ниҳоӣ = Open Q.
- **Generative content барои мизоҷон / marketing copy / чат-бот берунӣ** — Ecosystem (P11–12),
  на ин ҷо. Assistant **фақат дохилӣ (staff)**.
- **Computer vision (BIM, план-recognition, дрон, face recognition)** → [13-future](../13-future/) — NOT MVP/Anti-scope.
- **Тренинги LLM аз сифр / fine-tune рӯи датаи мизоҷ** — ҳоло не; истифодаи модели тайёр
  тавассути adapter (Open Q дар §Security).
- **Кредит-скоринг / ипотека / банк** → Ecosystem (P11–12), танзими молиявӣ ҷудо.
- **Real-time (per-request) online inference** барои forecast/price — R2–R4 **batch/nightly**;
  online serving = R6+ (opt), Open Q.

---

## 4. Dependencies (Вобастагиҳо)

**Пеш аз оғоз (hard — gate):**

| Вобастагӣ | Манбаъ | Барои чӣ |
|---|---|---|
| **Датаи воқеии P1–P9** | leads/[crm](../03-domains/crm.md), [bookings](../03-domains/bookings.md), [contracts](../03-domains/contracts.md), [payments](../03-domains/payments.md), [construction](../03-domains/construction.md) | бе дата AI = 0 ([master-roadmap R-04](./master-roadmap.md)) |
| Company / Tenant + `company_id` | [companies](../03-domains/companies.md), [INV-001](../05-data/invariants.md) | ҳар feature/score/prediction **company-scoped** |
| Tenant isolation (middleware + manager) | [data-isolation](../04-architecture/data-isolation.md), [tenant-isolation-security](../08-security/tenant-isolation-security.md) | isolation дар warehouse + inference |
| RBAC + scope | [permissions-matrix](../02-product/permissions-matrix.md), [authorization](../06-api/authorization.md) | иҷозати `intelligence.*`; Assistant аз scope-и корбар берун набарояд |
| Audit log (append-only) | [audit](../03-domains/audit.md), [audit-policy](../08-security/audit-policy.md) | ҳар query/prediction/тавсия сабт |
| Background jobs (Celery + Beat) | [background-jobs](../04-architecture/background-jobs.md) | ETL, batch scoring, ретренинг |
| Domain events | [event-architecture](../04-architecture/event-architecture.md) | trigger-и re-score (`lead.updated`, `booking.created`) |
| Reports/analytics baseline | [analytics](../03-domains/analytics.md), [reports-catalog](../02-product/reports-catalog.md) | assistant/forecast рӯи ҳамон read-model |

**Дохилӣ (байни release-ҳо):** R2→R1, R3→R1, R4→R1, R5→R1(+R2–R4 барои context), R6→R2–R5.

**Инфрасохт:** PostgreSQL (OLTP), read-store/warehouse (Assumption: PG read-replica ё alohida
analytical store — Open Q), Redis (cache натиҷаҳо), Celery worker-и алоҳида барои ML (CPU/RAM
ҷудо), object storage барои артефактҳои модел (S3/MinIO) — ниг. [10-infrastructure](../10-infrastructure/),
[scalability](../04-architecture/scalability.md).

---

## 5. Deliverables (Маҳсулоти таҳвилшаванда)

| # | Deliverable | Release | Тип |
|---|---|---|---|
| D1 | `intelligence` Django app (models: `ml_feature_snapshot`, `ml_model`, `ml_prediction`, `ml_feedback`) | R1 | Backend |
| D2 | ETL pipeline OLTP→feature store (Celery Beat, incremental + backfill) | R1 | Data |
| D3 | Feature catalog + PII-minimization/anonymization layer | R1 | Data/Security |
| D4 | Lead scoring model + batch scorer + `score`/`band`/`drivers` API | R2 | ML/Backend |
| D5 | Forecasting model (sales + cashflow) + `/forecast` API | R3 | ML/Backend |
| D6 | Price recommendation model + `/recommendation` API (пешниҳод, не автомат) | R4 | ML/Backend |
| D7 | Model registry + versioning + reproducible training pipeline | R2–R6 | MLOps |
| D8 | AI Assistant service: NL→query planner + RBAC-scoped executor + guardrails | R5 | Backend/AI |
| D9 | Drift/quality monitoring + alerting + A/B harness + human-feedback capture | R6 | MLOps |
| D10 | web-dashboard: score badge, forecast charts, recommendation card, Assistant panel | R2–R5 | Frontend |
| D11 | OpenAPI (drf-spectacular) барои ҳама `intelligence.*` endpoint | R2–R6 | Docs/API |
| D12 | Model cards + evaluation reports + threat-model AI addendum | R2–R6 | Docs/Security |

---

## 6. Database changes (Тағйироти пойгоҳи додаҳо)

> Схемаи каноникӣ → [entity-catalog](../05-data/entity-catalog.md) +
> [analytics domain](../03-domains/analytics.md). Ин ҷо танҳо migration-ҳо аз рӯи release. Ҳар
> jadval: `company_id NOT NULL FK→company`, `id`, timestamps, `row_version`, composite
> `UNIQUE(company_id, id)` ва composite-FK same-tenant ([INV-001](../05-data/invariants.md)).
> **Датаи хом дар OLTP тағйир намеёбад** — AT read-only мехонад; артефакти нав ба
> `intelligence`/read-store навишта мешавад.

### R1 — Feature store / snapshots

```
ml_feature_snapshot(company_id, id, entity_type, entity_id,   -- e.g. entity_type='lead'
    as_of timestamptz,                    -- point-in-time (леакаж пешгирӣ)
    features jsonb,                        -- нормализатсияшуда, PII-минимал
    feature_set_version varchar, created_at)
    -- UNIQUE(company_id, entity_type, entity_id, as_of, feature_set_version)

etl_run(company_id NULL, id, kind, status, rows_in, rows_out,
    started_at, finished_at, error_key)    -- company_id NULL = platform-wide backfill
```
- **Point-in-time `as_of`** — пешгирии **data leakage** (модел набояд ояндаро «бинад»). **Rationale:**
  дурустии баҳо; **Trade-off:** ҳаҷми снапшот; **Alternative (рад):** мустақим аз OLTP —
  train/serve skew ва leak.
- **`features jsonb`** — flexibility барои иловаи feature бе migration; **Trade-off:** валидатсия
  дар код лозим; **Alternative:** сутунҳои typed — сахтгир, migration зиёд.

### R2–R4 — Модел ва пешгӯӣ

```
ml_model(company_id NULL, id, name, task,                       -- task: scoring|forecast|price
    version, algo, params jsonb, metrics jsonb,                 -- AUC/MAPE/calibration
    artifact_key, feature_set_version, trained_at,
    status)                                                     -- training|staging|active|retired
    -- company_id NULL = global model; NOT NULL = per-tenant model (Open Q кадом)

ml_prediction(company_id, id, model_id, entity_type, entity_id,
    value numeric, band varchar NULL,                           -- Hot/Warm/Cold ё range
    confidence numeric NULL, drivers jsonb,                     -- top омилҳо (explainability)
    predicted_at, valid_until, request_id)                      -- append-only, immutable
```
- `ml_prediction` **append-only/immutable** (ledger-like, ба монанди [payments](../03-domains/payments.md)) —
  таърихи баҳо нигоҳ дошта мешавад; тағйир = сатри нав. **Rationale:** аудит/бозсозӣ;
  **Trade-off:** ҳаҷм → retention policy ([retention-policy](../05-data/retention-policy.md)).
- **`drivers jsonb`** — сабаби баҳо (масалан «зуд ҷавоб дод», «буҷаи баланд») — барои **explainability**
  ва эътимоди корбар; бе он score «қуттии сиёҳ» мешавад.

### R5 — Assistant

```
ai_conversation(company_id, id, user_id, started_at, ...)
ai_message(company_id, id, conversation_id, role,              -- user|assistant|system
    content_redacted text, resolved_query jsonb,               -- структурӣ (safe), не raw SQL
    scope_snapshot jsonb, tokens int, latency_ms int, created_at)
```
- **`resolved_query jsonb`** — assistant ба **параметрҳои сохторӣ** (whitelisted) табдил мешавад,
  **не raw SQL**. Иҷро тавассути ҳамон service/read-API-и мавҷуд бо RBAC scope. **Rationale:**
  безараргардонии injection; **Alternative (рад):** LLM → raw SQL — хатари баланди isolation/injection.

### R6 — Feedback / MLOps

```
ml_feedback(company_id, id, prediction_id, user_id, label,     -- accepted|rejected|actual_outcome
    actual_value numeric NULL, note, created_at)
ml_drift_metric(company_id NULL, id, model_id, metric, value, window, computed_at)
```

> Migration additive/backward-compatible; тартиб → [migration-strategy](../05-data/migration-strategy.md).
> Артефакти модел (binary) → object storage ([file-storage](../04-architecture/file-storage.md)), не дар PG.

---

## 7. APIs

> Манбаи ягона → [endpoint-catalog](../06-api/endpoint-catalog.md). Ин ҷо тақсимот аз рӯи release.
> Ҳама `/api/v1/`, RBAC `intelligence.*`, unified error envelope ([errors](../06-api/errors.md)),
> pagination ([pagination-filtering](../06-api/pagination-filtering.md)). AI-endpoint-ҳо асосан
> **read**; амали навиштан (accept recommendation) → ба домени мувофиқ (approvals/pricing) равона.

| Release | Endpoints (намунаҳои асосӣ) |
|---|---|
| **R2** | `GET /leads/{id}/score`, `GET /intelligence/lead-scores` (list+filter band), `GET /leads/{id}/score/drivers` |
| **R3** | `GET /intelligence/forecast?projectId=&horizon=`, `GET /intelligence/cashflow-forecast` |
| **R4** | `GET /units/{id}/price-recommendation` (пешниҳод + drivers), `POST /units/{id}/price-recommendation/apply` → **фақат draft ба [discount-approval](../07-workflows/discount-approval.md) мефиристад**, худаш нархро намегузорад |
| **R5** | `POST /intelligence/assistant/query` (NL, scope=user), `GET /intelligence/assistant/conversations/{id}` |
| **R6** | `POST /intelligence/predictions/{id}/feedback`, `GET /intelligence/models` (admin), `GET /intelligence/models/{id}/metrics` |

- **Rate-limit + cost guard** барои Assistant (`POST .../assistant/query`) — лимит per-user/company
  (Assumption A-RM-AI-2: ≤ N query/дақиқа) → пешгирии абюз/харҷ.
- **Errors** ([errors.md](../06-api/errors.md)): `TENANT_ISOLATION_VIOLATION` (403/404),
  `INSUFFICIENT_PERMISSION` (403), `MODEL_UNAVAILABLE` (503, модели active нест),
  `PREDICTION_STALE` (409/фаҳмонда, `valid_until` гузашт), `ASSISTANT_QUERY_UNRESOLVED` (422,
  NL табдил нашуд), `RATE_LIMITED` (429).

---

## 8. Screens (Экранҳо — web-dashboard)

> App: `web-dashboard` (Next.js). Компонент аз `packages/ui`, чарт аз `packages/charts`.
> Frontend arch → [09-frontend](../09-frontend/); screens → [screens-catalog](../09-frontend/screens-catalog.md).
> RU/TJ localization ([localization](../02-product/localization.md)).

| Screen | Release | Тавсиф |
|---|---|---|
| **Lead score badge + panel** | R2 | дар CRM ([crm](../03-domains/crm.md)) рӯйхати lead: band (ранг Hot/Warm/Cold), score, «why» (drivers), сортировка аз рӯи score |
| **Forecast dashboard** | R3 | чарт: фурӯши пешбинишуда + cashflow (per project), доираи эътимод (confidence band), filter уфуқ 1–6 моҳ |
| **Price recommendation card** | R4 | дар Unit/pricing: нархи тавсияшуда + диапазон + drivers; тугмаи «Ба approval фирист» (не «Set») |
| **AI Assistant panel** | R5 | чат-панел (side drawer): савол TJ/RU → ҷавоб + чарт/ҷадвал + манбаъ (grounding); disclaimer «дар доираи дастрасии шумо»; таърих |
| **Model admin (super-admin)** | R6 | рӯйхати модел, метрика, drift-alert, фаъол/ғайрифаъол кардани модел, A/B |
| **Feedback control** | R6 | «дуруст/нодуруст» рӯи score/тавсия → ба `ml_feedback` |

- **UX-принсип:** AI ҳамеша ҳамчун **пешниҳод бо эзоҳ**, на ҳақиқати ниҳоӣ; ҳар рақам «why» дорад;
  корбар метавонад рад/қабул кунад. Disclaimer + confidence намоён.

---

## 9. Security

> Такя ба [08-security](../08-security/security-overview.md), [threat-model](../08-security/threat-model.md)
> (+ AI addendum, D12), [authorization](../06-api/authorization.md),
> [tenant-isolation-security](../08-security/tenant-isolation-security.md).
> **AI хатари бехатарии баланд дорад — ин муҳимтарин фасл аст.**

- **Tenant isolation (муҳимтарин):** feature store, модел, prediction, Assistant — ҳама
  **company-scoped**. Assistant query ҳатман тавассути `TenantScopedManager` иҷро; cross-tenant →
  `TENANT_ISOLATION_VIOLATION` + лог. **Модели муштарак (global)** танҳо аз feature-и
  **анонимӣ/агрегатӣ** тренинг мешавад — датаи хоми як tenant ба tenant-и дигар «наменуравад»
  (Open Q: global vs per-tenant model — trade-off privacy↔сифат).
- **RBAC + scope:** `intelligence.lead_score.read`, `intelligence.forecast.read`,
  `intelligence.price_reco.read`, `intelligence.assistant.use`, `intelligence.model.manage`
  ([permissions-matrix](../02-product/permissions-matrix.md)). Assistant **ҳеҷ гоҳ** аз scope-и
  корбар зиёд намебинад (масалан Sales Agent = танҳо lead-и худ).
- **Assistant guardrails (R5):** NL → **whitelisted structured query** (`resolved_query`), **не raw
  SQL/ORM**; иҷро аз ҳамон read-API-и RBAC-scoped. Пешгирии **prompt injection**: input-и корбар
  ҳамчун дата (не дастур); system-prompt ҷудо; **read-only** (ягон tool-и навиштан нест);
  output-filter барои PII/secret. **Rationale:** injection + isolation хатари №1-и AI.
- **PII minimization:** feature store PII-ро камина мекунад/анонимизатсия ([data-protection](../08-security/data-protection.md));
  телефон/ном-и мизоҷ ба модел танҳо агар лозим ва hashed.
- **LLM/model hosting — Open Question (муҳим):** оё модели генеративӣ **self-hosted** ё provider-и
  берунӣ? Агар берунӣ — датаи tenant ба берун **набояд** равад бе қарори ҷудо (data-residency,
  DPA). Модели scoring/forecast (classical ML) **дохилӣ** тренинг мешавад. Ниг.
  [OPEN_QUESTIONS](../OPEN_QUESTIONS.md), [integration-architecture](../04-architecture/integration-architecture.md).
  ⇒ **Assumption A-RM-AI-3:** то қарор, Assistant рӯи модели self-host/on-prem ё provider бо
  no-retention/EU-DPA; ягон датаи хоми PII ба training-и берунӣ намеравад.
- **Adversarial/abuse:** rate-limit + cost cap (Assistant), лог ҳар query; model-extraction/probing
  мониторинг; санитизатсияи output (без secret/token).
- **Audit:** ҳар prediction, тавсия, Assistant-query → [audit_log](../03-domains/audit.md)
  (`actor, company, action, entity, request_id`), immutable `ml_prediction`.

---

## 10. Tests

> Стандарт → [11-quality](../11-quality/testing-strategy.md), [security-testing](../11-quality/security-testing.md).

| Сатҳ | Фокус | Release |
|---|---|---|
| **Data/ETL** | idempotent backfill, point-in-time дурустӣ (**no leakage** — `as_of` риоя), PII-min | R1 |
| **Model eval** | offline metric (AUC ≥ 0.70 scoring, MAPE ≤ 20% forecast), calibration, baseline муқоиса, reproducibility | R2–R4 |
| **Fairness/stability** | модел рӯи tenant/project-ҳои гуногун ноустувор нест; small-tenant edge (кам дата) | R2–R4 |
| **Integration (API)** | RBAC matrix (иҷозат/рад), tenant isolation (корбари A → score/forecast-и B = 404), stale prediction | R2–R6 |
| **Assistant security** | prompt-injection suite (кӯшиши cross-tenant/навиштан/secret-leak → рад), scope enforcement, read-only guarantee | R5 |
| **Assistant quality** | ≥ N савол-эталон → ҷавоби дуруст + grounding; unresolved → 422 (не ҷавоби бофта) | R5 |
| **MLOps** | drift-detection alert, ретренинг pipeline reproducible, A/B split дуруст, feedback loop | R6 |
| **E2E (web)** | lead score дида мешавад → сорт; forecast chart; price reco → approval draft; Assistant Q&A | R2–R5 |
| **Security** | cross-tenant fuzzing (feature store + inference), model-artifact access, cost-cap/rate-limit | R1–R6 |

Ҳадаф: coverage ≥ 80% дар service layer (Assumption A-RM-AI-4); model-eval report дар CI (gate).

---

## 11. Acceptance criteria (Критерияи қабул)

**R1 — Data platform**
- [ ] ETL incremental + backfill; point-in-time snapshot бе leakage; idempotent (такрор = ҳамон).
- [ ] Feature store **company-scoped**; PII минимизатсия/анонимизатсия татбиқ.

**R2 — Lead scoring**
- [ ] Ҳар lead score (0–100) + band + `drivers`; AUC ≥ 0.70 holdout; calibration гузориш.
- [ ] Re-score дар event (`lead.updated`) ё batch; prediction append-only + audit.

**R3 — Forecasting**
- [ ] Forecast per project (фурӯш + cashflow) + confidence band; MAPE ≤ 20% (1 моҳ).
- [ ] Пешбинӣ рӯи датаи воқеӣ ([payments schedule](../03-domains/payments.md)), не сунъӣ.

**R4 — Price recommendation**
- [ ] Тавсия + диапазон + drivers; «apply» → **фақат draft ба [approval](../07-workflows/discount-approval.md)**,
      нархро автомат намегузорад (BR: одам + approval).

**R5 — Assistant**
- [ ] NL (TJ/RU) → structured query дар доираи RBAC scope; **read-only**; ≥ 90% бе tenant-leak.
- [ ] Prompt-injection suite сабз (cross-tenant/write/secret → рад); unresolved → 422, не ҷавоби бофта.

**R6 — MLOps**
- [ ] Model registry + versioning; drift-monitoring + alert; feedback capture; A/B фаъол.

**Умумӣ (ҳама release):** OpenAPI навшуда; audit ба ҳар prediction/тавсия/query; RBAC тест сабз;
TJ+RU; model card + eval report мавҷуд.

---

## 12. Risks (Хатарҳо)

| # | Хатар | Эҳтимол/Таъсир | Mitigation |
|---|---|---|---|
| AI-R1 | **Cross-tenant leak** тавассути feature store ё Assistant | паст/**критикӣ** | company-scope дар ҳар қабат, injection-suite, isolation tests, лог, global model танҳо аз анонимӣ |
| AI-R2 | **Prompt injection / raw-query** дар Assistant | миёна/**баланд** | structured whitelisted query (не SQL), read-only, input=дата, output-filter, security review |
| AI-R3 | **Датаи нокифоя** (tenant хурд/нав) → модели бад | баланд/миёна | fallback ба heuristic/global baseline, «low-confidence» намоиш, ҳадди мин-дата |
| AI-R4 | **Data leakage дар training** (ояндабинӣ) | миёна/баланд | point-in-time `as_of`, temporal split, eval gate дар CI |
| AI-R5 | **Overtrust** — корбар AI-ро ҳақиқати ниҳоӣ гирад | миёна/миёна | «пешниҳод + why + confidence + disclaimer», ҳеҷ автомати пул/status |
| AI-R6 | **Model/data drift** — сифат бо мурури вақт паст | баланд/миёна | drift-monitoring, ретренинг schedule, alert, feedback loop (R6) |
| AI-R7 | **LLM провайдери берунӣ** датаи tenant-ро нигоҳ дорад/фош кунад | миёна/**баланд** | Open Q hosting; no-retention/DPA; PII ба берун не; self-host опсия |
| AI-R8 | **Cost blowup** (LLM/inference) | миёна/миёна | rate-limit, cost cap, batch не online, кэш натиҷа |
| AI-R9 | **Scope creep** — AI ба Core/MVP кашида шавад | миёна/баланд | Anti-scope қатъӣ; gate P10 баъд аз P7–P9 дата |

Open Questions → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) (масалан: global vs per-tenant model; warehouse-и
алоҳида ё PG replica; LLM hosting/provider; online vs batch inference; санаҳо).

---

## 13. Definition of Done (Таърифи «Тайёр»)

Phase Intelligence (AI) **Done** аст, вақте:

1. **Ҳама R1–R6 acceptance criteria (§11)** сабз — тестҳо дар CI мегузаранд (+ model-eval gate).
2. **Тест coverage** ≥ ҳадаф (§10); **Assistant security-suite** (injection/isolation) сабз ва
   ба [security-checklist](../08-security/security-checklist.md) илова.
3. **OpenAPI** барои ҳама `intelligence.*` нашршуда ва бо
   [endpoint-catalog](../06-api/endpoint-catalog.md) ҳамоҳанг.
4. **Audit** ба ҳар prediction/тавсия/Assistant-query навишта мешавад ([audit](../03-domains/audit.md));
   `ml_prediction` immutable.
5. **RBAC** пурра: `intelligence.*` дар [permissions-matrix](../02-product/permissions-matrix.md),
   scope риоя (Assistant аз scope-и корбар зиёд не).
6. **Tenant isolation** тасдиқшуда дар feature store + inference + Assistant (тест + review).
7. **Model registry + drift-monitoring + feedback loop** фаъол ([background-jobs](../04-architecture/background-jobs.md)).
8. **web-dashboard** экранҳо (§8) кор мекунанд, responsive, TJ+RU, бо disclaimer/«why».
9. **AI ҳеҷ амали пул/status-ро автомат намекунад** — ҳама тавсия аз одам + approval мегузарад (тест).
10. **Docs синхрон:** [analytics.md](../03-domains/analytics.md), [threat-model](../08-security/threat-model.md)
    (AI addendum), model cards, Assumptions/Open Q навкардашуда.
11. **Demo (end-to-end, stage):** дата ETL → lead score → forecast → price recommendation → approval draft
    → Assistant Q&A (TJ/RU) — бе tenant leak.

---

## 14. Cross-links

- Домен: [analytics](../03-domains/analytics.md) · [crm](../03-domains/crm.md) · [bookings](../03-domains/bookings.md) · [contracts](../03-domains/contracts.md) · [payments](../03-domains/payments.md) · [properties](../03-domains/properties.md)
- Architecture: [event-architecture](../04-architecture/event-architecture.md) · [background-jobs](../04-architecture/background-jobs.md) · [data-isolation](../04-architecture/data-isolation.md) · [scalability](../04-architecture/scalability.md) · [integration-architecture](../04-architecture/integration-architecture.md) · [future-service-extraction](../04-architecture/future-service-extraction.md)
- Data: [entity-catalog](../05-data/entity-catalog.md) · [invariants](../05-data/invariants.md) · [retention-policy](../05-data/retention-policy.md) · [migration-strategy](../05-data/migration-strategy.md)
- API: [endpoint-catalog](../06-api/endpoint-catalog.md) · [errors](../06-api/errors.md) · [authorization](../06-api/authorization.md) · [pagination-filtering](../06-api/pagination-filtering.md)
- Security: [security-overview](../08-security/security-overview.md) · [threat-model](../08-security/threat-model.md) · [tenant-isolation-security](../08-security/tenant-isolation-security.md) · [data-protection](../08-security/data-protection.md) · [audit-policy](../08-security/audit-policy.md)
- Product: [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md) · [business-rules](../02-product/business-rules.md) · [reports-catalog](../02-product/reports-catalog.md) · [localization](../02-product/localization.md)
- Frontend: [screens-catalog](../09-frontend/screens-catalog.md) · [design-system](../09-frontend/design-system.md)
- Quality: [testing-strategy](../11-quality/testing-strategy.md) · [security-testing](../11-quality/security-testing.md)
- Roadmap: [master-roadmap](./master-roadmap.md) · [mvp](./mvp.md) · Prev: Operations (P7–P9) → Next: Ecosystem (P11–12)
