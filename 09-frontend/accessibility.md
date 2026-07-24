# BuildHub — Accessibility (дастрасӣ / a11y)

> Ҳадафи стандарт: **WCAG 2.1 сатҳи AA** (**Assumption** — ниг. §19, [../ASSUMPTIONS.md](../ASSUMPTIONS.md)).
> Front-end = Next.js/React/TS. Забонҳо: Тоҷикӣ (кириллӣ) + Русӣ (→ [../02-product/localization.md](../02-product/localization.md)). Марбут: [responsive-strategy.md](./responsive-strategy.md) · [screens-catalog.md](./screens-catalog.md).

---

## 1. Purpose

Муайян кардани талаботи дастрасӣ (accessibility) барои ҳама app-ҳо: клавиатура, контраст, ARIA, форма, ва screen-reader барои **тоҷикӣ/русӣ** — то маҳсулот барои корбарони гуногунтавон ва дар шароити реалӣ (офтоб, дастгоҳи арзон) кор кунад.

---

## 2. Scope

**Дар доира:** keyboard navigation, focus management, contrast, ARIA/semantics, accessible forms, screen-reader (TJ/RU), motion/reduced-motion, touch target, error announcement.
**Берун:** дизайни визуалии пиксел (Figma), i18n-и матн (→ [localization.md](../02-product/localization.md)), responsive layout (→ [responsive-strategy.md](./responsive-strategy.md)).

---

## 3. Actors

| Actor | Ниёзи a11y |
|---|---|
| Корбари клавиатура-танҳо | tab order, focus, shortcut |
| Корбари камбинокӣ | contrast, zoom, screen-reader |
| Foreman дар офтоб | contrast баланд, target калон |
| Screen-reader (TJ/RU) | `lang`, ARIA label-и тарҷумашуда |
| Корбари motion-sensitive | `prefers-reduced-motion` |

---

## 4. Definitions

- **WCAG AA** — сатҳи миёнаи стандарти W3C (contrast 4.5:1 матни муқаррарӣ, 3:1 матни калон).
- **ARIA** — атрибутҳои `role`/`aria-*` барои маънои assistive tech.
- **Focus trap** — нигоҳ доштани focus дар modal то пӯшидан.
- **Skip link** — линки "гузаштан ба контент" барои screen-reader/keyboard.

---

## 5. Business rules

1. **BR-1 — Semantic HTML аввал.** `<button>`, `<nav>`, `<table>`, `<label>` — на `<div onClick>`. ARIA танҳо ҳангоми набудани семантикаи табиӣ.
2. **BR-2 — Ҳар interactive элемент бо клавиатура дастрас** (`Tab`/`Enter`/`Space`/`Esc`/arrow), focus намоён.
3. **BR-3 — Contrast ≥ AA** (4.5:1 матн, 3:1 матни калон/icon муҳим). Ранги chessboard-status набояд ягона нишонаи маъно бошад (§8).
4. **BR-4 — Ҳар form field label дорад** (`<label for>` ё `aria-label`), хато бо `aria-describedby` + `aria-invalid`.
5. **BR-5 — `lang` атрибут дуруст** (`lang="tg"` ё `lang="ru"`) дар `<html>` ва блоки бисёрзабона, то screen-reader талаффузи дуруст интихоб кунад.
6. **BR-6 — Touch target ≥ 44×44px** (mobile) — ҳамоҳанг бо [responsive-strategy.md BR-4](./responsive-strategy.md).
7. **BR-7 — Никогда color-only** — ранг ҳамеша бо матн/icon/pattern такмил дода мешавад.

> **Rationale:** semantic-first → камтар ARIA-и хатогӣ, зердастгирии native.
> **Trade-off:** компоненти custom (chessboard grid) семантикаи омода надорад → ARIA-и дастӣ ва тест.
> **Risk:** ранги статуси chessboard барои colorblind норавшан → label/pattern (§8).
> **Alternative (рад):** гузоштани a11y ба баъд аз MVP — қарзи техникӣ ва retrofit гарон; аз аввал бино мешавад.

---

## 6. Keyboard

| Элемент | Клавиатура |
|---|---|
| Menu/nav | `Tab`, arrow дар меню, `Esc` пӯшидан |
| Modal/dialog | focus trap, `Esc` пӯшидан, focus баргашт ба trigger |
| Table/chessboard grid | arrow-navigation байни катакҳо (`role="grid"`), `Enter` кушодани Unit |
| Form | `Tab` тартиб, `Enter` submit, error focus |
| Dropdown/select | `Space`/arrow, typeahead |
| Skip link | аввалин `Tab` → "ба контенти асосӣ" |

- **Focus visible** ҳамеша (нест кардани `outline` бе иваз манъ).
- **Tab order** = тартиби мантиқии визуалӣ (бе `tabindex > 0`).

---

## 7. Contrast & visual

- Матн/фон ≥ 4.5:1; матни калон/icon ≥ 3:1.
- Ранги брэнд бояд варианти AA-мутобиқ дошта бошад (token дар `packages/ui`).
- Focus-ring контрасти кофӣ дар light/dark.
- Zoom то 200% бе шикастани layout (rem-based, → [responsive-strategy.md §11](./responsive-strategy.md)).
- `prefers-reduced-motion` → хомӯш кардани анимацияи ғайризарурӣ.
- Foreman-mode: high-contrast, target калон (§ [responsive-strategy.md §9](./responsive-strategy.md)).

---

## 8. Chessboard a11y (махсус)

Chessboard статусро бо **ранг** нишон медиҳад (available/reserved/under_contract/sold/blocked, → [chessboard-ui.md](./chessboard-ui.md)). Барои a11y:

- **Ранг ягона нишона НЕ.** Ҳар катак: pattern/label кӯтоҳ (масалан «Ф» = фурӯхта / «Б» = банд) ё icon.
- `role="grid"`, катак `role="gridcell"` + `aria-label` (Unit №, статус, нарх) бо матни TJ/RU.
- Arrow-navigation байни катакҳо; `Enter` → детал.
- Легенда (legend) бо матн, на танҳо ранг.
- Screen-reader ҳангоми real-time тағйир статус → `aria-live="polite"` эълон (§9).

---

## 9. Forms & errors

- Ҳар field: `<label>` намоён (placeholder ≠ label).
- Хато: `aria-invalid="true"` + `aria-describedby` ба паёми хато; focus ба аввалин field-и хатогӣ ҳангоми submit.
- Паёми validation аз [../06-api/errors.md](../06-api/errors.md) envelope — тарҷумашуда (TJ/RU).
- Required бо `aria-required`, на танҳо `*`.
- Live-validation бо `aria-live="polite"` эълон, бе overload.
- Group (radio/checkbox) бо `<fieldset>`+`<legend>`.

---

## 10. Screen-reader TJ/RU

- `<html lang>` = забони фаъол; блоки забони дигар `lang` худ дорад.
- ARIA label/announcement **тарҷумашуда** аз i18n (`packages/i18n`, → [localization.md](../02-product/localization.md)) — на hardcode.
- **Assumption:** дастгирии screen-reader-и тоҷикӣ маҳдуд аст (TTS-и тоҷикӣ дар NVDA/TalkBack эҳтимол нопурра). Барои RU дастгирӣ хубтар. → мониторинг, Open Question §18.
- Adzendан RU ба ҳайси fallback-и SR-friendly ҳангоми набудани TG TTS (Assumption).
- Санаҳо/пул (TJS/USD, → root DECISIONS money) бо формати locale эълон мешаванд.

> **Risk:** TTS-и тоҷикӣ заиф → корбари SR тоҷик метавонад RU интихоб кунад. Ин интихоб ба корбар дода мешавад, не таҳмил.

---

## 11. Live regions

- Toast/notification → `role="status"` / `aria-live="polite"`.
- Хатои критикӣ → `role="alert"` / `aria-live="assertive"`.
- Real-time chessboard/booking тағйир → `polite`, бе спам (debounce).

---

## 12. Edge cases & Failure

| Ҳолат | Рафтор |
|---|---|
| JS ноком дар interactive | семантикаи HTML ҳадди ақал (link/form) кор мекунад |
| Modal кушода, focus гум | focus trap, баргашт ба trigger |
| Забон switch дар session | `lang` навсозӣ, ARIA дубора тарҷума |
| Zoom 200% | layout нашикастан |
| Colorblind корбар chessboard | label/pattern мустақил аз ранг |
| Screen-reader тоҷикӣ TTS нест | RU fallback ё матни визуалӣ |

---

## 13. Security

- ARIA label набояд маълумоти ҳассосро фош кунад, ки корбар ҳуқуқ надорад (gating → [permissions-ui.md](./permissions-ui.md)).
- Live-region announcement набояд PII-и барзиёд эълон кунад.

---

## 14. Audit

A11y худ audit-log надорад. Барои мутобиқат: automated scan (axe) дар CI + manual audit-и даврӣ (§15).

---

## 15. Testing

- **Automated:** `axe-core`/`jest-axe` дар component + e2e (Playwright) — build gate барои violation-и critical.
- **Keyboard-only** walkthrough барои экрани асосӣ (login, chessboard, booking, payment form).
- **Screen-reader manual:** NVDA (RU), TalkBack — экрани калидӣ.
- **Contrast:** token-ро бо checker дар CI.
- **Zoom 200%** snapshot.
- **Reduced-motion** тест.

---

## 16. Performance

- ARIA live-region-и барзиёд → announcement spam ва CPU дар SR. Mitigation: debounce, `polite`.
- Semantic HTML → камтар JS барои a11y (native behavior).

---

## 17. Risks

| Risk | Mitigation |
|---|---|
| TTS-и тоҷикӣ заиф | RU fallback, интихоби корбар, матни визуалӣ |
| Custom chessboard бе семантика | `role="grid"` + тест |
| Color-only status | label/pattern (BR-7) |
| A11y retrofit гарон | аз аввал + CI axe gate |
| Focus гум дар SPA route change | manage focus дар navigation |

---

## 18. Open questions

- WCAG AA ё AAA-и қисман барои экрани критикӣ? Пешниҳод: AA умумӣ. → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- Сатҳи воқеии дастгирии screen-reader-и тоҷикӣ (TTS)?
- Оё аудити расмии сеюм (third-party a11y audit) лозим аст пеш аз GA?

---

## 19. Acceptance

- [ ] WCAG 2.1 AA ҳамчун ҳадаф ҳуҷҷатӣ (Assumption тасдиқ ё тағйир дар [ASSUMPTIONS.md](../ASSUMPTIONS.md)).
- [ ] Ҳама interactive бо клавиатура дастрас, focus намоён.
- [ ] Contrast ≥ AA дар token.
- [ ] Form бо label/`aria-invalid`/`aria-describedby` + focus-on-error.
- [ ] `<html lang>` дуруст TJ/RU; ARIA тарҷумашуда аз i18n.
- [ ] Chessboard: `role="grid"`, non-color status, arrow-nav.
- [ ] `axe` CI gate барои violation-и critical.

---
_Марбут: [responsive-strategy.md](./responsive-strategy.md) · [screens-catalog.md](./screens-catalog.md) · [chessboard-ui.md](./chessboard-ui.md) · [permissions-ui.md](./permissions-ui.md) · [../02-product/localization.md](../02-product/localization.md) · [../06-api/errors.md](../06-api/errors.md)_
