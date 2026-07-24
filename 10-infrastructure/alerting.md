# Alerting & On-call — огоҳкунӣ ва навбатдорӣ (оповещения и дежурство)

> Домен: `10-infrastructure` · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Ин ҳуҷҷат threshold-ҳои мушаххаси **alert**, severity, routing channel, on-call rotation ва escalation-и BuildHub-ро муайян мекунад. [monitoring](./monitoring.md) чиро чен мекунем ва §13 alerting-и умумиро дорад; ин ҷо **арзиши аниқ, канал ва одам** аст.
>
> Пайвандҳо: [monitoring](./monitoring.md) · [logging](./logging.md) · [backup-restore](./backup-restore.md) · [disaster-recovery](./disaster-recovery.md) · [production-readiness](./production-readiness.md) · [background-jobs](../04-architecture/background-jobs.md) · [realtime-architecture](../04-architecture/realtime-architecture.md) · [multi-tenancy](../04-architecture/multi-tenancy.md)
> Домен: [payments](../03-domains/payments.md) · [notifications domain](../03-domains/notifications.md) · [audit](../03-domains/audit.md)
> Security: [incident-response](../08-security/incident-response.md) · [threat-model](../08-security/threat-model.md) · [security-checklist](../08-security/security-checklist.md)
> Product: [notification-matrix](../02-product/notification-matrix.md) · [reports-catalog](../02-product/reports-catalog.md)
> Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Alerting мушкилиро **пеш аз** он ки tenant шикоят кунад ба одами дуруст мерасонад. Се талаб:

- **Actionable:** ҳар alert-и `Page` runbook ва амали аниқ дорад; сигнали бе амал = ticket ё dashboard, on page.
- **Ба severity мувофиқ:** money/security/data-loss → фавран; degradation → soft; noise → suppress.
- **Multi-tenant огоҳ:** incident-и як tenant (noisy neighbor, per-tenant error spike) бояд ҷудо ошкор шавад, on дар шумораи умумӣ гум.

**Ғайри-мақсад:** SLO/SLI формулаҳо → [monitoring §13](./monitoring.md); DR runbook → [disaster-recovery](./disaster-recovery.md); security incident handling → [incident-response](../08-security/incident-response.md).

## 2. Scope (Доира)

**Дар доира:** threshold-ҳо (error, latency, saturation, queue, business, security, backup), severity ladder, routing channel, on-call rotation, escalation policy, silence/maintenance, alert lifecycle ва тестонии alert.

**Берун аз доира:** метрика-инструментатсия ([monitoring](./monitoring.md)), log pipeline ([logging](./logging.md)), backup mechanics ([backup-restore](./backup-restore.md)), DR декизия ([disaster-recovery](./disaster-recovery.md)).

## 3. Actors (Иштирокчиён)

| Actor | Нақш |
|---|---|
| **Primary on-call (SRE)** | Гиранда-и аввали page, тасдиқ (ack), triage, mitigation. |
| **Secondary on-call** | Escalation агар primary дар N дақиқа ack накунад. |
| **Engineering lead / IC** | Incident Commander барои SEV-1/SEV-2, координатсия. |
| **Alertmanager (router)** | Group/dedup/silence/route → канал. |
| **Security on-call** | Гиранда-и alert-и амниятӣ ([incident-response](../08-security/incident-response.md)). |
| **Finance/Ops (business hours)** | Гиранда-и business-anomaly ticket (payment/notification stall). |
| **Super-admin (platform)** | Дидани cross-tenant health, тасдиқи амали platform-wide. |

## 4. Definitions (истилоҳҳо)

- **Alert:** шарт (rule) дар болои метрика/лог, ки firing/resolved мешавад.
- **Severity:** дараҷаи таъсир — SEV-1…SEV-4 (§5).
- **Page:** огоҳии фаврӣ бо садо/эскалатсия (PagerDuty/Opsgenie-style push+SMS+call).
- **Ticket:** огоҳии ғайрифаврӣ (Slack/email/tracker), дар соати корӣ.
- **Ack (acknowledge):** on-call тасдиқ кард, ки кор мебарад — таймери escalation қатъ.
- **Escalation:** агар ack/resolve нашуд → навбати баландтар.
- **Burn rate:** суръати сарфи error budget (multi-window: масалан 1h ва 5m).
- **Silence / maintenance window:** пахши муваққатии alert ҳангоми кори банақшагирифта.
- **Flapping:** alert такрор firing/resolve — бо `for:` (dwell) ва hysteresis пахш мешавад.

## 5. Severity ladder (нардбони вазнинӣ)

| Severity | Маъно | Мисол | Канал | Ҳадафи ҷавоб (ack) |
|---|---|---|---|---|
| **SEV-1** | Outage / data-loss / money-loss / security breach | API down, DB corruption, payment ledger вайрон, backup+PITR имконнопазир, active breach | **Page** (call+SMS+push) + IC | ≤ 5 дақиқа, 24/7 |
| **SEV-2** | Degradation-и ҷиддӣ, як домейн вайрон, SLO burn тез | p95 > 300ms устувор, Celery money-queue band, DLQ рушд, single-tenant down | **Page** (push+SMS) | ≤ 15 дақиқа, 24/7 |
| **SEV-3** | Degradation-и маҳдуд, риски ояндадор | disk 80%, queue backlog оҳиста, notification delivery паст | **Ticket** (Slack) + page агар бадтар шавад | ≤ 1 соати корӣ |
| **SEV-4** | Информатсионӣ / hygiene | cert 30 рӯз то expiry, drill муваффақ, capacity trend | **Ticket** (Slack/email) | навбати оддӣ |

> **Assumption:** ин ҳадафҳои ack ([ASSUMPTIONS](../ASSUMPTIONS.md)) — бизнес бояд SLA-и расмии tenant тасдиқ кунад ([OPEN_QUESTIONS](../OPEN_QUESTIONS.md)).

## 6. Alert thresholds (threshold-ҳои мушаххас)

Ҳар threshold: метрика ([monitoring](./monitoring.md)), шарт, dwell (`for`), severity, runbook. Арзишҳо **baseline-и MVP** — пас аз ҷамъшавии baseline воқеӣ tune мешаванд (§16).

### 6.1 Errors (хатоҳо)

| Alert | Шарт | `for` | Severity |
|---|---|---|---|
| High 5xx rate | `rate(5xx)/rate(all) > 1%` | 5m | SEV-2 |
| Critical 5xx rate | `> 5%` ё ягон endpoint > 25% | 2m | SEV-1 |
| Error-budget fast burn | burn rate > 14.4× (1h+5m window) | — | SEV-2 |
| Error-budget slow burn | burn rate > 6× (6h+30m) | — | SEV-3 |
| Per-tenant error spike | tenant 5xx ≫ 5× baseline-и худаш | 10m | SEV-3 (ticket) |
| Unhandled exception surge | `exception_total` spike нав дар deploy | 5m | SEV-2 |

### 6.2 Latency (таъхир)

| Alert | Шарт | `for` | Severity |
|---|---|---|---|
| API p95 SLO burn | `http_p95 > 300ms` | 10m | SEV-2 |
| API p99 spike | `http_p99 > 1s` | 5m | SEV-3 |
| DB slow query surge | `pg_slow_query > baseline` | 10m | SEV-3 |
| WebSocket latency | `ws_message_lag > 2s` (chessboard fan-out) | 5m | SEV-3 |

### 6.3 Saturation / resource (сер шудан)

| Alert | Шарт | `for` | Severity |
|---|---|---|---|
| DB connection pool | `> 85%` pool ишғол | 5m | SEV-2 |
| DB connection critical | `> 95%` | 2m | SEV-1 |
| CPU/memory host | `> 90%` | 10m | SEV-3 |
| Disk (DB/storage) | `> 80%` | — | SEV-3 |
| Disk critical | `> 90%` | — | SEV-2 |
| Redis memory / eviction (cache) | eviction > 0 | 5m | SEV-3 |
| Redis eviction (broker) | eviction > 0 дар broker DB | 1m | SEV-2 (job-loss риск) |

### 6.4 Queue depth / background jobs (навбат)

Манбаъ: [background-jobs](../04-architecture/background-jobs.md), [monitoring §8](./monitoring.md).

| Alert | Шарт | `for` | Severity |
|---|---|---|---|
| Celery backlog (default) | `queue_length > 1000` | 10m | SEV-3 |
| Celery backlog (money/stock queue) | `queue_length > 100` | 5m | SEV-2 |
| Task age high | oldest task age > 5m дар money-queue | 5m | SEV-2 |
| Worker down | active workers == 0 | 1m | SEV-1 |
| Beat stalled | `beat_last_success > 2×` interval | — | SEV-2 |
| DLQ non-empty | `dlq_length > 0` | — | SEV-2 (money/stock), SEV-3 (дигар) |
| Task failure rate | `task_fail_rate > 5%` | 10m | SEV-3 |

### 6.5 Failed payments (пардохти ноком)

Манбаъ: [payments domain](../03-domains/payments.md). Money = ledger-like, immutable; хатои коркард риски мустақими молиявӣ/эътимод.

| Alert | Шарт | `for` | Severity |
|---|---|---|---|
| Payment write failure | `payment_write_fail_total > 0` | — | SEV-2 |
| Payment task in DLQ | payment task ба DLQ афтод | — | SEV-1 |
| Receipt/PDF generation fail | `receipt_gen_fail_rate > 2%` | 15m | SEV-3 |
| Ledger invariant violation | reversal/balance check fail ([invariants](../05-data/invariants.md)) | — | SEV-1 |
| Payment throughput anomaly | `payment_received == 0` дар 60m (соати корӣ) | — | SEV-3 → SEV-2 |
| Idempotency conflict surge | такрори `Idempotency-Key` clash spike | 10m | SEV-3 |

### 6.6 Failed notifications (огоҳии нокоми корбар)

Манбаъ: [notification-matrix](../02-product/notification-matrix.md), [notifications domain](../03-domains/notifications.md). Фарқ: **notification** = SMS/email/OTP ба корбар; **alert** = сигнал ба on-call.

| Alert | Шарт | `for` | Severity |
|---|---|---|---|
| SMS/OTP delivery fail | `notification_sent_total{result=fail}` > 10% | 10m | SEV-2 (OTP = login блок) |
| Email delivery fail | fail rate > 20% | 15m | SEV-3 |
| Provider down | provider 5xx/timeout устувор | 5m | SEV-2 |
| Notification queue backlog | pending > 500 | 10m | SEV-3 |
| OTP send total zero | `otp_sent == 0` дар 30m (соати корӣ) | — | SEV-2 (login оффлайн?) |

### 6.7 Security (амният)

Манбаъ: [threat-model](../08-security/threat-model.md), [audit](../03-domains/audit.md). Роут → **security on-call**.

| Alert | Шарт | `for` | Severity |
|---|---|---|---|
| Cross-tenant query detected | ягон query бе `company_id` scope ([multi-tenancy](../04-architecture/multi-tenancy.md)) | — | **SEV-1** |
| Auth brute-force | `auth_login{fail}` spike аз як IP/account | 5m | SEV-2 (security) |
| Privilege escalation attempt | RBAC deny surge / role change ғайримунтазар | 5m | SEV-2 |
| Signed-URL abuse | signed URL 403/authz fail spike ([file-security](../08-security/file-security.md)) | 10m | SEV-3 |
| Audit log write fail | `audit_write_fail > 0` (append-only вайрон) | — | SEV-1 |
| Suspicious admin action | super-admin cross-tenant action бе reason | — | SEV-2 |
| WAF/rate-limit spike | 429 surge / bot pattern | 10m | SEV-3 |

### 6.8 Backup / DR fail (нокомии backup)

Манбаъ: [backup-restore](./backup-restore.md), [disaster-recovery](./disaster-recovery.md).

| Alert | Шарт | `for` | Severity |
|---|---|---|---|
| Backup job failed | base backup / logical dump exit != 0 | — | SEV-2 |
| WAL archiving stalled | `wal_last_archived_age > 15m` (RPO риск) | — | SEV-2 |
| Backup stale | охирин backup муваффақ > 26h | — | SEV-2 |
| Offsite/CRR replication lag | copy ба region-и дигар оҳиста/қатъ | 30m | SEV-3 |
| Restore drill failed | drill pass/fail == fail ([backup-restore §](./backup-restore.md)) | — | SEV-2 |
| Object-lock/immutability off | WORM policy нест дар backup bucket | — | SEV-2 (security) |

## 7. Routing & channels (роут ва каналҳо)

| Severity | Аввал | Escalation (агар ack нашуд) |
|---|---|---|
| SEV-1 | Push + SMS + phone call → primary; ҳамзамон IC + lead | 5m → secondary; 10m → engineering manager |
| SEV-2 | Push + SMS → primary | 15m → secondary |
| SEV-3 | Slack `#alerts` (ticket) | Агар шарт бадтар шавад → auto-promote ба page |
| SEV-4 | Slack `#alerts-info` / email digest | — |
| Security (ҳама) | ба **security on-call** канал ҷудо + primary | [incident-response](../08-security/incident-response.md) |
| Business anomaly | Slack `#ops-finance` (соати корӣ) | Такрор → SEV-2 page |

**Каналҳо (Assumption — vendor интихобнашуда, [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)):**

- **Pager (PagerDuty / Opsgenie / Grafana OnCall):** SEV-1/2, call+SMS+push, escalation policy.
- **Slack / chat:** ticket, incident channel (`#incident-<id>` барои SEV-1/2), audit-и амал.
- **Email:** digest, SEV-4, гурӯҳҳои ғайрифаврӣ.

> **Rationale:** каналро бо severity ҷудо → alert fatigue кам, ticket дар page гум намешавад.
> **Trade-off:** зиёд канал = мураккабии routing config.
> **Risk:** мисконфиг → SEV-1 ба ticket афтад. **Mitigation:** тести end-to-end delivery (§14), synthetic alert ҳарҳафтаина.
> **Alternative:** «ҳама → як канал» — rad шуд (noise, SLA нест).

## 8. On-call rotation (навбатдорӣ)

- **Rotation:** ҳафтаина (7 рӯз), 1 primary + 1 secondary; handoff-и ҳафтаина бо шифт-нот ([Assumption] — андозаи тим хурд, [OPEN_QUESTIONS](../OPEN_QUESTIONS.md): оё 24/7 барои MVP лозим ё «best effort»?).
- **Follow-the-sun:** ҳоло НЕ (тим як минтақа). Open Question барои миқёс.
- **Escalation policy:** primary → secondary → engineering manager → super-admin/platform owner.
- **Handoff checklist:** alert-ҳои кушода, silence-ҳои фаъол, deploy-и ҷорӣ, риски маълум.
- **Compensation/limit:** ≤ 1 rotation дар 3 ҳафта ба як шахс; runbook-ҳо навшуда.

> **Assumption:** тими SRE хурд; agar танҳо 1-2 нафар, «secondary» = escalation ба lead. Бизнес бояд ownership-и 24/7-ро тасдиқ кунад.

## 9. Escalation & incident bridge

1. Alert firing → канал → таймери ack оғоз.
2. Ack нашуд дар window → escalation-и навбати оянда.
3. SEV-1/SEV-2 → канали `#incident-<id>` кушода, **Incident Commander** таъин.
4. Ба [incident-response](../08-security/incident-response.md) пайваст барои security; DR → [disaster-recovery](./disaster-recovery.md) runbook.
5. Resolve → alert `resolved`, timeline сабт, **post-incident review** (blameless) барои SEV-1/2.

## 10. Silence, maintenance & suppression

- **Maintenance window:** пеш аз deploy/migration → silence-и муайян (scoped, вақтдор). Танҳо аз рӯи scope, on «silence all».
- **Inhibition:** alert-и болотар alert-и поёнтарро пахш кунад (масалан «DB down» → `pg_slow_query`-ро inhibit).
- **Dwell (`for`)/hysteresis:** flapping-ро пахш; recovery threshold ≠ trigger threshold.
- **Auto-silence** ба пуррагӣ манъ (риски маскунии incident-и воқеӣ). Ҳар silence expiry ва author дорад.

## 11. Alert quality rules (қоидаи сифат)

- Ҳар `Page` **runbook link** дорад (URL дар annotation).
- Symptom-based (SLO/user impact) афзалтар аз cause-based танҳо.
- Threshold бо label `tenant` эҳтиёт — cardinality ([monitoring §11](./monitoring.md)); per-tenant alert = aggregation, on per-series page.
- Ҳар alert `severity`, `runbook`, `owner`, `dashboard` annotation.
- Alert бе амал → ба dashboard/ticket табдил, on page.

## 12. Data model (alert lifecycle — консептуалӣ)

```text
Alert rule: {name, expr, for, severity, labels{team,tenant?}, annotations{runbook,dashboard,summary}}
Alert state: inactive → pending (for dwell) → firing → resolved
Notification: {alert, severity, channel, target(on-call), sent_ts, ack_ts?, escalated?}
```

Alert-notification-ро **ба [audit_log](../03-domains/audit.md) нанависед** (ин operational signal аст), вале SEV-1/2 incident timeline ҷудо сабт мешавад.

## 13. Failure scenarios (сенарияи нокомӣ)

| Сенария | Таъсир | Mitigation |
|---|---|---|
| Alertmanager худаш down | alert намеояд (blind) | Meta-alert: «dead man's switch» — ҳамеша firing test alert; агар қатъ шуд → канали алоҳида. |
| Pager provider down | page намерасад | Backup канал (SMS gateway дигар); dead-man's switch. |
| Threshold нодуруст (паст) | alert fatigue → ignore | §16 tuning, weekly review. |
| Threshold нодуруст (баланд) | incident дер ошкор | SLO burn-rate + synthetic. |
| Silence фаромӯш шуд | incident пинҳон монд | Silence вақтдор; dashboard-и silence-ҳои фаъол. |
| On-call ack накард | escalation кор мекунад? | Тести escalation моҳона (§14). |

## 14. Testing (санҷиш)

- **Synthetic alert (weekly):** rule-и тест firing → канал → page расид? ack/escalation кор кард?
- **Dead-man's switch:** доимо firing heartbeat; қатъ = «monitoring blind» alert.
- **Chaos/GameDay:** queue-ро band кун, DB conn-ро тамом кун, payment task-ро fail кун → alert-и дуруст бо severity-и дуруст?
- **Escalation drill:** primary ack накунад → secondary паём гирифт?
- **Backup-fail тест:** backup job-и қасдан fail → SEV-2 омад ([backup-restore](./backup-restore.md)).

## 15. Security (амнияти худи alerting)

- Alert payload **PII/business-secret набарорад** — метаданӣ (metric, tenant_id, severity), on содержание.
- Канал (Slack/pager) авторизатсияшуда; webhook secret ротатсия.
- Security alert → канали ҷудо, дастрасии маҳдуд.
- `/metrics` ва alert config network-restricted ([monitoring §16](./monitoring.md)).

## 16. Tuning & lifecycle (танзими давравӣ)

- Baseline воқеӣ ҷамъ → threshold-и §6 бознигарӣ (аввалин 4-6 ҳафта).
- **Weekly alert review:** кадом firing шуд, кадом noise, кадом гум шуд.
- Metric-и alerting худаш: MTTA (mean time to ack), MTTR, alert-per-week, false-positive rate.
- Ҳар post-incident: «оё alert буд? саривақт буд? threshold дуруст?» → tuning.

## 17. Risks & Open Questions

- **24/7 ownership** барои MVP тасдиқнашуда → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md). Тими хурд метавонад best-effort бошад.
- **Vendor pager/alertmanager** интихобнашуда (PagerDuty vs Opsgenie vs Grafana OnCall) → Open Question, lock-in.
- Threshold-ҳо **Assumption**-и baseline; бе baseline воқеӣ tune карда мешаванд.
- SLA-и расмии tenant (ack/RTO ба tenant ваъда) → бизнес қарор.
- Cardinality-и per-tenant alerting дар миқёс → [monitoring §11](./monitoring.md).

## 18. Acceptance criteria (меъёри қабул)

- [ ] Severity ladder (SEV-1..4) ва routing table муайян ва configured.
- [ ] Ҳама threshold-и §6 (error/latency/saturation/queue/payment/notification/security/backup) ҳамчун rule мавҷуд.
- [ ] Ҳар `Page` alert runbook link дорад.
- [ ] On-call rotation + escalation policy фаъол; handoff checklist.
- [ ] Dead-man's switch + synthetic weekly alert кор мекунад.
- [ ] Security alert ба security on-call роут мешавад.
- [ ] Backup-fail, WAL-stall, restore-drill-fail alert васл ([backup-restore](./backup-restore.md), [disaster-recovery](./disaster-recovery.md)).
- [ ] Cross-tenant query = SEV-1 alert мавҷуд ва тестшуда.
- [ ] Escalation drill ва chaos alert-тест гузаронида шуд.
