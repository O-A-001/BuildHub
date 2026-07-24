# BuildHub — Business Rules (қоидаҳои бизнес)

> **SOURCE OF TRUTH** барои қоидаҳои бизнеси BuildHub. Ҳар қоида рақами устувори `BR-XXX` дорад.
> Ҳар ҷои дигар (endpoint, serializer, journey, test, ADR) ба ин рақамҳо **link** мекунад ва матнро **такрор намекунад**.
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md). Гузаришҳои ҳолат → [../05-data/status-transitions.md](../05-data/status-transitions.md). Invariant-ҳои DB → [../05-data/invariants.md](../05-data/invariants.md).

---

## 1. Purpose (мақсад)
Як рӯйхати **рақамдор, санҷидашаванда ва иҷрошаванда**-и қоидаҳои бизнес, то:
- developer донад қоидаро **дар кадом қабат** (DB / manager / service / serializer / permission) татбиқ кунад;
- QA барои ҳар BR тест нависад;
- ҳангоми баҳс, ин ҳуҷҷат ҳакам бошад.

## 2. Scope (доира)
Қоидаҳои домейнҳои MVP: Multi-tenancy, Property/Unit/Stock, Pricing, Booking, Discount, Contract, Payment, CRM, Audit/Immutability, Files/Auth. Қоидаҳои Operations-и пурра (procurement/tasks) = Phase 2, вале қоидаҳои умумии Money/Stock/Immutability аллакай ин ҷо ҳастанд.

## 3. Формат ва конвенсия

Ҳар BR ин майдонҳоро дорад:

| Майдон | Маъно |
|---|---|
| **Rule (қоида)** | изҳори нормативӣ — «**бояд** / **набояд**» |
| **Why (чаро)** | rationale-и бизнесӣ/техникӣ |
| **Enforced at (ҷойи иҷро)** | қабат(ҳо)-и татбиқ (поён нигар) |
| **Violation → error** | рафтор ҳангоми вайронӣ ([../06-api/errors.md](../06-api/errors.md)) |
| **Severity** | `CRITICAL` / `HIGH` / `MEDIUM` |
| **Refs** | entity, endpoint, event, journey, ADR |

**Қабатҳои иҷро (enforcement layers) — аз поён ба боло:**
1. `DB` — constraint (UNIQUE, CHECK, FK, partial index) — **қавитарин, охирин хатти дифоъ**.
2. `Manager` — Django tenant-scoped base manager (queryset default filter).
3. `Service` — domain service layer (ягона ҷойи cross-domain + transaction + lock).
4. `Serializer` — DRF validation (`validate_*`) — паёми хатои дӯстона.
5. `Permission` — RBAC `domain.action` + scope.
6. `Signal/Event` — audit ва side-effect.

> **Принсип:** қоидаҳои муҳим бояд **ҳадди аққал дар DB ё Service** бошанд, на танҳо дар Serializer/Frontend. Serializer/Frontend танҳо UX-и хуб медиҳанд, кафолат намедиҳанд.

**Severity legend:** `CRITICAL` = вайронӣ бехатарӣ/молия/isolation-ро вайрон мекунад; `HIGH` = яклухтии додаҳо; `MEDIUM` = сифат/UX.

---

## 4. Феҳристи зуд (index)

| BR | Ном | Severity |
|---|---|---|
| BR-001 | Cross-tenant дастрасӣ манъ | CRITICAL |
| BR-002 | Ҳар сатри tenant `company_id` дорад | CRITICAL |
| BR-003 | Query бо tenant-scope пешфарз | CRITICAL |
| BR-010 | Unit ба иерархияи пурра тааллуқ дорад | HIGH |
| BR-011 | Гузариши ҳолати Unit танҳо аз рӯи state machine | HIGH |
| BR-012 | Stock манфӣ намешавад (no negative stock) | CRITICAL |
| BR-013 | Stock movement ledger-like/immutable | HIGH |
| BR-020 | Тағйири нарх → permission + audit | CRITICAL |
| BR-021 | Price history append-only | HIGH |
| BR-022 | Money = Decimal, currency-aware, НЕ float | CRITICAL |
| BR-030 | Як Unit — фақат як active booking | CRITICAL |
| BR-031 | Booking танҳо ба unit-и available | HIGH |
| BR-032 | Booking мӯҳлат дорад → auto-release | HIGH |
| BR-033 | Unit sold → booking нав манъ | CRITICAL |
| BR-034 | Booking/stock: optimistic + row lock | CRITICAL |
| BR-040 | Discount > threshold → approval | HIGH |
| BR-041 | Approval-и discount audit-шаванда | HIGH |
| BR-042 | Discount аз maximum зиёд намешавад | HIGH |
| BR-050 | Contract бе booking/hold сохта намешавад | HIGH |
| BR-051 | Signed contract immutable | CRITICAL |
| BR-052 | Sale аз contract; unit→sold | HIGH |
| BR-053 | Як active contract барои як unit | HIGH |
| BR-060 | Payment reversal-only (сторно) | CRITICAL |
| BR-061 | Payment/Receipt immutable, ledger-like | CRITICAL |
| BR-062 | Payment idempotent | HIGH |
| BR-063 | Σ installments = contract total | HIGH |
| BR-064 | Пардохт танҳо ба contract-и фаъол | HIGH |
| BR-065 | Receipt рақами ягона ва пайваста | MEDIUM |
| BR-070 | Lead ≠ Client ≠ Customer | HIGH |
| BR-071 | Portal-access танҳо баъди signed contract | CRITICAL |
| BR-072 | Табдили Lead → Client history нигоҳ медорад | MEDIUM |
| BR-080 | Амалҳои ҳассос append-only audit | CRITICAL |
| BR-081 | Авторизатсия ПЕШ аз signing URL | CRITICAL |
| BR-090 | Ислоҳ = reversal, НЕ silent edit | CRITICAL |

---

## 5. Multi-tenancy

### BR-001 — Cross-tenant дастрасӣ манъ аст
- **Rule:** Ҳеҷ корбари ширкат (Company/Tenant) **набояд** ба сатрҳои ширкати дигар дастрасӣ (хондан/навиштан) дошта бошад. Ҳар query бояд бо `company_id`-и tenant-и ҷорӣ маҳдуд бошад. Истисно: `super-admin` (BuildHub staff) бо роҳи алоҳида ва audit.
- **Why:** Модели SHARED DATABASE + SHARED SCHEMA — isolation танҳо мантиқӣ аст; вайронӣ = фош шудани додаҳои ширкатҳои рақиб = хатари вуҷудӣ.
- **Enforced at:** `Manager` (tenant-scoped base manager default filter) + `Middleware` (company-и ҷорӣ аз JWT/membership) + `Service` (ҳама FK-ҳо ба ҳамон company тафтиш) + тавсия: Postgres RLS ҳамчун хатти дуюм (Assumption A-BR-1 → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).
- **Violation → error:** `404 not_found` (беҳтар аз `403`, то мавҷудияти сатр фош нашавад) → [../06-api/errors.md](../06-api/errors.md).
- **Severity:** CRITICAL.
- **Refs:** [../08-security/threat-model.md](../08-security/threat-model.md), [../04-architecture/](../04-architecture/), journey [user-journeys.md](./user-journeys.md) F-2/J-04 F-1, ADR multi-tenancy → [../14-decisions/](../14-decisions/).

### BR-002 — Ҳар сатри ба ширкат тааллуқдошта `company_id` дорад
- **Rule:** Ҳар модели tenant-scoped **бояд** майдони ҳатмии `company_id` (FK→Company, `NOT NULL`, `on_delete=PROTECT`) дошта бошад. Моделҳои глобалӣ (масалан Currency, платформа-config) истисно ва бо рӯйхати сафед муайян мешаванд.
- **Why:** бе `company_id` scoping-и BR-001 имконнопазир аст.
- **Enforced at:** `DB` (`NOT NULL` + FK) + `Model` (abstract `TenantModel` base) + code-review checklist.
- **Violation → error:** migration/ساخت рад; runtime `IntegrityError`.
- **Severity:** CRITICAL.
- **Refs:** [../05-data/entity-catalog.md](../05-data/entity-catalog.md), [../05-data/invariants.md](../05-data/invariants.md).

### BR-003 — Query бо tenant-scope пешфарз аст
- **Rule:** Manager-и пешфарз (`objects`) **бояд** query-ро худкор бо company-и ҷорӣ филтр кунад. Дастрасии бефилтр (`all_tenants`) танҳо дар код-и махсуси super-admin/system бо тасмими возеҳ.
- **Why:** «secure by default» — фаромӯшии филтр набояд ба leak оварад.
- **Enforced at:** `Manager` + thread-local/`contextvars` company + lint-и махсус (истифодаи `all_tenants` аломатгузорӣ).
- **Violation → error:** дар review; runtime тест-и cross-tenant.
- **Severity:** CRITICAL.
- **Refs:** BR-001, [../04-architecture/](../04-architecture/).

---

## 6. Property / Unit / Stock

### BR-010 — Unit ба иерархияи пурра тааллуқ дорад
- **Rule:** Ҳар `Unit` **бояд** ба занҷири мукаммали `Project → Building → Block → Entrance → Floor` пайваст бошад (тартиб ҳатмӣ). Ҳама сатҳҳо ба **ҳамон `company_id`** тааллуқ доранд.
- **Why:** ягонагии иерархия (тартиби қатъӣ дар GLOSSARY) барои chessboard, ҳисобот ва навигатсия.
- **Enforced at:** `DB` (FK-занҷир, `NOT NULL` то сатҳи лозим) + `Serializer` (company-и ҳамаи parent-ҳо якхела) + `Service`.
- **Violation → error:** `422 invalid_hierarchy` ё `IntegrityError`.
- **Severity:** HIGH.
- **Refs:** [../GLOSSARY.md](../GLOSSARY.md) (Property hierarchy), [../05-data/entity-catalog.md](../05-data/entity-catalog.md).
- **Assumption A-BR-2:** баъзе сатҳҳо (Block/Entrance) метавонанд барои объектҳои хурд ихтиёрӣ бошанд — қоидаи «пур будан» дар [../05-data/invariants.md](../05-data/invariants.md) финалӣ мешавад.

### BR-011 — Гузариши ҳолати Unit танҳо аз рӯи state machine
- **Rule:** `unit.status` **бояд** танҳо аз рӯи гузаришҳои иҷозатдодашуда тағйир ёбад:

  | Аз \ Ба | available | booked | contracted | sold | blocked |
  |---|---|---|---|---|---|
  | **available** | — | ✅ (BR-030) | — | — | ✅ |
  | **booked** | ✅ (expiry/cancel BR-032) | — | ✅ (contract signed) | — | — |
  | **contracted** | ✅ (contract cancel) | — | — | ✅ (BR-052) | — |
  | **sold** | ❌ | ❌ (BR-033) | ✅ (танҳо reversal-и амиқ, approval) | — | ❌ |
  | **blocked** | ✅ | ❌ | ❌ | ❌ | — |

  Гузариши берун аз ин ҷадвал **набояд** иҷро шавад.
- **Why:** пешгирии ҳолатҳои ғайримумкин (масалан фурӯши booked бе contract).
- **Enforced at:** `Service` (single transition method) + `DB` (агар имкон — trigger/CHECK) + тест.
- **Violation → error:** `409 invalid_status_transition`.
- **Severity:** HIGH.
- **Refs:** [../05-data/status-transitions.md](../05-data/status-transitions.md) (манбаи расмии enum ва гузаришҳо), BR-030/033/052.

### BR-012 — Stock манфӣ намешавад (no negative stock)
- **Rule:** Миқдори мавҷудии ҳар материал/захира дар ҳар анбор **ҳаргиз набояд** аз сифр камтар шавад. Ҳар амали камкунӣ (масраф/фурӯш/интиқол) **бояд** санҷиши `available_qty ≥ requested_qty`-ро дар доираи як транзаксия бо lock гузаронад.
- **Why:** stock-и манфӣ = додаи носаҳеҳ, гумшавии молӣ, ҳисоботи хато.
- **Enforced at:** `DB` (`CHECK (qty_on_hand >= 0)` дар холати denormalized balance, ё baланси аз ledger ҳисобшуда) + `Service` (`SELECT FOR UPDATE` рӯи балокировкаи мавод + BR-034) + `Serializer`.
- **Violation → error:** `422 insufficient_stock` (бо `available` ва `requested` дар detail).
- **Severity:** CRITICAL.
- **Refs:** journey [user-journeys.md](./user-journeys.md) J-02/4, J-05/5, [../05-data/invariants.md](../05-data/invariants.md).
- **Note:** «stock» дар MVP-и ядроӣ маҳдуд аст; қоида ҳозир муайян шуд, то домейни Operations ба он такя кунад.

### BR-013 — Stock movement ledger-like ва immutable
- **Rule:** Ҳар тағйири захира **бояд** ҳамчун сатри нави `StockMovement` (`in`/`out`/`transfer`/`reversal`) сабт шавад. Сатрҳои мавҷуда **набояд** таҳрир ё нест карда шаванд; balance = ҷамъи ledger. Ислоҳ = movement-и reversal-и пайваст (BR-090).
- **Why:** пайгирии пурра, аудити молӣ, барқарорсозии таърих.
- **Enforced at:** `DB` (no UPDATE/DELETE — тавассути permission/trigger; сутунҳо immutable) + `Service` (танҳо insert) + `Audit`.
- **Violation → error:** `405`/`409` дар кӯшиши edit/delete.
- **Severity:** HIGH.
- **Refs:** BR-090, BR-061 (ҳамон принсип барои Payment).

---

## 7. Pricing

### BR-020 — Тағйири нархи Unit → permission + audit
- **Rule:** Тағйири нархи `Unit` (ё price list) **бояд** иҷозати возеҳ (`pricing.price.change` ё баландтар) талаб кунад ва **ҳатман** дар `audit_log` бо `old`, `new`, `actor`, `reason` сабт шавад.
- **Why:** нарх молиявӣ ва ҳассос аст; тағйири беназорат = сӯистифода/хато.
- **Enforced at:** `Permission` (RBAC) + `Service` (сабти price history + audit дар як транзаксия) + `Audit`.
- **Violation → error:** `403 permission_denied` ё рад-и сабт бе `reason` (`422 reason_required`).
- **Severity:** CRITICAL.
- **Refs:** BR-021, BR-080, [permissions-matrix.md](./permissions-matrix.md), [../08-security/threat-model.md](../08-security/threat-model.md).

### BR-021 — Price history append-only
- **Rule:** Ҳар нарх бо давраи эътибор (`effective_from`) ҳамчун сатри нав нигоҳ дошта мешавад; нархи кӯҳна **набояд** аз таърих пок шавад. Нархи booking/contract аз лаҳзаи қулф (snapshot) гирифта мешавад, на «нархи ҷорӣ».
- **Why:** contract бояд нархи лаҳзаи созишро нигоҳ дорад, ҳатто агар нархнома баъдтар тағйир ёбад.
- **Enforced at:** `Service` (snapshot ба Booking/Contract) + `DB` (`PriceHistory` append-only).
- **Violation → error:** —
- **Severity:** HIGH.
- **Refs:** BR-020, BR-051.

### BR-022 — Money = Decimal, currency-aware, НЕ float
- **Rule:** Ҳама маблағҳо **бояд** `Decimal` бо миқёси муайян (Assumption: 2 рақами касрӣ, → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)) ва бо `currency` (default **TJS** сомонӣ, **USD** дастгирӣ) бошанд. Истифодаи `float` барои пул **манъ** аст. Омезиши валютаҳо дар як амал бе курси возеҳ **манъ**.
- **Why:** float = хатои гирдкунӣ = номутобиқати молиявӣ.
- **Enforced at:** `DB` (`NUMERIC(18,2)` + `currency`) + `Model` (`DecimalField`, никоҳи `MoneyField` custom) + `Serializer` + lint (манъи `FloatField` барои пул).
- **Violation → error:** `422 currency_mismatch` / `422 invalid_amount`.
- **Severity:** CRITICAL.
- **Refs:** journey J-03, BR-063, [../DECISIONS.md](../DECISIONS.md).

---

## 8. Booking

### BR-030 — Як Unit метавонад фақат ЯК active booking дошта бошад
- **Rule:** Дар ҳар лаҳза барои як `Unit` **бояд** ҳадди аксар **як** booking бо `status=active` вуҷуд дошта бошад.
- **Why:** ду бронь рӯи як объект = ваъдаи дукарата ба ду харидор = низоъ.
- **Enforced at:** `DB` (**partial unique index**: `UNIQUE(unit_id) WHERE status='active'`) + `Service` (`SELECT FOR UPDATE` рӯи Unit пеш аз сохт, BR-034).
- **Violation → error:** `409 unit_not_available` / `409 already_booked`.
- **Severity:** CRITICAL.
- **Refs:** journey J-01/6, AF-2, BR-031, BR-034, [../05-data/invariants.md](../05-data/invariants.md).

### BR-031 — Booking танҳо ба Unit-и available
- **Rule:** Booking сохтан **бояд** танҳо вақте иҷозат бошад, ки `unit.status = available`. Booking ба `booked`/`contracted`/`sold`/`blocked` **манъ**.
- **Why:** мувофиқат бо state machine (BR-011).
- **Enforced at:** `Service` (санҷиш дар ҳамон lock) + `Serializer`.
- **Violation → error:** `409 unit_not_available`.
- **Severity:** HIGH.
- **Refs:** BR-011, BR-030.

### BR-032 — Booking мӯҳлат дорад ва худкор озод мешавад
- **Rule:** Ҳар booking **бояд** `expires_at` дошта бошад. Пас аз гузаштани мӯҳлат бе табдил ба contract, booking **бояд** `active→expired` шавад ва `unit.status: booked→available` баргардад.
- **Why:** бронҳои фаромӯшшуда объектҳоро «қулф» нигоҳ медоранд ва фурӯшро баста мемонанд.
- **Enforced at:** `Service` + `Celery Beat` (job-и даврӣ) + `DB` (`expires_at NOT NULL`). Assumption A-BR-3: муддати пешфарз (масалан 3 рӯз) config-и ширкат аст → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- **Violation → error:** — (амали система, event `booking.expired`).
- **Severity:** HIGH.
- **Refs:** journey J-01 AF-1, [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md), [notification-matrix.md](./notification-matrix.md).

### BR-033 — Unit-и sold booking нав қабул намекунад
- **Rule:** Агар `unit.status = sold`, сохтани booking (ё contract-и нав) рӯи он **бояд** манъ бошад.
- **Why:** объекти фурӯхташуда дигар дастрас нест; вагарна фурӯши такрорӣ.
- **Enforced at:** `Service` + `DB` (partial index-и BR-030 + санҷиши status) + `Serializer`.
- **Violation → error:** `409 unit_not_available`.
- **Severity:** CRITICAL.
- **Refs:** journey J-01/16, BR-011, BR-052.

### BR-034 — Booking ва stock: optimistic locking + DB row lock
- **Rule:** Амалҳои рақобатнок рӯи Unit (booking) ва Stock (масраф) **бояд** ҳам `row_version` (optimistic locking) ва ҳам `SELECT FOR UPDATE` (pessimistic row lock) дар як транзаксия истифода баранд.
- **Why:** пешгирии race condition (double-book, stock-и манфӣ) дар муҳити ҳамзамон.
- **Enforced at:** `Service` (`transaction.atomic` + `select_for_update()` + санҷиши `row_version`) + `DB` (`row_version` сутун).
- **Violation → error:** `409 stale_object` (version номувофиқ) / `409 unit_not_available`.
- **Severity:** CRITICAL.
- **Refs:** journey J-01 F-3, BR-012, BR-030, [../DECISIONS.md](../DECISIONS.md) (optimistic locking).

---

## 9. Discount / Approval

### BR-040 — Discount аз threshold боло → approval лозим
- **Rule:** Агар фоиз/маблағи discount аз **ҳадди муайян** (`discount_threshold`, config-и ширкат/рол) зиёд бошад, он **бояд** пеш аз татбиқ ба contract тавассути `DiscountApproval` аз ҷониби рол-и болотар (`sales_head`/`company_admin`) тасдиқ шавад. То тасдиқ, contract бо ин нарх **сохта намешавад**.
- **Why:** назорати маржа; пешгирии chegirai худсарона.
- **Enforced at:** `Service` (муқоиса бо threshold, эҷоди approval, қулфи contract) + `Permission` (`sales.discount.approve`) + `Serializer`.
- **Violation → error:** `403 approval_required` / гузариши contract рад.
- **Severity:** HIGH.
- **Refs:** journey J-01/8–9, BR-041, BR-042, [permissions-matrix.md](./permissions-matrix.md).
- **Assumption A-BR-4:** threshold бисёрзинагӣ (масалан 5% → sales_head, 15% → admin) — сохтори дақиқ дар [permissions-matrix.md](./permissions-matrix.md) финалӣ.

### BR-041 — Approval/rejection-и discount audit-шаванда
- **Rule:** Ҳар тасдиқ ё рад-и discount **бояд** дар `audit_log` бо `actor`, `decision`, `reason`, `discount_value` сабт шавад.
- **Why:** ҷавобгарӣ ва таҳлили баъдӣ.
- **Enforced at:** `Service` + `Audit` (BR-080).
- **Violation → error:** рад бе `reason` → `422 reason_required`.
- **Severity:** HIGH.
- **Refs:** BR-040, BR-080.

### BR-042 — Discount аз maximum зиёд намешавад
- **Rule:** Discount **ҳаргиз набояд** аз ҳадди мутлақи иҷозатдодашуда (масалан 100% ё max-и муайяншуда) зиёд шавад ва нархи ниҳоӣ **набояд** манфӣ шавад.
- **Why:** пешгирии хато/сӯистифода (нархи манфӣ).
- **Enforced at:** `DB` (`CHECK (final_price >= 0)`) + `Serializer` + `Service`.
- **Violation → error:** `422 invalid_discount`.
- **Severity:** HIGH.
- **Refs:** BR-022, BR-040.

---

## 10. Contract

### BR-050 — Contract бе booking/hold-и эътибордор сохта намешавад
- **Rule:** Эҷоди `Contract` рӯи Unit **бояд** мавҷудияти booking-и active-и ҳамон Client (ё hold-и возеҳ) талаб кунад; нарх/discount аз он snapshot гирифта мешавад.
- **Why:** contract бояд ба раванди фурӯш ва нархи мувофиқашуда такя кунад, на аз ҳеҷ.
- **Enforced at:** `Service` + `Serializer`.
- **Violation → error:** `409 no_active_booking`.
- **Severity:** HIGH.
- **Refs:** journey J-01/10, BR-021, BR-030.

### BR-051 — Signed contract immutable
- **Rule:** Пас аз он ки `contract.status = signed`, майдонҳои моҳиятӣ (нарх, тарафҳо, unit, шартҳо, ҷадвали пардохт) **набояд** тағйир ёбанд. Ҳар тағйир танҳо тавассути **amendment** (санади иловагии пайваст) ё **cancellation/termination** бо approval ва audit.
- **Why:** созишномаи имзошуда санади ҳуқуқист; таҳрири хомӯш = қаллобӣ.
- **Enforced at:** `Service` (гузариши status пеш аз навсозӣ санҷида; баъди signed — рад) + `Serializer` (read-only fields) + `DB` (тавсия: trigger ё immutable snapshot) + `Audit`.
- **Violation → error:** `409 contract_locked` / `403`.
- **Severity:** CRITICAL.
- **Refs:** journey J-01/13, BR-090, [../05-data/status-transitions.md](../05-data/status-transitions.md), [../05-data/invariants.md](../05-data/invariants.md).

### BR-052 — Sale аз contract тавлид мешавад; unit → sold
- **Rule:** `Sale` (ҳолати «фурӯхта») **бояд** танҳо аз contract-и `signed`/`active` ва пас аз иҷрои шартҳои муайяншуда сохта шавад; ҳамзамон `unit.status → sold`.
- **Why:** «фурӯхта» ҳолати расмии интиҳоист; бояд манбаи ҳуҷҷатӣ дошта бошад.
- **Enforced at:** `Service` (транзаксия: sale + unit status + event) + BR-011.
- **Violation → error:** `409 invalid_status_transition`.
- **Severity:** HIGH.
- **Refs:** journey J-01/16, BR-033.
- **Open question:** шарти дақиқи `sold` — пурра пардохт ё акти супоридани калид (передача ключей)? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

### BR-053 — Як active contract барои як Unit
- **Rule:** Дар як лаҳза барои як `Unit` **бояд** ҳадди аксар як contract-и фаъол (`signed`/`active`) вуҷуд дошта бошад. Contract-и қаблӣ бояд `cancelled`/`terminated` бошад, то нав сохта шавад.
- **Why:** пешгирии ду созишномаи ҳамзамон рӯи як объект.
- **Enforced at:** `DB` (partial unique index `WHERE status IN ('signed','active')`) + `Service`.
- **Violation → error:** `409 unit_has_active_contract`.
- **Severity:** HIGH.
- **Refs:** BR-030 (шабеҳ барои booking), BR-051.

---

## 11. Payment / Receipt

### BR-060 — Payment reversal-only (сторно), НЕ edit/delete
- **Rule:** Пас аз сабти пардохт (`confirmed`), он **набояд** таҳрир ё нест карда шавад. Ислоҳ **бояд** тавассути сабти нави reversal (`type=reversal`, `amount = −X`, `reverses=<id>`, `reason`) анҷом ёбад.
- **Why:** сабтҳои молиявӣ бояд ledger-like ва тағйирнопазир бошанд (аудит, эътимод).
- **Enforced at:** `Service` (танҳо insert-и reversal) + `DB` (майдонҳо immutable; delete endpoint нест) + `Permission` (reverse метавонад иҷозати баландтар) + `Audit`.
- **Violation → error:** `405 method_not_allowed` (PUT/PATCH/DELETE рӯи payment) / `409`.
- **Severity:** CRITICAL.
- **Refs:** journey J-03 (Reversal), BR-061, BR-090, [../DECISIONS.md](../DECISIONS.md) (money/ledger).

### BR-061 — Payment ва Receipt immutable, ledger-like
- **Rule:** `Payment` ва `Receipt` сабтҳои **immutable**-анд; тавозун ҳамеша аз ҷамъи сабтҳо (аз ҷумла reversal) ҳисоб мешавад, на бо навсозии як майдони «balance».
- **Why:** пайгирии пурраи молиявӣ; барқарорсозии таърих; муқобили дасткорӣ.
- **Enforced at:** `DB` (сутунҳо immutable, insert-only) + `Service` + `Audit`.
- **Violation → error:** `405`/`409` дар edit.
- **Severity:** CRITICAL.
- **Refs:** BR-013 (ҳамон принсип барои stock), BR-060.

### BR-062 — Payment idempotent (пешгирии дубора)
- **Rule:** Эҷоди пардохт (ва дигар амалҳои ноамни такроршаванда) **бояд** `Idempotency-Key`-ро дастгирӣ кунад: дархости такрорӣ бо ҳамон key **бояд** ҳамон натиҷаро баргардонад, на пардохти дубора эҷод кунад.
- **Why:** double-submit/retry-и шабака набояд ба пардохти дукарата оварад.
- **Enforced at:** `Service` (захираи Idempotency-Key + натиҷа, TTL) + `DB` (unique key) + `Serializer`.
- **Violation → error:** такрор → ҳамон `200/201`-и қаблӣ (не хато).
- **Severity:** HIGH.
- **Refs:** journey J-03 F-1, [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md), [../DECISIONS.md](../DECISIONS.md) (Idempotency-Key).

### BR-063 — Σ installments = contract total
- **Rule:** Ҷамъи маблағи ҳамаи қисматҳои ҷадвали пардохт (payment schedule) **бояд** дақиқан ба маблағи умумии contract (бо валютаи ягона) баробар бошад.
- **Why:** ҷадвали нодуруст = тавозуни нодуруст = баҳси харидор.
- **Enforced at:** `Serializer`/`Service` (validation ҳангоми сохт/тағйир) + тест. Assumption: гирдкунии касрӣ ба installment-и охирин илова мешавад.
- **Violation → error:** `422 schedule_sum_mismatch` (бо `expected`/`got`).
- **Severity:** HIGH.
- **Refs:** journey J-01/11, BR-022.

### BR-064 — Пардохт танҳо ба contract-и фаъол
- **Rule:** Пардохт **бояд** танҳо ба contract-и `signed`/`active` қабул шавад. Ба contract-и `draft`/`cancelled`/`terminated` пардохт **манъ**.
- **Why:** пул набояд ба созишномаи беэътибор ё бекоршуда сабт шавад.
- **Enforced at:** `Service` + `Serializer`.
- **Violation → error:** `422 contract_not_payable`.
- **Severity:** HIGH.
- **Refs:** journey J-03 F-2, BR-051.

### BR-065 — Receipt рақами ягона ва пайваста
- **Rule:** Ҳар receipt (квитанция) **бояд** дар доираи ширкат рақами ягона (`UNIQUE(company_id, receipt_no)`) ва пайдарпайи бе холигӣ (gapless, ҳадди имкон) дошта бошад.
- **Why:** талаботи муҳосибӣ/аудитӣ; пайгирии ҳуҷҷат.
- **Enforced at:** `DB` (`UNIQUE(company_id, receipt_no)`) + `Service` (sequence-и per-company бо lock).
- **Violation → error:** `409 receipt_number_conflict`.
- **Severity:** MEDIUM.
- **Refs:** journey J-03/5.
- **Open question:** оё gapless сахт лозим аст (талаботи ҳуқуқии ТҶ)? → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 12. CRM (Lead / Client / Customer)

### BR-070 — Lead ≠ Client ≠ Customer
- **Rule:** Се мафҳум **бояд** entity/ҳолати ҷудогона бошанд:
  - **Lead** — контакти потенсиалӣ дар воронка (қаблан unqualified).
  - **Client** — субъекти сабтшуда (шахс/ташкилот).
  - **Customer** — Client-е, ки харид/брон кард ва **portal access** дорад.

  Омезиши инҳо дар код, API ё UI **манъ** аст.
- **Why:** равшании воронка, ҳисоботи дуруст, назорати дастрасӣ (танҳо Customer portal дорад).
- **Enforced at:** `Data model` (entity-ҳои алоҳида/ҳолатҳо) + `Service` (табдили возеҳ) + `Glossary`.
- **Violation → error:** дар design/review; API-и нодуруст рад.
- **Severity:** HIGH.
- **Refs:** [../GLOSSARY.md](../GLOSSARY.md), journey J-01, BR-071, BR-072.

### BR-071 — Portal-access танҳо баъди signed contract
- **Rule:** Client **бояд** танҳо пас аз доштани contract-и `signed` (ё харид) ба **Customer** табдил ёбад ва дастрасии `customer-portal` гирад. Дастрасии portal пеш аз signed **манъ**.
- **Why:** пешгирии фош шудани иттилоот ба тарафе, ки ҳанӯз ӯҳдадории ҳуқуқӣ надорад.
- **Enforced at:** `Service` (grant баъди `contract.signed` event) + `Permission`/scope (`own-record`) + `Auth` (portal login танҳо барои Customer).
- **Violation → error:** `403`/логин рад.
- **Severity:** CRITICAL.
- **Refs:** journey J-01/14, J-04, BR-001, [../08-security/threat-model.md](../08-security/threat-model.md).

### BR-072 — Табдили Lead → Client таърихро нигоҳ медорад
- **Rule:** Ҳангоми qualify/табдили Lead ба Client, activity-ҳо ва таърихи lead **бояд** нигоҳ дошта ва ба Client пайваст шаванд, на пок.
- **Why:** таҳлили воронка ва контексти пурраи муштарӣ.
- **Enforced at:** `Service` (link, на replace) + `Audit`.
- **Violation → error:** —
- **Severity:** MEDIUM.
- **Refs:** journey J-01/5, BR-070.

---

## 13. Audit / Immutability / Files

### BR-080 — Амалҳои ҳассос append-only audit доранд
- **Rule:** Ҳар амали ҳассос (тағйири нарх, discount approve, гузариши ҳолат, пардохт/reversal, дастрасӣ ба ҳуҷҷат, super-admin action) **бояд** дар `audit_log`-и **append-only** сабт шавад: `actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source`.
- **Why:** ҷавобгарӣ, таҳқиқи ҳодиса, талаботи танзимӣ.
- **Enforced at:** `Service`/`Signal` (сабт дар ҳамон транзаксия) + `DB` (no UPDATE/DELETE рӯи audit_log) + review.
- **Violation → error:** амали ҳассос бе `reason`-и ҳатмӣ → `422 reason_required`.
- **Severity:** CRITICAL.
- **Refs:** [../08-security/threat-model.md](../08-security/threat-model.md), BR-020, BR-041, BR-060, BR-090.

### BR-081 — Авторизатсия ПЕШ аз генератсияи signed URL
- **Rule:** Барои файлҳо (ҳуҷҷат/receipt/scan) дар object storage (S3/MinIO, private bucket), система **бояд** дастрасии корбарро **пеш аз** сохтани signed URL тафтиш кунад. Signed URL кӯтоҳмуддат ва як-объектӣ.
- **Why:** signed URL-и бе авторизатсия = роҳи фош шудани файли ширкати дигар (нақзи BR-001).
- **Enforced at:** `Service` (permission + tenant check → баъд signing) + `Storage config` (private bucket, TTL кӯтоҳ).
- **Violation → error:** `403`/`404`.
- **Severity:** CRITICAL.
- **Refs:** journey J-01/12, J-04/3, BR-001, [../08-security/threat-model.md](../08-security/threat-model.md).
- **Note:** virus scan-и файлҳо = recommended/**future** → [../13-future/](../13-future/).

### BR-090 — Ислоҳ = reversal, НЕ silent edit (принсипи умумӣ)
- **Rule:** Барои ҳама сабтҳои молиявӣ ва ledger-like (Payment, StockMovement, ва ғ.), ислоҳи хато **бояд** тавассути сабти reversal-и муқобил (сторно) анҷом ёбад, на бо таҳрир/несткунии хомӯш.
- **Why:** нигоҳдории таърихи ҳақиқӣ; муқобили дасткорӣ; аудити молиявӣ.
- **Enforced at:** `Service` + `DB` (insert-only) + `Audit` (BR-080).
- **Violation → error:** `405`/`409`.
- **Severity:** CRITICAL.
- **Refs:** BR-060 (Payment), BR-013 (Stock), BR-051 (Contract amendment), [../DECISIONS.md](../DECISIONS.md).

---

## 14. Validation summary (харитаи қабат ↔ BR)

| Қабат | BR-ҳое ки ин ҷо *ҳадди аққал* иҷро мешаванд |
|---|---|
| **DB constraint** | BR-002, BR-012, BR-022, BR-030, BR-042, BR-053, BR-060/061, BR-065 |
| **Tenant manager** | BR-001, BR-002, BR-003 |
| **Service + lock** | BR-011, BR-012, BR-030–034, BR-040, BR-050–052, BR-060–064, BR-090 |
| **Serializer** | BR-010, BR-031, BR-042, BR-063, BR-064 |
| **Permission/scope** | BR-020, BR-040, BR-041, BR-071, BR-081 |
| **Audit/signal** | BR-020, BR-041, BR-080, BR-090 |

> Frontend валидатсияро **такрор** мекунад танҳо барои UX; ҳеҷ BR танҳо ба frontend такя намекунад.

---

## 15. Edge cases ва танишҳо (tensions)
- **BR-032 (auto-expire) ва BR-060 (reversal):** агар booking баъди пардохти пешакӣ expire шавад — пардохт бо reversal идора мешавад, booking озод. → journey J-01 AF-5.
- **BR-051 (immutable) ва хатои воқеӣ дар contract:** ислоҳ танҳо amendment/cancel — на edit. Open question: сатҳи approval барои cancel.
- **BR-022 (мулти-валюта) ва BR-063 (Σ):** ҷамъ танҳо дар доираи як валюта; contract бисёрвалютӣ дар MVP **нест** (Assumption).
- **BR-065 (gapless) ва distributed insert:** gapless бо concurrency танишдор аст; ҳалли `sequence + lock` performance-ро коҳиш дода метавонад → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

## 16. Open questions
1. Postgres RLS ҳамчун хатти дуюми BR-001? → A-BR-1.
2. Миқёси касрии Money (2 ё бештар) ва гирдкунии installment? → BR-022/063.
3. Муддати пешфарзи booking expiry ва оё per-company config? → BR-032.
4. Шарти дақиқи `unit → sold` (пардохт ё акт)? → BR-052.
5. Gapless receipt-и ҳуқуқан ҳатмӣ дар ТҶ? → BR-065.
6. Threshold-и бисёрзинагии discount куҷо нигоҳ дошта шавад (matrix/config)? → BR-040.

> Ҳама → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md); фарзияҳо → [../ASSUMPTIONS.md](../ASSUMPTIONS.md).

## 17. Acceptance criteria (барои ин ҳуҷҷат)
- [ ] Ҳар BR рақами устувор, `Rule/Why/Enforced at/Violation/Severity/Refs` дорад.
- [ ] Ҳама BR-ҳои дархостшуда пӯшонида шудаанд: single active booking (BR-030), sold→no booking (BR-033), price change (BR-020), booking expiry (BR-032), discount>threshold (BR-040), signed immutable (BR-051), payment reversal-only (BR-060), no negative stock (BR-012), cross-tenant forbidden (BR-001).
- [ ] Ҳар BR ҳадди аққал як enforcement-и ғайри-frontend дорад.
- [ ] Ҳама unknown ҳамчун Assumption/Open Question аломат, на факт.

---

## 18. Ҳуҷҷатҳои алоқаманд
- [user-journeys.md](./user-journeys.md) — сафарҳое ки ин BR-ҳоро истифода мебаранд
- [user-roles.md](./user-roles.md) · [permissions-matrix.md](./permissions-matrix.md) · [notification-matrix.md](./notification-matrix.md) · [reports-catalog.md](./reports-catalog.md)
- [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · [../05-data/status-transitions.md](../05-data/status-transitions.md) · [../05-data/invariants.md](../05-data/invariants.md)
- [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · [../06-api/errors.md](../06-api/errors.md) · [../06-api/websocket-events.md](../06-api/websocket-events.md)
- [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · [../08-security/threat-model.md](../08-security/threat-model.md)
- [../GLOSSARY.md](../GLOSSARY.md) · [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · [../DECISIONS.md](../DECISIONS.md) · [../14-decisions/](../14-decisions/)
