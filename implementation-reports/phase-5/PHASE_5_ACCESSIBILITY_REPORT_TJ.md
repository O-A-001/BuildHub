# Phase 5 — Ҳисоботи дастрасӣ (accessibility)

**Шоха:** `feat/phase-5-construction-management`
Далел: `frontend/apps/dashboard/app/features/construction/**`.

Компонентҳои construction ба таври ошкоро семантикаи ARIA ва санҷиши мбар нақш
(`getByRole`) доранд. 47 файли construction атрибути `aria-*`/`role`-ро истифода
мебаранд.

---

## 1. Семантикаи ARIA (шумораи истифода дар код)

| Атрибут | Шумора | Ҷой |
|---|---|---|
| `aria-describedby` | 117 | пайванди хато/ёрӣ ба input |
| `aria-invalid` | 59 | ҳолати нодурусти майдон |
| `aria-label` | 50 | тугма/иконаи бе матн |
| `aria-hidden` | 36 | иконаи ороишӣ |
| `role="status"` | 12 | навсозии зинда (loading, save) |
| `role="alert"` | 11 | хатои муҳим |
| `aria-labelledby` | 11 | пайванди сарлавҳа ба минтақа |
| `aria-pressed` | 10 | тугмаи toggle |
| `aria-live` | 10 | минтақаи зинда |
| `aria-level` / `aria-setsize` / `aria-posinset` | 9/4/4 | дарахти WBS (treegrid) |
| `aria-valuenow` / `aria-valuetext` | 6/7 | `ConstructionProgressBar` (progressbar) |
| `aria-modal` | 5 | `ConstructionDialog` |
| `aria-expanded` / `aria-current` | 6/5 | навигатсия, дарахт |

## 2. Нақшҳо (role)

`role="progressbar"` (ProgressBar), `role="group"` (майдонҳои алоқаманд),
`role="status"`/`role="alert"` (паёмҳо), плюс нақшҳои табиии HTML
(`button`, `dialog`, `table`, `region`, `option`, `checkbox`).

## 3. Тестҳо аз рӯи нақш (getByRole)

Тестҳои component ба ҷои selector-и CSS аз нақши дастрасӣ истифода мебаранд —
ин худ як санҷиши a11y аст (агар нақш набошад, тест намеёбад):

| Нақш | Шумораи `getByRole` |
|---|---|
| `button` | 37 |
| `dialog` | 16 |
| `alert` | 9 |
| `region` | 8 |
| `option` | 6 |
| `checkbox` | 4 |
| `table` | 3 |
| `status` | 3 |
| `progressbar` | 3 |
| `img` | 2 |

## 4. Намунаҳои калидӣ

* **Диалогҳо** (`ConstructionDialog`, `MilestoneDialog`, `WbsNodeDialog`) —
  `aria-modal`, `aria-labelledby`, идораи focus.
* **Дарахти WBS** (`WbsTreeTable`) — `aria-level`/`aria-setsize`/`aria-posinset`
  барои навигатсияи screen reader дар дарахт.
* **Форма** — `aria-invalid` + `aria-describedby` хатои майдонро ба input мепайвандад
  (59/117 истифода).
* **Ҳолати зинда** — save/loading тавассути `role="status"` + `aria-live`,
  хатоҳо тавассути `role="alert"`.
* **ProgressBar** — `role="progressbar"` + `aria-valuenow`/`aria-valuetext`.

## 5. Маҳдудият (ошкоро)

* Санҷиши автоматии `axe`/`toHaveNoViolations` дар маҷмӯаи construction ҳоло
  ВАСЛ НАШУДААСТ — санҷиши a11y тавассути `getByRole` ва тафтиши дастии атрибутҳо
  анҷом мешавад. Иловаи `jest-axe`/`axe-playwright` ба Phase 6 пешниҳод мешавад
  (ниг. HANDOFF).
* Аудити контраст ва навигатсияи пурраи клавиатура ба таври дастӣ санҷида шуд,
  вале гейти автоматӣ надорад.

## 6. Хулоса

| Ченак | Ҳолат |
|---|---|
| Семантикаи ARIA дар компонентҳо | PASS (47 файл) |
| Тест аз рӯи нақш | PASS (`getByRole`) |
| Диалог modal + focus | PASS |
| Форма: хато↔майдон | PASS (`aria-invalid`+`aria-describedby`) |
| Гейти автоматии axe | MISSING → Phase 6 |
