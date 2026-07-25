# Security Testing — санҷиши амнияти BuildHub (тестирование безопасности)

> Ҷузъи [11-quality](./definition-of-done.md) · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс).
> Ин ҳуҷҷат муайян мекунад, ки амнияти BuildHub-ро чӣ гуна **месанҷем ва автоматӣ такрор мекунем**: SAST/DAST/dependency-scan, тести authorization/IDOR, тести изолятсияи tenant, тести upload, ва pentest-и оянда.
> Ин файл дубора threat-ро **шарҳ намедиҳад** — он ба [threat-model](../08-security/threat-model.md) такя мекунад ва барои ҳар таҳдид **санҷиши амалӣ** муайян мекунад.

Ҳуҷҷатҳои алоқаманд:
- Security (SoT): [threat-model](../08-security/threat-model.md) · [security-overview](../08-security/security-overview.md) · [security-checklist](../08-security/security-checklist.md) · [file-security](../08-security/file-security.md) · [data-protection](../08-security/data-protection.md) · [audit-policy](../08-security/audit-policy.md) · [incident-response](../08-security/incident-response.md)
- API: [authentication](../06-api/authentication.md) · [authorization](../06-api/authorization.md) · [errors](../06-api/errors.md) · [idempotency](../06-api/idempotency.md)
- Architecture: [multi-tenancy](../04-architecture/multi-tenancy.md) · [data-isolation](../04-architecture/data-isolation.md) · [file-storage](../04-architecture/file-storage.md)
- Product: [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md)
- Quality: [definition-of-done.md](./definition-of-done.md) · [performance-testing.md](./performance-testing.md) · [migration-testing.md](./migration-testing.md)
- Infra: [ci-cd](../10-infrastructure/ci-cd.md)
- Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Санҷиши амният исбот мекунад, ки контролҳои амниятии эълоншуда (authN, authZ, tenant isolation, file security, audit) **воқеан кор мекунанд** ва зидди regression **автоматӣ ҳифз мешаванд**. Ду хатари асосии BuildHub:
1. **Cross-tenant data leak** (shared DB + shared schema) — CRITICAL.
2. **IDOR / broken object-level authorization** — дастрасӣ ба resource-и tenant/корбари дигар.

Ҳар таҳдиди [threat-model](../08-security/threat-model.md) бояд ба **як ё якчанд санҷиш** харита (map) шавад — таҳдиди бе тест = холигоҳ.

## 2. Scope (Доира)

**Дар доира (MVP):**
- **SAST** — таҳлили статикии код.
- **DAST** — санҷиши динамикии барнома дар кор.
- **Dependency / SCA scan** — осебпазирии кутубхонаҳо (Python + npm).
- **Secret scanning** — калиди эътимод дар код.
- **AuthZ / IDOR test suite** — object-level access.
- **Tenant isolation test suite** — cross-tenant манъ.
- **Upload security test** — файли зараровар, MIME, path traversal.
- **Container / image scan** ([ci-cd](../10-infrastructure/ci-cd.md)).

**Берун аз доира (ҳоло):**
- **External pentest** — планшуда пеш аз GA, на дар MVP-и аввал (§13).
- Bug bounty — future.
- Red team / social engineering — future.

## 3. Actors (Иштироккунандагон)

| Actor | Нақш |
|---|---|
| Backend/Frontend engineer | Test-и authZ/tenant/upload менависад дар PR (DoD talab) |
| Security champion (per squad) | Триаж findings, threat↔test mapping |
| SDET / QA | DAST scenario, regression suite |
| DevOps/SRE | SAST/SCA/secret scan дар pipeline, image scan |
| External pentester (future) | Тести мустақил пеш аз GA |

## 4. SAST — Static Application Security Testing

Таҳлили код **бе иҷро** барои injection, insecure pattern, hardcoded secret.

| Абзор | Ҳадаф |
|---|---|
| **Bandit** | Python security anti-pattern (eval, subprocess shell, weak crypto) |
| **Semgrep** | rule-и custom: `raw()` SQL, ORM бе tenant filter, `objects.all()` рӯи модели tenant-scoped, disabled auth |
| **ESLint security plugin** | frontend (xss sink, dangerouslySetInnerHTML) |
| **`ruff`/type checks** | косвенӣ — код-и хатарнок камтар |

**Custom Semgrep rule-и калидӣ (BuildHub-specific):**
- Истифодаи `.objects` ба ҷои tenant-scoped manager рӯи модели `company_id`-дор → **fail**.
- `raw(` / `extra(` / string-format дар SQL → review-и ҳатмӣ.
- Endpoint бе `permission_classes` / бе decorator-и authz → **fail** (default-deny → [authorization](../06-api/authorization.md)).
- `.filter(...)` бо `company_id` аз request body/param (на аз JWT context) → **fail** (tenant аз input манъ → [multi-tenancy](../04-architecture/multi-tenancy.md)).

**Gate:** SAST дар ҳар PR; high/critical finding = блок.

## 5. DAST — Dynamic Application Security Testing

Санҷиши барномаи **дар кор** (running) аз берун.

| Абзор | Ҳадаф |
|---|---|
| **OWASP ZAP** (baseline + full scan) | header, TLS, XSS, injection, auth flow, CORS |
| **schemathesis** (аз OpenAPI/spectacular) | fuzzing-и schema-driven рӯи ҳар endpoint (→ [endpoint-catalog](../06-api/endpoint-catalog.md)) |
| **Nikto / testssl.sh** | TLS/header misconfig |

Санҷиши DAST-и мушаххас:
- Security header (HSTS, CSP, X-Content-Type-Options, frame-ancestors) → [data-protection](../08-security/data-protection.md).
- CORS allowlist қатъӣ; ягон `*` бо credentials.
- Auth: token expiry, refresh rotation, revoke; access бе token → 401; rate-limit/lockout дар login/OTP.
- Error envelope: ягон stack trace / internal detail leak → [errors](../06-api/errors.md).

**Gate:** ZAP baseline дар nightly/pre-release; full scan pre-release.

## 6. Dependency / SCA & secret scanning

| Абзор | Ҳадаф |
|---|---|
| **pip-audit / Safety** | осебпазирии Python deps |
| **npm audit / osv-scanner** | frontend deps (monorepo) |
| **Trivy / Grype** | container image (OS + lib) |
| **gitleaks / trufflehog** | secret дар код/history |
| **Dependabot/Renovate** | навсозии автоматӣ |

**Сиёсат:** critical/high CVE бо exploit-и маълум = блоки release ё waiver бо мӯҳлат. Secret-и ошкоршуда = блоки фаврӣ + rotation.

## 7. AuthZ / IDOR test suite (муҳимтарин)

Тести **object-level authorization** — на танҳо "оё login дорад", балки "оё маҳз **ин** объектро дида метавонад".

Матритсаи санҷиш (ҳар қатор = test):

| Санария | Интизор |
|---|---|
| Корбари tenant A resource-и tenant B-ро GET | **404** (на 403 — пешгирии enumeration) |
| Корбар бе permission `booking.approve` approve мекунад | **403** |
| Корбари scope=`own` resource-и корбари дигарро дар ҳамон tenant | **403/404** мувофиқи scope |
| Sales `unit.price` тағйир медиҳад (бе permission) | **403** |
| ID-и пайдарпай (enumeration) `/units/1001`, `/1002`… | ҳар кадом мустақил authz, ягон leak |
| Download файли booking-и tenant дигар бо signed URL-и худ | **deny ПЕШ аз signing** → [file-security](../08-security/file-security.md) |
| Тағйири `company_id`/`assigned_to` дар body барои escalation | сервер аз JWT мегирад, body рад |
| Customer portal Client-и дигарро мебинад | **404** → [authorization](../06-api/authorization.md) |

**Реализатсия:** parametrized test — барои ҳар object-endpoint пойдевор:
```
for endpoint in object_endpoints:
    assert cross_user_access(endpoint) in (403, 404)
    assert missing_permission(endpoint) == 403
```
**Талаби DoD:** ҳар endpoint-и нав бо resource-и мушаххас → тести IDOR ҳатмӣ ([definition-of-done](./definition-of-done.md)).

**Permission matrix ↔ enforcement test:** тест ки ҳар сатри [permissions-matrix](../02-product/permissions-matrix.md) бо код мувофиқ (matrix drift-ро мегирад).

## 8. Tenant isolation test suite (CRITICAL)

Shared DB + shared schema → cross-tenant leak = **фалокати амниятӣ**. → [multi-tenancy](../04-architecture/multi-tenancy.md), [data-isolation](../04-architecture/data-isolation.md).

Санҷишҳо:
- **Read isolation:** корбари tenant A ҳеҷ гоҳ сатри tenant B-ро дар ягон list/detail/search/report намебинад — рӯи **ҳар** модели tenant-scoped.
- **Write isolation:** create/update ҳамеша `company_id`-и JWT-ро мегузорад; кӯшиши сохтани сатр барои tenant дигар рад.
- **Aggregate isolation:** count/sum/report фақат tenant-и худ (aggregate leak маъмулан фаромӯш мешавад).
- **Manager default:** тест ки ҳар модели `company_id`-дор `TenantScopedManager`-ро default дорад (reflection/introspection test) — модели нав бе scope = **fail**.
- **Storage key:** object key бо `company_id`-prefix; tenant A ба path-и tenant B дастрасӣ надорад → [file-storage](../04-architecture/file-storage.md).
- **Concurrency:** зери race (ниг. [performance-testing](./performance-testing.md) §7.3) isolation вайрон намешавад.
- **Platform access:** cross-tenant танҳо бо `platform.*` permission + audit.

**Реализатсия — fixture-и ду tenant:**
```
tenant_a, tenant_b = make_tenants()
seed_data(tenant_b)          # додаи "қурбонӣ"
client = login(tenant_a.user)
for model in tenant_scoped_models():   # аз registry
    assert client.list(model).count_of(tenant_b) == 0
    assert client.get(tenant_b_object(model)).status == 404
```
Ин **introspection-driven** аст: модели нав автоматӣ ба suite дохил мешавад — фаромӯшӣ намекунад.

## 9. Upload / file security tests

→ [file-security](../08-security/file-security.md), [file-storage](../04-architecture/file-storage.md)

| Санария | Интизор |
|---|---|
| Upload бо MIME-и қалбакӣ (exe ҳамчун image) | rad — content-sniff, на танҳо extension |
| Файли калон аз лимит | rad бо 413, бе OOM |
| Path traversal дар filename (`../../etc`) | нормализатсия, key-и сервер-генератсия |
| Double-extension (`.php.jpg`) | безараргардонӣ, ягон execute |
| Polyglot / SVG бо script | санитизатсия ё блоки inline render (CSP sandbox) |
| Malware sample (EICAR) | AV scan (агар фаъол) → карантин |
| Download authorization | signed URL **баъд** аз authz; ягон public bucket |
| Signed URL expiry / tampering | URL-и мӯҳлаташ гузашта/дасткор → deny |
| Cross-tenant object key | tenant A файли tenant B-ро гирад → deny |

## 10. Standard vuln checks (OWASP-aligned)

- **Injection:** SQL (ORM-first, raw бо review), command, ORM injection.
- **XSS:** output encoding, CSP, ягон `dangerouslySetInnerHTML` бе sanitize.
- **CSRF:** JWT в header (на cookie-и осебпазир); агар cookie — SameSite + CSRF token.
- **SSRF:** ҳар fetch-и берунӣ (webhook/URL) — allowlist.
- **Rate-limit / brute-force:** login, OTP, password reset → [authentication](../06-api/authentication.md).
- **Mass assignment:** serializer field allowlist; `company_id`/`role`/`status` ҳеҷ гоҳ аз body.
- **Sensitive data exposure:** ягон PII/secret дар log/error → [data-protection](../08-security/data-protection.md), [logging](../10-infrastructure/logging.md).
- **Money integrity:** payment/stock immutable ledger; correction = reversal (сторно), ягон mutate → [invariants](../05-data/invariants.md).

## 11. Audit verification (санҷиши audit)

→ [audit-policy](../08-security/audit-policy.md)
- Ҳар амали ҳассос (booking, discount approve, payment, role change, contract) → сатри `audit_log` (append-only).
- Тест: audit_log **immutable** (update/delete рад/манъ).
- Тест: майдонҳо пур (actor, company, action, entity, old/new, request_id, ip, ts) — ниг. DECISION дар [DECISIONS](../DECISIONS.md).

## 12. CI/CD integration & gates

→ [ci-cd](../10-infrastructure/ci-cd.md)

| Test | Кай | Gate |
|---|---|---|
| SAST (Bandit, Semgrep) | ҳар PR | high/critical = блок |
| Secret scan (gitleaks) | ҳар PR + pre-commit | ҳама leak = блок |
| SCA (pip-audit, npm audit, Trivy) | ҳар PR + nightly | critical exploit = блок |
| AuthZ/IDOR suite | ҳар PR | fail = блок |
| Tenant isolation suite | ҳар PR | fail = **блоки қатъӣ** |
| Upload suite | ҳар PR | fail = блок |
| DAST (ZAP baseline) | nightly / pre-release | high = блок |
| DAST full + image scan | pre-release | review |

## 13. Penetration testing (future)

- **External pentest** пеш аз **GA/production-и муштарии калон**, на дар MVP-и аввал. → `Assumption (SEC-PENTEST)`.
- Scope: authZ/IDOR, tenant isolation, auth, file, business-logic abuse (booking/discount/payment).
- Натиҷа → risk register + ислоҳ пеш аз GA; retest.
- Баъдтар: bug bounty. → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 14. Edge cases & failure scenarios

- Модели нав бе tenant scope илова шуд → introspection test (§8) онро мегирад.
- Endpoint-и нав бе authz → Semgrep + IDOR gate мегирад.
- `403` ба ҷои `404` барои resource-и tenant дигар → enumeration leak (тести махсус).
- Aggregate/report leak (count-и tenant дигар) — маъмулан фаромӯш.
- Signed URL replay/expiry bypass.
- Race → isolation вайрон (concurrency + isolation якҷоя).
- Secret дар migration/fixture/log.

## 15. Security & tenant safety (худи тестҳо)

- DAST/pentest **фақат дар staging** бо додаи сунъӣ — ягон PII воқеӣ.
- Тести амниятӣ метавонад destructive бошад → муҳити изолятшуда.
- Finding-ҳо махфӣ то ислоҳ (responsible disclosure дохилӣ) → [incident-response](../08-security/incident-response.md).

## 16. Metrics

- Пӯшиши threat↔test (% таҳдиди [threat-model](../08-security/threat-model.md) бо тест).
- Пӯшиши IDOR (% object-endpoint бо тест).
- Пӯшиши tenant isolation (% модели scoped бо тест — бояд 100%).
- Open critical/high finding count + вақти ислоҳ (MTTR).
- Dependency CVE backlog.

## 17. Testing checklist (пеш аз release)

- [ ] SAST/secret/SCA сабз.
- [ ] Ҳар object-endpoint тести IDOR дорад.
- [ ] Tenant isolation suite 100% модели scoped, ҳама сабз.
- [ ] Upload suite сабз.
- [ ] Permission matrix ↔ enforcement мувофиқ.
- [ ] DAST baseline бе high.
- [ ] Audit immutability тестшуда.
- [ ] Threat↔test mapping нав.

## 18. Risks

| Risk | Таъсир | Тадбир |
|---|---|---|
| Модели нав бе tenant scope | cross-tenant leak (CRITICAL) | introspection test 100% |
| IDOR дар endpoint-и нав | data access-и ғайримаҷаз | IDOR gate + DoD |
| CVE дар dependency | RCE/leak | SCA + auto-update |
| Secret дар код | компромисс | secret scan + rotation |
| Pentest дер | zero-day дар prod | pre-GA pentest |
| Тести амниятӣ superficial | боварии қалбакӣ | threat↔test coverage metric |

## 19. Open questions

→ [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
- SEC-PENTEST: вақт ва vendor-и pentest-и берунӣ.
- Оё AV scan (ClamAV) дар MVP-и upload ҳатмист ё baseline validation кофист?
- Bug bounty кай?
- Threat-model.md кай complete мешавад (SoT-и таҳдид).

## 20. Acceptance criteria

- [ ] SAST, DAST, SCA, secret scan дар pipeline ба ҳайси gate.
- [ ] AuthZ/IDOR ва tenant-isolation suite мавҷуд, tenant-isolation блоки қатъӣ.
- [ ] Upload security suite мавҷуд.
- [ ] Ҳар таҳдиди [threat-model](../08-security/threat-model.md) ба ≥1 тест харита.
- [ ] Pentest ҳамчун `Assumption` пеш аз GA сабт.
- [ ] Ҳамоҳанг бо [security-checklist](../08-security/security-checklist.md) ва [definition-of-done](./definition-of-done.md).
