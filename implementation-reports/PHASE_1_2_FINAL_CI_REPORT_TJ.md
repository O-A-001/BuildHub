# Phase 1 + 2 — Ҳисоботи ниҳоии CI

## Ҳолати расмӣ

| | |
|---|---|
| `main` HEAD | `8c9ce36afc50b3df2aad097d3c73cdb2d607493f` |
| CI run | **`30199109063`** |
| `headSha`-и run | `8c9ce36afc50b3df2aad097d3c73cdb2d607493f` |
| Conclusion | **success** |
| Job-ҳо | **6/6 success** |
| Tag | `phase-2-property-inventory-complete` → `8c9ce36` |

```
gh api repos/O-A-001/BuildHub/actions/runs/30199109063
  headSha=8c9ce36afc50b3df2aad097d3c73cdb2d607493f
  status=completed  conclusion=success

gh api repos/O-A-001/BuildHub/actions/runs/30199109063/jobs
  backend:                success
  backend-tests-postgres: success
  frontend:               success
  frontend-e2e:           success
  production-smoke:       success
  docker-build:           success
```

Натиҷа бевосита аз GitHub API хонда мешавад — «remote unverified» вуҷуд надорад.

## Job-ҳо ва мазмуни онҳо

| Job | Мазмун | Ҳама блоккунанда? |
|-----|--------|-------------------|
| `backend` | `ruff format --check`, `ruff check`, **`mypy apps`**, `makemigrations --check`, `pytest` + coverage, OpenAPI validate, `pip-audit -r requirements/base.txt` | Ҳа |
| `backend-tests-postgres` | Тамоми маҷмӯа дар PostgreSQL-и воқеӣ (`docker-compose.test.yml`) | Ҳа |
| `frontend` | `npm ci`, unit, component (RTL), typecheck, lint, build, `npm audit --omit=dev --audit-level=high` | Ҳа |
| `frontend-e2e` | Stack-ро бархезонда, migrate + seed карда, Playwright-ро иҷро мекунад; артефакт ҳангоми нокомӣ | Ҳа |
| `production-smoke` | Stack-и production-ро воқеан бархезонда healthy будан, сарлавҳаҳои амниятӣ, хомӯш будани DEBUG, 401 ва схемаро месанҷад | Ҳа |
| `docker-build` | Валидатсияи compose-config + build-и ҳарду тасвир | Ҳа |

Дар тамоми `.github/workflows/ci.yml` **ҳеҷ** `|| true`, `|| echo`,
`continue-on-error` ё қадами advisory вуҷуд надорад.

### `mypy` блоккунанда шуд

Пештар қадам чунин буд:

```yaml
run: mypy apps || echo "::warning::mypy has advisory findings"
```

Ҳоло:

```yaml
- name: Type check
  run: mypy apps
```

Гейт бо хатои қасдӣ санҷида шуд — он воқеан меафтад:

```
apps\audit\retention.py:203: error: Incompatible return value type
  (got "str", expected "int")  [return-value]
Found 1 error in 1 file (checked 166 source files)
```

Баъди бартараф кардани сатр — `Success: no issues found in 166 source files`.
Тафсилот: [`PHASE_1_2_MYPY_FINAL_TJ.md`](./PHASE_1_2_MYPY_FINAL_TJ.md).

### Ду қадами advisory хориҷ шуданд

Қадамҳои «Full dependency audit (advisory report)» дар backend ва frontend
тамоман бароварда шуданд. Гейтҳои блоккунанда
(`pip-audit -r requirements/base.txt` ва `npm audit --omit=dev --audit-level=high`)
аллакай ҳамон талаботро мепӯшонанд, бинобар ин қадами ҳеҷ гоҳ наафтанда танҳо
садо буд.

## Такрори маҳаллии ҳар қадам

```
# backend
ruff format --check .                          -> 215 files already formatted
ruff check .                                   -> All checks passed!
mypy apps                                      -> Success: 166 source files
python manage.py check                         -> no issues
python manage.py makemigrations --check        -> No changes detected
pytest --cov=apps                              -> 352 passed, coverage 87%
spectacular --validate                         -> exit 0, «unable to guess» = 0
pip-audit -r requirements/base.txt             -> No known vulnerabilities found

# PostgreSQL
docker compose -f docker-compose.test.yml up   -> 352 passed, exit 0

# frontend
npm ci && npm run test                         -> 62 passed (api-client 36, i18n 26)
npm run test:components                        -> 123 passed
npm run typecheck                              -> exit 0
npm run lint                                   -> No ESLint warnings or errors
npm run build                                  -> 20 саҳифаи статикӣ
npx playwright test                            -> 28 passed
npm audit --omit=dev --audit-level=high        -> found 0 vulnerabilities

# амалиёт
docker compose config (dev/test/prod)          -> valid
production-smoke.ps1                           -> PASS
backup.ps1 + restore-test.ps1                  -> PASS
```

### Режими «runner-и суст»

Панҷ камбудии зерин танҳо дар CI зоҳир мешуданд. Барои такрори онҳо дар мошини
корӣ режими ҷудогона мавҷуд аст:

```powershell
$env:CI = 1
$env:E2E_CPU_THROTTLE = 20
npx playwright test
```

`E2E_CPU_THROTTLE` CPU-и браузерро суст мекунад
(`Emulation.setCPUThrottlingRate`). Бе он race-ҳои hydration дар мошини корӣ
ҳеҷ гоҳ дида намешаванд.

---

## Таърихи расидан ба сабз

Ин бахш **таърихӣ** аст ва ҳолати ҷориро нишон намедиҳад. Он барои он нигоҳ
дошта мешавад, ки сабаби ҳар ислоҳ маълум бошад.

### Аз 4 job то 6 job

Дар аудити қаблӣ CI танҳо чор job дошт (`backend`,
`backend-tests-postgres`, `frontend`, `docker-build`) ва `gh` насб набуд,
бинобар ин натиҷаи remote «тасдиқнашуда» мемонд. `gh` v2.96.0 насб шуд;
`gh auth login` бо credential-и Windows кор накард (scope-и `read:org` нест),
вале ҳамон token тавассути `GH_TOKEN` барои `gh api` кофӣ буд. Run-и аввалини
хондашуда — `30150701146` (sha `fd028d8`) — 4/4 сабз буд.

Баъд ду job-и нав (`frontend-e2e`, `production-smoke`) илова шуданд.

### Панҷ камбудӣ, ки маҳз CI ошкор кард

Ҳамаашон як хусусияти умумӣ доранд: дар мошини корӣ зоҳир намешаванд. Маҳаллӣ
маҷмӯа мегузашт, дар CI меафтод.

| # | Камбудӣ | Синф | Ислоҳ |
|---|---------|------|-------|
| 1 | `E2E_BASE_URL` ба `127.0.0.1` ишора мекард, вале API ба `localhost` — барои браузер origin-ҳои ҷудогона, бинобар ин CORS ва cookie-и `SameSite=Lax` воридшавиро мешикастанд | Танзими CI | Origin-ҳо баробар шуданд + муҳофизи регрессия дар `playwright.config.ts` |
| 2 | Click пеш аз hydration гум мешуд (markup-и server пахшшаванда аст, вале handler надорад) | Race | `data-hydrated` + `pageInteractive()` дар `gotoProtected` |
| 3 | Панели филтр дар `<details>` аст ва бе JS кушода мешавад — воридкарда бе таъсир мемонд | Race | Ҳамон аломат + `filtersReady()` |
| 4 | **Ҷавоби кӯҳнаи рӯйхат натиҷаи навро мешуст** | **Камбудии барнома** | `requestSeq` дар `load()` + тести регрессия |
| 5 | Навигатсияи RSC аз мӯҳлат дертар мекашид | Суръати runner | `saveAndOpen()` + мӯҳлатҳои CI |

Ба ин ду камбудии инфрасохтори CI илова мешаванд:

| Камбудӣ | Ислоҳ |
|---------|-------|
| Job-и `production-smoke` бо «env file not found» меафтод | `cp .env.example .env` пеш аз оғози stack |
| Артефакти нокомии Playwright ҳеҷ гоҳ захира намешуд: роҳҳо ба `test-results/` ишора мекарданд, вале config `e2e/.artifacts` истифода мебарад, ва роҳҳо бо нуқта сар мешаванд | Роҳҳои дуруст + `include-hidden-files: true` |

### №4 — ягона камбудии ВОҚЕИИ барнома

`load()` дар саҳифаи рӯйхати воҳидҳо ҳеҷ муҳофизате аз ҷавоби кӯҳна надошт: ҳар
ҷавоб `setRows` мекард, сарфи назар аз он ки кадом дархост онро талаб карда
буд. Агар корбар филтрро зуд гузорад ва дархости кӯҳнаи вазнин **дертар** ҷавоб
диҳад, он натиҷаи дурустро мешӯяд ва ҷадвал маълумоти ба филтр **номувофиқ**
нишон медиҳад.

Ин корбари воқеиро мезад, на танҳо тестро. Ислоҳ: рақами навбати дархост
(`requestSeq`); танҳо ҷавоби дархости охирин ҳолатро тағйир медиҳад.

Тести регрессия: `keeps the newest result when an older request answers last`.
Тасдиқ шуд, ки он **бе ислоҳ воқеан меафтад** — вагарна тести холӣ мебуд.

### Усули ташхис

Тахмин зада нашуд; ҳар қадам далел талаб кард:

1. **Stack-и тозаи якдафъаина** бо маҳз ҳамон seed-и CI (40 объект) бардошта
   шуд — маҷмӯа он ҷо низ пурра гузашт, пас сабаб маълумот набуд. Ин stack
   волюмҳои худро дошт; маълумоти корӣ ламс нашуд.
2. **`PATCH`-и мустақими API** дар ҳамон маълумот муваффақ буд — пас backend
   низ айб надошт.
3. **Тақлиди CPU-и суст** (20×) камбудиро такрор кард:

   ```
   БЕ муҳофиз:  rows=25, филтр дар URL нест   <- маҳз нокомии CI
   БО муҳофиз:  rows=1,  филтр татбиқ шуд
   ```

4. **Артефакти нокомӣ** (`error-context.md`) нишон дод, ки alert-и саҳифа ХОЛӢ
   аст — яъне API хато надод, балки навигатсия анҷом наёфта буд. Ин гумони
   «хатои validation»-ро рад кард.

### Run-ҳои таърихӣ

| Run | sha | Натиҷа |
|-----|-----|--------|
| `30150701146` | `fd028d8` | 4/4 (пеш аз ду job-и нав) |
| `30197051478` | `78d2489` | 6/6 — шохаи feature сабз шуд |
| `30197458401` | `1fb06c9` | `frontend-e2e` афтод (камбудии №5) |
| `30198473057` | `e3f03e7` | 6/6 — merge-и ислоҳи устуворӣ |
| **`30199109063`** | **`8c9ce36`** | **6/6 — run-и расмии ҷорӣ** |

Merge commit-и `e3f03e7` ва run-и `30198473057` **таърихӣ** мебошанд. Ҳолати
расмӣ — `8c9ce36` ва run `30199109063`.
