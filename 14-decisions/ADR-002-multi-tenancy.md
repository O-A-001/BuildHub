# ADR-002 — Multi-Tenancy: Shared DB + Shared Schema (`company_id`)

| Майдон | Қимат |
| --- | --- |
| **ID** | ADR-002 |
| **Title** | Multi-tenancy model — Shared database + Shared schema, discriminator `company_id` |
| **Status** | **Accepted** |
| **Date** | 2026-07-25 |
| **Phase** | Phase 1 — BuildHub Core |
| **Deciders** | Principal Architect, Backend Lead, Security Architect |
| **Review date** | 2027-01-31 (ё ҳангоми пайдо шудани tenant-и enterprise бо талаби изолятсияи ҷисмонӣ) |
| **Supersedes** | — |
| **Superseded by** | — |

> Регистр → [`../DECISIONS.md`](../DECISIONS.md). Меъмории амалиётӣ → [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md) · [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md). Аспекти амниятӣ → [`../08-security/tenant-isolation-security.md`](../08-security/tenant-isolation-security.md).

---

## 1. Context (замина)

BuildHub multi-tenant SaaS аст: **`Company` = Tenant = ширкат** (ниг. [`../GLOSSARY.md`](../GLOSSARY.md)). Ҳар ширкат маълумоти худро дорад (проектҳо, unit-ҳо, lead-ҳо, шартномаҳо, пардохтҳо) ва **набояд** ҳеҷ гоҳ маълумоти ширкати дигарро бубинад.

Талаботҳо, ки ба интихоб таъсир мерасонанд:

- **Изолятсияи қатъии tenant** — cross-tenant data leak = хатари **CRITICAL** (ниг. [`../08-security/threat-model.md`](../08-security/threat-model.md)).
- **Шумораи зиёди tenant-и хурд/миёна** (ширкатҳои сохтмонӣ), на даҳҳо enterprise бо талаби изолятсияи ҷисмонӣ — модели «many small tenants».
- **Суръати onboarding**: ширкати нав = як `INSERT` дар `company`, на provisioning-и schema/DB.
- **Cross-tenant операциҳои платформавӣ**: super-admin, billing/subscriptions, аналитикаи платформа — бо як database осонтар.
- Тими хурд ([ADR-001](ADR-001-modular-monolith.md)) — operational overhead-и паст лозим.
- Migration/schema evolution бояд **як маротиба** барои ҳама tenant иҷро шавад, на N маротиба.

Савол: **Shared DB + Shared Schema (discriminator `company_id`)** vs **Schema-per-tenant** vs **Database-per-tenant**?

---

## 2. Decision (қарор)

BuildHub аз модели **Shared database + Shared schema** истифода мебарад, ки бо сутуни дискриминатори **`company_id`** tenant-ҳоро ҷудо мекунад.

**Қоидаҳо (ҳатмӣ):**

1. **`Company` = Tenant.** Реестри марказӣ дар домени [`companies`](../03-domains/companies.md).
2. **Ҳар сатри ба tenant тааллуқдошта `company_id` дорад** — `company_id BIGINT NOT NULL REFERENCES company(id)`. Ин сутун дар **index/composite index**-и ҳар query иштирок мекунад.
3. **Isolation дар се қабат:**
   - **Tenant middleware** — company-и ҷориро аз JWT/membership муайян карда, дар `request`/context-var мегузорад (ниг. [ADR-006/auth](../DECISIONS.md), [`../06-api/authentication.md`](../06-api/authentication.md)).
   - **`TenantScopedManager`** — base manager-и модел, ки ба таври **худкор** ҳар query-ро бо `company_id = current_company` филтр мекунад (default manager). Модели tenant-scoped `objects = TenantScopedManager()` истифода мебарад.
   - **Write guard** — ҳангоми `save()`/`create` `company_id` худкор аз context гузошта/тафтиш карда мешавад; несозгорӣ = хато.
4. **Cross-tenant query = CRITICAL, манъи қатъӣ.** Дастрасии бе-scope (`Model.objects.all()` бидуни tenant) танҳо дар **explicit platform-context** (super-admin/system job) бо тафтиши махсус иҷозат дода мешавад — ниг. [`../08-security/tenant-isolation-security.md`](../08-security/tenant-isolation-security.md).
5. **Unique constraint-ҳо tenant-scoped мешаванд** — масалан рамзи Unit беназир **дар доираи company**, на глобалӣ: `UNIQUE(company_id, code)`.
6. **`company_id` immutable** аст — сатр аз як tenant ба tenant-и дигар кӯчонида намешавад.

Схемаи амалиётӣ, middleware, RLS-и эҳтимолӣ → [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md), [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md).

```text
Model (tenant-scoped):
  id            BIGINT PK
  company_id    BIGINT NOT NULL FK -> company(id)   -- discriminator
  ...domain fields...
  Index: (company_id, <hot filter cols>)
  Unique: (company_id, <natural key>)
Default manager: TenantScopedManager  -> auto WHERE company_id = current
```

---

## 3. Alternatives considered (алтернативаҳо бо rationale)

### 3.1 Schema-per-tenant (як DB, N PostgreSQL schema) — рад шуд

Ҳар tenant schema-и алоҳидаи PostgreSQL (`tenant_123.unit`, …) дар як database.

- **Афзалиятҳо:** изолятсияи мантиқии беҳтар; `pg_dump` барои як tenant осонтар; хатари leak камтар.
- **Rationale барои рад:**
  - **Migration ба N schema** — ҳар тағйири schema бояд дар садҳо/ҳазорҳо schema иҷро шавад → сусту хатарнок.
  - **Onboarding = provisioning-и schema** (нею як `INSERT`).
  - **Cross-tenant query** (platform analytics, billing) душвор — `UNION ALL` аз ҳама schema.
  - Django ORM бо schema-switching-и динамикӣ хуб намеояд (search_path hacks, connection pooling мушкил).
- **Кай бознигарӣ:** агар tenant-ҳои enterprise изолятсияи мантиқии қавитар талаб кунанд, вале db-per-tenant аз ҳад зиёд бошад.

### 3.2 Database-per-tenant — рад шуд

Ҳар tenant database-и алоҳидаи PostgreSQL.

- **Афзалиятҳо:** изолятсияи ҷисмонии максималӣ; backup/restore/масштаб ва ҳатто residency-и алоҳида барои ҳар tenant; blast radius маҳдуд.
- **Rationale барои рад:**
  - **Operational overhead-и азим** барои тими хурд — N database-ро migrate/backup/monitor кардан.
  - **Connection pool exhaustion** ҳангоми зиёд шудани tenant.
  - **Гарон** — модели «many small tenants» захираро исроф мекунад.
  - Cross-tenant платформа-query тақрибан ғайриимкон.
- **Кай бознигарӣ:** барои tenant-и enterprise-и мушаххас бо талаби қонунии data-residency/изолятсия — модели **hybrid** (аксарият shared, enterprise = dedicated DB) баррасӣ мешавад. Ниг. [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

### 3.3 Shared DB + Shared Schema + `company_id` (ИНТИХОБШУДА)

- **Rationale барои қабул:** беҳтарин тавозун барои «many small tenants» + тими хурд —
  - **як migration** барои ҳама;
  - **onboarding = `INSERT`** (фаврӣ);
  - **платформа-query осон** (billing, analytics, super-admin);
  - operational overhead-и паст, мувофиқ ба [ADR-001](ADR-001-modular-monolith.md) ва [ADR-003](ADR-003-postgresql.md).
- **Нарх (accepted):** масъулияти изолятсия ба **application layer** мегузарад → бояд бо middleware + manager + review + тест сахт таъмин карда шавад.

---

## 4. Consequences (оқибатҳо)

**Мусбат:**
- Onboarding-и фаврӣ, migration-и ягона, харочоти infra паст.
- Cross-tenant платформа-хусусиятҳо (super-admin, subscriptions/billing) табиатан осон.
- Мувофиқ ба Django ORM бидуни hack.

**Манфӣ / нарх:**
- **Изолятсия = мантиқӣ, на ҷисмонӣ** — як bug дар query = хатари leak. Аз ин рӯ `TenantScopedManager` + тест ҳатмист.
- **«Noisy neighbor»** — tenant-и калон метавонад ба performance-и дигарон таъсир расонад (mitigation: index, query budget, эҳтимоли партиционинг дар оянда).
- **Backup/restore-и як tenant** мушкилтар (бояд logical export бо филтри `company_id`).
- Ҳар developer бояд tenant-scope-ро донад — риски инсонӣ.

**Ҳатмиятҳо:**
- Ҳар модели домен-и tenant-scoped `company_id` + `TenantScopedManager` дорад — ниг. [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md).
- Ҳар unique constraint tenant-scoped — ниг. [`../05-data/invariants.md`](../05-data/invariants.md).
- Index-ҳо бо `company_id` пешоянд — ниг. [`../05-data/indexing-strategy.md`](../05-data/indexing-strategy.md).

---

## 5. Risks & Mitigations (хатарҳо ва пешгирӣ)

| # | Risk | Эҳтимол/Таъсир | Mitigation |
| --- | --- | --- | --- |
| R1 | **Cross-tenant data leak** (query бидуни filter) | Миёна / **CRITICAL** | Default manager = `TenantScopedManager` (secure-by-default); `Model.objects.all()`-и unscoped манъ; automated tenant-isolation тестҳо; code review; эҳтимоли **PostgreSQL RLS** ҳамчун қабати дуюм (belt-and-suspenders) — ниг. [`../08-security/tenant-isolation-security.md`](../08-security/tenant-isolation-security.md) |
| R2 | **Missing `company_id` on write** (сатри бе tenant) | Паст / Баланд | `company_id NOT NULL`; write guard дар base model `save()`; тест |
| R3 | **Global unique дар ҷои tenant-scoped** (масалан рамзи Unit) | Миёна / Миёна | Convention: ҳама unique = `(company_id, …)`; тафтиш дар migration review; invariants doc |
| R4 | **Noisy neighbor** (tenant-и калон дигаронро суст мекунад) | Миёна / Миёна | Index-и қавӣ, pagination ҳатмӣ, rate-limit per company, мониторинг; партиционинг ҳамчун опсияи оянда |
| R5 | **Backup/restore-и алоҳидаи tenant** мушкил | Паст / Миёна | Logical export бо `company_id`; retention policy → [`../05-data/retention-policy.md`](../05-data/retention-policy.md) |
| R6 | Super-admin/system job тасодуфан bypass мекунад | Паст / Баланд | Explicit `platform_context()` бо audit ҳатмӣ; ҳама bypass дар [`audit_log`](../08-security/audit-policy.md) |

---

## 6. Review date & triggers

**Санаи бознигарӣ: 2027-01-31.** Зудтар бознигарӣ кунед, агар:

- Tenant-и enterprise **изолятсияи ҷисмонӣ / data-residency**-и қонунӣ талаб кунад → баррасии модели **hybrid** (dedicated DB барои чунин tenant, shared барои боқимонда).
- Noisy-neighbor ба SLO зарар расонад → партиционинг ё tenant sharding.
- Ҳаҷми маълумот аз ҳадде гузарад, ки як database идора карда наметавонад.

Натиҷаи эҳтимолӣ: **ADR-и нав** барои hybrid/sharding; ADR-002 нигоҳ дошта, статусаш нав карда мешавад.

---

## 7. Related

- Регистр → [`../DECISIONS.md`](../DECISIONS.md)
- Architecture style → [ADR-001](ADR-001-modular-monolith.md)
- Persistence → [ADR-003](ADR-003-postgresql.md)
- Meъмории multi-tenancy → [`../04-architecture/multi-tenancy.md`](../04-architecture/multi-tenancy.md) · [`../04-architecture/data-isolation.md`](../04-architecture/data-isolation.md)
- Амният → [`../08-security/tenant-isolation-security.md`](../08-security/tenant-isolation-security.md) · [`../08-security/threat-model.md`](../08-security/threat-model.md)
- Entity catalog → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) · Invariants → [`../05-data/invariants.md`](../05-data/invariants.md)
- Домени Company → [`../03-domains/companies.md`](../03-domains/companies.md)
- Терминология (Company/Tenant) → [`../GLOSSARY.md`](../GLOSSARY.md)
- Open questions → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
