# Phase 10 — Analytics & Mobile (Аналитика ва мобилӣ)

> **Roadmap phase.** Ин ҳуҷҷат нақшаи иҷроии (delivery plan) ду блоки марҳилаи
> **Operations** аст: (1) **Analytics / BI dashboards** — тавсеаи дашбордҳои
> Core то аналитикаи амиқтар (drill-down, trend, comparison, scheduled export)
> ва (2) **Flutter mobile app** — мобилӣ бар ҳамон API-и Core.
> Ин ҷо **чӣ, бо кадом тартиб ва бо кадом критерияи қабул** сохта мешавад — на
> тавсифи домен.
>
> **Диққат — рақамгузорӣ:** дар [master-roadmap](./master-roadmap.md) BI/Mobile
> ҳамчун **Phase 9 (Operations)** гурӯҳбандӣ шудааст (streams 9.1 BI, 9.3 Flutter).
> Ин файл ҳамон корро бо номи ҳамоҳангшуда **"Phase 10 — Analytics & Mobile"**
> ба тафсил мебарорад. Ихтилофи рақамро ҳал кун → **[OQ-RM10-1](#13-open-questions--assumptions)**.
>
> Истилоҳ → [GLOSSARY](../GLOSSARY.md) · Қарорҳо → [DECISIONS](../DECISIONS.md) ·
> Assumptions → [ASSUMPTIONS](../ASSUMPTIONS.md) · Open Q → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

| | |
|---|---|
| **Phase** | 10 — Analytics & Mobile |
| **Stream (master)** | 9.1 BI/reports · 9.3 Flutter app ([master-roadmap](./master-roadmap.md)) |
| **Status** | Draft · v0.1 |
| **Марҳилаи маҳсулот** | Operations (баъд аз Core/MVP ва Phase-и Finance/Payments) |
| **Domains (apps)** | Нав: `analytics` (read-only aggregation). Мобилӣ = client нав, backend нав НЕ |
| **Depends on** | Core бутун: Properties, CRM, Sales/Bookings, Contracts, Finance/Payments, Auth, RBAC, Audit, Events, Notifications |
| **Blocks** | Phase-и Intelligence/AI (lead scoring, forecast) — онҳо read-model-и `analytics`-ро ҳамчун feature store истифода мебаранд |

---

## 1. Objective (Ҳадаф)

Дар охири ин phase:

1. **Роҳбарият (Owner/Finance/Sales/Construction managers)** аналитикаи
   амалиётиро на танҳо ҳамчун KPI-tile, балки бо **drill-down (амиқшавӣ)**,
   **trend (равиш бо вақт)**, **comparison (муқоисаи давра/проект/агент)** ва
   **scheduled export (экспорти нақшавӣ)** мегиранд.
2. Ҳамаи метрика аз **як read-model-и аналитикӣ** (materialized aggregates)
   мехонанд — як таърифи расмии "revenue", "conversion", "debt" барои ҳама
   (SOURCE OF TRUTH → [reports-catalog](../02-product/reports-catalog.md)).
3. Корбарони саҳроӣ (Sales agent, Construction manager, Owner) аз
   **Flutter mobile app** ба вазифаҳои асосӣ дастрасӣ доранд: login (staff
   email/OTP + TOTP; customer phone+OTP), дашборди сабук, CRM (Lead/Activity),
   Chessboard-lit (read + hold), push notification.
4. Мобилӣ ва веб **ҳамон API-и `/api/v1/`**-ро истифода мебаранд — backend-и
   дугона (fork) вуҷуд надорад ([DECISIONS](../DECISIONS.md): API-first, mobile-ready).

**Outcome:** роҳбар қарорро аз рӯи рақами боэътимоди дар телефонаш мебинад, ва
агент/бинокор бе ноутбук дар объект кор мекунад.

**Метрикаи муваффақият (Assumption A-RM10-1 — тасдиқ дар product):**
- Дашборди аналитикӣ (12 моҳ trend + drill-down) < 800ms p95 аз read-model.
- Cold start-и mobile app → интерактивӣ < 3s (mid-range Android, Assumption).
- Feature parity-и mobile MVP бо customer-portal + agent core-flows ≥ 90%.

---

## 2. Scope (Доираи phase)

Ба mini-release-ҳои мустақил тақсим — ҳар кадом алоҳида deploy/тест мешавад:

| Release | Ном | Мазмуни асосӣ | Стрим |
|---|---|---|---|
| **R1** | Analytics read-model | app `analytics`, materialized aggregate tables, refresh jobs (Celery Beat), backfill | BI |
| **R2** | Interactive dashboards | drill-down, trend (time-series), comparison, saved views (filter presets) | BI |
| **R3** | Scheduled export & delivery | export async (Excel/CSV/PDF), scheduled reports (email/portal), signed download | BI |
| **R4** | Mobile foundation | Flutter shell, auth (staff+customer), api-client, secure storage, offline read-cache, push (FCM/APNs) | Mobile |
| **R5** | Mobile core features | dashboard-lite, CRM (Lead/Activity), Chessboard read+hold, notifications, deep-link | Mobile |

> **Тартиб (rationale):** BI пеш меравад, чунки read-model (R1) манбаи ягонаи
> метрика аст ва mobile dashboard-lite (R5) ба ҳамон API такя мекунад. R4 (shell +
> auth) пеш аз R5 (features) — бе login/api-client/push ягон feature кор намекунад.
> **Trade-off:** BI ва Mobile метавонанд паралел равуанд (ду тим), вале R5 ба R1/R2
> API вобаста аст. **Alternative (рад шуд):** аввал mobile, баъд BI — вале дашборди
> mobile бе read-model такрори мантиқи агрегатсия мешуд (drift-и метрика).

---

## 3. Out of scope (Берун аз доира — ҷудо нигоҳ дор)

- **AI / forecast / lead scoring / price recommendation** → Phase-и Intelligence
  ([13-future](../13-future/)). Ин ҷо танҳо read-model-ро тайёр мекунем, ки баъдтар
  feature store шавад.
- **Custom no-code report builder** ва **OLAP cube / external BI (PowerBI, Metabase)**
  → FUTURE ([reports-catalog §2](../02-product/reports-catalog.md)). Ин ҷо танҳо
  дашбордҳои муайяншуда + scheduled export.
- **Advanced accounting (P&L, balance sheet, cash-flow statement)** → берун
  ([reports-catalog §2](../02-product/reports-catalog.md)).
- **Online эквайринг / payment gateway** → стрими алоҳида (master 9.2), ин phase НЕ.
- **Offline write / full offline-first sync (CRDT)** дар mobile → берун; R4/R5
  танҳо **read-cache** + online-only mutation (ниг. [§9 Edge cases mobile](#9-security)).
- **Real-time collaborative editing** дар mobile → берун.
- **Basic dashboards (Owner/Sales/Construction/Finance/Basic)** худашон аллакай
  Core/MVP-анд ([reports-catalog §8–12](../02-product/reports-catalog.md)); ин phase
  онҳоро **тавсеа** мекунад (drill-down/trend), аз нав намесозад.

---

## 4. Dependencies (Вобастагиҳо)

**Backend / data:**
- Payment ledger, Contract, Booking, Lead ба таври комил кор мекунанд —
  метрика аз онҳо агрегат мешавад ([entity-catalog](../05-data/entity-catalog.md)).
- Event bus фаъол — `payment.recorded`, `booking.created`, `lead.stage_changed`
  ва ғ. барои invalidation/incremental refresh
  ([event-architecture](../04-architecture/event-architecture.md)).
- Redis cache + Celery Beat ([background-jobs](../04-architecture/background-jobs.md),
  [caching](../04-architecture/caching.md)).
- Timezone/currency policy аз [reports-catalog §5–6](../02-product/reports-catalog.md).

**Auth / security:**
- JWT access+refresh+rotation, staff (email/pass+TOTP) ва customer (phone+OTP)
  ([authentication](../06-api/authentication.md)).
- RBAC + scope, `dashboard.*.view`, `report.export`
  ([permissions-matrix](../02-product/permissions-matrix.md)).

**Frontend / mobile:**
- API contract ва error envelope собит ([api-principles](../06-api/api-principles.md),
  [errors](../06-api/errors.md)).
- Design system токенҳо ([design-system](../09-frontend/design-system.md)) —
  Flutter theme аз ҳамон палитра.
- Push provider — **Assumption A-RM10-2:** FCM (Android) + APNs (iOS) тавассути
  FCM unified → тасдиқ ([OQ-RM10-2](#13-open-questions--assumptions)).

---

## 5. Deliverables (Натиҷаҳо аз рӯи release)

### R1 — Analytics read-model
- App `analytics` (read-only; дигар app-ҳо ба он reach-in намекунанд — DECISIONS).
- Materialized aggregate tables (ниг. [§6](#6-database-changes)): daily fact
  агрегатҳо барои revenue, bookings, funnel, debt, construction progress.
- Refresh strategy: `scheduled` (Celery Beat) + `event-triggered incremental`
  барои метрикаи ҳассос (funnel realtime аз [reports-catalog §7](../02-product/reports-catalog.md)).
- Backfill command (`manage.py analytics_backfill --from --to --company`).
- Metric registry (як ҷой таъриф → SQL/manager), синхрон бо
  [reports-catalog §4](../02-product/reports-catalog.md).

### R2 — Interactive dashboards
- **Drill-down:** аз tile → рӯйхати сатрҳои асос (мас. Revenue → payment-ҳо).
- **Trend:** time-series (day/week/month bucket) бо compare-to-previous.
- **Comparison:** by project / branch / agent / period, side-by-side.
- **Saved views:** filter preset per user (нигоҳ доштани филтр+range).
- Web компонентҳо дар `charts` package ([reports-catalog §16](../02-product/reports-catalog.md)).

### R3 — Scheduled export & delivery
- Async export (Celery) → Excel/CSV/PDF → private bucket + signed URL
  ([file-security](../08-security/file-security.md)).
- **Scheduled report:** cron per user/role → email/portal delivery →
  `report.export_ready` notification ([notification-matrix](../02-product/notification-matrix.md)).
- Export audit (`report.exported`: filters, row_count, request_id).

### R4 — Mobile foundation (Flutter)
- Flutter app skeleton: routing, theme (design tokens), i18n (TJ+RU),
  environment config.
- Auth flows: staff (email/username+pass, TOTP prompt), customer (phone+OTP);
  JWT access+refresh rotation; secure token storage (Keychain/Keystore).
- `api-client` (typed, ҳамон OpenAPI аз drf-spectacular), unified error handling,
  Idempotency-Key барои mutation.
- Offline **read-cache** (local DB, TTL) + online mutation only.
- Push registration (device token → `POST /api/v1/devices/`), notification tap → deep-link.

### R5 — Mobile core features
- **Dashboard-lit:** KPI tile-ҳои асосӣ (scope-aware) аз read-model API.
- **CRM:** Lead list/detail, Activity log (call/visit/note), stage change.
- **Chessboard-lit:** read matrix + filter + **hold/release** (optimistic lock,
  row_version) — фурӯши комил (booking→contract) веб мемонад.
- **Notifications center** + deep-link ба entity.
- Device/session management (view + logout device).

---

## 6. Database changes (Тағйироти пойгоҳи додаҳо)

> Ҳамаи ҷадвалҳо **tenant-scoped** (`company_id FK→Company`, `TenantScopedManager`);
> cross-tenant query = CRITICAL ([multi-tenancy](../04-architecture/multi-tenancy.md)).
> Read-model **hard delete намешавад** — rebuild/backfill.

### R1 — aggregate (fact) tables
Схемаи "wide daily fact" — як сатр ба (company, date, dimension-key):

```text
analytics_daily_sales_fact
  id, company_id, date,
  project_id NULL, branch_id NULL,           -- dimension keys (NULL = "all/rollup")
  bookings_created int, bookings_active int,
  contracts_signed int, contract_value_tjs numeric(18,2),
  units_sold int,
  refreshed_at, source_row_version bigint      -- барои incremental
  UNIQUE(company_id, date, project_id, branch_id)

analytics_daily_payment_fact
  id, company_id, date, project_id NULL, branch_id NULL,
  amount_collected_tjs numeric(18,2),          -- net of reversal (сторно)
  amount_expected_tjs numeric(18,2),           -- аз schedule (due)
  overdue_amount_tjs numeric(18,2),
  currency_snapshot jsonb,                      -- FX rate snapshot (reports §5)
  refreshed_at

analytics_funnel_fact
  id, company_id, date, branch_id NULL, agent_id NULL,
  stage varchar, lead_count int, converted_count int,
  refreshed_at
  UNIQUE(company_id, date, branch_id, agent_id, stage)

analytics_construction_progress_fact   -- агар domain-и construction фаъол бошад
  id, company_id, date, project_id, building_id,
  planned_pct numeric(5,2), actual_pct numeric(5,2), refreshed_at
```

- Money = `numeric(18,2)`, **НЕ float**; net-of-reversal мувофиқи ledger
  ([invariants](../05-data/invariants.md)).
- FX: сатр валютаро дар `currency_snapshot` нигоҳ медорад
  ([reports-catalog §5](../02-product/reports-catalog.md)).
- Index: `(company_id, date)` + partial аз рӯи dimension
  ([indexing-strategy](../05-data/indexing-strategy.md)).

**Alternative (рад шуд):** on-read aggregation аз ledger-и хом барои ҳар дашборд —
rationale ки рад шуд: query-и вазнин (full scan), p95 меафтад; trade-off-и
fact-table = eventual staleness (то refresh); risk = drift агар refresh нашавад →
mitigations: `refreshed_at` + alert агар кӯҳна.

### R2
- `analytics_saved_view` (id, company_id, user_id, dashboard_key, filters jsonb,
  name, created_at). Scope: танҳо соҳиби худ мебинад (own).

### R3
- `report_export_job` (id, company_id, requested_by, dashboard_key, filters jsonb,
  format, status enum[`queued`,`running`,`ready`,`failed`,`expired`], file_id NULL,
  row_count, error jsonb, requested_at, ready_at, expires_at).
- `report_schedule` (id, company_id, owner_user_id, dashboard_key, filters jsonb,
  cron_expr, delivery enum[`email`,`portal`], recipients jsonb, is_active,
  last_run_at, next_run_at). Celery Beat онро иҷро мекунад.

### R4 — mobile / devices
- `user_device` (id, company_id, user_id, platform enum[`android`,`ios`],
  push_token, app_version, os_version, last_seen_at, is_active, created_at).
  Барои push + session/device management ([authentication](../06-api/authentication.md)).
- Refresh-token rotation аллакай дар Core; mobile сатри device илова мекунад.

> **Migration:** ҳама additive (ҷадвали нав), тағйири схемаи домен НЕ → risk-и
> паст, rollback = drop read-model + rebuild.

---

## 7. APIs

> Ҳама зери `/api/v1/`, unified error envelope, pagination, RBAC+scope.
> Феҳристи расмӣ → [endpoint-catalog](../06-api/endpoint-catalog.md) (ин ҷо танҳо
> навигарии phase). Export алгоритм → [reports-catalog §16–17](../02-product/reports-catalog.md).

### R1/R2 — analytics read
| Method / Path | Мақсад | Permission | Scope |
|---|---|---|---|
| `GET /reports/{dashboard}/` | KPI-tile-ҳо (аз read-model) | `dashboard.{key}.view` | company/branch/own |
| `GET /reports/{dashboard}/trend?metric=&bucket=&range=` | time-series | ҳамон | ҳамон |
| `GET /reports/{dashboard}/drilldown?metric=&filters=` | сатрҳои асос (paginated) | ҳамон + entity read | ҳамон |
| `GET /reports/{dashboard}/compare?dimension=&values=` | side-by-side | ҳамон | ҳамон |
| `GET/POST/DELETE /reports/saved-views/` | preset-и филтр (own) | `dashboard.{key}.view` | own |

Response tile (мисол):
```json
{ "dashboard":"finance","generated_at":"2026-07-25T09:00:00+05:00",
  "currency":"TJS","filters":{"project_id":12,"range":"2026-01-01..2026-07-24"},
  "tiles":[{"key":"O-2","label":"Revenue collected","value":"1284500.00",
            "delta_pct":8.4,"as_of":"2026-07-25T06:00:00+05:00","freshness":"scheduled_1h"}] }
```
- `as_of`/`freshness` ҳатмӣ — корбар мефаҳмад рақам чӣ қадар кӯҳна аст.

### R3 — export
| Method / Path | Мақсад | Idempotency |
|---|---|---|
| `POST /reports/{key}/export` | async export → job | Idempotency-Key |
| `GET /reports/exports/{job_id}/` | status | — |
| `GET /reports/exports/{job_id}/download` | signed URL (authorization ПЕШ аз signing) | — |
| `GET/POST/PATCH/DELETE /reports/schedules/` | scheduled report CRUD | — |

### R4/R5 — mobile
| Method / Path | Мақсад | Қайд |
|---|---|---|
| `POST /auth/token`, `/auth/refresh` | JWT (rotation) | ҳамон Core auth |
| `POST /devices/` | сабти push token | per session/device |
| `DELETE /devices/{id}/` | logout device | session mgmt |
| `GET /me/notifications/` | notification center | pagination, cursor |
| `GET /chessboard/...`, `POST /units/{id}/hold` | read + hold | optimistic lock `row_version`, `Idempotency-Key` |
| `GET /crm/leads/`, `POST /crm/leads/{id}/activities` | CRM mobile | own/branch scope |

> **Backend нав НЕ** барои mobile — ҳамон endpoint-ҳо (mobile-ready аллакай дар Core,
> [master-roadmap](./master-roadmap.md#R-06)). Mobile танҳо client-и OpenAPI аст.

---

## 8. Screens (Экранҳо)

> Феҳристи расмии экранҳо → [screens-catalog](../09-frontend/screens-catalog.md).
> Ин ҷо навигарии phase; ҳар экран permission-gated ([permissions-ui](../09-frontend/permissions-ui.md)).

**Web (R2/R3):**
- **Analytics dashboard (тавсеашуда):** tile grid + trend chart + compare panel +
  filter bar (saved views). Freshness badge дар ҳар tile.
- **Drill-down drawer:** аз tile → ҷадвали paginated + export CTA.
- **Export / Schedules:** рӯйхати job-ҳо (status), form-и scheduled report (cron builder).

**Mobile / Flutter (R4/R5):**
- **Auth:** staff login (email/username+pass → TOTP), customer login (phone→OTP),
  device trust.
- **Home / Dashboard-lit:** KPI card-ҳои scope-aware, pull-to-refresh, freshness.
- **CRM:** Lead list (filter/search) → Lead detail → Activity add (call/visit/note),
  stage change.
- **Chessboard-lit:** matrix read (ранги ҳолат), filter, Unit detail, **Hold/Release**
  (бо конфликти optimistic lock → retry prompt).
- **Notifications center** → tap → deep-link ба entity.
- **Settings:** забон (TJ/RU), device/session list + logout, app version.

> **Responsive vs native:** веб responsive аллакай мобилиро дастгирӣ мекунад
> ([responsive-strategy](../09-frontend/responsive-strategy.md)); Flutter барои
> push, offline-cache, camera (оянда) ва UX-и нативӣ илова мешавад.
> **Trade-off:** дублкунии баъзе UI (web+Flutter). **Alternative (рад шуд):**
> PWA-only — rationale-и рад: push/offline/store presence-и заифтар; risk = ду codebase
> нигоҳдорӣ → mitigations: ҳамон API + ҳамон design tokens + generated api-client.

---

## 9. Security

- **Tenant isolation:** read-model ҳам `company_id`-scoped; агрегати cross-tenant
  = CRITICAL, тест-и алоҳида ([data-isolation](../04-architecture/data-isolation.md)).
- **Authorization ПЕШ аз signing** барои export download; signed URL кӯтоҳмуддат,
  private bucket ([file-security](../08-security/file-security.md)).
- **Scope дар аналитика:** `SALES_AGENT` танҳо own; drill-down/export ҳам ҳамон
  filter-и scope-ро эҳтиром мекунад — leakage тавассути drill-down = threat
  ([threat-model](../08-security/threat-model.md), [authorization-security](../08-security/authorization-security.md)).
- **Mobile token storage:** Keychain (iOS)/Keystore (Android); refresh rotation;
  device revoke; jailbreak/root = Open Question ([OQ-RM10-3](#13-open-questions--assumptions)).
- **Push payload:** ID-ҳо ва label-и кӯтоҳ, **на** маълумоти ҳассос (нарх/PII) —
  push тавассути provider мегузарад.
- **PII дар analytics:** метрика агрегатӣ; drill-down PII-и клиент нишон медиҳад →
  ҳамон permission-и entity read лозим ([data-protection](../08-security/data-protection.md)).
- **Rate limit** барои export/heavy compare (DoS-и агрегатӣ).

---

## 10. Tests

- **Metric correctness (критикӣ):** read-model = re-computed аз ledger-и хом
  (property test), net-of-reversal, currency conversion
  ([invariants](../05-data/invariants.md), [reports-catalog §18](../02-product/reports-catalog.md)).
- **Refresh/backfill:** incremental refresh idempotent; кӯҳнашавӣ → freshness badge/alert.
- **Tenant isolation:** ҳеҷ метрика/drill-down/export аз company-и дигар (negative test).
- **Scope:** agent own vs manager branch — drill-down ва export ҳам.
- **Export:** async job lifecycle, signed URL authorization, expiry, audit сатр.
- **Performance:** dashboard p95 < 800ms, drill-down paginated
  ([performance-testing](../11-quality/performance-testing.md)? → [11-quality/performance-testing](../11-quality/performance-testing.md)).
- **Mobile:** auth (staff/customer/TOTP), token refresh rotation, offline read-cache
  + online mutation, hold optimistic-lock conflict, push tap deep-link, i18n TJ/RU,
  device revoke.
- Тартиб → [test-matrix](../11-quality/test-matrix.md),
  [critical-scenarios](../11-quality/critical-scenarios.md).

---

## 11. Acceptance criteria (Критерияи қабул)

**R1:**
- [ ] Fact table-ҳо пур мешаванд; backfill барои давраи таърихӣ кор мекунад.
- [ ] Ҳар метрика бо таърифи [reports-catalog §4](../02-product/reports-catalog.md) мутобиқ (revenue net-of-reversal и т.д.).
- [ ] `refreshed_at`/freshness дастрас; alert агар аз threshold кӯҳнатар.

**R2:**
- [ ] Drill-down аз tile сатрҳои дурусти асосро (paginated, scope-aware) медиҳад.
- [ ] Trend (12m) + compare-to-previous; comparison by project/agent.
- [ ] Saved view (own) сабт/бор мешавад; p95 < 800ms.

**R3:**
- [ ] Export async → signed URL; authorization ПЕШ аз signing; audit `report.exported`.
- [ ] Scheduled report cron иҷро → delivery + `report.export_ready` notification.

**R4:**
- [ ] Staff (pass+TOTP) ва customer (phone+OTP) login; refresh rotation; secure storage.
- [ ] Push token сабт; notification tap → deep-link; offline read-cache + online mutation.

**R5:**
- [ ] Dashboard-lit scope-aware; CRM Lead/Activity/stage; Chessboard read+hold (conflict handled).
- [ ] i18n TJ/RU; device/session logout; feature parity ≥ 90% (A-RM10-1).

---

## 12. Risks (Хатарҳо)

| # | Хатар | Таъсир | Митигация |
|---|---|---|---|
| R-1 | **Metric drift** (read-model ≠ ledger) | эътимоди роҳбар мешиканад | property test re-compute, freshness alert, rebuild command |
| R-2 | Refresh фунҷиш/lag дар пик | рақами кӯҳна | freshness badge + incremental + monitoring ([monitoring](../10-infrastructure/monitoring.md)) |
| R-3 | **Scope leakage** тавассути drill-down/export | нақзи tenant/own | ҳамон scope-filter, negative test, audit |
| R-4 | Ду codebase (web+Flutter) drift | нигоҳдории гарон | ҳамон API + generated api-client + shared design tokens |
| R-5 | Push provider vendor lock (FCM/APNs) | вобастагӣ | abstraction layer, token дар `user_device`, provider-swappable |
| R-6 | App store review/reject | таъхири релиз | privacy policy, permission justification, TestFlight/internal track барвақт |
| R-7 | Offline-cache stale/PII дар дастгоҳ | risk-и амниятӣ | TTL кӯтоҳ, encrypt at rest, wipe дар logout/revoke |
| R-8 | Export-и калон (DoS) | боркунии DB | async + rate limit + row cap + `expires_at` |

> Тартиби умумии risk → [master-roadmap §Risks](./master-roadmap.md).

---

## 13. Open Questions & Assumptions

**Assumptions:**
- **A-RM10-1** — Метрикаи муваффақият (parity ≥90%, p95 < 800ms) — тасдиқ дар product.
- **A-RM10-2** — Push: FCM (Android+unified) + APNs (iOS) — тасдиқ.
- **A-RM10-3** — Read-model refresh: heavy = scheduled (Beat), funnel = incremental
  event-triggered (аз [reports-catalog §7](../02-product/reports-catalog.md)).

**Open Questions:**
- **OQ-RM10-1** — Рақамгузорӣ: BI/Mobile = Phase 9 (master) ё Phase 10 (ин файл)?
  → ҳамоҳанг кун дар [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- **OQ-RM10-2** — iOS-ро дар MVP-и mobile дохил кунем ё аввал Android-only
  (тақсими бозор/буҷет)?
- **OQ-RM10-3** — Root/jailbreak detection ва cert pinning дар mobile — ҳатмӣ дар v1?
- **OQ-RM10-4** — Retention-и `report_export_job` файлҳо (auto-expire чанд рӯз)?
  → [retention-policy](../05-data/retention-policy.md).
- **OQ-RM10-5** — Оё scheduled report email-и берунро талаб мекунад (SMTP/provider)
  ё танҳо portal delivery дар v1?

Ҳама номаълумҳо → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md); ҳеҷ як факт-и қатъӣ нест.

---

## 14. Definition of Done (Тайёрии ниҳоӣ)

- [ ] R1–R5 acceptance criteria ✓; ҳар release алоҳида deploy/тест шуд.
- [ ] Read-model = ledger (property test сабз); freshness/alert фаъол.
- [ ] Tenant isolation + scope тестҳои negative сабз (analytics + mobile).
- [ ] Export authorization-before-signing + audit `report.exported` тасдиқ.
- [ ] Mobile: auth (staff+customer+TOTP), refresh rotation, push, offline-cache,
      device revoke, i18n TJ/RU — ҳама сабз.
- [ ] Performance budget (p95 dashboard < 800ms, cold start < 3s) риоя.
- [ ] Ҳуҷҷат: [reports-catalog](../02-product/reports-catalog.md),
      [endpoint-catalog](../06-api/endpoint-catalog.md),
      [screens-catalog](../09-frontend/screens-catalog.md),
      [permissions-matrix](../02-product/permissions-matrix.md) навсозӣ шуд.
- [ ] Assumptions тасдиқ ё ба Open Question гузаронида шуд;
      [master-roadmap](./master-roadmap.md) ва [CHANGELOG](../CHANGELOG.md) навсозӣ.
- [ ] Наве ки монеаи Phase-и Intelligence мешавад (read-model→feature store) қайд шуд.

---

*Истинодҳо:* [master-roadmap](./master-roadmap.md) ·
[reports-catalog](../02-product/reports-catalog.md) ·
[event-architecture](../04-architecture/event-architecture.md) ·
[authentication](../06-api/authentication.md) ·
[file-security](../08-security/file-security.md) ·
[DECISIONS](../DECISIONS.md) · [GLOSSARY](../GLOSSARY.md)
