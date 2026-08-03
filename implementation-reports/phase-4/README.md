# Phase 4 — Вебсайти оммавии tenant (индекси каноникӣ)

> **ҲОЛАТИ РАСМӢ: Phase 4 CLOSED.**
>
> ```
> main SHA:  70bf96ae2d6febac9b1596a665e4ea1c3207d277
> CI run:    30788498452 — 6/6 PASS
> tag:       phase-4-public-sales-website-complete → 70bf96a
> ```
>
> Шохаи integration `feat/phase-4-final-integration` дар `6eccb2b` низ
> 6/6 PASS гирифт (run 30785697240) пеш аз merge.

Ин файл **нуқтаи ягонаи вуруд** ба ҳуҷҷатҳои фазаи 4 аст. Ҳар ҳисоботи нави
фазаи 4 бояд аз ин ҷо истинод гирад — вагарна он гум мешавад.

Фазаи 4 як маҳсули комил месозад: **вебсайти оммавии ҳар tenant** (сарҳади
`/api/public/v1/` + барномаи Next.js `apps/public-site`) ва **муҳаррирони он
дар dashboard** (`/api/v1/public-site/`, `/api/v1/**/public-profile/`).

---

## 1. Зерфазаҳо ва ҳуҷҷатҳои меъморӣ

| Зерфаза | Мавзӯъ | Ҳуҷҷати меъморӣ |
|---|---|---|
| 4.1 | Асос: ҳалли tenant, танзимот, домен, навигатсия, bootstrap | [`PHASE_4_1_DISCOVERY_TJ.md`](PHASE_4_1_DISCOVERY_TJ.md), [`PHASE_4_1_REPORT_TJ.md`](PHASE_4_1_REPORT_TJ.md) |
| 4.2 | Саҳифаи асосӣ (landing) ва CMS-и бахшҳои он | [`PHASE_4_2_ARCHITECTURE_TJ.md`](PHASE_4_2_ARCHITECTURE_TJ.md) |
| 4.3 | Каталоги оммавии лоиҳаҳо | [`PHASE_4_3_ARCHITECTURE_TJ.md`](PHASE_4_3_ARCHITECTURE_TJ.md) |
| 4.4 | Биноҳо ва ошёнаҳои оммавӣ | [`PHASE_4_4_ARCHITECTURE_TJ.md`](PHASE_4_4_ARCHITECTURE_TJ.md) |
| 4.5 | Каталоги оммавии квартираҳо | [`PHASE_4_5_ARCHITECTURE_TJ.md`](PHASE_4_5_ARCHITECTURE_TJ.md), [`PHASE_4_5_CONTRACT_TJ.md`](PHASE_4_5_CONTRACT_TJ.md) |
| 4.6 | Саҳифаи тафсилоти квартира (slug, redirect, монандҳо) | ниг. `backend/apps/properties/public_views_detail.py` |
| 4.7 | Ҷустуҷӯи оммавии умумӣ | ниг. `backend/apps/public_site/search.py` |
| 4.8 | Харита ва `locations` | ниг. `backend/apps/public_site/views_locations.py` |
| 4.9 | Формаҳои оммавӣ: муроҷиат ва дархости банд + antispam | ниг. `backend/apps/public_site/models_inquiry.py`, `antispam.py` |
| 4.10 | Калкулятори ипотека (танҳо frontend) | ниг. `frontend/apps/public-site/app/features/mortgage/` |
| 4.11 | Интихобшудаҳо ва муқоиса (танҳо frontend, `localStorage`) | ниг. `frontend/apps/public-site/app/features/favorites/` |
| 4.12 | CMS-и мазмун: хабар, блог, FAQ, аксия, баннер, саҳифаи статикӣ | ниг. `backend/apps/public_site/models_content.py`, `sanitizer.py` |
| 4.13 | Офисҳо ва саҳифаи тамос | ниг. `backend/apps/public_site/models_office.py` |
| 4.14 | SEO: sitemap, robots, redirect-и каноникӣ, шакли URL-и медиа | [`PHASE_4_SEO_REPORT_TJ.md`](PHASE_4_SEO_REPORT_TJ.md) |

---

## 2. Ҳисоботҳои ҷамъбастии фазаи 4

| Ҳуҷҷат | Чӣ дар он аст |
|---|---|
| [`PHASE_4_REQUIREMENTS_MATRIX_TJ.md`](PHASE_4_REQUIREMENTS_MATRIX_TJ.md) | Матритсаи талабот барои 4.1–4.14 бо ҳолати `PASS/PARTIAL/MISSING/BROKEN` ва далели `файл:сатр` ё номи тест |
| [`PHASE_4_TEST_REPORT_TJ.md`](PHASE_4_TEST_REPORT_TJ.md) | Рақамҳои ВОҚЕИИ тестҳо (backend, component, e2e, smoke) бо фармони ҳосилкунанда |
| [`PHASE_4_PUBLIC_API_REPORT_TJ.md`](PHASE_4_PUBLIC_API_REPORT_TJ.md) | Ҳар endpoint-и фазаи 4: method, path, auth, permission, мақсад |
| [`PHASE_4_CI_REPORT_TJ.md`](PHASE_4_CI_REPORT_TJ.md) | Гейтҳои CI, ҳадҳои шумора, smoke-и Phase 4 ва тарзи санҷиши онҳо |
| [`PHASE_4_SEO_REPORT_TJ.md`](PHASE_4_SEO_REPORT_TJ.md) | Аудити SEO, performance ва security-и сайти оммавӣ (зерфазаи 4.14) |
| [`PHASE_4_15_AUDIT_TJ.md`](PHASE_4_15_AUDIT_TJ.md) | **Аудити мухолифатии 4.15**: он чи ПАС АЗ «ҳама гейтҳо сабз» ёфт шуд — се ихроҷи маълумот, ду feature-и васлнашуда, ҳашт гейти нагазанда ва ду даъвои СОХТАИ худи ҳисоботҳо |

---

## 3. Абзорҳои иҷроӣ

| Абзор | Роҳ | Мақсад |
|---|---|---|
| Smoke-и фазаи 4 | `infrastructure/scripts/phase4-smoke.ps1` | 30 қадам / 92 санҷиш бар зидди stack-и ЗИНДА: аз ҳалли tenant то ҳадди суръат; транзаксионӣ (fixture + cleanup + санҷиши боқимонда). `-SelfTest` худи тасдиқҳоро бо додаи нодуруст месанҷад; `-FailAfterStep N` кафолати cleanup-ро |
| Smoke-и фазаи 3 | `infrastructure/scripts/phase3-smoke.ps1` | Занҷири фурӯш (CRM) — намунае, ки smoke-и фазаи 4 аз он мерос гирифтааст |
| Муҳофизи script-ҳо | `frontend/scripts/verify-required-scripts.mjs` | Манъи «false pass»-и `--if-present` |
| Санҷиши ҳисоботи Playwright | `frontend/scripts/check-playwright-results.mjs` | `exit 0` ҳанӯз исбот нест: skip (дар ҲАМАИ маҷмӯаҳо), кам шудани шумора ва flaky низ FAIL мешаванд. Санҷиш ДУТАРАФА аст — шумораи БЕШТАР аз ҳад низ хато, то ҳадди кӯҳна ошкор шавад. `--self-test` худи скриптро месанҷад |

---

## 4. Тарзи иҷрои маҳаллӣ

```bash
docker compose up -d
docker compose exec backend python manage.py migrate --noinput
docker compose exec backend python manage.py seed_foundation --demo
docker compose exec backend python manage.py seed_property_inventory --demo
```

Баъд:

```powershell
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/phase4-smoke.ps1
```

> **МУҲИМ.** Коди backend ва frontend ба image **bake** мешавад (bind-mount нест).
> Пас аз ҳар тағйири код ҳатман:
> ```bash
> docker compose build backend frontend-public
> docker compose up -d --no-deps backend frontend-public
> ```
> Дар акси ҳол ҳар санҷиши «зинда» коди КӮҲНАРО месанҷад. Ин ҳангоми тайёр
> кардани ҳамин ҳуҷҷат воқеан рух дод: `/tg/offices` бо 500 меафтод, зеро
> image аз ислоҳи манбаъ кӯҳнатар буд.

---

## 5. Қоидаҳои ҳуҷҷатнигорӣ

1. Ҳар рақам дар ҳисобот бояд бо фармони ВОҚЕАН иҷрошуда гирифта шуда бошад;
   фармон дар худи ҳисобот навишта мешавад, то ҳар кас онро такрор кунад.
2. Ҳолати `PASS` танҳо бо далели `файл:сатр` ё номи тест дода мешавад.
3. Матн — тоҷикӣ; номҳои техникӣ (endpoint, класс, файл) — англисӣ.
