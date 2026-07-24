# BuildHub — Chessboard UI (шахматка / grid-и Unit)

> **Chessboard (шахматка)** = намоиши визуалии grid-и ҳамаи Unit-и як Building аз рӯи Floor × позиция, бо ранги статус. Асбоби асосии фурӯш ва обзори inventory.
> Иерархия: Project→Building→Block→Entrance→Floor→**Unit** (Unit=объекти фурӯш). Статусҳо → [../05-data/invariants.md](../05-data/invariants.md); real-time → [../04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md); concurrency → [../06-api/concurrency.md](../06-api/concurrency.md). Экран дар [screens-catalog.md §5.4](./screens-catalog.md).

---

## 1. Purpose

Муайян кардани UI-и chessboard: **layout** (building×floor×unit grid), **рангҳо** аз рӯи статус, **filter**, **virtualization** барои бинои калон, **real-time update**, **optimistic booking + conflict (409)**, **permission**, ва **performance**.

---

## 2. Scope

**Дар доира:** grid layout, ранг/легенда, filter/search, virtualization, real-time, optimistic action + 409 conflict, permission gating, performance, mobile pan/zoom, a11y hook.
**Берун:** логикаи backend-и booking (→ 07-workflows), status transition rules (→ [../05-data/invariants.md](../05-data/invariants.md)), API endpoint (→ [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md)).

---

## 3. Actors

| Actor | Истифода | Perm |
|---|---|---|
| Sales Agent/Manager | обзор, booking | `unit.view`, `booking.create` |
| Owner/Admin | обзор пурра, тағйири нарх/статус | `unit.view`, `unit.manage` |
| Project Manager | обзори сохтор | `unit.view` |
| Viewer | read-only | `unit.view` |

Матритса → [permissions-matrix.md](../02-product/permissions-matrix.md).

---

## 4. Definitions

- **Cell (катак)** = як Unit. Ранг = статус; матн = №/майдон/нарх.
- **Column** = одатан Entrance/позиция; **Row** = Floor (боло→поён ё баръакс).
- **Board** = як Building (ё Block/Entrance филтр).
- **Status** = ҳолати фурӯши Unit (§6).

---

## 5. Layout

```
Building "A"  ▾   [Filter ▾] [Search] [Legend]
        Под.1        Под.2
      ┌────┬────┐  ┌────┬────┐
Fl.9  │901 │902 │  │903 │904 │
      ├────┼────┤  ├────┼────┤
Fl.8  │801 │802 │  │803 │804 │
      ├────┼────┤  ├────┼────┤
 ...  │ .. │ .. │  │ .. │ .. │
      └────┴────┘  └────┴────┘
      [░ available] [▨ reserved] [▧ under_contract] [■ sold] [✕ blocked]
```

- **Row = Floor**, тартиб аз боло (баланд) ба поён — мисли бинои воқеӣ.
- **Column groups = Entrance (подъезд)/Block** — визуалӣ ҷудо.
- **Cell**: №, майдон (m²), нарх (Decimal, TJS/USD → root DECISIONS money), badge-и статус.
- **Селектори Building/Block/Entrance** дар боло; grid аз рӯи интихоб render.
- **Sticky**: сутуни Floor-label ва header-и Entrance sticky ҳангоми scroll (→ [responsive-strategy.md §7](./responsive-strategy.md)).
- **Cell click** → panel/detail Unit (drawer); **Enter** барои клавиатура (→ [accessibility.md §8](./accessibility.md)).

---

## 6. Рангҳо ва статусҳо

| Status | Ранг (semantic token) | Pattern/label (non-color) | Маъно | Booking? |
|---|---|---|---|---|
| `available` | сабз (green) | «А» / холӣ | озод барои фурӯш | ✔ |
| `reserved` | зард/норинҷӣ (amber) | «Б» / diagonal | банди муваққатӣ (Booking) | ✖ (аллакай банд) |
| `under_contract` | кабуд (blue) | «Ш» / grid | шартнома дар ҷараён | ✖ |
| `sold` | хокистарӣ-сурх (red/gray) | «Ф» / пур | фурӯхта (Sale) | ✖ |
| `blocked` | хокистарии тира (dark gray) | «✕» | манъ (техникӣ/ҳуқуқӣ) | ✖ |

> **BR — ранг ягона нишона НЕ.** Ҳар статус label/pattern дорад (colorblind, → [accessibility.md §8](./accessibility.md)).
> Статусҳо ва transition-и расмӣ → [../05-data/invariants.md](../05-data/invariants.md) (SOURCE OF TRUTH). Агар статуси нав илова шавад → он ҷо аввал, баъд ин легенда.
> **Assumption:** маҷмӯи 5 статуси боло барои MVP; `blocked` = ҳолати техникӣ/ҳуқуқӣ (масалан гарав). Тасдиқ → [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).

---

## 7. Filters & search

| Filter | Мисол |
|---|---|
| Building/Block/Entrance | интихоби scope-и board |
| Status | нишон додани танҳо `available` |
| Floor range | 5–9 |
| Rooms / майдон | 2-хона, 40–60 m² |
| Нарх | диапазон (currency-aware) |
| Search | № Unit |

- Filter = client-side агар board пурра бор шуда, вале **бинои калон = server-side filter + pagination** (→ [../06-api/pagination-filtering.md](../06-api/pagination-filtering.md)).
- Filter-и фаъол → танҳо highlight/dim, на нест кардани сохтори grid (то контекст гум нашавад).

---

## 8. Virtualization (бинои калон)

**Мушкил:** бинои калон = 30 ошёна × 6 подъезд × 8 unit = ~1440 катак; чанд building = даҳҳо ҳазор DOM node → lag.

| Техника | Тавзеҳ |
|---|---|
| **Grid virtualization** | танҳо катакҳои дар viewport render (windowing) |
| **Chunked load** | board аз рӯи Building/Block, на ҳама Project якбора |
| **CSS transform pan** | scroll/pan бо `transform` (GPU), на reflow |
| **Memoized cell** | `React.memo`, тағйири як cell → re-render-и танҳо он |
| **Snapshot + diff** | real-time танҳо cell-и тағйирёфтаро навсозӣ (§9) |

- **Ҳадди virtualization:** > ~200–300 катаки намоён → windowing фаъол (Assumption; budget → [responsive-strategy.md §13](./responsive-strategy.md)).
- Mobile: pan/zoom + virtualization (→ [responsive-strategy.md §7](./responsive-strategy.md)).

> **Rationale:** windowing 60fps-ро нигоҳ медорад ҳатто дар даҳҳо ҳазор Unit.
> **Trade-off:** virtualization sticky/keyboard-nav-ро мураккаб мекунад → тест-и махсус (a11y §11).
> **Risk:** scroll-jank дар дастгоҳи арзон → memoize + transform.
> **Alternative (рад):** render-и пурраи DOM — содда, вале дар бинои калон lag.

---

## 9. Real-time

- Chessboard ба **websocket channel** обуна (per Building/board) — тағйири статус (booking/contract/sale аз корбари дигар) фаврӣ намоён.
- Event: `unit.status.changed { unit_id, old, new, row_version, actor }` (→ [../04-architecture/event-architecture.md](../04-architecture/event-architecture.md), realtime → [../04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md)).
- **Патч, на reload:** танҳо cell-и мушаххас навсозӣ; `aria-live="polite"` эълон (→ [accessibility.md §8](./accessibility.md)).
- **Reconnect:** ҳангоми қатъ → баъди reconnect delta/resync (агар `row_version`-и mahalli кӯҳна).
- **Presence (optional):** нишондиҳии «корбари дигар ин Unit-ро мебинад/банд мекунад» — future.

> **Risk:** флуди event дар board-и калон → debounce/batch, per-board channel.

---

## 10. Optimistic action + conflict (409)

Booking аз chessboard (тугмаи «Band кардан» дар cell/drawer):

**Optimistic flow:**
1. Корбар `available` cell-ро band мекунад.
2. UI фавран cell-ро `reserved` нишон медиҳад (optimistic) + spinner хурд.
3. `POST /api/v1/bookings` бо **Idempotency-Key** + `row_version`-и Unit (→ [../06-api/idempotency.md](../06-api/idempotency.md), [concurrency.md](../06-api/concurrency.md)).
4. **Success (201):** cell тасдиқ `reserved`, `row_version` нав.
5. **Conflict (409):** каси дигар пеш банд/фурӯхт →
   - optimistic rollback (cell ба ҳолати воқеӣ),
   - toast: «Ин Unit аллакай банд шуд» (i18n TJ/RU, → [../06-api/errors.md](../06-api/errors.md)),
   - cell-ро бо `row_version`-и нав аз response/refetch навсозӣ.

**Backend кафолат:** optimistic locking (`row_version`) + `SELECT FOR UPDATE` барои booking/stock (→ root DECISIONS, [concurrency.md](../06-api/concurrency.md)). UI танҳо optimistic **намоиш** аст — сервер ҳақиқат.

```jsonc
// 409 envelope (намуна, → 06-api/errors.md)
{ "error": { "code": "conflict.unit_not_available",
             "message": "Unit аллакай банд шудааст",
             "details": { "unit_id": "u_9", "current_status": "reserved",
                          "row_version": 12 }, "request_id": "req_..." } }
```

> **Rationale:** optimistic UI дар шабакаи суст (→ [responsive-strategy.md §8](./responsive-strategy.md)) ҳисси фаврӣ медиҳад; 409+rollback дурустиро нигоҳ медорад.
> **Trade-off:** rollback метавонад "ларзиш" эҷод кунад → animation-и нарм + toast возеҳ.
> **Risk:** double-submit (2 клик) → Idempotency-Key + тугмаи disabled ҳангоми pending.
> **Alternative (рад):** pessimistic lock/spinner то ҷавоб — дар шабакаи суст сует ва бад.

---

## 11. Permission

- Board намоиш: `unit.view` (route guard → [permissions-ui.md](./permissions-ui.md)).
- Тугмаи «Band кардан» дар cell: `booking.create` → **hide** агар рол надорад; **disable+tooltip** агар статус ≠ `available` (§7 permissions-ui).
- Тағйири статус/нарх дастӣ: `unit.manage` / `unit.price.manage`.
- Scope: Sales Agent метавонад board-и лоиҳаи худ бинад; row-level booking scope дар backend (409/403 → toast).
- Cross-tenant board = манъи қатъӣ (tenant middleware, → [../08-security/threat-model.md](../08-security/threat-model.md)).

---

## 12. Data & API

- `GET /api/v1/buildings/{id}/chessboard` (пешниҳод) → сохтори floor/entrance + cell-ҳо бо `{unit_id, no, status, area, price, currency, row_version}`. Ниг. [../06-api/endpoint-catalog.md](../06-api/endpoint-catalog.md).
- Pagination/lazy per Block барои бинои калон (→ [pagination-filtering.md](../06-api/pagination-filtering.md)).
- Cell payload сабук (бе field-и вазнин); детал дар drawer бо fetch алоҳида.

---

## 13. Edge cases & Failure

| Ҳолат | Рафтор |
|---|---|
| Building бе Unit | empty state «Unit нест» |
| Floor/Entrance номукаммал (Excel import ноқис) | cell-и placeholder/«?», hint |
| 409 ҳангоми booking | rollback + toast + refetch cell (§10) |
| Websocket қатъ | banner «real-time қатъ»; polling/manual refresh fallback |
| Row_version кӯҳна (stale board) | амал 409 → resync |
| Бинои хеле калон (10k+ катак) | virtualization + chunk + server filter |
| Permission нест ба booking | тугма hide/disable |
| Нарх/currency гуногун (TJS/USD) | намоиши currency-aware, бе омехта |

---

## 14. Security

- Board фақат Unit-и Company-и корбар (tenant isolation, CRITICAL → [threat-model.md](../08-security/threat-model.md)).
- Public catalog (public-website) вариант-и филтршуда — танҳо статус/маълумоти оммавӣ, бе PII/нархи дохилӣ агар манъ.
- Amali booking дубора авторизатсия дар backend (server authoritative, → [permissions-ui.md §14](./permissions-ui.md)).
- Signed URL барои акси Unit (→ [../04-architecture/file-storage.md](../04-architecture/file-storage.md)).

---

## 15. Audit

Тағйири статуси Unit (booking/contract/sale/blocked, дастӣ ё автоматӣ) дар **audit_log** сабт мешавад (actor, old, new, reason, request_id, → root [DECISIONS.md](../DECISIONS.md)). Chessboard худ audit намесозад — backend ҳангоми mutation. `request_id`-и 409 дар toast барои дастгирӣ.

---

## 16. Performance

| Ҳадаф | Тадбир |
|---|---|
| Scroll/pan 60fps | virtualization + CSS transform + memoized cell |
| Cell update фаврӣ | patch-и танҳо cell-и тағйирёфта (§9) |
| Load-и аввалия сабук | cell payload хурд, детал lazy |
| Бинои калон | chunk per Block + server filter |
| Real-time флуд | debounce/batch, per-board channel |

Budget → [responsive-strategy.md §13](./responsive-strategy.md), [../04-architecture/scalability.md](../04-architecture/scalability.md).

---

## 17. Testing

- Layout: floor/entrance mapping дуруст (тартиби ошёна).
- Ранг/label per статус + non-color (a11y).
- Optimistic booking: 201 тасдиқ; 409 rollback+toast+resync.
- Idempotency: double-click як booking месозад.
- Real-time: event → танҳо cell-и мақсад патч.
- Virtualization: 10k катак 60fps, keyboard-nav кор мекунад.
- Permission: тугма hide/disable per рол.
- Mobile: pan/zoom.

---

## 18. Risks

| Risk | Mitigation |
|---|---|
| Lag дар бинои калон | virtualization + chunk |
| Race booking (2 агент) | optimistic + 409 + row_version + SELECT FOR UPDATE |
| Double-submit | Idempotency-Key + disabled pending |
| Colorblind status норавшан | label/pattern (BR §6) |
| Websocket флуд/қатъ | batch + reconnect resync + polling fallback |
| Stale board | row_version → 409 → resync |

---

## 19. Open questions

- Маҷмӯи ниҳоии статус ва `blocked` sub-reason? → [../05-data/invariants.md](../05-data/invariants.md), [../OPEN_QUESTIONS.md](../OPEN_QUESTIONS.md).
- Presence/локи нарм (soft-lock «касе банд мекунад») дар MVP ё future?
- Ҳадди дақиқи virtualization threshold + bundle budget.
- Оё chessboard бояд multi-building (Project-wide) view дошта бошад ё танҳо per-Building?

---

## 20. Acceptance

- [ ] Grid building×floor×unit бо floor row / entrance column, sticky label.
- [ ] 5 статус бо ранг + non-color label; легенда матнӣ.
- [ ] Filter/search (status/floor/rooms/нарх/№), server-side барои board-и калон.
- [ ] Virtualization барои бинои калон, 60fps.
- [ ] Real-time patch per cell + `aria-live`.
- [ ] Optimistic booking + 409 rollback+toast+resync, Idempotency-Key + row_version.
- [ ] Permission gating (view/booking/manage), tenant isolation.
- [ ] Mobile pan/zoom; keyboard grid-nav (a11y).

---
_Марбут: [screens-catalog.md](./screens-catalog.md) · [responsive-strategy.md](./responsive-strategy.md) · [accessibility.md](./accessibility.md) · [permissions-ui.md](./permissions-ui.md) · [../05-data/invariants.md](../05-data/invariants.md) · [../06-api/concurrency.md](../06-api/concurrency.md) · [../06-api/idempotency.md](../06-api/idempotency.md) · [../04-architecture/realtime-architecture.md](../04-architecture/realtime-architecture.md)_
