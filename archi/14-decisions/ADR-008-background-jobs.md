# ADR-008 — Background jobs: Celery + Redis (на RQ, на Dramatiq)

> **ADR (Architecture Decision Record).** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс.
> Ин ADR интихоби **task queue / background worker**-ро сабт мекунад. Меъмории амалӣ → [`../04-architecture/background-jobs.md`](../04-architecture/background-jobs.md).

| Майдон | Қиммат |
| --- | --- |
| **ID** | ADR-008 |
| **Мавзӯъ** | Background jobs & scheduled tasks — Celery + Celery Beat on Redis broker |
| **Статус** | **Accepted** |
| **Санаи баррасӣ** | 2026-07-25 |
| **Phase** | 1 (Core) |
| **Вобаста** | [ADR backend stack](../DECISIONS.md), [ADR-007](./ADR-007-authentication.md) (OTP/email send), [ADR-009](./ADR-009-realtime.md) (Redis дубора истифода), [ADR-010](./ADR-010-audit-log.md) (async audit sink) |

---

## 1. Context (Контекст)

BuildHub-и Django+DRF (ADR backend) request-response-и синхронӣ дорад, вале зиёда амал бояд **берун аз request** иҷро шавад то latency ва reliability таъмин гардад:

- **Fan-out delivery**: SMS OTP (ADR-007), email, push, notification (ниг. [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)).
- **Excel import** (MVP): parse/validate/upsert-и ҳазорон Unit — вазнин, retryable.
- **Signed-URL / file post-processing**: thumbnail, virus-scan hook (ниг. [`../04-architecture/file-storage.md`](../04-architecture/file-storage.md)).
- **Scheduled (periodic)**: payment-schedule due reminder, booking expiry (booking муваққатӣ → бекор кардани auto), overdue payment recalculation, report pre-aggregation (ниг. [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)).
- **Domain-event handlers**: cross-domain reaction тавассути event bus (ниг. [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md)) метавонад async бошад.

Талабот: **retry, scheduling (cron-like), reliability (durable broker), monitoring, ва multi-tenant safety** (task бояд `company_id`-ро ҳамл кунад ва tenant context барқарор кунад).

Инфрасохтор аллакай **Redis**-ро дорад (cache + Channels broker, ADR-004/ADR-009), пас broker-и алоҳида хароҷоти нав меорад.

---

## 2. Decision drivers (Омилҳо)

| # | Омил | Аҳамият |
| --- | --- | --- |
| D1 | Retry + error handling + dead-letter | Баланд |
| D2 | Scheduled/periodic tasks (cron) native | Баланд |
| D3 | Пухтагӣ бо Django/DRF ecosystem | Баланд |
| D4 | Мониторинг ва observability (Flower/metrics) | Миёна |
| D5 | Аз инфрасохтори мавҷуда (Redis) истифода | Миёна |
| D6 | Дастгирии broker-и durable (Redis/RabbitMQ) — миграция дар оянда | Миёна |
| D7 | Соддагии кор бо тими хурд | Миёна |

---

## 3. Considered options (Вариантҳо)

### Вариант A — Celery (+ Celery Beat) on Redis **← интихобшуда**
- **+** Стандарти де-факто дар Django; retry/backoff/`acks_late`/rate-limit built-in (D1); **Celery Beat** барои cron (D2); Flower monitoring (D4); broker-agnostic — Redis ҳозир, RabbitMQ баъдан бе тағйири код (D6); экосистемаи калон (D3).
- **−** Config-и мураккаб, вазни зиёд; Redis чун broker `acks_late` бо visibility-timeout нозукиҳо дорад.

### Вариант B — RQ (Redis Queue)
- **+** Хеле оддӣ, Redis-only, коди кам.
- **−** Scheduling native нест (`rq-scheduler` alohida, камтар пухта — D2); retry-и суст; workflow (chain/group/chord) нест; observability маҳдуд; Redis-lock-in (D6).

### Вариант C — Dramatiq
- **+** API-и тозатар аз Celery, middleware-based retry хуб (D1), Redis/RabbitMQ дастгирӣ (D6).
- **−** Ecosystem-и хурдтар, community/hiring камтар (D3, D7); scheduling через `periodiq` (камтар маъмул, D2); документация ва интегратсияи Django камтар аз Celery.

---

## 4. Decision outcome (Қарор ва асоснокӣ)

**Интихоб: Вариант A — Celery + Celery Beat, broker = Redis, result backend = Redis (ё DB барои муҳим).**

Тартиботи асосӣ:
- **Queues (мантиқан ҷудо)**: `default`, `notifications` (SMS/email/push — тезкор, retry), `imports` (Excel — дароз, alоҳида worker), `files` (post-processing), `periodic` (Beat-triggered), `events` (async domain-event handlers). Ҷудосозӣ то як queue-и вазнин queue-и тезро блок накунад.
- **Reliability**: `task_acks_late=True` + `task_reject_on_worker_lost=True`; idempotent tasks (мувофиқ бо Idempotency-Key дар API, ADR-009 api); retry бо exponential backoff + max_retries; failed → **dead-letter** (queue/DB) + alert.
- **Scheduling**: Celery Beat бо `DatabaseScheduler` (django-celery-beat) то schedule дар DB бошад ва аз admin идора шавад.
- **Multi-tenant safety**: ҳар task `company_id`-ро ба сифати arg мегирад; `@tenant_task` wrapper tenant-context-ро барқарор мекунад (ба ҷои middleware, ки дар worker нест). **Cross-tenant leak дар task = CRITICAL** — ниг. [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md).
- **Monitoring**: Flower + Prometheus exporter; task duration/failure metrics.

### 4.1 Rationale
Celery ягона вариантест, ки ҳамзамон **native scheduling (Beat)**, **retry/workflow пухта**, **broker-agnostic** ва **интегратсияи чуқури Django**-ро дар як бастаи стандартӣ медиҳад — ин D1+D2+D3+D6-ро якҷоя мепӯшонад. Redis чун broker аз инфрасохтори мавҷуда истифода мекунад (D5).

### 4.2 Trade-off
Мураккабии Celery-ро (config, worker topology, Redis visibility-timeout) қабул кардем ба ивази **feature-completeness ва camellow migration path**. RQ соддатар буд, вале scheduling ва reliability-и зарурро надошт.

### 4.3 Risk ва камкунӣ
| Хатар | Камкунӣ |
| --- | --- |
| Redis чун broker task-ро ҳангоми crash гум кунад | `acks_late`, visibility-timeout танзимшуда, idempotent tasks, durable result backend барои муҳим; роҳи миграция ба RabbitMQ кушода. |
| Duplicate execution (at-least-once) | Task-ҳо **idempotent** тарҳрезӣ мешаванд (natural key / idempotency record). |
| Tenant context дар worker гум | `@tenant_task` decorator ҳатмӣ; тест бар cross-tenant leak. |
| Queue backlog / poison message | Alohida queue, rate-limit, dead-letter + alert, `max_retries`. |
| Beat single-point scheduling | Як instance-и Beat (lock/leader) то дубора trigger нашавад; monitoring. |

### 4.4 Alternative rejected
- **RQ** рад: набудани scheduling ва reliability-и пухта — барои payment reminder/booking expiry (кор-и муҳим) хатарнок.
- **Dramatiq** рад: ecosystem/hiring/Django-integration камтар; бартарии техникиаш барои Phase 1 хароҷоти омӯзиш ва камтар маводро асоснок намекунад.

---

## 5. Security
- Task payload ба Redis meравад — **дар payload PII-и зиёд/secret нагузоред**; ба ҷои маълумот, `id` фиристед ва task аз DB кашад.
- Redis broker дар шабакаи хусусӣ, `requirepass`/TLS.
- Ниг. [`../08-security/data-protection.md`](../08-security/data-protection.md).

## 6. Audit
- Task-ҳое, ки ба domain state таъсир мерасонанд (масалан auto-cancel booking, payment recalculation), бояд дар [`audit_log`](./ADR-010-audit-log.md) бо `source=celery`, `actor=system` сабт кунанд.

## 7. Performance
- Worker autoscaling per queue; `notifications` бо concurrency баланд, `imports` бо concurrency паст + memory limit.
- Idempotency + chunking барои Excel import калон (ниг. business rules).

## 8. Testing
- Unit: task logic бо `CELERY_TASK_ALWAYS_EAGER` (синхронӣ).
- Integration: retry/backoff, dead-letter, Beat schedule fire, tenant-context restore.
- Load: notification fan-out + import concurrency.

## 9. Consequences
- **Мусбат**: retry/schedule/monitor тайёр; broker-migration осон; экосистема пухта.
- **Манфӣ**: як компоненти инфрасохтори бештар (worker + Beat process) барои deploy/monitor; Redis-и муштарак байни cache/Channels/broker бояд resource-planning шавад (Open Question).

## 10. Open questions
- Оё broker-и production бояд аз аввал **RabbitMQ** бошад (durability беҳтар) ё Redis кофист барои Phase 1? → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).
- Оё Redis-и ягона барои cache + Channels + broker кофист, ё instance-ҳои алоҳида? (resource contention).
- Result backend: Redis (тез, эфемерӣ) ё DB (durable) барои task-ҳои муҳим?

## 11. Acceptance
- [ ] Task бо retry + exponential backoff + dead-letter кор мекунад.
- [ ] Celery Beat schedule-ро аз DB иҷро мекунад (booking expiry, payment reminder).
- [ ] Task tenant-context-ро дуруст барқарор мекунад; cross-tenant leak тест шуда рад мешавад.
- [ ] Queue-ҳо ҷудо; import queue-и вазнин notification-ро блок намекунад.
- [ ] Flower/metrics мониторинги task медиҳад.

---
**Пайвандҳо:** [`../DECISIONS.md`](../DECISIONS.md) · [`../04-architecture/background-jobs.md`](../04-architecture/background-jobs.md) · [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md) · [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)
