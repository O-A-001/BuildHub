# Аудити ҳисоботҳо — қарор барои ҳар файл

Ин ҳуҷҷат сабт мекунад, ки бо ҳар яке аз **32 файли аслии** папкаи
`implementation-reports` чӣ карда шуд ва чаро.

Манбаи асосии ҳақиқат: [`PHASE_1_2_FINAL_SUMMARY_TJ.md`](./PHASE_1_2_FINAL_SUMMARY_TJ.md)

## Усул

1. Ҳар 32 файл пурра хонда шуд.
2. Ҳар даъво бо ҳолати тасдиқшуда муқоиса гардид:
   `main` HEAD `8c9ce36`, CI run `30199109063` (6/6), tag → `8c9ce36`,
   352 тести backend, 62 unit, 123 component, 28 Playwright, `mypy` блоккунанда.
3. Дубликат бо `md5sum` санҷида шуд — **дубликати айнан ёфт нашуд**.
4. Файли холӣ ё 0-байтӣ санҷида шуд — **ёфт нашуд**.
5. Рақамҳои баҳснок аз худи код гирифта шуданд, на аз ҳисоботҳо:
   `pytest --collect-only` барои шумораи тестҳо, санҷиши мустақими
   `Meta.fields` барои шумораи майдонҳо, `grep` дар `docker-compose*.yml`
   барои директивҳои hardening.

## Ҷамъбаст

| | |
|---|---|
| Файлҳои аслӣ | 32 |
| Canonical (root) | 8 + 2 ёрирасон |
| Архившуда | 23 |
| **Нестшуда** | **0** |
| Зиддиятҳои ёфтшуда | 234 дар 32 файл |
| Зиддият дар файлҳои canonical | ислоҳ шуд |
| Зиддият дар файлҳои архив | ҳамчун таърих боқӣ монд + огоҳии WARNING |

Ҳеҷ файл нест карда нашуд. Ҳар кадоме далели таърихии ягона дошт — сабаби
решагии камбудии дигар вуҷуднадошта, рақами «пеш аз ислоҳ», ё асосноккунии
қарори техникӣ.

## Луғати ҳолат

| Ҳолат | Маъно |
|-------|-------|
| `CANONICAL` | Ҳолати ҷориро дуруст нишон медиҳад ва манбаи асосист |
| `KEEP_SUPPORTING` | Ҷорӣ ва дуруст, вале маълумотномаи ёрирасон |
| `SUPERSEDED` | Мавзӯаш дар ҳисоботи навтар пурра пӯшида шудааст |
| `OUTDATED` | Рақам/run/commit-и кӯҳнаро ҳамчун ҳолати ҷорӣ нишон медод |
| `CONTRADICTORY` | Бо ҳолати тасдиқшуда зиддият дошт |
| `DUPLICATE` | Мазмунаш такрор мешуд |
| `INCOMPLETE` | Нотамом ё бе далел |

`DELETE_SAFE` ба ҳеҷ файл дода нашуд.

## Матритса

| Файл | Мавзӯъ | Ҳолат | Мушкил | Қарор | Ҷойи ниҳоӣ |
|------|--------|-------|--------|-------|------------|
| `DOCKER_AUDIT_BEFORE_FIX.md` | docker audit (пеш аз ислоҳ) | SUPERSEDED | 8 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/DOCKER_AUDIT_BEFORE_FIX.md` |
| `DOCKER_FIX_REPORT.md` | docker fix (build/compose/image) | CONTRADICTORY | 10 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/DOCKER_FIX_REPORT.md` |
| `DOCKER_SECURITY_REVIEW.md` | docker security | CONTRADICTORY | 6 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/DOCKER_SECURITY_REVIEW.md` |
| `DOCKER_SMOKE_TEST_REPORT.md` | docker smoke/health | OUTDATED | 8 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/DOCKER_SMOKE_TEST_REPORT.md` |
| `PHASE_1_2_BACKUP_RESTORE_TJ.md` | backup | CANONICAL | мушкил нест | canonical; номаш ба `PHASE_1_2_FINAL_BACKUP_RESTORE_TJ.md` иваз шуд | root / `PHASE_1_2_FINAL_BACKUP_RESTORE_TJ.md` |
| `PHASE_1_2_CI_FINAL_TJ.md` | CI | CANONICAL | 12 зиддият — ислоҳ шуд | canonical; номаш ба `PHASE_1_2_FINAL_CI_REPORT_TJ.md` иваз шуд | root / `PHASE_1_2_FINAL_CI_REPORT_TJ.md` |
| `PHASE_1_2_CI_REPORT.md` | CI + Docker/infrastructure evidence | OUTDATED | 12 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_2_CI_REPORT.md` |
| `PHASE_1_2_COMPLETION_DISCOVERY_TJ.md` | discovery | OUTDATED | 10 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_2_COMPLETION_DISCOVERY_TJ.md` |
| `PHASE_1_2_FINAL_REQUIREMENTS_MATRIX_TJ.md` | матритсаи талабот | CANONICAL | 6 зиддият — ислоҳ шуд | canonical; ном бетағйир | root / `PHASE_1_2_FINAL_REQUIREMENTS_MATRIX_TJ.md` |
| `PHASE_1_2_FRONTEND_FINAL_TJ.md` | frontend | KEEP_SUPPORTING | 4 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_2_FRONTEND_FINAL_TJ.md` |
| `PHASE_1_2_GAP_FIX_REPORT.md` | аудит + ислоҳи камбудиҳо (53 ёфта, root cause → fix → test → commit) | KEEP_SUPPORTING | 5 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_2_GAP_FIX_REPORT.md` |
| `PHASE_1_2_HANDOFF.md` | handoff | OUTDATED | 10 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_2_HANDOFF.md` |
| `PHASE_1_2_HANDOFF_FINAL_TJ.md` | handoff | CANONICAL | 7 зиддият — ислоҳ шуд | canonical; номаш ба `PHASE_1_2_FINAL_HANDOFF_TJ.md` иваз шуд | root / `PHASE_1_2_FINAL_HANDOFF_TJ.md` |
| `PHASE_1_2_LAST_GAPS_DISCOVERY_TJ.md` | discovery (камбудиҳои Unit API + гейти mypy) — снапшоти ПЕШ АЗ ИСЛОҲ | SUPERSEDED | 13 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_2_LAST_GAPS_DISCOVERY_TJ.md` |
| `PHASE_1_2_MAIN_MERGE_VALIDATION_TJ.md` | merge ба main + tag; race-ҳои CI дар frontend-e2e | OUTDATED | 7 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_2_MAIN_MERGE_VALIDATION_TJ.md` |
| `PHASE_1_2_MYPY_FINAL_TJ.md` | mypy (аз advisory то blocking) | KEEP_SUPPORTING | 4 зиддият — ислоҳ шуд | дар root мемонад — маълумотномаи ҷорӣ (асоснокӣ дар README) | root / `PHASE_1_2_MYPY_FINAL_TJ.md` |
| `PHASE_1_2_PRODUCTION_VALIDATION_TJ.md` | production | CANONICAL | 1 зиддият — ислоҳ шуд | canonical; номаш ба `PHASE_1_2_FINAL_PRODUCTION_REPORT_TJ.md` иваз шуд | root / `PHASE_1_2_FINAL_PRODUCTION_REPORT_TJ.md` |
| `PHASE_1_2_REQUIREMENTS_MATRIX.md` | requirements matrix | SUPERSEDED | 9 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_2_REQUIREMENTS_MATRIX.md` |
| `PHASE_1_2_SECURITY_FINAL_TJ.md` | амният | CANONICAL | 5 зиддият — ислоҳ шуд | canonical; номаш ба `PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md` иваз шуд | root / `PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md` |
| `PHASE_1_2_SECURITY_REVIEW.md` | security | CONTRADICTORY | 6 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_2_SECURITY_REVIEW.md` |
| `PHASE_1_2_TEST_FINAL_TJ.md` | тестҳо | CANONICAL | 3 зиддият — ислоҳ шуд | canonical; номаш ба `PHASE_1_2_FINAL_TEST_REPORT_TJ.md` иваз шуд | root / `PHASE_1_2_FINAL_TEST_REPORT_TJ.md` |
| `PHASE_1_2_TEST_REPORT.md` | test | OUTDATED | 10 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_2_TEST_REPORT.md` |
| `PHASE_1_2_UNIT_API_COMPLETION_TJ.md` | unit API (матритсаи қарори майдонҳо, филтрҳо, нархгузорӣ) | KEEP_SUPPORTING | 4 зиддият — ислоҳ шуд | дар root мемонад — маълумотномаи ҷорӣ (асоснокӣ дар README) | root / `PHASE_1_2_UNIT_API_COMPLETION_TJ.md` |
| `PHASE_1_FINAL_ACCEPTANCE.md` | acceptance / requirements verdict | CONTRADICTORY | 8 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_FINAL_ACCEPTANCE.md` |
| `PHASE_1_HANDOFF.md` | handoff / runbook | OUTDATED | 9 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_HANDOFF.md` |
| `PHASE_1_IMPLEMENTATION_REPORT.md` | implementation summary / architecture inventory | OUTDATED | 12 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_IMPLEMENTATION_REPORT.md` |
| `PHASE_1_OPEN_QUESTIONS.md` | open questions / decision register | OUTDATED | 4 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_OPEN_QUESTIONS.md` |
| `PHASE_1_SECURITY_CONTROL_MATRIX.md` | security control matrix (threat → control → test) | OUTDATED | 8 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_SECURITY_CONTROL_MATRIX.md` |
| `PHASE_1_TEST_REPORT.md` | test results / quality gates | SUPERSEDED | 12 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_1_TEST_REPORT.md` |
| `PHASE_2_DISCOVERY.md` | discovery / Phase 2 plan (foundation inventory + risk + subphase plan) | KEEP_SUPPORTING | 4 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_2_DISCOVERY.md` |
| `PHASE_2_FINAL_ACCEPTANCE.md` | acceptance / Phase 2 verdict + ҷадвали gap→commit | OUTDATED | 9 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_2_FINAL_ACCEPTANCE.md` |
| `PHASE_2_PROPERTY_INVENTORY.md` | implementation reference / меъмории Phase 2 (data model, business rules, API surface) | KEEP_SUPPORTING | 8 зиддият | архив + огоҳии WARNING | `archive/phase-1-2/PHASE_2_PROPERTY_INVENTORY.md` |

## Зиддиятҳои асосии ислоҳшуда

| Пеш | Баъд | Файлҳо |
|-----|------|--------|
| CI run `30150701146` / `30156746777` / `30198473057` ҳамчун run-и ҷорӣ | run `30199109063` дар `main` | матритса, CI, handoff |
| `tag → e3f03e7` | `tag → 8c9ce36` | handoff |
| SHA `fd028d8` / `4ba5d44` / `e3f03e7` ҳамчун HEAD | `8c9ce36` | CI, handoff, матритса |
| `294 passed` backend | `352 passed` | матритса, CI |
| `47 passed` frontend unit | `62 passed` | CI |
| `59 тести component` | `123` | матритса, handoff |
| `14 тести Playwright` | `28` | матритса, handoff |
| `mypy (маслиҳатӣ)` / advisory | `mypy` блоккунанда, `Success` дар 166 файл | CI |
| «`frontend-e2e` ва `production-smoke` ҳанӯз иҷро нашудаанд» | ҳарду дар run `30199109063` сабзанд | CI |
| «Component tests ҳангоми набудани harness огоҳӣ медиҳанд» | harness мавҷуд ва блоккунанда | CI |
| Матритса: `Phase 2 — backend: 36` | `24` (шумораи воқеии сатрҳо) | матритса |
| `test_project_building_media.py ~20` | `22` (аз `pytest --collect-only`) | тестҳо |
| `test_throttling.py —` / `test_audit_retention.py —` / `test_openapi_schema.py —` | `11` / `14` / `5` | тестҳо |
| «Escalation-и RBAC: PASS (аудити қаблӣ)» бе далел | номи файлҳои тест бо шумора | амният |
| «E2E-и амниятӣ дар браузер — қисман» | 28 тести Playwright, аз ҷумла барқарорсозии сессия аз cookie | амният |
| `UnitSerializer (detail): 58` | `65`; модел `68` майдони concrete | майдонҳои `Unit` |
| Тақсимоти қарорҳо `40/9/12/1` = 62 | `45/10/10/3` = **68** | майдонҳои `Unit` |
| Даъвои «токен дар `localStorage`» ҳамчун accepted risk | хатар ҳал шуд; дар архив бо огоҳӣ | амният, архив |

## Хатарҳои кушода, ки ошкор сабт шуданд

Ҳангоми аудит маълум шуд, ки як ҳисоботи архив (`DOCKER_SECURITY_REVIEW.md`)
ду банди hardening-и **кушода**-ро номбар мекунад. Дар код санҷида шуд:

```
grep -n "no-new-privileges|cap_drop|read_only|security_opt"   docker-compose.yml docker-compose.prod.yml
-> холӣ
```

Ин бандҳо воқеан татбиқ нашудаанд, бинобар ин ба
[ҳисоботи амниятӣ](./PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md) ҳамчун хатари
кушодаи дараҷаи паст бо асоснокунӣ гузаронида шуданд — на хомӯшона партофта.

Баръакс, огоҳии архив дар бораи race-и migration (worker/beat бе
`depends_on`-и backend) санҷида шуд ва **ҳал шудааст**:

```
celery-worker / celery-beat:
  RUN_MIGRATIONS: "0"
  depends_on: backend: {condition: service_healthy}
```

## Он чи нест карда нашуд ва чаро

| Файл | Чаро нигоҳ дошта шуд |
|------|---------------------|
| `PHASE_1_FINAL_ACCEPTANCE.md` | Ягона реестри 9 gap-и Phase 1 бо commit SHA |
| `PHASE_2_FINAL_ACCEPTANCE.md` | Ҷадвали Gap → Commit (7 commit) ва далели он ки `phase2-smoke.ps1` худаш false PASS медод |
| `DOCKER_AUDIT_BEFORE_FIX.md` | Сабаби решагии нокомии build ва андозаи context-и «пеш» (714 MB) |
| `PHASE_2_PROPERTY_INVENTORY.md` | Mapping-и business rule → коди хато ва муҳофиз аз formula injection |
| `PHASE_1_2_MAIN_MERGE_VALIDATION_TJ.md` | Усули ташхиси панҷ камбудии «танҳо дар CI» (ҷамъбасташ ба ҳисоботи CI гузашт) |
| `PHASE_1_2_FRONTEND_FINAL_TJ.md` | Рӯйхати 34 route ва тавсифи муфассали i18n |
| боқимонда | Ҳар кадоме контекст ё сабаби решагии ягона дорад |
