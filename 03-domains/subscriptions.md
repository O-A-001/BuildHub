# Domain: Subscriptions & Billing (Обуна ва тарифбандии платформа)

> **Status:** Draft · **Layer:** Platform / Super Admin domain · **MVP:** Phase 1 (basic)
> **Django app:** `subscriptions` · **Scope:** Platform-level (cross-tenant, Super Admin managed)

---

## 1. Purpose (Мақсад)

Ин домен **обуна (subscription) ва тарифбандии худи платформаи BuildHub**-ро идора мекунад — яъне он ки чӣ гуна ширкатҳои сохтмонӣ (Company = Tenant) барои истифодаи BuildHub **пул мепардозанд** ва кадом **лимит (limits)** ва **feature-ҳо** барои ҳар ширкат фаъоланд.

Ин домен ду масъалаи асосиро ҳал мекунад:

1. **Commercial gating** — ҳар Company ба як Plan (тариф) баста мешавад; аз он тариф лимитҳо (users/projects/storage) ва feature flag-ҳо бармеоянд, ки муайян мекунанд ширкат кадом қисматҳои системаро истифода бурда метавонад.
2. **Lifecycle** — ҳолати обуна (trial → active → grace → suspended → expired) ва он ки дастрасии ширкат дар ҳар ҳолат чӣ гуна маҳдуд мешавад.

> ⚠️ **Ин домен ≠ Payments domain-и дохилии ширкат.**
> - **Payments (дохилӣ)** = пардохтҳои клиентҳои ширкат барои Unit/Contract (нигаред: `../07-workflows/` ва payments domain). Ин дар доираи як Tenant аст.
> - **Subscriptions (ин ҳуҷҷат)** = пардохти *ширкат ба BuildHub*. Ин **cross-tenant** аст ва аз ҷониби **Super Admin** идора мешавад, на аз ҷониби корбарони ширкат.

---

## 2. Scope (Доира)

### In scope (MVP)
- **Plan** (тариф) catalog: тариф, нарх, лимитҳо, feature flag-ҳо — Super Admin CRUD.
- **Subscription** (обуна): пайвасти Company ↔ Plan, billing cycle, давра (period), trial, ҳолат.
- **Limit enforcement**: санҷиши лимити `users` / `projects` / `storage` пеш аз сохтани resource.
- **Feature flags per plan**: фаъол/ғайрифаъол кардани модулҳо (CRM, Contracts, Customer Portal ва ғ.) вобаста ба тариф.
- **Lifecycle transitions**: trial, active, past_due, grace, suspend, cancel, expire — бо Celery Beat job-ҳои давравӣ.
- **Manual/offline billing record**: Super Admin давраи пардохтро сабт/тамдид мекунад (Assumption — ниг. §3).
- **Read-only view** барои Company Owner: ширкат тарифи худ, лимит ва мӯҳлаташро мебинад.

### Out of scope (NOT MVP — future)
- **Online payment gateway / self-service checkout** — «own payment gateway» дар MVP нест. Пардохт офлайн (bank transfer) ва бо дасти Super Admin сабт мешавад.
- **Automated dunning / retry logic** бо интегратсияи банк.
- **Proration (пропорсионалӣ)** ҳангоми тағйири тариф дар миёнаи давра.
- **Multi-currency invoicing бо FX conversion** (нарх дар TJS/USD нигоҳ дошта мешавад, вале конвертатсияи автоматӣ нест).
- **Metered / usage-based billing** (масалан пул барои ҳар SMS).
- **Reseller / partner / marketplace billing** — Ecosystem phase.

---

## 3. Assumptions & Open questions

Ин ҷо танҳо хулоса; манбаи расмӣ: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md), [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

**Assumptions:**
- **A-SUB-1:** Дар MVP пардохт **офлайн** аст (bank transfer / корти бонкӣ берун аз система). Super Admin факти пардохтро сабт карда, давраро тамдид мекунад. Ягон integration бо processing gateway нест.
- **A-SUB-2:** Як Company дар як вақт **танҳо як обунаи фаъол (active)** дорад. Обунаҳои таърихӣ дар `subscription_history` нигоҳ дошта мешаванд.
- **A-SUB-3:** Нарх дар моделҳо **snapshot** мешавад (нархи тариф дар лаҳзаи фаъолсозӣ ба худи subscription сабт мешавад), то тағйири баъдии нархи Plan обунаҳои мавҷударо дигаргун накунад.
- **A-SUB-4:** `storage` лимит дар **байт** ҳисоб мешавад ва аз ҷамъи `size` дар file-metadata (Postgres) ба даст меояд, на аз худи object storage (MinIO/S3). Ниг. §16.
- **A-SUB-5:** Тарифҳо ва нархҳои намунавӣ дар §5 **placeholder** мебошанд; арзиши тиҷоратии ниҳоӣ қарори маҳсулот аст.

**Open questions:**
- **OQ-SUB-1:** Оё пас аз `expired` маълумоти ширкат чанд вақт нигоҳ дошта мешавад пеш аз ҳазф? (retention window — пешниҳод: 90 рӯз read-only, баъд archival).
- **OQ-SUB-2:** Downgrade ҳангоми зиёд будани истифода нисбат ба лимити нав — блок кардан ё иҷозат бо read-only overflow? (ниг. §12 Edge cases).
- **OQ-SUB-3:** Billing model — flat per plan ё per-seat (нарх × шумораи корбар)? Дар MVP flat фарз шуда.
- **OQ-SUB-4:** Trial reminder ва grace reminder кай фиристода шавад (D-3, D-1)? Ниг. [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md).
- **OQ-SUB-5:** Оё Super Admin метавонад лимитро барои як ширкати мушаххас **override** кунад (custom deal) бидуни сохтани Plan-и нав? Пешниҳод: ҳа, тавассути `Subscription.limit_overrides` JSON.

---

## 4. Actors (Иштирокчиён)

Манбаи расмӣ: [`../02-product/user-roles.md`](../02-product/user-roles.md).

| Actor | Дастрасӣ ба ин домен |
|---|---|
| **Super Admin** (platform) | CRUD-и Plan; фаъол/суспенд/бекор/тамдиди Subscription; override-и лимит; сабти пардохт. Ягона нақше ки **mutate** мекунад. |
| **Company Owner / Admin** (tenant) | **Read-only**: тарифи ҷорӣ, лимитҳо, истифода (usage), санаи анҷом, огоҳиҳо. Наметавонад тарифро худаш иваз кунад (дар MVP — «свяжитесь с нами»). |
| **System (Celery Beat)** | Job-ҳои давравӣ: гузариши trial→expired, past_due→grace→suspended, ирсоли reminder. |
| **Обычный staff корбар** (tenant) | Танҳо **эффекти ғайримустақим** — ҳангоми ба лимит расидан ё suspend, дар кор маҳдудият мебинад (error envelope). Дастрасии мустақим нест. |

---

## 5. Plan (Тариф) — модел

Plan **глобалӣ** аст (ба ягон Company тааллуқ надорад → **`company_id` НЕ дорад**). Ин истиснои қоидаи tenant-scoping аст (ниг. §14 Security).

### 5.1 Майдонҳо (fields)

| Field | Type | Тавзеҳ |
|---|---|---|
| `id` | UUID (PK) | |
| `code` | slug, unique | Мошинхон: `trial`, `start`, `business`, `enterprise`. Дар код истифода мешавад. |
| `name` | varchar | Номи намоишӣ (масалан «Бизнес»). i18n калид. |
| `description` | text | |
| `tier` | smallint | Тартиб/дараҷа барои муқоиса (upgrade/downgrade муайян мекунад). |
| `price_month` | Decimal(12,2) | Нарх барои сикли моҳона. `>= 0`. |
| `price_year` | Decimal(12,2) | Нарх барои сикли солона (одатан бо тахфиф). `>= 0`. |
| `currency` | char(3) | `TJS` (default) ё `USD`. Ниг. money rules. |
| `trial_days` | smallint | Мӯҳлати trial (0 = бе trial). |
| `limits` | JSONB | Лимитҳои структуравӣ (ниг. §5.2). |
| `features` | JSONB | Feature flag map (ниг. §5.3). |
| `is_public` | bool | Дар public catalog/pricing нишон дода шавад? (Enterprise метавонад hidden бошад.) |
| `is_active` | bool | Оё барои обунаи нав дастрас аст? (архившуда = `false`, вале обунаҳои мавҷуда кор мекунанд.) |
| `sort_order` | smallint | Тартиби намоиш. |
| `row_version` | int | Optimistic locking. |
| `created_at` / `updated_at` | timestamptz | |

> **Money:** ҳама нарх `Decimal`, **НЕ float**. Currency-aware. Default `TJS` (сомонӣ). Ниг. shared money rules ва [`../05-data/invariants.md`](../05-data/invariants.md).

### 5.2 Limits (лимитҳо) — сохтори `limits` JSONB

```json
{
  "max_users": 10,
  "max_projects": 3,
  "max_units": 500,
  "storage_bytes": 5368709120,
  "max_leads": null
}
```

- Қиммати **`null`** = **номаҳдуд (unlimited)**.
- **`0`** = комилан манъ (feature ҳаст, вале квота сифр — камёфт истифода мешавад; барои манъи пурраи модул `features`-ро истифода бар).
- Лимитҳои MVP: `max_users`, `max_projects`, `storage_bytes`. `max_units`, `max_leads` = optional/future, вале сохтор омода.

**Rationale (чаро JSONB, на сутунҳои алоҳида):** илова кардани лимити нав бидуни migration; лимитҳо ба таври табиӣ sparse ва эволютсионӣ мешаванд.
**Trade-off:** аз DB-level constraint дар алоҳидагӣ маҳрум мешавем; validation дар service/serializer layer.
**Risk:** typo дар калиди JSON → лимит хомӯшона нодида гирифта мешавад. **Mitigation:** Pydantic/serializer schema барои `limits` бо калидҳои маҳдуд (whitelist).
**Alternative:** сутунҳои алоҳидаи typed — рад шуд барои камбудии чандирӣ.

### 5.3 Feature flags — сохтори `features` JSONB

Feature flag = «оё ин **модул/имконият** барои ин ширкат умуман дастрас аст». Ин **фарқ** дорад аз RBAC permission (= «оё ин **корбар** иҷозаи амал дорад»). Ҳарду бояд `true` бошанд (ниг. §8).

```json
{
  "crm": true,
  "bookings": true,
  "contracts": true,
  "payment_schedules": true,
  "customer_portal": true,
  "public_catalog": true,
  "excel_import": true,
  "api_access": false,
  "advanced_reports": false,
  "webhooks": false
}
```

| Flag | MVP | Тавзеҳ |
|---|---|---|
| `crm` | ✅ | Leads/Clients/Activities |
| `bookings` | ✅ | Booking (нигоҳдории муваққатӣ) |
| `contracts` | ✅ | Contract + payment schedule |
| `payment_schedules` | ✅ | Ҷадвали пардохт ва receipt |
| `customer_portal` | ✅ | Дастрасии Customer ба portal |
| `public_catalog` | ✅ | Каталоги ошкор (public website) |
| `excel_import` | ✅ | Import аз Excel |
| `api_access` | ⛔ future | Дастрасии API-и берунӣ / API-token |
| `advanced_reports` | ⛔ future | Ҳисоботҳои пешрафта |
| `webhooks` | ⛔ future | Outbound webhooks |

> Feature flag-и номаълум = **`false` (fail-closed)**. Ҳеҷ гоҳ default-и `true` надиҳед.

---

## 6. Subscription (Обуна) — модел

Пайванди байни **як Company** ва **як Plan** дар як фосилаи вақт.

### 6.1 Майдонҳо

| Field | Type | Тавзеҳ |
|---|---|---|
| `id` | UUID (PK) | |
| `company_id` | FK → Company, unique-active | Ширкати соҳиб. Як обунаи фаъол дар як вақт (partial unique index — ниг. §11). |
| `plan_id` | FK → Plan (PROTECT) | Тарифи ҷорӣ. |
| `status` | enum | Ниг. §7 (state machine). |
| `billing_cycle` | enum | `monthly` \| `yearly`. |
| `currency` | char(3) | Snapshot аз Plan дар лаҳзаи фаъолсозӣ. |
| `price_snapshot` | Decimal(12,2) | Нархи қабулшуда дар лаҳзаи фаъолсозӣ (immutable барои давраи ҷорӣ). |
| `limits_snapshot` | JSONB | Snapshot-и лимитҳо (то тағйири Plan обунаро вайрон накунад). |
| `limit_overrides` | JSONB, nullable | Override-и мушаххас барои ин ширкат (custom deal). Merge бо `limits_snapshot` (override ғолиб). |
| `features_snapshot` | JSONB | Snapshot-и feature flag-ҳо. |
| `trial_ends_at` | timestamptz, nullable | Агар дар trial бошад. |
| `current_period_start` | timestamptz | Оғози давраи пардохтшуда. |
| `current_period_end` | timestamptz | Анҷоми давраи ҷорӣ (санаи «то кай пардохт шуда»). |
| `grace_ends_at` | timestamptz, nullable | Анҷоми grace period (агар past_due). |
| `canceled_at` | timestamptz, nullable | Санаи дархости бекоркунӣ (то `current_period_end` фаъол мемонад). |
| `cancel_at_period_end` | bool | Оё дар охири давра бекор мешавад? |
| `suspended_at` | timestamptz, nullable | |
| `notes` | text | Эзоҳи Super Admin (шартҳои махсус). |
| `row_version` | int | Optimistic locking. |
| `created_at` / `updated_at` | timestamptz | |

### 6.2 Effective limits/features (ҳисоби воқеӣ)

Дар runtime лимити воқеӣ = `limits_snapshot` **merged with** `limit_overrides` (override калидҳоро мешиканад). Ин ба тарзи ба cache гузошта мешавад (ниг. §16):

```
effective_limits  = { **limits_snapshot, **(limit_overrides or {}) }
effective_features = features_snapshot   # override-и feature дар MVP нест (Open: OQ)
```

> **Чаро snapshot:** тағйири нарх/лимити Plan (масалан афзоиши нарх) набояд ба таври ретроактивӣ обунаҳои амалкунандаро дигаргун созад. Snapshot консепсияи «нарх дар лаҳзаи созишнома» -ро таъмин мекунад.
> **Trade-off:** ҳангоми тағйири воқеан лозимаи Plan бояд обунаҳоро дубора snapshot кунем (job/action).
> **Risk:** snapshot куҳна мешавад агар forget шавад re-sync. **Mitigation:** action-и «Resync from plan» дар super-admin.

### 6.3 Invoice / Payment record (билл) — MVP сабук

Дар MVP пардохт офлайн аст, бинобар ин як сабти сабуки `subscription_invoice` кофист (Assumption A-SUB-1):

| Field | Type | Тавзеҳ |
|---|---|---|
| `id` | UUID | |
| `subscription_id` | FK | |
| `company_id` | FK | denormalized барои query |
| `period_start` / `period_end` | timestamptz | Давраи ин билл |
| `amount` | Decimal(12,2) | |
| `currency` | char(3) | |
| `status` | enum | `issued` \| `paid` \| `void` |
| `paid_at` | timestamptz, nullable | |
| `recorded_by` | FK → User (Super Admin) | Кӣ факти пардохтро сабт кард |
| `reason` / `note` | text | |
| `created_at` | timestamptz | |

> **Immutability:** invoice сабтшуда **edit намешавад**. Ислоҳ = **`void` (сторно)** + сабти нав. Мувофиқи ledger-like rule дар shared context. Ниг. [`../05-data/invariants.md`](../05-data/invariants.md).

---

## 7. Workflow & Status transitions (Ҳолатҳо ва гузаришҳо)

Манбаи расмӣ барои status enum: [`../05-data/status-transitions.md`](../05-data/status-transitions.md).

### 7.1 Enum: `Subscription.status`

| Status | Маънӣ | Дастрасии ширкат |
|---|---|---|
| `trialing` | Давраи озмоишӣ фаъол | **Пурра** (то trial_ends_at) |
| `active` | Пардохтшуда ва фаъол | **Пурра** |
| `past_due` | Санаи давра гузашт, ҳанӯз grace эълон нашуд | **Пурра** (муддати кӯтоҳ, grace-ро оғоз мекунад) |
| `grace` | Мӯҳлати имтиёзӣ (льготный период) баъди нокомии пардохт | **Пурра + banner-и огоҳӣ** |
| `suspended` | Дастрасӣ маҳдуд | **Read-only / блок** (ниг. §7.3) |
| `canceled` | Дархости бекоркунӣ қабулшуда | Фаъол то `current_period_end`, баъд → `expired` |
| `expired` | Мӯҳлат тамом, дастрасӣ қатъ | **Блок** (login мешавад, вале кор не; retention window) |

### 7.2 Диаграммаи гузариш

```
                    ┌─────────────┐
      create ──────▶│  trialing   │
                    └──────┬──────┘
                 pay/activate │        trial_ends_at & no pay
                    ┌─────────▼─────────┐  ──────────────────┐
                    │      active       │                    │
                    └──┬─────────────┬──┘                    │
      period_end & no pay │          │ cancel(request)       │
                    ┌─────▼─────┐    │                       │
                    │ past_due  │    ▼                       │
                    └─────┬─────┘  cancel_at_period_end=true │
              grace start │        (stays active…)            │
                    ┌─────▼─────┐    │ period_end             │
                    │   grace   │    ▼                        ▼
                    └─────┬─────┘  ┌──────────┐         ┌───────────┐
        grace_ends_at & no pay │   │ canceled │────────▶│  expired  │
                    ┌─────▼─────┐  └──────────┘         └─────┬─────┘
                    │ suspended │◀───(Super Admin manual)     │
                    └─────┬─────┘                             │
              pay/reactivate │  ◀──────── reactivate ─────────┘
                             ▼         (within retention)
                          active
```

**Гузаришҳои иҷозатдодашуда:**

| Аз → Ба | Триггер |
|---|---|
| `trialing` → `active` | Super Admin факти пардохтро сабт мекунад |
| `trialing` → `expired` | `trial_ends_at` гузашт ва пардохт нашуд (Celery Beat) |
| `active` → `past_due` | `current_period_end` гузашт, пардохти нав нест (Beat) |
| `past_due` → `grace` | Beat: оғози grace, `grace_ends_at` гузошта мешавад |
| `past_due`/`grace` → `active` | Пардохт сабт шуд → давраи нав |
| `grace` → `suspended` | `grace_ends_at` гузашт (Beat) |
| `suspended` → `active` | Пардохт + reactivate (Super Admin) |
| `active`/`grace` → `canceled` | Дархости бекоркунӣ (`cancel_at_period_end`) |
| `canceled` → `expired` | `current_period_end` расид |
| `suspended` → `expired` | Retention/manual аз ҷониби Super Admin |
| `expired` → `active` | Reactivate дар дохили retention window (маълумот ҳанӯз ҳаст) |

> Ҳама гузаришҳо бояд **atomic** ва **audited** бошанд (ниг. §15). Гузариши берун аз ин ҷадвал → `409 conflict` / rejected.

### 7.3 Рафтори `suspended` (муҳим барои developer)

Ҳангоми `suspended` (ва `expired`):
- **Login иҷозат дода мешавад** (то ширкат банерро бинад ва пардохт кунад / муроҷиат кунад).
- **Read** амалиёт: иҷозат (то маълумот гум нашавад ва export имконпазир бошад).
- **Write** амалиёт (POST/PUT/PATCH/DELETE-и business): **блок** → error envelope `subscription_suspended` (HTTP `402 Payment Required` ё `403`; ниг. §9 + [`../06-api/errors.md`](../06-api/errors.md)).
- **Public catalog** ва **Customer Portal**: Open Question — оё offline шаванд? Пешниҳод: дар `suspended` онлайн мемонанд, дар `expired` offline (то харидорони ниҳоӣ зарар набинанд). Ниг. OQ.

---

## 8. Enforcement — лимит ва feature (макони санҷиш)

### 8.1 Feature flag check

Ду қабат ва **ҳарду** бояд гузаранд:

```
allowed = subscription.effective_features.get(feature, False)   # plan-level gate
          AND user.has_perm("domain.action")                    # RBAC (per-user)
```

- Layer 1 (Subscription/feature): «оё ширкат ин модулро харидааст».
- Layer 2 (RBAC): «оё ин корбар иҷозаи ин амал дорад» — ниг. [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).
- Тарзи амал: DRF permission class ё service-layer guard. Feature nest намешавад ба URL routing — тавассути decorator/permission.

### 8.2 Limit (quota) check

Ҳангоми **сохтани** resource-и лимитдор (масалан корбари нав, лоиҳаи нав, upload):

```python
# pseudocode — service layer, NOT model save
def assert_within_quota(company, resource):
    limit = effective_limits(company).get(f"max_{resource}")
    if limit is None:            # null = unlimited
        return
    current = count_usage(company, resource)   # tenant-scoped count
    if current >= limit:
        raise QuotaExceeded(resource=resource, limit=limit, current=current)
```

- Санҷиш дар **service layer**, дар дохили **транзаксия** ва бо **`SELECT … FOR UPDATE`** дар як counter-сатр (ё `count()` дар дохили serializable-safe транзаксия), то race condition ду корбарро ҳамзамон болотар аз лимит нагузорад.
- **Storage:** `storage_bytes` ҳангоми ба итмом расидани upload санҷида мешавад (ниг. §12 edge-case дар бораи multipart).
- Нооҳкомӣ → HTTP `403` бо код `quota_exceeded` (envelope дар §9).

> **Rationale:** санҷиш дар service layer (на дар DB trigger, на дар frontend). Frontend танҳо UX-hint медиҳад; **манбаи ҳақиқат — сервер** (client hint ҳеҷ гоҳ enforcement нест — ниг. Security §14).

---

## 9. API considerations

Манбаи расмӣ: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md), хатогиҳо: [`../06-api/errors.md`](../06-api/errors.md).

### 9.1 Super Admin endpoints (cross-tenant, `super-admin` app)

| Method | Path | Амал |
|---|---|---|
| `GET/POST` | `/api/v1/admin/plans/` | Рӯйхат / сохтани Plan |
| `GET/PATCH/DELETE` | `/api/v1/admin/plans/{id}/` | (DELETE = soft-archive: `is_active=false`) |
| `GET` | `/api/v1/admin/subscriptions/` | Рӯйхати ҳама обунаҳо (filter by status/company) |
| `POST` | `/api/v1/admin/subscriptions/` | Сохтани обуна барои ширкат |
| `PATCH` | `/api/v1/admin/subscriptions/{id}/` | Тағйири тариф / override / notes |
| `POST` | `/api/v1/admin/subscriptions/{id}/activate` | Сабти пардохт → active + давраи нав |
| `POST` | `/api/v1/admin/subscriptions/{id}/suspend` | Suspend дастӣ |
| `POST` | `/api/v1/admin/subscriptions/{id}/reactivate` | |
| `POST` | `/api/v1/admin/subscriptions/{id}/cancel` | |
| `POST` | `/api/v1/admin/subscriptions/{id}/invoices` | Сабти invoice/пардохт |

### 9.2 Tenant-facing (read-only, `web-dashboard`)

| Method | Path | Амал |
|---|---|---|
| `GET` | `/api/v1/billing/subscription` | Обунаи ширкати ҷорӣ (аз JWT company) |
| `GET` | `/api/v1/billing/usage` | Истифодаи ҷорӣ vs лимит |
| `GET` | `/api/v1/billing/invoices` | Таърихи биллҳо |

### 9.3 Қоидаҳои муштарак
- **Idempotency-Key** барои `activate` / `invoices` POST (унсафе, такроршаванда) — то дукарата сабти пардохт нашавад. Ниг. shared API rules.
- **Optimistic locking:** `PATCH` бо `row_version`; номувофиқат → `409 conflict`.
- **Error envelope** (намунаи ягона):

```json
{
  "error": {
    "code": "quota_exceeded",
    "message": "Лимити корбарон пур шуд.",
    "details": { "resource": "users", "limit": 10, "current": 10 },
    "request_id": "req_01H..."
  }
}
```

Кодҳои хоси ин домен: `quota_exceeded`, `feature_not_available`, `subscription_suspended`, `subscription_expired`, `plan_not_available`, `subscription_already_active`, `downgrade_below_usage`.

---

## 10. Events (Ҳодисаҳо)

Манбаи расмӣ: [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md), realtime: [`../06-api/websocket-events.md`](../06-api/websocket-events.md), notify-mapping: [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md).

Domain events (тавассути service layer нашр мешаванд — **НЕ** signal аз model.save):

| Event | Кай | Consumer намунавӣ |
|---|---|---|
| `subscription.created` | Обунаи нав | audit, notify Owner |
| `subscription.trial_started` | Оғози trial | notify Owner |
| `subscription.trial_ending` | D-3/D-1 то trial_ends_at | notify Owner (email/portal) |
| `subscription.activated` | Пардохт → active | notify, invoice mark |
| `subscription.past_due` | Давра гузашт | notify Owner |
| `subscription.grace_started` | Оғози grace | notify Owner (banner) |
| `subscription.suspended` | Suspend | notify Owner + Super Admin log |
| `subscription.reactivated` | | notify |
| `subscription.canceled` | | notify + Super Admin |
| `subscription.expired` | | notify + retention timer |
| `subscription.plan_changed` | Upgrade/downgrade | notify, resnapshot |
| `subscription.limit_reached` | Истифода = лимит | notify Owner (upsell hint) |

> Realtime (Django Channels): `subscription.suspended` / `grace_started` метавонанд ба web-dashboard-и ширкат push шаванд, то banner фавран пайдо шавад (ниг. websocket-events.md).

---

## 11. Data model — хулосаи схема ва index

Манбаи расмӣ: [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md), invariants: [`../05-data/invariants.md`](../05-data/invariants.md).

```
Plan (global, NO company_id)
  code UNIQUE, is_active, tier, price_*, currency, limits JSONB, features JSONB

Subscription
  company_id FK ─┐  plan_id FK (PROTECT)
  status, billing_cycle, *_snapshot, limit_overrides,
  trial_ends_at, current_period_start/end, grace_ends_at, row_version

  ── Partial unique index (яктарафии обунаи фаъол):
     UNIQUE (company_id) WHERE status IN
       ('trialing','active','past_due','grace','canceled')

SubscriptionInvoice
  subscription_id FK, company_id, period_*, amount, currency, status, paid_at, recorded_by

SubscriptionHistory (append-only)
  subscription_id, from_status, to_status, from_plan, to_plan,
  actor_id, reason, changed_at   -- барои audit ва таҳлил
```

**Index-ҳои муҳим:**
- `Subscription (status, current_period_end)` — барои Celery Beat scan-и рӯзона.
- `Subscription (status, grace_ends_at)` — барои гузариши grace→suspended.
- `Subscription (company_id)` partial unique (боло).
- `SubscriptionInvoice (company_id, period_start)`.

**Multi-tenancy:** `Plan` истисно — global, tenant-scoped нест. `Subscription`/`Invoice` `company_id` доранд, вале аз tenant-scoped base manager **истисно** карда мешаванд, зеро Super Admin онҳоро cross-tenant идора мекунад (ниг. §14). Company Owner танҳо обунаи `company_id`-и худро мебинад (filter аз JWT).

---

## 12. Validation & Edge cases

### 12.1 Validation rules
- `price_* >= 0`; `currency ∈ {TJS, USD}`.
- `current_period_end > current_period_start`.
- `trial_ends_at` танҳо агар `trialing`.
- Як обунаи «фаъол» дар як Company (partial unique index — §11).
- `limits` JSON танҳо калидҳои whitelisted; қиммат `null` ё `int >= 0`.
- `features` JSON танҳо калидҳои маълуми whitelisted; қиммат boolean.
- Гузариши status танҳо мувофиқи ҷадвали §7.2 (state machine guard).

### 12.2 Edge cases

| Case | Рафтор |
|---|---|
| **Downgrade поёнтар аз истифодаи ҷорӣ** (масалан 15 корбар, тарифи нав max 10) | MVP: **блок** бо `downgrade_below_usage` (Super Admin бояд аввал ширкатро ба поён орад) — ниг. OQ-SUB-2. Алтернатива: иҷозат + read-overflow. |
| **Trial → пардохт** | `trialing` → `active`; давраи нав аз санаи пардохт (на аз оғози trial) ҳисоб мешавад. |
| **Plan-и истинодшуда ҳазф** | Hard delete **манъ** (FK `PROTECT`); танҳо soft-archive `is_active=false`. Обунаҳои мавҷуда бо snapshot кор мекунанд. |
| **Overlapping period / дукарата activate** | Idempotency-Key + `SELECT FOR UPDATE` дар subscription — такрор нодида гирифта мешавад. |
| **Storage upload (multipart)** | Квота **пеш аз signing** санҷида мешавад (аз рӯи declared size), ва **баъди finalize** дубора (аз рӯи actual size); агар зиёд шуд → upload rejected/rollback + метаданаи файл ҳазф. |
| **Clock / timezone** | Ҳама санаҳо `timestamptz` (UTC). Муқоисаҳо дар UTC; намоиш дар TZ-и ширкат. |
| **Reactivate баъди expired** | Агар дар retention window — маълумот ҳаст, `expired → active`. Баъд аз retention — маълумот archival/purged (OQ-SUB-1). |
| **Suspend дар миёнаи амали корбар** | Амали ҷорӣ (транзаксияи оғозшуда) анҷом меёбад; дархости навбатии write блок мешавад. |
| **Override лимит паст аз snapshot** | `limit_overrides` метавонад ҳам боло ҳам поён кунад; ҳамон downgrade-guard татбиқ мешавад. |

---

## 13. Failure scenarios

| Сенария | Таъсир | Mitigation |
|---|---|---|
| **Celery Beat job наомад** (Redis/worker down) | Обунаҳои мӯҳлаташон гузашта на suspend, на expire мешаванд → ширкат ройгон кор мекунад | Job **idempotent** ва **catch-up** (аз рӯи санаҳо ҳисоб мекунад, на «як бор дар як рӯз»); monitoring/alert барои lag; санҷиши lazy ҳангоми request (агар `period_end` гузашта — ба таври lazy ба past_due гузаронда шавад). |
| **Дукарата suspend/notify** | Спам ба Owner | Idempotency: гузариш танҳо агар status воқеан тағйир ёбад; event dedupe. |
| **Snapshot forget баъди тағйири Plan** | Обуна лимити куҳна дорад | Action «resync»; тағйири Plan warning медиҳад «N subscriptions affected». |
| **Race дар quota** (ду корбар ҳамзамон) | Гузаштан аз лимит | `SELECT FOR UPDATE` дар counter/company-lock. |
| **Пардохт сабт шуд, вале event нашр нашуд** | Owner огоҳ нашуд | Outbox pattern ё retry дар event bus (ниг. event-architecture.md). |
| **Storage counter drift** | Квота нодуруст | Job-и давравии recompute аз file-metadata. |

---

## 14. Security

Манбаи расмӣ: [`../08-security/threat-model.md`](../08-security/threat-model.md).

- **Танҳо Super Admin mutate мекунад.** Ҳеҷ tenant endpoint набояд `plan_id`, `status`, `limits`, `features` -ро тағйир диҳад. Tenant billing endpoints **read-only**.
- **Privilege escalation / self-upgrade:** хатари асосӣ — корбари ширкат кӯшиши тағйири тарифи худ. **Mitigation:** mutation танҳо дар `admin/*` namespace бо permission-и Super Admin; ягон field `plan/limits/features` дар tenant serializer-ҳо навишташаванда нест (read-only serializer).
- **Client-side bypass:** frontend feature-hide танҳо UX аст. **Ҳама enforcement дар сервер** (feature check + quota check дар service/permission layer). Ҳеҷ гоҳ ба flag-и client бовар накунед.
- **Cross-tenant leak:** гарчанде `Subscription` аз tenant-manager истисност, endpoint-и tenant бояд ҳатман `company_id = request.company` -ро filter кунад (аз JWT/membership), на аз параметри client. Super Admin cross-tenant — вале танҳо дар super-admin app бо роли алоҳида.
- **Limit override** = операцияи ҳассос → ҳатман бо `reason` ва audit.
- **Feature-flag tampering:** JSONB fail-closed (номаълум = false).
- **RBAC:** permission codes — `subscriptions.view`, `subscriptions.manage`, `plans.manage`, `subscriptions.override_limits`, `billing.view` (tenant read). Ниг. [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).

---

## 15. Audit

Ҳар тағйир дар Plan/Subscription/Invoice → сабт дар append-only `audit_log` (ниг. shared audit spec + `SubscriptionHistory` барои таҳлили махсуси домен).

Сабтшаванда: `actor` (Super Admin), `company`, `action` (масалан `subscription.suspend`, `plan.update`, `subscription.limit_override`), `entity_type`, `entity_id`, `old`, `new`, **`reason`** (ҳатмӣ барои suspend/override/cancel), `request_id`, `ip`, `user_agent`, `ts`, `source`.

> **Immutable / ledger-like:** Invoice ва status transition-ҳо edit намешаванд — ислоҳ = сабти нав / `void` (сторно). Ниг. [`../05-data/invariants.md`](../05-data/invariants.md).

---

## 16. Performance

- **Hot path:** feature check ва quota check дар қариб ҳар request. **Cache** дар Redis: `subscription:{company_id}` → `{status, effective_limits, effective_features, current_period_end}`; **invalidate** ҳангоми ҳар mutation-и subscription (activate/suspend/plan_change/override).
- **Usage counting:** `count()` дар ҳар upload/create гарон аст → **denormalized counter** дар Company (масалан `users_count`, `projects_count`, `storage_bytes_used`) бо `SELECT FOR UPDATE`; job-и recompute барои drift.
- **Storage:** аз `SUM(size)` дар file-metadata (Postgres index бо `company_id`), **на** аз API-и MinIO/S3 (грон ва кунд). Ниг. Assumption A-SUB-4.
- **Beat scan:** index-ҳои `(status, current_period_end)` ва `(status, grace_ends_at)` — scan танҳо сатрҳои номзад.
- Cache TTL: кӯтоҳ (масалан 60s) + invalidation-и рӯшан, то suspend қариб дарҳол эҳсос шавад.

---

## 17. Testing

- **State machine:** ҳар гузариши иҷозатдодашуда ва ҳар гузариши манъшуда (property/parametrized test).
- **Trial expiry:** trial бе пардохт → `expired`; бо пардохт → `active` (давраи нав дуруст).
- **Grace flow:** past_due → grace → suspended дар вақти дуруст; catch-up баъди down будани Beat.
- **Quota:** сохтани resource дар лимит, дар марз, болотар аз лимит (`quota_exceeded`); race бо ду request ҳамзамон.
- **Feature gate:** feature=false → `feature_not_available`; RBAC + feature ҳарду.
- **Downgrade guard:** тариф поёнтар аз истифода → `downgrade_below_usage`.
- **Idempotency:** дукарата `activate` бо ҳамон Idempotency-Key → як натиҷа.
- **Multi-tenancy:** tenant наметавонад обунаи ширкати дигарро бинад/тағйир диҳад; tenant наметавонад `plan/limits` -ро тавассути API дигар кунад.
- **Snapshot:** тағйири нархи Plan обунаи мавҷударо тағйир намедиҳад.

---

## 18. Risks

| Risk | Severity | Mitigation |
|---|---|---|
| Beat down → ширкатҳо ройгон кор мекунанд | High | Idempotent catch-up job + lazy check дар request + monitoring |
| Self-upgrade / privilege escalation | Critical | Server-side enforcement, read-only tenant serializer, RBAC |
| Quota race → аз лимит гузаштан | Medium | Row-lock counters |
| Snapshot drift баъди тағйири Plan | Medium | Resync action + warning |
| Storage counter drift | Medium | Periodic recompute |
| Suspend харидорони ниҳоиро зарар мезанад (portal offline) | Medium | Portal/catalog-ро дар `suspended` онлайн нигоҳ доштан (OQ) |
| Cross-tenant leak дар billing endpoint | High | `company_id` аз JWT, filter ҳатмӣ |

---

## 19. Open questions

Такрори §3 барои қулайӣ — манбаи расмӣ [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md):
- **OQ-SUB-1:** Retention window баъди `expired` (пешниҳод 90 рӯз).
- **OQ-SUB-2:** Downgrade overflow — блок ё read-only overflow?
- **OQ-SUB-3:** Flat per-plan ё per-seat billing?
- **OQ-SUB-4:** Trial/grace reminder cadence.
- **OQ-SUB-5:** Feature override per subscription (на танҳо limit override)?
- **OQ-SUB-6:** Оё public catalog/portal дар `suspended` онлайн мемонад?

---

## 20. Acceptance criteria

- [ ] Super Admin метавонад Plan бо `limits` ва `features` созад/архив кунад (hard-delete манъ).
- [ ] Ҳар Company дар як вақт **як** обунаи фаъол дорад (partial unique index кор мекунад).
- [ ] Обунаи нав `price/limits/features` -ро **snapshot** мекунад; тағйири баъдии Plan обунаи мавҷударо тағйир намедиҳад.
- [ ] Trial бе пардохт баъди `trial_ends_at` → `expired` (Celery Beat).
- [ ] Давраи гузашта: `active → past_due → grace → suspended` дар вақтҳои дуруст, ва **catch-up** баъди Beat down кор мекунад.
- [ ] Сохтани resource-и лимитдор болотар аз квота → `403 quota_exceeded` (server-side, race-safe).
- [ ] Feature=false → `feature_not_available`; RBAC + feature ҳарду талаб карда мешаванд.
- [ ] `suspended` → write блок, read иҷозат; error envelope дуруст.
- [ ] Tenant наметавонад `plan/limits/features/status` -ро тавассути ягон API тағйир диҳад.
- [ ] Ҳар mutation дар `audit_log` бо `reason` (барои suspend/override/cancel) сабт мешавад.
- [ ] Invoice immutable; ислоҳ танҳо тавассути `void` + сабти нав.
- [ ] `activate`/`invoice` бо Idempotency-Key дукарата сабт намекунанд.

---

## Related documents
- Терминология: [`../GLOSSARY.md`](../GLOSSARY.md)
- Қарорҳо: [`../DECISIONS.md`](../DECISIONS.md), ADR-ҳо: [`../14-decisions/`](../14-decisions/)
- Нақшҳо/иҷозатҳо: [`../02-product/user-roles.md`](../02-product/user-roles.md), [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)
- Қоидаҳои бизнес: [`../02-product/business-rules.md`](../02-product/business-rules.md)
- Entity/status/invariants: [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md), [`../05-data/status-transitions.md`](../05-data/status-transitions.md), [`../05-data/invariants.md`](../05-data/invariants.md)
- API/errors/events: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md), [`../06-api/errors.md`](../06-api/errors.md), [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md), [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Security: [`../08-security/threat-model.md`](../08-security/threat-model.md)
- Notifications: [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)
