# Phase 6 — Public Website & Customer Portal

> **Status:** Draft · Version: 0.1 · Марҳилаи роадмап (roadmap phase)
> **Домен-апаҳо (Django apps):** `properties`, `clients`, `contracts`, `payments`, `documents`, `accounts` (customer auth), `notifications`
> **Frontend apps:** `public-website` (anonymous), `customer-portal` (JWT phone+OTP)
> **Категория:** Core → Operations кӯпрук (мост); MVP-scope (Public catalog basic + Customer Portal basic)

Ин фаза интерфейси **берунӣ (external-facing)** -и BuildHub-ро мебарорад: сайти оммавии каталог барои меҳмонон (guests) ва кабинети шахсии харидор (Customer Portal). То ин ҷо ҳама чиз дохилӣ (internal) буд — [Phase 1–5](./). Ҳоло аввалин бор маълумот аз tenant ба **шабакаи оммавӣ (public internet)** ва ба шахси беруна (Customer) дода мешавад, бинобар ин talab-ҳои security/isolation якбора баланд мешаванд.

**Асос (source of truth) — ин файл такрор намекунад, балки link мекунад:**
- Endpoint-ҳо → [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) §2.2, §10
- Экранҳо → [`../09-frontend/screens-catalog.md`](../09-frontend/screens-catalog.md) §6, §7
- Customer auth (OTP) → [`../08-security/authentication-security.md`](../08-security/authentication-security.md), [`../06-api/authentication.md`](../06-api/authentication.md)
- Threat model → [`../08-security/threat-model.md`](../08-security/threat-model.md)
- Терминология (Lead ≠ Client ≠ Customer) → [`../GLOSSARY.md`](../GLOSSARY.md)
- Entity → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) · Invariants → [`../05-data/invariants.md`](../05-data/invariants.md)

---

## 1. Objective (Ҳадаф)

Ба ду мухотаби беруна хидматрасонии рақамӣ:

1. **Меҳмон (guest / потенциальный покупатель)** — тавонад бе қайд (без регистрации) фонди оммавии воҳидҳоро дида, филтр карда, тафсил гирад ва дархост (заявка) бифиристад, ки дар backend ба **Lead** табдил меёбад.
2. **Харидор (Customer)** — тавонад бо телефон+OTP ворид шуда, воҳидҳо, шартномаҳо, ҷадвали пардохт, таърихи пардохт ва квитансияҳои **худ (scope = own)** -ро бубинад.

**Натиҷаи тиҷоратӣ (business outcome):**
- Кам кардани дархостҳои дастӣ ба нуқтаи фурӯш (lead capture 24/7);
- Кам кардани занги «пардохти ман кай аст?» ба менеҷер (self-service);
- Афзоиши эътимоди харидор (transparency оид ба ҷадвали пардохт).

**Метрикаҳои муваффақият (Assumption — тасдиқ дар [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)):**
- ≥ 30% дархостҳои нав тавассути public lead form;
- ≥ 50% харидорони фаъол ҳадди ақал 1 бор дар моҳ ба portal ворид мешаванд;
- 0 ҳодисаи cross-tenant data leak (қатъӣ, зеро-tolerance).

---

## 2. Scope (Доира)

### 2.1 Public catalog (anonymous, read-only)
- Каталоги оммавии **лоиҳаҳо (Projects)** ва **воҳидҳо (Units)** -и статуси намоён/published.
- Филтр: `rooms`, `priceMin/priceMax`, `area`, `project`, `status=available`.
- Тафсили Unit оммавӣ: акс, нарх (агар нарх оммавӣ бошад), метраж, ошёна, ҳолат.
- **Public lead form** → сервер `Lead` месозад (rate-limited, anti-spam).
- Multi-tenant routing бо `{companySlug}` дар path.

### 2.2 Portal auth (OTP)
- Login = **phone + OTP** (SMS), JWT access+refresh+rotation.
- Portal-invite: staff аз web-dashboard `POST /clients/{id}/portal-invite` мефиристад (SMS OTP) → Client ба Customer табдил меёбад.
- Session/device management (basic): рӯйхати сессияҳо, logout, revoke.

### 2.3 Portal views (auth = customer, scope own)
- Home (обзор): воҳидҳо, шартномаҳо, пардохти навбатӣ (следующий платёж).
- My units / contracts + ҷадвали пардохт (payment schedule).
- Payment history + receipts (квитансия тавассути signed URL).
- Documents (ҳуҷҷатҳои марбут ба Customer, signed URL).
- Profile (basic).

### 2.4 Дар ин фаза чӣ **нест** (буришҳо → релизҳо, §12)
Public catalog ва Portal ба чор релизи хурд бурида мешаванд то risk-и security паҳн нашавад ва аввал каталоги оммавӣ (кам-хатар) баъд portal (пур-хатар) барояд.

---

## 3. Out of scope (Берун аз доира)

| Мавзӯъ | Чаро берун | Куҷо |
|---|---|---|
| Online payment / эквайринг (харидор аз portal пул диҳад) | Марҳилаи Operations; own gateway = **NOT MVP** | [`../README.md`](../README.md), [13-future](../13-future/) |
| Ипотека/insurance/bank интеграция | NOT MVP | [13-future](../13-future/) |
| Portal-и харидор бо чат/тикет пурраи support | Support домейн basic-only; чат = future | [`../03-domains/support.md`](../03-domains/support.md) |
| Custom domain / subdomain per tenant (бе `{companySlug}`) | Open Question — routing қарор нашуда | §14, [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) |
| e-signature (имзои электронии шартнома дар portal) | Ҳуқуқӣ ноаниқ; future | [`../03-domains/contracts.md`](../03-domains/contracts.md) |
| SEO/marketing CMS-и пурра (блог, лендингҳои динамикӣ) | `public-website` MVP = каталог+lead; CMS баъдтар | [`../09-frontend/screens-catalog.md`](../09-frontend/screens-catalog.md) §7 |
| Mobile app (Flutter) | FUTURE | [`../DECISIONS.md`](../DECISIONS.md) |
| Мустақиман редактор кардани маълумот аз portal (харидор contract тағйир диҳад) | Portal = read-only барои моликият; тағйирот танҳо staff | §7 |

---

## 4. Dependencies (Вобастагиҳо)

Ин фаза бар фазаҳои қаблӣ такя мекунад — **бе онҳо оғоз намешавад**:

| Вобастагӣ | Аз куҷо | Чаро лозим |
|---|---|---|
| Company + Users + RBAC + tenant middleware | Phase 1 (Core) | Isolation, permission `portal`, `crm.client.portal_invite` |
| Properties (Project→…→Unit) + Pricing + Chessboard | Phase 2 | Каталог дар ҳамин маълумот сохта мешавад |
| CRM + Lead + Client | Phase 3 | Public form → Lead; portal-invite → Customer |
| Bookings + Contracts + Payment schedules + Payments + Receipts | Phase 4 | Portal маҳз инҳоро нишон медиҳад (read-only) |
| Documents (S3/MinIO + signed URL + authz-before-signing) | Phase 4/5 | Квитансия ва ҳуҷҷат | 
| Notifications (SMS provider) | Phase 5 | OTP + portal-invite SMS |
| `api-client`, `auth`, `i18n` packages (monorepo) | Frontend foundation | Ду app-и нав ҳамонҳоро истифода мебаранд |

**Beкорӣ (blocking) Open Questions:**
- SMS provider барои TJ (Tajikistan) — кадом gateway, нархи як SMS, delivery SLA? → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- Тарзи tenant routing дар public (`{companySlug}` vs subdomain) → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

---

## 5. Deliverables (Натиҷаҳо)

### Backend
- `public` API namespace: `GET /public/{companySlug}/projects|units|units/{id}`, `POST /public/{companySlug}/leads`.
- `portal` API namespace: `/portal/me|units|contracts|contracts/{id}|payments|payments/{id}/receipt|documents`.
- Customer auth flow: `/auth/otp/request`, `/auth/otp/verify` + refresh/rotation + revoke.
- `PublishState` барои Project/Unit (published/unpublished) + фильтри catalog-serializer, ки танҳо майдонҳои оммавӣ мебарорад.
- Rate-limit + captcha hook барои `POST /public/.../leads` ва `/auth/otp/request`.
- Portal-scoped queryset resolvers (scope = own Customer).

### Frontend
- `public-website` app: Home, Catalog (list+filter), Project/Unit detail, Lead form, Contact/About.
- `customer-portal` app: Login(OTP), Home, My units/contracts, Payment schedule, Payment history/receipts, Documents, Profile.
- SSR/ISR барои каталог (SEO + LCP), CSR барои portal (auth).

### Ҳуҷҷат/тест
- OpenAPI (drf-spectacular) навсозӣ бо `public`/`portal` tag.
- E2E: guest journey ва customer journey.
- Security test: cross-tenant + IDOR (Insecure Direct Object Reference) дар portal.

---

## 6. Database changes (Тағйироти базавӣ)

> Пурра → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md), migration → [`../05-data/migration-strategy.md`](../05-data/migration-strategy.md). Дар ин ҷо танҳо delta.

### 6.1 Publish state (каталоги оммавӣ)
Ба `Project` ва `Unit` илова:

```
project.is_published        boolean   default false   # оммавӣ намоён
project.published_at        timestamp null
unit.is_public              boolean   default false   # дар каталог намоён
unit.public_price_visible   boolean   default true    # нарх оммавӣ ё "нархро пурсед"
```
- **Rationale:** намоиши оммавӣ бояд **opt-in** бошад (default false) — эҳтимоли фош кардани маълумоти нолозим кам мешавад.
- **Trade-off:** сарбории иловагӣ ба менеҷер (бояд published кунад).
- **Risk:** менеҷер хато published кунад → маълумоти нодуруст оммавӣ. Mitigation: audit-и `publish` action.
- **Alternative:** ҳисоб кардани намоиш аз `Unit.status` (мас. `available`) бе флаги алоҳида — рад шуд, зеро status тиҷоратӣ ≠ иҷозати намоиши оммавӣ.

### 6.2 Customer identity (portal)
`Customer` = Client бо дастрасии portal. Аллакай дар [clients](../03-domains/clients.md); delta:

```
client.phone_e164           varchar   # normalized, index (company_id, phone_e164)
client.portal_enabled       boolean   default false
client.portal_invited_at    timestamp null
```

### 6.3 OTP challenge (муваққатӣ)
```
otp_challenge:
  id, company_id (FK Company), phone_e164, code_hash (НЕ plaintext),
  purpose (enum: portal_login | portal_invite),
  attempts (int), max_attempts (default 5),
  expires_at (ts, default now+5m), consumed_at (ts null),
  request_ip, created_at
```
- **Rationale:** code_hash (не plaintext), attempts+expiry → brute-force-ро маҳдуд мекунад.
- **Assumption:** TTL = 5 дақиқа, 6-рақама → тасдиқ дар [ASSUMPTIONS](../ASSUMPTIONS.md).
- **Retention:** consumed/expired OTP тоза мешавад (Celery Beat), → [`../05-data/retention-policy.md`](../05-data/retention-policy.md).

### 6.4 Customer session/device
`CustomerSession` (ё истифодаи ҳамон refresh-token table бо `subject_type=customer`) — device label, last_seen, revoked_at. → [`../06-api/authentication.md`](../06-api/authentication.md).

### 6.5 Public lead
Lead-и аз public form — ҳамон entity-и `Lead` (CRM) бо `source = public_website`. Ягон jadval-и нав нест; танҳо enum-и `source` тавсеа.

> Ҳама сатрҳо **`company_id`** доранд (shared DB + shared schema). Isolation-и public: `companySlug → company_id` дар middleware ҳал шуда, ба ҳама queryset маҷбурӣ гузошта мешавад.

---

## 7. APIs

> Манбаи ягона: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) §2.2 (customer auth), §10 (public + portal). Errors → [`../06-api/errors.md`](../06-api/errors.md). Pagination → [`../06-api/pagination-filtering.md`](../06-api/pagination-filtering.md). Ин ҷо танҳо интерфейси марбут ба фаза + рафтори махсус.

### 7.1 Public (anonymous)
| Метод | Endpoint | Эзоҳ |
|---|---|---|
| GET | `/api/v1/public/{companySlug}/projects` | Танҳо `is_published=true` |
| GET | `/api/v1/public/{companySlug}/units` | Филтр: rooms, priceMin/Max, area, project; танҳо `is_public=true` |
| GET | `/api/v1/public/{companySlug}/units/{id}` | 404 агар `is_public=false` (не 403 — вуҷудро фош накун) |
| POST | `/api/v1/public/{companySlug}/leads` | Idempotency-Key, rate-limit, captcha; → Lead |

**Рафтори махсус:**
- Public serializer = allow-list (танҳо майдонҳои оммавӣ); ҳеҷ гоҳ `cost_price`, `internal_note`, `owner_client` бароварда намешавад.
- Агар `public_price_visible=false` → `price: null` + `price_on_request: true`.
- `POST leads`: `Idempotency-Key` барои дубора нафиристодан ([`../06-api/idempotency.md`](../06-api/idempotency.md)); rate-limit по IP+phone.

### 7.2 Customer auth (OTP)
| Метод | Endpoint | Эзоҳ |
|---|---|---|
| POST | `/api/v1/auth/otp/request` | rate-limited (IP+phone); ҳамеша `202` новобаста аз мавҷудияти рақам (не user-enumeration) |
| POST | `/api/v1/auth/otp/verify` | code → access+refresh; attempts++, lock баъди max |

### 7.3 Portal (auth = customer, scope own)
| Метод | Endpoint | Эзоҳ |
|---|---|---|
| GET | `/api/v1/portal/me` | Профил |
| GET | `/api/v1/portal/units` | Танҳо воҳидҳои booking/contract-и худи Customer |
| GET | `/api/v1/portal/contracts` / `/{id}` | Тафсил + payment schedule |
| GET | `/api/v1/portal/payments` | Таърихи пардохти худ |
| GET | `/api/v1/portal/payments/{id}/receipt` | Signed URL — **authz ПЕШ аз signing** |
| GET | `/api/v1/portal/documents` | Ҳуҷҷатҳои марбути худ, signed URL |

**Рафтори махсус (портал read-only):** ягон `POST/PUT/DELETE` барои моликият нест; тағйирот танҳо аз web-dashboard (staff). Scope = own маҷбурӣ дар queryset-manager (не танҳо дар serializer).

---

## 8. Screens (Экранҳо)

> Пурра → [`../09-frontend/screens-catalog.md`](../09-frontend/screens-catalog.md) §6 (portal), §7 (public). Design-system → [`../09-frontend/design-system.md`](../09-frontend/design-system.md).

### public-website
| Экран | Мақсад | Render |
|---|---|---|
| Home/landing | маркетинг, LCP-optimized | SSR/ISR |
| Public catalog | list+filter воҳидҳо | ISR + client filter |
| Project/Unit detail | акс+нарх+метраж | SSR (SEO) |
| Lead form | тамос → Lead | CSR + captcha |
| Contact/About | иттилоот | Static |

### customer-portal
| Экран | Мақсад | Perm |
|---|---|---|
| Login (phone+OTP) | воридшавӣ | — |
| Portal home | обзор объектҳо/пардохти навбатӣ | `portal.view` |
| My units/contracts | Unit/шартнома | `portal.contract.view` |
| Payment schedule | ҷадвали пардохти ман | `portal.payment.view` |
| Payment history/receipts | таърих+квитансия | `portal.payment.view` |
| Documents | ҳуҷҷат (signed URL) | `portal.document.view` |
| Profile | профил | `portal.profile.manage` |

**i18n:** TJ (default) + RU; ҳама matn аз `i18n` package (→ [`../02-product/localization.md`](../02-product/localization.md)).

---

## 9. Security

> Пурра → [`../08-security/threat-model.md`](../08-security/threat-model.md), [`../08-security/authentication-security.md`](../08-security/authentication-security.md), [`../08-security/file-security.md`](../08-security/file-security.md). Ин фаза сатҳи ҳамларо (attack surface) якбора зиёд мекунад — асосӣ.

| Таҳдид | Mitigation |
|---|---|
| **Cross-tenant leak** (companySlug дигар) | `companySlug→company_id` дар middleware; TenantScopedManager; ягон queryset бе company_id — CI/lint check. CRITICAL, зеро-tolerance. |
| **IDOR дар portal** (`/portal/contracts/{id}` -и каси дигар) | scope=own дар manager, не танҳо serializer; тест барои ID-и бегона → 404 |
| **User enumeration** (OTP request) | ҳамеша `202`; хатогии яксон; timing-safe |
| **OTP brute-force** | code_hash, max_attempts=5, expiry 5m, rate-limit IP+phone, lockout |
| **SMS bombing / cost abuse** | rate-limit `/auth/otp/request` (мас. 1/60s, 5/soat per phone), captcha баъди N |
| **Public lead spam** | captcha + rate-limit + honeypot; Idempotency-Key |
| **Data over-exposure** дар public serializer | allow-list serializer, тест-snapshot майдонҳо |
| **Signed URL leak** | authz ПЕШ аз signing, TTL кӯтоҳ, private bucket |
| **Scraping каталог** | rate-limit + (Assumption) robots/pagination cap |

**Assumption:** captcha = провайдер (мас. hCaptcha/Turnstile) — тасдиқ → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

Ҳама амали ҳассос → append-only `audit_log` (`portal_invite`, `otp_verify`, `publish`, `signed_url_issued`) → [`../08-security/audit-policy.md`](../08-security/audit-policy.md).

---

## 10. Tests

| Сатҳ | Фокус |
|---|---|
| Unit | publish-filter serializer (майдонҳои оммавӣ), OTP hash/expiry/attempts, price_visible logic |
| Integration | `public/*` танҳо published; `portal/*` scope=own; OTP flow |
| **Security (обязательно)** | cross-tenant (companySlug B → 404), IDOR portal, user-enumeration=`202`, OTP brute-force lockout, public serializer над-exposure snapshot |
| Contract/API | OpenAPI schema match, error envelope, pagination |
| E2E (frontend) | Guest: catalog→filter→lead. Customer: OTP login→home→contract→receipt download |
| Performance | catalog p95 < 300ms cached; OTP request < 500ms |
| Accessibility | public+portal WCAG basic → [`../09-frontend/accessibility.md`](../09-frontend/accessibility.md) |

> Стратегия → [`../11-quality/`](../11-quality/).

---

## 11. Acceptance criteria (Меъёрҳои қабул)

1. Меҳмон бе auth каталоги published-ро мебинад, филтр мекунад, тафсил мегирад; unpublished → 404.
2. Меҳмон lead мефиристад → дар CRM Lead бо `source=public_website` пайдо мешавад (rate-limited/captcha кор мекунад).
3. Staff аз web-dashboard `portal-invite` мефиристад → Customer SMS OTP мегирад.
4. Customer бо phone+OTP ворид мешавад, refresh/rotation кор мекунад, logout/revoke кор мекунад.
5. Customer танҳо воҳид/шартнома/пардохт/ҳуҷҷати **худ**-ро мебинад; ID-и бегона → 404.
6. Receipt/document тавассути signed URL (authz пеш аз signing, TTL кӯтоҳ) кушода мешавад.
7. Public serializer ягон майдони дохилӣ (cost, internal note) намебарорад (snapshot-test сабз).
8. OTP request барои рақами нонамавҷуд ҳам `202` (не enumeration); brute-force lockout кор мекунад.
9. TJ+RU дар ҳарду app; responsive.
10. OpenAPI навсозӣ; ҳама тестҳои security сабз; 0 cross-tenant.

---

## 12. Релизҳои хурд (Sub-releases / буриш)

> Тартиб: аз кам-хатар (public read-only) ба пур-хатар (auth+own data). Ҳар релиз мустақилона deploy-шаванда.

### R6.1 — Public catalog (read-only) `[кам-хатар]`
- Publish state (Project/Unit), public serializer (allow-list), routing `{companySlug}`.
- `public-website`: Home, Catalog+filter, Unit/Project detail, Contact.
- **DoD:** каталог оммавӣ, 0 cross-tenant, над-exposure snapshot-test сабз.

### R6.2 — Public lead capture `[кам-хатар]`
- `POST /public/.../leads` + rate-limit + captcha + Idempotency-Key; Lead form UI.
- **DoD:** Lead дар CRM, spam-protection тестшуда.

### R6.3 — Customer auth (OTP) + portal skeleton `[пур-хатар]`
- OTP challenge table, `/auth/otp/*`, portal-invite аз staff, customer session/device, JWT rotation.
- `customer-portal`: Login, Home (skeleton), Profile.
- **DoD:** OTP flow бехатар (brute-force, enumeration), scope=own мустаҳкам.

### R6.4 — Portal views (own data) `[пур-хатар]`
- `/portal/units|contracts|payments|documents|receipt` (read-only, scope own, signed URL).
- Portal screens: units/contracts, payment schedule, history/receipts, documents.
- **DoD:** IDOR тест сабз, signed URL authz, acceptance §11 пурра.

---

## 13. Risks (Хатарҳо)

| Хатар | Эҳтимол/Таъсир | Mitigation |
|---|---|---|
| Cross-tenant/IDOR leak (моҳияти фаза) | Паст/**Критикӣ** | scope дар manager, тести security маҷбурӣ, security-review пеш аз prod |
| SMS provider/нарх/delivery номаълум (TJ) | Миёна/Баланд | R6.3-ро то интихоби provider блок; Open Question |
| SMS bombing → хароҷоти зиёд | Миёна/Миёна | rate-limit сахт, captcha, cap рӯзона |
| Публикатсияи хато (over-publish) | Миёна/Миёна | default false, audit publish, preview |
| Public serializer майдони дохилӣ фош кунад | Паст/Баланд | allow-list + snapshot test |
| Portal харидорро хато нишон медиҳад (маълумоти каси дигар) | Паст/Критикӣ | тести scope=own, canary |
| SEO/performance каталог заиф | Миёна/Паст | SSR/ISR, cache, LCP budget |
| Custom domain routing номуайян | Миёна/Паст | Open Question, MVP = `{companySlug}` |

---

## 14. Open questions

- `{companySlug}` дар path **ё** custom domain/subdomain per tenant? → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- SMS provider TJ (gateway, нарх/SMS, delivery SLA)? Blocking R6.3.
- Captcha провайдер (hCaptcha / Turnstile / дигар)?
- Нарх дар каталог: ҳамеша оммавӣ ё "нархро пурсед" default?
- "Support/message" дар portal — ин фаза ё future? ([screens-catalog §6](../09-frontend/screens-catalog.md)).
- OTP: TTL/дарозии код/lockout policy — тасдиқ ([ASSUMPTIONS](../ASSUMPTIONS.md)).
- Оё Customer метавонад бидуни portal-invite худ ба худ қайд шавад (self sign-up)? — эҳтимол не (танҳо invite).

---

## 15. Definition of Done (DoD)

- [ ] Ҳама 4 релизи хурд (R6.1–R6.4) deploy ва acceptance §11 сабз.
- [ ] `public/*` танҳо published; over-exposure snapshot-test сабз.
- [ ] `portal/*` scope=own; IDOR ва cross-tenant тест сабз (0 leak).
- [ ] OTP: enumeration-safe (`202`), brute-force lockout, hash+expiry.
- [ ] Signed URL: authz пеш аз signing, private bucket, TTL кӯтоҳ.
- [ ] Rate-limit + captcha дар public leads ва OTP request фаъол.
- [ ] OpenAPI (drf-spectacular) `public`/`portal` навсозӣ; error envelope + pagination мувофиқ.
- [ ] TJ+RU, responsive, WCAG basic дар ҳарду app.
- [ ] Audit: `portal_invite`, `otp_verify`, `publish`, `signed_url_issued` дар `audit_log`.
- [ ] Security-review гузашт; ягон CRITICAL/HIGH боз намонда.
- [ ] Ҳуҷҷат/линкҳо (endpoint-catalog, screens-catalog, threat-model) навсозӣ ва мувофиқ.

---

> **Линкҳо:** [Roadmap index](./) · [README](../README.md) · [DECISIONS](../DECISIONS.md) · [endpoint-catalog](../06-api/endpoint-catalog.md) · [screens-catalog](../09-frontend/screens-catalog.md) · [threat-model](../08-security/threat-model.md) · [GLOSSARY](../GLOSSARY.md)
