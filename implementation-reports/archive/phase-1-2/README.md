# Архиви ҳисоботҳои Phase 1 ва Phase 2

Ин файлҳо ҳисоботҳои **таърихӣ** мебошанд.

Онҳо метавонанд рақамҳои тест, commit-ҳо, CI run-ҳо ва даъвоҳои кӯҳнаро нишон
диҳанд. **Барои acceptance, қарор ё арзёбии ҳолати ҷорӣ истифода нашаванд.**

Ҳолати расмиро танҳо ҳисоботҳои `FINAL` дар директорияи болоӣ нишон медиҳанд.
Манбаи асосии ҳақиқат:
[`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

Ҳар файли ин ҷо дар аввалаш огоҳии `> [!WARNING]` дорад.

---

## Чаро инҳо нигоҳ дошта шудаанд

Ҳеҷ файл нест карда нашуд. Ҳар кадоме далели таърихии ягона дорад, ки дар
ҳисоботҳои ҷорӣ ба шакли ҷамъбастӣ гузаштааст, вале тафсилоти аслӣ метавонад
дар оянда лозим шавад — масалан сабаби решагии камбудие, ки дигар вуҷуд
надорад, ё рақами «пеш аз ислоҳ».

## Гурӯҳбандӣ

### Аудити Phase 1 (6 файл)

| Файл | Далели ягона |
|------|--------------|
| `PHASE_1_FINAL_ACCEPTANCE.md` | Реестри 9 gap-и Phase 1 бо commit SHA (`f5ad1a1`, `2644be5`, `dc376cd`, `378f63f`, `3262c1d`, `265098e`) |
| `PHASE_1_IMPLEMENTATION_REPORT.md` | Тавсифи аслии меъмории Phase 1 ва тартиби иҷро |
| `PHASE_1_HANDOFF.md` | Credential-и seed-и demo ва ҷараёни санҷиши login бо `curl` |
| `PHASE_1_TEST_REPORT.md` | Ҳолати тестҳо дар оғози Phase 1 (130 → 177) |
| `PHASE_1_SECURITY_CONTROL_MATRIX.md` | Матритсаи аввалияи контролҳои амниятӣ |
| `PHASE_1_OPEN_QUESTIONS.md` | Саволҳои кушодаи Phase 1 ва қарорҳои гирифташуда |

### Docker (4 файл)

| Файл | Далели ягона |
|------|--------------|
| `DOCKER_AUDIT_BEFORE_FIX.md` | Сабаби решагии нокомии build-и frontend (workspace manifest пеш аз `npm install` copy намешуд) ва андозаи context-и «пеш»: 714 MB |
| `DOCKER_FIX_REPORT.md` | Рӯйхати структуравии файлҳои Docker ва андозаи image (backend 656 MB, frontend 223 MB) |
| `DOCKER_SECURITY_REVIEW.md` | Асосноккунии техникии ба таъхир гузоштани `cap_drop`/`read_only` — ин бандҳо ҳоло ҳам кушодаанд ва дар ҳисоботи амниятии ҷорӣ сабтанд |
| `DOCKER_SMOKE_TEST_REPORT.md` | Матритсаи smoke бо порт ва URL-ҳои дақиқ, санҷиши round-trip-и MinIO ва Celery |

### Аудити Phase 1 + 2 (6 файл)

| Файл | Далели ягона |
|------|--------------|
| `PHASE_1_2_REQUIREMENTS_MATRIX.md` | Матритсаи аудити англисӣ бо сутуни «чӣ шикаста буд» — таърихи ҳар ислоҳ |
| `PHASE_1_2_GAP_FIX_REPORT.md` | Тафсилоти ислоҳи ҳар gap бо diff-и мантиқӣ |
| `PHASE_1_2_SECURITY_REVIEW.md` | Се роҳи privilege escalation бо тарзи такрори онҳо дар runtime |
| `PHASE_1_2_TEST_REPORT.md` | Ҳолати тестҳо дар 177 ва 294 |
| `PHASE_1_2_CI_REPORT.md` | Ҳолати CI ҳангоми 4 job |
| `PHASE_1_2_HANDOFF.md` | Handoff-и англисии Phase 1 + 2 |

### Phase 2 (3 файл)

| Файл | Далели ягона |
|------|--------------|
| `PHASE_2_DISCOVERY.md` | Тақсимоти кор ба зермарҳалаҳои 2A–2J ва ҷадвали хатар → чора |
| `PHASE_2_PROPERTY_INVENTORY.md` | Тавсифи муфассали data model, mapping-и business rule → коди хато, муҳофиз аз formula injection дар CSV/XLSX |
| `PHASE_2_FINAL_ACCEPTANCE.md` | Ҷадвали Gap → Commit (7 commit) ва далели он ки `phase2-smoke.ps1` худаш false PASS медод |

### Ҳисоботҳои ҷаласаи анҷом (4 файл)

| Файл | Далели ягона |
|------|--------------|
| `PHASE_1_2_COMPLETION_DISCOVERY_TJ.md` | Сабаби решагии 17 камбудӣ, аз ҷумла `check_optimistic_version` пеш аз `select_for_update` ва `NULL != NULL` дар ягонагии ошёна |
| `PHASE_1_2_LAST_GAPS_DISCOVERY_TJ.md` | Ҳолати ду камбудии охирин пеш аз ислоҳ: 29 майдони набаромада ва 82 хатои `mypy` |
| `PHASE_1_2_MAIN_MERGE_VALIDATION_TJ.md` | Таърихи расидан ба сабз дар `main` ва усули ташхиси панҷ камбудии «танҳо дар CI» |
| `PHASE_1_2_FRONTEND_FINAL_TJ.md` | Рӯйхати 34 route ва тавсифи муфассали i18n-и се забон |

---

## Таносуб бо ҳисоботҳои ҷорӣ

| Мавзӯи архив | Ҳисоботи ҷорӣ |
|--------------|---------------|
| Матритсаҳои талабот | [`PHASE_1_2_FINAL_REQUIREMENTS_MATRIX_TJ.md`](../../PHASE_1_2_FINAL_REQUIREMENTS_MATRIX_TJ.md) |
| Ҳисоботҳои тест | [`PHASE_1_2_FINAL_TEST_REPORT_TJ.md`](../../PHASE_1_2_FINAL_TEST_REPORT_TJ.md) |
| Ҳисоботҳои амният | [`PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md`](../../PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md) |
| Ҳисоботҳои CI | [`PHASE_1_2_FINAL_CI_REPORT_TJ.md`](../../PHASE_1_2_FINAL_CI_REPORT_TJ.md) |
| Docker ва production | [`PHASE_1_2_FINAL_PRODUCTION_REPORT_TJ.md`](../../PHASE_1_2_FINAL_PRODUCTION_REPORT_TJ.md) |
| Handoff | [`PHASE_1_2_FINAL_HANDOFF_TJ.md`](../../PHASE_1_2_FINAL_HANDOFF_TJ.md) |
| Frontend ва route-ҳо | [`PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md) |
