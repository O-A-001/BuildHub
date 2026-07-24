# BuildHub — Authentication (Аутентификатсия)

> **API-документ.** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс ҷое ки фоиданок аст.
> Ин ҳуҷҷат **чӣ гуна корбар шинохта мешавад** (authentication) — токенҳо, login, OTP, session, 2FA-ро муайян мекунад.
> **Чӣ метавонад кунад** (authorization) → [authorization.md](./authorization.md).
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Қарорҳо → [../DECISIONS.md](../DECISIONS.md) · Таҳдидҳо → [../08-security/threat-model.md](../08-security/threat-model.md) · Хатогиҳо → [./errors.md](./errors.md) · Endpoint-ҳо → [./endpoint-catalog.md](./endpoint-catalog.md).

---

## 1. Purpose (Мақсад)

Муайян кардани механизми ягонаи **аутентификатсия** барои ҳамаи корбарони BuildHub:

- **Staff** (корманди Company) — `email`/`username` + `password`, ихтиёрӣ `TOTP` (2FA).
- **Customer** (харидори portal) — `phone` + `OTP` (бе парол).
- **Platform** (super_admin/support) — ҳамон staff-flow + 2FA **ҳатмӣ**.

Ин ҳуҷҷат ба developer имкон медиҳад token lifecycle, login/logout, refresh rotation, reuse detection ва device/session management-ро дуруст татбиқ кунад — бе тахмини нодуруст дар бораи амният.

---

## 2. Scope (Ҳудуд)

**Дар доираи ин ҳуҷҷат:**
- JWT access + refresh, rotation, blacklist.
- Staff password login + TOTP.
- Customer phone + OTP login/registration.
- Session ва device management.
- Rate-limit ва lockout-и марбут ба login/OTP.

**Берун аз доира (link):**
- RBAC/scope/permission check → [authorization.md](./authorization.md).
- Матритсаи ролҳо/permission → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md), [../02-product/user-roles.md](../02-product/user-roles.md).
- SMS-provider ва notification → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).
- Error envelope → [./errors.md](./errors.md).

---

## 3. Actors (Актёрон)

| Actor | Аутентификатсия | 2FA | Контекст |
|---|---|---|---|
| **Staff** (Owner…Viewer) | `email`/`username` + password | TOTP ихтиёрӣ (per-user, метавонад Company ҳатмӣ кунад) | `web-dashboard`, API |
| **Platform** (super_admin, support) | `email` + password | TOTP **ҳатмӣ** | `super-admin` |
| **Customer** | `phone` + OTP (SMS) | нест (OTP худаш factor) | `customer-portal` |
| **Machine/Integration** | Service token (future) | — | Open Question §19 |

Ролҳо → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 4. Definitions (Таърифҳо)

| Истилоҳ | Маъно |
|---|---|
| **Access token** | JWT кӯтоҳмуддат, дар ҳар request дар header `Authorization: Bearer <jwt>`. Stateless. |
| **Refresh token** | Токени дарозмуддат барои гирифтани access-и нав. **Opaque-ба-client**, вале дар DB ҳамчун сатр (session) сабт мешавад. Rotating. |
| **Rotation** | Ҳар истифодаи refresh → refresh-и кӯҳна баста (revoked) ва нав дода мешавад. |
| **Reuse detection** | Агар refresh-и аллакай ротатсияшуда (revoked) дубора истифода шавад → тамоми занҷир (family) баста мешавад. |
| **Session** | Сатри DB, ки як device/login-ро намояндагӣ мекунад (refresh family). |
| **OTP** | One-Time Password 6-рақама, SMS ба `phone`, кӯтоҳмуддат. |
| **TOTP** | Time-based OTP (RFC 6238), authenticator app (Google Authenticator, ...). |
| **Blacklist** | Рӯйхати refresh (jti/family) ки бекор шудаанд; дар Redis + DB. |

---

## 5. Business rules (Қоидаҳои бизнес)

1. **Access token stateless** — сервер онро дар DB тафтиш намекунад; эътибор танҳо бо имзо + `exp`. Бинобар ин lifetime кӯтоҳ.
2. **Refresh stateful** — ҳар refresh = сатри DB бо ҳолат. Logout/revoke дарҳол refresh-ро мекушад (access то `exp` мемонад — қабулшуда, ниг. §12).
3. **Yак refresh = як истифода** (single-use). Истифодаи дуюм → reuse detection.
4. **`company_id` дар token** — access token `company_id`-и контексти ҷориро дар бар мегирад; tenant middleware аз он истифода мебарад (ниг. [authorization.md §5](./authorization.md)). Multi-company user → контекстро ҳангоми login/switch интихоб мекунад.
5. **Customer ≠ Staff namespace** — `User.type ∈ {staff, customer}`; endpoint-ҳои login ҷудо; customer ба `web-dashboard` дастрас нест ва баръакс.
6. **Password ҳеҷ гоҳ log/return намешавад**; hash = Argon2id (Assumption A-AUTH-1).
7. **OTP ва TOTP secret** — ҳеҷ гоҳ дар log; OTP танҳо hash дар DB.
8. **Lockout** — пас аз N кӯшиши нодуруст (§16) аккаунт/`phone` муваққатан баста мешавад.

---

## 6. Token lifetime (Мӯҳлати токенҳо)

> **Қарор (D-AUTH-LIFETIME):** access кӯтоҳ, refresh дароз бо rotation.

| Token | Lifetime (default) | Ҷойгоҳ | Тағйирёбанда? |
|---|---|---|---|
| **Access (staff)** | **15 дақиқа** | Memory / `Authorization` header | env `ACCESS_TTL` |
| **Access (customer)** | **15 дақиқа** | ҳамон | env |
| **Refresh (staff)** | **7 рӯз** | HttpOnly Secure cookie (web) ё secure storage | env `REFRESH_TTL` |
| **Refresh «remember me»** | **30 рӯз** | ҳамон | ихтиёрӣ |
| **OTP (SMS)** | **5 дақиқа** | — | env `OTP_TTL` |
| **TOTP step** | 30 сония, ±1 window | — | RFC 6238 |
| **OTP resend cooldown** | 60 сония | — | §16 |

> **Rationale:** access 15м → агар дуздида шавад, тирезаи истифода танг; refresh дар DB → фаврӣ бекоркунӣ мумкин.
> **Trade-off:** refresh ҳар 15м → бори бештар ба DB/Redis (session lookup).
> **Risk:** access-и revoke-нашуда то 15м кор мекунад пас аз logout → mitigation: критикӣ бошад, permission-и ҳассос дар server-side session/permission cache тафтиш карда мешавад (ниг. [authorization.md](./authorization.md)).
> **Alternative (рад):** access дарозмуддат бе refresh — logout/revoke ғайримумкин, рад шуд.

Ҳамаи рақамҳо → Assumption **A-AUTH-2** дар [../ASSUMPTIONS.md](../ASSUMPTIONS.md) то security review тасдиқ кунад.

### JWT claims (намуна, барои фаҳмиш)

```json
{
  "sub": "usr_01H...",         // User id
  "type": "staff",             // staff | customer | platform
  "company_id": "cmp_01H...",  // контексти ҷорӣ (null барои platform)
  "membership_id": "mbr_01H...",
  "roles": ["sales_manager"],  // барои front-end gating; server ба permission-source такя мекунад
  "jti": "acc_...",            // token id
  "iat": 1690000000,
  "exp": 1690000900,
  "iss": "buildhub",
  "aud": "buildhub-api"
}
```

> `roles` дар token танҳо барои UX (front-end tugma gating). **Server** ҳамеша permission-ро аз manба (DB/cache) месанҷад — токенро барои authorization эътимоди пурра намекунад (stale roles). Ниг. [authorization.md §7](./authorization.md).

---

## 7. Staff login (Password + optional TOTP)

### 7.1 Endpoint-ҳо

| Method | Path | Мақсад |
|---|---|---|
| `POST` | `/api/v1/auth/login` | email/username + password |
| `POST` | `/api/v1/auth/login/2fa` | тасдиқи TOTP (агар лозим) |
| `POST` | `/api/v1/auth/refresh` | ротатсияи refresh → access-и нав |
| `POST` | `/api/v1/auth/logout` | бекор кардани session-и ҷорӣ |
| `POST` | `/api/v1/auth/switch-company` | иваз кардани контексти Company |

Пурраи параметрҳо → [./endpoint-catalog.md](./endpoint-catalog.md).

### 7.2 Flow (агар 2FA фаъол набошад)

```
POST /auth/login {identifier, password, company_id?}
  → 200 {access, refresh(cookie), user, memberships[]}
```

### 7.3 Flow бо TOTP (2FA)

```
POST /auth/login {identifier, password}
  → 200 {mfa_required: true, mfa_token, methods:["totp"]}   // mfa_token = кӯтоҳмуддат (~5м), scope=mfa
POST /auth/login/2fa {mfa_token, code}
  → 200 {access, refresh(cookie), user}
```

`mfa_token` = JWT махсус (`scope: "mfa"`), **на** access; наметавонад ба API-и оддӣ дастрас шавад.

### 7.4 Sequence (staff + 2FA)

```
Client            API                DB/Redis         TOTP
  |  login(id,pwd)  |                    |               |
  |---------------->| verify pwd (Argon2)|               |
  |                 |------------------->|               |
  |  200 mfa_token  |<-- ok, mfa on ---- |               |
  |<----------------|                    |               |
  |  2fa(mfa,code)  |                    |               |
  |---------------->| verify TOTP code -----------------> |
  |                 |<---------- ok ------------------- - |
  |                 | create session,    |               |
  |                 | issue access+refresh (rotate)      |
  |                 |------------------->| store family  |
  | 200 access+ck   |<-- ok ------------ |               |
  |<----------------|                    |               |
```

### 7.5 Company selection (multi-tenant)

Агар User дар >1 Company узв бошад:
- `login` бе `company_id` → `memberships[]` бармегардонад; access **бе** `company_id` (ё last-used).
- Front-end company интихоб → `POST /auth/switch-company {company_id}` → access-и нав бо `company_id`.
- Refresh family як мемонад; фақат access иваз мешавад.

> **Rationale:** як session метавонад дар байни Company-ҳо иваз шавад бе re-login.
> **Risk:** контексти нодуруст → mitigation: `company_id` дар ҳар access + tenant middleware ҳар request-ро месанҷад ([authorization.md §5](./authorization.md)).

---

## 8. Customer phone + OTP

### 8.1 Endpoint-ҳо

| Method | Path | Мақсад |
|---|---|---|
| `POST` | `/api/v1/auth/otp/request` | дархости OTP ба `phone` |
| `POST` | `/api/v1/auth/otp/verify` | тасдиқ + issue токен (login ё register) |
| `POST` | `/api/v1/auth/otp/resend` | такрори OTP (бо cooldown) |

### 8.2 Rules

- `phone` формат **E.164** (`+992...`); нормализатсия пеш аз ҳар амал.
- OTP = 6 рақам, дар DB танҳо **hash** (Argon2/HMAC) + `expires_at` + `attempts`.
- Verify: max **5 кӯшиш** ба як OTP; пас аз он OTP invalid, дархости нав лозим.
- Verify муваффақ → агар Customer бо ин `phone` нест → **auto-register** (Customer сохта мешавад, ниг. business-rules). Агар ҳаст → login.
- **Enumeration mitigation:** `otp/request` ҳамеша `202 Accepted` бармегардонад, новобаста аз мавҷудияти `phone` (пас на «ин рақам сабт нашуда»).

### 8.3 Sequence (customer OTP)

```
Portal           API                 DB           SMS-provider
  | request(phone) |                   |                |
  |--------------->| normalize E.164   |                |
  |                | rate-limit check ->|                |
  |                | gen OTP, hash+TTL ->| store         |
  |                | send SMS -------------------------> |
  | 202 Accepted   |<------------------ |   (queued)     |
  |<---------------|                    |                |
  |  ... SMS OTP arrives to phone ...                    |
  | verify(phone,  |                    |                |
  |        code)   |                    |                |
  |--------------->| find OTP, check    |                |
  |                | hash+exp+attempts ->|                |
  |                | ok → get/create Customer            |
  |                | issue access+refresh (session)      |
  | 200 access+ck  |<------------------ |                |
  |<---------------|                    |                |
```

> OTP-ро **Celery task** мефиристад (async), вале сабти OTP синхронӣ; портал `202`-ро дарҳол мегирад. Notification-provider → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

---

## 9. Refresh rotation ва reuse detection

### 9.1 Модели session/family

Ҳар login = **refresh family** (як session). Ҳар refresh дорои:

| Майдон | Маъно |
|---|---|
| `id` (jti) | id-и refresh-и мушаххас |
| `family_id` | занҷир (як device/login) |
| `session_id` | = family_id (device) |
| `parent_id` | refresh-и қаблӣ дар занҷир |
| `status` | `active` \| `rotated` \| `revoked` |
| `expires_at` | мӯҳлат |
| `user_id`, `company_id`, `device`, `ip`, `user_agent` | контекст |

### 9.2 Rotation flow

```
POST /auth/refresh (refresh=R1)
  1. R1-ро ёб. Агар нест → 401.
  2. Агар R1.status == active:
        R1.status = rotated
        R2 = new refresh (parent=R1, same family)
        access = new
        → 200 {access, refresh=R2}
  3. Агар R1.status ∈ {rotated, revoked}:   // REUSE!
        → revoke ENTIRE family (all sessions of family_id)
        → 401 token_reuse_detected
        → security event + notification ба корбар
```

### 9.3 Reuse detection — чаро

Агар refresh дуздида шавад ва ҳам ҳамлагар ҳам корбари ҳақиқӣ онро истифода баранд, яке аз онҳо refresh-и аллакай `rotated`-ро пешниҳод мекунад → системаи тамоми family-ро мекушад ва ҳар ду маҷбур ба re-login мешаванд. Ин дуздиро маҳдуд мекунад.

> **Rationale:** rotation + reuse detection = стандарти OAuth BCP барои SPA/mobile.
> **Trade-off:** race-и қонунӣ (ду request-и refresh ҳамзамон аз як client) метавонад family-ро нохост бекунад → mitigation: **grace window** кӯтоҳ (масалан 10с) ки дар он `parent`-и охирин ротатсияшуда бори дуюм ҳамон R2-ро бармегардонад ба ҷои revoke. Ниг. Open Question §19.
> **Risk:** clock skew/offline mobile → refresh-и кӯҳна → mitigation: grace + retry.
> **Alternative (рад):** non-rotating refresh — оддӣтар вале дуздӣ то `exp` эътибор дорад, рад шуд.

### 9.4 Blacklist

- `revoked`/`rotated` jti-ҳо дар **Redis** (кlitcode кӯтоҳ то `exp`) + сатри DB (audit).
- `refresh` verify ҳамеша аввал Redis/DB-ро месанҷад.
- Access **blacklist намешавад** (stateless, кӯтоҳ) — ба ҷои он lifetime-и кӯтоҳ. Истиснои critical: `POST /auth/logout-all` метавонад `token_version` (per-user) афзоиш диҳад ва middleware access-ро бо `token_version`-и куҳна рад кунад (optional, Open Question §19).

---

## 10. Logout ва revoke

| Endpoint | Амал |
|---|---|
| `POST /auth/logout` | Session-и ҷориро `revoked`; refresh cookie тоза; access то `exp` мемонад. |
| `POST /auth/logout-all` | Ҳамаи family-ҳои корбар `revoked` (logout аз ҳамаи deviceҳо). |
| `DELETE /auth/sessions/{id}` | Session-и мушаххас (device-и дигар) revoked. |

Logout **идемпотентӣ** — session-и аллакай баста → ҳамон `204`.

---

## 11. Device ва session management

### 11.1 Endpoint-ҳо

| Method | Path | Мақсад |
|---|---|---|
| `GET` | `/api/v1/auth/sessions` | рӯйхати session-ҳои фаъол (device, ip, охирин фаъолият) |
| `DELETE` | `/api/v1/auth/sessions/{id}` | бекор кардани session-и дигар |

### 11.2 Session record (майдонҳо)

`id`, `user_id`, `company_id?`, `family_id`, `device_label` (аз User-Agent), `ip`, `user_agent`, `created_at`, `last_seen_at`, `expires_at`, `status`, `is_current`.

- `last_seen_at` дар ҳар refresh навсозӣ.
- Front-end session-и ҷориро бо `is_current` нишон медиҳад.
- Session-и нав аз IP/device-и нав → notification (ихтиёрӣ, ниг. [../02-product/notification-matrix.md](../02-product/notification-matrix.md)).

> **Assumption A-AUTH-3:** device fingerprint = User-Agent + platform hint; на fingerprint-и қавӣ (privacy). Open Question §19.

---

## 12. TOTP (2FA) enrollment ва verify

### 12.1 Enroll flow

```
POST /auth/2fa/setup      → 200 {secret(base32), otpauth_url, qr_svg}
   (secret pending, ҳанӯз фаъол нест)
POST /auth/2fa/activate {code}
   → verify TOTP(code) бо secret → фаъол; бармегардонад recovery_codes[10]
```

- `secret` дар DB **encrypted at rest** (KMS/Fernet, Assumption A-AUTH-4).
- `recovery_codes` — 10 code-и якдафъаина, танҳо hash дар DB; ба корбар як бор нишон.
- Disable: `POST /auth/2fa/disable {code|password}`.

### 12.2 Rules

- TOTP window ±1 (30с) барои clock skew.
- Як code = як бор (replay guard): `last_used_step` захира → ҳамон step дубора рад.
- Company метавонад `require_2fa=true` гузорад → ҳамаи staff бе TOTP наметавонанд login-ро анҷом диҳанд (login → `mfa_setup_required`).
- Platform (super_admin/support) → 2FA **ҳатмӣ** (сахт).

---

## 13. Permissions (Дастрасӣ)

Аутентификатсия permission-ро месанҷад **не** — вай танҳо identity месозад. Вале endpoint-ҳои auth худ ҳам қоидаҳо доранд:

| Амал | Кӣ |
|---|---|
| login/otp/refresh | anonymous (rate-limited) |
| `sessions` GET/DELETE | сатҳи худи корбар (own) |
| `2fa/*` | худи корбар |
| Company `require_2fa` гузоштан | `company.update` (Owner/Admin) → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) |
| Force-logout корманди дигар | `member.manage` (Admin) — Open Question §19 |

Модели пурраи authorization → [authorization.md](./authorization.md).

---

## 14. Events (Ҳодисаҳо)

Ба [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) ва audit ([../08-security/threat-model.md](../08-security/threat-model.md)):

| Event | Ваъз |
|---|---|
| `auth.login.succeeded` | login муваффақ (staff/customer) |
| `auth.login.failed` | парол/OTP нодуруст (audit, brute-force detect) |
| `auth.token.reuse_detected` | reuse → family revoked (**security-critical**) |
| `auth.logout` | logout/revoke |
| `auth.2fa.enabled` / `auth.2fa.disabled` | тағйири 2FA |
| `auth.session.created` | device-и нав |
| `auth.otp.requested` / `auth.otp.failed` | audit OTP |

Ҳама → append-only `audit_log` (actor, ip, ua, request_id). Ниг. [../DECISIONS.md](../DECISIONS.md) (Audit).

---

## 15. Validation (Санҷиш)

| Майдон | Қоида |
|---|---|
| `identifier` (email) | RFC email; lowercase; trim |
| `username` | `^[a-zA-Z0-9._-]{3,32}$` |
| `password` (login) | ≥ 8 (регистр валидатсияи қавӣ ҳангоми set) |
| `password` (set) | ≥ 8, зидди рӯйхати оммавӣ (HIBP-like, Open Q) |
| `phone` | E.164, `+992` default region |
| `otp code` | `^\d{6}$` |
| `totp code` | `^\d{6}$` |
| `mfa_token`/`refresh` | JWT/opaque валид, revoke-нашуда |

Ҳамаи хатогиҳо → унифицированный error envelope [./errors.md](./errors.md).

---

## 16. Rate-limit ва lockout (Security)

| Ҳадаф | Ҳудуд (default) | Амал |
|---|---|---|
| `login` per identifier | 5 кӯшиш / 15 дақиқа | пас lockout 15 дақиқа |
| `login` per IP | 20 / 15 дақиқа | throttle |
| `otp/request` per phone | 3 / соат | `429 too_many_requests` |
| `otp/request` per IP | 10 / соат | throttle |
| `otp/verify` per OTP | 5 кӯшиш | OTP invalidate |
| `otp/resend` cooldown | 60 сония | `429` |
| `2fa` code | 5 / 10 дақиқа | lockout |

- Ҳисоб дар **Redis** (sliding window).
- Lockout ба корбар `423 Locked`/`429` + `Retry-After`.
- Security event ҳангоми lockout.

> **Rationale:** OTP/SMS = хароҷот + attack surface; rate-limit бар зидди SMS-bombing ва brute-force.
> **Trade-off:** корбари воқеӣ дар шабакаи NAT (як IP) → false lockout; барои ин per-identity ҳудуд аввалиндараҷа, per-IP васеътар.

Таҳдидҳо (credential stuffing, OTP interception, token theft) → [../08-security/threat-model.md](../08-security/threat-model.md).

---

## 17. Edge cases ва Failure scenarios

| Ҳолат | Рафтор |
|---|---|
| Refresh истифодашуда (reuse) | family revoke, `401 token_reuse_detected`, notification |
| Refresh expired | `401 token_expired` → re-login |
| Access expired ҳангоми request | `401 token_expired` → client refresh мекунад |
| 2FA фаъол вале code нест | `login` → `mfa_required`, бе access |
| Company `require_2fa` вале user setup накарда | `mfa_setup_required` → маҷбур setup |
| OTP resend спам | cooldown 60с + rate-limit |
| SMS-provider down | `otp/request` `202` мемонад (queued); retry дар Celery; агар N дақиқа наравад → корбар resend | 
| Клок skew (TOTP) | window ±1; агар боз хато → recovery code |
| Multi-company user контекст надорад | `switch-company` лозим пеш аз API-и tenant-scoped |
| Customer бо phone-и нав | auto-register Customer |
| Logout аз session-и аллакай баста | идемпотентӣ `204` |
| Concurrent refresh (race) | grace window → ҳамон R2, на revoke |

---

## 18. Security (Амният)

- **Transport:** танҳо HTTPS/TLS; HSTS.
- **Refresh cookie (web):** `HttpOnly; Secure; SameSite=Lax` (ё `Strict` барои super-admin); path `/api/v1/auth`.
- **CSRF:** барои cookie-based refresh → double-submit token ё `SameSite` + custom header. SPA access дар header (не cookie) → CSRF-safe.
- **Access дар memory** (не localStorage) барои коҳиши XSS exfiltration.
- **Secrets:** JWT signing key = RS256/ES256 (asymmetric) то verify бе private key; rotation бо `kid`. TOTP secret ва OTP hash encrypted.
- **No user enumeration:** login/OTP хатогиҳои умумӣ (`invalid_credentials`, `202` барои OTP).
- **Argon2id** барои password (Assumption A-AUTH-1).
- Ҳама auth-event → `audit_log` (append-only).

Threat model (STRIDE) → [../08-security/threat-model.md](../08-security/threat-model.md).

---

## 19. Testing (Санҷиш)

- **Unit:** token issue/verify, TOTP window, OTP hash+expiry, rate-limit counter.
- **Integration:** login→refresh→rotate→reuse→family revoke; multi-company switch; logout-all.
- **Security:** reuse detection мекушад family; expired token рад; cross-tenant access бо token-и Company-и дигар рад (ниг. [authorization.md](./authorization.md)); rate-limit lockout; no enumeration (response шакл барои phone-и мавҷуд/номавҷуд якхела).
- **Edge:** concurrent refresh (grace), clock skew TOTP, SMS-provider timeout.

Стратегияи умумӣ → [../11-quality/](../11-quality/).

---

## 20. Risks (Хавфҳо)

| Хавф | Таъсир | Mitigation |
|---|---|---|
| Refresh theft (XSS) | account takeover | access-in-memory, HttpOnly refresh, rotation+reuse |
| SMS interception (SIM-swap) | OTP bypass | rate-limit, device notify, future: TOTP барои customer (Open Q) |
| Stale roles дар token | escalation то `exp` | server permission-source, access кӯтоҳ, `token_version` |
| Clock skew | 2FA/refresh хато | window/grace |
| SMS хароҷот/bombing | $ + DoS | rate-limit per phone/IP, cooldown |
| Cross-tenant token misuse | data leak (CRITICAL) | `company_id` claim + tenant middleware |

---

## 21. Open Questions

Ба [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md):

- **OQ-AUTH-1:** Рақамҳои дақиқи TTL (15м/7р/30р) — тасдиқи security review?
- **OQ-AUTH-2:** Grace window барои concurrent refresh — 10с кофӣ?
- **OQ-AUTH-3:** `token_version` per-user (fast global revoke) — татбиқ шавад дар MVP?
- **OQ-AUTH-4:** Device fingerprint — то чӣ дараҷа (privacy vs security)?
- **OQ-AUTH-5:** Customer 2FA/TOTP — оё future?
- **OQ-AUTH-6:** Service/machine token (integration) — модел?
- **OQ-AUTH-7:** Admin force-logout корманди дигар — permission ва UX?

Assumption-ҳо (A-AUTH-1..4) → [../ASSUMPTIONS.md](../ASSUMPTIONS.md).

---

## 22. Acceptance (Меъёри қабул)

- [ ] Staff login (email/username+password) access+refresh медиҳад; TOTP flow кор мекунад.
- [ ] Customer phone+OTP login/register кор мекунад; OTP hash+TTL+attempts риоя.
- [ ] Refresh rotation: ҳар истифода R-и нав; кӯҳна `rotated`.
- [ ] Reuse detection: refresh-и `rotated` дубора → family revoke + `401 token_reuse_detected`.
- [ ] Logout/logout-all/session delete revoke мекунад; идемпотентӣ.
- [ ] `sessions` рӯйхат device/ip/last_seen нишон медиҳад.
- [ ] 2FA enroll бо QR + recovery codes; replay guard.
- [ ] Rate-limit ва lockout барои login/OTP/2FA фаъол.
- [ ] Access `company_id` дорад; `switch-company` контекстро иваз мекунад.
- [ ] Ҳама event дар `audit_log`; secret/password/OTP ҳеҷ гоҳ log нашуда.
- [ ] No user enumeration дар login ва OTP.

---

> Марбут: [authorization.md](./authorization.md) · [./errors.md](./errors.md) · [./endpoint-catalog.md](./endpoint-catalog.md) · [../02-product/user-roles.md](../02-product/user-roles.md) · [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · [../08-security/threat-model.md](../08-security/threat-model.md) · [../DECISIONS.md](../DECISIONS.md)
