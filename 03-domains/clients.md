# Clients — домени Client (шахс/ташкилот)

> Домени BuildHub Core — идораи субъектҳои сабтшуда (Client), фарқи қатъии онҳо аз Lead ва Customer, contacts, KYC-lite ва пайвасти Client бо Booking / Contract / Payment ва Customer Portal.
>
> Матни асосӣ — тоҷикӣ. Истилоҳи техникӣ — English. Русӣ дар қавс ҷое ки фоиданок аст.

Ҳуҷҷатҳои алоқаманд:
- Терминология → [../GLOSSARY.md](../GLOSSARY.md)
- Домени Lead → [./leads.md](./crm.md) · Bookings → [./bookings.md](./bookings.md) · Contracts → [./contracts.md](./contracts.md) · Payments → [./payments.md](./payments.md) · Customer Portal → [./customer-portal.md](./clients.md)
- Rollҳо → [../02-product/user-roles.md](../02-product/user-roles.md) · Permissions → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Business rules → [../02-product/business-rules.md](../02-product/business-rules.md)
- Entities → [../05-data/entity-catalog.md](../05-data/entity-catalog.md) · Status transitions → [../05-data/status-transitions.md](../05-data/status-transitions.md) · Invariants → [../05-data/invariants.md](../05-data/invariants.md)
- Endpoints → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md) · Errors → [../06-api/errors.md](../06-api/errors.md) · WS events → [../06-api/websocket-events.md](../06-api/websocket-events.md)
- Events → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)
- Threats → [../08-security/threat-model.md](../08-security/threat-model.md) · Notifications → [../02-product/notification-matrix.md](../02-product/notification-matrix.md)
- Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Decisions → [../DECISIONS.md](../DECISIONS.md)

---

## 1. Purpose

Домени **Client** субъекти ҳуқуқии/шахсиро, ки бо ширкат (Company/Tenant) муносибати тиҷоратӣ дорад, ҳамчун сабти доимӣ ва боэътимод нигоҳ медорад. Client "система-и рекорди харидор" (system of record) аст: booking, contract ва payment ба Client вобаста мешаванд, на ба Lead.

Ин домен ҷавобгар аст барои:
- Сабти **Client** ҳамчун `PERSON` (шахси воқеӣ) ё `ORG` (ташкилот/ҷуридик).
- Нигоҳдории **contacts** (телефон/email/messenger/address) бо verification ва consent.
- **KYC-lite** — ҷамъоварии ҳадди ақали ҳуҷҷати шахсият барои қонунияти Contract (на AML/bank-grade).
- Пайванди Client ба **Booking / Contract / Payment** ҳамчун тарафи харидор (buyer party).
- **Portal linkage** — тавлиди/пайванди сабти **Customer**, вақте ки Client ба Customer Portal дастрасӣ мегирад.
- Деduplication ва **merge** (муттаҳидсозии) сабтҳои такрорӣ.

Ин домен **ҷавобгар нест** барои: воронка/pipeline ва qualification (→ [./leads.md](./crm.md)), мантиқи фурӯш/нарх (→ [./bookings.md](./bookings.md), [./contracts.md](./contracts.md)), ledger-и пул (→ [./payments.md](./payments.md)), authentication-и Customer (→ [./customer-portal.md](./clients.md)).

---

## 2. Scope

**In scope (MVP):**
- CRUD-и Client (`PERSON` / `ORG`) бо tenant isolation (`company_id`).
- Contacts (0..N), identity documents / KYC-lite (0..N), addresses.
- Conversion аз Lead → Client (сабти пайвасти `lead_id`).
- Assign-и manager (масъул), status lifecycle, archive.
- Merge-и дубликатҳо (як самт: source → target).
- Read-only relation-view: bookings/contracts/payments-и ин Client.
- Portal linkage: тавлиди Customer аз Client (пайванди 1:1).
- Excel import (ниг. business rules) ва export.

**Out of scope (ин домен):**
- AML / sanctions screening / full KYC — **NOT IN MVP** (ниг. §19, [../13-future]).
- Скоринг/segmentation-и AI — future (Intelligence phase).
- Payment authentication ва OTP-и Customer — [./customer-portal.md](./clients.md).

---

## 3. Actors

| Actor | Тавсиф | Муносибат бо Client |
|---|---|---|
| Sales manager (менеҷери фурӯш) | корманд, соҳиби қисми Client-ҳо | `create`, `update`, `view` (scope: own/assigned) |
| Sales head / Branch manager | роҳбари филиал/шӯъба | `view` дар доираи branch, `assign`, `merge` |
| Back-office / Legal | санҷиши ҳуҷҷат ва KYC | `view_kyc`, `verify_kyc` |
| Company admin | админи ширкат (Tenant) | ҳама амалҳо дар доираи company |
| Super-admin (platform) | оператори платформа | **фақат** metadata/support, бидуни дастрасии контенти tenant бе сабаб (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)) |
| System (Celery/import) | воридкунии Excel, event handlerҳо | `create`/`update` тавассути service layer |
| Customer (харидор) | Client-и дорои portal access | Клиент **худ** сабти Client-и худро идора намекунад; фақат profile-и Customer-ро (ниг. §9, §14) |

Rollҳои дақиқ ва scope → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 4. Definitions — Lead ≠ Client ≠ Customer (қатъӣ)

Ин фарқ дар тамоми BuildHub ҳатмист. Манбаи ягона → [../GLOSSARY.md](../GLOSSARY.md).

| | **Lead** | **Client** | **Customer** |
|---|---|---|---|
| Моҳият | контакти потенсиалӣ дар воронка (potential) | субъекти сабтшуда (person/org) | харидоре, ки **portal access** дорад |
| Домен/файл | [./leads.md](./crm.md) | **ин ҳуҷҷат** | [./customer-portal.md](./clients.md) |
| Ҳаёт оғоз мешавад | аз дархост/тамос (unqualified) | вақти сабти расмӣ ё conversion аз Lead | вақте Client харид/брон кард ва login гирифт |
| Auth дорад? | НЕ | НЕ (объекти CRM, login надорад) | ҲА — phone + OTP |
| Booking/Contract? | НЕ (ҳанӯз) | ҲА — тарафи харидор | тавассути Client-и алоқаманд |
| Identity/KYC | ихтиёрӣ, ноаниқ | KYC-lite ҳатмӣ пеш аз Contract | мерос аз Client |
| Кардиналӣ | Lead 1—0..1 Client (баъд аз conversion) | Client 1—0..1 Customer | Customer 1—1 Client |

**Қоидаи роҳ:** Lead **converted** мешавад → Client месозад. Client **харид/брон** мекунад ва **portal access** мегирад → Customer месозад. Client метавонад бе Customer вуҷуд дошта бошад (масалан харидори offline бе portal). Customer бе Client вуҷуд дошта наметавонад.

Истилоҳҳои дигар:
- **buyer party** — Client дар нақши тарафи харидор дар Booking/Contract.
- **KYC-lite** — ҷамъоварии ҳадди ақали ҳуҷҷати шахсият (паспорт/ID/сабти ташкилот) барои қонунияти созишнома; **на** AML/screening.
- **merge** — муттаҳидсозии ду сабти Client-и дубликат ба яке.

---

## 5. Data model

> Store: PostgreSQL, shared DB + shared schema. Ҳар сатр `company_id` дорад (tenant scope). ID = UUID. Money = Decimal (ин ҷо мустақим нест). Optimistic locking = `row_version`. Каталоги пурра → [../05-data/entity-catalog.md](../05-data/entity-catalog.md).

### 5.1 `Client` (jadval: `crm_client`)

| Field | Type | Null | Тавсиф / қоида |
|---|---|---|---|
| `id` | UUID (PK) | не | |
| `company_id` | FK→Company | не | tenant scope; index; **ҳамеша** дар filter |
| `branch_id` | FK→Branch | ҳа | филиали масъул (scope) |
| `client_type` | enum `ClientType` | не | `PERSON` \| `ORG` — immutable баъди сабт (ниг. §12) |
| `status` | enum `ClientStatus` | не | ниг. §7; default `ACTIVE` |
| `display_name` | varchar(255) | не | derived: PERSON→FIO, ORG→`short_name`; барои ҷустуҷӯ/намоиш |
| `assigned_manager_id` | FK→User | ҳа | менеҷери масъул |
| `source` | enum `ClientSource` | ҳа | `LEAD_CONVERSION` \| `DIRECT` \| `IMPORT` \| `PORTAL_SELF` |
| `lead_id` | FK→Lead | ҳа | манбаи conversion (агар аз Lead омада бошад) |
| `kyc_status` | enum `KycStatus` | не | default `NONE`; ниг. §5.4 |
| `tags` | text[] / M2M | ҳа | segmentation-и содда |
| `notes` | text | ҳа | эзоҳи озод (ниг. §14 — PII) |
| `is_customer_linked` | bool | не | derived cache; `true` агар `Customer` мавҷуд бошад |
| `preferred_language` | enum `Lang` | не | `tg` \| `ru` (default аз ширкат) |
| `row_version` | int | не | optimistic locking |
| `created_at` / `updated_at` | timestamptz | не | |
| `created_by` / `updated_by` | FK→User | ҳа | (null барои import/system) |

**PERSON-fields** (дар ҳамин ҷадвал ё sub-record; агар nullable-и conditional):

| Field | Type | Қоида |
|---|---|---|
| `first_name` | varchar | required агар `PERSON` |
| `last_name` | varchar | required агар `PERSON` |
| `middle_name` (отчество) | varchar | ихтиёрӣ |
| `date_of_birth` | date | ихтиёрӣ; validation: < имрӯз, синну сол ≥ 18 барои Contract (ниг. §11) |
| `gender` | enum | ихтиёрӣ `M`\|`F`\|`UNSPECIFIED` |

**ORG-fields:**

| Field | Type | Қоида |
|---|---|---|
| `legal_name` | varchar | required агар `ORG` (номи расмӣ) |
| `short_name` | varchar | required агар `ORG` |
| `tax_id` (ИНН) | varchar | ихтиёрӣ дар MVP; unique дар доираи `company_id` агар пур бошад (ниг. §11) |
| `registration_number` (ЕИН/ОГРН) | varchar | ихтиёрӣ |
| `signatory_name` | varchar | шахси имзокунанда (барои Contract) |

> **Decision — PERSON ва ORG дар як ҷадвал (single table + conditional fields).**
> - Rationale: query/дедупликация/relation ба Booking/Contract якхела; camp-и умумии status/contacts/KYC. Data model содда, join кам.
> - Trade-off: якчанд field nullable/шартӣ; validation дар сатҳи app бояд `client_type`-ро санҷад.
> - Risk: nullable-и шартӣ метавонад маълумоти нопурраро иҷозат диҳад → бо DB `CHECK` + app-validation коҳиш меёбад.
> - Alternative (рад): полиморфизм бо ду ҷадвали алоҳида (`client_person`, `client_org`) + base — join зиёд, relation-ҳо мураккаб; STI-и Django табиитар.

### 5.2 `ClientContact` (jadval: `crm_client_contact`)

Як Client → 0..N contact. Барои чандин телефон/email.

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `client_id` | FK→Client | index |
| `contact_type` | enum `ContactType` | `PHONE` \| `EMAIL` \| `MESSENGER` \| `ADDRESS` \| `OTHER` |
| `value` | varchar | рақам/email/handle; normalized (E.164 барои PHONE) |
| `label` | varchar | «корӣ», «шахсӣ», «WhatsApp» |
| `is_primary` | bool | **фақат яке** per (client, contact_type) — partial unique (ниг. §11) |
| `is_verified` | bool | default false |
| `verified_at` | timestamptz | |
| `consent_marketing` | bool | иҷозати паём/маркетинг (ниг. §14) |
| `created_at`/`updated_at` | timestamptz | |

> **Enum `MessengerKind`** (агар `MESSENGER`): `WHATSAPP` \| `TELEGRAM` \| `VIBER` \| `IMO` \| `OTHER`.

### 5.3 `ClientContactPerson` (jadval: `crm_client_contact_person`) — фақат `ORG`

Ташкилот метавонад якчанд шахси тамос дошта бошад.

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `client_id` | FK→Client (ORG) | |
| `full_name` | varchar | required |
| `position` (лавозим) | varchar | «директор», «бухгалтер» |
| `phone` / `email` | varchar | |
| `is_signatory` | bool | ҳуқуқи имзо дорад |

### 5.4 `ClientIdentity` / KYC-lite (jadval: `crm_client_identity`)

Як Client → 0..N ҳуҷҷат. Binary дар object storage (MinIO/S3), metadata дар Postgres. Signed URL + authorization ПЕШ аз signing (ниг. §14).

| Field | Type | Қоида |
|---|---|---|
| `id` | UUID | |
| `company_id` | FK | tenant scope |
| `client_id` | FK→Client | |
| `doc_type` | enum `IdentityDocType` | ниг. поён |
| `doc_number` | varchar | encrypted-at-rest тавсия (ниг. §14) |
| `issued_by` (кем выдан) | varchar | |
| `issued_date` / `expiry_date` | date | validation: expiry > issued |
| `file_id` | FK→FileObject | скан/сурат; private bucket |
| `verification_status` | enum `KycStatus` | `NONE`\|`PENDING`\|`VERIFIED`\|`REJECTED` |
| `verified_by` | FK→User | Back-office/Legal |
| `verified_at` | timestamptz | |
| `reject_reason` | varchar | агар `REJECTED` |

`Client.kyc_status` = derived аз ҳуҷҷатҳо (қоида: `VERIFIED` агар ҳадди ақал як ҳуҷҷати ҳатмӣ verified бошад; ниг. §7.2).

**Enum `IdentityDocType`:**
```
PASSPORT            # паспорт (шаҳрванди ТҶ ё хориҷӣ)
ID_CARD             # шиноснома / ID
RESIDENCE_PERMIT    # иҷозати истиқомат
DRIVER_LICENSE      # шаҳодатномаи ронандагӣ (fallback)
ORG_REGISTRATION    # шаҳодатномаи бақайдгирии ташкилот (ORG)
TAX_CERTIFICATE     # шаҳодатномаи ИНН/андоз (ORG)
POWER_OF_ATTORNEY   # ваколатнома (доверенность) — намояндагӣ
OTHER
```

### 5.5 Пайванди Customer (portal linkage)

`Customer` (домени [./customer-portal.md](./clients.md)) сабти алоҳида бо auth (phone + OTP) аст. Пайванд: `Customer.client_id` FK→Client, **1:1** дар доираи `company_id`.

```
Client (1) ──────< ClientContact
   │  (1)
   ├──────< ClientContactPerson        # ORG only
   │  (1)
   ├──────< ClientIdentity (KYC-lite)
   │  (0..1)
   ├────── Customer                     # portal access, phone+OTP
   │  (1)
   ├──────< Booking                     # buyer party  → ./bookings.md
   │  (1)
   ├──────< Contract                    # buyer party  → ./contracts.md
   │           (1)
   │            └──< PaymentSchedule ──< Payment   → ./payments.md
   └────── Lead (0..1, origin)          # source lead → ./leads.md
```

### 5.6 Enums (ҷамъбаст)

```
ClientType   = PERSON | ORG
ClientStatus = ACTIVE | ARCHIVED | BLOCKED | MERGED
ClientSource = LEAD_CONVERSION | DIRECT | IMPORT | PORTAL_SELF
KycStatus    = NONE | PENDING | VERIFIED | REJECTED
ContactType  = PHONE | EMAIL | MESSENGER | ADDRESS | OTHER
Lang         = tg | ru
```

Каталоги ягонаи status → [../05-data/status-transitions.md](../05-data/status-transitions.md).

---

## 6. Business rules

BR-идентификаторҳо ба [../02-product/business-rules.md](../02-product/business-rules.md) синхрон мешаванд (ин ҷо контексти домен).

- **BR-CLI-01** — Client ҳамеша ба **як** Company тааллуқ дорад; `company_id` immutable. Cross-tenant reference манъ (CRITICAL, §14).
- **BR-CLI-02** — `client_type` баъди сабт **тағйирнопазир** аст (PERSON⇄ORG мумкин нест). Хато бошад → сабти нав + merge.
- **BR-CLI-03** — Booking/Contract фақат ба Client-и `status ∈ {ACTIVE}` пайваст мешавад. `BLOCKED`/`ARCHIVED`/`MERGED` иҷозат надоранд.
- **BR-CLI-04** — Пеш аз **сабти Contract**, Client бояд `kyc_status = VERIFIED` дошта бошад. Booking-ро KYC=NONE иҷозат аст (нигоҳдории муваққатӣ), вале Contract на. (Assumption A-CLI-1 — ниг. §19).
- **BR-CLI-05** — Client-и дорои Booking/Contract/Payment-и фаъол **hard-delete** намешавад; фақат `ARCHIVED`.
- **BR-CLI-06** — Ҳар Client ҳадди ақал **як primary PHONE contact** дошта бошад пеш аз conversion аз Lead (маълумоти тамос ҳатмист барои фурӯш).
- **BR-CLI-07** — Merge танҳо байни ду Client-и **ҳамон `company_id`** ва **ҳамон `client_type`** иҷозат аст.
- **BR-CLI-08** — Customer (portal) фақат аз Client-и `ACTIVE` сохта мешавад; `is_customer_linked` derived, дастӣ гузошта намешавад.
- **BR-CLI-09** — Блокировка (`BLOCKED`) Booking/Contract-и нав манъ мекунад, вале сабтҳои мавҷуда ва Payment-ҳои давомдорро бекор намекунад (immutable ledger, ниг. [./payments.md](./payments.md)).

---

## 7. Workflow & state

### 7.1 `Client.status` — state machine

| Аз \ Ба | ACTIVE | ARCHIVED | BLOCKED | MERGED |
|---|:---:|:---:|:---:|:---:|
| **ACTIVE** | — | ✅ archive | ✅ block | ✅ merge(as source) |
| **ARCHIVED** | ✅ restore | — | ✅ block | ✅ merge(as source) |
| **BLOCKED** | ✅ unblock | ✅ archive | — | ⛔ |
| **MERGED** | ⛔ | ⛔ | ⛔ | ⛔ (terminal) |

- `MERGED` = terminal (сабти source баъди merge; тамоми reference ба target кӯчонда мешавад).
- `restore` (ARCHIVED→ACTIVE): фақат агар Client дар merge иштирок накарда бошад.
- Гузаришҳо event тавлид мекунанд (§10) ва дар audit сабт мешаванд (§15).

### 7.2 `kyc_status` (Client-level, derived)

```
NONE ──(ҳуҷҷат замима шуд)──> PENDING ──(Legal тасдиқ)──> VERIFIED
                                  │
                                  └──(рад шуд, reject_reason)──> REJECTED ──(ҳуҷҷати нав)──> PENDING
```
Қоида: `Client.kyc_status = VERIFIED` вақте ки ҳадди ақал як `ClientIdentity` бо `verification_status=VERIFIED` ва expiry дар оянда (агар expiry дошта бошад) мавҷуд аст.

### 7.3 Conversion Lead → Client (jarayon)

1. Дар [./leads.md](./crm.md) Lead ба ҳолати `QUALIFIED`/`WON` мерасад.
2. Amali `lead.convert` → service layer сабти **Client**-и нав месозад (`source=LEAD_CONVERSION`, `lead_id=<lead>`), contact-ро аз Lead кӯчонад.
3. Event `client.created` + `lead.converted` (ниг. §10). Direct ORM reach-in манъ — фақат тавассути service (модул-и монолит, dependency rule).
4. Идома: Booking → Contract → (Portal) Customer.

### 7.4 Portal linkage (Client → Customer)

1. Client `ACTIVE` Booking/Contract дорад.
2. Amali `client.invite_portal` (ё худкор баъди Contract, Assumption A-CLI-2) → домени Customer Customer-и нав месозад бо `client_id`, ба primary PHONE OTP мефиристад.
3. Event `client.portal_linked`; `is_customer_linked=true`.
4. Auth ва profile-и минбаъда → [./customer-portal.md](./clients.md).

---

## 8. Permissions

Permission = string `"domain.action"`. RBAC + scope (company/branch/own-record). Матрисаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

| Permission code | Амал | Scope-и маъмул |
|---|---|---|
| `clients.view` | дидани рӯйхат/карточка | own / branch / company |
| `clients.create` | сабти Client | branch |
| `clients.update` | таҳрири маълумоти асосӣ/contact | own / branch |
| `clients.archive` | archive/restore | branch / company |
| `clients.block` | block/unblock | company |
| `clients.assign` | таъини manager | branch / company |
| `clients.merge` | merge-и дубликат | company |
| `clients.view_kyc` | дидани ҳуҷҷат/скан | Legal/Back-office |
| `clients.verify_kyc` | тасдиқ/рад-и KYC | Legal |
| `clients.export` | export (CSV/Excel) | company (бо audit) |
| `clients.import` | Excel import | company |

**Scope-и муҳим:** менеҷер танҳо Client-ҳои **assigned/own** ё branch-и худро мебинад. `clients.view_kyc` алоҳида аз `clients.view` (KYC = PII-и ҳассос, §14). Super-admin **бе** дастрасии контенти tenant (ниг. threat model).

---

## 9. API considerations

REST, versioned `/api/v1/`. Unified error envelope, cursor/page pagination, Idempotency-Key барои unsafe repeatable. Каталоги пурра → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md); хатогиҳо → [../06-api/errors.md](../06-api/errors.md).

| Method + Path | Амал | Эзоҳ |
|---|---|---|
| `GET /api/v1/clients` | рӯйхат | filter: `type`, `status`, `kyc_status`, `manager`, `q` (search), `tag`; pagination |
| `POST /api/v1/clients` | сабт | Idempotency-Key; validation §11 |
| `GET /api/v1/clients/{id}` | карточка | includes contacts, kyc summary, relation counts |
| `PATCH /api/v1/clients/{id}` | таҳрир | optimistic lock: `If-Match: row_version` |
| `POST /api/v1/clients/{id}/archive` / `/restore` | status | |
| `POST /api/v1/clients/{id}/block` / `/unblock` | status | |
| `POST /api/v1/clients/{id}/assign` | таъини manager | body: `{manager_id}` |
| `POST /api/v1/clients/{id}/contacts` | contact нав | |
| `PATCH /api/v1/clients/{id}/contacts/{cid}` | таҳрир/primary | |
| `POST /api/v1/clients/{id}/identities` | KYC ҳуҷҷат (upload → file_id) | `clients.view_kyc`/create |
| `POST /api/v1/clients/{id}/identities/{iid}/verify` | тасдиқ/рад | `clients.verify_kyc` |
| `POST /api/v1/clients/merge` | merge | `{source_id, target_id}`, Idempotency-Key, §12 |
| `POST /api/v1/clients/{id}/invite-portal` | portal linkage → Customer | §7.4 |
| `GET /api/v1/clients/{id}/bookings` \| `/contracts` \| `/payments` | relation view (read-only) | server-side scope check |

**Namunaи POST (short):**
```json
{
  "client_type": "PERSON",
  "first_name": "Фаридун",
  "last_name": "Раҳимов",
  "middle_name": "Саидович",
  "preferred_language": "tg",
  "contacts": [
    { "contact_type": "PHONE", "value": "+992900112233", "is_primary": true, "consent_marketing": true }
  ],
  "source": "DIRECT",
  "assigned_manager_id": "…uuid…"
}
```

**Namunaи error envelope (short):**
```json
{
  "error": {
    "code": "validation_error",
    "message": "Client-и PERSON бояд first_name ва last_name дошта бошад.",
    "details": [{ "field": "last_name", "code": "required" }],
    "request_id": "req_01H…"
  }
}
```

> Response-и KYC ҳеҷ гоҳ `doc_number`-и пурраро дар list-view бармегардонад — masked (`****1234`); пурра фақат дар detail бо `clients.view_kyc` (§14).

---

## 10. Events (domain events)

Publish тавассути event bus (cross-domain фақат бо service + events; ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md)). WS payload → [../06-api/websocket-events.md](../06-api/websocket-events.md).

| Event | Вақти тавлид | Consumer-и намуна |
|---|---|---|
| `client.created` | сабти нав / conversion | Notifications, Analytics, Audit |
| `client.updated` | таҳрири field-и муҳим | Audit, portal sync |
| `client.status_changed` | archive/block/restore | Booking guard (BR-CLI-03), Notifications |
| `client.kyc_verified` | KYC → VERIFIED | Contract eligibility (BR-CLI-04) |
| `client.kyc_rejected` | KYC → REJECTED | Notifications (manager) |
| `client.contact_verified` | contact verify | Portal, Notifications |
| `client.merged` | merge иҷро шуд | Booking/Contract/Payment re-point, Analytics |
| `client.portal_linked` | Customer сохта шуд | Customer domain, Notifications (OTP) |
| `client.converted_from_lead` | Lead→Client | Lead domain (mark converted) |

Event payload: `{event, company_id, client_id, actor_id, request_id, occurred_at, data:{…}}` — минималӣ, бе PII-и барзиёд.

---

## 11. Validation

- `client_type=PERSON` → `first_name`, `last_name` **required**; `legal_name`/`short_name` бояд холӣ.
- `client_type=ORG` → `legal_name`, `short_name` **required**; `first_name/last_name` бояд холӣ. (DB `CHECK` + serializer.)
- `PHONE.value` → normalize ба **E.164**; regex-и ТҶ (`+992` + 9 рақам) ҳушдор, вале хориҷӣ иҷозат.
- `EMAIL.value` → RFC-basic + lowercase.
- Партиал-unique: **як** `is_primary=true` per `(client_id, contact_type)`.
- `tax_id` (ORG) — агар пур бошад, **unique per `company_id`** (partial unique index); дубликат → `409 conflict` (пешниҳоди merge).
- `date_of_birth` < имрӯз; барои Contract синну сол ≥ 18 (BR-CLI-04, ниг. Open Q O-CLI-2).
- `expiry_date > issued_date` дар `ClientIdentity`.
- `row_version` mismatch дар PATCH → `409 precondition_failed` (optimistic lock).
- Merge: `source_id ≠ target_id`, ҳарду ҳамон `company_id` ва `client_type` (BR-CLI-07).

---

## 12. Edge cases

- **Дубликат ҳангоми сабт** — ҳамон phone/tax_id → пешниҳоди Client-и мавҷуда, на сабти кӯр; агар корбар исрор кунад → сабт + флаги `possible_duplicate` барои баъдтар merge.
- **Тағйири client_type** — манъ (BR-CLI-02). Роҳи ҳал: сабти нав + merge.
- **Merge conflict** — target ва source ҳарду дорои Booking/Contract барои **ҳамон Unit** → merge **блок** мешавад (invariant, ниг. [../05-data/invariants.md](../05-data/invariants.md)); ҳалли дастӣ лозим.
- **Merge атомӣ** — тамоми reference (Booking, Contract, Payment, Customer, Activity, Identity, Contact) дар як transaction ба target кӯчонда мешавад; source → `MERGED`; агар нопурра → rollback. Idempotency-Key такрорро бехавф мекунад.
- **Customer мавҷуд, вале Client archive** — `ARCHIVED` иҷозат, вале portal login-и Customer маҳдуд/read-only мешавад (қоида дар [./customer-portal.md](./clients.md)).
- **Client бе contact** — сабт иҷозат (draft), вале conversion аз Lead ва Booking то contact-и primary манъ (BR-CLI-06).
- **KYC expiry дар давоми Contract** — Contract боэътибор мемонад (снапшоти вақти имзо); ҳушдор ба Legal, вале бекор намешавад.
- **Import-и Excel бо сатрҳои нопурра** — сатри хато rejected + гузориши хатогӣ; сатрҳои дуруст сабт (partial import, ниг. business rules).
- **Two ORG contact-person signatory** — ҳарду `is_signatory=true` иҷозат; интихоби имзокунанда дар Contract.

---

## 13. Failure scenarios

| Ҳолат | Рафтор | Коҳиш |
|---|---|---|
| Object storage (KYC upload) дастнорас | сабти Client идома, `file_id` null, `kyc_status` бетағйир | retry (Celery), ба корбар «баъдтар бор кунед» |
| Event bus нафиристод (merge event) | DB transaction иҷро, event dead-letter | outbox pattern + retry (ниг. event-architecture) |
| Race: ду manager ҳамзамон PATCH | `row_version` → яке `409` мегирад | optimistic lock, retry-и клиент |
| Merge нимкора қатъ | rollback пурра, source бетағйир | atomic transaction + idempotency |
| Portal invite: OTP нафиристод (SMS gateway) | Customer сохта, `pending_activation` | retry + resend, notification-и manager |
| Cross-tenant leak дар query | **CRITICAL** — блок дар сатҳи manager/middleware | tenant-scoped base manager, тест-и §17 |

---

## 14. Security

Домени Client дорои **PII** (шахсӣ) ва KYC (ҳассос). Модели таҳдид → [../08-security/threat-model.md](../08-security/threat-model.md).

- **Tenant isolation (CRITICAL)** — ҳар query бо `company_id` filter аз tenant-scoped base manager; cross-tenant reach манъи қатъӣ. Тест-и махсус (§17).
- **KYC ҳамчун ҳассос** — `doc_number` encrypted-at-rest (тавсия), скан дар **private bucket** + signed URL. **Authorization ПЕШ аз signing** — URL танҳо баъди санҷиши `clients.view_kyc` + scope тавлид мешавад; муҳлати кӯтоҳ (масалан 5 дақ).
- **Field-level guard** — `clients.view` ≠ `clients.view_kyc`; менеҷери оддӣ KYC-ро намебинад. List-view → `doc_number` masked.
- **PII дар event/log** — payload-и event ва log **бе** doc_number/скан; фақат ID + request_id.
- **Consent** — `consent_marketing` пеш аз ирсоли паёми маркетингӣ санҷида мешавад (ниг. [../02-product/notification-matrix.md](../02-product/notification-matrix.md)).
- **Customer boundary** — Customer тавассути portal фақат profile-и худ (contact-и худ)-ро мебинад/таҳрир мекунад; KYC-ро наметавонад тасдиқ кунад ва Client-ҳои дигарро намебинад.
- **Export guard** — `clients.export` audit-и ҳатмӣ + rate-limit (масъалаи exfiltration, ниг. threat model).
- **Assumption A-CLI-3** — retention/маҳви PII мутобиқи талаботи ҳуқуқии ТҶ; сиёсати дақиқ → Open Question O-CLI-3.

---

## 15. Audit

Append-only `audit_log` (ниг. context/business rules). Ҳар амали Client сабт мешавад:

- **Амалҳо:** create, update (diff old/new), status change, assign, contact add/verify, KYC upload/verify/reject, merge (source+target), export, portal invite.
- **Fields:** `actor`, `company`, `branch`, `role`, `action`, `entity_type=Client`, `entity_id`, `old`, `new`, `reason` (масалан reject_reason, merge reason), `request_id`, `ip`, `user_agent`, `ts`, `source`.
- **KYC verify/reject** ҳатман `reason`-ро талаб мекунад.
- **Merge** ду сатр: `client.merged` (source) ва re-point-и ҳар reference — барои traceability.
- Audit **immutable**; таҳрир/ҳазф намешавад (ledger-like).

---

## 16. Performance

- Index-ҳо: `(company_id, status)`, `(company_id, assigned_manager_id)`, `(company_id, client_type)`, GIN барои search `q` (trigram дар `display_name`, phone normalized), partial unique `(company_id, tax_id) WHERE tax_id IS NOT NULL`.
- List-view **бе** N+1: prefetch contacts + аннотатсияи relation-count (bookings/contracts) ба ҷои per-row query.
- Search `q` аз рӯи `display_name`, phone (E.164), email, tax_id — pg_trgm index.
- Relation-view (`/bookings`,`/contracts`,`/payments`) — pagination-и алоҳида, на eager дар карточка.
- Excel import — Celery task, batch insert, transaction per chunk; UI бо progress (Assumption A-CLI-4).

---

## 17. Testing

- **Tenant isolation (муҳимтарин):** тест-и ки Client-и Company A аз context-и Company B ҳатто бо ID-и мустақим **дастрас нест** (manager, API, merge, relation-view).
- Validation: PERSON/ORG conditional required; primary-contact partial unique; tax_id duplicate → 409.
- State machine: ҳама гузаришҳои иҷозатӣ/манъ (§7.1) + terminal `MERGED`.
- KYC flow: upload → verify → `Client.kyc_status=VERIFIED`; expiry → derived бармегардад.
- BR-CLI-04: Contract сохтан бе KYC=VERIFIED **блок**.
- Merge: атомӣ, re-point-и Booking/Contract/Payment/Customer; conflict (ҳамон Unit) блок; idempotency (такрор → як натиҷа).
- Optimistic lock: PATCH-и параллел → 409.
- Portal linkage: Client→Customer 1:1, такрор манъ.
- Security: KYC signed URL танҳо баъди authz; list masking-и doc_number.

---

## 18. Risks

| Risk | Severity | Коҳиш |
|---|---|---|
| Cross-tenant data leak | **CRITICAL** | tenant-scoped manager + middleware + тест-и махсус (§17) |
| KYC PII leak (signed URL/log) | High | authz-before-signing, TTL-и кӯтоҳ, log бе PII, encrypt-at-rest |
| Дубликати Client (data quality паст) | Medium | dedup дар сабт, merge, unique-и tax_id |
| Merge-и нодуруст (маълумот гум) | High | atomic tx, conflict-block, audit-и пурра, idempotency |
| client_type-и хато immutable | Low | merge ҳамчун роҳи ислоҳ, UI ҳушдор |
| KYC=lite ≠ AML — интизории ҳуқуқии нодуруст | Medium | ҳуҷҷат равшан «lite»; AML = future (§19) |

---

## 19. Open questions & Assumptions

**Assumptions** (→ [../ASSUMPTIONS.md](../ASSUMPTIONS.md)):
- **A-CLI-1** — Contract KYC=VERIFIED талаб мекунад, Booking не. (Тасдиқи бизнес лозим.)
- **A-CLI-2** — Portal linkage баъди Contract нимхудкор аст (invite), на маҷбурӣ.
- **A-CLI-3** — Retention-и PII мутобиқи қонуни ТҶ; муҳлати мушаххас ҳанӯз номаълум.
- **A-CLI-4** — Excel import асинхронӣ (Celery) бо partial success.

**Open questions** (→ [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)):
- **O-CLI-1** — Оё як Client метавонад ҳам PERSON ҳам намояндаи ORG бошад (нақшҳои дугона)? Ҳоло не.
- **O-CLI-2** — Ҳадди синну сол барои Contract (18 фарзия) — тасдиқи ҳуқуқӣ.
- **O-CLI-3** — Сиёсати маҳв/анонимизатсияи PII (GDPR-монанд дар ТҶ?).
- **O-CLI-4** — Оё `tax_id`-и ORG unique дар доираи платформа (global) ё танҳо per-company? Ҳоло per-company.
- **O-CLI-5** — Оё Customer метавонад бе Client-и қаблӣ худ-ро (self-register) сабт кунад ва баъд Client созад? (`PORTAL_SELF`).

---

## 20. Acceptance criteria

- [ ] Client-ро ҳамчун `PERSON` ва `ORG` бо validation-и conditional (§11) сабт кардан мумкин.
- [ ] Client ҳамеша `company_id` дорад; ягон query cross-tenant Client бармегардонад НЕ (тест сабз).
- [ ] Фарқи Lead/Client/Customer дар model ва API риоя мешавад (Client login надорад; Customer 1:1 бо Client).
- [ ] Contact-ҳои чандгона бо як primary per type; phone normalize ба E.164.
- [ ] KYC-lite: upload → verify/reject → `Client.kyc_status` derived дуруст; скан дар private bucket + signed URL пас аз authz.
- [ ] BR-CLI-04: Contract бе KYC=VERIFIED блок мешавад.
- [ ] Conversion Lead→Client `lead_id` ва event-ро сабт мекунад.
- [ ] Booking/Contract/Payment ба Client ҳамчун buyer party пайваст; relation-view кор мекунад.
- [ ] Portal linkage Customer-и 1:1 месозад ва `client.portal_linked` тавлид мекунад.
- [ ] Merge атомӣ, conflict-block, idempotent ва пурра audit мешавад.
- [ ] Ҳар амали муҳим дар `audit_log` бо actor/old/new/reason/request_id.
- [ ] Permission-ҳои `clients.*` (аз ҷумла `view_kyc` ҷудо) татбиқ ва тестшуда.
