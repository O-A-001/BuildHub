# Phase 3 (Sales CRM) — индекси ҳисоботҳо

## Манбаи асосии ҳақиқат

```
PHASE_3_REQUIREMENTS_MATRIX_TJ.md   +   PHASE_3_HANDOFF_TJ.md
```

Агар ду ҳуҷҷати ин папка бо ҳам мухолиф бошанд, ин ду ҳокиманд. Барои
ҳолати расмии Phase 1–2 ниг.
[`../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../PHASE_1_2_FINAL_SUMMARY_TJ.md).

## Ҳолати расмӣ

```
Phase 1–2:   CLOSED (main 8c9ce36, CI 30199109063 — 6/6)
Phase 3:     иҷро анҷом ёфт; ҳамаи 18 банди доира PASS;
             acceptance-и ниҳоӣ гузашт — ҳамаи 12 gap (G1–G12) БАСТА
             (ниг. PHASE_3_FINAL_ACCEPTANCE_DISCOVERY_TJ.md)

Шоха:        fix/phase-3-final-acceptance
             (аз merge-и a33cd10; таърихи пешина:
             feat/phase-3-sales-crm → feat/phase-3-frontend-integration)
CI run:      30362715176 (sha 9f128f3, 6/6 success) — охирин run-и шоха
Гейтҳо:      backend 1717 (SQLite ВА PostgreSQL, coverage 91%, 0 skip);
             component 1153 (68 файл); пакетҳо 95; Playwright пурра 103/103
Smoke:       CRM пурра бо CPU 20×: 75/75 (48.1m, 0 flaky, 0 retry);
             smoke PASS — 68 қадам, ду иҷрои пайдарпай (8081 ва 8091)
Main SHA:    (пас аз merge ба main ворид мешавад: MAIN_SHA)
Main run:    (пас аз merge ба main ворид мешавад: MAIN_RUN)
Tag:         (пас аз merge ба main ворид мешавад: TAG)
```

## Ҳисоботҳои ҷорӣ (canonical)

| Файл | Мақсад | Кай хондан лозим |
|------|--------|------------------|
| [`PHASE_3_REQUIREMENTS_MATRIX_TJ.md`](./PHASE_3_REQUIREMENTS_MATRIX_TJ.md) | Матритсаи 18 банди доираи 3A–3R: ҳар банд PASS + далел (файл:сатр ё номи тест); бандҳои расман берун аз доира бо асос | Ҳангоми acceptance ё пурсиши «оё X кор мекунад?» |
| [`PHASE_3_HANDOFF_TJ.md`](./PHASE_3_HANDOFF_TJ.md) | Супурд: чӣ тайёр, фармонҳои иҷро ва санҷиш, 9 камбудии басташуда, маҳдудиятҳои маълум, қадамҳои тавсияшаванда | Ҳангоми оғози кор бо CRM ё пеш аз merge |
| [`PHASE_3_FINAL_ACCEPTANCE_DISCOVERY_TJ.md`](./PHASE_3_FINAL_ACCEPTANCE_DISCOVERY_TJ.md) | Acceptance-и ниҳоӣ: 12 gap-и false-PASS (G1–G12), ҳар кадом бо далел ва бо ҳолати БАСТА + чӣ гуна | Пеш аз merge ва ҳангоми аудити гейтҳо |
| [`PHASE_3_UI_ACCEPTANCE_TJ.md`](./PHASE_3_UI_ACCEPTANCE_TJ.md) | Қабули визуалии UI (§9/G11): 12 тести ui-acceptance — 3 viewport × 3 забон × нақшҳо × клавиатура | Ҳангоми саволи «UI дар мобилӣ/забонҳо чӣ ҳол дорад?» |
| Ҳамин `README.md` | Индекс ва ҳолати расмии Phase 3 | Ҳамеша аввал |

## Ҳисоботҳои таърихӣ

Инҳо далели таърихианд ва ТАҒЙИР ДОДА НАМЕШАВАНД. Рақамҳояшон ҳолати
лаҳзаи навишташударо инъикос мекунанд, на ҳолати ҷориро.

| Файл | Чиро сабт мекунад | Огоҳӣ |
|------|-------------------|-------|
| [`PHASE_3_DISCOVERY_TJ.md`](./PHASE_3_DISCOVERY_TJ.md) | Таҳлили оғоз: инфрасохтори истифодашаванда, қарори меъморӣ (`apps/crm` + `apps/reservations` ҷудо), матритсаи 3A–3R, хатарҳо, меъёри қабул | Матритсааш ҳолати ОҒОЗ аст (ҳама MISSING) — ҳолати ҷорӣ дар матритсаи ниҳоӣ |
| [`PHASE_3_PROGRESS_TJ.md`](./PHASE_3_PROGRESS_TJ.md) | Аксбардории миёнаи фаза: 556 тест, се домени аввал, рӯйхати он чи ҳанӯз намерасид | Рақамҳояш кӯҳнаанд (556 → 1717 тест; 55 → 71 иҷозати CRM); «Phase 3 анҷом наёфтааст»-и он ба ҳамон лаҳза дахл дорад |
| [`PHASE_3C_DICTIONARIES_AND_SEED_TJ.md`](./PHASE_3C_DICTIONARIES_AND_SEED_TJ.md) | Луғатҳо, meta ва `seed_sales_crm --demo` бо гейтҳои ҳамон рӯз | Рақамҳои гейт (1303 тест, 224 файли mypy) кӯҳнаанд |
| [`PHASE_3D_ANALYTICS_TJ.md`](./PHASE_3D_ANALYTICS_TJ.md) | Санҷиши performance-и analytics: фабрикаи dataset-и калон, 21 тест, буҷетҳои вақт | Ҷорист барои методология; рақамҳои гейти умумӣ дар матритсаи ниҳоӣ |
| [`frontend-agents/AGENT_QA_TJ.md`](./frontend-agents/AGENT_QA_TJ.md) | Ҳисоботи agent-и QA: сохтани 58 сенарияи аввалини E2E ва `phase3-smoke.ps1`, асосноккунии локаторҳо | Дар лаҳзаи навишт иҷрои воқеӣ ҳанӯз набуд; ҳоло маҷмӯаи e2e/crm то 75 тест васеъ шуда, 75/75 бо CPU 20× (0 flaky) тасдиқшуда |

## Қоидаи навсозӣ

1. Пас аз merge ба `main` се ҷойгузини «(пас аз merge ба main ворид
   мешавад: MAIN_SHA / MAIN_RUN / TAG)» дар ҳамин файл, дар матритса ва
   дар handoff бо ҳамон як қимат пур карда шаванд.
2. Пас аз merge ба `main` ҳолати расмӣ дар
   [`../README.md`](../README.md) нав шавад (Phase 3 → CLOSED).
3. Ҳисоботҳои таърихии ин папка ҳеҷ гоҳ таҳрир нашаванд — онҳо сабти
   таърихи расидан ба ҳолати ҷорӣ мебошанд.
