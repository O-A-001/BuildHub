# BuildHub — Responsive Strategy (стратегияи мутобиқшавӣ)

> Front-end = Next.js + React + TS monorepo (web-dashboard, customer-portal, public-website, super-admin). Mobile-и native (Flutter) = **future** (ниг. [../13-future](../13-future)). MVP = **responsive web** барои desktop + tablet + mobile browser.
> Марбут: [screens-catalog.md](./screens-catalog.md) · [chessboard-ui.md](./chessboard-ui.md) · [accessibility.md](./accessibility.md).

---

## 1. Purpose

Муайян кардани **breakpoint-ҳо**, стратегияи layout ва рафтори мушаххас барои корбарони **mobile-web** (foreman дар майдони сохтмон, sales agent дар роҳ), шабакаи суст, **ҷадвалҳои калон** (chessboard, chessboard-like grid), ва омодагӣ ба **offline (future)**.

---

## 2. Scope

**Дар доира:** breakpoint-ҳо, mobile-first нӯҳа, adaptive навигатсия, ҷадвали калон дар экрани хурд, slow-network UX, image/asset strategy, offline-friendly future hooks.
**Берун:** design-system-и пиксел ба пиксел, компонентҳои алоҳида (ниг. Figma/UI package), a11y (→ [accessibility.md](./accessibility.md)).

---

## 3. Actors & devices

| Actor | Дастгоҳи асосӣ | Контекст |
|---|---|---|
| Owner/Admin/Finance | Desktop (≥1280) | офис, ҷадвал/ҳисобот |
| Sales Manager/Agent | Laptop + **mobile browser** | нишаст бо мизоҷ, дар роҳ |
| Foreman/Contractor | **Mobile browser** (Android arzon), tablet | майдони сохтмон, интернети суст |
| Project Manager | Tablet/Laptop | назорати пешрафт |
| Customer | **Mobile browser** аксаран | portal — тамошои Unit/пардохт |

> **Assumption:** аудиторияи асосии mid-management = Android mid-range + 3G/4G ноустувор (бозори Тоҷикистон). → [../ASSUMPTIONS.md](../ASSUMPTIONS.md).

---

## 4. Definitions

- **Breakpoint** — ҳадди width-и CSS ки layout иваз мешавад.
- **Mobile-first** — CSS-и асосӣ барои хурдтарин экран, `min-width` media query болотар илова мекунад.
- **Container query** — layout аз рӯи бари **контейнер**, на viewport (барои компоненти дубора истифодашаванда).

---

## 5. Business rules / Breakpoints

| Token | Мин width | Дастгоҳ | Layout асосӣ |
|---|---|---|---|
| `xs` | 0 | телефони хурд | 1 сутун, bottom-nav, drawer |
| `sm` | 480 | телефони калон | 1 сутун, зичии бештар |
| `md` | 768 | tablet portrait | 2 сутун, sidebar collapsible |
| `lg` | 1024 | tablet landscape / laptop | sidebar доимӣ, ҷадвали пурра |
| `xl` | 1280 | desktop | multi-pane, chessboard пурра |
| `2xl` | 1536 | monitor калон | max-width контент, whitespace |

**Қоидаҳо:**
1. **BR-1 — Mobile-first CSS.** Base = `xs`; `min-width` барои калонтар. Ҳеҷ `max-width`-only каскади асосӣ.
2. **BR-2 — Ягона манбаи token.** Breakpoint-ҳо дар `packages/config` (ё `packages/ui` theme) — Tailwind/CSS var. Такрор дар компонент манъ.
3. **BR-3 — Navigation adaptive:** `≥lg` → sidebar доимӣ; `md` → collapsible; `<md` → bottom-nav (3–5 амали асосӣ) + drawer барои боқӣ.
4. **BR-4 — Touch target ≥ 44×44px** дар `<md` (ниг. [accessibility.md](./accessibility.md)).
5. **BR-5 — Container query** барои компонентҳои дар panel-и гуногунбар (масалан card дар dashboard vs sidebar).

> **Rationale:** mobile-first + token ягона → як codebase барои ҳама device, кам drift.
> **Trade-off:** ҷадвалҳои зич (chessboard, chessboard board) дар mobile мушкил → ҳалли махсус (§7, [chessboard-ui.md](./chessboard-ui.md)).
> **Risk:** breakpoint-и зиёд → нигоҳдорӣ душвор. Mitigation: 6 token стандартӣ, бе ад-хок.
> **Alternative (рад):** app-и алоҳидаи mobile дар MVP — сарбории дукарата; Flutter ба future монд.

---

## 6. Layout patterns per app

| App | Desktop | Mobile web |
|---|---|---|
| web-dashboard | sidebar + top-bar + content, multi-pane | bottom-nav + drawer, single pane, stacked cards |
| customer-portal | 2 сутун | single column, mobile-first (аудитория аксаран телефон) |
| public-website | full responsive marketing | mobile-first, LCP-optimized |
| super-admin | data-dense desktop | маҳдуд (desktop-primary; mobile read-only) |

---

## 7. Ҷадвалҳои калон (big tables & chessboard)

Ҷадвали калон = chessboard, CRM board, endpoint-list, payment schedule, warehouse stock.

| Техника | Кай | Тавзеҳ |
|---|---|---|
| **Horizontal scroll + sticky сутуни аввал** | ҷадвали васеъ дар `<lg` | сутуни идентификатсия sticky, боқӣ scroll |
| **Column priority (progressive disclosure)** | mobile | танҳо 2–3 сутуни муҳим; боқӣ дар "детал" |
| **Card view fallback** | `<sm` барои list-ҳо | ҳар сатр → card |
| **Virtualization** | >~100 сатр/катак | row/grid virtualization (ниг. [chessboard-ui.md §7](./chessboard-ui.md)) |
| **Chessboard = pan/zoom** | mobile | grid-и building×floor scroll ду тараф + zoom, на "responsive reflow" |

> **Rationale:** chessboard моҳиятан 2D grid аст — reflow ба 1 сутун маъно надорад; pan/zoom+virtualization табиист.
> **Trade-off:** pan/zoom дар mobile omӯзиш мехоҳад → hint/legend доимӣ.
> Тафсилот → [chessboard-ui.md](./chessboard-ui.md).

---

## 8. Slow-network UX

**Assumption:** 3G/4G ноустувор, latency баланд, дохилшавии қатъшаванда.

| Техника | Тавсиф |
|---|---|
| **Skeleton + optimistic UI** | фаврӣ feedback; mutation-ҳо optimistic (rollback дар хато) |
| **Route-based code splitting** | Next.js — bundle хурд per route |
| **Server-side rendering / streaming** | public-website + portal LCP; dashboard = mostly CSR бо prefetch |
| **Image optimization** | `next/image`, AVIF/WebP, lazy, responsive `srcset`; Unit-photo аз S3/MinIO бо signed URL (→ [../04-architecture/file-storage.md](../04-architecture/file-storage.md)) |
| **Pagination + cursor** | ҳеҷ list-и беохир; ниг. [../06-api/pagination-filtering.md](../06-api/pagination-filtering.md) |
| **Debounce/throttle** | ҷустуҷӯ ва filter |
| **HTTP cache + SWR/stale-while-revalidate** | data-и камтағйир (project list, catalog) |
| **Retry бо backoff** | request-и ноком; idempotent бо Idempotency-Key (→ [../06-api/idempotency.md](../06-api/idempotency.md)) |
| **Offline banner** | ҳангоми қатъи шабака → banner + queue (future §10) |
| **Bundle budget** | JS-и аввалия < ~200KB gzip per route (Open Question §19) |

> **Risk:** optimistic UI + шабакаи бад → ҳолати номувофиқ. Mitigation: rollback возеҳ + toast, row_version барои conflict (→ [../06-api/concurrency.md](../06-api/concurrency.md)).

---

## 9. Foreman / field-mode

Foreman дар майдон: дасти ифлос, офтоб, интернети суст.

- **Bottom-nav** бо 3–4 амали асосӣ (пешрафт, вазифа, акс).
- **Large touch target**, contrast баланд (→ [accessibility.md](./accessibility.md)).
- **Photo upload** бо compression дар client пеш аз upload (шабака сарфа).
- **Read-first**: маълумоти охирин cache; амали mutating queue агар offline (future).

---

## 10. Offline-friendly (FUTURE)

**НЕ дар MVP.** Ҳозир танҳо **hook**-ҳои архитектурӣ гузошта мешаванд то future-и Flutter/PWA осон шавад:

- API idempotent (Idempotency-Key) → retry/replay бехатар.
- Mutation-ҳо ҳамчун **command** (payload + client_id) сохта мешаванд → queue-шаванда.
- `row_version` optimistic locking → conflict resolution ҳангоми sync (→ [../06-api/concurrency.md](../06-api/concurrency.md)).
- Data-layer абстраксия (api-client package) → баъдтар cache/SW/IndexedDB илова мешавад бе тағйири UI.

> **Alternative (рад дар MVP):** PWA бо Service Worker offline пурра — мураккабӣ ва тестии зиёд; ба future/Flutter вогузор шуд. Ниг. [../12-roadmap](../12-roadmap).

---

## 11. Edge cases & Failure

| Ҳолат | Рафтор |
|---|---|
| Rotate device | layout аз рӯи width recompute; state нигоҳ дошта мешавад |
| Font zoom 200% (a11y) | layout нашикастан (rem-based, → [accessibility.md](./accessibility.md)) |
| Экрани хеле хурд (<320) | horizontal scroll-и охирин, на крэш |
| Шабака дар миёни upload қатъ шуд | retry/resume ё toast; файл нигоҳ дошта |
| Ҷадвали 10k катак дар mobile | virtualization + pan/zoom (→ chessboard) |

---

## 12. Security

- Signed URL-и image кӯтоҳмуҳлат; cache танҳо дар client, на re-share (→ [file-storage.md](../04-architecture/file-storage.md)).
- Offline queue-и future набояд token-и дарозмуддат нигоҳ дорад (Open Question).

---

## 13. Performance targets (пешниҳод)

| Metric | Ҳадаф (mid-range Android, 4G) |
|---|---|
| LCP (portal/public) | < 2.5s |
| TTI (dashboard route) | < 4s |
| Route JS (gzip) | < ~200KB |
| Chessboard scroll | 60fps бо virtualization |

> **Open Question:** аниқи budget-ҳо → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md). Ниг. низ [../04-architecture/scalability.md](../04-architecture/scalability.md), [../04-architecture/caching.md](../04-architecture/caching.md).

---

## 14. Testing

- Responsive snapshot дар breakpoint-ҳои `xs/md/xl`.
- Ҷадвали калон: sticky column + horizontal scroll дар `<lg`.
- Slow-network simulation (throttle 3G) барои LCP/skeleton.
- Touch-target ≥44px дар mobile (a11y overlap).
- Chessboard virtualization дар mobile (pan/zoom).

---

## 15. Risks

| Risk | Mitigation |
|---|---|
| Ҷадвал дар mobile корношоям | column-priority + card fallback + pan/zoom |
| Bundle калон дар шабакаи суст | code-split + budget + CI check |
| Optimistic UI дар шабакаи бад | rollback + row_version conflict |
| Breakpoint drift | token ягона дар `packages/config` |

---

## 16. Open questions

- PWA/Service Worker дар MVP ё танҳо future? Пешниҳод: future. → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- Bundle budget-и аниқ.
- Оё super-admin дар mobile лозим аст ё desktop-only?

---

## 17. Acceptance

- [ ] 6 breakpoint token дар `packages/config`, mobile-first.
- [ ] Navigation adaptive (sidebar/collapsible/bottom-nav).
- [ ] Big-table стратегия (sticky/column-priority/card/virtualization) татбиқ.
- [ ] Chessboard pan/zoom дар mobile.
- [ ] Slow-network: skeleton, code-split, image-opt, retry.
- [ ] Offline hook-ҳо (idempotent, command, row_version) мавҷуд, вале offline-и пурра future.
- [ ] Font-zoom 200% layout-ро намешиканад.

---
_Марбут: [chessboard-ui.md](./chessboard-ui.md) · [accessibility.md](./accessibility.md) · [screens-catalog.md](./screens-catalog.md) · [../06-api/pagination-filtering.md](../06-api/pagination-filtering.md) · [../04-architecture/file-storage.md](../04-architecture/file-storage.md)_
