# Phase 6 — Таъминот, анбор, таҷҳизот (индекси каноникӣ)

> **ҲОЛАТИ РАСМӢ: Phase 6 — procurement / warehouse / equipment.**
>
> ```
> main SHA:  <пас аз merge>
> CI run:    <пас аз merge> — 6/6 PASS
> tag:       <пас аз merge>
> ```
>
> Шоха: `feat/phase-6-procurement-warehouse`.
> Baseline: `origin/main` = `95df9c8` (tag-и Phase 5
> `phase-5-construction-management-complete` → `8388130`).

Ин файл **нуқтаи ягонаи вуруд** ба ҳуҷҷатҳои Phase 6 аст. Ҳар ҳисоботи нав бояд
аз ин ҷо истинод гирад — вагарна он гум мешавад.

Phase 6 се модули алоқаманд месозад: **таъминот** (таъминкунандагон, PR→RFQ→PO,
муҳаррики тасдиқ), **анбор** (феҳрист, ledger-и append-only, қабул, додан,
барӯйхатгирӣ) ва **таҷҳизот** (registry, таъинот, хизматрасонӣ) — backend-и
tenant-scoped (`/api/v1/{procurement,warehouse,equipment}/`) ва саҳифаҳои
dashboard-и Next.js.

---

## 1. Рақамҳои каноникӣ (ҳамаашон аз коди ВОҚЕӢ)

| Ченак | Қимат | Манбаъ |
|---|---|---|
| Backend тестҳои Phase 6 | **398 тест / 18 файл** | `pytest tests/test_procurement_*.py tests/test_warehouse_*.py tests/test_equipment*.py tests/test_phase6_*.py` |
| Моделҳо | **65** (27+29+9) | `apps/{procurement,warehouse,equipment}/models*.py` |
| Endpoint-ҳо | **45 ViewSet + 7 analytics view / 55 custom action** | `apps/*/urls.py`, `views*.py` |
| Мигратсияҳо | **11** (proc 0001–0004, wh 0001–0006, eq 0001) | `apps/*/migrations/` |
| Иҷозатҳои нав | **12** | `apps/permissions/constants.py:512–592` |
| Кодҳои хатои нав (§20) | **32** | `apps/common/api/errors.py:219–283` |
| Рӯйдодҳои realtime | **30** (13/12/5) | `apps/*/events.py` |
| Celery beat | **7 task** | `config/settings/base.py:317–351` |
| api-client тест | **622** (аз он 285 contract-и Phase 6) | `packages/api-client` |
| i18n | **57 parity** (19×3); калидҳо 426/453/225 (tg) | `packages/i18n/src/{procurement,warehouse,equipment}` |
| Component тест | **119+** (21 файл) | се workspace-и dashboard |
| E2E Phase 6 | **47 тест / 24 spec** (ду давр сабз); full ≥291 | `e2e/{procurement,warehouse,equipment}` |
| Smoke | **28 қадам / 93 санҷиш** PASS×2 + fault + SelfTest | `infrastructure/scripts/phase6-smoke.ps1` |
| Саҳифаҳои frontend | **52** (18/26/8) | `app/(protected)/{procurement,warehouse,equipment}` |
| Аудити мухолифатӣ | **46 агент, 38 бозёфт** (4 critical, 9 high — ҳама ислоҳ) | SECURITY report |

Ҷойгузинҳои SHA/RUN/TAG пас аз merge пур мешаванд.

---

## 2. Се app ва доменҳояшон

| App | Доменҳо | Роутерҳои асосӣ |
|---|---|---|
| **procurement** | foundation (sequences, approvals) · suppliers · PR/RFQ/quotations · PO/deliveries · analytics | `suppliers`, `purchase-requests`, `rfqs`, `purchase-orders`, `analytics/*` |
| **warehouse** | catalog (units, materials) · stock ledger · receiving (GRN, supplier-returns) · issues/consumption/returns/waste · transfers · counts · analytics | `materials`, `stock-items`, `movements`, `goods-receipts`, `material-issues`, `stock-counts` |
| **equipment** | registry · assignments · usage/meter · maintenance · downtime · analytics | `equipment`, `assignments`, `maintenance-records`, `downtimes` |

Самти вобастагӣ: `warehouse → procurement` (GRN→PO), cycle нест.

---

## 3. Ҳисоботҳои каноникии Phase 6

| Ҳуҷҷат | Чӣ дар он аст |
|---|---|
| [`PHASE_6_DISCOVERY_TJ.md`](PHASE_6_DISCOVERY_TJ.md) | Discovery-и ПЕШ аз код: чӣ мавҷуд аст ва такрор намешавад |
| [`PHASE_6_REQUIREMENTS_MATRIX_TJ.md`](PHASE_6_REQUIREMENTS_MATRIX_TJ.md) | §10–§18: банд → файл → тест → ҳолат |
| [`PHASE_6_DOMAIN_REPORT_TJ.md`](PHASE_6_DOMAIN_REPORT_TJ.md) | 65 модел, инвариантҳо, панҷ қарори меъморӣ |
| [`PHASE_6_API_REPORT_TJ.md`](PHASE_6_API_REPORT_TJ.md) | Router-ҳо, 55 action, кодҳои хато, иҷозатҳо |
| [`PHASE_6_FRONTEND_REPORT_TJ.md`](PHASE_6_FRONTEND_REPORT_TJ.md) | 52 саҳифа, api-client, i18n, 409, гейти иҷозат |
| [`PHASE_6_SECURITY_REPORT_TJ.md`](PHASE_6_SECURITY_REPORT_TJ.md) | Аудити мухолифатӣ: 46 агент, 38 бозёфт, ислоҳҳо + назорати мусбат |
| [`PHASE_6_TEST_REPORT_TJ.md`](PHASE_6_TEST_REPORT_TJ.md) | Рақамҳои воқеии тестҳо бо фармонҳо |
| [`PHASE_6_PERFORMANCE_REPORT_TJ.md`](PHASE_6_PERFORMANCE_REPORT_TJ.md) | 93 индекс, кэш, қулфҳо; limitation-и §25 |
| [`PHASE_6_ACCESSIBILITY_REPORT_TJ.md`](PHASE_6_ACCESSIBILITY_REPORT_TJ.md) | ARIA, focus-trap, маҳдудиятҳо (axe) |
| [`PHASE_6_PRODUCTION_REPORT_TJ.md`](PHASE_6_PRODUCTION_REPORT_TJ.md) | Smoke 28/93, fault-injection, SelfTest, beat |
| [`PHASE_6_CI_REPORT_TJ.md`](PHASE_6_CI_REPORT_TJ.md) | Гейтҳои нав + камбудии `ci.yml:166` |
| [`PHASE_6_HANDOFF_TJ.md`](PHASE_6_HANDOFF_TJ.md) | Ҳолати ниҳоӣ, шарти merge, carryover ба Phase 7 |

---

## 4. Панҷ қарори меъмории калидӣ (муфассал дар DOMAIN)

1. **NumberSequence бо `select_for_update`, на `F()+1`** — рақами ҳуҷҷат
   concurrency-safe ва пас аз issue immutable.
2. **Муҳаррики умумии тасдиқ** — ApprovalPolicy/Step/Decision; пас аз аудит занҷир
   воқеан қадам-ба-қадам иҷро мешавад (`advance_chain`), SoD ҳатто бе policy.
3. **Ledger-и append-only** бо invariant-ҳо дар DB, transfer-ҷуфти пайванддор ва
   reversal-и танҳо-тавассути-ҳуҷҷат.
4. **GoodsReceipt дар warehouse зиндагӣ мекунад** (stock-ро тағйир медиҳад), ба PO
   FK дорад — вобастагӣ як самт.
5. **equipment иҷозатҳои warehouse-ро реюз мекунад** — коди нави `equipment.*` нест;
   registry бо `DailyReportEquipmentEntry`-и Phase 5 тавассути FK-и nullable васл аст.

---

## 5. Қоидаҳои ҳуҷҷатнигорӣ

1. Ҳар рақам бо фармони воқеан иҷрошуда; фармон дар худи ҳисобот.
2. `PASS` танҳо бо далели `файл:сатр` ё номи тест; чизи нобуда — limitation.
3. Матн тоҷикӣ; номҳои техникӣ англисӣ.
4. ROOT README-ро ин ҳисоботҳо ламс НАМЕКУНАНД (оркестратор мекунад).
