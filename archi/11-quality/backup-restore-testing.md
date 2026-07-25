# Backup & Restore Testing — санҷиши нусхабардорӣ ва барқарорсозӣ (тестирование резервного копирования)

> Ҷузъи [11-quality](./definition-of-done.md) · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс).
> Ин ҳуҷҷат **процедураи санҷиши (drill)** backup ва restore-ро муайян мекунад: чӣ гуна мунтазам исбот мекунем, ки backup **воқеан барқароршаванда** аст ва RTO/RPO иҷро мешаванд.
> Стратегияи худи backup (чӣ, кай, куҷо, encryption) дар [10-infrastructure/backup-restore](../10-infrastructure/backup-restore.md) муайян шудааст — ин файл онро **шарҳ намедиҳад, балки тафтиш мекунад**.

Ҳуҷҷатҳои алоқаманд:
- Infra (SoT-и стратегия): [backup-restore](../10-infrastructure/backup-restore.md) · [monitoring](../10-infrastructure/monitoring.md) · [environments](../10-infrastructure/environments.md) · [logging](../10-infrastructure/logging.md)
- Security: [incident-response](../08-security/incident-response.md) · [data-protection](../08-security/data-protection.md) · [file-security](../08-security/file-security.md)
- Architecture: [file-storage](../04-architecture/file-storage.md) · [multi-tenancy](../04-architecture/multi-tenancy.md) · [data-isolation](../04-architecture/data-isolation.md)
- Quality: [migration-testing.md](./migration-testing.md) · [definition-of-done.md](./definition-of-done.md)
- Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Backup-и **санҷиданашуда = backup-и мавҷуднабуда**. BuildHub маълумоти бебозгашт-муҳим нигоҳ медорад: contract, payment ledger, booking, Unit inventory, `audit_log`, файлҳо (паспорт, PDF, квитанция). Мақсади ин ҳуҷҷат:
- Муайян кардани **restore drill**-и мунтазам, ки исбот мекунад backup барқароршаванда аст.
- Тасдиқи **RTO** (Recovery Time Objective) ва **RPO** (Recovery Point Objective) бо ченкунии воқеӣ, на ваъда.
- Санҷиши **яклухтии** (integrity) додаи барқароршуда ва **бехатарии tenant**.
- Омодагӣ ба сенарияи воқеӣ: data corruption, ransomware, human error (DROP), region outage → [incident-response](../08-security/incident-response.md).

## 2. Scope (Доира)

**Дар доира:**
- Restore drill-и PostgreSQL (full + PITR).
- Restore-и файлҳо (S3/MinIO object storage).
- **Point-in-Time Recovery** санҷиш (WAL replay то лаҳзаи муайян).
- **Single-tenant restore** (як ширкат-ро баргардонӣ бе ламси дигарон).
- RTO/RPO verification.
- Integrity + isolation-и додаи барқароршуда.

**Берун аз доира (ҳоло):**
- Multi-region automatic failover тайминг (future → [scalability](../04-architecture/scalability.md)).
- Chaos/DR game-day-и пурраи ширкат (баъдтар).

## 3. Actors

| Actor | Нақш |
|---|---|
| SRE / DevOps | Drill-ро иҷро мекунад, RTO чен мекунад, backup config |
| Backend engineer | Integrity check-и app-level (invariant, count) |
| Tech lead / IC commander | Тасдиқи RTO/RPO, қарори incident → [incident-response](../08-security/incident-response.md) |
| Security | Encryption, access-и backup, PII дар drill env |

## 4. Definitions & targets (Ҳадафҳо — Assumption)

| Истилоҳ | Маъно | Ҳадаф (Assumption BRT-*) |
|---|---|---|
| **RPO** | ҳадди аксар додаи гумшуда (вақт) | ≤ 5 дақ (бо WAL/PITR) |
| **RTO** | вақти барқарорсозӣ то кор | ≤ 2 соат (full DB) |
| **Single-tenant RTO** | баргардонии як ширкат | ≤ 1 соат |
| **File restore RTO** | object storage | ≤ 4 соат (Assumption) |
| **Backup retention** | нигоҳдорӣ | ниг. [backup-restore](../10-infrastructure/backup-restore.md) |

> Ин ададҳо **`Assumption`**-анд то тасдиқ дар drill-и воқеӣ ва мувофиқа бо SLA-и муштарӣ → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 5. Backup inventory (Чӣ санҷида мешавад)

Restore drill бояд **ҳама** ҷузъи ҳолати системаро пӯшонад — на танҳо DB:

| Ҷузъ | Backup навъ | Санҷиши restore |
|---|---|---|
| PostgreSQL | full dump + WAL archive (PITR) | full + point-in-time |
| Object storage (S3/MinIO) | versioning / replication | восстановление файл + signed URL кор мекунад |
| Redis | эфемерӣ (cache) — маъмулан **не** backup | rebuild аз DB (тасдиқ) |
| Secrets/config | secrets manager backup | restore-и config алоҳида |
| Search index (агар) | rebuild аз DB | reindex тасдиқ → [search](../04-architecture/search.md) |

> **Эзоҳ:** Redis cache backup лозим нест (rebuild-шаванда); аммо агар Celery/broker state муҳим бошад — санҷиш ки кор аз даст намеравад (idempotency → [idempotency](../06-api/idempotency.md)).

## 6. Restore drill procedure (Процедураи санҷиш)

Drill дар муҳити **изолятшуда** (restore sandbox, ҷудо аз prod) иҷро мешавад — ҳеҷ гоҳ рӯи production.

```
0. Омодагӣ: муҳити тоза, дастрасӣ ба backup store, соат сабт (T0)
1. Интихоби backup: охирин full + WAL то лаҳзаи ҳадаф
2. Provision: DB instance-и нав дар sandbox
3. Restore full dump                          → сабти вақт
4. WAL replay то лаҳзаи ҳадаф (PITR)           → сабти вақт
5. Restore-и object storage (намунаи файлҳо)
6. App-ро ба DB-и барқароршуда пайваст кун (smoke)
7. Integrity checks (§8)
8. Tenant isolation check (§9)
9. RTO чен: T_ready − T0; RPO чен: lag-и охирин transaction
10. Ҳисобот + муқоиса бо target + сабти drill log
11. Тозакунӣ (teardown), нобудсозии додаи ҳассос
```

### 6.1 PITR drill (Point-in-Time Recovery)
Сенария: "як DROP-и иштибоҳӣ соати 14:03 рӯй дод. То 14:02 барқарор кун."
- Restore full + WAL replay то `14:02:00`.
- Тасдиқ: додаи DROP-шуда мавҷуд; транзаксияҳои баъд аз 14:03 нестанд (интизор).
- Ин RPO ва дурустии WAL-ро якҷоя санҷад.

### 6.2 Single-tenant restore drill
Сенария: "tenant X додаашро иштибоҳан пок кард; фақат ӯро баргардон, дигаронро наламс."
- Restore ба sandbox → export-и додаи `company_id = X` → import ба prod (ё logical restore-и tenant).
- Тасдиқ: фақат tenant X баргашт; ягон тағйир ба tenant дигар; `company_id` дуруст → [data-isolation](../04-architecture/data-isolation.md).
- **Мушкилот (Open Question BRT-TENANT):** дар shared schema single-tenant restore ночиз нест (сатрҳо омехта, FK cross-table). Стратегия: logical export бо `company_id` filter + reconciliation. → [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 7. Frequency (Даврӣ будан)

| Drill | Даврӣ (Assumption) |
|---|---|
| Automated restore verification (restore + smoke + count) | **ҳаррӯза** (nightly, автоматӣ) |
| Full manual restore drill (RTO чен, integrity пурра) | **ҳармоҳа** |
| PITR drill | **ҳарчоряк** |
| Single-tenant restore drill | **ҳарчоряк** |
| Full DR game-day (region loss) | **ҳарсола** (post-MVP) |
| Backup restore-ро низ баъд аз тағйири ҷиддии схема | ad-hoc (пас аз migration-и калон → [migration-testing](./migration-testing.md)) |

**Nightly automated verification** муҳимтарин аст: restore-и худкор ба sandbox + `SELECT count(*)` + smoke — то нашикастани backup дар сукут ошкор нашавад.

## 8. Integrity verification (Санҷиши яклухтӣ)

Restore муваффақ = файл барқарор шуд? **Не.** Бояд додаҳо **дуруст** бошанд:
- **Row counts:** count-и ҷадвалҳои асосӣ бо снапшот/monitoring мувофиқ (дар доираи RPO).
- **Referential integrity:** ягон orphan FK; ҳама constraint валид.
- **Invariants** ([invariants](../05-data/invariants.md)): 
  - Payment ledger баланс (INV-payment); ягон double-book (INV-booking); stock ledger (INV-stock).
  - INV-tenant: ҳар сатр `company_id`.
- **Money:** сумма-ҳои Decimal дуруст, ягон коррупсия/round.
- **Files:** намунаи файл (паспорт/PDF) кушода мешавад, checksum мувофиқ, signed URL кор мекунад → [file-security](../08-security/file-security.md).
- **App smoke:** login → chessboard → booking read кор мекунад.
- **Audit:** `audit_log` пурра ва append-only боқӣ → [audit-policy](../08-security/audit-policy.md).

## 9. Tenant safety in restore (Бехатарии tenant)

- Restore-и пурра isolation-ро нигоҳ медорад (ҳар сатр `company_id`-и дуруст).
- Single-tenant restore ягон tenant дигарро тағйир намедиҳад (before/after diff-и tenant дигар = 0).
- Backup store худаш tenant-ро омехта фош намекунад (encryption + access control).
- Drill env бо додаи воқеӣ → **дастрасии маҳдуд + нобудсозӣ баъд** (PII) → [data-protection](../08-security/data-protection.md).

## 10. Success criteria (Меъёри муваффақият)

Як drill муваффақ аст, агар **ҳама**:
- [ ] Restore бе хато анҷом ёфт.
- [ ] RTO ≤ target (чен ва сабтшуда).
- [ ] RPO ≤ target (додаи гумшуда дар доира).
- [ ] Integrity checks (§8) ҳама сабз.
- [ ] Tenant isolation боқӣ (§9).
- [ ] File restore + signed URL кор мекунад.
- [ ] App smoke сабз.
- [ ] Drill log + натиҷа сабтшуда (trend).

Ягон меъёри нокомшуда = **finding** бо соҳиб ва мӯҳлат → risk register / [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).

## 11. RTO/RPO verification (Тасдиқи ченшуда)

- **RTO:** соат аз "қарори restore" то "система тайёр" ченшуда ва бо target муқоиса. Агар аз target зиёд → тадбир (parallelize restore, smaller backup, warm standby).
- **RPO:** фарқи байни лаҳзаи incident ва охирин transaction-и барқароршуда. Бо WAL-archive lag санҷида мешавад → [monitoring](../10-infrastructure/monitoring.md).
- Тренд нигоҳ дошта мешавад: RTO бо афзоиши дода калон мешавад → сигнал ки стратегия навсозӣ лозим (масалан warm replica).

## 12. Monitoring & alerting

→ [monitoring](../10-infrastructure/monitoring.md)
- Alert: backup job fail / нашуд.
- Alert: WAL archive lag > threshold (RPO хатар).
- Alert: nightly restore-verification fail.
- Alert: backup age > retention/expected.
- Dashboard: охирин restore муваффақ, RTO trend.

## 13. Edge cases & failure scenarios

- Backup мавҷуд аммо **корупт** (silent) → nightly restore-verify + checksum.
- WAL gap → PITR ноком → санҷиши пайвастагии WAL archive.
- Encryption key гумшуда → backup хонданашаванда → key-и backup дар secrets manager алоҳида + санҷиш ([data-protection](../08-security/data-protection.md)).
- Restore муваффақ вале schema-и app навтар (баъди migration) → restore + migration replay санҷиш ([migration-testing](./migration-testing.md)).
- File-и DB баргашт вале object storage не (ё баръакс) → метадодаи PG ба файли нест ишора → санҷиши ҳамоҳангии DB↔storage.
- Single-tenant restore FK cross-tenant-ро мешиканад → reconciliation.
- RTO аз target зиёд бо афзоиши дода → warm standby.
- Ransomware backup-ро низ рамзгузорӣ кард → immutable/offsite backup (WORM) санҷиш.

## 14. Security & compliance

- Backup encryption at-rest + in-transit; калид ҷудо аз backup.
- Дастрасӣ ба backup маҳдуд (least privilege) + audit.
- Drill env бо PII → изолятсия + нобудсозӣ.
- Offsite/immutable copy зидди ransomware → [incident-response](../08-security/incident-response.md).

## 15. Risks

| Risk | Таъсир | Тадбир |
|---|---|---|
| Backup корупт бе огоҳӣ | восстановление ғайриимкон | nightly restore-verify + checksum |
| RTO аз target зиёд | downtime-и дароз | warm standby, parallel restore, drill trend |
| PITR gap (WAL) | додаи гумшуда > RPO | WAL lag alert + PITR drill |
| Single-tenant restore омехта | cross-tenant corruption | logical export + reconciliation test |
| Encryption key гумшуда | backup бефоида | key backup ҷудо + санҷиш |
| Ransomware backup-ро гирифт | recovery нест | immutable/offsite WORM copy |
| Drill нашуд (сукут) | боварии қалбакӣ | drill даврӣ ҳатмӣ + monitoring |

## 16. Open questions

→ [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
- BRT-RTO / BRT-RPO: ададҳои воқеӣ мувофиқи SLA-и муштарӣ.
- BRT-TENANT: стратегияи single-tenant restore дар shared schema (logical vs snapshot).
- Warm standby / read-replica кай ба стратегия дохил мешавад?
- Immutable (WORM) backup зидди ransomware дар MVP ё баъд?

## 17. Acceptance criteria

- [ ] Restore drill procedure ҳуҷҷатнок ва иҷрошаванда.
- [ ] Nightly automated restore-verification фаъол.
- [ ] Full + PITR + single-tenant drill даврӣ сабтшуда.
- [ ] RTO/RPO ченшуда ва бо target (`Assumption`) муқоиса.
- [ ] Integrity + tenant-isolation checks дар drill.
- [ ] Monitoring/alert рӯи backup + restore-verify.
- [ ] Ҳамоҳанг бо [backup-restore](../10-infrastructure/backup-restore.md), [incident-response](../08-security/incident-response.md), [invariants](../05-data/invariants.md).

## 18. Related

- Backup strategy (SoT) → [10-infrastructure/backup-restore](../10-infrastructure/backup-restore.md)
- Incident response → [08-security/incident-response](../08-security/incident-response.md)
- Migration + backup пеш аз destructive → [migration-testing](./migration-testing.md)
