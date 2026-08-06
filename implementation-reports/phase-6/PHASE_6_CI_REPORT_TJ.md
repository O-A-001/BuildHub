# Phase 6 — Ҳисоботи CI

**Шоха:** `feat/phase-6-procurement-warehouse` · Файл: `.github/workflows/ci.yml`
Ҷойгузинҳо пас аз merge пур мешаванд: CI run `<RUN_ID>` — 6/6 PASS (`<SHA>`).

6 job: `backend` · `backend-tests-postgres` · `frontend` · `frontend-e2e` ·
`production-smoke` · `docker-build`.

---

## 1. Гейтҳои нави Phase 6

| Гейт | Ҷой | Ҳад |
|---|---|---|
| Count-guard-и backend: «Phase 6 — suite must exist (explicit files)» | `ci.yml:147–176` | 18 файл ошкоро номбар; `collected ≥ 350`, `files ≥ 18` |
| Component tests (explicit paths) | `ci.yml:323` | 6 роҳ: `app/features/*` + `app/(protected)/*` барои се модул + i18n-тестҳои се домен |
| Playwright Phase 6 | `ci.yml:491–502` | `e2e/procurement e2e/warehouse e2e/equipment`; `check-playwright-results.mjs --min-total 47 --min-crm 0 --max-flaky 0` |
| Playwright full | `ci.yml:430–443` | `--min-total 291 --min-crm 75` |
| Playwright @slow-ci | `ci.yml:512` | `--min-total 18 --max-flaky 0` |
| Smoke-и Phase 6 (prod-like) | `ci.yml:662` | `phase6-smoke.ps1 -BaseUrl http://localhost:8091` |
| Smoke SelfTest (бе шабака) | `ci.yml:667` | `-SelfTest` — тасдиқҳои кӯрро мегирад |

Гейтҳои умумии мавҷуда, ки Phase 6-ро низ мепӯшонанд: OpenAPI generation+validate ва
**drift-gate** (`ci.yml:177–192` — schema-и commit-шуда бояд бо код баробар бошад),
`makemigrations --check`, mypy, ruff, coverage (`fail_under=89`), `pip-audit`,
PostgreSQL suite, guard-и required-scripts дар frontend.

## 2. Чаро count-guard (ҳамон синфи Phase 5)

`pytest` файли набударо хомӯшона намебинад ва танҳо камтар тест ҷамъ мекунад.
Барои ҳамин 18 файл ОШКОРО номбар мешаванд ва ҳадди поён (350 аз 398-и воқеӣ)
каме пасттар аст, то иловаи тест гейтро нашиканад, вале кам шудан ҳатман сурх шавад.

## 3. КАМБУДИИ ОШКОРШУДА: `ci.yml:166` — `\n`-и литералӣ

Ҳангоми тафтиши ин ҳисобот ёфт шуд: дар сатри 166 се ҷудосози сатри охирини
рӯйхати файлҳо ба ҷои `\` + сатри нав ҳамчун ду аломати литералии `\n` навишта
шудаанд:

```
tests/test_phase6_realtime.py \n tests/test_phase6_tenant_security_runtime.py \n ...
```

Дар `bash` ин ба аргументи `n` (файли вуҷуднадошта) табдил меёбад ва
`pytest --collect-only` бо хато мебарояд — қадам дар ин шакл иҷрошаванда НЕСТ ва
бояд ПЕШ аз merge ислоҳ шавад (ҷудосозҳо ба `\`+newline баргардонда шаванд).
Ислоҳи `ci.yml` кори оркестратор аст (файли муштарак); ин ҳисобот танҳо далелро
сабт мекунад. Пас аз ислоҳ ҳамаи 18 файл ва ҳадди 350/18 амал мекунанд.

## 4. Гейти E2E — дутарафа

`check-playwright-results.mjs` skip, камшавии шумора ва flaky-ро ҳама FAIL мекунад;
`--max-flaky 0` барои Phase 6. Худи гейт self-test дорад (`ci.yml:402`).
Эҳтиёт (бозёфти аудит): филтри холии vitest дар қадами component хомӯшона мегузарад,
агар ҲАМАИ роҳҳо холӣ набошанд; ҳоло ҳар 6 роҳ тест дорад (21 файл), вале ҳадди
шумораи component-тест барои Phase 6 гузошта нашудааст → HANDOFF.

## 5. Ратчети coverage

`backend/.coveragerc` — `fail_under = 89` (ченаки 2026-08-03). Сиёсати файл
(«танҳо боло меравад») аз Phase 4 инҷониб аз нав чен нашудааст — бозёфти аудит,
қабул карда шуд ва дар HANDOFF ҳамчун кори кушод сабт аст.

## 6. Хулосаи гейтҳо

| Гейт | Ҳад |
|---|---|
| Backend Phase 6 pytest | 398 (guard ≥350, ≥18 файл) — пас аз ислоҳи §3 |
| OpenAPI drift | 0 drift |
| api-client / i18n / component | 622 / parity 57 / 119+ |
| E2E Phase 6 | ≥47, flaky 0 |
| E2E full | ≥291 |
| Smoke Phase 6 | 28 қадам / 93 санҷиш + SelfTest |
| Coverage | ≥89 |
| CVE (pip-audit, npm audit) | 0 |
