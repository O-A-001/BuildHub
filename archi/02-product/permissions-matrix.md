# BuildHub — Матритсаи Permission (Permissions Matrix)

> **SOURCE OF TRUTH барои дастрасӣ (authorization).** Ҳар permission code, шарҳ, scope ва матритсаи Role × Permission дар ин ҷо. Ҳама ҷои дигар (backend RBAC, front-end gating, API, тестҳо) ба ин ҳуҷҷат такя мекунад — такрор накунед, link кунед.
> Каталоги ролҳо → [user-roles.md](./user-roles.md). Модели авторизатсия (RBAC + scope) → [user-roles.md §4](./user-roles.md).

---

## 1. Purpose

Феҳристи ягона ва пурраи **ҳамаи permission code-ҳо** (`domain.action`) ва тааллуқияти онҳо ба ролҳо бо **scope**. Ин ҳуҷҷат имкон медиҳад developer seed-и RBAC-ро дуруст созад, front-end тугмаҳоро gate кунад ва security мутобиқати least-privilege-ро санҷад.

---

## 2. Конвенсияи permission code

- Формат: **`domain.action`** — ҳарду қисм `snake_case`, ҳарфҳои хурд. Мисол: `booking.create`, `payment.reverse`.
- **Domain** = бахши бизнес (`company`, `member`, `project`, `unit`, `lead`, `client`, `activity`, `booking`, `discount`, `contract`, `payment`, `finance`, `expense`, `procurement`, `warehouse`, `report`, `audit`, `portal`, `platform`).
- **Action** = амали мушаххас (`view`, `create`, `update`, `delete`, `approve`, `reverse`, `import`, `export`, …).
- Permission **ба scope дахл надорад** — scope дар сатҳи Membership муайян мешавад (ниг. §4). Як permission метавонад дар scope-и гуногун дода шавад.
- Permission-ҳо **additive** (танҳо иҷозат медиҳанд, deny-и возеҳ нест дар MVP). Набудани permission = рад.

> **Rationale:** string code deploy ва front-end gating-ро осон мекунад; namespace `domain.action` феҳристро хондашаванда нигоҳ медорад.
> **Trade-off:** deny-и возеҳ (explicit deny) нест → нозукиро бо scope + business-rule идора мекунем.
> **Risk:** номувофиқатии code байни back/front → mitigation: ин файл ягона манбаъ, аз он enum/constants генератсия шавад.
> **Alternative (рад):** permission-и integer bitmask — компакт вале хондан/debug душвор.

---

## 3. Легендаи Scope (дар катакҳо)

| Аломат | Маъно |
|---|---|
| **C** | company scope — ба ҳамаи маълумоти tenant. |
| **B** | branch scope — танҳо филиал(ҳо)-и таъиншуда. |
| **P** | project scope — танҳо лоиҳа(ҳо)-и таъиншуда. |
| **O** | own scope — танҳо сабтҳои худи корбар (`created_by`/`assigned_to`). |
| **—** | permission дода **нашуда** (рад). |

> Катак = **сатҳи ниҳоии** scope-е ки рол метавонад permission-ро истифода барад. Scope-и воқеӣ = min(scope-и катак, scope-и Membership, tenant). Мисол: `sales_agent` дорои `booking.create=O` — метавонад booking созад, вале танҳо барои Client/Lead-и худ.

**Сутунҳо (ролҳои Company):**

| Код | Роль |
|---|---|
| OWN | Owner |
| ADM | Admin |
| BRM | Branch Manager |
| SLM | Sales Manager |
| SLA | Sales Agent |
| FIN | Finance |
| PRC | Procurement |
| WHS | Warehouse |
| PJM | Project Manager |
| CTR | Contractor |
| VWR | Viewer |

> Platform roles (`super_admin`/`support`/`billing`) ва External (`customer`) матритсаи ҷудогона доранд — §17 ва §18.

---

## 4. Феҳристи домений permission + Матритса

Ҳар ҷадвал ҳам **каталог** (code + шарҳ) ва ҳам **матритса** (Role × scope) аст.

### 4.1 `company.*` — Ширкат ва танзимот

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `company.view` | Дидани профил/танзимоти ширкат | C | C | C | C | C | C | C | C | C | C | C |
| `company.update` | Таҳрири танзимоти ширкат | C | C | — | — | — | — | — | — | — | — | — |
| `company.manage_branches` | Сохтан/таҳрири филиал (филиал) | C | C | — | — | — | — | — | — | — | — | — |
| `company.manage_billing` | Обуна/тариф/ҳисоббаробаркунӣ | C | — | — | — | — | — | — | — | — | — | — |
| `company.manage_integrations` | Ҳамгироиҳо (future) | C | C | — | — | — | — | — | — | — | — | — |
| `company.transfer_ownership` | Интиқоли соҳибӣ | C | — | — | — | — | — | — | — | — | — | — |
| `company.delete` | Ҳазфи ширкат (soft) | C | — | — | — | — | — | — | — | — | — | — |

### 4.2 `member.*` ва `role.*` — Корбарон ва ролҳо

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `member.view` | Дидани рӯйхати корбарон | C | C | B | B | — | C | B | — | P | — | C |
| `member.invite` | Даъвати корбари нав | C | C | B | — | — | — | — | — | — | — | — |
| `member.update` | Таҳрири профили корбар | C | C | B | — | — | — | — | — | — | — | — |
| `member.deactivate` | Ғайрифаъол кардани корбар | C | C | — | — | — | — | — | — | — | — | — |
| `member.assign_role` | Таъини рол ба корбар | C | C | — | — | — | — | — | — | — | — | — |
| `member.reset_2fa` | Бозсозии 2FA-и корбар | C | C | — | — | — | — | — | — | — | — | — |
| `member.manage_sessions` | Дидан/бекор кардани session/device | C | C | — | — | — | — | — | — | — | — | — |
| `role.view` | Дидани ролҳо ва permission | C | C | B | — | — | — | — | — | — | — | C |
| `role.create` | Сохтани роли custom | C | C | — | — | — | — | — | — | — | — | — |
| `role.update` | Таҳрири роли custom | C | C | — | — | — | — | — | — | — | — | — |
| `role.delete` | Ҳазфи роли custom | C | C | — | — | — | — | — | — | — | — | — |

> `role.*` танҳо ба ролҳои **custom** дахл дорад; ролҳои сохтории система (`owner`,`admin`) update/delete намешаванд (§19). `member.assign_role` — корбар роли **болотар аз худ** таъин карда наметавонад (privilege-escalation guard; ниг. [threat-model.md](../08-security/threat-model.md)).

### 4.3 `project.*` — Лоиҳа ва сохтор (Building→Block→Entrance→Floor)

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `project.view` | Дидани лоиҳа | C | C | B | B | B | C | B | P | P | P | C |
| `project.create` | Сохтани лоиҳаи нав | C | C | — | — | — | — | — | — | — | — | — |
| `project.update` | Таҳрири лоиҳа | C | C | B | — | — | — | — | — | P | — | — |
| `project.manage_structure` | Building/Block/Entrance/Floor CRUD | C | C | — | — | — | — | — | — | P | — | — |
| `project.archive` | Бойгонӣ кардани лоиҳа | C | C | — | — | — | — | — | — | — | — | — |
| `project.delete` | Ҳазфи лоиҳа (soft) | C | C | — | — | — | — | — | — | — | — | — |

> Тартиби сохтор ҳамеша: **Project → Building → Block → Entrance (подъезд) → Floor → Unit** (ниг. [GLOSSARY.md](../GLOSSARY.md)). CRUD-и ин сатҳҳо зери `project.manage_structure`.

### 4.4 `unit.*` — Ваҳдатҳо, нарх, шахматка

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `unit.view` | Дидани Unit | C | C | B | B | B | C | — | — | P | P | C |
| `unit.create` | Сохтани Unit | C | C | — | — | — | — | — | — | P | — | — |
| `unit.update` | Таҳрири Unit | C | C | — | — | — | — | — | — | P | — | — |
| `unit.delete` | Ҳазфи Unit | C | C | — | — | — | — | — | — | — | — | — |
| `unit.set_price` | Гузоштани нархи Unit | C | C | B | — | — | — | — | — | — | — | — |
| `unit.manage_pricing` | Прайс-лист/нархгузории оммавӣ | C | C | — | — | — | — | — | — | — | — | — |
| `unit.change_status` | Тағйири ҳолати Unit (override) | C | C | B | — | — | — | — | — | P | — | — |
| `unit.view_chessboard` | Дидани Chessboard (шахматка) | C | C | B | B | B | C | — | — | P | P | C |
| `unit.import` | Импорти Unit аз Excel | C | C | — | — | — | — | — | — | P | — | — |

> Ҳолати Unit (available/reserved/booked/sold …) асосан аз Booking/Contract **автоматӣ** тағйир меёбад; `unit.change_status` — override-и дастӣ бо audit. Ниг. [status-transitions.md](../05-data/status-transitions.md).

### 4.5 `lead.*` — CRM Lead (воронка)

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `lead.view` | Дидани Lead | C | C | B | B | O | — | — | — | — | — | C |
| `lead.create` | Сохтани Lead | C | C | B | B | O | — | — | — | — | — | — |
| `lead.update` | Таҳрири Lead | C | C | B | B | O | — | — | — | — | — | — |
| `lead.assign` | Таъини Lead ба агент | C | C | B | B | — | — | — | — | — | — | — |
| `lead.convert` | Табдили Lead → Client | C | C | B | B | O | — | — | — | — | — | — |
| `lead.delete` | Ҳазфи Lead | C | C | B | — | — | — | — | — | — | — | — |
| `lead.import` | Импорти Lead аз Excel | C | C | B | B | — | — | — | — | — | — | — |

> **Lead ≠ Client ≠ Customer** (ниг. [GLOSSARY.md](../GLOSSARY.md)). `lead.convert` Lead-ро ба Client табдил медиҳад, на ба Customer.

### 4.6 `client.*` — Субъектҳои сабтшуда

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `client.view` | Дидани Client | C | C | B | B | O | C | — | — | — | — | C |
| `client.create` | Сохтани Client | C | C | B | B | O | — | — | — | — | — | — |
| `client.update` | Таҳрири Client | C | C | B | B | O | — | — | — | — | — | — |
| `client.merge` | Муттаҳид кардани дубликат | C | C | B | — | — | — | — | — | — | — | — |
| `client.delete` | Ҳазфи Client | C | C | B | — | — | — | — | — | — | — | — |
| `client.export` | Содироти рӯйхати Client | C | C | B | — | — | — | — | — | — | — | — |
| `client.grant_portal` | Додани portal access (→ Customer) | C | C | B | B | — | — | — | — | — | — | — |

> `client.grant_portal` Client-ро ба **Customer** табдил медиҳад (portal login). Ниг. [user-roles.md §6.3](./user-roles.md).

### 4.7 `activity.*` — Фаъолиятҳои CRM (занг, вохӯрӣ, вазифа)

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `activity.view` | Дидани Activity | C | C | B | B | O | — | — | — | — | — | C |
| `activity.create` | Сохтани Activity | C | C | B | B | O | — | — | — | — | — | — |
| `activity.update` | Таҳрири Activity | C | C | B | B | O | — | — | — | — | — | — |
| `activity.complete` | Анҷомдиҳии Activity | C | C | B | B | O | — | — | — | — | — | — |
| `activity.delete` | Ҳазфи Activity | C | C | B | — | — | — | — | — | — | — | — |

### 4.8 `booking.*` — Бронгузорӣ (нигоҳдории муваққатӣ)

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `booking.view` | Дидани Booking | C | C | B | B | O | C | — | — | P | — | C |
| `booking.create` | Сохтани Booking | C | C | B | B | O | — | — | — | — | — | — |
| `booking.update` | Таҳрири Booking | C | C | B | B | O | — | — | — | — | — | — |
| `booking.extend` | Тамдиди муҳлати Booking | C | C | B | B | O | — | — | — | — | — | — |
| `booking.cancel` | Бекор кардани Booking | C | C | B | B | O | — | — | — | — | — | — |
| `booking.approve` | Тасдиқи Booking (агар лозим) | C | C | B | B | — | — | — | — | — | — | — |
| `booking.convert` | Booking → Contract | C | C | B | B | — | — | — | — | — | — | — |

> **Booking ≠ Contract ≠ Sale** (ентитетҳои ҷудогона). Booking concurrency бо optimistic lock (`row_version`) + `SELECT FOR UPDATE` идора мешавад (ниг. [invariants.md](../05-data/invariants.md), [DECISIONS.md](../DECISIONS.md)).

### 4.9 `discount.*` — Тахфиф ва тасдиқ

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `discount.view` | Дидани дархост/тахфиф | C | C | B | B | O | C | — | — | — | — | C |
| `discount.request` | Дархости тахфиф | C | C | B | B | O | — | — | — | — | — | — |
| `discount.approve` | Тасдиқи тахфиф (то лимит) | C | C | B | B | — | — | — | — | — | — | — |
| `discount.reject` | Радди тахфиф | C | C | B | B | — | — | — | — | — | — | — |
| `discount.set_limit` | Танзими лимити тасдиқ per-role | C | C | — | — | — | — | — | — | — | — | — |

> Лимити тасдиқ: агар discount > лимити `sales_manager` → escalation ба Admin/Owner. Санҷиш дар [business-rules.md](./business-rules.md). **SoD:** дархосткунанда = тасдиқкунанда буда наметавонад.

### 4.10 `contract.*` — Шартнома

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `contract.view` | Дидани Contract | C | C | B | B | O | C | — | — | — | — | C |
| `contract.create` | Сохтани Contract | C | C | B | B | — | — | — | — | — | — | — |
| `contract.update` | Таҳрири Contract (draft) | C | C | B | B | — | — | — | — | — | — | — |
| `contract.activate` | Фаъол/имзо кардани Contract | C | C | B | B | — | — | — | — | — | — | — |
| `contract.terminate` | Қатъи Contract | C | C | B | — | — | — | — | — | — | — | — |
| `contract.void` | Бекор кардани Contract (сторно) | C | C | — | — | — | — | — | — | — | — | — |
| `contract.generate_document` | Генератсияи ҳуҷҷат/PDF | C | C | B | B | O | C | — | — | — | — | — |

> Contract-и фаъол → Unit ба ҳолати `sold` мегузарад (Sale). Тағйири Contract-и фаъол танҳо тавассути `terminate`/`void`, на edit-и хомӯш. Ниг. [status-transitions.md](../05-data/status-transitions.md).

### 4.11 `payment.*` — Пардохт, ҷадвал, receipt

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `payment.view` | Дидани пардохтҳо | C | C | B | — | — | C | — | — | — | — | C |
| `payment.record` | Сабти пардохти воридотӣ | C | — | — | — | — | C | — | — | — | — | — |
| `payment.reverse` | Сторно (reversal) | C | — | — | — | — | C | — | — | — | — | — |
| `payment.allocate` | Тақсими пардохт ба ҷадвал | C | — | — | — | — | C | — | — | — | — | — |
| `payment.schedule_view` | Дидани ҷадвали пардохт | C | C | B | B | O | C | — | — | — | — | C |
| `payment.schedule_manage` | Сохтан/таҳрири ҷадвал | C | C | — | — | — | C | — | — | — | — | — |
| `payment.receipt_issue` | Содир кардани Receipt | C | — | — | — | — | C | — | — | — | — | — |
| `payment.receipt_void` | Бекор кардани Receipt (сторно) | C | — | — | — | — | C | — | — | — | — | — |

> **Immutable/ledger-like:** Payment ва Receipt **таҳрир намешаванд**; ислоҳ = `payment.reverse`/`receipt_void` (сторно), на edit. Пул: Decimal, currency-aware (default TJS сомонӣ, USD), **на** float. Ниг. [invariants.md](../05-data/invariants.md), [DECISIONS.md](../DECISIONS.md). `payment.record` барои Owner дода шудааст, вале SoD-и қавӣ ин корро ба `finance` вогузор мекунад.

### 4.12 `finance.*` — Молия (ҳисобот, ledger, асъор)

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `finance.view_dashboard` | Дашборди молиявӣ | C | C | B | — | — | C | — | — | — | — | C |
| `finance.view_reports` | Ҳисоботҳои молиявӣ | C | C | B | — | — | C | — | — | — | — | C |
| `finance.view_ledger` | Дидани ledger (immutable) | C | — | — | — | — | C | — | — | — | — | — |
| `finance.reconcile` | Мутобиқсозӣ (reconciliation) | C | — | — | — | — | C | — | — | — | — | — |
| `finance.manage_currency` | Танзими асъор/қурб | C | C | — | — | — | C | — | — | — | — | — |
| `finance.export` | Содироти маълумоти молиявӣ | C | C | — | — | — | C | — | — | — | — | — |

### 4.13 `expense.*` — Харочот

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `expense.view` | Дидани харочот | C | C | B | — | — | C | B | — | P | P | C |
| `expense.create` | Сохтани харочот | C | C | B | — | — | C | B | — | P | P | — |
| `expense.update` | Таҳрири харочот (draft) | C | C | B | — | — | C | B | — | P | — | — |
| `expense.approve` | Тасдиқи харочот | C | C | B | — | — | C | — | — | — | — | — |
| `expense.categorize` | Категориякунӣ | C | C | — | — | — | C | B | — | — | — | — |
| `expense.delete` | Ҳазфи харочоти draft | C | C | — | — | — | C | — | — | — | — | — |

> **SoD:** созандаи харочот онро худаш тасдиқ карда наметавонад (`expense.create` ≠ `expense.approve` барои як корбар дар як сабт). Ниг. [business-rules.md](./business-rules.md).

### 4.14 `procurement.*` — Снабжение (таъминкунанда, PO)

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `procurement.supplier_view` | Дидани таъминкунанда | C | C | B | — | — | C | C | B | — | — | C |
| `procurement.supplier_manage` | CRUD-и таъминкунанда | C | C | — | — | — | — | C | — | — | — | — |
| `procurement.po_view` | Дидани Purchase Order | C | C | B | — | — | C | C | B | P | — | C |
| `procurement.po_create` | Сохтани PO | C | C | — | — | — | — | C | — | — | — | — |
| `procurement.po_update` | Таҳрири PO (draft) | C | C | — | — | — | — | C | — | — | — | — |
| `procurement.po_approve` | Тасдиқи PO | C | C | — | — | — | C | — | — | — | — | — |
| `procurement.po_cancel` | Бекор кардани PO | C | C | — | — | — | — | C | — | — | — | — |
| `procurement.po_receive` | Қайди қабули PO (→ warehouse) | C | C | — | — | — | — | C | B | — | — | — |

> **SoD:** `procurement.po_create` (Procurement) ва `procurement.po_approve` (Finance/Admin) одатан ба нафарони гуногун. Қабули воқеии мол дар `warehouse.goods_receipt`.

### 4.15 `warehouse.*` — Склад (анбор)

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `warehouse.view` | Дидани анбор | C | C | B | — | — | C | C | B | P | P | C |
| `warehouse.item_manage` | Каталоги масолеҳ (CRUD) | C | C | — | — | — | — | C | B | — | — | — |
| `warehouse.stock_view` | Дидани мавҷудии захира | C | C | B | — | — | C | C | B | P | P | C |
| `warehouse.goods_receipt` | Приход (қабули мол) | C | C | — | — | — | — | — | B | — | — | — |
| `warehouse.goods_issue` | Расход (додани мол) | C | C | — | — | — | — | — | B | P | P | — |
| `warehouse.transfer` | Интиқол байни анборҳо | C | C | — | — | — | — | — | B | — | — | — |
| `warehouse.adjust` | Ислоҳи захира (adjustment) | C | C | — | — | — | — | — | B | — | — | — |
| `warehouse.stocktake` | Инвентаризатсия | C | C | — | — | — | — | — | B | — | — | — |

> Ҳаракати захира **ledger-like/immutable**; ислоҳ = `warehouse.adjust`-и алоҳида бо audit, на edit. Ниг. [invariants.md](../05-data/invariants.md).

### 4.16 `report.*` — Ҳисоботҳо

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `report.view` | Дидани дашборд/ҳисоботи умумӣ | C | C | B | B | O | C | B | B | P | P | C |
| `report.sales` | Ҳисоботи фурӯш | C | C | B | B | — | C | — | — | — | — | C |
| `report.finance` | Ҳисоботи молиявӣ | C | C | B | — | — | C | — | — | — | — | C |
| `report.inventory` | Ҳисоботи анбор | C | C | — | — | — | C | C | B | P | — | C |
| `report.export` | Содироти ҳисобот (Excel/PDF) | C | C | B | B | — | C | B | B | P | — | C |
| `report.create_custom` | Ҳисоботи фармоишӣ (future) | C | C | — | — | — | — | — | — | — | — | — |

> Каталоги мукаммали ҳисобот → [reports-catalog.md](./reports-catalog.md).

### 4.17 `audit.*` — Журнали аудит (append-only)

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `audit.view` | Дидани audit_log | C | C | B | — | — | — | — | — | — | — | — |
| `audit.export` | Содироти audit_log | C | C | — | — | — | — | — | — | — | — | — |

> `audit_log` **append-only** — permission-и `edit`/`delete` **вуҷуд надорад** аз рӯи тарҳ. Дидан tenant-scoped; Platform audit-и глобалӣ → `platform.audit_view_global` (§17). Ниг. [entity-catalog.md](../05-data/entity-catalog.md).

### 4.18 `notification.*` ва `document.*` — Иловагӣ

| Permission | Шарҳ | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| `notification.view` | Дидани огоҳиҳои худ | C | C | B | O | O | C | B | B | P | P | C |
| `notification.manage_templates` | Идораи шаблонҳо | C | C | — | — | — | — | — | — | — | — | — |
| `document.view` | Дидани ҳуҷҷат/файл | C | C | B | B | O | C | B | B | P | P | C |
| `document.upload` | Боркунии файл | C | C | B | B | O | C | B | B | P | P | — |
| `document.download` | Боркашии файл (signed URL) | C | C | B | B | O | C | B | B | P | P | C |
| `document.delete` | Ҳазфи файл | C | C | B | — | — | C | — | B | P | — | — |

> Файлҳо: private bucket + signed URL; **authorization ПЕШ аз signing** (ниг. [DECISIONS.md](../DECISIONS.md), [threat-model.md](../08-security/threat-model.md)). Матритсаи огоҳиҳо → [notification-matrix.md](./notification-matrix.md).

---

## 5. Матритсаи ҷамъбастӣ (Domain × Role — сатҳи умумӣ)

Хулосаи «дараҷаи дастрасӣ» барои паймоиши тез (**F**=Full/CRUD, **W**=Write маҳдуд, **R**=Read, **—**=нест). Ҷузъиёт дар §4.

| Domain | OWN | ADM | BRM | SLM | SLA | FIN | PRC | WHS | PJM | CTR | VWR |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| company | F | W | R | R | R | R | R | R | R | R | R |
| member/role | F | F | W | — | — | R | R | — | R | — | R |
| project | F | F | W | R | R | R | R | R | W | R | R |
| unit | F | F | W | R | R | R | — | — | W | R | R |
| lead/client/activity | F | F | F | F | O | R | — | — | — | — | R |
| booking | F | F | F | F | O | R | — | — | R | — | R |
| discount | F | F | W | W | O | R | — | — | — | — | R |
| contract | F | F | W | W | O | R | — | — | — | — | R |
| payment | F | R | R | — | — | F | — | — | — | — | R |
| finance | F | W | R | — | — | F | — | — | — | — | R |
| expense | F | F | W | — | — | F | W | — | W | W | R |
| procurement | F | W | R | — | — | R | F | R | R | — | R |
| warehouse | F | F | R | — | — | R | R | F | W | W | R |
| report | F | F | R | R | O | R | R | R | R | R | R |
| audit | R | R | R | — | — | — | — | — | — | — | — |

---

## 6. Custom roles

Owner/Admin (`role.create`) метавонанд роли фармоишӣ бо **зермаҷмӯи** permission-ҳои ин феҳрист созанд ва scope таъин кунанд.

- Роли custom **наметавонад** permission-е дошта бошад ки создатель худаш надорад (no privilege escalation).
- Ролҳои сохтории система (`owner`,`admin`,…) `update`/`delete` намешаванд.
- Ном/код-и custom role бо `custom_` prefix (Assumption) то бо ролҳои система бархӯрд накунад.

> **Rationale:** чандирӣ барои ширкатҳои гуногун бе тағйири код.
> **Trade-off/Risk:** role explosion ва танзими нодуруст → mitigation: валидатсияи permission ҳангоми сохтан + audit + template-и стандартӣ.
> **Alternative (рад):** танҳо ролҳои собит — содда вале ба ниёзи воқеӣ ҷавобгӯ нест.

---

## 7. Platform permissions (`platform.*`)

Ин permission-ҳо **берун аз tenant** амал мекунанд; танҳо ба ролҳои Platform ([user-roles.md §6.1](./user-roles.md)).

| Permission | Шарҳ | Super Admin | Support | Billing |
|---|---|:--:|:--:|:--:|
| `platform.company_view` | Дидани рӯйхат/ҳолати ширкатҳо | ✅ | ✅ | ✅ |
| `platform.company_manage` | Сохтан/таҳрири ширкат | ✅ | — | — |
| `platform.company_suspend` | Боздоштан/фаъолсозии ширкат | ✅ | — | — |
| `platform.impersonate` | Воридшавӣ ба номи корбар (бо consent+TTL) | ✅ | ✅ (маҳдуд) | — |
| `platform.billing_manage` | Обуна/тариф/инвойс | — | — | ✅ |
| `platform.feature_flags` | Идораи feature flag | ✅ | — | — |
| `platform.support_view` | Панели дастгирӣ/тикет | ✅ | ✅ | — |
| `platform.audit_view_global` | Audit-и байнитенантӣ | ✅ | ✅ (read) | — |

> Platform roles ба маълумоти **бизнесии** tenant (CRM, payment, unit) ба таври пешфарз дастрасӣ **надоранд** — танҳо тавассути `platform.impersonate`-и сабтшаванда. Ниг. [threat-model.md](../08-security/threat-model.md).

---

## 8. Portal permissions (`portal.*`) — Customer ва External

Актёрҳои берунӣ ҳамеша scope=`own` доранд (ниг. [user-roles.md §6.3](./user-roles.md)).

| Permission | Шарҳ | Customer (MVP) | Supplier (future) | Agent (future) |
|---|---|:--:|:--:|:--:|
| `portal.view_profile` | Дидан/таҳрири профили худ | O | O | O |
| `portal.view_units` | Дидани Unit-и худ / каталог | O | — | O (каталог) |
| `portal.view_contracts` | Дидани Contract-и худ | O | — | — |
| `portal.view_schedule` | Дидани ҷадвали пардохт | O | — | — |
| `portal.view_payments` | Таърихи пардохти худ | O | — | — |
| `portal.download_receipt` | Боркашии Receipt (signed URL) | O | O (инвойс) | — |
| `portal.view_po` | Дидани Purchase Order-и худ | — | O | — |
| `portal.submit_request` | Дархост/муроҷиат/тикет | O | O | O |
| `portal.view_commission` | Дидани комиссияи худ | — | — | O |

> Customer танҳо маълумоти **Client-и мувофиқи худ**-ро мебинад — hard tenant+own guard. `bank`/`insurance` дар MVP **нест** (§ [user-roles.md](./user-roles.md)).

---

## 9. Validation ва санҷиши дастрасӣ (backend)

- Permission-check **пеш аз** ҳар mutation ва дар query filter; tenant guard (`company_id`) **аввал**.
- API permission-и лозимаро дар OpenAPI/endpoint тавсиф мекунад → [endpoint-catalog.md](../06-api/endpoint-catalog.md).
- Хатои дастрасӣ: `403 permission_denied` (envelope-и ягона) → [errors.md](../06-api/errors.md).
- Front-end gating **UX** аст, на security — санҷиши воқеӣ ҳатман дар backend.

---

## 10. Edge cases

1. **Роли якчандкарата** — permission-ҳо **union** мешаванд; scope-и васеътарин барои permission-и муштарак.
2. **Permission ҳаст, scope нест** — рад (fail-safe). Мисол: `booking.view=B` вале Membership бе branch → холӣ.
3. **Downgrade-и рол** — кэши permission фавран invalidate; token refresh scope-и навро мегирад.
4. **Owner ягона** — `member.deactivate`/`member.assign_role` наметавонад охирин owner-ро гирад (§ invariants).
5. **Custom role бо permission-и барҳамхӯрда** — валидатсия ҳангоми save.
6. **Impersonation** — permission-и impersonate-шуда = permission-и корбари ҳадаф ∩ маҳдудияти Platform; ҳама амал бо `source=impersonation` дар audit.

---

## 11. Open questions

- Оё `viewer` бояд `payment.view`/`finance.view_reports` дошта бошад ё роли алоҳидаи `finance_viewer` лозим? (ҳоло: viewer молияро мебинад — R.)
- Лимити `discount.set_limit` per-role ё per-membership?
- Оё `owner` бояд `payment.record` дошта бошад ё SoD онро танҳо ба `finance` маҳдуд кунад? (ҳоло: owner дорад — C.)
- Модели permission барои `agent`-и беруна (комиссия, каталог).
- Format-и код-и custom role (prefix `custom_`?).

> Ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md); ҳал ҳамчун [ADR](../14-decisions/).

---

## 12. Acceptance criteria

- [ ] Ҳар permission code-и §4/§7/§8 дар seed-и backend ҳамчун константа мавҷуд; ин файл ягона манбаъ.
- [ ] Матритса дар seed-и rolе×permission айнан инъикос ёфта (тест: seed vs ин ҷадвал).
- [ ] Tenant guard (`company_id`) пеш аз RBAC дар ҳар checkер иҷро мешавад.
- [ ] `audit.*` танҳо `view`/`export` дорад — edit/delete-и audit вуҷуд надорад.
- [ ] Payment/Receipt/захира immutable — permission-и edit нест, танҳо reverse/adjust.
- [ ] Custom role permission-и берун аз доираи создатель гирифта наметавонад.
- [ ] Platform roles ба маълумоти бизнесии tenant танҳо тавассути impersonation дастрасӣ доранд.
- [ ] `403` бо envelope-и ягона ([errors.md](../06-api/errors.md)) баргардонида мешавад.

---

## 13. Ҳуҷҷатҳои алоқаманд

- Ролҳо: [user-roles.md](./user-roles.md) · Қоидаҳои бизнес: [business-rules.md](./business-rules.md)
- Истилоҳот: [GLOSSARY.md](../GLOSSARY.md)
- Ентитетҳо: [entity-catalog.md](../05-data/entity-catalog.md) · Инвариантҳо: [invariants.md](../05-data/invariants.md) · Гузаришҳо: [status-transitions.md](../05-data/status-transitions.md)
- Endpoint-ҳо: [endpoint-catalog.md](../06-api/endpoint-catalog.md) · Хатоҳо: [errors.md](../06-api/errors.md) · Event-ҳо: [event-architecture.md](../04-architecture/event-architecture.md)
- Amниҳо: [threat-model.md](../08-security/threat-model.md) · Огоҳиҳо: [notification-matrix.md](./notification-matrix.md) · Ҳисоботҳо: [reports-catalog.md](./reports-catalog.md)
- Қарорҳо: [DECISIONS.md](../DECISIONS.md) · [ADR](../14-decisions/) · Фарзияҳо: [ASSUMPTIONS.md](../ASSUMPTIONS.md) · Саволҳои кушода: [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
