# Accounts & Memberships — Домени идентификатсия ва узвият

> Домени пойгоҳии BuildHub Core, ки **кӣ** ба система дохил мешавад (`User` — global identity)
> ва **дар кадом ширкат бо кадом нақш** амал мекунад (`Membership` — user × company × role).
> Ин домен пойгоҳи ҳама AuthZ/tenant-scoping аст: бе `Membership`-и фаъол ягон
> дархости tenant-scoped иҷро намешавад.

- Терминология: [../GLOSSARY.md](../GLOSSARY.md)
- Assumptions: [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions: [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
- Decisions/ADR: [../DECISIONS.md](../DECISIONS.md) · [../14-decisions/](../14-decisions/)
- Домени ҳамҷавор: [./company-tenant.md](./companies.md) · [./rbac-roles-permissions.md](../02-product/permissions-matrix.md) · [./crm-leads-clients.md](./crm.md)

---

## 1. Purpose (Мақсад)

Ин домен идентификатсия ва узвиятро идора мекунад:

1. **User** — идентификатсияи ягонаи глобалӣ (global identity) дар тамоми платформа. Як шахс = як `User`, новобаста аз он ки дар чанд ширкат кор мекунад ё харид мекунад.
2. **Membership** — пайванди `User × Company × Role(s)` бо scope. Ин ягона объектест, ки ба `User` доступ ба маълумоти як `Company` (tenant) медиҳад.
3. **Invite flow** — ҷалби staff ва додани portal access ба customer.
4. **Authentication** — ду роҳи гуногун: **staff** (email/username + password + optional TOTP 2FA) ва **customer** (phone + OTP).
5. **Session/Device management** — JWT access+refresh бо rotation, идораи session-ҳо ва device-ҳо, revocation.
6. **Multi-company membership** — як `User` метавонад дар якчанд ширкат узв бошад (masalan, дар як ҷо staff, дар дигараш customer) ва байни онҳо гузарад (company switch).

Ин домен **RBAC-ро таъриф намекунад** — нақшҳо/permission-ҳо дар [./rbac-roles-permissions.md](../02-product/permissions-matrix.md) ва [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) зиндагӣ мекунанд. Ин ҷо танҳо **таъиноти** (assignment) нақш ба `Membership` идора мешавад.

## 2. Scope (Доира)

**Дар доира (MVP / Phase 1):**

- `User` global identity, credentials, verification.
- `Membership` (staff + customer), status lifecycle, role assignment link.
- `Invitation` — staff invite + customer portal access grant.
- Staff auth: email/username + password, optional TOTP 2FA.
- Customer auth: phone + OTP.
- `Session`/`Device` — refresh token rotation, revocation, device list.
- Company switch (гузариш байни tenant-ҳо).
- Super-admin platform identity (алоҳида, бо эҳтиёт).

**Берун аз доира (future — ҷудо нигоҳ дошта мешавад):**

- OAuth/SSO/SAML (Google, corporate IdP) — [../13-future/](../13-future/), Open Question.
- Passkeys/WebAuthn.
- SMS 2FA барои staff (ҳоло танҳо TOTP).
- Flutter mobile — ҳамин API-ро истифода мебарад, тағйири домен нест.
- Delegation/impersonation-и пурраи staff (танҳо super-admin break-glass дар MVP).

## 3. Actors (Иштирокчиён)

| Actor | Идентификатсия | Auth | Тавзеҳ |
|---|---|---|---|
| **Staff (кормандони ширкат)** | `User` + `Membership(member_type=staff)` | email/username + password (+TOTP) | Аз owner/admin то sales/accountant. Нақшҳо аз RBAC. |
| **Company Owner/Admin** | `Membership` бо нақши `owner`/`admin` | ҳамчун staff | Метавонад invite кунад, нақш таъин кунад, membership суспенд кунад. |
| **Customer (харидор)** | `User` + `Membership(member_type=customer)` + пайванд ба `Client` | phone + OTP | Танҳо ба Customer Portal-и ҳамон ширкат доступ дорад. |
| **Invitee** | ҳанӯз `User` нест ё ҳаст, вале `Membership` `invited` | — | Гиранда дар `Invitation`. |
| **Super-admin (platform staff)** | `User(is_platform_staff=true)` | staff-style + 2FA ҳатмӣ | Идораи платформа; **бе tenant membership**. Доступи cross-tenant = CRITICAL, break-glass + audit. |
| **System/Service** | service account / Celery | internal | Rotation, expiry, notification dispatch. |

## 4. Definitions (Таърифҳо)

Истилоҳоти зерин дар тамоми ҳуҷҷат қатъӣ истифода мешаванд (сарчашма: [../GLOSSARY.md](../GLOSSARY.md)):

- **User** — идентификатсияи глобалии платформа. **`company_id` НАДОРАД** (истисно аз қоидаи умумии tenant-scoping — ниг. §5, §14).
- **Membership** — сатри tenant-scoped (`company_id` дорад), ки `User`-ро ба `Company` бо нақш(ҳо) мепайвандад.
- **member_type** — `staff` ё `customer`. Дар доираи як ширкат як `User` як membership дорад, бо як `member_type`.
- **Invitation** — даъвати як бор истифодашаванда (single-use, expiring) барои ҳамроҳ шудан ба ширкат.
- **Session** — оилаи refresh token барои як device; воҳиди revocation.
- **Active company context** — `Company`-и ҷорӣ, ки дар access token коданда (encoded) шудааст ва tenant-scoping-ро муайян мекунад.
- **Client / Customer** — фарқ ҳатмист: `Client` = субъекти CRM (шахс/ташкилот), `Customer` = `Client`-е ки portal access гирифт (яъне `Membership(member_type=customer)` дорад). Ниг. [./crm-leads-clients.md](./crm.md).

## 5. Business rules (Қоидаҳои бизнес)

Сарчашмаи ягона: [../02-product/business-rules.md](../02-product/business-rules.md). Дар ин ҷо қоидаҳои хоси домен:

- **BR-ACC-01 — User global.** `User` глобалист ва `company_id` надорад. Доступ ба tenant танҳо тавассути `Membership`.
- **BR-ACC-02 — Як membership барои як (user, company).** `UNIQUE(user_id, company_id)`. Як шахс дар як ширкат ҳамзамон ҳам staff ҳам customer буда наметавонад (Open Question OQ-ACC-3 барои истисноҳо).
- **BR-ACC-03 — Multi-company.** Як `User` метавонад дар N ширкат membership дошта бошад. `member_type` дар ҳар кадом мустақил (staff дар A, customer дар B иҷозат аст).
- **BR-ACC-04 — Доступ = membership фаъол.** Ҳар дархости tenant-scoped `Membership.status = active`-ро талаб мекунад. `invited/suspended/revoked` → рад (`403 membership_inactive`).
- **BR-ACC-05 — Owner ягона ҳимоя.** Охирин `Membership` бо нақши `owner` дар ширкат **суспенд/revoke/downgrade** намешавад, то owner-и дигар таъин нашавад (`409 last_owner_protected`). Ниг. [./company-tenant.md](./companies.md).
- **BR-ACC-06 — Customer ⇄ Client.** `Membership(customer)` ҳатман `client_id` дорад, ки ба `Client`-и **ҳамон ширкат** ишора мекунад. Portal access танҳо баъд аз ин пайванд.
- **BR-ACC-07 — Invite бо ду роҳ.** Агар email/phone аллакай `User`-и глобалӣ дошта бошад → танҳо `Membership`-и нав; идентификатсияи мавҷуда бозистифода мешавад (credential нав талаб намешавад). Агар не → invite бо signup.
- **BR-ACC-08 — Верификатсия.** Staff бе `email_verified_at` метавонад login кунад, вале амалҳои ҳассос (invite кардани дигарон, тағйири нақш) верификатсияро талаб мекунанд (Assumption A-ACC-2). Customer бе `phone_verified_at` portal-ро истифода намебарад (OTP худ верификатсия аст).
- **BR-ACC-09 — Deactivation ≠ delete.** `User.is_active=false` ё `Membership.status=revoked` — маълумот нигоҳ дошта мешавад (append-only audit, ledger integrity). Hard-delete-и `User` дар MVP нест (GDPR-style erasure = Open Question OQ-ACC-5).
- **BR-ACC-10 — Тағйири password/2fa → revoke.** Ҳангоми тағйири password, reset, ё хомӯш кардани 2FA — **ҳамаи session-ҳои дигар** revoke мешаванд.
- **BR-ACC-11 — Super-admin ҷудо.** `is_platform_staff` ба ягон `Company` доступи оддӣ намедиҳад; cross-tenant дастрасӣ танҳо тавассути механизми break-glass-и алоҳида, ки ҳатман audit мешавад (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)).

## 6. Data model (Модели маълумот)

> Сарчашмаи ягонаи каталоги entity: [../05-data/entity-catalog.md](../05-data/entity-catalog.md).
> Invariant-ҳо: [../05-data/invariants.md](../05-data/invariants.md). Ин ҷо шакли кӯтоҳ барои фаҳмонидани архитектура.

### 6.1 `User` (global — БЕ `company_id`)

```
User
  id                uuid   PK
  email             citext UNIQUE NULL     # staff primary; case-insensitive
  email_verified_at timestamptz NULL
  phone             varchar(20) UNIQUE NULL # E.164; customer primary
  phone_verified_at timestamptz NULL
  username          citext UNIQUE NULL      # optional staff login
  full_name         varchar(255)
  password_hash     text NULL              # NULL барои customer-и танҳо-OTP
  is_active         boolean  DEFAULT true
  is_platform_staff boolean  DEFAULT false # super-admin
  locale            varchar(5) DEFAULT 'tg' # tg|ru
  totp_secret_enc   bytea NULL             # encrypted at rest
  totp_enabled_at   timestamptz NULL
  failed_login_count int DEFAULT 0
  locked_until      timestamptz NULL
  last_login_at     timestamptz NULL
  row_version       int DEFAULT 1          # optimistic locking
  created_at, updated_at
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
```

**Диққат:** `User` ягона entity дар MVP аст, ки tenant-scoped **нест**. Ин истисноест, ки бояд дар tenant-manager возеҳ ҳимоя шавад — `User` бо base manager-и tenant-scoped пурсиш намешавад (ниг. §14, §16).

### 6.2 `Membership` (tenant-scoped — `company_id` дорад)

```
Membership
  id            uuid PK
  user_id       uuid FK->User
  company_id    uuid FK->Company           # tenant scope
  member_type   enum(staff, customer)
  client_id     uuid FK->Client NULL       # ҳатмӣ агар member_type=customer
  status        enum(invited, active, suspended, revoked)
  is_primary    boolean DEFAULT false      # ширкати пешфарзи ин user
  invited_by    uuid FK->User NULL
  invited_at, activated_at, suspended_at, revoked_at  timestamptz NULL
  revoke_reason varchar(255) NULL
  permission_version int DEFAULT 1         # cache-busting барои resolved perms
  row_version   int DEFAULT 1
  created_at, updated_at
  UNIQUE (user_id, company_id)             # BR-ACC-02
  CHECK (member_type <> 'customer' OR client_id IS NOT NULL)  # BR-ACC-06
```

### 6.3 `MembershipRole` (таъиноти нақш + scope)

```
MembershipRole
  id            uuid PK
  membership_id uuid FK->Membership
  company_id    uuid FK->Company           # denormalized tenant guard
  role_id       uuid FK->Role              # company-scoped role, ниг. RBAC doc
  scope_type    enum(company, branch, project, own)
  scope_id      uuid NULL                  # branch/project id; NULL барои company/own
  granted_by    uuid FK->User NULL
  granted_at    timestamptz
  UNIQUE (membership_id, role_id, scope_type, scope_id)
```

`scope_type`/`scope_id` model-и RBAC scope-ро амалӣ мекунад (company / branch / project / own-record). Таъриф: [../02-product/user-roles.md](../02-product/user-roles.md).

### 6.4 `Invitation`

```
Invitation
  id            uuid PK
  company_id    uuid FK->Company           # tenant scope
  member_type   enum(staff, customer)
  channel       enum(email, phone)
  email         citext NULL
  phone         varchar(20) NULL
  client_id     uuid FK->Client NULL       # барои customer invite
  intended_roles jsonb                     # [{role_id, scope_type, scope_id}]
  token_hash    text                       # hash(token) — plaintext ҳеҷ гоҳ нигоҳ дошта намешавад
  status        enum(pending, accepted, expired, revoked)
  invited_by    uuid FK->User
  expires_at    timestamptz
  accepted_at, revoked_at timestamptz NULL
  accepted_user_id uuid FK->User NULL
  resend_count  int DEFAULT 0
  last_sent_at  timestamptz
  created_at, updated_at
  CHECK ((channel='email' AND email IS NOT NULL) OR (channel='phone' AND phone IS NOT NULL))
```

### 6.5 `Session` (device / refresh family — БЕ `company_id`)

```
Session
  id                uuid PK                # = session_id in JWT
  user_id           uuid FK->User          # global; session байни company-ҳо тақсим мешавад
  refresh_token_hash text                  # hash(current refresh); rotation onward
  auth_method       enum(password, otp)
  device_label      varchar(120) NULL      # "Chrome / Windows", user-editable
  user_agent        text NULL
  ip_created        inet NULL
  ip_last_seen      inet NULL
  created_at        timestamptz
  last_used_at      timestamptz
  idle_expires_at   timestamptz            # sliding (masalan +14 рӯз аз last_used)
  absolute_expires_at timestamptz          # hard cap (masalan +90 рӯз)
  revoked_at        timestamptz NULL
  revoke_reason     enum(logout, logout_all, password_change, admin_revoke,
                         reuse_detected, expired) NULL
```

**Session-и global** аст (company_id надорад), зеро як device метавонад байни ширкатҳо гузарад (company switch). Access token company-scoped аст, вале refresh/session не. Ниг. §7.5.

### 6.6 `OtpChallenge` (customer OTP + phone verify)

```
OtpChallenge
  id           uuid PK
  phone        varchar(20)
  purpose      enum(login, portal_grant, phone_verify, password_reset)
  code_hash    text                        # hash(6-digit)
  attempts     int DEFAULT 0
  max_attempts int DEFAULT 5
  expires_at   timestamptz                 # masalan +5 дақиқа
  consumed_at  timestamptz NULL
  created_at
```

### 6.7 Муносибатҳо (кӯтоҳ)

```
User 1───* Membership *───1 Company
Membership 1───* MembershipRole *───1 Role
Membership(customer) *───1 Client
User 1───* Session
Company 1───* Invitation
```

## 7. Workflows (Ҷараёнҳо)

### 7.1 Staff invite (даъвати корманд)

1. Admin бо permission `users.invite` дар active company `Invitation` месозад: `email`, `intended_roles[]`, scope.
2. Система бо `email` (normalized, lowercase) `User`-и мавҷударо мекобад:
   - **User мавҷуд** → `Invitation(status=pending)` + in-app + email notification "Шумо ба ширкати X даъват шудед". Credential нав талаб намешавад.
   - **User нест** → `Invitation` бо token; email бо линки signup: `.../invite/accept?token=…`.
3. Дедупликатсия: агар `pending` invitation ба ҳамон (company, email) бошад → invite нав насоз, `resend` кун (`resend_count++`, cooldown).
4. **Accept:**
   - Мавҷуд: invitee (login-шуда) invite-ро қабул мекунад → `Membership(status=active)`, `MembershipRole` аз `intended_roles`.
   - Нав: invitee password (+optional TOTP) мегузорад → `User` сохта мешавад, `email_verified_at=now` (token = верификатсия), `Membership(active)`.
5. `Invitation.status=accepted`, `accepted_user_id`, `accepted_at`.
6. Events: `membership.invited` → `membership.accepted`/`membership.activated`. Audit сабт мешавад.

**State-и invitation:**

| Аз \ Ба | accepted | expired | revoked |
|---|---|---|---|
| **pending** | invitee token-и дурустро истифода бурд | `expires_at` гузашт (Celery Beat) | admin бекор кард |

### 7.2 Customer portal grant (додани доступи портал)

Customer худ ба худ signup намекунад — доступ аз тарафи ширкат дода мешавад:

1. Trigger: `Booking` ё `Contract` барои як `Client` (ниг. [./crm-leads-clients.md](./crm.md)). Staff бо `customers.grant_portal` (ё сиёсати худкор) portal access медиҳад.
2. Система бо `Client.phone` `User`-ро мекобад/месозад (global).
3. `Membership(member_type=customer, client_id=…, status=active)` бо нақши система-и `customer`.
4. SMS ба customer: линк/дархости portal + аввалин OTP login. `Invitation(channel=phone, member_type=customer)` метавонад сабти онро нигоҳ дорад (barои audit/resend).
5. Customer тавассути phone + OTP дохил мешавад (§7.4).

### 7.3 Staff login (email/username + password + optional TOTP)

```
POST /api/v1/auth/staff/login  { identifier, password }
  → агар totp_enabled: 200 { challenge_token, requires_2fa: true }
  → вагарна: 200 { access, refresh, memberships[], active_company }

POST /api/v1/auth/staff/2fa    { challenge_token, totp_code }
  → 200 { access, refresh, memberships[], active_company }
```

- `identifier` = email ё username.
- Ноком: `failed_login_count++`; баъд аз ҳадд (masalan 10) → `locked_until` (exponential backoff). Ҷавоб ҳамеша умумӣ: `401 invalid_credentials` (enumeration-ро пешгирӣ мекунад).
- `active_company`: агар як membership → ҳамон; агар зиёд → `is_primary` ё талаби интихоб (company switch).

### 7.4 Customer login (phone + OTP)

```
POST /api/v1/auth/customer/otp/request { phone }
  → 200 { sent: true }   # ҲАМЕША 200 (anti-enumeration), новобаста аз мавҷудияти user

POST /api/v1/auth/customer/otp/verify  { phone, code }
  → 200 { access, refresh, memberships[], active_company }
  → 400 otp_invalid | 429 otp_rate_limited
```

- OTP: 6 рақам, TTL ~5 дақиқа, `max_attempts=5`, rate-limit аз рӯи phone + IP.
- Баъди verify: `phone_verified_at=now`. Агар customer дар якчанд ширкат membership дошта бошад → интихоб/switch.

### 7.5 Token model, refresh rotation, company switch

- **Access token (JWT, кӯтоҳмуддат ~15 дақ):** claims —
  `sub=user_id`, `sid=session_id`, `mid=membership_id`, `cid=company_id`,
  `mt=member_type`, `pv=permission_version`, `iat`, `exp`, `jti`, `typ=access`.
  Company-scoped: `cid`/`mid` tenant context-ро муайян мекунанд.
- **Refresh token (~14 рӯз sliding, ~90 рӯз absolute):** ба `Session` вобаста, **company-scoped НЕСТ**.

```
POST /api/v1/auth/token/refresh   { refresh }
  → 200 { access, refresh }   # rotation: refresh кӯҳна беэътибор, нав дода мешавад
```

- **Reuse detection:** агар refresh-и аллакай истифодашуда (rotated) дубора пешниҳод шавад → session compromised → тамоми `Session` revoke (`reuse_detected`) + alert. Ниг. §13, §14.

**Company switch (гузариш байни tenant-ҳо):**

```
POST /api/v1/auth/switch-company  { company_id }   # auth талаб
  → verify Membership(user, company_id).status=active
  → 200 { access }   # access-и нав бо cid/mid-и нав; refresh ТАҒЙИР намеёбад
```

Switch фақат access token-и навро аз ҳамон session мезанад. Ин multi-company-ро арзон ва бехатар мекунад: session ягона, context иваз мешавад.

**State-и membership:**

| Аз \ Ба | active | suspended | revoked |
|---|---|---|---|
| **invited** | accept (§7.1) | — | admin бекор / expire |
| **active** | — | admin суспенд (BR-ACC-05 ҳимоя) | admin хориҷ (BR-ACC-05) |
| **suspended** | admin барқарор | — | admin хориҷ |
| **revoked** | (нав invite = membership-и нав) | — | — |

Сарчашмаи ягонаи гузаришҳо: [../05-data/status-transitions.md](../05-data/status-transitions.md).

## 8. Permissions (Иҷозатҳо)

Формати permission: `"domain.action"`. Сарчашма: [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission | Тавзеҳ | Scope-и маъмул |
|---|---|---|
| `users.view` | дидани рӯйхати корманд/membership | company/branch |
| `users.invite` | сохтани staff invitation | company |
| `memberships.assign_role` | таъин/тағйири нақш ба membership | company |
| `memberships.suspend` | суспенд/барқарор кардани membership | company |
| `memberships.revoke` | хориҷ кардани membership | company |
| `customers.grant_portal` | додани portal access ба Client | company/branch |
| `sessions.view` | дидани session/device-и корбар | own / company (admin) |
| `sessions.revoke` | revoke кардани session-и дигарон | company (admin) |
| `platform.impersonate` | super-admin break-glass | platform (audited) |

- Ҳар корбар session-ҳои **худро** бе permission-и иловагӣ мебинад ва revoke мекунад (`own` scope).
- `memberships.assign_role` наметавонад нақше диҳад, ки худи додашаванда надорад (**no privilege escalation** — ниг. §14).

## 9. API considerations (Мулоҳизаҳои API)

Сарчашмаи ягонаи endpoint-ҳо: [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md). Хатоҳо: [../06-api/errors.md](../06-api/errors.md).

Гурӯҳҳои асосӣ (нусхаи `/api/v1/`):

- `POST /auth/staff/login`, `/auth/staff/2fa`
- `POST /auth/customer/otp/request`, `/auth/customer/otp/verify`
- `POST /auth/token/refresh`, `POST /auth/logout`, `POST /auth/logout-all`
- `POST /auth/switch-company`
- `GET  /me` — `User` + memberships + active context
- `GET/PATCH /me/profile`, `POST /me/2fa/enable|verify|disable`
- `GET /me/sessions`, `DELETE /me/sessions/{id}`
- `POST /companies/{cid}/invitations`, `GET …`, `POST …/{id}/resend`, `DELETE …/{id}`
- `POST /invitations/accept` (token-based, unauthenticated barои staff нав)
- `GET/PATCH /companies/{cid}/memberships/{id}`, role assign/suspend/revoke sub-resources.

Стандартҳо (аз shared context):
- **Unified error envelope** барои ҳама (masalan `invalid_credentials`, `otp_rate_limited`, `membership_inactive`, `last_owner_protected`).
- **Idempotency-Key** барои `POST /invitations` ва `otp/request` (repeatable, то дубора-фиристодан пешгирӣ шавад).
- **Cursor/page pagination** барои рӯйхати membership/session.
- **drf-spectacular** OpenAPI schema.
- Rate-limit: login, `otp/request`, `otp/verify`, `token/refresh` — қатъӣ (ниг. §14).

## 10. Events (Ҳодисаҳои домен)

Domain events тавассути service layer нашр мешаванд (cross-domain interaction фақат ҳамин тавр — direct ORM reach-in манъ). Сарчашма: [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · realtime: [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Вақти нашр | Consumer-и намунавӣ |
|---|---|---|
| `user.registered` | User-и нав сохта шуд | analytics, welcome notification |
| `membership.invited` | Invitation сохта шуд | notification (email/sms) |
| `membership.accepted` | invitee қабул кард | notification ба inviter |
| `membership.activated` | status→active | audit, dashboard counters |
| `membership.role_changed` | MembershipRole тағйир | `permission_version++`, cache bust |
| `membership.suspended` / `membership.revoked` | status тағйир | session revoke, notification |
| `customer.portal_granted` | customer membership | SMS invite, portal onboarding |
| `auth.login_succeeded` / `auth.login_failed` | login | security monitoring, audit |
| `session.created` / `session.revoked` | session lifecycle | device list realtime update |
| `auth.2fa_enabled` / `auth.2fa_disabled` | TOTP тағйир | audit, session revoke (BR-ACC-10) |

Notification-и мушаххас: [../02-product/notification-matrix.md](../02-product/notification-matrix.md).

## 11. Validation (Валидатсия)

- **email:** RFC-ҳамоҳанг, lowercase-normalized, `citext` unique. Plus-addressing (`a+x@`) чун email-и алоҳида ҳисоб мешавад (Assumption A-ACC-1).
- **phone:** E.164 (`+992…`), normalized пеш аз save; unique.
- **username:** `^[a-zA-Z0-9_.]{3,32}$`, case-insensitive unique.
- **password policy:** ≥10 char, зидди top-breached list; hashing = Argon2id (Assumption A-ACC-3). Ҳеҷ гоҳ plaintext.
- **TOTP:** RFC 6238, 30s step, ±1 window; recovery codes (one-time, hashed).
- **OTP:** 6 рақам, TTL 5 дақ, `max_attempts=5`, дар verify constant-time муқоиса.
- **Invitation token:** ≥256-bit random, танҳо hash нигоҳ дошта мешавад, single-use, `expires_at` (masalan 7 рӯз).
- **member_type=customer ⇒ client_id NOT NULL** ва `Client.company_id = Membership.company_id` (invariant, [../05-data/invariants.md](../05-data/invariants.md)).
- **UNIQUE(user_id, company_id)** дар DB-level (на танҳо application).

## 12. Edge cases (Ҳолатҳои сарҳадӣ)

- **Email аллакай User дар ширкати дигар:** идентификатсияи мавҷуд бозистифода, танҳо membership нав (BR-ACC-07). Credential-и дуюм насоз.
- **Одам ҳам staff ҳам customer (ширкатҳои гуногун):** иҷозат — `member_type` per-membership (BR-ACC-03). Дар як ширкат ҳамзамон не (OQ-ACC-3).
- **Invitee пеш аз accept аз ширкат дигар invite шуд:** ду invitation-и мустақил, ду membership.
- **User бе ягон membership-и фаъол:** login мешавад, вале `active_company` холӣ — экрани "шумо дар ягон ширкат узв нестед" (customer-и хориҷшуда, staff-и revoke-шуда).
- **Охирин owner-ро суспенд/revoke:** блок (`409 last_owner_protected`, BR-ACC-05).
- **Phone-и customer баъдтар staff мешавад:** ҳамон `User`, membership-и нав; auth-и password илова карда мешавад (password_hash пур мешавад).
- **Invite ба email-е, ки аллакай `pending` дорад:** resend, invite-и такрорӣ насоз.
- **Accept-и invitation-и expired/revoked:** `410 invitation_expired` / `409 invitation_revoked`.
- **Company switch ба ширкате, ки membership суспенд шуд:** рад (`403 membership_inactive`), ҳатто агар access token-и кӯҳна ҳанӯз expire нашуда бошад (permission_version/status дар refresh/switch тафтиш).
- **Ду device ҳамзамон refresh мекунанд:** rotation бояд race-safe бошад (ниг. §13).
- **Customer OTP request дар loop (abuse):** rate-limit + captcha-fallback (Open Question OQ-ACC-4).

## 13. Failure scenarios (Сенарияҳои нокомӣ)

| Сенария | Рафтор / Митигатсия |
|---|---|
| **SMS provider afтод** (OTP нарасид) | `otp/request` идемпотент; retry бо cooldown; `sent:true` ба клиент баргардонида мешавад (анти-enumeration), вале дохилӣ alert. Fallback provider = future. |
| **Email provider афтод** (invite нарасид) | Invitation дар DB боқӣ; `resend` дастӣ; Celery retry бо backoff. |
| **Refresh token reuse (дуздӣ)** | Reuse detection → тамоми `Session` revoke (`reuse_detected`) + security event + email ба соҳиб. |
| **Race дар accept-и invitation** | `UPDATE … WHERE status='pending'` бо row lock (`SELECT FOR UPDATE`); дуюмаш `409`. |
| **Race дар token refresh (ду tab)** | Rotation бо atomic compare-and-swap аз рӯи `refresh_token_hash`; grace-window кӯтоҳ то tab-и қонунӣ нашиканад (Assumption A-ACC-4). |
| **Redis (session/otp store) афтод** | OTP/rate-limit degrade; login/refresh метавонад муваққатан рад шавад — fail-closed барои амният. Ниг. §16. |
| **JWT signing key compromise** | Key rotation (kid claim), revoke-all; ниг. [../08-security/threat-model.md](../08-security/threat-model.md). |
| **Concurrent role change ҳангоми дархост** | `permission_version` дар membership; access token-и кӯҳна permission-и кӯҳна дорад то refresh/switch — TTL кӯтоҳ ин равзанаро маҳдуд мекунад. |

## 14. Security (Амният)

Сарчашмаи ягонаи таҳдидҳо: [../08-security/threat-model.md](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL).** `User`/`Session` глобаланд ва бо tenant base-manager пурсида намешаванд; ҳама дигар пурсиш аз `active_company` (cid дар JWT) scope мешавад. Cross-tenant reach = CRITICAL bug. Membership status/permission_version дар ҳар дархост тафтиш (ё кэши кӯтоҳмуддат).
- **No privilege escalation.** `memberships.assign_role` наметавонад нақше диҳад, ки додашаванда надорад; `owner` нақшро танҳо `owner` таъин мекунад.
- **Password:** Argon2id (A-ACC-3), pepper аз secret store; ҳеҷ гоҳ дар audit/log.
- **2FA:** TOTP + recovery codes; super-admin-ро 2FA **ҳатмӣ** (BR-ACC-11).
- **Token:** access кӯтоҳмуддат; refresh rotation + reuse detection; signing = RS256 (Assumption A-ACC-5) бо `kid` барои rotation. Revocation тавассути `Session` (Redis lookup барои revoked `sid`).
- **Anti-enumeration:** login/otp/invite ҳама ҷавоби умумӣ; timing-safe муқоиса.
- **Rate limiting & lockout:** login, otp/request+verify, token/refresh, invite — per identity + per IP; exponential backoff + `locked_until`.
- **Session revoke triggers:** password change/reset, 2FA disable, membership revoke/suspend, reuse detection (BR-ACC-10).
- **Super-admin/impersonation:** break-glass, кӯтоҳмуддат, ҳатман `audit_log` бо `reason`; alert ба security. Дар MVP маҳдуд.
- **Transport:** TLS-only; JWT дар `Authorization: Bearer`. Агар cookie-based session илова шавад → CSRF ҳимоя (Open Question OQ-ACC-6).
- **PII:** phone/email — маълумоти шахсӣ; log-ҳо mask мекунанд; `totp_secret` encrypted at rest.

## 15. Audit (Аудит)

Ҳама амали ҳассос ба **append-only `audit_log`** сабт мешавад (сохтор: actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source). Ниг. [../05-data/entity-catalog.md](../05-data/entity-catalog.md).

Амалҳои ҳатман сабтшаванда:
- `invitation.created/resent/accepted/revoked/expired`
- `membership.activated/role_changed/suspended/revoked` (бо `old`/`new` нақшҳо + `reason`)
- `auth.login_succeeded/failed`, `auth.2fa_enabled/disabled`, `auth.password_changed/reset`
- `session.created/revoked` (бо `revoke_reason`)
- `company.switched` (актор + аз/ба `company_id`)
- `platform.impersonation_started/ended` (super-admin, реквизит `reason`)

Login-и ноком ва OTP-и ноком сабт мешаванд (бе плейнтексти credential). `audit_log` дар домени actor **на** customer — actor-и глобалӣ (user_id) + company context.

## 16. Performance (Кор­оии система)

- **Membership lookup дар ҳар дархост:** index `(user_id, company_id)` unique + index `(company_id, status)`. `active_company` аз JWT меояд, membership бо як lookup.
- **Permission resolution:** нақш/permission-ҳо аз рӯи `permission_version` кэш мешаванд (Redis, TTL кӯтоҳ); `membership.role_changed` version-ро зиёд мекунад → кэш bust. Access token TTL кӯтоҳ ин консистентиро таъмин мекунад.
- **Session revocation check:** сиёсати denylist — танҳо `sid`-ҳои revoke-шуда дар Redis (кам), на allowlist барои ҳар token. JWT stateless verify + як Redis `EXISTS` барои revoked sid.
- **OTP/rate-limit:** Redis counter-ҳо бо TTL. Redis афтад → fail-closed (§13).
- **User global table:** метавонад калон шавад; index аз рӯи `email`/`phone`/`username`. Пурсиши cross-tenant-и рӯйхати корбар **манъ** — ҳамеша аз membership.
- **N+1 дар `/me`:** memberships + roles бо `select_related`/`prefetch_related` дар service layer.

## 17. Testing (Тестгузаронӣ)

Стратегияи умумӣ: [../11-quality/](../11-quality/). Ҳолатҳои калидӣ:

- **Isolation:** корбари ширкати A ба маълумоти ширкати B дастрасӣ надорад; company switch context-ро дуруст иваз мекунад; access token-и company A ба resource-и company B → `403`.
- **Multi-company:** як user, staff дар A + customer дар B; switch; permission-и дуруст дар ҳар context.
- **Invite:** email-и нав vs мавҷуд; expired/revoked accept; resend cooldown; дедупликатсия; race дар accept.
- **Auth:** password + TOTP happy path; lockout баъди N ноком; anti-enumeration (ҷавоби якхела); OTP TTL/attempts/rate-limit.
- **Token:** refresh rotation; reuse detection → session revoke; logout / logout-all; password change → revoke.
- **Business rules:** last-owner protection; customer бе client_id рад; UNIQUE(user, company).
- **Security regression:** privilege escalation дар assign_role; audit сабт барои ҳар амал.

## 18. Risks (Хатарҳо)

Ҳар қарор бо rationale/trade-off/risk/alternative:

- **Қарор: User global (як идентификатсия).**
  - *Rationale:* multi-company бидуни дубликати идентификатсия; UX-и ягона; SSO-и оянда осон.
  - *Trade-off:* `User` истисно аз tenant-scoping → эҳтиёти иловагӣ.
  - *Risk:* агар tenant-manager иштибоҳан ба `User` татбиқ шавад — bug; email-и умумӣ маънои "як шахс" не (одамони гуногун email-и якхела не, вале аз даст рафтани email → бозистифода). **Митигатсия:** тестҳои isolation, code-review қоидаи "User бе company_id".
  - *Alternative:* User-и per-tenant (рад — дубликат, multi-company мушкил).

- **Қарор: Membership ягона бо `member_type` discriminator (staff+customer).**
  - *Rationale:* як механизми доступ/audit; кам table.
  - *Trade-off:* сатрҳои шартӣ (`client_id` танҳо барои customer).
  - *Risk:* омехтани мантиқи staff/customer. **Митигатсия:** service layer-и ҷудо, CHECK constraint.
  - *Alternative:* ду table (`StaffMembership`/`CustomerAccount`) — дубликати session/switch мантиқ (рад дар MVP; ниг. OQ-ACC-3).

- **Қарор: Refresh session-scoped, access company-scoped.**
  - *Rationale:* company switch арзон (танҳо access нав); session ягона барои device.
  - *Trade-off:* access token status-и кӯҳна то TTL нигоҳ дорад.
  - *Risk:* равзанаи permission-и кӯҳна. **Митигатсия:** TTL кӯтоҳ + `permission_version`.
  - *Alternative:* refresh company-scoped (рад — switch = login-и пурра, UX бад).

- **Қарор: Super-admin ҷудо аз tenant membership.**
  - *Risk:* break-glass сӯиистифода. **Митигатсия:** 2FA ҳатмӣ, audit, alert, доираи маҳдуд.

## 19. Open questions (Саволҳои кушода)

Сарчашма: [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

- **OQ-ACC-1:** SSO/OAuth (Google/corporate) кай ва чӣ гуна ба `User` global пайваст мешавад? (future)
- **OQ-ACC-2:** Оё staff-ро SMS/email 2FA-и иловагӣ лозим аст, ё танҳо TOTP кофист?
- **OQ-ACC-3:** Оё як шахс дар як ширкат ҳам staff ҳам customer шуда метавонад (ду membership бо `member_type` фарқ, вопеки BR-ACC-02)?
- **OQ-ACC-4:** Захираи анти-abuse барои OTP request (captcha/proof-of-work) — оё ва кай?
- **OQ-ACC-5:** GDPR-style "right to erasure" бо append-only audit ва ledger-integrity чӣ гуна ҳамоҳанг мешавад?
- **OQ-ACC-6:** Cookie-based session барои web (CSRF) ё танҳо Bearer header?
- **OQ-ACC-7:** Idle/absolute session TTL-ҳои мушаххас (14/90 рӯз — placeholder).

## 20. Assumptions (Фарзияҳо)

Сарчашма: [../ASSUMPTIONS.md](../ASSUMPTIONS.md). (Ин факт нестанд — тасдиқ талаб.)

- **A-ACC-1:** Email plus-addressing чун идентификатори алоҳида; normalize = lowercase + trim, бе plus-stripping.
- **A-ACC-2:** Staff бе `email_verified_at` login мешавад, вале амалҳои ҳассос верификатсия талаб.
- **A-ACC-3:** Password hashing = Argon2id.
- **A-ACC-4:** Refresh rotation grace-window ~10s барои race-и ду tab.
- **A-ACC-5:** JWT signing = RS256 бо `kid` rotation.
- **A-ACC-6:** OTP = 6 рақам, TTL 5 дақ, 5 кӯшиш; refresh idle 14 / absolute 90 рӯз.

## 21. Acceptance criteria (Меъёрҳои қабул)

- [ ] `User` global бе `company_id`; DB constraint `email OR phone NOT NULL`.
- [ ] `UNIQUE(user_id, company_id)` дар DB-level татбиқ.
- [ ] `member_type=customer` бе `client_id` (ҳамон company) рад мешавад.
- [ ] Staff invite: email-и нав → signup+membership; email-и мавҷуд → membership-и танҳо.
- [ ] Invitation single-use, expiring; expired/revoked accept → хатои дуруст.
- [ ] Staff login password+TOTP; lockout баъди N ноком; ҷавоби anti-enumeration.
- [ ] Customer login phone+OTP; TTL/attempts/rate-limit амал мекунанд.
- [ ] Refresh rotation + reuse detection → тамоми session revoke.
- [ ] Company switch access-и нав бо `cid/mid`-и нав мезанад, refresh тағйир намеёбад; membership суспенд → switch рад.
- [ ] Password change/2FA disable/membership revoke → session-ҳои дигар revoke.
- [ ] Last-owner protection амал мекунад.
- [ ] Ҳар амали ҳассос дар `audit_log` бо actor/company/reason/request_id.
- [ ] Tenant isolation тест: корбари A ба маълумоти B дастрасӣ надорад.

---

*Файлҳои алоқаманд:* [./company-tenant.md](./companies.md) · [./rbac-roles-permissions.md](../02-product/permissions-matrix.md) · [./crm-leads-clients.md](./crm.md) · [../02-product/user-roles.md](../02-product/user-roles.md) · [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · [../05-data/status-transitions.md](../05-data/status-transitions.md) · [../05-data/invariants.md](../05-data/invariants.md) · [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · [../06-api/errors.md](../06-api/errors.md) · [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · [../08-security/threat-model.md](../08-security/threat-model.md)
