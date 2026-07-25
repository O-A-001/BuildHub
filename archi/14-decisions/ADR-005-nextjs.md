# ADR-005 — Frontend: Next.js + TypeScript monorepo (Next.js vs Nuxt vs plain SPA)

> **Status:** Accepted · **Санаи баррасӣ:** 2026-07-25 · **Phase:** 1 (Core)
> **Регистр:** [DECISIONS.md](../DECISIONS.md) · **Ҷойгузин/иваз:** нест (active)
>
> **Эзоҳ оид ба нумератсия:** дар индекси [DECISIONS.md](../DECISIONS.md) frontend ҳамчун ADR-005-frontend-monorepo сабт шудааст; ин файл ҳамон қарор аст, вале дар доираи вазифа бо номи `ADR-005-nextjs.md`. Ихтилофи ном → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 1. Purpose (Мақсад)

Интихоби **framework ва структураи frontend** барои чор рӯи корбарии BuildHub: `web-dashboard` (кормандони ширкат), `customer-portal` (харидорон), `public-website` (каталоги оммавӣ + SEO), `super-admin` (идораи tenant-ҳо). Қарор рендеринг (SSR/CSR), забон, ва тарзи sharing-и код байни app-ҳоро муайян мекунад.

## 2. Scope (Доира)

- **Дар доира:** meta-framework, забон (TS), monorepo tooling, package-ҳои муштарак, rendering strategy.
- **Берун аз доира:** backend/API → [ADR-004](ADR-004-django-drf.md); auth-mechanism (JWT rotation) → [`08-security/authentication-security.md`](../08-security/authentication-security.md); design tokens/UI → [`09-frontend/design-system.md`](../09-frontend/design-system.md); mobile (Flutter, FUTURE) → [`13-future/`](../13-future).

## 3. Context / Actors

- **Чор аудитория, як codebase:** back-office (auth-heavy, RBAC-driven UI), портали харидор (auth сабук, phone+OTP), сайти оммавӣ (**SEO/SSR муҳим**), super-admin (internal).
- **Тим:** JS/TS-ошно; ҷустуҷӯи code reuse (UI, api-client, permissions, i18n) байни app-ҳо.
- **Талабот:** i18n TJ+RU ([`README.md`](../README.md)), responsive web, permission-driven UI ([`09-frontend/permissions-ui.md`](../09-frontend/permissions-ui.md)), type-safe API contract бо DRF/OpenAPI.
- **Actors:** frontend engineers (истеъмолкунандаи асосӣ), SEO/marketing (public-website), designer (design-system).

## 4. Decision (Қарор)

Frontend = **Next.js (App Router) + React + TypeScript** дар як **monorepo** (Turborepo + pnpm workspaces — *Assumption оид ба tool, ниг. §10*).

**Apps:**

| App | Аудитория | Rendering |
| --- | --- | --- |
| `web-dashboard` | кормандони ширкат | асосан CSR/authenticated |
| `customer-portal` | харидорон (Customer) | authenticated, сабук |
| `public-website` | оммавӣ | **SSR/SSG барои SEO** (каталоги Unit) |
| `super-admin` | идораи дохилӣ | authenticated internal |

**Packages (муштарак):** `ui`, `api-client`, `auth`, `permissions`, `i18n`, `types`, `forms`, `validation`, `charts`, `utils`, `config` — ниг. [`09-frontend/frontend-architecture.md`](../09-frontend/frontend-architecture.md).

## 5. Options considered

### Option A — Next.js + TS monorepo ✅ (интихобшуда)
- **+** SSR/SSG/ISR built-in → `public-website` SEO ва каталоги Unit-и оммавӣ табиатан мешинад.
- **+** React ecosystem калонтарин; hiring осон; design-system tooling пухта.
- **+** Monorepo → package-ҳои муштарак (`ui/permissions/i18n/types`) як бор навишта, дар 4 app истифода мешаванд; type-sharing аз OpenAPI.
- **+** Як framework ҳам SSR (public) ҳам CSR (dashboard)-ро мепӯшонад → камтар mental model.
- **−** App Router/RSC curve-и омӯзиш; over-engineering-и эҳтимолӣ агар интизом набошад.
- **−** Monorepo build/CI мураккабтар аз якчанд repo-и алоҳида.

### Option B — Nuxt (Vue) ❌
- **+** DX хуб, SSR built-in, монанд ба Next аз ҷиҳати имконот.
- **−** Vue ecosystem нисбат ба React дар минтақа/тим хурдтар; hiring мушкилтар.
- **−** React-based UI/component library-ҳо (ва аксари ERP-grade table/grid-ҳо) фаровонтаранд.
- **−** Тим React-lean; интихоби Vue reuse бо эҳтимоли mobile/react-native-и оянда камтар.

### Option C — Plain SPA (Vite + React, CSR танҳо) ❌
- **+** Оддӣтар, build сабук, backend танҳо API медиҳад.
- **−** **SEO барои `public-website` халалдор** — каталоги Unit-и оммавӣ бояд crawl/index шавад; CSR-only ин талаботро вайрон мекунад.
- **−** SSR-и дастӣ илова кардан = аз нав ихтироъ кардани он чи Next медиҳад.
- **−** Meta-tags/OG барои share-и Unit-ҳо бе SSR заиф.

### Option D — Якчанд repo-и ҷудогона (polyrepo) ❌
- **−** Дублкунии `ui/permissions/i18n/types`; drift байни app-ҳо; version-hell барои shared package-ҳо. Monorepo ин масъаларо ҳал мекунад.

## 6. Rationale · Trade-off · Risk · Alternative

- **Rationale:** як талаботи сахт (SEO-и public catalog) SSR-ро зарур мекунад, ва як талаботи дигар (4 app бо UI/permission/i18n-и муштарак) monorepo-ро зарур мекунад. Next.js + React monorepo ҳар дуро дар як ecosystem бо hiring-и осон мепӯшонад.
- **Trade-off:** мураккабии monorepo (Turborepo/pnpm, CI caching) ба ивази code-reuse ва якдастӣ; App Router curve ба ивази SSR/SSG-и омода.
- **Risk:**
  - *R1 — RSC/App Router misuse:* server/client boundary нодуруст. **Mitigation:** convention дар [`09-frontend/app-structure.md`](../09-frontend/app-structure.md) + review.
  - *R2 — Type drift бо backend:* **Mitigation:** `types`/`api-client` аз drf-spectacular OpenAPI generate шавад ([ADR-004](ADR-004-django-drf.md)).
  - *R3 — Monorepo CI сусттар:* **Mitigation:** Turborepo remote cache, affected-only build.
  - *R4 — Bundle bloat дар dashboard:* **Mitigation:** code-splitting, lazy route, permission-gated chunk.
- **Alternative-и оянда:** `public-website`-ро ба SSG-и тозаи static export ҷудо кардан мумкин, агар dynamic камтар шавад. Mobile → Flutter (алоҳида, FUTURE, [`13-future/`](../13-future)) — на ба ин monorepo часпонда мешавад.

## 7. Consequences

- **Мусбат:** shared package-ҳо drift-ро кам мекунанд; SSR SEO-ро таъмин мекунад; type-safe contract бо backend.
- **Манфӣ:** setup/CI-и monorepo сармоягузории аввалия талаб мекунад; интизоми server/client boundary зарур.
- **Ҳатмӣ мешавад:** Node LTS, Next.js (App Router), React, TS, Turborepo+pnpm дар frontend ([`10-infrastructure/`](../10-infrastructure)).

## 8. Security notes

- JWT access+refresh дар client; refresh rotation ва device/session mgmt ([`08-security/authentication-security.md`](../08-security/authentication-security.md)). **Assumption:** refresh token дар httpOnly cookie, на localStorage — барои XSS-mitigation ([OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)).
- `permissions` package = client-side UI-gating **танҳо**; authorization-и ҳақиқӣ ҳамеша server-side ([`08-security/authorization-security.md`](../08-security/authorization-security.md)). UI hiding ≠ security boundary.
- `public-website` бе auth; каталог танҳо field-ҳои оммавии Unit-ро нишон медиҳад — озуки private data манъ ([`08-security/data-protection.md`](../08-security/data-protection.md)).

## 9. Testing / Acceptance

- **Testing:** component test (Vitest/RTL — *Assumption*), e2e (Playwright), i18n snapshot TJ/RU, a11y ([`09-frontend/accessibility.md`](../09-frontend/accessibility.md)).
- **Acceptance:**
  1. Ҳар 4 app аз як monorepo build мешаванд ва ҳадди ақал 3 shared package-ро истифода мебаранд.
  2. `public-website` каталоги Unit-ро SSR/SSG мекунад ва meta/OG-tag-и дуруст дорад.
  3. `types`/`api-client` аз OpenAPI-и backend generate шуда, TS-и type-safe медиҳад.
  4. `web-dashboard` UI-ро аз рӯи permission-ҳои [`02-product/permissions-matrix.md`](../02-product/permissions-matrix.md) gate мекунад.
  5. Забонҳои TJ ва RU дар ҳар app сохта мешаванд.

## 10. Open questions

- Monorepo tool: Turborepo vs Nx — **Assumption:** Turborepo+pnpm; тасдиқ → [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- State management (Zustand/Redux/React Query) → [`09-frontend/state-management.md`](../09-frontend/state-management.md).
- Refresh-token storage (cookie vs memory) — security decision боз аст.

## Related

[ADR-004 — Django + DRF](ADR-004-django-drf.md) · [ADR-006 — Object storage](ADR-006-object-storage.md) · [`09-frontend/frontend-architecture.md`](../09-frontend/frontend-architecture.md) · [`09-frontend/app-structure.md`](../09-frontend/app-structure.md) · [`09-frontend/permissions-ui.md`](../09-frontend/permissions-ui.md) · [DECISIONS.md](../DECISIONS.md)
