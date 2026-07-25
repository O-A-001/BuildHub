# BuildHub — GLOSSARY (Луғати ягонаи истилоҳот)

> **Мақсад.** Ин файл манбаи ягонаи ҳақиқат (single source of truth) барои истилоҳоти домении BuildHub аст. Ҳар термин дар код, API, UI ва ҳуҷҷатҳо **дақиқан** ҳамин тавр истифода мешавад. Агар дар ягон ҷои дигар зиддият пайдо шавад — ин файл бартарӣ дорад.
>
> **Қоида:** истилоҳи техникӣ бо забони англисӣ (ҳамон тавре ки дар код навишта мешавад), тавзеҳ бо тоҷикӣ, муодили русӣ дар қавс ҷое ки фоиданок аст.
>
> **Домейн ва Marҳила.** Терминҳо бо тег ишора мешаванд: `[MVP]` — Фазаи 1 (BuildHub Core), `[Operations]` / `[Later]` — фазаҳои баъдӣ. Терминҳои Later барои он ки луғат устувор монад, аллакай сабт мешаванд, вале дар MVP амалӣ намешаванд.

## Мундариҷа

- [1. Tenancy ва идентитет (Company, Branch, Membership, Role, Permission, Scope)](#1-tenancy-ва-идентитет)
- [2. Иерархияи амволи ғайриманқул (Project → Unit, Chessboard)](#2-иерархияи-амволи-ғайриманқул)
- [3. CRM (Lead, Client, Customer, Activity)](#3-crm)
- [4. Фурӯш (Booking, Discount, Approval, Contract, Sale)](#4-фурӯш)
- [5. Молия (PaymentPlan … Ledger)](#5-молия)
- [6. Иҷрои лоиҳа / сохтмон (ProjectStage … Milestone)](#6-иҷрои-лоиҳа--сохтмон)
- [7. Анбор ва таъминот (Warehouse … Supplier/Contractor)](#7-анбор-ва-таъминот)
- [8. HR (Employee, Attendance)](#8-hr)
- [9. Cross-cutting (Document, Audit log)](#9-cross-cutting)
- [10. Истилоҳоти платформа/техникӣ (Idempotency … Tenant isolation)](#10-истилоҳоти-платформатехникӣ)
- [Индекси алифбоӣ](#индекси-алифбоӣ)

Ҳамбастагӣ: [entity-catalog](05-data/entity-catalog.md) · [status-transitions](05-data/status-transitions.md) · [invariants](05-data/invariants.md) · [user-roles](02-product/user-roles.md) · [permissions-matrix](02-product/permissions-matrix.md) · [business-rules](02-product/business-rules.md) · [endpoint-catalog](06-api/endpoint-catalog.md) · [event-architecture](04-architecture/event-architecture.md)

---

## 1. Tenancy ва идентитет

### Company (Tenant) — ширкат `[MVP]`
Муодили русӣ: (компания / организация-арендатор).
Воҳиди асосии иҷора (tenant) дар архитектураи multi-tenant. Як **Company** = як ширкати сохтмонӣ ё девелопер, ки дар BuildHub аккаунти алоҳида дорад. Ҳама маълумоти корӣ (лоиҳаҳо, лидҳо, фурӯш, пул) ба як `company_id` тааллуқ дорад ва байни ширкатҳо **комилан ҷудо** аст (→ [Tenant isolation](#tenant-isolation--ҷудосозии-иҷоракунандагон)).

- Дар код: модели `Company`; калиди ҷудосозӣ `company_id` дар ҳама ҷадвалҳои корӣ.
- Муносибат: `Company` 1—N `Branch`, 1—N `Membership`, 1—N `Project` ва ғайра.
- **Company ≠ Branch:** Company воҳиди иҷора ва биллинг аст; Branch воҳиди дохилии ташкилӣ дар дохили ҳамон Company.
- Тарифбандӣ (subscription/plan) дар сатҳи Company муайян мешавад → ниг. [ASSUMPTIONS A-014](ASSUMPTIONS.md).

### Branch — филиал `[MVP]`
Муодили русӣ: (филиал / подразделение).
Воҳиди ташкилӣ дар дохили як Company — масалан офиси фурӯш дар шаҳри дигар ё дивизиони алоҳида. Барои **scoping** (маҳдудкунии дастрасӣ) ва гурӯҳбандии гузоришҳо истифода мешавад.

- Дар код: `Branch` бо `company_id` (FK→Company) ва ихтиёран `parent_id` барои иерархия.
- Ҳар `Membership`, `Project`, `Cashbox` метавонад ба як Branch мансуб бошад.
- **Фарқ аз Scope:** Branch объект аст; scope=`branch` доираи дастрасии он объект аст.

### Membership — узвият `[MVP]`
Муодили русӣ: (членство / привязка пользователя к компании).
Робитаи байни як **User** (ҳисоби глобалӣ) ва як **Company**. Як User метавонад дар якчанд Company узвият дошта бошад; ҳар узвият нақшҳо (roles) ва scope-и худро дорад. Ин объект ҷои воқеии нигоҳдории «кӣ дар кадом ширкат чӣ кор карда метавонад» аст.

- Майдонҳо (тахминӣ): `user_id`, `company_id`, `branch_id?`, `roles[]`, `status` (`active|suspended|invited`), `invited_at`, `joined_at`.
- **User ≠ Membership:** User — идентитети ягонаи логин (email/phone + credentials); Membership — мансубияти ӯ ба як ширкати мушаххас. JWT-и корӣ `company_id`-ро аз Membership-и фаъол мегирад.
- Ниг. [user-roles](02-product/user-roles.md).

### Role — нақш `[MVP]`
Муодили русӣ: (роль).
Маҷмӯи номдори permission-ҳо, ки ба Membership дода мешавад (масалан `owner`, `sales_manager`, `accountant`, `foreman`). Модели RBAC.

- Ду навъ: **system roles** (пешфарз, аз ҷониби BuildHub муайяншуда) ва **custom roles** (ширкат месозад) → [Open Question Q-013](OPEN_QUESTIONS.md).
- Role permission-ҳоро **дар бар мегирад**, вале худ доираи (scope) намедиҳад — scope дар Membership муайян мешавад.
- Ниг. [user-roles](02-product/user-roles.md), [permissions-matrix](02-product/permissions-matrix.md).

### Permission — иҷозат `[MVP]`
Муодили русӣ: (разрешение / право доступа).
Воҳиди хурдтарини дастрасӣ. Ҳамчун сатри рамзӣ бо формати **`domain.action`** ифода мешавад, масалан `unit.read`, `booking.create`, `discount.approve`, `payment.refund`.

- Permission = «чӣ кор кардан мумкин»; Scope = «дар кадом доира».
- Санҷиш: `user has permission "booking.create" within scope`.
- Рӯйхати пурра → [permissions-matrix](02-product/permissions-matrix.md).

### Scope — доира `[MVP]`
Муодили русӣ: (область действия / охват).
Ҳудуди татбиқи як permission. Дараҷаҳо аз калон ба хурд: **`company` → `branch` → `project` → `own-record`**.

- Мисол: `sales_manager` бо `unit.update` дар scope=`project` танҳо unit-ҳои лоиҳаи вобасташударо тағйир дода метавонад; бо scope=`own-record` танҳо сабтҳои худашро.
- Дар query ҳамеша ҳам `company_id` (tenant isolation), ҳам scope-filter татбиқ мешавад.
- Ниг. [permissions-matrix](02-product/permissions-matrix.md), [threat-model](08-security/threat-model.md).

---

## 2. Иерархияи амволи ғайриманқул

> **Тартиби қатъии иерархия (ҳамеша ҳамин):**
> `Project → Building → Block → Entrance (подъезд) → Floor → Unit`
> Ҳар сатҳ метавонад ихтиёрӣ бошад (масалан як лоиҳа бидуни Block), вале тартиб ҳеҷ гоҳ иваз намешавад.

### Project — лоиҳа `[MVP]`
Муодили русӣ: (проект / жилой комплекс, ЖК).
Воҳиди болоии амволи ғайриманқул — як маҷмааи сохтмонӣ (ЖК, кластери коттеҷҳо, маркази тиҷоратӣ). Реша (root) барои тамоми иерархияи фурӯш ва аксаран барои модули сохтмон.

- Майдонҳо (тахминӣ): `company_id`, `name`, `code`, `address`, `status` (`planning|selling|construction|completed|archived`), `currency` (пешфарз аз Company).
- **Project (амволӣ) ≠ [ProjectStage](#projectstage--марҳилаи-лоиҳа-сохтмон-later) (сохтмонӣ):** Project объекти фурӯш/каталог аст; ProjectStage воҳиди графики иҷрои корҳо.

### Building — бино `[MVP]`
Муодили русӣ: (здание / дом / корпус).
Иншооти алоҳидаи физикӣ дар дохили Project (масалан «Корпус 1»). Дорои `project_id`, `name/number`, `floors_count`, `status`.

### Block — блок / секция `[MVP]`
Муодили русӣ: (блок / секция).
Тақсимоти сохтории Building. Дар баъзе лоиҳаҳо Block ва Entrance якхелаанд, вале мо онҳоро ҷудо нигоҳ медорем: Block воҳиди меъморӣ/сохтмонӣ, Entrance воҳиди дастрасии сокинон.

### Entrance (подъезд) — даромадгоҳ `[MVP]`
Муодили русӣ: (подъезд).
Даромадгоҳи алоҳида бо як зинапоя/лифт. Дар код: `Entrance` бо `block_id` (ё бевосита `building_id` агар Block набошад). Одатан Unit-ҳо тавассути Entrance рақамгузорӣ мешаванд.

### Floor — ошёна `[MVP]`
Муодили русӣ: (этаж).
Ошёнаи дохили Entrance/Building. Дорои `number` (метавонад манфӣ бошад — таҳхона/паркинг), `entrance_id`/`building_id`.

### Unit — воҳиди фурӯшшаванда `[MVP]`
Муодили русӣ: (объект / помещение / квартира).
**Объекти асосии фурӯшшаванда** — баргшумории охирини иерархия. Ҳар чизе ки фурӯхта ё брон карда мешавад, як Unit аст.

- Навъҳо (enum `unit_type`): `apartment` (квартира), `office`, `retail`, `warehouse` (склад), `garage`, `parking` (машинаҷой), `other`.
- Ҳолат (enum `unit_status`): `available` (озод), `booked` (бронь), `reserved`/`hold`, `sold` (фурӯхта), `unavailable`/`blocked`. Гузаришҳо → [status-transitions](05-data/status-transitions.md).
- Майдонҳо (тахминӣ): `floor_id`, `number`, `unit_type`, `area_total`, `area_living`, `rooms`, `price` (аз pricing), `status`, `row_version` (→ [Optimistic locking](#optimistic-locking--қулфи-оптимистӣ)).
- **Unit-и статуси `booked/sold`-ро бе reversal тағйир додан манъ аст** → [invariants](05-data/invariants.md).

### Chessboard (шахматка) — «шахматка» `[MVP]`
Муодили русӣ: (шахматка / шахматная ведомость).
Намоиши визуалии сеточка/грид, ки ҳамаи Unit-ҳои як Building/Entrance-ро бо рангубанги статус (озод/бронь/фурӯхта) нишон медиҳад. **Ин объекти пойгоҳи додаҳо нест** — балки ифодаи хондашавандаи (read model / projection) болои Unit-ҳо.

- Дар API: одатан як endpoint, ки Unit-ҳоро гурӯҳбандишуда бо floor/entrance бармегардонад → [endpoint-catalog](06-api/endpoint-catalog.md).
- Ҳангоми тағйири статуси Unit тавассути realtime (Django Channels) навсозӣ мешавад → [websocket-events](06-api/websocket-events.md).

---

## 3. CRM

> **Фарқи КАЛИДӢ (ҳатмӣ дониста шавад): Lead ≠ Client ≠ Customer.**
> | Термин | Кӣ аст | Portal access | Марҳила |
> |---|---|---|---|
> | **Lead** | Контакти потенсиалӣ дар воронка, ҳанӯз тасдиқнашуда | Не | пеш аз фурӯш |
> | **Client** | Субъекти расман сабтшуда (шахс/ташкилот) | Не (худ аз худ) | ҳангоми расмиёт |
> | **Customer** | Client-е, ки харид/брон кард ва ба Customer Portal дастрасӣ дорад | **Ҳа** | пас аз брон/харид |

### Lead — лид `[MVP]`
Муодили русӣ: (лид / потенциальный клиент).
Контакти **потенсиалӣ** (ҳанӯз unqualified) дар воронкаи фурӯш — касе, ки таваҷҷӯҳ нишон дод (занг, форма, реклама), вале ҳанӯз ҳамчун Client сабт нашудааст.

- Майдонҳо (тахминӣ): `company_id`, `source` (реклама/тавсия/сайт), `status` (`new|contacted|qualified|converted|lost`), `assigned_to`, `contact_name`, `phone`, `interest` (кадом Project/Unit).
- **Lead → Client:** ҳангоми «qualification» лид ба Client табдил меёбад (`converted`). Lead худ портал/шартнома надорад.
- **Lead ≠ Client:** Lead танҳо нуқтаи воридшавии воронка; маълумоти он ҳадди ақал ва тахминӣ буда метавонад.

### Client — мизоҷ (субъект) `[MVP]`
Муодили русӣ: (клиент / контрагент).
**Субъекти расман сабтшуда** — шахси воқеӣ ё ташкилот бо маълумоти пурраи ҳувиятӣ. Client тарафи созишномаҳо, брон ва фурӯш мешавад.

- Навъ (enum): `individual` (шахси воқеӣ) | `organization` (ташкилот).
- Майдонҳо (тахминӣ): `company_id`, `type`, `full_name`/`org_name`, `document_id` (паспорт/ИНН), `phone`, `email`.
- **Client ≠ Customer:** Client метавонад мавҷуд бошад, вале ҳанӯз ҳеҷ чиз нахарида — он гоҳ ӯ Customer нест ва portal надорад.

### Customer — харидор (бо портал) `[MVP]`
Муодили русӣ: (покупатель / клиент личного кабинета).
**Client-е, ки харид ё брон кард** ва ба ин васила ба **Customer Portal** дастрасӣ пайдо мекунад (логин бо phone + OTP). Customer намуди «фаъолшуда»-и Client дар нақши харидор аст.

- Аутентификатсия: `phone + OTP` (фарқ аз staff, ки `email/username + password` истифода мебарад) → [ASSUMPTIONS A-009](ASSUMPTIONS.md), [Open Question Q-004](OPEN_QUESTIONS.md).
- Customer танҳо маълумоти шартнома/пардохти **худро** мебинад (scope=`own-record`).
- **Booking/Contract → Customer:** дастрасии портал вақте фаъол мешавад, ки Client бо Booking ё Contract алоқаманд шавад.

### Activity — фаъолият (тамос) `[MVP]`
Муодили русӣ: (активность / взаимодействие / задача CRM).
Сабти ягон амали CRM бо Lead/Client — занг, вохӯрӣ, паём, ёддошт ё вазифаи ояндадор (follow-up).

- Майдонҳо (тахминӣ): `company_id`, `subject_type`+`subject_id` (Lead ё Client), `type` (`call|meeting|note|task|message`), `due_at?`, `assigned_to`, `result`.
- **Activity ≠ [Task](#task--вазифа-later):** Activity сабти CRM (тамос бо мизоҷ) аст; Task воҳиди корҳои сохтмонӣ дар модули иҷро.

---

## 4. Фурӯш

> **Фарқи КАЛИДӢ: Booking ≠ Contract ≠ Sale.** Ин се объекти/ҳолати ҷудогонаанд.
> | Термин | Моҳият | Ӯҳдадории ҳуқуқӣ | Статуси Unit |
> |---|---|---|---|
> | **Booking** | Нигоҳдории муваққатӣ | Не (ё пешпардохти хурд) | `booked` |
> | **Contract** | Созишномаи ҳуқуқӣ | Ҳа | одатан `reserved`/`sold` |
> | **Sale** | Ҳолати амалишуда (unit фурӯхта шуд) | Ҳа, иҷрошуда | `sold` |

### Booking (бронь) — брон `[MVP]`
Муодили русӣ: (бронь / бронирование).
**Нигоҳдории муваққатии** як Unit барои як Client, одатан бо мӯҳлати муайян (масалан 3–7 рӯз) ва баъзан пешпардохти хурд. Booking Unit-ро аз фурӯш ба каси дигар боздошта, вале ҳанӯз созишномаи ҳуқуқӣ нест.

- Майдонҳо (тахминӣ): `company_id`, `unit_id`, `client_id`, `status` (`active|expired|cancelled|converted`), `expires_at`, `price_snapshot`, `row_version`.
- **Concurrency-и муҳим:** ду Booking ба як Unit ҳамзамон манъ аст → `SELECT FOR UPDATE` + [Optimistic locking](#optimistic-locking--қулфи-оптимистӣ) + [Idempotency](#idempotency--идемпотентнокӣ). Ниг. [invariants](05-data/invariants.md).
- **Booking → Contract:** табдил (`converted`) вақте ки тарафҳо ба созиш меоянд.

### Discount — тахфиф `[MVP]`
Муодили русӣ: (скидка).
Камкунии нархи Unit нисбат ба нархи каталог. Метавонад фоизӣ (%) ё маблағӣ (сумма) бошад. Аксар вақт то ҳадди муайян иҷозати автоматӣ, аз он боло **талаби Approval** дорад.

- Майдонҳо (тахминӣ): `type` (`percent|amount`), `value`, `reason`, `status` (`draft|pending|approved|rejected`), `approved_by?`.
- Ниг. [Approval](#approval--тасдиқ), [business-rules](02-product/business-rules.md).

### Approval — тасдиқ `[MVP]`
Муодили русӣ: (согласование / утверждение).
Раванди тасдиқи расмии амале, ки аз ҳадди ваколати корбар зиёд аст — пеш аз ҳама **тасдиқи Discount** (discount approval дар MVP). Модели умумии «дархост → баррасӣ → тасдиқ/рад».

- Майдонҳо (тахминӣ): `entity_type`+`entity_id`, `requested_by`, `approver`, `status` (`pending|approved|rejected`), `decided_at`, `reason`.
- Permission-ҳои алоҳида: `discount.approve` ва ғ. → [permissions-matrix](02-product/permissions-matrix.md).
- **Assumption:** дар MVP танҳо discount approval сохта мешавад; workflow-и умумии бисёрзинагӣ — [Open Question Q-014](OPEN_QUESTIONS.md).

### Contract — шартнома `[MVP]`
Муодили русӣ: (договор / контракт).
**Созишномаи ҳуқуқӣ** байни Company ва Client барои харидани як Unit. Contract нархи ниҳоӣ, тахфиф, PaymentPlan ва шартҳоро мустаҳкам мекунад.

- Майдонҳо (тахминӣ): `company_id`, `unit_id`, `client_id`, `number`, `status` (`draft|active|signed|completed|cancelled`), `total_amount`, `currency`, `payment_plan_id`, `signed_at?`.
- Имзои электронӣ ҳанӯз ҳалношуда → [Open Question Q-006](OPEN_QUESTIONS.md); PDF-и шартнома → [Q-007](OPEN_QUESTIONS.md).
- **Contract ≠ Sale:** Contract санади ҳуқуқист; Sale натиҷаи иқтисодии он (Unit=`sold`).

### Sale — фурӯш (ҳолати амалишуда) `[MVP]`
Муодили русӣ: (продажа / реализация).
**Ҳолати амалишудаи фурӯш** — вақте ки Unit расман фурӯхта мешавад (`unit.status=sold`). Sale метавонад ҳамчун сабти алоҳидаи ҷамъбастӣ (fact) ё ҳамчун ҳолати Contract+Unit ифода шавад.

- Sale-ро **silent edit кардан манъ**; тасҳеҳ танҳо тавассути reversal/сторно → [invariants](05-data/invariants.md).
- Барои гузоришоти даромад ва воронка манбаи асосӣ → [reports-catalog](02-product/reports-catalog.md).

---

## 5. Молия

> **Принсипи умумӣ (money):** ҳамаи маблағҳо `Decimal`, currency-aware (пешфарз **TJS сомонӣ**, USD дастгирӣ мешавад), **ҳеҷ гоҳ float не**. Сабтҳои Payment ва stock **immutable** (тағйирнопазир, ledger-like); ислоҳ = **reversal (сторно)**, на таҳрири хомӯш. → [invariants](05-data/invariants.md), [ASSUMPTIONS A-005](ASSUMPTIONS.md).

### PaymentPlan — нақшаи пардохт `[MVP]`
Муодили русӣ: (план оплаты / график платежей — шапка).
«Сарлавҳа»-и графики пардохти як Contract: маблағи умумӣ, валют, навъи нақша (яквақта / бо қисмҳо / рассрочка) ва маҷмӯи PaymentScheduleItem-ҳо.

- Майдонҳо (тахминӣ): `contract_id`, `total_amount`, `currency`, `plan_type` (`full|installment|custom`), `down_payment`.
- **PaymentPlan (нақша) ≠ Payment (пардохти воқеӣ):** PaymentPlan «бояд чӣ қадар ва кай» — ният; Payment «воқеан чӣ қадар ва кай» — факт.

### PaymentScheduleItem — банди графики пардохт `[MVP]`
Муодили русӣ: (позиция графика / очередной платёж по плану).
Як сатри PaymentPlan — маблағи мушаххас бо мӯҳлати муайян (масалан «15-уми ҳар моҳ — 5 000 TJS»).

- Майдонҳо (тахминӣ): `payment_plan_id`, `due_date`, `amount`, `status` (`pending|partially_paid|paid|overdue`), `paid_amount`.
- Статус аз рӯи **Allocation**-ҳо ҳисоб мешавад, на дастӣ.

### Payment — пардохт `[MVP]`
Муодили русӣ: (платёж / оплата — фактическое поступление).
**Воридшавии воқеии пул** аз Client. Сабти immutable, ledger-like — пас аз сабт тағйир дода намешавад.

- Майдонҳо (тахминӣ): `company_id`, `client_id`, `contract_id?`, `amount`, `currency`, `method` (`cash|bank|card|transfer`), `cashbox_id`, `paid_at`, `receipt_id?`, `status` (`confirmed|reversed`).
- Пардохтро **бекор кардан = Refund/reversal**, на нест кардани сатр.
- Concurrency: пардохт ба Contract бо қулф (`SELECT FOR UPDATE`) + [Idempotency-Key](#idempotency--идемпотентнокӣ) → [errors](06-api/errors.md).

### Allocation — тақсими пардохт `[MVP]`
Муодили русӣ: (распределение / разнесение платежа).
Робитаи «як Payment → як ё якчанд PaymentScheduleItem». Муайян мекунад, ки маблағи воридшуда ба кадом банди график ва чӣ қадар гузошта шуд.

- Майдонҳо (тахминӣ): `payment_id`, `schedule_item_id`, `amount`.
- Барои ҳисоби `paid_amount`/`status`-и PaymentScheduleItem манбаи ягона. Як пардохт метавонад чанд банди графикро пӯшонад ва баръакс.

### Receipt (квитанция) — квитансия `[MVP]`
Муодили русӣ: (квитанция / чек / приходный ордер).
Ҳуҷҷати тасдиқи қабули пул, ки барои як Payment сохта мешавад. Дорои рақами пайдарпай, сана, маблағ, тарафҳо.

- Майдонҳо (тахминӣ): `payment_id`, `number` (пайдарпайи ба ширкат хос), `issued_at`, `pdf_document_id?`.
- Генератсияи PDF-и квитансия → [Open Question Q-007](OPEN_QUESTIONS.md).

### Refund (возврат) — баргардонидани пул `[MVP]`
Муодили русӣ: (возврат / возврат средств).
**Reversal (сторно)-и пул** — баргардонидани маблағ ба Client (масалан ҳангоми бекоркунии Booking/Contract). Refund сатри Payment-ро нест намекунад, балки сатри баръакс (contra-entry) месозад.

- Майдонҳо (тахминӣ): `original_payment_id`, `amount`, `reason`, `cashbox_id`, `refunded_at`.
- Санади асосии принсипи immutable-ledger → [invariants](05-data/invariants.md).

### Cashbox (касса) — касса `[MVP]`
Муодили русӣ: (касса).
Ҳисоби пулии як Company/Branch, ки воридот (Payment) ва хориҷшавӣ (Refund, харочот) аз он мегузарад. Метавонад cash ё bank-account бошад.

- Майдонҳо (тахминӣ): `company_id`, `branch_id?`, `name`, `type` (`cash|bank`), `currency`, `balance` (ҳисобшаванда).
- Баланси Cashbox = ҳосили ҷамъи ledger-и он, **не** майдони дастӣ.

### Ledger — дафтари муҳосибӣ `[MVP базавӣ / Later пурра]`
Муодили русӣ: (реестр / регистр движений / леджер).
Дафтари **append-only** (танҳо иловашаванда) -и ҳаракатҳои молиявӣ — ҳар Payment, Refund, allocation ҳамчун сабти тағйирнопазир. Асоси мувозинат ва аудити молиявӣ.

- **Assumption:** дар MVP ledger сода (пардохт/сторно + баланси касса); муҳосибаи пурраи дукарата (double-entry accounting) дар MVP нест → [Open Question Q-015](OPEN_QUESTIONS.md), NOT-IN-MVP.
- **Ledger ≠ Cashbox:** Ledger сабти ҳаракатҳо; Cashbox контейнер/ҳисоб бо баланси ҳосилшаванда.

---

## 6. Иҷрои лоиҳа / сохтмон

> Ин домейн (иҷрои корҳо) асосан фазаи **Operations** аст — терминҳо барои устувории луғат ҳозир сабт мешаванд, вале аксар дар MVP амалӣ намешаванд.

### ProjectStage — марҳилаи лоиҳа (сохтмон) `[Later]`
Муодили русӣ: (этап проекта / стадия строительства).
Марҳилаи калони графики иҷрои сохтмон (масалан «пойдевор», «қуттисозӣ», «оростан»). Воҳиди болоии структураи корҳо (WBS).

- **ProjectStage ≠ [Milestone](#milestone--нуқтаи-марзӣ-later):** Stage фосилаи давомдор (interval); Milestone нуқтаи як лаҳзаӣ (санаи муҳим).

### WorkPackage — бастаи корӣ `[Later]`
Муодили русӣ: (пакет работ / комплекс работ).
Гурӯҳи Task-ҳои ба ҳам алоқаманд дар дохили ProjectStage — сатҳи миёнаи WBS (масалан «деворчинии ошёнаи 3»).

### Task — вазифа `[Later]`
Муодили русӣ: (задача / работа).
Воҳиди хурдтарини иҷрошавандаи кор дар сохтмон бо масъул, мӯҳлат ва ҳолат.

- **Task (сохтмон) ≠ [Activity](#activity--фаъолият-тамос-mvp) (CRM):** Task = кори иҷрои лоиҳа; Activity = тамос бо мизоҷ.

### DailyReport — ҳисоботи рӯзона `[Later]`
Муодили русӣ: (суточный отчёт / отчёт прораба).
Ҳисоботи ҳаррӯзаи майдони сохтмон: корҳои иҷрошуда, шумораи коргарон, масолеҳи истифодашуда, ҳолати обу ҳаво, Issue-ҳо.

### Issue — масъала / нуқсон `[Later]`
Муодили русӣ: (проблема / замечание / дефект).
Сабти мушкилот ё нуқсони дар майдон ошкоршуда, ки ислоҳ талаб мекунад (масалан нуқсони сифат, таъхир, мушкили таъминот).

### Milestone — нуқтаи марзӣ `[Later]`
Муодили русӣ: (веха / контрольная точка).
Санаи муҳими назоратӣ дар график (масалан «супоридани калид», «санади қабули давлатӣ»). Давомнокӣ надорад — як лаҳза.

---

## 7. Анбор ва таъминот

> Домейни **Operations** — терминҳо ҳозир сабт, аксар дар MVP амалӣ намешаванд. Принсипи умумӣ: сабтҳои stock immutable, ledger-like (ба монанди Payment).

### Warehouse — анбор `[Later]`
Муодили русӣ: (склад).
Ҷои нигоҳдории масолеҳ ва таҷҳизот. Ҳар StockMovement ба як Warehouse тааллуқ дорад.

### StockMovement — ҳаракати захира `[Later]`
Муодили русӣ: (движение запаса / складская проводка).
Сабти **immutable** -и ҳама воридот/хориҷшавӣ/интиқоли масолеҳ. Тавозуни анбор = ҳосили ҷамъи StockMovement-ҳо (на майдони дастӣ). Навъҳо: `receipt|issue|transfer|adjustment`.

### GoodsReceipt — қабули мол `[Later]`
Муодили русӣ: (приход товара / приёмка).
Ҳуҷҷати воридшавии масолеҳ ба Warehouse (аксар аз рӯи PurchaseOrder). Як ё якчанд StockMovement аз навъи `receipt` месозад.

> Эзоҳ: дар рӯйхати вазифа «GoodsReceipt» ду бор зикр шудааст — ин **як** термин аст (қабули мол); такрор нест.

### MaterialIssue — хориҷкунии масолеҳ `[Later]`
Муодили русӣ: (отпуск материалов / списание в производство).
Ҳуҷҷати додани масолеҳ аз анбор ба майдони сохтмон (ProjectStage/WorkPackage). StockMovement-и навъи `issue` месозад.

### PurchaseRequest — дархости харид `[Later]`
Муодили русӣ: (заявка на закупку).
Дархости дохилӣ барои харидани масолеҳ/хизматрасонӣ — оғози раванди таъминот. Метавонад Approval талаб кунад.

### RFQ — дархости нарх `[Later]`
Муодили русӣ: (запрос цен / запрос коммерческого предложения, ЗКП).
**Request for Quotation** — дархости нарх аз якчанд Supplier барои муқоиса пеш аз PurchaseOrder.

### PurchaseOrder — фармоиши харид `[Later]`
Муодили русӣ: (заказ на закупку / заказ поставщику).
Фармоиши расмии харид ба як Supplier бо номгӯй, миқдор ва нарх. Асоси интизории GoodsReceipt.

### Supplier — таъминкунанда `[Later]`
Муодили русӣ: (поставщик).
Ташкилот/шахсе, ки масолеҳ ё таҷҳизот мефурӯшад. Тарафи RFQ/PurchaseOrder.

### Contractor — пудратчӣ `[Later]`
Муодили русӣ: (подрядчик / субподрядчик).
Ташкилот/шахсе, ки корҳои сохтмониро иҷро мекунад (фарқ аз Supplier, ки мол медиҳад).

- **Supplier ≠ Contractor:** Supplier **мол** медиҳад; Contractor **кор** иҷро мекунад. Дар код метавонанд навъҳои як модели `Partner`/`Counterparty` бошанд → [Open Question Q-016](OPEN_QUESTIONS.md).

---

## 8. HR

### Employee — корманд `[Later]`
Муодили русӣ: (сотрудник / работник).
Корманди ширкат дар модули HR/сохтмон (масалан коргар, прораб). **Employee ≠ User/Membership:** Employee сабти кадрӣ (метавонад логин надошта бошад); User идентитети дастрасӣ ба система. Як Employee метавонад бо як User алоқаманд бошад ё не.

### Attendance — ҳузур / табел `[Later]`
Муодили русӣ: (посещаемость / табель учёта рабочего времени).
Сабти ҳузур/ғоибии Employee (соатҳои корӣ, рӯзҳо) — асоси ҳисоби музд ва гузоришҳои меҳнат.

---

## 9. Cross-cutting

### Document — ҳуҷҷат / файл `[MVP]`
Муодили русӣ: (документ / файл / вложение).
Метамаълумоти файли замимашуда (шартнома PDF, паспорт, акс, смета). **Метамаълумот дар Postgres, binary дар object storage** (S3-compatible / MinIO), private bucket + **signed URL**; авторизатсия **пеш аз** signing.

- Майдонҳо (тахминӣ): `company_id`, `owner_type`+`owner_id` (Contract/Client/Unit…), `file_key`, `mime`, `size`, `uploaded_by`, `created_at`.
- Virus scan = recommended/future → [Open Question Q-017](OPEN_QUESTIONS.md).

### Audit log — журнали аудит `[MVP]`
Муодили русӣ: (журнал аудита / лог действий).
Журнали **append-only** (танҳо иловашаванда) -и ҳамаи амалҳои муҳим. Ҳеҷ гоҳ таҳрир/нест намешавад.

- Майдонҳо: `actor`, `company`, `branch`, `role`, `action`, `entity_type`, `entity_id`, `old`, `new`, `reason`, `request_id`, `ip`, `user_agent`, `ts`, `source`.
- **Audit log ≠ [Ledger](#ledger--дафтари-муҳосибӣ-mvp-базавӣ--later-пурра):** Audit log амалҳои корбарон (кӣ чӣ кард); Ledger ҳаракатҳои молиявӣ (пул куҷо рафт).
- Ниг. [threat-model](08-security/threat-model.md).

---

## 10. Истилоҳоти платформа/техникӣ

### Idempotency — идемпотентнокӣ `[MVP]`
Муодили русӣ: (идемпотентность).
Хосияте, ки такрори як дархост натиҷаи иловагӣ намедиҳад. Барои амалҳои unsafe-и такроршаванда (booking, payment) клиент сарлавҳаи **`Idempotency-Key`** мефиристад; сервер натиҷаи аввалро cache/бознигоҳ мекунад ва такрорро ду бор иҷро намекунад.

- Пешгирии дубора-брон/дубора-пардохт ҳангоми retry/шабакаи суст → [ASSUMPTIONS A-011](ASSUMPTIONS.md), [errors](06-api/errors.md).

### Optimistic locking — қулфи оптимистӣ `[MVP]`
Муодили русӣ: (оптимистичная блокировка / версионирование строк).
Механизми пешгирии lost-update: ҳар сатр майдони **`row_version`** дорад; ҳангоми UPDATE версияи интизорӣ санҷида мешавад. Агар каси дигар пештар тағйир дода бошад → хатои `409 Conflict`/`version_conflict`.

- Ҳамроҳ бо **pessimistic lock** (`SELECT FOR UPDATE`) барои booking ва stock истифода мешавад.
- **Optimistic ≠ Pessimistic:** optimistic бидуни қулфи пешакӣ кор карда, ҳангоми commit санҷиш мекунад; pessimistic сатрро пешакӣ қулф мекунад.

### Outbox — қуттии барориш (transactional outbox) `[MVP/архитектурӣ]`
Муодили русӣ: (исходящий ящик / паттерн outbox).
Паттерн барои боэътимод фиристодани **domain events**: ҳодиса дар як транзаксия ҳамроҳи тағйири маълумот ба ҷадвали `outbox` навишта мешавад, баъд коргари алоҳида (Celery) онро ба брокер/консюмерҳо мефиристад. Ҳамоҳангии «маълумот тағйир ёфт, вале ҳодиса гум шуд»-ро пешгирӣ мекунад.

- Асоси cross-domain коммуникатсия дар modular monolith (domain events ба ҷои direct ORM reach-in) → [event-architecture](04-architecture/event-architecture.md).

### Tenant isolation — ҷудосозии иҷоракунандагон `[MVP / CRITICAL]`
Муодили русӣ: (изоляция арендаторов / мультитенантность).
Кафолати он, ки маълумоти як Company ҳеҷ гоҳ ба Company-и дигар дида/дастрас нашавад. Модел: **shared database + shared schema**, ҳар сатр `company_id` дорад; ҷудосозӣ тавассути **tenant-scoped base manager** + middleware, ки company-и ҷориро аз Membership/JWT мегузорад.

- **Cross-tenant query = хатари CRITICAL, қатъан манъ.**
- Ҳар query бояд company_id-и ҷориро татбиқ кунад; direct ORM бидуни scoping манъ.
- Алтернативаҳои радшуда: schema-per-tenant, db-per-tenant (сабабҳо → [DECISIONS](DECISIONS.md)). Ниг. [threat-model](08-security/threat-model.md).

---

## Индекси алифбоӣ

Activity · Allocation · Approval · Attendance · Audit log · Block · Booking · Branch · Building · Cashbox · Chessboard · Client · Company · Contract · Contractor · Customer · DailyReport · Discount · Document · Employee · Entrance · Floor · GoodsReceipt · Idempotency · Issue · Lead · Ledger · MaterialIssue · Membership · Milestone · Optimistic locking · Outbox · Payment · PaymentPlan · PaymentScheduleItem · Permission · Project · ProjectStage · PurchaseOrder · PurchaseRequest · Receipt · Refund · RFQ · Role · Sale · Scope · StockMovement · Supplier · Task · Tenant isolation · Unit · Warehouse · WorkPackage

---

## Ҳуҷҷатҳои алоқаманд

- Фарзияҳо → [ASSUMPTIONS.md](ASSUMPTIONS.md)
- Саволҳои кушод → [OPEN_QUESTIONS.md](OPEN_QUESTIONS.md)
- Қарорҳо → [DECISIONS.md](DECISIONS.md) ва [14-decisions/](14-decisions/)
- Нақшҳо/иҷозатҳо → [02-product/user-roles.md](02-product/user-roles.md) · [02-product/permissions-matrix.md](02-product/permissions-matrix.md)
- Қоидаҳои корӣ → [02-product/business-rules.md](02-product/business-rules.md)
- Моделҳо/ҳолатҳо/инвариантҳо → [05-data/entity-catalog.md](05-data/entity-catalog.md) · [05-data/status-transitions.md](05-data/status-transitions.md) · [05-data/invariants.md](05-data/invariants.md)
- API/хатоҳо/ҳодисаҳо → [06-api/endpoint-catalog.md](06-api/endpoint-catalog.md) · [06-api/errors.md](06-api/errors.md) · [04-architecture/event-architecture.md](04-architecture/event-architecture.md) · [06-api/websocket-events.md](06-api/websocket-events.md)
- Амният → [08-security/threat-model.md](08-security/threat-model.md)
