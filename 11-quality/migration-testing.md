# Migration Testing — санҷиши миграцияи схема ва додаҳо (тестирование миграций)

> Ҷузъи [11-quality](./definition-of-done.md) · Ҳолат: MVP baseline · Забон: тоҷикӣ (истилоҳ English, RU дар қавс).
> Ин ҳуҷҷат муайян мекунад, ки **миграцияҳои Django** (schema + data)-ро чӣ гуна месанҷем: forward apply, backfill, zero-downtime, tenant-safe, rollback, ва integrity — то деплой ба production бехатар ва бебозгашт-безарар бошад.

Ҳуҷҷатҳои алоқаманд:
- Quality: [definition-of-done.md](./definition-of-done.md) · [performance-testing.md](./performance-testing.md) · [backup-restore-testing.md](./backup-restore-testing.md) · [security-testing.md](./security-testing.md)
- Data: [invariants](../05-data/invariants.md) · [indexing-strategy](../05-data/indexing-strategy.md) · [entity-catalog](../05-data/entity-catalog.md)
- Architecture: [multi-tenancy](../04-architecture/multi-tenancy.md) · [data-isolation](../04-architecture/data-isolation.md) · [modular-monolith](../04-architecture/modular-monolith.md)
- Infra: [ci-cd](../10-infrastructure/ci-cd.md) · [backup-restore](../10-infrastructure/backup-restore.md) · [environments](../10-infrastructure/environments.md) · [monitoring](../10-infrastructure/monitoring.md)
- API: [concurrency](../06-api/concurrency.md)
- Root: [README](../README.md) · [DECISIONS](../DECISIONS.md) · [ASSUMPTIONS](../ASSUMPTIONS.md) · [OPEN_QUESTIONS](../OPEN_QUESTIONS.md) · [GLOSSARY](../GLOSSARY.md)

---

## 1. Purpose (Мақсад)

Миграция хатарноктарин навъи тағйир аст: он **ҳамаи tenant-ҳоро якбора** дар shared DB + shared schema ламс мекунад ([multi-tenancy](../04-architecture/multi-tenancy.md)). Хатогии миграция = data corruption ё downtime барои **ҳама** ширкат.

Мақсад: исбот кардан, ки ҳар миграция:
- **дуруст forward** татбиқ мешавад рӯи схемаи воқеӣ бо додаи воқеӣ;
- **backfill** маълумоти мавҷударо дуруст ва пурра пур мекунад;
- **zero-downtime** аст (application-и кӯҳна ва нав ҳангоми rollout ҳарду кор мекунанд);
- **tenant-safe** аст (ҳеҷ tenant дигарро надида ламс намекунад, `company_id` дар ҳама сатри нав);
- **rollback**-и муайян дорад (ё forward-fix стратегия);
- **integrity**-ро нигоҳ медорад (constraint, FK, invariant пас аз миграция).

## 2. Scope (Доира)

**Дар доира:**
- Schema migration (add/drop column, table, index, constraint, type change).
- Data migration / backfill (пур кардани майдони нав, normalize, split/merge).
- Zero-downtime pattern (expand → migrate → contract).
- Tenant-scoped backfill (`company_id`-aware).
- Rollback / reversibility ва forward-fix.
- Migration performance рӯи table-и калон (миллион+ сатр).

**Берун аз доира (ҳоло):**
- Cross-database sharding migration (single DB → [scalability](../04-architecture/scalability.md), future).
- Service extraction data move → [future-service-extraction](../04-architecture/future-service-extraction.md).

## 3. Actors

| Actor | Нақш |
|---|---|
| Backend engineer | Миграцияро менависад + тест + rollback plan |
| Reviewer | Migration review (checklist §14) — ҳатмии DoD |
| DBA/SRE | Санҷиши lock/performance рӯи табли калон, деплой |
| QA/SDET | Backfill correctness, integrity test |

## 4. Migration types (Навъҳо)

| Навъ | Мисол дар BuildHub | Хатари асосӣ |
|---|---|---|
| Additive schema | column-и nullable, table-и нав, index | кам (агар CONCURRENTLY) |
| Constraint add | NOT NULL, UNIQUE, FK, CHECK | full-table lock, validation-и вазнин |
| Data backfill | пур кардани `row_version`, `company_id`-и меросӣ | дароз, lock, партиалӣ |
| Destructive | drop column/table, rename | non-reversible, кӯҳна-app мешиканад |
| Type change | varchar→text, int→bigint (ID overflow) | rewrite-и table, lock |

## 5. Zero-downtime pattern (Expand → Migrate → Contract)

**Қоидаи асосӣ (DEC-MIG-ZDT):** ҳеҷ як deploy набояд app-и кӯҳна ва нав-ро ҳамзамон нашиканад. Тағйири breaking ба **чанд release** тақсим мешавад.

```
Release N   (Expand):   схемаро иловагӣ тағйир деҳ (column-и нав nullable),
                        код ҳам кӯҳна ҳам нав-ро таҳаммул кунад (dual-write/dual-read)
Release N+1 (Migrate):  backfill додаи кӯҳна; код ба column-и нав гузарад
Release N+2 (Contract): column/код-и кӯҳнаро дроп кун (баъд аз тасдиқи истифода=0)
```

Мисол — `rename column price → base_price`:
- **Хато:** `RENAME` дар як миграция → app-и кӯҳна `price`-ро мехонад → 500 ҳангоми rollout.
- **Дуруст:** add `base_price` → dual-write → backfill → app ба `base_price` → drop `price`.

- **Rationale:** rolling deploy → як лаҳза версияи кӯҳна ва нав ҳамзамон.
- **Trade-off:** як тағйир = 2–3 release, сусттар.
- **Risk:** фаромӯшии қадами contract → column-и мурда мемонад → санҷиш дар checklist.
- **Alternative:** maintenance window бо downtime — рад барои SaaS multi-tenant.

## 6. Locking & big-table safety (Табли калон)

Table-и калони BuildHub: `unit`, `lead`, `activity`, `payment`, `audit_log` (миллион+ сатр). Миграция набояд онҳоро дароз lock кунад.

Қоидаҳо:
- `CREATE INDEX **CONCURRENTLY**` (бе lock-и нависӣ) — Django `AddIndexConcurrently` бо `atomic = False`.
- `ADD COLUMN` бе default-и volatile (Postgres 11+ constant default арзон); default-и ҳисобӣ → backfill алоҳида.
- `NOT NULL`: аввал `CHECK ... NOT VALID` → `VALIDATE CONSTRAINT` (lock-и кӯтоҳ), баъд NOT NULL.
- Backfill **batch**-и (масалан 5 000 сатр) бо commit — на як транзаксияи бузург (lock + WAL bloat).
- Тест: `lock_timeout` + `statement_timeout` гузошта, миграция дар онҳо ҷойгир.

## 7. Backfill correctness (Дурустии backfill)

Backfill = data migration ки майдони нав/normalize-ро пур мекунад. Санҷиш:
- **Пуррагӣ:** ҳеҷ сатр backfill-нашуда намемонад (баъд: `WHERE new_col IS NULL` = 0).
- **Дурустӣ:** арзиши backfill бо қоидаи интизор мувофиқ (нмуна + assertion).
- **Idempotent:** такрори backfill (агар қатъ шуд ва аз нав) хароб намекунад.
- **Batch resumable:** аз ҷои қатъшуда идома, на аз аввал.
- **Tenant-scoped:** backfill `company_id`-ро дуруст мегузорад/эҳтиром мекунад (§8).

Мисол-и pseudocode:
```python
def backfill(apps, schema_editor):
    Unit = apps.get_model('properties', 'Unit')
    qs = Unit.objects.filter(base_price__isnull=True)
    for batch in batched(qs, 5000):
        for u in batch:
            u.base_price = u.price      # dual-source
        Unit.objects.bulk_update(batch, ['base_price'])
        # commit per batch (atomic=False)
```
> **Ҳушдор:** дар data migration `apps.get_model` истифода бар (historical model), на import-и мустақим — то бо схемаи он лаҳза мувофиқ.

## 8. Tenant safety (Бехатарии tenant)

Дар shared schema backfill/миграция метавонад маълумоти tenant-ро омехта кунад — CRITICAL. → [data-isolation](../04-architecture/data-isolation.md).

Санҷишҳо:
- Ҳар сатри нав `company_id`-и **дуруст** мегирад (аз parent/context, на сахт-код ё NULL).
- Backfill сатри як tenant-ро бо додаи tender дигар пур намекунад (join бо `company_id` дуруст).
- Constraint-и нав дар байни tenant-ҳо conflict намедиҳад (масалан UNIQUE бояд `(company_id, code)` бошад, на танҳо `code`).
- Тест бо **fixture-и ду tenant**: баъди миграция, isolation боқӣ (ниг. [security-testing](./security-testing.md) §8).

## 9. Rollback / reversibility

- Ҳар миграция бояд **reverse** дошта бошад ё **forward-fix**-и муайян бо ҳуҷҷат.
- Additive → reverse осон (drop).
- **Data migration аксаран non-reversible** (додаи гумшуда барнамегардад) → стратегия: backup пеш аз destructive ([backup-restore](../10-infrastructure/backup-restore.md)) + forward-fix.
- **Қоида (DEC-MIG-ROLL):** destructive contract-step фақат баъд аз тасдиқ ки column/код-и кӯҳна **истифода намешавад** (metric/log). Пеш аз он — reversible нигоҳ дор.
  - **Rationale:** rollback-и app бояд ҳамеша имконпазир бошад, схема набояд онро блок кунад.
  - **Trade-off:** column-и кӯҳна муддате зинда мемонад.
  - **Risk:** drop-и бармаҳал → rollback ғайриимкон → backup-и ҳатмӣ пеш аз drop.
- Тест: `migrate` forward → `migrate <prev>` backward рӯи миграцияи reversible; санҷиши схема бармегардад.

## 10. Test workflow (Раванди санҷиш)

```
1. Unit: миграцияро рӯи DB-и тоза apply → схема дуруст?
2. Forward рӯи snapshot-и production-like (§11) → бе хато, дар вақти қобилиқабул?
3. Backfill correctness: пуррагӣ + дурустӣ + idempotent + resumable
4. Tenant safety: fixture-и ду tenant → isolation боқӣ, company_id дуруст
5. Zero-downtime: app-и кӯҳна дар схемаи expand кор мекунад? (compat test)
6. Rollback: reverse (агар reversible) → схема бармегардад
7. Integrity: constraint/FK/invariant пас аз миграция сабз (§12)
8. Performance/lock: рӯи табли калон lock-и қобилиқабул (§6)
9. Review + деплой
```

## 11. Test data (Додаҳои санҷиш)

- **Production-like snapshot** (anonymized — бе PII → [data-protection](../08-security/data-protection.md)) барои forward + lock timing.
- **Multi-tenant fixture** (≥2 tenant, скошенный ҳаҷм) барои tenant safety.
- **Big-table fixture** (миллион+ сатр дар `unit`/`lead`) барои performance/lock.
- **Partial-state fixture** — сатри NULL/меросӣ барои backfill.

## 12. Integrity checks (Санҷиши яклухтӣ)

Пас аз миграция:
- Ҳеҷ FK-и шикаста (orphan). 
- Ҳеҷ вайроншавии constraint (NOT NULL, UNIQUE, CHECK).
- Invariant-ҳо ([invariants](../05-data/invariants.md)) сабз — махсусан:
  - INV-tenant: ҳар сатр `company_id` дорад.
  - INV-booking / INV-stock / INV-payment: ledger яклухт, ягон double-book.
- `count(*)` пеш ва баъд (ба ғайри тағйири интизоршуда) мувофиқ — ягон сатри гумшуда/дубора.
- Index воқеан сохта ва истифода (`EXPLAIN` → [indexing-strategy](../05-data/indexing-strategy.md)).

## 13. CI/CD integration

→ [ci-cd](../10-infrastructure/ci-cd.md)

| Санҷиш | Кай | Gate |
|---|---|---|
| `makemigrations --check --dry-run` (drift) | ҳар PR | fail агар migration-и нанавишта |
| Apply рӯи DB-и тоза | ҳар PR | fail = блок |
| Backward (reverse reversible) | ҳар PR | fail = блок |
| Backfill correctness test | ҳар PR (агар data migration) | fail = блок |
| Tenant-safety test | ҳар PR (агар schema-и tenant) | fail = **блоки қатъӣ** |
| Big-table lock/perf | pre-release (staging snapshot) | review/блок |
| Migration linter (напр. `django-migration-linter`) | ҳар PR | огоҳӣ рӯи unsafe op |

`django-migration-linter` operatsiya-ҳои хатарнокро (NOT NULL рӯи табли калон, RENAME, DROP) ошкор мекунад.

## 14. Migration review checklist (ҳатмӣ дар PR)

- [ ] Reversible ё forward-fix-и ҳуҷҷатнок.
- [ ] Zero-downtime: app-и кӯҳна бо схемаи нав кор мекунад (expand-first).
- [ ] Index бо `CONCURRENTLY` (табли калон).
- [ ] NOT NULL бо `NOT VALID` → `VALIDATE` pattern.
- [ ] Backfill batch + idempotent + resumable + `apps.get_model`.
- [ ] `company_id` дар ҳама сатри нав; UNIQUE = `(company_id, …)`.
- [ ] Destructive contract-step фақат баъд аз "истифода=0" + backup.
- [ ] Lock/statement timeout ба назар.
- [ ] Data migration ва schema migration **алоҳида** (rollback осонтар).
- [ ] Тест барои backfill + integrity + tenant safety.

## 15. Edge cases & failure scenarios

- Миграция дар нимаи роҳ қатъ (crash) → resumable batch, ягон ҳолати нимкора.
- Rolling deploy: pod-и кӯҳна ва нав ҳамзамон → expand compat.
- Backfill рӯи table-и калон lock медиҳад → batch + off-peak.
- UNIQUE-и нав бо додаи мавҷуда conflict → пеш аз apply санҷиши duplicate.
- Type change (int ID → bigint) → table rewrite, downtime → expand/shadow-column.
- `company_id` NULL/нодуруст дар backfill → tenant leak.
- Миграцияи du-app (modular monolith) вобастагии тартиб → [modular-monolith](../04-architecture/modular-monolith.md).
- Reverse дар data migration маълумотро барнамегардонад → backup.

## 16. Security & audit

- Snapshot-и production барои тест **anonymized** → [data-protection](../08-security/data-protection.md).
- Тағйири схемаи ҳассос (audit_log immutability) набояд append-only-ро вайрон кунад → [audit-policy](../08-security/audit-policy.md).
- Деплой-и миграция сабт (кӣ, кай) → audit/change-log.

## 17. Risks

| Risk | Таъсир | Тадбир |
|---|---|---|
| Breaking migration дар rolling deploy | downtime барои ҳама tenant | expand/contract + compat test |
| Backfill нопурра | додаи вайрон/NULL | пуррагӣ assertion + resumable |
| `company_id` нодуруст | cross-tenant leak | tenant-safety test (блоки қатъӣ) |
| Lock рӯи табли калон | outage | CONCURRENTLY + NOT VALID + batch |
| Non-reversible drop бармаҳал | rollback ғайриимкон | backup + "истифода=0" gate |
| Migration drift | schema ≠ code | `--check` gate |

## 18. Open questions

→ [OPEN_QUESTIONS](../OPEN_QUESTIONS.md)
- Оё online-schema-change tool (напр. `pg-osc`/`pgroll`) дар оянда лозим мешавад?
- Threshold-и "табли калон" ки CONCURRENTLY-ро ҳатмӣ мекунад?
- Стратегияи backup-и худкор пеш аз ҳар destructive migration.

## 19. Acceptance criteria

- [ ] Forward, backward, backfill, tenant-safety, integrity тестҳо дар CI.
- [ ] Zero-downtime expand/contract ҳамчун қоида ҳуҷҷатнок ва санҷидашаванда.
- [ ] Migration review checklist ба DoD дохил ([definition-of-done](./definition-of-done.md)).
- [ ] Big-table lock/perf pre-release санҷида.
- [ ] Tenant-safety = блоки қатъӣ дар pipeline.
- [ ] Ҳамоҳанг бо [invariants](../05-data/invariants.md), [indexing-strategy](../05-data/indexing-strategy.md), [backup-restore](../10-infrastructure/backup-restore.md).

## 20. Related

- Backup пеш аз destructive → [backup-restore-testing](./backup-restore-testing.md)
- Concurrency зери миграция → [concurrency](../06-api/concurrency.md)
- Invariant-ҳо → [invariants](../05-data/invariants.md)
