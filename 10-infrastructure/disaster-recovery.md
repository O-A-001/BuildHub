# Disaster Recovery — барқарорсозии баъд аз фалокат (аварийное восстановление)

> Домен: `10-infrastructure` · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Ин ҳуҷҷат сенарияи **фалокат** (DB loss, region outage, data corruption), ҳадафҳои **RTO/RPO**, **runbook**-и барқарорсозӣ, тартиби **restore test** ва **коммуникатсия**-и вақти incident-ро муайян мекунад.
>
> Фарқи муҳим: [backup-restore](./backup-restore.md) = *чӣ гуна* backup сохта/бармегардонем (механизм); ин ҳуҷҷат = *кай ва бо кадом тартиб* ҳангоми фалокат амал мекунем (decision + runbook).
>
> Пайвандҳо: [backup-restore](./backup-restore.md) · [monitoring](./monitoring.md) · [alerting](./alerting.md) · [production-readiness](./production-readiness.md) · [logging](./logging.md) · [container-architecture](../04-architecture/container-architecture.md) · [scalability](../04-architecture/scalability.md) · [multi-tenancy](../04-architecture/multi-tenancy.md) · [file-storage](../04-architecture/file-storage.md)
> Security: [incident-response](../08-security/incident-response.md) · [data-protection](../08-security/data-protection.md)
> Domain: [payments](../03-domains/payments.md) · [invariants](../05-data/invariants.md) · [audit](../03-domains/audit.md)
> Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

Фалокат ногузир аст (hardware fail, region outage, ransomware, human error, corruption). DR кафолат медиҳад, ки BuildHub дар вақти муайян (**RTO**) бо гумшавии додаи маҳдуд (**RPO**) баргардад ва — муҳимтарин — ин **исботшуда** аст (restore drill), on умед.

Маълумоти бебозгашт муҳим: contract, payment ledger, booking, Unit inventory, [audit_log](../03-domains/audit.md), файлҳо. Гумшавии онҳо = зарари ҳуқуқӣ/молиявӣ барои ҳар tenant ([backup-restore §1](./backup-restore.md)).

## 2. Scope (Доира)

**Дар доира:** сенарияи фалокат ва тартиби DR, RTO/RPO расмӣ, runbook-и қадам-ба-қадам, роли decision-maker, restore/DR drill, коммуникатсия ба tenant/дохилӣ, post-incident review.

**Берун аз доира:** backup mechanics ва PITR command детал → [backup-restore](./backup-restore.md); alert threshold → [alerting](./alerting.md); HA/failover topology-и оддии uptime (on фалокат) → [container-architecture](../04-architecture/container-architecture.md), [scalability](../04-architecture/scalability.md); security breach handling → [incident-response](../08-security/incident-response.md).

## 3. Actors (Иштирокчиён)

| Actor | Нақш дар DR |
|---|---|
| **Incident Commander (IC)** | Қарори «declare disaster», координатсия, ownership-и RTO. |
| **Platform SRE / DevOps** | Иҷрои runbook: restore, PITR, DNS/traffic switch. |
| **Engineering lead** | Тасдиқи decision-и калон (region failover, data-loss accept). |
| **Super-admin (platform)** | Тасдиқи single-tenant restore (approval + reason). |
| **Security on-call** | Агар фалокат = breach/ransomware → [incident-response](../08-security/incident-response.md). |
| **Business / Comms owner** | Коммуникатсия ба tenant, status page, ҳуқуқӣ. |
| **Company (Tenant)** | Гиранда-и хабар; худаш restore карда наметавонад. |

## 4. Definitions (истилоҳҳо)

- **RPO — Recovery Point Objective:** ҳадди аксар додаи иҷозатшудаи гумшуда (масалан ≤ 5 дақиқа).
- **RTO — Recovery Time Objective:** ҳадди аксар вақт аз фалокат то барқарории хидмат (масалан ≤ 4 соат).
- **PITR — Point-In-Time Recovery:** барқарор ба лаҳзаи муайян (пеш аз corruption) бо base backup + WAL replay.
- **DR drill:** машқи барқарорсозии тамом-муҳити (end-to-end), on танҳо санҷиши файл.
- **Failover:** гузариш ба муҳити/region-и захиравӣ.
- **RTO/RPO воқеӣ (actual):** андозаи чен-шуда дар drill/incident — бо ҳадаф муқоиса.
- **Split-brain:** ду нусхаи фаъол ҳамзамон — риски corruption ҳангоми failover.

## 5. RTO / RPO targets (ҳадафҳо)

Аз рӯи муҳиммияти дода — tier-и гуногун ([backup-restore](./backup-restore.md)).

| Дода / хидмат | RPO ҳадаф | RTO ҳадаф | Асос |
|---|---|---|---|
| PostgreSQL (contract/payment/booking/inventory/audit) | **≤ 5 дақиқа** | **≤ 4 соат** | WAL archiving ≤5m; PITR |
| Object storage (файл: PDF, паспорт, receipt) | **≤ 15 дақиқа** | ≤ 4 соат | bucket versioning + CRR |
| Redis (durable state — фақат агар мавҷуд) | best-effort | дақиқа | regenerable; broker job-и муҳим idempotent |
| Redis (cache/rate-limit) | n/a (regenerable) | дақиқа | rebuild |
| Тамоми platform (region loss) | ≤ 15 дақиқа | **≤ 8 соат** (Assumption) | rebuild дар region-и нав |

> **Assumption ([ASSUMPTIONS](../ASSUMPTIONS.md)):** RPO ≤ 5m / RTO ≤ 4h (single-region), RTO ≤ 8h (region loss). Бизнес бояд бо SLA-и tenant тасдиқ кунад ([OPEN_QUESTIONS](../OPEN_QUESTIONS.md)). Redis-и durable ҳанӯз қарор нашуда (broker vs state).

## 6. DR scenarios (сенарияи фалокат)

Ҳар сенария: аломат, decision-criteria, метод, RTO/RPO-и интизор, runbook.

### 6.1 Scenario A — Database loss (гумшавии DB)

**Аломат:** DB instance/volume нобуд, connection қатъ, `pg` бармехезад on data нест. Alert: DB down, worker down ([alerting §6.3–6.4](./alerting.md)).

**Decision:** агар WAL + base backup солим → restore ба нуқтаи охирин (RPO ≤ archive_timeout).

**Метод:** provision instance/volume-и нав → restore base backup → WAL replay то охирин архившуда → validate → traffic switch.

**RTO интизор:** restore-и full cluster (§ [backup-restore restore table](./backup-restore.md)). **RPO:** ≤ 5m (агар WAL-и охир архившуда бошад).

### 6.2 Scenario B — Region / infrastructure outage (region loss)

**Аломат:** тамоми region дастнорас (cloud provider outage, шабака). Synthetic prober аз region-и дигар fail ([monitoring §14](./monitoring.md)).

**Decision:** IC «declare region disaster» → failover ба region-и захиравӣ. Танҳо агар outage > threshold (масалан 30m, [Assumption]) то split-brain-ро пешгирӣ кунем.

**Метод:** DB restore аз offsite/CRR copy дар region-и нав → object storage аз replica → app redeploy (IaC/image) → DNS/traffic switch → validate. Пеш аз switch, region-и кӯҳнаро **fence** кун (пешгирии split-brain).

**RTO интизор:** ≤ 8h (Assumption — вобаста ба bandwidth-и download-и offsite). **RPO:** ≤ CRR lag (наздик realtime то 15m).

**Trade-off:** active-passive (арзон, RTO баланд) vs active-active (гарон, RTO паст). MVP = **backup + restore ба region-и нав** (on hot standby) — [DECISIONS](../DECISIONS.md), микросервис/multi-region ҳоло НЕ.

### 6.3 Scenario C — Data corruption / logical error (вайроншавии мантиқӣ)

**Аломат:** дода вайрон вале DB зинда — bad migration, bug, `DELETE`/`UPDATE`-и нодуруст, ransomware дар app layer. Alert: invariant violation, audit anomaly ([alerting §6.5, §6.7](./alerting.md)).

**Decision — муҳимтарин фарқ:** replication ин ҷо **кӯмак намекунад** (corruption replicate мешавад). PITR лозим — restore ба лаҳзаи **пеш аз** corruption.

**Метод:** муайян кардани лаҳзаи corruption (аз [audit_log](../03-domains/audit.md)/[logs](./logging.md)) → PITR restore ба `T-ε` дар instance-и алоҳида → validate → диффи ислоҳ → cutover ё selective data recovery.

**Single-tenant corruption:** агар танҳо як tenant → restore ба instance-и муваққатӣ, `company_id`-и он tenant-ро export/reconcile, on cluster-и умумиро баргардон ([backup-restore single-tenant restore](./backup-restore.md)). Эҳтиёт аз **backup leakage** (додаи tenant дигар).

**RPO:** зиёд метавонад бошад (то кашфи corruption) — фарқ аз hardware loss.

### 6.4 Scenario D — Object storage loss / ransomware (файл)

**Аломат:** bucket нобуд/рамзгузошта. **Метод:** restore аз versioning/CRR + object-lock (WORM) — immutable copy аз ransomware муҳофизат ([backup-restore §](./backup-restore.md), [file-security](../08-security/file-security.md)). Метаданӣ дар PG → reconcile.

### 6.5 Scenario E — Accidental full delete / dropped table

PITR ба лаҳзаи пеш аз command. Ҳамон runbook чун §6.3.

## 7. DR runbook (тартиби амал)

> Ҳар қадам дар drill санҷида; runbook-и зинда дар repo/wiki нигоҳ дошта, бо ҳар drill навшуда.

**Phase 0 — Detect & Declare**
1. Alert/prober firing → on-call ack ([alerting](./alerting.md)).
2. Triage: кадом сенария (§6)? domain-и таъсир?
3. IC «declare disaster» + severity (SEV-1/2) → канали `#incident-<id>` кушода.
4. Агар breach/ransomware эҳтимол → [incident-response](../08-security/incident-response.md) ҳамзамон.

**Phase 1 — Contain**
5. Traffic-ро қатъ/degrade (maintenance mode) то corruption паҳн нашавад ё нимкора write нашавад.
6. Region-и вайронро fence (split-brain пешгирӣ) агар failover.
7. Backup/WAL-ро аз навиштани минбаъда ҳифз кун (snapshot-и forensic агар breach).

**Phase 2 — Recover**
8. Сенарияи мувофиқ → метод (§6): provision → restore base → WAL replay/PITR → object storage restore.
9. **Restore ба instance-и алоҳида** аввал (on ба production мустақим) — то validate.
10. Validate: schema, row count, invariant check ([invariants](../05-data/invariants.md)), payment ledger balance, audit continuity, файл ↔ метаданӣ reconcile.

**Phase 3 — Cutover**
11. App redeploy/reconnect ба DB-и барқароршуда.
12. DNS/LB switch → readiness (`/readyz`) сабз ([monitoring §15](./monitoring.md)).
13. Smoke test: login, chessboard, booking-и тест, payment-и тест, notification.

**Phase 4 — Verify & Close**
14. RTO/RPO воқеиро сабт кун, бо ҳадаф муқоиса.
15. Мониторинг-и пас-аз (residual error, queue drain).
16. **Blameless post-incident review**, runbook навкунӣ, action items.

## 8. Communication plan (нақшаи коммуникатсия)

| Марҳила | Аудитория | Канал | Мазмун |
|---|---|---|---|
| Declare | Дохилӣ (тим) | `#incident-<id>` | Сенария, severity, IC, ETA-и аввал |
| T+15m | Tenant (агар таъсир) | Status page + email/SMS | «Мушкили техникӣ, кор мебарем», on детали техникӣ |
| Ҳар 30–60m | Tenant + дохилӣ | Status page update | Прогресс, ETA-и нав |
| Resolve | Ҳама | Status page + email | Барқарор шуд, таъсир, next steps |
| Post (24–72h) | Tenant (агар data loss) | Email расмӣ | Шаффофият, RPO-и воқеӣ, ислоҳот |

- **Status page** (Open Question — берунӣ ба tenant? [monitoring §14](./monitoring.md), [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)).
- **Data-loss notification:** агар transaction-и tenant гум шуд → хабари расмӣ + reconcile; эҳтимоли талаботи ҳуқуқии ҶТ → Open Question ([data-protection](../08-security/data-protection.md)).
- Ягон канали дохилии incident **PII/сирри tenant набарорад** ба берун.

## 9. Restore test / DR drill (машқи барқарорсозӣ)

Backup бе тести restore = умед, on кафолат ([backup-restore §restore drill](./backup-restore.md)).

| Тести | Басомад | Санҷиш |
|---|---|---|
| Full cluster restore (staging) | моҳона | RTO воқеӣ, integrity |
| PITR ба лаҳзаи муайян | моҳона | RPO воқеӣ, дурустии нуқта |
| Single-tenant restore | семоҳа | isolation, backup leakage нест |
| Object storage restore | семоҳа | файл ↔ метаданӣ reconcile |
| **Full region failover (GameDay)** | семоҳа/солона | RTO-и E2E, DNS switch, split-brain пешгирӣ |

**Definition of success:** RTO воқеӣ ≤ ҳадаф; RPO воқеӣ ≤ ҳадаф; validate сабз; runbook бе қадами гумшуда иҷро шуд. Fail → тикет + root cause + такрори drill. Метрика → [monitoring](./monitoring.md), fail → [alerting §6.8](./alerting.md).

## 10. Failure scenarios (нокомии худи DR)

| Сенария | Таъсир | Mitigation |
|---|---|---|
| Backup солим вале restore fail | RTO вайрон | Drill мунтазам; чанд метод (PITR + logical dump). |
| WAL gap (архив қатъ) | RPO вайрон | WAL-stall alert ([alerting §6.8](./alerting.md)); мониторинг. |
| Offsite copy худаш вайрон | recovery имконнопазир | Чанд destination; object-lock; integrity check. |
| Split-brain ҳангоми failover | corruption | Fence-и region-и кӯҳна пеш аз switch. |
| Backup leakage дар single-tenant restore | нақзи isolation | Scoped export, `company_id` filter, review ([multi-tenancy](../04-architecture/multi-tenancy.md)). |
| Runbook кӯҳна/нодуруст | дер, хато | Ҳар drill runbook-ро навкунӣ. |
| IC/on-call дастрас нест | таъхир | Escalation policy ([alerting §8–9](./alerting.md)). |

## 11. Security (амният дар DR)

- Backup = target-и ҳамла → encryption at-rest/in-transit, access control, object-lock (WORM) ([backup-restore](./backup-restore.md), [file-security](../08-security/file-security.md)).
- Restore-и forensic: snapshot нигоҳ дор, on ба production мустақим (агар breach).
- Restore-и single-tenant авторизатсия (super-admin approval + reason → [audit_log](../03-domains/audit.md)).
- DR коммуникатсия сирри tenant-ро набарорад.

## 12. Risks & Open Questions

- **RPO/RTO расмӣ** ҳанӯз Assumption; SLA-и tenant тасдиқнашуда → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- **Multi-region / hot standby** ҳоло НЕ ([DECISIONS](../DECISIONS.md)) — RTO-и region loss баланд; qabul шуд барои MVP.
- **Legal data-loss notification** (қонуни ҶТ) → Open Question ([data-protection](../08-security/data-protection.md)).
- **Status page** берунӣ ё дохилӣ → Open Question.
- **Redis durable state** (агар пайдо шавад) DR-и он қарорнашуда.
- Bandwidth-и download-и offsite RTO-и воқеиро муайян мекунад — танҳо drill исбот мекунад.

## 13. Acceptance criteria (меъёри қабул)

- [ ] Сенарияи A–E (DB loss, region, corruption, storage, delete) ҳуҷҷат ва runbook доранд.
- [ ] RTO/RPO ҳадаф (ҳатто ҳамчун Assumption) навишта ва дар drill чен мешавад.
- [ ] Runbook-и қадам-ба-қадам мавҷуд ва дар охирин drill бе қадами гумшуда иҷро шуд.
- [ ] Full-restore + PITR drill моҳона; region failover GameDay семоҳа/солона.
- [ ] Restore ба instance-и алоҳида + validate (invariant, ledger, audit) пеш аз cutover.
- [ ] Communication plan + status page + data-loss notification муайян.
- [ ] Split-brain пешгирӣ (fence) дар runbook-и failover.
- [ ] DR-fail (restore drill fail, WAL stall) ба [alerting](./alerting.md) васл.
- [ ] Post-incident review-и blameless барои SEV-1/2 ҳатмӣ.
