# Threat Model — Модели таҳдид (BuildHub)

> Замони охирин навсозӣ: 2026-07-25
> Ҳолат: Draft (Core / Марҳилаи 1)
> Соҳиб (owner): Security Architect
> **SOURCE-OF-TRUTH барои таҳдидҳо** — ҳар ҳуҷҷати дигар ба ин линк мекунад, такрор намекунад.

Ин ҳуҷҷат таҳдидҳои BuildHub-ро бо усули **STRIDE-like** тасвир мекунад. Барои posture ва
принсипҳо → [security-overview.md](./security-overview.md). Истилоҳ → [../GLOSSARY.md](../GLOSSARY.md).

---

## 1. Purpose (Мақсад)

Муайян кардани **таҳдидҳои воқеӣ** ба BuildHub, ослаб кардани онҳо (prevention), ошкор
(detection), ва вокуниш (response). BuildHub = **multi-tenant SaaS** бо SHARED DB + SHARED
SCHEMA → таҳдиди марказӣ **cross-tenant data leakage** аст.

---

## 2. Scope & Method (Доира ва усул)

**Method:** STRIDE (Spoofing, Tampering, Repudiation, Information disclosure, Denial of
service, Elevation of privilege) + харита ба OWASP Top 10. Ҳар таҳдид: **severity, attack,
assets, prevention, detection, response**.

**Severity шкала:**

| Дараҷа | Маъно |
|---|---|
| CRITICAL | Leakage-и оммавии cross-tenant ё платформа комил compromise |
| HIGH | Compromise-и як tenant, пул, ё priv-escalation |
| MEDIUM | Дастрасии маҳдуд, DoS-и муваққатӣ, IDOR-и як entity |
| LOW | Info disclosure-и хурд, беҳбудии hardening |

---

## 3. Trust Boundaries (Марзҳои эътимод)

```
                 ┌─────────────── Untrusted ───────────────┐
   Anonymous ──▶ │ Public website / Login / OTP            │
   Customer  ──▶ │ Customer Portal (scope=own domains)     │
                 └──────────────────┬──────────────────────┘
                        TB1: Edge / API gateway (TLS, rate-limit)
                 ┌──────────────────▼──────────────────────┐
   Staff     ──▶ │ web-dashboard (scope=company/branch/... )│
   Admin     ──▶ │ super-admin (cross-tenant, IP-allowlist) │
                 └──────────────────┬──────────────────────┘
                        TB2: Auth + Tenant middleware
                 ┌──────────────────▼──────────────────────┐
                 │ Service layer + TenantScopedManager       │
                 └──────────────────┬──────────────────────┘
                        TB3: DB / Storage boundary
        ┌────────────┬──────────────┼──────────────┬─────────────┐
    PostgreSQL    Redis         S3/MinIO       Celery worker   External
   (company_id)  (cache/broker) (private)      (service id)    (SMS/Email)
```

- **TB1** — берун→дарун: ҳама input untrusted.
- **TB2** — маркази исботи tenant (`company_id` аз JWT).
- **TB3** — марзи додаҳо; cross-tenant дар инҷо бояд ғайриимкон бошад.

Асосҳо → [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md),
[../04-architecture/container-architecture.md](../04-architecture/container-architecture.md).

---

## 4. Assets (Дороиҳои ҳимоятшаванда)

| Asset | Ҳассосият | Таҳдиди асосӣ |
|---|---|---|
| Tenant business data (Units, Contracts, Payments, CRM) | CRITICAL | T-01, T-02, T-03 |
| Пул / ledger (payments, discounts, prices) | CRITICAL | T-09, T-10, T-11 |
| PII (customer phone, паспорт, client data) | HIGH | T-01, T-03, T-15 |
| Auth secrets (JWT keys, password hash, OTP) | CRITICAL | T-01, T-12 |
| Audit log | HIGH | T-03 (repudiation), insider |
| Files (contracts PDF, docs) | HIGH | T-08 |
| Platform super-admin credentials | CRITICAL | T-12, T-13 |
| Backups | HIGH | T-15 |

---

## 5. Threat Catalogue (Феҳристи таҳдидҳо)

Ҳар таҳдид ID дорад (`T-NN`), STRIDE tag, severity. Тартиб аз хатари асосӣ.

---

### T-01 — Cross-tenant data leakage · STRIDE: Information disclosure · **CRITICAL**

**Assets:** тамоми tenant data, PII, secrets. Таҳдиди №1-и BuildHub.

**Attack (векторҳо):**
- Дархост бо `company_id`-и дигар дар URL/body, серверро мефиребад.
- Query дар код бе tenant filter (developer error, `.objects.all()` ба ҷои scoped manager).
- JWT `company_id` claim tamper (агар имзо суст/HS256 бо калиди фошшуда).
- Join/subquery reach-into домени дигар бидуни scope.
- Cache key бе `company_id` → tenant A додаи tenant B-ро аз Redis мегирад.

**Prevention:**
- Tenant middleware `company_id`-ро **танҳо аз JWT** мегирад — ҳеҷ гоҳ аз input-и client.
- `TenantScopedManager` ҳамчун default manager; `.objects` = scoped, raw queryset манъ (lint rule).
- Composite unique + FK ҳамеша бо `company_id`.
- Cache/Redis key prefix `company_id`.
- Direct cross-domain ORM reach-in манъ; танҳо service layer + domain events.
- Фарзия: PostgreSQL RLS ҳамчун backstop (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) Q-SEC-RLS).

**Detection:**
- Test ҳатмӣ: ҳар domain «tenant B дида намешавад»-ро исбот мекунад.
- Runtime assertion: агар натиҷа `company_id != request.company_id` → log CRITICAL + reject.
- Static analysis барои `.objects.all()`/`raw(`/`.using(`.

**Response:** дархостро рад (`403`), incident CRITICAL, revoke session, аудити доираи фош,
огоҳ кардани tenant(ҳо)-и зарардида, root-cause + regression test.

→ [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md), [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md).

---

### T-02 — Broken access control · STRIDE: Elevation of privilege · **HIGH**

**Assets:** амалҳо/данные берун аз scope-и корбар.

**Attack:** корбар бо роли паст ба endpoint-и ҳассос дастрасӣ мегирад; санҷиш танҳо дар UI
(на server); scope (branch/project/own) риоя намешавад; permission фаромӯшшуда дар endpoint нав.

**Prevention:** RBAC + scope дар **DRF permission class ва service layer** (defense-in-depth);
`"domain.action"` explicit; secure-by-default (`IsAuthenticated`); ҳар endki нав checklist-и authz.
→ [../06-api/authorization.md](../06-api/authorization.md), [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

**Detection:** authz test matrix (role × endpoint × scope); log `permission_denied` бо аномалия alert.

**Response:** deny (`403`), баррасии permission map, regression test, аудити амалҳои гузашта.

---

### T-03 — IDOR (Insecure Direct Object Reference) · STRIDE: Info disclosure / Tampering · **HIGH**

**Assets:** entity-и мушаххас (Unit, Booking, Contract, Payment, File).

**Attack:** тағйири `id` дар URL (`/api/v1/contracts/{id}`) барои дастрасӣ ба объекти дигар
корбар/tenant; sequential ID enumeration.

**Prevention:** ҳар lookup аз тариқи scoped manager (`company_id` + scope филтр авто); object-level
permission check; UUID барои ресурсҳои беруна-намоён (фарзия) барои коҳиши enumeration;
authorization ПЕШ аз ҳама амал.

**Detection:** log-и `404`/`403`-и зиёд аз як корбар (enumeration signal); rate-limit.

**Response:** `404` (на `403`, барои пинҳон кардани мавҷудият), lockout, incident агар оммавӣ.

---

### T-04 — SQL Injection · STRIDE: Tampering / Info disclosure · **CRITICAL** (агар мавҷуд)

**Assets:** тамоми DB (cross-tenant низ).

**Attack:** input-и хом дар raw SQL, `.extra()`, `.raw()`, string-format query; ORDER BY/filter
аз параметри client.

**Prevention:** ORM параметризатсияшуда танҳо; `.raw()`/`.extra()` манъ бе review; allowlist барои
sort/filter field-ҳо; ҳеҷ string concatenation дар query. → [../06-api/pagination-filtering.md](../06-api/pagination-filtering.md).

**Detection:** SAST (Bandit) барои raw SQL patterns; code review; DB error rate anomaly.

**Response:** patch фаврӣ, аудити log-и query, тахмини фош, ротатсияи credential агар шубҳа.

---

### T-05 — XSS (Cross-site scripting) · STRIDE: Tampering / Info disclosure · **HIGH**

**Assets:** session-и корбар, JWT (агар дар JS-дастрас), amalҳои корбар.

**Attack:** stored XSS дар майдонҳои матнӣ (номи Lead, comment, project description) намоиш дар
dashboard/portal; reflected дар public-website; DOM-based дар frontend.

**Prevention:** React авто-escape; rich-text → sanitize бо allowlist (DOMPurify-мисл); CSP қатъӣ
(§6.12 overview); JWT дар memory/HttpOnly (на localStorage-и дастрас ба JS — Open Question);
`X-Content-Type-Options: nosniff`; рад кардани inline HTML upload (T-08).

**Detection:** CSP report-uri; SAST frontend (ESLint security).

**Response:** sanitize + patch, invalidate session-ҳои зарардида, аудит.

---

### T-06 — CSRF (Cross-site request forgery) · STRIDE: Tampering · **MEDIUM**

**Assets:** амалҳои unsafe (create/update/delete, payment).

**Attack:** сайти бегона дархости authenticated-ро (тавассути cookie) ба API мефиристад.

**Prevention:** JWT дар `Authorization: Bearer` (на cookie) → surface кам; агар refresh дар
`HttpOnly SameSite=Strict/Lax` cookie бошад → CSRF token + double-submit барои unsafe methods;
CORS allowlist қатъӣ; `SameSite` cookie. → [security-overview.md](./security-overview.md) §6.7.

**Detection:** origin/referer mismatch log.

**Response:** reject, баррасии cookie/CORS config.

---

### T-07 — SSRF (Server-side request forgery) · STRIDE: Info disclosure / EoP · **HIGH**

**Assets:** metadata-и cloud (IAM credential), сервисҳои дохилӣ, S3/MinIO, Redis.

**Attack:** корбар URL медиҳад (webhook, image-by-URL, Excel import бо линки беруна) → сервер ба
`169.254.169.254`, `localhost`, ё сервиси дохилӣ дархост мекунад.

**Prevention:** import/upload танҳо файли барориш (не fetch-by-URL) дар MVP; агар fetch лозим →
allowlist domain, block private/link-local CIDR, DNS rebinding protection, timeout, no-redirect;
egress firewall аз worker; metadata endpoint баста (IMDSv2 фарзия).

**Detection:** egress log-и ғайримунтазир, DNS resolution ба private IP.

**Response:** block, ротатсияи credential-и метадата агар фош, incident.

---

### T-08 — Insecure file upload · STRIDE: Tampering / EoP · **HIGH**

**Assets:** storage, дигар корбарон (агар file inline намоиш), сервер.

**Attack:** upload-и `.php`/`.svg`/HTML барои XSS/RCE; content-type spoofing; zip bomb; oversized
file (DoS); malware дар contract PDF; path traversal дар filename.

**Prevention:** private bucket + signed URL, **authorization ПЕШ аз signing**; content-type
allowlist + magic-byte санҷиш (не танҳо extension); size limit; filename рандомизатсия (UUID),
на path аз client; рад `.svg`/HTML inline (serve бо `Content-Disposition: attachment`); EXIF strip;
антивирус scan (фарзия → Q-SEC-AV). → [../04-architecture/file-storage.md](../04-architecture/file-storage.md).

**Detection:** rejected-upload log, scan hit alert.

**Response:** quarantine object, block signing, аудит, огоҳии корбарони эҳтимолӣ зарардида.

---

### T-09 — Payment manipulation · STRIDE: Tampering · **CRITICAL**

**Assets:** ledger-и пул, receipts, payment schedule.

**Attack:** тағйири amount/currency дар request; такрори (replay) як payment; сохтани receipt бе
payment; negative amount; тағйири currency барои arbitrage (TJS↔USD); confirm бе ваколат.

**Prevention:** money = **Decimal**, currency-aware, НЕ float; payment/stock **immutable ledger**;
ислоҳ = reversal (сторно), на UPDATE/DELETE; server-side ҳисоб (амаунт аз schedule, на аз client);
**Idempotency-Key** барои unsafe repeatable ops; optimistic locking (`row_version`) + `SELECT FOR
UPDATE`; maker-checker барои confirm/refund. → [../06-api/idempotency.md](../06-api/idempotency.md),
[../06-api/concurrency.md](../06-api/concurrency.md), [../07-workflows/payment-processing.md](../07-workflows/payment-processing.md).

**Detection:** ledger reconciliation (сумма = сумма); аудити ҳар mutation; alert барои reversal-и зиёд.

**Response:** reversal, freeze account, аудити пурра, incident HIGH+.

---

### T-10 — Double-booking (race condition) · STRIDE: Tampering / DoS · **HIGH**

**Assets:** Unit availability, эътимоди мизоҷ.

**Attack:** ду дархости ҳамзамон як Unit-ро book/sell мекунанд (race); тавассути retry бе
idempotency.

**Prevention:** optimistic locking (`row_version`) + `SELECT FOR UPDATE` барои booking/stock;
Idempotency-Key; status transition-и қатъӣ (Booking≠Contract≠Sale) бо DB constraint; unique partial
index барои «як Unit = як booking фаъол». → [../06-api/concurrency.md](../06-api/concurrency.md),
[../07-workflows/unit-booking.md](../07-workflows/unit-booking.md).

**Detection:** constraint violation log; аудити transition-и ғайримумкин.

**Response:** reject-и дуюм бо `409 Conflict`, барқарорсозии ҳолати дуруст, огоҳии корбар.

---

### T-11 — Price manipulation · STRIDE: Tampering · **HIGH**

**Assets:** нарх, discount, даромад.

**Attack:** client нархро дар request медиҳад; discount берун аз ҳадди ваколат; booking бо нархи
кӯҳна пас аз тағйири price list; тахфифи бе тасдиқ.

**Prevention:** нарх **ҳамеша server-side** аз pricing/chessboard, на аз client; discount →
approval workflow (maker-checker) бо ҳадди роль; price snapshot дар booking/contract (immutable);
audit ҳар тағйири price. → [../07-workflows/discount-approval.md](../07-workflows/discount-approval.md),
[../02-product/business-rules.md](../02-product/business-rules.md).

**Detection:** discount берун аз ҳад → alert; аудити divergence-и нарх.

**Response:** reject, талаби approval, аудит, reversal агар иҷрошуда.

---

### T-12 — Privilege escalation · STRIDE: Elevation of privilege · **HIGH**

**Assets:** роль/scope, дастрасии tenant-wide ё platform.

**Attack:** корбар роли худро тағйир медиҳад (mass-assignment `role_id` дар profile update);
Company Admin ба platform super-admin мебарояд; horizontal → vertical.

**Prevention:** role/scope **фақат аз тарафи server** таъин; mass-assignment protection (serializer
allowlist, read-only `role`); Company Admin наметавонад роли platform диҳад (иерархияи қатъӣ);
super-admin амалҳо log + MFA. → [../06-api/authorization.md](../06-api/authorization.md).

**Detection:** аудити тағйири роль; alert барои escalation-и ғайримунтазир.

**Response:** revert роль, revoke session, incident, аудити пурра.

---

### T-13 — Compromised employee account · STRIDE: Spoofing · **HIGH**

**Assets:** данные-и tenant дар доираи scope-и корманд; агар super-admin → CRITICAL.

**Attack:** phishing/пароли дуздидашуда/session hijack; credential stuffing; token дуздӣ.

**Prevention:** password policy + Argon2; optional TOTP барои staff (ҳатмӣ барои super-admin);
JWT rotation + reuse detection → revoke; session/device management; rate-limit login; anomaly
(географи/device нав) → step-up. → [../06-api/authentication.md](../06-api/authentication.md).

**Detection:** login-и ғайримуқаррарӣ (IP/device/вақт), кӯшишҳои нокоми зиёд.

**Response:** force logout, reset password, revoke session-ҳо, аудити амалҳои давраи шубҳанок.

---

### T-14 — Malicious insider · STRIDE: Repudiation / Info disclosure · **HIGH**

**Assets:** данные, пул, audit.

**Attack:** корманди боэътимод данныеро сӯистифода/содир мекунад, ё log-ро тағйир медиҳад барои
пинҳон; export-и оммавӣ; тағйири пул бо ваколати худ.

**Prevention:** least privilege + scope; **audit_log append-only immutable** (тағйир ғайриимкон);
maker-checker барои амалҳои ҳассос; separation of duties; export-и оммавӣ → лог + limit/alert;
DB access-и мустақим маҳдуд ба operations хеле кам.

**Detection:** аудити export/bulk read; аномалия дар ҳаҷм; log tamper detection (append-only + hash
chain фарзия).

**Response:** revoke дастрасӣ, аудити пурра (immutable кӯмак мекунад), HR/legal escalation.

---

### T-15 — Backup leakage · STRIDE: Information disclosure · **HIGH**

**Assets:** тамоми DB (ҳама tenant), PII, secrets дар snapshot.

**Attack:** backup-и рамзгузоринашуда дар storage-и оммавӣ; дастрасии зиёд ба bucket-и backup;
snapshot дар муҳити dev нусхабардорӣ; калиди рамз бо backup дар як ҷо.

**Prevention:** backup **encrypted at rest** (калид ҷудо аз backup, дар KMS); off-site + least
privilege access; ҳеҷ prod backup дар dev; тести restore давра ба давра; retention policy.
→ [security-overview.md](./security-overview.md) §6.14, [../10-infrastructure](../10-infrastructure).

**Detection:** аудити дастрасии bucket-и backup; alert барои download-и ғайримунтазир.

**Response:** revoke access, ротатсияи калид, тахмини фош + огоҳии tenant агар лозим, incident.

---

## 6. STRIDE ↔ Threat Matrix (харитаи ҷамъбастӣ)

| STRIDE | Таҳдидҳо |
|---|---|
| **S**poofing | T-13, T-12 |
| **T**ampering | T-04, T-05, T-06, T-08, T-09, T-10, T-11 |
| **R**epudiation | T-14 (audit) |
| **I**nfo disclosure | T-01, T-03, T-05, T-07, T-15 |
| **D**enial of service | T-08 (zip bomb), T-10, rate-limit (→ overview §6.8) |
| **E**levation of privilege | T-02, T-07, T-08, T-12 |

---

## 7. Detection & Response — умумӣ

**Detection stack:**
- Structured security log (login fail, permission denied, cross-tenant attempt, reversal, export).
- PII-redaction дар ҳама log.
- Alert-ҳо барои аномалия (rate, geo, ҳаҷм).
- Reconciliation-и давра ба давра барои ledger.

**Response lifecycle:** detect → contain → eradicate → recover → post-mortem.

| Severity | Вокуниши аввалия |
|---|---|
| CRITICAL | On-call фаврӣ, contain (revoke/freeze), огоҳии tenant, post-mortem ҳатмӣ |
| HIGH | Дар як рӯз, patch + аудит |
| MEDIUM | Дар sprint, regression test |
| LOW | Backlog hardening |

Runbook-и муфассал → Open Question (Q-SEC-IR). → [security-overview.md](./security-overview.md) §6.19.

---

## 8. Residual Risk & Assumptions (хатари боқимонда)

- **A-TM-01:** TenantScopedManager беайб фарз мешавад; як bug = CRITICAL → бинобар ин
  defense-in-depth + test ҳатмӣ (боқимонда: human error).
- **A-TM-02:** RLS дар MVP нест (Open Question) → қабати чорум набуда, хатари боқимонда каме бештар.
- **A-TM-03:** Антивирус scan барои upload фарзия аст (Q-SEC-AV) → малваре дар файл хатари боқимонда.
- **A-TM-04:** Pentest-и беруна пеш аз GA — то он вақт таҳдиди номаълум боқӣ.
→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md), [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 9. Testing (threat-driven)

- Tenant isolation test (T-01) — **ҳатмӣ дар ҳар domain**.
- AuthZ matrix (T-02, T-12): role × endpoint × scope.
- IDOR test (T-03): дастрасӣ ба object-и tenant/корбари дигар → `404`.
- Injection/XSS: SAST + fuzz-и input (T-04, T-05).
- Concurrency test: parallel booking/payment (T-09, T-10).
- Idempotency replay test (T-09).
→ [../11-quality](../11-quality).

---

## 10. Acceptance Criteria (ин ҳуҷҷат)

- [x] SOURCE-of-truth-и таҳдидҳо (дигар ҳуҷҷатҳо линк мекунанд).
- [x] STRIDE-like усул + severity шкала.
- [x] Ҳамаи 15 таҳдиди талабшуда бо severity/attack/assets/prevention/detection/response.
- [x] Trust boundary diagram + assets.
- [x] STRIDE↔threat matrix.
- [x] Cross-tenant leakage = CRITICAL, таҳдиди марказӣ.
- [x] Residual risk → Assumption/Open Question.

---

## Related

- [security-overview.md](./security-overview.md) — posture, принсипҳо, феҳрист
- [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md) · [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)
- [../06-api/authentication.md](../06-api/authentication.md) · [../06-api/authorization.md](../06-api/authorization.md)
- [../06-api/idempotency.md](../06-api/idempotency.md) · [../06-api/concurrency.md](../06-api/concurrency.md)
- [../04-architecture/file-storage.md](../04-architecture/file-storage.md)
- [../07-workflows/payment-processing.md](../07-workflows/payment-processing.md) · [../07-workflows/discount-approval.md](../07-workflows/discount-approval.md) · [../07-workflows/unit-booking.md](../07-workflows/unit-booking.md)
- [../DECISIONS.md](../DECISIONS.md) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
