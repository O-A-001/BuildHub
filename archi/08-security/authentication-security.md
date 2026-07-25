# BuildHub — Authentication Security (Амнияти аутентификатсия)

> **Security-документ.** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс ҷое ки фоиданок.
> Ин ҳуҷҷат **амнияти механизми аутентификатсия**-ро муайян мекунад — attack surface, controls, rate-limit, lockout, JWT/refresh security, OTP hardening. Механизми функсионалӣ (login flow, endpoint-ҳо, token lifetime) → [../06-api/authentication.md](../06-api/authentication.md).
>
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Қарорҳо → [../DECISIONS.md](../DECISIONS.md) · Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open Questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Таҳдидҳо → [./threat-model.md](./threat-model.md) *(планшуда)* · AuthZ security → [./authorization-security.md](./authorization-security.md) · Audit → [./audit-policy.md](./audit-policy.md) · Errors → [../06-api/errors.md](../06-api/errors.md).

---

## 1. Purpose (Мақсад)

Муайян кардани **security controls**-и қабати аутентификатсия, то ки ба ин ҳамлаҳо муқобилат карда шавад:

- **credential stuffing / password spraying** (санҷиши миллионҳо парол/логин аз базаҳои дуздидашуда);
- **brute-force** ба password, TOTP ва OTP;
- **OTP interception / guessing / flooding** (SMS-и харҷи пул, SIM-swap);
- **JWT forgery, tampering, algorithm confusion (`alg=none`)**;
- **refresh token theft ва replay** (reuse);
- **session fixation / hijacking**;
- **account enumeration** (кашфи он ки кадом email/phone сабт шудааст);
- **suspicious / anomalous login** (география, device, impossible travel).

Ҳадаф: developer тавонад ин controls-ро **дуруст ва бидуни тахмини хатарнок** татбиқ кунад. Ин ҷо матни source-of-truth барои **параметрҳои амниятӣ** (лимитҳо, expiry, attempts) аст.

---

## 2. Scope (Ҳудуд)

**Дар доира:**
- OTP security (rate-limit, expiry, attempts, no-leakage, SIM-swap mitigation).
- Password policy (сохт, hashing, breach-check, reset security).
- 2FA / TOTP security (enrollment, verify, recovery codes, replay).
- JWT security (algorithm, claims, signing key, validation).
- Refresh rotation + reuse detection (token family invalidation).
- Session ва device management security.
- Account lockout ва brute-force throttling.
- Suspicious login detection ва response.

**Берун аз доира (link):**
- Функсионалии flow/endpoint/token-shape → [../06-api/authentication.md](../06-api/authentication.md).
- Permission enforcement, IDOR, tenant → [./authorization-security.md](./authorization-security.md), [./tenant-isolation-security.md](./tenant-isolation-security.md).
- SMS/email provider ва notification → [../02-product/notification-matrix.md](../02-product/notification-matrix.md).
- Data protection дар rest/transit → [./data-protection.md](./data-protection.md).
- Incident handling → [./incident-response.md](./incident-response.md).

---

## 3. Actors (Актёрон)

| Actor | Auth-механизм | 2FA | Attack surface асосӣ |
| --- | --- | --- | --- |
| **Staff** (корманди Company) | `email`/`username` + `password` | TOTP ихтиёрӣ | credential stuffing, brute-force, phishing |
| **Customer** (харидори portal) | `phone` + `OTP` (бе парол) | — (OTP худаш дуфактора нест) | OTP flooding/guessing, SIM-swap, enumeration |
| **super_admin / platform support** | staff-flow + **TOTP ҳатмӣ** | ҳатмӣ | targeted, priv-escalation, session theft |
| **Machine / service** (Celery, webhook) | service token / signed | — | key leakage, replay |
| **Attacker** | — | — | ҳамаи болотар |

Роль/scope-и пурра → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 4. Definitions (Таърифҳо)

- **OTP (One-Time Password)** — коди 6-рақамаи яквақтаина, ки ба `phone` ирсол мешавад (SMS); барои customer login.
- **TOTP (Time-based OTP)** — коди RFC 6238 аз authenticator app (Google Authenticator ва ғ.); барои staff 2FA.
- **Recovery code (код-и барқарорсозӣ)** — коди яквақтаинаи ботамдид барои дастрасӣ ҳангоми гумшудани TOTP device.
- **Token family (оилаи токен)** — занҷири refresh token-ҳое, ки аз як login-и ибтидоӣ ба воситаи rotation ба вуҷуд омадаанд; ҳамаашон бо як `family_id` алоқаманд.
- **Reuse detection** — муайян кардани истифодаи такрории refresh token-и аллакай rotate-шуда → аломати дуздӣ.
- **Enumeration** — истихроҷи маълумот дар бораи мавҷудияти ҳисоб аз рӯи фарқи ҷавоб/вақт.
- **Impossible travel** — ду login аз ду ҷои ҷуғрофӣ, ки дар вақти байнашон физикӣ имконнопазир аст.

---

## 5. Business rules (Қоидаҳои амниятӣ — ҳатмӣ)

> Ин қоидаҳо **MUST**-и амниятианд. Вайроншавии ҳар яке = security finding.

1. **BR-AUTH-SEC-1 (no leakage).** Ягон ҷавоби login/OTP/reset **набояд** фош кунад, ки email/phone сабт шудааст ё не. Ҷавоб ва вақти ҷавоб бояд якхела бошанд (constant-response).
2. **BR-AUTH-SEC-2 (hashing).** Парол ҳамеша бо **Argon2id** (ё Django `PBKDF2` ҳамчун fallback) hash мешавад; plaintext ҳеҷ гоҳ log/store намешавад.
3. **BR-AUTH-SEC-3 (OTP one-shot).** OTP пас аз як санҷиши муваффақ **дарҳол** invalidate мешавад; такрор кор намекунад.
4. **BR-AUTH-SEC-4 (rotation).** Ҳар истифодаи refresh token онро rotate мекунад; токен-и кӯҳна дарҳол blacklist.
5. **BR-AUTH-SEC-5 (reuse → kill family).** Истифодаи токен-и аллакай rotate-шуда → тамоми **token family** invalidate + security event + огоҳии корбар.
6. **BR-AUTH-SEC-6 (alg pinning).** JWT танҳо бо алгоритми муайяншуда қабул мешавад (`alg=none` ва algorithm-confusion **манъ**).
7. **BR-AUTH-SEC-7 (lockout).** Пас аз ҳадди муайяни кӯшишҳои нобарор → lockout бо exponential backoff; lockout per-account **ва** per-IP.
8. **BR-AUTH-SEC-8 (2FA mandatory for platform).** super_admin/support бе TOTP наметавонанд login кунанд.
9. **BR-AUTH-SEC-9 (audit).** Ҳар воқеаи муҳими auth (login ok/fail, lockout, reuse, 2FA enable/disable, password change) ба [audit_log](./audit-policy.md) сабт мешавад.

---

## 6. OTP security (Customer phone + OTP)

Механизми flow → [../06-api/authentication.md](../06-api/authentication.md#8-customer-phone--otp). Ин ҷо **танҳо controls**.

### 6.1 Параметрҳо (source of truth)

| Параметр | Қиммат | Rationale |
| --- | --- | --- |
| OTP length | **6 рақам** | 10^6 фазо; бо attempts=5 эҳтимоли тахмин ≈ 5·10⁻⁶ |
| OTP expiry (TTL) | **5 дақиқа** (300s) | тавозуни UX/security; кӯтоҳтар аз SMS-latency безобита |
| Max verify attempts / code | **5** | пас аз он код invalidate |
| Resend cooldown | **60 сония** | зидди SMS-flooding |
| Max sends / phone / соат | **5** | зидди харҷи пул ва DoS |
| Max sends / phone / рӯз | **15** | ҳудуди мутлақ |
| Max sends / IP / соат | **20** | зидди flooding аз як манбаъ |
| Storage | **Redis, hashed** | код ҳамчун `hash(code+pepper)`, TTL=expiry |

### 6.2 Қоидаҳои амниятии OTP

- **Hashing дар storage.** Худи код дар Redis plaintext нигоҳ дошта **намешавад** — танҳо `HMAC-SHA256(code, server_pepper)`. Rationale: агар Redis dump кашида шавад, код фош намешавад. Trade-off: муқоиса дар server-side; risk: pepper leak → mitigation: pepper дар secret manager, ротатсия. Alternative: plaintext дар Redis бо TTL кӯтоҳ — рад шуд (агар snapshot гирифта шавад, ҳама OTP-и фаъол фош).
- **Constant-time compare.** Муқоисаи код бо `hmac.compare_digest` — зидди timing attack.
- **Attempt counter atomic.** Counter дар Redis бо `INCR` (atomic) — зидди race-и parallel guess. Пас аз 5 — код нест ва corresponding phone flow reset.
- **No leakage дар ирсол.** Endpoint-и `request-otp` **ҳамеша** `200 OK` бо ҷавоби умумӣ бармегардонад — новобаста аз он ки phone сабт аст ё не (зидди enumeration). Агар phone нав бошад, дар зимн ҳисоб ба таври pending сохта мешавад ё код ирсол намешавад, вале ҷавоб фарқ намекунад.
- **No code дар ҷавоб/лог.** Код ҳеҷ гоҳ дар API-response, лог, ё audit сабт намешавад (танҳо `otp_requested` event бо `phone_masked`).
- **Binding.** Код ба `(phone, purpose, device_fingerprint?)` bind мешавад; коди login барои reset кор намекунад (`purpose` enum: `login`, `verify`, `reset`).
- **SIM-swap mitigation (Assumption).** Барои амалиёти ҳассос (тағйири phone, cash-payment confirm) — талаби step-up ё tenant-ро огоҳ кардан. → **Open Question:** оё step-up барои customer лозим аст? ниг. [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

### 6.3 OTP failure/edge (қисми Failure scenarios)

| Ҳолат | Рафтор |
| --- | --- |
| Код нодуруст | `attempts++`; ҷавоби умумӣ `invalid_or_expired`; фарқ байни "нодуруст" ва "мунқазӣ" **нашон дода намешавад** |
| Attempts > 5 | код нест мешавад; корбар бояд аз нав `request-otp` кунад (cooldown татбиқ) |
| Resend спам | `429` бо `Retry-After` пас аз cooldown |
| SMS provider down | `202`/queued; корбар "агар накардед, resend"; ниг. [../02-product/notification-matrix.md](../02-product/notification-matrix.md) |
| Parallel guesses | atomic `INCR` кафолат медиҳад, ки counter dr-race намешавад |

---

## 7. Password policy (Staff)

### 7.1 Composition ва storage

| Параметр | Қиммат | Rationale |
| --- | --- | --- |
| Min length | **10 char** (NIST 800-63B ≥ 8; мо 10) | length > complexity |
| Max length | **128 char** | зидди DoS-и hashing |
| Composition | бе талаби ҳатмии символ; **баррасии зидди breach** | NIST: complexity rules заиф; breach-check муҳимтар |
| Blocklist | top-10k common + company-name + email-local-part | зидди spraying |
| Breach check | HaveIBeenPwned k-anonymity (Assumption) | санҷиши зидди базаи маълум |
| Hashing | **Argon2id** (`time=3, mem=64MB, parallelism=4`) | memory-hard, GPU-resistant |
| Pepper | server-side pepper + per-user salt | salt дар DB, pepper дар secret manager |
| Rehash on login | агар params кӯҳна → rehash | тадриҷан пойинтар кардани параметр |

> **Rationale (Argon2id):** memory-hard алгоритм ба GPU/ASIC brute-force муқобилат мекунад. **Trade-off:** CPU/RAM бештар дар ҳар login → hashing бояд off request-path (кӯтоҳ) ва DoS-protected. **Risk:** параметрҳои паст → заиф; **mitigation:** benchmark дар prod-hardware (≈250-500ms). **Alternative:** bcrypt (cost=12) — қобили қабул, вале Argon2id муосиртар аст.

### 7.2 Password reset security

- **No enumeration.** `POST /auth/password/reset` ҳамеша `200` бо матни умумӣ ("агар email сабт бошад, линк ирсол шуд").
- **Single-use, expiring token.** Reset token = random 256-bit, hashed дар DB, TTL=**30 дақиқа**, single-use.
- **Invalidate sessions.** Пас аз reset муваффақ → тамоми refresh token family-и корбар invalidate (BR-AUTH-SEC-5) + email-огоҳӣ.
- **No auto-login** пас аз reset; корбар аз нав login мекунад.
- **Rate-limit:** 3 reset-request / email / соат; 10 / IP / соат.

### 7.3 Password change (authenticated)

- Талаби **парол-и кунунӣ** (re-auth) ҳатмӣ.
- Пас аз тағйир → ҳама session-ҳои дигар invalidate (ихтиёрӣ "logout others"), current нигоҳ дошта мешавад.
- Audit: `password_changed` (бе арзиши парол).

---

## 8. 2FA / TOTP security

| Параметр | Қиммат |
| --- | --- |
| Algorithm | TOTP (RFC 6238), SHA-1, 6 digit, 30s step |
| Secret | 160-bit random, base32; **encrypted at rest** (envelope encryption) |
| Clock skew | ±1 step (қабули prev/next window) |
| Verify attempts | 5 / 15 дақиқа, баъд lockout |
| Recovery codes | 10 адад, single-use, hashed дар DB |
| Enrollment | талаби password re-auth + verify-and-activate (қабул танҳо пас аз санҷиши як код) |

### 8.1 Қоидаҳо

- **Replay-protection.** Коди истифодашуда (`last_used_counter`/time-window) дубора қабул намешавад дар ҳамон қадами 30s.
- **Encrypted secret.** TOTP secret encrypted at rest (ниг. [./data-protection.md](./data-protection.md)); ҳангоми компромати DB, secret бидуни калид бекор аст.
- **Mandatory for platform.** super_admin/support бе TOTP фаъол login карда наметавонанд (server-side enforce, на танҳо UI).
- **Disable 2FA** → талаби password + TOTP-и кунунӣ; audit `2fa_disabled`; email-огоҳӣ.
- **Recovery codes** — ҳангоми истифода counter кам мешавад; ҳангоми тамом → корбар маҷбур ба барқарорсозӣ тавассути support (identity verification).
- **Step-up.** Барои амалиёти ҳассос (discount approval калон, тағйири bank details — оянда) — талаби TOTP аз нав. → **Open Question:** рӯйхати амалиёти step-up дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 9. JWT security

Token shape/claims → [../06-api/authentication.md](../06-api/authentication.md#6-token-lifetime). Ин ҷо **амният**.

### 9.1 Signing ва validation

| Ҷанба | Қарор | Rationale/Risk |
| --- | --- | --- |
| Algorithm | **RS256** (asymmetric) ё **HS256** (Assumption) | RS256: verify бо public key дар gateway/service бидуни secret; HS256 соддатар вале secret дар ҳама verifier |
| `alg` pinning | verifier алгоритми интизориро **hard-code** мекунад | зидди `alg=none` ва RS256→HS256 confusion (маъруф CVE-class) |
| Key rotation | `kid` header + JWKS; overlap window | rotation бе downtime |
| Access TTL | **15 дақиқа** | кӯтоҳ → тирезаи компромат маҳдуд |
| Claims ҳатмӣ | `sub`, `company_id`, `roles`, `scope`, `type=access`, `iat`, `exp`, `jti`, `iss`, `aud` | tenant-context дар токен; ниг. [./tenant-isolation-security.md](./tenant-isolation-security.md) |

> **Rationale (RS256 асосӣ):** verify бо public key имкон медиҳад service-ҳо/gateway токенро бе дастрасӣ ба signing secret тасдиқ кунанд. **Trade-off:** идораи калидҳо мураккабтар. **Risk:** private key leak → forgery; **mitigation:** key дар KMS/secret manager, rotation, кӯтоҳ TTL. **Alternative:** HS256 — соддатар, вале secret бояд дар ҳар verifier бошад (leakage-surface калонтар). → **Open Question:** RS256 vs HS256 ниҳоӣ дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

### 9.2 Validation checklist (server MUST)

1. Verify signature бо алгоритми pin-шуда ва калиди дуруст (`kid`).
2. Санҷиши `exp`/`iat`/`nbf` (clock skew ≤ 30s).
3. Санҷиши `iss` ва `aud`.
4. Санҷиши `type=access` (refresh token наметавонад ҳамчун access кор кунад).
5. Санҷиши `jti` дар blacklist (агар revoke шуда бошад).
6. `company_id` аз токен → tenant context (ниг. tenant-isolation).
7. Ҳеҷ гоҳ токен-и decode-нашуда/санҷиш-нашударо бовар накунед.

### 9.3 Транспорт ва storage

- Ҳамеша **HTTPS/TLS**; токен дар query-string **манъ** (лог-leak).
- Access token: `Authorization: Bearer`.
- Refresh token: **httpOnly + Secure + SameSite=Strict cookie** (web) — зидди XSS-theft. Mobile (оянда): secure storage. → ниг. [../06-api/authentication.md](../06-api/authentication.md).
- Access token дар `localStorage` **тавсия намешавад** (XSS); Assumption: web-dashboard access-ро дар memory нигоҳ медорад.

---

## 10. Refresh rotation + reuse detection

Ин механизми асосии зидди token theft аст.

### 10.1 Модел

```text
login → issue (access A0, refresh R0)  [family F, generation 0]
use R0 → rotate → issue (A1, R1); R0 → blacklisted   [generation 1]
use R1 → rotate → issue (A2, R2); R1 → blacklisted   [generation 2]
...
use R0 again (аллакай blacklisted) → REUSE DETECTED
   → invalidate ENTIRE family F (R0..Rn)
   → security event `refresh_reuse_detected`
   → force re-login + огоҳии корбар
```

Ҳар refresh token: `{ jti, family_id, generation, user_id, company_id, device_id, exp }`, hashed дар store.

### 10.2 Қоидаҳо

- **Rotation ҳатмӣ дар ҳар истифода** (BR-AUTH-SEC-4). Refresh single-use.
- **Reuse = compromise signal.** Истифодаи token-и rotate-шуда маънои онро дорад, ки ё attacker ё legit-client copy-и кӯҳна дорад → бехатартарин рафтор: **kill family** (BR-AUTH-SEC-5).
- **Family invalidation atomic** дар Redis/DB.
- **Refresh TTL:** 14 рӯз (Assumption); sliding бо rotation; absolute max 30 рӯз → re-login.
- **Device binding.** Refresh ба `device_id` bind; истифода аз device-и дигар → security event.
- **Огоҳии корбар.** Ҳангоми reuse-kill → email/push "дар ҳисоби шумо фаъолияти шубҳанок; аз нав ворид шавед".

> **Trade-off (kill family):** false-positive имконпазир (масалан client дар шароити бади шабака R0-ро ду бор фиристад пеш аз гирифтани R1). **Mitigation:** grace window хеле кӯтоҳ (≤ якчанд сония) барои retry-и айнан ҳамон request-id; вагарна kill. **Risk-и муқобил:** grace калон → attacker имкони replay. Мо ба тарафи бехатарӣ (kill) майл мекунем. **Alternative:** танҳо blacklist кардани R0 бе kill-family — рад шуд (attacker метавонад занҷирро идома диҳад).

---

## 11. Session ва device management

- **Session = active refresh family** + metadata (`device_name`, `ip`, `user_agent`, `last_seen`, `created_at`, `company_id`, `user_id`).
- Корбар рӯйхати session/device-ҳоро мебинад ва метавонад алоҳида revoke кунад ("logout this device") ё "logout all".
- **Revoke** → family blacklist дарҳол; access-и мавҷуда то `exp` (≤15 дақиқа) кор мекунад (accepted trade-off барои stateless JWT), ё барои critical — deny-list check.
- **Concurrent sessions:** ҳудуд (Assumption: 10 фаъол / корбар); аз ҳад зиёд → кӯҳнатаринро revoke.
- **Session fixation:** ҳар login token-и **нав** мебарорад; session-id аз client қабул намешавад.
- **Idle/absolute timeout:** idle 30 рӯз (аз рӯи refresh); absolute 30 рӯз.

---

## 12. Account lockout ва brute-force protection

### 12.1 Password login throttling

| Ченак | Ҳадди 1 | Ҳадди 2 | Амал |
| --- | --- | --- | --- |
| Fail / account | 5 / 15 дақиқа | 10 / соат | temp lock, backoff |
| Fail / IP | 20 / 15 дақиқа | — | IP throttle `429` |
| Fail / IP+account | 5 | — | зидди spray |
| Lockout duration | 15 дақиқа | exponential (×2, max 24h) | |

- **Exponential backoff** барои account: 15м → 30м → 1с → … max 24с.
- **Per-IP throttle** ҷудо аз per-account — то ки як attacker як ҳисобро lock накунад (DoS ба legit user) вале spray-и IP низ маҳдуд шавад.
- **CAPTCHA step-up** пас аз N fail (Assumption, барои web) — зидди automated.
- **No leakage:** ҷавоби lockout ва fail умумӣ; вале корбар email-огоҳии "кӯшишҳои нобарор" мегирад.

### 12.2 Зидди lockout-DoS

Хатар: attacker қасдан ҳисоби қурбониро lock мекунад. **Mitigation:** lockout-и account-ро "soft" мекунем — пас аз lock, login-и **дуруст** бо парол-и саҳеҳ + CAPTCHA/step-up қабул мешавад (risk-based), на comple deny. Инчунин lockout асосан ба IP/velocity такя мекунад. → **Open Question:** тавозуни ниҳоӣ дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 13. Suspicious / anomalous login detection

| Сигнал | Муайянкунӣ | Response |
| --- | --- | --- |
| Нав device/browser | `device_fingerprint` номаълум | email-огоҳӣ; барои platform — step-up TOTP |
| Нав география | IP-geo фарқи давлат/шаҳр | огоҳӣ; risk score++ |
| Impossible travel | ду login дар вақти физикӣ имконнопазир | force step-up / block + огоҳӣ |
| Tor/known-bad IP | reputation list (Assumption) | risk score++; CAPTCHA |
| Velocity | бисёр login аз як IP ба ҳисобҳои гуногун | spray-detection → block IP |
| Off-hours | login дар вақти ғайримуқаррарӣ (baseline) | risk++; танҳо log дар MVP |

- **Risk-based:** signal-ҳо ба **risk score** ҷамъ мешаванд; аз ҳадди муайян → step-up ё block.
- **MVP-scope (Assumption):** дар Phase 1 танҳо **new-device email-огоҳӣ + impossible-travel-и оддӣ + velocity** татбиқ мешавад; ML-based anomaly = Intelligence phase (ниг. [../DECISIONS.md](../DECISIONS.md)). → Open Question дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- Ҳар detection → security event + [audit_log](./audit-policy.md).

---

## 14. Events (Ҳодисаҳо)

Формат/bus → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md). Auth-security events:

| Event | Триггер | Consumer |
| --- | --- | --- |
| `auth.login_succeeded` | login ok | audit, session, anomaly |
| `auth.login_failed` | fail | throttle, audit, anomaly |
| `auth.account_locked` | lockout | audit, notify user |
| `auth.otp_requested` | OTP send | rate-limit, audit (masked) |
| `auth.otp_failed` | OTP wrong | throttle |
| `auth.refresh_reuse_detected` | reuse | **security-critical**, notify, audit |
| `auth.2fa_enabled` / `2fa_disabled` | TOTP change | audit, notify |
| `auth.password_changed` / `password_reset` | change/reset | audit, notify, invalidate sessions |
| `auth.suspicious_login` | anomaly | notify, incident triage |
| `auth.session_revoked` | logout/revoke | session |

---

## 15. Validation (Санҷиш)

- `phone` — E.164, TJ-формат default (ниг. [../02-product/localization.md](../02-product/localization.md)).
- `email` — RFC 5322 нормализатсия (lowercase, trim).
- `password` — min/max length, blocklist, breach-check.
- `otp`/`totp` — рақами дарозии дуруст; server-side муқоиса.
- Ҳама input — зидди injection ва oversized payload (max body size).

---

## 16. Edge cases ва Failure scenarios

| Сенария | Рафтор |
| --- | --- |
| Signing key leak | rotate калид, invalidate ҳама token (via `kid`), incident (ниг. [./incident-response.md](./incident-response.md)) |
| Redis (OTP/blacklist) down | OTP-login муваққатан unavailable → `503`; blacklist unavailable → **fail-closed** барои critical (deny) ё кӯтоҳ TTL-и access мекафолат тирезаи хурд |
| Clock drift байни service-ҳо | NTP ҳатмӣ; skew ≤30s қабул |
| User email-и худро иваз кард | ҳама session invalidate, verify-и нав |
| SIM-swap → OTP ба attacker | mitigation-и step-up барои амалиёти ҳассос; огоҳии tenant |
| JWT бо `alg=none` | рад (BR-AUTH-SEC-6) |
| Refresh cookie theft (XSS) | httpOnly кам мекунад; агар дузд → rotation+reuse-detection kill |
| Mass credential-stuffing | per-IP throttle + breach-check + CAPTCHA |

---

## 17. Security (Ҷамъбасти defense-in-depth)

1. **Transport:** TLS ҳатмӣ; HSTS.
2. **Storage:** Argon2id parol, encrypted TOTP secret, hashed OTP/refresh.
3. **Token:** alg-pinning, кӯтоҳ access TTL, rotation, reuse-detection.
4. **Rate/velocity:** per-account + per-IP throttle, exponential backoff, OTP send-limits.
5. **Anti-enumeration:** constant response/time барои login/OTP/reset.
6. **Anomaly:** new-device/impossible-travel огоҳӣ ва step-up.
7. **Audit:** ҳама auth-event append-only.
8. **Least exposure:** токен на дар URL/лог; secret дар manager.

---

## 18. Audit (Аудит)

Ҳар воқеаи §14 ба `audit_log` бо: `actor` (ё `unknown` барои fail), `company_id` (агар маълум), `action`, `ip`, `user_agent`, `request_id`, `ts`, `source`, `reason`. Парол/OTP/secret/token **ҳеҷ гоҳ** дар audit нест — танҳо masked/hashed. Модел → [./audit-policy.md](./audit-policy.md).

---

## 19. Performance (Иҷроиш)

- Argon2id benchmark ба ≈250-500ms дар prod-hardware; login-path бояд ин latency-ро таҳаммул кунад; hashing DoS-protected бо pre-throttle.
- OTP/blacklist/throttle counters дар Redis (`INCR`, TTL) — O(1).
- JWT verify — CPU-only, бе DB (ба ҷуз blacklist-check барои revoke); blacklist small set дар Redis.
- Anomaly-check async (event consumer), на дар login critical-path (ба ҷуз hard-block signals).

---

## 20. Testing (Санҷиш — ҳатмӣ)

- **Unit:** password hashing/verify, OTP hash/compare, TOTP verify (skew), JWT validate (alg-confusion, expired, tampered, wrong-aud).
- **Rotation/reuse:** санҷиши kill-family дар reuse; grace-window retry.
- **Rate-limit:** OTP send-limit, login throttle, lockout backoff, per-IP.
- **Enumeration:** ҷавоб/вақти login/OTP/reset барои mavjud vs nomavjud **якхела**.
- **Negative:** `alg=none`, expired token, cross-tenant `company_id` дар токен (ниг. [./tenant-isolation-security.md](./tenant-isolation-security.md)).
- **Anomaly:** impossible-travel, new-device огоҳӣ.
- Security regression suite дар CI (ниг. [../11-quality/](../11-quality/)).

---

## 21. Risks (Хавфҳо)

| Risk | Эҳтимол | Таъсир | Mitigation |
| --- | --- | --- | --- |
| SIM-swap → OTP-account takeover | миёна | баланд | step-up барои ҳассос; огоҳӣ |
| Signing key leak | паст | критикӣ | KMS, rotation, кӯтоҳ TTL |
| Redis loss → blacklist bypass | паст | миёна | fail-closed critical, кӯтоҳ access TTL |
| Argon2 DoS | миёна | миёна | pre-throttle, body-size limit |
| lockout-DoS ба legit user | миёна | миёна | risk-based soft lock, IP-focus |
| SMS-flooding харҷи пул | миёна | миёна | send-limit per phone/IP |

---

## 22. Open Questions

Марказ → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Марбут ба ин ҳуҷҷат:

- RS256 vs HS256 ниҳоӣ ва key-management provider (KMS)?
- HaveIBeenPwned breach-check дар prod (privacy/latency)?
- Рӯйхати амалиёти **step-up** (customer ва staff)?
- Тавозуни lockout vs lockout-DoS (soft-lock threshold)?
- Ҳудуди concurrent sessions?
- MVP anomaly scope (impossible-travel/velocity танҳо?).

---

## 23. Acceptance (Меъёри қабул)

Ин ҳуҷҷат "иҷрошуда" ҳисоб мешавад агар:

1. OTP: 6-рақам, TTL 5м, ≤5 attempts, hashed-storage, send-limits, **бе enumeration** — татбиқ ва тест.
2. Password: Argon2id, min-10, blocklist/breach-check, reset бе enumeration + session-invalidation.
3. TOTP: encrypted secret, replay-protection, recovery codes, platform-mandatory.
4. JWT: alg-pinning, kid-rotation, validation-checklist пурра.
5. Refresh: rotation + reuse-detection kill-family + огоҳӣ.
6. Lockout: per-account + per-IP, exponential backoff, DoS-aware.
7. Suspicious-login: new-device огоҳӣ + impossible-travel (MVP).
8. Ҳама auth-event дар audit_log бе secret-leak.
9. Security test suite сабз дар CI.

---

> **Навиштаҷот:** ин ҳуҷҷат source-of-truth барои **параметрҳои амниятии auth**. Флоу → [../06-api/authentication.md](../06-api/authentication.md); AuthZ → [./authorization-security.md](./authorization-security.md); tenant → [./tenant-isolation-security.md](./tenant-isolation-security.md).
