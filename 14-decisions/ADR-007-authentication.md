# ADR-007 — Authentication: JWT + OTP (на session cookie)

> **ADR (Architecture Decision Record).** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс ҷое ки фоиданок аст.
> Ин ADR **қарори механизми аутентификатсия**-ро сабт мекунад. Татбиқи амалӣ (endpoint, payload, rotation flow) → [`../06-api/authentication.md`](../06-api/authentication.md).

| Майдон | Қиммат |
| --- | --- |
| **ID** | ADR-007 |
| **Мавзӯъ** | Authentication mechanism — JWT (access + refresh rotation) + OTP for customers |
| **Статус** | **Accepted** |
| **Санаи баррасӣ** | 2026-07-25 |
| **Phase** | 1 (Core) |
| **Ба ин ADR вобаста** | [ADR-008](./ADR-008-background-jobs.md) (OTP/email delivery через Celery), [ADR-010](./ADR-010-audit-log.md) (login audit) |
| **Superseded by** | — |

> **Тавзеҳи нумератсия (Open Question):** дар [`../DECISIONS.md`](../DECISIONS.md) регистр мавзӯи authentication-ро зери `ADR-006` номбар мекунад. Ин файл бо номи `ADR-007` навишта шуд мувофиқи супориши сохтани файл. Ҳамоҳангсозии нумератсия байни регистр ва папка → **Open Question**, ниг. [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

---

## 1. Context (Контекст ва масъала)

BuildHub — **multi-tenant SaaS** (shared DB + shared schema, ниг. [ADR multi-tenancy](../04-architecture/multi-tenancy.md)) бо се синфи актёр, ки табиати аутентификатсияи гуногун доранд:

- **Staff** (корманди `Company`/Tenant) — дастрасӣ аз web-dashboard, email/username + password, ихтиёрӣ TOTP 2FA.
- **Customer** (харидори portal, ниг. [GLOSSARY](../GLOSSARY.md)) — телефон + **OTP** (бе парол), чун корбари камтаҷрибаи мобилӣ.
- **Platform** (`super_admin`/support аз super-admin app) — staff-flow + 2FA **ҳатмӣ**.

Талаботи меъморӣ, ки ба қарор фишор меоранд:

1. **Frontend = Next.js monorepo** (ADR frontend) бо 4 app (web-dashboard, customer-portal, public-website, super-admin) — SPA/CSR + SSR омехта. Backend = Django+DRF **stateless API** `/api/v1/`.
2. **Mobile (Flutter) FUTURE** — механизми ягона бояд бе cookie кор кунад (native app cookie-store надорад ба таври қулай).
3. **Multi-device**: як корбар аз браузер + телефон ҳамзамон; бояд «logout аз ҳама дастгоҳҳо» ва «list of active sessions» дошта бошем.
4. **Horizontal scale**: якчанд instance-и Django (ADR-004), пас server-side session store бояд share шавад ё умуман набошад.
5. **Audit**: ҳар login/logout/refud-reuse бояд дар [`audit_log`](./ADR-010-audit-log.md) сабт шавад.

Савол: **чӣ гуна корбарро байни request-ҳо шинохта нигоҳ дорем** — session cookie (server-side state) ё token (self-contained)?

---

## 2. Decision drivers (Омилҳои қарор)

| # | Омил | Аҳамият |
| --- | --- | --- |
| D1 | Stateless API барои horizontal scale бе sticky session | Баланд |
| D2 | Дастгирии native mobile (Flutter) бе тағйири механизм | Баланд |
| D3 | Cross-origin (dashboard, portal, public — доменҳои гуногун) | Баланд |
| D4 | Ду jараёни воридшавӣ: password(+TOTP) ва phone+OTP | Баланд |
| D5 | Multi-device session/logout-all + revoke | Миёна |
| D6 | Хатари XSS (token дар JS) ва CSRF (cookie) | Баланд |
| D7 | Соддагии кор бо тими хурд | Миёна |

---

## 3. Considered options (Вариантҳои баррасишуда)

### Вариант A — Django server-side session + cookie (`SessionMiddleware`)
Session state дар PostgreSQL/Redis; браузер `sessionid` cookie мегирад.
- **+** Ба таври дефолт revoke осон (session-ро нест кун); Django бо ин меояд; CSRF-protection тайёр.
- **−** State дар server (D1 вайрон, бояд Redis session backend); cookie барои cross-origin (D3) SameSite/CORS мушкил; native mobile (D2) cookie-ро бад дастгирӣ мекунад; OTP-flow ба session model оддӣ намедарояд.

### Вариант B — JWT (access + refresh) + OTP for customers **← интихобшуда**
Access JWT кӯтоҳмуддат, refresh JWT дарозмуддат бо **rotation + reuse detection**; customer через phone+OTP refresh мегирад.
- **+** Stateless verify (D1); token дар header кор мекунад барои web + mobile (D2, D3); OTP табиатан ба token issuance мепайвандад (D4).
- **−** Revoke мушкилтар (JWT то expiry эътибор дорад) → ҳалли rotation + refresh allowlist/blacklist дар Redis; token дар client бояд бехатар нигоҳ дошта шавад (D6).

### Вариант C — OAuth2/OIDC identity provider (Keycloak/Auth0)
Provider-и берунӣ token медиҳад.
- **+** Стандарти пухта, SSO, social login тайёр.
- **−** Барои Phase 1 (тими хурд, on-prem MinIO-стиль deployment) вазни зиёдатӣ; multi-tenant mapping ба Company мураккаб; вобастагӣ/нарх; customer phone-OTP flow-и махсуси мо бо provider-и умумӣ мувофиқ намеояд.

---

## 4. Decision outcome (Қарор ва асоснокӣ)

**Интихоб: Вариант B — JWT (access + refresh rotation) барои staff/platform, phone + OTP → JWT барои customer.** Session cookie рад шуд.

Тафсилоти токен:
- **Access token** — JWT, `RS256`/`HS256` (Open Question дар поён), TTL кӯтоҳ **≈15 дақиқа**. Claims: `sub`(user_id), `company_id`, `role`, `token_type=access`, `jti`, `iat`, `exp`, `scope_hint`. **Authorization = танҳо authentication тавассути token; ҳуқуқ (permission) ҳамеша server-side аз DB тафтиш мешавад**, token-ро манбаи ҳуқуқ намедонем (ниг. authorization).
- **Refresh token** — JWT, TTL **≈14 рӯз**, `token_type=refresh`, `jti` дар Redis allowlist. Ҳангоми refresh: **rotation** — refresh кӯҳна blacklist, нав дода мешавад. **Reuse detection**: агар refresh-и аллакай истифодашуда/чарх задашуда дубора ояд → тамоми оилаи (`family_id`) token-ҳо revoke + audit `CRITICAL`.
- **Staff**: `email`/`username` + `password` (Argon2id hash) → агар `totp_enabled` → қадами дуюм TOTP → issue токен.
- **Customer**: `phone` → OTP (6 рақам, TTL ≈5 дақ, single-use, rate-limited) → issue токен. OTP дар Redis (hash), delivery через SMS provider тавассути Celery task (ADR-008).
- **Platform (super_admin/support)**: staff-flow + TOTP **ҳатмӣ**.

### 4.1 Rationale (Чаро)
- **Stateless verify** имкони чандин instance-и Django бе sticky session (D1) ва horizontal scale-ро мувофиқи [ADR-004](../04-architecture/scalability.md) медиҳад.
- **Ягон механизми header-based** барои web ва Flutter (D2) ва cross-origin (D3) — token дар `Authorization: Bearer` меравад, на дар cookie, пас CSRF-и cookie-based хатар нест.
- **Rotation + reuse detection** нуқсони асосии JWT (revoke) -ро то дараҷаи қобили қабул мебарорад: refresh allowlist дар Redis имкони «logout-all» ва revoke-и фаврии refresh-ро медиҳад, ҳарчанд access то ≤15 дақ. эътибор дорад.

### 4.2 Trade-off (Чиро аз даст додем)
- **Фаврии revoke-и access гум шуд**: access JWT то expiry (≤15 дақ) эътибор дорад ҳатто баъди logout. Қабул кардем, зеро TTL кӯтоҳ; барои амали хеле ҳассос (масалан деактиватсияи корбар) метавон access-и `jti`-ро ба Redis denylist гузошт (optional fast-path).
- **Client-side token storage** масъулияти frontend шуд (ниг. Security).

### 4.3 Risk (Хатар) ва камкунӣ
| Хатар | Камкунӣ |
| --- | --- |
| Token theft тавассути XSS (D6) | Access дар memory (на `localStorage`); refresh дар **HttpOnly Secure SameSite cookie** барои web (гибрид) ё secure storage дар mobile; CSP қатъӣ. |
| Refresh replay | Rotation + reuse detection + `family_id` revoke + audit. |
| OTP brute-force/flood | Rate-limit per phone/IP, lockout, exponential backoff, OTP single-use; ниг. [`../06-api/authentication.md`](../06-api/authentication.md). |
| Cross-tenant token misuse | `company_id` дар token + server-side TenantScopedManager ҳамеша аз DB тафтиш мекунад; token-и як tenant дар дигар tenant рад. |

### 4.4 Alternative rejected (Алтернатива ва чаро рад)
Session cookie (A) рад шуд аз сабаби state-ful будан + мушкилии cross-origin/mobile. OAuth2 provider (C) барои Phase 1 як вобастагии сангини барзиёд — метавон дар Phase 4 (Ecosystem/SSO) дубора баррасӣ кард (Open Question).

---

## 5. Security (Амният)
- Password: **Argon2id**; TOTP secret encrypted at rest; OTP hashed дар Redis.
- Refresh cookie (web): `HttpOnly; Secure; SameSite=Strict`; access = memory-only.
- Ҳама auth endpoint зери rate-limit ва зери TLS.
- Тафсилоти таҳдид → [`../08-security/authentication-security.md`](../08-security/authentication-security.md), [`../08-security/threat-model.md`](../08-security/threat-model.md).

## 6. Audit (Аудит)
Ҳодисаҳои сабтшаванда дар [`audit_log`](./ADR-010-audit-log.md): `auth.login_success`, `auth.login_failed`, `auth.otp_requested`, `auth.otp_failed`, `auth.token_refresh`, `auth.refresh_reuse_detected`(CRITICAL), `auth.logout`, `auth.logout_all`, `auth.totp_enabled/disabled`. Ҳар сабт: actor, company, ip, user_agent, request_id, ts.

## 7. Consequences (Оқибатҳо)
- **Мусбат**: stateless, scalable, ягон механизм барои ҳама client; OTP табиатан ба flow медарояд.
- **Манфӣ**: frontend бояд token lifecycle + refresh-on-401 + rotation-ро дуруст татбиқ кунад; backend бояд Redis allowlist/blacklist нигоҳ дорад.
- **Иловагӣ**: `auth` package дар frontend monorepo (ниг. ADR frontend) ин мантиқро мутамарказ мекунад.

## 8. Testing (Санҷиш)
- Unit: token sign/verify, expiry, rotation, reuse detection, TOTP verify window.
- Integration: full login (staff/customer/platform), refresh flow, logout-all revoke, cross-tenant token rejection.
- Security: brute-force lockout, OTP flood, expired/tampered token rejection.

## 9. Open questions
- Алгоритми имзо: `HS256` (як secret) ё `RS256` (key-pair, барои future service extraction беҳтар)? → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).
- Оё access-ро низ ба Redis denylist гузорем барои фаврии revoke, ё танҳо ба TTL кӯтоҳ такя кунем?
- SSO/OAuth барои корхонаҳои калон дар кадом Phase?

## 10. Acceptance (Меъёри қабул)
- [ ] Staff метавонад бо password(+TOTP) ворид шавад ва access/refresh гирад.
- [ ] Customer метавонад бо phone+OTP ворид/сабти ном шавад.
- [ ] Refresh rotation кор мекунад; reuse → family revoke + audit CRITICAL.
- [ ] «Logout from all devices» тамоми refresh-ро revoke мекунад.
- [ ] Token-и як company дар company-и дигар рад мешавад.
- [ ] Ҳама ҳодисаи auth дар audit_log сабт мешавад.

---
**Пайвандҳо:** [`../DECISIONS.md`](../DECISIONS.md) · [`../06-api/authentication.md`](../06-api/authentication.md) · [`../06-api/authorization.md`](../06-api/authorization.md) · [`../02-product/user-roles.md`](../02-product/user-roles.md) · [`../08-security/authentication-security.md`](../08-security/authentication-security.md) · [`../GLOSSARY.md`](../GLOSSARY.md)
