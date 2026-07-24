# BuildHub — Frontend Architecture (Меъмории Frontend)

> **Frontend-документ (source of truth барои архитектураи frontend).** Забон: тоҷикӣ (кириллӣ); истилоҳи техникӣ — англисӣ; русӣ дар қавс ҷое ки фоиданок аст.
> Ин ҳуҷҷат **чӣ гуна frontend сохта мешавад** — Next.js monorepo, App Router, rendering (SSR/CSR), data-fetching, state, auth, i18n, error/loading-ро муайян мекунад.
> Сохтори физикии monorepo → [app-structure.md](./app-structure.md) · Route-ҳо ва navigation → [routes.md](./routes.md).
> Марбут: [DECISIONS.md](../DECISIONS.md) · [GLOSSARY.md](../GLOSSARY.md) · [ASSUMPTIONS.md](../ASSUMPTIONS.md) · [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md)
> API: [api-principles](../06-api/api-principles.md) · [authentication](../06-api/authentication.md) · [authorization](../06-api/authorization.md) · [errors](../06-api/errors.md) · [pagination-filtering](../06-api/pagination-filtering.md) · [idempotency](../06-api/idempotency.md) · [websocket-events](../06-api/websocket-events.md)
> Product: [permissions-matrix](../02-product/permissions-matrix.md) · [user-roles](../02-product/user-roles.md) · [localization](../02-product/localization.md)

---

## 1. Purpose (Мақсад)

Муайян кардани **меъмории ягонаи frontend** барои ҳамаи client-application-ҳои BuildHub, то developer донад:

- Кадом framework/render-strategy ва **чаро** (rationale) истифода мешавад.
- Data чӣ тавр аз API гирифта мешавад (`api-client`), server-state vs client-state куҷо нигоҳ дошта мешавад.
- Auth (JWT access/refresh) дар browser чӣ тавр идора мешавад — бехатар.
- Error, loading, empty, offline чӣ тавр ба таври ягона нишон дода мешаванд.
- i18n (`tg`/`ru`) чӣ тавр ба App Router васл мешавад.

Ин **на** каталоги компонентҳо (design-system) ва **на** рӯйхати route-ҳост — онҳо ҳуҷҷатҳои ҷудогонаанд (ниг. §2).

---

## 2. Scope (Ҳудуд)

**Дар доира:**
- Framework, rendering model, folder/rendering boundaries (server vs client component).
- `api-client`, data-fetching ва caching дар frontend, error/retry.
- Auth token storage ва refresh flow дар browser.
- State management (server-state + client-state), form-state.
- i18n integration, error/loading UX, feature-flag/permission-gating дар UI.

**Берун аз доира (link):**
- Physical monorepo layout, tooling (pnpm/turborepo) → [app-structure.md](./app-structure.md).
- Route tree, layout, menu, protected route → [routes.md](./routes.md).
- Component library / tokens → `design-system.md` *(Open Question OQ-FE-1: ҳанӯз навишта нашуда — ниг. §19)*.
- Backend rendering, WebSocket server → [realtime-architecture](../04-architecture/realtime-architecture.md).
- Permission-ҳои дақиқ (Role × Permission) → [permissions-matrix](../02-product/permissions-matrix.md).

---

## 3. Actors (Актёрон / истифодабарандагони frontend)

| App | Аудитория | Auth | Асосӣ рендер |
|---|---|---|---|
| `web-dashboard` | Staff (корманди Company) — sales, finance, admin | JWT (email/username+password, +TOTP) | Аксаран CSR/authenticated SSR |
| `customer-portal` | Customer (харидор) | JWT (phone+OTP) | Authenticated, аксаран CSR |
| `public-website` | Меҳмон (аноним), lead | Бе auth (read-only) | **SSR/SSG** (SEO муҳим) |
| `super-admin` | Platform staff (super_admin/support) | JWT + TOTP **ҳатмӣ** | CSR (internal tool) |

Тафсилот дар [user-roles](../02-product/user-roles.md).

---

## 4. Definitions (Таърифҳо)

| Истилоҳ | Маъно |
|---|---|
| **App Router** | Модели routing-и Next.js бо папкаи `app/`, layout-ҳои nested, Server Components пешфарз. |
| **RSC (React Server Component)** | Компоненте ки танҳо дар server render мешавад, JS-и он ба client намеравад. |
| **Client Component** | Компонент бо `"use client"` — interactivity, hooks, browser API. |
| **Server-state** | Дода аз API (source of truth дар backend) — cache-шаванда, stale-шаванда. |
| **Client-state** | Ҳолати танҳо-UI (modal open, tab, filter draft) — дар backend нест. |
| **api-client** | Package-и ягонаи typed HTTP client (`packages/api-client`). |
| **BFF** | Backend-for-Frontend; ин ҷо = Next.js Route Handler-ҳо ҳамчун thin proxy (ниг. §7.4). |

---

## 5. Business rules / Architectural rules (Қоидаҳо)

1. **Як монорепо** барои ҳамаи app-ҳо; логикаи муштарак танҳо тавассути `packages/*`, **на** copy-paste (ниг. [app-structure.md](./app-structure.md)).
2. **Ҳеҷ app** мустақиман ба backend URL/ORM даст намезанад — танҳо тавассути `packages/api-client` ки контракти [endpoint-catalog](../06-api/endpoint-catalog.md)-ро риоя мекунад.
3. **Типҳо аз як манбаъ** — `packages/types` аз OpenAPI (drf-spectacular) ҳосил мешавад; frontend типро дастӣ такрор намекунад (ниг. §7.2).
4. **Permission-gating дар UI** ҳамеша **cosmetic** аст, на security boundary — санҷиши воқеӣ дар backend. UI танҳо элементи бе-permission-ро пинҳон мекунад (ниг. §8).
5. **Multi-tenant** — company контекст аз JWT/`Membership` меояд, frontend `company_id`-ро дастӣ ба query намегузорад; backend scope мекунад (ниг. [data-isolation](../04-architecture/data-isolation.md)).
6. **Money** ҳамеша ҳамчун string/Decimal аз API меояд ва бо currency формат мешавад; frontend **float арифметика** барои пул намекунад (ниг. [localization](../02-product/localization.md)).

---

## 6. Framework & rendering decisions (Қарорҳо бо rationale)

### 6.1. Next.js + React + TypeScript, App Router

**Қарор:** Next.js (App Router) + React + TypeScript барои ҳамаи чор app дар як monorepo.

- **Rationale:** SSR/SSG барои `public-website` (SEO-и каталоги оммавӣ ҳаётан муҳим), як framework барои ҳамаи app-ҳо (як skillset, як build-pipeline), React-ecosystem калон, App Router → nested layout + streaming + RSC ки payload-и JS-ро кам мекунад.
- **Trade-off:** App Router (RSC + server/client boundary) омӯзиши бештар талаб мекунад; баъзе library-ҳои client-only ба `"use client"` эҳтиёҷ доранд.
- **Risk:** Тими нав метавонад server/client boundary-ро нодуруст гузорад → bundle калон ё "hydration mismatch". Mitigation: lint-rule + convention (§6.3), review.
- **Alternative рад шуда:** (a) Pages Router — оддтар, вале RSC/streaming нест, layout-и nested заиф; (b) SPA-и холис (Vite+React) — SEO барои public-website заиф, بايد جداگона SSR илова кунем; (c) Remix — ecosystem/hosting камтар шинос дар минтақа. App Router тавозуни SEO + DX-ро медиҳад.

*Ин қарор бо [DECISIONS.md](../DECISIONS.md) (Frontend: Next.js+React+TS monorepo) мувофиқ аст.*

### 6.2. Rendering strategy ба ҳар app

| App | Стратегия | Чаро |
|---|---|---|
| `public-website` | **SSG + ISR** (каталог, unit-ҳо), SSR барои саҳифаи динамикӣ | SEO, кэш дар edge, тағйироти нарх бо revalidate |
| `web-dashboard` | Authenticated **SSR shell + CSR** дохил | Дода per-user, SEO лозим нест, interactivity баланд |
| `customer-portal` | Ҳамон, аксаран CSR баъди login | Дода махфӣ, per-customer |
| `super-admin` | **CSR** (client-heavy internal tool) | SEO нест, dev-speed |

- **ISR (Incremental Static Regeneration)** барои каталоги оммавӣ: саҳифа static, вале бо `revalidate` (Assumption: 60–300s) нав мешавад → нарх/статуси unit нисбатан тоза, бе rebuild-и пурра. *Open Question OQ-FE-2: интервали дақиқ + on-demand revalidate ҳангоми тағйири нарх.*
- **Trade-off SSG:** дода метавонад то revalidate stale бошад — барои `public-website` қобили қабул (unit "Sold" метавонад чанд дақиқа дертар нишон дода шавад); барои dashboard **нест**, бинобар ин dashboard SSR/CSR authenticated.

### 6.3. Server vs Client component boundary (convention)

- **Пешфарз = Server Component.** `"use client"`-ро танҳо ҳангоми зарурат (state, effect, event handler, browser API) илова кун.
- Data-fetching-и public/read → дар Server Component (fetch дар server, бе токен-и корбар).
- Data-fetching-и authenticated per-user → дар Client Component бо `api-client` + server-state library (§7.3), то токени корбар ба server-и Next нарасад ба таври нолозим (ниг. §9 Auth trade-off).
- **Convention:** `page.tsx` = server (layout/data compose); interactivity ба `*.client.tsx` ё компоненти алоҳида бо `"use client"` бароварда мешавад.

---

## 7. Data layer — api-client & fetching (Қабати дода)

### 7.1. `packages/api-client`

Як typed client ки:
- Base URL, `/api/v1/` prefix, version-ро идора мекунад.
- Header-ҳои стандартиро мегузорад: `Authorization: Bearer …`, `Accept-Language` (аз i18n), `Idempotency-Key` барои unsafe repeatable ops (ниг. [idempotency](../06-api/idempotency.md)).
- **Unified error envelope**-ро (ниг. [errors](../06-api/errors.md)) ба типи `ApiError` табдил медиҳад (code, message, field errors).
- Pagination/filtering-ро мувофиқи [pagination-filtering](../06-api/pagination-filtering.md) ба параметр табдил медиҳад.
- Refresh/rotation-ро transparent идора мекунад (§9).

```ts
// намунаи shape (на коди production)
const res = await api.units.list({ projectId, status: "available", page: 2 });
// res: { data: Unit[]; page: { next, prev, total } }
// хатогӣ → throw ApiError { code: "validation_error", fields: {...} }
```

### 7.2. Type generation (contract-first)

- Backend `drf-spectacular` → OpenAPI schema.
- `packages/types` типро аз OpenAPI ҳосил мекунад (Assumption: `openapi-typescript` дар CI).
- `api-client` ин типро истифода мебарад → agar backend contract тағйир ёбад, `tsc` дар CI шикаст мехӯрад (compile-time safety).
- **Rationale:** як манбаи ҳақиқат барои shape; drift байни BE/FE зуд ошкор мешавад.
- **Risk:** OpenApi-и нопурра → типи `any`. Mitigation: spectacular-ро пурра annotate кардан (мутобиқи [endpoint-catalog](../06-api/endpoint-catalog.md)).

### 7.3. Server-state (дода аз API)

- **Library:** TanStack Query (React Query). *(Assumption — дар [ASSUMPTIONS.md](../ASSUMPTIONS.md) сабт; alternative: SWR.)*
- Идора мекунад: caching, background refetch, stale-time, retry, pagination/infinite, optimistic update, invalidation.
- **Query key convention:** `[domain, entity, params]` — масалан `["units","list",{projectId,status}]`. Invalidation баъди mutation бо key prefix.
- **Rationale:** server-state ≠ client-state; онро мисли local state идора кардан → bug (stale, duplicate fetch). React Query cache/dedupe/refetch медиҳад.
- **Optimistic locking:** барои booking/stock backend `row_version` истифода мекунад (ниг. [concurrency](../06-api/concurrency.md)); frontend `row_version`-ро дар mutation мефиристад ва хатои `409 conflict`-ро идора мекунад (§12).

### 7.4. Route Handlers as thin BFF (ихтиёрӣ)

- Barъе оператсияҳо (масалан set httpOnly cookie ҳангоми login, revalidate-и public catalog) тавассути Next.js Route Handler (`app/api/*`) ҳамчун **thin proxy** ба backend мераванд.
- **Не** business logic ин ҷо; фақат cookie/session ва edge-cache concern.
- *Open Question OQ-FE-3: оё токен дар httpOnly cookie (BFF) ё дар memory (§9)? Ду вариант trade-off доранд.*

---

## 8. State management — server vs client (Идораи ҳолат)

| Навъ | Мисол | Ҳал | Куҷо |
|---|---|---|---|
| **Server-state** | рӯйхати unit, booking, payment | TanStack Query | cache-и query |
| **Client/UI-state** | modal open, tab фаъол, filter draft, sidebar collapsed | `useState`/`useReducer`, Zustand барои global-и сабук | component / small store |
| **Form-state** | booking form, contract form | React Hook Form (`packages/forms`) + Zod (`packages/validation`) | форма |
| **Auth-state** | user, roles, permissions, company | `packages/auth` context | provider (§9) |
| **URL-state** | filter/sort/page, tab роутшаванда | `searchParams` (App Router) | URL |

- **Қоида:** дода ки дар backend source-of-truth дорад → server-state (React Query), **на** global store. Global store (Zustand) танҳо барои client-only cross-component UI.
- **Rationale:** камтар "single global store" (Redux-style) → камтар boilerplate, камтар stale bug. **Trade-off:** ду модели ҳолат (query + local) — developer бояд донад кадомро истифода барад; ин convention дар §8 ҳал мешавад.
- **Alternative рад шуда:** Redux Toolkit барои ҳама чиз — verbose, server-state-ро бад идора мекунад (баъд ҳам React Query лозим). Ин ҷо танҳо ҷое ки лозим аст store истифода мешавад.

**Permission-gating дар UI:**
- `packages/permissions` hook: `usePermission("booking.create")`, `useScope(...)`.
- Компонент `<Can permission="discount.approve">…</Can>` элементро conditionally нишон медиҳад.
- **Cosmetic only** — backend ҳамеша аз нав месанҷад (ниг. [authorization](../06-api/authorization.md)). Пинҳон кардани button ≠ амният.

---

## 9. Auth in the browser (Аутентификатсия дар frontend)

Ниг. манбаи ҳақиқат: [authentication](../06-api/authentication.md). Ин ҷо танҳо ҷанбаи frontend.

- **Login:** `web-dashboard`/`super-admin` — email/username+password (+TOTP challenge). `customer-portal` — phone+OTP. `public-website` — бе login.
- **Token storage (қарор):**
  - **Access token** — дар **memory** (JS variable дар `packages/auth`), **на** `localStorage`.
  - **Refresh token** — дар **httpOnly, Secure, SameSite cookie** ки тавассути Route Handler (§7.4) гузошта мешавад.
  - **Rationale:** access дар memory → XSS наметавонад аз localStorage дузд кунад; refresh дар httpOnly cookie → JS онро намебинад. Ин баланси стандартии OWASP.
  - **Trade-off:** access дар memory ҳангоми refresh-и tab гум мешавад → app ҳангоми bootstrap бо refresh cookie access-и навро мегирад (silent re-auth).
  - **Risk:** CSRF барои cookie — mitigation: `SameSite=Strict/Lax` + CSRF token барои unsafe, ё refresh танҳо тавассути POST-и BFF. *Open Question OQ-FE-3.*
- **Refresh rotation:** `api-client` ҳангоми `401` як бор refresh мекунад (single-flight — фақат як refresh дар як вақт, дигар request-ҳо интизор), token нав мегирад, request-ро такрор мекунад. Reuse detection дар backend (ниг. [authentication](../06-api/authentication.md)).
- **Logout:** access-ро аз memory пок мекунад, refresh cookie-ро backend blacklist/clear мекунад.
- **Session/device:** UI-и "Устройства/сессияҳо" аз endpoint-и session мехонад (ниг. authentication.md).
- **Route protection:** ниг. [routes.md](./routes.md) §protected routes — middleware + client guard.

---

## 10. Permissions & API (интерфейс бо backend)

- Ҳамаи request тавассути `api-client` → `/api/v1/…` (ниг. [endpoint-catalog](../06-api/endpoint-catalog.md)).
- Header-ҳо: `Authorization`, `Accept-Language`, `Idempotency-Key` (POST-и takroršavanda), `If-Match`/`row_version` барои optimistic locking.
- Error envelope ягона → `ApiError` (§12).
- Permission-ҳо аз `/me` (user, roles, permissions, scope, company) ҳангоми bootstrap бор мешаванд ва дар `packages/auth`/`permissions` cache мешаванд.

---

## 11. Events / Realtime (WebSocket)

- Django Channels + Redis (ниг. [realtime-architecture](../04-architecture/realtime-architecture.md), [websocket-events](../06-api/websocket-events.md)).
- Frontend: `packages/api-client` (ё зермодули `realtime`) як WS connection бо JWT боз мекунад; event-ҳо (масалан `unit.status_changed`, `booking.expired`, `notification.created`) React Query cache-ро **invalidate** мекунанд ё toast нишон медиҳанд.
- **Chessboard (шахматка)** live-update мегирад: агар unit "Booked" шавад, ячейка бе refresh нав мешавад.
- **Reconnect:** exponential backoff; ҳангоми reconnect query-ҳои марбут refetch мешаванд (то gap-и event пур шавад).
- **Trade-off:** WS state идора кардан мушкил — бинобар ин WS танҳо **сигнал** аст (invalidate), source-of-truth ҳамеша REST refetch.

---

## 12. Error, loading, empty & offline UX

- **Loading:** App Router `loading.tsx` (route-level skeleton) + React Query `isLoading` (component-level skeleton). Skeleton аз `packages/ui`.
- **Error:** App Router `error.tsx` (error boundary per segment) барои render error; `ApiError` барои backend error.
  - `validation_error` → field error дар форма (React Hook Form `setError`).
  - `403 forbidden` → саҳифаи "Дастрасӣ нест".
  - `404` → `not-found.tsx`.
  - `409 conflict` (optimistic lock) → "Дода тағйир ёфт, аз нав бор кунед" + refetch.
  - `5x` / network → toast + retry (React Query retry policy).
- **Empty state:** компоненти `<EmptyState>` аз `packages/ui` (масалан "Ягон lead нест").
- **Offline:** банер + read аз cache; mutation-и offline **дастгирӣ намешавад** дар MVP (Assumption) — ниг. [OPEN_QUESTIONS](../OPEN_QUESTIONS.md).
- Ҳамаи матн аз i18n (§13), **не** hardcoded.

---

## 13. i18n (Маҳаллисозӣ)

Source of truth: [localization](../02-product/localization.md). Frontend package: `packages/i18n`.

- Забонҳо: **`tg`** (default, кириллӣ), **`ru`**. `en` — сохтор омода, тарҷума future.
- **App Router integration:** locale segment `/[locale]/…` (масалан `/tg/projects`, `/ru/projects`); `middleware.ts` locale-ро аз URL/cookie/`Accept-Language` муайян мекунад ва redirect/rewrite мекунад.
- Translation key дар `packages/i18n` (namespace ба domain: `crm.*`, `sales.*`, `common.*`). Fallback: `ru` → `tg` мувофиқи localization.md.
- **Format:** сана/вақт (`Asia/Dushanbe`, UTC+5), рақам, валюта (TJS default, USD) тавассути `Intl` + helper-и `packages/i18n`. Money-ро backend ҳамчун string медиҳад; frontend танҳо формат мекунад.
- `Accept-Language` header аз locale-и ҷорӣ ба `api-client` дода мешавад → error/notification-и backend бо забони дуруст меоянд.
- **Trade-off:** locale дар URL (SEO + shareable) vs cookie-only. URL-locale интихоб шуд барои `public-website` (SEO); dashboard ҳам ҳамин конвенсия барои якрангӣ.

---

## 14. Security (Амният frontend)

- **XSS:** React auto-escape; `dangerouslySetInnerHTML` манъ (lint-rule), ба ҷуз sanitized content. CSP header аз Next.
- **Token:** access дар memory, refresh дар httpOnly cookie (§9). Ҳеҷ токен дар `localStorage`.
- **Authorization** ҳамеша server-side; UI-gating cosmetic (§8, §5.4).
- **Tenant isolation:** frontend `company_id`-ро дастӣ намегузорад; cross-tenant дар backend манъ (ниг. [data-isolation](../04-architecture/data-isolation.md), [threat-model](../08-security/threat-model.md)).
- **Signed URL барои файл:** frontend файлро мустақим ба private bucket намегузорад — authorization → signed URL аз backend, баъд upload/download (ниг. [file-storage](../04-architecture/file-storage.md)).
- **Env/secret:** ҳеҷ secret дар client bundle; танҳо `NEXT_PUBLIC_*` (public config). Тафсилот дар [app-structure.md](./app-structure.md) (`packages/config`).
- Ниг. пурра: [../08-security/](../08-security/) (threat-model).

---

## 15. Audit (frontend ҷанба)

- Frontend audit **намесозад** — audit_log дар backend append-only сохта мешавад (ниг. [DECISIONS.md](../DECISIONS.md) Audit).
- Frontend `request_id`-ро (аз response header) барои correlation дар error-report/log нигоҳ медорад ва ҳангоми хатогӣ нишон медиҳад ("Код: …") то support пайгирӣ кунад.
- `reason`-и корбар (масалан ҳангоми discount approval/сторно) frontend ҷамъ мекунад ва ба API мефиристад → backend онро ба audit сабт мекунад.

---

## 16. Performance (Кориён)

- **RSC + streaming:** JS-и client кам, first paint зуд.
- **Code-splitting:** per-route (App Router автоматӣ) + dynamic import барои chart/heavy (`packages/charts`).
- **Server-state cache:** React Query dedupe/stale → камтар request.
- **ISR/edge cache** барои `public-website` (§6.2).
- **Image:** `next/image` (optimization, lazy).
- **Bundle budget (Assumption):** initial JS < ~200KB gz per app; monitor бо CI. *Open Question OQ-FE-4: budget-и дақиқ.*
- **Chessboard (калон):** virtualization (масалан table-и садҳо unit) — render танҳо ячейкаи намоён.

---

## 17. Testing (Тестӣ)

| Сатҳ | Абзор (Assumption) | Ҳадаф |
|---|---|---|
| Unit/component | Vitest + React Testing Library | компонент, hook, formatter |
| Contract | тип аз OpenAPI + MSW mock | api-client ба contract мувофиқ |
| E2E | Playwright | login, booking flow, chessboard |
| a11y | axe (дар E2E) | контраст, keyboard, ARIA |
| i18n | snapshot-и key нопурра | ягон key гумшуда нест |

- MSW (Mock Service Worker) response-и API-ро mock мекунад мувофиқи [errors](../06-api/errors.md) envelope.
- CI: `tsc` (type), lint (boundary rule), test. Ниг. [11-quality](../11-quality/).

---

## 18. Risks (Хатарҳо)

| Хатар | Таъсир | Mitigation |
|---|---|---|
| Server/client boundary нодуруст | bundle калон, hydration bug | convention §6.3, lint, review |
| Auth token дар storage-и нобехатар | XSS token theft | memory+httpOnly cookie (§9) |
| BE↔FE type drift | runtime bug | OpenAPI type-gen, `tsc` дар CI (§7.2) |
| UI-gating ҳамчун "амният" | dev backend check-ро фаромӯш мекунад | қоидаи §5.4, security review |
| SSG stale барои каталог | нархи кӯҳна нишон | ISR + on-demand revalidate (OQ-FE-2) |
| WS state divergence | UI ноҳамоҳанг | WS = signal only, REST source-of-truth (§11) |
| Monorepo build кунд | dev-speed паст | turborepo cache (ниг. app-structure) |

---

## 19. Open questions (Саволҳои кушода)

Ниг. манбаи умумӣ: [OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

- **OQ-FE-1:** `design-system.md` (token, component catalog, theming) — ҳанӯз навишта нашуда; `packages/ui` бояд ба он такя кунад.
- **OQ-FE-2:** ISR revalidate interval + on-demand revalidate ҳангоми тағйири нарх/статуси unit.
- **OQ-FE-3:** Access/refresh token — httpOnly cookie (BFF) vs memory+cookie; CSRF strategy.
- **OQ-FE-4:** Bundle-size budget-и дақиқ per app.
- **OQ-FE-5:** State library-и client-global (Zustand) тасдиқ ё Context-only.

**Assumptions** (дар [ASSUMPTIONS.md](../ASSUMPTIONS.md)): TanStack Query, React Hook Form + Zod, Playwright/Vitest, pnpm+turborepo (ниг. [app-structure.md](./app-structure.md)), URL-locale, ISR 60–300s, offline mutation берун аз MVP.

---

## 20. Acceptance criteria (Меъёри қабул)

Меъмории frontend қабулшуда ҳисобида мешавад, агар:

1. Ҳар чор app дар як monorepo build мешавад ва логикаи муштарак танҳо аз `packages/*` меояд (ниг. [app-structure.md](./app-structure.md)).
2. Ҳеҷ app мустақиман `fetch` ба backend намекунад — танҳо `api-client`; тип аз OpenAPI ҳосил мешавад ва `tsc` drift-ро мегирад.
3. Access token дар `localStorage` **нест**; refresh дар httpOnly cookie; refresh single-flight кор мекунад.
4. Public catalog SSR/SSG (SEO), dashboard/portal authenticated CSR/SSR — мувофиқи §6.2.
5. Server-state (React Query) ва client-state ҷудо; permission-gating дар UI cosmetic ва backend аз нав месанҷад.
6. i18n `tg`/`ru` тавассути locale-segment кор мекунад; матни hardcoded нест; money аз API string формат мешавад.
7. Error/loading/empty/409-conflict ба таври ягона идора мешаванд (§12).
8. Ҳамаи қарорҳо rationale/trade-off/risk/alternative доранд ва бо [DECISIONS.md](../DECISIONS.md) мухолиф нестанд.

---

*Марбут: [app-structure.md](./app-structure.md) · [routes.md](./routes.md) · [api-principles](../06-api/api-principles.md) · [authentication](../06-api/authentication.md) · [localization](../02-product/localization.md) · [realtime-architecture](../04-architecture/realtime-architecture.md)*
