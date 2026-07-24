# Data Isolation — Tenant Isolation Mechanism (SHARED DB + SHARED SCHEMA)

> Layer: **architecture / cross-cutting**. Ин ҳуҷҷат механизми техникии ҷудокунии маълумоти tenant-ро (tenant data isolation) муайян мекунад: чӣ тавр ҳар як query ба як **Company** маҳдуд мешавад ва чаро cross-tenant leakage дар BuildHub ҳамчун хатари **CRITICAL** баррасӣ мешавад.
>
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
>
> Companion docs: модели tenancy ва middleware wiring → [./multi-tenancy.md](./multi-tenancy.md) · модели доменӣ ва invariants → [../03-domains/companies.md](../03-domains/companies.md) · threat model → [../08-security/threat-model.md](../08-security/threat-model.md)

---

## 1. Purpose (Мақсад)

Ин ҳуҷҷат манбаи ҳақиқат (source of truth) барои **чӣ тавр** маълумоти як ширкат аз ширкати дигар ҷудо нигоҳ дошта мешавад дар архитектураи интихобшуда: **SHARED DATABASE + SHARED SCHEMA** (як database, як schema, ҳама tenant дар як ҷадвал бо ситуни `company_id`).

Ҳадафҳо:

- муайян кардани **current-company context** (contextvar + middleware) ҳамчун ягона манбаи tenant-и request;
- муайян кардани **`TenantScopedManager`** — қабати ҳатмии ORM, ки ба ҳар query филтри `company_id` -ро худкор илова мекунад;
- муайян кардани қоидаи **`company_id` filter ҳатмӣ** ва stamping-и он ҳангоми навиштан (write);
- муайян кардани **defense-in-depth** — қабатҳои сершумор, то ки хатои як қабат ба leakage наанҷомад (миёнаравӣ, manager, DB constraints, тестҳо, RLS-и оянда);
- муайян кардани **leakage test suite** — тестҳое, ки набудани leakage-ро мунтазам исбот мекунанд;
- муайян кардани сарҳадҳои **FK integrity дар доираи як tenant** (foreign key ҳамеша дар дохили як `company_id`).

**Leakage (утечка данных между тенантами)** = ҳолате, ки маълумоти ширкати A ба корбари ширкати B дида/тағйир дода мешавад. Ин **CRITICAL** аст: як воқеаи leakage метавонад ба нақзи қарордодҳо, GDPR/қонунгузории маҳаллӣ ва аз даст рафтани эътимоди тамоми платформа оварад.

---

## 2. Scope (Доира)

**Дар доира:**

- request-scoped tenant context (contextvar) ва middleware, ки онро танзим/тоза мекунад;
- `TenantScopedManager` / `TenantScopedQuerySet` ва model base class;
- қоидаҳои read (auto-filter) ва write (auto-stamp) барои `company_id`;
- non-request контекстҳо: Celery tasks, Channels consumers, management commands, migrations, super-admin;
- FK integrity дар доираи як tenant (same-tenant FK constraint);
- leakage test strategy;
- defense-in-depth layers, аз ҷумла PostgreSQL **Row-Level Security (RLS)** ҳамчун қадами оянда.

**Берун аз доира:**

- модели доменӣ ва lifecycle-и худи `Company`/`Branch` → [../03-domains/companies.md](../03-domains/companies.md);
- RBAC/scope (company/branch/project/own) — ин **авторизатсия** аст, на isolation; ниг. [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md). Isolation ≠ authorization (§4);
- schema-per-tenant / db-per-tenant — **рад шудааст**, ниг. §18 ва ADR;
- infra-level secrets/network isolation → [../10-infrastructure/](../10-infrastructure/).

---

## 3. Actors (Иштирокчиён)

| Actor | Муносибат бо isolation |
|---|---|
| **Staff user (tenant-scoped)** | Ҳар request-и ӯ `company_id` дорад; ҳамаи query-ҳо ба ҳамон company маҳдуданд. |
| **Customer (portal)** | Tenant-scoped; ба `company_id`-и ширкате, ки ба он тааллуқ дорад, баста аст. Танҳо зермаҷмӯи маълумоти худ (own scope). |
| **Platform Operator (Super-Admin)** | Кор мекунад **берун аз tenant scope** — метавонад cross-tenant бинад, вале танҳо тавассути роҳи алоҳидаи controlled (§7.4). Ҳар дастрасии ӯ audit мешавад. |
| **System / Celery Beat** | Background jobs; tenant context-ро **ба таври возеҳ (explicit)** барои ҳар tenant танзим мекунанд (§7.2). |
| **Channels consumer** | Realtime; tenant-ро аз authenticated scope мегирад, на аз URL (§7.3). |
| **Developer** | Бояд қоидаҳои §5–§6-ро риоя кунад; violation дар review/CI гирифта мешавад (§17). |

---

## 4. Definitions (Таърифҳо)

- **Tenant** = **Company** = ширкат. Ягона воҳиди isolation. Branch tenant НЕСТ (он scope-и дохилист).
- **`company_id`** = FK → `Company`. Дар **ҳар** ҷадвали tenant-owned мавҷуд, `NOT NULL`, indexed.
- **Tenant context** = `company_id`-и ҷории request/task, ки дар `ContextVar` нигоҳ дошта мешавад (§5).
- **`TenantScopedManager`** = Django manager, ки default queryset-ро бо `company_id = current_company` филтр мекунад (§6).
- **Isolation** = кафолати техникӣ, ки маълумоти tenant-и дигар **умуман дида намешавад** (пеш аз ҳама гуна логикаи дигар).
- **Authorization (RBAC)** = дар дохили як tenant, ки корбар ба кадом амал/ресурс иҷозат дорад. **Ду мафҳуми ҷудо**: isolation бор аввал кор мекунад (tenant boundary), баъд authorization (permission). Set violation-и якум = leakage (CRITICAL); violation-и дуюм = privilege escalation (High).
- **Leakage** = нақзи isolation (§1).
- **Reach-in** = дастрасии мустақим ба ORM/model-и tenant аз ҷои нодуруст, ки manager-ро гузашта мекунад (масалан `Model.objects.all()` бе scope) — манбаи асосии leakage.

---

## 5. Mechanism — Current-Company Context (contextvar + middleware)

### 5.1 Чаро `ContextVar`, на thread-local / global

Tenant context бояд:

- **request-scoped** бошад (ҳар request tenant-и худро дорад);
- бо **async** (Django Channels, ASGI) кор кунад — thread-local дар async зери як thread барои чанд task як арзиш дошта метавонад ва leakage меорад;
- худкор дар доираи یک coroutine/task паҳн шавад.

Барои ин `contextvars.ContextVar` истифода мешавад (Python stdlib), ки ҳам sync ҳам async-safe аст.

```python
# common/tenancy/context.py  (илюстративӣ, на production)
import contextvars

_current_company_id: contextvars.ContextVar[int | None] = \
    contextvars.ContextVar("current_company_id", default=None)

def set_current_company(company_id: int | None):
    return _current_company_id.set(company_id)   # returns token

def get_current_company() -> int | None:
    return _current_company_id.get()

def reset_current_company(token):
    _current_company_id.reset(token)
```

### 5.2 Middleware — танзим ва **ҳатман** reset

Middleware `company_id`-ро аз JWT-и authenticated корбар (claim `company_id`) мегирад — **на аз header/subdomain/body-и client** (client метавонад дурӯғ гӯяд). Баъд онро дар contextvar танзим мекунад ва **дар `finally` reset мекунад**, то арзиш ба request-и дигар (дар worker-и такроршаванда) нарасад.

```python
# common/tenancy/middleware.py (илюстративӣ)
class TenantMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        company_id = getattr(request.user, "company_id", None)  # аз JWT
        token = set_current_company(company_id)
        try:
            return self.get_response(request)
        finally:
            reset_current_company(token)   # ҲАТМӢ — вагарна leakage байни request-ҳо
```

**Қоидаҳо:**

1. Манбаи ягонаи `company_id` = **authenticated principal** (JWT claim), на input-и client.
2. `reset` дар `finally` **ҳатмист** — набудани он = leakage байни request-ҳо дар як worker (High → CRITICAL).
3. Барои endpoint-ҳои **пеш аз auth** (login, public catalog) tenant context = `None`; чунин view-ҳо набояд ба model-и tenant-scoped бе scope-и возеҳ дастрасӣ дошта бошанд (§7.5, §12).
4. Public catalog (ниг. MVP) `company_id`-ро аз slug/subdomain-и public ҷудо мегирад ва танҳо read-и public маълумот — ин роҳи алоҳида ва cache-шаванда (§7.5).

> Wiring-и амиқи middleware ва JWT claim-ҳо → [./multi-tenancy.md](./multi-tenancy.md) · [../08-security/authentication.md](../06-api/authentication.md).

---

## 6. Mechanism — `TenantScopedManager` ва `company_id` filter ҳатмӣ

### 6.1 Base model + manager

Ҳар model-и tenant-owned аз `TenantOwnedModel` мерос мегирад, ки:

- майдони `company` (FK → `Company`, `NOT NULL`, `db_index=True`, `on_delete=PROTECT`) дорад;
- default manager = `TenantScopedManager`, ки read-ро auto-filter ва write-ро auto-stamp мекунад.

```python
# common/tenancy/models.py (илюстративӣ)
class TenantScopedQuerySet(models.QuerySet):
    def for_current_company(self):
        cid = get_current_company()
        if cid is None:
            raise NoTenantContext("Tenant-scoped query бе company context")
        return self.filter(company_id=cid)

class TenantScopedManager(models.Manager):
    def get_queryset(self):
        return TenantScopedQuerySet(self.model, using=self._db)\
            .for_current_company()          # <-- company_id filter ҲАТМӢ

class TenantOwnedModel(models.Model):
    company = models.ForeignKey(
        "companies.Company", on_delete=models.PROTECT,
        db_index=True, editable=False, related_name="+",
    )
    objects = TenantScopedManager()         # default → scoped
    all_tenants = models.Manager()          # escape hatch, танҳо барои §7

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        if self.company_id is None:
            cid = get_current_company()
            if cid is None:
                raise NoTenantContext("save() бе company context")
            self.company_id = cid            # auto-stamp
        # company_id immutable: тағйир манъ
        super().save(*args, **kwargs)
```

### 6.2 Қоидаҳои ҳатмӣ

| # | Қоида | Сабаб |
|---|---|---|
| R1 | Default manager (`objects`) **ҳамеша** `company_id`-ро филтр мекунад. | Read leakage-ро дар қабати ORM пешгирӣ мекунад. |
| R2 | Ҳангоми **набудани** context, scoped query **exception** мепартояд (`NoTenantContext`), НЕ empty ва НЕ ҳама. | Fail-closed: беконтекст ҳеҷ гоҳ ба cross-tenant read набарояд. |
| R3 | Write (`save`/`bulk_create`) `company_id`-ро аз context **stamp** мекунад; агар context набошад — exception. | Write leakage/orphan-ро пешгирӣ мекунад. |
| R4 | `company_id` баъди сохтан **immutable** — тағйираш манъ (validation + DB trigger оянда). | Ҷойивазкунии сатр байни tenant-ҳо манъ. |
| R5 | `all_tenants` (unscoped manager) танҳо дар роҳҳои §7 (super-admin/system) ва ҳатман бо `company_id`-и возеҳ истифода мешавад. | Reach-in-и тасодуфиро маҳдуд мекунад. |
| R6 | `.raw()`, `cursor.execute()`, `.extra()` **auto-scope нашуда** — истифодаашон бояд `company_id`-ро возеҳ дар WHERE дошта бошад ва review шавад. | ORM manager raw SQL-ро наметавонад scope кунад. |
| R7 | `bulk_update`, `update()`, `delete()` дар scoped queryset аллакай filtered — вале `all_tenants`-ро бе scope истифода бурдан манъ. | Mass write leakage хатари баланд. |

### 6.3 Aggregates, joins, related access

- **FK traversal** (`booking.unit`) low-risk аст, зеро FK ҳамеша дар доираи як tenant аст (§9). Аммо reverse/prefetch ба model-и tenant-scoped default manager-ро истифода мебарад — scoped мемонад.
- **Aggregation** (`.aggregate()`, `.count()`) дар queryset-и scoped иҷро мешавад — safe.
- **Cross-domain query** мустақим манъ; танҳо тавассути service layer + domain events (қоидаи dependency, ниг. [../DECISIONS.md](../DECISIONS.md)). Ин reach-in-и cross-domain-ро низ маҳдуд мекунад.

---

## 7. Non-request contexts (ҷои асосии leakage)

Middleware танҳо HTTP request-ро мепӯшонад. Ҳама роҳҳои дигар бояд tenant context-ро **возеҳ** танзим кунанд.

### 7.1 Ном ба contextvar — helper

```python
@contextmanager
def tenant_context(company_id: int):
    token = set_current_company(company_id)
    try:
        yield
    finally:
        reset_current_company(token)
```

### 7.2 Celery tasks

- Task **ҳамеша** `company_id`-ро ҳамчун argument мегирад (НЕ аз global). Serialize кардани object манъ — танҳо `company_id` + PK.
- Дар оғози task `with tenant_context(company_id):` баста мешавад.
- `apply_async` контексти ҷориро **худкор намепартояд** — signal/base task class онро аз caller мегирад ва ҳамчун header/arg мегузаронад.

```python
@shared_task
def recalc_pricing(company_id, project_id):
    with tenant_context(company_id):
        ...  # ORM scoped ба ҳамин company
```

> Хатари маъмул: task бе `company_id` навишта мешавад → context = None → R2 exception (fail-closed, на leakage). Ин дуруст аст.

### 7.3 Channels consumers (realtime)

- `company_id`-ро аз **authenticated scope** (`scope["user"].company_id`) мегирад, НЕ аз URL route.
- Group name **ҳатман** `company_id`-ро дар бар мегирад: `f"company.{company_id}.project.{project_id}"` — то message-и як tenant ба group-и tenant-и дигар нарасад.
- Дар ҳар message handler `tenant_context` баста мешавад.

> Websocket event contract → [../06-api/websocket-events.md](../06-api/websocket-events.md).

### 7.4 Super-admin / platform operations

- Super-admin app + platform API **берун аз tenant scope** кор мекунад ва `all_tenants`-ро истифода мебарад.
- Ҳар дастрасӣ бояд `company_id`-и возеҳ дошта бошад (масалан «view company X»), НЕ query-и глобалӣ бе филтр дар UI-и оддӣ.
- Ҳар read/write-и super-admin ба model-и tenant → **audit_log** бо `source=platform` (ниг. [../DECISIONS.md](../DECISIONS.md), audit).
- Impersonation (агар бошад) → Open Question.

### 7.5 Public / pre-auth endpoints

- Login/OTP: tenant context = None; view-ҳо танҳо ба `Company`/`User` бо lookup-и возеҳ (email/phone) дастрасӣ доранд, НЕ ба model-и tenant-scoped.
- Public catalog: `company_id`-ро аз public slug/subdomain resolve мекунад, `tenant_context` баста, танҳо **read-и public-flagged** маълумот (Unit-ҳои `is_public=true`). Cache бо key-и дорои `company_id`.

### 7.6 Management commands / migrations / shell

- Data migration, ки ба сатрҳои tenant даст мезанад, бояд **per-company loop** бо `tenant_context` кунад ё возеҳ `all_tenants` бо `company_id`.
- `manage.py shell` — developer бояд `set_current_company()` кунад; вагарна R2 exception. Ин таваҷҷуҳро таъмин мекунад.

---

## 8. Data model (ситуни `company_id`)

| Ҷанба | Қоида |
|---|---|
| Майдон | `company_id BIGINT NOT NULL REFERENCES companies_company(id)` |
| Index | Ҳатмӣ. Composite index-ҳо бо `company_id` ҳамчун ситуни якум (`(company_id, status)`, `(company_id, created_at)`). |
| Уникалӣ | Ҳар unique constraint-и доменӣ бояд `company_id`-ро дар бар гирад (масалан рақами contract уникалӣ **дар доираи як company**, НЕ глобалӣ): `UNIQUE(company_id, contract_number)`. |
| `on_delete` | `PROTECT` — Company пеш аз пок кардани маълумоташ нест намешавад (lifecycle → `closed`, na hard-delete). |
| Immutable | `company_id` баъди INSERT тағйир намеёбад (§6.2 R4). |
| Non-tenant tables | Танҳо platform-level (Company, plans, feature flags-и глобалӣ) `company_id` надоранд ва аз `TenantOwnedModel` мерос намегиранд. Рӯйхати возеҳ нигоҳ дошта мешавад. |

Entity catalog ва рӯйхати пурраи ҷадвалҳо → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · invariants → [../05-data/invariants.md](../05-data/invariants.md).

Схемаи консептуалӣ (illustrative):

```
Company (1) ──< (N) Project ──< Building ──< Block ──< Entrance ──< Floor ──< Unit
   │                                                                      │
   └──< every tenant-owned row carries company_id (denormalized FK)  ─────┘
```

> Эзоҳ: гарчанде `Unit.company_id`-ро аз `Project`-и волидаш метавон гирифт, он **денормализатсия** мешавад ба ҳар ҷадвал — то scoped filter як join накунад ва RLS-и оянда осон бошад. Trade-off → §16, §18.

---

## 9. FK integrity дар доираи як tenant (same-tenant FK)

**Invariant:** ҳар FK байни ду ҷадвали tenant-owned бояд ба сатре ишора кунад, ки **ҳамон `company_id`**-ро дорад. Booking-и company A ҳеҷ гоҳ набояд ба Unit-и company B ишора кунад.

Хатар: агар input `unit_id`-и tenant-и дигарро дошта бошад ва validation суст бошад — cross-tenant reference (leakage + integrity break).

**Мудофиа (defense-in-depth):**

1. **ORM level:** ҳангоми resolve кардани FK аз input, объекти алоқаманд тавассути **scoped manager** гирифта мешавад (`Unit.objects.get(pk=unit_id)` — аллакай `company_id`-filtered). Агар ба tenant-и ҷорӣ тааллуқ надошта бошад → `DoesNotExist` (404, НЕ 403 — то мавҷудияти сатри tenant-и дигар фош нашавад). Ниг. §12.
2. **Serializer/validation level:** DRF `PrimaryKeyRelatedField(queryset=Model.objects...)` бо scoped queryset — input-и cross-tenant рад мешавад.
3. **DB level (оянда, defense-in-depth):** composite FK ё trigger, ки `company_id`-и ду тарафро муқоиса мекунад. PostgreSQL композит FK-ро бо `(company_id, <parent_pk>)` дастгирӣ мекунад, агар parent `UNIQUE(company_id, id)` дошта бошад. Ин garantiяи сахттарин, вале schema-ро вазнин мекунад → Assumption/Open Question (§18–§19).

**404 vs 403 барои cross-tenant FK:** барои enumeration-ро пешгирӣ кардан, дархост ба сатри tenant-и дигар **404 Not Found** бармегардонад (гӯё сатр вуҷуд надорад), НЕ 403. Ниг. [../06-api/errors.md](../06-api/errors.md).

---

## 10. Defense-in-Depth (қабатҳо)

Leakage CRITICAL аст, бинобар ин як қабат кофӣ нест. Қабатҳо (аз болост ба поён):

| # | Layer | Чиро мегирад | Fail mode |
|---|---|---|---|
| L1 | **JWT/auth** | Манбаи боэътимоди `company_id`. | Токени бад → 401. |
| L2 | **Middleware + contextvar** | Танзим/reset context. | Reset нашуда → тестҳои L6 мегиранд. |
| L3 | **`TenantScopedManager`** | Auto-filter read, auto-stamp write. | Context нест → fail-closed (R2). |
| L4 | **Serializer / service validation** | FK ва input scoped. | Cross-tenant FK → 404. |
| L5 | **Unique/index/constraints** | `UNIQUE(company_id,…)`, same-tenant FK. | DB rejects. |
| L6 | **Leakage test suite (CI)** | Регрессияро мегирад пеш аз merge. | CI fail. |
| L7 | **PostgreSQL RLS (оянда)** | Policy дар DB, ҳатто reach-in-ро мегирад. | DB блок мекунад. |
| L8 | **Audit + monitoring** | Detection-и cross-tenant дар runtime. | Alert (§15). |

**Принсип:** ягон қабат набояд ягона нуқтаи такя бошад. Reach-in (`all_tenants` бе scope) L3-ро мегузарад — барои ҳамин L4/L5/L6/L7 мавҷуданд.

### 10.1 PostgreSQL Row-Level Security (RLS) — қадами оянда

- Ҳадаф: ҳатто агар application баг дошта бошад ва бе scope query кунад, **худи DB** сатрҳои tenant-и дигарро бармегардонад.
- Механизм: `ALTER TABLE … ENABLE ROW LEVEL SECURITY; CREATE POLICY tenant_isolation USING (company_id = current_setting('app.current_company')::bigint);`. Application дар оғози ҳар connection/transaction `SET app.current_company = …` мекунад (аз ҳамон contextvar).
- Trade-off: мураккабии connection pooling (`SET LOCAL` дар транзаксия), таъсир ба performance, идораи migration. Барои ин **MVP-дар нест**, вале schema (`company_id NOT NULL` дар ҳама ҷо) аллакай онро имконпазир мекунад.
- Қарори RLS → **Open Question / ADR-и оянда** (§18–§19). Rationale/trade-off/risk/alternative → §18.

---

## 11. Workflow — read ва write (илюстративӣ)

**Read (GET /api/v1/units):**

```
JWT → user.company_id=42
  → middleware: set_current_company(42)
    → view: Unit.objects.filter(status="available")
        → manager auto: WHERE company_id=42 AND status='available'
    → serializer
  → middleware finally: reset
```

**Write (POST /api/v1/bookings):**

```
JWT → company_id=42
  → serializer: unit = Unit.objects.get(pk=input.unit_id)  # scoped → 404 агар не аз 42
  → service: Booking(company auto-stamp=42, unit=unit)
  → save(): company_id=42 stamped; INSERT
  → audit_log(company=42, action="booking.create", ...)
```

---

## 12. Validation & Edge cases

| Ҳолат | Рафтори дуруст |
|---|---|
| Query бе tenant context (task/shell фаромӯш) | `NoTenantContext` exception (fail-closed), НЕ empty/all. |
| `company_id`-и cross-tenant дар FK input | 404 (гӯё сатр нест), audit-и attempt. |
| Тағйири `company_id`-и сатри мавҷуда | Манъ — validation error + (оянда) DB trigger. |
| `bulk_create` бо context | Ҳар object `company_id`-и context мегирад; агар object-е company-и дигарро возеҳ дошта бошад — reject. |
| Raw SQL (`.raw`, cursor) | Auto-scope НЕ — бояд возеҳ `company_id` дар WHERE; review ҳатмӣ (R6). |
| Public catalog | Танҳо read-и `is_public=true`, `company_id` аз slug. |
| Super-admin cross-tenant | Танҳо тавассути `all_tenants` + возеҳ company_id + audit `source=platform`. |
| Two requests, worker reuse | `reset` дар finally → context leak нест. Тест L6.4. |
| Async consumer, чанд tenant | contextvar per-coroutine → изоляция; group name дорои company_id. |
| N+1 / prefetch | Related manager scoped мемонад — safe. |
| Nested serializer create | Ҳар child object company auto-stamp; validation, ки child company = parent company. |

Status transitions ва validation-и доменӣ → [../05-data/status-transitions.md](../05-data/status-transitions.md).

---

## 13. Failure scenarios (leakage vectors) — CRITICAL

| # | Vector | Оқибат | Мудофиа |
|---|---|---|---|
| F1 | Developer `Model.objects` дар ҷое, ки context нест (task) → баг | Fail-open агар manager empty бармегардонд | R2 fail-closed exception + L6 |
| F2 | Reach-in `all_tenants.all()` бе company_id | Cross-tenant read/write | Ban дар review, lint rule, L6, L7 RLS |
| F3 | `company_id`-ро аз client input гирифтан | Client tenant-ро иваз мекунад | Танҳо аз JWT (L1); ҳеҷ гоҳ аз body/header |
| F4 | `reset` фаромӯш → context leak байни request | Request-и дигар company-и қаблиро мебинад | finally ҳатмӣ; L6.4 |
| F5 | Raw SQL бе `company_id` | Cross-tenant read | R6, review, тест |
| F6 | Cross-tenant FK (`unit_id`-и tenant-и дигар) | Integrity break + leakage | §9: scoped FK resolve, 404, DB constraint оянда |
| F7 | Cache key бе `company_id` | Cache serve-и tenant-и дигар | Ҳар cache key ҳатман `company_id` дорад (§16) |
| F8 | Global unique (`contract_number` бе company) | Collision/enumeration | `UNIQUE(company_id, …)` (§8) |
| F9 | Log/error message company-и дигарро фош мекунад | Info leak | 404 умумӣ, PII-ро дар log сензура |
| F10 | Channels group бе company_id | Broadcast ба tenant-и дигар | Group name дорои company_id (§7.3) |

Ҳар як аз инҳо дар threat model низ сабт мешавад → [../08-security/threat-model.md](../08-security/threat-model.md).

---

## 14. Security

- **Trust boundary:** `company_id` ҳамеша аз authenticated principal (JWT), ҳеҷ гоҳ аз input-и client (F3).
- **Fail-closed:** набудани context = exception, НЕ дастрасии васеъ (R2).
- **Least exposure:** cross-tenant lookup → 404, на 403 (enumeration-ро пешгирӣ).
- **Separation:** super-admin (unscoped) роҳи ҷудо, ҳама audit.
- **RLS (оянда):** мудофиаи дараҷаи DB (L7).
- Isolation ба authorization такя намекунад — L3 пеш аз RBAC кор мекунад.

Пурра → [../08-security/threat-model.md](../08-security/threat-model.md).

---

## 15. Audit & Monitoring

- Ҳар амали tenant дар **append-only `audit_log`** бо `company`, `actor`, `action`, `request_id`, `source` (ниг. [../DECISIONS.md](../DECISIONS.md)).
- **Runtime detection:** metric/alert барои `NoTenantContext` (нишонаи баг), барои истифодаи `all_tenants` берун аз роҳҳои иҷозатшуда (лоҷи стек), ва барои 404-ҳои зиёди cross-tenant аз як actor (эҳтимоли ҳамла).
- Super-admin cross-tenant access ҳамеша audit `source=platform`.
- Alert-и leakage suspected = **P1 incident**.

---

## 16. Performance

- `company_id` ҳамчун ситуни якуми **ҳар index** (`(company_id, …)`) — selectivity баланд, query-ҳо ба яک tenant маҳдуд.
- Denormализатсияи `company_id` (§8) join-ҳоро кам мекунад (scoped filter join ба parent талаб намекунад).
- **Cache:** ҳар cache key дорои `company_id` (F7). Cache-и глобалӣ танҳо барои платформа-level.
- Trade-off: SHARED schema → «noisy neighbor» (tenant-и калон ба хурд таъсир). Мониторинг per-tenant; партиционинг/RLS оянда. Ниг. §18.
- `SELECT FOR UPDATE` + row_version барои booking/stock (ниг. [../DECISIONS.md](../DECISIONS.md)) — scoped queryset-ро истифода мебарад.

---

## 17. Testing — Leakage test suite (ҳатмӣ дар CI)

**Принсип:** набудани leakage бояд бо тест **исбот** шавад, на фарз. Ин suite дар CI gating аст — fail = block merge.

| ID | Тест | Тасдиқ мекунад |
|---|---|---|
| L6.1 | Company A row-ро бо scope-и B хондан → 0 натиҷа / 404 | Read isolation (R1) |
| L6.2 | Query бе context → `NoTenantContext` | Fail-closed (R2) |
| L6.3 | Save бе context → exception; save бо context → `company_id` дуруст stamp | Write stamp (R3) |
| L6.4 | Ду request паси ҳам дар як worker (A баъд B) → B company-и A-ро намебинад | Reset/contextvar (F4) |
| L6.5 | Cross-tenant FK input (`unit_id`-и A дар booking-и B) → 404/validation error | FK integrity (§9, F6) |
| L6.6 | Тағйири `company_id`-и сатр → reject | Immutability (R4) |
| L6.7 | Celery task бе company_id → fail-closed; бо → scoped | Task context (§7.2) |
| L6.8 | Channels: message-и company A ба consumer-и B нарасад | Realtime isolation (F10) |
| L6.9 | Cache key барои A ва B ҷудо | Cache isolation (F7) |
| L6.10 | **Model registry scan:** ҳар model-и tenant-owned аз `TenantOwnedModel` мерос мегирад ва `company_id` дорад | Coverage — ягон model фаромӯш нашуда |
| L6.11 | Unique constraint-ҳо `company_id` доранд (scan) | §8 |
| L6.12 | (оянда) RLS policy фаъол дар ҳар tenant table | L7 |

**Meta-test (L6.10/L6.11):** тестест, ки тамоми Django model registry-ро санҷида, ҳар table-и tenant-owned-ро тасдиқ мекунад — то developer table-и нав бе scope илова накунад. Ин муҳимтарин тест барои coverage аст.

**Fixtures:** ду company (A, B) бо маълумоти шабеҳ; ҳар тест кӯшиш мекунад аз B ба A бирасад ва тасдиқ мекунад, ки натавонист.

Стратегияи умумии тест → [../11-quality/](../11-quality/).

---

## 18. Risks & Trade-offs (бо rationale/alternative)

**Қарори бунёдӣ: SHARED DB + SHARED SCHEMA** (ниг. [../DECISIONS.md](../DECISIONS.md)).

- **Rationale:** сода барои operate (як DB, як migration set), арзон, барои сегменти MVP (SME construction) кофӣ, cross-tenant analytics-и платформа осон.
- **Trade-off:** isolation ба коди application такя мекунад (як баг = leakage) → бинобар ин defense-in-depth ва RLS-и оянда.
- **Risk:** leakage CRITICAL; noisy neighbor; blast radius-и баг калон (ҳама tenant).
- **Alternative-ҳо:**
  - *Schema-per-tenant:* isolation-и беҳтар, вале migration ×N, connection routing мураккаб, cross-tenant reporting душвор. **Рад** барои MVP.
  - *DB-per-tenant:* isolation-и қавитарин, вале хароҷот ва operations вазнин, scale-и садҳо tenant гарон. **Рад** барои MVP; шояд барои enterprise tier-и оянда.
  - Қарор метавонад бе тағйири domain model ба RLS такмил ёбад, зеро `company_id` аллакай дар ҳама ҷост.

**RLS ҳозир нест:**
- Rationale: мураккабии pooling/transaction, performance, MVP-ро суст мекунад.
- Trade-off: то он вақт танҳо application L3 read-ро кафолат медиҳад.
- Mitigation: L6 test suite + review + lint.
- → ADR-и алоҳида пешниҳод: `../14-decisions/ADR-postgres-rls.md` (Open Question).

**Denormализатсияи `company_id`:**
- Rationale: performance + RLS-readiness.
- Trade-off: имкони номувофиқат байни `company_id`-и сатр ва parent (агар баг). Mitigation: same-tenant FK constraint (§9) + L6.5.

---

## 19. Open questions

- RLS-ро дар кадом марҳила фаъол кунем ва барои кадом ҷадвалҳо аввал? → ADR-и оянда. Ниг. [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- Composite same-tenant FK (`(company_id, id)`) дар DB level — барои ҳама FK ё танҳо high-risk (booking→unit, payment→contract)? *(Assumption: аввал танҳо high-risk.)*
- Super-admin impersonation-и tenant — механизм ва audit? 
- Connection pooling бо `SET LOCAL app.current_company` — бо PgBouncer (transaction mode) чӣ гуна? 
- Оё `company_id`-ро дар URL/path нишон диҳем (`/api/v1/companies/{id}/…`) ё танҳо аз JWT? *(Assumption: танҳо аз JWT барои staff; super-admin path-и алоҳида дорад.)*

Ҳамаро дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) сабт кунед.

---

## 20. Acceptance criteria

- [ ] `TenantOwnedModel` base + `TenantScopedManager` мавҷуд; default manager auto-filter/auto-stamp мекунад.
- [ ] `ContextVar`-based tenant context + middleware, ки дар `finally` reset мекунад.
- [ ] `company_id` дар ҳар table-и tenant-owned: `NOT NULL`, indexed (ситуни якум), immutable.
- [ ] Ҳар unique constraint-и доменӣ `company_id`-ро дар бар мегирад.
- [ ] Query бе context = fail-closed exception (НЕ empty/all).
- [ ] Cross-tenant read/FK = 404, audit шуда.
- [ ] Celery + Channels + management commands context-ро возеҳ танзим мекунанд.
- [ ] Cache key-ҳо `company_id` доранд.
- [ ] Leakage test suite (§17) дар CI gating; meta-test L6.10 ҳар model-ро месанҷад.
- [ ] Super-admin cross-tenant роҳи ҷудо + audit `source=platform`.
- [ ] RLS ҳамчун Open Question/ADR сабт шуда; schema RLS-ready.

---

> Cross-links: [./multi-tenancy.md](./multi-tenancy.md) · [../03-domains/companies.md](../03-domains/companies.md) · [../05-data/invariants.md](../05-data/invariants.md) · [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · [../06-api/errors.md](../06-api/errors.md) · [../06-api/websocket-events.md](../06-api/websocket-events.md) · [../08-security/threat-model.md](../08-security/threat-model.md) · [../DECISIONS.md](../DECISIONS.md) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · [../GLOSSARY.md](../GLOSSARY.md)
