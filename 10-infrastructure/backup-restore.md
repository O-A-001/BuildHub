# Backup & Restore — нусхабардорӣ ва барқарорсозӣ (резервное копирование и восстановление)

> Домен: `10-infrastructure` · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс)
> Ин ҳуҷҷат стратегияи **backup** ва **restore**-и BuildHub-ро муайян мекунад: чӣ, кай, куҷо, чӣ гуна рамзгузорӣ (encryption), чӣ гуна offsite ва — муҳимтарин — чӣ гуна мунтазам **тафтиш** (restore drill) карда мешавад.
>
> Пайвандҳо: [monitoring](./monitoring.md) · [logging](./logging.md) · [container-architecture](../04-architecture/container-architecture.md) · [multi-tenancy](../04-architecture/multi-tenancy.md) · [data-isolation](../04-architecture/data-isolation.md) · [file-storage](../04-architecture/file-storage.md) · [file-security](../08-security/file-security.md) · [audit domain](../03-domains/audit.md)
> Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

BuildHub маълумоти **бебозгашт муҳим** нигоҳ медорад: shartnoma (contract), payment ledger, booking, Unit inventory, audit_log, файлҳо (паспорт, PDF, квитанция). Гум шудани ин маълумот = зарари ҳуқуқӣ ва молиявӣ барои ҳар tenant.

Ҳадафҳо:

- **Durability** — ҳеҷ transaction-и тасдиқшуда (committed) пас аз incident гум нашавад (то ҳудуди RPO).
- **Recoverability** — система дар вақти муайян (RTO) баъди фалокат (data corruption, ransomware, human error, region outage) барқарор шавад.
- **Verifiability** — backup **исботшуда** кор мекунад; restore drill ҳатмист, on танҳо мавҷудияти файл не.
- **Confidentiality** — backup худаш як target-и ҳамла аст; encryption at-rest/in-transit ва access control ҳатмӣ.
- **Tenant-awareness** — имкони барқарорсозии **як tenant** бидуни таъсир ба дигарон; пешгирии **backup leakage** (додаҳои tenant A аз backup ба tenant B нарасад).

## 2. Scope (Доира)

**Дар доира (In scope):**

- PostgreSQL backup: continuous WAL archiving + base backup (PITR), logical dump.
- Object storage backup: MinIO/S3 bucket versioning + replication.
- Redis: снапшот (snapshot) сиёсат — cache vs durable state.
- Encryption, offsite/off-region copy, retention, immutability (WORM / object-lock).
- Restore procedures: full cluster, PITR, single-tenant, single-object.
- Restore drill (учение по восстановлению) — ҷадвал, метрика, тасдиқ.
- Backup monitoring & alerting интеграция бо [monitoring](./monitoring.md).

**Берун аз доира (Out of scope):**

- HA/replication topology-и Postgres барои uptime (failover) → [container-architecture](../04-architecture/container-architecture.md) ва [scalability](../04-architecture/scalability.md). Replication ≠ backup (див. §4).
- Application-level soft-delete / сторно (reversal) — ин **recovery** нест, балки domain rule → [invariants](../05-data/invariants.md), [payments domain](../03-domains/payments.md).
- Incident response runbook-и умумӣ → `08-security/incident-response.md` (Open Question, ҳанӯз нест).
- Legal retention обязательный муҳлат аз рӯи қонуни ҶТ → **Open Question** (§19).

## 3. Actors (Иштирокчиён)

| Actor | Нақш |
|---|---|
| **Platform SRE / DevOps** | Танзими backup job, нигоҳдории offsite, гузаронидани restore drill, соҳиби RPO/RTO. |
| **Backup scheduler** | Celery Beat task ё managed cron, ки dump/archive-ро оғоз мекунад → [background-jobs](../04-architecture/background-jobs.md). |
| **Object storage (MinIO/S3)** | Ҳам target-и backup-и Postgres, ҳам худаш субъекти backup (versioning/replication). |
| **Super-admin (platform)** | Дархости single-tenant restore-ро тасдиқ мекунад (approval + reason), берун аз tenant scope. |
| **Company (Tenant)** | Соҳиби додаҳо; **наметавонад** мустақиман restore кунад (Open Question: self-service export). |
| **Monitoring/alerting** | Санҷиши backup success, age, size drift; alert барои failure. |

## 4. Definitions (истилоҳҳо)

- **RPO — Recovery Point Objective (нуқтаи барқарорсозӣ):** ҳадди аксар маълумоти иҷозатшудаи гумшуда, дар воҳиди вақт (масалан «≤ 5 дақиқа»).
- **RTO — Recovery Time Objective (вақти барқарорсозӣ):** ҳадди аксар вақт аз incident то барқароршавии хидмат.
- **PITR — Point-In-Time Recovery:** барқарорсозӣ ба **лаҳзаи дақиқ** (масалан «як сония пеш аз DROP TABLE») тавассути base backup + WAL replay.
- **WAL — Write-Ahead Log:** журнали транзаксионии Postgres; архиви пайвастаи он = имкони RPO-и хурд.
- **Base backup:** нусхаи пурраи физикии кластери Postgres (`pg_basebackup` / snapshot).
- **Logical dump:** `pg_dump` — портативӣ, барои table/tenant-selective restore ва миграцияи версия.
- **Replication ≠ Backup:** replica хатоҳои мантиқиро (DROP, bad UPDATE, ransomware) **дарҳол такрор** мекунад. Backup нуқтаи вақти пешинро нигоҳ медорад. Ҳар ду лозим.
- **Immutability / Object-Lock (WORM):** backup-и навишташуда то муҳлати муайян **тағйирнопазир/несткарданашаванда** аст — муҳофизат аз ransomware ва admin-и вайроншуда.
- **Backup leakage (утечка через backup):** восита барои дидани додаҳои tenant аз тариқи dump/restore, ки RBAC-ро давр мезанад (bypass).
- **Restore drill (учение):** барқарорсозии озмоишӣ дар муҳити ҷудо барои исботи корӣ будани backup.

## 5. Business rules & policy (қоидаҳо)

| ID | Қоида |
|---|---|
| BK-1 | Ҳар backup **encrypted at rest** ва **encrypted in transit** аст. Backup-и рамзгузоринашуда манъ. |
| BK-2 | Ҳадди ақал **як нусха offsite/off-region** нигоҳ дошта мешавад (3-2-1 rule: 3 нусха, 2 медиа, 1 offsite). |
| BK-3 | Backup-и Postgres immutable (object-lock) барои муддати retention; несткунӣ то анҷоми lock манъ. |
| BK-4 | **Restore drill** ҳадди ақал **моҳе як бор** (PITR) ва **чоряк як бор** (full cluster) гузаронида мешавад; натиҷа сабт мешавад. |
| BK-5 | Backup-и «санҷиданашуда» = **backup нест**. Job-и success бе restore-verification эътибор надорад. |
| BK-6 | Restore-и production фақат бо approval + reason; ҳама restore ба [audit_log](../03-domains/audit.md) сабт мешавад (actor, reason, scope, target time). |
| BK-7 | Single-tenant restore набояд додаҳои дигар tenant-ро аз backup ошкор кунад (§14 backup leakage). |
| BK-8 | Калиди encryption (KMS) ҷудо аз backup нигоҳ дошта мешавад; гум шудани калид = гум шудани backup. Калид низ backup/escrow дорад. |

## 6. Data model — чӣ backup мешавад (backup inventory)

| Store | Мазмун | Роҳи backup | Criticality |
|---|---|---|---|
| **PostgreSQL** | Ҳама domain data: company, users, projects→units, pricing, bookings, contracts, payments, **audit_log** | WAL archiving (PITR) + рӯзона `pg_dump` (logical) | **CRITICAL** |
| **Object storage (MinIO/S3)** | Файлҳо: PDF, квитанция, скани ҳуҷҷат, Excel import, generated report | Bucket **versioning** + cross-region **replication** | **CRITICAL** |
| **Redis (cache)** | Cache, rate-limit counter, ephemeral | **Backup НЕ** — regenerable; RRPO n/a | Low |
| **Redis (durable)** | Idempotency keys, Celery result, WebSocket presence | AOF/RDB snapshot агар durable истифода шавад (Open Question) | Medium |
| **Secrets / KMS keys** | Encryption keys, JWT signing keys | Managed KMS + offline escrow | **CRITICAL** |
| **IaC / config** | Terraform state, migration files, `.env` schema | Git + state backend versioning | Medium |

> **Diqqat:** `audit_log` append-only аст ([audit](../03-domains/audit.md)) — он **ҳатман** дар ҳамон backup consistency point бо додаҳои асосӣ бошад, вагарна restore audit-и нопурра медиҳад.

## 7. Backup strategy — PostgreSQL

**Ду қабат (defense in depth):**

1. **Continuous PITR** — WAL archiving ба object storage ҳар сегмент (ё `archive_timeout`, масалан 5 дақиқа) + base backup ҳаррӯза. Ин RPO-и хурдро медиҳад ва PITR-ро имконпазир мекунад.
2. **Logical daily dump** (`pg_dump --format=custom`) — барои portability, single-table/tenant restore ва муҳофизат аз corruption-и физикии base backup.

```text
# Континуалӣ (postgresql.conf — консептуалӣ, on production config)
wal_level = replica
archive_mode = on
archive_timeout = 300              # ≤5 мин → RPO ҳадаф
archive_command = 'wal-g wal-push %p'   # ба offsite object storage бо encryption

# Ҳаррӯза
wal-g backup-push $PGDATA          # base backup (encrypted, compressed)
pg_dump --format=custom --file=buildhub_$(date +%F).dump buildhub
```

Ретеншн (retention) — assumption, §19:

| Навъ | Frequency | Retention |
|---|---|---|
| Base backup (PITR) | ҳаррӯза | 14 рӯз |
| WAL archive | пайваста | 14 рӯз (то оператсияи PITR) |
| Logical dump | ҳаррӯза | 30 рӯз |
| Weekly full | ҳафтае | 90 рӯз |
| Monthly archival | моҳе | 12 моҳ (immutable) |

## 8. Backup strategy — Object storage (файлҳо)

- **Versioning ON** дар bucket → несткунӣ/бозҳамнависӣ (overwrite) нусхаи кӯҳнаро нигоҳ медорад (муҳофизат аз ransomware/accidental delete).
- **Cross-region replication (CRR)** ба bucket-и offsite (region-и дигар) — RPO наздик ба realtime.
- **Object-Lock (WORM, compliance mode)** барои versionҳо дар муддати retention → immutable.
- **Lifecycle policy**: versionҳои кӯҳна → cold tier баъд аз 30 рӯз; delete баъд аз retention.
- **Metadata дар PG** ([file-storage](../04-architecture/file-storage.md)) ва **object дар storage** бояд **мувофиқ** барқарор шаванд — restore-и як бе дигаре = orphan/broken link. Restore drill ин мувофиқатро тафтиш мекунад (§12).

## 9. Restore procedures (тартиби барқарорсозӣ)

| Сенария | Метод | Тахминии RTO |
|---|---|---|
| **A. Full cluster loss** (region/DB нобуд) | Base backup охирин + WAL replay ба offsite region | ≤ 4 соат (assumption) |
| **B. Logical corruption** (DROP/bad UPDATE, `2026-07-25 14:03`) | **PITR** ба лаҳзаи `14:02:59` | ≤ 2 соат |
| **C. Single tenant** (company data corrupted) | Restore dump ба scratch DB → export `WHERE company_id=X` → merge (§14) | ≤ 3 соат |
| **D. Single object/file** | Object storage version restore | ≤ 15 дақиқа |
| **E. Ransomware** (шифрбандӣ) | Immutable/object-lock copy → clean rebuild | ≤ 8 соат |

**PITR (сенария B) — қадамҳо:**

```text
1. Изолятсия: app-ро maintenance mode/read-only гузор (пешгирии навиштани нав).
2. Provision: кластери нави Postgres.
3. Restore base backup:  wal-g backup-fetch $PGDATA LATEST_BEFORE_INCIDENT
4. recovery.conf: recovery_target_time = '2026-07-25 14:02:59+05'
5. Start → WAL replay то ҳадаф → promote.
6. Verify (§12 checklist) → app-ро ба DB-и нав равона кун.
7. Audit: сабти restore (actor, reason, target_time, scope) → audit_log.
```

## 10. Encryption (рамзгузорӣ)

- **In transit:** ҳама backup transfer тавассути TLS; WAL push/pull encrypted channel.
- **At rest:** backup object бо **AES-256** рамз мешавад (client-side пеш аз upload — wal-g/restic encryption — ё SSE-KMS). Афзалият: **client-side**, то storage provider matni кушода набинад.
- **Key management:** калидҳо дар **KMS** ҷудо аз backup bucket; ротатсияи калид бо нигоҳдории версияҳои кӯҳна (то backup-и кӯҳна кушода шавад). Калид **escrow** (offline) дорад — BK-8.
- **Trade-off:** client-side encryption → storage-side dedup/scan-ро маҳдуд мекунад ва restore complexity зиёд; вале махфият боло. Барои BuildHub (PII + пул) client-side интихоб мешавад.

## 11. Offsite & immutability (нусхаи берунӣ)

- Ҳадди ақал як нусха дар **region/provider-и дигар** (BK-2). Ҳадаф: наҷот аз region-wide outage/ҳисоби вайроншуда.
- **Immutability:** object-lock (WORM) барои monthly archival ва PITR base — admin-и вайроншуда ё ransomware **несткарда наметавонад**.
- **Separation of accounts:** backup bucket дар account/project-и ҷудо бо кам privilege; production credential ба он write-only (несткунӣ манъ).
- **Trade-off:** immutability → хароҷоти storage боло ва имкони «оҷилан несткунии» иштибоҳӣ нест (ин ҳадафи он аст).

## 12. Restore drill — verification (учение по восстановлению) — ҲАТМӢ

> Backup-и санҷиданашуда = хатари пинҳонӣ. Drill ин хатарро ба нол мерасонад. BK-4/BK-5.

**Ҷадвал:**

| Drill | Frequency | Муҳит |
|---|---|---|
| PITR ба лаҳзаи тасодуфӣ | моҳе як бор | isolated staging |
| Full cluster restore | чоряк як бор | isolated |
| Single-tenant restore | чоряк як бор | isolated |
| Object/file restore | моҳе як бор | isolated |
| Region failover (DR) | соле як бор | tabletop + amalӣ |

**Verification checklist (баъди ҳар restore):**

1. Postgres `pg_controldata` clean; recovery анҷомёфта, on error лог.
2. **Row-count & checksum** санҷиш ба table-ҳои калидӣ: `contract`, `payment`, `booking`, `unit`, `audit_log`.
3. **Money integrity:** сумма-и payment ledger баробари expected (сторно/reversal invariant вайрон нашуда) → [invariants](../05-data/invariants.md).
4. **Referential integrity:** ҳеҷ FK-и шикаста (`company_id`, unit→building…).
5. **File↔metadata consistency:** намунаи `FileObject` — object дар storage мавҷуд ва checksum мувофиқ.
6. **Tenant isolation:** санҷиши §14 — restore-и tenant X ягон сатри tenant Y надорад.
7. **App smoke test:** login, дидани chessboard, кушодани як contract PDF.
8. **Метрика сабт:** `restore_duration`, `data_loss_window` (RPO воқеӣ), pass/fail → [monitoring](./monitoring.md) ва runbook log.

**Definition of success:** RTO воқеӣ ≤ ҳадаф; RPO воқеӣ ≤ ҳадаф; ҳама checklist сабз. Fail → тикет + root-cause + такрори drill.

## 13. Permissions (иҷозатҳо)

- **Backup job:** service account бо **write-only/append** ба backup bucket; **read/delete манъ** (пешгирии exfiltration ва tampering).
- **Restore:** танҳо Platform SRE + super-admin approval; ҳар restore = permission `platform.restore` (Open Question: рамзи расмӣ дар [permissions-matrix](../02-product/permissions-matrix.md)).
- **KMS:** дастрасии калид ҷудо аз дастрасии bucket (принсипи least privilege / разделение доступа).
- Tenant/staff user ҳеҷ дастрасии мустақим ба backup надорад.

## 14. Backup leakage — риски tenant (утечка через backup)

> BuildHub **SHARED DB + SHARED SCHEMA** аст ([multi-tenancy](../04-architecture/multi-tenancy.md)). Ҳамаи tenant дар **як** dump-и физикӣ ҳастанд. Ин махсус хатари leakage меорад.

**Векторҳо ва mitigation:**

| Вектор | Хатар | Mitigation |
|---|---|---|
| Single-tenant restore ба муҳити муштарак | dump-и пурра ҳама tenant-ро дорад → operator/scratch DB ҳамаро мебинад | Restore ба **isolated scratch DB**; export танҳо `WHERE company_id=X` бо санҷиши автоматӣ; scratch DB баъд wipe |
| Export бидуни tenant filter | tenant A dump-и tenant B гирад | Ҳеҷ self-service full-dump; export танҳо аз app бо TenantScopedManager (не raw SQL) |
| Backup bucket misconfig (public/ACL) | ҳама tenant leak | Bucket private + object-lock + IAM audit; monitoring public-access alert |
| Encryption key широк дастрас | ҳар кас бо key ҳамаро кушояд | Key дар KMS, least privilege, ротатсия, audit ҳар decrypt |
| Restored copy дар staging бе wipe | PII-и production дар муҳити суст | Restore-drill data **masked** ё scratch баъди drill **несткунӣ ҳатмӣ** |

**Қоида:** ҳеҷ гоҳ backup-и хом (raw multi-tenant dump) ба tenant/customer дода намешавад. Single-tenant recovery ҳамеша тавассути app-layer filter + super-admin approval + audit.

## 15. Security (амният)

- Backup = **crown-jewel target**. Ҳамла ба backup = ҳамла ба ҳама tenant якбора.
- Immutable + offsite + encrypted + least-privilege = чор қабат.
- Ransomware model: агар production рамз шавад, immutable offsite copy наҷот медиҳад; object-lock несткуниро манъ мекунад.
- Ҳар restore ба [audit_log](../03-domains/audit.md) (actor, reason, scope, target_time, request_id) — сохта нашавад (append-only).
- Ниг. [file-security](../08-security/file-security.md) барои файл-level ва threat model.

## 16. Audit (аудит)

Сабт мешавад: backup start/success/fail, size, duration, destination; restore request→approval→execute→verify; drill result; key rotation; retention/delete event. Restore-и production = event-и `CRITICAL` дар audit ва alert ба SRE.

## 17. Performance & cost (иҷро ва хароҷот)

- WAL archiving I/O overhead хурд; base backup дар soati кам-бор (off-peak) гузаронида мешавад.
- Compression (wal-g) storage ва transfer-ро кам мекунад; encryption CPU мехӯрад — trade-off қабулшуда.
- Cross-region replication → egress cost; monthly immutable → storage cost. Assumption: retention-и §7 барои MVP кофӣ ва арзон.
- Restore-и калон RTO-ро аз download bandwidth-и offsite вобаста мекунад — drill RTO-и воқеиро месанҷад.

## 18. Testing (санҷиш)

- Restore drill (§12) = санҷиши асосӣ, on unit test.
- Automated post-restore verification script (row-count, checksum, tenant-isolation query, money invariant).
- Chaos/DR exercise солона (region failover tabletop + amalӣ).
- Alert-тест: backup job-ро дидаву дониста fail кун → alert меояд?

## 19. Risks & Open Questions

**Риски:**

- Single shared dump → backup leakage (mitigation §14) — **боқимонда хатар** агар export filter хато кунад → automated tenant-isolation test дар drill.
- Гум шудани KMS key = гум шудани backup → escrow + rotation бо нигоҳдории версия.
- Silent backup failure (job «сабз» вале нокор) → BK-5, restore-verification ҳатмӣ.
- Replication corruption-ро такрор мекунад → PITR + logical dump қабати мустақил.

**Open Questions** (→ [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)):

- **RPO/RTO расмӣ:** дар ин ҳуҷҷат RPO ≤ 5 мин / RTO ≤ 4 соат **Assumption** аст ([ASSUMPTIONS](../ASSUMPTIONS.md)) — бизнес бояд тасдиқ кунад (SLA-и tenant).
- Retention муҳлат аз рӯи **қонуни ҶТ** (contract/payment) — ҳуқуқӣ, номаълум.
- Redis durable state backup лозим аст ё не (вобаста ба истифодаи idempotency store).
- Self-service tenant export/backup — Phase 2+?
- DR region-и мушаххас (кадом provider/region барои offsite).

## 20. Acceptance criteria (меъёри қабул)

- [ ] PITR фаъол: WAL archiving + base backup ҳаррӯза, encrypted, offsite.
- [ ] Object storage: versioning + CRR + object-lock фаъол.
- [ ] Ҳама backup encrypted at rest & in transit; key дар KMS ҷудо + escrow.
- [ ] Retention & immutability policy татбиқшуда (§7).
- [ ] Restore drill гузаронида шуд ва **бомуваффақият** тасдиқ: PITR, full, single-tenant, object — бо checklist §12.
- [ ] Tenant-isolation дар single-tenant restore тестшуда (§14) — ҳеҷ leakage.
- [ ] Backup success/age/size monitoring + alert дар [monitoring](./monitoring.md).
- [ ] Ҳама restore-и production audited (actor/reason/scope/target_time).
- [ ] RPO/RTO ҳадаф ҳуҷҷатнок (ҳатто ҳамчун Assumption) ва дар drill андозагирӣ шуд.
