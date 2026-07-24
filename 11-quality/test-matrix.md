# Test Matrix — Матрицаи Domain × Test-type

> Статус: Draft v1 · Модул: `11-quality/` · Ниг. [testing-strategy.md](./testing-strategy.md), [critical-scenarios.md](./critical-scenarios.md)

---

## 1. Purpose (Мақсад)

Ин матрица нишон медиҳад, ки **кадом domain** бо **кадом намуди тест** ва бо **кадом приоритет** пӯшонида мешавад. Мақсад: холигиҳои (пробел) coverage-ро зуд ёфтан ва фаҳмидан, ки кӯшиши тест ба куҷо равона шавад. Приоритет аз risk бармеояд, на аз андозаи код.

## 2. Легенда (Priority)

- **P0** — блокатор release; invariant-и критикӣ (tenant isolation, money, concurrency). Тест ҳатмӣ, gate.
- **P1** — муҳим; хатоӣ ба маълумот/дастрасӣ таъсир мерасонад. Тест пеш аз release.
- **P2** — муҳим, вале таъсир маҳдуд; тест дар давраи наздик.
- **P3** — камхатар / future.
- **`—`** — ба ин domain татбиқ намешавад.

Test-type-ҳо аз [testing-strategy.md §7](./testing-strategy.md#7-test-types--pyramid-намудҳои-тест--қалби-ҳуҷҷат).

## 3. Матрицаи асосӣ — Domain × Test-type

Сутунҳо: **U**=Unit · **Svc**=Service · **Perm**=Permission · **Ten**=Tenant-isolation · **API** · **ST**=State-transition · **Conc**=Concurrency · **Idem**=Idempotency · **Int**=Integration · **WS** · **Cel**=Celery · **Imp**=Import · **PDF** · **Sec**=Security · **E2E**

| Domain | U | Svc | Perm | Ten | API | ST | Conc | Idem | Int | WS | Cel | Imp | PDF | Sec | E2E |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| companies (tenant) | P1 | P1 | P0 | **P0** | P1 | — | — | — | P1 | — | — | — | — | P0 | P2 |
| accounts-memberships | P1 | P1 | **P0** | P0 | P1 | P2 | — | — | P1 | — | — | — | — | **P0** | P1 |
| subscriptions | P1 | P1 | P1 | P0 | P1 | P2 | — | P2 | P2 | — | P2 | — | — | P1 | P3 |
| properties (Project→Unit) | P1 | P1 | P1 | **P0** | P1 | P1 | — | — | P1 | P1 | — | **P0** | — | P1 | P1 |
| crm | P1 | P1 | P1 | P0 | P1 | P1 | — | — | P1 | P2 | P2 | P2 | — | P1 | P1 |
| clients | P1 | P1 | P1 | **P0** | P1 | P1 | — | — | P1 | — | — | P2 | — | P1 | P1 |
| bookings | P1 | P0 | P0 | **P0** | P1 | **P0** | **P0** | **P0** | P0 | **P0** | P2 | — | — | P1 | **P0** |
| approvals (discount) | P1 | P0 | **P0** | P0 | P1 | **P0** | P1 | P1 | P0 | P1 | P2 | — | — | **P0** | P1 |
| contracts | P1 | P0 | P0 | **P0** | P1 | **P0** | P1 | P1 | P0 | — | P2 | — | **P0** | P1 | P1 |
| payments | **P0** | **P0** | P0 | **P0** | P1 | **P0** | **P0** | **P0** | P0 | P2 | P1 | — | **P0** | **P0** | P1 |
| finance | **P0** | **P0** | P1 | P0 | P1 | P1 | P1 | P1 | P1 | — | P2 | P2 | P1 | P1 | P2 |
| construction | P1 | P1 | P1 | P0 | P1 | P1 | — | — | P1 | P2 | P2 | P2 | — | P1 | P2 |
| tasks-daily-reports | P1 | P1 | P1 | P0 | P1 | P1 | — | — | P1 | P2 | P2 | — | — | P1 | P2 |
| warehouses-inventory | P1 | P0 | P1 | P0 | P1 | P1 | **P0** | P1 | P1 | — | P2 | P2 | — | P1 | P2 |
| procurement | P1 | P1 | P1 | P0 | P1 | P1 | P1 | P1 | P1 | — | P2 | P2 | — | P1 | P3 |
| suppliers | P2 | P2 | P1 | P0 | P1 | P2 | — | — | P2 | — | — | P2 | — | P1 | P3 |
| contractors | P2 | P2 | P1 | P0 | P1 | P2 | — | — | P2 | — | — | — | — | P1 | P3 |
| employees | P2 | P2 | P1 | P0 | P1 | P2 | — | — | P2 | — | — | P2 | — | P1 | P3 |
| documents (files) | P1 | P1 | P0 | **P0** | P1 | — | — | — | P1 | — | P2 | — | P1 | **P0** | P2 |
| notifications | P1 | P1 | P1 | P0 | P1 | P2 | — | P1 | P1 | **P0** | **P0** | — | — | P1 | P2 |
| audit | P1 | P1 | P1 | P0 | P1 | — | — | — | P1 | — | — | — | — | **P0** | — |
| imports-exports | P1 | P1 | P1 | **P0** | P1 | P1 | — | P1 | P1 | — | P1 | **P0** | — | P1 | P2 |
| analytics (dashboard) | P2 | P2 | P1 | P0 | P1 | — | — | — | P2 | P2 | P2 | — | — | P1 | P2 |
| support (portal) | P2 | P2 | P1 | P0 | P1 | P2 | — | — | P2 | P2 | P2 | — | — | P1 | P2 |

> Домейнҳое, ки дар MVP нестанд (мас. AI/ecosystem), дар матрица наомадаанд. Ниг. `NOT MVP` дар [README.md](../README.md).

## 4. Cross-cutting suites (ба ҳама татбиқ)

Ин тестҳо на ба як domain, балки ба тамоми система тааллуқ доранд.

| Suite | Priority | Ҳадаф | Ниг. |
|---|---|---|---|
| Tenant-isolation global | **P0** | Ҳеҷ endpoint cross-tenant утечка надиҳад (parametrize аз endpoint catalog) | [data-isolation.md](../04-architecture/data-isolation.md) |
| Permission matrix global | **P0** | Ҳар (role,endpoint) мутобиқи matrix | [permissions-matrix.md](../02-product/permissions-matrix.md) |
| Money-integrity global | **P0** | Decimal, currency, сторно, ledger immutability | [payments.md](../03-domains/payments.md) |
| Architecture-fitness | P1 | Dependency rule (import-linter) | [modular-monolith.md](../04-architecture/modular-monolith.md) |
| API contract (schema) | P1 | OpenAPI мутобиқат, error envelope | [errors.md](../06-api/errors.md) |
| Audit-immutability | **P0** | append-only, ҳар mutation сабт | [audit-policy.md](../08-security/audit-policy.md) |
| Backup/restore drill | P1 | RPO/RTO, restorable | [backup-restore.md](../10-infrastructure/backup-restore.md) |
| Migration forward/back | P1 | `--check`, no data loss/leak | [testing-strategy.md §7.18](./testing-strategy.md) |
| Security (SAST/deps/authZ) | **P0** | injection, signed URL, JWT, OTP | [security-checklist.md](../08-security/security-checklist.md) |
| Perf smoke | P2 | chessboard, booking baseline | [scalability.md](../04-architecture/scalability.md) |

## 5. P0 hotspots (диққати аввалиндараҷа)

Ҷамъбасти ячейкаҳои **P0** — ин ҷо аввал тест навишта шавад:

1. **bookings** — Ten · ST · Conc · Idem · Svc · Perm · Int · WS · E2E → сценарияи two-users-one-unit.
2. **payments** — U · Svc · Ten · ST · Conc · Idem · Int · PDF · Sec → duplicate/partial payment, сторно.
3. **approvals** — Perm · ST · Svc · Sec → unauthorized price/discount change.
4. **companies/accounts/documents/audit/imports** — Ten/Perm/Sec → isolation ва authZ.
5. **notifications** — WS · Cel → failed notification/celery.

Ҳар кадоми инҳо → сценарияи мушаххас дар [critical-scenarios.md](./critical-scenarios.md).

## 6. Использование (Тарзи истифода)

- Ҳангоми PR: муайян кун domain-и таъсиршуда → сутунҳои P0/P1 бояд тест дошта бошанд.
- Reviewer: агар ячейка P0 бе тест бошад → PR блок.
- QA: матрица = харитаи regression suite; ячейкаҳои P0/P1 аввал автоматизатсия.

## 7. Open questions

- Оё warehouses concurrency (stock) дар MVP P0 аст ё P1? (ҳоло P0 гузошта — reservation collision имконпазир.)
- Analytics dashboard: оё snapshot-тест лозим?
- Порогҳои per-domain coverage? → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 8. Acceptance

- [ ] Ҳар domain-и MVP дар матрица сатр дорад.
- [ ] Ҳар ячейкаи P0 ба тести мавҷуд ё issue пайваст.
- [ ] Матрица бо [testing-strategy.md](./testing-strategy.md) ва [critical-scenarios.md](./critical-scenarios.md) мувофиқ.
