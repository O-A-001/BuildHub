# Definition of Done (DoD) — таърифи "тайёр" барои BuildHub (критерии готовности)

> Ҷузъи [11-quality](./performance-testing.md) · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс).
> Ин ҳуҷҷат муайян мекунад, ки як **feature / PR / story** кай воқеан "тайёр" (Done) ҳисоб мешавад. DoD як **checklist-и ҳатмӣ** аст — на тавсия. "Кор мекунад дар машинаи ман" ≠ Done.
> Ин файл source-of-truth-и quality gate дар сатҳи PR аст ва ба ҳуҷҷатҳои амиқтар пайванд мекунад — онҳоро такрор намекунад.

Ҳуҷҷатҳои алоқаманд:
- Quality: [performance-testing.md](./performance-testing.md) · [security-testing.md](./security-testing.md) · [migration-testing.md](./migration-testing.md) · [backup-restore-testing.md](./backup-restore-testing.md)
- Security: [security-checklist](../08-security/security-checklist.md) · [threat-model](../08-security/threat-model.md) · [audit-policy](../08-security/audit-policy.md)
- API: [authorization](../06-api/authorization.md) · [errors](../06-api/errors.md) · [idempotency](../06-api/idempotency.md) · [concurrency](../06-api/concurrency.md) · [api-principles](../06-api/api-principles.md) · [endpoint-catalog](../06-api/endpoint-catalog.md)
- Architecture: [multi-tenancy](../04-architecture/multi-tenancy.md) · [data-isolation](../04-architecture/data-isolation.md) · [modular-monolith](../04-architecture/modular-monolith.md) · [event-architecture](../04-architecture/event-architecture.md)
- Product: [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md) · [business-rules](../02-product/business-rules.md) · [localization](../02-product/localization.md)
- Data: [invariants](../05-data/invariants.md) · [indexing-strategy](../05-data/indexing-strategy.md)
- Infra: [ci-cd](../10-infrastructure/ci-cd.md) · [logging](../10-infrastructure/logging.md)
- Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

DoD стандарти ягонаи сифатро муайян мекунад, то:
- ҳеҷ feature бе **тест, permission, audit, tenant check, migration-safety, docs, review, security** ба main наравад;
- reviewer ва муаллиф **як** checklist дошта бошанд (объективӣ, на завқӣ);
- хатарҳои маъмулии BuildHub (cross-tenant leak, IDOR, double-booking, money corruption) дар сатҳи PR **боздошта** шаванд, на дар prod.

DoD ба **сатҳҳо** тақсим мешавад: PR-level, Feature/Story-level, ва Release-level (§9, §10, §11).

## 2. Scope (Доира)

**Дар доира:** ҳар тағйири код (backend/frontend), схема, config ки ба main merge мешавад.

**Истисно (бо сабт):** hotfix-и фаврии prod метавонад gate-и муайянро баъдтар пур кунад (follow-up ticket-и ҳатмӣ), вале **ҳеҷ гоҳ** tenant-isolation ё security-blocker-ро skip намекунад.

## 3. Actors

| Actor | Масъулият |
|---|---|
| Author (муаллиф) | DoD checklist-ро пур мекунад пеш аз "ready for review" |
| Reviewer | DoD-ро тасдиқ мекунад; ягон "trust me" бе далел |
| CI pipeline | Gate-и автоматӣ (тест, lint, SAST, migration check) → [ci-cd](../10-infrastructure/ci-cd.md) |
| Tech lead | Waiver-и истисно (бо сабт ва мӯҳлат) |

## 4. Core principle (Принсипи асосӣ)

> Ҳар PR-и BuildHub бо ин ҳашт сутун санҷида мешавад: **Код · Тест · Permission · Audit · Tenant · Docs · Migration · Security** — плюс **Review**. Набудани ҳар кадоме ба resource-и tenant-scoped = **PR тайёр нест**.

## 5. Definitions (Таърифҳо)

- **Done** = merge-шаванда: тамоми gate-и §9 сабз + review тасдиқ.
- **Tenant-scoped change** = ламси модел/endpoint-и `company_id`-дор → tenant checklist ҳатмӣ.
- **Sensitive action** = booking, discount approval, contract, payment, role/permission change, file access → audit + authZ ҳатмӣ.
- **Blocker** = gate-и ҳатмӣ; PR-ро блок мекунад бе waiver.

## 6. The DoD checklist — Backend feature/PR

### 6.1 Код (Code)
- [ ] Код қоидаи вобастагии modular monolith-ро эҳтиром мекунад (танҳо ба `common` ва поёнтар; cross-domain фақат service layer + domain event; **ягон direct ORM reach-in**) → [modular-monolith](../04-architecture/modular-monolith.md).
- [ ] Money бо `Decimal`, currency-aware (TJS/USD), **ягон float**; correction = reversal (сторно), на mutate → [invariants](../05-data/invariants.md).
- [ ] Lint/format/type check сабз (ruff, mypy/типизатсия).
- [ ] Ягон secret/hardcoded credential; config аз env/secrets manager.
- [ ] Error-и unified envelope, ягон stack trace leak → [errors](../06-api/errors.md).

### 6.2 Тест (Test)
- [ ] Unit test барои мантиқи нав (happy + edge + failure).
- [ ] Integration/API test барои endpoint-и нав.
- [ ] Coverage-и мантиқи муҳим кофӣ (money, state transition, concurrency).
- [ ] Тести concurrency барои booking/stock/discount (optimistic lock + `SELECT FOR UPDATE`) → [concurrency](../06-api/concurrency.md).
- [ ] Idempotency test барои unsafe-repeatable op (Idempotency-Key) → [idempotency](../06-api/idempotency.md).

### 6.3 Permission (Авторизатсия)
- [ ] Ҳар endpoint permission `domain.action` дорад; **default-deny** (ягон endpoint бе authz) → [authorization](../06-api/authorization.md).
- [ ] Scope дуруст (company/branch/project/own).
- [ ] **IDOR test:** дастрасӣ ба object-и корбар/tenant дигар → 403/404 → [security-testing](./security-testing.md) §7.
- [ ] [permissions-matrix](../02-product/permissions-matrix.md) навсозӣ ва бо enforcement мувофиқ.
- [ ] `company_id`/`role`/`status` ҳеҷ гоҳ аз request body (mass-assignment guard).

### 6.4 Tenant check (Ҷудосозии tenant) — CRITICAL
- [ ] Модели нав `company_id (FK→Company)` + `TenantScopedManager`-и default дорад → [multi-tenancy](../04-architecture/multi-tenancy.md).
- [ ] Ҳар query филтри tenant дорад; `company_id` аз JWT context, **на аз input**.
- [ ] **Cross-tenant test:** корбари tenant A додаи tenant B-ро намебинад (list/detail/search/aggregate) → 404 → [data-isolation](../04-architecture/data-isolation.md), [security-testing](./security-testing.md) §8.
- [ ] UNIQUE constraint = `(company_id, …)`, на глобалӣ.
- [ ] Storage object key бо `company_id`-prefix (агар файл).

### 6.5 Audit
- [ ] Ҳар sensitive action → сатри `audit_log` (actor, company, action, entity, old/new, reason, request_id, ip, ts, source) → [audit-policy](../08-security/audit-policy.md).
- [ ] `audit_log` append-only боқӣ (ягон update/delete).

### 6.6 Migration
- [ ] `makemigrations --check` сабз (ягон drift).
- [ ] Reversible ё forward-fix ҳуҷҷатнок; zero-downtime (expand/contract) риоя.
- [ ] Backfill batch + idempotent + `company_id` дуруст.
- [ ] Migration review checklist пур → [migration-testing](./migration-testing.md) §14.
- [ ] Index-и лозимӣ илова (CONCURRENTLY барои табли калон) → [indexing-strategy](../05-data/indexing-strategy.md).

### 6.7 Events (агар domain event дорад)
- [ ] Event эълоншуда мувофиқи [event-architecture](../04-architecture/event-architecture.md); cross-domain фақат ба воситаи event, на ORM.
- [ ] WebSocket event (агар realtime) → [websocket-events](../06-api/websocket-events.md).

### 6.8 Docs
- [ ] Endpoint дар OpenAPI (drf-spectacular) ҳуҷҷатнок → [endpoint-catalog](../06-api/endpoint-catalog.md).
- [ ] Ҳуҷҷати домен/архитектура навсозӣ агар рафтор тағйир ёфт.
- [ ] Assumption/Open Question-и нав → [ASSUMPTIONS](../ASSUMPTIONS.md)/[OPEN_QUESTIONS](../OPEN_QUESTIONS.md), на "факт"-и тахминӣ.
- [ ] Business rule-и нав → [business-rules](../02-product/business-rules.md).

### 6.9 Security
- [ ] SAST/secret/SCA сабз (Bandit, Semgrep, gitleaks, pip-audit) → [security-testing](./security-testing.md).
- [ ] Input validation (serializer allowlist); output encoding.
- [ ] Файл: authorization **ПЕШ аз** signed URL; upload validation → [file-security](../08-security/file-security.md).
- [ ] Мувофиқи [security-checklist](../08-security/security-checklist.md) барои тағйири ҳассос; таҳдиди нав → [threat-model](../08-security/threat-model.md).

### 6.10 Localization (агар UI/матни корбар)
- [ ] Матни корбар тарҷумашаванда (TJ + RU), ягон hardcoded string → [localization](../02-product/localization.md).

### 6.11 Review
- [ ] ≥1 тасдиқи reviewer; ҳама comment ҳал.
- [ ] Reviewer tenant + permission + migration-ро мустақил тасдиқ кард.

## 7. The DoD checklist — Frontend feature/PR

- [ ] Компонент дар пакети дурусти monorepo (ui/api-client/auth/permissions/…); ягон нусхабардории мантиқ.
- [ ] Permission-gated UI (амали беиҷозат намоиш дода намешавад — вале сервер source-of-truth) → [permissions-matrix](../02-product/permissions-matrix.md).
- [ ] i18n (TJ + RU), ягон hardcoded матн.
- [ ] Responsive (web) → [09-frontend](../README.md).
- [ ] Error envelope дуруст handle (loading/error/empty state).
- [ ] Accessibility-и асосӣ (label, keyboard, contrast).
- [ ] Component test + муҳими flow test (масалан booking flow).
- [ ] Ягон token/secret дар bundle; API танҳо аз api-client.
- [ ] Type-check (TS) сабз, lint сабз.

## 8. Non-functional gates (сатҳи PR)

- [ ] Performance: ягон N+1-и нав; query дар budget; hot path бо тест (агар ламс) → [performance-testing](./performance-testing.md).
- [ ] Logging: лог-и структурӣ, ягон PII/secret дар лог → [logging](../10-infrastructure/logging.md).
- [ ] Backward compatibility API (versioned /api/v1/) → [api-principles](../06-api/api-principles.md).

## 9. Automated CI gates (блокатор)

→ [ci-cd](../10-infrastructure/ci-cd.md). Инҳо PR-ро **автоматӣ** блок мекунанд:

| Gate | Блок агар |
|---|---|
| Unit + integration test | ягон fail |
| Coverage threshold | зери ҳадди муайян дар код-и нав |
| Lint / type-check | хато |
| `makemigrations --check` | migration drift |
| Migration linter | unsafe op бе тасдиқ |
| SAST (Bandit/Semgrep) | high/critical |
| Secret scan (gitleaks) | ягон secret |
| SCA (pip-audit/npm audit/Trivy) | critical exploit |
| Tenant-isolation suite | ягон fail (**қатъӣ**) |
| AuthZ/IDOR suite | ягон fail |
| N+1 detector | query-и нав |

## 10. Feature / Story-level DoD (иловатан бар PR)

Барои story-и пурра (на танҳо як PR):
- [ ] Ҳама acceptance criteria-и story иҷро (аз [business-rules](../02-product/business-rules.md)/domain doc).
- [ ] End-to-end flow дар staging озмуда (масалан Lead → Booking → Contract → Payment).
- [ ] Permission-и story дар [permissions-matrix](../02-product/permissions-matrix.md) пурра.
- [ ] Notification-и марбут → [notification-matrix](../02-product/notification-matrix.md).
- [ ] Report/dashboard-и марбут → [reports-catalog](../02-product/reports-catalog.md).
- [ ] Хатар/edge case-и домен пӯшонида ва ҳуҷҷатнок.
- [ ] Demo-able ба PO; hidden behind feature flag агар нопурра.

## 11. Release-level DoD (пеш аз prod)

- [ ] [security-checklist](../08-security/security-checklist.md) — ягон [BLOCKER] боз.
- [ ] Migration план (expand/contract) тасдиқ + rollback → [migration-testing](./migration-testing.md).
- [ ] Backup/restore drill-и охирин сабз → [backup-restore-testing](./backup-restore-testing.md).
- [ ] Performance baseline бе regression → [performance-testing](./performance-testing.md).
- [ ] DAST baseline бе high → [security-testing](./security-testing.md).
- [ ] Monitoring/alert барои feature-и нав → [monitoring](../10-infrastructure/monitoring.md).
- [ ] Rollback plan-и деплой муайян.

## 12. Definition of Ready (пешниёз — кӯтоҳ)

DoD пур намешавад агар story аз аввал норавшан бошад. Story "Ready" аст, агар: acceptance criteria равшан, permission/role муайян, tenant-scope маълум, вобастагӣ маълум, design (агар UI) омода, edge case-и асосӣ пурсида шуда.

## 13. Edge cases & exceptions

- **Hotfix-и prod:** метавонад docs/perf-gate-ро баъдтар пур кунад бо follow-up ticket — вале **не** tenant/security/audit.
- **Feature flag:** код-и нопурра метавонад merge шавад агар flag-и хомӯш + тест — вале DoD-и қисми фаъол пур.
- **Spike/PoC:** DoD-и пурра лозим нест агар **merge нашавад** (throwaway branch).
- **Docs-only PR:** тест/migration gate мувофиқ нест — вале review ҳатмӣ.

## 14. Anti-patterns (рад)

- "Тестро баъд менависам" → рад; тест ҷузъи PR.
- "Tenant check лозим нест, ин endpoint дохилист" → рад; ҳама модели scoped санҷида.
- "Permission баъдтар" → рад; default-deny.
- "Migration reversible нест, майлаш" → рад бе forward-fix + backup.
- Float барои пул → рад қатъӣ.
- Direct ORM аз домени дигар → рад (event/service layer).

## 15. Risks

| Risk | Таъсир | Тадбир |
|---|---|---|
| DoD ҳамчун "формалӣ" пур мешавад | сифат паст | reviewer далел металабад, CI автоматӣ |
| Tenant check фаромӯш | cross-tenant leak | introspection suite + CI блоки қатъӣ |
| Waiver-и зиёд | gate бемаъно | waiver бо сабт + мӯҳлат + tech lead |
| DoD аз ҳад вазнин | суръати паст | сатҳбандӣ (PR/story/release), автоматизатсия |

## 16. Open questions

→ [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
- Ҳадди дақиқи coverage threshold?
- Оё DoD дар PR template (GitHub) ҳамчун checklist автоматӣ ҷойгир шавад?
- Сиёсати расмии waiver (кӣ, чанд вақт)?

## 17. Acceptance criteria (барои худи ин ҳуҷҷат)

- [ ] Checklist-и PR (backend + frontend) бо ҳашт сутун (код/тест/permission/audit/tenant/docs/migration/security) + review мавҷуд.
- [ ] CI gate-ҳо ба checklist харита.
- [ ] Feature-level ва release-level DoD муайян.
- [ ] Ба ҳамаи 4 ҳуҷҷати quality ва security-checklist пайваст.
- [ ] Anti-pattern ва exception равшан.

## 18. Related

- Performance gate → [performance-testing](./performance-testing.md)
- Security gate → [security-testing](./security-testing.md)
- Migration gate → [migration-testing](./migration-testing.md)
- Backup gate → [backup-restore-testing](./backup-restore-testing.md)
- Security checklist (release) → [security-checklist](../08-security/security-checklist.md)
