# Phase 1 + 2 — Тасдиқи merge ба `main` ва tag

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

## Натиҷаи ниҳоӣ

| | |
|---|---|
| Merge commit | `e3f03e7` |
| CI-и `main` | run **`30198473057`** — **6/6 job сабз** |
| Tag | `phase-2-property-inventory-complete` |
| Ҳадафи tag | `e3f03e7` — маҳз ҳамон commit-и сабз |
| Working tree | тоза |

Ҷадвали job-ҳои `main`:

```
backend                 success
backend-tests-postgres  success
frontend                success
frontend-e2e            success
production-smoke        success
docker-build            success
```

---

## Роҳи то сабз шудан

Шоха 6/6 сабз шуд (`78d2489`, run `30197051478`), баъд ба `main` merge гардид.
Дар худи `main` job-и `frontend-e2e` як бор афтод ва як ислоҳи иловагӣ лозим
шуд. Ин ҷо ҳамаи камбудиҳо бо сабаби решагӣ сабт мешаванд.

### Панҷ камбудӣ, ки маҳз CI ошкор кард

Ҳамаашон як хусусияти умумӣ доранд: дар мошини корӣ ҳеҷ гоҳ зоҳир намешаванд.
Маҳаллӣ suite 28/28 мегузашт, дар CI меафтод.

| # | Камбудӣ | Синф | Ислоҳ |
|---|---------|------|-------|
| 1 | Click пеш аз hydration гум мешуд | Race | `data-hydrated` + `pageInteractive()` |
| 2 | Филтр дар `<details>` бе JS кушода мешуд ва воридкарда бе таъсир мемонд | Race | ҳамон аломат + `filtersReady()` |
| 3 | **Ҷавоби кӯҳнаи рӯйхат натиҷаи навро мешуст** | **Камбудии барнома** | `requestSeq` дар `load()` |
| 4 | Навигатсияи RSC аз мӯҳлат дертар мекашид | Суръати runner | `saveAndOpen()` + мӯҳлатҳои CI |
| 5 | Artifact-и нокомӣ ҳеҷ гоҳ захира намешуд | Камбудии CI | роҳҳои дуруст + `include-hidden-files` |

### №3 — камбудии ВОҚЕИИ барнома

Ин ягона камбудиест, ки корбари воқеиро мезад, на танҳо тестро.

`load()` дар саҳифаи рӯйхати воҳидҳо ҳеҷ муҳофизате аз ҷавоби кӯҳна надошт:

```ts
client.listUnits(serverFilters(query)).then((page) => {
  setRows(page.results);   // ҳар ҷавоб, сарфи назар аз он ки кадом дархост буд
});
```

Агар корбар филтрро зуд гузорад ва дархости кӯҳнаи вазнин **дертар** ҷавоб
диҳад, он натиҷаи дурустро мешӯяд — ҷадвал маълумоти ба филтр номувофиқ нишон
медиҳад. Дар мошини корӣ ҷавобҳо қариб ҳамеша бо тартиб мерасанд, бинобар ин
ин ҳеҷ гоҳ дида намешуд.

Ислоҳ: рақами навбати дархост; танҳо ҷавоби дархости охирин ҳолатро тағйир
медиҳад.

Тести регрессия: `keeps the newest result when an older request answers last`.
**Тасдиқ шуд, ки ин тест БЕ ислоҳ воқеан меафтад** — вагарна он холӣ мебуд.

### Усули ташхис

Тахмин зада нашуд. Ҳар қадам далел талаб кард:

1. **Stack-и тозаи якдафъаина** бо маҳз ҳамон seed-и CI (40 объект) бардошта
   шуд — suite он ҷо низ 28/28 гузашт, пас сабаб маълумот набуд. Ин stack
   волюмҳои худро дошт; маълумоти корӣ ламс нашуд.
2. **PATCH-и мустақими API** дар ҳамон маълумот муваффақ буд — пас backend низ
   айб надошт.
3. **Тақлиди CPU-и суст** (`Emulation.setCPUThrottlingRate`, 20×) камбудиро
   такрор кард:

   ```
   БЕ муҳофиз:  rows=25, филтр дар URL нест   <- маҳз нокомии CI
   БО муҳофиз:  rows=1,  филтр татбиқ шуд
   ```

4. **Artifact-и нокомӣ** (`error-context.md`) нишон дод, ки alert-и саҳифа
   ХОЛӢ аст — яъне API хато надод, балки навигатсия анҷом наёфта буд. Ин
   гумони «хатои validation»-ро рад кард.

Аз ин ҷаласа режими доимии такрор боқӣ монд:

```powershell
$env:E2E_CPU_THROTTLE = 20
$env:CI = 1
npx playwright test
```

Бе он чунин race-ҳо танҳо дар CI зоҳир мешаванд.

---

## Гейтҳои маҳаллӣ пеш аз merge

### Backend

```
ruff format --check .        -> 215 files already formatted
ruff check .                 -> All checks passed!
mypy apps                    -> Success: no issues found in 166 source files
manage.py check              -> no issues
makemigrations --check       -> No changes detected
pytest --cov=apps            -> 352 passed, coverage 87%
spectacular --validate       -> exit 0, «unable to guess» = 0
pip-audit -r base.txt        -> No known vulnerabilities found
```

PostgreSQL (ҳокимӣ):

```
docker compose -f docker-compose.test.yml up --build \
  --abort-on-container-exit --exit-code-from backend-test
-> 352 passed, coverage 87%, exit 0
```

### Frontend

```
npm run test            -> 62 passed
npm run test:components -> 123 passed
npm run typecheck       -> exit 0
npm run lint            -> No ESLint warnings or errors
npm run build           -> 20 саҳифаи статикӣ
npx playwright test     -> 28 passed
npm audit --omit=dev --audit-level=high -> found 0 vulnerabilities
```

### Docker ва smoke

```
docker compose ps        -> 9/9 healthy
smoke.ps1                -> PASS
api-smoke.ps1            -> PASS
phase2-smoke.ps1         -> PASS
production-smoke.ps1     -> PASS
```

---

## Тасдиқи blocking будани `mypy`

Танҳо «exit 0» кофӣ нест — бояд исбот шавад, ки қадам ҳангоми хатои воқеӣ
меафтад. Хатои қасдан илова карда шуд:

```
apps\audit\retention.py:203: error: Incompatible return value type
  (got "str", expected "int")  [return-value]
Found 1 error in 1 file (checked 166 source files)
```

Баъди бартараф кардан — `Success`. Гейт кор мекунад.

Дар тамоми `ci.yml` ҳоло ҳеҷ `|| true`, `|| echo`, `continue-on-error` ё
қадами advisory вуҷуд надорад.

---

## Git

| | |
|---|---|
| Шоха | `feat/phase-2-property-inventory` |
| Commit-ҳои нав дар ин ҷаласа | 12 |
| Merge ба `main` | `1fb06c9` (аввал), `e3f03e7` (ислоҳи устуворӣ) |
| Tag | `phase-2-property-inventory-complete` → `e3f03e7` |
| `Co-Authored-By` | илова нашуд |
| Secret дар commit | нест |

### Қарори нигоҳ доштани шоха

`feat/phase-2-property-inventory` **нест карда намешавад**. Сабаб: он таърихи
пурраи аудит ва ислоҳҳои Phase 1–2-ро дар бар мегирад ва ҳамаи ҳисоботҳо ба
commit-ҳои он истинод мекунанд. Merge ва tag аллакай ҳолатро дар `main`
мустаҳкам кардаанд, бинобар ин нигоҳ доштани шоха хатар надорад.

---

## Volume ва маълумот

`docker compose down -v` ба stack-и dev ё prod **ҳеҷ гоҳ** татбиқ нашуд.
Ягона ҷое, ки он истифода шуд — stack-и якдафъаинаи `bh-e2erepro`, ки маҳз
барои такрори нокомӣ сохта шуда буд ва волюмҳои худро дошт.

Баъди тозакунӣ ҳолати dev санҷида шуд:

```
units: 203 | audit events: 844
volume-ҳои buildhub_*: 3 (ҷой доранд)
volume-ҳои bh-e2erepro: 0 (нест шуданд)
```
