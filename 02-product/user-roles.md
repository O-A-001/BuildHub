# BuildHub — Ролҳои корбарон (User Roles)

> Ҳуҷҷати маҳсулот (product). Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; истилоҳи русӣ дар қавс ҷое ки фоиданок аст.
> Ин ҳуҷҷат **каталоги ролҳо**-ро муайян мекунад. Матритсаи дақиқи permission-ҳо (Role × Permission) дар [permissions-matrix.md](./permissions-matrix.md) — SOURCE OF TRUTH барои дастрасӣ.

---

## 1. Purpose (Мақсад)

Муайян кардани **ҳамаи ролҳо**-и системаи BuildHub — вазифа (масъулият), сатҳи дастрасӣ (scope), ролҳои наздик ва фарқияти онҳо, инчунин тааллуқияти ҳар рол ба MVP ё future. Ин ҳуҷҷат барои се аудитория аст:

- **Developer** — то модели RBAC-ро дуруст татбиқ кунад (seed-и ролҳо, membership, scope).
- **Product / Business** — то фаҳмад кӣ чӣ кор карда метавонад.
- **Security** — то мувофиқати ролҳо бо принсипи least-privilege санҷида шавад.

Модели асосии авторизатсия: **RBAC + scope**. Permission = сатри `"domain.action"`. Ҳар корбар тавассути **Membership** (алоқа бо як Company) як ё якчанд рол ва як scope мегирад. Ниг. [DECISIONS.md](../DECISIONS.md) (AuthZ) ва [permissions-matrix.md](./permissions-matrix.md).

---

## 2. Scope (Ҳудуд)

- Дар MVP: ролҳои **Platform** ва **Company** пурра, роли **Customer** (portal) — асосӣ.
- Ролҳои External-и `Supplier`, `Agent` — сатҳи маҳдуд/future (ниг. ҳар кадом).
- Ролҳои `Bank*`, `Insurance*` — **future**, ҳоло ҳамчун placeholder то модел бехато тарҳрезӣ шавад; дар MVP код/seed нашуда.
- Ин ҳуҷҷат ролҳоро тасвир мекунад, вале **на** ҷузъиёти ҳар permission — он дар [permissions-matrix.md](./permissions-matrix.md).

Истилоҳот: ниг. [GLOSSARY.md](../GLOSSARY.md) (Company, Lead, Client, Customer, Booking, Contract, Sale, Unit ва ғ.).

---

## 3. Definitions (Таърифҳо)

| Истилоҳ | Маъно | Манбаъ |
|---|---|---|
| **Role** | Маҷмӯи permission-ҳои номдор (масалан `sales_manager`). | ин ҳуҷҷат |
| **Permission** | Сатри `"domain.action"` (масалан `booking.create`). | [permissions-matrix.md](./permissions-matrix.md) |
| **Scope** | Ҳудуди маълумоте ки рол ба он дастрас аст: `company` / `branch` / `project` / `own`. | §5 |
| **Membership** | Пайванди `User × Company` бо рол(ҳо) ва scope. Ҳар User метавонад дар якчанд Company узв бошад, вале контексти ҷорӣ якто. | [entity-catalog.md](../05-data/entity-catalog.md) |
| **Tenant** | = Company = ширкати сохтмонӣ. Isolation бо `company_id`. | [GLOSSARY.md](../GLOSSARY.md) |
| **Platform role** | Роли кормандони BuildHub (берун аз tenant). | §6.1 |

---

## 4. Модели авторизатсия (Authorization model)

**Қарор:** Predefined role set + optional custom roles, ҳар як бо scope дар сатҳи Membership.

- Ҳар **Membership** як **scope** (`company`/`branch`/`project`/`own`) ва як ё якчанд **Role** дорад.
- Дастрасии амалӣ = `permissions(roles) ∩ scope(membership) ∩ tenant(company_id)`.
- **Tenant isolation** ҳамеша болотар аст: ҳатто Owner ба маълумоти Company-и дигар дастрас нест. Cross-tenant reach = CRITICAL (ниг. [threat-model.md](../08-security/threat-model.md)).
- Санҷиши permission (psuedocode, кӯтоҳ — на коди production):

```text
def can(user, perm_code, obj):
    m = current_membership(user)          # аз JWT/middleware
    if obj.company_id != m.company_id:     # tenant guard (сахт)
        return False
    if perm_code not in perms_of(m.roles): # RBAC
        return False
    return in_scope(m.scope, m, obj)       # company/branch/project/own
```

> **Rationale:** RBAC + scope барои ERP кофӣ ва фаҳмо аст; permission ҳамчун string code deploy-и осон ва front-end gating медиҳад.
> **Trade-off:** RBAC доначагии камтар нисбат ба ABAC/policy-engine дорад (масалан «танҳо booking-ҳои то X сомонӣ»); онро бо scope + business-rule ҷуброн мекунем.
> **Risk:** таркиши ролҳо (role explosion) агар custom role бетартиб сохта шавад → mitigation: seed-и стандартӣ + audit.
> **Alternative (рад):** ABAC/OPA policy engine — қавитар, вале барои MVP мураккабии зиёдатӣ ва debugging душвор.

**Custom roles:** Company метавонад (Owner/Admin) роли фармоишӣ бо зермаҷмӯи permission-ҳо созад. Ролҳои сохтории система (`owner`, `admin`) **тағйирнопазир** ва **ҳазфнашаванда**. Ниг. [permissions-matrix.md](./permissions-matrix.md) §Custom roles.

---

## 5. Сатҳҳои Scope

| Scope | Код | Маъно | Мисол |
|---|---|---|---|
| Company | `company` | Ҳамаи маълумоти tenant. | Owner, Admin, Finance |
| Branch (филиал) | `branch` | Танҳо маълумоти филиал(ҳо)-и таъиншуда. | Branch Manager, Sales Manager |
| Project (лоиҳа) | `project` | Танҳо лоиҳа(ҳо)-и таъиншуда ва зерсохтори он (Building→Unit). | Project Manager, Contractor |
| Own (шахсӣ) | `own` | Танҳо сабтҳое ки корбар соҳиб/масъул аст (created_by / assigned_to). | Sales Agent |

> Scope дар сатҳи Membership нигоҳ дошта мешавад; агар роли `branch`/`project` бошад, рӯйхати ID-ҳои таъиншуда (branch_ids/project_ids) низ дар Membership сабт мешавад.
> **Open Question:** оё як Membership метавонад ҳамзамон scope-ҳои гуногун барои роли гуногун дошта бошад (масалан Finance=company + Sales=own)? Пешниҳод: **не** дар MVP — як scope барои як Membership; корбари бисёрвазифа якчанд Membership мегирад. Ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 6. Феҳристи ролҳо (Role catalog)

### 6.1 Platform roles (кормандони BuildHub)

Ин ролҳо **берун аз tenant** амал мекунанд ва permission-и `platform.*` доранд (ниг. [permissions-matrix.md](./permissions-matrix.md) §Platform). Онҳо ба **маълумоти бизнесии** ширкатҳо ба таври пешфарз дастрас **нестанд**; дастрасӣ танҳо тавассути **impersonation бо ризоият + audit** имконпазир.

| Роль | Код | Scope | Масъулияти асосӣ | MVP/Future |
|---|---|---|---|---|
| Super Admin | `super_admin` | Platform (global) | Идораи пурраи платформа. | MVP |
| Support | `support` | Platform (read-mostly) | Дастгирии муштариён, ташхиси мушкилот. | MVP |
| Billing | `billing` | Platform (billing) | Обуна, тарифҳо, ҳисоббаробаркунӣ. | MVP |

#### Super Admin (`super_admin`)
- **Масъулият:** сохтани/боздоштани (suspend) ширкатҳо, идораи feature flags, дидани audit-и глобалӣ, идораи ролҳои платформа. Оператори техникии платформа.
- **Scope:** platform (болотар аз ҳама tenant).
- **Дастрасии калидӣ:** `platform.company_manage`, `platform.company_suspend`, `platform.impersonate`, `platform.feature_flags`, `platform.audit_view_global`.
- **Ролҳои наздик:** Support (фарқ: Support амалҳои деструктивӣ ва billing надорад).
- **Хатар/маҳдудият:** дастрасӣ ба маълумоти бизнес танҳо тавассути **impersonation**-и сабтшаванда; direct DB-read-и маълумоти tenant манъ дар код. Ниг. [threat-model.md](../08-security/threat-model.md).

#### Support (`support`)
- **Масъулият:** кӯмак ба корбарон, тафтиши ҳолати ҳисоб, бозсозии парол/2FA-и корбар бо дархости расмӣ, тикетҳо.
- **Scope:** platform, асосан read; амалҳои нависанда танҳо тавассути impersonation-и ризоиятдодашуда.
- **Дастрасии калидӣ:** `platform.company_view`, `platform.support_view`, `platform.impersonate` (маҳдуд, бо consent + TTL).
- **Ролҳои наздик:** Super Admin (фарқ: Support billing/suspend/feature-flags надорад).
- **Note (Assumption):** impersonation бо TTL + reason + audit; корбар огоҳ карда мешавад. Ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

#### Billing (`billing`)
- **Масъулият:** идораи обуна (plan/subscription), инвойс, лимитҳо (seats, storage), тарифҳо.
- **Scope:** platform-billing (ба billing-и ҳамаи ширкатҳо, вале **на** ба маълумоти бизнесии онҳо — CRM, payments, unit).
- **Дастрасии калидӣ:** `platform.billing_manage`, `platform.company_view`.
- **Ролҳои наздик:** Super Admin (фарқ: Billing танҳо ҳамён/subscription, амалиёти техникӣ надорад).
- **Note:** billing-и платформа ≠ payment-ҳои дохилии ширкат (ниг. `payment.*`, `finance.*`). Инҳо ду домени ҷудогонаанд.

---

### 6.2 Company roles (ролҳои дохили ширкат)

Ҳама tenant-scoped (`company_id`). Диапазон: Owner → Contractor. Ин ролҳо seed-и стандартӣ доранд; Company метавонад custom role илова кунад.

| Роль | Код | Scope (пешфарз) | Масъулияти асосӣ | MVP/Future |
|---|---|---|---|---|
| Company Owner | `owner` | company | Соҳиби ширкат; идораи пурра + billing. | MVP |
| Company Admin | `admin` | company | Маъмурияти ширкат (ба ҷуз billing/ownership). | MVP |
| Branch Manager | `branch_manager` | branch | Идораи филиал (фурӯш+амалиёт дар филиал). | MVP |
| Sales Manager | `sales_manager` | branch/company | Идораи даста ва воронкаи фурӯш, тасдиқи discount. | MVP |
| Sales Agent | `sales_agent` | own | Кор бо Lead/Client-и худ, booking, дархости discount. | MVP |
| Finance Manager | `finance` | company | Пардохтҳо, receipt, ҷадвал, ҳисоботи молиявӣ. | MVP |
| Procurement Manager | `procurement` | company/branch | Таъминкунандагон (снабжение), фармоиши харид (PO). | MVP (core), кисми future |
| Warehouse Keeper | `warehouse` | branch/project | Анбор (склад): приход/расход, инвентаризатсия. | MVP (core) |
| Project Manager | `project_manager` | project | Сохтори лоиҳа (Building→Unit), пешрафт. | MVP |
| Contractor / Foreman | `contractor` | project | Иҷрокунандаи лоиҳа (подрядчик/прораб); дастрасии маҳдуд. | MVP (маҳдуд) |
| Viewer / Analyst | `viewer` | company | Танҳо хондан/ҳисобот (read-only). | MVP |

> **Rationale:** ин маҷмӯа воҳидҳои воқеии ширкати сохтмониро дар бар мегирад (фурӯш, молия, лоиҳа, снабжение, анбор). Тақсими Sales Manager/Agent ва Finance/Procurement/Warehouse принсипи separation-of-duties (SoD) медиҳад — масалан касе ки booking месозад, discount-ро **худаш** тасдиқ намекунад.
> **Trade-off:** барои ширкати хурд шояд зиёдатӣ бошад → ҳалли custom role/як корбар бо якчанд рол.
> **Risk:** мамнӯъиятҳои SoD агар як корбар ҳам Sales ҳам Finance гирад заиф мешавад → санҷиши business-rule ҳангоми discount/payment (ниг. [business-rules.md](./business-rules.md)).
> **Alternative (рад):** ролҳои умумии «Manager/Staff» — фаҳмо, вале least-privilege ва аудитро вайрон мекунад.

#### Company Owner (`owner`)
- **Масъулият:** соҳибияти ҳуқуқии tenant. Идораи ҳамаи модулҳо, billing/subscription, интиқоли соҳибӣ (transfer ownership), ҳазфи ширкат, идораи филиалҳо ва ролҳо.
- **Scope:** company (пурра).
- **Дастрасии калидӣ:** ҳама `*.*` дар доираи tenant + `company.manage_billing`, `company.transfer_ownership`, `company.delete`.
- **Ролҳои наздик:** Admin — **фарқ:** Admin billing, transfer ownership ва delete-и ширкатро **надорад**.
- **Инвариант:** ҳадди ақал **як** `owner` фаъол дар ҳар Company бояд мавҷуд бошад (ниг. [invariants.md](../05-data/invariants.md)).

#### Company Admin (`admin`)
- **Масъулият:** маъмурияти ҳаррӯза — корбарон, ролҳо, лоиҳаҳо, танзимоти ширкат. Ҳама чиз ба ҷуз billing/ownership/delete.
- **Scope:** company.
- **Дастрасии калидӣ:** `member.*`, `role.*`, `project.*`, `unit.*` ва аксари домений дигар; **не** `company.manage_billing`, `company.transfer_ownership`, `company.delete`.
- **Ролҳои наздик:** Owner (болотар), Branch Manager (пасттар, танҳо филиал).

#### Branch Manager (`branch_manager`)
- **Масъулият:** идораи як/якчанд филиал — фурӯш, booking, contract, корбарони филиал, ҳисоботи филиал.
- **Scope:** branch (танҳо `branch_ids`-и таъиншуда).
- **Дастрасии калидӣ:** намуди филиалии `member.*`, `lead.*`, `client.*`, `booking.*`, `contract.*`, `report.*`; тасдиқи discount дар доираи лимити филиал.
- **Ролҳои наздик:** Admin (company-wide), Sales Manager (танҳо фурӯш, бе идораи корбар).

#### Sales Manager (`sales_manager`)
- **Масъулият:** идораи воронкаи фурӯш ва дастаи агентҳо; тақсими Lead; **тасдиқи discount** дар доираи лимит; назорати booking→contract.
- **Scope:** branch (пешфарз) ё company (агар таъин шавад).
- **Дастрасии калидӣ:** `lead.*`, `client.*`, `activity.*`, `booking.*`, `discount.approve` (то лимит), `report.sales`.
- **Ролҳои наздик:** Sales Agent (пасттар, own-scope), Branch Manager (болотар, амалиёти филиалӣ).
- **SoD note:** discount-и болотар аз лимити Sales Manager → escalation ба Admin/Owner (ниг. `discount.set_limit` дар [permissions-matrix.md](./permissions-matrix.md) ва [business-rules.md](./business-rules.md)).

#### Sales Agent (`sales_agent`)
- **Масъулият:** кор бо Lead/Client-и **худ**, сабти Activity, сохтани Booking, **дархости** discount (на тасдиқ), пешбурди муштарӣ то Contract.
- **Scope:** own (`created_by`/`assigned_to`).
- **Дастрасии калидӣ:** `lead.create/update` (own), `client.*` (own), `activity.*` (own), `booking.create` (own), `discount.request`, `unit.view_chessboard`.
- **Ролҳои наздик:** Sales Manager (болотар). **Фарқ:** Agent **тасдиқи** discount, дидани Lead-и дигарон ва ҳисоботи умумӣ надорад.

#### Finance Manager (`finance`)
- **Масъулият:** ҷадвали пардохт (payment schedule), сабти Payment, содир кардани Receipt, сторно (reversal), ҳисоботи молиявӣ, харочот (expense), танзими асъор/қурб.
- **Scope:** company (ё branch).
- **Дастрасии калидӣ:** `payment.*`, `finance.*`, `expense.*`, `report.finance`.
- **Ролҳои наздик:** Owner/Admin (болотар). **Фарқ:** Finance CRM/структураи лоиҳа/анбор идора намекунад.
- **Инвариант:** Payment ва Receipt **immutable**; ислоҳ = reversal (сторно), на edit (ниг. [invariants.md](../05-data/invariants.md), [status-transitions.md](../05-data/status-transitions.md)).

#### Procurement Manager (`procurement`) — снабжение
- **Масъулият:** идораи таъминкунандагон (Supplier), фармоиши харид (Purchase Order / PO), тасдиқи PO, ҳамоҳангӣ бо анбор ҳангоми қабули мол.
- **Scope:** company/branch.
- **Дастрасии калидӣ:** `procurement.*`, `warehouse.stock_view` (хондан).
- **Ролҳои наздик:** Warehouse Keeper (қабули воқеии мол), Finance (пардохти таъминкунанда).
- **MVP note:** Procurement/PO дар MVP ба таври асосӣ; муносибати мукаммали таъминкунанда — қисман future (ниг. [ASSUMPTIONS.md](../ASSUMPTIONS.md)).

#### Warehouse Keeper (`warehouse`) — склад
- **Масъулият:** приход (goods receipt), расход (goods issue), интиқол (transfer), инвентаризатсия (stocktake), каталоги масолеҳ.
- **Scope:** branch/project (анбори таъиншуда).
- **Дастрасии калидӣ:** `warehouse.*` (ба ҷуз танзимоти сатҳи ширкат).
- **Ролҳои наздик:** Procurement (болооб — фармоиш), Contractor (истеъмолкунандаи масолеҳ дар лоиҳа).
- **Инвариант:** ҳаракати захира ledger-like ва тағйирнопазир; ислоҳ = adjustment-и алоҳида (ниг. [invariants.md](../05-data/invariants.md)).

#### Project Manager (`project_manager`)
- **Масъулият:** сохтани/навкунии сохтори лоиҳа (Project→Building→Block→Entrance→Floor→Unit), ҳолати Unit (сохтмонӣ/тайёр), назорати пешрафт, дидани фурӯши лоиҳаи худ.
- **Scope:** project (танҳо `project_ids`-и таъиншуда).
- **Дастрасии калидӣ:** `project.*` (own projects), `project.manage_structure`, `unit.create/update` (P), `report.view` (P).
- **Ролҳои наздик:** Contractor (пасттар, иҷроӣ), Admin (болотар, company-wide).

#### Contractor / Foreman (`contractor`) — подрядчик / прораб
- **Масъулият:** иҷрои корҳо дар лоиҳаи таъиншуда; дидани сохтор/пешрафт, дархост/истеъмоли масолеҳ, сабти харочоти иҷозатдодашуда. Дастрасии **маҳдуд** — асосан read + амалҳои маҳдуди иҷроӣ.
- **Scope:** project.
- **Дастрасии калидӣ:** `project.view` (P), `unit.view` (P), `warehouse.stock_view`/`warehouse.goods_issue` (P, агар иҷозат), `expense.create` (P, бо тасдиқ).
- **Ролҳои наздик:** Project Manager (болотар). **Фарқ:** Contractor сохтори лоиҳа/нархро тағйир дода наметавонад ва ба CRM/молия дастрас нест.

#### Viewer / Analyst (`viewer`)
- **Масъулият:** танҳо хондан ва ҳисобот; барои роҳбарият, аудитор, таҳлилгар.
- **Scope:** company (read-only).
- **Дастрасии калидӣ:** танҳо `*.view` ва `report.view/export`. **Ҳеҷ** амали нависанда.
- **Ролҳои наздик:** ҳама (варианти read-only).

---

### 6.3 External roles (ролҳои берунӣ)

Ин актёрҳо **корманди ширкат нестанд**; онҳо ба portal-и алоҳида дастрасӣ доранд ва **ҳамеша** ба маълумоти худ маҳдуданд (`own`).

| Роль | Код | Scope | Масъулият | MVP/Future |
|---|---|---|---|---|
| Customer | `customer` | own | Харидоре бо portal access; дидани unit/contract/payment-и худ. | MVP (basic) |
| Supplier | `supplier` | own | Таъминкунанда бо portal; дидани PO/ҳисобнома. | Future (basic хеле маҳдуд) |
| Agent (external) | `agent` | own | Брокер/агенти беруна; фурӯши unit бо комиссия. | Future |
| Bank* | `bank` | own | Ҳамгироии ипотека/кредит. | Future |
| Insurance* | `insurance` | own | Ҳамгироии суғурта. | Future |

#### Customer (`customer`) — MVP
- **Таъриф:** = Client-е ки **харид/брон** кард ва portal access гирифт. **Lead ≠ Client ≠ Customer** (ниг. [GLOSSARY.md](../GLOSSARY.md)).
- **Масъулият:** дидани Unit-и худ, Contract, ҷадвали пардохт, таърихи Payment, боркунии Receipt, дархост/муроҷиат.
- **Scope:** own (маҳдуд ба Client-и мувофиқи Customer).
- **Дастрасии калидӣ:** `portal.*` (ниг. [permissions-matrix.md](./permissions-matrix.md) §Portal).
- **Auth:** phone + OTP (ниг. [DECISIONS.md](../DECISIONS.md)).
- **Ролҳои наздик:** Client (субъекти CRM, дохилӣ) — **фарқ:** Customer login дорад, Client шояд надошта бошад.

#### Supplier (`supplier`) — Future (basic)
- **Масъулият (тарҳрезӣ):** дидани PO-и ба ӯ додашуда, тасдиқи қабул, ҳисобнома. Дар MVP **portal нест** — таъминкунанда танҳо ҳамчун сабти дохилӣ (`procurement.supplier_*`) идора мешавад.
- **Scope:** own. **MVP/Future:** portal = future.

#### Agent external (`agent`) — Future
- **Масъулият (тарҳрезӣ):** брокери беруна ки Unit мефурӯшад ва комиссия мегирад; дидани каталоги дастрас ва booking-и худ.
- **Scope:** own. **Фарқ аз `sales_agent`:** `sales_agent` корманди дохилӣ; `agent` беруна бо шартнома/комиссия.
- **Open Question:** модели комиссия ва дастрасии каталог барои agent-и беруна — ҳанӯз муайян нашуда. Ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

#### Bank* (`bank`) ва Insurance* (`insurance`) — Future
- **Ҳолат:** **placeholder**. Дар MVP код/seed/permission **нест**. Ҳамчун актёри оянда барои ҳамгироии ипотека/суғурта нигоҳ дошта мешавад то модели RBAC васеъшаванда бошад.
- **Note:** ин мутобиқи «NOT IN MVP» аст (banks, mortgage, insurance). Ниг. [ASSUMPTIONS.md](../ASSUMPTIONS.md).

---

## 7. Ҷадвали ҷамъбастии MVP / Future

| Роль | Навъ | MVP | Future |
|---|---|---|---|
| super_admin, support, billing | Platform | ✅ | — |
| owner, admin, branch_manager | Company | ✅ | — |
| sales_manager, sales_agent | Company | ✅ | — |
| finance, project_manager, viewer | Company | ✅ | — |
| procurement, warehouse | Company | ✅ (core) | васеъшавӣ |
| contractor | Company | ✅ (маҳдуд) | васеъшавӣ |
| customer | External | ✅ (basic) | васеъшавӣ |
| supplier, agent | External | — | ✅ |
| bank, insurance | External | — | ✅ (placeholder) |

---

## 8. Security considerations

- **Tenant isolation** аз RBAC болотар: ҳар query бо `company_id` филтр мешавад (base manager + middleware). Cross-tenant = CRITICAL. Ниг. [threat-model.md](../08-security/threat-model.md).
- **Least privilege:** ролҳо аз рӯи вазифа тақсим; `viewer` ва `contractor` минималӣ.
- **Separation of duties:** созандаи Booking discount-и худро тасдиқ карда наметавонад; созандаи Payment сторнои худро тасдиқ намекунад (agar санҷиши two-person лозим — ниг. [business-rules.md](./business-rules.md)).
- **Privilege escalation:** `role.*` ва `member.assign_role` танҳо Owner/Admin; корбар роли болотар аз худро таъин карда наметавонад (Assumption; ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).
- **Impersonation:** танҳо Platform (super_admin/support), бо reason + TTL + audit; ҳамеша дар [audit_log](../05-data/entity-catalog.md) сабт.
- **2FA:** барои Owner/Admin/Finance тавсия (TOTP); барои Customer — OTP.

---

## 9. Audit

Ҳар тағйири рол/scope/membership бояд дар **append-only** `audit_log` сабт шавад: `actor, company, role, action (member.assign_role / role.update), entity, old, new, reason, request_id, ip, user_agent, ts, source`. Ниг. [entity-catalog.md](../05-data/entity-catalog.md) ва [event-architecture.md](../04-architecture/event-architecture.md).

---

## 10. Edge cases

1. **Корбар дар якчанд Company** — ҳар Company Membership-и алоҳида; контексти ҷорӣ аз JWT/selector. Cross-company reach манъ.
2. **Ҳазфи охирин Owner** — манъ (инвариант ≥1 owner). Аввал transfer ownership.
3. **Корбари ғайрифаъол (deactivated)** — token-ҳо бекор, дастрасӣ фавран қатъ; сабтҳои ӯ (Lead/Booking) нигоҳ дошта, барои reassign.
4. **Роли custom бо permission-и ноустувор** — валидатсия ҳангоми сохтан; permission-и номаълум рад.
5. **Scope-и project бе project таъиншуда** — Membership бе `project_ids` = дастрасии холӣ (fail-safe: рад).
6. **Customer ки Client-и он ҳазф/merge шуд** — portal access муваққатан баста то reassoc (ниг. [status-transitions.md](../05-data/status-transitions.md)).
7. **Downgrade-и рол** — дастрасии қаблӣ фавран бекор; кэши permission invalidate.

---

## 11. Open questions

- Оё як Membership метавонад scope-и гуногун барои роли гуногун дошта бошад? (Пешниҳод: не дар MVP.)
- Лимити тасдиқи discount оё per-role ё per-membership танзим шавад?
- Модели комиссия ва дастрасии каталог барои `agent`-и беруна.
- Оё `viewer` бояд ба маълумоти молиявӣ (`payment`, `finance`) дастрас бошад ё роли алоҳидаи `finance_viewer` лозим?
- TTL ва ҷараёни consent барои impersonation.

> Ҳамаро дар [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) сабт кунед; ҳал ҳамчун [ADR](../14-decisions/).

---

## 12. Acceptance criteria

- [ ] Ҳар роли §6 дар seed-и система (fixtures/migration) бо permission-ҳои дурусти [permissions-matrix.md](./permissions-matrix.md) мавҷуд.
- [ ] Ролҳои сохтории `owner`/`admin` тағйирнопазир ва ҳазфнашаванда.
- [ ] Инвариант «≥1 owner фаъол дар ҳар Company» дар код таъмин.
- [ ] Ҳар Membership дорои як scope (`company`/`branch`/`project`/`own`) ва ID-ҳои мувофиқ.
- [ ] Санҷиши permission tenant-isolation-ро пеш аз RBAC иҷро мекунад (cross-tenant = deny).
- [ ] Тағйири рол/scope дар `audit_log` сабт мешавад.
- [ ] Platform roles ба маълумоти бизнесии tenant танҳо тавассути impersonation-и сабтшаванда дастрасӣ доранд.
- [ ] Ролҳои `bank`/`insurance`/`supplier`/`agent` дар MVP **фаъол нестанд** (feature-flag/future).

---

## 13. Ҳуҷҷатҳои алоқаманд

- Матритсаи permission (SOURCE OF TRUTH): [permissions-matrix.md](./permissions-matrix.md)
- Қоидаҳои бизнес: [business-rules.md](./business-rules.md)
- Истилоҳот: [GLOSSARY.md](../GLOSSARY.md)
- Ентитетҳо: [entity-catalog.md](../05-data/entity-catalog.md) · Инвариантҳо: [invariants.md](../05-data/invariants.md) · Гузаришҳои ҳолат: [status-transitions.md](../05-data/status-transitions.md)
- Amниҳо: [threat-model.md](../08-security/threat-model.md)
- Endpoint-ҳо: [endpoint-catalog.md](../06-api/endpoint-catalog.md) · Хатоҳо: [errors.md](../06-api/errors.md)
- Қарорҳо: [DECISIONS.md](../DECISIONS.md) · [ADR](../14-decisions/) · Фарзияҳо: [ASSUMPTIONS.md](../ASSUMPTIONS.md) · Саволҳои кушода: [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
