# Monitoring & Observability — мониторинг ва мушоҳидапазирӣ (мониторинг и наблюдаемость)

> Домен: `10-infrastructure` · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Ин ҳуҷҷат муайян мекунад, ки BuildHub чиро **чен** мекунад (metrics), чӣ гуна **намоиш** медиҳад (dashboards), кай **alert** медиҳад ва чӣ гуна ҳама метрика **бо tenant тег** (tenant tagging) карда мешавад.
>
> Пайвандҳо: [logging](./logging.md) · [backup-restore](./backup-restore.md) · [background-jobs](../04-architecture/background-jobs.md) · [realtime-architecture](../04-architecture/realtime-architecture.md) · [caching](../04-architecture/caching.md) · [scalability](../04-architecture/scalability.md) · [multi-tenancy](../04-architecture/multi-tenancy.md) · [container-architecture](../04-architecture/container-architecture.md)
> Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
> Business metrics манбаъ: [reports-catalog](../02-product/reports-catalog.md) · Notifications: [notification-matrix](../02-product/notification-matrix.md)

---

## 1. Purpose (Мақсад)

BuildHub як **modular monolith** бо Postgres, Redis, Celery, Django Channels ва object storage аст ([container-architecture](../04-architecture/container-architecture.md)). Мушоҳидапазирӣ (observability) се савол ҷавоб медиҳад:

- **Оё система солим аст?** — uptime, latency, error rate (SLO).
- **Чаро суст/вайрон шуд?** — metrics + [logs](./logging.md) + trace бо як `request_id`.
- **Оё бизнес кор мекунад?** — booking, payment, contract-и воқеӣ ҷорӣ мешаванд?

Ва як талаби махсуси multi-tenant: ҳар signal бояд **аз рӯи tenant** буриш (breakdown) шавад, то noisy-neighbor ва incident-и як tenant пеш аз таъсир ба ҳама ошкор шавад.

## 2. Scope (Доира)

**Дар доира:**

- Metrics: application (Django/DRF), database (Postgres), cache/broker (Redis), Celery worker + queue, WebSocket (Channels).
- RED/USE method, SLI/SLO, error budget.
- Dashboards, alerting, uptime/synthetic checks.
- Business metrics (booking/payment/contract funnel).
- **Tenant tagging** ва мушкили cardinality.

**Берун аз доира:**

- Log pipeline, PII redaction, retention → [logging](./logging.md).
- Backup monitoring детал → [backup-restore](./backup-restore.md) (§12), ин ҷо танҳо alert-эй меорем.
- Report business logic → [reports-catalog](../02-product/reports-catalog.md) (ин ҷо operational metric, on BI report).
- Incident response runbook → `08-security/incident-response.md` (Open Question).
- Интихоби нативии vendor (Prometheus vs managed) → §19 Open Question; ин ҷо консепсия, on lock-in.

## 3. Actors (Иштирокчиён)

| Actor | Нақш |
|---|---|
| **Platform SRE / on-call** | Гиранда-и alert, соҳиби SLO/error budget. |
| **Backend developer** | Метрика-ро instrument мекунад (counter/histogram), dashboard-и домейнро мебинад. |
| **Metrics collector** (Prometheus-style) | Scrape/receive метрика аз `/metrics`. |
| **Dashboard (Grafana-style)** | Визуализатсия, tenant filter. |
| **Alertmanager** | Routing/dedup/silence, паём ба on-call. |
| **Super-admin (platform)** | Дидани cross-tenant health (берун аз tenant scope). |
| **Synthetic prober** | Blackbox uptime check аз берун. |

## 4. Definitions (истилоҳҳо)

- **Metric:** ададии вақт-силсилавӣ (time-series) — counter, gauge, histogram.
- **SLI (Service Level Indicator):** ченаки воқеии сифат (масалан % дархостҳои `<300ms`).
- **SLO (Objective):** ҳадаф барои SLI (масалан «99.9% дархост `<300ms`»).
- **Error budget:** иҷозаи вайронӣ (1 − SLO); харҷ шуд → freeze/фокус ба стабилият.
- **RED method:** Rate, Errors, Duration — барои request-driven (API).
- **USE method:** Utilization, Saturation, Errors — барои resource (CPU, DB, queue).
- **Cardinality:** миқдори комбинатсияи label; labelи `tenant` онро зиёд мекунад — §11 хатар.
- **Tenant tagging:** илова кардани `company_id` (ё анонимизатсияи он) ба метрика барои per-tenant буриш.
- **Golden signals:** latency, traffic, errors, saturation.

## 5. Metrics — Application (Django/DRF)

**RED per endpoint (label: `method`, `route`, `status`, `tenant`):**

| Metric | Навъ | Мақсад |
|---|---|---|
| `http_requests_total` | counter | Rate & error rate (аз рӯи `status`) |
| `http_request_duration_seconds` | histogram | p50/p95/p99 latency |
| `http_requests_in_flight` | gauge | concurrency/saturation |
| `drf_throttled_total` | counter | rate-limit hits |
| `auth_login_total{result}` | counter | login success/fail (brute-force signal) |
| `idempotency_replay_total` | counter | такрори Idempotency-Key ([idempotency](../06-api/idempotency.md)) |
| `optimistic_lock_conflict_total` | counter | `row_version` collision (booking/stock concurrency) |

**Route бояд template бошад** (`/api/v1/units/{id}`, on `/units/123`) — вагарна cardinality таркиш мекунад.

## 6. Metrics — Database (PostgreSQL)

USE + query health (postgres_exporter-style):

| Metric | Мақсад |
|---|---|
| `pg_up`, `pg_connections{state}` | availability, connection pool saturation (idle/active/idle-in-txn) |
| `pg_stat_activity_max_tx_duration` | long/stuck transaction (SELECT FOR UPDATE hang) |
| `pg_locks{mode}`, deadlock count | lock contention (booking/stock) |
| `pg_replication_lag_seconds` | replica lag (агар replica бошад) → таъсир ба backup/PITR |
| `pg_stat_database_xact_rollback` | rollback rate |
| slow query (`pg_stat_statements`) | top-N кунд, mean_exec_time |
| DB size / table bloat | рушд, планшет барои vacuum |

> **Tenant-aware DB:** SHARED SCHEMA аст — Postgres-metric худ per-tenant нест. Per-tenant DB load аз app layer меояд (query count/duration бо `tenant` label дар §5), on аз exporter.

## 7. Metrics — Redis (cache + broker)

| Metric | Мақсад |
|---|---|
| `redis_up`, `redis_connected_clients` | availability |
| `redis_memory_used_bytes` / maxmemory | saturation, eviction хатар |
| `redis_evicted_keys_total` | cache eviction (мушкили hit-rate) |
| `redis_keyspace_hits/misses` | cache hit ratio → [caching](../04-architecture/caching.md) |
| `redis_commands_duration` | latency |
| broker list length (Celery queue) | ниг. §8 |

> Cache vs broker vs durable-и Redis-ро **ҷудо** мониторинг кун (алоҳида instance/db) — eviction дар cache бехатар, дар broker фалокат.

## 8. Metrics — Celery + Queue (background jobs)

Ниг. [background-jobs](../04-architecture/background-jobs.md). Label: `queue`, `task_name`, `tenant`.

| Metric | Навъ | Мақсад |
|---|---|---|
| `celery_queue_length{queue}` | gauge | **backlog** — сигнали асосии саломатӣ |
| `celery_task_runtime_seconds{task}` | histogram | давомнокӣ |
| `celery_tasks_total{task,state}` | counter | success/failure/retry rate |
| `celery_task_retries_total` | counter | retry storm |
| `celery_worker_up` / active workers | gauge | capacity |
| `celery_task_latency_seconds` | histogram | вақти интизор дар queue (enqueue→start) |
| `celery_dlq_length` | gauge | poison/dead-letter task |
| `celery_beat_last_success` | gauge | scheduled job (booking-expiry, reminders) кор кард? |

**Хатари калидӣ:** queue backlog рушд → notification/PDF/report ба таъхир → таъсири бизнес. Alert барои `queue_length > threshold` ва `beat_last_success` кӯҳна.

## 9. Metrics — WebSocket / Channels (realtime)

Ниг. [realtime-architecture](../04-architecture/realtime-architecture.md).

| Metric | Мақсад |
|---|---|
| `ws_connections_active{tenant}` | connection count, per-tenant |
| `ws_messages_total{direction}` | throughput |
| `ws_auth_failures_total` | auth хато дар handshake |
| `ws_channel_group_size` | fan-out калон (chessboard update) |

## 10. Business metrics (метрикаи бизнес)

Operational counter (наздик-realtime, on BI). Манбаи ҳақиқати ҳисобот → [reports-catalog](../02-product/reports-catalog.md); ин ҷо танҳо signal-и саломатии бизнес:

| Metric (label `tenant`) | Чаро |
|---|---|
| `booking_created_total`, `booking_expired_total` | воронка кор мекунад; ногаҳон 0 = вайронӣ |
| `booking_active` (gauge) | Unit-ҳои band |
| `contract_signed_total` | конверсия |
| `payment_received_total{currency}`, `payment_amount_sum` | ҷараёни пул (TJS/USD ҷудо) |
| `discount_approval_pending` (gauge) | queue-и тасдиқ ([approvals](../03-domains/approvals.md)) |
| `lead_created_total`, funnel stage | CRM саломатӣ |
| `excel_import_rows{result}` | import success/fail |
| `notification_sent_total{channel,result}` | SMS/email delivery ([notification-matrix](../02-product/notification-matrix.md)) |

**Қоида:** business metric = **counter/gauge-и агрегатӣ**, ҳеҷ PII/суммаи танҳо-як-мизоҷ дар label. Money как `_sum` gauge, on per-payment series.

**Тезиси муҳим:** *«Payment == 0 дар 30 дақиқа»* аксар вақт зудтар аз metric-и техникӣ incident-ро ошкор мекунад — business metric = дар кунҷи мониторинг ҷои аввал.

## 11. Tenant tagging (тегкунии tenant) — сиёсат ва cardinality

**Мақсад:** ошкори incident/noisy-neighbor-и як tenant пеш аз таъсир ба ҳама, ва per-tenant SLO.

**Мушкил — cardinality:** `label=company_id` × метрика × route → миллионҳо series → collector мемирад ва хароҷот таркиш.

**Сиёсат (assumption, §19):**

| Қабат | Tenant label? | Роҳ |
|---|---|---|
| Business metrics (§10) | **Ҳа**, `tenant` | Tenant-ҳо маҳдуданд; арзиш баланд |
| Celery/queue | Ҳа, вале **top-N + `other`** | Backlog per-tenant муҳим, вале cap |
| HTTP RED (§5) | **Не бо default**; `tenant` танҳо дар error/slow exemplar | Пешгирии cardinality; per-tenant аз [logs](./logging.md) |
| DB/Redis exporter | **Не** (infra-level) | Per-tenant аз app query metric |

**Техника:**
- `tenant` label = **опак ID/hash**, on номи ширкат (PII дар metric манъ).
- **Bounded label**: танҳо top-N tenant бо ном, боқӣ → `other` (агар collector cap-и native надорад).
- **Exemplars/high-cardinality → tracing/logs**, on metric series.
- Per-tenant deep-dive: аз [logging](./logging.md) бо `company_id` filter, on Prometheus.

**Trade-off:** камтар tenant label = camтар cardinality/хароҷот, вале per-tenant granularity камтар. Барои MVP: full tenant label фақат дар business + bounded дар queue.

## 12. Dashboards (лавҳаҳо)

| Dashboard | Аудитория | Мазмун |
|---|---|---|
| **Platform Health (SLO)** | on-call | golden signals, error budget burn, uptime |
| **API / RED** | backend | rate, error%, p95/p99 per route |
| **Database** | SRE | connections, locks, slow query, replication lag |
| **Celery & Queues** | backend/SRE | backlog, task failure, retry, beat, DLQ |
| **Redis** | SRE | memory, eviction, hit-rate |
| **Realtime** | backend | ws connections, message rate |
| **Business Pulse** | product + SRE | booking/payment/contract funnel (tenant filter) |
| **Per-Tenant Drill** | super-admin | як tenant: request rate, error, queue share, business |

Ҳар dashboard **tenant filter** дорад (аз bounded label). Business Pulse = ҷои аввали incident-и «беимперактивӣ».

## 13. Alerting & SLO (огоҳкунӣ)

**SLO (assumption — бизнес тасдиқ кунад, §19):**

| SLI | SLO ҳадаф |
|---|---|
| API availability (non-5xx) | 99.9% моҳона |
| API latency p95 | < 300ms |
| Booking/payment write success | 99.95% |
| Celery task success (money/stock) | 99.99% |

**Alert (multi-window burn rate + threshold):**

| Alert | Шарт | Severity |
|---|---|---|
| High error rate | 5xx > 1% дар 5 мин | Page |
| Latency SLO burn | p95 > 300ms устувор | Page |
| DB connections saturation | > 85% pool | Page |
| Celery backlog | `queue_length > N` дар 10 мин | Page |
| Beat stalled | `beat_last_success` > 2× interval | Page |
| DLQ non-empty | `dlq_length > 0` | Ticket |
| Redis eviction (broker) | eviction > 0 дар broker | Page |
| Backup failed/stale | аз [backup-restore](./backup-restore.md) | Page |
| Business anomaly | `payment_received == 0` дар 30 мин (соати корӣ) | Ticket→Page |
| Per-tenant error spike | як tenant error ≫ baseline | Ticket |
| Auth brute-force | `auth_login{fail}` spike | Ticket (security) |

**Принсип:** alert = **actionable**; ҳар page runbook дорад. Symptom-based (SLO burn), on cause-based-и танҳо, то alert fatigue кам шавад.

## 14. Uptime / Synthetic monitoring (санҷиши берунӣ)

- **Blackbox prober** аз берун (region-и дигар): `/healthz` (liveness), `/readyz` (DB+Redis+broker readiness), TLS expiry.
- **Synthetic journey:** login → чессборд бор шуд → API-и units 200. Ошкори «сафҳа боло вале login вайрон».
- Public status page (Open Question — берунӣ ба tenant?).
- Синтетик tenant-нейтралӣ бошад (тест-account, on production tenant).

## 15. Health endpoints (нуқтаҳои саломатӣ)

```text
GET /healthz  → 200 агар процесс зинда (liveness)
GET /readyz   → 200 агар DB + Redis + broker дастрас (readiness; на ready → аз LB бароварда)
GET /metrics  → Prometheus exposition (танҳо дохилӣ/authz — PII/business лик набояд)
```

`/metrics` бояд **network-restricted** ё authenticated бошад — берун набарояд (business/tenant signal лик).

## 16. Security & privacy дар мониторинг

- **Ягон PII дар metric label** — на телефон, на ном, на суммаи як-мизоҷ. `tenant` = опак ID.
- `/metrics` дастрасии маҳдуд (§15).
- Metric-и auth (login fail, throttle) сигнали амниятӣ — ба security alert.
- Dashboard-и per-tenant танҳо super-admin (cross-tenant view) → audit ([audit](../03-domains/audit.md)).
- Ниг. PII redaction барои logs → [logging](./logging.md).

## 17. Performance & cost

- Cardinality = хароҷоти асосӣ (§11). Route template + bounded tenant label ҳатмӣ.
- Histogram bucket-ро оқилона интихоб кун (латентсия) — зиёдатӣ = series bloat.
- Scrape interval trade-off: тезтар = granular вале гарон; 15–30s барои MVP (assumption).
- Retention-и metric ≠ retention-и log; long-term downsample (§19).

## 18. Testing (санҷиш)

- Alert-тест: incident-и сунъӣ (queue-ро банд кун, DB conn-ро тамом кун) → alert меояд?
- Dashboard санҷиши tenant-filter: намоиши як tenant дигарро лик намекунад?
- Cardinality guard: CI санҷиши label-и нав (route template, on raw ID).
- Synthetic journey дар staging.

## 19. Risks & Open Questions

**Риски:**

- Cardinality explosion аз `tenant`/`route` label → collector OOM, хароҷот. Mitigation §11.
- Alert fatigue → SLO/symptom-based + runbook.
- PII дар label тасодуфан → CI guard + review.
- `/metrics` лик → network policy.

**Open Questions** (→ [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)):

- Stack-и мушаххас: self-host Prometheus+Grafana vs managed (Datadog/Grafana Cloud) — хароҷот vs ops. **Assumption:** Prometheus-style.
- SLO расмӣ per plan/tenant (SLA-и subscription → [subscriptions](../03-domains/subscriptions.md)).
- Tracing (OpenTelemetry) дар MVP ё Phase 2? (correlation бо [logging](./logging.md) `request_id`).
- Public status page барои tenant?
- Метрика retention/downsample муҳлат.

## 20. Acceptance criteria (меъёри қабул)

- [ ] App/DB/Redis/Celery/queue/WebSocket метрика ҷамъоварӣ мешавад.
- [ ] `/healthz`, `/readyz`, `/metrics` (маҳдуд) мавҷуд.
- [ ] Dashboard-ҳои §12 сохта, ҳар кадом tenant filter дорад.
- [ ] Business Pulse dashboard: booking/payment/contract funnel per tenant.
- [ ] Tenant tagging сиёсат татбиқшуда (bounded, опак ID, ягон PII) — §11.
- [ ] Alert-ҳои §13 бо runbook; page vs ticket ҷудо.
- [ ] Uptime/synthetic prober аз берун фаъол.
- [ ] Cardinality guard дар CI; route template, on raw ID.
- [ ] Backup/beat/DLQ alert васлшуда.
- [ ] SLO/error budget ҳуҷҷатнок (ҳатто Assumption) ва бо бизнес ҳамоҳанг.
