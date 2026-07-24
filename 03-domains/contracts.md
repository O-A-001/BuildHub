# Contracts — домени Contract (шартнома / договор)

> Домени **Contract** қисми **BuildHub Core (Phase 1 / MVP)** аст. Ин ҳуҷҷат
> **созишномаи ҳуқуқии фурӯш**-и як **Unit** ба як **Client**-ро тавсиф мекунад:
> template/placeholders/versioning, генератсияи **PDF**, рақами шартнома (contract number),
> **QR verify**, ҳолати ҳаётӣ (`draft … terminated`), **snapshot-и тағйирнопазири имзошуда**
> (immutable signed snapshot), **hashing**-и ҳуҷҷат, **amendments** (доп. соглашение),
> пайванди **handover** (супоридани калид / передача ключей) ва **PII**.
>
> Матни асосӣ — тоҷикӣ (кириллӣ). Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст.
> Истилоҳот — сарчашмаи ягона: [`../GLOSSARY.md`](../GLOSSARY.md).
> **Booking ≠ Contract ≠ Sale** (се объект/ҳолати ҷудогона, ниг. §4).

Ҳуҷҷатҳои алоқаманд:
- Терминология → [`../GLOSSARY.md`](../GLOSSARY.md)
- Buyer party (Client) → [`./clients.md`](./clients.md) · Booking → [`./bookings.md`](./bookings.md) · Payments → [`./payments.md`](./payments.md) · Properties/Unit → [`./properties.md`](./properties.md) · CRM/Lead → [`./crm.md`](./crm.md) · Handover → [`./handover.md`](../07-workflows/handover-warranty.md)
- Roles → [`../02-product/user-roles.md`](../02-product/user-roles.md) · Permissions → [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md) · Business rules → [`../02-product/business-rules.md`](../02-product/business-rules.md) · Notifications → [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md) · Reports → [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md)
- Entities → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) · Status transitions → [`../05-data/status-transitions.md`](../05-data/status-transitions.md) · Invariants → [`../05-data/invariants.md`](../05-data/invariants.md)
- Endpoints → [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · Errors → [`../06-api/errors.md`](../06-api/errors.md) · WS events → [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Events arch → [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · Security/threats → [`../08-security/threat-model.md`](../08-security/threat-model.md)
- Decisions → [`../DECISIONS.md`](../DECISIONS.md) · ADRs → [`../14-decisions/`](../14-decisions/) · Assumptions → [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md) · Open questions → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)

---

## 1. Purpose (Ҳадаф)

Домени **Contract** созишномаи расмии ҳуқуқии байни **Company (ширкат)** ва **Client
(харидор / buyer party)** барои харидани як **Unit**-ро ҳамчун сабти **боэътимод, версиядор
ва аудитшаванда** нигоҳ медорад. Он:

- Аз як template-и версиядор ҳуҷҷати ҳуқуқиро тавлид мекунад (render placeholders → **PDF**).
- Рақами ягонаи пайдарпайро (contract number) ба ширкат хос таъин мекунад.
- Нархи ниҳоӣ, тахфиф, тарафҳо, Unit ва **PaymentPlan**-ро (график / [`./payments.md`](./payments.md))
  дар лаҳзаи имзо ба **snapshot-и тағйирнопазир** мустаҳкам мекунад.
- Бутунии (integrity) ҳуҷҷатро тавассути **SHA-256 hash** ва санҷиши оммавии **QR** таъмин мекунад.
- Ислоҳро на бо таҳрири хомӯш, балки бо **amendment (доп. соглашение)** ё бекоркунӣ анҷом медиҳад
  (ledger-like, ниг. [`../05-data/invariants.md`](../05-data/invariants.md)).
- Ҳаёти шартномаро аз `draft` то `terminated` идора мекунад ва бо **handover (супоридани калид)**
  ва **Sale** ҳамоҳанг мешавад.

Contract **сарчашмаи асосии даромад** ва зерсохти ҳуқуқии фаза «аз дархости аввал то
супоридани калид» аст.

**Domain boundary (модул-и монолит):** мантиқи нарх/тахфиф дар Booking/Discount, ledger-и пул
дар Payments, ҳолати Unit дар Properties идора мешавад; Contract ба онҳо **фақат тавассути
service layer + domain events** муроҷиат мекунад — direct ORM reach-in манъ
(ниг. [`../DECISIONS.md`](../DECISIONS.md)).

---

## 2. Scope (Доира)

**In scope (MVP):**
- Entity: `Contract`, `ContractTemplate`, `ContractTemplateVersion`, `ContractDocument`
  (rendered PDF + hash), `ContractSnapshot` (immutable terms), `ContractAmendment`,
  `ContractParty` (buyer/seller mapping), `ContractNumberSequence`, `ContractVerifyToken`.
- Template бо **placeholders** ва **versioning** (approve/publish/deprecate).
- Генератсияи **PDF** аз snapshot + водонишони (watermark) draft.
- **Contract number** — пайдарпайи ба ширкат хос, формати танзимшаванда.
- **Signed snapshot** тағйирнопазир + **document hashing** (SHA-256) + **QR verify** (public).
- State machine `draft … terminated` (§11) ва пайванди Unit/Sale/Payment.
- **Amendments** (тағйири нарх/график/шартҳо баъд аз имзо).
- **Handover linkage** — пайванди FK ба `HandoverAct` (акт супоридани калид).
- Public verify endpoint (танҳо тасдиқи ҳаққонияти ҳуҷҷат, бе PII).

**Out of scope (ин домен / оянда):**
- **Имзои электронии (e-signature) ҳуқуқӣ-эътиборнок** (qualified e-sign / ЭЦП) —
  **NOT IN MVP**, ниг. Open Question **O-CTR-1** ва GLOSSARY [Q-006].
  MVP = имзои дастӣ (wet-ink) + upload-и скани имзошуда.
- Ledger-и пул, allocation, receipt — [`./payments.md`](./payments.md).
- Мантиқи discount approval — [`./bookings.md`](./bookings.md) ва
  [`../02-product/business-rules.md`](../02-product/business-rules.md) (Contract танҳо натиҷаро
  snapshot мекунад).
- Handover-и пурраи (акти қабул-супурдан, нақси/дефект-лист) — домени **Operations (Later)**,
  ин ҷо танҳо **linkage**.
- Виртуалӣ/BIM, blockchain-notarization, mortgage/bank co-sign — future
  ([`../13-future/`](../13-future/)).

---

## 3. Actors (Иштироккунандагон)

Нақшҳо/scope — сарчашмаи ягона: [`../02-product/user-roles.md`](../02-product/user-roles.md).

| Actor | Scope | Кор бо Contract |
|---|---|---|
| **Sales Manager (менеҷери фурӯш)** | own / branch / project | Contract-и draft месозад аз Booking, placeholder-ро пур мекунад, барои тасдиқ мефиристад. |
| **Sales Head / Legal (ҳуқуқшинос)** | branch / company | Матни template-ро тасдиқ, шартҳои ғайристандартро баррасӣ, `finalize`/`sign` мекунад. |
| **Company Admin** | company | Template-ҳо, формати рақам (number pattern), реквизитҳои ширкат, шартҳои ҳуқуқиро идора мекунад. |
| **Accountant (муҳосиб)** | company/branch | Ба PaymentPlan-и Contract вобаста; Contract-ро таҳрир намекунад, вале `completed`-ро аз пардохт мебинад. |
| **Customer (харидор)** | own (portal) | Contract-и худ ва PDF-ро **read-only** мебинад (портал), санаҳо ва графикро мебинад; таҳрир НЕ. |
| **Super Admin (platform)** | cross-tenant (танҳо оператсионӣ) | Ба матни Contract-и tenant **дастрасӣ надорад** ба ғайр аз support explicit + audit (ниг. [`../08-security/threat-model.md`](../08-security/threat-model.md)). |
| **Public verifier (шахси беруна)** | — | Тавассути **QR/verify link** танҳо ҳаққонияти ҳуҷҷатро тасдиқ мекунад (бе PII, unauth, rate-limited). |
| **System / Celery** | company | PDF render, hashing, number allocation, expiry/overdue sweep. `actor=system`. |

> **Multi-tenancy:** ҳар сатр `company_id` дорад; cross-tenant дидан/тағйир = **CRITICAL** манъи
> қатъӣ; ҳамаи query аз tenant-scoped manager (ниг. [`../DECISIONS.md`](../DECISIONS.md)).

---

## 4. Definitions (Таърифҳо)

Танҳо ба Contract хос; таърифи пурра → [`../GLOSSARY.md`](../GLOSSARY.md).

- **Contract (шартнома / договор)** — созишномаи ҳуқуқии фурӯши як Unit ба як Client. Нархи
  ниҳоӣ, PaymentPlan ва шартҳоро мустаҳкам мекунад. **Contract ≠ Sale** (Contract санади
  ҳуқуқист; Sale натиҷаи иқтисодӣ, `unit.status=sold`). **Contract ≠ Booking** (Booking
  нигоҳдории муваққатӣ, бе ӯҳдадории ҳуқуқӣ).
- **ContractTemplate** — қолиби ҳуҷҷат (матн + placeholders) барои як навъи созишнома
  (масалан «ДДУ»-монанд, «купля-продажа», «рассрочка»).
- **Template version** — версияи тасдиқшуда ва published-и template; Contract ҳамеша ба як
  **version-и мушаххас** пайваст мешавад (репродуксия-и дақиқ).
- **Placeholder (тег)** — ҷойгузори тағйирёбанда дар матн, масалан `{{contract.number}}`,
  `{{unit.code}}`, `{{client.full_name}}`, `{{payment_plan.total_amount}}` (§7).
- **Snapshot (immutable)** — «фото»-и тамоми шартҳо (нарх, тахфиф, тарафҳо, Unit, PaymentPlan,
  template version) дар лаҳзаи `finalize/sign`; баъд аз он тағйирнопазир.
- **ContractDocument** — файли рендершудаи **PDF** + `sha256_hash` + метадата.
- **Amendment (доп. соглашение / дополнение)** — санади алоҳидаи иловагӣ, ки шартҳои Contract-и
  имзошударо расман тағйир медиҳад (нарх, график, санаи супоридан). Ислоҳ = amendment, **на**
  таҳрири хомӯш.
- **Contract number** — рақами ягонаи пайдарпай ба ширкат хос (§8).
- **QR verify** — QR-и дар PDF, ки ба verify endpoint-и оммавӣ ишора мекунад ва
  ҳаққонияти/бутунии ҳуҷҷатро (бе PII) тасдиқ мекунад (§10).
- **Handover (супоридани калид / передача ключей)** — санади расмии супоридани Unit ба
  харидор (акт приёма-передачи). Ниг. [`./handover.md`](../07-workflows/handover-warranty.md) (Operations).

---

## 5. Business rules (Қоидаҳои корӣ)

> Reference-и умумӣ: [`../02-product/business-rules.md`](../02-product/business-rules.md).
> Инвариантҳо: [`../05-data/invariants.md`](../05-data/invariants.md).

**BR-CTR-01.** Ҳар Contract ба як **Company** тааллуқ дорад (`company_id NOT NULL`, immutable);
cross-tenant reference манъ (CRITICAL).

**BR-CTR-02.** Ҳар Contract ба **дақиқ як Unit** ва **дақиқ як buyer Client** пайваст аст
(`unit_id`, `client_id` NOT NULL). Client бояд `status=ACTIVE` ва (пеш аз finalize)
`kyc_status=VERIFIED` дошта бошад (BR-CLI-04, ниг. [`./clients.md`](./clients.md)).

**BR-CTR-03.** Дар як вақт як Unit **фақат як Contract-и фаъол** (`draft`-и берун ё
`active/signed`) дошта метавонад — single-active invariant (ниг. `Unit.current_contract_id`,
[`./properties.md`](./properties.md), [`../05-data/invariants.md`](../05-data/invariants.md)).
Ду Contract-и фаъол ба як Unit = инвариант вайрон.

**BR-CTR-04.** Contract-и `draft`-ро танҳо аз рӯи **Booking-и фаъол** ё **allocate-и мустақими
Unit** сохтан мумкин; агар Booking мавҷуд бошад, ҳангоми `signed` Booking → `converted`
(ниг. [`./bookings.md`](./bookings.md)).

**BR-CTR-05.** `contract_number` **танҳо ҳангоми аввалин finalize/issue** таъин мешавад
(на дар `draft`), ба ширкат хос ва **тағйирнопазир** пас аз таъин (§8).

**BR-CTR-06.** Ҳангоми `finalize/sign` **snapshot-и тағйирнопазир** сохта мешавад: нарх, тахфиф,
тарафҳо, Unit, PaymentPlan, template version. Пас аз он майдонҳои шартӣ **бевосита таҳрир
намешаванд** — тағйир танҳо тавассути **amendment** ё `terminated` (BR-CTR-10, §12).

**BR-CTR-07.** Ҳар финализатсия як **ContractDocument (PDF)** бо `sha256_hash` тавлид мекунад;
hash дар DB нигоҳ дошта, PDF дар object storage (private bucket). Санаи имзо (`signed_at`)
snapshot ва document-ро «финалӣ» месозад.

**BR-CTR-08.** `finalize`/`sign` талаб мекунад: `client.kyc_status=VERIFIED`, PaymentPlan-и
эътиборнок (сумма = `total_amount`, ниг. [`./payments.md`](./payments.md)), тахфифи болотар аз
ҳад **тасдиқшуда** (discount approval, [`./bookings.md`](./bookings.md)), ва template version-и
`published`.

**BR-CTR-09.** Гузаришҳои ҳолат танҳо тибқи state table (§11). Гузариши манъшуда →
`409/422 contract.transition_forbidden`.

**BR-CTR-10.** **Ислоҳ = amendment ё termination, на таҳрири хомӯш.** Ҳама тағйири шарти
молиявӣ/ҳуқуқии Contract-и имзошуда сатри `ContractAmendment`-и алоҳида (версиягузорӣ)
месозад — паралели принсипи immutable-ledger-и Payment (ниг.
[`../05-data/invariants.md`](../05-data/invariants.md)).

**BR-CTR-11.** `completed` танҳо вақте иҷозат аст, ки шарти иҷро иҷро шуда бошад: пардохти пурра
(`payment_plan` fully paid, аз [`./payments.md`](./payments.md)) **ва/ё** handover-и имзошуда
(вобаста ба навъи шартнома — Assumption **A-CTR-2**). Ниг. §11, §13.

**BR-CTR-12.** `terminated`/`cancelled` ҳатман `reason`-ро талаб мекунад; ба Unit ва Payment
таъсир мерасонад (Unit озод/сторно, ниг. §11.4). Refund = reversal дар
[`./payments.md`](./payments.md), **на** нест кардани сатр.

**BR-CTR-13.** QR/verify танҳо **ҳаққонияти ҳуҷҷат** (number + hash + status) -ро тасдиқ мекунад
ва **ҳеҷ PII** бармегардонад (§10).

---

## 6. Data model (Модели маълумот)

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id UUID FK→Company NOT NULL`
> + `created_at/updated_at` дорад (дар зер такрор намешавад). PK = `UUID`. Money = `Decimal`,
> currency-aware (default **TJS**, USD supported), **ҳеҷ гоҳ float**. Optimistic lock = `row_version`.
> Каталоги пурра → [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md).

### 6.1 `Contract` (jadval: `sales_contract`)

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID PK | не | |
| `company_id` | FK→Company | не | tenant scope; immutable |
| `branch_id` | FK→Branch | ҳа | филиали масъул |
| `number` | varchar(40) | ҳа | contract number; **null дар draft**, set дар finalize (BR-CTR-05); unique per company |
| `number_seq` | bigint | ҳа | рақами botun-и пайдарпай (барои gap-detection) |
| `unit_id` | FK→Unit | не | объекти фурӯш (BR-CTR-02) |
| `client_id` | FK→Client | не | buyer party (BR-CTR-02) |
| `booking_id` | FK→Booking | ҳа | манбаъ (агар аз Booking) |
| `template_version_id` | FK→ContractTemplateVersion | не | версияи дақиқи истифодашуда |
| `contract_type` | enum `ContractType` | не | `sale` \| `installment` \| `preliminary` \| `assignment` (ниг. §6.7) |
| `status` | enum `ContractStatus` | не | ниг. §11; default `draft` |
| `currency` | char(3) | не | `TJS`\|`USD`; = валютаи Unit/project |
| `total_amount` | Decimal(16,2) | не | нархи ниҳоӣ баъди тахфиф |
| `base_amount` | Decimal(16,2) | не | нарх пеш аз тахфиф (snapshot) |
| `discount_amount` | Decimal(16,2) | не | сумма-и тахфиф; 0 агар нест |
| `discount_approval_id` | FK→Approval | ҳа | агар тахфиф approval талаб карда бошад |
| `payment_plan_id` | FK→PaymentPlan | ҳа | график ([`./payments.md`](./payments.md)); ҳатмӣ пеш аз finalize |
| `signed_at` | timestamptz | ҳа | санаи имзо (snapshot lock) |
| `effective_date` | date | ҳа | санаи эътибор (аз матн) |
| `planned_handover_date` | date | ҳа | санаи ба нақшагирифтаи супоридани калид |
| `handover_act_id` | FK→HandoverAct | ҳа | пайванди супоридан ([`./handover.md`](../07-workflows/handover-warranty.md)) |
| `sale_id` | FK→Sale | ҳа | set вақти realized (Unit=sold) |
| `terminated_at` | timestamptz | ҳа | |
| `termination_reason_id` | FK→TerminationReason | ҳа | ҳатмӣ дар terminated (§11.4) |
| `cancel_reason` | text | ҳа | агар cancelled дар draft |
| `current_document_id` | FK→ContractDocument | ҳа | охирин PDF-и финалӣ (denormalized) |
| `current_snapshot_id` | FK→ContractSnapshot | ҳа | snapshot-и охирини эътиборнок |
| `amendment_count` | smallint | не | шумораи amendment (denormalized) |
| `row_version` | int | не | optimistic lock |
| `created_by` / `updated_by` | FK→User | ҳа | null барои system/import |

**Индексҳо:** `(company_id, status)`, `(company_id, number)` **unique WHERE number IS NOT NULL**,
`(company_id, unit_id) WHERE status IN ('draft','active','signed')` (single-active guard),
`(company_id, client_id)`, `(company_id, planned_handover_date) WHERE status='active'`.

### 6.2 `ContractTemplate` (jadval: `sales_contract_template`)

Қолиби мантиқӣ (як «навъ»-и созишнома); версияҳо дар зер.

| Field | Type | Null | Тавсиф |
|---|---|---|---|
| `id` | UUID | не | |
| `company_id` | FK | не | tenant scope |
| `code` | varchar(50) | не | machine code (`sale_standard`, `installment_12m`…); unique per company |
| `name` | varchar(150) | не | номи UI (localized TJ/RU) |
| `contract_type` | enum `ContractType` | не | навъи ба ин template мувофиқ |
| `language` | enum `Lang` | не | `tg`\|`ru` (варианти забонӣ) |
| `is_active` | bool | не | soft-disable |
| `default_version_id` | FK→ContractTemplateVersion | ҳа | published-и default |

### 6.3 `ContractTemplateVersion` (jadval: `sales_contract_template_version`)

Version-и **тағйирнопазир пас аз publish** (то репродуксия дақиқ бошад).

| Field | Type | Null | Тавсиф |
|---|---|---|---|
| `id` | UUID | не | |
| `template_id` | FK→ContractTemplate | не | |
| `version` | int | не | пайдарпай per template (1,2,3…) |
| `status` | enum `TemplateVersionStatus` | не | `draft`\|`in_review`\|`published`\|`deprecated` |
| `body` | text | не | матн бо placeholders (Markdown/HTML-lite; ниг. §7) |
| `placeholders` | JSONB | не | манифести placeholder-ҳои истифодашуда (validation, §7.3) |
| `header_html` / `footer_html` | text | ҳа | реквизит/логотип/QR-anchor |
| `page_settings` | JSONB | ҳа | андоза (A4), margin, шрифт |
| `checksum` | char(64) | не | SHA-256-и `body`+settings (integrity-и template) |
| `published_at` | timestamptz | ҳа | |
| `published_by` | FK→User | ҳа | |
| `changelog` | text | ҳа | тавсифи тағйирот нисбат ба version-и қаблӣ |

> **Decision — Template-и версиядор ва immutable-пас-аз-publish.**
> **Rationale:** Contract бояд **дақиқ** матни лаҳзаи имзоро репродуксия кунад; тағйири template
> набояд ҳуҷҷатҳои қаблиро тағйир диҳад (ҳуқуқӣ/аудит).
> **Trade-off:** ҳар таҳрир version-и нав месозад → ҳаҷм ва идораи бештар.
> **Risk:** админ version-и нодурустро published кунад → mitigations: `in_review` + approval,
> preview-и рендер пеш аз publish, `changelog` ҳатмӣ.
> **Alternative (рад):** як template-и таҳриршаванда — сода, вале репродуксия-и таърихиро
> вайрон мекунад (ҳуҷҷати кӯҳна бо матни нав рендер мешавад) → барои санади ҳуқуқӣ хатарнок.

### 6.4 `ContractSnapshot` (jadval: `sales_contract_snapshot`) — **immutable**

«Фото»-и шартҳо дар лаҳзаи finalize/amendment. UPDATE/DELETE манъ (append-only).

| Field | Type | Тавсиф |
|---|---|---|
| `id` | UUID | |
| `contract_id` | FK→Contract | |
| `seq` | smallint | версияи snapshot (1 = initial, 2+ = баъди amendment) |
| `snapshot` | JSONB | пурраи шартҳо: `{parties, unit, price, discount, payment_plan, template_version_id, effective_date, terms_summary}` |
| `snapshot_hash` | char(64) | SHA-256-и canonical JSON (integrity) |
| `document_id` | FK→ContractDocument | PDF-и ба ин snapshot мувофиқ |
| `reason` | text | сабаб (finalize / amendment-N) |
| `created_by` | FK→User | |
| `created_at` | timestamptz | **immutable** |

> **Чаро JSONB snapshot ва на танҳо FK-ҳо?** FK-ҳо ба Unit/Client/PaymentPlan метавонанд **баъдан
> тағйир ёбанд** (нарх, ном, KYC); барои санади ҳуқуқӣ **арзиши лаҳзаи имзо** зарур аст. Snapshot
> «point-in-time truth» аст. Trade-off: такрори маълумот; Risk: drift байни snapshot ва live —
> қабулшаванда, зеро snapshot **қасдан** freeze аст.

### 6.5 `ContractDocument` (jadval: `sales_contract_document`)

Файли рендершудаи PDF + hash. Binary дар object storage, metadata дар Postgres.

| Field | Type | Null | Тавсиф |
|---|---|---|---|
| `id` | UUID | не | |
| `contract_id` | FK→Contract | не | |
| `snapshot_id` | FK→ContractSnapshot | ҳа | snapshot-и манбаъ |
| `kind` | enum `DocKind` | не | `draft_preview`\|`final`\|`amendment`\|`termination` |
| `file_id` | FK→FileObject | не | private bucket; signed URL (§20) |
| `sha256_hash` | char(64) | не | hash-и bytes-и PDF (integrity + QR verify) |
| `byte_size` | bigint | не | |
| `page_count` | smallint | ҳа | |
| `is_watermarked` | bool | не | `true` барои `draft_preview` (§9) |
| `generated_by` | enum | не | `system`\|`user` |
| `generated_at` | timestamptz | не | |
| `verify_token` | varchar(64) | ҳа | токени QR/verify (§10); unique |
| `superseded_by_id` | FK→ContractDocument | ҳа | версияи навтар (amendment) |

**Индекс:** `(sha256_hash)`, `(verify_token) unique`, `(company_id, contract_id, kind)`.

### 6.6 `ContractAmendment` (jadval: `sales_contract_amendment`)

Санади иловагӣ, ки Contract-и имзошударо тағйир медиҳад (§12).

| Field | Type | Null | Тавсиф |
|---|---|---|---|
| `id` | UUID | не | |
| `contract_id` | FK→Contract | не | |
| `amendment_no` | smallint | не | пайдарпай per contract (1,2,…) |
| `amendment_type` | enum `AmendmentType` | не | `price`\|`payment_plan`\|`handover_date`\|`party`\|`terms`\|`mixed` |
| `status` | enum `AmendmentStatus` | не | `draft`\|`signed`\|`cancelled` |
| `template_version_id` | FK→ContractTemplateVersion | ҳа | template-и амендмент (агар алоҳида) |
| `before_snapshot_id` | FK→ContractSnapshot | не | snapshot пеш аз тағйир |
| `after_snapshot_id` | FK→ContractSnapshot | ҳа | snapshot баъди тағйир (set вақти signed) |
| `document_id` | FK→ContractDocument | ҳа | PDF-и амендмент |
| `delta` | JSONB | не | тағйироти дақиқ `{field: {from, to}}` |
| `reason` | text | не | ҳатмӣ |
| `signed_at` | timestamptz | ҳа | |
| `created_by` | FK→User | ҳа | |

### 6.7 `ContractParty` (jadval: `sales_contract_party`)

Тарафҳо (buyer/seller ва namoyandagon); барои co-buyer ва имзокунандаи ORG.

| Field | Type | Тавсиф |
|---|---|---|
| `contract_id` | FK | |
| `role` | enum `PartyRole` | `buyer`\|`co_buyer`\|`seller`\|`representative`\|`guarantor` |
| `client_id` | FK→Client | ҳа (buyer/co_buyer) |
| `signatory_name` | varchar | номи имзокунанда (snapshot-и лаҳза) |
| `share_percent` | Decimal(5,2) | ҳиссаи моликият (агар co-buyer) |

### 6.8 `ContractNumberSequence` (jadval: `sales_contract_number_seq`)

Ҳолати counter-и рақам ба ширкат (ва танзими формат). Ниг. §8.

| Field | Type | Тавсиф |
|---|---|---|
| `company_id` | FK | |
| `scope_key` | varchar | scope-и reset (масалан `2026` ё `branch:{id}:2026`) |
| `last_value` | bigint | охирин рақами додашуда |
| `pattern` | varchar | формат (§8), масалан `{prefix}-{yyyy}-{seq:00000}` |
| `prefix` | varchar | реквизити ширкат |

### 6.9 Enums (ҷамъбаст)

```
ContractStatus        = draft | pending_signature | signed | active
                        | completed | cancelled | terminated
ContractType          = sale | installment | preliminary | assignment
TemplateVersionStatus = draft | in_review | published | deprecated
DocKind               = draft_preview | final | amendment | termination
AmendmentType         = price | payment_plan | handover_date | party | terms | mixed
AmendmentStatus       = draft | signed | cancelled
PartyRole             = buyer | co_buyer | seller | representative | guarantor
```

> Enum-ҳо расман дар [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) нигоҳ дошта
> мешаванд. **Мутобиқат бо GLOSSARY:** GLOSSARY-и ҷорӣ Contract-ро `draft|active|signed|completed|cancelled`
> қайд кардааст; ин ҳуҷҷат онро бо `pending_signature` ва `terminated` **васеъ** мекунад
> (task-и амалӣ). Ихтилофи номенклатура → Open Question **O-CTR-6** (ба GLOSSARY sync).

### 6.10 Диаграммаи муносибат (ER, кӯтоҳ)

```
ContractTemplate (1) ──< ContractTemplateVersion (1) ──< Contract
                                                            │ (1)
Contract (1) ──< ContractSnapshot (immutable) ──(1)── ContractDocument (PDF + hash)
Contract (1) ──< ContractAmendment ──> before/after Snapshot
Contract (1) ──< ContractParty
Contract (1) ──── Unit            (buyer object; single-active, → ./properties.md)
Contract (1) ──── Client          (buyer party;  → ./clients.md)
Contract (0..1) ── Booking        (origin;        → ./bookings.md)
Contract (1) ──── PaymentPlan ──< Payment   (→ ./payments.md)
Contract (0..1) ── HandoverAct    (супоридани калид; → ./handover.md)
Contract (0..1) ── Sale           (realized;      unit.status=sold)
```

---

## 7. Contract template & placeholders (Қолиб ва placeholder-ҳо)

### 7.1 Формати template
- `body` = матни ҳуқуқӣ бо placeholder-ҳои `{{...}}` (Mustache-монанд, **бе логика/eval** —
  танҳо ивазкунӣ + whitelisted helper). Дастгирии section-и шартӣ содда:
  `{{#if unit.has_parking}} … {{/if}}` (танҳо boolean-и whitelisted).
- Рендер: `body` + `header_html`/`footer_html` → HTML → PDF (§9).
- Танҳо placeholder-ҳои **whitelisted** (§7.2) иҷозат; ҳар placeholder-и номаълум = validation
  error ҳангоми publish (пешгирии typo ва injection).

### 7.2 Namunaи placeholder-ҳо (whitelisted namespace)

| Namespace | Namunaи placeholder | Манбаъ |
|---|---|---|
| `company` | `{{company.legal_name}}`, `{{company.tax_id}}`, `{{company.address}}`, `{{company.director_name}}` | Company/реквизит ([`./companies.md`](./companies.md)) |
| `contract` | `{{contract.number}}`, `{{contract.effective_date}}`, `{{contract.total_amount}}`, `{{contract.total_amount_words}}` | Contract snapshot |
| `client` | `{{client.full_name}}`, `{{client.passport}}`, `{{client.address}}`, `{{client.phone}}` | Client snapshot ([`./clients.md`](./clients.md)) |
| `unit` | `{{unit.code}}`, `{{unit.area_total}}`, `{{unit.rooms}}`, `{{unit.floor}}`, `{{unit.address_full}}` | Unit snapshot ([`./properties.md`](./properties.md)) |
| `price` | `{{price.base_amount}}`, `{{price.discount_amount}}`, `{{price.per_m2}}` | snapshot |
| `payment_plan` | `{{payment_plan.type}}`, `{{payment_plan.down_payment}}`, `{{payment_plan.schedule_table}}` | PaymentPlan ([`./payments.md`](./payments.md)) |
| `handover` | `{{handover.planned_date}}` | Contract |
| `system` | `{{qr_verify}}`, `{{document_hash_short}}`, `{{generated_at}}` | System (§10) |

- **Amount-in-words** (`_words`): TJS/USD ба сухан (тоҷикӣ/русӣ) — i18n helper (Assumption
  **A-CTR-3**: helper-и TJ/RU-и рақам→сухан лозим).
- `schedule_table`: рендери PaymentPlan ҳамчун ҷадвал (аз snapshot, на live).

### 7.3 `placeholders` manifest & validation
`ContractTemplateVersion.placeholders` = рӯйхати placeholder-ҳои дар `body` истифодашуда бо
метадата: `{key, required, type, source}`. Ҳангоми publish:
1. Ҳар placeholder-и `body` бояд дар whitelist бошад → вагарна `contract.template.unknown_placeholder`.
2. Ҳар `required=true` placeholder бояд дар render-context ҳал шавад → вагарна render fail.
3. `checksum` (SHA-256-и body+settings) ҳисоб ва нигоҳ дошта мешавад.

> **Security (injection):** template = **data**, на код. Ҳеҷ `eval`/arbitrary expression;
> танҳо whitelisted key + whitelisted helper (`if`, `formatMoney`, `formatDate`, `words`).
> HTML-и корбар escape мешавад; header/footer танҳо аз template-и Admin-approved (§20).

---

## 8. Contract number (Рақами шартнома)

### 8.1 Формат
- Танзими ба ширкат хос: `pattern` дар `ContractNumberSequence` (§6.8). Namuna:
  - `{prefix}-{yyyy}-{seq:00000}` → `BH-2026-00042`
  - `{branch_code}/{yy}/{seq:0000}` → `DSH/26/0042`
- Токенҳо: `{prefix}`, `{branch_code}`, `{yyyy}`/`{yy}`, `{mm}`, `{seq[:pad]}`.

### 8.2 Таъиншавӣ (allocation)
- Рақам **фақат ҳангоми аввалин finalize/issue** дода мешавад (BR-CTR-05) — на дар `draft`,
  то draft-ҳои партофташуда рақамҳоро «нахӯранд».
- `seq` аз `ContractNumberSequence.last_value` бо **`SELECT … FOR UPDATE`** дар як транзаксия
  зиёд мешавад (ба тарзи booking/stock concurrency, ниг. [`../DECISIONS.md`](../DECISIONS.md)),
  то ду Contract ҳамзамон як рақам нагиранд.
- `scope_key` reset-и солона/филиалиро идора мекунад (масалан ҳар сол аз 1).

> **Decision — рақам дар finalize, gapless-и «best effort».**
> **Rationale:** рақами пайдарпайи расмӣ (ҳуқуқӣ/муҳосибӣ) талаб мешавад; `FOR UPDATE`
> uniqueness ва тартибро кафолат медиҳад.
> **Trade-off:** rollback-и транзаксия пас аз allocation метавонад **gap** гузорад (рақам
> «сӯхт»); gapless-и мутлақ concurrency-ро сериалӣ мекунад (bottleneck).
> **Risk:** аудити ҳуқуқӣ талаби бе-gap → mitigations: `number_seq` + gap-detection report;
> агар қонун бе-gap талаб кунад → Open Question **O-CTR-2** (сиёсати gapless қатъӣ).
> **Alternative (рад):** UUID/random number — юникӣ, вале барои санади ҳуқуқии маҳаллӣ
> ғайриқобили қабул; Alternative (рад): allocation дар `draft` — draft-ҳои партофта gap зиёд.

### 8.3 Инвариантҳо
- `(company_id, number)` **unique** (BR-CTR-05).
- Пас аз таъин, `number` **immutable**; тағйир танҳо тавассути cancellation + шартномаи нав.

---

## 9. Generated PDF (Генератсияи PDF)

### 9.1 Раванд
```
finalize/sign  ──►  build render-context аз ContractSnapshot (freeze)
               ──►  render template_version.body + header/footer  → HTML
               ──►  HTML → PDF  (Celery task, deterministic)
               ──►  compute sha256_hash(pdf_bytes)
               ──►  store PDF → object storage (private bucket)
               ──►  ContractDocument{kind=final, sha256_hash, verify_token}
               ──►  emit contract.document.generated
```
- **Deterministic render:** ҳамон snapshot → ҳамон HTML; вале **hash-и PDF-и byte-level
  метавонад аз метадата (timestamp дар PDF) фарқ кунад** → рендер бояд метадата-и
  тағйирёбандаро (creation date дар PDF) fix кунад, то hash **репродуксияшаванда** бошад
  (Assumption **A-CTR-4**: PDF metadata normalized; вагарна hash танҳо барои as-stored эътибор дорад).
- **Async:** render дар Celery (метавонад чанд сония гирад); Contract фавран `pending_signature`
  мешавад, PDF баъд омода. UI progress/notification.

### 9.2 Draft preview ва watermark
- Дар `draft` корбар метавонад **preview** гирад (`kind=draft_preview`, `is_watermarked=true`,
  water-mark «ЛОЙИҲА / ЧЕРНОВИК / DRAFT», бе `number`, бе QR-и эътибор).
- Preview **snapshot насозад ва number надиҳад** — танҳо визуалӣ.

### 9.3 QR ва hash дар footer
- Footer-и PDF: `contract.number`, `document_hash_short` (масалан 12 аломати аввали hash) ва
  **QR** (§10). Ҳар саҳифа footer дорад (integrity-и визуалӣ).

> **Open Question O-CTR-3:** stack-и рендери PDF (масалан WeasyPrint/HTML→PDF ё LibreOffice
> headless ё сервиси ҷудогона) — интихоби техникӣ ҳанӯз қатъӣ нест; талабот: deterministic,
> Кириллӣ/шрифтҳои тоҷикӣ-русӣ, embedded fonts, QR.

---

## 10. Immutable signed snapshot, hashing & QR verify

### 10.1 Snapshot-и тағйирнопазир
- Ҳангоми `finalize/sign` `ContractSnapshot` (§6.4) сохта мешавад — **freeze**-и тамоми шартҳо.
- Snapshot **append-only**: UPDATE/DELETE манъ (DB-level + service-level). Ҳар amendment
  snapshot-и **нав** (`seq+1`) месозад; кӯҳна нигоҳ дошта мешавад (traceability).
- `Contract.current_snapshot_id` = охирини эътиборнок.

### 10.2 Document hashing (SHA-256)
- Ҳар `ContractDocument` `sha256_hash`-и **bytes-и PDF**-ро нигоҳ медорад.
- Илова: `ContractSnapshot.snapshot_hash` = SHA-256-и **canonical JSON**-и шартҳо (integrity-и
  маълумот, мустақил аз рендер).
- Ин ду ба:
  - **Tamper detection:** ҳар кас PDF-и downloaded-ро hash карда, бо DB муқоиса карда метавонад.
  - **Non-repudiation-lite:** «ин байтҳо дар ин лаҳза имзо шуданд».

> **Decision — hash-и ҳуҷҷат + snapshot-и immutable ба ҷои таҳрири мустақим.**
> **Rationale:** санади ҳуқуқӣ бояд **тағйирнопазир ва санҷидашаванда** бошад (audit/суд).
> **Trade-off:** ислоҳ гаронтар (amendment/reissue), storage-и бештар (нусхаҳои версия).
> **Risk:** hash ≠ имзои криптографии ҳуқуқӣ (ЭЦП) — танҳо integrity, на identity-и имзокунанда →
> mitigations: e-signature-и ҳуқуқӣ = future (O-CTR-1); MVP wet-ink + scan.
> **Alternative (рад):** таҳрири озоди Contract + audit-log танҳо — audit-log tamper-ро сабт
> мекунад, вале ҳуҷҷат-и «final» -и қатъӣ намедиҳад; барои санади ҳуқуқӣ нокофӣ.

### 10.3 QR verify (public)
- Дар PDF QR ба URL: `https://{public}/verify/{verify_token}` (`verify_token` = random 32+ байт,
  unique, бе маънои дохилӣ — на contract_id-и ошкор).
- **Public verify endpoint** (unauth, rate-limited) бармегардонад **танҳо**:
  ```json
  {
    "valid": true,
    "company_name": "…",           // номи ошкори ширкат
    "contract_number": "BH-2026-00042",
    "status": "signed",            // signed | active | completed | terminated
    "document_hash": "a1b2…",      // барои муқоиса бо PDF-и дар даст
    "signed_at": "2026-05-10",
    "amended": true,               // оё amendment дорад
    "latest_version_hash": "c3d4…"
  }
  ```
- **Ҳеҷ PII:** ном/паспорт/нарх/график/Client бармегардонда **намешавад** (BR-CTR-13).
- Агар `terminated`/`cancelled` → `valid:false` + `status` (то шахс донад ҳуҷҷат дигар эътибор
  надорад).
- `verify_token` барои ҳар `ContractDocument` (яъне ҳар version/amendment) ҷудо; QR-и кӯҳна
  версияи кӯҳнаро нишон медиҳад + огоҳӣ «версияи навтар мавҷуд».

> **Security:** token опак (opaque) — enumeration-ро душвор мекунад; rate-limit + CAPTCHA дар
> verify (§20). Верификатсия **read-only** ва бе session.

---

## 11. Workflow & state machine (`draft … terminated`)

### 11.1 `ContractStatus` ва маъно

| status | Маъно | Unit.status-и мувофиқ (тахминӣ) |
|---|---|---|
| `draft` | сохта шуд, таҳриршаванда; бе number, бе snapshot | `reserved` (агар Booking) / `available` |
| `pending_signature` | finalize шуд: number + snapshot + PDF-и final омода; интизори имзо | `reserved`/`contracted` |
| `signed` | тарафҳо имзо карданд (`signed_at` set); snapshot lock | `contracted` |
| `active` | эътибор дорад, дар иҷро (пардохт/сохтмон идома) | `contracted` |
| `completed` | иҷрои пурра: пардохт + handover (BR-CTR-11) → Sale | `sold` |
| `cancelled` | пеш аз имзо бекор шуд (draft/pending) | `available` (озод) |
| `terminated` | баъд аз имзо қатъ шуд (расмӣ, бо reason) | `available`/`blocked` (сторно) |

### 11.2 State transition table

Легенда: ✅ иҷозат, — манъ.

| From \ To | draft | pending_signature | signed | active | completed | cancelled | terminated |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| **draft** | — | ✅ finalize | — | — | — | ✅ | — |
| **pending_signature** | ✅¹ back-to-draft | — | ✅ sign | — | — | ✅ | — |
| **signed** | — | — | — | ✅ activate | — | — | ✅² |
| **active** | — | — | — | — | ✅³ | — | ✅² |
| **completed** (terminal) | — | — | — | — | — | — | ✅⁴ (истиснопазир) |
| **cancelled** (terminal) | — | — | — | — | — | — | — |
| **terminated** (terminal) | — | — | — | — | — | — | — |

- ¹ **back-to-draft** аз `pending_signature`: танҳо агар **ҳанӯз имзо нашуда**; snapshot/number
  **боқӣ** (number «сӯхта» намешавад), PDF re-generate ҳангоми дубора finalize. Permission
  `contract.edit` + reason.
- ² **terminate** (баъд аз имзо): расмӣ, ҳатман `termination_reason_id` + amendment/акти қатъ;
  Payment → reversal (сторно, [`./payments.md`](./payments.md)); Unit озод.
- ³ **complete**: танҳо агар BR-CTR-11 иҷро (пардохти пурра ва/ё handover-и имзошуда).
- ⁴ `completed → terminated` = ҳолати истиснопазир (масалан бекоркунии судӣ пас аз супоридан);
  талаби permission-и махсус + Legal + reversal-и мураккаб → Open Question **O-CTR-5**.

### 11.3 Happy path (пайдарпаии асосӣ)

```
Booking (фаъол)  ──► create Contract (draft)  [нарх/тахфиф аз Booking snapshot]
      │  fill placeholders, attach PaymentPlan, KYC=VERIFIED
      ▼
   finalize ──► allocate number (FOR UPDATE) ──► ContractSnapshot(seq=1)
             ──► render PDF (Celery) ──► sha256 ──► ContractDocument(final) ──► QR token
      │  status = pending_signature
      ▼
   sign (wet-ink scan upload ё e-sign future) ──► signed_at set ──► status=signed
      │  Booking → converted ; Unit → contracted
      ▼
   activate ──► status=active  (пардохтҳо, [./payments.md])
      │
      ├─► fully paid + handover signed ──► status=completed ──► create Sale ──► Unit=sold
      └─► проблема ──► terminate (reason, reversal) ──► Unit озод
```

### 11.4 Cancellation & termination (эффектҳо)

| Амал | Пеш аз имзо | Баъд аз имзо |
|---|---|---|
| Ном | `cancelled` | `terminated` |
| Reason | `cancel_reason` (text) | `termination_reason_id` (FK enum) + amendment/акт |
| Unit | озод → `available` | озод → `available`/`blocked` |
| Booking | агар буд → боз `active`/expire (business rule) | — |
| Payment | пешпардохт → refund/reversal | тамоми пардохт → reversal (сторно), бо шартҳои ҷарима (Assumption **A-CTR-5**) |
| Document | draft/preview боқӣ | `termination` document (PDF + hash) сохта мешавад |
| QR verify | — | `valid:false`, `status=terminated` |

> Ҳама эффектҳои молиявӣ тавассути [`./payments.md`](./payments.md) (immutable ledger); Contract
> **худаш** Payment-ро тағйир намедиҳад, балки event/service мефиристад.

---

## 12. Amendments (Доп. соглашение / тағйироти баъдиимзо)

### 12.1 Принсип
- Contract-и **имзошуда immutable** аст (BR-CTR-06). Ҳар тағйири шарт (нарх, PaymentPlan, санаи
  супоридан, тараф) = `ContractAmendment`-и алоҳида, ки:
  1. `before_snapshot` (ҳолати ҷорӣ) -ро сабт мекунад,
  2. `delta` (тағйироти дақиқ) -ро нигоҳ медорад,
  3. баъди имзо `after_snapshot` (snapshot-и нав, `seq+1`) + PDF-и амендмент месозад,
  4. `Contract.current_snapshot_id` -ро ба snapshot-и нав нав мекунад.
- Contract-и асосӣ ва snapshot-ҳои кӯҳна **боқӣ** мемонанд (traceability ва ҳуқуқӣ).

### 12.2 Намунаи `delta`
```json
{
  "amendment_no": 1,
  "type": "payment_plan",
  "reason": "Дархости харидор — тамдиди рассрочка аз 12 ба 18 моҳ",
  "delta": {
    "payment_plan.type": {"from": "installment_12m", "to": "installment_18m"},
    "payment_plan.monthly_amount": {"from": "4166.67", "to": "2777.78"},
    "total_amount": {"from": "50000.00", "to": "51500.00"}
  }
}
```

### 12.3 Қоидаҳо
- Amendment танҳо ба Contract-и `signed`/`active` (на `draft`/`completed`/`terminated`).
- `amendment_no` пайдарпай per contract; PDF-и амендмент рақами вобаста дорад
  (масалан `BH-2026-00042/ДС-1`).
- Тағйири нарх дар amendment метавонад **discount approval**-и навро талаб кунад
  ([`./bookings.md`](./bookings.md)).
- Тағйири PaymentPlan → service-и Payments PaymentPlan-и навро месозад/версия мекунад
  ([`./payments.md`](./payments.md)); пардохтҳои қаблӣ **боқӣ** (reallocation тибқи қоида).
- Event `contract.amended` (§16).

> **Decision — amendment ба ҷои mutable Contract.**
> **Rationale:** мутобиқи принсипи умумии immutable-ledger (Payment/Sale/нарх); санади ҳуқуқӣ
> «тарҷумаи ҳол»-и худро нигоҳ дорад. **Trade-off:** UI/UX мураккабтар (версияҳо). **Risk:**
> корбар «танҳо як рақамро иваз кунам» интизор дорад → mitigations: UI амендментро содда, бо
> preview-и delta. **Alternative (рад):** in-place edit + audit-diff — audit тағйирро мебинад,
> вале «санади иловагии имзошуда»-и ҳуқуқӣ намедиҳад.

---

## 13. Handover linkage (Пайванди супоридани калид)

- **Handover (супоридани калид / передача ключей)** = санади расмии супурдани Unit ба харидор
  (акт приёма-передачи). Домени пурраи Handover = **Operations (Later)**; ин ҷо танҳо **linkage**.
- `Contract.planned_handover_date` — санаи ба нақшагирифта (аз snapshot/матн).
- `Contract.handover_act_id` FK→`HandoverAct` ([`./handover.md`](../07-workflows/handover-warranty.md)) — set вақте акт
  имзо мешавад.
- **Эффект:** имзои handover event `handover.completed` мефиристад → Contract service
  (агар пардохт пурра бошад) → `completed` + create `Sale` + Unit → `sold` (BR-CTR-11).
- **Milestone:** «супоридани калид» дар график/лоиҳа milestone аст (ниг. GLOSSARY «Milestone»);
  Contract онро ба сатҳи фурӯш пайваст мекунад.

> **Assumption A-CTR-2:** шарти `completed` = (пардохти пурра) **ВА** (handover имзошуда) барои
> `sale`; барои баъзе навъҳо (масалан `preliminary`) handover нест — қоида per `contract_type`.
> Тасдиқи бизнес лозим.
>
> **Open Question O-CTR-4:** оё Contract метавонад пеш аз handover `completed` шавад (масалан
> пардохти пурра вале сохтмон нотамом) — «фурӯхта, вале супорида нашуда»? Ҳолати мобайнӣ лозим?

---

## 14. Permissions (Салоҳиятҳо)

> Матритсаи пурра: [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md).
> Формат = `"domain.action"` (RBAC + scope, ниг. [`../DECISIONS.md`](../DECISIONS.md)).

| Permission code | Амал | Scope-и маъмул |
|---|---|---|
| `contract.view` | дидани Contract/PDF | own / branch / company |
| `contract.create` | сохтани draft (аз Booking/Unit) | branch |
| `contract.edit` | таҳрири draft/pending (пеш аз имзо) | own / branch |
| `contract.finalize` | draft → pending (number+snapshot+PDF) | branch |
| `contract.sign` | pending → signed (upload скан/e-sign) | branch (Head/Legal) |
| `contract.activate` | signed → active | branch |
| `contract.complete` | active → completed | branch (+ payment/handover guard) |
| `contract.cancel` | draft/pending → cancelled | branch |
| `contract.terminate` | signed/active → terminated | company (Head/Legal) |
| `contract.amend` | сохтани amendment | branch (Legal review) |
| `contract.document.download` | download-и PDF (signed URL) | own / branch (audit) |
| `contract.template.manage` | template + version (publish) | company (Admin/Legal) |
| `contract.number.manage` | формати рақам (pattern/prefix) | company (Admin) |

- **Customer (portal):** `contract.view` (own) + `contract.document.download` (own) — **read-only**;
  ҳеҷ edit/finalize/sign (ниг. [`./customer-portal.md`](./clients.md)).
- **Authorization пеш аз signing URL:** ҳар download → санҷиши permission + scope + tenant,
  баъд signed URL (§20).

---

## 15. API considerations (Мулоҳизаҳои API)

> Endpoint-ҳои дақиқ: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md).
> REST, versioned `/api/v1/`, unified error envelope, drf-spectacular OpenAPI, cursor pagination.

| Method | Path | Мақсад |
|---|---|---|
| `POST` | `/api/v1/contracts` | сохтани draft (body: `unit_id`, `client_id`, `booking_id?`, `template_id`); Idempotency-Key |
| `GET` | `/api/v1/contracts?status=&unit=&client=&q=` | рӯйхат (cursor) |
| `GET` | `/api/v1/contracts/{id}` | тафсилот (snapshot summary, document links) |
| `PATCH` | `/api/v1/contracts/{id}` | таҳрири draft (If-Match: `row_version`) |
| `POST` | `/api/v1/contracts/{id}:finalize` | draft → pending (allocate number, snapshot, render PDF); Idempotency-Key |
| `POST` | `/api/v1/contracts/{id}:sign` | pending → signed (body: `signed_at`, `signed_document_file_id?`) |
| `POST` | `/api/v1/contracts/{id}:activate` | signed → active |
| `POST` | `/api/v1/contracts/{id}:complete` | active → completed (guard: payment/handover) |
| `POST` | `/api/v1/contracts/{id}:cancel` | cancel (body: `reason`) |
| `POST` | `/api/v1/contracts/{id}:terminate` | terminate (body: `termination_reason_id`, `reason`); Idempotency-Key |
| `POST` | `/api/v1/contracts/{id}/amendments` | сохтани amendment (body: `type`, `delta`, `reason`) |
| `POST` | `/api/v1/contracts/{id}/amendments/{aid}:sign` | имзои amendment |
| `GET` | `/api/v1/contracts/{id}/documents` | рӯйхати PDF (version/amendment) |
| `GET` | `/api/v1/contracts/{id}/documents/{did}/download` | signed URL (authz-before-sign, audit) |
| `POST` | `/api/v1/contracts/{id}/documents:preview` | draft preview (watermark, бе number) |
| `GET` | `/api/v1/contract-templates` / `POST .../versions` / `POST .../versions/{v}:publish` | template management |
| `GET` | `/api/v1/public/verify/{verify_token}` | **public** verify (unauth, rate-limited, бе PII) |

- **Idempotency-Key** барои `POST contracts`, `:finalize`, `:terminate`, `amendments`
  (unsafe repeatable) — ниг. [`../DECISIONS.md`](../DECISIONS.md).
- **Optimistic locking** (`row_version` / `If-Match`) барои `PATCH`/transition → `409
  contract.version_conflict`.
- **Транзисияҳо** ҳамчун RPC-style sub-resource (`:action`), бо permission-check пеш аз side-effect.

### Namunaи finalize response (short)
```json
{
  "id": "…",
  "number": "BH-2026-00042",
  "status": "pending_signature",
  "snapshot_id": "…",
  "document": {
    "id": "…",
    "kind": "final",
    "sha256_hash": "a1b2c3…",
    "verify_url": "https://verify.example/verify/9f8e…",
    "download": "pending"      // Celery render дар ҷараён
  },
  "row_version": 3
}
```

Формати хатогӣ — unified envelope: [`../06-api/errors.md`](../06-api/errors.md). Namunaи error code:
`contract.transition_forbidden`, `contract.kyc_required`, `contract.payment_plan_required`,
`contract.discount_not_approved`, `contract.unit_already_contracted`,
`contract.template_not_published`, `contract.version_conflict`, `contract.already_signed`.

---

## 16. Events (Ҳодисаҳо)

> Event bus + шакли умумӣ: [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md).
> WS payload: [`../06-api/websocket-events.md`](../06-api/websocket-events.md). Cross-domain фақат
> тавассути event/service (direct ORM reach-in манъ).

| Event | Вақти тавлид | Consumers (намуна) |
|---|---|---|
| `contract.created` | draft нав | analytics, notif |
| `contract.finalized` | number+snapshot+PDF омода | Unit (→ contracted-guard), notif, WS |
| `contract.document.generated` | PDF render тамом | download-ready notif, portal |
| `contract.signed` | signed_at set | Booking (→ converted), Unit (→ contracted), Payments (activate plan), notif |
| `contract.activated` | → active | Payments, reporting |
| `contract.amended` | amendment signed | Payments (plan version), analytics, WS |
| `contract.completed` | → completed | **Sales** (create Sale), Unit (→ sold), reporting, notif |
| `contract.cancelled` | → cancelled | Unit (озод), Booking, Payments (refund), notif |
| `contract.terminated` | → terminated | Unit (озод), Payments (reversal), notif, verify-invalidate |

Envelope (намуна):
```json
{
  "event": "contract.signed",
  "version": 1,
  "company_id": "…",
  "occurred_at": "2026-07-25T09:12:00Z",
  "request_id": "…",
  "actor": {"type": "user", "id": "…"},
  "data": {"contract_id": "…", "number": "BH-2026-00042", "unit_id": "…", "client_id": "…"}
}
```

> **Атомият (муҳим):** `finalize`/`sign`/`complete` тағйироти чандкамераро дар бар мегиранд
> (Contract + number + snapshot + Unit.status + Booking + Payment). Барои пешгирии ҳолати
> ноустувор: тағйироти DB дар **як транзаксия** (Contract snapshot + number), Unit/Booking/Payment
> тавассути **transactional outbox** (event баъд аз commit) идора мешаванд. Consumer-ҳо
> idempotent (бо `event_id`). Ниг. [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md).

---

## 17. Validation (Санҷиш)

| Мавзӯъ | Қоида | Error code |
|---|---|---|
| Unit/Client | `unit_id`, `client_id` мавҷуд, ҳамон `company_id` | `contract.reference_invalid` |
| Single active | Unit Contract-и фаъоли дигар надорад (BR-CTR-03) | `contract.unit_already_contracted` |
| KYC | `client.kyc_status=VERIFIED` пеш аз finalize (BR-CTR-08) | `contract.kyc_required` |
| PaymentPlan | мавҷуд ва `sum(schedule) = total_amount` | `contract.payment_plan_mismatch` |
| Discount | тахфифи болотар аз ҳад → approval-и тасдиқшуда | `contract.discount_not_approved` |
| Template | version-и `published` (BR-CTR-08) | `contract.template_not_published` |
| Placeholders | ҳама `required` ҳал шуда | `contract.placeholder_unresolved` |
| Amount | `total_amount = base_amount − discount_amount ≥ 0`; Decimal, currency ∈ {TJS,USD} | `contract.amount_invalid` |
| Number | танҳо дар finalize, unique per company | `contract.number_conflict` |
| Transition | тибқи §11.2 | `contract.transition_forbidden` |
| Terminate | `termination_reason_id` + reason мавҷуд | `contract.termination_reason_required` |
| Optimistic lock | `row_version` мувофиқ | `contract.version_conflict` |

Формати хатогӣ — [`../06-api/errors.md`](../06-api/errors.md).

---

## 18. Edge cases (Ҳолатҳои канорӣ)

| # | Ҳолат | Рафтори интизорӣ |
|---|---|---|
| E1 | Ду finalize ба як Contract ҳамзамон | Idempotency-Key + `FOR UPDATE`; дуюм → ҳамон натиҷа ё `409 already_finalized` |
| E2 | Ду Contract-и draft ба як Unit finalize ҳамзамон | single-active guard: дуюм → `contract.unit_already_contracted` |
| E3 | Finalize вале Client KYC=PENDING | рад: `contract.kyc_required` |
| E4 | Тахфиф баъд аз finalize иваз шавад | манъ; фақат amendment (нарх) + approval-и нав |
| E5 | Template version баъди finalize deprecated шуд | Contract боқӣ (ба `template_version_id`-и freeze пайваст); эътибор надорад |
| E6 | PDF render (Celery) шикаст хӯрд | Contract дар `pending_signature`, `document.download=pending`; retry; alert; корбар «баъдтар» |
| E7 | Back-to-draft пас аз finalize (ҳанӯз имзо нашуда) | иҷозат; number боқӣ (нахӯҳад «сӯхт»), PDF re-generate дар finalize-и дубора |
| E8 | Sign вале скани имзошуда upload нашуд | Assumption **A-CTR-6**: `signed_at` бе скан иҷозат (wet-ink offline), скан баъдтар upload; ё скан ҳатмӣ — Open Question O-CTR-7 |
| E9 | Amendment ба Contract-и `terminated` | манъ (§12.3) |
| E10 | QR-и версияи кӯҳна скан шуд (баъди amendment) | verify версияи кӯҳнаро + огоҳӣ «версияи навтар мавҷуд», `latest_version_hash` |
| E11 | Client merge баъди имзои Contract (ниг. [`./clients.md`](./clients.md)) | Contract ба `client_id`-и survivor re-point; snapshot-и имзошуда **боқӣ** (номи лаҳза freeze) |
| E12 | Complete вале пардохт нопурра | рад: `contract.completion_blocked` (BR-CTR-11) |
| E13 | Валютаи Unit баъди draft иваз шуд | draft снапшот надорад → refetch; агар finalize шуда → snapshot-и freeze эътибор дорад |
| E14 | Verify token brute-force | rate-limit + opaque token + CAPTCHA (§20) |

---

## 19. Failure scenarios (Сенарияҳои нокомӣ)

| # | Нокомӣ | Таъсир | Mitigation |
|---|---|---|---|
| F1 | Object storage дастнорас ҳангоми PDF store | document ноомода | render идемпотент, retry (Celery), `document.download=pending`; hash баъди store |
| F2 | Number allocation race | ду Contract як number | `SELECT FOR UPDATE` дар sequence + unique constraint (backstop) |
| F3 | Celery down → render queue меистад | download дер | queue durable, catch-up дар restart; alert; finalize худаш идемпотент |
| F4 | Event `contract.signed` двойная доставка | Booking/Unit ду бор навсозӣ | consumer idempotent бо `event_id` |
| F5 | Snapshot сохта, вале commit fail | ҳолати нимкора | snapshot+number дар **як транзаксия**; fail → rollback пурра |
| F6 | hash нодуруст (файли вайрон) | integrity вайрон | hash баъди store + verify-read; несоответствие → alert + re-render |
| F7 | Cross-tenant Contract дастрас | **CRITICAL leak** | tenant-scoped manager + CI gate test (§23) |
| F8 | verify endpoint DDoS/enumeration | leak/overload | rate-limit, opaque token, CAPTCHA, WAF, кэши статуси public |
| F9 | Терминатсия вале Payment reversal fail | ledger ноҳамоҳанг | terminate = 2-фазагӣ: Contract → terminating, Payment reversal тасдиқ, баъд `terminated`; compensation |

---

## 20. Security & PII (Амният ва маълумоти шахсӣ)

> Threat model: [`../08-security/threat-model.md`](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL):** ҳар query аз tenant-scoped manager; `company_id` аз client
  қабул намешавад (аз JWT/membership). CI gate test (§23).
- **PII дар Contract:** ном, паспорт/ID, суроға, телефон, нарх, график — ҳама PII/ҳассос. PDF-и
  final PII-и пурра дорад.
  - **Private bucket + signed URL; authorization ПЕШ аз signing** — URL танҳо баъди санҷиши
    `contract.document.download` + scope + tenant тавлид; TTL кӯтоҳ (масалан 5 дақ).
  - Download-и PDF **audit** мешавад (ким, кай, кадом ҳуҷҷат).
- **Verify endpoint бе PII (CRITICAL):** public verify танҳо number/status/hash/company_name
  бармегардонад — **ҳеҷ ном/паспорт/нарх/Client** (BR-CTR-13); opaque token; rate-limit + CAPTCHA;
  enumeration-guard.
- **Template injection:** placeholder = data, whitelisted key+helper; ҳеҷ eval; корбар-input
  escape; header/footer танҳо аз Admin-approved template (§7.3).
- **Document integrity:** `sha256_hash` барои tamper detection; snapshot immutable (append-only)
  дар DB + service guard.
- **PII дар event/log:** payload-и event танҳо ID + number + request_id — **бе** паспорт/нарх/матн.
- **Super Admin:** ба матни Contract дастрасӣ надорад ба ғайр аз support explicit + audit (ниг.
  threat model).
- **Retention/анонимизатсия:** санади ҳуқуқӣ одатан retention-и дароз талаб мекунад (қонунӣ);
  «right to be forgotten» бо санади ҳуқуқии имзошуда ихтилоф дорад → **Open Question O-CTR-8**
  (муддат ва тарзи анонимизатсия бидуни вайрон кардани ҳуҷҷати ҳуқуқӣ).

---

## 21. Audit (Аудит)

> Формати `audit_log`: [`../DECISIONS.md`](../DECISIONS.md) ва [`../08-security/`](../08-security/).

- **Амалҳои audit-шаванда (append-only):** create, edit (draft, old/new diff), finalize
  (number allocated), document generated (+hash), sign, activate, complete, cancel, terminate,
  amend (delta), document download, template publish, number-pattern change.
- Ҳар сабт: `actor, company, branch, role, action, entity_type='contract', entity_id, old, new,
  reason, request_id, ip, user_agent, ts, source`.
- **hash дар audit:** ҳангоми `sign`/`finalize` `sha256_hash` дар audit сабт мешавад
  (non-repudiation-lite).
- `ContractSnapshot` + `ContractStatusHistory` (view-и махсуси transition, паралели audit) =
  тарҷумаи ҳоли ҳуқуқӣ.
- Audit **immutable** (ledger-like); таҳрир/ҳазф манъ.

---

## 22. Performance (Ҳосилнокӣ)

- Индексҳои §6.1: `(company_id, status)`, unique `(company_id, number)`, single-active partial
  index, `(company_id, planned_handover_date) WHERE status='active'` (handover reminder sweep).
- **PDF render async** (Celery) — hech гоҳ дар request-cycle; финализатсия зуд бармегардад,
  document баъдтар.
- **Verify public** — статуси verify (number/status/hash) кэш дар Redis (TTL кӯтоҳ), то verify-и
  зиёд DB-ро бор накунад; invalidate ҳангоми terminate/amend.
- List-view бе N+1: prefetch `current_document` + snapshot summary; PDF binary ҳеҷ гоҳ дар list.
- Snapshot JSONB — read-mostly; index-и GIN танҳо агар jsonb query лозим (одатан не).
- Handover reminder + payment-overdue sweep (Celery Beat) аз partial index — scan-и хурд.

---

## 23. Testing (Санҷиш)

- **Tenant isolation (CRITICAL, CI gate):** корбари Company A ба Contract/PDF/verify-и Company B
  → `404`; download signed URL cross-tenant манъ.
- **State machine:** ҳама from→to-и §11.2 (иҷозат/манъ), терминалӣ (cancelled/terminated), back-to-draft.
- **Invariant:** single-active Unit (E2); «signed ⇒ snapshot NOT NULL + number NOT NULL»;
  «completed ⇒ Sale + Unit=sold»; «terminated ⇒ termination_reason NOT NULL».
- **Number:** concurrency (F2) — 100 finalize паралел → рақамҳои unique, бе такрор; формат-и pattern.
- **Snapshot immutability:** UPDATE/DELETE-и snapshot → рад (DB + service).
- **Hashing:** re-hash-и stored PDF = `sha256_hash`; tamper (byte иваз) → несоответствие ошкор.
- **QR verify:** response бе PII (assert набудани ном/паспорт/нарх); terminated → `valid:false`;
  version-и кӯҳна → огоҳӣ; rate-limit.
- **Idempotency:** дубораи `:finalize`/`:terminate`/`amendments` бо ҳамон key → як натиҷа.
- **Guards:** finalize бе KYC/PaymentPlan/approval → рад; complete бе пардохт → рад.
- **Amendment:** delta дуруст, before/after snapshot, `current_snapshot_id` навсозӣ, PaymentPlan re-version.
- **Optimistic lock:** ду PATCH → яке `409`.
- **PDF determinism (агар A-CTR-4):** ҳамон snapshot → ҳамон hash (metadata normalized).

---

## 24. Risks (Хатарҳо)

| Хатар | Эҳтимол/Таъсир | Mitigation |
|---|---|---|
| Cross-tenant leak (Contract/PDF/verify) | паст/**CRITICAL** | tenant-scoped manager + CI gate (§23) |
| PII leak тавассути verify/signed URL/log | миёна/баланд | verify бе PII, authz-before-sign, TTL кӯтоҳ, log бе PII |
| Number gap → эрод-и ҳуқуқӣ/муҳосибӣ | миёна/миёна | `FOR UPDATE` + gap-report; сиёсати gapless (O-CTR-2) |
| Snapshot drift ё mutable-и тасодуфӣ | паст/баланд | append-only DB + service guard + тести immutability |
| Hash ≠ имзои ҳуқуқӣ (интизории нодуруст) | миёна/миёна | ҳуҷҷат равшан «integrity, на ЭЦП»; e-sign = future (O-CTR-1) |
| PDF render nondeterministic → verify mismatch | миёна/миёна | metadata normalize (A-CTR-4); hash = as-stored |
| Template version-и нодуруст published | паст/баланд | `in_review`+approval, preview, changelog ҳатмӣ |
| Termination бе reversal-и дуруст → ledger drift | паст/баланд | 2-фазагӣ + compensation, тест-и invariant |
| «Санади ҳуқуқӣ» вале e-sign нест → эътибори ҳуқуқӣ | миёна/баланд | wet-ink + scan дар MVP; ҳуқуқшинос тасдиқ (O-CTR-1) |

---

## 25. Assumptions (Фарзияҳо)

> Сарчашмаи ягона: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md). Ин ҷо танҳо ба Contract хос.

- **A-CTR-1:** MVP = имзои дастӣ (wet-ink) + upload-и скани имзошуда; e-signature-и ҳуқуқӣ = future.
- **A-CTR-2:** `completed` = (пардохти пурра) ВА (handover имзошуда) барои `sale`; per `contract_type` фарқ.
- **A-CTR-3:** Helper-и «рақам → сухан» (amount in words) барои TJ/RU мавҷуд/сохта мешавад.
- **A-CTR-4:** PDF metadata (creation date) normalize мешавад, то `sha256_hash` репродуксияшаванда бошад; вагарна hash танҳо as-stored эътибор дорад.
- **A-CTR-5:** Термин термин-и ҷарима (penalty) ҳангоми termination аз матни Contract/қонун меояд; ҳисоб дар Payments.
- **A-CTR-6:** `signed_at` метавонад бе upload-и фаврии скан гузошта шавад (wet-ink offline), скан баъдтар (ниг. O-CTR-7).

---

## 26. Open questions

> Сарчашмаи ягона: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md). Марбут ба GLOSSARY [Q-006]
> (e-sign), [Q-007] (PDF).

- **O-CTR-1:** E-signature-и ҳуқуқӣ-эътиборнок (ЭЦП/qualified) — кай ва кадом провайдер? (GLOSSARY Q-006)
- **O-CTR-2:** Оё қонун рақами **бе-gap** (gapless қатъӣ)-и Contract талаб мекунад? (сериализатсия vs performance)
- **O-CTR-3:** Stack-и рендери PDF (deterministic, Кириллӣ/тоҷикӣ, embedded fonts, QR)? (GLOSSARY Q-007)
- **O-CTR-4:** Ҳолати «фурӯхта, вале супорида нашуда» — оё `completed` пеш аз handover иҷозат?
- **O-CTR-5:** `completed → terminated` (бекоркунии судӣ пас аз супоридан) — раванди reversal-и мураккаб?
- **O-CTR-6:** Sync-и enum `ContractStatus` бо GLOSSARY (илова `pending_signature`, `terminated`).
- **O-CTR-7:** Оё upload-и скани имзошуда пеш аз `signed` **ҳатмӣ** аст ё ихтиёрӣ?
- **O-CTR-8:** Retention/анонимизатсияи PII-и Contract бидуни вайрон кардани санади ҳуқуқӣ.

---

## 27. Acceptance criteria (Меъёрҳои қабул)

- [ ] Contract-и draft аз Booking/Unit сохта, placeholder-ҳо аз snapshot пур мешаванд.
- [ ] Template versioning: version-и published immutable; Contract ба `template_version_id`-и дақиқ пайваст.
- [ ] `finalize` рақами unique-и пайдарпай (concurrency-safe) таъин мекунад — **фақат дар finalize**.
- [ ] `ContractSnapshot` immutable сохта мешавад; UPDATE/DELETE рад (тест сабз).
- [ ] PDF-и final бо `sha256_hash` тавлид; draft preview watermarked ва бе number/QR.
- [ ] QR/verify public танҳо number/status/hash/company бармегардонад — **бе PII** (тест assert).
- [ ] State machine `draft…terminated` (§11.2) татбиқ; transition-и манъ → `409/422`.
- [ ] Signed snapshot lock; ислоҳ фақат тавассути amendment (delta + before/after snapshot + PDF).
- [ ] Guards: finalize бе KYC/PaymentPlan/approved-discount → рад; complete бе пардохт/handover → рад.
- [ ] Handover linkage: `handover.completed` → (пардохти пурра) → `completed` + Sale + Unit=sold.
- [ ] Termination: reason ҳатмӣ, Payment reversal (сторно), Unit озод, verify → invalid.
- [ ] PDF private bucket + signed URL пас аз authz; download audit.
- [ ] **Cross-tenant дастрасӣ имконнопазир** (CI gate тест сабз).
- [ ] Ҳамаи амалҳои муҳим дар `audit_log` + `ContractStatusHistory` (actor/old/new/reason/request_id + hash).

---

### Ҳуҷҷатҳои алоқаманд
- Истилоҳот: [`../GLOSSARY.md`](../GLOSSARY.md)
- Buyer party: [`./clients.md`](./clients.md) · Booking: [`./bookings.md`](./bookings.md) · Payments: [`./payments.md`](./payments.md) · Properties/Unit: [`./properties.md`](./properties.md) · CRM: [`./crm.md`](./crm.md) · Handover: [`./handover.md`](../07-workflows/handover-warranty.md) · Companies: [`./companies.md`](./companies.md)
- Roles/Permissions: [`../02-product/user-roles.md`](../02-product/user-roles.md), [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)
- Business rules: [`../02-product/business-rules.md`](../02-product/business-rules.md) · Reports: [`../02-product/reports-catalog.md`](../02-product/reports-catalog.md) · Notifications: [`../02-product/notification-matrix.md`](../02-product/notification-matrix.md)
- Entities: [`../05-data/entity-catalog.md`](../05-data/entity-catalog.md) · Transitions: [`../05-data/status-transitions.md`](../05-data/status-transitions.md) · Invariants: [`../05-data/invariants.md`](../05-data/invariants.md)
- API: [`../06-api/endpoint-catalog.md`](../06-api/endpoint-catalog.md) · Errors: [`../06-api/errors.md`](../06-api/errors.md) · WS events: [`../06-api/websocket-events.md`](../06-api/websocket-events.md)
- Events arch: [`../04-architecture/event-architecture.md`](../04-architecture/event-architecture.md) · Security: [`../08-security/threat-model.md`](../08-security/threat-model.md)
- Decisions: [`../DECISIONS.md`](../DECISIONS.md) · ADRs: [`../14-decisions/`](../14-decisions/) · Assumptions: [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md) · Open questions: [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md)
