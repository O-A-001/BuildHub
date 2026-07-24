# Notification Matrix — Матрицаи огоҳиномаҳо (Notifications)

> **SOURCE OF TRUTH** барои ҳамаи notification-ҳои BuildHub Core (Phase 1 / MVP).
> Ҳар event, канал, рол, шаблон (template), забон, priority ва quiet-hours — дар ин ҳуҷҷат муайян мешавад.
> Агар код ва ин ҳуҷҷат мухолиф бошанд — **ин ҳуҷҷат ҳақ аст**, кодро ислоҳ кунед ё ин ҳуҷҷатро тавассути PR нав кунед.

**Статус:** Draft v1 · **Timezone-и меъёрӣ:** `Asia/Dushanbe` (UTC+5) · **Валюта:** TJS (сомонӣ)
**Марбут:** [event-architecture](../04-architecture/event-architecture.md) · [websocket-events](../06-api/websocket-events.md) · [user-roles](./user-roles.md) · [permissions-matrix](./permissions-matrix.md) · [business-rules](./business-rules.md) · [localization](./localization.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Ин ҳуҷҷат маҷмӯи ягонаи ҳамаи огоҳиномаҳоеро (notifications) муайян мекунад, ки BuildHub мефиристад: **кадом event**, ба **кадом рол/шахс**, аз **кадом канал**, бо **кадом шаблон**, дар **кадом забон**, бо **кадом priority** ва оё **quiet-hours** риоя мешавад.

Мақсадҳо:
- Як манбаи ягона (single source) барои developer, ки notification-логикаро месозад — то ҳеҷ event "фаромӯш" ё дубора (duplicate) фиристода нашавад.
- Муайян кардани маркази қарор (routing) — event → канал(ҳо) → recipient(ҳо).
- Кафолати **tenant isolation**: ҳеҷ огоҳинома набояд аз як `Company` ба `Company`-и дигар "тир занад" (cross-tenant leak).

---

## 2. Scope (Доира)

**Дар доира (in scope, Phase 1):**
- Каналҳо: `in_app`, `email`, `sms`, `telegram`.
- `push` (Flutter/FCM) — сохтори дода ва template-ҳо ҳозир тайёр карда мешаванд, вале **фиристодан FUTURE** аст (ниг. [Assumption A-2](#20-open-questions)).
- Event-ҳои domain-ҳои MVP: CRM/Leads, Activities, Bookings, Discount approval, Contracts, Payments/Receipts, Units/Chessboard, Projects, Auth/Users, Import, Customer Portal, Reports, Security.

**Берун аз доира (out of scope):**
- Marketing/broadcast campaign engine (mass mailing) — FUTURE.
- WhatsApp, Viber, voice-call — FUTURE.
- AI-заминаи "smart timing/frequency" — FUTURE (Intelligence phase).
- Push delivery ба mobile — FUTURE (Flutter).

---

## 3. Actors / Recipients (Гирандагон)

Рол ва scope-ҳо аз [user-roles.md](./user-roles.md) гирифта мешаванд (**source of truth**). Дар ин ҷо танҳо барои routing истинод мешаванд:

| Recipient code | Тавзеҳ | Scope | Каналҳои имконпазир |
|---|---|---|---|
| `OWNER` | Соҳиби ширкат (Company owner) | company | in_app, email, telegram |
| `ADMIN` | Маъмури ширкат | company | in_app, email, telegram |
| `SALES_MANAGER` | Роҳбари фурӯш | company/branch | in_app, email, telegram |
| `SALES_AGENT` | Менеҷери фурӯш (агент) | own-record / branch | in_app, email, telegram, sms |
| `FINANCE` | Молиячӣ (бухгалтер) | company/branch | in_app, email, telegram |
| `CONSTRUCTION_MANAGER` | Роҳбари сохтмон | company/project | in_app, email, telegram |
| `CUSTOMER` | Харидори portal (Customer) | own-record | sms, email, telegram, push* |
| `SUPER_ADMIN` | Super-admin (BuildHub platform) | platform | email (танҳо system-level) |

> **Эзоҳ:** `CUSTOMER` фарқ дорад аз `Lead`/`Client`. Огоҳинома танҳо ба **Customer**-е меравад, ки portal access дорад (ниг. [GLOSSARY](../GLOSSARY.md)). Ба `Lead`/`Client`-и бе portal — танҳо тавассути `SALES_AGENT` (дастӣ) ё SMS-и transactional (масалан booking confirmation, агар телефон бошад).

> **Assumption A-1:** Номҳои дақиқи рол (role code) дар [user-roles.md](./user-roles.md) тасдиқ мешаванд; агар онҷо фарқ кунад — онҷо ҳақ аст.

---

## 4. Definitions (Таърифҳо)

| Истилоҳ | Маъно |
|---|---|
| **Event** | Ҳодисаи domain (domain event), ки метавонад як ё якчанд notification ба вуҷуд орад. Манбаъ: [event-architecture.md](../04-architecture/event-architecture.md). |
| **Notification** | Паёми ба як recipient пешбинишуда, ки метавонад тавассути якчанд канал равон шавад. |
| **Channel (канал)** | Роҳи расонидан: `in_app`, `email`, `sms`, `telegram`, `push`. |
| **Delivery** | Кӯшиши расонидан ба **як** канал (як event → чанд delivery). Ҳар кадом status-и худро дорад. |
| **Template** | Шаблони матн бо placeholder-ҳо ({{...}}), ба забон вобаста. |
| **Priority** | Дараҷаи муҳимӣ, ки routing ва quiet-hours-ро идора мекунад. |
| **Quiet-hours (соатҳои хомӯшӣ)** | Фосилаи вақт (шаб), ки огоҳиномаҳои ғайрифаврӣ нигоҳ дошта мешаванд. |
| **Transactional** | Огоҳиномаи ба амали корбар вобаста (OTP, receipt) — quiet-hours **риоя намекунад**. |
| **Digest** | Ҷамъбасти якчанд event дар як паём (масалан "5 lead-и нав") барои паст кардани noise. |

---

## 5. Channels (Каналҳо)

| Channel | Provider (Assumption) | Истифода | Rate/cost | Забон | Quiet-hours риоя? |
|---|---|---|---|---|---|
| `in_app` | Django Channels + Redis, WebSocket ([websocket-events](../06-api/websocket-events.md)) | Ҳама event | арзон, realtime | по locale корбар | Не (танҳо badge/list, овоз/popup — вобаста ба priority) |
| `email` | SMTP / SES (Assumption A-3) | Расмӣ, ҳуҷҷат, digest | миёна | по locale | Ҳа (ба ғайри transactional) |
| `sms` | Local TJ gateway (Assumption A-4) | OTP, payment reminder, booking | **гарон** — танҳо high-value | TJ/RU кӯтоҳ | Ҳа (ба ғайри OTP) |
| `telegram` | Telegram Bot API | Аксарияти корбарони TJ, арзон, зуд | арзон | по locale | Ҳа (ба ғайри critical) |
| `push` | FCM (Flutter) — **FUTURE** | Mobile | арзон | по locale | Ҳа |

**Қарор (Decision):** Каналҳо **сатҳбандӣ (tiered)** мешаванд — `in_app` ҳамеша, email/telegram барои аксар, SMS танҳо барои event-ҳои қиматбаҳо (OTP, payment).

- **Rationale:** SMS дар Тоҷикистон гарон аст ва cost-ро идора кардан лозим; Telegram паҳншуда ва арзон аст.
- **Trade-off:** Корбари бе Telegram/email метавонад паёми муҳимро дер бинад → барои همин `in_app` + fallback ба SMS барои critical.
- **Risk:** Вобастагӣ ба Telegram/SMS-и third-party (uptime, deliverability). → retry + fallback (ниг. §16).
- **Alternative (рад шуд):** Танҳо email — рад шуд, зеро open-rate дар бозори маҳаллӣ паст ва realtime нест.

---

## 6. Priority levels (Дараҷаи муҳимӣ)

| Priority | Маъно | Quiet-hours | Fallback | Мисол |
|---|---|---|---|---|
| `critical` | Амният/пул — таъхир хатарнок | **Bypass** (ҳатто шаб) | SMS агар канали дигар нашавад | `auth.new_device_login`, `payment.reversed`, `security.suspicious_activity` |
| `high` | Амали фаврӣ лозим (SLA/deadline) | Bypass барои transactional; вагарна то 08:00 нигоҳ | Telegram→SMS | `booking.expiring_soon`, `discount.requested`, `payment.overdue` |
| `normal` | Иттилоотии муҳим | **Риоя мекунад** (то 08:00) | — | `lead.assigned`, `contract.signed`, `payment.received` |
| `low` | Иттилоотии заминавӣ, метавонад digest шавад | Риоя + метавонад ба digest равад | — | `unit.price_changed`, `report.export_ready` |

---

## 7. Quiet-hours (Соатҳои хомӯшӣ)

**Қарор (Decision):** Quiet-hours пешфарз **22:00–08:00** ба вақти `Asia/Dushanbe`.

- Ҳисоб дар timezone-и **recipient** (агар корбар timezone-и худро гузошта бошад; вагарна company timezone; вагарна `Asia/Dushanbe`). Ниг. [localization.md](./localization.md).
- `critical` → ҳамеша bypass.
- `high`-и transactional (OTP, booking confirmation ба худи Customer) → bypass.
- `normal`/`low` → нигоҳ дошта мешавад ва соати 08:00 (ё охири quiet-hours) чун digest ё алоҳида фиристода мешавад.
- `in_app` ҳамеша сабт мешавад (танҳо садо/popup хомӯш).

**Rationale:** Эҳтироми вақти корбар + паст кардани SMS-и шабона (шикоят/cost).
**Trade-off:** Паёми `high`-и ғайри-transactional метавонад то 08:00 дер шавад.
**Risk:** Timezone-и нодуруст → паём дар вақти нодуруст. → §11 Validation, timezone default.
**Alternative:** Per-user "Do Not Disturb" custom window — **Open Question OQ-3** (FUTURE).

---

## 8. Notification Matrix (Матрицаи асосӣ)

Формати ҳар сатр: **Event → Recipients (scope) → Channels → Priority → Quiet-hours → Template key**.
Забон ҳамеша аз **locale-и recipient** гирифта мешавад (`tg` default, `ru`) — ниг. [localization.md](./localization.md) — барои همин дар ҷадвал забон сутуни алоҳида надорад, балки template ду вариант дорад (`.tg`, `.ru`).

Легенда каналҳо: **I**=in_app · **E**=email · **S**=sms · **T**=telegram · **P**=push(future)

### 8.1 CRM / Leads / Activities

| Event code | Trigger | Recipients (scope) | Каналҳо | Priority | Quiet | Template key |
|---|---|---|---|---|---|---|
| `lead.created` | Lead-и нав ворид шуд (портал/сайт/import) | `SALES_MANAGER` (branch) | I, T | normal | риоя | `notif.lead.created` |
| `lead.assigned` | Lead ба агент таъин шуд | `SALES_AGENT` (own) | I, T, E | normal | риоя | `notif.lead.assigned` |
| `lead.stage_changed` | Марҳилаи воронка иваз шуд | `SALES_AGENT` (own), `SALES_MANAGER` | I | low | риоя | `notif.lead.stage_changed` |
| `lead.unattended` | Lead дар SLA (масалан 2 соат) тамос нагирифт | `SALES_AGENT` (own), сипас `SALES_MANAGER` (escalation) | I, T | high | риоя* | `notif.lead.unattended` |
| `activity.scheduled` | Занг/вохӯрӣ ба нақша гирифта шуд | `SALES_AGENT` (own) | I | low | риоя | `notif.activity.scheduled` |
| `activity.reminder` | 30 дақиқа пеш аз activity | `SALES_AGENT` (own) | I, T | high | bypass (reminder) | `notif.activity.reminder` |
| `activity.overdue` | Activity гузашт, иҷро нашуд | `SALES_AGENT` (own), `SALES_MANAGER` | I | normal | риоя | `notif.activity.overdue` |

> `lead.unattended` дар quiet-hours нигоҳ дошта, вале SLA-timer идома дорад; escalation-и такрорӣ subject ба frequency-cap (§13).

### 8.2 Bookings (Бронирование)

| Event code | Trigger | Recipients (scope) | Каналҳо | Priority | Quiet | Template key |
|---|---|---|---|---|---|---|
| `booking.created` | Booking нав сохта шуд | `SALES_AGENT` (own), `SALES_MANAGER` | I, T | normal | риоя | `notif.booking.created` |
| `booking.confirmed` | Booking тасдиқ шуд | `SALES_AGENT` (own), `CUSTOMER` (агар portal) | I, T, E; Customer: S, T | high | bypass (customer transactional) | `notif.booking.confirmed` |
| `booking.expiring_soon` | Booking то X соат хатм мешавад | `SALES_AGENT` (own), `SALES_MANAGER` | I, T, S | high | риоя* | `notif.booking.expiring_soon` |
| `booking.expired` | Booking хатм шуд, unit озод шуд | `SALES_AGENT` (own), `SALES_MANAGER` | I, T | normal | риоя | `notif.booking.expired` |
| `booking.cancelled` | Booking бекор шуд | `SALES_AGENT` (own), `SALES_MANAGER`, `CUSTOMER`? | I, T | normal | риоя | `notif.booking.cancelled` |
| `booking.converted` | Booking → Contract шуд | `SALES_MANAGER`, `FINANCE` | I | normal | риоя | `notif.booking.converted` |

### 8.3 Discount approval (Тасдиқи тахфиф)

| Event code | Trigger | Recipients (scope) | Каналҳо | Priority | Quiet | Template key |
|---|---|---|---|---|---|---|
| `discount.requested` | Агент тахфифи болотар аз ҳадди худ пурсид | `SALES_MANAGER`/`OWNER` (approver) | I, T, E | high | риоя* | `notif.discount.requested` |
| `discount.approved` | Тахфиф тасдиқ шуд | `SALES_AGENT` (requester, own) | I, T | high | риоя | `notif.discount.approved` |
| `discount.rejected` | Тахфиф рад шуд | `SALES_AGENT` (requester, own) | I, T | high | риоя | `notif.discount.rejected` |
| `discount.escalated` | Approver дар SLA ҷавоб надод → болотар | болотарин approver (`OWNER`) | I, T, E | high | риоя* | `notif.discount.escalated` |

### 8.4 Contracts (Шартнома)

| Event code | Trigger | Recipients (scope) | Каналҳо | Priority | Quiet | Template key |
|---|---|---|---|---|---|---|
| `contract.created` | Шартнома сохта шуд (draft) | `SALES_MANAGER`, `FINANCE` | I | normal | риоя | `notif.contract.created` |
| `contract.signed` | Шартнома имзо шуд | `SALES_AGENT`, `FINANCE`, `CUSTOMER` | I, E; Customer: T, E | normal | риоя | `notif.contract.signed` |
| `contract.amended` | Иловагӣ/тағйир (annex) | `FINANCE`, `SALES_MANAGER`, `CUSTOMER` | I, E | normal | риоя | `notif.contract.amended` |
| `contract.cancelled` | Шартнома бекор шуд | `OWNER`, `FINANCE`, `SALES_MANAGER` | I, T, E | high | риоя* | `notif.contract.cancelled` |

### 8.5 Payments / Receipts (Пардохт / квитансия)

| Event code | Trigger | Recipients (scope) | Каналҳо | Priority | Quiet | Template key |
|---|---|---|---|---|---|---|
| `payment.received` | Пардохт сабт шуд | `FINANCE`, `SALES_AGENT` (own deal), `CUSTOMER` | I; Customer: S, T | normal | риоя | `notif.payment.received` |
| `payment.receipt_issued` | Квитансия (receipt) сохта шуд | `CUSTOMER`, `FINANCE` | Customer: E, T | normal | риоя | `notif.payment.receipt_issued` |
| `payment.due_soon` | Қисти нақша то X рӯз мерасад | `CUSTOMER`, `FINANCE` | Customer: S, T, E | high | bypass (customer transactional) | `notif.payment.due_soon` |
| `payment.overdue` | Қист гузашт, пардохт нашуд | `CUSTOMER`, `FINANCE`, `SALES_MANAGER` | Customer: S, T; internal: I, T | high | риоя* | `notif.payment.overdue` |
| `payment.reversed` | Сторно (reversal) сабт шуд | `FINANCE`, `OWNER`, `CUSTOMER`? | I, E, T | critical | bypass | `notif.payment.reversed` |

> **Money invariant:** payment record immutable; ислоҳ танҳо тавассути reversal (сторно) — [invariants.md](../05-data/invariants.md), [business-rules.md](./business-rules.md). Notification-и `payment.reversed` **critical** аст, зеро таъсири молиявӣ дорад.

### 8.6 Units / Chessboard / Projects

| Event code | Trigger | Recipients (scope) | Каналҳо | Priority | Quiet | Template key |
|---|---|---|---|---|---|---|
| `unit.status_changed` | Ҳолати Unit дар chessboard иваз шуд (озод→бронь→фурӯхта) | `SALES_MANAGER` (project) | I | low | риоя | `notif.unit.status_changed` |
| `unit.price_changed` | Нархи Unit тағйир ёфт | `SALES_MANAGER`, `SALES_AGENT` | I | low | риоя (digest) | `notif.unit.price_changed` |
| `project.milestone_completed` | Марҳилаи сохтмон (веха) анҷом ёфт | `CONSTRUCTION_MANAGER`, `OWNER` | I, T | normal | риоя | `notif.project.milestone` |
| `project.stage_updated` | Пешрафти сохтмон нав шуд | `CONSTRUCTION_MANAGER` | I | low | риоя | `notif.project.stage_updated` |

### 8.7 Auth / Users / Security

| Event code | Trigger | Recipients (scope) | Каналҳо | Priority | Quiet | Template key |
|---|---|---|---|---|---|---|
| `otp.code` | Customer login OTP пурсид | `CUSTOMER` (own phone) | **S** (асосӣ), T (агар пайваст) | critical | bypass | `notif.otp.code` |
| `auth.new_device_login` | Вуруд аз дастгоҳ/IP-и нав | корбари худ (own) | E, T, (S агар staff муҳим) | critical | bypass | `notif.auth.new_device` |
| `auth.password_changed` | Парол иваз шуд | корбари худ | E, T | critical | bypass | `notif.auth.password_changed` |
| `auth.2fa_enabled` | 2FA фаъол/хомӯш шуд | корбари худ | E, T | high | bypass | `notif.auth.2fa_changed` |
| `user.invited` | Даъват ба ширкат | корбари даъватшуда (email) | E | high | риоя | `notif.user.invited` |
| `user.role_changed` | Роли корбар иваз шуд | корбари худ, `ADMIN` | I, E | normal | риоя | `notif.user.role_changed` |
| `security.suspicious_activity` | Cross-tenant/аномалия ошкор шуд | `OWNER`, `ADMIN`, (Super-admin ба platform) | E, T | critical | bypass | `notif.security.suspicious` |

### 8.8 Import / Reports / Portal

| Event code | Trigger | Recipients (scope) | Каналҳо | Priority | Quiet | Template key |
|---|---|---|---|---|---|---|
| `import.completed` | Excel import анҷом ёфт | корбари оғозкунанда (own) | I, E | normal | риоя | `notif.import.completed` |
| `import.failed` | Import хато дод | корбари оғозкунанда | I, E | high | риоя | `notif.import.failed` |
| `report.export_ready` | Export/report тайёр шуд (link) | корбари оғозкунанда | I, E | low | риоя | `notif.report.ready` |
| `customer.welcome` | Ба Customer portal access дода шуд | `CUSTOMER` | S, E, T | high | bypass (onboarding) | `notif.customer.welcome` |
| `customer.document_available` | Ҳуҷҷати нав дар portal | `CUSTOMER` | T, E | normal | риоя | `notif.customer.document` |

> `*` дар сутуни Quiet = "риоя мекунад, вале escalation timer идома дорад; агар quiet-hours гузарад, фавран мефиристад."

---

## 9. Template keys & versioning (Шаблонҳо)

**Naming convention:** `notif.<domain>.<event>` → дар DB ҳар key **ду забон** (`tg`, `ru`) ва **чанд channel-variant** дорад:
```
notif.booking.confirmed
  ├── tg / in_app   : "Бронь тасдиқ шуд: {{unit_code}} дар {{project_name}}"
  ├── tg / sms      : "BuildHub: бронь {{unit_code}} тасдиқ шуд. Мӯҳлат то {{expires_at}}"
  ├── tg / email    : subject + HTML body
  ├── ru / in_app   : "Бронь подтверждена: {{unit_code}} в {{project_name}}"
  └── ru / sms      : ...
```

**Placeholder-ҳо (namespaced, safe):** `{{unit_code}}`, `{{project_name}}`, `{{amount}}`, `{{currency}}`, `{{due_date}}`, `{{customer_name}}`, `{{agent_name}}`, `{{link}}`, `{{expires_at}}`, `{{otp_code}}`.

**Қоидаҳо:**
- SMS template ≤ **1 segment** ҳадафманд (≈70 char UTF-16 барои матни кириллӣ; ниг. [localization.md](./localization.md) §number/format). Ном/сумма кӯтоҳ.
- Money placeholder ҳамеша currency-aware, Decimal, формати locale (ниг. [localization.md](./localization.md)) — **НЕ** float.
- Sana/vaqt дар template — timezone-и recipient, формати locale.
- Template **versioned**: `template_version`. Тағйир = version нав, delivery-и кӯҳна пайванди version-и худро нигоҳ медорад (audit).
- **Fallback забон:** агар `ru` набошад → `tg`; агар ягонтоаш набошад → `tg` default + Open Question лог.

---

## 10. Data model (Модели дода — кӯтоҳ)

> Схемаи пурраи ORM дар [entity-catalog.md](../05-data/entity-catalog.md). Дар ин ҷо танҳо сохтори notification.

**`NotificationTemplate`**
| Майдон | Навъ | Эзоҳ |
|---|---|---|
| `id` | uuid | PK |
| `key` | str | масалан `notif.booking.confirmed` |
| `channel` | enum | in_app/email/sms/telegram/push |
| `locale` | enum | tg/ru |
| `subject` | str? | email/in_app |
| `body` | text | бо placeholder |
| `version` | int | |
| `is_active` | bool | |

**`Notification`** (як event → як recipient)
| Майдон | Навъ | Эзоҳ |
|---|---|---|
| `id` | uuid | PK |
| `company_id` | FK→Company | **tenant scope, NOT NULL** |
| `event_code` | str | масалан `payment.due_soon` |
| `recipient_user_id` | FK→User? | staff |
| `recipient_customer_id` | FK→Customer? | portal |
| `priority` | enum | critical/high/normal/low |
| `payload` | jsonb | placeholder values (сериал, immutable) |
| `dedup_key` | str | барои idempotency (§13) |
| `created_at` | tz-aware | UTC store |

**`NotificationDelivery`** (як notification → як канал)
| Майдон | Навъ | Эзоҳ |
|---|---|---|
| `id` | uuid | PK |
| `notification_id` | FK | |
| `company_id` | FK→Company | scope |
| `channel` | enum | |
| `template_key` + `template_version` | | audit |
| `status` | enum | `pending/sent/delivered/failed/suppressed/read` |
| `provider_msg_id` | str? | external id |
| `attempts` | int | retry count |
| `scheduled_for` | tz | quiet-hours defer |
| `sent_at` / `failed_at` | tz? | |
| `error_code` | str? | |

**`NotificationPreference`** (per user/customer × channel × category)
| Майдон | Навъ | Эзоҳ |
|---|---|---|
| `subject_id` | FK | user/customer |
| `company_id` | FK→Company | scope |
| `category` | enum | crm/booking/payment/security/... |
| `channel` | enum | |
| `enabled` | bool | |

> **Override rule:** корбар метавонад `normal`/`low`-ро хомӯш кунад, вале **`critical`/security/OTP-ро НЕ** (форс-фиристода). Ниг. §14 Validation.

---

## 11. Routing pipeline (Ҷараёни фиристодан — кӯтоҳ)

```
domain event (Celery/signal)
  → resolve recipients (role + scope, filter by company_id)   ← tenant guard
  → for each recipient: resolve locale, timezone, preferences
  → build Notification (dedup_key)  ← idempotency check
  → for each eligible channel:
       apply quiet-hours + priority → schedule_for (now | defer)
       render template (locale, version)
       enqueue NotificationDelivery (Celery task per channel)
  → provider send → update status → emit in_app WS event
```

- **Recipient resolution** ҳатман бо `company_id` filter — база манагери tenant-scoped (ниг. [threat-model.md](../08-security/threat-model.md)).
- Fan-out тавассути Celery; ҳар канал task-и алоҳида (isolation, retry).

---

## 12. Permissions (Ҳуқуқҳо)

| Амал | Permission code | Эзоҳ |
|---|---|---|
| Дидани in_app notification-и худ | — (implicit, own) | танҳо recipient |
| Идораи template-ҳо | `notification.template.manage` | `ADMIN`/`OWNER` company-level |
| Дидани delivery log (audit) | `notification.delivery.view` | `ADMIN` |
| Тағйири preference-и худ | — (own) | ҳар корбар |
| Тағйири preference-и корбари дигар | `notification.preference.manage` | `ADMIN` |
| Manual resend | `notification.delivery.resend` | `ADMIN`, лог мешавад |

Ниг. [permissions-matrix.md](./permissions-matrix.md) — **source of truth** барои string code-ҳо (`domain.action`).

---

## 13. Deduplication, frequency cap & digest

- **Dedup:** `dedup_key = hash(event_code, entity_id, recipient, window)`. Дар window (масалан 5 дақиқа) такрор → suppress. Кафолати idempotency, зеро event метавонад дубора эмит шавад (at-least-once).
- **Frequency cap:** барои `low`/`normal` як recipient дар як канал ≤ N дар соат (Assumption: N=configurable). Изофа → digest.
- **Digest:** `low` (unit.price_changed, lead.stage_changed) → ҷамъ дар digest-и рӯзона/08:00. Celery Beat.
- **Coalescing:** якчанд `lead.created` дар 10 дақиқа → "Шумо 5 lead-и нав доред".

---

## 14. Validation (Санҷишҳо)

- `company_id` дар Notification/Delivery **NOT NULL**; recipient бояд узви ҳамон `Company` бошад (cross-tenant → reject + `security.suspicious_activity`).
- Recipient бояд ҳадди ақал як канали фаъол дошта бошад; вагарна `in_app` ҳатмӣ (fallback).
- OTP/security/critical — preference override **инкор** мешавад (ҳамеша фиристода).
- SMS/telegram — телефон/chat_id validated (E.164 барои TJ `+992...`); набудан → skip канал + лог, вале event fail намекунад.
- Template render: агар placeholder намерасад → render fail, delivery `failed`, alert ба dev (НЕ паёми нимкора ба корбар).
- Money/date placeholder бояд аз тарафи renderer формат шаванд (locale), НЕ raw.

---

## 15. Edge cases (Ҳолатҳои канорӣ)

- Recipient дар байни render ва send ролашро гум кард → санҷиши дубораи authorization пеш аз send (масалан link ба unit-е ки дигар дастрас нест).
- Customer portal access бекор шуд → notification-ҳои pending suppress.
- Telegram bot аз тарафи корбар block шуд → `failed`, fallback ба email/SMS вобаста ба priority.
- Забони recipient номаълум → `tg` default + Open Question лог.
- Quiet-hours + timezone-и номаълум → company timezone → `Asia/Dushanbe`.
- Event дубора эмит шуд (Celery retry) → dedup_key suppress.
- Массовый import 10k lead → coalescing/digest, вагарна spam.
- Booking expired ва confirmed қариб ҳамзамон (race) → status-и охирин ҳақ, notification-и мувофиқ (ниг. [status-transitions.md](../05-data/status-transitions.md)).

---

## 16. Failure scenarios & retry (Хатогиҳо)

| Ҳолат | Рафтор |
|---|---|
| Provider timeout (SMS/Telegram/SMTP) | Celery retry: exponential backoff (масалан 1m, 5m, 30m), max 5. Сипас `failed`. |
| Provider hard-reject (invalid number) | Бе retry, `failed`, лог, fallback канал агар priority ≥ high. |
| Redis/Channels down | in_app WS қатъ → notification дар DB боқӣ; корбар ҳангоми reconnect мебинад (pull). |
| Template хатои render | delivery `failed`, alert ба dev channel, event fail намешавад. |
| Fallback ханҷир (critical бе канал) | охирин fallback = SMS; агар боз fail → alert ба `ADMIN`. |
| Duplicate suppression нодуруст | dedup window камтар/monitoring; miss бартар аз double-send барои critical (double бехатар). |

**Delivery guarantee:** **at-least-once** барои transactional; барои همин dedup дар клиент (in_app) ва template idempotent.

---

## 17. Security (Амният)

- **Tenant isolation:** ҳеҷ recipient берун аз `company_id`; cross-tenant fan-out = **CRITICAL** ([threat-model.md](../08-security/threat-model.md)).
- **PII дар канал:** SMS/Telegram матни маҳдуд — суммаи пурра/ҳуҷҷат танҳо тавассути **signed link** (authorization пеш аз signing — ниг. Files decision).
- **OTP:** ҳеҷ гоҳ дар email-и long-lived нигоҳ, кӯтоҳмуддат (TTL), rate-limited, дар audit **masked**.
- **Link security:** ҳама `{{link}}` = signed, TTL-дор, scope ба recipient.
- **Log:** payload метавонад PII дорад → дар audit `old/new` masked (телефон, OTP).
- **Enumeration:** "corбар вуҷуд надорад" набояд аз рафтори notification фаҳмида шавад.

---

## 18. Audit (Аудит)

Ҳар delivery ва ҳар тағйири template/preference ба **append-only** `audit_log` меравад (actor, company, action, entity, old/new, reason, request_id, ip, ts) — [invariants.md](../05-data/invariants.md), схемаи audit дар context.
- `notification.template.updated`, `notification.preference.updated`, `notification.delivery.resend` — ҳатман audit.
- OTP/password payload дар audit **masked**.

---

## 19. Performance (Самаранокӣ)

- Fan-out async (Celery), НЕ дар request thread.
- Batch/bulk-insert барои mass event (import).
- Index: `NotificationDelivery(company_id, status, scheduled_for)`, `Notification(company_id, recipient, dedup_key)`.
- Quiet-hours defer → Celery Beat sweep дар 08:00 (partitioned by company timezone).
- SMS cost-guard: daily cap per company (Assumption A-4), болотар → alert ба `ADMIN`.

---

## 20. Open Questions & Assumptions

- **A-1:** Role code-ҳои дақиқ дар [user-roles.md](./user-roles.md) тасдиқ мешаванд.
- **A-2:** Push (FCM) сохтор тайёр, фиристодан FUTURE (Flutter).
- **A-3:** Email provider (SES/SMTP) → [ASSUMPTIONS.md](../ASSUMPTIONS.md).
- **A-4:** SMS gateway-и маҳаллии TJ ва cost-cap → tender/ADR лозим.
- **OQ-1:** Оё Customer ҳангоми `booking.cancelled` огоҳ шавад? (ҳуқуқӣ/UX қарор) → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **OQ-2:** Per-category granular preference то кадом ҳад ба корбар кушода бошад?
- **OQ-3:** Custom "Do Not Disturb" window per user — FUTURE.
- **OQ-4:** Telegram — Bot ба ҳар company ё як bot платформа? (multi-tenant bot routing).
- **OQ-5:** SLA-и дақиқи `lead.unattended`, `booking.expiring_soon` (соатҳо) → [business-rules.md](./business-rules.md).

---

## 21. Acceptance criteria (Меъёри қабул)

- [ ] Ҳар event дар §8 template-и `tg` ва `ru` барои ҳар канали худ дорад.
- [ ] Ҳеҷ notification берун аз `company_id`-и recipient намеравад (тести cross-tenant).
- [ ] `critical`/OTP/security quiet-hours ва preference-ро bypass мекунанд.
- [ ] `normal`/`low` дар quiet-hours defer ва баъд 08:00 мераванд.
- [ ] Dedup: як event-и дубора → як delivery.
- [ ] Provider fail → retry + fallback + audit.
- [ ] Money/date дар template locale-aware, currency-aware.
- [ ] Ҳар delivery/template change дар `audit_log`.

---
*Марбут:* [event-architecture](../04-architecture/event-architecture.md) · [websocket-events](../06-api/websocket-events.md) · [reports-catalog](./reports-catalog.md) · [localization](./localization.md) · [business-rules](./business-rules.md) · [DECISIONS](../DECISIONS.md)
