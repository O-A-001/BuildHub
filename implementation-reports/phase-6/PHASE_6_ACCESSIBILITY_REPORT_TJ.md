# Phase 6 — Ҳисоботи дастрасӣ (accessibility)

**Шоха:** `feat/phase-6-procurement-warehouse`
Далел: `frontend/apps/dashboard/app/(protected)/{procurement,warehouse,equipment}/**`
ва `app/features/{procurement,warehouse,equipment}/**`.

---

## 1. Семантикаи ARIA (шумораи истифода дар код)

| Ченак | procurement | warehouse | equipment |
|---|---|---|---|
| `aria-*` (ҳамагӣ) | 93 | 121 | 79 |
| аз он `aria-describedby` | 57 | 84 | 47 |
| `role=` | 12 | 7 | 10 |
| `aria-live` | 5 | 3 | 5 |
| `onKeyDown` | 3 | 3 | 3 |

Ҳиссаи калони `aria-describedby` тасодуф нест: primitive-и `*Field` ҳар control-ро
бо ёрдам/хатои худ мепайвандад («label + control бо пайванди пурраи ARIA» —
`features/warehouse/shared/components.tsx:257`).

## 2. Намунаҳои калидӣ

* **Диалогҳо** (`ProcurementDialog`, `WarehouseDialog`, `EquipmentDialog`) —
  идораи пурраи focus: autofocus ба майдони аввал, баргардонии focus ҳангоми пӯшидан,
  `Escape`, **focus-trap** бо Tab/Shift-Tab, `aria-modal` + `aria-labelledby` +
  `aria-describedby` (`features/procurement/shared/dialogs.tsx:96–148`; айнан дар
  `warehouse/shared/components.tsx:917–970`).
* **Минтақаҳои зинда** — loading: `role="status" aria-live="polite" aria-busy`;
  эълони submit бо `srOnly`; статуси pagination `aria-live="polite"`
  (`components.tsx:70–72`, `:749`, `:815`; `dialogs.tsx:229`).
* **Хатоҳо** — `role="alert"` дар ҳолати хато ва хатоҳои форма
  (`components.tsx:195,301,1014`; саҳифаҳои new-и ҳар се модул).
* **Ҷадвалҳо** — `scope="col"` дар сарлавҳаҳо (`components.tsx:697`).
* **Breadcrumb/степпер** — `aria-current="page"` (`chrome.tsx:89`,
  `EquipmentPageHeader.tsx:78`) ва `aria-current="step"` дар степпери PR
  (`requests/[requestId]/page.tsx:89`).
* **Навигатсия** — `role="group" aria-label` ва `aria-pressed` дар тугмаҳои локал
  (`(protected)/layout.tsx:101,110`); скелетҳои ороишӣ `aria-hidden`.

## 3. Тест аз рӯи нақш

Тестҳои component ва E2E селектори CSS-ро не, балки `getByRole` (аз ҷумла
`role="alert"`) истифода мебаранд — набудани нақш худи тестро мешиканад.
E2E-и мобилӣ (`mobile-receiving.spec.ts`, 390px) набудани scroll-и уфуқиро assert
мекунад.

## 4. Маҳдудиятҳо (ошкоро)

* **Гейти автоматии axe ҲОЛО ҲАМ васл нашудааст** — carryover-и Phase 5 иҷро нашуд;
  ягона spec-и axe дар репо `e2e/apartments/a11y-mobile.spec.ts` аст. → HANDOFF.
* **Skip-link/`#main`** дар layout-и protected нест.
* **`aria-sort`** дар сарлавҳаҳои мураттабшавандаи ҷадвал нест.
* Тести МАХСУСи a11y барои се модул нест — санҷиш тавассути `getByRole` дар
  тестҳои component (7 файли warehouse ва ғ.) ва тафтиши дастӣ.

## 5. Хулоса

| Ченак | Ҳолат |
|---|---|
| Пайванди хато↔майдон (`aria-describedby`) | PASS (188 истифода) |
| Диалог: modal + focus-trap + restore | PASS |
| Минтақаҳои зинда (status/alert) | PASS |
| Тест аз рӯи нақш | PASS |
| axe gate | MISSING → HANDOFF (carryover) |
| skip-link, aria-sort | MISSING → HANDOFF |
