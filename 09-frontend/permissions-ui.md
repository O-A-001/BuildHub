# BuildHub — Frontend Permission Gating (Permissions UI)

> **Scope:** чӣ тавр front-end (Next.js/React/TS monorepo) permission-ҳоро истифода мебарад барои **пинҳон/ғайрифаъол кардани UI** ва **route guard**.
> **Муҳим:** front-end gating **UX** аст, на security. Манбаи ҳақиқат (authoritative) ҳамеша **backend** аст. Матритсаи пурраи Role × Permission → [../02-product/permissions-matrix.md](../02-product/permissions-matrix.md) (SOURCE OF TRUTH). Модели RBAC+scope → [../02-product/user-roles.md](../02-product/user-roles.md), [../06-api/authorization.md](../06-api/authorization.md).

---

## 1. Purpose

Муайян кардани як **механизми ягона** дар front-end барои:
- гирифтани permission code-ҳои корбар аз API (session bootstrap);
- пинҳон (`hide`) ё ғайрифаъол (`disable`) кардани element-ҳо (тугма, меню, tab, field);
- муҳофизати route-ҳо (route guard) пеш аз render;
- нигоҳ доштани принсипи **server-authoritative** — UI ҳеҷ гоҳ ягона хатти дифоъ нест.

---

## 2. Scope

**Дар доира:** permission-driven rendering, route guard, feature-flag ↔ permission фарқият, scope-aware gating, degraded/expired session, i18n-и паёми "дастрасӣ нест".
**Берун аз доира:** backend enforcement → [../06-api/authorization.md](../06-api/authorization.md); феҳристи худи permission code-ҳо → [permissions-matrix.md](../02-product/permissions-matrix.md); auth/JWT → [../06-api/authentication.md](../06-api/authentication.md).

---

## 3. Actors

| Actor | Истифода |
|---|---|
| Staff (Owner…Contractor) | web-dashboard — gating аз рӯи permission+scope |
| Super Admin / Support | super-admin app — platform permission-ҳо |
| Customer | customer-portal — permission-и портал (маҳдуд, ниг. §12) |
| Developer | истеъмоли hook/component-ҳои gating |

---

## 4. Definitions

- **Permission code** — сатри `domain.action` (масалан `booking.create`). Формат ва феҳрист → [permissions-matrix.md §2](../02-product/permissions-matrix.md).
- **Scope** — сатҳи дастрасӣ: `company` / `branch` / `project` / `own` (`C/B/P/O`). Ниг. [user-roles.md §4](../02-product/user-roles.md).
- **Effective permission** — `permissions(roles) ∩ scope(membership) ∩ tenant`. Front-end танҳо code-ҳои **аллакай ҳисобшуда**-ро мегирад — scope-и объектӣ (row-level) дар backend.
- **Gate** — қарори UI: `allow` → render; `deny` → hide/disable.

---

## 5. Business rules

1. **BR-1 — Additive.** Набудани permission = deny. Explicit deny нест (мувофиқи [permissions-matrix.md §2](../02-product/permissions-matrix.md)).
2. **BR-2 — Server authoritative.** Ҳар mutation-и front-end боз аз backend permission мегузарад; UI gate танҳо UX аст.
3. **BR-3 — Hide vs Disable.** Ниг. §7. Қоида: амали дастнорас барои роли корбар → **hide**; амали муваққатан дастнорас (business-state, scope, loading) → **disable + tooltip**.
4. **BR-4 — Scope дар front-end танҳо coarse.** Front-end company/branch/project scope-и menu-ро медонад, вале row-level `own` scope-ро **пешгӯӣ намекунад** — сервер 403 бармегардонад, UI онро graceful нишон медиҳад (§13).
5. **BR-5 — Fail closed.** Агар permission list норавшан/nabud бошад (bootstrap ноком) → UI ҳама амали mutating-ро deny мекунад, на allow.

---

## 6. Data model (client-side)

Session bootstrap (пас аз login, endpoint → [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md), пешниҳод `GET /api/v1/me`):

```jsonc
{
  "user": { "id": "u_123", "display_name": "Ализода А." },
  "company_id": "co_42",
  "active_membership": {
    "id": "m_9",
    "scope": "branch",              // company|branch|project|own
    "scope_refs": { "branch_ids": ["b_1","b_2"] },
    "roles": ["sales_manager"]
  },
  "permissions": [                   // ҳисобшуда дар backend, flat list
    "lead.view", "lead.create", "lead.update",
    "booking.create", "discount.request",
    "unit.view", "client.view", "report.sales.view"
  ],
  "feature_flags": ["portal_v2"],    // ≠ permission (ниг. §11)
  "permissions_version": 7           // барои cache invalidation
}
```

- **Storage:** дар memory (React context / state store), НЕ дар `localStorage` барои source-of-truth (XSS). `permissions_version` дар refresh санҷида мешавад.
- **Set барои lookup:** `Set<string>` (O(1) `has`).
- **Refresh:** ҳангоми token refresh ё push-и `permissions.changed` (websocket → [../04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md)) permission list аз нав кашида мешавад.

---

## 7. Workflow — hide vs disable

| Ҳолат | Қарор | Мисол |
|---|---|---|
| Роли корбар ин permission-ро **ҳеҷ гоҳ** надорад | **Hide** | Sales Agent → тугмаи "Reverse payment" умуман нест |
| Permission ҳаст, вале **business-state** иҷозат намедиҳад | **Disable + tooltip** | `booking.create` ҳаст, вале Unit=`sold` → тугма disabled: «Unit фурӯхта шудааст» |
| Permission ҳаст, вале **scope** объектро дар бар намегирад | Render, вале сервер 403 → toast (§13) | Sales Agent Lead-и каси дигарро мекушояд |
| Дар ҳоли **loading** (bootstrap нотамом) | **Disable** (skeleton), fail-closed | тугмаҳо то омадани permission list ғайрифаъол |
| Route-и пурра дастнорас | **Route guard → redirect/403 page** | `/finance/*` барои роли бе `finance.*` |

> **Rationale:** hide менюи шариро тоза нигоҳ медорад ва least-privilege-ро визуалӣ мекунад; disable+tooltip барои ҳолати муваққатӣ ба корбар сабабро мефаҳмонад (беҳтар аз "гум шудани" тугма).
> **Trade-off:** hide → корбар намедонад чунин функсия вуҷуд дорад (кам кашфшавандагӣ). Барои болоравии рол ин қобили қабул.
> **Risk:** overload-и tooltip. Mitigation: танҳо як сабаби асосӣ.
> **Alternative (рад):** ҳама вақт disable — менюро шулуғ ва least-privilege-ро норавшан мекунад.

---

## 8. Permissions (API барои gating)

Front-end ин permission-ҳоро истеъмол мекунад, худ намесозад. Механизм:

**`<Can>` component:**
```tsx
<Can perm="booking.create" fallback={null}>
  <Button onClick={openBooking}>Booking сохтан</Button>
</Can>

<Can perm="payment.reverse" mode="disable" reason={reverseBlockedReason}>
  <Button>Сторно</Button>
</Can>
```

**`usePermission` hook:**
```ts
const canReverse = usePermission("payment.reverse");        // boolean
const canAny = usePermission(["lead.update","lead.assign"], "any");
const canAll = usePermission(["contract.view","payment.view"], "all");
```

Аз пакети `packages/permissions` (monorepo, ниг. [../04-architecture/component-architecture.md](../04-architecture/component-architecture.md)). Code-constant-ҳо аз [permissions-matrix.md](../02-product/permissions-matrix.md) генератсия мешаванд (§16).

---

## 9. Events

- `session.bootstrap` — permission list бор шуд → UI дубора render.
- `permissions.changed` (websocket) — рол/scope тағйир ёфт → refetch `GET /me`, invalidate gate cache. Ниг. [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md).
- `auth.logout` / `token.expired` — permission set пок мешавад → fail-closed.

---

## 10. Validation

- Ҳар `perm` prop бояд аз enum-и генератсияшуда бошад (TS type `PermissionCode`) — typo дар build fail мешавад.
- Route-guard config бояд ба ҳар route ҳадди ақал як permission (ё `public`) таъин кунад — тест мебинад route-и бе таъин (§17).

---

## 11. Feature flag ≠ Permission

| Мафҳум | Маъно | Манбаъ |
|---|---|---|
| **Permission** | оё корбар ҳуқуқи амал дорад | RBAC, per-role |
| **Feature flag** | оё функсия барои tenant/муҳит фаъол аст | plan/rollout |

Gate-и ниҳоӣ = `hasFeature(flag) && hasPermission(code)`. Ду hook-и алоҳида; омехта накунед.

> **Risk:** flag-ро ба ҷои permission истифода бурдан → security gap. Mitigation: lint rule, тестҳои §17.

---

## 12. Customer Portal gating

Customer роли `customer` дорад (ниг. [user-roles.md](../02-product/user-roles.md)) — permission-ҳои маҳдуд (`portal.*`). Ҳамон механизми `<Can>`/`usePermission`, вале дар app-и алоҳида (`customer-portal`) бо permission set-и худ. Customer ҳеҷ гоҳ staff permission-ро намебинад — ду app, ду bootstrap.

---

## 13. Edge cases & Failure scenarios

| Ҳолат | Рафтори UI |
|---|---|
| Bootstrap ноком (network) | Fail-closed: mutation disabled, banner "дубора кӯшиш кунед" |
| Permission set холӣ | Танҳо экранҳои `public`/read-и иҷозатдодашуда; hide-и боқӣ |
| 403 аз API дар mutation | Toast (i18n): «Дастрасӣ нест», амал rollback (optimistic UI) |
| Scope 403 (row-level) | Ҳамон toast; объектро аз list хориҷ накунед бе refetch |
| `permissions_version` фарқ | Silent refetch; агар permission кам шуд → элементҳо ғайб мезананд бе крэш |
| Роли корбар дар миёни session тағйир ёфт | `permissions.changed` → refetch; агар route ҳоло дастнорас → redirect ба dashboard |
| JWT expired ҳангоми амал | refresh flow; агар ноком → logout, session пок |

---

## 14. Security

- **Front-end gating ≠ authorization.** Ҳар unsafe request дубора дар backend месанҷад ([authorization.md](../06-api/authorization.md)). Cross-tenant reach = CRITICAL, танҳо backend/tenant middleware онро пешгирӣ мекунад — ниг. [../08-security/threat-model.md](../08-security/threat-model.md).
- Permission list дар memory, на persistent storage (XSS surface кам).
- Ҳеҷ гоҳ дар client логикаи "агар admin бошад ҳама чиз" — фақат code-based gate.
- Hide-и элемент **сирро пинҳон намекунад** — маълумоти ҳассос набояд ба client фиристода шавад агар корбар ҳуқуқ надошта бошад (backend филтр мекунад).

> **Risk:** developer permission-ро дар client "hardcode" мекунад → drift. Mitigation: ягона манбаъ = generated enum; lint bans string literal дар `perm=`.

---

## 15. Audit

Front-end худ audit-log намесозад. 403-и такроршаванда (масалан корбар пайваста ба амали манъшуда мезанад) метавонад security signal бошад — backend онро дар audit_log сабт мекунад (ниг. root [DECISIONS.md](../DECISIONS.md) — audit). Front-end фақат `request_id`-ро дар error нишон медиҳад барои дастгирӣ.

---

## 16. Codegen (маркази ҳамоҳангӣ)

- `packages/permissions` як TS enum/const `PermissionCode` дорад, ки аз [permissions-matrix.md](../02-product/permissions-matrix.md) генератсия мешавад (build step).
- **Ягона манбаъ** барои back+front. Тағйир дар matrix → regenerate → typecheck хатогиро дар front нишон медиҳад.

> **Alternative (рад):** дастӣ нусхабардории code-ҳо → drift ва баги хомӯш.

---

## 17. Testing

- Unit: `usePermission`/`<Can>` барои allow/deny/disable/any/all.
- Route-guard: ҳар route дар config permission таъиншуда дорад; route-и бе таъин → тест fail.
- Fail-closed: bootstrap ноком → ҳама mutation disabled.
- Snapshot аз рӯи рол: барои ҳар роли MVP (Owner…Contractor) menu/тугмаҳои дурустро render мекунад (санҷиш бо matrix).
- Integration: mutation-и deny → 403 → toast + rollback.

---

## 18. Risks

| Risk | Mitigation |
|---|---|
| Drift байни matrix ва UI | codegen (§16), CI typecheck |
| Fail-open ҳангоми bootstrap ноком | fail-closed default (BR-5) |
| Overexposure маълумот дар client | backend филтр, gating ≠ data hiding |
| String-literal perm code | lint rule, TS enum |

---

## 19. Open questions

- Оё permission-ҳо метавонанд real-time (websocket) push шаванд ё танҳо дар refresh? Пешниҳод: push `permissions.changed` + refetch. → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- Оё custom role-ҳо `permissions_version`-ро cache invalidation-и глобалӣ талаб мекунанд? Ниг. [permissions-matrix.md §Custom roles](../02-product/permissions-matrix.md).

---

## 20. Acceptance

- [ ] `<Can>` ва `usePermission` дар `packages/permissions` мавҷуданд ва аз generated enum истифода мебаранд.
- [ ] Route guard ҳар route-ро аз рӯи permission ҳимоя мекунад; route-и бе таъин CI-ро fail мекунад.
- [ ] Fail-closed ҳангоми bootstrap ноком.
- [ ] hide vs disable мувофиқи §7 татбиқ шуд.
- [ ] Ҳар mutating амал дар backend дубора авторизатсия мешавад (server authoritative тасдиқ).
- [ ] Snapshot-и per-role бо [permissions-matrix.md](../02-product/permissions-matrix.md) мувофиқ.

---
_Марбут: [permissions-matrix.md](../02-product/permissions-matrix.md) · [user-roles.md](../02-product/user-roles.md) · [../06-api/authorization.md](../06-api/authorization.md) · [../08-security/threat-model.md](../08-security/threat-model.md) · [screens-catalog.md](./screens-catalog.md)_
