# Domain: Contractors (Пудратчиён / Подрядчики) — Contractor, Agreement, Work Packages, Progress, Settlement, Rating

> Domain package: `contractors` (Django app). Layer: **Operations domain** (supply / execution side).
> Ба `companies`, `properties`, `common` вобаста аст; cross-domain фақат тавассути service layer + domain events.
>
> **Status:** Draft · **Phase:** **2 — Operations (POST-MVP).** Ин домен дар Phase 1 (BuildHub Core / MVP) **нест**.
> MVP демандро (фурӯши Unit ба Client/Customer) фаро мегирад; ин домен **тарафи иҷро/таъминот**-ро
> (иҷрои корҳои сохтмонӣ аз ҷониби пудратчиён) фаро мегирад. Ин ҷудоӣ қасдан нигоҳ дошта мешавад,
> то scope-и MVP олуда нашавад — ниг. [`../13-future/future-features.md`](../00-vision/scope.md).
>
> Истилоҳот → [`../GLOSSARY.md`](../GLOSSARY.md) · Decisions → [`../DECISIONS.md`](../DECISIONS.md) ·
> Assumptions → [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md) · Open questions → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Мақсад)

Ин домен **робита бо пудратчиён (contractor / подрядчик)** — яъне ширкатҳо ё шахсони воқеие,
ки барои **Company (ширкати сохтмонӣ = tenant)** корҳои сохтмонӣ-васлкунӣ иҷро мекунанд — идора мекунад.

Он ба чор саволи асосии идоракунии иҷро ҷавоб медиҳад:

1. **Кӣ кор мекунад** — реестри пудратчиён (Contractor), тахассус (specialization), ҳуҷҷатҳо, рейтинг.
2. **Дар асоси чӣ** — созишномаи пудратӣ (Agreement / договор подряда) ва пакетҳои кор (WorkPackage / этапы, смета) бо **асоси пардохт (payment basis)**.
3. **Чӣ иҷро шуд ва бо кадом сифат** — прогресс (progress / акт выполненных работ) ва қабули сифат (quality acceptance / приёмка).
4. **Чӣ қадар қарз аст** — ҳисоббаробаркунӣ (settlement ledger), пардохтҳо ба пудратчӣ ва **қарз (debt / задолженность)**.

> ⚠️ **Ин домен ≠ домени фурӯш/молияи харидорон.**
> - **Payments (харидорон)** = пул, ки **Client/Customer ба Company** мепардозад (accounts receivable, money **IN**). Ниг. [`./contracts.md`](./contracts.md) ва домени молия.
> - **Contractors (ин ҳуҷҷат)** = пул, ки **Company ба пудратчӣ** мепардозад (accounts payable, money **OUT**), дар асоси кори қабулшуда.
> Ҳарду ҳамон **money invariants** (Decimal, currency-aware, immutable ledger, сторно) -ро риоя мекунанд, вале
> моделҳо, permission-ҳо ва воронкаҳои алоҳида доранд.

---

## 2. Scope (Доира)

### Дар доира (In scope — Phase 2 Operations)
- **Contractor** реестр: ширкат (`company`) ё шахс (`individual`), тахассус, тамос, статус, банк.
- **Specialization** каталог (тахассусҳо: гаҷкорӣ, барқ, сантехника, бом ва ғ.), company-scoped бо seed-и глобалӣ.
- **ContractorAgreement** (созишномаи пудратӣ): шартҳо, суммаи умумӣ, аванс, удержание (retention), давра, статус.
- **WorkPackage** (пакети кор / этап / смета): ҳаҷм, воҳиди ченак, нарх, **payment basis**, вобастагӣ ба property scope.
- **ProgressEntry** (акт/прогресс): ҳаҷми иҷрошуда дар давра, submit → verify.
- **QualityInspection / Defect** (приёмка / контроли сифат): қабул / такмил / рад, рӯйхати нуқсонҳо.
- **SettlementLedger** (ҳисоббаробаркунӣ): начисление (accrual), аванс, пардохт, удержание/озодкунӣ, ҷарима — immutable.
- **ContractorPayment** (пардохт ба пудратчӣ, money OUT): immutable, ledger-like, сторно.
- **Debt / balance** ҳисоб: қарзи ҷорӣ ба ҳар пудратчӣ ва aging.
- **Rating** (рейтинг): rating event аз рӯи сифат/мӯҳлат/бехатарӣ → баҳои ҷамъӣ.
- **ContractorDocument** (ҳуҷҷатҳо): литсензия, суғурта, сертификат, скани созишнома/акт — бо мӯҳлати эътибор (expiry).

### Берун аз доира (Out of scope)
- **Procurement / material management (закупки, склад материалов)** — домени алоҳида/future. Ин ҷо танҳо `material` ҳамчун payment basis-и WorkPackage зикр мешавад, вале инвентаризатсия/анбор нест.
- **Payroll / кормандони дохилии Company** (табелӣ, маош) — HR/payroll, домени дигар. Contractor = тарафи **берунӣ**, на корманди дохилӣ.
- **BIM / графики Гантт / CPM scheduling** — future (ниг. [`../13-future/future-features.md`](../00-vision/scope.md)). Ин ҷо танҳо санаҳои план/факт, на планировкаи пурраи расурс.
- **Tender / бозгашти нарх (bidding, RFQ)** — future.
- **Интегратсияи бонк барои пардохти автоматӣ** — «own payment gateway» дар нақша нест; пардохт офлайн сабт мешавад (ниг. §3 Assumption).
- **Customer/Client ва фурӯши Unit** → [`./crm.md`](./crm.md), [`./clients.md`](./clients.md), [`./contracts.md`](./contracts.md).

---

## 3. Assumptions & Open questions

Хулоса; манбаи расмӣ: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md), [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

### Assumptions
- **A-CT-1** — Пардохтҳо ба пудратчӣ **офлайн** сабт мешаванд (bank transfer/нақд берун аз система). Система факти пардохтро ҳамчун record нигоҳ медорад; интегратсияи бонк нест (ҳамчун [`./subscriptions.md`](./subscriptions.md) A-SUB-1).
- **A-CT-2** — **Начисление (accrual) танҳо аз кори қабулшуда** ба вуҷуд меояд: прогресс бояд аз quality acceptance гузарад, вагарна ба ledger charge намезанад. «Пул кори қабулшударо пайравӣ мекунад.»
- **A-CT-3** — Як Contractor **tenant-scoped** аст (реестри ҳар Company алоҳида). Як фирмаи воқеӣ метавонад дар якчанд Company мустақилона сабт шавад; deduplication танҳо **дар дохили як tenant**.
- **A-CT-4** — Rating **ҳисобшаванда (derived)** аст — аз rating event-ҳо агрегатсия мешавад, **на** майдони дастӣ-таҳриршаванда (ниг. D-CT-5).
- **A-CT-5** — Retention (гарантийное удержание) = фоизи муайян аз ҳар accrual нигоҳ дошта мешавад ва баъд аз давраи кафолат (warranty period) озод карда мешавад.
- **A-CT-6** — WorkPackage метавонад ба **property scope** (Project/Building/Block/Entrance/Floor ё умуман лоиҳа) пайваст шавад, вале ин **ихтиёрӣ** аст (кори умумии лоиҳа scope-и мушаххаси Unit надорад). Property hierarchy → [`./properties.md`](./properties.md).
- **A-CT-7** — Валюта дар ҳар record currency-tagged аст (default **TJS сомонӣ**, **USD** дастгирӣ). Созишнома як валютаи асосӣ дорад; ҳамаи WorkPackage/accrual/payment-и он ҳамон валюта.

### Open questions
- **OQ-CT-1** — Оё accrual ба **percent-of-completion** (метод дар молия) вобаста аст ё танҳо ба ҳаҷми қабулшуда (measured quantity)? Пешниҳод: measured quantity дар MVP-и Operations.
- **OQ-CT-2** — Формати расмии `tax_id` барои пудратчии TJ (дарозӣ/checksum) — ба монанди OQ-CO-2 дар [`./companies.md`](./companies.md).
- **OQ-CT-3** — Оё пардохт ҳангоми мавҷудияти **ҳуҷҷати ҳатмии мӯҳлаташ гузашта** (масалан суғуртаи корӣ) блок шавад (hard gate) ё танҳо warning? Пешниҳод: warning + policy-flag дар settings.
- **OQ-CT-4** — Retention озодкунӣ автоматӣ (баъди `warranty_ends_at` тавассути Celery Beat) ё дастӣ бо тасдиқ? Пешниҳод: пешниҳоди худкор + тасдиқи дастӣ.
- **OQ-CT-5** — Оё як WorkPackage метавонад байни якчанд Agreement/Contractor тақсим шавад (joint venture)? MVP-и Operations: **не** — як WorkPackage → як Agreement → як Contractor.
- **OQ-CT-6** — Rating намоён (public/cross-tenant benchmarking) шавад ё танҳо дохили Company? Пешниҳод: дохили Company (cross-tenant sharing = future, ниг. Ecosystem).
- **OQ-CT-7** — Numbering scope барои Agreement/Act — per-company ё per-branch/per-project? (мутобиқи OQ-CO-7 дар [`./companies.md`](./companies.md)).

---

## 4. Actors (Иштирокчиён)

Манбаи расмӣ: [`../02-product/user-roles.md`](../02-product/user-roles.md), нақшҳо/scope → [`./accounts-memberships.md`](./accounts-memberships.md).

| Actor | Кӣ | Муносибат бо домен |
|---|---|---|
| **Project / Construction Manager** (ПТО, прораб) | Корманди Company | WorkPackage месозад, прогрессро санҷида қабул мекунад, quality inspection мегузаронад, rating медиҳад. |
| **Procurement / Contract Manager** (снабжение/договорной отдел) | Корманди Company | Contractor онбординг, Agreement сохт/имзо, шартҳо ва retention/аванс. |
| **Finance / Accountant** (бухгалтер) | Корманди Company | Пардохт ба пудратчӣ сабт мекунад, ledger/debt-ро мебинад, сторно. Тарафи money-OUT. |
| **Company Owner / Admin** | Роҳбарият | Ҳамаро мебинад; тасдиқи пардохтҳои калон (approval threshold — ниг. §6). |
| **Contractor (берунӣ)** | Пудратчӣ | **Дар MVP-и Operations portal access НАДОРАД** — subject-и маълумот аст, на корбар. Portal-и пудратчӣ = future (ниг. §19 OQ). |
| **System (Celery Beat)** | Scheduled jobs | Document expiry огоҳӣ, retention release пешниҳод, debt aging recompute, rating recompute. |

> **Диққат:** Contractor **корбар (User) нест** дар MVP-и Operations. Ӯ counterparty-и берунист, ки танҳо ҳамчун entity сабт мешавад. Ин Contractor-ро аз Customer (ки portal access дорад) ҷудо мекунад — ниг. §5.

---

## 5. Definitions (Таърифҳо) — фарқияти ҳатмӣ

Пурра → [`../GLOSSARY.md`](../GLOSSARY.md). Ин ҷо фарқиятҳои критикӣ:

- **Contractor (пудратчӣ / подрядчик)** = тарафи **берунии таъминкунандаи кор** — ширкат ё шахс, ки барои Company кор иҷро мекунад. Тарафи **supply/execution** (money OUT).
- **Contractor ≠ Client ≠ Customer ≠ Company:**
  - **Company** = tenant-и худи ширкати сохтмонӣ (соҳиби система).
  - **Client / Customer** = **харидори** Unit (тарафи demand, money IN) — [`./clients.md`](./clients.md).
  - **Contractor** = **иҷрокунандаи кор** (тарафи supply, money OUT) — ин ҳуҷҷат.
  - Онҳо entity-ҳои комилан **ҷудогона** мебошанд; ҳатто агар як шахси воқеӣ ҳам харидор ва ҳам пудратчӣ бошад, ду record-и алоҳида дорад.
- **Agreement (созишномаи пудратӣ / договор подряда)** = ҳуҷҷати ҳуқуқии master байни Company ва як Contractor. **Agreement ≠ Contract** (Contract = созишномаи фурӯши Unit ба Client, [`./contracts.md`](./contracts.md)). Барои фарқ дар код **`ContractorAgreement`** истифода мешавад.
- **WorkPackage (пакети кор / этап / смета)** = воҳиди кор дар доираи Agreement бо ҳаҷм, нарх ва payment basis.
- **ProgressEntry (акт выполненных работ / прогресс)** = эълони ҳаҷми иҷрошуда дар як давра.
- **Accrual (начисление)** = ledger charge, ки уҳдадории пулии Company-ро ба Contractor баъд аз қабули кор ба вуҷуд меорад.
- **Debt (қарз / задолженность)** = баланси ҷории уҳдадории Company ба Contractor = payable − paid (ниг. §9).
- **Retention (гарантийное удержание)** = фоизи нигоҳдошташуда аз accrual то давраи кафолат.

---

## 6. Business rules (Қоидаҳои корӣ)

> Формат `BR-CT-n`. Қоидаҳои умумӣ → [`../02-product/business-rules.md`](../02-product/business-rules.md).

- **BR-CT-1** — Ҳар Contractor/Agreement/WorkPackage/Progress/Payment/Document **дақиқ як `company_id`** дорад (tenant isolation, INV-CO-* дар [`./companies.md`](./companies.md)). Cross-tenant = манъи қатъӣ.
- **BR-CT-2** — `company_id` аз tenant context мӯҳр зада мешавад, на аз input-и client.
- **BR-CT-3** — **Начисление (accrual) танҳо аз ProgressEntry-и қабулшуда** (`accepted`) сар мезанад (A-CT-2). Прогресси `rejected`/`under_review` ба ledger таъсир намекунад.
- **BR-CT-4** — Сумма/ҳаҷми қабулшуда **набояд аз ҳаҷми плани WorkPackage зиёд шавад** бе тасдиқи illohа (over-run approval). Ҷамъи `accepted_quantity` ≤ `planned_quantity` (ё бо флаги `allow_overrun` + approval).
- **BR-CT-5** — Пардохт ба пудратчӣ **набояд аз баланси payable зиёд шавад**, ба истиснои **аванс (advance)**, ки қасдан prepayment аст ва баъдан offset мешавад.
- **BR-CT-6** — **Money = Decimal, currency-aware.** Ҳама сумма ба валютаи Agreement. Ҳеҷ float. Ниг. [`../14-decisions/ADR-0005-money-decimal-ledger.md`](../14-decisions/ADR-010-audit-log.md) ва [`../05-data/invariants.md`](../05-data/invariants.md).
- **BR-CT-7** — **Payment ва ledger entry immutable** (append-only). Ислоҳ = **reversal (сторно)** — record-и муқобил, на edit/delete-и хомӯш.
- **BR-CT-8** — Пардохти аз `payment_approval_threshold` (аз settings) болотар → **тасдиқи** (approval) роли болотар талаб мекунад (ниг. §10 approval flow, монанди discount approval).
- **BR-CT-9** — **Rating майдони дастӣ-таҳриршаванда НЕСТ** — аз rating event-ҳо ҳисоб мешавад (D-CT-5). Ҳеҷ кас `Contractor.rating`-ро мустақим намегузорад.
- **BR-CT-10** — Contractor дар ҳолати `blacklisted` дар WorkPackage/Agreement-и **нав** таъин намешавад; Agreement-ҳои фаъоли мавҷуда идора мешаванд, вале system огоҳӣ медиҳад.
- **BR-CT-11** — Retention аз ҳар accrual бо `retention_pct`-и Agreement нигоҳ дошта мешавад ва танҳо баъд аз `warranty_ends_at` (ё дастӣ) озод мешавад (BR + OQ-CT-4).
- **BR-CT-12** — Ҳуҷҷати ҳатмии (`is_mandatory`) мӯҳлаташ гузашта → огоҳӣ ва (аз рӯи policy, OQ-CT-3) метавонад пардохт/таъинро блок кунад.
- **BR-CT-13** — WorkPackage-и `accepted`/`closed` таҳрир намешавад (ҳаҷм/нарх lock); тағйир танҳо тавассути change order (record-и нав) — ниг. §15 Edge cases.

---

## 7. Data model (Модели маълумот)

> Каталоги пурраи entity → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) ·
> Invariants → [`../05-data/invariants.md`](../05-data/invariants.md) ·
> Status transitions → [`../05-data/status-transitions.md`](../05-data/status-transitions.md).
> Ҳама модел `company_id NOT NULL` (FK→Company, `ON DELETE RESTRICT`), `row_version` (optimistic lock), `created_at`/`updated_at` доранд — ин ҷо такрор намешавад.

### 7.1 `Contractor` (пудратчӣ) — aggregate root

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | UUIDv7 (A-1 дар [`./companies.md`](./companies.md)). |
| `company_id` | FK → Company | Tenant-scoped. |
| `kind` | enum | `company` \| `individual` (ширкат ё шахси воқеӣ). |
| `name` | varchar(255) | Номи намоишӣ. Required. |
| `legal_name` | varchar(255) null | Номи расмии ҳуқуқӣ (агар `company`). |
| `tax_id` | varchar(32) null | ИНН. Формат → OQ-CT-2. Unique per company (Assumption). |
| `national_id` | varchar(32) null | Барои `individual` (паспорт/шиноснома) — PII, ниг. §17. |
| `status` | enum | `prospective \| active \| suspended \| blacklisted \| archived` (§10). |
| `branch_id` | FK → Branch null | Scope-и филиал (ихтиёрӣ). |
| `phone` | varchar(32) null | E.164. |
| `email` | varchar(255) null | |
| `address` | text null | |
| `default_currency` | char(3) | `TJS`\|`USD`. Default аз Company. |
| `bank_details` | jsonb null | Реквизитҳо барои пардохт (ном/ҳисоб/МФО). PII/ҳассос. |
| `rating_cached` | numeric(3,2) null | **Derived** cache (0.00–5.00) аз rating event; recompute (§16). Read-only барои API. |
| `rating_count` | int | Шумораи rating event-ҳо (барои эътимоднокӣ). |
| `notes` | text null | |

M2M: `Contractor` ─< `ContractorSpecialization` >─ `Specialization` (§7.2).

### 7.2 `Specialization` (тахассус) + `ContractorSpecialization`

`Specialization` = каталог, **company-scoped** бо seed-и глобалӣ (D-CT-6).

| Field (Specialization) | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK → Company | Company-scoped (seed нусхабардорӣ мешавад). |
| `code` | slug | `masonry`, `electrical`, `plumbing`, `roofing`, `hvac`, `finishing`, `earthworks`, `concrete`, `facade`, `landscaping`, `other`. |
| `name` | varchar | i18n (tg/ru). |
| `category` | varchar null | Гурӯҳбандӣ (structural/MEP/finishing). |
| `is_active` | bool | |

`ContractorSpecialization` (M2M бо атрибут):

| Field | Type | Notes |
|---|---|---|
| `contractor_id` | FK | |
| `specialization_id` | FK | ҳамон `company_id`. |
| `is_primary` | bool | Тахассуси асосӣ. |
| `note` | varchar null | |

> **Unique:** `(contractor_id, specialization_id)`.

### 7.3 `ContractorAgreement` (созишномаи пудратӣ)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK → Company | |
| `contractor_id` | FK → Contractor (PROTECT) | Ҳамон tenant (INV-CO-3). |
| `project_id` | FK → Project null | Ихтиёрӣ; агар ба лоиҳаи мушаххас баста бошад ([`./properties.md`](./properties.md)). |
| `number` | varchar(64) | Numbering scheme per-company (BR-CO-9). Unique per company. |
| `title` | varchar(255) | |
| `scope_description` | text | Мазмуни кор. |
| `status` | enum | `draft \| active \| suspended \| completed \| terminated \| closed` (§10). |
| `currency` | char(3) | Валютаи асосии созишнома (immutable баъди аввалин accrual). |
| `total_amount` | Decimal(14,2) | Арзиши шартномавӣ (плани умумӣ). `>= 0`. |
| `advance_pct` | numeric(5,2) | Фоизи аванс (0–100). |
| `retention_pct` | numeric(5,2) | Фоизи гарантийное удержание (0–100). |
| `warranty_months` | smallint | Давраи кафолат баъди completion → `warranty_ends_at`. |
| `payment_basis_default` | enum | Пешфарзи payment basis барои WorkPackage-ҳо (§8). |
| `signed_at` | date null | |
| `start_date` / `end_date` | date null | План. |
| `completed_at` | timestamptz null | |
| `warranty_ends_at` | date null | Ҳисоб аз `completed_at + warranty_months`. |
| `terminated_reason` | text null | Ҳатмӣ ҳангоми `terminated`. |

### 7.4 `WorkPackage` (пакети кор / этап / смета)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK → Company | |
| `agreement_id` | FK → ContractorAgreement (PROTECT) | |
| `code` | varchar(32) | Unique per agreement. |
| `name` | varchar(255) | |
| `property_scope_type` | enum null | `project\|building\|block\|entrance\|floor\|unit` — куҷои сохтмон (ихтиёрӣ, A-CT-6). |
| `property_scope_id` | UUID null | ID-и он объект ([`./properties.md`](./properties.md)); ҳамон tenant. |
| `payment_basis` | enum | §8: `lump_sum\|by_volume\|by_milestone\|time_and_material`. |
| `unit_of_measure` | varchar(16) null | Барои `by_volume`: `m2`, `m3`, `pcs`, `point`, `lm` (пог.метр). |
| `planned_quantity` | Decimal(14,3) null | Барои `by_volume`. |
| `unit_price` | Decimal(14,2) null | Барои `by_volume` (нарх барои воҳид). |
| `planned_amount` | Decimal(14,2) | План (барои `lump_sum` мустақим; барои `by_volume` = qty×price). |
| `accepted_quantity` | Decimal(14,3) | Derived: ҷамъи прогресси қабулшуда. |
| `accrued_amount` | Decimal(14,2) | Derived: ҷамъи accrual. |
| `status` | enum | `planned \| in_progress \| submitted \| accepted \| rejected \| closed` (§10). |
| `planned_start` / `planned_end` | date null | |
| `actual_start` / `actual_end` | date null | |

### 7.5 `ProgressEntry` (акт / прогресс) + `Milestone`

`ProgressEntry` — эълони ҳаҷми иҷрошуда:

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK → Company | |
| `work_package_id` | FK → WorkPackage | |
| `period_start` / `period_end` | date | Давраи гузориш. |
| `reported_quantity` | Decimal(14,3) null | Барои `by_volume`. |
| `reported_percent` | numeric(5,2) null | Барои `lump_sum`/percent (0–100). |
| `milestone_id` | FK → Milestone null | Барои `by_milestone`. |
| `amount` | Decimal(14,2) | Сумма (аз qty×price ё milestone amount ё percent×planned). |
| `status` | enum | `draft \| submitted \| under_review \| accepted \| rejected` (§10). |
| `submitted_by` | FK → User | |
| `reviewed_by` | FK → User null | |
| `rejected_reason` | text null | |
| `inspection_id` | FK → QualityInspection null | Натиҷаи қабули сифат. |

`Milestone` (барои `by_milestone`): `id, work_package_id, name, sequence, planned_amount, planned_date, status(pending\|reached\|accepted)`.

### 7.6 `QualityInspection` + `Defect` (приёмка / нуқсонҳо)

| Field (QualityInspection) | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK → Company | |
| `work_package_id` | FK → WorkPackage | |
| `progress_entry_id` | FK → ProgressEntry null | Кадом прогрессро месанҷад. |
| `verdict` | enum | `pending \| accepted \| rework_required \| rejected`. |
| `inspected_by` | FK → User | |
| `inspected_at` | timestamptz null | |
| `checklist` | jsonb null | Натиҷаи checklist. |
| `note` | text null | |

`Defect` (нуқсон): `id, inspection_id, description, severity(minor\|major\|critical), status(open\|fixed\|waived), photo_file_id, due_date`.

### 7.7 `ContractorLedgerEntry` (ҳисоббаробаркунӣ — immutable) — ⭐ money

Append-only ledger; balance аз ин ҳисоб мешавад (§9).

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK → Company | |
| `contractor_id` | FK → Contractor | |
| `agreement_id` | FK → ContractorAgreement | |
| `work_package_id` | FK → WorkPackage null | |
| `entry_type` | enum | `accrual \| advance \| payment \| retention_hold \| retention_release \| penalty \| adjustment \| reversal`. |
| `direction` | enum | `credit` (payable зиёд) \| `debit` (payable кам). Ниг. §9. |
| `amount` | Decimal(14,2) | Ҳамеша `> 0`; аломат аз `direction`. |
| `currency` | char(3) | = валютаи Agreement. |
| `source_type` / `source_id` | varchar/UUID | Пайванди polymorphic (масалан `progress_entry`, `contractor_payment`). |
| `reverses_id` | FK → self null | Барои `reversal`/`adjustment` (сторно) — кадом сатрро бекор мекунад. |
| `reason` | text null | Ҳатмӣ барои `reversal`/`penalty`/`adjustment`. |
| `posted_by` | FK → User | |
| `posted_at` | timestamptz | |

> **Immutable:** сатр **edit/delete намешавад**. Ислоҳ → `reversal` (сторно) + сатри дуруст. Balance ҳамеша аз ҷамъи сатрҳо (BR-CT-7, [`../05-data/invariants.md`](../05-data/invariants.md)).

### 7.8 `ContractorPayment` (пардохт ба пудратчӣ — money OUT, immutable)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK → Company | |
| `contractor_id` | FK → Contractor | |
| `agreement_id` | FK → ContractorAgreement | |
| `number` | varchar(64) | Numbering per-company. |
| `amount` | Decimal(14,2) | `> 0`. |
| `currency` | char(3) | = Agreement. |
| `method` | enum | `bank_transfer \| cash \| offset` (offset = баробаркунӣ бо аванс). |
| `kind` | enum | `advance \| progress \| retention_release \| final`. |
| `status` | enum | `pending_approval \| approved \| paid \| reversed` (§10). |
| `paid_at` | timestamptz null | |
| `approved_by` | FK → User null | Барои BR-CT-8. |
| `recorded_by` | FK → User | |
| `reversal_of_id` | FK → self null | Сторно. |
| `reason` | text null | Ҳатмӣ барои reversal. |
| `document_id` | FK → ContractorDocument null | Платёжка/акт. |

> Ҳангоми `paid`, як `ContractorLedgerEntry` бо `entry_type=payment, direction=debit` навишта мешавад (атомӣ, дар як транзаксия).

### 7.9 `RatingEvent` (рейтинг — event source)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK → Company | |
| `contractor_id` | FK → Contractor | |
| `agreement_id` / `work_package_id` | FK null | Контекст. |
| `quality_score` | smallint | 1–5. |
| `timeliness_score` | smallint | 1–5 (мӯҳлат). |
| `safety_score` | smallint null | 1–5 (бехатарӣ, ихтиёрӣ). |
| `overall_score` | numeric(3,2) | Ҳисоб (вазндор ё миёна). |
| `comment` | text null | |
| `rated_by` | FK → User | |
| `created_at` | timestamptz | |

> `Contractor.rating_cached` = агрегати ин event-ҳо (recompute, §16). **Manual edit манъ** (BR-CT-9).

### 7.10 `ContractorDocument` (ҳуҷҷатҳо)

| Field | Type | Notes |
|---|---|---|
| `id` | UUID PK | |
| `company_id` | FK → Company | |
| `contractor_id` | FK → Contractor | |
| `agreement_id` | FK null | Агар ба созишнома баста. |
| `doc_type` | enum | `license \| insurance \| certificate \| passport \| agreement_scan \| act \| invoice \| other`. |
| `title` | varchar(255) | |
| `file_id` | UUID | FK → File (metadata дар Postgres, binary дар object storage). |
| `is_mandatory` | bool | Барои gating (BR-CT-12). |
| `issued_at` | date null | |
| `expires_at` | date null | Барои expiry огоҳӣ (license/insurance). |
| `status` | enum | `valid \| expiring \| expired \| revoked` (derived аз `expires_at`). |

> **File security:** private bucket + signed URL; authorization **пеш аз** signing; `file.company_id == current_company`. Ниг. [`../08-security/file-security.md`](../08-security/file-security.md).

### 7.11 ER (кӯтоҳ)

```
Company (1) ──< Contractor (N) ──< ContractorSpecialization >── Specialization
Contractor (1) ──< ContractorAgreement (N) ──< WorkPackage (N) ──< ProgressEntry (N)
WorkPackage (1) ──< Milestone (N)
ProgressEntry (1) ──1 QualityInspection ──< Defect (N)
Contractor (1) ──< ContractorLedgerEntry (N)   ← accrual/advance/payment/retention/penalty/reversal
Contractor (1) ──< ContractorPayment (N)  → posts ledger entry (payment)
Contractor (1) ──< RatingEvent (N)  → Contractor.rating_cached (derived)
Contractor (1) ──< ContractorDocument (N)  → File (object storage)
WorkPackage (0..1) ──> property_scope (Project/Building/…/Unit)  [properties.md]
```

---

## 8. Payment basis (Асоси пардохт / основание оплаты)

`WorkPackage.payment_basis` муайян мекунад, ки accrual (начисление) чӣ гуна ба вуҷуд меояд.

| Basis | Маъно | Чӣ хел accrual меёбад | Майдонҳои лозим |
|---|---|---|---|
| `lump_sum` (аккорд / фиксированная) | Сумма собит барои тамоми пакет | Аз `reported_percent` × `planned_amount` (ё 100% дар итмом), баъди acceptance | `planned_amount` |
| `by_volume` (по объёму / обмер) | Нарх × ҳаҷми қабулшуда | `accepted_quantity_delta` × `unit_price` | `unit_of_measure`, `planned_quantity`, `unit_price` |
| `by_milestone` (поэтапно) | Пардохт вобаста ба milestone | Milestone `reached` + `accepted` → `milestone.planned_amount` | `Milestone[]` |
| `time_and_material` (повременно + материал) | Соат/рӯз × ставка + материал | Аз `reported` (ставка×вақт) + material, баъди acceptance | ставка (дар `unit_price`), material lines (future) |

**Decision D-CT-1 — Payment basis дар сатҳи WorkPackage (enum), accrual аз acceptance.**
- *Rationale:* як Agreement метавонад пакетҳои гуногун дошта бошад (як қисм fixed, як қисм по объёму). Enum дар WorkPackage чандирӣ медиҳад; accrual логикаи ягона дорад — «кори қабулшуда → charge».
- *Trade-off:* accrual engine бояд ҳар basis-ро алоҳида ҳисоб кунад (strategy pattern дар service layer).
- *Risk:* `time_and_material` бе material inventory нопурра аст → дар MVP-и Operations material танҳо ҳамчун сатри дастӣ; пурра = future.
- *Alternative (рад):* payment basis дар сатҳи Agreement (яклухт) — барои омехтаи пакетҳо нокифоя.

**Money flow (кӯтоҳ):** `advance` (пеш аз кор, аз `advance_pct`) → `accrual` (аз кори қабулшуда, minus `retention_hold`) → `payment` (пардохти оддӣ, offset бо аванс) → `retention_release` (баъди кафолат). Ниг. §9.

---

## 9. Debt & Settlement (Қарз ва ҳисоббаробаркунӣ) — ⭐ money

**Балансро event-source ledger муайян мекунад — на майдони mutable.** Debt = payable − paid.

### 9.1 Формулаи баланс (аз `ContractorLedgerEntry`)

```
payable_gross   = Σ(accrual.credit)                       # уҳдадории умумӣ аз кори қабулшуда
retention_held  = Σ(retention_hold.debit) − Σ(retention_release.credit)   # нигоҳдошта, ҳанӯз payable нест
penalties       = Σ(penalty.debit)                        # ҷаримаҳо (кам мекунад)
advances_out    = Σ(advance.debit)                        # пули пешакӣ додашуда
payments_out    = Σ(payment.debit)                        # пардохтҳои оддӣ
# ± reversal сатрҳои дахлдорро бекор мекунад

payable_now (уҳдадории ҳозираи қобили пардохт) =
    payable_gross − retention_held − penalties

debt_to_contractor (қарзи Company ба пудратчӣ) =
    payable_now − payments_out − advances_out_applied
```

- **`debt_to_contractor > 0`** → Company ба пудратчӣ қарздор аст (accounts payable).
- **`< 0`** → пудратчӣ ба Company қарздор аст (масалан аванс > кори қабулшуда — over-advance) → бояд offset ё баргардонида шавад.
- **Aging:** debt аз рӯи синну сол (0–30 / 31–60 / 61–90 / 90+ рӯз аз санаи accrual) тасниф мешавад → [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md).

### 9.2 Retention (гарантийное удержание)

- Ҳангоми ҳар `accrual`, як сатри `retention_hold` = `accrual.amount × retention_pct` навишта мешавад (payable-ро муваққатан кам мекунад).
- Баъди `warranty_ends_at` (ё дастӣ бо тасдиқ, OQ-CT-4) → `retention_release` (payable-ро зиёд мекунад) → баъд пардохт мешавад.

**Decision D-CT-2 — Immutable event-source ledger (на balance-column).**
- *Rationale:* мутобиқ бо money invariant-и платформа (immutable, сторно, ledger-like); аудит ва reconciliation осон; ҳисоби historical дар ҳар лаҳза.
- *Trade-off:* balance ҳар бор ҳисоб/агрегатсия мешавад → cache/materialized balance лозим (§16).
- *Risk:* ledger drift агар accrual/payment атомӣ набошад. *Mitigation:* payment ва ledger entry дар **як транзаксия** (`SELECT FOR UPDATE` дар contractor balance row); reconciliation job.
- *Alternative (рад):* mutable `balance` дар Contractor — суръат, вале аудит/сторно/historical заиф ва хатари drift.

---

## 10. Workflow & Status transitions (Ҳолатҳо)

> Манбаи расмии state enum → [`../05-data/status-transitions.md`](../05-data/status-transitions.md).

### 10.1 Contractor lifecycle

| From → To | Trigger | Actor |
|---|---|---|
| — → `prospective` | Онбординги аввалия | Procurement |
| `prospective` → `active` | Ҳуҷҷатҳо тасдиқ, Agreement аввал | Procurement |
| `active` → `suspended` | Муваққатан манъ (мушкили сифат/ҳуҷҷат) | Procurement/PM |
| `suspended` → `active` | Ҳал шуд | Procurement |
| `active`/`suspended` → `blacklisted` | Қатъӣ (тахриб/қаллобӣ) — таъини нав манъ (BR-CT-10) | Owner/Admin |
| `*` → `archived` | Ғайрифаъол, таърих нигоҳ дошта мешавад | Admin |

### 10.2 Agreement lifecycle

```
draft ──sign──▶ active ──complete──▶ completed ──(warranty end)──▶ closed
  │               │
  │(discard)      ├──suspend──▶ suspended ──resume──▶ active
  ▼               │
(deleted draft)   └──terminate──▶ terminated ──settle──▶ closed
```

| From → To | Trigger | Guard |
|---|---|---|
| `draft` → `active` | `sign` | Ҳуҷҷатҳои ҳатмӣ мавҷуд; contractor `active`/`prospective`, на `blacklisted` |
| `active` → `suspended` | `suspend` | — |
| `active` → `completed` | `complete` | Ҳамаи WorkPackage `accepted`/`closed`; `completed_at` set → `warranty_ends_at` ҳисоб |
| `active` → `terminated` | `terminate` | `terminated_reason` ҳатмӣ; ledger settle |
| `completed`/`terminated` → `closed` | `close` | Баланс = 0 (payments + retention release анҷом) ё write-off тасдиқшуда |

### 10.3 WorkPackage & ProgressEntry

**WorkPackage:** `planned → in_progress → submitted → accepted → closed`; шоха `submitted → rejected → in_progress` (такмил).

**ProgressEntry (акт):**

| From → To | Trigger | Эффект |
|---|---|---|
| `draft` → `submitted` | Прораб/пудратчӣ (аз номи ӯ) эълон | — |
| `submitted` → `under_review` | Оғози қабул | QualityInspection сохта мешавад |
| `under_review` → `accepted` | `verdict=accepted` | **Accrual + retention_hold** ба ledger (BR-CT-3) |
| `under_review` → `rejected` | `verdict=rejected`/`rework` | Ҳеҷ accrual; `rejected_reason`; defect list |
| `accepted` → — | (immutable баъди accrual) | Ислоҳ танҳо тавассути reversal + акти нав |

### 10.4 ContractorPayment

| From → To | Trigger | Guard |
|---|---|---|
| — → `pending_approval` | Финанс сабт мекунад | Агар `amount > threshold` (BR-CT-8) |
| `pending_approval` → `approved` | Owner/Admin тасдиқ | approval scope |
| `approved`/(≤threshold) → `paid` | Факти пардохт | balance guard (BR-CT-5); posts ledger `payment` |
| `paid` → `reversed` | Сторно | `reason` ҳатмӣ; posts `reversal` ledger |

> Гузариши берун аз ин ҷадвалҳо → `409 invalid_state_transition`. Ҳама transition атомӣ + audited (§18).

---

## 11. Permissions (Дастрасӣ)

> Permission = string `"contractors.action"`. Матритса → [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md). Scope: company/branch/project/own-record.

| Permission | Маъно | Scope пешфарз |
|---|---|---|
| `contractors.view` | Дидани пудратчиён/созишнома/пакетҳо | company/branch |
| `contractors.manage` | Онбординг, таҳрири Contractor, blacklist | company |
| `contractors.agreement.create` | Сохтани Agreement | company/project |
| `contractors.agreement.manage` | Sign/suspend/terminate/close | company/project |
| `contractors.workpackage.manage` | Сохт/таҳрири WorkPackage | project |
| `contractors.progress.submit` | Эълони прогресс (акт) | project |
| `contractors.progress.review` | Қабул/рад (quality acceptance) | project |
| `contractors.payment.create` | Сабти пардохт (money OUT) | company |
| `contractors.payment.approve` | Тасдиқи пардохти калон (BR-CT-8) | company (роли болотар) |
| `contractors.payment.reverse` | Сторно | company |
| `contractors.ledger.view` | Дидани ledger/debt | company |
| `contractors.rating.create` | Додани rating event | project |
| `contractors.document.manage` | Идораи ҳуҷҷатҳо | company/project |

> **Separation of duties (SoD):** касе, ки прогрессро **submit** мекунад, набояд ҳамонро **review/accept** кунад (ниг. §17); касе, ки пардохт **сабт** мекунад, набояд ҳамонро **approve** кунад (BR-CT-8). Enforcement дар service layer.

---

## 12. API considerations

> Каталог → [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · Error envelope → [`../06-api/errors.md`](../06-api/errors.md) · Конвенцияҳо → [`../06-api/api-conventions.md`](../06-api/api-principles.md). Ҳама зери `/api/v1/`, tenant context аз JWT.

| Method | Path | Perm | Эзоҳ |
|---|---|---|---|
| `GET/POST` | `/api/v1/contractors` | `view`/`manage` | Рӯйхат (filter: specialization, status, rating, debt) / онбординг |
| `GET/PATCH` | `/api/v1/contractors/{id}` | `view`/`manage` | `If-Match: <row_version>` |
| `POST` | `/api/v1/contractors/{id}:blacklist` | `manage` | `reason` ҳатмӣ |
| `GET` | `/api/v1/contractors/{id}/ledger` | `ledger.view` | Ledger + baланс/aging |
| `GET/POST` | `/api/v1/contractor-agreements` | `agreement.*` | `Idempotency-Key` дар POST |
| `POST` | `/api/v1/contractor-agreements/{id}:sign\|suspend\|terminate\|complete\|close` | `agreement.manage` | State guard (§10.2) |
| `GET/POST` | `/api/v1/contractor-agreements/{id}/work-packages` | `workpackage.manage` | |
| `POST` | `/api/v1/work-packages/{id}/progress` | `progress.submit` | Акти нав |
| `POST` | `/api/v1/progress/{id}:review` | `progress.review` | `verdict` → accrual (агар accepted) |
| `POST` | `/api/v1/contractor-payments` | `payment.create` | **`Idempotency-Key` ҳатмӣ**; balance guard |
| `POST` | `/api/v1/contractor-payments/{id}:approve\|reverse` | `payment.approve\|reverse` | `reason` барои reverse |
| `POST` | `/api/v1/contractors/{id}/ratings` | `rating.create` | Rating event |
| `GET/POST` | `/api/v1/contractors/{id}/documents` | `document.manage` | Upload → signed URL (§7.10) |

**Қоидаҳои муштарак:**
- **Idempotency-Key** барои payment/accrual-triggering POST (unsafe, такроршаванда) — то дукарата пардохт/accrual нашавад.
- **Optimistic locking** (`If-Match`/`row_version`) дар PATCH; номувофиқат → `409 version_conflict`.
- **Cursor/page pagination**; фильтр аз рӯи `status`, `specialization`, `has_debt`, `rating_gte`.
- Error envelope (намуна):

```json
{
  "error": {
    "code": "payment_exceeds_balance",
    "message": "Маблағи пардохт аз баланси пардохтшаванда зиёд аст.",
    "details": { "payable_now": "12000.00", "requested": "15000.00", "currency": "TJS" },
    "request_id": "req_01J..."
  }
}
```

Кодҳои хоси домен: `payment_exceeds_balance`, `progress_exceeds_planned`, `contractor_blacklisted`, `agreement_not_active`, `mandatory_document_expired`, `invalid_state_transition`, `accrual_on_unaccepted_progress`, `retention_release_before_warranty`.

---

## 13. Events (Domain events)

> Event architecture → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · WebSocket → [`../06-api/websocket-events.md`](../06-api/websocket-events.md) · Notify mapping → [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md). Тавассути service layer нашр мешаванд — **на** signal аз `model.save`.

| Event | Кай | Consumers |
|---|---|---|
| `contractor.created` | Онбординг | audit, analytics |
| `contractor.blacklisted` | Blacklist | notify PM/Procurement, gate таъини нав |
| `contractor_agreement.signed` | Sign | notify, document check |
| `contractor_agreement.completed` | Complete | retention timer set, notify finance |
| `contractor_agreement.terminated` | Terminate | notify, settle prompt |
| `workpackage.submitted` | Акти submit | notify reviewer (PM) |
| `progress.accepted` | Қабул | **accrual posted**, notify finance, rating prompt |
| `progress.rejected` | Рад | notify submitter + defect list |
| `contractor_ledger.accrued` | Accrual | debt recompute, notify |
| `contractor_payment.paid` | Пардохт | ledger post, debt recompute, notify |
| `contractor_payment.reversed` | Сторно | debt recompute, audit |
| `retention.release_due` | `warranty_ends_at` расид (Beat) | notify finance (release пешниҳод) |
| `contractor_document.expiring` / `.expired` | Expiry (Beat) | notify, gate policy (OQ-CT-3) |
| `contractor.rating_updated` | Rating recompute | analytics |

> Realtime (Django Channels): `progress.submitted`/`progress.accepted`/`contractor_payment.paid` метавонанд ба web-dashboard push шаванд.

---

## 14. Validation (Тасдиқ)

- `kind ∈ {company, individual}`; барои `individual` `national_id` (PII) метавонад лозим бошад, барои `company` `legal_name`/`tax_id`.
- `advance_pct`, `retention_pct` ∈ `[0,100]`; `advance_pct + retention_pct ≤ 100`.
- `total_amount`, `planned_amount`, `unit_price`, `amount` ≥ 0; **Decimal**, на float.
- `currency ∈ {TJS, USD}`; ҳамаи accrual/payment-и як Agreement = валютаи Agreement (immutable баъди аввалин accrual).
- `by_volume` → `unit_of_measure`, `planned_quantity`, `unit_price` ҳатмӣ; `planned_amount = planned_quantity × unit_price`.
- `by_milestone` → ҳадди ақал як `Milestone`; Σ`milestone.planned_amount` мувофиқи `total`/`planned_amount`.
- Σ`accepted_quantity` ≤ `planned_quantity` (BR-CT-4), вагарна `progress_exceeds_planned` (магар `allow_overrun`+approval).
- Payment `amount` ≤ `payable_now` (BR-CT-5), магар `kind=advance`.
- State transition танҳо мувофиқи §10; вагарна `409 invalid_state_transition`.
- Rating score ∈ `[1,5]`.
- FK cross-entity ҳамон `company_id` (INV-CO-3): `WorkPackage.property_scope` ва contractor/agreement ҳама як tenant.

---

## 15. Edge cases (Ҳолатҳои канорӣ)

| Case | Рафтор |
|---|---|
| **Change order (тағйири ҳаҷм/нарх баъд аз acceptance)** | WorkPackage-и `accepted` immutable (BR-CT-13). Тағйир = WorkPackage/акти нав ё `adjustment` ledger entry, на edit. |
| **Over-advance (аванс > кори қабулшуда)** | `debt_to_contractor < 0`; пардохти нав блок то offset; аванс аз accrual-ҳои оянда кам карда мешавад (`method=offset`). |
| **Прогресс аз ҳаҷми план зиёд (обмер зиёд)** | `progress_exceeds_planned`; талаби over-run approval ё change order. |
| **Пардохт ба пудратчии blacklisted** | Иҷозат (уҳдадории мавҷуда бояд пардохта шавад), вале **таъини нав** манъ (BR-CT-10); огоҳӣ. |
| **Retention release пеш аз кафолат** | `retention_release_before_warranty` — блок то `warranty_ends_at` (ё override-и тасдиқшуда). |
| **Ҳуҷҷати ҳатмӣ мӯҳлаташ гузашт** | Огоҳӣ; аз рӯи policy (OQ-CT-3) метавонад пардохт/таъинро блок кунад. |
| **Terminate бо WorkPackage-и нотамом** | Иҷозат; кори қабулшудаи то он лаҳза accrual мешавад, боқӣ бекор; retention аз рӯи шартнома. |
| **Валюта: Agreement TJS, кӯшиши accrual USD** | Рад — ҳама сатр = валютаи Agreement (validation). |
| **Ду review-и ҳамзамон дар як прогресс** | `SELECT FOR UPDATE` дар ProgressEntry; аввалин ғолиб, дуюм `409 version_conflict`. |
| **Дукарата submit-и акти айнан як давра** | Огоҳии duplicate (period overlap дар ҳамон WorkPackage); Idempotency-Key дар акти client. |

---

## 16. Failure scenarios (Сенарияҳои нокомӣ)

| Сенария | Таъсир | Mitigation |
|---|---|---|
| **Accrual сабт шуд, вале payment/ledger атомӣ набуд** | Ledger drift, debt нодуруст | Payment + ledger entry дар **як транзаксия** (`SELECT FOR UPDATE` дар balance row); reconciliation job давравӣ. |
| **Дукарата payment (retry/double-click)** | Пардохти такрорӣ, аз лимит гузаштан | `Idempotency-Key` ҳатмӣ дар payment POST. |
| **Balance cache stale баъди reversal** | Debt нодуруст нишон дода мешавад | Invalidate дар ҳар ledger mutation; recompute-и давравӣ (drift guard). |
| **Celery Beat down** (retention release / expiry огоҳӣ) | Огоҳӣ дер, retention озод намешавад | Idempotent catch-up job (аз рӯи сана, на «як бор дар рӯз»); lazy check ҳангоми request; monitoring. |
| **Rating recompute нашуд** | `rating_cached` куҳна | Recompute idempotent + on-read fallback; event-driven recompute. |
| **File upload нотамом (signed URL)** | Ҳуҷҷат бе binary | Metadata `pending` то finalize; orphan cleanup job; authorization пеш аз signing. |
| **Cross-tenant FK (property scope-и ширкати дигар)** | Isolation leak | Composite FK/validation (INV-CO-3); scoped manager. |

---

## 17. Security

> Threat model → [`../08-security/threat-model.md`](../08-security/threat-model.md). Cross-tenant = **CRITICAL**.

- **Tenant isolation:** ҳама entity `company_id`-scoped; lookup аз scoped manager (IDOR prevention); cross-tenant → `404`, на `403` (INV-CO-2 дар [`./companies.md`](./companies.md)).
- **Money integrity (тарафи OUT):** пардохтҳо ба берун — ҳадафи fraud. **Mitigation:** immutable ledger + сторно; **separation of duties** (submit ≠ review; create payment ≠ approve payment, BR-CT-8); approval threshold; audit-и вазнин бо `reason`.
- **Fake progress / inflated обмер:** касе прогрессро submit ва худаш accept кунад → accrual сохта. **Mitigation:** SoD дар service layer (submitter ≠ reviewer); quality inspection бо `inspected_by` ҷудо; audit.
- **PII:** `national_id`, `bank_details`, `passport` ҳуҷҷатҳо — маълумоти ҳассос. Дастрасӣ бо permission; encryption-at-rest (Assumption); маскировка дар log/API-и умумӣ; ниг. [`../08-security/threat-model.md`](../08-security/threat-model.md).
- **File security:** private bucket + signed URL; authorization **пеш аз** signing; `file.company_id == current_company`; virus scan = recommended/future ([`../08-security/file-security.md`](../08-security/file-security.md)).
- **Approval bypass:** payment `> threshold` бе `approved_by` → блоки server-side (на танҳо UI); клиент ҳеҷ гоҳ enforcement нест.
- **RBAC:** permission codes §11; platform (Super Admin) ба ин домен дахл надорад — ин tenant-scoped operations аст.

---

## 18. Audit

> Append-only `audit_log`, глобалӣ → [`../08-security/audit-logging.md`](./audit.md).

Ҳамаи амалҳо бо: `actor, company, branch, role, action, entity_type, entity_id, old, new, reason, request_id, ip, user_agent, ts, source`:

- Contractor create/update/**blacklist** (`reason` ҳатмӣ).
- Agreement sign/suspend/terminate/complete/close (`reason` барои terminate).
- Progress submit/**review** (accept/reject) — актор ва verdict.
- **Ledger entry** ва **payment** ҳама (accrual/advance/payment/retention/penalty/**reversal**) — `reason` ҳатмӣ барои reversal/penalty/adjustment.
- Payment approve.
- Rating event, document add/remove.

> **Immutable / ledger-like:** payment ва ledger entry edit намешаванд — ислоҳ = **reversal (сторно)** + сатри нав (BR-CT-7, [`../05-data/invariants.md`](../05-data/invariants.md)).

---

## 19. Performance

- **Balance/debt hot path:** ҳисоби `Σ ledger` дар ҳар намоиши пудратчӣ гарон. **Mitigation:** materialized/denormalized `contractor_balance` (payable/paid/retention) бо `SELECT FOR UPDATE` ҳангоми mutation; recompute-и давравӣ барои drift.
- **Indexing:** ҳама ҷадвал `(company_id, …)` пешбар. Муҳим: `ContractorLedgerEntry (company_id, contractor_id, posted_at)`; `ProgressEntry (company_id, work_package_id, status)`; `ContractorDocument (company_id, expires_at)` барои Beat scan; `WorkPackage (company_id, agreement_id, status)`.
- **Rating:** `rating_cached` пеш-ҳисоб; recompute event-driven, на дар ҳар read.
- **Aging report:** query-и вазнин → материализатсия/кэши давравӣ ([`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)).
- **N+1:** `select_related("contractor","agreement")`, `prefetch_related("specializations","documents")` дар listing.
- **Trade-off (shared schema):** noisy neighbor — index-и дуруст + statement timeout ([`./companies.md`](./companies.md) §16).

---

## 20. Testing

- **State machines:** ҳар transition-и иҷозатдодашуда/радшуда (Contractor, Agreement, WorkPackage, ProgressEntry, Payment).
- **Accrual gate (BR-CT-3):** прогресси `rejected`/`under_review` → **ҳеҷ accrual**; танҳо `accepted` charge мезанад.
- **Balance/debt:** accrual − retention − penalty − payment = debt дуруст; over-advance → манфӣ; сторно баланс барқарор мекунад.
- **Retention:** hold дар ҳар accrual; release танҳо баъди `warranty_ends_at`; `retention_release_before_warranty` блок.
- **Payment guard:** `amount > payable_now` → `payment_exceeds_balance` (магар advance); idempotency дукарата → як натиҷа.
- **Approval/SoD:** payment `> threshold` бе approve → блок; submitter = reviewer → рад.
- **Overrun (BR-CT-4):** Σ accepted > planned → `progress_exceeds_planned`.
- **Multi-tenancy:** tenant A наметавонад пудратчӣ/ledger/ҳуҷҷати B-ро бинад/тағйир диҳад (404); FK cross-tenant рад.
- **Money:** ҳама Decimal; валютаи омехта дар як Agreement рад.
- **Concurrency:** ду review/payment ҳамзамон → `SELECT FOR UPDATE`, дуюм `409`.
- **Document expiry:** Beat огоҳӣ; gate policy (OQ-CT-3).

---

## 21. Risks (Хатарҳо)

| Risk | Severity | Mitigation |
|---|---|---|
| **Fraud дар money-OUT** (fake progress/inflated обмер/self-approval) | **High** | SoD (submit≠review, create≠approve), approval threshold, immutable ledger+сторно, audit, quality inspection ҷудо |
| Ledger drift (accrual/payment ғайриатомӣ) | High | Транзаксияи ягона + row-lock, reconciliation job |
| Cross-tenant leak | **CRITICAL** | Scoped manager, fail-closed context, 404-not-403, isolation tests |
| PII leak (bank/passport/national_id) | High | Permission-gate, encryption-at-rest, log masking, signed URL |
| Retention фаромӯш/дер озод | Med | Beat catch-up + on-read fallback + notification |
| Balance cache stale | Med | Invalidate дар mutation + recompute давравӣ |
| Scope creep ба procurement/BIM/payroll | Med | Scope §2 қатъӣ; future алоҳида ([`../13-future/future-features.md`](../00-vision/scope.md)) |
| Rating manipulation (як актор бисёр rating) | Low/Med | `rated_by` audit, вазн/ограничение per actor (future), derived-only |

**Decision D-CT-3 — Contractor money = accounts-payable ledger ҷудо аз customer receivable.**
- *Rationale:* тарафҳои муқобил (OUT vs IN), permission/фрод-профил/воронкаи гуногун; омехтан хатари амниятӣ ва ошуфтагии домен.
- *Trade-off:* ду ledger/модели монанд (такрори қисман).
- *Risk:* нофаҳмӣ дар ҳисоботи ягонаи молиявӣ. *Mitigation:* ҳарду ба ҳамон money-invariant риоя; consolidated report (future).
- *Alternative (рад):* як ledger-и умумӣ бо аломат — permission/audit-ро печида ва хатарнок мекунад.

**Decision D-CT-5 — Rating derived (event-source), на mutable field.**
- *Rationale:* шаффофият, аудит, зидди дастӣ-дасткорӣ; таърих нигоҳ дошта мешавад.
- *Trade-off:* recompute + cache лозим.
- *Risk:* recompute нашуд → cache куҳна. *Mitigation:* on-read fallback + event-driven.
- *Alternative (рад):* майдони `rating` дастӣ — ба осонӣ дасткорӣ ва беаудит.

**Decision D-CT-6 — Specialization = company-scoped каталог бо seed-и глобалӣ.**
- *Rationale:* ҳар Company метавонад таксономияи худро танзим кунад; seed старт медиҳад.
- *Trade-off:* cross-tenant benchmarking мушкил (специализацияҳо як хел нестанд).
- *Risk:* фрагментатсия. *Mitigation:* `code` стандартӣ дар seed; benchmarking = future/Ecosystem.
- *Alternative (рад):* каталоги сахти глобалӣ — камчандир барои бозорҳои гуногун.

---

## 22. Open questions (такрор барои қулайӣ)

Манбаи расмӣ → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md):
- **OQ-CT-1** — Accrual: measured quantity ё percent-of-completion?
- **OQ-CT-2** — Формати `tax_id` барои пудратчии TJ.
- **OQ-CT-3** — Ҳуҷҷати ҳатмии мӯҳлаташ гузашта: hard gate ё warning?
- **OQ-CT-4** — Retention release: автоматӣ ё дастӣ бо тасдиқ?
- **OQ-CT-5** — WorkPackage байни якчанд contractor (joint venture)?
- **OQ-CT-6** — Rating public/cross-tenant benchmarking?
- **OQ-CT-7** — Numbering scope (company/branch/project).
- **OQ-CT-8** — Contractor portal (пудратчӣ ҳамчун корбар) — кай ва бо кадом дастрасӣ? (Assumption: MVP-и Operations надорад.)

---

## 23. Acceptance criteria (Меъёрҳои қабул)

- [ ] Модели `Contractor`, `Specialization`, `ContractorAgreement`, `WorkPackage`, `ProgressEntry`, `QualityInspection`/`Defect`, `ContractorLedgerEntry`, `ContractorPayment`, `RatingEvent`, `ContractorDocument` бо `company_id NOT NULL`, `row_version` ва constraint-ҳои §14.
- [ ] Contractor ↔ Client/Customer/Company **entity-ҳои ҷудогона**; фарқ дар код ва API нигоҳ дошта мешавад.
- [ ] Payment basis (§8) дар WorkPackage; accrual engine ҳар basis-ро дуруст ҳисоб мекунад.
- [ ] **Accrual танҳо аз ProgressEntry-и `accepted`** (BR-CT-3); прогресси радшуда charge намезанад.
- [ ] Debt/balance аз immutable ledger ҳисоб мешавад; retention hold/release дуруст; сторно баланс барқарор мекунад.
- [ ] Payment guard: `> payable_now` → `payment_exceeds_balance` (магар advance); Idempotency-Key дукарата пардохт намекунад.
- [ ] Approval threshold + SoD (submit≠review, create≠approve) server-side enforced.
- [ ] Rating **derived** (event-source); `rating_cached` recompute; manual edit манъ.
- [ ] Ҳуҷҷат бо expiry; Beat огоҳӣ; file — private bucket + signed URL, authorization пеш аз signing.
- [ ] Ҳама money = Decimal, currency-aware, ledger immutable, сторно; валютаи омехта дар як Agreement рад.
- [ ] Multi-tenancy: cross-tenant read/write → `404`; FK same-tenant.
- [ ] Ҳама амал (§18) ба `audit_log` бо `reason` (blacklist/terminate/reverse/penalty).

---

## Related documents
- Терминология: [`../GLOSSARY.md`](../GLOSSARY.md)
- Қарорҳо/ADR: [`../DECISIONS.md`](../DECISIONS.md), [`../14-decisions/`](../14-decisions/), [`../14-decisions/ADR-0005-money-decimal-ledger.md`](../14-decisions/ADR-010-audit-log.md)
- Фарзияҳо/Саволҳо: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md), [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
- Domain-ҳои алоқаманд: [`./companies.md`](./companies.md), [`./properties.md`](./properties.md), [`./accounts-memberships.md`](./accounts-memberships.md), [`./clients.md`](./clients.md), [`./crm.md`](./crm.md), [`./contracts.md`](./contracts.md), [`./subscriptions.md`](./subscriptions.md)
- Нақшҳо/иҷозатҳо/қоидаҳо: [`../02-product/user-roles.md`](../02-product/user-roles.md), [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md), [`../02-product/business-rules.md`](../02-product/business-rules.md)
- Data: [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md), [`../05-data/status-transitions.md`](../05-data/status-transitions.md), [`../05-data/invariants.md`](../05-data/invariants.md)
- API/errors/events: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md), [`../06-api/errors.md`](../06-api/errors.md), [`../06-api/api-conventions.md`](../06-api/api-principles.md), [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md), [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Security/audit: [`../08-security/threat-model.md`](../08-security/threat-model.md), [`../08-security/file-security.md`](../08-security/file-security.md), [`../08-security/audit-logging.md`](./audit.md)
- Notifications/Reports: [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md), [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)
- Future scope: [`../13-future/future-features.md`](../00-vision/scope.md)
