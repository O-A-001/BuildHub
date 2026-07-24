# Production Readiness — омодагӣ ба production (готовность к production)

> Домен: `10-infrastructure` · Ҳолат: **Pre-production / gate** · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Ин ҳуҷҷат checklist-и омодагии production ва **ҳолати воқеии** ҳар банд аст. Қоидаи қатъӣ: **ҳеҷ чиз бе далел (evidence) «production-ready» гуфта намешавад** — ҳар банд статус + асос/пайванд дорад.
>
> Пайвандҳо: [monitoring](./monitoring.md) · [alerting](./alerting.md) · [backup-restore](./backup-restore.md) · [disaster-recovery](./disaster-recovery.md) · [logging](./logging.md) · [container-architecture](../04-architecture/container-architecture.md) · [scalability](../04-architecture/scalability.md) · [multi-tenancy](../04-architecture/multi-tenancy.md) · [caching](../04-architecture/caching.md)
> Security: [security-checklist](../08-security/security-checklist.md) · [threat-model](../08-security/threat-model.md) · [incident-response](../08-security/incident-response.md) · [data-protection](../08-security/data-protection.md) · [audit](../03-domains/audit.md)
> API: [endpoint-catalog](../06-api/endpoint-catalog.md) · [errors](../06-api/errors.md) · Product: [permissions-matrix](../02-product/permissions-matrix.md)
> Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

Пеш аз он ки BuildHub tenant-и воқеӣ ва пули воқеӣ (payment ledger) қабул кунад, бояд **исбот** шавад, ки система бехатар, тобовар ва идорашаванда аст. Ин ҳуҷҷат:

- **Gate** аст — go/no-go барои production launch.
- Ҳар банди readiness-ро бо **evidence** (пайванд, drill, тест) вобаста мекунад.
- Ҳолати воқеиро нишон медиҳад — аксари ин ҳуҷҷатҳо **тарроҳӣ (design)** ҳастанд, on **implementation-и исботшуда**. Аз ин рӯ статуси ғолиб = «Planned/Design».

> **Қоидаи асосӣ:** статус «Ready» танҳо ҳангоме ки evidence-и амалӣ (drill гузашт, тест сабз, config фаъол дар prod) вуҷуд дорад. Design-doc мавҷуд бошад ҳам → «Design», on «Ready».

## 2. Scope (Доира)

**Дар доира:** readiness checklist аз рӯи домен (infra, data, security, observability, app, release, business/legal), status legend, blocking gate, go/no-go, sign-off.

**Берун аз доира:** детали ҳар домен (дар ҳуҷҷати мувофиқ линк шуда); feature-completeness-и MVP → [README](../README.md)/[product-map](../02-product/product-map.md); roadmap → `12-roadmap`.

## 3. Status legend (луғати ҳолат)

| Статус | Маъно | Шарти зарурӣ |
|---|---|---|
| ✅ **Ready** | Исботшуда дар prod-like/prod | Evidence: drill/тест сабз ё config фаъол |
| 🟡 **Design** | Ҳуҷҷат/тарроҳӣ ҳаст, implement нашуда | Design-doc линкшуда |
| 🟠 **Partial** | Қисман implement, evidence нопурра | Чӣ намерасад ишора шуда |
| ⛔ **Blocking** | Бе он launch мумкин нест ва тайёр нест | Gate §9 |
| ⬜ **Not started** | Ҳанӯз нашуда | — |
| ➖ **N/A (MVP)** | Берун аз MVP scope | [README](../README.md) NOT-MVP |

> **Эзоҳ:** дар ин марҳилаи ҳуҷҷатнависӣ, аксари бандҳо **🟡 Design** ҳастанд — ин **ростӣ** аст, on камбудӣ. «Production-ready» набояд бидуни evidence эълон шавад.

## 4. Infrastructure & platform

| Банд | Статус | Далел / эзоҳ |
|---|---|---|
| Container topology (app/worker/beat/channels) | 🟡 Design | [container-architecture](../04-architecture/container-architecture.md) |
| Managed PostgreSQL + connection pooling | 🟡 Design | pooler (pgBouncer-style), [scalability](../04-architecture/scalability.md) |
| Redis (cache + broker ҷудо DB) | 🟡 Design | [caching](../04-architecture/caching.md), broker eviction-safe |
| Object storage (S3/MinIO, private bucket) | 🟡 Design | signed URL + authz [file-storage](../04-architecture/file-storage.md) |
| Horizontal scale-out (stateless app) | 🟡 Design | [scalability](../04-architecture/scalability.md) |
| HA / failover (single-region) | 🟠 Partial | replication ≠ backup; hot standby ҳоло НЕ ([DECISIONS](../DECISIONS.md)) |
| Multi-region DR | ➖ N/A (MVP) | RTO баланд қабул ([disaster-recovery §6.2](./disaster-recovery.md)) |
| IaC (reproducible provisioning) | ⬜ Not started | Open Question — tool интихобнашуда |
| TLS / cert + auto-renew | 🟡 Design | cert-expiry alert [alerting §6.7](./alerting.md) |
| Secrets management | 🟠 Partial | vault/secret-store интихобнашуда → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) |

## 5. Data & backup

| Банд | Статус | Далел / эзоҳ |
|---|---|---|
| WAL archiving (PITR, ≤5m) | 🟡 Design | [backup-restore §](./backup-restore.md) |
| Base backup ҳаррӯза | 🟡 Design | [backup-restore](./backup-restore.md) |
| Offsite / cross-region copy | 🟡 Design | CRR |
| Backup encryption + object-lock (WORM) | 🟡 Design | [file-security](../08-security/file-security.md) |
| **Restore drill гузашт** | ⛔ Blocking | Ҳанӯз нашуда — бе ин backup = умед ([disaster-recovery §9](./disaster-recovery.md)) |
| RPO/RTO расмӣ тасдиқшуда | 🟠 Partial | Assumption, бизнес тасдиқ накарда |
| Single-tenant restore (no leakage) | 🟡 Design | [backup-restore](./backup-restore.md), [multi-tenancy](../04-architecture/multi-tenancy.md) |
| DB migration strategy (zero/low-downtime) | 🟡 Design | reversible migration, [background-jobs](../04-architecture/background-jobs.md) |
| Data model invariants enforced | 🟡 Design | [invariants](../05-data/invariants.md) (DB constraint + app) |

## 6. Security

| Банд | Статус | Далел / эзоҳ |
|---|---|---|
| Tenant isolation (middleware + TenantScopedManager) | 🟡 Design | [multi-tenancy](../04-architecture/multi-tenancy.md) |
| Cross-tenant query = ошкор + манъ | 🟠 Partial | тест-guard лозим ([alerting §6.7](./alerting.md) SEV-1) |
| AuthN (JWT + rotation, TOTP, phone OTP) | 🟡 Design | [DECISIONS](../DECISIONS.md) |
| AuthZ (RBAC + scope) | 🟡 Design | [permissions-matrix](../02-product/permissions-matrix.md) |
| Audit log append-only | 🟡 Design | [audit](../03-domains/audit.md) |
| Secrets on in git / env-only | 🟠 Partial | scan лозим |
| Threat model reviewed | 🟡 Design | [threat-model](../08-security/threat-model.md) |
| Security checklist гузашт | 🟠 Partial | [security-checklist](../08-security/security-checklist.md) |
| Rate limiting / brute-force protection | 🟡 Design | [alerting §6.7](./alerting.md) |
| Signed-URL authz пеш аз signing | 🟡 Design | [file-storage](../04-architecture/file-storage.md) |
| Pentest / security audit | ⬜ Not started | пеш аз launch тавсия |
| PII / data-protection (қонуни ҶТ) | 🟠 Partial | Open Question ([data-protection](../08-security/data-protection.md)) |

## 7. Observability & operations

| Банд | Статус | Далел / эзоҳ |
|---|---|---|
| Metrics (RED/USE, tenant-tagged) | 🟡 Design | [monitoring](./monitoring.md) |
| Dashboards (health/domain/business) | 🟡 Design | [monitoring §12](./monitoring.md) |
| Structured logging + request_id | 🟡 Design | [logging](./logging.md) |
| Alert thresholds configured | 🟡 Design | [alerting §6](./alerting.md) |
| On-call rotation + escalation | 🟠 Partial | 24/7 ownership тасдиқнашуда ([alerting §8](./alerting.md)) |
| Dead-man's switch (monitoring-blind) | 🟡 Design | [alerting §13](./alerting.md) |
| Health endpoints (`/healthz`,`/readyz`) | 🟡 Design | [monitoring §15](./monitoring.md) |
| Synthetic uptime prober | 🟡 Design | [monitoring §14](./monitoring.md) |
| Incident response runbook | 🟠 Partial | [incident-response](../08-security/incident-response.md) |
| DR runbook + drill | 🟠 Partial | runbook Design; drill ⛔ ([disaster-recovery](./disaster-recovery.md)) |
| Status page | ⬜ Not started | Open Question берунӣ/дохилӣ |

## 8. Application & API

| Банд | Статус | Далел / эзоҳ |
|---|---|---|
| Unified error envelope | 🟡 Design | [errors](../06-api/errors.md) |
| Pagination / filtering standard | 🟡 Design | [endpoint-catalog](../06-api/endpoint-catalog.md) |
| Idempotency-Key (unsafe repeatable) | 🟡 Design | booking/payment [DECISIONS](../DECISIONS.md) |
| Optimistic lock (row_version) + SELECT FOR UPDATE | 🟡 Design | booking/stock [invariants](../05-data/invariants.md) |
| Money = Decimal, currency-aware, reversal | 🟡 Design | [payments](../03-domains/payments.md) |
| API versioning `/api/v1/` + OpenAPI | 🟡 Design | drf-spectacular |
| i18n (TJ + RU) | 🟡 Design | [localization](../02-product/localization.md) |
| Feature flags / config mgmt | ⬜ Not started | — |
| Load / performance test | ⬜ Not started | SLO-и §[monitoring](./monitoring.md) исбот лозим |
| Automated test coverage (critical paths) | 🟠 Partial | `11-quality` |

## 9. Release engineering

| Банд | Статус | Далел / эзоҳ |
|---|---|---|
| CI (lint/test/build) | 🟠 Partial | `11-quality` |
| CD / deploy pipeline | ⬜ Not started | — |
| Rollback strategy | 🟡 Design | reversible migration, image pin |
| Blue-green / canary | ⬜ Not started | Post-MVP |
| DB migration in pipeline (safe order) | 🟡 Design | expand→migrate→contract |
| Maintenance mode / silence hook | 🟡 Design | [alerting §10](./alerting.md) |

## 10. Business & legal

| Банд | Статус | Далел / эзоҳ |
|---|---|---|
| SLA-и tenant расмӣ (RTO/RPO/uptime) | ⬜ Not started | [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) |
| Legal retention (қонуни ҶТ) | ⬜ Not started | Open Question ([backup-restore](./backup-restore.md)) |
| Data-loss / breach notification policy | 🟠 Partial | [disaster-recovery §8](./disaster-recovery.md) |
| ToS / privacy / data processing | ⬜ Not started | ҳуқуқӣ |
| Support / escalation ба tenant | ⬜ Not started | — |

## 11. Blocking gate (садди launch)

Бе ин бандҳо production launch **манъ** — ⛔ Blocking:

1. **Restore drill гузашт** (full + PITR) — backup-и исботнашуда = хатари data-loss ([disaster-recovery §9](./disaster-recovery.md)).
2. **Tenant isolation тест-guard** — cross-tenant leak = CRITICAL ([multi-tenancy](../04-architecture/multi-tenancy.md)).
3. **Alert → on-call end-to-end кор мекунад** — SEV-1 расид, ack/escalation ([alerting §14](./alerting.md)).
4. **Secrets on git, secret-store фаъол** ([security-checklist](../08-security/security-checklist.md)).
5. **Payment ledger invariant + idempotency тестшуда** — money integrity ([invariants](../05-data/invariants.md), [payments](../03-domains/payments.md)).
6. **TLS + auth (JWT/OTP) дар prod фаъол**.
7. **Backup encryption + offsite copy фаъол**.
8. **Health `/readyz` + LB integration** — bad instance аз traffic бароварда мешавад.

## 12. Go / No-Go decision

- **Go** танҳо агар ҳама ⛔ Blocking = ✅ Ready бо evidence, ва ҳеҷ Open Question-и critical кушода нест.
- **Rationale:** gate строгӣ → data-loss/money/tenant-leak-ро пеш аз launch дафъ мекунад.
- **Trade-off:** launch дертар; qabul шуд — зарари incident-и воқеӣ (ҳуқуқӣ/эътимод) хеле гаронтар.
- **Risk:** «green-washing» (Design-ро Ready ҳисоб кардан). **Mitigation:** evidence ҳатмӣ, sign-off аз ду нақш.
- **Alternative:** soft-launch бо 1-2 pilot tenant баъди Blocking-и §11 — қобили муҳокима ([OPEN_QUESTIONS](../OPEN_QUESTIONS.md)).

## 13. Current overall status (ҳолати умумии ҳозира)

**⛔ NOT production-ready.** Асос: платформа дар марҳилаи **тарроҳӣ/ҳуҷҷатнависӣ** аст; аксар бандҳо 🟡 Design ва ягон ⛔ Blocking (пеш аз ҳама restore drill, tenant-isolation guard, alert E2E, secrets, payment integrity) ҳанӯз evidence надоранд. Ин баҳогузорӣ **қасдан** «Ready» намегӯяд то далели амалӣ пайдо шавад — мувофиқи қоидаи §1.

## 14. Risks & Open Questions

- Бисёр Blocking-и §11 evidence надоранд → launch блок.
- 24/7 on-call, IaC tool, secret-store, status page, SLA-и расмӣ — ҳама Open Question ([OPEN_QUESTIONS](../OPEN_QUESTIONS.md)).
- Legal (retention, breach notification, ToS) → ҳуқуқӣ, тасдиқнашуда.
- Load/pentest ҳанӯз нашуда → SLO ва security исботнашуда.

## 15. Acceptance criteria (меъёри қабул)

- [ ] Ҳар банд статус + evidence-link дорад (ҳеҷ «Ready» бе далел).
- [ ] Blocking gate §11 рӯйхат ва ҳар кадом track-и evidence дорад.
- [ ] Go/No-Go бо sign-off аз ду нақш (SRE + eng lead) ҳуҷҷат мешавад.
- [ ] Ҳолати умумӣ ростона (§13) — «not ready» агар Blocking кушода.
- [ ] Checklist пеш аз ҳар launch/re-launch бознигарӣ мешавад.
- [ ] Open Question-и critical пеш аз Go пӯшида.
