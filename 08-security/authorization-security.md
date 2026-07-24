# BuildHub — Authorization Security (Амнияти авторизатсия)

> **Security-документ.** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс ҷое ки фоиданок.
> Ин ҳуҷҷат **амнияти қабати авторизатсия**-ро муайян мекунад — пешгирии Broken Access Control (OWASP A01), object-level checks, IDOR, permission enforcement, privilege escalation, сиёсати 403/404. Механизми функсионалии RBAC/scope → [../06-api/authentication.md](../06-api/authentication.md#13-permissions-дастрасӣ) ва [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
>
> Истилоҳот → [../GLOSSARY.md](../GLOSSARY.md) · Қарорҳо → [../DECISIONS.md](../DECISIONS.md) · Assumptions → [../ASSUMPTIONS.md](../ASSUMPTIONS.md) · Open Questions → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) · Таҳдидҳо → [./threat-model.md](./threat-model.md) *(планшуда)* · AuthN security → [./authentication-security.md](./authentication-security.md) · Tenant → [./tenant-isolation-security.md](./tenant-isolation-security.md) · Audit → [./audit-policy.md](./audit-policy.md).

---

## 1. Purpose (Мақсад)

Муайян кардани controls-и авторизатсия то ки ба ин ҳамлаҳо (OWASP A01: Broken Access Control) муқобилат карда шавад:

- **IDOR (Insecure Direct Object Reference)** — дастрасӣ ба объекти каси дигар бо иваз кардани `id` дар URL/body;
- **cross-tenant access** — дастрасӣ ба объекти Company-и дигар (ниг. [./tenant-isolation-security.md](./tenant-isolation-security.md));
- **missing function-level authorization** — даъвати endpoint-е, ки permission надорад;
- **privilege escalation** — vertical (гирифтани роли болотар) ва horizontal (амали корбари дигар);
- **mass assignment** — гузоштани field-и ҳимоятшуда (масалан `role`, `company_id`, `status`) аз body;
- **forced browsing** — дастрасӣ ба endpoint/UI-и пинҳон бидуни санҷиш;
- **metadata leakage** — фарқи 403 vs 404, ки мавҷудияти объектро фош мекунад.

**Принсипи асосӣ:** авторизатсия **ҳамеша дар server-side, дар қабати ягонаи мутамарказ** иҷро мешавад — ҳеҷ гоҳ дар client, ҳеҷ гоҳ implicit.

---

## 2. Scope (Ҳудуд)

**Дар доира:**
- Broken access control prevention (deny-by-default, centralized enforcement).
- Object-level authorization (per-object ownership/scope check).
- IDOR prevention (`company_id` ҳатмӣ + scope check).
- Permission enforcement layer (кучко ва тартиби санҷиш).
- Privilege escalation prevention (role/scope assignment guards, mass-assignment).
- Сиёсати **403 vs 404** (кай кадомро бармегардонем).

**Берун аз доира (link):**
- Матритсаи permission/роль → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md), [../02-product/user-roles.md](../02-product/user-roles.md).
- Tenant isolation mechanics (`TenantScopedManager`) → [./tenant-isolation-security.md](./tenant-isolation-security.md), [../04-architecture/data-isolation.md](../04-architecture/data-isolation.md).
- AuthN (кӣ мебошӣ) → [./authentication-security.md](./authentication-security.md).
- Error envelope → [../06-api/errors.md](../06-api/errors.md).
- File-access authorization (signed URL) → [./file-security.md](./file-security.md).

---

## 3. Actors (Актёрон)

| Actor | Роль намуна | Scope |
| --- | --- | --- |
| Staff (Company) | `sales_manager`, `sales_agent`, `finance`, `company_admin` | company / branch / project / own |
| Customer (portal) | `customer` | танҳо **own** (қарордод/пардохти худ) |
| super_admin / support | platform | cross-company (танҳо тавассути роҳи алоҳида + audit) |
| Machine/service | service-account | scoped permission |
| Attacker | — | кӯшиши escalation/IDOR |

Модел: **RBAC + scope**; permission = `"domain.action"` (масалан `booking.create`, `unit.read`). Scope-ҳо: `company`, `branch`, `project`, `own`. Манбаъ → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

---

## 4. Definitions (Таърифҳо)

- **RBAC** — Role-Based Access Control: корбар → роль(ҳо) → permission(ҳо).
- **Scope** — маҳдудияти маъноӣ: то кадом набор объектҳо permission татбиқ мешавад (`company`/`branch`/`project`/`own`).
- **Object-level authorization** — санҷиши он ки ин корбар ба **ин объекти мушаххас** ҳақ дорад (на танҳо ба намуди амал).
- **Function-level authorization** — санҷиши он ки корбар ба **ин амал/endpoint** ҳақ дорад.
- **IDOR** — гирифтани объекти бегона тавассути direct reference (id) бе санҷиши моликият.
- **Vertical escalation** — гирифтани permission-и роли болотар.
- **Horizontal escalation** — амал ба resource-и корбар/tenant-и ҳамсатҳ, вале бегона.
- **Deny-by-default** — набудани permission → рад; ҳеҷ implicit-allow.

---

## 5. Business rules (Қоидаҳои амниятӣ — ҳатмӣ)

> Ҳама **MUST**. Вайроншавӣ = security finding (аксар CRITICAL/HIGH).

1. **BR-AUTHZ-1 (deny-by-default).** Ҳар endpoint permission-и муайян талаб мекунад; набудани mapping = **deny** (на allow).
2. **BR-AUTHZ-2 (server-side only).** Санҷиш ҳамеша server-side; UI-hiding танҳо UX аст, на security control.
3. **BR-AUTHZ-3 (object + function).** Ҳар дастрасӣ ба объект ҳам **function-level** (permission) ва ҳам **object-level** (scope/ownership) санҷида мешавад.
4. **BR-AUTHZ-4 (tenant first, ҳатмӣ).** `company_id`-и объект бояд ба tenant-context-и request баробар бошад — **пеш аз** ҳама санҷиши дигар (ниг. [./tenant-isolation-security.md](./tenant-isolation-security.md)). Cross-tenant = CRITICAL.
5. **BR-AUTHZ-5 (no mass-assignment).** Field-ҳои ҳассос (`company_id`, `role`, `status`, `owner_id`, `price` дар ҷои мамнӯъ, `row_version`) аз request-body **қабул намешаванд** ба-таври оммавӣ; serializer allow-list дорад.
6. **BR-AUTHZ-6 (no self-escalation).** Корбар наметавонад ба худ роли/permission-и болотар ё scope-и васеътар диҳад; role-assignment танҳо аз рӯи `role.assign`-и маҳдуд ва наметавонад аз роли assigner болотар.
7. **BR-AUTHZ-7 (fail-closed).** Хатои санҷиш (exception, маълумоти нопурра) → **deny**, на allow.
8. **BR-AUTHZ-8 (audit sensitive).** Ҳама amali авторизатсияи ҳассос (role change, permission grant, cross-tenant super-admin access, denial-и муҳим) → [audit_log](./audit-policy.md).

---

## 6. Permission enforcement layer (қабати ягонаи санҷиш)

Санҷиш дар **чор қабати мутобиқ** ба defense-in-depth иҷро мешавад. Ягонтоаш ба танҳоӣ кофӣ нест.

```text
Request
  │
  ▼
[L0] AuthN middleware      → кӣ? (user, company_id, roles, scope аз JWT)   ← authentication-security.md
  │
  ▼
[L1] Tenant middleware     → current_company context set; ҳама query scoped ← tenant-isolation-security.md
  │
  ▼
[L2] Function-level (view) → @require_permission("booking.create")  (deny-by-default)
  │
  ▼
[L3] Object-level (service)→ санҷиши scope/ownership барои ИН объект
  │                           (company_id match + branch/project/own)
  ▼
[L4] Data-layer manager    → TenantScopedManager company_id auto-filter (backstop)
  │
  ▼
Response (200 / 403 / 404 аз рӯи §9)
```

### 6.1 Тартиби санҷиш (order matters)

1. **AuthN** — токен валид? (вагарна `401`).
2. **Tenant** — `company_id`-и context муайян? (вагарна `401`/`400`).
3. **Function-level** — оё роли корбар permission-и ин амалро дорад? (вагарна `403`).
4. **Object-level** — оё ин объекти мушаххас дар доираи scope-и корбар аст? Ин ҳам `company_id` (tenant, BR-AUTHZ-4) ва ҳам `branch/project/own`-ро санҷад (вагарна `404` аз рӯи §9).
5. **Data-layer backstop** — ҳатто агар L2/L3 хато кунад, `TenantScopedManager` cross-tenant-ро filter мекунад.

### 6.2 Татбиқ (декларативӣ, на ad-hoc)

- Permission ба-таври **декларативӣ** дар view/endpoint эълон мешавад (декоратор/DRF permission class), **на** `if role == ...` пароканда дар код. Rationale: пароканда → фаромӯшӣ → missing-check. Централизатсия → audit-осон, тест-осон.
- Object-level check дар **service layer** (на view, на template) то cross-domain call ҳам ҳимоя шавад (ниг. [../04-architecture/modular-monolith.md](../04-architecture/modular-monolith.md)).
- **Guard утилитаи ягона:** `authorize(user, action, obj)` → boolean/raise; ҳамаи ҷойҳо ҳаминро истифода мебаранд.

> **Rationale (централизатсия):** як permission enforcement point имконоти test/audit/reason медиҳад. **Trade-off:** бояд ҳар view декоратор дошта бошад — фаромӯшӣ хатарнок. **Mitigation:** default-deny дар router (view бе permission-mapping → 403 + CI-lint), ниг. §12. **Alternative:** per-view manual check — рад шуд (эҳтимоли missing-check баланд).

---

## 7. Object-level authorization ва IDOR prevention

IDOR маъмултарин Broken Access Control аст. Пешгирӣ:

### 7.1 Қоидаҳо

- **Ҳеҷ гоҳ query бо танҳо `pk`.** Ба ҷои `Model.objects.get(pk=id)` → ҳамеша `Model.objects.get(pk=id, company_id=current_company)` (ё тавассути `TenantScopedManager` ки худкор `company_id`-ро мегузорад).
- **Scope filter замима.** Пас аз tenant, филтри `branch/project/own` аз рӯи scope-и корбар (масалан `sales_agent` танҳо `owner_id=self` мебинад).
- **Object → tenant tie.** Пеш аз ҳар mutation, `obj.company_id == current_company` тасдиқ (backstop ба L1).
- **Nested references.** Ҳангоми истинод ба объекти волидайн (масалан `unit` дар `booking.create`) — санҷед, ки волид низ ба ҳамон tenant/scope тааллуқ дорад (зидди cross-object IDOR).
- **Опаковый ID (Assumption).** Барои resource-ҳои ҳассос — истифодаи UUID ба ҷои sequential integer, то enumeration/guessing душвор шавад. Ин **защита-и дуюм** аст, на ивазкунандаи authorization. → Open Question: UUID vs bigint дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

### 7.2 Мисоли IDOR ва рафъи он

```text
GET /api/v1/bookings/8842        ← attacker id-и бегона мегузорад
  Wrong: Booking.objects.get(pk=8842)                → leakage
  Right: Booking.objects.get(pk=8842,
             company_id=ctx.company_id)              → 404 (§9) агар бегона
         + scope check (agent → owner_id==self)      → 404 агар аз scope берун
```

### 7.3 Scope matrix (намуна)

| Роль | booking.read scope | Маъно |
| --- | --- | --- |
| company_admin | `company` | ҳамаи booking-и ширкат |
| branch_manager | `branch` | танҳо branch-и худ |
| sales_manager | `project` | project-ҳои таъиншуда |
| sales_agent | `own` | танҳо booking-и `owner_id=self` |
| customer | `own` | танҳо booking-и худ (portal) |

Манбаи пурра → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).

---

## 8. Privilege escalation prevention

### 8.1 Vertical (роли болотар)

- **Role-assignment guard:** корбар наметавонад роле диҳад, ки permission-и он аз permission-и худи assigner фаротар аст ("no privilege above self"). Rationale: вагарна `company_admin` метавонад роли platform-level созад.
- **Permission set immutable per role** — permission-ҳои роль дар config/DB, на аз API-body тағйирёбанда аз ҷониби корбари оддӣ.
- **super_admin ҷудо.** Platform-роль дар доираи Company assign намешавад; тавассути роҳи алоҳидаи platform (+ audit + 2FA-mandatory).
- **Bootstrap:** аввалин `company_admin` ҳангоми onboarding-и Company сохта мешавад (ниг. [../03-domains/companies.md](../03-domains/companies.md) агар мавҷуд бошад), на self-service escalation.

### 8.2 Horizontal (resource-и ҳамсатҳ)

- Object-level scope check (§7) horizontal-ро мебандад: агент А наметавонад booking-и агент Б-ро тағйир диҳад ҳатто дар ҳамон Company.
- Customer танҳо `own` — наметавонад қарордоди customer-и дигарро бинад.

### 8.3 Mass-assignment guard (BR-AUTHZ-5)

- Serializer/DTO **allow-list** дорад; field-ҳои ҳассос `read_only` ё берун аз input:
  - `company_id` — ҳамеша аз context, **ҳеҷ гоҳ** аз body.
  - `role`, `permissions`, `scope` — танҳо тавассути endpoint-и махсуси `role.assign`.
  - `status`, `state` — танҳо тавассути transition-и муайян (ниг. [../05-data/invariants.md](../05-data/invariants.md) ва status-transitions).
  - `owner_id`, `created_by`, `row_version`, `price`/money дар контексти мамнӯъ.
- **Rationale:** blind `serializer.save(**request.data)` = mass-assignment vuln. **Mitigation:** explicit fields; тести fuzz-и field-и иловагӣ (§12).

---

## 9. 403 vs 404 policy (сиёсати ҷавоб)

Фарқи 403 (Forbidden) ва 404 (Not Found) метавонад **мавҷудияти объектро фош кунад** (metadata leakage). Сиёсати BuildHub:

| Ҳолат | Ҷавоб | Сабаб |
| --- | --- | --- |
| Токен нест/нодуруст | **401** | authentication |
| Objecti **дигар tenant** (cross-company) | **404** | **ҳеҷ гоҳ** тасдиқ накунем, ки объект вуҷуд дорад дар tenant-и дигар (зидди tenant-enumeration ва IDOR-probing) |
| Object дар tenant ҳаст, вале **аз scope-и корбар берун** (масалан booking-и агенти дигар) | **404** | зидди horizontal-enumeration — корбар набояд бидонад, ки чунин id ҳаст |
| Корбар **function-level permission** надорад (амалро тамоман иҷро карда наметавонад, масалан агент ба `discount.approve`) | **403** | амал маълум аст, вале иҷозат нест — 403 UX-беҳтар; объекти мушаххасро фош намекунад |
| Валидатсия ноком | **400 / 422** | input |
| Idempotency/lock conflict | **409** | ниг. [../06-api/concurrency.md](../06-api/concurrency.md), [../06-api/idempotency.md](../06-api/idempotency.md) |

**Принсипи роҳнамо:**
- Агар фош шудани мавҷудияти объект хатарнок аст (object-scoped, per-record) → **404**.
- Агар танҳо набудани қобилияти амали умумӣ (function-level, объекти мушаххасро фош намекунад) → **403** барои UX равшан.
- **Ҳеҷ гоҳ** дар ҷавоб маълумоти объекти бегонаро (ном, соҳиб) ворид накунед, ҳатто дар матни хато.

> **Trade-off:** ҳама-404 идеалист-security вале UX-и заъиф ("чаро ман инро дида наметавонам?"). Мо мувозинат: cross-tenant ва out-of-scope-record → 404; pure function-denial → 403. **Risk:** нофаҳмии корбар → mitigation: матни ёрирасон дар UI ("ба менеҷер муроҷиат кунед"). **Alternative:** ҳама-403 — рад шуд (record-enumeration). → Open Question дар [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

Error envelope шакл → [../06-api/errors.md](../06-api/errors.md).

---

## 10. Events (Ҳодисаҳо)

| Event | Триггер | Consumer |
| --- | --- | --- |
| `authz.permission_denied` | function-level deny | audit, anomaly (velocity-и denial) |
| `authz.object_access_denied` | object-level deny (scope/tenant) | audit, **tenant-leak-detection** |
| `authz.role_assigned` / `role_revoked` | role change | audit, notify |
| `authz.privilege_escalation_blocked` | self-escalation attempt | **security-critical**, incident |
| `authz.cross_tenant_blocked` | company_id mismatch | **CRITICAL**, ниг. [./tenant-isolation-security.md](./tenant-isolation-security.md) |

Bus → [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md).

---

## 11. Validation (Санҷиш)

- Ҳама `id`-и вуруд — навъи дуруст; scope/tenant-check пас аз parse.
- Serializer allow-list (§8.3) — field-и ношинос → рад ё нодида (strict-mode тавсия).
- Transition-и status танҳо аз рӯи status-transitions иҷозатшуда (ниг. [../05-data/invariants.md](../05-data/invariants.md)).
- Role/scope-и input — зидди роли ноболотар аз assigner.

---

## 12. Edge cases ва Failure scenarios

| Сенария | Рафтор |
| --- | --- |
| View бе permission-mapping deploy шуд | **default-deny** (403) + CI-lint fail (ҳар view бояд explicit permission дошта бошад) |
| Permission-check exception | fail-closed → deny (BR-AUTHZ-7) |
| Корбар роли худро тағйир дод (роль revoke) | token-и мавҷуда permission-и кӯҳна дорад то `exp` (≤15 дақиқа); барои critical → re-check аз DB ё kill-session |
| Nested object cross-tenant (unit аз tenant-и дигар дар booking) | рад (404) — санҷиши волид |
| Mass-assignment `company_id` дар body | нодида/рад; audit агар кӯшиши escalation |
| super_admin cross-company | иҷозат вале **ҳатман audit** + огоҳии tenant (Assumption) |
| Bulk endpoint (масалан bulk-update) | ҳар объект алоҳида scope-check; partial-deny → 207/муфассал ё atomic-deny |
| Export/report | filter бо tenant+scope пеш аз генератсия (ниг. [./tenant-isolation-security.md](./tenant-isolation-security.md) §export) |

---

## 13. Security (Ҷамъбасти defense-in-depth)

1. **Deny-by-default** дар router + view (missing = deny).
2. **Layered:** AuthN → Tenant → Function → Object → Data-manager backstop.
3. **Centralized guard** (`authorize()`), декларативӣ, тестшаванда.
4. **Tenant-first** санҷиш (BR-AUTHZ-4) — cross-tenant CRITICAL.
5. **404 барои record-existence**, 403 барои function-denial.
6. **Mass-assignment allow-list** — зидди field-injection.
7. **No self-escalation** — role assignment guard.
8. **Audit** ҳама амали ҳассос ва denial-и муҳим.
9. **CI-lint** — ҳеҷ view бе permission-mapping.

---

## 14. Audit (Аудит)

Ба [audit_log](./audit-policy.md): `role_assigned/revoked`, `permission grant`, `cross_tenant_blocked`, `privilege_escalation_blocked`, denial-и муҳим (`actor, company, action, entity_type, entity_id, reason, ip, request_id, ts`). Denial-и оддии зиёд → танҳо counter/anomaly (то log-flood нашавад), вале escalation/cross-tenant ҳамеша full-audit.

---

## 15. Performance (Иҷроиш)

- Permission-check дар memory аз claims-и токен (roles/scope) — бе DB round-trip барои function-level.
- Object-level scope filter дар query-level (`WHERE company_id=... AND owner_id=...`) — index-covered (ниг. [../05-data/indexing-strategy.md](../05-data/indexing-strategy.md)).
- Guard-и марказӣ сабук; ба latency таъсири ночиз.
- Role→permission mapping cached (ниг. [../04-architecture/caching.md](../04-architecture/caching.md)); invalidation ҳангоми role-change.

---

## 16. Testing (Санҷиш — ҳатмӣ)

- **Function-level matrix test:** ҳар (роль × endpoint) → allowed/denied тибқи [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md).
- **IDOR test:** корбари A кӯшиши GET/PATCH/DELETE-и объекти корбари B/tenant-и B → **404** (никогда 200).
- **Cross-tenant test:** ниг. [./tenant-isolation-security.md](./tenant-isolation-security.md) mandatory suite.
- **Escalation test:** self role-upgrade, mass-assignment `company_id`/`role`/`status` → рад.
- **403/404 policy test:** тасдиқи ҷавоби дуруст барои ҳар синф (§9).
- **Default-deny test:** view-и нав бе mapping → 403 + lint fail.
- **Negative fuzz:** field-и иловагӣ дар body → нодида/рад.
- Дар CI security regression suite.

---

## 17. Risks (Хавфҳо)

| Risk | Эҳтимол | Таъсир | Mitigation |
| --- | --- | --- | --- |
| Фаромӯш кардани object-level check дар endpoint-и нав | миёна | баланд (IDOR) | default-deny, CI-lint, matrix-test |
| Mass-assignment escalation | миёна | критикӣ | allow-list serializer, fuzz-test |
| 403/404 leakage | паст | миёна | policy §9, тест |
| Stale permission пас аз role-revoke | миёна | миёна | кӯтоҳ access TTL, critical-re-check |
| Bulk-endpoint partial leak | паст | баланд | per-item scope check |
| super_admin abuse | паст | критикӣ | 2FA-mandatory, full-audit, огоҳии tenant |

---

## 18. Open Questions

Марказ → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Марбут:

- UUID vs sequential-id барои resource-и ҳассос?
- 403/404-и ниҳоӣ барои function-denial (UX vs leakage)?
- Behavior-и stale-permission: kill-session дар role-revoke ё танҳо TTL?
- super_admin cross-company: огоҳии tenant ҳатмӣ?
- Bulk endpoint: atomic-deny ё partial (207)?

---

## 19. Acceptance (Меъёри қабул)

Ин ҳуҷҷат "иҷрошуда" агар:

1. Ҳама endpoint permission-и explicit доранд; missing = deny (CI-lint сабз).
2. Object-level scope check дар service-layer барои ҳар mutation/read-и per-record.
3. IDOR-test: cross-user/cross-tenant → 404 (matrix сабз).
4. Mass-assignment allow-list + fuzz-test сабз.
5. No-self-escalation guard + test.
6. 403/404 policy §9 татбиқ ва тест.
7. cross_tenant_blocked/escalation → audit + event.
8. Guard-и марказӣ ягона истифода мешавад (бе ad-hoc `if role`).

---

> **Навиштаҷот:** ин source-of-truth барои **амнияти авторизатсия**. Матритсаи permission → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md); tenant CRITICAL → [./tenant-isolation-security.md](./tenant-isolation-security.md); AuthN → [./authentication-security.md](./authentication-security.md).
