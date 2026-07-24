# Domain: Analytics & Reporting (Аналитика ва отчётҳо)

> **Status:** Draft · **Layer:** Cross-cutting / read-side domain · **MVP:** Phase 1 (basic)
> **Django app:** `analytics` · **Scope:** Tenant-scoped (як Company = як Tenant) · **Nature:** **read-only** (query side)

---

## 1. Purpose (Мақсад)

Домени `analytics` **тарафи хониш (read side)**-и BuildHub аст: он ба ширкат (Company = Tenant) **дашборд (dashboard)**, **KPI**, **метрикаҳо (metrics)** ва **отчётҳои сохторӣ (structured reports)** пешкаш мекунад — фурӯш, воронка (funnel), ҳолати Unit-ҳо (chessboard rollup), план-факти пардохт, дебиторка (ДЗ / accounts receivable) ва ғ.

Ин домен ду масъаларо ҳал мекунад:

1. **Metric definitions store** — як **манбаи ягонаи ҳақиқат (single source of truth)** барои он ки «Фурӯши моҳона», «Конверсияи Lead→Client», «Дараҷаи фурӯх­таи лоиҳа» **дақиқан чӣ гуна ҳисоб мешавад**. Як таъриф → ҳамон рақам дар дашборд, отчёт ва export. Такрори логикаи ҳисоб дар frontend ё дар ҳар домен манъ.
2. **Aggregation & serving** — стратегияи ҷамъбандӣ (read models / materialized views), refresh, ва хизматрасонии метрикаҳо ба таври **tenant-scoped** ва **permission-aware** (яъне ҳамон метрика барои Sales manager-и як филиал рақами дигар медиҳад, назар ба Company Owner).

> ⚠️ **`analytics` маълумоти манбаъро (source of truth) НЕ дорад ва НЕ тағйир медиҳад.**
> Манбаи ҳақиқат домейнҳои транзаксионӣ мебошанд: `properties` (Unit), `crm` (Lead/Client/Activity), `bookings`, `finance` (Payment/Schedule), `approvals`.
> `analytics` танҳо **проексияҳои read-only (read models)** месозад ва мехонад. Ягон mutation ба маълумоти бизнес аз ин домен намеояд.

**Rationale:** ҷудо кардани read side аз write side (сабки CQRS-lite) имкон медиҳад ки query-ҳои вазнини аналитикӣ ба transaction path (booking, payment) фишор наоранд, ва ҳисобкунӣ дар як ҷои санҷидашаванда мутамарказ шавад.
**Trade-off:** eventual consistency — рақами дашборд метавонад чанд сония/дақиқа қафо монад (staleness). Ҳал: ҳар read model `as_of` timestamp дорад ва UI онро нишон медиҳад.
**Risk:** дукаратаи логикаи ҳисоб агар frontend худаш ҷамъбандӣ кунад. Mitigation: frontend танҳо аз metric API мегирад, худаш SUM/COUNT намекунад.
**Alternative (рад шуд):** ҳар домен отчёти худро мустақил медиҳад — рад шуд, зеро метрикаҳои cross-domain (масалан «даромади лоиҳа = сумма пардохтҳо ÷ арзиши Unit-ҳо») ба ҳамоҳангсозӣ ниёз доранд ва пароканда мешаванд.

---

## 2. Scope (Доира)

### In scope (MVP — basic)
- **Metric registry** — феҳристи декларативии таърифи метрикаҳо (code, formula, unit, dimensions, permission, refresh policy).
- **Read models** — ҷадвалҳои проексия ва/ё Postgres **materialized view**-ҳо барои дашборди асосӣ ва отчётҳо.
- **Basic dashboard** — KPI tile-ҳо: фурӯши давра, воронкаи CRM, ҳолати Unit-ҳо (available/reserved/sold), план-факти пардохт, ДЗ.
- **Structured reports** — рӯйхати отчётҳои муайяншуда (ниг. [reports-catalog](../02-product/reports-catalog.md)): Sales report, Funnel report, Unit availability, AR (дебиторка), Plan-fact.
- **Export** — CSV / XLSX (ва PDF барои баъзе отчёт) — синхронӣ барои хурд, async (Celery) барои калон → файл дар object storage + signed URL.
- **Permission-aware serving** — метрика/отчёт мувофиқи RBAC + scope (company / branch / project / own).
- **Refresh orchestration** — Celery Beat + event-driven update-и read model-ҳо.

### Out of scope (NOT MVP — future)
- **AI / predictive analytics, forecasting** — Phase 3 (Intelligence). Ин ҷо танҳо descriptive.
- **Ad-hoc / no-code report builder** (сохтани отчёти дилхоҳ аз ҷониби корбар) — future.
- **Cross-tenant benchmarking** (муқоисаи ширкатҳо байни ҳам) — манъ дар доираи tenant isolation; танҳо Super Admin platform-level (§8, §14).
- **Real-time streaming BI / OLAP cube / data warehouse (ClickHouse ва ғ.)** — MVP дар ҳамон PostgreSQL кор мекунад.
- **Scheduled email reports** (отчёт бо email мунтазам) — Assumption: future; ниг. [notification-matrix](../02-product/notification-matrix.md).
- **Multi-currency FX aggregation** — суммаҳо аз рӯи currency ҷудо ҷамъ мешаванд, конвертатсияи автоматӣ нест (ниг. §12).

---

## 3. Assumptions & Open questions

Манбаи расмӣ: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md), [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md). Ин ҷо танҳо хулосаи domain-specific.

**Assumptions:**
- **A-ANL-1:** Metric definition-ҳо дар **код** нигоҳ дошта мешаванд (declarative registry, ниг. §5), на дар DB. Тағйири таъриф = code change + review + test, на config-и runtime.
- **A-ANL-2:** MVP дар **як PostgreSQL** кор мекунад; read model-ҳо дар ҳамон database (шояд дар schema/table-и алоҳидаи `analytics_*`). Ягон анбори алоҳидаи маълумот (separate warehouse) нест.
- **A-ANL-3:** Ҳамаи метрикаҳо **tenant-scoped**-анд; ҳар read-model row `company_id` дорад. Истиснои ягона — метрикаҳои platform-level барои Super Admin, ки ба маълумоти бизнеси tenant-ҳо дастрасӣ надоранд (танҳо шумораи ширкат, обуна ва ғ. — ниг. [subscriptions.md](./subscriptions.md)).
- **A-ANL-4:** Timezone барои bucket-и рӯз/моҳ = **timezone-и Company** (`Company.timezone`), на UTC хом. Ҳисоб дар DB бо `AT TIME ZONE` (ниг. §12).
- **A-ANL-5:** «Basic» дар MVP = маҷмӯи маҳдуди tile/отчёт, ки дар [reports-catalog](../02-product/reports-catalog.md) феҳрист шудааст; беш аз он future аст.

**Open questions:**
- **OQ-ANL-1:** Барои cross-domain read model — **event-driven projection** (analytics ба event гӯш медиҳад ва ҷадвали худро нав мекунад) ё **materialized view** (SELECT аз ҷадвали домейнҳо)? Ҳарду дар §6, интихоб per-metric. Умумӣ: mat view барои MVP оддитар, event-driven барои freshness.
- **OQ-ANL-2:** Staleness SLO чанд бошад? Пешниҳод: дашборд ≤ 5 дақиқа, отчёти молиявӣ ≤ 15 дақиқа, live tile (масалан «имрӯз») ≤ 60 сония. Қарори маҳсулот.
- **OQ-ANL-3:** Оё `analytics` app-и алоҳида бошад ё ба ҳар домен read-model супорида шавад? (такрори [product-map O-3](../02-product/product-map.md)). Ҳозир: app-и алоҳида ки read model-ҳоро **соҳибӣ** мекунад, домейнҳо тавассути event онро пур мекунанд.
- **OQ-ANL-4:** Export-и калон (масалан 100k сатр) — лимити сатр чанд бошад пеш аз async шудан? Пешниҳод: > 5 000 сатр → Celery async + signed URL.
- **OQ-ANL-5:** Оё scoped user (Sales manager) метавонад суммаҳои умумии ширкатро бинад ё танҳо scope-и худ? Пешфарз: **танҳо scope-и худ** (ниг. §8). Тасдиқи маҳсулот лозим.

---

## 4. Actors (Иштирокчиён)

Манбаи расмӣ: [`../02-product/user-roles.md`](../02-product/user-roles.md), [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

| Actor | Дастрасӣ ба analytics |
|---|---|
| **Company Owner / Admin** | Ҳамаи метрика/отчёт дар доираи ширкат (scope = company). Export. |
| **Manager / Head of Sales** | Метрикаҳои фурӯш/воронка дар доираи **branch/project**-и худ (scope-filtered). |
| **Sales agent** | Танҳо метрикаҳои **own-record** (лидҳо/фурӯши худаш), агар иҷозат дода шавад. |
| **Finance** | Отчётҳои молиявӣ (план-факт, ДЗ, cash-flow базавӣ) — ниг. [finance.md](./finance.md). |
| **System (Celery Beat / event workers)** | Refresh-и read model-ҳо, генератсияи async export. |
| **Super Admin (platform)** | Танҳо **platform-level** метрика (шумораи tenant, обуна, фаъолнокӣ). **Ба маълумоти бизнеси дохилии ширкат дастрасӣ НЕ дорад** (ниг. §14). |
| **Customer (portal)** | Analytics-и дохилии ширкатро **НЕ** мебинад. Портал танҳо маълумоти шахсии худи Customer-ро нишон медиҳад (ин домени analytics нест). |

---

## 5. Metric definitions store (Феҳристи таърифи метрикаҳо)

Ҳастаи домен. Ин **як registry** аст ки муайян мекунад **чӣ** метрика вуҷуд дорад ва **чӣ гуна** ҳисоб мешавад — ҷудо аз он ки **дар куҷо** нишон дода мешавад.

### 5.1 Ҷойгиршавӣ — код, на DB (Decision)

**Decision:** Metric definition-ҳо дар **код** (declarative Python registry) нигоҳ дошта мешаванд, версиякунандашуда дар git, на дар ҷадвали DB-и runtime-editable.

- **Rationale:** формула = логикаи тиҷоратӣ; вай бояд **review, test (golden numbers), ва diff** шавад. Тағйири ногаҳонии формула дар production метавонад ҳама отчётро вайрон кунад.
- **Trade-off:** тағйири метрика deploy талаб мекунад (на config-и лаҳзаина). Барои маҳсулоти молиявӣ ин **фазилат** аст, на нуқс.
- **Risk:** registry метавонад калон/номунтазам шавад. Mitigation: як schema-и қатъӣ (поён) + validation дар CI.
- **Alternative (рад шуд):** metric builder-и DB-и dynamic — рад шуд барои MVP: injection risk, набудани review, мушкилии тест. Метавонад дар future (no-code) баргардад.

### 5.2 Схемаи `MetricDefinition`

Ҳар метрика бо ин майдонҳо муайян мешавад (declarative):

| Field | Type | Тавзеҳ |
|---|---|---|
| `code` | slug, unique | Мошинхон: `sales.revenue_period`, `crm.lead_to_client_rate`, `units.sold_ratio`. Формат `domain.metric`. |
| `title` | i18n key | Номи намоишӣ (TJ/RU). |
| `category` | enum | `sales` \| `crm` \| `finance` \| `inventory` \| `activity`. |
| `value_type` | enum | `count` \| `money` \| `percent` \| `days` \| `ratio`. Барои формат/round дар UI. |
| `source_read_model` | str | Кадом read model/mat view мехонад (масалан `analytics_sales_daily`). |
| `aggregation` | enum | `sum` \| `count` \| `count_distinct` \| `avg` \| `ratio`. |
| `numerator` / `denominator` | expr | Танҳо барои `ratio` (масалан converted ÷ total). |
| `grain` | enum | Минималии bucket: `day` \| `week` \| `month` \| `quarter` \| `none`. |
| `dimensions` | list | Кадом буришҳо иҷозат доранд: `branch`, `project`, `building`, `unit_type`, `owner_user`, `source`, `status`, `currency`. |
| `default_filters` | dict | Масалан `{ "exclude_reversed": true }`. |
| `permission` | str | Permission code барои дидан: `analytics.view_dashboard`, `reports.view_financial`. |
| `scope_field` | str | Кадом майдон барои scope-filter (масалан `branch_id`, `owner_user_id`). Ниг. §8. |
| `currency_aware` | bool | Агар `money` — ҷамъ per-currency (§12). |
| `refresh_policy` | ref | Истинод ба refresh strategy (§7). |
| `description` | text | Таъриф ба забони инсон + edge case-ҳо (масалан «сторно хориҷ мешавад»). |

**Пример (declarative, кӯтоҳ — на коди production):**

```python
Metric(
    code="crm.lead_to_client_rate",
    title_key="metric.lead_to_client_rate",
    category="crm",
    value_type="percent",
    aggregation="ratio",
    source_read_model="analytics_funnel_daily",
    numerator="clients_created",       # Lead-ҳое ки Client шуданд
    denominator="leads_created",       # ҳамаи Lead-ҳои воридшуда
    grain="month",
    dimensions=["branch", "project", "source", "owner_user"],
    permission="analytics.view_dashboard",
    scope_field="owner_user_id",
    default_filters={"exclude_disqualified": False},
)
```

> **Терминология қатъӣ:** `Lead ≠ Client ≠ Customer` (ниг. [GLOSSARY](../GLOSSARY.md)). Метрикаи «конверсия» бояд дақиқ гӯяд кадом гузариш: `Lead → Client` (qualification) ё `Client → Customer` (харид). Номи метрика набояд ин фарқро гум кунад.

### 5.3 Чаро registry, на SELECT-и парокандаи ҳар ҷо
Як таъриф → истифода дар: (1) dashboard tile, (2) report column, (3) export, (4) API `POST /analytics/query`. Ҳамааш ҳамон рақамро медиҳад. Ин **consistency**-и рақамҳоро кафолат медиҳад — «дар дашборд 42, дар отчёт 40» намешавад.

---

## 6. Aggregation strategy (Стратегияи ҷамъбандӣ)

Се қабат:

```
[Source of truth]            [Read models / projections]        [Serving]
properties/crm/bookings/  →  analytics_* tables  |  MAT VIEWs  →  Metric query engine
finance/approvals            (company_id, dims, as_of)            (+scope +permission +filters)
   (write side)                    (read side, analytics-owned)        (API / dashboard)
```

### 6.1 Се усули ҷамъбандӣ ва интихоби гибридӣ (Decision)

| Усул | Кай | Плюс | Минус |
|---|---|---|---|
| **(a) Live query** (SELECT…GROUP BY дар лаҳза, тавассути service layer-и домен) | метрикаи хурд/арзон, ниёз ба freshness (масалан «имрӯз») | ҳамеша тоза, migration нест | вазн ба DB, наметавонад мураккаб бошад |
| **(b) Materialized view** (Postgres `MATERIALIZED VIEW`, refresh давравӣ) | aggregate-и устувор/вазнин (rollup-и chessboard, sales daily) | хониш зуд, оддӣ дар MVP | staleness, refresh cost, ба ҷадвали домейн вобаста (coupling) |
| **(c) Event-driven incremental** (analytics ба domain event гӯш медиҳад ва ҷадвали худро incremental нав мекунад) | high-frequency, freshness лозим, boundary-clean | тозатарин, incremental, boundary-и тоза | мураккабтарин, ниёз ба reconciliation |

**Decision (MVP):** **гибрид** —
- Метрикаҳои дашборди асосӣ → **(b) materialized view** (оддӣ, кофӣ барои staleness ≤ 5 дақ.).
- Метрикаҳои «имрӯз / live» ва KPI-и хурд → **(a) live query** тавассути **service method**-и домени соҳиб (масалан `bookings.services.count_active_bookings(company_id, scope)`), **НЕ** reach-in-и мустақими ORM.
- Метрикаҳои муҳими cross-domain бо freshness (future) → **(c) event-driven**.

### 6.2 Қоидаи вобастагӣ (dependency rule) — муҳим

Modular monolith: `analytics` танҳо ба `common` вобаста аст ва **direct ORM reach-in** ба ҷадвалҳои домейнҳои дигар **манъ** аст (ниг. [ADR-001](../14-decisions/ADR-001-modular-monolith.md), [product-map](../02-product/product-map.md)). Ду роҳи мутобиқ:

1. **Event-driven projection** — домейн event мебарорад (`unit.status_changed`, `payment.recorded`, `lead.created`), analytics subscribe мекунад ва **ҷадвали худ (`analytics_*`, ки analytics соҳиб аст)**-ро нав мекунад. **Boundary тоза.**
2. **Query service** — домейн метод-и read-only мебарорад (масалан `finance.read.ar_by_project(company_id)`), analytics онро мехонад. Boundary тоза.

> **Materialized view = истиснои прагматикӣ (tolerated coupling).** Mat view дар сатҳи DB аз ҷадвали домейн `SELECT` мекунад — ин техникӣ read-in ба schema-и домейн аст. Мо инро барои MVP **иҷозат медиҳем** (read-only, DB-managed), вале ҳамчун **coupling risk** қайд мекунем: агар домейн schema-и худро дигар кунад, mat view мешиканад. Mitigation: mat view-ҳо дар як ҷои марказӣ феҳрист ва дар migration-и домейн санҷида мешаванд; дар future ба (c) кӯчиш.

**Rationale:** MVP-ро содда нигоҳ медорад (mat view-ро Postgres мебарад), вале boundary-ро дар ҷои муҳим (event) нигоҳ медорад.
**Trade-off:** ду механизм (event + mat view) — бори нигоҳдорӣ.
**Alternative (рад шуд):** ҳама чиз event-driven аз рӯзи аввал — рад шуд: аз ҳад зиёд муҳандисӣ барои MVP.

### 6.3 Read model — намунаи ҷадвал

```
analytics_sales_daily
  company_id      FK  (tenant scope — HAR row)
  day             date            -- bucket дар timezone-и Company
  branch_id       FK  null
  project_id      FK  null
  unit_type       enum null
  currency        char(3)         -- money per-currency
  units_sold      int
  revenue         Decimal(14,2)   -- НЕ float
  bookings_count  int
  as_of           timestamptz     -- кай ин row охирин ҳисоб шуд
  PRIMARY KEY (company_id, day, branch_id, project_id, unit_type, currency)
```

Метрика rollup-и минималии lowest-grain нигоҳ медорад (day + dimension-ҳо). Query engine аз ин по boolean filter + `GROUP BY` метавонад ба moҳ/квартал ва ба scope буришҳо созад — **бе такрори ҳисоб**.

---

## 7. Refresh (Навсозӣ)

Ҳар read model як **refresh policy** дорад. Ҷадвали идоракунӣ:

| Read model | Усул | Frequency (пешниҳод) | Staleness SLO | Trigger |
|---|---|---|---|---|
| `analytics_sales_daily` | mat view (`REFRESH … CONCURRENTLY`) | ҳар 5 дақ. + ҳангоми `sale.completed` event | ≤ 5 дақ. | Celery Beat + event |
| `analytics_funnel_daily` | event-driven incremental | on-event | ≤ 60 сония | domain events (crm) |
| `analytics_unit_status` (chessboard rollup) | event-driven incremental | on-event | near-real-time | `unit.status_changed` |
| `analytics_ar` (дебиторка) | mat view | ҳар 15 дақ. | ≤ 15 дақ. | Celery Beat |
| `live` tile (масалан «бронҳои фаъоли имрӯз») | live query | — | 0 (freshness) | on-request |

**Механизмҳо:**
- **Materialized view** — `REFRESH MATERIALIZED VIEW CONCURRENTLY` (талаб unique index → блок накардани хонандагон). Refresh дар Celery task, бо **advisory lock** (`pg_advisory_lock`) то refresh-и параллелӣ рух надиҳад.
- **`as_of` дар ҳар row/model** — ҳар read model timestamp дорад; API онро бармегардонад, UI «данные на 14:32» нишон медиҳад. Ин staleness-ро шаффоф мекунад.
- **Idempotent rebuild** — ҳар read model як job-и **full rebuild** дорад (аз source аз нав месозад) барои reconciliation агар event гум/бетартиб ояд (§13). Rebuild бояд idempotent бошад (ҳамон вуруд → ҳамон натиҷа).
- **Backfill** — ҳангоми илова кардани метрикаи нав ё Excel import-и таърихӣ, rebuild барои давраи гузашта иҷро мешавад.

**Decision (refresh cadence config):** cadence дар код (registry) муайян мешавад, вале **per-company override** имконпазир (ширкати калон метавонад cadence-и зудтар/сусттар гирад) — future, ниг. OQ-ANL-2.
**Trade-off:** refresh зуд = бори DB зиёд; суст = staleness. `as_of` + SLO ин trade-off-ро идорашаванда мекунад.
**Risk:** `REFRESH` бе `CONCURRENTLY` хонандагонро блок мекунад. Mitigation: ҳамеша `CONCURRENTLY` + unique index.

---

## 8. Permissions & scope-awareness (Иҷозат ва доира)

Манбаи расмӣ: [permissions-matrix](../02-product/permissions-matrix.md), [user-roles](../02-product/user-roles.md). AuthZ = RBAC + scope (company / branch / project / own-record), permission = string `domain.action`.

### 8.1 Ду сатҳи санҷиш
1. **Metric-level permission** — оё actor умуман ин метрика/отчётро дида метавонад? (`MetricDefinition.permission`, масалан `reports.view_financial`). Агар не → метрика дар catalog/dashboard **пинҳон** (403 дар API).
2. **Row-level scope filter** — ҳамон метрика барои actor-ҳои гуногун **рақами гуногун** медиҳад, вобаста ба scope.

### 8.2 Чаро scope-и aggregate мушкил аст (Decision)

Метрикаи aggregate-ро наметавон як маротиба барои тамоми ширкат ҳисобу cache карда, ба ҳама дод. Sales agent бояд танҳо суммаи **худ**-ро бинад, Manager — филиали худ.

**Decision:** read model-ҳо дар **lowest grain бо dimension-ҳои scope** (`branch_id`, `project_id`, `owner_user_id`) нигоҳ дошта мешаванд; query engine ҳангоми хониш **scope-и actor-ро ҳамчун `WHERE` илова мекунад** ва аз нав `GROUP BY`/`SUM` мекунад.

```
Company Owner:   WHERE company_id = :c
Manager (branch): WHERE company_id = :c AND branch_id IN (:allowed_branches)
Sales agent (own): WHERE company_id = :c AND owner_user_id = :me
```

- **Rationale:** як read model → ҳама scope; scope-filter дар serving, на дар storage. Такрори read model барои ҳар роль нест.
- **Trade-off:** cache бояд **per-scope key** бошад (§16), на per-company. Cache hit паст мешавад.
- **Risk (CRITICAL):** агар scope-filter фаромӯш шавад → корбар маълумоти зиёдатӣ мебинад (over-scope leak). Mitigation: scope-filter дар **як** query engine марказонида, тест-и мушаххас (§17), default-и deny.
- **Alternative (рад шуд):** read model-и алоҳида барои ҳар scope — рад шуд: таркиши шумораи ҷадвал ва refresh.

> **Пешфарз (OQ-ANL-5):** scoped user **суммаи умумии ширкатро НЕ мебинад** — танҳо доираи худро. Company-wide танҳо барои роль-и дорои company scope.

---

## 9. Tenant scoping (Ҷудокунии tenant) — CRITICAL

Ниг. [ADR-002](../14-decisions/ADR-002-multi-tenancy.md). Shared DB + shared schema → **cross-tenant query = CRITICAL risk**.

- **Ҳар read model row `company_id` дорад** (FK→Company). Ягон истисно барои маълумоти бизнес.
- **Tenant-scoped base manager** — read model-ҳо ҳамон manager-и tenant-scoped-ро истифода мебаранд; `company_id` аз middleware/JWT меояд, на аз параметри клиент.
- **Materialized view-ҳо `company_id`-ро дар бар мегиранд** ва query engine **ҳамеша** бо `company_id = current_company` филтр мекунад. Mat view бе `company_id` = манъ.
- **Platform-level (Super Admin)** — метрикаҳои cross-tenant (шумораи ширкат, обуна, MRR) дар read model-и **алоҳидаи platform** ки **маълумоти бизнеси дохилии tenant-ро дар бар намегирад** (танҳо метаданҳо: шумора, ҳолати обуна). Super Admin наметавонад «фурӯши ширкати X»-ро бинад.

**Failure guard:** ҳар query бе `company_id` filter бояд дар test/CI ошкор шавад (ниг. §17). Пешниҳод: manager-и default ки бе scope query-ро rад мекунад (мисли домейнҳои дигар).

---

## 10. Data model (Хулосаи схема)

Ҷадвалҳои асосии `analytics` (соҳибии analytics; манбаъ дар домейнҳои дигар):

| Table / object | Намуд | Мақсад |
|---|---|---|
| *(code registry)* `MetricDefinition` | код, DB нест | Феҳристи метрика (§5). |
| `analytics_sales_daily` | table / mat view | Rollup-и фурӯш (day × dims × currency). |
| `analytics_funnel_daily` | table (event-driven) | Lead→Client→Customer воронка. |
| `analytics_unit_status` | table (event-driven) | Chessboard rollup: count per status/project. |
| `analytics_ar` | mat view | Дебиторка (overdue buckets 0-30/30-60/60+). |
| `ReportDefinition` | код/DB | Таърифи отчёт (сутунҳо = metric-ҳо, filter-ҳо, layout). Ниг. [reports-catalog](../02-product/reports-catalog.md). |
| `ReportExport` | table | Сабти export: `company_id`, `actor`, `report_code`, `params`, `format`, `status`, `file_id`(→ files), `row_count`, `created_at`. Барои audit (§15). |

**`ReportExport` fields (кӯтоҳ):**

```
id UUID · company_id FK · actor_user_id FK · report_code · params JSONB
format enum(csv|xlsx|pdf) · status enum(pending|running|done|failed)
file_id FK→file_metadata null · row_count int · error text null
requested_at · finished_at
```

Метаданҳои файли export дар Postgres, binary дар object storage (MinIO/S3), private bucket + signed URL, **authorization пеш аз signing** (ниг. [ADR-008](../14-decisions/ADR-006-object-storage.md)).

Related: [entity-catalog](../05-data/entity-catalog.md), [status-transitions](../05-data/status-transitions.md), [invariants](../05-data/invariants.md).

---

## 11. Workflow (Ҷараёнҳо)

### 11.1 Боркунии дашборд
1. Клиент `GET /api/v1/analytics/dashboard?period=2026-07`.
2. Middleware `company_id` + scope-и actor-ро мегузорад.
3. Барои ҳар tile: permission check → аз metric registry → аз read model бо `company_id` + scope filter хониш.
4. Ҷавоб: рақамҳо + `as_of` + currency breakdown (агар money).

### 11.2 Генератсияи отчёт / export
```
POST /analytics/reports/{code}/export  (format, filters, Idempotency-Key)
  ├─ permission + scope check
  ├─ агар хурд (≤5k row) → sync → CSV/XLSX inline
  └─ агар калон → ReportExport(pending) → Celery task
        ├─ месозад файл → object storage
        ├─ ReportExport(done, file_id, row_count)
        └─ notify (ниг. notification-matrix) + signed URL дар GET
```
- **Idempotency-Key** барои export-и такрорӣ (ADR-009) — ду клики паиҳам ду файл насозад.
- Signed URL танҳо баъди санҷиши он ки actor ҳамон `company_id` + иҷозат дорад.

### 11.3 Refresh cycle
Celery Beat → refresh task-и mat view (advisory lock, `CONCURRENTLY`) → `as_of` нав. Event worker → incremental update-и `analytics_funnel_daily` / `analytics_unit_status`.

---

## 12. Validation & Edge cases

**Validation (query API):**
- `dimensions` ва `filters` танҳо аз **whitelist**-и `MetricDefinition.dimensions` (пешгирии injection — §14).
- `period` дар доираи иҷозатшуда (масалан ≤ 24 моҳ дар як query); granularity ≤ max.
- `metric code` вуҷуд дошта бошад ва permission иҷозат диҳад, вагарна унифицированный error envelope (ниг. [errors](../06-api/errors.md)).

**Edge cases:**
| Ҳолат | Рафтор |
|---|---|
| **Timezone** — рӯз дар кадом минтақа? | Bucket дар `Company.timezone` (`day AT TIME ZONE company.tz`), на UTC хом (A-ANL-4). |
| **Валютаи омехта** (TJS + USD дар як лоиҳа) | Ҷамъ **per-currency** ҷудо; ягон FX auto-convert нест. Метрикаи money ҳамеша currency-breakdown бармегардонад. |
| **Сторно / reversal** (пардохт/фурӯши баргардонидашуда) | Read model бояд reversal-ро инъикос кунад — ledger immutable аст, correction = reversal (ADR-010). `default_filters.exclude_reversed` барои net. |
| **Тақсим ба сифр** (ratio, denominator=0) | Метрика `null` бармегардонад (на «0%» на error); UI «—» нишон медиҳад. |
| **Tenant холӣ** (нав, бе маълумот) | Ҳама метрика `0`/`null`, дашборд empty-state, на error. |
| **Deleted/archived project** | Read model soft-delete-ро эҳтиром мекунад; отчёти таърихӣ метавонад archived-ро дар бар гирад (filter). |
| **Event дер расид** (late/out-of-order) | Incremental idempotent; reconciliation rebuild рақами дурустро мегузорад (§13). |

---

## 13. Failure scenarios (Сенарияҳои нокомӣ)

| Сенария | Таъсир | Ҳимоя / барқарорсозӣ |
|---|---|---|
| `REFRESH MATERIALIZED VIEW` ноком/қулф | Staleness мемонад | Advisory lock + retry дар Celery; alert агар `as_of` аз SLO гузашт. |
| **Event гум/дубл шуд** (incremental read model) | Рақами funnel/unit-status галат | Idempotent handler (upsert по key) + **davravӣ full rebuild** (reconciliation job) ки source-ро як хел месозад. |
| **Read model ва source ихтилоф** | «Дашборд ≠ реалӣ» | Reconciliation job тафовутро ошкор/ислоҳ; `as_of` шаффоф. |
| **Export-и калон timeout/OOM** | Файл насохта | Celery async + streaming write (chunked), лимити row (OQ-ANL-4); `ReportExport(failed, error)`. |
| **Query-и вазнин DB-ро бор мекунад** | Кундшавии умумӣ | statement_timeout, read model-и pre-aggregated, index (§16). |
| **Scope filter фаромӯш** | Over-scope leak (CRITICAL) | Centralized query engine, deny-by-default, test (§17). |

---

## 14. Security

Ниг. [threat-model](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL)** — §9. Ҳар query `company_id`-filter; cross-tenant = манъи қатъӣ; platform metrics ба маълумоти tenant дастрасӣ надоранд.
- **Permission-aware** — §8; metric-level + row-level scope. Default deny.
- **Injection (dynamic filter/dimension)** — dimension/filter танҳо аз whitelist-и registry; ягон raw SQL аз input клиент. Параметризатсия ҳатмӣ.
- **Export authorization** — signed URL танҳо баъди санҷиши `company_id` + permission; bucket private (ADR-008).
- **Data exfiltration** — export = роҳи асосии берун баровардани маълумот; ҳар export audit мешавад (§15), лимити row/rate-limit пешниҳод.
- **PII дар aggregate** — метрикаҳои aggregate PII-и хом (телефон, паспорт) фош накунанд; drill-down ба сатҳи record permission-и алоҳида талаб мекунад.
- **k-anonymity** — лозим НЕ (single-tenant, маълумоти худи ширкат), вале platform-level метрика набояд tenant-и алоҳидаро ошкор кунад.

---

## 15. Audit

Ниг. append-only `audit_log` (ADR-010).

- **Export = audit-и ҳатмӣ** — кӣ, кай, кадом отчёт, кадом filter, чанд сатр (`ReportExport` + `audit_log`: `action=report.export`, `entity_type=ReportExport`). Ин барои таҳқиқи exfiltration муҳим.
- Тағйири `MetricDefinition` дар код тавассути git history audit мешавад (на runtime).
- Дидани дашборд одатан audit намешавад (шумораи зиёд); танҳо export/download.

---

## 16. Performance

- **Pre-aggregation** — read model-и lowest-grain; query engine аз он rollup мекунад, на аз source scan.
- **Index** — `analytics_*` bo `(company_id, day)` ва dimension-ҳои scope (`branch_id`, `owner_user_id`) index; `REFRESH CONCURRENTLY` unique index талаб мекунад.
- **Partitioning (future)** — read model-и калон по `company_id` range/hash ё по `day` (declarative partitioning). MVP: index кофӣ.
- **Caching (Redis)** — натиҷаи метрика бо key = `company_id + scope_hash + metric + params + as_of`. Cache бо `as_of` invalidate мешавад (refresh нав → key нав). **Scope-и cache бояд шомили scope-и actor бошад** вагарна leak (§8).
- **Query timeout** — `statement_timeout` барои query-и аналитикӣ то transaction path-ро сар накунад.
- **Async export** — калон → Celery, то request-thread банд нашавад.
- **N+1 guard** — dashboard-и бисёр-tile бо як batch query, на per-tile round-trip.

---

## 17. Testing

- **Golden-number tests** — барои ҳар метрика fixture-и маълум → рақами интизорӣ (масалан 10 Lead, 3 Client → rate = 30%). Регресияи формуларо мегирад.
- **Scope tests (CRITICAL)** — Sales agent танҳо рақами худ, Manager танҳо филиали худ; owner company-wide. Тасдиқи он ки scoped user company-wide-ро **НЕ** мебинад.
- **Tenant isolation test (CRITICAL)** — read model-и tenant A ба query-и tenant B **ҳеҷ гоҳ** намеояд; query бе `company_id` filter fail шавад.
- **Reversal test** — сторнои пардохт → метрикаи revenue кам шавад (net).
- **Refresh idempotency** — refresh дукарата = ҳамон натиҷа; event replay = ҳамон read model.
- **Reconciliation test** — event гум кун → full rebuild рақами дурустро барқарор кунад.
- **Timezone test** — фурӯш дар 23:30 (tz-и Company) дар рӯзи дуруст афтад, на UTC.
- **Currency test** — TJS+USD ҷудо ҷамъ, бе конвертатсия.

---

## 18. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| **Cross-tenant leak** аз read model/mat view бе `company_id` | CRITICAL | Centralized manager, deny-default, isolation test (§9, §17). |
| **Over-scope leak** — scoped user рақами зиёдатӣ мебинад | High | Centralized scope filter, scope test (§8). |
| **Mat view coupling** — тағйири schema-и домейн mat view-ро мешиканад | Medium | Феҳристи марказӣ, санҷиш дар migration-и домейн; кӯчиш ба event-driven. |
| **Staleness нофаҳмо** — корбар рақами кӯҳнаро реалӣ мешуморад | Medium | `as_of` дар UI ҳатмӣ; SLO + alert. |
| **Event drift** — read model оҳиста аз source дур мешавад | Medium | Reconciliation full-rebuild давравӣ. |
| **Export = exfiltration vector** | Medium | Audit + rate-limit + row-limit (§14, §15). |
| **Метрикаи омехта-currency галат ҷамъ** | Medium | `currency_aware`, per-currency ҷамъ, test. |

---

## 19. Open questions

Ниг. §3 ва [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Асосӣ: OQ-ANL-1 (mat view vs event-driven per metric), OQ-ANL-2 (staleness SLO), OQ-ANL-4 (лимити async export), OQ-ANL-5 (оё scoped user company-wide-ро бинад — пешфарз: НЕ).

---

## 20. Acceptance criteria

- [ ] Metric registry-и declarative вуҷуд дорад; ҳар метрика `code`, `permission`, `scope_field`, `value_type` дорад.
- [ ] Ҳамон метрика дар dashboard, report, export **ҳамон рақам**-ро медиҳад (як source).
- [ ] Ҳар `analytics_*` read model `company_id` + `as_of` дорад; UI `as_of`-ро нишон медиҳад.
- [ ] Query бе `company_id` filter дар test fail мешавад (tenant isolation).
- [ ] Scoped user (Sales agent/Manager) танҳо доираи худро мебинад; тест исбот мекунад.
- [ ] Materialized view бо `REFRESH … CONCURRENTLY` + advisory lock refresh мешавад.
- [ ] Full-rebuild (reconciliation) job барои ҳар event-driven read model мавҷуд ва idempotent аст.
- [ ] Export-и калон async (Celery) + signed URL бо authorization пеш аз signing; ҳар export audit мешавад.
- [ ] Метрикаи money currency-aware (per-currency, бе FX); ratio бо denominator=0 → `null`.
- [ ] Метрикаҳо ва отчётҳои MVP бо [reports-catalog](../02-product/reports-catalog.md) мувофиқанд.

---

## Related documents
- Терминология: [`../GLOSSARY.md`](../GLOSSARY.md) (Lead ≠ Client ≠ Customer; Booking ≠ Contract ≠ Sale)
- Отчётҳо (source of truth): [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)
- Модулҳо 21/33: [`../02-product/product-map.md`](../02-product/product-map.md), [`../02-product/modules.md`](../02-product/modules.md)
- Қарорҳо: [`../DECISIONS.md`](../DECISIONS.md) — [ADR-001 Modular Monolith](../14-decisions/ADR-001-modular-monolith.md), [ADR-002 Multi-tenancy](../14-decisions/ADR-002-multi-tenancy.md), [ADR-008 File storage](../14-decisions/ADR-006-object-storage.md), [ADR-009 API](../06-api/api-principles.md), [ADR-010 Money & ledger](../14-decisions/ADR-010-audit-log.md)
- Нақшҳо/иҷозатҳо: [`../02-product/user-roles.md`](../02-product/user-roles.md), [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)
- Қоидаҳои бизнес: [`../02-product/business-rules.md`](../02-product/business-rules.md)
- Домейнҳои манбаъ: [`./crm.md`](./crm.md), [`./bookings.md`](./bookings.md), [`./properties.md`](./properties.md), [`./finance.md`](./finance.md), [`./approvals.md`](./approvals.md), [`./subscriptions.md`](./subscriptions.md)
- Entity/status/invariants: [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md), [`../05-data/status-transitions.md`](../05-data/status-transitions.md), [`../05-data/invariants.md`](../05-data/invariants.md)
- API/errors/events: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md), [`../06-api/errors.md`](../06-api/errors.md), [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md), [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Security: [`../08-security/threat-model.md`](../08-security/threat-model.md)
- Notifications: [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)
- Assumptions / Open questions: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md), [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
