# BuildHub — Frontend Monorepo Structure (Сохтори Monorepo)

> **Frontend-документ (source of truth барои сохтори физикии monorepo).** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс.
> Ин ҳуҷҷат **чӣ куҷо ҷойгир аст** — apps, packages, масъулияти ҳар кадом, вобастагӣ (dependency), tooling (pnpm/turborepo)-ро муайян мекунад.
> Меъмории умумӣ (render, state, auth) → [frontend-architecture.md](./frontend-architecture.md) · Route-ҳо → [routes.md](./routes.md).
> Марбут: [DECISIONS.md](../DECISIONS.md) · [GLOSSARY.md](../GLOSSARY.md) · [ASSUMPTIONS.md](../ASSUMPTIONS.md) · [localization](../02-product/localization.md) · [modular-monolith](../04-architecture/modular-monolith.md)

---

## 1. Purpose (Мақсад)

Муайян кардани **сохтори физикии** frontend monorepo: кадом application, кадом shared package, ҳар кадом чӣ масъулият дорад, вобастагии иҷозатдодашуда (dependency rule) ва tooling. То developer донад код куҷо навишта шавад ва code duplication/coupling пешгирӣ шавад.

Ин ба backend "modular monolith, dependency rule қатъӣ" (ниг. [modular-monolith](../04-architecture/modular-monolith.md)) параллел аст — вале дар frontend.

---

## 2. Scope (Ҳудуд)

**Дар доира:** monorepo layout, apps/packages, масъулият, dependency rule, tooling (package manager, build orchestrator), versioning, env/config, naming.

**Берун аз доира (link):** rendering/state/auth-и меъморӣ → [frontend-architecture.md](./frontend-architecture.md); route tree → [routes.md](./routes.md); component/token каталог → `design-system.md` (Open Question, ниг. frontend-architecture §19); CI/CD pipeline → [10-infrastructure](../10-infrastructure/).

---

## 3. Actors (Кӣ бо ин сохтор кор мекунад)

| Актёр | Истифода |
|---|---|
| Frontend developer | код дар `apps/*` ё `packages/*` менависад |
| Reviewer | dependency rule ва boundary-ро месанҷад |
| DevOps | build/deploy-и ҳар app-ро аз monorepo танзим мекунад |

---

## 4. Tooling (Абзорҳо — Assumption)

> **Assumption (дар [ASSUMPTIONS.md](../ASSUMPTIONS.md) сабт):** package manager = **pnpm** (workspaces), build orchestrator = **Turborepo**. Агар тим дигар хоҳад (npm/yarn workspaces, Nx), ин ҳуҷҷат нав мешавад.

| Абзор | Интихоб | Rationale | Alternative |
|---|---|---|---|
| Package manager | **pnpm** | disk-эффективӣ (content-addressable store), workspace-и қавӣ, strict `node_modules` (phantom dep-ро мегирад) | npm/yarn workspaces — сусттар, phantom dep иҷозат |
| Monorepo orchestrator | **Turborepo** | task caching (local+remote), pipeline graph, incremental build → CI зуд | Nx — қавитар вале мураккабтар; бе tool — build кунд |
| Language | **TypeScript** (strict) | type-safety, contract аз OpenAPI | JS — бе safety |
| Bundler/framework | **Next.js** (App Router) | ниг. [frontend-architecture §6.1](./frontend-architecture.md) | — |
| Lint/format | ESLint + Prettier, shared config дар `packages/config` | якрангӣ | per-app config — drift |

- **Turborepo pipeline (Assumption):** `build → depends on ^build`; `lint`, `type-check`, `test` cache мешаванд. Remote cache дар CI.
- **Trade-off:** Turborepo layer-и иловагӣ аст; вале бе он ҳар build ҳама packageро аз нав месозад.

---

## 5. Monorepo layout (Сохтор)

```
buildhub-frontend/
├─ apps/
│  ├─ web-dashboard/        # Staff internal system (Core, Phase 1)
│  ├─ customer-portal/      # Customer (харидор) portal
│  ├─ public-website/       # Public catalog + marketing (SEO)
│  └─ super-admin/          # Platform admin (super_admin/support)
├─ packages/
│  ├─ ui/                   # Design-system components (presentational)
│  ├─ api-client/           # Typed HTTP + WS client → /api/v1
│  ├─ auth/                 # Login flow, token, session, guards
│  ├─ permissions/          # RBAC/scope hooks, <Can>, gating
│  ├─ i18n/                 # tg/ru, format, translation keys
│  ├─ types/                # Types generated from OpenAPI
│  ├─ forms/                # Form primitives (React Hook Form wrappers)
│  ├─ validation/           # Zod schemas (shared BE-mirrored rules)
│  ├─ charts/               # Chart/dataviz components
│  ├─ utils/                # Pure helpers (date, money-format, string)
│  └─ config/               # Shared eslint/ts/tailwind/tsup config
├─ turbo.json
├─ pnpm-workspace.yaml
├─ package.json             # root; devDeps, scripts
└─ tsconfig.base.json
```

Номи ҳама файл/папка **англисӣ**, UTF-8 (мувофиқи FILE RULES).

---

## 6. Applications — масъулият (apps/)

| App | Аудитория | Auth | Rendering | Асосӣ функсия |
|---|---|---|---|---|
| **`web-dashboard`** | Staff (Company) | email/user+pass (+TOTP) | SSR shell + CSR | CRM (Lead/Client/Activity), Projects→Building→Block→Entrance→Floor→Unit, Pricing, **Chessboard (шахматка)**, Booking, Discount approval, Contract, Payment schedule/Payment/Receipt, dashboard, notification, Excel import, audit view |
| **`customer-portal`** | Customer (харидор) | phone+OTP | Authenticated CSR | Unit-и харидашуда, contract, payment schedule/status, receipt-и худ, notification, ҳуҷҷат |
| **`public-website`** | Меҳмон/lead (аноним) | бе auth | **SSG/ISR + SSR** | Каталоги оммавии Project/Unit, филтр/ҷустуҷӯ, саҳифаи unit, lead-form ("заявка"), marketing |
| **`super-admin`** | Platform staff | email/user+pass + **TOTP ҳатмӣ** | CSR (internal) | Идораи Company (tenant), plan/feature-flag, support impersonation (аудитшаванда), platform metric, global config |

- **Company контекст:** `web-dashboard`, `customer-portal` дар доираи як Company (tenant) кор мекунанд; `super-admin` cross-tenant (танҳо роли Platform, аудитшаванда — ниг. [data-isolation](../04-architecture/data-isolation.md)).
- Ҳар app `next.config`, `app/`-и худ дорад, вале UI/logic-и муштаракро аз `packages/*` мегирад.

---

## 7. Packages — масъулият (packages/)

| Package | Масъулият | Мисоли export | Вобаста ба |
|---|---|---|---|
| **`ui`** | Компонентҳои presentational (Button, Table, Modal, EmptyState, Skeleton, Toast), theming/token | `<DataTable>`, `<Money>`, `<StatusBadge>` | `utils`, `config` |
| **`api-client`** | Typed HTTP client (REST `/api/v1`) + WS client; error→`ApiError`; refresh single-flight; header (`Authorization`, `Accept-Language`, `Idempotency-Key`, `row_version`) | `api.units.list()`, `api.bookings.create()` | `types`, `config` |
| **`auth`** | Login flow (password/OTP/TOTP), token storage (memory+cookie), session/device, route guard, `useAuth()` | `<AuthProvider>`, `useAuth()` | `api-client`, `types` |
| **`permissions`** | RBAC + scope дар UI: `usePermission("booking.create")`, `useScope`, `<Can>` (cosmetic gating) | `<Can>`, `useCan()` | `auth`, `types` |
| **`i18n`** | Забон (`tg`/`ru`), translation key, format (date/number/currency, `Asia/Dushanbe`), fallback | `t()`, `useLocale()`, `formatMoney()` | `utils` |
| **`types`** | Типҳо **аз OpenAPI (drf-spectacular) ҳосилшуда** + shared domain типҳо | `Unit`, `Booking`, `ApiError` | — (leaf) |
| **`forms`** | Form primitive (React Hook Form wrapper), field, error binding ба `ApiError` | `<Form>`, `<FormField>` | `ui`, `validation`, `i18n` |
| **`validation`** | Zod schema-ҳо ки business-rule-и frontend-ро тасдиқ мекунанд (mirror-и backingҳо; **на** ивазкунандаи backend) | `bookingSchema`, `phoneSchema` | `types`, `i18n` |
| **`charts`** | Chart/dataviz (dashboard KPI, sales funnel, payment status) | `<SalesFunnel>`, `<RevenueChart>` | `ui`, `utils` |
| **`utils`** | Функсияҳои pure бе UI: date, money-format helper, string, guard | `formatDate()`, `toDecimal()` | — (leaf) |
| **`config`** | Config-и муштарак: eslint, tsconfig base, tailwind preset, tsup/build | `eslint-config`, `tailwind-preset` | — (leaf) |

- **Money:** `<Money>` (ui) + `formatMoney` (i18n/utils) — string аз API (Decimal, TJS/USD), **на** float (ниг. [DECISIONS.md](../DECISIONS.md) Money, [localization](../02-product/localization.md)).
- **`validation` vs backend:** frontend Zod танҳо UX-и зуд (feedback пеш аз request); **санҷиши ҳақиқӣ дар backend** ([business-rules](../02-product/business-rules.md), [invariants](../05-data/invariants.md)). Дукарата, вале зарур.

---

## 8. Dependency rule (Қоидаи вобастагӣ — қатъӣ)

Параллел ба backend modular-monolith dependency rule ([modular-monolith](../04-architecture/modular-monolith.md)):

**Иерархия (танҳо ба поёнтар вобастагӣ иҷозат):**

```
apps/*                    ← метавонанд ба ҳар package вобаста бошанд
   │
   ▼
forms · charts            (feature-level packages)
   │
   ▼
ui · auth · permissions   (domain/UI packages)
   │
   ▼
api-client · i18n
   │
   ▼
types · utils · validation · config   (leaf — ба package-и дигар вобаста нест)
```

**Қоидаҳои қатъӣ:**
1. **`apps/*` ба `apps/*` вобаста НЕСТ** — байни app муштаракӣ танҳо тавассути `packages/*`.
2. **`packages/*` ба `apps/*` вобаста НЕСТ** ҳеҷ гоҳ.
3. Package танҳо ба **поёнтар** вобаста мешавад (leaf ба ҳеҷ package). Cyclic dependency **манъ**.
4. **`types`, `utils`, `config`, `validation` = leaf** — UI/network import намекунанд.
5. Ҳеҷ app мустақиман `fetch` ба backend намекунад — танҳо `api-client` (ниг. [frontend-architecture §5.2](./frontend-architecture.md)).

- **Enforcement (Assumption):** ESLint boundary rule (масалан `eslint-plugin-import`/`boundaries`) + Turborepo graph; вайронкунӣ дар CI шикаст мехӯрад.
- **Rationale:** coupling-ро паст, reuse-ро баланд, refactor-ро бехатар мекунад; app метавонад мустақил deploy шавад.
- **Trade-off:** developer бояд донад код ба кадом layer меравад; баъзан "куҷо гузорам?" (масалан helper → `utils` ё `ui`?). Convention §7 ин ҷадвалро ҳал мекунад.
- **Risk:** шахс logic-ро дар `apps/*` copy-paste мекунад → drift. Mitigation: review + "агар ду app лозим дорад → package".

---

## 9. Versioning & sharing (Версия ва муштаракӣ)

- Package-ҳо **internal (private)**, версия бо workspace protocol (`workspace:*`) — публикатсия ба npm нест.
- **`types`** аз OpenAPI дар build/CI ҳосил мешавад (ниг. [frontend-architecture §7.2](./frontend-architecture.md)); ҳамаи package аз ҳамон тип истифода мебаранд → як source of truth.
- Тағйири breaking дар package → `tsc` дар ҳамаи истеъмолкунанда шикаст мехӯрад (compile-time).

---

## 10. Environment & config (Муҳит ва танзим)

- **`packages/config`** — build/lint/ts config-и муштарак.
- **Env:** ҳар app `.env` дорад; танҳо `NEXT_PUBLIC_*` ба client bundle меравад. Secret (масалан server-only) ҳеҷ гоҳ дар client (ниг. [frontend-architecture §14](./frontend-architecture.md)).
- **API base URL, WS URL, S3/MinIO public prefix** — аз env (`NEXT_PUBLIC_API_URL` ва ғ.), на hardcoded.
- **Feature flag** (масалан аз `super-admin`) — аз `/me`/config endpoint, дар `packages/permissions`/`auth` cache.

---

## 11. Naming conventions (Конвенсияи ном)

| Объект | Конвенсия | Мисол |
|---|---|---|
| App/package folder | kebab-case, англисӣ | `customer-portal`, `api-client` |
| Component file | PascalCase | `DataTable.tsx` |
| Client component | `"use client"` дар боло; ё `*.client.tsx` | `Chessboard.client.tsx` |
| Hook | `useXxx` | `usePermission.ts` |
| Route segment | kebab-case; локал `[locale]` | `app/[locale]/projects` |
| Test | `*.test.ts(x)` | `Money.test.tsx` |

---

## 12. Edge cases & risks (Ҳолати канорӣ ва хатар)

| Ҳолат/Хатар | Таъсир | Mitigation |
|---|---|---|
| Logic дар app copy-paste (bypass package) | drift, bug | dependency rule §8, review |
| Phantom dependency (import-и бе declare) | build дар CI/prod шикаст | pnpm strict `node_modules` |
| Circular package dep | build fail/сарбории cognitive | boundary lint, layer §8 |
| `types` аз OpenAPI-и нопурра `any` | type safety гум | spectacular annotate (endpoint-catalog) |
| Turborepo cache нодуруст (stale) | build кӯҳна | cache key дуруст, `--force` дар шубҳа |
| Env secret ба client | leak | танҳо `NEXT_PUBLIC_*`, review |

---

## 13. Testing (Тестии сохтор)

- Ҳар package `*.test.ts(x)` (Vitest, Assumption) дорад; app-ҳо E2E (Playwright).
- CI (Turborepo): `type-check`, `lint` (boundary rule), `test`, `build` — incremental/cached.
- Ниг. [frontend-architecture §17](./frontend-architecture.md) ва [11-quality](../11-quality/).

---

## 14. Open questions (Саволҳои кушода)

Ниг. [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md) ва [frontend-architecture §19](./frontend-architecture.md).

- **OQ-FE-6:** Turborepo vs Nx тасдиқи ниҳоӣ; remote cache provider.
- **OQ-FE-7:** `design-system.md` ва token-и `packages/ui` (link аз §7).
- **OQ-FE-8:** оё `super-admin` дар ҳамин monorepo ё repo-и ҷудогона (security isolation)? Ҳоло: ҳамин monorepo, вале deploy/route ҷудо.
- **OQ-FE-9:** `validation` Zod чӣ қадар business-rule mirror кунад бе drift аз backend?

**Assumptions:** pnpm + Turborepo, Vitest, ESLint boundary, `workspace:*` versioning, OpenAPI type-gen.

---

## 15. Acceptance criteria (Меъёри қабул)

1. Monorepo сохтори §5-ро дорад: 4 app + 12 package (ui, api-client, auth, permissions, i18n, types, forms, validation, charts, utils, config).
2. Dependency rule §8 бо lint enforced; `apps↔apps` ва `packages→apps` вобастагӣ вуҷуд надорад; cyclic нест.
3. Ҳеҷ app мустақиман `fetch` ба backend намекунад — танҳо `api-client`.
4. `types` аз OpenAPI ҳосил мешавад; ҳамаи package ҳамонро истифода мебаранд.
5. Танҳо `NEXT_PUBLIC_*` дар client bundle; ягон secret leak нест.
6. Tooling (pnpm/turborepo) кор мекунад ё alternative-и тасдиқшуда дар [ASSUMPTIONS.md](../ASSUMPTIONS.md) навишта шудааст.
7. Наминг мувофиқи §11; ҳама ном англисӣ, UTF-8.

---

*Марбут: [frontend-architecture.md](./frontend-architecture.md) · [routes.md](./routes.md) · [modular-monolith](../04-architecture/modular-monolith.md) · [localization](../02-product/localization.md) · [DECISIONS.md](../DECISIONS.md)*
