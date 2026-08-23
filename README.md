# BuildHub

SaaS-и multi-tenant барои ширкатҳои сохтмонӣ: CRM ва фурӯш, инвентари амвол,
сайти оммавӣ, идоракунии сохтмон, таъминот, анбор, техника, молия, қувваи корӣ,
кабинети харидор, ҳуҷҷатгардонӣ ва маркази идораи роҳбар — дар як система.
Ҳар ширкат (tenant) маълумоти худро дорад; ширкати дигар онро ҳеҷ гоҳ намебинад
(404, на 403).

Рушд **local-first** аст: тамоми стек дар ҳамин компютер бо Docker кор мекунад
ва **CI-и дурдаст вуҷуд надорад** (ҳеҷ `.github/workflows`). Git ва GitHub
**истифода мешаванд**: remote-и `origin` — `https://github.com/O-A-001/BuildHub.git`.

**Ҳолат:** `main` = `buildhub-v1.0-rc2` (RC2). Редизайни визуалии v1 дар шохаи
`feat/v1-ui-redesign` (merge нашудааст, интизори тасдиқ).

## Stack

Django 5.2 · DRF 3.16 · Channels · Celery · PostgreSQL · Redis · MinIO · nginx
Next.js 15.5 (App Router) · TypeScript · npm workspaces · Playwright · vitest
Системаи дизайн: `frontend/packages/ui` (токенҳо, Inter, Lucide icons)

## Оғоз

```powershell
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/start-local.ps1
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/seed-local.ps1
```

Сипас: **http://localhost:8081**

```powershell
powershell -File infrastructure/scripts/status-local.ps1   # ҳолат
powershell -File infrastructure/scripts/health-local.ps1   # тандурустӣ
powershell -File infrastructure/scripts/stop-local.ps1     # қатъ (маълумот мемонад)
```

> `docker compose down -v` ҳеҷ гоҳ иҷро нашавад — базаи додаҳо ва файлҳоро нест мекунад.

Frontend-ҳо дар контейнер **build-и production** ҳастанд: пас аз тағйири код
`docker compose build <frontend-dashboard|frontend-customer|frontend-platform|frontend-public>`
ва `docker compose up -d --no-deps <ҳамон>`.

---

## Чор барнома — кадомаш барои кӣ

Ҳама аз як nginx (`:8081`) бо префикси роҳ дастрасанд:

| Барнома | Суроға | Барои кӣ | Вуруд |
|---|---|---|---|
| **Dashboard** | `/` (`/login`) | Кормандони ширкат (соҳиб, менеҷер, муҳосиб, прораб…) | Ҳисоби ширкат + интихоби ширкат |
| **Field PWA** | `/field` | Кормандони объект (прораб, коргар) — телефон, офлайн | Ҳамон ҳисоби ширкат |
| **Кабинети харидор** | `/customer` | Харидорони квартира (мизоҷони ширкат) | Ҳисоби алоҳидаи портал (аз мактуби даъват) |
| **Консоли платформа** | `/platform` | Кормандони худи BuildHub (super_admin, billing, support) | Ҳисоби платформа + **2FA ҳатмӣ** |
| **Сайти оммавӣ** | `/c/<slug>/<tg\|ru\|en>` | Ҳар кас (харидорони эҳтимолӣ) | Бе вуруд |

Дар production сайти оммавӣ аз субдомен/домени худи ширкат кушода мешавад;
дар стеки локалӣ tenant аз роҳ (`/c/<slug>`) муайян мешавад. `slug` дар
**Танзимот → Сайт** (`path_slug`) аст; сайт бояд **нашршуда** бошад.

---

## Роҳнамои саҳифаҳо — Dashboard (`/`)

Менюи чап аз рӯи **иҷозати корбар** ва **плани ширкат** месозад: бахше, ки
корбар ҳақ надорад ё план онро надорад, дар меню нест.

### Шарҳи умумӣ

| Саҳифа | Барои чӣ |
|---|---|
| `/dashboard` | **Асосӣ** — маркази фармондеҳӣ: шумораи лоиҳаҳо, объектҳо, вазифаҳои мӯҳлатгузашта, нуқсҳои кушода, дархостҳои харид, огоҳиномаҳои хонданашуда, саломатии портфел; гузариши зуд ба модулҳо |
| `/executive` | **Маркази идораи роҳбар** (план Professional+) — ҳолати тамоми ширкат барои роҳбарият: портфел ва саломатии лоиҳаҳо, хавфҳо ва матритсаи хавф, огоҳиномаҳо ва қуттии корӣ, ҳадафҳо, таҳлил аз рӯи фурӯш/молия/сохтмон/таъминот/анбор/сифат/қувваи корӣ/муштариён, тамоюлҳо, баррасии ҳафтагӣ, ҳисоботҳо, танзимот |

### Фурӯш

| Саҳифа | Барои чӣ |
|---|---|
| `/inventory`, `/units`, `/buildings`, `/projects` | **Объектҳо** — лоиҳа → бино → блок/даромадгоҳ/ошёна → воҳид (квартира); ҷадвали шоҳмотӣ бо ҳолати ҳар квартира (дастрас/банд/фурӯхта…), нархгузорӣ, воридоти оммавӣ, медиа, ҳуҷҷатҳои объект, профили оммавӣ (чӣ дар сайт нишон дода шавад) |
| `/crm` | **CRM** — тамосҳо, lead-ҳо (бо мувофиқсозӣ ба квартираҳо), deal-ҳо ва қубури фурӯш (канбан), фаъолиятҳо, тақвим, намоишҳо, бандҳо (брон), воридот/содирот, таҳлили фурӯш, танзими марҳилаҳо ва дастаҳои фурӯш |
| `/customers` | **Муштариён** — харидорони воқеӣ: профил, объектҳои бастаашон, шартномаҳо (то имзо ва фаъолшавӣ), ҷадвали қистҳо, пардохтҳо ва исботи пардохт, ҳуҷҷатҳо, дархостҳо, **супоридани квартира** (омодагӣ → рӯйхати санҷиш → қабули ду тараф), **кафолат** (давраҳо ва дархостҳо), нашри пешрафти сохтмон барои мизоҷ |

### Амалиёт

| Саҳифа | Барои чӣ |
|---|---|
| `/projects` | Лоиҳаҳо — карта, мӯҳлат, ҳолат, биноҳо, ҳуҷҷатҳо, медиа |
| `/construction` | **Сохтмон** — WBS (сохтори корҳо), ҷадвали нақша ва вобастагиҳо, вазифаҳо бо рӯйхати санҷиш, ҳисоботи рӯзонаи объект, пешрафт (эълон → тасдиқ → ҷамъбаст), санҷишҳо бо шаблон, нуқсҳо (то ислоҳ ва тасдиқ), ҳуҷҷатҳои сохтмонӣ ва версияҳо, transmittal-ҳо, таҳлил |
| `/procurement` | **Таъминот** — талабот ба мавод → дархости харид (тасдиқ) → RFQ ва муқоисаи нархҳо → фармоиши харид (PO) → таҳвил; таъминкунандагон, шартномаҳояшон, баҳодиҳӣ, таҳлил |
| `/warehouse` | **Анбор** — маводҳо ва категорияҳо, воҳиди ченак, анборҳо, қабул (GRN), додан ба объект, интиқол, баргардонӣ, партов, истеъмол, бақияи захира, барӯйхатгирӣ, ҳаракатҳо, таҳлил |
| `/equipment` | **Таҷҳизот** — парки техника, таъинот ба объект, истифода, таваққуф, хизматрасонӣ, таҳлил |
| `/workforce` | **Қувваи корӣ** — коргарон ва пудратчиён, бригадаҳо, таъинот ба лоиҳа, ҳозирӣ (имрӯз/тақвим), табели вақт, рухсатӣ, басту шифт, касбҳо/малакаҳо/сертификатҳо (мӯҳлатгузашта), ҳуҷҷатҳои коргар, бехатарӣ, дастрасӣ ба объект, таҳлил ва ҳисобот |

### Молия

| Саҳифа | Барои чӣ |
|---|---|
| `/finance` | **Молияи лоиҳа** — буҷаи лоиҳа ва версияҳояш, сметаҳо, BOQ, шартномаҳои пудратӣ, тағйироти шартнома (change order), ҳисобномаҳои таъминкунанда (то тасдиқу пардохт), пардохтҳо, ӯҳдадориҳо, кодҳои хароҷот, хароҷоти воқеӣ, ҷараёни пул, пешгӯӣ, ҳисоботҳо. Пул ҳамеша Decimal аст |

### Ҳуҷҷатҳо ва муошират

| Саҳифа | Барои чӣ |
|---|---|
| `/documents` | **Маркази ҳуҷҷат** — феҳристи ягонаи ҳуҷҷатҳои ҳамаи модулҳо, ҷустуҷӯ, тасдиқҳо, вакилкунии тасдиқ (delegation) |
| `/notifications`, `/messages/announcements` | Огоҳиномаҳо (хондан, танзими каналҳо), эълонҳо ба гурӯҳҳо/харидорон |

### Идоракунӣ

| Саҳифа | Барои чӣ |
|---|---|
| `/members` | Аъзоёни ширкат, даъват, нақшҳо, боздоштан |
| `/branches` | Филиалҳо |
| `/audit` | Аудит — кӣ, кай, чӣ кард |
| `/settings` | Ширкат (реквизитҳо, амният, мувофиқат), **обуна ва биллинг** (план, такмил, ҳисобномаҳо, истифода), огоҳиномаҳо, офисҳо, сиёсат ва шаблонҳои супоридан, **сайт** (бренд, домен, навигатсия, саҳифаи асосӣ/CMS, мазмун), **интегратсия** |
| `/settings/integrations` | API-калидҳо бо scope (план Business+), webhook-ҳо ва таҳвили онҳо, ҳуҷҷати API-и берунӣ |
| `/onboarding` | Қадамҳои оғози ширкати нав (як бор пас аз signup) |

### Вуруд ва ҳисоб

`/login` · `/signup` (6 қадам: ҳисоб → ширкат → workspace → план → тасдиқ → почта) ·
`/select-company` · `/verify-email` · `/accept-invitation` · `/reset-password` ·
`/security` (парол, 2FA) · `/unsubscribe`

---

## Field PWA (`/field`) — барои объект

Интерфейси ламсӣ бо **реҷаи офлайн** (service worker + навбати амалҳо):
`/field/today` (смена, вазифаҳо, санҷишҳо, нуқсҳо, таҳвилҳо, техника, огоҳиномаҳо
— танҳо он чи корбар ҳақ дорад) · `/field/tasks` · `/field/attendance`
(омадан/рафтан) · `/field/daily-report` · `/field/progress` · `/field/inspections`
· `/field/defects` · `/field/documents` (танҳо нақшаҳои нашршуда) ·
`/field/materials` (таҳвил ва санҷиш) · `/field/equipment` · `/field/notifications`
· `/field/more` (забон, баромад). Эзоҳ/рӯйхати санҷиш/пешрафт дар офлайн ба навбат
меафтад ва бо бозгашти шабака як бор фиристода мешавад.

## Кабинети харидор (`/customer`)

`/customer/dashboard` · квартираҳои ман · шартномаҳо · ҷадвали пардохт ·
пардохтҳо (+ исбот, расид) · рафти сохтмон (он чи ширкат нашр кардааст) ·
ҳуҷҷатҳо · дархостҳо (бо мукотиба) · **қабули квартира** (тасдиқи мизоҷ) ·
**кафолат** (дархост бо акс) · огоҳиномаҳо · профил. Ранги бренд ва логотипи
ширкат аз **Танзимот → Сайт** меояд.

## Консоли платформа (`/platform`)

Танҳо барои кормандони BuildHub, реҷаи торик ва тасмаи доимии «реҷаи платформа»:
ширкатҳо (боздоштан/барқарор) · планҳо · обунаҳо · ҳисобномаҳо · пардохтҳо ·
истифода ва ҳудудҳо · таҳлил · амалиёт (саломатӣ, вазифаҳои ноком) · сессияҳои
дастгирӣ (вуруд ба ширкат бо сабаб ва мӯҳлат) · дастаи платформа · аудит.

## Сайти оммавӣ (`/c/<slug>/<забон>`)

Саҳифаи асосӣ (CMS: hero, дар бораи мо, лоиҳаҳо, квартираҳо, омор, афзалиятҳо,
тақризҳо, шарикон, тамос, CTA) · лоиҳаҳо → бино → ошёна (нақша ва ҳолати
квартираҳо) · каталоги квартираҳо бо филтр · ҷустуҷӯ · харита · ипотека ·
интихобшудаҳо · муқоиса · дар бораи мо · тамос (форма) · офисҳо · FAQ · блог /
навигариҳо / аксияҳо · robots, sitemap, hreflang. Ҳама чиз аз ранг ва шрифти
ширкат месозад.

---

## URL-ҳои техникӣ

| | |
|---|---|
| API (дохилӣ, JWT) | http://localhost:8081/api/v1/ |
| API-и берунӣ (калиди `ApiKey bh_…`, scope) | http://localhost:8081/api/ext/v1/ |
| API-и сайти оммавӣ (бе auth) | http://localhost:8081/api/public/v1/ |
| **Swagger UI** | http://localhost:8081/api/docs/ |
| ReDoc | http://localhost:8081/api/redoc/ |
| Схемаи OpenAPI | http://localhost:8081/api/schema/ · `backend/openapi.yaml` |
| Саломатӣ | `/api/v1/health/live/`, `/api/v1/health/ready/` |
| Django admin | http://localhost:8081/admin/ |
| MinIO консол | http://localhost:9003 |
| Почтаи санҷишӣ (Mailpit) | http://localhost:8026 |

> Swagger ва ReDoc дар `main` ҳоло сафед мемонанд (CSP скриптҳои CDN-ро манъ
> мекунад); ислоҳ дар шохаи `fix/api-docs-self-hosted` — `drf-spectacular-sidecar`.

### Ҳисобҳои demo (танҳо стеки локалӣ)

`seed-local.ps1` ширкати `demo` ва ҳисобҳоро месозад; паролҳо дар
`docs/PHASE_11_SAAS_TJ.md` §13. Ҳисобҳои платформа (`platform@` / `billing@` /
`support@demo.buildhub.local`) **2FA** доранд — сирри собити TOTP дар коди
`seed_saas_demo` аст ва дар production ҳеҷ гоҳ истифода намешавад.

---

## Сохтори репозиторий

* `backend/` — Django (**29 app**: authentication, companies, memberships,
  permissions, subscriptions, projects, properties, crm, reservations,
  public_site, construction, procurement, warehouse, equipment, finance,
  workforce, portal, executive, platform_admin, integrations, documents,
  notifications, field, compliance, audit, files, health, common…)
* `frontend/apps/dashboard` — барномаи асосӣ + Field PWA (290 саҳифа)
* `frontend/apps/customer-portal` — кабинети харидор (26 саҳифа)
* `frontend/apps/super-admin` — консоли платформа (17 саҳифа)
* `frontend/apps/public-site` — сайти оммавии ҳар ширкат (23 саҳифа)
* `frontend/packages/*` — `ui` (системаи дизайн: токенҳо, примитивҳо, иконҳо),
  `types`, `api-client`, `i18n` (tg/ru/en — ҳар калид дар ҳар се забон),
  `auth`, `permissions`
* `frontend/e2e/` — Playwright: `core/` (дарвозаҳои ҳаррӯза), `manual/` (105 spec)
* `infrastructure/` — nginx, скриптҳои маҳаллӣ
* `archi/` — ҳуҷҷатҳои муфассали тарҳ

## Санҷиш

```bash
# backend (контейнери test бо image-и нав — вагарна манбаи кӯҳна месанҷад)
docker compose -f docker-compose.test.yml run --rm --build backend-test pytest -q

# frontend
cd frontend && npm run typecheck && npm run lint && npm run test:components
cd frontend && npm run test:e2e            # core
cd frontend && npm run test:e2e:manual     # ҳама (стек бояд кор кунад)
```

Дарвозаҳои статикии frontend (бояд ҳамеша сабз бошанд): ҳадафи ламс 44px,
обёрткаи ҳар ҷадвал, `role="alert"` барои ҳар хато, контрасти ≥ 4.5:1,
ҳамоҳангии токенҳо, паритети i18n дар се забон.

## Ҳуҷҷатҳо

* [docs/PROJECT_OVERVIEW_TJ.md](docs/PROJECT_OVERVIEW_TJ.md) — маҳсулот, модулҳо, URL-ҳо
* [docs/LOCAL_DEVELOPMENT_TJ.md](docs/LOCAL_DEVELOPMENT_TJ.md) — фармонҳои ҳаррӯза ва тестҳо
* [docs/ARCHITECTURE_TJ.md](docs/ARCHITECTURE_TJ.md) — меъморӣ ва қоидаҳои маҳкам
* [docs/PROJECT_HISTORY_TJ.md](docs/PROJECT_HISTORY_TJ.md) — чӣ дар фазаҳо сохта шуд

### Ҳуҷҷатҳои фазаҳо

* [PHASE_7 Молия](docs/PHASE_7_FINANCE_TJ.md) · [PHASE_8 Қувваи корӣ](docs/PHASE_8_WORKFORCE_TJ.md) · [PHASE_9 Кабинети харидор](docs/PHASE_9_CUSTOMER_PORTAL_TJ.md) · [PHASE_10 Роҳбарият](docs/PHASE_10_EXECUTIVE_TJ.md)
* [PHASE_11 SaaS](docs/PHASE_11_SAAS_TJ.md) · [PHASE_12 Интегратсия](docs/PHASE_12_INTEGRATIONS_TJ.md) · [PHASE_13 Ҳуҷҷатгардонӣ](docs/PHASE_13_DOCUMENT_CONTROL_TJ.md) · [PHASE_14 Муошират](docs/PHASE_14_COMMUNICATIONS_TJ.md)
* [PHASE_15 Field PWA](docs/PHASE_15_FIELD_PWA_TJ.md) · [PHASE_16 Роҳи харидор](docs/PHASE_16_CUSTOMER_JOURNEY_TJ.md) · [PHASE_17 Амалиёти платформа](docs/PHASE_17_PLATFORM_OPERATIONS_TJ.md)

### Амалиёт (production)

* [docs/PHASE_18_OPERATIONS_RUNBOOK_TJ.md](docs/PHASE_18_OPERATIONS_RUNBOOK_TJ.md) — дастури амалиёт: харитаи система, деплой, саломатӣ, «чӣ кор кунам, агар…»
* [docs/PHASE_18_BACKUP_RESTORE_TJ.md](docs/PHASE_18_BACKUP_RESTORE_TJ.md) — нусхабардорӣ ва барқарорсозӣ
* [docs/PHASE_18_SECURITY_AUDIT_TJ.md](docs/PHASE_18_SECURITY_AUDIT_TJ.md) — аудити амният
