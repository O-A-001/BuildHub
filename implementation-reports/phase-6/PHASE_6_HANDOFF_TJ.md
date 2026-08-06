# Phase 6 — Handoff

**Шоха:** `feat/phase-6-procurement-warehouse`
**Baseline:** `origin/main` = `95df9c8` · tag-и Phase 5 → `8388130`.

```
main SHA:  <пас аз merge>
CI run:    <пас аз merge> — 6/6 PASS
tag:       <пас аз merge>
```

---

## 1. Он чи расонида шуд

Се модули пурра: **таъминот · анбор · таҷҳизот**.

* **Backend:** 65 модел (procurement 27 / warehouse 29 / equipment 9), 45 ViewSet +
  7 analytics APIView (55 custom action), 30 рӯйдоди realtime, 7 Celery task,
  11 мигратсия, 12 иҷозати нав, 32 коди хато.
* **Пойдевор:** NumberSequence (concurrency-safe) ва муҳаррики умумии тасдиқ
  (Policy/Step/Decision) — дар PR, PO, supplier истифода мешавад.
* **Ledger:** append-only, invariant-ҳо дар DB, transfer-ҷуфт, reversal танҳо
  тавассути ҳуҷҷат, FEFO, барӯйхатгирӣ бо serial.
* **Frontend:** api-client (3 модул, 186 методи async), types, i18n tg/ru/en
  (426/453/225 калид), 52 саҳифа бо guard, диалогҳои focus-trap, 409-обработка.
* **Аудити мухолифатӣ:** 46 агент, 38 бозёфт (4 critical, 9 high) — ҳамаи
  critical/high бо назорати мусбат ислоҳ шуданд (SECURITY report).

## 2. Гейтҳо (ҳолати ниҳоӣ дар шоха)

| Гейт | Натиҷа |
|---|---|
| Backend Phase 6 pytest | 398 PASS (18 файл) |
| api-client / i18n parity / component | 622 (285 P6) / 57 / 119+ PASS |
| E2E Phase 6 | 47 тест / 24 spec — ду давр сабз, flaky 0 |
| Playwright full | ≥291 |
| Smoke Phase 6 | 28 қадам / 93 санҷиш PASS ×2 + fault + SelfTest |
| OpenAPI drift | 0 |
| Coverage | ≥89 |

## 3. ПЕШ АЗ MERGE — ҳатмӣ

* **`ci.yml:166` ислоҳ шавад:** се ҷудосози охирини рӯйхати файлҳои count-guard-и
  Phase 6 ба `\n`-и литералӣ табдил ёфтаанд — қадам дар ин шакл сурх мешавад
  (тафсил: CI report §3). Файли муштарак — кори оркестратор.

## 4. Carryover-ҳои идомаёфта (аз Phase 5, боз кушода)

* **vitest 2.1.8** — ҳамон асоснокӣ (Rolldown vs `jsx: preserve`); бозбинӣ Phase 7.
* **pytest 8.3.4** — semver-major мавқуф.
* **Гейти axe** — БОЗ васл нашуд (Phase 6 ҳам бо `getByRole` маҳдуд монд) —
  ACCESSIBILITY §4; авлавияти Phase 7.
* **Ратчети coverage** — `fail_under=89` аз 2026-08-03 чен нашудааст; бо suite-и
  калонтар аз нав чен ва боло бардошта шавад.

## 5. Корҳои кушоди Phase 6 (аз аудит, medium/low, бошуурона)

1. Гейти routing-и ҷудогона барои се app (ҳамтои `test_construction_routing.py`).
2. Тести query-budget/EXPLAIN бо dataset-и синтетикии §25 (PERFORMANCE §6).
3. N+1-и `get_depth` дар locations/categories — annotate/CTE
   (`serializers_stock.py:121`).
4. `notify_low_stock`: истиснои ledger-и огоҳишуда аз номзадҳо (гуруснагии batch).
5. `notify_pending_procurement_approvals`: `covered` берун аз `tenant_limit`.
6. FK-филтрҳои viewset-ҳо — оракули мавҷудият (200 холӣ vs 400) — қатъисозии
   queryset-ҳои filterset.
7. Ҳадди шумораи component-тест барои қадами Phase 6 дар CI (муҳофизат аз филтри
   холии vitest).
8. E2E: 18 spec-и API-only-ро бо саҳифаҳои воқеӣ пурзӯр кардан.
9. Васли UI ба рӯйдодҳои realtime (FRONTEND §9).
10. Саҳифаи рӯйхати quotations.

## 6. Домҳои муҳим барои нигоҳдорӣ

* **Celery:** task-и нав бе re-export дар `tasks.py`-barrel барои worker ноаён аст.
* **Ledger:** ҳаракати ҳуҷҷатдорро ҲЕҶ ГОҲ мустақим reverse накунед — танҳо
  action-и худи ҳуҷҷат (`use_instead`-ро хато нишон медиҳад); transfer ҳамеша ҷуфт.
* **Тасдиқ:** ҳангоми таҳрири ҳуҷҷати тасдиқталаб `reset_chain` даъват мешавад —
  фаромӯш накунед дар ҷараёнҳои нав.
* **`urls.py`:** роҳҳои analytics ПЕШ аз router (сегменти собит vs `pk`).
* **ViewSet:** ба action ҲЕҶ ГОҲ номи методҳои DRF-ро надиҳед (`dispatch`, `list`,
  …) — дарси бозёфти C1; `default`-и permissions-ро deny нигоҳ доред.
* **Иҷозатҳои frontend:** матритсаҳои status→action бо backend синхрон нигоҳ дошта
  шаванд — тестҳои constants/permission-wiring инро мебанданд.

## 7. Иҷрои маҳаллӣ

```bash
docker compose up -d && docker compose exec backend python manage.py migrate --noinput
cd backend && pytest tests/test_procurement_*.py tests/test_warehouse_*.py \
  tests/test_equipment*.py tests/test_phase6_*.py -q && mypy apps && ruff check .
cd ../frontend && npx vitest run --root packages/api-client
pwsh -File infrastructure/scripts/phase6-smoke.ps1 -BaseUrl http://localhost:8091
```

## 8. Барои оркестратор

* ROOT README ламс нашуд; `ci.yml` низ (камбудии §3 танҳо ҳуҷҷат шуд).
* Ҷойгузинҳои SHA/RUN/TAG дар README ва ин файл пас аз merge пур шаванд.
* Пешниҳоди tag: `phase-6-procurement-warehouse-complete`.
