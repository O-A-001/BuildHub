# BuildHub — Routes, Navigation & Protected Routes (Роутинг ва навигатсия)

> **Frontend-документ (source of truth барои сохтори route ва navigation).** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс.
> Ин ҳуҷҷат **кадом route дар ҳар app**, layout, navigation/menu (role-based), ва protected route (route guard)-ро муайян мекунад.
> Меъморӣ → [frontend-architecture.md](./frontend-architecture.md) · Сохтор → [app-structure.md](./app-structure.md).
> Permission-и UI-menu → [permissions-matrix](../02-product/permissions-matrix.md) ва `permissions-ui.md` *(Open Question OQ-RT-1: ҳанӯз навишта нашуда — link-и оянда)* · Ролҳо → [user-roles](../02-product/user-roles.md) · Auth → [authentication](../06-api/authentication.md) / [authorization](../06-api/authorization.md) · i18n → [localization](../02-product/localization.md).

---

## 1. Purpose (Мақсад)

Муайян кардани **route tree** ва **navigation**-и ҳар чор app бо App Router (Next.js): сегментҳо, layout-и nested, menu аз рӯи role/permission, ва механизми **protected route** (миддлвар + guard). То developer навигатсияро якхела ва бехатар татбиқ кунад ва deep-link/breadcrumb дуруст кор кунад.

---

## 2. Scope (Ҳудуд)

**Дар доира:** route path per app, layout hierarchy, locale segment, protected-route mechanism, role-based menu mapping, breadcrumb/deep-link, redirect.

**Берун аз доира (link):** rendering/auth flow → [frontend-architecture.md](./frontend-architecture.md); endpoint-и API → [endpoint-catalog](../06-api/endpoint-catalog.md); permission-и дақиқ → [permissions-matrix](../02-product/permissions-matrix.md); component-и menu (design) → `design-system.md` (OQ).

---

## 3. Actors → app → auth (хулоса)

| App | Актёр | Auth | Route guard |
|---|---|---|---|
| `web-dashboard` | Staff | password (+TOTP) | authenticated + permission per route |
| `customer-portal` | Customer | phone+OTP | authenticated (customer) + ownership scope |
| `public-website` | Меҳмон | бе auth | public (баъзе action → lead form) |
| `super-admin` | Platform | password + TOTP ҳатмӣ | authenticated + platform role |

Ниг. [user-roles](../02-product/user-roles.md), [authentication](../06-api/authentication.md).

---

## 4. Definitions

| Истилоҳ | Маъно |
|---|---|
| **Segment** | Як қисми URL = папка дар `app/` (App Router). |
| **Route group** | Папкаи `(name)` — layout ҷудо бе таъсир ба URL. |
| **Layout** | `layout.tsx` — UI-и муштарак барои сегмент ва фарзандон (nested). |
| **Protected route** | Route ки login/permission талаб мекунад. |
| **Route guard** | Санҷиши auth/permission пеш аз render (middleware + client). |
| **Locale segment** | `[locale]` = `tg`/`ru` дар аввали path. |

---

## 5. Business/routing rules (Қоидаҳо)

1. **Locale-prefixed:** ҳама route зери `/[locale]/…` (`/tg/…`, `/ru/…`). `middleware.ts` locale-ро аз URL/cookie/`Accept-Language` муайян мекунад ва бе-prefix-ро redirect мекунад (ниг. [localization](../02-product/localization.md), [frontend-architecture §13](./frontend-architecture.md)).
2. **Protected by default (dashboard/portal/super-admin):** ҳама route зери authenticated layout; истисно танҳо `/[locale]/login` ва ҳамрадиф.
3. **Permission per route:** route-и dashboard ба permission (`"domain.action"`) map мешавад; бе permission → redirect ба "Дастрасӣ нест" (403 page). Ин **cosmetic**; backend аз нав месанҷад ([authorization](../06-api/authorization.md)).
4. **Tenant scope** аз JWT/`Membership`; route `company_id`-ро дар path намебарад (ба ҷуз `super-admin`).
5. **Ownership** дар `customer-portal`: customer танҳо unit/contract/payment-и **худ**-ро мебинад — route + backend scope=`own`.
6. **Deep-link safe:** ҳар route bookmark-шаванда; refresh → silent re-auth (ниг. [frontend-architecture §9](./frontend-architecture.md)); state аз URL (`searchParams`).

---

## 6. `web-dashboard` — route tree

```
app/[locale]/
├─ layout.tsx                     # root: providers (Auth, i18n, Query, Theme)
├─ login/                         # public (unauthenticated)
│  ├─ page.tsx                    #   email/username + password
│  └─ two-factor/page.tsx         #   TOTP challenge
├─ (app)/                         # route group — AUTHENTICATED shell
│  ├─ layout.tsx                  #   sidebar + topbar + guard (§9)
│  ├─ page.tsx                    #   /  → Dashboard (KPI, funnel)  [dashboard.view]
│  ├─ projects/
│  │  ├─ page.tsx                 #   рӯйхати Project            [project.view]
│  │  ├─ new/page.tsx             #   [project.create]
│  │  └─ [projectId]/
│  │     ├─ layout.tsx            #   project context + tabs
│  │     ├─ page.tsx              #   overview
│  │     ├─ buildings/…           #   Building→Block→Entrance→Floor→Unit
│  │     ├─ chessboard/page.tsx   #   Шахматка (live)            [unit.view]
│  │     └─ pricing/page.tsx      #   [pricing.manage]
│  ├─ units/
│  │  └─ [unitId]/page.tsx        #   деталии Unit               [unit.view]
│  ├─ crm/
│  │  ├─ leads/                   #   Lead (воронка)             [lead.view]
│  │  │  ├─ page.tsx  · [leadId]/page.tsx
│  │  ├─ clients/                 #   Client (сабтшуда)          [client.view]
│  │  │  ├─ page.tsx  · [clientId]/page.tsx
│  │  └─ activities/page.tsx      #   Activity (тамос/вазифа)    [activity.view]
│  ├─ bookings/
│  │  ├─ page.tsx  · [bookingId]/page.tsx   #                    [booking.view]
│  ├─ discounts/
│  │  └─ approvals/page.tsx       #   тасдиқи tanzil            [discount.approve]
│  ├─ contracts/
│  │  ├─ page.tsx  · [contractId]/page.tsx  #                    [contract.view]
│  ├─ payments/
│  │  ├─ schedules/…              #   payment schedule           [payment.view]
│  │  ├─ page.tsx                 #   Payment (ledger)
│  │  └─ receipts/[receiptId]/page.tsx      #   Receipt (квитансия)
│  ├─ imports/page.tsx            #   Excel import               [import.run]
│  ├─ notifications/page.tsx      #   [notification.view]
│  ├─ audit/page.tsx              #   Audit log (read-only)      [audit.view]
│  └─ settings/
│     ├─ users/…                  #   User/Membership            [user.manage]
│     ├─ roles/…                  #   Role/Permission            [role.manage]
│     └─ company/page.tsx         #   профили Company            [company.manage]
├─ not-found.tsx · error.tsx · loading.tsx · forbidden/page.tsx (403)
```

- Permission-и дар `[...]` намунавӣ аст — **манбаи ҳақиқӣ:** [permissions-matrix](../02-product/permissions-matrix.md). Иерархияи Project→Building→Block→Entrance(подъезд)→Floor→Unit мувофиқи [GLOSSARY](../GLOSSARY.md).
- **Chessboard** live (WS) — ниг. [frontend-architecture §11](./frontend-architecture.md).

---

## 7. `customer-portal` — route tree

```
app/[locale]/
├─ layout.tsx                     # providers
├─ login/page.tsx                 # phone → OTP
├─ (portal)/                      # AUTHENTICATED (customer)
│  ├─ layout.tsx                  #   header + guard (scope=own)
│  ├─ page.tsx                    #   / → dashboard (unit-и ман)
│  ├─ units/[unitId]/page.tsx     #   unit-и харидашуда
│  ├─ contracts/[contractId]/page.tsx
│  ├─ payments/
│  │  ├─ page.tsx                 #   schedule + status
│  │  └─ receipts/[receiptId]/page.tsx
│  ├─ documents/page.tsx          #   ҳуҷҷат (signed URL)
│  ├─ notifications/page.tsx
│  └─ profile/page.tsx
└─ not-found.tsx · error.tsx · loading.tsx
```

- Ҳама зери scope=`own`; customer танҳо объекти худ (ownership §5.5). Файл тавассути signed URL ([file-storage](../04-architecture/file-storage.md)).

---

## 8. `public-website` & `super-admin`

### 8.1. `public-website` (public, SSG/ISR)

```
app/[locale]/
├─ layout.tsx                     # marketing header/footer
├─ page.tsx                       # home
├─ projects/
│  ├─ page.tsx                    # каталог (филтр/ҷустуҷӯ)   [public, SSG]
│  └─ [slug]/page.tsx             # саҳифаи Project           [ISR]
├─ units/[slug]/page.tsx          # саҳифаи Unit (нарх/статус) [ISR]
├─ contact/page.tsx               # lead form ("заявка") → CRM Lead
├─ about/ · privacy/ · terms/
└─ not-found.tsx
```

- Бе auth; `searchParams` барои филтр (`?project=&rooms=&priceMin=`). Lead-form → endpoint-и public (rate-limited). SEO: metadata, sitemap. ISR revalidate (OQ-FE-2 дар [frontend-architecture §19](./frontend-architecture.md)).

### 8.2. `super-admin` (CSR, platform)

```
app/[locale]/
├─ login/page.tsx                 # password + TOTP (ҳатмӣ)
├─ (admin)/
│  ├─ layout.tsx                  #   guard: platform role only
│  ├─ page.tsx                    #   platform dashboard
│  ├─ companies/                  #   Company (tenant) идора
│  │  ├─ page.tsx · [companyId]/page.tsx
│  ├─ plans/page.tsx              #   plan/feature-flag
│  ├─ support/impersonate/page.tsx#   impersonation (аудитшаванда!)
│  ├─ audit/page.tsx              #   platform audit
│  └─ config/page.tsx
└─ not-found.tsx · error.tsx
```

- Cross-tenant танҳо ин ҷо, танҳо роли Platform; impersonation → audit_log (ниг. [DECISIONS.md](../DECISIONS.md) Audit, [data-isolation](../04-architecture/data-isolation.md)).

---

## 9. Protected routes & guard (Ҳимояи route)

Ду қабат (defense-in-depth, вале **backend = ҳимояи ҳақиқӣ**):

**A. `middleware.ts` (edge, пеш аз render):**
1. Locale-ро муайян/redirect мекунад.
2. Барои route-и protected: мавҷудияти refresh cookie-ро месанҷад; агар набошад → redirect ба `/[locale]/login?next=<path>`.
3. **Не** permission-и дақиқро ин ҷо (token дар memory аст, cookie танҳо existence); permission дар қабати B.

**B. Client guard (`(app)`/`(portal)`/`(admin)` layout):**
1. `useAuth()` bootstrap — silent refresh, `/me` (user, roles, permissions, company).
2. Агар authenticated набошад → redirect `login`.
3. Барои route-и дорои permission: `useCan(permission)`; агар не → redirect `forbidden` (403 page).
4. `customer-portal`: scope=`own` — ownership backend месанҷад; UI танҳо навигатсияро маҳдуд мекунад.

- **Rationale:** middleware зуд (edge) редиректи бе-login мекунад; client guard permission-ро баъди `/me` месанҷад. **Trade-off:** permission дар middleware нест (чун token дар memory) → як "flash" пеш аз client guard имконпазир; mitigation: `loading.tsx` skeleton то bootstrap. **Alternative:** токен дар cookie то middleware пурра guard кунад — вале XSS trade-off (ниг. [frontend-architecture §9](./frontend-architecture.md), OQ-FE-3).
- **Risk:** касе client guard-ро bypass кунад (devtools) → backend ҳама action-ро месанҷад ([authorization](../06-api/authorization.md)); UI-guard cosmetic.

---

## 10. Navigation & role-based menu (Меню аз рӯи рол)

Menu аз рӯи **permission** сохта мешавад, на hardcoded per role — то бо RBAC мутобиқ монад.

```ts
// намунаи shape (на production)
type NavItem = {
  key: string;            // "crm.leads"
  labelKey: string;       // i18n key
  href: string;           // "/crm/leads"
  permission?: string;    // "lead.view" — агар набошад → пинҳон
  icon?: string;
  children?: NavItem[];
};
```

- `packages/permissions` `<Can permission="lead.view">` ё `useCan` — item бе permission пинҳон (cosmetic §5.3).
- Menu group-ҳо (dashboard): Dashboard · Projects/Chessboard/Pricing · CRM (Leads/Clients/Activities) · Sales (Bookings/Discounts/Contracts) · Finance (Schedules/Payments/Receipts) · Imports · Notifications · Audit · Settings.
- **Manba барои mapping permission↔menu:** [permissions-matrix](../02-product/permissions-matrix.md) (+ `permissions-ui.md`, OQ-RT-1).
- **Breadcrumb** аз route segment + entity name (масалан Projects › ЖК "Сомон" › Chessboard).
- **Active state** аз `usePathname()` (locale-ро cut мекунад).

Namunaи ҷадвали permission→menu (намунавӣ, манба permissions-matrix):

| Menu item | href | Permission | Role-и намунавӣ |
|---|---|---|---|
| Dashboard | `/` | `dashboard.view` | ҳама staff |
| Leads | `/crm/leads` | `lead.view` | sales_manager, admin |
| Chessboard | `/projects/[id]/chessboard` | `unit.view` | sales, admin |
| Discount approvals | `/discounts/approvals` | `discount.approve` | sales_head, admin |
| Payments | `/payments` | `payment.view` | finance, admin |
| Audit | `/audit` | `audit.view` | admin |
| Users/Roles | `/settings/users` | `user.manage` | admin |

---

## 11. Redirects & special routes

| Ҳолат | Рафтор |
|---|---|
| Бе-locale path (`/projects`) | redirect → `/tg/projects` (default locale) |
| Unauthenticated → protected | `/[locale]/login?next=<path>`; баъди login → `next` |
| Authenticated → `/login` | redirect → dashboard home |
| No permission | redirect → `/[locale]/forbidden` (403) |
| Entity нест (404) | `not-found.tsx` |
| Render error | `error.tsx` (segment boundary) |
| Loading | `loading.tsx` (skeleton) |
| Locale switch | ҳамон path бо locale-и нав (cookie сабт) |

---

## 12. Edge cases

- **Deep-link ба protected route ҳангоми logged-out:** `next` param нигоҳ, баъди login баргардонӣ.
- **Token expire дар мобайни session:** `api-client` silent refresh; агар refresh fail → redirect login бо toast.
- **Permission гум шуд (role тағйир):** `/me` refetch (WS `membership.updated` ё on-focus) → menu/route аз нав; агар route-и ҷорӣ бе permission → forbidden.
- **Customer unit-и ғайри-худ (URL дастӣ):** backend 403/404 → UI forbidden/not-found (ownership).
- **`super-admin` бе TOTP:** login нопурра → two-factor ҳатмӣ.
- **Locale нодуруст (`/xx/…`):** middleware → default locale.

---

## 13. Security (route ҷанба)

- Middleware **existence-check** танҳо; **ҳимояи ҳақиқӣ backend** (ниг. §9, [authorization](../06-api/authorization.md)).
- Cross-tenant route танҳо `super-admin` + platform role + audit.
- `next` redirect param — танҳо **relative internal** path (open-redirect пешгирӣ; validate).
- Ниг. [08-security](../08-security/).

---

## 14. Testing

- E2E (Playwright): login → dashboard, deep-link redirect, forbidden, customer ownership, locale redirect.
- Guard unit test: `useCan`/redirect.
- Menu test: item бе permission пинҳон.
- Ниг. [frontend-architecture §17](./frontend-architecture.md).

---

## 15. Open questions

- **OQ-RT-1:** `permissions-ui.md` — mapping-и дақиқи permission↔menu↔route (link аз §1, §10).
- **OQ-RT-2:** оё dashboard route-и permission-based-ро дар манифест-и марказӣ нигоҳ дорем (single source) ё per-route?
- **OQ-RT-3:** locale дар path барои dashboard/portal ҳатмӣ, ё cookie-only барои authenticated app (SEO лозим нест)?

Ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md), [frontend-architecture §19](./frontend-architecture.md).

**Assumptions:** default locale `tg`, App Router route groups, middleware locale+auth-existence, permission-driven menu.

---

## 16. Acceptance criteria

1. Ҳар чор app route tree-и §6–§8-ро дорад; ном англисӣ, locale-prefixed.
2. Protected route ду қабат (middleware existence + client permission guard); backend аз нав месанҷад.
3. Menu permission-driven (`<Can>`/`useCan`), item бе permission пинҳон; mapping ба [permissions-matrix](../02-product/permissions-matrix.md) такя мекунад.
4. Redirect-ҳои §11 (locale, `next`, forbidden, 404) кор мекунанд; `next` танҳо internal path.
5. `customer-portal` scope=`own`; `super-admin` cross-tenant + audit.
6. Deep-link/refresh бо silent re-auth кор мекунад; хатогӣ ба `error/not-found/forbidden` меравад.
7. Иерархияи Project→Building→Block→Entrance→Floor→Unit ва терминология мувофиқи [GLOSSARY](../GLOSSARY.md).

---

*Марбут: [frontend-architecture.md](./frontend-architecture.md) · [app-structure.md](./app-structure.md) · [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md) · [authentication](../06-api/authentication.md) · [authorization](../06-api/authorization.md) · [localization](../02-product/localization.md)*
