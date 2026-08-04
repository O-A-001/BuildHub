# BuildHub — ҳисоботҳои иҷро

## Манбаи асосии ҳақиқат

```
Phase 1–2:  PHASE_1_2_FINAL_SUMMARY_TJ.md
Phase 3:    phase-3/PHASE_3_REQUIREMENTS_MATRIX_TJ.md + phase-3/PHASE_3_HANDOFF_TJ.md
Phase 4:    phase-4/PHASE_4_REQUIREMENTS_MATRIX_TJ.md + phase-4/PHASE_4_15_AUDIT_TJ.md
Phase 5:    phase-5/PHASE_5_REQUIREMENTS_MATRIX_TJ.md + phase-5/PHASE_5_HANDOFF_TJ.md
```

Агар ду ҳуҷҷат бо ҳам мухолиф бошанд, [ҳисоботи
ниҳоӣ](./PHASE_1_2_FINAL_SUMMARY_TJ.md) ҳоким аст.

## Ҳолати расмӣ

```
Phase 1:     CLOSED
Phase 2:     CLOSED
Phase 3:     CLOSED
Phase 4:     CLOSED
Phase 5:     CLOSED

Phase 5 main SHA:  8388130808bec8c77e52ea117ffbac13186b009b
Phase 5 CI run:    30954133301 — 6/6 PASS
Phase 5 tag:       phase-5-construction-management-complete → 8388130
Ҳисоботҳои Phase 5: [phase-5/README.md](./phase-5/README.md)

Phase 4 main SHA:  70bf96ae2d6febac9b1596a665e4ea1c3207d277
Phase 4 CI run:    30788498452 — 6/6 PASS
Phase 4 tag:       phase-4-public-sales-website-complete → 70bf96a
Ҳисоботҳои Phase 4: [phase-4/README.md](./phase-4/README.md)

Phase 3 main SHA:  27a228dce8e186a2bf381dc80579fe31932f684f
Phase 3 CI run:    30455208842 — 6/6 PASS
Phase 3 tag:       phase-3-sales-crm-complete → 27a228d
Ҳисоботҳои Phase 3: [phase-3/README.md](./phase-3/README.md)

Phase 2 main SHA:  8c9ce36afc50b3df2aad097d3c73cdb2d607493f
Phase 2 CI run:    30199109063 — 6/6 PASS
Phase 2 tag:       phase-2-property-inventory-complete → 8c9ce36
```

## Ҳисоботҳои canonical

| Файл | Мақсад | Кай хондан лозим | Далели асосӣ |
|------|--------|------------------|--------------|
| [`PHASE_1_2_FINAL_SUMMARY_TJ.md`](./PHASE_1_2_FINAL_SUMMARY_TJ.md) | Ҳолати расмии Phase 1 + 2 дар як ҳуҷҷат | Ҳамеша аввал | SHA, run, tag, ҳамаи рақамҳои гейт, 10 камбудии муҳимтарини ислоҳшуда |
| [`PHASE_1_2_FINAL_REQUIREMENTS_MATRIX_TJ.md`](./PHASE_1_2_FINAL_REQUIREMENTS_MATRIX_TJ.md) | Матритсаи 80 банди талабот | Ҳангоми санҷиши acceptance ё пурсиши «оё X кор мекунад?» | Барои ҳар банд файл + тест + фармон |
| [`PHASE_1_2_FINAL_TEST_REPORT_TJ.md`](./PHASE_1_2_FINAL_TEST_REPORT_TJ.md) | Ҳамаи гейтҳои сифат ва рақамҳои тест | Ҳангоми тағйири код ва санҷиши регрессия | 352 backend, 62 unit, 123 component, 28 E2E; пӯшиш; ҳудуди query |
| [`PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md`](./PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md) | Контролҳои амниятӣ ва хатарҳои кушода | Пеш аз роҳандозӣ ва ҳангоми аудити амният | Cookie-и HttpOnly, CSRF, CSP, изолятсияи tenant, escalation, чор банди кушодаи hardening |
| [`PHASE_1_2_FINAL_CI_REPORT_TJ.md`](./PHASE_1_2_FINAL_CI_REPORT_TJ.md) | Job-ҳои CI, run-и расмӣ, таърихи расидан ба сабз | Ҳангоми афтидани CI ё тағйири workflow | 6 job, ҳамаашон блоккунанда; панҷ камбудии «танҳо дар CI» бо усули ташхис |
| [`PHASE_1_2_FINAL_PRODUCTION_REPORT_TJ.md`](./PHASE_1_2_FINAL_PRODUCTION_REPORT_TJ.md) | Stack-и production ва smoke | Пеш аз роҳандозӣ | 8/8 healthy, танҳо nginx кушода, сарлавҳаҳои амниятӣ |
| [`PHASE_1_2_FINAL_BACKUP_RESTORE_TJ.md`](./PHASE_1_2_FINAL_BACKUP_RESTORE_TJ.md) | Drill-и backup ва барқарорсозӣ | Ҳангоми танзими сиёсати backup | Барқарорсозӣ ба PostgreSQL-и ҷудогона, баробарии шумораи сатрҳо |
| [`PHASE_1_2_FINAL_HANDOFF_TJ.md`](./PHASE_1_2_FINAL_HANDOFF_TJ.md) | Фармонҳо ва нуктаҳои амалиётӣ | Ҳангоми оғози кор бо repository | Фармонҳои гейт, талаботи секрети production, огоҳиҳои амалиётӣ |
| [`phase-4/PHASE_4_REQUIREMENTS_MATRIX_TJ.md`](./phase-4/PHASE_4_REQUIREMENTS_MATRIX_TJ.md) | Матритсаи 78 банди талаботи Phase 4 (4.1–4.14) | Ҳангоми санҷиши acceptance-и вебсайти оммавӣ | Барои ҳар банд файл + тест + фармон; 77 `PASS`, 1 `MISSING` |
| [`phase-4/PHASE_4_15_AUDIT_TJ.md`](./phase-4/PHASE_4_15_AUDIT_TJ.md) | **Аудити мухолифатии 4.15** — он чи ПАС АЗ «ҳама гейтҳо сабз» ёфт шуд | Пеш аз эътимод ба гейти сабз; ҳангоми навиштани гейти нав | Се ихроҷи маълумот, ду feature-и васлнашуда, ҳашт гейти нагазанда, ду блокери CI, ду даъвои сохтаи худи ҳисоботҳо |
| [`REPORT_AUDIT_MATRIX_TJ.md`](./REPORT_AUDIT_MATRIX_TJ.md) | Қарор барои ҳар файли ин папка | Ҳангоми ҷустуҷӯи ҳисоботи кӯҳна | Ҳолат, мушкил, қарор ва ҷойи ниҳоии ҳар 32 файли аслӣ |

## Ҳисоботҳои ёрирасон

Ин ду файл дар root мемонанд, зеро маълумотномаи ҶОРӢ ва муфассал доранд, ки
ба ҳисоботи ниҳоӣ ғунҷонида намешавад. Онҳо superseded НЕСТАНД.

| Файл | Чаро дар root мемонад |
|------|----------------------|
| [`PHASE_1_2_UNIT_API_COMPLETION_TJ.md`](./PHASE_1_2_UNIT_API_COMPLETION_TJ.md) | Ҷадвали қарор барои ҳар яке аз **68 майдони** модели `Unit` (`EXPOSED_READ_WRITE` / `EXPOSED_READ_ONLY` / `INTERNAL_ONLY` / `MUTATED_BY_SPECIAL_ACTION`). Ин маълумотномаест, ки ҳангоми ҳар тағйири serializer лозим мешавад |
| [`PHASE_1_2_MYPY_FINAL_TJ.md`](./PHASE_1_2_MYPY_FINAL_TJ.md) | Тасниф ва ислоҳи 82 finding-и `mypy`, аз ҷумла асосноккунии чор `# type: ignore`-и боқимонда. Ҳангоми пайдо шудани хатои нави тип ин ҳуҷҷат қарорҳои қаблиро мефаҳмонад |

## Архив

```
archive/phase-1-2/
```

23 ҳисоботи таърихӣ. Онҳо:

- ҳолати ҷориро **нишон намедиҳанд**;
- метавонанд рақами тест, commit ва CI run-и кӯҳна дошта бошанд;
- **барои acceptance ё қарор истифода нашаванд**.

Ҳар файли архив дар аввалаш огоҳии `> [!WARNING]` дорад, ки ба ҳисоботи ниҳоӣ
ишора мекунад. Ҳеҷ файл нест карда нашудааст — ҳар кадоме далели таърихии
ягона дорад (сабаби решагии камбудии дигар вуҷуднадошта, рақами «пеш аз ислоҳ»,
асосноккунии қарори техникӣ).

Рӯйхати гурӯҳбандишуда ва далели ягонаи ҳар файл дар
[`archive/phase-1-2/README.md`](./archive/phase-1-2/README.md).

## Қоидаи навсозӣ

Ҳангоми тағйири ҳолати лоиҳа:

1. Аввал [ҳисоботи ниҳоӣ](./PHASE_1_2_FINAL_SUMMARY_TJ.md)-ро нав кунед — SHA,
   run, tag ва рақамҳои гейт танҳо дар як ҷо якҷоя ҳастанд.
2. Сипас ҳисоботи мавзӯии дахлдорро.
3. Ҳисоботи архивро нав накунед — онҳо сабти таърих мебошанд.
4. Ҳисоботе, ки худро «final» ё «current» меномад, набояд дар архив бошад.
