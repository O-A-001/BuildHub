# Design System — Package `ui` (BuildHub Frontend)

> Асосӣ: сохтори monorepo дар [`frontend-architecture.md`](./frontend-architecture.md) ва
> [`apps-and-packages.md`](./app-structure.md). Локализатсия дар [`i18n.md`](../02-product/localization.md) ва
> [`../02-product/localization.md`](../02-product/localization.md). Ин ҳуҷҷат танҳо **presentation
> layer**-ро тавсиф мекунад — state/data дар [`state-management.md`](./state-management.md),
> форма/валидатсия дар [`forms-validation.md`](./forms-validation.md).

---

## 1. Purpose (Мақсад)

Design System — маҷмӯи **design tokens**, **компонентҳо**, **қоидаҳои theming/typography/a11y**
ки дар ҳамаи 4 app (`web-dashboard`, `customer-portal`, `public-website`, `super-admin`) якхела
истифода мешавад. Мақсад: як забони визуалӣ, консистентӣ (консистентность), тезии сохтан, дастрасӣ
(accessibility) ва дастгирии **дузабонӣ (TJ кириллӣ + RU)** ва **dark mode** аз рӯзи аввал.

Package name: `@buildhub/ui` (дар листинги `packages/ui`).

---

## 2. Scope (Доира)

Дар доира:
- Design tokens (3 қабат: primitive → semantic → component).
- Компонентҳои умумӣ (primitives + composite) ва contract-и props онҳо.
- Theming (light/dark, brand override барои white-label оянда).
- Typography барои кириллӣ (тоҷикӣ) ва русӣ.
- Responsive breakpoints ва layout primitives.
- A11y baseline (WCAG 2.1 AA ҳамчун ҳадаф).

Берун аз доира (ҷои дигар ҳуҷҷатбандӣ):
- Server/client state → [`state-management.md`](./state-management.md).
- Форма ва validation logic → [`forms-validation.md`](./forms-validation.md).
- Charts/dataviz компонентҳо → package `charts` (ҷудо, танҳо истинод дар §4).
- Матни тарҷумашаванда ва интихоби забон → [`i18n.md`](../02-product/localization.md).

---

## 3. Actors (Иштирокчиён)

| Actor | Истифода |
|---|---|
| Frontend developer | компонентҳоро истеъмол мекунад, token-ҳоро override намекунад |
| Design-system maintainer | token/компонент илова/тағйир, versioning |
| Designer | Figma library ↔ token sync (Open Question §19) |
| End users | staff (dashboard/super-admin), Customer (portal), меҳмон (public-website) |

---

## 4. Definitions (Таърифҳо)

- **Token** — номи маъноӣ (semantic) барои қимати визуалӣ (ранг, фосила, радиус). Ниг. §6.
- **Primitive component** — атомӣ, бе business logic (Button, Input, Badge…).
- **Composite component** — таркибӣ аз primitive-ҳо (DataTable, Modal, FormField…).
- **Theme** — маҷмӯи қиматҳои token барои режим (light/dark) ё brand.
- Истилоҳоти домен (Unit, Booking, Chessboard…) → [`../GLOSSARY.md`](../GLOSSARY.md).

---

## 5. Business rules → N/A (design rules)

Ин ҳуҷҷат business rule-и домен надорад. Қоидаҳои визуалии ҳатмӣ:

1. **Ҳеҷ як app ранги hardcoded (hex) истифода намекунад** — танҳо semantic token.
2. **Ҳеҷ як фосила (spacing) ба таври ихтиёрӣ** — танҳо аз spacing scale (§7).
3. Ҳар компонент бояд дар ҳарду theme (light/dark) ва ҳарду забон (TJ/RU) санҷида шавад.
4. Interactive element бе `focus-visible` ринг қабул намешавад (a11y gate, §14).

---

## 6. Data model — Token architecture (3 қабат)

### 6.1. Assumption оид ба технология

> **Assumption (A-FE-01):** Component lib = **Radix UI primitives (unstyled/headless) + Tailwind
> CSS** styling, packaged дар `@buildhub/ui` (шабеҳи модели shadcn/ui — код дар repo, на wrapped
> dependency). Rationale: headless → назорати пурраи a11y ва token; Tailwind → tokens ҳамчун CSS
> variables. Агар даста MUI/Chakra-ро интихоб кунад, §8–§10 бетағйир мемонанд, вале styling layer
> дигар мешавад. Тасдиқ → [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md).

### 6.2. Se қабат

```
primitive (raw)      →  semantic (role)        →  component (local)
--color-blue-600        --color-brand              --btn-primary-bg
#2563EB                  = blue-600                 = --color-brand
```

- **Primitive** — палитраи хом, бетараф аз контекст. Танҳо дар қабати semantic истинод мешавад.
- **Semantic** — нақш (role): `--color-bg`, `--color-fg`, `--color-brand`, `--color-danger`,
  `--color-border`. Ин қабат **theme-switchable** аст.
- **Component** — маҳаллӣ ба як компонент, аз semantic ҳосил мешавад.

### 6.3. Реализатсия — CSS variables + Tailwind

```css
/* packages/ui/tokens/base.css */
:root {
  /* primitive */
  --blue-600:#2563EB; --slate-50:#F8FAFC; --slate-900:#0F172A;
  --red-600:#DC2626; --green-600:#16A34A; --amber-500:#F59E0B;
  /* radius / space / z */
  --radius-sm:4px; --radius-md:8px; --radius-lg:12px;
}
:root, [data-theme="light"] {          /* semantic — light */
  --color-bg:var(--slate-50);   --color-surface:#FFFFFF;
  --color-fg:var(--slate-900);  --color-muted:#64748B;
  --color-brand:var(--blue-600);--color-border:#E2E8F0;
  --color-danger:var(--red-600);--color-success:var(--green-600);
  --color-warning:var(--amber-500);
}
[data-theme="dark"] {                  /* semantic — dark (§10) */
  --color-bg:var(--slate-900);  --color-surface:#1E293B;
  --color-fg:var(--slate-50);   --color-muted:#94A3B8;
  --color-brand:#60A5FA;        --color-border:#334155;
  --color-danger:#F87171;       --color-success:#4ADE80;
  --color-warning:#FBBF24;
}
```

```js
// packages/ui/tailwind.preset.js — token-ҳо ба Tailwind class
colors:{ bg:'var(--color-bg)', surface:'var(--color-surface)',
  fg:'var(--color-fg)', brand:'var(--color-brand)', danger:'var(--color-danger)' }
```

Rationale/trade-off token-архитектура:
- **Rationale:** semantic layer → theme switch бе тағйири компонент; dark mode = танҳо `data-theme`.
- **Trade-off:** се қабат = зиёдтар boilerplate назар ба hex мустақим.
- **Risk:** маркетинги token noconsistent → drift; mitigation: lint rule «no raw hex» (§14/§17).
- **Alternative rad:** танҳо ду қабат (primitive→component) — рад шуд, чун theming қатъ мешавад.

---

## 7. Scales — spacing, radius, typography, breakpoints

**Spacing (4px base):** `0,1,2,3,4,6,8,12,16` → `0,4,8,12,16,24,32,48,64 px`. Компонент танҳо ин
қадамҳоро истифода мекунад.

**Radius:** `sm 4 / md 8 / lg 12 / full 9999`. Дефолт компонент = `md`.

**Z-index (лоиҳа):** `dropdown 1000, sticky 1100, modal-overlay 1200, modal 1300, toast 1400,
tooltip 1500`. Марказонида дар token то overlap-и layer-ҳо пешгирӣ шавад.

**Type scale (rem, 1rem=16px):**

| Token | size / line-height | Истифода |
|---|---|---|
| `text-xs` | 12/16 | badge, caption, meta |
| `text-sm` | 14/20 | table cell, secondary |
| `text-base` | 16/24 | матни асосӣ (default) |
| `text-lg` | 18/28 | subheading |
| `text-xl` | 20/28 | card title |
| `text-2xl` | 24/32 | page section |
| `text-3xl` | 30/36 | page title |

**Breakpoints (mobile-first, §9):** `sm 640 · md 768 · lg 1024 · xl 1280 · 2xl 1536`.

---

## 8. Component inventory (Contract-и props)

Компонентҳо ба ду гурӯҳ. Ҳама props typed аз package `types`.

### 8.1. Primitives

| Компонент | Props калидӣ | Ҳолатҳо (states) |
|---|---|---|
| `Button` | `variant: primary\|secondary\|ghost\|danger\|link`, `size: sm\|md\|lg`, `loading`, `disabled`, `iconStart/iconEnd` | hover, active, focus-visible, disabled, loading |
| `Input` | `type`, `size`, `invalid`, `disabled`, `prefix/suffix` | focus, invalid, disabled, readonly |
| `Select` | `options`, `multiple`, `searchable`, `invalid` | open, focus, disabled |
| `Checkbox`/`Radio`/`Switch` | `checked`, `indeterminate`, `disabled` | checked, focus, disabled |
| `Badge` | `tone: neutral\|brand\|success\|warning\|danger` | — |
| `Avatar` | `src`, `name` (initials fallback), `size` | — |
| `Spinner` / `Skeleton` | `size` / `lines\|rect` | — |
| `Tooltip` | `content`, `side` | (Radix) |

### 8.2. Composite

| Компонент | Мақсад | Эзоҳ |
|---|---|---|
| `Modal` / `Drawer` | overlay dialog | Radix Dialog, focus-trap (§14) |
| `DropdownMenu` / `Popover` | menu / контекст | Radix |
| `Toast` | notification transient | якхела бо realtime UI (§ state-mgmt) |
| `DataTable` | table + sort/pagination slot | server-side pagination (data layer) |
| `FormField` | label + control + error + hint | якҷоя бо RHF ([`forms-validation.md`](./forms-validation.md)) |
| `Tabs` / `Breadcrumb` / `Pagination` | навигация | — |
| `EmptyState` / `ErrorState` | ҳолати холӣ/хато | i18n message |
| `StatusPill` | статуси домен (Unit/Booking) | ранг аз enum map (§8.3) |

### 8.3. Domain status → tone map (муштарак)

`StatusPill` статуси доменро ба tone-и визуалӣ мепайвандад. Манбаи ҳақиқати статусҳо =
[`../05-data/status-transitions.md`](../05-data/status-transitions.md); ин ҷо танҳо presentation map:

| Unit status | tone |
|---|---|
| `available` (озод) | success |
| `reserved` (booking муваққатӣ) | warning |
| `sold` (фурӯхта) | neutral/muted |
| `blocked` (баста) | danger |

> Map дар `packages/ui/status-map.ts` — як манбаъ, то Chessboard ва table якхела ранг диҳанд.

Rationale: як map → консистентӣ байни [Chessboard](./state-management.md#optimistic-ui) ва рӯйхатҳо.
Trade-off: UI ба enum-и домен вобаста; агар статуси нав ояд, map бояд навсозӣ шавад (Open Q §19).

---

## 9. Responsive (Mobile-first)

- **Стратегия:** mobile-first; base = мобилӣ, `md:`/`lg:` афзоиш. `public-website` ва
  `customer-portal` mobile-heavy; `web-dashboard`/`super-admin` desktop-heavy вале бояд аз `md` кор
  кунад (талаби MVP «Responsive web»).
- **Layout primitives:** `Container` (max-width per breakpoint), `Stack` (gap = spacing token),
  `Grid` (auto-fit).
- **Chessboard** (шоҳмат/шахматка) — ҳолати махсус: дар mobile scroll-и уфуқӣ + sticky header/column;
  дар desktop grid пурра. Виртуализатсия барои иморатҳои калон (§16).
- **Navigation:** dashboard — sidebar collapsible (`lg+` boz, `<lg` drawer). RTL лозим нест (тоҷикӣ ва
  русӣ ҳарду LTR) — вале класҳо logical (`ps-`/`pe-`) барои устуворӣ.

---

## 10. Dark mode (Тираранг)

- Механизм: атрибути `data-theme="light|dark"` дар `<html>`; semantic token-ҳо switch мешаванд (§6.3).
- Стратегия интихоб: `system` (default, `prefers-color-scheme`) → user override сабт дар
  `localStorage` + профили корбар (persist ба backend — Open Question §19).
- SSR (Next.js): барои пешгирии **flash of wrong theme** — inline script дар `<head>` пеш аз hydrate
  атрибутро мегузорад.
- Ҳама компонент бо semantic token → ба таври худкор dark-ро дастгирӣ мекунад; hardcoded ранг манъ.

Rationale: `data-theme` + CSS var → сабуктарин, бе re-render-и React.
Trade-off: FOUC хатар → mitigation script inline. Alternative (class `.dark` Tailwind) — эквивалент;
`data-theme` барои brand override оянда васеътар.

---

## 11. Typography — TJ (кириллӣ) + RU

- **Font stack:** оила бояд диапазони пурраи **Cyrillic**-ро (аз ҷумла ҳарфҳои хоси тоҷикӣ
  **ғ, қ, ҳ, ҷ, ӣ, ӯ**) дошта бошад. Пешниҳоди default: **Inter** (Cyrillic subset) барои UI,
  fallback `system-ui, "Segoe UI", Roboto, sans-serif`. Rationale: Inter Cyrillic-и пурра ва
  metrics-и хуб дорад; system fallback → бе FOUT дар пайвасти суст.

> **Assumption (A-FE-02):** Inter (variable, Cyrillic subset) ҳамчун UI font. Тасдиқи брендинг →
> Open Question. Агар бренд шрифти дигар талаб кунад, бояд пӯшиши кириллиро санҷем (баъзе шрифтҳои
> лотинӣ ҳарфҳои тоҷикиро надоранд — риск §18).

- **Loading:** `next/font` (self-host, `font-display: swap`), танҳо subset-и `cyrillic` + `latin`
  (барои истилоҳоти English inline). Preload барои LCP.
- **Number/currency:** нарх бо `Intl.NumberFormat` (TJS default, USD) — форматкунӣ дар utils, на
  дастӣ; ниг. money rules дар [`../02-product/business-rules.md`](../02-product/business-rules.md).
- **Line-height** барои кириллӣ каме баландтар (diacritics ғ/ҷ/ӯ) — минимум `1.5` барои матни асосӣ.
- Аралашшавии English inline (истилоҳ) дар матни тоҷикӣ бояд ҳамон font-и Cyrillic-и latin-supporting
  истифода барад — то «ду шрифт дар як сатр» ба назар нарасад.

---

## 12. Workflow — истеъмол ва тағйири компонент

1. Developer компонентро аз `@buildhub/ui` import мекунад; **fork/override намекунад**.
2. Ниёз ба variant нав → PR ба package `ui` (на дар app override).
3. Token нав → танҳо дар қабати semantic; primitive кам тағйир меёбад.
4. Storybook (Assumption A-FE-03) ҳамчун витрина + a11y/visual test (§17).
5. Versioning: package `ui` semver дохилӣ; breaking change → migration note дар PR.

---

## 13. Permissions (UI gating) → истинод

Компонентҳо permission-и худ надоранд; **permission-gating** дар қабати app бо package `permissions`
аст. `Button`/menu пинҳон/disabled мешавад тибқи RBAC. Манбаъ:
[`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md),
[`../06-api/authorization.md`](../06-api/authorization.md). UI gating = **UX танҳо**, назорати
воқеӣ дар backend (client hide ≠ security).

---

## 14. Accessibility baseline (A11y)

Ҳадаф: **WCAG 2.1 AA**. Gate-ҳои ҳатмӣ (CI, §17):

- **Contrast:** матн ≥ 4.5:1, UI/large ≥ 3:1 — санҷиши token дар ҳарду theme (риск §18: dark brand
  `#60A5FA` бар `--color-surface` санҷида шавад).
- **Focus:** ҳар interactive → `:focus-visible` ринг намоён (token `--color-brand`).
- **Keyboard:** Modal/Drawer focus-trap + `Esc` бастан + return focus (Radix медиҳад).
- **ARIA/semantics:** label ба ҳар input (`FormField` ID-ро мепайвандад), `aria-invalid` ҳангоми хато.
- **Забон:** `<html lang="tg|ru">` мутобиқ ба забони фаъол (i18n) — барои screen-reader talaffuz.
- **Motion:** `prefers-reduced-motion` → animation-ро кам кунад.
- **Touch target:** ≥ 44×44px дар mobile (портал/website).

Rationale: a11y дар baseline арзонтар аз retrofit. Trade-off: gate-ҳо PR-ро суст мекунанд →
mitigation: axe танҳо дар changed stories.

---

## 15. Audit → N/A

Design system event-и audit тавлид намекунад. Audit-и амалҳои корбар дар backend
([`../GLOSSARY.md`](../GLOSSARY.md) → audit_log). UI танҳо `reason`-ро (масалан ҳангоми discount
approval) ҷамъоварӣ мекунад — форма дар [`forms-validation.md`](./forms-validation.md).

---

## 16. Performance

- **Bundle:** `@buildhub/ui` tree-shakeable (named export, `sideEffects:false`); компонентҳои вазнин
  (`DataTable`, `Modal`) `React.lazy`/dynamic import.
- **Chessboard virtualization:** иморати >~500 unit → windowing (масалан `@tanstack/virtual`) то
  DOM-node кам. Assumption оид ба library → Open Question.
- **Font:** self-host + subset (§11) → CLS/LCP беҳтар.
- **CSS var theming:** theme switch бе re-render → арзон.
- **Icon:** SVG sprite/`currentColor`, на icon-font.

---

## 17. Testing

| Сатҳ | Абзор (Assumption) | Мақсад |
|---|---|---|
| Unit/interaction | Vitest + Testing Library | props/state компонент |
| Visual regression | Storybook + snapshot (Chromatic ё Playwright) | drift-и визуалӣ, light/dark |
| A11y | `axe` дар story/CI | contrast, role, focus |
| i18n | render дар TJ + RU | overflow/пӯшиши шрифт (§11) |

> **Assumption (A-FE-03):** Storybook + Vitest + Playwright. Тасдиқ → Open Questions.

---

## 18. Risks (Хатарҳо)

| Риск | Таъсир | Mitigation |
|---|---|---|
| Шрифти интихобшуда ҳарфҳои тоҷикӣ (ғ,қ,ҳ,ҷ,ӯ) надорад | матн вайрон/tofu | санҷиши subset пеш аз қабул (§11), тести i18n |
| Token drift (hex мустақим дар app) | ноконсистентӣ, dark вайрон | ESLint rule «no raw hex/color», review |
| Component lib ивазшавӣ (Assumption A-FE-01) | refactor styling | contract-и props аз styling ҷудо нигоҳ дошта шуд |
| Contrast dark-brand паст | fail AA | contrast gate дар CI |
| Chessboard калон бе virtualization | lag дар mobile | windowing (§16) |
| Матни RU дарозтар аз TJ → overflow | шикастани layout | тести дузабона, `min-w-0`/truncate |

---

## 19. Open questions

Ба [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md) илова/пайваст:

1. Component lib ниҳоӣ: Radix+Tailwind (shadcn-style) ё MUI/Chakra? (A-FE-01)
2. Шрифти брендӣ ниҳоӣ ва пӯшиши кириллии тоҷикӣ. (A-FE-02)
3. Theme preference persist ба backend (профили корбар) ё танҳо `localStorage`?
4. Абзори Storybook/visual-regression ниҳоӣ. (A-FE-03)
5. Library-и chessboard virtualization.
6. Sync-и Figma library ↔ token (Design Tokens W3C JSON?).
7. White-label brand override — MVP ё оянда?

---

## 20. Acceptance criteria (Меъёри қабул)

- [ ] Se-қабатаи token (primitive/semantic/component) ҳамчун CSS var + Tailwind preset дар `ui`.
- [ ] Ҳама компоненти §8 бо props typed ва ҳолатҳои (states) пурра.
- [ ] Light/dark тавассути `data-theme`, бе FOUC дар SSR.
- [ ] Ҳеҷ hex мустақим дар app-ҳо (lint pass).
- [ ] Матни TJ + RU дуруст рендер (ғ,қ,ҳ,ҷ,ӯ) дар шрифти интихобшуда.
- [ ] Responsive аз `sm` то `2xl`; Chessboard дар mobile scroll+sticky.
- [ ] A11y gate (axe) pass: contrast AA, focus-visible, keyboard modal.
- [ ] `StatusPill` бо status-map муштарак (Chessboard ва table якхела).

---

### Cross-links

- [`frontend-architecture.md`](./frontend-architecture.md) · [`apps-and-packages.md`](./app-structure.md) · [`i18n.md`](../02-product/localization.md)
- [`state-management.md`](./state-management.md) · [`forms-validation.md`](./forms-validation.md)
- [`../02-product/localization.md`](../02-product/localization.md) · [`../02-product/permissions-matrix.md`](../02-product/permissions-matrix.md)
- [`../05-data/status-transitions.md`](../05-data/status-transitions.md) · [`../GLOSSARY.md`](../GLOSSARY.md) · [`../OPEN_QUESTIONS.md`](../OPEN_QUESTIONS.md) · [`../ASSUMPTIONS.md`](../ASSUMPTIONS.md)
