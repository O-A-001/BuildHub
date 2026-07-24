# Migration Strategy — Стратегияи миграцияи схемаи маълумот (Database migrations)

> **Мақсад (Purpose).** Ҳуҷҷати амалӣ барои тарзи бехатари тағйир додани схемаи PostgreSQL дар BuildHub тавассути **Django migrations** — бидуни downtime, бидуни вайрон кардани изоляцияи tenant (multi-tenant), бо имкони **rollback**-и амалӣ ва тестшавӣ. Ин ҳуҷҷат қоидаҳо ва playbook медиҳад, на танҳо назария.
>
> **Асос (Decision context).** BuildHub = **Modular Monolith** дар Django/DRF, **SHARED DB + SHARED SCHEMA**, ҳар сатр `company_id` дорад. Migration-и нодуруст дар чунин меъморӣ ба **ҳамаи tenant-ҳо якбора** таъсир мерасонад → хатари баланд → интизоми қатъӣ лозим.
>
> Робита: [DECISIONS.md](../DECISIONS.md) · [ASSUMPTIONS.md](../ASSUMPTIONS.md) · [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · [GLOSSARY.md](../GLOSSARY.md) · инвариантҳо → [invariants.md](invariants.md) · гузаришҳои статус → [status-transitions.md](status-transitions.md) · каталоги entity → [entity-catalog.md](entity-catalog.md) · audit → [../08-security/audit-logging.md](../03-domains/audit.md) · deploy/infra → [../10-infrastructure/deployment.md](../10-infrastructure/deployment.md) · multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md).

---

## 1. Scope (Доира)

**Дохил мешавад:**
- Schema migrations (DDL): `CreateModel`, `AddField`, `AlterField`, `RemoveField`, index, constraint.
- Data migrations (DML): backfill, transform, seed-и reference data.
- Тартиби zero-downtime (expand → migrate → contract).
- Tenant-safe backfill (batched, `company_id`-aware).
- Review, testing, rollback/forward-fix.
- CI/CD gate барои migration.

**Дохил намешавад (берун аз ин ҳуҷҷат):**
- Логикаи backup/restore ба таври пурра → [retention-policy.md](retention-policy.md), [ASSUMPTIONS A-012](../ASSUMPTIONS.md).
- Мазмуни бизнес-инвариантҳо → [invariants.md](invariants.md).
- Тартиби deploy/blue-green → [../10-infrastructure/deployment.md](../10-infrastructure/deployment.md).

---

## 2. Actors (Иштирокчиён)

| Actor | Масъулият |
|---|---|
| **Developer (муаллифи migration)** | Навиштани migration, тесткунии локалӣ, backfill-и batched, назорати reversibility. |
| **Reviewer (code review)** | Тасдиқи migration аз рӯи checklist, санҷиши lock/backfill/tenant-safety. |
| **Release engineer / CI** | Иҷрои `migrate` дар pipeline, gate-ҳо, monitoring-и lock. |
| **DBA / on-call** | Назорати иҷро дар prod, қарор оид ба abort/rollback. |
| **Система (Celery Beat)** | Иҷрои data migration-и вазнин ҳамчун batch task (беруни transaction-и deploy). |

---

## 3. Принсипҳои асосӣ (Core principles)

### 3.1. Forward-only (танҳо ба пеш) — **QOIDAи асосӣ**
Дар **production** мо ҳеҷ гоҳ `migrate app 0005` (даст ба ақиб) намезанем. Хатогӣ бо **migration-и нав (forward-fix)** ислоҳ мешавад, на бо reverse.

- **Rationale.** Reverse migration аксаран **бебозгашт нест** барои маълумот (масалан `RemoveField` бозгашт дорад вале маълумоти ҳазфшуда барнамегардад). Дар shared-schema бозгашти DDL метавонад ҳамаи tenant-ҳоро вайрон кунад.
- **Trade-off.** Ҳар хато як migration-и иловагӣ мехоҳад → таърихи миграция дарозтар мешавад.
- **Risk.** Агар forward-fix зуд навишта нашавад, prod дар ҳолати нимкора мемонад → мо талаб мекунем, ки ҳар migration **аз пеш reversible дар staging** санҷида шавад, то forward-fix осон бошад.
- **Alternative (радшуда).** «Reverse дар prod» — рад шуд, чун дар shared DB хатари гумшавии маълумоти бисёр-tenant аз ҳад зиёд аст.

> **Реверс танҳо дар dev/staging** барои санҷиш иҷозат аст (`migrate --plan` + reverse-и локалӣ), на дар prod.

### 3.2. Expand → Migrate → Contract (zero-downtime)
Ҳеҷ як релиз набояд DB-ро ба ҳолати номувофиқ бо коди кӯҳна ё нав орад. Ҳар тағйири «шикананда» ба **чанд релиз** тақсим мешавад (поёнтар §5).

### 3.3. Backward/forward compatibility дар мобайн
Дар лаҳзаи deploy ду версияи код метавонад ҳамзамон кор кунад (rolling deploy). Пас схема бояд **бо ҳар ду версия** мувофиқ бошад дар давоми гузариш.

### 3.4. Tenant-safety
Backfill ва DML бояд `company_id`-ро эҳтиром кунанд, batched бошанд ва **ҳеҷ гоҳ cross-tenant** маълумотро наомезанд → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md).

### 3.5. Idempotent & re-runnable data migrations
Data migration бояд тавре навишта шавад, ки такрори иҷро зарар нарасонад (масалан `update ... where new_col is null`).

---

## 4. Namuna-и migration (Business rules / conventions)

| Қоида | Тафсил |
|---|---|
| **Як тағйири мантиқӣ = як migration** | Осон барои review ва forward-fix. |
| **Schema ва data ҷудо** | DDL ва backfill-и калон дар migration-ҳои алоҳида (locking-ро кам мекунад). |
| **Ном** | `NNNN_verb_object` — мисол `0007_add_units_row_version`. Django рақамгузорӣ мекунад. |
| **`atomic`** | Backfill-и калон: `atomic = False` + batched (Postgres DDL аксаран transactional, вале UPDATE-и миллионҳо сатр не). |
| **Reversible код** | Ҳар `RunPython` бо `reverse_code` (ҳадди ақал `RunPython.noop` бо шарҳи чаро). |
| **Бидуни import-и model** | Дар data migration `apps.get_model('app','Model')` истифода шавад, на import-и мустақим (historical model). |
| **Бидуни манбаи беруна** | Migration набояд ба network/service-и беруна такя кунад. |
| **`elidable=True`** | Барои data migration-ҳое, ки баъди squash нолозим мешаванд. |

---

## 5. Zero-downtime playbook (Workflow) — марказ

### 5.1. Иловаи сутуни нав (Add column) — бехатартарин ҳолат
Иловаи сутуни **NULLABLE бидуни default-и волатилӣ** дар Postgres = метадата-и лаҳзагӣ, бе rewrite-и ҷадвал.

```text
Релиз 1: AddField(null=True)  ← бехатар, зуд
           ↓ (код: нависед ба сутуни нав, хонед бо fallback)
Backfill:  batched UPDATE бо company_id (Celery/management command)
           ↓
Релиз 2: AlterField(null=False) + AddConstraint  ← пас аз backfill-и пурра
```

**Чаро на «якбора NOT NULL DEFAULT»?** Дар Postgres 11+ иловаи `NOT NULL DEFAULT const` метадата-и зуд аст, вале:
- Django `AddField(default=...)` метавонад rewrite-и full-table созад дар баъзе ҳолатҳо (default-и волатилӣ ё callable).
- Барои маълумоти воқеӣ (на const) ба ҳар ҳол backfill лозим аст.
- **Rationale.** Тақсим ба се қадам хатари lock-и дарозро нест мекунад.
- **Trade-off.** Се релиз ба ҷои як → сустар.
- **Risk.** Дар байни Релиз 1 ва 2 маълумот метавонад номукаммал бошад → код бояд `NULL`-ро таҳаммул кунад.

### 5.2. Rename column/field — **ҳеҷ гоҳ якбора не**
Rename дар shared DB хатарнок аст, чун коди кӯҳна номи кӯҳнаро мехонад.

```text
Релиз 1: AddField(new_name, null=True)            + dual-write дар код
Backfill: копия old → new (batched, per-tenant)
Релиз 2: коди хониш аз new                          (кӯҳна фақат менависад)
Релиз 3: RemoveField(old_name)                      + тоза кардани dual-write
```

### 5.3. Тағйири намуд (Alter type) / narrowing
- Васеъкунӣ (мас. `varchar(50)→varchar(255)`, `int→bigint`) одатан осонтар, вале **table rewrite** ё lock метавонад бошад → берун аз соатҳои пик + мониторинги lock.
- Танг кардан (narrowing) = expand/contract бо сутуни нав (мисли rename).

### 5.4. Index — **CONCURRENTLY**
Сохтани index дар prod бидуни блоки навиштан:

```python
from django.contrib.postgres.operations import AddIndexConcurrently

class Migration(migrations.Migration):
    atomic = False  # CONCURRENTLY наметавонад дар transaction бошад
    operations = [
        AddIndexConcurrently(
            model_name="unit",
            index=models.Index(fields=["company_id", "status"], name="unit_company_status_idx"),
        ),
    ]
```
- **Rationale.** `CREATE INDEX` оддӣ навиштанро блок мекунад; `CONCURRENTLY` не.
- **Trade-off.** Сусттар, `atomic=False`, метавонад «invalid index» монад агар ноком шавад → бояд `DROP` + такрор.
- **Risk.** Дар prod-и калон index метавонад дароз кашад → мониторинг.

### 5.5. Иловаи constraint-и вазнин (FK, CHECK, UNIQUE)
Constraint-и нав ҷадвалро скан мекунад ва lock мегирад. Тартиби бехатар:

```text
1. AddConstraint(..., NOT VALID)     ← фақат сатрҳои нав тафтиш мешаванд, зуд, lock-и кӯтоҳ
2. Backfill/тоза кардани сатрҳои вайрон (per-tenant)
3. VALIDATE CONSTRAINT               ← скан бидуни блоки навиштан (SHARE UPDATE EXCLUSIVE)
```
Барои UNIQUE: аввал `CREATE UNIQUE INDEX CONCURRENTLY`, баъд `ADD CONSTRAINT ... USING INDEX`.

### 5.6. Ҳазфи сутун/ҷадвал (Drop) — контракт
`RemoveField`/`DeleteModel` **фақат баъд аз он** ки ягон версияи фаъоли код онро истифода намебарад (одатан ≥ 1 релиз баъд аз қатъи истифода). Ин қисми **Contract** аст.

### 5.7. Ҷадвали қарор (Operation → стратегия)

| Амал | Хатар | Стратегия |
|---|---|---|
| Add nullable column | паст | якбора |
| Add NOT NULL column (данные) | **баланд** | expand→backfill→contract (§5.1) |
| Rename field | **баланд** | dual-write 3 релиз (§5.2) |
| Widen type | миёна | якбора + мониторинги lock |
| Narrow type | баланд | сутуни нав (expand/contract) |
| Add index | миёна | `AddIndexConcurrently` (§5.4) |
| Add FK/CHECK/UNIQUE | баланд | `NOT VALID` → `VALIDATE` (§5.5) |
| Drop column/table | миёна | contract, ≥1 релиз таъхир (§5.6) |
| Backfill калон | миёна | batched, per-tenant, Celery (§6) |

---

## 6. Data migrations & tenant-safe backfill (Data model)

### 6.1. Backfill-и калонро аз `migrate`-и deploy ҷудо кунед
Backfill-и миллионҳо сатр набояд дар лаҳзаи `manage.py migrate` (ки deploy-ро блок мекунад) иҷро шавад. Ду роҳ:
1. **Management command / Celery task** баъди deploy (беҳтарин барои ҳаҷми калон).
2. **`RunPython` batched** бо `atomic=False` — фақат барои ҳаҷми хурд/миёна.

### 6.2. Намунаи batched, tenant-aware backfill

```python
def backfill_row_version(apps, schema_editor):
    Unit = apps.get_model("units", "Unit")
    BATCH = 2000
    qs = Unit.objects.filter(row_version__isnull=True).order_by("pk")
    while True:
        batch_ids = list(qs.values_list("pk", flat=True)[:BATCH])
        if not batch_ids:
            break
        # per-tenant таъсир табиатан маҳфуз аст, чун PK-ҳо аз ҳар company омехта UPDATE
        # намешаванд ба ҳамдигар — мо танҳо сутуни худи сатрро пур мекунем
        Unit.objects.filter(pk__in=batch_ids).update(row_version=1)

class Migration(migrations.Migration):
    atomic = False   # то ҳар batch commit шавад, lock кӯтоҳ монад
    operations = [migrations.RunPython(backfill_row_version, migrations.RunPython.noop)]
```

**Қоидаҳои backfill:**
- **Batched** (мас. 1 000–5 000 сатр) → lock-и кӯтоҳ, WAL-и назоратшаванда.
- **Idempotent** (`filter(... isnull=True)`) → такрор бехатар.
- **`atomic=False`** → ҳар batch commit, backfill-и қатъшуда идома дода мешавад.
- **Tenant-safe:** UPDATE набояд маълумоти як tenant-ро ба tenant-и дигар нависад. Агар backfill аз **як сатр** ба **сатри дигар** нусхабардорӣ кунад (мас. denormalize), шарти `company_id` бояд **дар JOIN/subquery** ҳатман бошад.
- **Reference/seed data** (мас. рӯйхати system permission → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md)): бо `get_or_create` idempotent.

### 6.3. Дар байни expand ва contract — код мувофиқ
Дар давоми backfill сутун метавонад қисман NULL бошад → API/serializer бояд NULL-ро таҳаммул кунад ва default диҳад. Инро дар PR-и Релиз 1 санҷед.

---

## 7. Multi-tenancy safety (Security)

- **`company_id` дар ҳар DDL-и сутуни нав:** ҳар ҷадвали domain бояд `company_id (FK→Company)` дошта бошад → constraint/index бояд `company_id`-ро дар бар гирад (мас. UNIQUE ҳамеша `(company_id, ...)`, на танҳо `(...)`).
  - **Risk агар фаромӯш шавад.** `UNIQUE(code)` ба ҷои `UNIQUE(company_id, code)` = коллизияи cross-tenant, tenant-и B наметавонад коде истифода барад, ки tenant-и A дорад → нақзи изоляция ва баррелирование маълумот.
- **`TenantScopedManager` дар data migration кор намекунад:** historical model (`apps.get_model`) manager-и махсусро **истифода намебарад** → developer бояд `company_id`-ро **дастӣ** дар filter-ҳо гузорад. Ин нозукии хатарнок аст — дар review ҳатман тафтиш шавад.
- **Cross-tenant UPDATE = CRITICAL:** ҳама тавре ки dar [DECISIONS.md](../DECISIONS.md), query-и cross-tenant манъи қатъӣ; дар migration ин боз ҳам хатарноктар аст, чун bulk аст.

---

## 8. Review (Тартиби тасдиқ) — checklist

Ҳар PR-и дорои migration бояд ин punkt-ҳоро дар review гузарад:

- [ ] Оё migration **forward-fix**-шаванда аст (reverse дар prod лозим намешавад)?
- [ ] Оё `reverse_code` навишта шудааст (ё `noop` бо шарҳ)?
- [ ] Оё DDL locking-и дароз меорад? (NOT NULL, index-и оддӣ, type change) → стратегияи §5?
- [ ] Оё backfill **batched** ва **idempotent** аст?
- [ ] Оё ҳамаи filter/UPDATE-ҳо `company_id`-и дурустро эҳтиром мекунанд (tenant-safe)?
- [ ] Оё constraint/index `(company_id, ...)`-ро дар бар мегирад?
- [ ] Оё код бо **ҳар ду версия** (кӯҳна ва нав) дар давоми rolling deploy мувофиқ аст?
- [ ] Оё `AddField(default=...)` full-table rewrite намеорад?
- [ ] Оё drop-и сутун/ҷадвал ≥1 релиз таъхир дорад (contract)?
- [ ] Оё migration-и калон дар staging бо ҳаҷми наздик ба prod санҷида шуд?
- [ ] Оё `makemigrations --check` дар CI сабз аст (drift нест)?

---

## 9. CI/CD gate (Testing & pipeline)

| Gate | Тавзеҳ |
|---|---|
| **`makemigrations --check --dry-run`** | Ноком агар model-ҳо тағйир ёфтаанд, вале migration навишта нашуд (schema drift). |
| **Тести migration** | CI аз DB-и холӣ `migrate`-ро то охир иҷро мекунад (пайдарпаии тоза). |
| **Тести forward аз prod-snapshot** | Дар staging: restore-и снапшоти prod → `migrate` → тафтиши муваффақият ва вақт. |
| **Reversibility test (staging only)** | `migrate app N-1` баъд `migrate app N` — то reverse_code кор кунад (санҷиши код, на истифодаи prod). |
| **Data integrity test** | Баъди backfill: assert ки ягон сатр `NULL`-и ғайричашмдошт надорад, count-ҳо мувофиқанд. |
| **Lock/timeout** | `SET lock_timeout`, `statement_timeout` дар migration-и хатарнок то дар prod беохир накашад. |
| **Squash** | Даврагӣ (`squashmigrations`) барои суръати CI; таърих нигоҳ дошта мешавад то squash-и оянда `elidable`. |

**`lock_timeout` намуна дар migration-и хатарнок:**
```python
operations = [
    migrations.RunSQL("SET lock_timeout = '5s';", reverse_sql="SET lock_timeout = 0;"),
    # ... DDL ...
]
```
- **Rationale.** Агар DDL натавонад дар 5s lock гирад, беҳтар аст ноком шавад, на ки навиштани prod-ро дароз блок кунад.

---

## 10. Rollback / recovery (Failure scenarios)

| Ҳолат | Реаксия |
|---|---|
| **DDL дар prod ноком шуд (нимкора)** | Postgres DDL аксаран transactional → худкор rollback. Барои `atomic=False` (index concurrently, backfill) → санҷиш ва тозакунии дастӣ (`DROP INDEX ... invalid`). |
| **Backfill қатъ шуд** | Idempotent аст → аз нав иҷро; batch-ҳои commitшуда боқӣ. |
| **Migration гузашт, вале хато дар мантиқ** | **Forward-fix migration** (не reverse). Мас. сутуни нодурустро бо migration-и нав ислоҳ/ҳазф. |
| **Deploy шикаст, DB нав, код кӯҳна** | Бо сабаби expand/contract код бояд бо схемаи нав мувофиқ бошад → rollback-и код бехатар. Аз ин рӯ **ҳеҷ гоҳ contract ва expand-ро дар як релиз наомезед**. |
| **Фалокати комил** | Restore аз backup (RPO ≤ 24 соат) → [ASSUMPTIONS A-012](../ASSUMPTIONS.md), [retention-policy.md](retention-policy.md). Ин чораи охирин аст. |

**Қоидаи тиллоӣ:** пеш аз ҳар migration-и хатарноки prod — **backup/snapshot-и тоза**, то restore имконпазир бошад.

---

## 11. Edge cases

- **Migration ва Celery task-и дар парвоз:** task-и кӯҳна метавонад бо схемаи нав кор кунад → expand/contract инро ҳал мекунад; task-ҳои дарозро пеш аз contract тамом кунед.
- **`django_migrations` дар ду версияи код:** rolling deploy → аввал migration, баъд код (барои additive). Барои destructive → аввал код, баъд migration.
- **Squash баъди relase:** squash набояд историяи аллакай deploy-шударо вайрон кунад; `replaces` дуруст пур шавад.
- **Reference data ва tenant:** system permission/role глобалӣ (бе `company_id`) ё per-tenant? → [../02-product/user-roles.md](../02-product/user-roles.md); backfill мувофиқи он.
- **Timezone/Decimal:** тағйири type-и `DecimalField` (§ money) хатари гумшавии дақиқӣ дорад → ҳеҷ гоҳ float, ҳамеша `Decimal(18,2)` → [ASSUMPTIONS A-005](../ASSUMPTIONS.md).

---

## 12. Audit (Аудит)

- Ҳар иҷрои migration дар prod дар лог/deploy record сабт мешавад (ки, кай, кадом версия) → [../10-infrastructure/deployment.md](../10-infrastructure/deployment.md).
- Data migration-е, ки маълумоти бизнес-и корбарро тағйир медиҳад (backfill-и arзиш/статус), бояд дар шарҳи migration сабаб ва scope дошта бошад; вале **`audit_log`-и барномавӣ** (actor, entity) миграцияро бор намекунад — сабаб: миграция система аст, на actor → сабти алоҳида дар release note.
- Робита ба сохтори `audit_log` → [../08-security/audit-logging.md](../03-domains/audit.md).

---

## 13. Performance

- Backfill batched → WAL-и назоратшаванда, lock-и кӯтоҳ.
- Index → `CONCURRENTLY`, берун аз соатҳои пик ([ASSUMPTIONS A-018](../ASSUMPTIONS.md), Asia/Dushanbe).
- MVP-и хурд (≤ 200k Unit, ≤ 50 req/s → [A-003](../ASSUMPTIONS.md), [A-015](../ASSUMPTIONS.md)) → аксар migration зуд; вале интизом аз ҳозир, чун таъсир ба ҳамаи tenant-ҳо.
- `lock_timeout`/`statement_timeout` то migration-и «дуздидашуда» prod-ро наафтонад.

---

## 14. Risks (Хатарҳо)

| Хатар | Таъсир | Кам кардан |
|---|---|---|
| Lock-и дароз дар DDL | Downtime барои ҳамаи tenant | expand/contract, `CONCURRENTLY`, `lock_timeout` |
| Cross-tenant backfill | Нақзи изоляция (CRITICAL) | `company_id` дар review + тест |
| `AddField(default)` rewrite | Lock-и full-table | nullable → backfill → NOT NULL |
| Reverse дар prod | Гумшавии маълумот | forward-only policy |
| Schema drift (CI-надида) | Prod ≠ model | `makemigrations --check` gate |
| Backfill-и вазнин дар deploy | Deploy timeout | Celery/command берун аз deploy |

---

## 15. Open questions

- **Q — Backfill-и хеле калон (>10M сатр) дар оянда:** оё `pg_repack`/online-tool лозим мешавад? Ҳозир MVP хурд → таъхир. → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **Q — Tenant provisioning ва seed:** ҳангоми сохтани Company кадом reference data seed мешавад ва тавассути migration ё service? → [Q-001](../OPEN_QUESTIONS.md#q-001--provisioning-ва-onboarding-и-tenant-чӣ-гуна-аст).
- **Assumption — Postgres версия ≥ 12** (барои `NOT VALID`, `CONCURRENTLY`, тезии `NOT NULL`). Тасдиқ дар [../10-infrastructure/deployment.md](../10-infrastructure/deployment.md). Агар версияи пасттар → баъзе тезиҳо гум мешаванд.

---

## 16. Acceptance criteria (Меъёрҳои қабул)

- [ ] Ҳар migration forward-only дар prod; reverse танҳо dev/staging.
- [ ] Ҳеҷ NOT NULL/constraint/index-и хатарнок бидуни тартиби expand/contract ё `CONCURRENTLY`/`NOT VALID` deploy намешавад.
- [ ] Ҳамаи backfill-ҳо batched, idempotent, tenant-safe.
- [ ] CI `makemigrations --check` ва migrate-и тоза сабз.
- [ ] Constraint/index-и tenant-domain `(company_id, ...)`-ро дар бар мегиранд.
- [ ] Playbook-и rollback (forward-fix + restore) ҳуҷҷатнок ва санҷидашуда дар staging.
- [ ] Review checklist (§8) дар ҳар PR-и migration пур мешавад.
