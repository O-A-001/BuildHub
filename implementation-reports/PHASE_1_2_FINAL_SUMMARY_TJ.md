# BuildHub Phase 1 + Phase 2 — Ҳисоботи расмии ниҳоӣ

> Ин **манбаи асосии ҳақиқат** аст. Ҳар ҳисоботи дигар ё ин ҷоро тафсил медиҳад,
> ё дар [`archive/phase-1-2/`](./archive/phase-1-2/) ҳамчун таърих мехобад.

## Ҳолати расмӣ

| | |
|---|---|
| Phase 1 (Foundation) | **CLOSED** |
| Phase 2 (Property inventory) | **CLOSED** |
| Phase 3 | оғоз нашудааст |

Бандҳои талабот: **80 банд, ҳамаашон PASS.** Ҳеҷ банди PARTIAL, MISSING ё
BROKEN нест — ниг. [матритсаи талабот](./PHASE_1_2_FINAL_REQUIREMENTS_MATRIX_TJ.md).

## Git ва tag

| | |
|---|---|
| `main` HEAD | `8c9ce36afc50b3df2aad097d3c73cdb2d607493f` |
| Tag | `phase-2-property-inventory-complete` |
| Ҳадафи tag | `8c9ce36afc50b3df2aad097d3c73cdb2d607493f` |
| Merge commit (таърихӣ) | `e3f03e7` |

Tag **code freeze**-и Phase 1–2 аст. Яктокунонии ҳуҷҷатҳо баъди tag анҷом дода
шуд, бинобар ин tag ба ҳолати КОД ишора мекунад, на ба ҳолати ҳуҷҷатҳо.

## CI

| | |
|---|---|
| Run | **`30199109063`** |
| `headSha` | `8c9ce36afc50b3df2aad097d3c73cdb2d607493f` |
| Conclusion | **success** |
| Job-ҳо | **6/6 success** |

```
backend                 success
backend-tests-postgres  success
frontend                success
frontend-e2e            success
production-smoke        success
docker-build            success
```

Дар тамоми `.github/workflows/ci.yml` ҳеҷ `|| true`, `|| echo`,
`continue-on-error` ё қадами advisory вуҷуд надорад. `mypy` блоккунанда аст ва
гейти он бо хатои қасдӣ санҷида шудааст.

Тафсилот: [ҳисоботи CI](./PHASE_1_2_FINAL_CI_REPORT_TJ.md).

## Backend

Django 5.1 / DRF, monolith-и модулӣ, multi-tenant (`company_id` дар ҳар сатр,
`TenantOwnedModel` + `TenantManager.for_company()`, дархости cross-tenant → 404).

Асосҳои дурустӣ:

- **Optimistic locking:** `expected_version` ҲАТМӢ аст ва дар дохили
  `transaction.atomic()` баъди `select_for_update()` санҷида мешавад — instance-и
  кӯҳна матритсаи гузаришро убур карда наметавонад.
- **Матритсаи 9-ҳолата:** `sold` ва `cancelled` терминалӣ; `sold → available`
  танҳо тавассути `POST /units/{id}/reverse-sale/` бо иҷозати ҷудогонаи
  `unit.reverse_sale`.
- **Ягонагии ошёна дар сатҳи БАЗА:** 4 partial unique constraint, ки ҳар чор
  комбинатсияи NULL-ро мепӯшонанд (портативӣ барои PostgreSQL ва SQLite).
- **Таърихи append-only:** `UnitStatusHistory` ва `UnitPriceHistory` UPDATE ва
  DELETE-и instance-ро манъ мекунанд; `source`, `metadata`, `actor_role`,
  `version_before/after` сабт мешаванд.
- **Нарх ҳамеша дар server ҳисоб мешавад:** `discount_amount`, `final_price` ва
  `current_price` read-only мебошанд; frontend ҳеҷ гоҳ манбаи ҳақиқат нест.
- **Пул ҳамеша `Decimal`** — арифметикаи float нест.

Домени `Unit`: **68 майдони concrete**, ҳамаашон бо қарори ошкор ба API пайваст
шудаанд — ниг. [маълумотномаи майдонҳо](./PHASE_1_2_UNIT_API_COMPLETION_TJ.md).

OpenAPI: `spectacular --validate` → exit 0, огоҳии «unable to guess» = **0**.

## Frontend

Next.js 15 App Router, TypeScript strict, monorepo-и npm workspaces.

- **34 route** (аз 10 дар оғоз), аз ҷумла detail/edit/pricing/history/media/
  documents/bulk барои Unit ва route-ҳои пурраи Project ва Building.
  `/inventory*` ба route-ҳои нав redirect мекунад, то истинодҳои кӯҳна кор кунанд.
- **i18n дар се забон** (tg/ru/en) бо маҷмӯи **якхелаи** калидҳо; тест ин
  баробариро дар ҳар ду самт месанҷад. Матни user-facing hardcode намешавад.
- **Типҳо бо API-и воқеӣ мувофиқанд:** `UnitListItem`, `UnitDetail`,
  `UnitCreateInput`, `UnitUpdateInput`, `ChangeUnitPriceInput`. Майдоне, ки API
  ҳамеша бармегардонад, ихтиёрӣ нест; nullable ҳамчун `T | null`.
- **Ҳолатҳо ҳеҷ гоҳ hardcode намешаванд:** амалҳо аз
  `GET /units/{id}/allowed-actions/` меоянд, ҳамроҳи `requires_reason` ва
  `required_permission`.
- `expected_version` дар сатҳи ТИП ҳатмист — mutation-и versioned бе version
  compile намешавад.
- `formatMoney` ба float табдил намедиҳад: қисми бутун ба `BigInt` мегузарад.

## Амният

| Соҳа | Ҳолат |
|------|-------|
| Нигоҳдории токен | **PASS** — `refresh` дар cookie-и HttpOnly, `access` танҳо дар хотира |
| CSRF | **PASS** — double-submit бо `X-CSRF-Token` |
| CSP ва сарлавҳаҳо | **PASS** — 4 сарлавҳа дар production |
| Изолятсияи tenant / IDOR | **PASS** — cross-tenant → 404, на 403 |
| Escalation-и RBAC | **PASS** — се роҳ баста ва тест шуданд |
| Иҷозат дар ҳар action | **PASS** — аз ҷумла `HEAD` |
| Боркунии файл | **PASS** — санҷиши MIME/андоза, MinIO хусусӣ |
| Маҳдудкунии суръат | **PASS** — per-user ва per-company |
| Вобастагиҳо | **PASS** — `pip-audit` 0 CVE, `npm audit` production high/critical 0 |
| Кушодагии Docker | **PASS** — production танҳо nginx-ро мекушояд |

Дар `localStorage` танҳо `bh.company` мемонад. Хатари қабулшудаи токен дигар
вуҷуд надорад.

Чор банди hardening ҳанӯз кушодаанд (`cap_drop`, `read_only` rootfs, сканкунии
тасвир, TLS termination) — ҳамаашон дараҷаи паст ва дар
[ҳисоботи амниятӣ](./PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md) бо асоснокунӣ сабтанд.

## Docker

| | |
|---|---|
| Development | **9/9 healthy** |
| Production-like | **8/8 healthy** |

Ҳарду тасвир multi-stage ва non-root. Datastore-ҳо дар шабакаи `internal`;
порт-ҳои dev танҳо ба `127.0.0.1` баста мешаванд. Production танҳо nginx-ро
мекушояд (`ports: !reset []` — на `ports: []`, ки no-op аст). Mailpit дар
production нест. Migration танҳо дар backend иҷро мешавад
(`RUN_MIGRATIONS: "0"` дар worker ва beat + `depends_on: backend healthy`).

## Production validation

`production-smoke.ps1` → **PASS**. Санҷишҳо: healthy будани ҳамаи сервисҳо,
чор сарлавҳаи амниятӣ, хомӯш будани `DEBUG`, 401 барои дархости беном, схемаи
OpenAPI. Production бе секрети воқеӣ бархоста намешавад — ин қасдан аст.

Тафсилот: [ҳисоботи production](./PHASE_1_2_FINAL_PRODUCTION_REPORT_TJ.md).

## Backup ва restore

`backup.ps1` + `restore-test.ps1` → **PASS**. Барқарорсозӣ ба PostgreSQL-и
ҷудогонаи муваққатӣ анҷом дода шуд ва ҳамаи шумораҳои сатр бо manifest баробар
баромаданд. Volume-и dev/prod ламс намешавад.

Тафсилот: [ҳисоботи backup](./PHASE_1_2_FINAL_BACKUP_RESTORE_TJ.md).

## Камбудиҳои муҳимтарини ислоҳшуда

| # | Камбудӣ | Чаро хатарнок буд |
|---|---------|-------------------|
| 1 | `expected_version` ихтиёрӣ буд ва version берун аз қулфи база санҷида мешуд | Lost update: ду корбар ҳамзамон навишта метавонистанд |
| 2 | `sold → available` мустақим иҷозат дошт | Баргардонидани фурӯш бе назорат ва бе сабаб |
| 3 | Ягонагии рақами ошёна танҳо дар қабати service буд | Race дубликат месохт; `NULL != NULL` дар SQL ҳолати NULL-ро намепӯшид |
| 4 | Се роҳи privilege escalation то ҳуқуқи пурраи owner | Ду роҳ дар runtime такрор карда шуданд |
| 5 | `HEAD` дар view-ҳои method-keyed RBAC-ро убур мекард | Хондани маълумот бе иҷозат |
| 6 | Токенҳои `refresh` дар `localStorage` | Ҳар XSS сессияро пурра медуздид |
| 7 | Production бо секрети placeholder бархоста метавонист | Калиди пешбинишаванда дар production |
| 8 | `ports: []` дар Compose no-op аст | Панҷ сервис дар production кушода мемонд |
| 9 | Таърихи ҳолат ва нарх тағйирдоданӣ буд | Сабти аудит боэътимод набуд |
| 10 | **Ҷавоби кӯҳнаи рӯйхат натиҷаи навро мешуст** | Корбар филтрро мегузошт ва ҷадвал маълумоти НОМУВОФИҚ нишон медод |

Камбудии №10 маҳз дар CI ошкор шуд ва дар мошини корӣ ҳеҷ гоҳ зоҳир намешуд.
Ҳар даҳ ислоҳ тести регрессия дорад; барои №10 тасдиқ шудааст, ки тест **бе
ислоҳ воқеан меафтад**.

Панҷ камбудии «танҳо дар CI» ва усули ташхиси онҳо дар
[ҳисоботи CI](./PHASE_1_2_FINAL_CI_REPORT_TJ.md).

## Test counts

| Гейт | Натиҷа |
|------|--------|
| Backend (SQLite) | **352 passed** |
| Backend (PostgreSQL) | **352 passed** |
| Coverage | **87%** |
| Frontend unit | **62 passed** |
| Frontend component (RTL) | **123 passed** |
| Playwright E2E | **28 passed** |
| `ruff format --check` / `ruff check` | PASS |
| `mypy apps` | **Success, 166 файл** (блоккунанда) |
| `makemigrations --check` | PASS |
| TypeScript / ESLint / build | PASS |
| OpenAPI validate | exit 0, 0 огоҳӣ |
| `pip-audit` | 0 CVE |
| `npm audit` (production, high/critical) | 0 CVE |

Ҳеҷ тест delete, skip ё xfail нашудааст.

Тафсилот: [ҳисоботи тестҳо](./PHASE_1_2_FINAL_TEST_REPORT_TJ.md).

## Ҳисоботҳои муфассал

| Ҳисобот | Мавзӯъ |
|---------|--------|
| [Матритсаи талабот](./PHASE_1_2_FINAL_REQUIREMENTS_MATRIX_TJ.md) | 80 банд бо далели ҳар яке |
| [Тестҳо](./PHASE_1_2_FINAL_TEST_REPORT_TJ.md) | Рақамҳо, файлҳои тест, пӯшиш, ҳудуди query |
| [Амният](./PHASE_1_2_FINAL_SECURITY_REPORT_TJ.md) | Контролҳо, ислоҳҳо, хатарҳои кушода |
| [CI](./PHASE_1_2_FINAL_CI_REPORT_TJ.md) | Job-ҳо, run-и расмӣ, таърихи расидан ба сабз |
| [Production](./PHASE_1_2_FINAL_PRODUCTION_REPORT_TJ.md) | Stack-и production, smoke, healthcheck |
| [Backup ва restore](./PHASE_1_2_FINAL_BACKUP_RESTORE_TJ.md) | Drill-и барқарорсозӣ |
| [Handoff](./PHASE_1_2_FINAL_HANDOFF_TJ.md) | Фармонҳо ва нуктаҳои амалиётӣ |
| [Майдонҳои `Unit`](./PHASE_1_2_UNIT_API_COMPLETION_TJ.md) | Қарор барои ҳар 68 майдон |
| [`mypy`](./PHASE_1_2_MYPY_FINAL_TJ.md) | Тасниф ва ислоҳи 82 finding |
| [Аудити ҳисоботҳо](./REPORT_AUDIT_MATRIX_TJ.md) | Қарор барои ҳар файли ин папка |

## Корҳои Phase 3

Ин рӯйхат **танҳо тавсия** аст. Ҳеҷ банди он ба анҷоми Phase 1–2 монеъ нест.

1. Чор банди hardening-и Docker: `no-new-privileges` + `cap_drop: [ALL]`,
   rootfs-и `read_only` бо `tmpfs`, сканкунии тасвир (Trivy) дар CI, TLS
   termination дар edge.
2. Ҷадвали автоматии `backup.ps1` ва `restore-test.ps1`.
3. Чен кардани индекси база зери филтрҳои `UnitFilter` дар ҳаҷми воқеии
   маълумот — ҳоло индекси зиёдатӣ қасдан илова нашудааст.
4. Row-level security дар сатҳи PostgreSQL ҳамчун қабати дуюми изолятсия.
5. Сканкунии вирус барои файлҳои боршуда.

## Ҳукми ниҳоӣ

**Phase 1 ва Phase 2 расман баста шуданд.**

Ҳамаи 80 банди талабот PASS доранд, ҳар яке бо далели воқеӣ. CI-и `main` дар
run `30199109063` (sha `8c9ce36`) 6/6 сабз аст. Tag
`phase-2-property-inventory-complete` ба ҳамон commit ишора мекунад.

Ба Phase 3 гузаштан мумкин аст. Дар ин ҷаласа он оғоз нашудааст.
