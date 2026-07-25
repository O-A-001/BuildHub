# BuildHub — Authorization (Авторизатсия)

> **API-документ.** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс ҷое ки фоиданок аст.
> Ин ҳуҷҷат **чӣ метавонад корбар кунад** — RBAC, scope (company/branch/project/own), tenant isolation, permission check, IDOR prevention, ва `403 vs 404`-ро муайян мекунад.
> **Кӣ корбар аст** (login/token) → [authentication.md](./authentication.md).
> **SOURCE OF TRUTH барои permission code ва матритса** → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · Ролҳо → [../02-product/user-roles.md](../02-product/user-roles.md).
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Таҳдидҳо → [../08-security/threat-model.md](../08-security/threat-model.md) · Хатогиҳо → [./errors.md](./errors.md).

---

## 1. Purpose (Мақсад)

Муайян кардани **қабати ягонаи авторизатсия** дар backend (Django + DRF): чӣ гуна ҳар request тафтиш мешавад то:

1. Ба **Company**-и дуруст маҳдуд бошад (tenant isolation).
2. Дорои **permission code**-и лозимӣ бошад (RBAC).
3. Танҳо ба object-ҳои дар **scope** (company/branch/project/own) дастрас бошад (object-level).
4. Ба object-и Company-и дигар дастрас нашавад (**IDOR prevention**).

Мақсад — developer ба як стек permission class-ҳо такя кунад, на ба тафтиши пароканда; амният «by default» бошад, на «by remembering».

---

## 2. Scope (Ҳудуд)

**Дар доира:** tenant middleware, DRF permission classes, object-level scope, queryset filtering (`company_id`), permission code check, `403 vs 404`, IDOR.

**Берун аз доира (link):**
- Identity/token → [authentication.md](./authentication.md).
- Permission code ва Role×Permission → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
- Каталоги ролҳо/scope → [../02-product/user-roles.md](../02-product/user-roles.md).
- Business rule-и махсуси домен → [../02-product/business-rules.md](../02-product/business-rules.md).
- Threat model → [../08-security/threat-model.md](../08-security/threat-model.md).

---

## 3. Actors (Актёрон)

| Actor | Контекст | Авторизатсия |
|---|---|---|
| **Staff** (Owner…Viewer) | Company | RBAC + scope дар Membership |
| **Platform** (super_admin/support) | берун аз tenant | permission-и махсуси platform (§13) |
| **Customer** | portal, танҳо object-ҳои худ | scope=own + `portal.*` permission |
| **Anonymous** | public catalog | танҳо read-и оммавӣ (§13) |

Ролҳо → [../02-product/user-roles.md](../02-product/user-roles.md).

---

## 4. Definitions (Таърифҳо)

| Истилоҳ | Маъно | Манбаъ |
|---|---|---|
| **Permission** | сатри `domain.action` (масалан `booking.create`). | [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) |
| **Role** | маҷмӯи permission-ҳо. | [../02-product/user-roles.md](../02-product/user-roles.md) |
| **Scope** | ҳудуди object: `company` \| `branch` \| `project` \| `own`. | §6 |
| **Membership** | пайванди User×Company бо role(ҳо) + scope. | [../05-data/entity-catalog.md](../05-data/entity-catalog.md) |
| **Tenant** | = Company; isolation бо `company_id`. | [../GLOSSARY.md](../GLOSSARY.md) |
| **RequestContext** | объекти per-request: `user`, `company_id`, `membership`, `permissions`, `scope`. | §5 |
| **TenantScopedManager** | Django manager, ки ҳама queryset-ро бо `company_id` филтр мекунад. | [../DECISIONS.md](../DECISIONS.md) |
| **IDOR** | Insecure Direct Object Reference — дастрасӣ ба object-и бегона бо id. | §11 |

---

## 5. Модели ягона: чор қабат

Ҳар request аз **чор darvoza (gate)** мегузарад — ҳар кадом мустақил, «defense in depth»:

```
Request
  │
  ▼ [1] Authentication           → user, token валид?           (authentication.md)
  ▼ [2] Tenant middleware        → company_id-и контекст сабт    (§5.1)
  ▼ [3] Permission class (RBAC)  → permission code ҳаст?         (§7)
  ▼ [4] Object-level + Queryset  → object дар scope & tenant?    (§8, §9)
  ▼
Handler
```

> **Rationale:** ҳатто агар як қабат хато кунад (масалан permission фаромӯш шуд), қабати queryset-filter боз cross-tenant-ро пешгирӣ мекунад. Амният аз як «if» вобаста нест.
> **Trade-off:** такрори баъзе санҷишҳо → каме overhead; вале барои multi-tenant SaaS ин зарурӣ.

### 5.1 Tenant middleware

```python
# псевдокод — барои фаҳмиш, на production
class TenantMiddleware:
    def __call__(self, request):
        user = request.user
        if user.is_authenticated and user.type == "staff":
            company_id = request.auth["company_id"]          # аз access token (authentication.md §6)
            membership = get_membership(user, company_id)     # cached
            if not membership or not membership.is_active:
                raise PermissionDenied("no_active_membership")
            set_current_context(                              # thread-local / contextvar
                company_id=company_id,
                membership=membership,
                permissions=membership.permission_set,        # аз role(ҳо)
                scope=membership.scope,
            )
        return self.get_response(request)
```

- `set_current_context` → `contextvar` ки `TenantScopedManager` онро мехонад.
- Барои **customer** → `company_id` аз объекти Customer (Customer ба як Company тааллуқ дорад).
- Барои **platform** → контекст бе `company_id`; дастрасии cross-tenant танҳо тавассути permission-и махсус ва бо audit (§13).
- **Бе контекст** ягон tenant-scoped queryset иҷро намешавад (fail-closed).

> **Risk:** context leak байни request-ҳо (thread reuse) → mitigation: `contextvar` (не global), reset дар `finally`; тест дар §19.

---

## 6. Scope model (company / branch / project / own)

Scope дар сатҳи **Membership** таъин мешавад ва ҳудуди object-ро маҳдуд мекунад.

| Scope | Маъно | Мисоли филтр |
|---|---|---|
| **company** | ҳама object-и Company | `company_id = ctx.company_id` |
| **branch** | танҳо branch(ҳо)-и таъиншуда | `... AND branch_id IN ctx.branch_ids` |
| **project** | танҳо project(ҳо)-и таъиншуда | `... AND project_id IN ctx.project_ids` |
| **own** | танҳо сабтҳои худи корбар | `... AND (created_by = user OR assigned_to = user)` |

- **Scope-и амалӣ = min(scope-и permission-катак, scope-и Membership, tenant)** — ниг. [../02-product/permissions-matrix.md §3](../02-product/permissions-matrix.md).
- Scope ба object-ҳое ки `branch_id`/`project_id` надоранд (масалан Company settings) → танҳо company/own маъно дорад.
- `own` ба майдонҳои модел вобаста: `created_by`, `assigned_to`, ё барои Customer — `customer_id`.

> **Rationale:** як permission (`booking.view`) метавонад дар scope-и гуногун дода шавад — ба ҷои даҳҳо permission-и алоҳида.
> **Alternative (рад):** scope дар худи permission code (`booking.view.own`) — таркиши комбинаторӣ, рад шуд.

---

## 7. DRF permission classes — RBAC (permission code check)

### 7.1 `HasPermission` (view-level)

```python
class HasPermission(BasePermission):
    required = None            # масалан "booking.create"
    def has_permission(self, request, view):
        required = view.required_permission           # ё per-action mapping
        ctx = get_current_context()
        if ctx is None:                               # tenant middleware нагузашт
            return False
        return required in ctx.permissions            # permission_set аз role(ҳо)
```

- `view.required_permission` ё `permission_map = {"create": "booking.create", "list": "booking.view", ...}`.
- `ctx.permissions` = иттиҳоди permission-ҳои ҳамаи role-ҳои Membership (аз [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md), seed).
- **Additive:** набудани permission = рад (`403`). Explicit deny нест дар MVP.

> **Муҳим:** permission-ро **сервер** аз manba (cached permission_set) месанҷад, **на** аз `roles`-и дохили JWT (он метавонад stale бошад). Ниг. [authentication.md §6](./authentication.md).

### 7.2 Пайвастани permission ба source-of-truth

Permission code-ҳо **дар як ҷо** таъриф → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md). Аз он enum/constants генератсия мешавад (не hardcode-и пароканда). Тағйири матритса → регенератсияи constants + seed.

---

## 8. Object-level scope (`has_object_permission`)

Барои `retrieve`/`update`/`delete`-и як object:

```python
class InScope(BasePermission):
    def has_object_permission(self, request, view, obj):
        ctx = get_current_context()
        # 1) tenant — ҳатмӣ, аввалин
        if obj.company_id != ctx.company_id:
            return False                              # → 404 (§10)
        # 2) scope
        if ctx.scope == "company":
            return True
        if ctx.scope == "branch":
            return obj.branch_id in ctx.branch_ids
        if ctx.scope == "project":
            return obj.project_id in ctx.project_ids
        if ctx.scope == "own":
            return obj.created_by_id == ctx.user_id or obj.assigned_to_id == ctx.user_id
        return False
```

> **Огоҳӣ:** `has_object_permission` танҳо барои object-ҳое ки аз queryset гирифта шудаанд ба кор меравад. Барои DRF `get_object()` онро худкор даъват мекунад **танҳо агар** object аз queryset омада бошад. Бинобар ин **queryset-filter (§9) қабати аслӣ аст** — object-level танҳо қабати иловагӣ.

---

## 9. Queryset filtering — IDOR-и аслӣ пешгирӣ мешавад

Қабати **аз ҳама муҳим**: object ҳатто пеш аз санҷиш аз DB **бо `company_id` филтр** гирифта мешавад. Агар id ба Company-и дигар тааллуқ дошта бошад, queryset онро **умуман бармегардонад** → `404`.

```python
class TenantScopedManager(models.Manager):
    def get_queryset(self):
        ctx = get_current_context()
        qs = super().get_queryset()
        if ctx is None:
            return qs.none()                          # fail-closed: бе контекст → холӣ
        qs = qs.filter(company_id=ctx.company_id)     # tenant isolation
        return qs

# View
class BookingViewSet(ScopedModelViewSet):
    required_permission = "booking.view"
    def get_queryset(self):
        qs = Booking.objects.all()                    # аллакай company-scoped
        return apply_scope(qs, get_current_context()) # branch/project/own
```

- `apply_scope` scope-и Membership-ро ба queryset илова мекунад (§6).
- `Booking.objects.get(pk=id)` барои id-и Company-и бегона → `DoesNotExist` → DRF `404`. Ҳамлагар **фарқ намекунад** ки object вуҷуд дорад (§10).
- **Ҳамаи модели tenant** `TenantScopedManager`-ро ҳамчун default manager истифода мекунанд.

> **Rationale:** IDOR-и классикӣ (`/bookings/{id}` бо id-и бегона) дар сатҳи queryset пеш аз ҳар логика пешгирӣ мешавад — на танҳо дар `if`.
> **Trade-off:** developer бояд ҳамеша аз `Model.objects` (scoped) истифода барад, на `Model.objects.all_tenants()` (bypass, танҳо platform/task бо audit).
> **Risk:** фаромӯш кардани scoped manager дар модели нав → mitigation: base class `TenantModel` + lint/test ки ҳар модели дорои `company_id` scoped manager дорад (§19).

---

## 10. `403` vs `404` — сиёсати ягона

| Ҳолат | Status | Чаро |
|---|---|---|
| Token нест/нодуруст | **401** | authentication (ниг. [authentication.md](./authentication.md)) |
| Authenticated, вале permission code нест | **403** `permission_denied` | корбар ҳаст, вале ҳуқуқ нест |
| Object ба **Company-и дигар** тааллуқ дорад | **404** `not_found` | **enumeration/IDOR mitigation** — вуҷудияти object ошкор нашавад |
| Object дар Company ҳаст, вале берун аз scope (branch/project/own) | **404** `not_found` | ҳамон сабаб — мавҷудият пинҳон |
| Object вуҷуд надорад | **404** `not_found` | — |
| Permission ҳаст, object дар scope, вале business-rule манъ (масалан status) | **409/422** | business logic, на authz (ниг. [../02-product/business-rules.md](../02-product/business-rules.md)) |

> **Қоидаи асосӣ:** *«надоштани дастрасӣ ба амал»* = **403**; *«набояд донӣ ки object вуҷуд дорад»* = **404**. Cross-tenant ва out-of-scope ҳамеша **404**, то ҳамлагар бо озмоиши id-ҳо мавҷудияти захираро наомӯзад.
>
> Истиснои камназар: агар UX-и дохилӣ фарқи «нест» ва «дастрасӣ нест»-ро талаб кунад (масалан admin), метавон дар доираи ҳамон Company `403` дод — вале **ҳеҷ гоҳ cross-tenant**. Open Question §21.

Ҳамаи response → unified error envelope [./errors.md](./errors.md).

---

## 11. IDOR prevention (ҷамъбаст)

Се қабат якҷоя IDOR-ро мебанданд:

1. **Queryset filter** (`company_id`) — object-и бегона умуман намеояд → `404`. (аслӣ)
2. **`has_object_permission`** — санҷиши такрории `company_id` + scope. (иловагӣ)
3. **Ҳеҷ гоҳ client-supplied `company_id`** — `company_id` **ҳамеша** аз контекст (token/middleware), **ҳеҷ гоҳ** аз body/query. Агар client `company_id` фиристад → нодида ё `400`.

Мисоли муштарак: `POST /bookings {unit_id, company_id: <бегона>}` → `company_id`-и body нодида; booking бо `ctx.company_id` сохта; `unit_id` тавассути scoped queryset тафтиш (агар unit-и Company-и дигар → `404`/validation error).

> **Cross-tenant query = CRITICAL** ([../DECISIONS.md](../DECISIONS.md), [../08-security/threat-model.md](../08-security/threat-model.md)). Ҳар масири ба даст овардани object бидуни `company_id`-filter = осебпазирӣ.

---

## 12. FK ва nested resource — санҷиши tenant-и алоқаҳо

Ҳангоми сохтан/навсозӣ бо FK ба object-и дигар (масалан `Booking.unit_id`, `Contract.client_id`):

- Ҳар FK-и вуруд **тавассути scoped queryset** тафтиш мешавад: `Unit.objects.get(pk=unit_id)` (аллакай company-filtered). Агар нест → validation `404`/`422`.
- Ба ин восита корбар наметавонад object-и худро ба unit/client-и Company-и дигар пайваст кунад.
- Nested route `/projects/{pid}/buildings/{bid}` → ҳам `pid` ҳам `bid` дар scope; `building.project_id == pid` низ тафтиш.

---

## 13. Permissions (махсуси авторизатсия)

| Актёр | Дастрасӣ |
|---|---|
| **Platform** (super_admin) | permission-и алоҳида (`platform.*`); cross-tenant танҳо тавассути manager-и `all_tenants()` бо **audit ҳатмӣ** ва reason. |
| **Support** | read-only cross-tenant маҳдуд (масалан `platform.support.view`) + audit. |
| **Customer** | танҳо `portal.*`; scope=own; object-ҳои марбут ба `customer_id`-и худ. |
| **Anonymous** | танҳо endpoint-ҳои public catalog (`unit.public_view`), read-only, бе tenant context вале Company аз slug/domain. |

- Platform cross-tenant → ҳар дастрасӣ дар `audit_log` бо `actor=platform`, `reason`, `company` (ниг. [../08-security/threat-model.md](../08-security/threat-model.md)).
- Матритсаи пурраи Role×Permission (Owner…Viewer, Platform, Customer) → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) §§4–18.

---

## 14. Events / Audit (Ҳодисаҳо)

| Event | Ваъз |
|---|---|
| `authz.denied` | permission нест (`403`) — barои brute/probe detect |
| `authz.cross_tenant_blocked` | кӯшиши object-и Company-и дигар (**CRITICAL**) → alert |
| `authz.platform_access` | platform cross-tenant дастрасӣ (audit + reason) |
| `authz.scope_denied` | берун аз branch/project/own |

Ҳама → append-only `audit_log` (actor, company, role, action, entity, request_id, ip). Модели audit → [../DECISIONS.md](../DECISIONS.md).

---

## 15. Validation (Санҷиш)

- `required_permission` дар ҳар view **ҳатмӣ** таъин (lint fail агар набошад — fail-closed).
- `company_id` дар body/query → рад/нодида (§11).
- FK-и вуруд тавассути scoped queryset (§12).
- Модели дорои `company_id` → бояд `TenantScopedManager` дошта бошад (test §19).

---

## 16. Edge cases

| Ҳолат | Рафтор |
|---|---|
| Request бе tenant context (middleware нагузашт) | queryset `.none()`, `403`/`401` — fail-closed |
| Multi-company user контекстро иваз накард | access-и бе `company_id` → tenant-scoped endpoint `403 no_company_context` (ниг. [authentication.md §7.5](./authentication.md)) |
| Object дар Company ҳаст, scope=own, корбари дигар | `404` |
| Custom role бе ягон permission | ҳама `403` |
| Membership ғайрифаъол (suspended) | `403 no_active_membership` |
| Platform bulk cross-tenant | танҳо бо `all_tenants()` + audit; ҳеҷ гоҳ дар view-и оддӣ |
| Public catalog аз domain-и Company | Company аз slug; танҳо `*.public_view` |
| FK ба object-и Company-и дигар | validation `404`/`422` |

---

## 17. Security (Амният)

- **Fail-closed** ҳама ҷо: набудани контекст/permission → рад, на иҷозат.
- **Deny by default:** permission additive; набуд = рад.
- **`company_id` ҳеҷ гоҳ аз client** — сарчашма танҳо token/middleware.
- **404 барои cross-tenant** — enumeration mitigation.
- **Defense in depth:** queryset filter + object perm + view perm.
- **Platform bypass** танҳо бо audit + reason.
- Cross-tenant = **CRITICAL threat** → [../08-security/threat-model.md](../08-security/threat-model.md).

---

## 18. Performance

- `permission_set` ва scope (`branch_ids`/`project_ids`)-и Membership → **cache** дар Redis (per membership), invalidation ҳангоми тағйири role/scope.
- Permission check = set-membership (`O(1)`), на DB-query ҳар request.
- Queryset filter = index-и `company_id` (composite index бо майдонҳои маъмул, ниг. [../05-data/](../05-data/)).
- Contextvar lookup арзон; аз DB-query дар middleware як бор (cached membership).

---

## 19. Testing

- **Unit:** `HasPermission` (ҳаст/нест), `InScope` (ҳар scope), `apply_scope`.
- **Tenant isolation (CRITICAL):** корбари Company A бо id-и object-и Company B → `404`; ҳам GET, ҳам PATCH, ҳам DELETE, ҳам FK-reference.
- **Scope:** own корбар object-и корбари дигарро → `404`; branch/project берун аз таъин → `404`.
- **IDOR:** client-supplied `company_id` дар body нодида мешавад.
- **Fail-closed:** бе middleware context → queryset холӣ.
- **Meta-test:** ҳар модели дорои `company_id` майдон → `TenantScopedManager` дорад; ҳар view → `required_permission` дорад.
- **403 vs 404:** матритсаи ҳолатҳои §10 санҷида шавад.

Стратегия → [../11-quality/](../11-quality/).

---

## 20. Risks

| Хавф | Таъсир | Mitigation |
|---|---|---|
| Модели нав бе scoped manager | cross-tenant leak (CRITICAL) | base `TenantModel` + meta-test |
| View бе `required_permission` | дастрасии беиҷоза | lint/test fail-closed |
| Client `company_id` эътимод | tenant escape | ҳамеша аз контекст |
| Stale permission cache | escalation/denial | invalidation ҳангоми тағйир, TTL кӯтоҳ |
| Context leak (thread reuse) | wrong tenant | contextvar + reset дар finally |
| `403` ба ҷои `404` cross-tenant | enumeration | сиёсати §10 |

---

## 21. Open Questions

Ба [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md):

- **OQ-AUTHZ-1:** Дар дохили як Company, «object нест» vs «дастрасӣ нест» — `403` иҷозат дода шавад ё ҳамеша `404`?
- **OQ-AUTHZ-2:** Custom role-ҳо дар MVP — то чӣ дараҷа (танҳо predefined ё full custom)?
- **OQ-AUTHZ-3:** Field-level permission (масалан пинҳон кардани нарх аз баъзе роль) — MVP ё future?
- **OQ-AUTHZ-4:** Explicit deny (deny-override) — лозим мешавад?
- **OQ-AUTHZ-5:** Scope-и `branch`+`project` якҷоя (composite) чӣ гуна ҳал шавад?

---

## 22. Acceptance

- [ ] Tenant middleware `company_id`-ро аз token сабт мекунад; бе он fail-closed.
- [ ] `TenantScopedManager` ҳар queryset-и tenant-ро бо `company_id` филтр мекунад.
- [ ] `HasPermission` permission code-ро аз source-of-truth месанҷад (не JWT roles).
- [ ] `has_object_permission` scope (company/branch/project/own)-ро татбиқ мекунад.
- [ ] Cross-tenant object → `404` (ҳамаи метод + FK).
- [ ] Out-of-scope object → `404`.
- [ ] Client-supplied `company_id` эътимод намешавад.
- [ ] Permission нест → `403`; сиёсати `403 vs 404` мутобиқи §10.
- [ ] Platform cross-tenant танҳо бо `all_tenants()` + audit.
- [ ] Meta-test: ҳар модели `company_id`-дор scoped manager дорад; ҳар view `required_permission` дорад.
- [ ] Ҳама denial дар `audit_log`; cross-tenant блок alert медиҳад.

---

> Марбут: [authentication.md](./authentication.md) · [./errors.md](./errors.md) · [./endpoint-catalog.md](./endpoint-catalog.md) · [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) · [../02-product/user-roles.md](../02-product/user-roles.md) · [../02-product/business-rules.md](../02-product/business-rules.md) · [../08-security/threat-model.md](../08-security/threat-model.md) · [../DECISIONS.md](../DECISIONS.md)
