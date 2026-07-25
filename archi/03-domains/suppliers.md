# Domain: Suppliers — Таъминкунандагон (профил, каталог/масолеҳ, quotes, rating, қарз, ҳуҷҷат, контактҳо)

> Domain package: `suppliers` (Django app). Layer: **Operations-phase domain** (домени фазаи баъд аз MVP). Дар код «Supplier», дар матн «таъминкунанда».
>
> **Marҳила (важно):** Ин домен **дар MVP (Phase 1 = BuildHub Core) НЕСТ.** Supplier дар [../GLOSSARY.md](../GLOSSARY.md) бо тег `[Later]` (фазаи **Operations**) сабт шудааст. Қисми **marketplace/ecosystem** (шабакаи ягонаи таъминкунандагон байни ширкатҳо) боз ҳам дертар — фазаи **Ecosystem** аст (ниг. §4, §21). Ин ҳуҷҷат модели доменро **пешакӣ** тарҳрезӣ мекунад, то ҳангоми расидан ба Operations сохтмон бе шикастани қарорҳои архитектурӣ оғоз шавад, ва то **сарҳади ecosystem** аз ҳозир тоза кашида шавад.
>
> Матни асосӣ — тоҷикӣ. Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст.

Ҳуҷҷатҳои алоқаманд:
- Терминология → [../GLOSSARY.md](../GLOSSARY.md) (боби 7 «Анбор ва таъминот»: Supplier, Contractor, RFQ, PurchaseOrder, GoodsReceipt, StockMovement)
- Домени Company/Tenant → [./companies.md](./companies.md) · Client (буён/AR фарқ) → [./clients.md](./clients.md)
- Процемент/харид (future) → [./procurement.md](./procurement.md) · Анбор (future) → [./warehouse.md](./warehouses-inventory.md) · Материалҳо/номенклатура (future) → [./materials.md](./warehouses-inventory.md) · Contractors (future) → [./contractors.md](./contractors.md)
- Пул/ledger-и харидор (AR, барои муқоиса) → [./payments.md](./payments.md)
- Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · Multi-tenancy → [../04-architecture/multi-tenancy.md](../04-architecture/multi-tenancy.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Reports → [../02-product/reports-catalog.md](../02-product/reports-catalog.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md) · ADR → [../14-decisions/](../14-decisions/)

---

## 1. Purpose (Мақсад)

Домени **Supplier** реестри **таъминкунандагони мол/масолеҳ (поставщики)**-и як ширкатро (Company/Tenant) ҳамчун сабти доимӣ нигоҳ медорад ва онро ба раванди харид (procurement) ва молия (accounts payable — қарзи мо ба таъминкунанда) мепайвандад. Supplier дар procurement ҳамон нақшеро дорад, ки Client дар фурӯш — тарафи муқобил, вале дар **самти харид (buy-side)**.

Ин домен ҷавобгар аст барои:
- **Supplier profile** — сабти таъминкунанда ҳамчун ташкилот/ИП/шахс бо реквизитҳо, категория, шартҳои пардохт ва масъул.
- **Catalog / materials** — рӯйхати мол/масолеҳе, ки таъминкунанда пешниҳод мекунад (бо нарх, воҳиди ченак, lead time), пайваст ба номенклатураи умумӣ (Material master).
- **Quotes history** — таърихи нархномаҳо (коммерческое предложение / прайс) аз таъминкунанда, аксаран дар доираи RFQ; барои муқоиса ва таҳлили динамикаи нарх.
- **Performance / rating** — баҳодиҳии таъминкунанда (сари вақт супоридан, сифат, нарх, коммуникатсия) — ҳам derived аз факти PurchaseOrder/GoodsReceipt, ҳам дастӣ.
- **Debt (accounts payable)** — қарзи ширкат ба таъминкунанда ҳамчун **ledger-и immutable** (invoice+ / payment−); баланс derived, на майдони дастӣ.
- **Documents** — шартнома, прайс-лист, сертификат/литсензия, реквизити бонкӣ — metadata дар Postgres, binary дар object storage.
- **Contacts** — шахсони тамос ва каналҳои алоқа (телефон/email/messenger/address).

Ин домен **ҷавобгар нест** барои:
- Худи раванди харид — PurchaseRequest → RFQ → PurchaseOrder → GoodsReceipt (→ [./procurement.md](./procurement.md), future). Supplier танҳо **тарафи** ин ҳуҷҷатҳост.
- Ҳаракати анбор/захира (StockMovement) → [./warehouse.md](./warehouses-inventory.md).
- **Contractor (пудратчӣ)** — касе ки **кор** иҷро мекунад, на мол медиҳад (→ [./contractors.md](./contractors.md)). Supplier ≠ Contractor (ниг. §4).
- Пардохти **харидор** (AR — Client ба ширкат) → [./payments.md](./payments.md). Ин ҷо AP (ширкат ба таъминкунанда) — ledger-и алоҳида.

---

## 2. Scope (Доира)

> **Ҳама чизи ин домен post-MVP аст.** Ҷадвали зер scope-ро дар дохили фазаҳо ҷудо мекунад, на «MVP vs future».

**Operations phase — in scope (пешниҳоди ин домен):**
- Supplier CRUD бо tenant isolation (`company_id`) — реестри хусусии ҳар ширкат.
- SupplierContact (шахсони тамос) + SupplierContactChannel (телефон/email/…).
- SupplierCatalogItem — мол/масолеҳ бо нарх/воҳид/lead time, пайваст ба Material (агар materials domain фаъол бошад) ё free-form.
- SupplierQuote + SupplierQuoteLine — таърихи нархномаҳо (аз RFQ ё дастӣ ворид).
- SupplierDocument — ҳуҷҷат/файл (private bucket + signed URL).
- Supplier AP ledger (`SupplierLedgerEntry`) + баланси qarz (derived), currency-aware, immutable, reversal (сторно).
- SupplierRating — баҳо (derived metrics + manual review), read model.
- Status lifecycle (DRAFT → ACTIVE → ON_HOLD/BLACKLISTED/ARCHIVED).
- Excel import/export-и реестри таъминкунандагон.

**Ecosystem phase — out of scope (сарҳади оянда, §4 ва §21):**
- **Marketplace** — шабакаи cross-tenant, ки таъминкунанда аккаунти худро дорад, каталоги ягона нашр мекунад ва RFQ аз якчанд ширкатро мегирад.
- Global SupplierProfile (таъминкунанда худ profile-и худро идора мекунад).
- Rating-и cross-tenant (баҳои ҷамъшуда аз ҳама ширкатҳо) — **қатъан НЕ дар Operations** (tenant isolation, §14).
- Онлайн-заказ/e-procurement байни платформаҳо, интегратсияи EDI/1C, tender platform.

**Ҳамеша берун аз ин домен:**
- Худи procurement workflow, анбор, contractor management (домени ҷудогона).
- Double-entry accounting-и пурра (муҳосибаи пурра — NOT IN MVP, ниг. [../GLOSSARY.md](../GLOSSARY.md) «Ledger»).

---

## 3. Actors (Иштирокчиён)

Манбаи расмии нақшҳо → [../02-product/user-roles.md](../02-product/user-roles.md).

| Actor | Кӣ | Муносибат бо Supplier |
|---|---|---|
| Procurement manager (снабженец) | корманди харид | `create`/`update`/`view`, RFQ, quote ворид, catalog нигоҳдорӣ |
| Procurement head / Branch manager | роҳбари харид/филиал | `view` дар branch, blacklist, тасдиқи шарти пардохт |
| Accountant / AP (бухгалтер) | молия — қарзи AP | сабти invoice/пардохт дар ledger, санҷиши баланс, reversal |
| Warehouse keeper (кладовщик) | анбор | GoodsReceipt месозад → rating-и «сифат/миқдор» -ро таъмин мекунад (тавассути procurement) |
| Company admin | админи ширкат (Tenant) | ҳама амалҳо дар доираи company |
| Super-admin (platform) | оператори платформа | **фақат** metadata/support; бидуни дастрасии контенти tenant бе сабаб (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)) |
| System (Celery/Beat/import) | derived rating recompute, ledger balance, Excel import, event handler | тавассути service layer |
| **Supplier (ecosystem, future)** | худи таъминкунанда | **Ҳоло НЕ.** Дар Operations Supplier login надорад — объекти дохилист. Login/self-service танҳо дар фазаи Ecosystem (§4). |

> **Муҳим:** дар Operations phase Supplier **як объекти CRM-и харид** аст, на корбар. Ин ба Client монанд аст (Client login надорад; Customer дорад). «Supplier login» = танҳо ecosystem, ва он ба модели дигар (global SupplierAccount) меафтад.

---

## 4. Definitions & Ecosystem boundary (Таърифҳо ва сарҳади экосистема)

### 4.1 Терминҳои калидӣ

| Термин | Моҳият | Домен/файл |
|---|---|---|
| **Supplier (таъминкунанда)** | ташкилот/шахсе, ки **мол/масолеҳ** мефурӯшад; тарафи RFQ/PurchaseOrder | **ин ҳуҷҷат** |
| **Contractor (пудратчӣ)** | касе, ки **кор** иҷро мекунад (сохтмон, монтаж) | [./contractors.md](./contractors.md) (future) |
| **Material (номенклатура)** | воҳиди феҳристии мол (цемент М400, арматура Ø12…) — master data | [./materials.md](./warehouses-inventory.md) (future) |
| **SupplierCatalogItem** | мол дар прайси **як** таъминкунанда бо нарх/воҳид/lead time | ин ҳуҷҷат, §5.3 |
| **Quote (нархнома)** | таклифи нархи таъминкунанда, аксар ҷавоб ба RFQ | ин ҳуҷҷат, §5.4 |
| **AP debt (кредиторская задолженность)** | қарзи ширкат **ба** таъминкунанда | ин ҳуҷҷат, §5.6 |

> **Supplier ≠ Contractor** (қатъӣ, аз GLOSSARY): Supplier **мол** медиҳад; Contractor **кор** иҷро мекунад. Дар код онҳо метавонанд навъҳои як base-и `Counterparty`/`Partner` бошанд (ниг. Decision §5.1 + Open Q O-SUP-1 ↔ GLOSSARY Q-016). Ин ҳуҷҷат Supplier-ро аниқ модел мекунад ва `Counterparty` base-ро танҳо ҳамчун вариант қайд мекунад.
>
> **Supplier ≠ Client:** Client тарафи **фурӯш** (мо ба ӯ мефурӯшем → AR); Supplier тарафи **харид** (мо аз ӯ мехарем → AP). Ledger-и алоҳида, самти муқобил.

### 4.2 Сарҳади экосистема (ДУ модели ҷудогона — HARD BOUNDARY)

Ин муҳимтарин қарори архитектурии ин домен аст. Ду мафҳумро **ҳеҷ гоҳ** ба як модел омехта накунед:

| | **Internal Supplier** (Operations, ин ҳуҷҷат) | **Ecosystem Supplier / Marketplace** (future) |
|---|---|---|
| Соҳиб | як **Company** (tenant) | худи **таъминкунанда** (аккаунти global) |
| Scope | `company_id` — **tenant-private** | cross-tenant, платформавӣ |
| Дедупликация | НЕ байни ширкатҳо (ҳар ширкат сабти худ) | як profile-и ягона |
| Каталог | дастӣ аз ҷониби снабженец ворид | худи таъминкунанда нашр мекунад |
| Rating | танҳо аз таҷрибаи **ҳамин** ширкат | ҷамъшуда (aggregated) аз бисёр ширкат |
| Login | НЕ (объект) | ҲА (SupplierAccount, self-service) |
| RFQ | дохили ширкат ба supplier-и худ | broadcast ба шабака |

**Қоидаҳои ҳозира (то ecosystem нарасидааст) — то cross-tenant leak тасодуфан сохта нашавад:**
- Модели `Supplier` **ҳамеша** `company_id` дорад ва аз tenant-scoped base manager мегузарад. Ҳамон таъминкунандаи воқеӣ дар 10 ширкат = 10 сатри мустақил. Ин **қасдан** аст (isolation > дедупликатсия).
- Rating/quotes/debt **танҳо** дар доираи як ширкат ҳисоб мешаванд. **Ҳеҷ query** набояд rating-ро аз чанд tenant ҷамъ кунад.
- Барои пайванди ояндаи ecosystem, майдони **nullable `ecosystem_ref`** (UUID/slug-и global) захира мешавад — ҳоло ҳамеша `null`, вале schema тайёр. Ин link мешавад, на merge.
- Ҳеҷ endpoint-и Operations набояд ба таъминкунанда дастрасии берунӣ диҳад (Supplier login нест).

> **Decision — ду bounded context-и ҷудогона (internal vs ecosystem).**
> - Rationale: tenant isolation қоидаи CRITICAL аст ([../08-security/threat-model.md](../08-security/threat-model.md)). Каталог/rating/qarz-и як ширкат набояд ба ширкати дигар дида шавад. Marketplace табиатан cross-tenant аст → ба контексти ҷудогона мансуб.
> - Trade-off: маълумоти такрорӣ (ҳар ширкат supplier-и худро сабт мекунад); дедупликатсияи глобалӣ нест.
> - Risk: агар ecosystem дертар модели internal-ро «васеъ» кунад ва tenant scope-ро суст созад → cross-tenant leak. Коҳиш: ecosystem = модели нав + link, **на** тағйири `Supplier`.
> - Alternative (рад дар ин марҳила): аз ҳозир global shared supplier сохтан — tenant isolation-ро мешиканад ва MVP/Operations-ро мураккаб мекунад бе фоидаи наздик.

---

## 5. Data model

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id` дорад (tenant scope). ID = UUID. Money = **Decimal, currency-aware (TJS default, USD)**, НЕ float. Optimistic locking = `row_version`. Каталоги пурра → [../05-data/entity-catalog.md](../05-data/entity-catalog.md).

### 5.1 `Supplier` (jadval: `sup_supplier`)

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope; index; **ҳамеша** дар filter |
| `branch_id` | FK→Branch | ҳа | филиали масъул (scope) |
| `code` | varchar(32) | ҳа | рамзи дохилии ширкат; unique per `company_id` агар пур |
| `supplier_kind` | enum `SupplierKind` | не | `LEGAL_ENTITY` \| `SOLE_PROPRIETOR` \| `INDIVIDUAL` — immutable баъди сабт (§12) |
| `supply_type` | enum `SupplyType` | не | `MATERIAL` \| `EQUIPMENT` \| `SERVICE` \| `MIXED` |
| `status` | enum `SupplierStatus` | не | §7; default `DRAFT` |
| `display_name` | varchar(255) | не | derived: LEGAL→`short_name`, else FIO; барои ҷустуҷӯ/намоиш |
| `legal_name` | varchar(255) | ҳа | номи расмӣ (required агар `LEGAL_ENTITY`, §11) |
| `short_name` | varchar(255) | ҳа | номи кӯтоҳ/бренд |
| `tax_id` (ИНН) | varchar(32) | ҳа | unique per `company_id` агар пур (§11); дедупликатсия |
| `registration_number` (ОГРН/ЕИН) | varchar(64) | ҳа | |
| `categories` | text[] / M2M | ҳа | категорияи мол (цемент, металл, отделка…) — segmentation |
| `default_currency` | char(3) | не | `TJS` (default) \| `USD`; валюти асосии кор бо ин supplier |
| `payment_terms` | enum `PaymentTerms` | ҳа | `PREPAY` \| `ON_DELIVERY` \| `NET_7` \| `NET_15` \| `NET_30` \| `CUSTOM` |
| `credit_limit` | Decimal(14,2) | ҳа | ҳадди қарзи иҷозатшуда (0/null = бе лимит); currency = `default_currency` |
| `bank_details` | JSONB | ҳа | реквизити бонкӣ (account, bank, MFO); ниг. §14 (ҳассос) |
| `rating_cache` | Decimal(3,2) | ҳа | derived rating (0.00–5.00), cache; манбаъ §5.7 |
| `assigned_manager_id` | FK→User | ҳа | снабженеци масъул |
| `ecosystem_ref` | varchar(64) | ҳа | **ҳоло ҳамеша null**; link-и ояндаи marketplace (§4.2) |
| `notes` | text | ҳа | эзоҳи озод |
| `row_version` | int | не | optimistic locking |
| `created_at` / `updated_at` | timestamptz | не | |
| `created_by` / `updated_by` | FK→User | ҳа | (null барои import/system) |

> **Decision — Supplier модели алоҳида, вале schema бо Contractor якхела (эҳтимолан `Counterparty` base).**
> - Rationale: Supplier ва Contractor майдонҳои муштарак доранд (реквизит, контакт, ҳуҷҷат, rating, AP). Base-и умумӣ такрори кодро кам мекунад.
> - Trade-off: base-и полиморфӣ query-ро каме мураккаб мекунад; хатари «омехтани» ду мафҳум.
> - Risk: агар як сатр ҳам Supplier ҳам Contractor шавад (нақши дугона) → номуайянӣ дар rating/ledger. Коҳиш: `supply_type`/role-и равшан + Open Q O-SUP-1.
> - Alternative (рад ҳоло): ду модели тамоман ҷудо бе base — такрори зиёд; ё як модели «Partner» бо ҳама нақшҳо — хеле умумӣ.

### 5.2 `SupplierContact` (jadval: `sup_supplier_contact`) — шахсони тамос

Як Supplier → 0..N шахси тамос (менеҷер, бухгалтер, склад).

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `supplier_id` | FK→Supplier | index |
| `full_name` | varchar | required |
| `position` (лавозим) | varchar | «менеҷери фурӯш», «бухгалтер» |
| `phone` / `email` | varchar | normalized (E.164 барои phone) |
| `is_primary` | bool | **фақат яке** per supplier (partial unique, §11) |
| `notes` | varchar | |

### 5.3 `SupplierCatalogItem` (jadval: `sup_catalog_item`) — каталог/масолеҳ

Мол/масолеҳ дар прайси **ин** таъминкунанда. Пайваст ба `Material` (номенклатураи умумӣ) агар materials domain фаъол; вагарна free-form.

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `supplier_id` | FK→Supplier | index |
| `material_id` | FK→Material | ҳа — null агар free-form (номенклатура ҳанӯз нест) |
| `name` | varchar | номи мол дар прайси supplier (масалан «Цемент М400 50кг») |
| `sku_supplier` (артикул) | varchar | коди supplier |
| `unit` | enum `MaterialUnit` | воҳиди ченак (§5.8) |
| `last_price` | Decimal(14,4) | охирин нархи маълум per unit |
| `price_currency` | char(3) | `TJS`\|`USD` |
| `price_valid_until` | date | муҳлати эътибори нарх (агар маълум) |
| `lead_time_days` | smallint | мӯҳлати таҳвил (срок поставки), рӯз |
| `min_order_qty` | Decimal(14,3) | ҳадди ақали фармоиш |
| `is_active` | bool | дар прайси ҷорӣ ҳаст? |
| `updated_at` | timestamptz | |

> `last_price` = кэши охирин нарх (аз quote-и охирин ё воридоти дастӣ). Таърихи пурраи нарх дар `SupplierQuoteLine` (§5.4) ё дар `MaterialPriceHistory` (future, materials domain). **`last_price` силсилаи вақтро иваз намекунад** — танҳо намоиши тез.

### 5.4 `SupplierQuote` + `SupplierQuoteLine` — quotes history (таърихи нархнома)

Нархномаи (коммерческое предложение / прайс) як таъминкунанда, аксаран ҷавоб ба RFQ (→ [./procurement.md](./procurement.md)). Manbai таърихи нарх ва муқоиса.

**`SupplierQuote` (jadval: `sup_quote`):**

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `supplier_id` | FK→Supplier | index |
| `rfq_id` | FK→RFQ | ҳа — null агар quote дастӣ (бе RFQ) |
| `quote_number` | varchar | рақами нархномаи supplier (agar dodaast) |
| `status` | enum `QuoteStatus` | §7.2 |
| `currency` | char(3) | `TJS`\|`USD` — валюти quote |
| `total_amount` | Decimal(14,2) | derived аз lineҳо (snapshot ҳангоми қабул) |
| `valid_until` | date | муҳлати эътибори quote |
| `received_at` | timestamptz | санаи гирифтани quote |
| `document_id` | FK→SupplierDocument | ҳа — файли аслии PDF/Excel |
| `notes` | text | |
| `row_version` | int | |
| `created_at` | timestamptz | |

**`SupplierQuoteLine` (jadval: `sup_quote_line`):**

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `quote_id` | FK→SupplierQuote | index |
| `material_id` | FK→Material | ҳа |
| `line_name` | varchar | номи мол дар quote |
| `unit` | enum `MaterialUnit` | |
| `qty` | Decimal(14,3) | миқдор (агар quote барои миқдори мушаххас) |
| `unit_price` | Decimal(14,4) | нарх per unit |
| `line_total` | Decimal(14,2) | `qty * unit_price` (санҷиш дар serializer) |
| `lead_time_days` | smallint | мӯҳлати таҳвили ин line |

> **Immutable snapshot:** quote-и `RECEIVED`/`SELECTED` баъди қабул **таҳрир намешавад** (он санади таърихист). Тағйир = quote-и нав (revision). Ин барои муқоисаи одилона ва audit-и tender муҳим аст. Ниг. §14, [../05-data/invariants.md](../05-data/invariants.md).

### 5.5 `SupplierDocument` (jadval: `sup_document`) — ҳуҷҷатҳо

Як Supplier → 0..N ҳуҷҷат. Binary дар object storage (MinIO/S3), metadata дар Postgres. Private bucket + signed URL; **authorization ПЕШ аз signing** (§14).

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `supplier_id` | FK→Supplier | |
| `doc_type` | enum `SupplierDocType` | §5.8 |
| `title` | varchar | |
| `file_id` | FK→FileObject | private bucket (ниг. GLOSSARY «Document») |
| `issued_date` / `expiry_date` | date | ҳа; validation `expiry > issued` (§11) |
| `is_verified` | bool | санҷиши дастии back-office |
| `uploaded_by` | FK→User | |
| `created_at` | timestamptz | |

### 5.6 `SupplierLedgerEntry` (jadval: `sup_ledger_entry`) — AP / debt (immutable)

Дафтари **append-only** -и қарзи AP (кредиторская задолженность). Ба принсипи Payment/ledger дар shared context мутобиқ: **immutable, ledger-like; ислоҳ = reversal (сторно), НЕ таҳрири хомӯш**. Баланс = ҳосили ҷамъ, майдони дастӣ нест.

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `supplier_id` | FK→Supplier | index |
| `entry_type` | enum `LedgerEntryType` | §5.8 |
| `direction` | enum | `CREDIT` (қарз зиёд, мо қарздор) \| `DEBIT` (қарз кам) — derived аз `entry_type` |
| `amount` | Decimal(14,2) | **>0 ҳамеша**; самт бо `direction` |
| `currency` | char(3) | `TJS`\|`USD` |
| `source_type` / `source_id` | varchar / UUID | пайванди полиморфӣ: `PurchaseInvoice`, `SupplierPayment`, `GoodsReceipt`, manual |
| `reverses_entry_id` | FK→self | ҳа — агар reversal (сторно), сатри аслӣ |
| `reason` | varchar | ҳатмӣ барои reversal/adjustment |
| `occurred_at` | timestamptz | санаи амали молиявӣ |
| `recorded_by` | FK→User | бухгалтер |
| `created_at` | timestamptz | |

> **Баланси qarz** барои як supplier дар як валюта:
> `balance = Σ(CREDIT.amount) − Σ(DEBIT.amount)` (танҳо сатрҳои company + supplier + currency).
> `balance > 0` → мо ба supplier қарздорем. Multi-currency: баланс **per currency** ҷудо (омехта накунед; конвертатсия = future, §12).

> **Decision — AP debt = immutable ledger, на майдони `balance` дар Supplier.**
> - Rationale: мутобиқи money rule-и умумӣ (Payment/stock immutable, ledger-like). Таърих ва audit пурра; race-и lost update нест.
> - Trade-off: баланс derived → cache/counter лозим барои performance (§16).
> - Risk: cache drift. Коҳиш: recompute job + invariant test.
> - Alternative (рад): майдони мутатсияшавандаи `balance` — lost update, аудити заиф, зидди ledger rule.

### 5.7 `SupplierRating` (jadval: `sup_rating`) — performance / rating (read model)

Баҳодиҳии таъминкунанда — **ҳам derived** (аз факти PurchaseOrder/GoodsReceipt) **ҳам manual** (баррасии дастӣ). Read model/projection; recompute тавассути Celery.

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `supplier_id` | FK→Supplier | unique per (company, supplier, period) |
| `period` | varchar | `ALL_TIME` ё `YYYY-Qn`/`YYYY-MM` (агрегатсияи давравӣ) |
| `on_time_rate` | Decimal(5,2) | % таҳвили сари вақт (аз PO due vs GoodsReceipt date) |
| `quality_rate` | Decimal(5,2) | % қабулшуда (accepted qty / received qty) аз GoodsReceipt |
| `price_score` | Decimal(3,2) | рақобатпазирии нарх (аз муқоисаи quote дар RFQ) |
| `communication_score` | Decimal(3,2) | баҳои дастӣ (0–5) |
| `overall_rating` | Decimal(3,2) | вазншудаи маҷмӯӣ (0.00–5.00) → cache ба `Supplier.rating_cache` |
| `orders_count` | int | шумораи PO-и ба ҳисоб гирифташуда |
| `computed_at` | timestamptz | |

> **Формула (намунавӣ, вазн дар config-и ширкат):**
> `overall = w1·on_time + w2·quality + w3·price + w4·communication`, вазнҳо summ=1.
> Вазнҳо ва formula-и дақиқ = Open Q O-SUP-3 (қарори маҳсулот). Derived metrics **read-only**; `communication_score` ягона дастист.

### 5.8 Enums (ҷамъбаст)

```
SupplierKind    = LEGAL_ENTITY | SOLE_PROPRIETOR | INDIVIDUAL
SupplyType      = MATERIAL | EQUIPMENT | SERVICE | MIXED
SupplierStatus  = DRAFT | ACTIVE | ON_HOLD | BLACKLISTED | ARCHIVED
PaymentTerms    = PREPAY | ON_DELIVERY | NET_7 | NET_15 | NET_30 | CUSTOM
QuoteStatus     = DRAFT | RECEIVED | SELECTED | REJECTED | EXPIRED
LedgerEntryType = OPENING_BALANCE | PURCHASE_INVOICE | SUPPLIER_PAYMENT
                | CREDIT_NOTE | DEBIT_NOTE | ADJUSTMENT | REVERSAL
MaterialUnit    = PCS | SET | KG | TON | GRAM | M | M2 | M3
                | LITER | BAG | ROLL | PALLET | HOUR | OTHER
SupplierDocType = CONTRACT | PRICE_LIST | COMMERCIAL_OFFER | INVOICE
                | CERTIFICATE | QUALITY_CERT | LICENSE | TAX_CERT
                | BANK_DETAILS | OTHER
RatingDimension = ON_TIME | QUALITY | PRICE | COMMUNICATION | COMPLIANCE
```

Каталоги ягонаи status → [../05-data/status-transitions.md](../05-data/status-transitions.md).

### 5.9 Робитаҳо (ER — короткий)

```
Company (1) ──< Supplier
Supplier (1) ──< SupplierContact            # шахсони тамос
         (1) ──< SupplierCatalogItem ──> Material (0..1)   # каталог/масолеҳ
         (1) ──< SupplierQuote ──< SupplierQuoteLine ──> Material   # quotes history
         (1) ──< SupplierDocument ──> FileObject           # private bucket
         (1) ──< SupplierLedgerEntry (immutable)           # AP / debt
         (1) ──< SupplierRating (read model)               # performance

# Процемент (домени дигар — Supplier танҳо тарафи ин ҳуҷҷатҳо):
RFQ ──< SupplierQuote           # quote ҷавоб ба RFQ
PurchaseOrder ──> Supplier      # → GoodsReceipt → PurchaseInvoice → SupplierLedgerEntry
ecosystem_ref (null) ┈┈> [future] Global SupplierProfile   # link, НЕ merge
```

---

## 6. Business rules

BR-идентификаторҳо ба [../02-product/business-rules.md](../02-product/business-rules.md) синхрон мешаванд (ин ҷо контексти домен).

- **BR-SUP-01** — Supplier ҳамеша ба **як** Company тааллуқ дорад; `company_id` immutable. Cross-tenant reference манъ (CRITICAL, §14).
- **BR-SUP-02** — `supplier_kind` баъди сабт **тағйирнопазир** (LEGAL⇄INDIVIDUAL мумкин нест). Хато → сабти нав + merge.
- **BR-SUP-03** — PurchaseOrder/RFQ фақат ба Supplier-и `status ∈ {ACTIVE}` (`DRAFT`/`ON_HOLD`/`BLACKLISTED`/`ARCHIVED` иҷозат надоранд).
- **BR-SUP-04** — `BLACKLISTED` фармоиши нав манъ мекунад, вале ledger ва ҳуҷҷатҳои мавҷударо нест намекунад (immutable). Blacklist ҳатман `reason` талаб мекунад.
- **BR-SUP-05** — Supplier-и дорои ledger-и ғайрисифрӣ ё PO/quote-и фаъол **hard-delete** намешавад; фақат `ARCHIVED`.
- **BR-SUP-06** — Ledger entry **immutable**: сабтшуда таҳрир/ҳазф намешавад; ислоҳ = `REVERSAL` (сторно) бо `reason` + сабти дурусти нав.
- **BR-SUP-07** — Баланси AP **per currency** ҳисоб мешавад; омехтани TJS/USD дар як баланс манъ (конвертатсия = future).
- **BR-SUP-08** — `tax_id` (агар пур) unique per `company_id`; дубликат ҳангоми сабт → `409 conflict` (пешниҳоди merge).
- **BR-SUP-09** — SupplierQuote-и `RECEIVED`/`SELECTED` immutable snapshot аст; тағйир = revision-и нав. Дар як RFQ фақат **як** quote per supplier метавонад `SELECTED` бошад.
- **BR-SUP-10** — Rating-и derived (on_time/quality/price) **read-only** барои корбар; танҳо `communication_score` дастӣ. Rating танҳо аз таҷрибаи ҳамин `company_id` (BR isolation).
- **BR-SUP-11** — `credit_limit` санҷишӣ аст, на сахт: агар баланс аз лимит гузарад, PurchaseOrder-и нав **ҳушдор/тасдиқи иловагӣ** талаб мекунад (procurement approval, ниг. [./procurement.md](./procurement.md)); блоки сахт = Open Q O-SUP-4.

---

## 7. Workflow & state

### 7.1 `Supplier.status` — state machine

| Аз \ Ба | DRAFT | ACTIVE | ON_HOLD | BLACKLISTED | ARCHIVED |
|---|:---:|:---:|:---:|:---:|:---:|
| **DRAFT** | — | ✅ activate | ⛔ | ⛔ | ✅ archive |
| **ACTIVE** | ⛔ | — | ✅ hold | ✅ blacklist* | ✅ archive |
| **ON_HOLD** | ⛔ | ✅ resume | — | ✅ blacklist* | ✅ archive |
| **BLACKLISTED** | ⛔ | ✅ rehabilitate* | ⛔ | — | ✅ archive |
| **ARCHIVED** | ⛔ | ✅ restore | ⛔ | ⛔ | — |

- `*` — `blacklist` / `rehabilitate` ҳатман `reason` + permission-и алоҳида (§8).
- `DRAFT` = сабти нопурра (пеш аз санҷиши реквизит); PO/RFQ манъ (BR-SUP-03).
- `ON_HOLD` = таваққуфи муваққатӣ (масалан баҳси сифат ҳал шуда истодааст); PO-и нав манъ, вале relation-ҳои мавҷуд боқӣ.
- Ҳама гузаришҳо event тавлид мекунанд (§10) ва дар audit сабт мешаванд (§15).

### 7.2 `SupplierQuote.status` — state machine

```
DRAFT ──(ворид/қабул)──> RECEIVED ──(интихоб дар RFQ)──> SELECTED ──> [PurchaseOrder]
                              │                                
                              ├──(рад дар муқоиса)──> REJECTED     (terminal)
                              └──(муҳлат гузашт)────> EXPIRED      (terminal, Celery Beat аз рӯи valid_until)
```
- Дар як RFQ танҳо **як** quote per supplier `SELECTED` (BR-SUP-09).
- `SELECTED` → одатан PurchaseOrder-ро оғоз мекунад (procurement).
- `EXPIRED` худкор аз рӯи `valid_until` (Beat).

### 7.3 Ledger — ҳаёти сабт (append-only)

```
PurchaseInvoice қабул шуд ──> LedgerEntry(PURCHASE_INVOICE, CREDIT, +)   # qarz зиёд
Supplier-ро пардохт кардем ──> LedgerEntry(SUPPLIER_PAYMENT, DEBIT, −)   # qarz кам
Хато сабт шуд ──────────────> LedgerEntry(REVERSAL, ↔, reverses_entry_id, reason)  # сторно
```
Ledger entry гузариши status надорад — сабт immutable аст; «ислоҳ» = сатри reversal-и нав.

---

## 8. Permissions

Permission = string `"domain.action"`. RBAC + scope (company/branch/own-record). Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission code | Амал | Scope-и маъмул |
|---|---|---|
| `suppliers.view` | дидани рӯйхат/карточка | branch / company |
| `suppliers.create` | сабти Supplier | branch |
| `suppliers.update` | таҳрири профил/контакт/каталог | branch |
| `suppliers.activate` | activate/hold/resume/archive/restore | branch / company |
| `suppliers.blacklist` | blacklist/rehabilitate | company (бо reason) |
| `suppliers.merge` | merge-и дубликат | company |
| `suppliers.view_documents` | дидани ҳуҷҷат/файл | branch |
| `suppliers.manage_catalog` | catalog item CRUD | branch |
| `suppliers.manage_quotes` | quote ворид/интихоб | branch |
| `suppliers.view_ledger` | дидани AP/qarz | Accountant/company |
| `suppliers.post_ledger` | сабти invoice/пардохт/reversal | Accountant (бо reason барои reversal) |
| `suppliers.rate` | баҳои дастӣ (communication) | branch |
| `suppliers.export` | export CSV/Excel | company (бо audit) |
| `suppliers.import` | Excel import | company |

**Scope-и муҳим:** `suppliers.view_ledger`/`post_ledger` ҷудо аз `suppliers.view` (молия ҳассос). `bank_details` намоиш танҳо бо `view_ledger` (§14). Super-admin **бе** дастрасии контенти tenant.

---

## 9. API considerations

REST, versioned `/api/v1/`. Unified error envelope, cursor/page pagination, Idempotency-Key барои unsafe repeatable. Каталоги пурра → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md); хатогиҳо → [../06-api/errors.md](../06-api/errors.md).

| Method + Path | Амал | Эзоҳ |
|---|---|---|
| `GET /api/v1/suppliers` | рӯйхат | filter: `kind`, `status`, `category`, `supply_type`, `manager`, `q`; pagination |
| `POST /api/v1/suppliers` | сабт | Idempotency-Key; validation §11 |
| `GET /api/v1/suppliers/{id}` | карточка | includes contacts, rating, balance summary, counts |
| `PATCH /api/v1/suppliers/{id}` | таҳрир | optimistic lock `If-Match: row_version` |
| `POST /api/v1/suppliers/{id}/activate` \| `/hold` \| `/resume` \| `/archive` \| `/restore` | status | §7.1 |
| `POST /api/v1/suppliers/{id}/blacklist` \| `/rehabilitate` | status | body: `{reason}` |
| `POST /api/v1/suppliers/{id}/contacts` · `PATCH …/contacts/{cid}` | контакт | primary партиал-unique |
| `GET/POST /api/v1/suppliers/{id}/catalog` · `PATCH …/catalog/{iid}` | каталог/масолеҳ | `manage_catalog` |
| `GET/POST /api/v1/suppliers/{id}/quotes` | quotes history | ворид/рӯйхат |
| `POST /api/v1/suppliers/{id}/quotes/{qid}/select` | интихоби quote | дар доираи RFQ |
| `POST /api/v1/suppliers/{id}/documents` | ҳуҷҷат (upload → file_id) | `view_documents`/create |
| `GET /api/v1/suppliers/{id}/ledger` | AP entries + баланс | `view_ledger` |
| `POST /api/v1/suppliers/{id}/ledger` | сабти entry (invoice/payment) | `post_ledger`, Idempotency-Key |
| `POST /api/v1/suppliers/{id}/ledger/{eid}/reverse` | reversal (сторно) | `post_ledger`, body `{reason}` |
| `GET /api/v1/suppliers/{id}/rating` | performance/rating | derived + manual |
| `POST /api/v1/suppliers/merge` | merge дубликат | `{source_id, target_id}`, Idempotency-Key |

**Namunaи POST supplier (short):**
```json
{
  "supplier_kind": "LEGAL_ENTITY",
  "supply_type": "MATERIAL",
  "legal_name": "ҶДММ «Масолеҳи Сохтмон»",
  "short_name": "Масолеҳи Сохтмон",
  "tax_id": "010012345",
  "default_currency": "TJS",
  "payment_terms": "NET_15",
  "categories": ["cement", "rebar"],
  "contacts": [
    { "full_name": "Ализода Р.", "position": "менеҷери фурӯш", "phone": "+992900112233", "is_primary": true }
  ]
}
```

**Namunaи ledger balance response (short):**
```json
{
  "supplier_id": "…uuid…",
  "balances": [
    { "currency": "TJS", "credit": "125000.00", "debit": "80000.00", "balance": "45000.00" },
    { "currency": "USD", "credit": "5000.00",  "debit": "5000.00",  "balance": "0.00" }
  ],
  "credit_limit": "60000.00",
  "over_limit": false
}
```

**Namunaи error envelope (short):**
```json
{
  "error": {
    "code": "supplier_blacklisted",
    "message": "Ба таъминкунандаи blacklist фармоиши нав додан мумкин нест.",
    "details": { "supplier_id": "…", "status": "BLACKLISTED" },
    "request_id": "req_01H…"
  }
}
```

Кодҳои хоси домен: `supplier_blacklisted`, `supplier_not_active`, `duplicate_tax_id`, `ledger_immutable`, `currency_mismatch`, `credit_limit_exceeded`, `quote_immutable`.

> `bank_details` ҳеҷ гоҳ дар list-view бармегардад НЕ; фақат дар detail бо `suppliers.view_ledger` (§14).

---

## 10. Events (domain events)

Publish тавассути service layer + outbox (cross-domain фақат бо events; direct ORM reach-in манъ; ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)). WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Вақти тавлид | Consumer-и намуна |
|---|---|---|
| `supplier.created` | сабти нав | Audit, Analytics |
| `supplier.updated` | таҳрири field-и муҳим | Audit |
| `supplier.status_changed` | activate/hold/archive/restore | Procurement guard (BR-SUP-03), Notifications |
| `supplier.blacklisted` | blacklist | Procurement (блоки PO), Notifications (снабженец) |
| `supplier.quote_received` | quote ворид | RFQ comparison, Notifications |
| `supplier.quote_selected` | quote интихоб шуд | Procurement (PO), Analytics |
| `supplier.ledger_posted` | invoice/payment/reversal | AP balance recompute, Reports |
| `supplier.credit_limit_exceeded` | баланс > лимит | Procurement approval, Notifications |
| `supplier.rating_recomputed` | recompute-и derived | Supplier cache update |
| `supplier.merged` | merge иҷро шуд | re-point catalog/quotes/ledger/docs |

Event payload: `{event, company_id, supplier_id, actor_id, request_id, occurred_at, data:{…}}` — минималӣ, бе реквизити ҳассос/bank_details.

---

## 11. Validation

- `supplier_kind=LEGAL_ENTITY` → `legal_name` **required**; `short_name` тавсия.
- `supplier_kind ∈ {INDIVIDUAL, SOLE_PROPRIETOR}` → номи шахс required (FIO).
- `tax_id` — агар пур, **unique per `company_id`** (partial unique index); дубликат → `409 duplicate_tax_id` (пешниҳоди merge).
- `phone` → normalize ба **E.164**; `email` → RFC-basic + lowercase.
- Партиал-unique: **як** `is_primary=true` per supplier дар `SupplierContact`.
- `default_currency` ∈ `{TJS, USD}`; ledger entry `currency` бояд ба baланси ҳамон валюта афтад (BR-SUP-07).
- Ledger: `amount > 0` ҳамеша; `direction` аз `entry_type` derived; `REVERSAL` → `reverses_entry_id` + `reason` ҳатмӣ.
- Reversal: сатри аслӣ бояд ҳамон `company_id`/`supplier_id`/`currency` бошад ва қаблан reverse нашуда бошад.
- Quote: `line_total = qty * unit_price` (round-и муайян); `SupplierQuote.total_amount = Σ line_total`; `RECEIVED`/`SELECTED` immutable (BR-SUP-09).
- `expiry_date > issued_date` дар `SupplierDocument`; `price_valid_until >= имрӯз` барои catalog фаъол (ҳушдор, на манъ).
- `row_version` mismatch дар PATCH → `409 version_conflict` (optimistic lock).
- Merge: `source_id ≠ target_id`, ҳарду ҳамон `company_id` ва `supplier_kind` (аналоги BR-CLI-07).

---

## 12. Edge cases

- **Дубликат ҳангоми сабт** — ҳамон `tax_id` → пешниҳоди Supplier-и мавҷуда; агар исрор → сабт + флаги `possible_duplicate` барои merge баъдтар.
- **Тағйири `supplier_kind`** — манъ (BR-SUP-02). Роҳи ҳал: сабти нав + merge.
- **Merge атомӣ** — тамоми reference (contacts, catalog, quotes, documents, ledger, rating, PO/RFQ) дар як transaction ба target кӯчонда мешавад; source → `ARCHIVED`/`MERGED`; нопурра → rollback. Idempotency-Key такрорро бехавф.
- **Merge бо баланси ledger** — сатрҳои ledger **кӯчонда мешаванд** (re-point), НЕ ҷамъбандӣ/edit (immutable); баланси target = ҷамъи нав. Агар валютаҳо мувофиқ наоянд → баланс per currency нигоҳ дошта мешавад.
- **Multi-currency** — supplier ҳам TJS ҳам USD дорад → **ду баланси ҷудо**; конвертатсияи автоматӣ (FX) = **future** (ниг. subscriptions/money rule). Ledger омехта манъ (BR-SUP-07).
- **Credit limit гузашт** — PO-и нав блок намешавад дифолт, балки `credit_limit_exceeded` ҳушдор + procurement approval (BR-SUP-11); блоки сахт = O-SUP-4.
- **Blacklist дар миёни PO-и кушод** — PO-и мавҷуд идома, GoodsReceipt/пардохт иҷозат (ӯҳдадории мавҷуд); танҳо PO/RFQ-и **нав** манъ (BR-SUP-04).
- **Quote баъди `valid_until`** — худкор `EXPIRED` (Beat); интихоб (`SELECTED`) баъди expiry манъ → `quote_immutable`/rejected.
- **Reversal-и дукарата** — сатри аллакай reverse-шуда дубора reverse намешавад (`ledger_immutable`).
- **Catalog бе Material master** — `material_id=null`, free-form; ҳангоми фаъол шудани materials domain — mapping/backfill (job).
- **Import-и Excel бо сатрҳои нопурра** — сатри хато rejected + гузориши хатогӣ; сатрҳои дуруст сабт (partial import).
- **Rating бе таърих** — supplier-и нав (orders_count=0) → rating `null`/«N/A», НЕ 0.0 (то ноодилона паст нанамояд).

---

## 13. Failure scenarios

| Ҳолат | Рафтор | Коҳиш |
|---|---|---|
| Object storage (document upload) дастнорас | сабти Supplier идома, `file_id` null | retry (Celery), «баъдтар бор кунед» |
| Event bus нафиристод (ledger_posted) | DB transaction иҷро, event dead-letter | outbox pattern + retry ([event-architecture](../04-architecture/event-architecture.md)) |
| Race: ду entry ledger ҳамзамон | ledger append-only → ҳарду сабт; баланс derived дуруст | recompute аз ledger (idempotent), counter бо `SELECT FOR UPDATE` |
| Rating recompute job наомад (Beat down) | rating cache куҳна | idempotent catch-up job; monitoring lag |
| Merge нимкора қатъ | rollback пурра, source бетағйир | atomic transaction + idempotency |
| Balance counter drift | баланс нодуруст намоиш | периодический recompute аз `SupplierLedgerEntry` |
| Cross-tenant leak дар query | **CRITICAL** — блок дар сатҳи manager/middleware | tenant-scoped base manager, тест §17 |

---

## 14. Security

Домени Supplier дорои маълумоти тиҷоратии ҳассос: **bank_details, нархи харид (закупочные цены), qarz**. Ин барои рақобат ва fraud арзиш дорад. Модели таҳдид → [../08-security/threat-model.md](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL)** — ҳар query бо `company_id` filter аз tenant-scoped base manager; cross-tenant reach манъи қатъӣ. Rating/quote/ledger **ҳеҷ гоҳ** cross-tenant ҷамъ нашаванд (сарҳади ecosystem, §4.2). Тест-и махсус (§17).
- **Bank details ҳамчун ҳассос** — `bank_details` намоиш танҳо бо `suppliers.view_ledger`; дар list-view масъил/пинҳон. Encrypted-at-rest тавсия.
- **Нархи харид (procurement price) = маҳрамона** — quote/catalog price танҳо ба нақшҳои харид/молия; ба Customer/portal ҳеҷ гоҳ дида намешавад (ин AP-и дохилист, на public catalog-и фурӯш).
- **Field-level guard** — `suppliers.view` ≠ `suppliers.view_ledger` ≠ `suppliers.view_documents`. Снабженеци оддӣ баланс/реквизитро мебинад НЕ (агар нақш надиҳад).
- **Fraud (vendor fraud) — хатари молиявӣ** — тағйири `bank_details` пеш аз пардохт хатари асосист (реквизити қалбакӣ). Коҳиш: тағйири `bank_details` ҳатман audit + (тавсия) тасдиқи дуюм (four-eyes) пеш аз пардохти калон → Open Q O-SUP-5.
- **Ledger immutability = security control** — таҳрири хомӯши qarz манъ; ҳама тағйир reversal + `reason` + audit (anti-tamper).
- **PII/реквизит дар event/log** — payload бе bank_details/нархи ҳассос; фақат ID + request_id.
- **Export guard** — `suppliers.export` (реестр + нарх) = хатари exfiltration → audit ҳатмӣ + rate-limit.
- **Ecosystem boundary = security invariant** — то фазаи Ecosystem ягон endpoint набояд Supplier login/дастрасии берунӣ диҳад; `ecosystem_ref` танҳо placeholder.

---

## 15. Audit

Append-only `audit_log` (ниг. GLOSSARY «Audit log» + business rules). Ҳар амали муҳим сабт мешавад:

- **Амалҳо:** create, update (diff old/new), status change, blacklist/rehabilitate (reason), contact/catalog/quote CRUD, quote select, document upload, ledger post, **ledger reverse (reason)**, bank_details change, merge, export, import.
- **Fields:** `actor`, `company`, `branch`, `role`, `action`, `entity_type` (Supplier / SupplierLedgerEntry / SupplierQuote…), `entity_id`, `old`, `new`, `reason`, `request_id`, `ip`, `user_agent`, `ts`, `source`.
- **Ledger reverse ва bank_details change** ҳатман `reason` талаб мекунанд (§14, anti-fraud).
- **Merge** сатрҳои алоҳида: `supplier.merged` + re-point-и ҳар reference — барои traceability.
- Audit **immutable**; таҳрир/ҳазф намешавад (ledger-like).

---

## 16. Performance

- Index-ҳо: `(company_id, status)`, `(company_id, supply_type)`, `(company_id, assigned_manager_id)`, GIN барои search `q` (trigram дар `display_name`, `tax_id`), partial unique `(company_id, tax_id) WHERE tax_id IS NOT NULL`.
- Ledger: index `(company_id, supplier_id, currency, occurred_at)`; баланс = **denormalized counter** per (supplier, currency) бо `SELECT FOR UPDATE` ҳангоми post; recompute job барои drift (аналоги Cashbox balance).
- Catalog/price search: `(company_id, material_id)` барои муқоисаи нархи як мол дар байни supplierҳо (procurement).
- Rating: read model, recompute батчӣ (Celery Beat, шабона) — НЕ ҳангоми ҳар request; `Supplier.rating_cache` барои list.
- List-view **бе** N+1: prefetch contacts + annotate balance/rating cache ба ҷои per-row query.
- Excel import — Celery task, batch insert, transaction per chunk, progress.

---

## 17. Testing

- **Tenant isolation (муҳимтарин):** Supplier/quote/ledger/rating-и Company A аз context-и Company B ҳатто бо ID-и мустақим **дастрас нест** (manager, API, merge). Rating/quote **ҳеҷ гоҳ** cross-tenant ҷамъ нашавад (сарҳади ecosystem).
- Validation: LEGAL/INDIVIDUAL conditional required; primary contact partial unique; tax_id duplicate → 409.
- State machine: ҳама гузаришҳои Supplier (§7.1) ва Quote (§7.2); blacklist reason ҳатмӣ.
- Ledger: immutable (edit/delete манъ); reversal → баланс дуруст; double-reverse манъ; multi-currency баланси ҷудо; balance = Σ ledger (invariant).
- Credit limit: гузаштан → `credit_limit_exceeded`/approval (BR-SUP-11).
- Quote: select дар RFQ фақат яке per supplier; expiry (Beat); immutable snapshot.
- Rating: derived read-only; supplier-и нав → «N/A» на 0.0; recompute idempotent + catch-up.
- Merge: атомӣ, re-point-и catalog/quotes/ledger/docs; idempotent.
- Optimistic lock: PATCH-и параллел → 409.
- Security: bank_details masking дар list; `view_ledger` guard; export audit.
- **Ecosystem boundary:** ягон endpoint Supplier login/дастрасии берунӣ намедиҳад; `ecosystem_ref` ҳамеша null дар Operations.

---

## 18. Risks

| Risk | Severity | Коҳиш |
|---|---|---|
| Cross-tenant leak (rating/price/ledger) | **CRITICAL** | tenant-scoped manager + middleware + тест §17; сарҳади ecosystem қатъӣ |
| Vendor fraud (bank_details қалбакӣ) | High | audit + four-eyes пеш аз пардохт (O-SUP-5), тағйир танҳо бо permission |
| Ledger tamper / silent debt edit | High | immutable ledger, reversal-only, audit пурра |
| Balance counter drift | Medium | recompute job аз ledger, invariant test |
| Ecosystem дертар isolation-ро суст кунад | High | ecosystem = модели нав + link, **НЕ** тағйири internal Supplier |
| Нархи харид ба Customer/public фош шавад | Medium | field guard, procurement price ҳеҷ гоҳ дар public catalog |
| Supplier vs Contractor омехта | Medium | `supply_type`/role равшан, base-и `Counterparty` эҳтиёткорона (O-SUP-1) |
| Rating ноодилона (маълумоти кам) | Low | «N/A» барои orders_count=0, вазни formula config |

---

## 19. Open questions & Assumptions

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-SUP-1** — Supplier домени фазаи **Operations** аст, дар MVP амалӣ намешавад; ин ҳуҷҷат тарҳи пешакӣ.
- **A-SUP-2** — AP debt дар доираи ин домен ҳамчун ledger-и содда нигоҳ дошта мешавад; муҳосибаи дукарата (double-entry) = future.
- **A-SUP-3** — Baланс ва rating **per company** ҳисоб мешаванд; ҳеҷ агрегатсияи cross-tenant то фазаи Ecosystem нест.
- **A-SUP-4** — Excel import асинхронӣ (Celery) бо partial success.
- **A-SUP-5** — `ecosystem_ref` дар Operations ҳамеша `null`; marketplace модели ҷудогона хоҳад буд.

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-SUP-1** — Supplier ва Contractor: як base-и `Counterparty` ё ду модели тамоман ҷудо? (↔ GLOSSARY Q-016). Ҳоло: Supplier алоҳида, base-и муштарак имконпазир.
- **O-SUP-2** — Оё AP ledger ба домени ягонаи «finance/payables» кӯчонда шавад ё дар suppliers монад? Ҳоло: дар suppliers.
- **O-SUP-3** — Formula ва вазни rating (on_time/quality/price/communication) — қарори маҳсулот.
- **O-SUP-4** — `credit_limit` — блоки сахт ё танҳо ҳушдор/approval? Ҳоло: ҳушдор + approval.
- **O-SUP-5** — Four-eyes (тасдиқи дуюм) барои тағйири `bank_details`/пардохти калон — ҳатмӣ кай?
- **O-SUP-6** — FX conversion барои баланси multi-currency — кай ва бо кадом нарх (курс)?
- **O-SUP-7** — Ecosystem/marketplace: доираи дақиқи модели global SupplierAccount, consent-и таъминкунанда барои rating-и ҷамъшуда — фазаи Ecosystem.

---

## 20. Acceptance criteria

- [ ] Supplier-ро ҳамчун `LEGAL_ENTITY`/`SOLE_PROPRIETOR`/`INDIVIDUAL` бо validation-и conditional (§11) сабт кардан мумкин.
- [ ] Supplier ҳамеша `company_id` дорад; ягон query cross-tenant Supplier/quote/ledger/rating бармегардонад НЕ (тест сабз).
- [ ] Supplier ≠ Contractor ва Supplier ≠ Client дар model/API риоя мешавад (Supplier login надорад дар Operations).
- [ ] Contacts бо як primary per supplier; phone normalize ба E.164.
- [ ] Catalog/materials: SupplierCatalogItem бо нарх/воҳид/lead time; пайванд ба Material ё free-form.
- [ ] Quotes history: SupplierQuote + lineҳо; `RECEIVED`/`SELECTED` immutable snapshot; select дар RFQ фақат яке per supplier.
- [ ] AP debt: `SupplierLedgerEntry` append-only, immutable; ислоҳ фақат бо reversal (сторно) + reason; баланс = Σ ledger; multi-currency баланси ҷудо.
- [ ] Performance/rating: derived (on_time/quality/price) read-only + communication дастӣ; supplier-и нав → «N/A»; recompute idempotent.
- [ ] Documents: private bucket + signed URL пас аз authz (`view_documents`).
- [ ] Status lifecycle (§7.1) ва blacklist бо reason кор мекунад; PO/RFQ фақат ба `ACTIVE`.
- [ ] Merge атомӣ, re-point-и ҳама reference, idempotent, пурра audit.
- [ ] `bank_details`/нархи харид масъил дар list; guard-и `view_ledger`; export audit.
- [ ] **Ecosystem boundary:** `ecosystem_ref` ҳамеша null дар Operations; ягон cross-tenant rating/aggregation вуҷуд надорад; ҳеҷ Supplier login endpoint.
- [ ] Ҳар амали муҳим (аз ҷумла ledger reverse, bank_details change) дар `audit_log` бо actor/old/new/reason/request_id.

---

## Related documents
- Терминология: [../GLOSSARY.md](../GLOSSARY.md) (боби 7)
- Қарорҳо: [../DECISIONS.md](../DECISIONS.md), ADR: [../14-decisions/](../14-decisions/)
- Домени Company/Tenant: [./companies.md](./companies.md) · Client (AR фарқ): [./clients.md](./clients.md)
- Процемент/анбор/материал/пудратчӣ (future): [./procurement.md](./procurement.md) · [./warehouse.md](./warehouses-inventory.md) · [./materials.md](./warehouses-inventory.md) · [./contractors.md](./contractors.md)
- Нақшҳо/иҷозатҳо: [../02-product/user-roles.md](../02-product/user-roles.md) · [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · [../02-product/business-rules.md](../02-product/business-rules.md)
- Entity/status/invariants: [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · [../05-data/status-transitions.md](../05-data/status-transitions.md) · [../05-data/invariants.md](../05-data/invariants.md)
- API/errors/events: [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · [../06-api/errors.md](../06-api/errors.md) · [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md) · [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Security: [../08-security/threat-model.md](../08-security/threat-model.md) · Notifications: [../02-product/notification-matrix.md](../02-product/notification-matrix.md) · Reports: [../02-product/reports-catalog.md](../02-product/reports-catalog.md)
- Assumptions: [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions: [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
