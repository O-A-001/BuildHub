# Domain: Notifications (Огоҳиномаҳо — engine ва модели дода)

> **Status:** Draft v1 · **Layer:** Cross-cutting platform domain (tenant-scoped) · **MVP:** Phase 1
> **Django app:** `notifications` · **Scope:** Tenant-scoped (ҳар сатр `company_id` дорад) + platform-level channel config
> **Depends on:** `common`, `accounts`, `clients` (Customer). Cross-domain танҳо тавассути **domain events** — direct ORM reach-in манъ.

---

> **Тақсими масъулият (муҳим — пеш аз хондан):**
> - Ин ҳуҷҷат = **engine ва модели дода** (data model, pipeline, retry, dedup, rate-limit, quiet-hours computation, failure log). Яъне *чӣ гуна* огоҳинома сохта, render ва расонида мешавад.
> - [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md) = **source of truth** барои *кадом* event → кадом recipient / channel / priority / quiet-hours / template-key. Дар ин ҷо матритсаро **такрор намекунем** — ба он link мекунем.
> - Агар routing-и як event пурсида шавад → матритса. Агар сохтори entity ё рафтори retry пурсида шавад → ин ҳуҷҷат.

**Марбут:** [notification-matrix](../02-product/notification-matrix.md) · [event-architecture](../04-architecture/event-architecture.md) · [websocket-events](../06-api/websocket-events.md) · [localization](../02-product/localization.md) · [user-roles](../02-product/user-roles.md) · [permissions-matrix](../02-product/permissions-matrix.md) · [entity-catalog](../05-data/entity-catalog.md) · [status-transitions](../05-data/status-transitions.md) · [invariants](../05-data/invariants.md) · [errors](../06-api/errors.md) · [threat-model](../08-security/threat-model.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Домени `notifications` **engine-и ягонаи расонидани паём**-и BuildHub Core аст. Вазифаҳо:

1. **Ingest** — қабули domain event (аз CRM, Bookings, Payments ва ғ.) тавассути event bus ва табдили он ба огоҳиномаҳои конкретӣ.
2. **Resolve** — муайян кардани recipient(ҳо), locale, timezone, preference ва каналҳои муносиб (routing аз [notification-matrix](../02-product/notification-matrix.md)).
3. **Render** — сохтани матн аз template-и versioned бо забони recipient ва форматкунии locale/currency-aware.
4. **Deliver** — фиристодан тавассути channel adapter-ҳо бо retry, backoff, fallback, dedup ва rate-limit.
5. **Track** — сабти append-only-и ҳар кӯшиш (DeliveryAttempt) барои audit, debugging ва failure log.

Хосияти асосии дизайн: **at-least-once delivery + idempotent** — беҳтар аст паём дубора **суппресс** шавад (dedup) назар ба он ки як паёми муҳим (OTP, payment) гум шавад.

---

## 2. Scope (Доира)

### In scope (MVP)
- Модели дода: `NotificationEvent`, `Notification`, `NotificationChannel`, `NotificationTemplate`, `NotificationPreference`, `NotificationDelivery`, `DeliveryAttempt`.
- Каналҳо: `in_app`, `email`, `sms`, `telegram` (send фаъол). `push` (FCM) — сохтор омода, **send FUTURE** (Flutter).
- Localization-и render (`tg` default, `ru`), fallback-и забон, форматкунии пул/сана.
- Retry + exponential backoff + channel fallback.
- Deduplication (idempotency) бо `dedup_key`.
- Quiet-hours defer + Celery Beat sweep.
- Rate-limit: per-company channel cap (SMS cost-guard), per-recipient frequency cap, digest/coalescing.
- Failure log ва delivery status tracking.
- Preference management (opt-in/opt-out бо категорияҳои force).

### Out of scope (NOT MVP — future)
- Marketing / broadcast campaign engine (mass mailing) — FUTURE.
- WhatsApp, Viber, voice — FUTURE.
- Push send ба mobile (FCM) — FUTURE, вале schema-омода.
- AI "smart timing / send-time optimization" — Intelligence phase.
- In-app WYSIWYG template editor — MVP танҳо Super Admin/seed template.
- Delivery/read receipt-и пурраи email (open-tracking pixel) — FUTURE.

> **Эзоҳ:** каналҳо, priority, quiet-hours ва per-event routing-и муфассал дар [notification-matrix](../02-product/notification-matrix.md) муайян шудаанд — ин доира танҳо *engine*-ро мепӯшонад.

---

## 3. Assumptions & Open questions

Манбаи расмӣ: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md), [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md). Дар ин ҷо хулосаи домен-хос.

**Assumptions:**
- **A-NOTIF-1:** Event bus **at-least-once** аст (Celery/Redis, эҳтимоли duplicate delivery). Бинобар ин dedup дар ин домен **ҳатмист**, на optional. Ниг. [event-architecture](../04-architecture/event-architecture.md).
- **A-NOTIF-2:** Email provider (SES ё SMTP) ва SMS gateway (local TJ) — қарори ADR/tender; интерфейс тавассути `ChannelAdapter` абстракт мешавад, то swap-и provider migration талаб накунад.
- **A-NOTIF-3:** Telegram — **як bot дар сатҳи платформа** (не per-company) фарз шуда; routing тавассути `chat_id`-и ба subject баста (ниг. OQ-NOTIF-2). Bot token дар secret store, на дар DB.
- **A-NOTIF-4:** Provider secret-ҳо (bot token, SMTP password, gateway key) дар **secret store / env** нигоҳ дошта, дар `NotificationChannel.config` танҳо **reference/alias** сабт мешавад — на raw secret.
- **A-NOTIF-5:** Timezone-и меъёрӣ `Asia/Dushanbe` (UTC+5); ҳама timestamp дар DB `timestamptz` (UTC), намоиш дар TZ-и recipient.
- **A-NOTIF-6:** SMS сегмент барои матни кириллӣ (UTF-16) ≈ 67–70 char/segment; template-ҳои SMS ба 1 segment ҳадафманд шудаанд ([localization](../02-product/localization.md)).

**Open questions:**
- **OQ-NOTIF-1:** Frequency-cap `N` (паём/соат/канал) — қиммати дақиқ configurable, вале default? Пешниҳод: `low=∞→digest`, `normal=6/h`, `high/critical=бе cap`.
- **OQ-NOTIF-2:** Telegram — як bot платформа ё bot per company (multi-tenant routing, branding)? MVP: як bot. → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **OQ-NOTIF-3:** Custom "Do Not Disturb" window per user (илова ба quiet-hours-и стандартӣ) — FUTURE.
- **OQ-NOTIF-4:** Retention-и `DeliveryAttempt` (append-only, ҳаҷм калон мешавад) — партиция/архив баъди N рӯз? Пешниҳод: 180 рӯз hot, баъд archival.
- **OQ-NOTIF-5:** Оё Customer метавонад channel preference-и худро танзим кунад (opt-out аз SMS) ё танҳо ширкат? Ҳуқуқӣ/UX қарор.

---

## 4. Actors (Иштирокчиён)

| Actor | Муносибат бо домен |
|---|---|
| **System / event producer** (domain apps) | Event нашр мекунад (`payment.received` ва ғ.); худ notification намесозад — engine consume мекунад. |
| **Notification engine** (Celery worker) | Ingest → resolve → render → deliver. Ягона ҷузъе ки `Notification`/`Delivery`/`Attempt` месозад. |
| **Recipient (staff)** — `User` | Огоҳинома мегирад; preference-и худро идора мекунад; in_app-ро мехонад (`read`). |
| **Recipient (portal)** — `Customer` | SMS/email/telegram мегирад; preference (агар иҷозат — OQ-NOTIF-5). |
| **Company Admin/Owner** | Template-ҳои company-level, preference-и корбарони дигар, resend, delivery log-ро идора мекунад (RBAC). |
| **Super Admin** (platform) | Channel provider config (`NotificationChannel`), system template, cost-cap-и глобалӣ. Cross-tenant — танҳо дар super-admin app. |
| **Celery Beat** | Quiet-hours sweep (08:00), digest build, retry-i defer, cost-cap reset. |

> Recipient resolution ҳатман бо **`company_id` filter** (tenant-scoped base manager) — cross-tenant fan-out = **CRITICAL** ([threat-model](../08-security/threat-model.md), §Security).

---

## 5. Definitions (Таърифҳо — луғати домен)

Фарқи ин истилоҳҳо барои developer **ҳатмист** (як хел бо [GLOSSARY](../GLOSSARY.md)):

| Истилоҳ | Маъно | Cardinality |
|---|---|---|
| **NotificationEvent** | Сабти *ingest*-и як domain event, ки engine қабул кард (dispatch/inbox record). Манбаъ: event bus. | 1 event → 0..N Notification |
| **Notification** | Паёми мантиқӣ ба **як recipient** (як шахс, як event). Забон/priority-и худро дорад. | 1 Notification → 1..N Delivery |
| **NotificationChannel** | Танзими per-company/platform-и як канал (provider, credentials-ref, cap). Registry + config. | per company × channel |
| **Channel adapter** | Интерфейси кодӣ (`send(delivery) -> result`) барои як канал. Абстраксия аз provider. | 1 per channel type |
| **NotificationTemplate** | Шаблони матн бо placeholder, ба `(key, channel, locale, version)` баста. | versioned |
| **NotificationPreference** | Opt-in/opt-out-и subject × category × channel. | per subject |
| **NotificationDelivery** | Ният ва **ҳолати ҷории** расонидан ба **як канал** (state machine). | 1 per (notification × channel) |
| **DeliveryAttempt** | Сабти **append-only** -и як кӯшиши физикии фиристодан (retry log / failure log). | 1..N per Delivery |
| **Quiet-hours** | Фосилаи шаб (пешфарз 22:00–08:00) ки паёми ғайрифаврӣ defer мешавад. | — |
| **Dedup key** | Хэши идемпотентӣ, ки паёми такрориро суппресс мекунад. | unique дар window |

> **Чаро Delivery ва DeliveryAttempt ҷудо:** `Delivery` = current state (mutable — `pending→sent→...`); `DeliveryAttempt` = таърихи тағйирнопазир (immutable, append-only) барои audit ва debug. Ҳамон принсипи ledger-like ки барои Payment истифода мешавад ([invariants](../05-data/invariants.md)).

---

## 6. Data model (Модели дода)

> Схемаи пурраи ORM дар [entity-catalog](../05-data/entity-catalog.md). Дар ин ҷо field-list-и амалӣ + enum-ҳо. Ҳама entity (ба ғайри `NotificationChannel`-и platform-level) **`company_id NOT NULL`** доранд (tenant scope).

### 6.1 Enum-ҳои муштарак

```
Channel      = in_app | email | sms | telegram | push(future)
Priority     = critical | high | normal | low
Category     = crm | booking | discount | contract | payment
             | unit | project | auth | security | import | report | customer | system
Locale       = tg | ru
```

### 6.2 `NotificationEvent` (ingest / dispatch record)

Сабти он ки engine як domain event қабул кард. Нуқтаи idempotency-и сатҳи бала.

| Field | Type | Эзоҳ |
|---|---|---|
| `id` | uuid PK | |
| `company_id` | FK→Company, **NOT NULL** | tenant scope |
| `event_code` | str | масалан `payment.received` (аз матритса) |
| `event_id` | str, unique(company) | ID-и event аз bus — **idempotency ключ** (duplicate ingest → no-op) |
| `entity_type` / `entity_id` | str / uuid | объекти манбаъ (Booking, Payment...) |
| `payload` | jsonb | snapshot-и placeholder values (immutable) |
| `status` | enum | ниг. §14.1 |
| `received_at` | timestamptz | |
| `processed_at` | timestamptz? | кай fan-out анҷом ёфт |
| `error` | text? | агар ingest fail |

> `event_id` unique бо `company_id` → agar bus event-ро дубора расонад (at-least-once), сатри дуюм reject/ignore мешавад (idempotent ingest).

### 6.3 `Notification` (per-recipient)

| Field | Type | Эзоҳ |
|---|---|---|
| `id` | uuid PK | |
| `company_id` | FK→Company, **NOT NULL** | scope |
| `event_id` | FK→NotificationEvent | манбаъ |
| `event_code` | str | denormalized барои query |
| `category` | enum Category | барои preference/grouping |
| `recipient_user_id` | FK→User? | staff (mutually exclusive бо customer) |
| `recipient_customer_id` | FK→Customer? | portal |
| `priority` | enum Priority | |
| `locale` | enum Locale | resolved (§8) |
| `timezone` | str | resolved (IANA, масалан `Asia/Dushanbe`) |
| `payload` | jsonb | placeholder values (immutable snapshot) |
| `dedup_key` | str | idempotency (§12), index |
| `is_suppressed` | bool | dedup/preference/rate-limit суппресс кард |
| `suppress_reason` | str? | `dedup` \| `pref_off` \| `rate_cap` \| `no_channel` \| `authz_revoked` |
| `created_at` | timestamptz | |

**Constraint:** дақиқан яке аз `recipient_user_id` / `recipient_customer_id` бояд NOT NULL (CHECK).

### 6.4 `NotificationChannel` (per-company / platform config)

Registry + provider config барои ҳар канал. Platform default + per-company override.

| Field | Type | Эзоҳ |
|---|---|---|
| `id` | uuid PK | |
| `company_id` | FK→Company? | **nullable** — `NULL` = platform default; сатри бо `company_id` = override |
| `channel` | enum Channel | |
| `is_enabled` | bool | канал барои ин ширкат фаъол? |
| `provider` | str | `ses` \| `smtp` \| `telegram_bot` \| `sms_tj_gw` \| `fcm` |
| `config` | jsonb | non-secret: from-address, sender-id, bot-username. **Secret-ҳо → reference** (A-NOTIF-4) |
| `secret_ref` | str? | alias ба secret store (**НЕ** raw token) |
| `daily_cap` | int? | cost-guard (масалан SMS/рӯз/company); `null`=бе cap |
| `rate_per_min` | int? | provider throttle |
| `fallback_channel` | enum? | канали захиравӣ (§13) |
| `updated_at` | timestamptz | |

> **Resolution:** effective config = platform row (`company_id IS NULL`) **merged with** company override. Fail-closed: агар канал зарурӣ вале config нест → канал `skip` + лог, event fail намешавад.

### 6.5 `NotificationTemplate` (versioned)

| Field | Type | Эзоҳ |
|---|---|---|
| `id` | uuid PK | |
| `company_id` | FK→Company? | `NULL` = system/seed template; company-level override имконпазир |
| `key` | str | `notif.<domain>.<event>` (масалан `notif.booking.confirmed`) |
| `channel` | enum Channel | |
| `locale` | enum Locale | |
| `version` | int | увеличивается ҳангоми тағйир |
| `subject` | str? | email/in_app |
| `body` | text | бо `{{placeholder}}` |
| `is_active` | bool | |
| `created_by` | FK→User? | |
| `created_at` | timestamptz | |

**Unique (active):** `(company_id, key, channel, locale)` дар байни `is_active=true` (partial unique). Версияи кӯҳна `is_active=false` мемонад — Delivery version-и худро reference мекунад (audit).

### 6.6 `NotificationPreference`

| Field | Type | Эзоҳ |
|---|---|---|
| `id` | uuid PK | |
| `company_id` | FK→Company, **NOT NULL** | scope |
| `subject_user_id` | FK→User? | XOR бо customer |
| `subject_customer_id` | FK→Customer? | |
| `category` | enum Category | |
| `channel` | enum Channel | |
| `enabled` | bool | |
| `updated_at` | timestamptz | |

**Unique:** `(subject, category, channel)`. Набудани сатр = **default enabled** (opt-out model).

> **Force rule:** category-ҳои `security`, `auth` (OTP, new-device, password) → preference **инкор мешавад** (ҳамеша фиристода). Ниг. §10, §21.

### 6.7 `NotificationDelivery` (per channel, state machine)

| Field | Type | Эзоҳ |
|---|---|---|
| `id` | uuid PK | |
| `company_id` | FK→Company, **NOT NULL** | scope |
| `notification_id` | FK→Notification | |
| `channel` | enum Channel | |
| `template_key` | str | audit |
| `template_version` | int | версияи render-шуда (immutable ref) |
| `status` | enum | ниг. §14.2 |
| `scheduled_for` | timestamptz | quiet-hours defer (now ё дертар) |
| `provider` | str | кадом provider истифода шуд |
| `provider_msg_id` | str? | ID-и берунӣ |
| `attempt_count` | int | шумораи DeliveryAttempt (denormalized) |
| `next_retry_at` | timestamptz? | backoff (§13) |
| `rendered_hash` | str? | хэши матни render-шуда (dedup + no-double-send) |
| `sent_at` / `delivered_at` / `read_at` / `failed_at` | timestamptz? | |
| `error_code` | str? | охирин хатои классификатсияшуда |
| `created_at` | timestamptz | |

> Матни пурраи render-шуда (PII) дар `Delivery` **нигоҳ дошта намешавад** ба таври доимӣ — танҳо `rendered_hash` + `payload` дар `Notification`. In_app истисно (матн барои намоиш лозим). Ниг. §18 Security.

### 6.8 `DeliveryAttempt` (append-only failure log)

Сабти **тағйирнопазир**-и ҳар кӯшиши физикӣ. Ин **failure log** ва **retry log** аст.

| Field | Type | Эзоҳ |
|---|---|---|
| `id` | uuid PK | |
| `company_id` | FK→Company, **NOT NULL** | scope |
| `delivery_id` | FK→NotificationDelivery | |
| `attempt_no` | int | 1-based |
| `channel` | enum Channel | denormalized |
| `provider` | str | |
| `result` | enum | ниг. §14.3 |
| `error_code` | str? | классификатсияшуда (masked/safe) |
| `error_detail` | text? | пиёми provider — **masked** (телефон/OTP) |
| `http_status` | int? | агар HTTP provider |
| `provider_msg_id` | str? | |
| `latency_ms` | int? | |
| `started_at` / `finished_at` | timestamptz | |
| `next_retry_at` | timestamptz? | агар retryable |
| `is_final` | bool | охирин кӯшиш (success ё permanent fail) |

> **Immutable:** сатри `DeliveryAttempt` пас аз навишт **edit/delete намешавад** (append-only, ledger-like — [invariants](../05-data/invariants.md)). Ҳамаи ҷамъбандӣ (attempt_count, охирин status) аз ин лог ҳисоб мешавад ё дар `Delivery` denormalized.

### 6.9 Муносибат (ER — кӯтоҳ)

```
NotificationEvent (1) ──< Notification (per recipient) ──< NotificationDelivery (per channel) ──< DeliveryAttempt (append-only)
NotificationTemplate (key, channel, locale, version)  ← reference аз Delivery
NotificationPreference (subject × category × channel)  ← филтр дар resolve
NotificationChannel (company?, channel, provider)      ← config дар send
```

---

## 7. Channels & adapters (Каналҳо)

Рӯйхати канал, provider ва хосият дар [notification-matrix §5](../02-product/notification-matrix.md#5-channels-каналҳо) — source of truth. Дар ин ҷо **абстраксияи кодӣ**:

Ҳар канал `ChannelAdapter`-и худро дорад бо интерфейси ягона:

```python
class ChannelAdapter(Protocol):
    channel: Channel
    def render(self, delivery, template, payload, locale, tz) -> RenderedMessage: ...
    def send(self, delivery, rendered) -> AttemptResult: ...   # sync call ба provider
    def classify_error(self, exc) -> ("retryable" | "permanent", error_code): ...
```

| Канал | Adapter | Retryable намунаҳо | Permanent намунаҳо |
|---|---|---|---|
| `in_app` | Django Channels + Redis WS. Ҳамеша "sent" (сабт дар DB) — WS best-effort | Redis down → deferred pull | — (DB write кофист) |
| `email` | SES/SMTP | timeout, 4xx-throttle, 5xx | invalid address, hard bounce |
| `sms` | Local TJ gateway | timeout, gateway 5xx, balance-temp | invalid E.164, blacklisted, no-balance-hard |
| `telegram` | Telegram Bot API | 429 (retry-after), 5xx | bot blocked by user, chat not found |
| `push` (future) | FCM | throttle, 5xx | unregistered token |

**Decision — adapter abstraction:**
- **Rationale:** provider swap (масалан иваз кардани SMS gateway) набояд ба pipeline/model таъсир расонад; тестро осон мекунад (mock adapter).
- **Trade-off:** қабати иловагии абстраксия — каме indirection.
- **Risk:** хусусияти хоси provider (масалан Telegram `retry_after`) метавонад дар интерфейси умумӣ гум шавад. → `classify_error` provider-specific мемонад.
- **Alternative (рад шуд):** мустақим ба SDK-и provider дар task — рад шуд, зеро coupling ва тести душвор.

---

## 8. Localization (Маҳаллисозӣ / локализация)

Манбаи қоидаҳои формат: [`../02-product/localization.md`](../02-product/localization.md). Ин ҷо алгоритми resolve дар engine.

### 8.1 Locale resolution (тартиби афзалият)

```
locale = recipient.preferred_locale        # 1) интихоби рӯшани корбар
      or company.default_locale             # 2) забони пешфарзи ширкат
      or 'tg'                               # 3) fallback-и глобалӣ (тоҷикӣ)
```

### 8.2 Template fallback

```
template = find(key, channel, locale)            # 1) забони дархостшуда
        or find(key, channel, 'tg')              # 2) fallback ба tg
        or RAISE render_error → delivery.failed   # 3) → alert ба dev, НЕ паёми нимкора
```

- Набудани `ru` → `tg` истифода + **Open Question лог** (то тарҷумаи гумшуда пайдо шавад).
- Набудани ҳарду → delivery `failed`, alert; корбар паёми нодуруст **намегирад**.

### 8.3 Timezone resolution

```
tz = recipient.timezone or company.timezone or 'Asia/Dushanbe'
```
Барои quiet-hours (§11) ва форматкунии сана дар template.

### 8.4 Форматкунӣ дар render (ҳатмӣ)

- **Пул:** `Decimal`, currency-aware, формати locale (масалан `12 500,00 сомонӣ` / `12 500,00 TJS`). **НЕ** float, **НЕ** raw. Default currency `TJS` ([DECISIONS](../DECISIONS.md), money rules).
- **Сана/вақт:** дар `tz`-и recipient, формати locale.
- **SMS:** ном/сумма кӯтоҳ, ҳадаф ≤ 1 segment (A-NOTIF-6). Renderer барои SMS адади сегментро санҷида, огоҳ мекунад агар >1.
- Placeholder-и намерасида → render fail (§8.2), **НЕ** матни `{{amount}}`-и хом ба корбар.

---

## 9. Templates & versioning (Шаблонҳо)

Naming, placeholder-ҳо ва мисолҳои template дар [notification-matrix §9](../02-product/notification-matrix.md#9-template-keys--versioning-шаблонҳо). Ин ҷо қоидаҳои engine:

- Template ба `(key, channel, locale, version)` баста. Тағйир = **версияи нав** (`is_active` кӯҳна → false).
- `NotificationDelivery.template_version` версияи истифодашударо **immutable** нигоҳ медорад → audit "чӣ фиристода шуд" дақиқ.
- Placeholder-ҳо **namespaced ва whitelisted** (`{{unit_code}}`, `{{amount}}`, `{{currency}}`, `{{due_date}}`, `{{customer_name}}`, `{{link}}`, `{{otp_code}}` ...). Рендери template **sandboxed** — ҳеҷ arbitrary expression/code execution (танҳо substitution + filter-ҳои формат).
- `{{link}}` ҳамеша **signed + TTL-дор + scope ба recipient** (§18).
- **Decision — versioning бо snapshot ref:**
  - **Rationale:** матни фиристодашуда бояд дар audit дақиқ бошад, ҳатто агар template баъдтар тағйир ёбад.
  - **Trade-off:** версияҳои кӯҳна дар DB мемонанд (ҳаҷм).
  - **Risk:** версияи гумшуда (delete) → audit-и delivery шикаст. → template **soft-delete** (is_active=false), hard-delete манъ.
  - **Alternative (рад шуд):** нигоҳ доштани матни пурраи render дар ҳар delivery — рад шуд (PII + такрор).

---

## 10. Preferences (Танзимоти корбар)

- Модел: opt-**out** (набудани сатр = enabled). Гранулярӣ: `subject × category × channel`.
- **Force categories (override инкор):** `security`, `auth` (OTP, new-device-login, password-changed), ва ҳама `critical`-priority. Корбар инҳоро **хомӯш карда наметавонад**.
- Корбар метавонад `normal`/`low`-и категорияҳои `crm`, `unit`, `report`, `project` ва ғ.-ро дар каналҳои муайян хомӯш кунад.
- Resolution дар pipeline (§11): агар `enabled=false` барои `(category, channel)` → канал `suppress` (`suppress_reason='pref_off'`), вале **на** барои force-category.
- Идораи preference-и корбари дигар → `notification.preference.manage` (Admin). Идораи preference-и худ → implicit (own).

**Decision — opt-out (на opt-in):**
- **Rationale:** корбар аз аввал паёми муҳимро мегирад; сукут = розигӣ барои transactional.
- **Trade-off:** эҳтимоли noise агар корбар танзим накунад → бо frequency-cap ва digest мулоим мешавад (§15).
- **Risk:** корбар паёми ногувор мегирад пеш аз opt-out → force танҳо барои security/critical.
- **Alternative (рад шуд):** opt-in пурра — рад шуд, зеро паёми муҳим (booking, payment) гум мешавад.

---

## 11. Dispatch pipeline (Ҷараёни коркард)

```
[event bus]  domain event (at-least-once)
   │
   ▼ ingest task (Celery)
① upsert NotificationEvent (event_id unique) ──► duplicate? → no-op (idempotent ingest)
   │
   ▼ fan-out (per recipient, tenant-scoped)
② resolve recipients  ← role+scope аз матритса, filter company_id  [TENANT GUARD]
③ per recipient: resolve locale, timezone, preferences
④ build Notification + dedup_key ──► dedup hit (window)? → suppress (§12)
   │
   ▼ per eligible channel (аз матритса × preference × channel enabled)
⑤ apply quiet-hours + priority → scheduled_for (now | defer)   (§14)
⑥ apply rate-limit / frequency-cap → send | digest | drop      (§15)
⑦ create NotificationDelivery (status=pending|scheduled)
   │
   ▼ send task (Celery, per delivery — isolation)
⑧ re-check authorization (recipient ҳанӯз ҳақ дорад?)          (§17 edge)
⑨ render template (locale, version, format)                    (§8)
⑩ ChannelAdapter.send → AttemptResult
⑪ append DeliveryAttempt (immutable) + update Delivery.status
⑫ success → emit in_app WS event / read-tracking
   fail(retryable) → schedule backoff (next_retry_at)          (§13)
   fail(permanent) → fallback channel (агар priority≥high)     (§13)
```

- Ҳар канал **task-и алоҳида** (isolation: хатои SMS ба email халал намерасонад; retry мустақил).
- Recipient resolution ва ҳар query бо **`company_id` filter** (tenant-scoped base manager).
- Fan-out async (Celery) — **ҳеҷ гоҳ дар request thread**-и корбар (§19).

---

## 12. Deduplication & Idempotency (Дедупликатсия)

Ду сатҳи idempotency:

1. **Ingest-level:** `NotificationEvent.event_id` unique бо `company_id`. Bus event-и дубора → сатр аллакай ҳаст → no-op. (Ҳимоя аз at-least-once bus.)
2. **Notification-level:** `dedup_key = hash(company_id, event_code, entity_id, recipient_id, window_bucket)`.

```
dedup_key = sha256(f"{company_id}:{event_code}:{entity_id}:{recipient_id}:{floor(ts/window)}")
```

- `window` = configurable (пешфарз 5 дақиқа). Дар дохили window такрор → `Notification.is_suppressed=true, suppress_reason='dedup'`.
- Санҷиш бо **unique index** дар `(company_id, dedup_key)` (DB-level, race-safe) ё Redis SETNX бо TTL.
- **Rendered-level guard:** `Delivery.rendered_hash` пеш аз send — агар айнан ҳамон матн ба ҳамон recipient/канал дар window рафта бошад → skip (double-send guard).

**Decision — dedup by DB unique index:**
- **Rationale:** race-safe (ду worker ҳамзамон), durable (Redis restart-ро мемонад).
- **Trade-off:** сатри suppressed дар DB мемонад (ҳаҷм) — вале барои audit фоиданок.
- **Risk:** window хеле калон → паёми легитимии такрорӣ гум (масалан ду payment-и воқеӣ). → `entity_id` дар key фарқ мекунад; window кӯтоҳ.
- **Alternative (рад шуд):** dedup танҳо дар Redis — рад шуд, зеро волатилӣ ва race дар restart.

> **Философия:** барои `critical` (OTP/payment) — **miss бадтар аз double**. Агар шак → фирист (клиент in_app dedup мекунад, template idempotent).

---

## 13. Retry, backoff & fallback (Такрор ва захира)

### 13.1 Retry policy

| Параметр | Қиммат (пешфарз, configurable) |
|---|---|
| Стратегия | Exponential backoff + jitter |
| Фосилаҳо | ~1m → 5m → 15m → 30m → 60m |
| Max attempts | 5 (барои transactional/critical метавонад бештар) |
| Retryable | timeout, 429, 5xx, network |
| Permanent | invalid address/number, blocked, unregistered → **бе retry** |

- Ҳар кӯшиш → `DeliveryAttempt` (append-only). `Delivery.next_retry_at` = вақти кӯшиши оянда.
- Retry тавассути Celery `apply_async(eta=next_retry_at)` ё Beat sweep-и `next_retry_at <= now`.
- Пас аз max → `Delivery.status=failed`, `Attempt.is_final=true`, alert ба dev/Admin (вобаста priority).

### 13.2 Channel fallback

- Танҳо барои `priority >= high` (аз матритса). Мисол: Telegram `blocked` → fallback ба SMS (агар телефон ҳаст).
- Fallback = **Delivery-и нав** дар канали захиравӣ (`NotificationChannel.fallback_channel`), бо `notification_id`-и якхела (audit занҷир).
- `critical` бе ягон канали муваффақ → охирин fallback SMS → агар боз fail → **alert ба Admin** (§16).

**Decision — retry дар Celery, на дар provider webhook:**
- **Rationale:** идораи мутамарказ, backoff ягона, мустақил аз provider callback.
- **Trade-off:** delivery-receipt-и воқеӣ (delivered/read) аз provider callback талаб мекунад (email/telegram) — MVP-и он маҳдуд.
- **Risk:** double-send агар provider send кард вале response гум шуд → `provider_msg_id` + `rendered_hash` барои dedup дар retry.
- **Alternative (рад шуд):** синхронӣ дар request — рад шуд (latency, coupling).

---

## 14. Status & state machines (Ҳолатҳо)

Манбаи расмии enum: [`../05-data/status-transitions.md`](../05-data/status-transitions.md).

### 14.1 `NotificationEvent.status`

| Status | Маъно |
|---|---|
| `received` | Ingest шуд, ҳанӯз коркард нашуд |
| `processing` | Fan-out дар ҷараён |
| `dispatched` | Ҳама Notification/Delivery сохта шуд |
| `partially_failed` | Баъзе delivery fail (fan-out анҷом ёфт) |
| `suppressed` | Ҳама recipient суппресс (dedup/pref) |
| `failed` | Ingest/fan-out хато (retryable дар сатҳи event) |

### 14.2 `NotificationDelivery.status` (state machine)

| Status | Маъно | Гузариши иҷозатдодашуда |
|---|---|---|
| `pending` | Сохта шуд, барои send | → `scheduled`, `rendering`, `suppressed` |
| `scheduled` | Quiet-hours defer (`scheduled_for` оянда) | → `rendering` (вақташ расид), `canceled` |
| `rendering` | Дар ҳоли render/queue | → `queued`, `failed` (render error) |
| `queued` | Ба provider дода шуд | → `sent`, `failed` |
| `sent` | Provider қабул кард | → `delivered`, `read`, `failed` (callback) |
| `delivered` | Provider тасдиқи расидан | → `read` |
| `read` | Recipient хонд (in_app/receipt) | (terminal) |
| `failed` | Ҳама retry тамом ё permanent | → (fallback = Delivery-и нав) |
| `suppressed` | Dedup/pref/rate/authz | (terminal) |
| `canceled` | Пеш аз send бекор (масалан portal access revoked) | (terminal) |

> Гузариши берун аз ин ҷадвал → rejected (guard). Ҳар гузариш → нав `DeliveryAttempt` ё сабти audit.

### 14.3 `DeliveryAttempt.result`

| Result | Маъно | Оқибат |
|---|---|---|
| `success` | Provider қабул кард | `Delivery→sent`, `is_final=true` |
| `retryable_error` | timeout/429/5xx | schedule backoff |
| `permanent_error` | invalid/blocked | `Delivery→failed` ё fallback |
| `timeout` | Provider ҷавоб надод | retryable |
| `rejected` | Pre-send guard (authz/validation) | `Delivery→canceled/suppressed` |

---

## 15. Rate limits, frequency cap & digest (Маҳдудсозӣ)

Се сатҳи маҳдудсозӣ:

1. **Per-company channel cap (cost-guard):** `NotificationChannel.daily_cap` (масалан SMS/рӯз/company). Token bucket дар Redis: `ratelimit:sms:{company_id}:{date}`. Расидан → SMS-ҳои `normal`/`low` skip + alert ба Admin; `critical` (OTP) **bypass cap** (амният аз cost болотар).
2. **Per-recipient frequency cap:** барои `low`/`normal` ≤ N/соат/канал (OQ-NOTIF-1). Изофа → digest ё drop (вобаста ба category).
3. **Provider throttle:** `NotificationChannel.rate_per_min` — token bucket то provider 429 наорад.

**Digest & coalescing:**
- `low`-priority (масалан `unit.price_changed`, `lead.stage_changed`) → ҷамъ дар **digest** (Celery Beat, 08:00 ё охири quiet-hours).
- Coalescing: якчанд `lead.created` дар 10 дақиқа → "Шумо 5 lead-и нав доред" (як паём).
- Digest matrix/cadence аз [notification-matrix §13](../02-product/notification-matrix.md#13-deduplication-frequency-cap--digest).

**Decision — Redis token bucket:**
- **Rationale:** атомӣ (`INCR`+`EXPIRE`), тез, distributed.
- **Trade-off:** Redis restart → bucket reset (кӯтоҳмуддат аз cap мегузарад). Барои cost-guard қобили қабул; барои audit cost аз `DeliveryAttempt` ҳисоб мешавад (durable).
- **Risk:** cap хеле паст → паёми легитимӣ блок. → `critical` ҳамеша bypass; alert ҳангоми cap.
- **Alternative (рад шуд):** DB counter бо lock — рад шуд (гарон дар hot path).

---

## 16. Quiet-hours (Соатҳои хомӯшӣ)

Қоидаҳои routing (кадом priority defer/bypass) source-of-truth дар [notification-matrix §6–7](../02-product/notification-matrix.md#7-quiet-hours-соатҳои-хомӯшӣ). Ин ҷо **алгоритми computation** дар engine:

```
window = company.quiet_hours or DEFAULT(22:00–08:00)   # локалӣ
now_local = now_utc.astimezone(recipient.timezone)     # §8.3

if priority == critical:              schedule_for = now          # bypass
elif priority == high and is_transactional(event):  schedule_for = now   # OTP, booking-confirm
elif in_window(now_local, window):    schedule_for = next_window_end(local→utc)   # defer
else:                                 schedule_for = now
```

- `critical` → ҳамеша bypass (ҳатто шаб).
- `high`-и transactional (OTP, booking confirmation ба худи Customer) → bypass.
- `normal`/`low` дар window → `scheduled_for = 08:00` (охири window) → Celery Beat sweep мефиристад (метавонад ба digest ҳамроҳ шавад).
- `in_app` ҳамеша дарҷ мешавад (танҳо садо/popup хомӯш).

**Beat sweep:** индекси `(company_id, status, scheduled_for)` → танҳо сатрҳои `scheduled` бо `scheduled_for <= now`. Партиция аз рӯи timezone-и company.

**Decision — defer бо `scheduled_for`, на нигоҳ доштан дар queue:**
- **Rationale:** durable (DB), catch-up баъди Beat down, санҷиданашаванда.
- **Trade-off:** Beat sweep лозим (не push-и фаврӣ).
- **Risk:** Beat down → паёми defer-шуда дер. → sweep idempotent + monitoring lag.
- **Alternative (рад шуд):** Celery ETA-и дур (соатҳо) — рад шуд, зеро дар broker визуалӣ нест ва cancel душвор.

---

## 17. Permissions (Ҳуқуқҳо)

Манбаи string code: [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md) (формат `domain.action`).

| Амал | Permission | Эзоҳ |
|---|---|---|
| Дидани in_app-и худ | — (implicit, own) | танҳо recipient |
| Хондан/mark-read | — (own) | |
| Тағйири preference-и худ | — (own) | ба ғайри force-category |
| Тағйири preference-и корбари дигар | `notification.preference.manage` | Admin |
| Идораи template-и company | `notification.template.manage` | Admin/Owner (company-level) |
| Дидани delivery/attempt log | `notification.delivery.view` | Admin |
| Manual resend | `notification.delivery.resend` | Admin, **audited** |
| Channel provider config | `notification.channel.manage` | Super Admin (platform) |

---

## 18. Security (Амният)

Манбаи расмӣ: [`../08-security/threat-model.md`](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL):** recipient resolution ҳатман бо `company_id` filter (tenant-scoped manager). Cross-tenant fan-out → **reject + `security.suspicious_activity`**. Ҳеҷ параметри client `company_id`-ро таъин намекунад — танҳо аз JWT/membership.
- **PII дар канал:** SMS/Telegram матни маҳдуд. Суммаи пурра/ҳуҷҷат танҳо тавассути **signed link** (authorization **пеш аз** signing — Files decision). `Delivery` матни пурраи PII-ро доимӣ нигоҳ намедорад (`rendered_hash` танҳо).
- **OTP:** ҳеҷ гоҳ дар email-и long-lived; TTL кӯтоҳ; rate-limited; дар audit ва `error_detail` **masked**. Force-send (preference bypass).
- **Link security:** ҳама `{{link}}` = signed, TTL-дор, scope ба recipient. Клик берун аз scope → 403.
- **Template sandbox:** render танҳо substitution + format filter; **ҳеҷ code/expression execution** (пешгирии injection тавассути template).
- **Secret handling:** provider token/password дар secret store; `NotificationChannel` танҳо `secret_ref` (A-NOTIF-4). Дар лог/audit **ҳеҷ raw secret**.
- **Enumeration:** рафтори notification набояд "корбар вуҷуд дорад/не"-ро ошкор кунад (масалан OTP ба рақами номаълум — ҳамон ҷавоб).
- **Log masking:** `error_detail`, `payload` дар audit — телефон/OTP/сумма masked ё partial.

---

## 19. Audit (Аудит)

Ҳар тағйири template/preference/channel ва ҳар manual resend → append-only `audit_log` (actor, company, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source) — [invariants](../05-data/invariants.md).

- Auditable action-ҳо: `notification.template.updated`, `notification.preference.updated`, `notification.channel.updated`, `notification.delivery.resend`, `notification.channel.cap_reached`.
- `DeliveryAttempt` худаш **append-only** аст → таърихи расонидан (кӣ/кай/натиҷа) durable.
- OTP/password/сумма дар audit `old/new` **masked**.
- Resend ҳатман бо `reason` + actor (то resend-и беасос track шавад).

---

## 20. Performance (Самаранокӣ)

- Fan-out ва send **async** (Celery) — ҳеҷ гоҳ дар request thread.
- **Bulk insert** барои mass event (Excel import 10k → coalescing/digest, на 10k SMS).
- **Index-ҳои муҳим:**
  - `NotificationEvent (company_id, event_id)` unique — idempotent ingest.
  - `Notification (company_id, dedup_key)` unique — dedup.
  - `NotificationDelivery (company_id, status, scheduled_for)` — Beat sweep.
  - `NotificationDelivery (company_id, status, next_retry_at)` — retry sweep.
  - `DeliveryAttempt (company_id, delivery_id, attempt_no)` — лог.
  - `NotificationPreference (subject, category, channel)` unique.
- Rate-limit дар **Redis** (token bucket), на DB.
- `DeliveryAttempt` ҳаҷм калон → партиция/архив (OQ-NOTIF-4).
- SMS cost-guard: daily cap per company; расидан → alert, на crash.
- In_app: pull-and-mark (WS push best-effort; DB манбаи ҳақиқат).

---

## 21. Validation (Санҷишҳо)

- `company_id` дар ҳама entity (ба ғайри platform channel/template) **NOT NULL**; recipient бояд узви ҳамон `Company` бошад → вагарна reject + security event.
- `Notification`: дақиқан яке аз `recipient_user_id`/`recipient_customer_id` (CHECK).
- Recipient бояд ҳадди ақал як канали фаъол дошта бошад; вагарна `in_app` fallback (ҳатмӣ).
- **Force-category** (`security`, `auth`, `critical`) — preference override **инкор**.
- SMS/telegram: телефон E.164 (`+992...`) / `chat_id` validated; набудан → канал skip + лог, event fail **намешавад**.
- Template render: placeholder намерасад → `failed` + alert, **НЕ** паёми нимкора.
- Пул/сана дар render — locale/currency-aware, **НЕ** raw/float.
- `daily_cap`, `rate_per_min` >= 0; `null` = бе маҳдудият.
- State transition-и Delivery танҳо мувофиқи §14.2 (guard).

---

## 22. Edge cases (Ҳолатҳои канорӣ)

| Case | Рафтор |
|---|---|
| Recipient дар байни build ва send ролашро гум кард | Pre-send authorization re-check (⑧); агар ҳақ нест → `Delivery→canceled`. |
| Customer portal access revoked | Notification-ҳои `pending`/`scheduled` → `canceled` (suppress). |
| Telegram bot аз тарафи корбар block шуд | `permanent_error` → fallback ба email/SMS (агар priority≥high). |
| Забони recipient номаълум | `tg` default + Open Question лог. |
| Timezone номаълум | company tz → `Asia/Dushanbe`. |
| Event дубора эмит шуд (bus at-least-once) | `event_id` unique → ingest no-op; ё `dedup_key` suppress. |
| Provider send кард, response гум шуд | Retry бо `provider_msg_id`/`rendered_hash` dedup → double-send пешгирӣ. |
| Массовый import 10k lead | Coalescing/digest, на 10k паём. |
| Booking `expired` ва `confirmed` қариб ҳамзамон (race) | Status-и охирин ҳақ ([status-transitions](../05-data/status-transitions.md)); pre-send re-check. |
| SMS cap расид, вале OTP лозим | OTP (`critical`) **bypass cap**. |
| Redis (rate-limit) down | Fail-open барои `critical` (фирист), fail-closed эҳтиёткор барои `low` (skip/digest). |
| Beat sweep дер монд | Idempotent catch-up (аз `scheduled_for`/`next_retry_at`, на "як бор дар рӯз"). |

---

## 23. Failure scenarios (Сенарияҳои нокомӣ)

| Сенария | Таъсир | Mitigation |
|---|---|---|
| Provider timeout (SMS/TG/SMTP) | Delivery дер | Celery retry + exp backoff, max 5, сипас `failed` |
| Provider hard-reject (invalid number) | Delivery fail | Бе retry, `permanent_error`, fallback агар priority≥high |
| Redis/Channels down | in_app WS қатъ | Notification дар DB боқӣ; корбар ҳангоми reconnect pull мекунад |
| Template render error | Delivery fail | `failed` + alert ба dev channel; event fail **намешавад** |
| Critical бе ягон канали муваффақ | Паём нарасид | Охирин fallback SMS; агар боз fail → alert ба Admin |
| Duplicate suppression нодуруст (window калон) | Паёми легитимӣ гум | `entity_id` дар key + window кӯтоҳ; критикӣ шак → фирист |
| Beat down | Defer/retry ноком | Idempotent catch-up + monitoring lag |
| Event нашр шуд, ingest fail | Огоҳинома нарафт | Outbox/retry дар bus ([event-architecture](../04-architecture/event-architecture.md)) |
| `DeliveryAttempt` ҳаҷм таркид | DB кунд | Партиция + архив (OQ-NOTIF-4) |

**Delivery guarantee:** **at-least-once** барои transactional; dedup дар клиент (in_app) + template idempotent → double бехатар.

---

## 24. Testing (Тестҳо)

- **Idempotent ingest:** ҳамон `event_id` ду бор → як NotificationEvent, як fan-out.
- **Dedup:** ҳамон event/recipient дар window → як Delivery (боқӣ suppressed).
- **Locale/fallback:** `ru` набуд → `tg`; ҳарду набуд → `failed` + alert (**на** матни хом).
- **Quiet-hours:** `normal` дар window → `scheduled_for=08:00`; `critical` → фаврӣ; timezone-и recipient дуруст.
- **Force-category:** OTP/security preference=off → бо ҳамин фиристода мешавад.
- **Retry/backoff:** timeout → retry бо фосилаи дуруст; permanent → бе retry + fallback.
- **Fallback:** Telegram blocked (priority=high) → SMS Delivery-и нав.
- **Rate-limit:** SMS cap расид → `normal` skip, `critical` bypass.
- **Money/date render:** locale-aware, currency-aware (TJS default), **НЕ** float.
- **Tenant isolation:** recipient берун аз `company_id` → reject + security event (cross-tenant тест **ҳатмӣ**).
- **State machine:** ҳар гузариши иҷозатдодашуда/манъшудаи Delivery (parametrized).
- **Append-only:** `DeliveryAttempt` edit/delete → рад (invariant тест).

---

## 25. Risks (Хатарҳо)

| Risk | Severity | Mitigation |
|---|---|---|
| Cross-tenant notification leak | **Critical** | tenant-scoped manager, `company_id` filter, cross-tenant тест, security event |
| OTP/PII дар лог/канал fosh | High | masking, signed link, secret_ref, TTL |
| Beat down → defer/retry намеравад | High | idempotent catch-up + monitoring + lazy check |
| SMS cost taркид (loop/spam) | Medium | per-company daily cap + alert + `critical`-only bypass |
| Double-send-и critical (payment/OTP) | Medium | `provider_msg_id` + `rendered_hash` dedup дар retry |
| Provider vendor lock-in | Medium | `ChannelAdapter` abstraction |
| Template injection | Medium | sandbox render, whitelist placeholder |
| `DeliveryAttempt` ҳаҷм | Low-Med | партиция/архив (OQ-NOTIF-4) |
| Забони гумшуда (ru нест) | Low | `tg` fallback + Open Question лог |

---

## 26. Acceptance criteria (Меъёри қабул)

- [ ] Bus event-и дубора (ҳамон `event_id`) → як NotificationEvent, як fan-out (idempotent ingest).
- [ ] Ҳеҷ Notification берун аз `company_id`-и recipient намеравад (cross-tenant тест сабз).
- [ ] Dedup: ҳамон event/recipient дар window → як Delivery, боқӣ `suppressed`.
- [ ] `critical`/OTP/security quiet-hours **ва** preference-ро bypass мекунанд.
- [ ] `normal`/`low` дар quiet-hours → `scheduled_for`=охири window, Beat sweep мефиристад.
- [ ] Provider fail → retry (exp backoff, max) + fallback (priority≥high) + `DeliveryAttempt` сабт.
- [ ] Ҳар кӯшиш → як `DeliveryAttempt` (append-only, edit/delete манъ).
- [ ] Забон: `ru`→`tg` fallback; ҳарду нест → `failed`+alert (на матни хом).
- [ ] Пул/сана дар template locale-aware, currency-aware (TJS default), не float.
- [ ] SMS `daily_cap` расид → `normal` skip + alert; OTP bypass.
- [ ] Provider secret дар DB нест (танҳо `secret_ref`); лог/audit masked.
- [ ] Ҳар template/preference/channel change ва resend дар `audit_log` бо `reason`.
- [ ] Delivery state-machine танҳо гузаришҳои §14.2-ро иҷозат медиҳад.

---

## Related documents
- **Routing (source of truth):** [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)
- Терминология: [`../GLOSSARY.md`](../GLOSSARY.md)
- Қарорҳо: [`../DECISIONS.md`](../DECISIONS.md), ADR-ҳо: [`../14-decisions/`](../14-decisions/)
- Assumptions / Open questions: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md), [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
- Нақшҳо/иҷозатҳо: [`../02-product/user-roles.md`](../02-product/user-roles.md), [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)
- Localization: [`../02-product/localization.md`](../02-product/localization.md)
- Entity/status/invariants: [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md), [`../05-data/status-transitions.md`](../05-data/status-transitions.md), [`../05-data/invariants.md`](../05-data/invariants.md)
- API/errors/events: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md), [`../06-api/errors.md`](../06-api/errors.md), [`../06-api/websocket-events.md`](../06-api/websocket-events.md), [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md)
- Security: [`../08-security/threat-model.md`](../08-security/threat-model.md)
- Related domains: [`./crm.md`](./crm.md), [`./clients.md`](./clients.md), [`./accounts-memberships.md`](./accounts-memberships.md), [`./subscriptions.md`](./subscriptions.md)
