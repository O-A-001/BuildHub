# Дастури амалиёт (Operations Runbook)

> **Ин ҳуҷҷат аз КОД навишта шудааст, на аз `archi/`.**
> `archi/10-infrastructure/` ва `archi/08-security/` ҳуҷҷатҳои марҳилаи
> ТАРРОҲӢанд — онҳо чизеро тавсиф мекунанд, ки бояд сохта шавад. Ин файл
> танҳо он чизеро тавсиф мекунад, ки ҲОЗИР дар махзани код ҳаст.
> Ҳар чизи набуда дар банди 8 ошкоро номбар шудааст.

Санаи охирин санҷиши воқеӣ: **16.08.2026**, стеки dev
(`docker-compose.yml`, Docker Desktop / Windows).
Фармонҳои таҳти нишони ✅ дар ҳамон рӯз ВОҚЕАН иҷро шуданд.
Фармонҳои таҳти ⚠️ иҷро НАШУДАНД (хатарнок ё муҳити production талаб мекунанд).

> **Ҳадаф ҳаракат мекунад.** Ин ҳуҷҷат дар шохаи
> `feat/phase-18-production-readiness` навишта шуд, дар ҳамон вақте ки
> `docker-compose.yml`, `backend/Dockerfile` ва `backend/docker-entrypoint.sh`
> фаъолона тағйир меёфтанд (Phase 18.3/18.9: gunicorn ба ҷои daphne,
> қулфи маслиҳатии миграция, `stop_grace_period`, парчамҳои Celery).
> Ҳама чизи поён ба ҳолати ОХИРИНи ҳамон файлҳо мутобиқ карда шуд.
> Пеш аз аввалин деплойи воқеӣ бандҳои 1, 2 ва 9-ро бо `docker-compose.yml`
> -и ҷорӣ як бор муқоиса кунед.

**Барои корбари Windows / Git Bash:** ҳар фармоне, ки роҳи мутлақи дохили
контейнерро дорад (`/data`, `/var/lib/...`), бо `MSYS_NO_PATHCONV=1` оғоз
кунед — вагарна Git Bash роҳро ба `C:/Program Files/Git/...` табдил медиҳад
ва фармон меафтад. Дар Linux ин пешванд лозим нест. ✅ санҷида шуд.

---

## 1. Харитаи система

13 сервис (`docker compose config --services` ✅). Ҳама дар як `name: buildhub`.

### Шабакаҳо

| Шабака | Хусусият | Кӣ дар он аст |
|---|---|---|
| `internal` | **`internal: true`** — ҳеҷ баромади интернет, ҳеҷ дастрасӣ аз host | postgres, redis, minio, minio-init, mailpit, backend, celery-*, nginx |
| `public` | `bridge` | minio, mailpit, backend, nginx, ҳамаи `frontend-*` |

### Портҳо

Ҳама ба **`127.0.0.1` баста** мешаванд (на `0.0.0.0`) ва аз `.env` иваз
мешаванд. Дар production `docker-compose.prod.yml` ҳамаро бо `!reset []`
пок мекунад — **танҳо nginx ба host мебарояд**.

| Сервис | Порти host (dev) | Тағйирёбанда | Дар prod |
|---|---|---|---|
| nginx | **8081** → 80 | `BUILDHUB_NGINX_PORT` | ✅ мемонад — ягона даромадгоҳ |
| backend (gunicorn/uvicorn) | 8001 → 8000 | `BUILDHUB_BACKEND_PORT` | ❌ `!reset` |
| frontend-dashboard | 3001 → 3000 | `BUILDHUB_FRONTEND_PORT` | ❌ `!reset` |
| minio API / console | 9002 / 9003 | `BUILDHUB_MINIO_*_PORT` | ❌ `!reset` |
| mailpit UI / SMTP | 8026 / 1026 | `BUILDHUB_MAILPIT_*_PORT` | ❌ `!reset` + profile `dev` |
| postgres, redis | **ҳеҷ порти host** | — | — |
| frontend-public/customer/platform | **ҳеҷ порти host** | — | — |

`docker-compose.tools.yml` портҳои host-и DB/Redis-ро барои дебаг илова
мекунад. Дар production онро **истифода набаред**.

### Занҷири вобастагӣ (аз `depends_on`)

```
postgres (healthy) ─┐
redis    (healthy) ─┼─→ backend (healthy) ─┬─→ celery-worker
minio-init (exited) ┘                      ├─→ celery-beat
                                           ├─→ frontend-public
                                           ├─→ frontend-customer
                                           ├─→ frontend-platform
                                           └─→ nginx (+ ҳамаи frontend-ҳо)
```

**Маънои амалӣ:** агар `backend` ба ҳолати `healthy` нарасад, **ҳеҷ чиз**
боло намеравад — на worker, на nginx, на ягон frontend. Ҳангоми «стек бор
намешавад» ҳамеша аз `backend` сар кунед.

`minio-init` контейнери яккарата аст (bucket месозад ва мемирад). Ҳолати
`Exited (0)` барои он **дуруст** аст.

### Роҳи трафик дар nginx (`infrastructure/nginx/nginx.conf`)

Ду `server` block: `default_server` (ҳама Host) ва зерсоҳа
(`~^(?<sub>[a-z0-9-]+)\.localhost$` → сайти оммавӣ).

| Роҳ | Ҳадаф | Эзоҳ |
|---|---|---|
| `/healthz` | худи nginx | `return 200`, бе лог |
| `/api/v1/auth/` | backend:8000 | **`limit_req` 10r/s, burst 20, 429** |
| `/api/` | backend:8000 | `proxy_read_timeout 60s` |
| `/ws/` | backend:8000 | WebSocket, `proxy_read_timeout 3600s` |
| `/storage/` | **minio:9000** | префикс бурида мешавад; `proxy_request_buffering off` |
| `/static/` | backend:8000 | |
| `/admin/` | backend:8000 | ҳамон `limit_req` |
| `/c/` | frontend-public | режими path |
| `/customer/` | frontend-customer | `basePath` — префикс бурида **намешавад** |
| `/platform/` | frontend-platform | `basePath` |
| `/portal/`, `/portal` | **308** → `/customer/...` | alias-и Phase 16 |
| `/_next/` | frontend-dashboard, ҳангоми 404 → frontend-public | `proxy_intercept_errors on` |
| `/` | frontend-dashboard | |

`client_max_body_size 30m` — боркунии калонтар аз ин **413** мегирад.

---

## 2. Оғоз, қатъ, деплой

Ҳамаи фармонҳо аз решаи репозиторий.

### Dev

```bash
docker compose up -d                    # оғоз
docker compose ps                       # ҳолат ✅
docker compose logs -f backend          # логи зинда
docker compose restart backend          # рестарти як сервис
docker compose down                     # қатъ (маълумот МЕМОНАД)
```

> **`docker compose down -v` МАНЪ.** Он volume-ҳоро нест мекунад: тамоми
> базаи маълумот ва ҳамаи файлҳои MinIO. Бозгашт нест.

### Production

Файли дуюми compose тавассути тағйирёбандаи стандартӣ — ҳамон услуби
`docs/PHASE_18_BACKUP_RESTORE_TJ.md`:

```bash
export COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml
cd /srv/buildhub
docker compose up -d
```

Ё ҳар бор ошкоро:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

### Деплой — тартиби пешниҳодшуда

⚠️ Ин тартиб дар сервери воқеӣ иҷро НАШУДААСТ (`.github/` вуҷуд надорад,
CI қасдан сохта намешавад — талаби корфармо). Ин рӯйхати дастӣ аст.

```bash
# 1. Нусхаи пеш аз деплой — ҲАТМӢ
infrastructure/backup/backup-postgres.sh --label pre-deploy

# 2. Коди нав
git pull

# 3. Санҷиши конфигуратсия ПЕШ аз оғоз (ниг. банди 9)
docker compose exec -T -e DJANGO_SETTINGS_MODULE=config.settings.production \
  backend python manage.py check --deploy

# 4. Сохтан ва оғоз
docker compose build backend
docker compose up -d

# 5. Тасдиқ (банди 3)
curl -fsS http://127.0.0.1:8081/api/v1/health/ready/

# 6. Аз нав сохтани индекси маркази ҳуҷҷат — ШАРТӢ, ниг. поён ↓
#    ТАНҲО агар: (а) `DOCUMENT_KINDS` тағйир ёфт (навъи нав, `model_path`-и
#    иваз, `owner_id`/`title_field`-и дигар), Ё (б) базаи додаҳо аз нусха
#    барқарор карда шуд. Дар деплойи оддӣ ин қадам ЛОЗИМ НЕСТ.
docker compose exec -T backend python manage.py rebuild_document_index
```

### 🔴 `rebuild_document_index` — қадами ДАСТӢ, ки ҳеҷ скрипт иҷро намекунад

`DocumentIndexEntry` **100% маълумоти ҳосилавӣ** аст: он аз 27 модели воқеии
ҳуҷҷат ҷамъ мешавад ва барои ҷустуҷӯи FTS-и маркази ҳуҷҷат хизмат мекунад.

**Ҳолати имрӯза (санҷиши 19 августи 2026):** `grep -rn "rebuild_document_index"`
дар `docs/`, `scripts/`, `infrastructure/` ва `Makefile` → **0 натиҷа**. Яъне:

* `backend/docker-entrypoint.sh` онро **иҷро намекунад** (ҷадвали қадамҳои
  поён ↓ пурра аст — ин фармон дар он НЕСТ);
* `infrastructure/backup/restore-postgres.sh` — **аз 20.08.2026 иҷро мекунад**
  (қадами 6). Барои барқарорсозии ЗИНДА (`--force-live`) фармонро худаш
  медавонад ва нокомии он деплойро мешиканад; барои базаи САНҶИШӢ фармони
  дақиқро чоп мекунад, зеро Django ба базаи корӣ пайваст аст ва индекси базаи
  дигарро аз нав сохта наметавонад. `--skip-index-rebuild` роҳи ошкори гурез;
* `infrastructure/backup/verify-restore.sh` онро **намесанҷад**.

Ин **холигии ҳозира** аст, на тавсифи як тарҳ. Дар ҳоле ки
`backend/apps/documents/registry.py:393` рӯирост менависад, ки «пас аз деплой
`manage.py rebuild_document_index` ҲАТМИСТ» — ҳеҷ автоматика инро иҷро
намекунад.

**Оқибати амалӣ.** Ягона механизми худкор вазифаи шабонаи beat аст:
`documents-rebuild-index` → `apps.documents.tasks.rebuild_document_index`,
`crontab(minute="15", hour="4")` (`backend/config/settings/base.py:709-711`).
Пас аз барқарорсозии Postgres ё пас аз илова кардани навъи нав маркази ҳуҷҷат
то **соати 04:15-и рӯзи дигар** хомӯшона нопурра кор мекунад: ҳуҷҷат вуҷуд
дорад, вале дар ҷустуҷӯ намебарояд. Ҳеҷ хато, ҳеҷ огоҳӣ — танҳо натиҷаи холӣ.

**Иҷро бехатар аст ва такрор кардан мумкин.** Далели идемпотентӣ (иҷрои
зинда): `177 → run 1 → 177 → run 2 → 177`. Кафолат дар сатҳи БАЗА аст, на дар
код: `UniqueConstraint(company, kind, object_id)`
(`backend/apps/documents/models_index.py:126`) + `update_or_create`. Пас
фармонро дар ҳолати шубҳа бе тарс иҷро кунед.

**Шарти ошкори иҷро:**

| Ҳолат | `rebuild_document_index` лозим аст? |
|---|---|
| Деплойи оддӣ (миграция, коди нав, бе тағйири реестр) | не |
| **Ҳар тағйири `DOCUMENT_KINDS`** — навъи нав, `model_path`/`owner_id`/`title_field`-и иваз | **ҲА, фавран пас аз деплой** |
| **Ҳар барқарорсозии Postgres** (`restore-postgres.sh`) | **ҲА** — барои `--force-live` скрипт худаш иҷро мекунад; барои базаи санҷишӣ дастӣ |
| Шубҳа: ҳуҷҷат ҳаст, вале дар ҷустуҷӯ намебарояд | ҳа (бехатар аст) |

Ниг. низ [PHASE_18_BACKUP_RESTORE_TJ.md](./PHASE_18_BACKUP_RESTORE_TJ.md) ва
банди 8 «Он чи ВУҶУД НАДОРАД».

### ⚠️ ДИҚҚАТ: миграция ХУДКОР иҷро мешавад

`docker-compose.prod.yml:10` → `RUN_MIGRATIONS: "1"` барои `backend`.

`backend/docker-entrypoint.sh` дар ҲАР оғози контейнер ин тартибро иҷро
мекунад (`set -euo pipefail`):

| № | Қадам | Шарт | Ҳангоми нокомӣ |
|---|---|---|---|
| 1 | интизори Postgres (`DB_WAIT_RETRIES`, пешфарз 60 × 2с = 2 дақ) | ҳамеша | **контейнер меафтад** (exit 1) |
| 2 | `migrate` таҳти **қулфи маслиҳатии Postgres** (поён ↓) | `RUN_MIGRATIONS=1` | **контейнер меафтад — app УМУМАН сар намешавад** |
| 3 | `manage.py bootstrap_buildhub` | `BOOTSTRAP_ON_START=1` (**пешфарз**, аз ҷумла дар prod) | **контейнер меафтад** — насби бе иҷозат ва бе план набояд «сабз» намояд |
| 4 | `manage.py seed_foundation` | `SEED_ON_START=1` (дар prod **`0`**) | `|| echo` — бехатар; ин қадами МЕРОСӢ аст, қадами 3 ҳамон корро мекунад |
| 5 | `manage.py collectstatic --noinput` | `COLLECTSTATIC=1` (дар prod **`1`**) | **контейнер меафтад** |
| 6 | `exec "$@"` → **gunicorn + uvicorn worker** | — | — |

Қадами 3 аз 20.08.2026 илова шуд. Бе он `migrate`-и оддӣ пойгоҳро комилан холӣ
мемонад (`permissions 0 · roles 0 · plans 0`) ва аввалин `POST /signup/`
`422 signup_plan_invalid` мегирад — ниг. банди 9.10. Логи ВОҚЕИИ насби тоза:

```
[entrypoint] bootstrapping system foundation (idempotent, no demo)...
Ҳолати ҷорӣ: иҷозат=0  нақш=0  план=0
Иҷозатҳо: 286  ·  нақшҳои системавӣ: 19
Каталоги план навсозӣ мешавад (каталог холӣ буд)…
Ҳолати нав:   иҷозат=286  нақш=19  план=5
BuildHub барои аввалин сабти ном омода аст.
```

Хулоса: **ҳар `docker compose up -d`-и production як деплойи миграция аст.**
Нусхаи пеш аз деплой ихтиёрӣ нест. `celery-worker` ва `celery-beat`
`RUN_MIGRATIONS: "0"` доранд — онҳо миграцияро такрор намекунанд.

**Сервери web:** `gunicorn config.asgi:application --worker-class
uvicorn_worker.UvicornWorker` — дар `backend/Dockerfile` ҳамчун `CMD`.
`docker-compose.yml` барои `backend` қасдан `command` **надорад** (як
манбаи ҳақиқат). Шумораи process аз **`WEB_CONCURRENCY`** (пешфарз `2`;
дар production `(2 × ядро) + 1`). `--preload` қасдан НЕСТ — он пули
пайвастҳои Redis-и channel layer-ро байни process-ҳо тақсим мекард ва
WebSocket-ро ба тарзи ғайримунтазам мешикаст.

**Қулфи миграция (Phase 18.9).** `migrate` дигар «оддӣ» нест: entrypoint
пайвасти ҷудогона мекушояд, `pg_try_advisory_lock`-и сатҳи СЕССИЯ мегирад,
аввал `migrate --plan`-ро ба журнал менависад (то дар таҳқиқи ҳодиса маълум
монад, ки маҳз КАДОМ миграция татбиқ шуд), баъд `migrate --noinput` мезанад
ва қулфро озод мекунад.

* Контейнери дуюм интизор мешавад ва баъд «No migrations to apply» мегирад
  — яъне миқёс ба чанд replica бехатар аст.
* `MIGRATE_LOCK_TIMEOUT` (пешфарз **600**с): пас аз он exit 1 бо паёми
  `migration lock still held after the timeout`.
* Агар контейнер бимирад, Postgres қулфро ҳамроҳи пайваст худаш озод
  мекунад — қулфи «часпида» намемонад.

**`RUN_MIGRATIONS=plan` — дарвозаи ДАСТӢ.** Контейнер нақшаро чоп мекунад,
**ҳеҷ чизро татбиқ намекунад**, вале ба ҳар ҳол сар мешавад. Барои деплойи
бо тирезаи хизматрасонӣ, ки дар он `migrate` қадами алоҳидаи оператор аст
(масалан миграцияи ҷадвалқулфкунанда).

**Мӯҳлати хотима:** `backend` `stop_grace_period` **40с** (аз
`--graceful-timeout 30`-и gunicorn дарозтар — вагарна ҳар деплой дархостҳои
дар ҷараёнро мебурид); `celery-worker` **320с** (= `CELERY_TASK_TIME_LIMIT`
300 + захира; бо 10с-и пешфарзи Docker вазифаи дароз ҳамеша SIGKILL
мегирифт ва бо `acks_late=True` НИМКОРА такрор мешуд).

### Санҷиши миграцияҳои татбиқнашуда

```bash
docker compose exec -T backend python manage.py showmigrations --plan | grep '^\[ \]'
```
✅ санҷида шуд. Хатти холӣ = ҳама татбиқ шудааст. Дар стеки санҷишӣ **7**
миграцияи татбиқнашуда ёфт шуд (контейнер аз коди шоха кӯҳнатар буд) —
ҳамин дараҷаи муқаррарии «контейнер аз код ақиб мондааст».

---

## 3. Санҷиши саломатӣ

### `GET /api/v1/health/live/` — зинда аст?

```bash
curl -fsS http://127.0.0.1:8081/api/v1/health/live/
# {"status":"alive"}          ✅
```

Ҳеҷ вобастагиро намесанҷад. Танҳо мегӯяд, ки просесс ҷавоб медиҳад.
Ҳамин роҳро healthcheck-и контейнери `backend` истифода мебарад.

### `GET /api/v1/health/ready/` — дархост қабул карда метавонад?

```bash
curl -s http://127.0.0.1:8081/api/v1/health/ready/
```
✅ санҷида шуд. Ҷавоби воқеӣ:
```json
{"status":"ready",
 "checks":{"database":true,"cache":true,"broker":true},
 "advisory":{"storage":true},
 "required":["database","cache","broker"], ...}
```

**Чиро месанҷад (ва ба статус ТАЪСИР мерасонад):**

| Ченкунӣ | Чӣ кор мекунад | Мӯҳлат |
|---|---|---|
| `database` | `SELECT 1` | — |
| `cache` | `cache.set` + `cache.get` (навишт-хониши ВОҚЕӢ) | — |
| `broker` | пайваст ба `CELERY_BROKER_URL`, `max_retries=0` | 2с |

**Чиро НЕ:**

* `storage` — иҷро мешавад, вале дар `advisory` аст ва ба `status` **ҳеҷ
  таъсир надорад** (`backend/apps/health/checks.py:208-214`). MinIO афтад,
  `ready` ҳамоно `ready` мемонад. Ин ҚАСДАН аст: вагарна нокомии қисман
  (боркунӣ кор намекунад) ба хомӯшии пурраи сайт табдил меёфт.
* `celery_workers` — дар ин роҳ **умуман ченида намешавад**.

Агар `FILE_STORAGE_BACKEND != "s3"`, `storage` бе ҳеҷ дархости шабакавӣ
`ok=true` мегардонад ва инро дар `detail` ошкоро менависад
(`backend=local (ченкунии шабакавӣ иҷро нашуд)`).

### `GET /api/v1/platform/operations/health/` — санҷиши амиқ

Дархости аутентификатсияшуда (иҷозати `platform.operations_view`).
Бе токен **401** мегардонад ✅.

Ҳамаи 5 ченкунӣ: `database`, `cache`, `broker`, `storage`,
**`celery_workers`** (`app.control.ping`, мӯҳлат 2с). Ин ҷо `status` аз
ҲАМАИ панҷ ҳисоб мешавад.

> **`worker_count == 0` маънои «Celery хомӯш аст»-ро НАДОРАД.**
> Он айнан маънои «дар 2 сония ҳеҷ кас ба ping ҷавоб надод»-ро дорад.
> Сабаб метавонад сустии шабака, банд будани worker ё воқеан хомӯшӣ бошад.
> Барои фарқ кардан фармони банди 4.4-ро иҷро кунед.

### `GET /api/v1/platform/operations/` — хулосаи равзана

Параметри `hours` (1–720, пешфарз 24). Мешуморад: webhook-ҳои
ғайрифаъол/таваққуфшуда, таҳвилҳои ноком/тамомшуда, кӯшишҳои огоҳинома,
нокомиҳои кушодаи task, калидҳои API-и наздики анҷом.
**Ҳолати зиндаи broker/worker/анбор ин ҷо НЕСТ** — барои он `/health/`.

### `GET /api/v1/platform/operations/attention/` — феҳристи мушкилот

Бе саҳифабандӣ (қасдан). Се код, ҳар яке то 20 сатр:

| Код | Ҷиддият | Сабаб |
|---|---|---|
| `webhook_disabled_by_failures` | `critical` | endpoint пас аз **20** нокомии пайдарпайи ниҳоӣ худкор хомӯш шуд |
| `delivery_exhausted` | `warning` | таҳвил ҳамаи **5** кӯшишро сарф кард |
| `api_key_expiring_soon` | `warning` | калид дар **14** рӯзи оянда тамом мешавад |

Роҳҳои иловагӣ: `operations/webhook-deliveries/`,
`operations/notification-deliveries/`, `operations/task-failures/`,
`POST operations/task-failures/<uuid>/resolve/`.
Ҳамаашон PII-ро мебуранд (`payload`, `response_snippet`, матни огоҳинома ва
почтаи гиранда дар ҷавоб НЕСТАНД; `error_message` то 200 аломат бурида
мешавад).

### Ҳолати контейнерҳо

```bash
docker compose ps                       # сутуни STATUS: healthy/unhealthy ✅
docker inspect --format '{{.State.Health.Status}}' buildhub-backend-1
```

---

## 4. Сенарияҳои «чӣ кор кунам, агар…»

### 4.0 Аввалин 60 сония — ҳамеша ҳамин чор фармон

```bash
docker compose ps                                        # кӣ aftод?
curl -s http://127.0.0.1:8081/api/v1/health/ready/       # кадом вобастагӣ?
curl -s http://127.0.0.1:8081/healthz                    # nginx зинда?
docker compose logs --since 15m --tail 100 backend       # хатои охирин
```
Ҳар чор ✅ санҷида шуданд.

---

### 4.1 Redis афтод

> ⚠️ **ИН ҚАТЪИИ ПУРРА АСТ, НА ҚИСМАН.** Redis дар ин система як нуқтаи
> ягонаи нокомӣ барои ЧОР чиз аст:
> * **кэш** (`CACHE_URL`, db 0)
> * **throttle-и DRF** (аз ҳамон кэш мехонад)
> * **broker-и Celery** (`CELERY_BROKER_URL`, db 1) + result backend (db 2)
> * **WebSocket** (`CHANNEL_LAYERS`, `channels_redis`)
>
> `CACHES["default"]["BACKEND"]` — `django.core.cache.backends.redis.RedisCache`
> (аз худи Django, **на `django-redis`**). Он `IGNORE_EXCEPTIONS`-ро
> **дастгирӣ намекунад** ва ин қарори қасдан аст
> (`backend/config/settings/base.py:216-243`): бо кэши хомӯшона нокомшаванда
> throttle-и вуруд/OTP/барқарорсозии парол умуман кор намекард.
>
> **Натиҷа: Redis афтад → ҳар дархосте, ки ба кэш даст мерасонад, 500 медиҳад.**
> Ин деградатсия нест, ин қатъии хидмат аст.

**Аломат:** ҳамаҷониба 500; `/api/v1/health/ready/` → `"status":"degraded"` бо
`cache:false` ва `broker:false`; WebSocket пайваст намешавад.

**Тасдиқ:**
```bash
docker compose ps redis
docker compose exec -T redis redis-cli ping          # интизор: PONG ✅
docker compose logs --since 10m redis | tail -30
```

**Чӣ кор кардан:**
```bash
docker compose restart redis                          # ⚠️ санҷида нашуд
docker compose logs -f redis
```
Агар Redis боло намеравад — сабабро дар лог кобед. Ду сабаби эҳтимолӣ:
* **хотира тамом шуд** — ниг. 4.9. `maxmemory` **гузошта нашудааст (`0`)** ва
  `maxmemory-policy` = **`noeviction`** ✅ санҷида шуд. Яъне Redis кэши
  кӯҳнаро НАМЕПАРТОЯД: вақте RAM тамом шавад, ҳар амали навишт хато
  мегирад — ва аз сабаби набудани `IGNORE_EXCEPTIONS` ҳамон хато ба 500-и
  корбар табдил меёбад.
* AOF вайрон шуд — `--appendonly yes` фаъол аст, `redis_data` volume.

**Чӣ хел фаҳмидан, ки ҳал шуд:**
```bash
docker compose exec -T redis redis-cli ping
curl -s http://127.0.0.1:8081/api/v1/health/ready/    # "status":"ready"
```

**Талафоти маълумот:** ҳар task-и дар навбат буда ГУМ мешавад (Redis
нусхабардорӣ намешавад — қасдан, ниг. `docs/PHASE_18_BACKUP_RESTORE_TJ.md`
банди 2). Webhook-ҳо истисноанд: сатри онҳо дар Postgres мемонад ва
`sweep_webhook_retries` (ҳар 5 дақ) онҳоро аз нав ба навбат мемонад.

---

### 4.2 PostgreSQL афтод

**Аломат:** ҳама 500; `ready` → `database:false`; `backend` метавонад ба
ҳолати `unhealthy` наафтад (зеро `/live/` базаро намесанҷад).

**Тасдиқ:**
```bash
docker compose ps postgres
docker compose exec -T postgres pg_isready -U buildhub -d buildhub    # ✅
docker compose logs --since 15m postgres | tail -40
```

**Чӣ кор кардан:**
```bash
docker compose restart postgres        # ⚠️ санҷида нашуд
```
`backend` худаш барқарор мешавад (`restart: unless-stopped`/`always`), вале
пайвастҳои кӯҳна метавонанд банд монанд — пас аз боло омадани Postgres:
```bash
docker compose restart backend celery-worker celery-beat   # ⚠️ санҷида нашуд
```

Агар маълумот вайрон шуда бошад → `docs/PHASE_18_BACKUP_RESTORE_TJ.md`
банди «restore-postgres.sh». **Ҳеҷ гоҳ ба базаи корӣ рост барқарор накунед** —
скрипт се қулфи ҳимоя дорад, онҳоро давр назанед.

**Ташхиси фоиданок:**
```bash
docker compose exec -T postgres psql -U buildhub -d buildhub \
  -c "SELECT count(*) FROM pg_stat_activity;"
docker compose exec -T postgres psql -U buildhub -d buildhub \
  -c "SELECT pid, state, wait_event_type, left(query,60) FROM pg_stat_activity
      WHERE state <> 'idle' ORDER BY query_start LIMIT 10;"
```

**Тасдиқи ҳалл:** `pg_isready` → `accepting connections`, `ready` → `ready`.

---

### 4.3 MinIO афтод

> Ин **қатъии қисман** аст: API кор мекунад, вале боркунӣ/боргирии файл не.
> `ready` ҳамоно `ready` мемонад, зеро `storage` дар `advisory` аст (банди 3).
> Яъне мониторинги оддии `ready` инро **НАМЕБИНАД**.

**Аломат:** боркунӣ дар браузер меафтад; `/storage/...` → 502;
`/api/v1/platform/operations/health/` → `degraded` бо `storage.ok=false`.

**Тасдиқ:**
```bash
docker compose ps minio
curl -s http://127.0.0.1:8081/api/v1/health/ready/     # advisory_details.storage ✅
MSYS_NO_PATHCONV=1 docker compose exec -T minio mc ready local
docker compose logs --since 10m minio | tail -30
```

**Чӣ кор кардан:**
```bash
docker compose restart minio                            # ⚠️ санҷида нашуд
docker compose up -d minio-init                         # bucket-ро аз нав тасдиқ мекунад (idempotent)
docker compose exec nginx nginx -s reload               # 🔴 ҲАТМӢ — сабабро дар поён хонед
```

#### 🔴 Пас аз ҲАР азнавсозии MinIO nginx-ро reload кунед

`infrastructure/nginx/nginx.conf` панҷ upstream-ро тавассути `map` +
`resolver` дар ВАҚТИ ИҶРО ҳал мекунад, вале `/storage/` ЯГОНА истиснои
ошкор аст ва блоки классикии `upstream storage_upstream { server minio:9000; }`
-ро нигоҳ медорад. Сабаб дар ҳамон ҷо навишта шудааст: `proxy_pass
http://storage_upstream/;` бо слэши охир префикси `/storage/`-ро МЕБУРАД,
ва бо тағйирёбанда ин семантика дигар мешавад — имзои presigned-и MinIO маҳз
ба РОҲ баста аст, пас хатои ин ҷо ҲАР боркунӣ ва ҲАР боргириро мешиканад.

Нархи ин интихоб: nginx IP-и `minio`-ро як бор ҳангоми бор шудани конфиг
ҳал мекунад. Агар контейнери MinIO бо IP-и НАВ аз нав сохта шавад, nginx
ҳамоно ба IP-и кӯҳна мезанад:

```
PUT /storage/… → 502   upstream_response_time 0.000
```

`upstream_time 0.000` аломати дақиқ аст: nginx умуман пайваст нашуд.
`healthcheck`-и nginx инро НАМЕБИНАД — он `/healthz`-и худи nginx-ро
мепурсад ва ба анбор даст намерасонад, пас контейнер «healthy» мемонад ва
ҳамаи боркуниҳо хомӯшона меафтанд. Ҳамин ҳолат дар QA-и §20 чен шуд.

`docker compose restart minio` одатан IP-ро нигоҳ медорад ва мушкил
намедиҳад; хатар маҳз дар `up -d --force-recreate`, тағйири образ ё
азнавсозии шабака аст. Reload арзон ва бехатар аст — онро ҳамеша иҷро
кунед, на танҳо ҳангоми шубҳа.

**Тасдиқи ҳалл:** дар `ready` майдони
`advisory_details.storage.detail` бояд `head_bucket=buildhub` шавад ✅
(ҳамин қимат дар санҷиши воқеӣ дида шуд).

**Огоҳӣ:** файле, ки ҳангоми қатъӣ бор шуда буд, дар ҳолати `pending`
мемонад ва пас аз **`FILE_PENDING_TTL_HOURS` = 24 соат** вазифаи
`cleanup_pending_uploads` онро ҳамчун ятим НЕСТ мекунад. Агар қатъӣ дароз
кашид, ин тирезаро дар хотир доред.

---

### 4.4 Celery worker намедавад / навбат меафзояд

**Панҷ навбат** (бояд бо `CELERY_TASK_QUEUES_NAMES` мутобиқ бошанд):
`default`, `notifications`, `files`, `maintenance`, `webhooks`.

**Тасдиқ — оё worker зинда аст:**
```bash
docker compose exec -T celery-worker celery -A config inspect ping     # ✅
# ->  celery@f1c04d7cf3b1: OK / pong / 1 node online.
```

**Тасдиқ — дарозии навбат (broker дар Redis db 1):**
```bash
for q in default notifications files maintenance webhooks; do
  printf "%-14s " "$q"
  docker compose exec -T redis redis-cli -n 1 LLEN "$q"
done
```
✅ санҷида шуд, ҳамаи 5 → `0`.
Рақами базаро ошкоро тасдиқ кунед (ҳамеша, пеш аз бовар кардан):
```bash
docker compose exec -T backend python -c \
  "from django.conf import settings; print(settings.CELERY_BROKER_URL)"
# redis://redis:6379/1     ✅  (кэш → /0, натиҷа → /2)
```

**Чӣ кор карда истодааст:**
```bash
docker compose exec -T celery-worker celery -A config inspect active        # ✅
docker compose exec -T celery-worker celery -A config inspect reserved
docker compose exec -T celery-worker celery -A config inspect active_queues # ✅
```

**Ташхис:**

| Ҳолат | Маъно | Амал |
|---|---|---|
| `ping` ҷавоб медиҳад, `LLEN` = 0 | ҳама хуб; масъала дар ҷои дигар | — |
| `ping` ҷавоб медиҳад, `LLEN` меафзояд | worker намерасад ё task-ҳо суст | `active`-ро бинед; шумораи worker-ро зиёд кунед |
| `ping` ҷавоб намедиҳад, `LLEN` меафзояд | worker мурда/овезон | рестарт |
| `ping` ҷавоб намедиҳад, `LLEN` = 0 | broker дастнорас — **ин масъалаи Redis аст**, ниг. 4.1 | 4.1 |
| навбати номбарнашуда меафзояд | task ба навбате мераваад, ки `-Q` онро надорад | `tests/test_celery_task_registry.py`-ро иҷро кунед |

**Рестарт:**
```bash
docker compose restart celery-worker celery-beat        # ⚠️ санҷида нашуд
```
`CELERY_TASK_ACKS_LATE=True` ва `CELERY_TASK_REJECT_ON_WORKER_LOST=True` —
task-и дар иҷро буда ҳангоми рестарт ГУМ намешавад, аз нав таҳвил мегардад.
Пас task-ҳо бояд idempotent бошанд; аз нав иҷро шудани онҳо интизорист.

`stop_grace_period` барои `celery-worker` **320с** аст: SIGTERM ба Celery
«warm shutdown» аст ва он вазифаҳои ҶОРИРО ба охир мерасонад. Яъне рестарт
метавонад то ~5 дақиқа кашад — ин муқаррарӣ аст, интизор шавед, `-t 0`
назанед.

**Танзими миқёс (дар `command`-и `docker-compose.yml`):**

| Парчам | Пешфарз | Тағйирёбанда | Чаро |
|---|---|---|---|
| `--concurrency` | 4 | `CELERY_CONCURRENCY` | бе он Celery шумораи ЯДРОи мошинро мегирад — дар сервери 16-ядрагӣ 16 thread ба ҳамон як pool-и Postgres мезад |
| `--prefetch-multiplier` | **1** | — | пешфарзи 4 бо `acks_late=True` маънои 4 паёми захирашуда дар як process-ро дорад; ҳангоми афтидан ҳамаашон такрор мешаванд |
| `--max-tasks-per-child` | 200 | `CELERY_MAX_TASKS_PER_CHILD` | process пас аз N вазифа аз нав таваллуд мешавад — ҳимоя аз афзоиши хотира |

**`celery-beat` алоҳида:** healthcheck-и он файли
`/tmp/celerybeat-schedule`-ро мебинад ва талаб мекунад, ки он дар 5 дақиқаи
охир навсозӣ шуда бошад. `unhealthy`-и beat = «beat дигар кор намекунад»,
на «beat мурдааст». Ҳамаи 60 вазифаи даврӣ маҳз аз он меоянд —
`beat` хомӯш = ҳеҷ тозакунӣ, ҳеҷ огоҳиномаи даврӣ, ҳеҷ ҳисобномаи такрорӣ.

**Мӯҳлати task:** `CELERY_TASK_TIME_LIMIT=300`с (сахт),
`SOFT=240`с. Task-и дарозтар маҷбуран кушта мешавад.

---

### 4.5 Мактуб намеравад

**Аввал: оё канал воқеӣ аст?**
```bash
docker compose exec -T backend python -c \
  "from django.conf import settings; print(settings.EMAIL_BACKEND, settings.EMAIL_HOST, settings.EMAIL_PORT)"
```
✅ санҷида шуд (dev: `smtp.EmailBackend mailpit 1025`).

Дар dev ҳамаи мактубҳо ба Mailpit мераванд: **http://localhost:8026**.
Дар production `console/locmem/dummy/filebased` backend
**насбро манъ мекунад** (`production.py:172-183`) — пас агар production сар
шуда бошад, backend воқеист.

**Ҷои ҲАҚИҚАТ — ҷадвали `notifications_delivery_attempt`.**
Модел: `backend/apps/notifications/models.py:190`.
Ҳолатҳо: `pending`, `deferred` (соатҳои хомӯшӣ), `sent`, `failed`,
`skipped_demo`.

```bash
docker compose exec -T postgres psql -U buildhub -d buildhub -c \
"SELECT status, channel, error_code, count(*) FROM notifications_delivery_attempt
 WHERE created_at > now() - interval '24 hours'
 GROUP BY 1,2,3 ORDER BY 4 DESC LIMIT 20;"
```

**Хониши натиҷа:**

| Ҳолат | Маъно |
|---|---|
| `skipped_demo` + `channel_demo` | канали намоишӣ — ҳеҷ мактуб фиристода НАШУД (ва система инро дурӯғ нагуфт) |
| `failed` + `smtp_transient` / `smtp_connection` | муваққатӣ — худкор такрор мешавад |
| `failed` + `smtp_auth_failed` / `smtp_recipient_refused` / `smtp_permanent` | **доимӣ — такрор НАМЕШАВАД**, конфигуратсия/суроға хатост |
| `deferred` | соатҳои хомӯшии корбар; `flush_deferred_deliveries` ҳар 10 дақ мебарорад |
| `pending` ва намеҷунбад | task ба навбат нарасид → 4.4 |

**Такрор:** аз рӯи ҷадвали DB, на аз рӯи Celery.
`EMAIL_MAX_RETRIES` = **3** → ҷамъан **4 кӯшиш**, фосилаҳо
**60с → 300с → 1800с → 7200с** (±20% jitter). Танҳо кодҳои
`smtp_transient`, `smtp_connection`, `sms_rejected` такрор мешаванд.

**Лог:** логгер `buildhub.notifications`, паём
`notification_delivery_failed`. Он **қасдан PII надорад** — ҳеҷ суроға,
мавзӯъ ё матн дар лог нест. Барои гирифтани суроға ба DB муроҷиат кунед.

```bash
docker compose logs --since 1h celery-worker | grep notification_delivery_failed
```

**Доми маълум:** `send_invitation_email` бо `fail_silently=True` кор
мекунад ва **сатри `DeliveryAttempt` намесозад** — нокомии он ҳеҷ ҷо
намоён нест ба ҷуз логи SMTP.

---

### 4.6 Webhook-ҳо ноком мешаванд

**Феҳристи омода:**
`GET /api/v1/platform/operations/webhook-deliveries/`
(пешфарз `status in (failed, exhausted)`; филтрҳо: `status`, `company`,
`event_code`, `endpoint`, `hours`).

**Аз DB:**
```bash
docker compose exec -T postgres psql -U buildhub -d buildhub -c \
"SELECT status, response_status, count(*) FROM integrations_webhook_delivery
 WHERE created_at > now() - interval '24 hours' GROUP BY 1,2 ORDER BY 3 DESC LIMIT 20;"
```

**Ҳолатҳо:** `pending`, `delivering`, `succeeded`, `failed`, `exhausted`,
`dropped`.

**Сиёсати такрор:** `WEBHOOK_MAX_ATTEMPTS` = **5** ✅,
фосилаҳо **60 → 300 → 1800 → 7200 → 21600**с (±20% jitter), равзанаи умумӣ
~8.5 соат. `Retry-After`-и мизоҷ эҳтиром мешавад (то 3600с).
Мӯҳлати як кӯшиш — `WEBHOOK_DELIVERY_TIMEOUT` = 10с.

**Такрор мешавад:** 5xx, хатои шабака, `408`, `429`, DNS-и ноком.
**Такрор НАМЕШАВАД:** 3xx ва дигар 4xx — фавран `failed`.

**Endpoint-и худкор хомӯшшуда:** пас аз **20** нокомии пайдарпайи ниҳоӣ
ҳолат ба `disabled_by_failures` мегузарад ва огоҳиномаи
`integration.webhook_disabled` меравад. Он дар `attention/` бо ҷиддияти
`critical` пайдо мешавад. **Худкор барқарор НАМЕШАВАД** — мизоҷ бояд
endpoint-ро дастӣ дубора фаъол кунад.

**Такрори дастӣ:**
```
POST /api/v1/integrations/deliveries/{id}/replay/
```
Сатри НАВ месозад (`replay_of`), сатри кӯҳнаро тағйир намедиҳад.

**Sweep:** `sweep_webhook_retries` ҳар 5 дақиқа сатрҳои
`next_attempt_at <= now`-ро аз нав ба навбат мемонад. Яъне агар broker
муваққатан афтода бошад, таҳвилҳо гум намешаванд — sweep онҳоро мебардорад.

---

### 4.7 Деплой ноком шуд / миграция афтод

**Аломат:** `backend` дар ҳолати `Restarting` ё `Exited` давр мезанад;
`nginx` ва frontend-ҳо умуман сар намешаванд (`depends_on: service_healthy`).

**Тасдиқ — сабаби ДАҚИҚ ҳамеша дар логи backend аст:**
```bash
docker compose ps
docker compose logs --tail 80 backend        # ✅
```

Панҷ сабаби мумкин, аз рӯи тартиби entrypoint (банди 2):

| Паём дар лог | Сабаб | Ҳал |
|---|---|---|
| `[entrypoint] database never became ready` | Postgres боло наомад дар 2 дақ | 4.2, баъд `docker compose up -d backend` |
| `[entrypoint] migration lock still held after the timeout` | деплойи дигар миграция карда истодааст, ё қулф «лак» шуд | сабр кунед; агар ҳеҷ деплойи дигар набошад — банди 4.7 |
| `set: pipefail: invalid option name` | тасвир бо CRLF сохта шуд | банди 8 (бахши CRLF) |
| `Production startup blocked: ...` | конфигуратсия — **ҳанӯз ҳеҷ чиз тағйир наёфт** | банди 9 |
| traceback-и `migrate` | миграция афтод | поён ↓ |
| хатои `collectstatic` | ҳуқуқ/ҷои диск | 4.9 |
| ҳеҷ чиз, вале `unhealthy` | app сар шуд, вале `/live/` ҷавоб намедиҳад | `docker compose logs -f backend` |

**Агар МИГРАЦИЯ афтод — муҳимтарин ҳақиқат:**

Django ҳар миграцияро дар транзаксия иҷро мекунад (Postgres DDL-и
транзаксионӣ дорад), пас миграцияи афтода **баргардонида мешавад**. Вале
миграцияҳои ПЕШ аз он аллакай татбиқ шудаанд. Яъне база дар ҳолати
**НИМКОРА** аст: нав нест, кӯҳна ҳам нест.

```bash
# 1. Кадомаш татбиқ шуд, кадомаш не
docker compose exec -T backend python manage.py showmigrations --plan | grep '^\[ \]'

# 2. Логи пурраи хато
docker compose logs --tail 200 backend
```

Ду роҳ:

* **Пеш рафтан (беҳтар):** хатои миграцияро ислоҳ кунед, `docker compose
  build backend && docker compose up -d backend`. Миграцияҳои аллакай
  татбиқшуда такрор намешаванд.
* **Бозгашт:** ⚠️ санҷида нашуд. `manage.py migrate <app> <номи_қаблӣ>`
  танҳо вақте бехатар аст, ки миграция `reverse` дошта бошад. Вагарна
  барқарорсозӣ аз нусхаи `pre-deploy`:
  `docs/PHASE_18_BACKUP_RESTORE_TJ.md`.

> **Бозгашти танҳо ТАСВИР кофӣ нест.** Агар миграция гузашта бошад ва шумо
> тасвири кӯҳнаро баргардонед, коди кӯҳна бо схемаи НАВ кор мекунад. Ин
> метавонад кор кунад ё накунад — вобаста ба миграция. Роҳи боэътимод —
> база + тасвир якҷоя.

---

### 4.8 Дархостҳо суст шуданд

**Қадами 1 — «саҳифа суст» ё «backend суст»?**
Логи JSON-и nginx маҳз барои ин ду майдон дорад: `request_time` (аз лаҳзаи
расидани мизоҷ) ва `upstream_time` (шабака + backend).

```bash
docker compose logs --since 30m nginx | sed 's/^[^{]*//' | grep '^{' | python -c "
import sys,json,collections
c=collections.Counter(); slow=[]
for l in sys.stdin:
    try: d=json.loads(l)
    except Exception: continue
    c[d['status']]+=1
    if float(d.get('request_time') or 0) > 1.0:
        slow.append((d['request_time'], d['status'], d['path']))
print('status:', dict(sorted(c.items())))
print('slow (>1s):')
for r in sorted(slow, reverse=True)[:15]: print('  ', r)
"
```
✅ санҷида шуд. Натиҷаи воқеӣ: `status: {200: 8, 308: 5, 401: 4, 404: 2}`,
ҳеҷ дархости суст.

> **Тартиби `sed` ва `grep` муҳим аст.** `docker compose logs` ҳар сатрро бо
> префикси `nginx-1  | ` мебарорад, пас `grep '^{'` ПЕШ аз `sed` ҳеҷ чиз
> намеёбад (санҷида шуд — натиҷаи холӣ). Аввал префиксро буред, баъд филтр.
> Матни лотинӣ дар `print` қасдан аст: консоли Windows метавонад
> кириллро дар ин ҷараён вайрон кунад.

Варианти хеле кӯтоҳ, бе Python:
```bash
docker compose logs --since 30m nginx | grep -o '"status":[0-9]*' | sort | uniq -c   # ✅
```

> `jq` дар ин мошини Windows **насб нест** ✅ (санҷида шуд). Дар Linux
> `... | jq -r 'select(.request_time > 1) | "\(.request_time) \(.path)"'`
> қулайтар аст.

`upstream_time` барои ҷавобҳои бе upstream (`/healthz`, `return 308`)
**холӣ** аст — ин норасоӣ нест, қасдан дар нохунак гузошта шудааст.

**Қадами 2 — сарбории контейнерҳо:**
```bash
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}"   # ✅
```

**Қадами 3 — Postgres:**
```bash
docker compose exec -T postgres psql -U buildhub -d buildhub -c \
"SELECT pid, now()-query_start AS dur, state, left(query,80)
 FROM pg_stat_activity WHERE state <> 'idle' AND query_start IS NOT NULL
 ORDER BY dur DESC LIMIT 10;"
```

**Қадами 4 — оё ин throttle аст, на сустӣ?**
Бисёр `429` дар лог = маҳдудияти суръат кор кардааст, на сервер суст.
Ду манбаи ҷудогона:
* **nginx** — танҳо `/api/v1/auth/` ва `/admin/`: 10r/s, burst 20.
* **DRF** — ба ҳар роҳ. Ҳадҳои муҳим: `login` 10/дақ, `otp` 5/дақ,
  `platform_login` 5/дақ, `saas_signup` **5/соат**, `platform_impersonate`
  5/дақ.

> **Доми ҷиддӣ:** агар `TRUSTED_PROXY` нодуруст бошад, DRF `NUM_PROXIES=0`
> мегирад ва калиди throttle-ро аз суроғаи **nginx** мегирад — яъне ҲАМАИ
> корбарон дар ЯК сатил меафтанд ва якдигарро ба 429 мебаранд. Дар
> production ин калид ҳатман ошкоро гузошта мешавад (банди 9).
> ✅ дар стеки санҷишӣ: `TRUSTED_PROXY = True`.

---

### 4.9 Диск пур шуд

**Тасдиқ:**
```bash
docker system df                                                        # ✅
MSYS_NO_PATHCONV=1 docker compose exec -T postgres df -h /var/lib/postgresql/data   # ✅
MSYS_NO_PATHCONV=1 docker compose exec -T minio df -h /data                         # ✅
docker compose exec -T postgres psql -U buildhub -d buildhub -c \
  "SELECT pg_size_pretty(pg_database_size('buildhub'));"                # ✅
```

**Чор манбаи ВОҚЕИИ афзоиш (ҳамааш дар код тасдиқ шуд):**

**а) Логи Docker — ротатсия НЕСТ.**
```bash
docker inspect buildhub-nginx-1 --format '{{json .HostConfig.LogConfig}}'
# {"Type":"json-file","Config":{}}      ✅  — Config ХОЛӢ аст
```
Ҳеҷ `max-size`, ҳеҷ `max-file` дар ҳеҷ як `docker-compose*.yml` нест ✅.
Яъне `*-json.log` бе ҳад меафзояд то диск пур шавад. Дар Linux:
```bash
sudo du -sh /var/lib/docker/containers/*/*-json.log | sort -h | tail   # ⚠️ санҷида нашуд (Windows)
```
Ҳалли фаврӣ — ротатсия дар `/etc/docker/daemon.json` (`log-driver`
`json-file`, `log-opts` `max-size`/`max-file`) ва рестарти демон.
⚠️ Ин тағйири host аст, дар ин repo нест ва санҷида нашудааст.

**б) `audit_event` — тозакунӣ бо пешфарз ХОМӮШ аст.**
```bash
docker compose exec -T postgres psql -U buildhub -d buildhub -c \
"SELECT relname, pg_size_pretty(pg_total_relation_size(C.oid)) FROM pg_class C
 JOIN pg_namespace N ON N.oid=C.relnamespace WHERE nspname='public' AND relkind='r'
 ORDER BY pg_total_relation_size(C.oid) DESC LIMIT 8;"
```
✅ санҷида шуд. Дар стеки санҷишӣ: `audit_event` = **61 MB аз 171 MB**-и
тамоми база (36%), **36 655 сатр**.
`AUDIT_RETENTION_ENABLED` = **`False`** ✅. Вазифаи `cleanup_audit_events`
ҳар шаб медавад ва фавран `reason="disabled"` бармегардонад.
Барои фаъол кардан: `AUDIT_RETENTION_ENABLED=true`,
`AUDIT_RETENTION_DAYS` (пешфарз 365).
`AUDIT_RETENTION_DRY_RUN=true`-ро аввал санҷед.
Ҳодисаҳои `auth.*`, `role.*`, `membership.*` ва ҷиддияти `critical`
**ҳеҷ гоҳ** нест намешаванд (дар код маҳкам, на аз муҳит).

**в) Файлҳои нармнестшуда дар MinIO.**
`FILE_RETENTION_ENABLED` = **`False`** ✅ → `purge_deleted_files` ҳеҷ байтро
нест намекунад. Сатрҳои `deleted_at` ва объектҳои онҳо ҷамъ мешаванд.

**г) `token_blacklist_outstandingtoken` — ҳеҷ тозакунӣ нест.**
✅ санҷида шуд: **10 050 сатр**, 5.8 MB. Дар `CELERY_BEAT_SCHEDULE` вазифаи
тозакунӣ **НЕСТ**. Фармони simplejwt мавҷуд аст ✅:
```bash
docker compose exec -T backend python manage.py flushexpiredtokens   # ⚠️ иҷро нашуд (менависад)
```

**Дигар чизҳое, ки бе ҳад меафзоянд:** огоҳиномаҳои НАХОНДА (қасдан аз
`purge_notifications` истисноанд), сатрҳои `WebhookDelivery`-и ғайриниҳоӣ
(`pending`/`delivering` — purge танҳо ниҳоиҳоро мебарад), snapshot-ҳои
`subscriptions`/`executive` (ҳеҷ вазифаи тозакунӣ надоранд).

**Тозакунии бехатари Docker:**
```bash
docker image prune -f            # тасвирҳои овезон
docker builder prune -f          # кэши build ✅ (дар санҷиш 21 GB қобили барқарорсозӣ буд)
```
> `docker system prune -a --volumes` **МАНЪ** — он volume-ҳоро мекушад.

---

## 5. Таҳқиқи ҳодиса

### Идентификатори корреляция — акнун занҷир пурра аст

`X-Request-ID` аз nginx то Django мегузарад ва дар ҲАРДУ журнал **ҳамон
қимат** сабт мешавад.

Санҷиши воқеӣ ✅ (16.08.2026):
```bash
curl -s -D - -o /dev/null \
  -H "X-Request-ID: 11111111-2222-3333-4444-555555555555" \
  http://127.0.0.1:8081/api/v1/health/live/ | grep -i x-request-id
# X-Request-Id: 11111111-2222-3333-4444-555555555555
```
Ҳамон қимат дар ҳарду ҷараён:
```
nginx  {"ts":"...","src":"nginx","request_id":"11111111-...","path":"/api/v1/health/live/","status":200,"request_time":0.003,"upstream_time":"0.004"}
django {"ts":"...","level":"INFO","logger":"buildhub.access","message":"http_request","request_id":"11111111-...","duration_ms":1,"route":"api/v1/health/live/","status_code":200}
```

**Аз куҷо идентификаторро гирем — аз худи корбар.** Ҳар ҷавоби хатои API
онро дар бадан дорад ✅:
```json
{"error":{"code":"authentication_required","message":"...","details":null,
          "request_id":"aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"}}
```
Ва ҳамеша дар сарлавҳаи `X-Request-ID`-и ҷавоб.

### Пайгирии як дархост

```bash
RID=<идентификатор аз корбар>
docker compose logs --since 2h nginx          | grep "$RID"     # ✅
docker compose logs --since 2h backend        | grep "$RID"     # ✅
docker compose logs --since 2h celery-worker  | grep "$RID"
```

**Маҳдудияти воқеӣ:** идентификатор ба task-и Celery **автоматӣ намегузарад**
— он ба контексти дархост баста аст. Дар логи worker ҷустуҷӯ метавонад
натиҷа надиҳад. Барои занҷири «дархост → task» аз рӯи вақт ва
`notification_id`/`delivery_id` кор кунед.

### Қоидаҳои филтри nginx

nginx қимати мизоҷро **танҳо** ҳангоми мутобиқати UUID-и тиредор ё 32
рақами hex қабул мекунад; вагарна худаш месозад. Пас идентификатори
«сохта»-и ҳамлагар журналро вайрон карда наметавонад.

**Query дар логи nginx НЕСТ** (`$bh_path` онро мебурад) — ин қасдан аст,
зеро query имзои presigned-и MinIO ва токенҳои тасдиқи почтаро мебарад.
Яъне барои ёфтани параметрҳо логи дастрасӣ **кӯмак намекунад**.

### Формати логи Django

Калидҳои ҳамеша ҳозир: `ts`, `level`, `logger`, `message`, `request_id`,
`company_id`, `user_id`. Иловагӣ (танҳо аз рӯйхати сафед): `event`,
`task_id`, `retries`, `duration_ms`, `method`, `route`, `status_code`,
`exc`. **Ҳар чизи дигар ба лог намеафтад** — `apps/common/logging.py`.

> **Қарзи маълум:** дар сатри `buildhub.access` майдонҳои `company_id` ва
> `user_id` ҲАМЕША `null` мебошанд (`TenantMiddleware` контекстро пеш аз
> навишта шудани сатр пок мекунад). Дар мисоли болои ин ҳуҷҷат инро дидан
> мумкин аст. Барои пайдо кардани корбар аз `request_id` ба сатрҳои дигари
> ҳамон дархост гузаред.

Логгерҳо: `root` = `LOG_LEVEL` (пешфарз `INFO`), `django.request` =
**`ERROR`**, `buildhub` = `LOG_LEVEL`. Формат аз `LOG_FORMATTER`
(пешфарз `json`, алтернатива `plain`).

### Sentry

`backend/apps/common/observability.py`. **Бе `SENTRY_DSN` комилан хомӯш
аст** — `init_sentry()` хомӯшона `False` бармегардонад, ҳеҷ огоҳӣ, ҳеҷ хато.

* `SENTRY_TRACES_SAMPLE_RATE` пешфарз **`0`** → tracing хомӯш.
* `send_default_pii=False`, `include_local_variables=False`,
  `max_request_body_size="never"`.
* Ҳодиса танҳо аз сатҳи `ERROR`; `INFO` танҳо ҳамчун breadcrumb.
* Сарлавҳаҳо аз рӯйхати сафед; query, cookie ва бадан **тамоман** партофта
  мешаванд; `user` то `{"id": ...}` кӯтоҳ мешавад.
* Ҳангоми хатои тозакунӣ ҳодиса **партофта мешавад** (fail-closed).

```bash
docker compose exec -T backend python -c \
  "from django.conf import settings; print(repr(settings.SENTRY_DSN))"   # ✅
```

---

## 6. Нусхабардорӣ ва барқарорсозӣ

**Ҳуҷҷати пурра: [`docs/PHASE_18_BACKUP_RESTORE_TJ.md`](PHASE_18_BACKUP_RESTORE_TJ.md).**
Онро такрор намекунем. Панҷ банде, ки соати 3-и шаб муҳиманд:

1. **Скриптҳо:** `infrastructure/backup/` — `backup.sh` (давраи пурра),
   `backup-postgres.sh`, `backup-minio.sh`, `restore-*.sh`,
   `verify-restore.sh`. Ҳама `bash`, `set -euo pipefail`, коди хуруҷи
   ғайрисифр ҳангоми нокомӣ.
2. **Нусха гирифта мешавад:** тамоми Postgres (`pg_dump -Fc`) + ролҳо +
   файлҳои MinIO (`mc mirror`, байт ба байт).
   **Гирифта НАМЕШАВАД:** Redis (кэш/навбат — қасдан), `.env` ва сиррҳо,
   тасвирҳои Docker.
3. **Пеш аз ҳар деплой:** `infrastructure/backup/backup-postgres.sh
   --label pre-deploy` (банди 2 ва 4.7).
4. **Барқарорсозӣ се қулфи ҳимоя дорад** (`--target-db` ҳатмӣ,
   `--drop-existing` ошкоро). Онҳоро давр назанед — онҳо маҳз барои
   пешгирии бознавиштани базаи КОРӢ гузошта шудаанд.
5. **Нусхаи санҷиданашуда нусха нест.** `verify-restore.sh` ҳафтае як бор.

**Он чи дар он ҷо ҳам НЕСТ:** анбори дурдаст (нусхаҳо дар ҳамон мошин
мемонанд), рамзгузории нусха (dump PII дорад, `age`/`gpg` нест), PITR/WAL
(ҳадди аққали талафот = фосилаи байни нусхаҳо, бо cron-и пешниҳодшуда
24 соат), огоҳӣ ҳангоми нокомии нусха, cron-и воқеан насбшуда.
Санҷиш дар Linux-и production ҳанӯз нашудааст.

---

## 7. Ҳисоб ва дастрасӣ

### Панели платформа

`http://<host>/platform/login` (nginx → `frontend-platform`).
`/platform` бе слэш → **308** ба `/platform/` ✅.
API зери `/api/v1/platform/`.

### Занҷири иҷозат (`HasPlatformPermission`)

Тартиб муҳим аст — ҳар қадам коди дигар медиҳад:

1. аутентификатсияшуда? → вагарна **401**
2. `PlatformMembership`-и зинда дорад? → вагарна **404** (на 403 — қасдан,
   то мавҷудияти консол ошкор нашавад)
3. TOTP тасдиқшуда? → вагарна **403 `platform_mfa_required`**
4. `platform.access` ВА иҷозати мушаххас → вагарна **403**

### Нақшҳо ва иҷозатҳо (`apps/platform_admin/constants.py`)

12 иҷозат: `platform.access`, `company_view`, `company_manage`,
`company_suspend`, `impersonate`, `impersonate_write`, `billing_manage`,
`plan_manage`, `audit_view`, `usage_view`, `operations_view`,
`operations_manage`.

| Нақш | Дорад | **НАДОРАД** |
|---|---|---|
| `super_admin` | ҳамаи 12 | — |
| `support` | access, company_view, impersonate, audit_view, usage_view, operations_view, operations_manage | `company_suspend`, `impersonate_write`, billing, plan |
| `billing` | access, company_view, billing_manage, plan_manage, usage_view, operations_view | **`impersonate`**, **`operations_manage`** |

Барои ХОНИШи роҳҳои `operations/*` иҷозати лозим —
**`platform.operations_view`** (ҳар се нақш онро доранд). Ягона НАВИШТи он
сарҳад — `POST …/operations/task-failures/{id}/resolve/` — иҷозати ҶУДОи
**`platform.operations_manage`** талаб мекунад: қайди «ҳал шуд» сатрро аз
рӯйхати пешфарз мебарорад ва рақами `task_failures_open`-ро паст мекунад,
яъне як click метавонад мушкили ҲАНӮЗ зиндаро пинҳон кунад. `billing` онро
надорад.

### Сессияи дастгирӣ (impersonation)

**Модел:** `SupportSession`, ҷадвали `platform_support_session`.

**Оғоз:** `POST /api/v1/platform/support-sessions/` (иҷозати
`platform.impersonate`, throttle `platform_impersonate` = **5/дақ**).
Ҷавоб: `{session, access, refresh, expires_at, max_ttl_minutes}` +
cookie `bh_support_refresh` (роҳ `/api/v1/platform/`, `httponly`).

**Анҷом:** `POST /api/v1/platform/support-sessions/<uuid>/end/` (idempotent).

Ҳақи бастан: **СОҲИБИ сессия** (`session.actor`) ё **`super_admin`**. Танҳо
`platform.impersonate` доштан кофӣ НЕСТ — вагарна ҳар оператор метавонист
сессияи зиндаи ҳамкори худро дар мобайни кор бибуррад; ҳолати бегона →
**403 `permission_denied`** бо `details.reason = "not_session_owner"`.
Клапани бехатарӣ нигоҳ дошта шудааст: `super_admin` ҳар сессияи саркашро
мебурад.

Бастан **ТАНҲО** токени ҳамон сессияро мекушад: `session.user_session` сатри
`UserSession`-и корбари ҲАДАФ аст, ки `issue_tokens` махсус барои токени
impersonation сохта буд. Сессияи худи оператор дар `/platform/**` ва
сессияҳои дигари корбари ҳадаф даст НАМЕХӮРАНД.

**Мӯҳлат:** пешфарз **30 дақиқа**, ҳадди ниҳоӣ **60 дақиқа**. Қимати
берун аз ҳад → **422**.

**Сабаб ҲАТМӢ аст** — ҳам дар сатҳи сервис (422), ҳам дар сатҳи DB
(`CheckConstraint ck_support_session_reason_required`).

**Модели токен:** JWT `user_id`-и **ҳадаф**-ро дорад; ҷавобгарӣ дар
claim-ҳои `impersonated`, `act_sub` (оператори воқеӣ), `support_session_id`
мемонад. Ин claim-ҳо ҳангоми rotation-и refresh нигоҳ дошта мешаванд.

**Аудит:** `platform.impersonation_started` ва
`platform.impersonation_ended`, ҳарду бо ҷиддияти **`critical`** ва
`source="impersonation"`.

**Чӣ кор карда НАМЕТАВОНАД:**

| Маҳдудият | Натиҷа |
|---|---|
| ҳар роҳе, ки `/platform/` дорад | **403** `forbidden_area` |
| `read_only=True` (**пешфарз**) + ҳар методи ғайри SAFE | **403** |
| методи ғайри SAFE ба `/auth/password`, `/auth/2fa`, `/auth/totp`, `/auth/sessions`, `/auth/logout-all`, `/memberships/transfer-owner`, `/transfer-ownership`, `/subscriptions/`, `/billing/`, `/payments/`, `/security/` | **403** `restricted_action` — **ҳатто дар сессияи иҷозати навишт дошта** |
| сессия тамом шуд/бекор шуд | **401** |
| импersonation-и худ, ё корманди дигари платформа | 403 |
| ҳадаф узви ФАЪОЛи ширкат нест, ё ширкат ғайрифаъол аст | 403 |
| сессияи навишт (`read_only=False`) | иҷозати `platform.impersonate_write` лозим — **танҳо `super_admin`** |

**Санҷиши сессияҳои зинда:**
```
GET /api/v1/platform/support-sessions/?live=true
```

---

## 8. Он чи ВУҶУД НАДОРАД

> Ин бахши муҳимтарини ҳуҷҷат аст. Ҳар банд аз хондани код тасдиқ шудааст.
> Агар шумо интизори яке аз инҳо бошед — он НЕСТ.

### Мушоҳида ва огоҳӣ

* **Ҳеҷ alerting, ҳеҷ навбатдорӣ (on-call).** Sentry (агар `SENTRY_DSN`
  гузошта шавад) ҳодисаро мегирад, вале **ба кӣ ва чӣ хел хабар меравад,
  дар ин repo муайян нашудааст**. Ҳеҷ PagerDuty, ҳеҷ Opsgenie, ҳеҷ вебҳуки
  Slack/Telegram.
* **Ҳеҷ метрика, ҳеҷ Prometheus, ҳеҷ `/metrics`.** Ин ҚАСДАН аст: сохтани
  endpoint-и scrape-нашуда мушоҳидаи ДУРӮҒ мебуд.
  `archi/10-infrastructure/monitoring.md` 19 бахши метрика дорад —
  **ҳеҷ кадомаш иҷро нашудааст.**
* **Ҳеҷ агрегатори лог.** Логи nginx ва Django танҳо дар `docker logs`
  ҳастанд. Ҳеҷ Loki, ҳеҷ ELK, ҳеҷ CloudWatch. Контейнер рестарт шавад,
  таърих то ҳудуди файли json мемонад — ва он **ротатсия намешавад**
  (банди 4.9.а).
* **Ҳеҷ dashboard-и uptime.** `/health/ready/` вуҷуд дорад, вале **ҳеҷ кас
  онро намепурсад** ба ҷуз healthcheck-и худи Docker.
* **`ready` афтидани MinIO-ро НАМЕБИНАД** (banди 3) — мониторинги сохташуда
  дар оянда бояд ба `/api/v1/platform/operations/health/` муроҷиат кунад.

### CI/CD

* **Ҳеҷ CI. `.github/` вуҷуд надорад ва ҚАСДАН сохта намешавад** (талаби
  ошкори корфармо). `archi/10-infrastructure/ci-cd.md` 289 сатр дорад ва
  комилан назариявист.
* Ҳеҷ деплойи худкор, ҳеҷ бозгашти худкор, ҳеҷ blue-green, ҳеҷ канарӣ.
  Деплой = `git pull` + `docker compose up -d` дастӣ.
* Ҳеҷ реестри тасвир — тасвирҳо дар ҷои насб сохта мешаванд
  (`image: buildhub-backend:local`).

### Нусхабардорӣ

* Ҳеҷ анбори дурдаст, ҳеҷ рамзгузории нусха, ҳеҷ PITR/WAL, ҳеҷ огоҳӣ
  ҳангоми нокомии нусха, ҳеҷ cron-и воқеан насбшуда. Тафсилот дар банди 6.
* **Ҳеҷ скрипт `rebuild_document_index`-ро иҷро намекунад.** На
  `docker-entrypoint.sh`, на `restore-postgres.sh`, на `verify-restore.sh`
  (`grep` дар `docs/ scripts/ infrastructure/ Makefile` → 0 натиҷа,
  19 августи 2026). Пас аз restore индекси маркази ҳуҷҷат то соати 04:15
  нопурра мемонад — қадами ДАСТӢ, ниг. банди 2.

### Шабака ва амният

* **Ҳеҷ TLS дар ин repo.** nginx танҳо `listen 80` дорад. HSTS шартан аз
  `X-Forwarded-Proto` меояд — яъне қатъи TLS **кори канор (edge)** аст ва
  дар ин ҷо ҳеҷ конфигуратсия надорад.
* **Ҳеҷ рӯйхати сафеди IP барои `/admin/`** — дар `nginx.conf` ҳамчун қарзи
  ошкор сабт шудааст (шабакаи операторӣ ҳеҷ ҷо ҳуҷҷатгузорӣ нашудааст).
  Ҳоло танҳо `limit_req` ҳимоя мекунад.
* **Ҳеҷ WAF, ҳеҷ ҳимояи DDoS.**
* **`set_real_ip_from` / `real_ip_header` НАСБ НАШУДААСТ.** Вақте edge/CDN
  пайдо шавад, `$binary_remote_addr` ба ЯК суроға табдил меёбад ва ҳамаи
  мизоҷон дар як сатили `limit_req` меафтанд. Пеш аз паст кардани 10r/s
  инро ҳатман насб кунед.

### Каналҳои таҳвил

* **Ҳеҷ адаптери ВОҚЕИИ SMS.** `apps/notifications/sms.py` танҳо
  `ConsoleSmsAdapter` дорад ✅. `production.py` онро бо
  `ALLOW_CONSOLE_SMS=true` иҷозат медиҳад, вале натиҷа ҳақиқист:
  **вуруд бо OTP-и SMS КОР НАМЕКУНАД** — корбар «код фиристода шуд»
  мебинад ва ҳеҷ гоҳ кодро намегирад (`_deliver_otp` истиснои адаптерро
  фурӯ мебарад). Огоҳиномаҳои SMS бехатаранд — онҳо `skipped_demo`
  мегиранд, на `sent`.
* `send_invitation_email` сатри `DeliveryAttempt` намесозад — нокомии он
  дар ҳеҷ панел намоён нест (банди 4.5).

### Захира ва устуворӣ

* **Ҳеҷ маҳдудияти захира дар ҳеҷ як контейнер** ✅ — ҳеҷ `mem_limit`,
  ҳеҷ `cpus`, ҳеҷ `deploy.resources` дар ҳеҷ `docker-compose*.yml`
  (санҷида шуд: `grep -nE "mem_limit|cpus|deploy:|resources"` → холӣ).
  Як просесси бадрафтор метавонад тамоми RAM-и host-ро бихӯрад.
  Дар як ченкунии воқеӣ `celery-worker` дар ҳолати БЕКОР **2.0 GiB**
  мехӯрд ✅.
  > **Эзоҳ:** ин ягона ҳимоя нест. Фармони `celery-worker` акнун
  > `--max-tasks-per-child` (пешфарз **200**, аз `CELERY_MAX_TASKS_PER_CHILD`)
  > дорад, яъне process пас аз 200 вазифа аз нав таваллуд мешавад ва
  > афзоиши тадриҷии хотира буриида мешавад. Ҳамчунин
  > `--concurrency` (пешфарз 4, аз `CELERY_CONCURRENCY`) ва
  > `--prefetch-multiplier=1`. Маҳдудияти САТҲИ КОНТЕЙНЕР ба ҳар ҳол нест.
* **Redis: `maxmemory=0`, `maxmemory-policy=noeviction`** ✅ — ниг. 4.1.
* **Ҳеҷ ротатсияи логи Docker** ✅ — ниг. 4.9.а.
* **Тозакунии аудит ва файл бо пешфарз ХОМӮШ** ✅ — ниг. 4.9.б/в.
* **Ҳеҷ тозакунии `token_blacklist_outstandingtoken`** ✅ — ниг. 4.9.г.
* Ҳар сервис як нусха дорад — ҳеҷ HA, ҳеҷ replica, ҳеҷ failover.
  `postgres` як контейнер аст, бе standby.

### ⚠️ Хотимаи сатр (CRLF) дар скриптҳои shell — доми ВОҚЕАН расида

Ин дар ҷараёни омодасозии ҳамин ҳуҷҷат **як бор воқеан рух дод**
(16.08.2026), пас он назариявӣ нест.

`backend/docker-entrypoint.sh` бо `#!/usr/bin/env bash` ва
`set -euo pipefail` кор мекунад. Агар файл бо хотимаи сатри **Windows
(CRLF)** нигоҳ дошта шавад, bash `\r`-ро ҳиссаи калима мешуморад:

```
/app/docker-entrypoint.sh: line 12: set: pipefail: invalid option name
```

Натиҷа: контейнери `backend` ба давраи бепоёни рестарт меафтад ва азбаски
ҳама чиз ба `backend: service_healthy` баста аст (банди 1), **тамоми стек
сар намешавад**.

**Ҳолати ҶОРӢ: тоза, ва ҳимоя ҶОЙ дорад.** Ин **масъалаи кушода НЕСТ**:

* ҳам `backend/docker-entrypoint.sh`, ҳам `backend/Dockerfile` дар папкаи
  корӣ хотимаи сатри LF доранд (`grep -c $'\r'` → `0` дар ҳарду) ✅;
* репозиторий `.gitattributes`-и **коммитшуда** дорад, ки маҳз ҳамин
  ҳолатро мебандад ✅ — `* text=auto`, `*.sh text eol=lf`,
  `docker-entrypoint.sh text eol=lf`, `Dockerfile text eol=lf`
  (ва `*.ps1 text eol=crlf` барои скриптҳои Windows).

**Чаро ба ҳар ҳол сабт мешавад:** `.gitattributes` ҳангоми **checkout**
амал мекунад. Файле, ки муҳаррир аллакай дар диск бо CRLF нигоҳ доштааст,
то навбати оянда даст нахӯрдан ҳамон тавр мемонад — ва `docker build`
маҳз аз диск мехонад, на аз git. Маҳз ҳамин дар ин ҷо рух дод. Пас
санҷиши як сатрии зерин пеш аз деплой ҳанӯз арзиш дорад.

Санҷиши тези 2 сония пеш аз ҳар деплой:
```bash
grep -c $'\r' backend/docker-entrypoint.sh backend/Dockerfile   # ҳарду бояд 0 бошанд ✅
```
Ва барои санҷиши худи ТАСВИР (агар контейнер аллакай дар давра афтода бошад):
```bash
docker run --rm --entrypoint "" buildhub-backend:local \
  sh -c 'head -1 /app/docker-entrypoint.sh | cat -A'
# интизор: `#!/usr/bin/env bash$`   —  `^M$` маънои тасвири вайрон дорад
```
✅ ҳарду фармон санҷида шуданд.

### Нуқси маълуми nginx (тасдиқшуда — ✅ **БАСТА ШУД**)

> **БАСТА ШУД (санҷиши 19 августи 2026).** `absolute_redirect off;` акнун дар
> **ҳар ду** блоки `server` ҳаст: `infrastructure/nginx/nginx.conf:254` ва
> `:657`. Матни поён ҳолати вақти аудитро тавсиф мекунад ва ҳамчун сабти
> таърихӣ мемонад; ҷумлаи «ин ислоҳ ҳанӯз ворид нашудааст» дигар ҳақиқат
> нест.

`absolute_redirect` дар nginx бо пешфарз **фаъол** аст ва дар ин файл
хомӯш карда нашудааст. Натиҷаи ЧЕНШУДА ✅:

```
GET /platform  → Location: http://localhost/platform/      (порти 8081 ГУМ шуд)
GET /portal?tab=x → Location: http://localhost/customer/?tab=x
```

* Дар dev (порти 8081) ин redirect-ҳо **кор намекунанд** — браузер ба
  порти 80 меравад.
* Дар production бо TLS дар канор `Location` **`http://`** мешавад, на
  `https://` — паст кардани схема (HSTS онро мепӯшонад, вале як гардиши
  зиёдатӣ).

Роҳҳои таъсирдида: `/platform`, `/customer`, `/portal` (ҳама бе слэши
охир). Роҳҳои бо слэш (`/platform/`, `/customer/`) солиманд.
Ҳалли эҳтимолӣ — `absolute_redirect off;` дар ҳарду `server` block.
~~**Ин ислоҳ ҳанӯз ворид нашудааст** (`infrastructure/` аз доираи ин ҳуҷҷат
берун аст).~~ → **ВОРИД ШУД:** `nginx.conf:254` ва `nginx.conf:657`.

### Дигар

* Ҳеҷ маҳдудияти андозаи худи навбат (`max_length` дар ҳеҷ навбат
  гузошта нашудааст) — навбат метавонад то тамом шудани RAM-и Redis афзояд.
* `CELERY_RESULT_EXPIRES` гузошта нашудааст ✅ — пешфарзи Celery (1 рӯз)
  амал мекунад.
* Сессияи Django дар DB аст (`SESSION_ENGINE` ҳеҷ ҷо гузошта нашудааст) ✅ —
  вале аутентификатсия JWT аст, пас ин танҳо ба `/admin/` дахл дорад.

---

## 9. Пеш аз аввалин деплой — рӯйхати санҷиш

`backend/config/settings/production.py` **25+ санҷиши fail-fast** дорад. Ҳар
яке `RuntimeError` мепартояд ва контейнер сар **намешавад**.

> ⚠️ **МУҲИМ: санҷишҳо пай дар пай иҷро мешаванд ва дар АВВАЛИН хато
> меистанд.** Шумо ҳамаи мушкилотро якбора намебинед — як хато мегиред,
> ислоҳ мекунед, аз нав медавонед. Барои 25 калид ин метавонад 25 гардиш
> шавад. **Пас рӯйхатро ПЕШ аз оғоз пур кунед.**

### Санҷиши хушк (дар оғоз ҳамин корро мекунад, вале сервисро намебардорад)

```bash
docker compose exec -T -e DJANGO_SETTINGS_MODULE=config.settings.production \
  backend python manage.py check --deploy
```
✅ санҷида шуд — механизм кор мекунад. Дар стеки dev натиҷа:
```
RuntimeError: Production startup blocked: DJANGO_SECRET_KEY still holds a dev placeholder.
```
(маҳз як хато, тавре дар боло гуфта шуд).

> ### ⛔ `docker compose run` -ро барои ин кор ИСТИФОДА НАБАРЕД
>
> Варианти зоҳиран тозаи `docker compose run --rm --entrypoint "" backend ...`
> дар ин ҷо **хатарнок** аст ва ин дар амал санҷида шуд (16.08.2026):
>
> * сервиси `backend` бахши `build:` дорад, пас `run` тасвири
>   `buildhub-backend:local`-ро **АЗ НАВ МЕСОЗАД** — аз коди ҲОЗИРАИ
>   папкаи корӣ, аз ҷумла тағйироти нотамом;
> * пас аз он он **контейнери КОРИИ `buildhub-backend-1`-ро аз нав
>   месозад** — яъне фармони «танҳо санҷиш» стеки зиндаро иваз мекунад;
> * тасвири кӯҳна бетаг мемонад ва метавонад нест шавад — яъне бозгашти
>   осон вуҷуд НАДОРАД;
> * ва азбаски `RUN_MIGRATIONS=1` аст, контейнери нав фавран **миграцияҳоро
>   иҷро мекунад**.
>
> Дар санҷиши воқеӣ маҳз ҳамин рӯй дод: тасвир аз нав сохта шуд, контейнер
> иваз гардид, ва 7 миграцияи интизор худкор татбиқ шуданд.
>
> `docker compose exec` ба контейнери АЛЛАКАЙ кории мавҷуд медарояд, ҳеҷ
> чизро аз нав намесозад ва ҳеҷ чизро иваз намекунад.

### 9.1 Сиррҳо

`DJANGO_SECRET_KEY`, `DATABASE_URL`, `REDIS_URL`, `DJANGO_ALLOWED_HOSTS` —
**ҳатман набояд холӣ бошанд**.
→ *Агар набошад:* `missing required env vars: ...`, контейнер намедавад.

Чор сирр — `DJANGO_SECRET_KEY`, `JWT_SIGNING_KEY`, `TOTP_ENCRYPTION_KEY`,
`WEBHOOK_ENCRYPTION_KEY` — ҳар яке **се** санҷиш мегузарад:
холӣ набошад, **ҳадди ақал 32 аломат**, ва **ҳеҷ яке аз нишонаҳои**
`dev-`, `change-me`, `insecure`, `not-secret`, `example` **-ро надошта бошад**.

→ *Агар нобошад:* «is empty» / «is shorter than 32 characters» / «still
holds a dev placeholder».
→ *Агар санҷиш намебуд:* токенҳои JWT ҷаълшаванда, тухмиҳои TOTP
кушодашаванда, сирри имзои webhook-и ҳамаи мизоҷон фошшаванда.

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"   # барои ҳар як, ҶУДОГОНА
```
**Ҳеҷ сирр дар ин ҳуҷҷат ё дар git нест ва набояд бошад.**

### 9.2 Реҷаи хатарнок

`OTP_EXPOSE_CODE` бояд `False` бошад.
→ *Агар `true`:* насб баста мешавад. Вагарна коди OTP дар ҷавоби API
бармегашт — яъне 2FA умуман маъно надошт.

### 9.3 Линкҳои мактуб

`PORTAL_ACTIVATION_URL_BASE` — ҳатмӣ, **набояд `localhost`/`127.0.0.1`
дошта бошад**.
→ *Агар набошад:* даъвати муштарӣ мурда мешавад — токен аз ҷавоби API
бароварда шудааст, пас мактуб ягона роҳ аст.

`PASSWORD_RESET_URL_BASE` — ҳамон қоида, вале хатари **баландтар**.
→ *Агар набошад:* линки барқарорсозӣ аз сарлавҳаи `Host`-и дархост сохта
мешуд — яъне ҳамлагар метавонист токени ҲАҚИҚИИ қурбониро ба соҳаи ХУД
барад.

### 9.4 Почта

`EMAIL_BACKEND` набояд `console`/`locmem`/`dummy`/`filebased` бошад.
→ *Агар бошад:* насб баста мешавад. Вагарна ҳамаи мактубҳо ба `stdout`
мерафтанд — барқарорсозии парол, даъват, тасдиқи почта — бе ҳеҷ хато.

Агар `EMAIL_BACKEND` SMTP бошад, `EMAIL_HOST_USER` **набояд холӣ бошад**.
→ *Агар холӣ:* relay ҳар паёмро рад мекард ва OTP **бесадо** гум мешуд
(`_deliver_otp` бо `fail_silently=True`).

### 9.5 SMS

`SMS_ADAPTER` набояд `ConsoleSmsAdapter` ё холӣ бошад — **магар** ки
`ALLOW_CONSOLE_SMS=true` ошкоро гузошта шавад.
→ *Агар эътироф гузошта шавад:* насб медавад, вале **вуруд бо OTP-и SMS
кор намекунад** (банди 8). Танҳо OTP-и почта корӣ мемонад. Ин интихоби
ошкор аст, на ҳолати пешфарз.

### 9.6 Анбор

`FILE_STORAGE_BACKEND` бояд **`s3`** бошад.
→ *Агар `local`:* насб баста мешавад. Вагарна `LocalFileStorage` URL-и
қалбакӣ медод, ҳар боркунӣ хомӯшона гум мешуд ва пас аз 24 соат ҳамчун
ятим нест мегардид.

`S3_ACCESS_KEY` ва `S3_SECRET_KEY` — ҳатмӣ.

`S3_ENDPOINT_URL` **ва** `S3_PUBLIC_ENDPOINT_URL` — ҳарду бояд бо
**`https://`** сар шаванд.
→ *Агар `http`:* насб баста мешавад. Диққат: `S3_USE_SSL=true` ин ҷо
**кӯмак намекунад** — вақте endpoint схема дорад, boto3 `use_ssl`-ро
чашмпӯшӣ мекунад. Бо `http` калиди S3 ва имзои SigV4 дар матни кушод
мераванд, ва бо endpoint-и оммавии `http` худи браузери муштарӣ файлро бе
рамз мебардорад.

### 9.7 Марзи браузер

`CORS_ALLOWED_ORIGINS` — набояд холӣ бошад ва набояд `localhost`/`127.0.0.1`
дошта бошад.
→ *Агар нодуруст:* ҳар `fetch`-и мизи корӣ дар preflight мемонад.

`CSRF_TRUSTED_ORIGINS` — ҳамон қоида.
→ *Агар нодуруст:* ҳар `POST`-и сессионӣ 403 мегирад, аз ҷумла вуруд ба
`/admin/`.

`TRUSTED_PROXY` — бояд **ошкоро** гузошта шавад (`true` бо nginx дар пеш,
`false` бе он). Қимати «дуруст» вуҷуд надорад — ба топология вобаста аст.
→ *Агар нобошад:* насб баста мешавад. Вагарна DRF `NUM_PROXIES=0`
мегирифт ва ҳамаи корбарон ба ЯК сатили throttle меафтоданд — ниг. 4.8.

### 9.8 Ҷудоии Redis

`CACHE_URL` ва `CELERY_BROKER_URL` бояд **базаҳои ГУНОГУНи Redis** бошанд.
→ *Агар як бошанд:* насб баста мешавад. Вагарна як `cache.clear()`-и оддӣ
`FLUSHDB` иҷро мекард ва **тамоми навбати Celery**-ро нест мекард — ҳар
task-и интизор, ҳар таҳвили webhook, ҳар мактуби навбатбаста. Бебозгашт ва
бе ҳеҷ хато.

Тақсимоти корӣ ✅ (санҷида шуд):
```
redis://redis:6379/0   → кэш
redis://redis:6379/1   → broker-и Celery
redis://redis:6379/2   → result backend
```

### 9.9 Пардохт (танҳо агар `STRIPE_SECRET_KEY` гузошта шавад)

Ҳамаи чор санҷиш **шартӣ**анд — бе `STRIPE_SECRET_KEY` provider умуман дар
реестр нест ва насб озодона медавад.

| Санҷиш | Агар вайрон шавад |
|---|---|
| калид набояд бо `sk_test_` сар шавад | ҳар «пардохт» муваффақ менамуд ва ҳеҷ пул намеомад |
| `STRIPE_WEBHOOK_SECRET` ҳатмӣ | ҳеҷ тасдиқи пардохт қабул намешуд — ҳисобномаҳо абадӣ кушода, муштарии пардохткарда хомӯш карда мешуд |
| `STRIPE_API_BASE` бояд `https` бошад | калиди зинда ва тамоми муомилот дар матни кушод |
| `BILLING_CHECKOUT_RETURN_URL_BASE` бе `localhost` | муштарӣ пас аз пардохт ба саҳифаи кушоданашаванда мерафт |

### 9.10 Маълумоти маълумотӣ — худкор, вале донистанаш лозим

> ✅ **Аз 20.08.2026 ин ХУДКОР аст.** Entrypoint фармони каноникии
> `bootstrap_buildhub`-ро медавонад (`BOOTSTRAP_ON_START`, пешфарз `1`).
> Ин банд барои он мемонад, ки шумо бидонед ЧӢ рӯй медиҳад ва чӣ тавр онро
> дастӣ иҷро ё тафтиш кунед.

**Фармони каноникӣ:**

```bash
docker compose exec -T backend python manage.py bootstrap_buildhub
#   Иҷозатҳо: 285  ·  нақшҳои системавӣ: 19
#   Каталоги план навсозӣ мешавад (каталог холӣ буд)…
#   BuildHub барои аввалин сабти ном омода аст.

docker compose exec -T backend python manage.py bootstrap_buildhub --check
#   танҳо гузориш, ҳеҷ навишт
```

Он идемпотентӣ аст, маълумоти НАМОИШӢ намесозад, ва каталоги планро **танҳо
ҳангоми холӣ будан** пур мекунад — нархи дастии истеҳсол ҳеҷ гоҳ бознависӣ
намешавад (`--force-plans` барои қарори ошкори баръакс).

---

#### Пасманзар: чаро ин лозим шуд

Ин дар 20.08.2026 дар стеки production-монанди воқеӣ чен карда шуд.

`migrate` танҳо СХЕМАро месозад. Пас аз он пойгоҳ комилан холӣ аст:

```
permissions: 0     roles: 0     plans: 0     companies: 0
```

Ва дар истеҳсол `SEED_ON_START` = **`0`** (ниг. ҷадвали банди 2), яъне
entrypoint ҳеҷ чизро худаш намесозад. Натиҷаи ченшуда:

```
POST /api/v1/signup/  →  422 signup_plan_invalid {"plan_code": "starter", "reason": "not_available"}
```

Яъне **ҳеҷ ширкат сабти ном шуда наметавонад**, ва ҳатто агар мешуд, ҳеҷ
корбар ҳеҷ иҷозат надошт.

Ду фармони заминавӣ ҳанӯз мустақиланд ва барои ҳолати махсус кор мекунанд:

```bash
docker compose exec -T backend python manage.py seed_foundation   # иҷозат + нақш
docker compose exec -T backend python manage.py seed_plans        # каталоги план
```

`bootstrap_buildhub` зермаҷмӯаи ҳарду аст ва барои насби муқаррарӣ **ягона
чизест, ки лозим аст**.

Санҷиш:

```bash
docker compose exec -T postgres psql -U buildhub -d buildhub -c \
  "select (select count(*) from permissions_permission) perms,
          (select count(*) from permissions_role) roles,
          (select count(*) from subscriptions_plan) plans;"
# perms 285 · roles 19 · plans 5
```

Пас аз ин `POST /api/v1/signup/` → **201**, ва соҳиби нав 285 иҷозат мегирад.

#### ⚠️ Чаро `seed_plans` ҶУДОСТ ва ба entrypoint дохил НАМЕШАВАД

Ин бехабарӣ нест, балки қарори ошкор аст (ниг. docstring-и худи фармон).
Каталоги план маълумоти **тиҷоратӣ** аст — нарх, тахфифи солона, кадом модул
ба кадом план. Он бо ритми маркетинг тағйир меёбад ва дар истеҳсол метавонад
аз репозиторий фарқ кунад.

Агар он ба `seed_foundation` дохил мешуд, ҳар иҷрои муқаррарии
`seed_foundation` нархномаро ба қимати репозиторий **бармегардонд** — яъне
тағйири дастии нарх дар prod бе ҳеҷ огоҳӣ гум мешуд.

Бинобар ин фармон дастӣ аст ва маҳз ин ҷо ҳуҷҷат мешавад.

#### `seed_foundation` дар истеҳсол — бехатар аст

Он ҳеҷ гоҳ `--demo`-ро худаш намедавонад; танҳо реестри иҷозат ва нақшҳои
системавиро месозад. Аз 20.08.2026 он МУТОБИҚСОЗ аст: иҷозати аз шаблон
хориҷшударо низ мебарорад, на танҳо илова мекунад. Такрори он бехатар аст ва
пас аз ҳар навсозии матритсаи иҷозат ТАВСИЯ мешавад.

---

### 9.11 Санҷиши охирин пас аз оғоз

```bash
curl -fsS http://127.0.0.1:8081/api/v1/health/live/                 # {"status":"alive"}
curl -s   http://127.0.0.1:8081/api/v1/health/ready/                # "status":"ready"
curl -fsS http://127.0.0.1:8081/healthz                             # ok
docker compose ps                                                    # ҳама healthy
docker compose exec -T celery-worker celery -A config inspect ping   # 1+ node online
docker compose exec -T backend python manage.py showmigrations --plan | grep '^\[ \]'   # холӣ
```
Ҳамаи шаш ✅ дар стеки dev санҷида шуданд.

Баъд — бо токени платформа:
```
GET /api/v1/platform/operations/health/     → "status":"healthy", degraded: []
GET /api/v1/platform/operations/attention/  → total: 0
```

Ва пас аз он **дарҳол**: аввалин нусхаи баъдидеплой ва як
`verify-restore.sh` (банди 6).

---

## Замима: фармонҳое, ки дар ин ҳуҷҷат САНҶИДА НАШУДАНД

Ростқавлона, то касе ба онҳо мисли санҷидашуда бовар накунад:

* ҳамаи `docker compose restart ...` ва `up -d`-и барқарорсозӣ (4.1–4.4)
* ҳамаи скриптҳои `infrastructure/backup/*` (дар ҳуҷҷати ҷудо санҷида
  шудаанд, дар ин ҷо не)
* бозгашти миграция (`migrate <app> <номи_қаблӣ>`) — 4.7
* `flushexpiredtokens` — 4.9.г
* `du` дар `/var/lib/docker/containers/` (мошини санҷишӣ Windows буд) — 4.9.а
* ротатсияи логи Docker дар `/etc/docker/daemon.json` — 4.9.а
* тамоми тартиби деплойи production (банди 2) — ҳеҷ сервери production нест
* ҳама чизи зери токени платформа (`operations/*` танҳо то **401** санҷида
  шуд — роҳ ҳаст, ҷавоби пурра дида нашуд)
