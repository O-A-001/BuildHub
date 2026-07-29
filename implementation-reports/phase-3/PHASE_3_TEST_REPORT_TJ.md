# Phase 3 — Ҳисоботи ниҳоии тестҳо (Sales CRM)

**Сана:** 2026-07-29 (валидатсияи пурраи acceptance-и ниҳоӣ)
**Шоха:** `fix/phase-3-final-acceptance`
**Baseline:** `feat/phase-3-sales-crm` дар `632efaa` — CI 6/6 сабз, аз ҷумла
suite-и PostgreSQL.

Ҳамаи рақамҳо аз иҷрои воқеии фармонҳо ё аз шумориши бевоситаи repo
гирифта шудаанд. Ҳеҷ рақами тахминӣ дар ин ҳисобот нест.

---

## 1. Пирамидаи тестҳо

| Қабат | Шумора | Чӣ месанҷад |
|---|---:|---|
| Backend (pytest) | **1717** (coverage 91%, 0 skip) | домен, инвариантҳои база, RBAC, API, Celery |
| Component (frontend) | **1153** (68 файл) | render-и воқеии саҳифаву компонентҳо |
| Пакетҳо (frontend) | **95** (api-client 49 + i18n 46) | api-client, i18n parity |
| E2E (Playwright, пурра) | **103** (29 файл; аз он **75** тести CRM дар 17 файл) | браузери воқеӣ бар зидди stack-и ЗИНДА |
| **Ҳамагӣ** | **3068** | |

Ба замми инҳо: `phase3-smoke.ps1` (68 қадам бар зидди stack-и зинда) ва
21 тести performance-и analytics (ҳисоботи алоҳида —
`PHASE_3D_ANALYTICS_TJ.md`).

---

## 2. Backend — 1717 тест ва гейтҳои сабз

```
pytest                    1717 passed (coverage 91%, 0 skip)
mypy apps                 Success (246 файл, блоккунанда)
ruff check / format       тоза
makemigrations --check    No changes detected
spectacular --validate    0 огоҳӣ / 0 хато
pip-audit                 0 CVE
```

Ҳамон 1717 тест дар PostgreSQL-и воқеӣ низ сабз аст (валидатсияи пурраи
acceptance-и ниҳоӣ; дар CI — job-и `backend-tests-postgres`).

### OpenAPI: аз 58 огоҳӣ ба 0

`148f03c`: `ENUM_NAME_OVERRIDES` бо 22 номи маънодор, муттаҳидсозии
`AllowedActionItem`, ислоҳи 4 type hint ва ҳуҷҷатноксозии 5 параметри
audit-events. Ҳоло схема бе ягон огоҳӣ тавлид мешавад — типҳои frontend аз
схемаи дақиқ меоянд.

### Доменҳои фарогирифта

| Домен | Нуктаҳои калидии санҷиш |
|---|---|
| contacts | merge/duplicates, нормализатсия, ниқоби маълумоти ҳассос |
| leads | матритсаи гузариш, conversion-и идемпотент |
| opportunities + stages | талаботи марҳила дар server, `mark_won` |
| unit-interests + matching | ҳисоби детерминистӣ: вазнҳо 30/20/15/10/10/15, ҳадди 0.8 |
| activities + notes + showings + timeline | лентаи рӯйдодҳо аз таърих |
| reservations | инварианти DB «як банди фаъол ба ҳар объект», expiry |
| dictionaries + meta | луғатҳои глобалӣ ва ширкатӣ |
| analytics | funnel аз ТАЪРИХ (на аз ҳолати ҷорӣ), 8 endpoint |
| attachments | presigned MinIO (request-upload → PUT → complete) |
| imports | CSV/XLSX, 4 стратегияи дубликат, checkpoint-и retry |
| exports | 6 навъ, ҳимоя аз formula injection |
| seed | `seed_sales_crm --demo`: 50 контакт, 60 lead, 35 deal, 15 банд, 80 interest, 25 намоиш, 50 фаъолият — маркерҳои детерминистӣ барои E2E |

### Celery — муҳофизи registry

10 сабти beat, ҳамааш бо тести runtime. Муҳофизи махсус —
`test_celery_task_registry.py` — тасдиқ мекунад, ки ҲАР task-и эълоншуда
воқеан дар worker сабт аст. Ин муҳофиз пас аз камбудии №1 (бахши 6) пайдо
шуд ва такрори онро ғайриимкон мекунад.

---

## 3. Component — 1153 тест дар 68 файл

Аксарияти файлҳои тести component маҳз ба CRM тааллуқ доранд (шумориши repo):
рӯйхату тафсилоти ҳар домен, формаҳо, диалогҳо, pipeline board, analytics
панелҳо, календар, import/export, settings, ва ҳамаи hook-ҳои муштарак
(`useCrmList`, `useCrmMutation`, `useCrmQuery`, `useCrmRealtime`,
`useCrmDictionaries`, `useCompanyUserName`).

Усул — ҳамон усули Phase 2, вале васеътар:

* компонент ВОҚЕАН render мешавад; mock танҳо дар сарҳади шабака
  (api-client), на дар сарҳади компонент;
* ҳар рӯйхат дар се ҳолат санҷида мешавад: loading / error / empty;
* тугмаҳои амал аз `allowed-actions`-и (mock-и шабакавии) backend меоянд —
  тест тасдиқ мекунад, ки рӯйхати hardcode вуҷуд надорад;
* 409 `stale_version` паёми маҳаллисозидашуда ва диалоги ихтилофро мекушояд;
* пинҳонкунӣ аз рӯи иҷозат (`CrmPermissionGuard`) бо ҳар ду тараф санҷида
  мешавад: бо иҷозат намоён, бе иҷозат ғоиб.

## 4. Пакетҳо — 95 тест (api-client 49 + i18n 46)

`packages/api-client` (конверти хато, refresh, query-параметрҳо) ва
`packages/i18n` — аз ҷумла тести parity, ки **2030 калиди `crm.*`-ро дар ҳар
се забон (tg/ru/en)** муқоиса мекунад (ҷамъ бо мероси Phase 1–2 — 2441 калид
дар як забон): калиди дар як забон фаромӯшшуда билофосила suite-ро сурх
мекунад. Ин кафолати сохториест, ки онро ҳеҷ read-through дастӣ дода
наметавонад.

---

## 5. E2E — 75 тести CRM (аз 103-и пурра) бар зидди stack-и ЗИНДА

Маҷмӯаи пурраи Playwright: **103 тест дар 29 файл — 103 passed**, checker-и
натиҷа (`check-playwright-results.mjs`) 0 failed / 0 flaky / 0 skipped.
Маҷмӯаи CRM: **75 тест дар 17 файл**; иҷрои пурраи он бо CPU throttle 20× —
**75/75 (48.1m), 0 flaky, 0 retry** — исботи он, ки сенарияҳои НАВИШТ
маълумоти demo-ро вайрон намекунанд (ҳар тест объекти худро месозад ва
тоза мекунад; маълумоти demo танҳо барои хониш).

| Файли spec (`frontend/e2e/crm/`) | Тестҳо |
|---|---:|
| `ui-acceptance.spec.ts` (3 viewport × 3 забон × нақшҳо × клавиатура — ниг. `PHASE_3_UI_ACCEPTANCE_TJ.md`) | 12 |
| `navigation.spec.ts` (login, меню, 3 забон, клавиатура) | 6 |
| `leads.spec.ts` (сохтан, таъин, гузаришҳо, convert) | 6 |
| `contacts.spec.ts` (сохтан, дубликат 409, merge) | 5 |
| `import-export.spec.ts` (боркунӣ → тасдиқ → poll; содирот) | 5 |
| `seed-contract.spec.ts` (қарордоди маркерҳои demo — preflight-и CI) | 5 |
| `dashboard.spec.ts` (боркунӣ, хато+такрор, WebSocket бо `?ticket=`) | 4 |
| `matching.spec.ts` (match-units, interest, асосӣ) | 4 |
| `pipeline.spec.ts` (тахта, гузариши марҳила) | 4 |
| `reservations.spec.ts` (hold, банди дуюм 409, confirm) | 4 |
| `permissions.spec.ts` (нақши маҳдуд, settings) | 4 |
| `activities.spec.ts` | 3 |
| `showings.spec.ts` | 3 |
| `analytics.spec.ts` | 3 |
| `timeline.spec.ts` | 3 |
| `attachments.spec.ts` (боркунӣ/боргирии воқеӣ ба MinIO) | 2 |
| `stale-version.spec.ts` (409 + «ҳеҷ чиз нанавишт») | 2 |
| **Ҳамагӣ — 17 файл** | **75** |

13 тести вазнин тамғаи `@slow-ci` доранд ва дар CI бо қадами ҷудогонаи
`E2E_CPU_THROTTLE=20` иҷро мешаванд (checker: 13/13, max-flaky 0).

Хусусиятҳои маҷмӯа:

* **ҲЕҶ `waitForTimeout`-и тахминӣ** — ҳар интизорӣ ё ба ҷавоби воқеии
  шабака, ё ба `data-hydrated` баста аст;
* `page.route` танҳо дар 4 ҷои асоснок ва танҳо дар сарҳади шабака
  (ҳолати loading, 500-и якдафъаина, нақши маҳдуд) — render, навигатсия ва
  guard-ҳо ҳамеша воқеӣ кор мекунанд;
* клиенти `CrmApi` бо сессияи ҷудогона, то токени гардандаи браузер вайрон
  нашавад; `cleanup()` бо тартиби дуруст (аввал озод кардани банд);
* ҳар тести банд объекти ҶУДОГОНА мегирад — вагарна инварианти
  `uq_reservation_active_unit` тестҳоро ба ҳам мезад.

Натиҷаи иҷро бо CPU throttle (`E2E_CPU_THROTTLE=20`) ва натиҷаи ниҳоии
`phase3-smoke.ps1` дар stack-и тоза: CRM пурра бо CPU 20× — **75/75 (48.1m,
0 flaky, 0 retry)**; smoke PASS — **68 қадам, ду иҷрои пайдарпай** (ва боз
як бор дар муҳити production-like 8091).

---

## 6. Камбудиҳои ВОҚЕАН ёфташуда (ҳамааш баста, бо муҳофизи регрессия)

Ин рӯйхат далели асосии он аст, ки пирамида кор мекунад: ҳар қабат
камбудиеро дошт, ки қабатҳои дигар дида наметавонистанд.

| # | Камбудӣ | Кадом қабат ёфт | Ислоҳ + муҳофиз |
|---|---|---|---|
| 1 | Task-ҳои `tasks_imports`/`tasks_exports` берун аз autodiscovery — worker `KeyError` медод, job абадӣ дар `processing` мемонд | ТАНҲО runtime (stack-и зинда) | autodiscovery ислоҳ; муҳофизи доимӣ — `test_celery_task_registry.py` |
| 2 | Ду татбиқи мустақили номи корбар; корбари беном сатри ХОЛӢ медод | mutation testing | `user_display_name` дар `apps/common/serializers.py` муттаҳид, mutation 4/4 |
| 3 | `LeadForm`: `useState` қимати аввалияро танҳо ЯК бор мехонад — корбар ба ҷои номи муштарӣ UUID-и хом медид | component | синхронизатсияи қимат ислоҳ, тести регрессия |
| 4 | Хронология: `keepPreviousData` сатрҳои саҳифаи 1-ро ДУ бор илова мекард | component | ислоҳи калиди кэш, тест |
| 5 | Саҳифаи deal: select-и такрории марҳила — корбар метавонист deal-ро ба марҳилаи ғайр аз пахшкардааш барад | баррасии code + E2E | select ҳазф, ҳадафи гузариш қулфшуда |
| 6 | Spec-и showings соати UTC-ро ҳамчун маҳаллӣ мегузошт (5 соат фарқ дар Asia/Dushanbe) — тест танҳо ТАСОДУФАН сабз мешуд | таҳлили E2E | кор бо вақт ислоҳ — тест акнун дар ҳар timezone дуруст аст |
| 7 | CI `seed_sales_crm`-ро намедавонд — 15 spec-и CRM хомӯшона мегузаштанд (бе маълумот чизе санҷида намешуд) | таҳлили CI | қадами seed дар job-и `frontend-e2e` (`ci.yml:118`) |
| 8 | `aria-selected` дар `role=button`; нишони «ҳатмӣ» дохили `label` («Ном *Ҳатмист» хонда мешуд) | баррасии a11y | семантика ислоҳ, тестҳои component |
| 9 | Serializer-ҳои рӯйхат UUID-и хом медоданд | mutation testing | 7 serializer майдонҳои намоишӣ гирифтанд — бе ЯГОН query-и иловагӣ, mutation 10/10 |

### 6а. Race-ҳои E2E, ки танҳо runner-и суст меёбад (мавҷи acceptance-и ниҳоӣ)

Иҷрои пурраи CRM бо CPU throttle 20× маҳз барои ҳамин ҷорӣ шуд: тесте, ки
дар мошини тез «тасодуфан» сабз аст, дар runner-и суст сурх мешавад — ва ин
на flake, балки камбудии воқеии интизорист. Дар ин мавҷ **6 race ислоҳ шуд
(5+1)**: панҷтоаш дар давраи якуми иҷроҳои throttled (интизориҳое, ки ба
ҷавоби воқеии шабака ё `data-hydrated` баста набуданд ва танҳо дар суръати
паст ошкор мешуданд), шашумаш — тартиби ғайридетерминистии `active_hold`,
ки дар Windows ошкор шуд (сатри 2-и ҷадвали 6б). Натиҷаи ниҳоӣ: 75/75 бо
CPU 20×, 0 flaky, 0 retry; муҳофизи доимӣ — қадами `@slow-ci` дар CI
(13/13, max-flaky 0).

### 6б. Ҳафт ислоҳи валидатсияи ниҳоӣ

| # | Ислоҳ | Тафсил |
|---|-------|--------|
| 1 | Fixture-и countdown-и гузашта | fixture вақти дар гузашта бударо месохт — тести countdown-и банд ба он вобаста буд; вақт акнун нисбат ба лаҳзаи иҷро сохта мешавад |
| 2 | Тартиби `active_hold` дар Windows | тартиботи ғайридетерминистӣ дар натиҷаи query танҳо дар Windows ба намуд меомад; тартиб ошкоро мустаҳкам шуд |
| 3 | `phone_search` рақамҳоро аз номи маркер мебурид | ислоҳ дар `filters_contacts.py`; ба он илова — ҷустуҷӯ аз рӯи `document_reference`; 2 тести регрессия |
| 4 | `ANALYZE` пас аз сохтани dataset дар `perf_crm.py` | planner-и PostgreSQL бе омор nested-loop-и 11–14s интихоб мекард (тафсилот: `PHASE_3_PERFORMANCE_REPORT_TJ.md`) |
| 5 | WS-и smoke сарлавҳаи `Origin` мефиристад | `AllowedHostsOriginValidator` дар production пайвасти бе Origin-ро рад мекунад — smoke бе ин дар муҳити production-like меафтод |
| 6 | test-timeout танҳо дар режими `E2E_CPU_THROTTLE` дучанд | буҷети вақт ба муҳит вобаста шуд, на суст кардани муҳофиз дар режими муқаррарӣ |
| 7 | Ислоҳҳои мавҷи якуми throttled | 5 race-и дар боло тавсифшуда (бахши 6а) |

---

## 7. Усули mutation testing

Тести сабз ҳанӯз исбот намекунад, ки чизе санҷида мешавад. Барои
муҳимтарин рафторҳо усули mutation истифода шуд:

1. татбиқ ҚАСДАН вайрон карда мешавад (масалан, `user_display_name` сатри
   холӣ ё UUID-и хом бармегардонад);
2. интизор меравад, ки тестҳои дахлдор СУРХ шаванд;
3. агар ягон тест сурх нашавад — камбудӣ дар ТЕСТ аст ва тест пурзӯр
   карда мешавад;
4. татбиқ барқарор ва натиҷа сабт мешавад.

Натиҷаҳо: `user_display_name` — **4/4 mutation дастгир шуд**; майдонҳои
намоишии 7 serializer-и рӯйхат — **10/10 mutation дастгир шуд**. Маҳз ҳамин
усул камбудиҳои №2 ва №9-ро ошкор кард: тестҳои пешина render-ро месанҷиданд,
вале МАЗМУНи майдонро не.

---

## 8. Тести воқеӣ vs тести fake

Меъёрҳое, ки дар тамоми пирамида татбиқ шуданд:

| Тести fake (манъ) | Тести воқеӣ (татбиқшуда) |
|---|---|
| mock-и компонент/hook — санҷиши mock, на код | render-и воқеӣ; mock танҳо дар сарҳади шабака |
| `waitForTimeout` — сабз то runner суст шавад | интизорӣ ба ҷавоби шабака ё `data-hydrated` |
| E2E бо API-и mock-шуда | stack-и ЗИНДА: браузер → Next.js → Django → PostgreSQL → MinIO → Celery |
| тест ба маълумоти тасодуфӣ такя мекунад | seed-и детерминистӣ; сенарияи НАВИШТ объекти худро месозад |
| «на бештар аз N query» (N+1-и сустро пинҳон мекунад) | БАРОБАРИИ шумораи query дар dataset-и хурд ва калон |
| тести вақт танҳо дар timezone-и худи муҳаррир сабз | ислоҳи №6: дар ҳар timezone дуруст |
| локатор ба матни тарҷумашаванда | `data-testid` бо коди амали backend |
| тесте, ки ҳеҷ гоҳ сурх шуда наметавонад | mutation testing — исботи қобилияти сурхшавӣ |

Ду мисоли нишондиҳанда, ки чаро ин фарқ амалӣ аст, на назариявӣ:

* Камбудии №1 (Celery)-ро ҲЕҶ тести unit гирифта наметавонист — танҳо
  runtime-и воқеӣ; акнун муҳофизи registry онро дар сатҳи тест мебандад.
* Камбудии №7 (seed дар CI) маънояш ин буд: 15 spec «сабз» буданд, вале бе
  маълумот амалан чизе намесанҷиданд — «сабзии» онҳо fake буд, ҳарчанд коди
  тест дуруст буд.

---

## 9. Smoke — `infrastructure/scripts/phase3-smoke.ps1`

68 қадам бар зидди stack-и зинда: health → login → изолятсияи tenant →
луғатҳо → тамос → дубликат (409) → lead → гузаришҳо → convert →
таваҷҷуҳ ×2 → таваҷҷуҳи такрорӣ (409) → марҳилаҳо (409-и хотимавӣ) →
намоиш → hold → банди дуюм (409) → тасдиқ → тасдиқи такрорӣ (409) →
`stale_version` (409, бо санҷиши «ҳеҷ чиз нанавишт») → timeline →
analytics → замима (PUT-и воқеӣ ба MinIO) → воридот → содирот →
WebSocket `connection.ready` (бо ws-ticket-и якдафъаина ва сарлавҳаи
`Origin`) → тозакунӣ. `exit 1` ҳангоми ҳар нокомӣ; токен ва query-и
presigned ҳеҷ гоҳ чоп намешаванд.

Cleanup акнун кафолатнок аст: маркери беназири run + `try/finally` +
`-CleanupOnly`. Далели зинда: `-FailAfterStep 20` → exit 1 ва cleanup-и
пурра, 0 сатри боқимонда. Натиҷаи ҷорӣ: PASS ×2 (68 қадам) дар 8081 ва
PASS дар муҳити production-like 8091.

## 10. CI

6 job: `backend`, `backend-tests-postgres`, `frontend`, `frontend-e2e`,
`docker-build`, `production-smoke`. `frontend-e2e` акнун
`seed_foundation` / `seed_property_inventory` / `seed_sales_crm`-ро дар
контейнер иҷро мекунад, қарордоди seed-ро бо `seed-contract.spec.ts`
месанҷад, баъд маҷмӯаи Playwright-ро медавонад ва натиҷаро бо
`check-playwright-results.mjs` назорат мекунад (min-total 86 / min-crm 58;
slow: 13/13; max-flaky 0). Тафсилоти пурраи hardening (G1–G7) дар
`PHASE_3_CI_REPORT_TJ.md`.

ID-и run-и охирини сабз дар шоха: 30362715176 (sha 9f128f3, 6/6 success).

---

## 11. Ҳукм

Пирамида пурра ва аз ҳам вобаста нест: 1717 тести backend рафтори доменро,
1153 тести component рафтори UI-ро, 95 тести пакет қарордодҳои муштаракро
ва 103 тести Playwright (аз он 75 сенарияи CRM) занҷири пурраи корбарро
бар зидди stack-и зинда месанҷанд — ҷамъ 3068 тест. 9 камбудии воқеии
мавҷи аввал + 6 race + 7 ислоҳи валидатсияи ниҳоӣ ёфта, баста ва ҳар яке
бо муҳофизи регрессия мустаҳкам шудааст; муҳимтарин рафторҳо бо mutation
testing исбот шудаанд, ки тестҳояшон қобилияти сурхшавӣ доранд. Иҷрои
пурраи CRM бо CPU 20× — 75/75, 0 flaky, 0 retry — ва smoke-и 68-қадама
(8081 ×2 + 8091) ин пирамидаро дар шароити воқеӣ тасдиқ мекунанд.
