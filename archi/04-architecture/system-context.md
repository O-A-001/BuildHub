# Architecture: System Context — BuildHub (C4 Level 1)

> Layer: **04-architecture**. Ин ҳуҷҷат сатҳи болотарини нақшаи C4 — **System Context (L1)** — барои BuildHub мебошад: система ҳамчун як «қуттии сиёҳ», актёрҳое (actors) ки бо он кор мекунанд, ва системаҳои берунае (external systems) ки бо он ҳамкорӣ мекунанд.
>
> Diagram (Mermaid C4) → [diagrams/system-context.mmd](../diagrams/system-context.mmd)
>
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Index → [../ARCHITECTURE_INDEX.md](../ARCHITECTURE_INDEX.md)
>
> Сатҳи поёнтар (L2 Container) → `container-diagram.md` (Open Question — ҳанӯз навишта нашуда) · Multi-tenancy → `multi-tenancy.md` · Modular monolith → `modular-monolith.md`

---

## 1. Purpose (Мақсад)

Ин ҳуҷҷат ба саволи асосӣ ҷавоб медиҳад: **«BuildHub бо кӣ ва бо чӣ гап мезанад?»** Он:

- BuildHub-ро ҳамчун **як система** (single deployable modular monolith) дар маркази нақша ҷойгир мекунад;
- ҳамаи **актёрҳои инсонӣ** (staff, customer, super-admin, public visitor) ва муносибати онҳоро бо система муайян мекунад;
- ҳамаи **системаҳои беруна** (SMS, email, Telegram, S3/MinIO, Cloudflare, future banks)-ро ва самти ҳамкорӣ (inbound/outbound), протокол ва trust boundary-и онҳоро сабт мекунад;
- **сарҳадҳои эътимод (trust boundaries)**-ро муайян мекунад, то L2 (container) ва threat model ба онҳо такя кунанд.

Ин ҷо **дохили система** (Django app-ҳо, DB, Redis, Celery) тавсиф намешавад — он вазифаи L2 Container diagram аст. Ин ҷо танҳо сарҳади беруна.

---

## 2. Scope (Доира)

**Дар доира:**
- Актёрҳои система ва тарзи authentication-и ҳар кадом (истинод ба [../08-security/authentication.md] — Open Question, ҳанӯз нест; ҳоло → DECISIONS).
- Системаҳои беруни integration ва самти маълумот.
- Trust boundaries ва интиқоли маълумот дар сарҳад (data in transit).
- Марҳилаи 1 (Core). Системаҳое ки **future** мебошанд бо теги `FUTURE` қайд шудаанд.

**Берун аз доира:**
- Дохили container/component (Django apps, ORM, TenantScopedManager) → [modular-monolith.md](modular-monolith.md), `container-diagram.md`.
- Deployment topology (Kubernetes/VM, network) → [../10-infrastructure/](../10-infrastructure/).
- Тафсилоти threat/STRIDE → [../08-security/threat-model.md](../08-security/threat-model.md).
- Domain data model → [../03-domains/](../03-domains/), [../05-data/](../05-data/).

---

## 3. Actors (Иштирокчиён)

Актёрҳо ба ду синф ҷудо мешаванд: **дохили tenant** (staff, customer — ба як Company тааллуқ доранд) ва **берун аз tenant** (super-admin, public visitor).

| Actor | Кӣ | Trust zone | Frontend app | Auth | Муносибат |
|---|---|---|---|---|---|
| **Staff (корманд)** | Owner, Company Admin, Sales, Finance, Branch Manager, Construction ва ғ. | Internal (tenant-scoped) | `web-dashboard` | email/username + password (+ optional TOTP) → JWT access+refresh+rotation | Идора мекунад property, CRM, sales, finance, reports. Scope: company/branch/project/own (RBAC). |
| **Customer (харидор)** | Харидоре ки portal access дорад (≠ Lead, ≠ Client) | Internal (tenant-scoped, own scope) | `customer-portal` | phone + OTP → JWT | Мебинад unit/booking/contract/payment schedule/receipt-и **худ** ва ҳуҷҷатҳои марбут. Read-mostly. |
| **Platform Operator / Super-Admin** | Кормандони худи BuildHub | **Берун аз tenant** (cross-tenant, elevated) | `super-admin` | email + password + **TOTP ҳатмӣ** (Assumption) → platform JWT | Tenant lifecycle (`trial→active→suspended→closed`), plan, support, impersonation (audited). НЕ дар TenantScopedManager scope. |
| **Public visitor (меҳмон)** | Ношиносӣ (аноним) | Untrusted (public) | `public-website` | нест | Мебинад public catalog-и unit-ҳои `available`. Танҳо read-и маълумоти публикӣ. Read-only, no PII. |
| **System / Scheduler** | Celery Beat, background workers | Internal (system principal) | — | service context, tenant аз job payload | Trial expiry, booking hold expiry, notification dispatch, digest. Actor дар audit_log ҳамчун `system`. |

Тафсилоти нақшҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permission matrix → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

> **Терминология (қатъӣ):** Lead ≠ Client ≠ Customer. Танҳо **Customer** actor-и система аст (portal login дорад). Lead ва Client **субъекти маълумот**-анд, на актёр. Ниг. [../GLOSSARY.md](../GLOSSARY.md).

---

## 4. Definitions (Таърифҳо)

- **System Context (C4 L1)** — сатҳи болотарини C4: система + актёрҳо + системаҳои беруна, бидуни дохили техникӣ.
- **Trust boundary** — хатте ки эътимод дар он тағйир меёбад (масалан, аз public internet ба tenant-scoped API). Ҳар гузариш authentication + authorization талаб мекунад.
- **External system** — системае ки BuildHub моликияти онро надорад ва тавассути шабака (HTTPS/API) бо он кор мекунад.
- **Inbound / Outbound** — самти оғози пайвастшавӣ: inbound = актёр/система ба BuildHub муроҷиат мекунад; outbound = BuildHub ба система муроҷиат мекунад.
- **Company = Tenant = ширкат** — воҳиди isolation. Ҳар staff/customer ба як Company тааллуқ дорад.

---

## 5. Business rules (Қоидаҳо дар сарҳад)

- **BR-1 (Tenant isolation дар сарҳад).** Ҳар inbound request-и staff/customer ба context-и **як** Company mapped мешавад (tenant middleware). Cross-tenant дастрасӣ = **CRITICAL**, манъи қатъӣ. Ниг. [multi-tenancy.md](multi-tenancy.md).
- **BR-2 (Super-admin истисно).** Танҳо super-admin (берун аз tenant) метавонад ба зиёда аз як Company дастрасӣ дошта бошад; ҳар чунин амал audit мешавад (actor=super-admin, impersonation flag).
- **BR-3 (Public read-only).** `public-website` танҳо унитҳои статуси `available`-ро мебинад; ҳеҷ PII (Lead/Client/Customer) fresh намешавад. Ниг. [../03-domains/properties.md](../03-domains/properties.md).
- **BR-4 (Authorization пеш аз signing).** Дастрасӣ ба файл (S3/MinIO) танҳо баъд аз authorization check signed URL мегирад — signing худи authorization нест. Ниг. §14.
- **BR-5 (External call = untrusted response).** Ҷавоби ҳар external system (SMS/email/Telegram) метавонад ноком/дер шавад; система бояд degrade кунад, на fail (§13).

---

## 6. Data model (Модели маълумот дар ин сатҳ)

Ин сатҳ **entity** тавсиф намекунад (он вазифаи [../05-data/entity-catalog.md](../05-data/entity-catalog.md) аст). Дар сатҳи context танҳо **навъи маълумоте ки аз сарҳад мегузарад** муҳим аст:

| Дар сарҳад | Самт | Синф (data class) | Ҳимоя |
|---|---|---|---|
| Staff/customer credentials, OTP, JWT | inbound | secret / auth | TLS, hashed at rest, кӯтоҳмуддат |
| Property/CRM/sales payload | in/out | tenant business data | company_id-scoped, TLS |
| Money (payment, schedule) | in/out | financial (Decimal, TJS/USD) | immutable ledger, audit |
| Public catalog | outbound | public, non-PII | cache-able |
| File (contract PDF, receipt, photo, Excel) | in/out | document (metadata дар PG, blob дар S3) | private bucket + signed URL |
| SMS/email/Telegram payload | outbound | PII (phone, name) → 3rd party | minimize, TLS, DPA (Open Q) |

---

## 7. Workflow (Ҷараёни асосии сарҳадӣ)

Мисоли типии **inbound → BuildHub → outbound** (booking + OTP):

```
Customer (phone) ──HTTPS──> Cloudflare ──> BuildHub (customer-portal API)
   1. login: BuildHub ──> SMS Gateway (OTP)          [outbound]
   2. Customer OTP ворид ──> BuildHub verify ──> JWT
   3. booking request ──> BuildHub (tenant-scoped, company_id)
   4. BuildHub ──> S3/MinIO (contract draft PDF, signed URL)   [outbound]
   5. BuildHub ──> Email/Telegram (booking confirmation)       [outbound]
   6. audit_log append (actor=customer, action=booking.create)
```

Ҳар қадами outbound идемпотент/degradable аст (§13). Тафсилоти workflow → [../07-workflows/](../07-workflows/).

---

## 8. Permissions (Дастрасӣ дар сарҳад)

- Ҳар inbound request → authentication (JWT/OTP) → tenant resolution → RBAC check (`domain.action` + scope). Ниг. [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
- Public endpoint-ҳо (`public-website`) permission талаб намекунанд, вале explicit allow-list доранд (на default-open).
- Super-admin permission-ҳо ҷудогона (platform-level), берун аз RBAC-и tenant.
- External system-ҳо credential-и худро доранд (API key/secret дар vault, на дар код). Ниг. [../10-infrastructure/](../10-infrastructure/).

---

## 9. API (Сатҳи сарҳад)

- **Inbound:** REST `/api/v1/` (drf-spectacular OpenAPI), unified error envelope, pagination, `Idempotency-Key` барои unsafe repeatable ops. Endpoint catalog → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md).
- **Realtime inbound:** WebSocket (Django Channels + Redis) барои notification/chessboard live. Events → [../06-api/websocket-events.md](../06-api/websocket-events.md).
- **Outbound:** HTTPS API ба ҳар external system (SMS/email/Telegram/S3). Ҳар integration adapter дар domain [../03-domains/notifications.md](../03-domains/notifications.md) / [../03-domains/documents.md](../03-domains/documents.md).

---

## 10. Events (Ҳодисаҳо дар сарҳад)

- Домейн event-ҳо (масалан `booking.created`, `payment.recorded`) дохилӣ мебошанд, вале **сабаби** call-и external system (notification dispatch) шуда метавонанд. Ниг. [event-architecture.md](event-architecture.md) (Open Question агар нест).
- Outbound integration event-ҳо (SMS sent, email bounced, webhook аз gateway) → notification domain. Ниг. [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

---

## 11. Validation (Тасдиқ дар сарҳад)

- Ҳар inbound payload дар edge validation мешавад (DRF serializer) пеш аз ба domain расидан.
- Ҳар outbound-ро пеш аз фиристодан валидатсия: телефон E.164, email RFC, файл size/mime allow-list.
- Response-и external system хондашуда бо schema санҷида мешавад (масалан webhook signature-и bank future).

---

## 12. Edge cases (Ҳолатҳои канорӣ)

- **Super-admin бо як Company** — вақте оператор як tenant-ро дида истодааст; scope то ба он маҳдуд, вале то ҳол cross-tenant capable → audit ҳатмӣ.
- **Customer бе portal** — Client вуҷуд дорад, вале Customer login нест: actor нест, танҳо subject.
- **Public unit ки `sold` шуд** — фавран аз catalog нопадид; stale cache бояд TTL-и кӯтоҳ дошта бошад.
- **External system-и нав (future bank)** — trust boundary-и нав; бояд аз нав threat-modeled шавад.
- **Telegram/SMS-и як корбар ҳарду фаъол** — dedup дар notification domain, на дар context.

---

## 13. Failure scenarios (Сенарияҳои нокомӣ)

| Нокомӣ | Таъсир | Рафтори матлуб |
|---|---|---|
| SMS Gateway down | Customer OTP login кор намекунад | Retry + fallback provider (Open Q); staff-ро огоҳ кун; email OTP fallback (Assumption) |
| Email/SMTP down | Receipt/invite намеравад | Queue + retry (Celery), degrade non-blocking |
| S3/MinIO unavailable | Файл upload/download кор намекунад | Fail фаъолияти файлӣ, вале booking/CRM кор кунад; retry queue |
| Cloudflare outage | Public/portal дастнорас | Origin бояд мустақим ҳам кор кунад (Open Q: direct origin allow?) |
| Telegram Bot API rate-limit | Notification дер | Backoff + fallback ба email/SMS |
| Future bank gateway | — | MVP ба он вобаста нест; manual ledger боқӣ мемонад |

Принсип: **нокомии external system набояд core (property/CRM/sales)-ро кушад** — фақат feature-и вобаста degrade шавад.

---

## 14. Security (Амният дар сарҳад)

- **Trust boundaries:** (1) public internet → Cloudflare; (2) Cloudflare → BuildHub origin; (3) BuildHub → external systems; (4) super-admin (cross-tenant) → tenant data. Ҳар кадом дар [../08-security/threat-model.md](../08-security/threat-model.md) STRIDE мешавад.
- **Data in transit:** ҳама TLS (inbound + outbound). Ҳеҷ plaintext.
- **Secrets:** API key/secret-и external system дар vault/env, на дар repo. Ниг. [../10-infrastructure/](../10-infrastructure/).
- **File access:** private bucket; **authorization ПЕШ аз signed URL** (BR-4); signed URL кӯтоҳмуддат.
- **PII ба 3rd party:** SMS/email/Telegram танҳо ҳадди ақали PII (phone/name); DPA/residency → Open Question.
- **Cross-tenant:** super-admin impersonation ҳамеша audited (actor, reason, request_id). Ниг. audit ([../03-domains/companies.md](../03-domains/companies.md) §Audit).

---

## 15. Audit (Аудит)

- Ҳар inbound амали mutating → `audit_log` append-only (actor, company, action, entity, old/new, request_id, ip, user_agent, ts, source). Ниг. [../DECISIONS.md](../DECISIONS.md).
- Ҳар outbound integration call логи ҷудогонаи delivery дорад (SMS/email/Telegram sent/failed) — на дар audit_log, балки notification delivery log ([../03-domains/notifications.md](../03-domains/notifications.md)).
- Super-admin cross-tenant дастрасӣ = ҳатман audit + `source=super-admin`.

---

## 16. Performance (Иҷроиш дар сарҳад)

- Public catalog: cache-able (Cloudflare + Redis), баландтарин RPS-и интизорӣ, low write.
- External call-ҳо ҳама **async** (Celery) — inbound request-ро блок намекунанд (SMS/email/file-processing background).
- WebSocket connection-ҳо: Redis-backed, horizontal scale.
- Signed URL generation: сабук, вале authorization check аввал (на bottleneck).

---

## 17. Testing (Санҷиш)

- **Contract/integration test** барои ҳар external adapter (SMS/email/Telegram/S3) бо mock/stub.
- **Trust boundary test:** cross-tenant дастрасӣ бояд ҳамеша `403/404` диҳад (regression-и CRITICAL).
- Public endpoint: тасдиқ кун ки ҳеҷ PII leak намешавад.
- Failure injection: external system down → core сарбаланд мемонад (§13).

---

## 18. Risks (Хатарҳо)

| Хатар | Эҳтимол | Таъсир | Коҳиш |
|---|---|---|---|
| Vendor lock-и SMS-и маҳаллӣ (TJ) | миёна | OTP login вобаста | abstraction adapter + fallback provider |
| Cloudflare ягона нуқтаи fail | паст | portal/public дастнорас | direct-origin fallback (Open Q) |
| PII ба 3rd party бе DPA | миёна | ҳуқуқӣ/reputational | minimize + DPA (Open Q) |
| Future bank integration нав trust boundary меорад | ба future | security surface | re-threat-model ҳангоми илова |
| Super-admin cross-tenant misuse | паст | data breach | mandatory audit + TOTP + least-privilege |

---

## 19. Open questions (Саволҳои кушода)

Пурра → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Марбут ба ин сатҳ:

- Кадом SMS-провайдери мушаххаси TJ? Fallback provider ҳаст?
- Email fallback барои OTP вақте SMS down — иҷозат аст?
- Direct-origin access вақте Cloudflare down — иҷозат/бехатар аст?
- DPA/data residency барои PII-и ба SMS/email/Telegram фиристодашуда?
- Telegram — расмӣ дар MVP ё future optional?
- Super-admin TOTP ҳатмӣ (Assumption) — тасдиқ?

---

## 20. Acceptance (Меъёрҳои қабул)

- [ ] Диаграммаи [diagrams/system-context.mmd](../diagrams/system-context.mmd) render мешавад ва бо §3–§4 мувофиқ аст.
- [ ] Ҳамаи 5 актёр (staff, customer, super-admin, public visitor, system) ва auth-и ҳар кадом сабт шуда.
- [ ] Ҳамаи external system (SMS, email, Telegram, S3/MinIO, Cloudflare, future bank) бо самт + протокол + trust boundary сабт шуда.
- [ ] Ҳар trust boundary дар §14 муайян ва ба [../08-security/threat-model.md](../08-security/threat-model.md) истинод дорад.
- [ ] Ҳеҷ istiloҳ бо GLOSSARY мухолиф нест (Lead≠Client≠Customer риоя шуда).
- [ ] Ҳар номаълум ҳамчун Assumption/Open Question қайд шуда, на факт.

---

## Related (Истинодҳо)

- Diagram → [diagrams/system-context.mmd](../diagrams/system-context.mmd)
- Multi-tenancy → [multi-tenancy.md](multi-tenancy.md) · Modular monolith → [modular-monolith.md](modular-monolith.md)
- Companies/tenancy domain → [../03-domains/companies.md](../03-domains/companies.md)
- Roles → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)
- Threat model → [../08-security/threat-model.md](../08-security/threat-model.md)
- API → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WebSocket → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Notifications → [../03-domains/notifications.md](../03-domains/notifications.md) · Documents/files → [../03-domains/documents.md](../03-domains/documents.md)
- Index → [../ARCHITECTURE_INDEX.md](../ARCHITECTURE_INDEX.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)
