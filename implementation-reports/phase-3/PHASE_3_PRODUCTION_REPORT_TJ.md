# Phase 3 — Ҳисоботи production (Sales CRM)

Шоха: `fix/phase-3-final-acceptance` (таърихи пешина:
`feat/phase-3-sales-crm` → `feat/phase-3-frontend-integration`)
Phase 3 ба стеки production ҲЕҶ сервиси нав илова накард — ҳамон 8 сервиси
Phase 1+2 (backend, celery-worker, celery-beat, frontend-dashboard, nginx,
postgres, redis, minio). Ҳамаи тағйирот дар дохили тасвирҳои мавҷуда аст.

## Хулоса

| Соҳа | Ҳолат |
|------|-------|
| Docker / compose | **PASS** — `docker-build` config-ро валидатсия ва ҳарду тасвирро месозад |
| Migrations | **PASS** — `crm` 6 + `reservations` 2; `makemigrations --check` тоза |
| Celery beat | **PASS** — 10 сабт, ҳамааш бо тести runtime |
| Registry-и task-ҳо | **PASS** — муҳофизи `test_celery_task_registry.py` |
| Throttle-ҳо | **PASS** — 5 scope-и нави CRM, ҳама дар `DEFAULT_THROTTLE_RATES` |
| Тафовути муҳитҳо | **PASS** — буҷети CI/маҳаллӣ, pass-through-и env, дарси timezone |
| Санҷиши зинда | **PASS** — `phase3-smoke.ps1`: 68 қадам, PASS ×2 (8081) |
| Муҳити production-like | **PASS** — стеки 8091 healthy, smoke 68 қадам PASS (бахши 5а) |

## 1. Migrations

Ду app-и нав: `apps/crm` (**6** migration) ва `apps/reservations` (**2**).
`python manage.py makemigrations --check` — `No changes detected` (қадами
блоккунандаи job-и `backend`). Инварианти калидии банд дар сатҳи БАЗА
migration аст, на код:

```python
UniqueConstraint(
    fields=["unit"],
    condition=Q(status__in=ACTIVE_RESERVATION_STATUSES, deleted_at__isnull=True),
    name="uq_reservation_active_unit",
)
```

— як объект ҳеҷ гоҳ ду банди фаъол намегирад, ҳатто бо ду transaction-и
ҳамзамон. Ин дар PostgreSQL-и воқеӣ санҷида шуд (job-и
`backend-tests-postgres`, сабз дар `632efaa`).

## 2. Celery beat — 10 сабти даврӣ

`config/settings/base.py::CELERY_BEAT_SCHEDULE` (ҳисоби мустақим — 10 сабт):

| Сабт | Ҷадвал | Queue |
|------|--------|-------|
| `cleanup-expired-otp` | ҳар 15 дақ | maintenance |
| `cleanup-expired-invitations` | ҳар соат | maintenance |
| `cleanup-idempotency-records` | ҳар соат | maintenance |
| `reservations-expire-holds` | ҳар 5 дақ | maintenance |
| `crm-activity-reminders` | ҳар 5 дақ | notifications |
| `crm-showing-reminders` | ҳар 5 дақ | notifications |
| `crm-activities-overdue` | ҳар 15 дақ | maintenance |
| `crm-attachments-cleanup-orphans` | ҳар соат | maintenance |
| `crm-imports-expire-stale` | ҳар соат | maintenance |
| `crm-exports-cleanup-expired` | ҳар соат | maintenance |

Ду қоидаи тарҳ: ёддиҳониҳо ба queue-и `notifications` мераванд, то кори
вазнини хидматӣ навбати огоҳиномаро банд накунад; ҳамаи task-ҳои даврӣ
идемпотентанд (иҷрои такрорӣ ё ду worker-и ҳамзамон як сатрро ду бор коркард
намекунад).

### Камбудии воқеие, ки танҳо runtime мегирифт

Task-ҳои `tasks_imports`/`tasks_exports` берун аз autodiscovery монда буданд:
worker ҳангоми расидани паём **KeyError** медод ва job абадан дар `processing`
мемонд. Ҳеҷ тести unit инро намедид — маҳз санҷиши runtime ошкор кард. Баъди
ислоҳ муҳофизи доимӣ илова шуд: `test_celery_task_registry.py` номи ҲАР task-и
beat-ро дар registry-и воқеии worker месанҷад — task-и гумшуда акнун дар CI
меафтад, на дар production.

## 3. Throttle-ҳо

`config/settings/base.py::DEFAULT_THROTTLE_RATES` — scope-ҳои нави Phase 3
(ҳама тавассути env танзимшаванда):

| Scope | Пешфарз | Эзоҳ |
|-------|---------|------|
| `crm_read` | 240/min | хониш |
| `crm_write` | 120/min | навиштан |
| `crm_reservation_create` | 30/min | сохтани hold |
| `crm_reservation_confirm` | 30/min | тасдиқи банд |
| `crm_matching` | 60/min | гаронтар аз хониши оддӣ — ҳадди сахттар |

Механизм ҳамон `apps/common/throttling.py`-и Phase 1+2 (per-user ва
per-company) бо `throttle_scope_map` барои ҳар action ҷудогона. Scope-и дар
танзимот набуда маҳдудият НАМЕДИҲАД ва танҳо огоҳии log мезанад
(`throttle_scope_not_configured`) — бинобар ин ҳар scope-и нав ҳатман дар
`DEFAULT_THROTTLE_RATES` илова мешавад.

## 4. Тафовути муҳитҳо — се дарси воқеӣ

| Дарс | Мушоҳида | Ислоҳ |
|------|----------|-------|
| Буҷети latency ба муҳит вобаста аст | funnel дар runner-и сербори CI то ~15s, EXPLAIN зери 1ms | `LATENCY_BUDGET_SECONDS = 30.0 if CI else 5.0` (`632efaa`) |
| Env-и runner ба контейнер худкор намегузарад | `CI` дар дохили suite-и PostgreSQL дида намешуд | `CI: ${CI:-}` дар `docker-compose.test.yml` |
| Timezone-и тест ≠ timezone-и корбар | spec-и showings соати UTC-ро маҳаллӣ мегузошт — 5 соат фарқ дар Asia/Dushanbe; тест тасодуфан сабз буд | spec ислоҳ шуд, вақт аз рӯи UTC сохта мешавад |

## 5. Санҷиши зинда: `infrastructure/scripts/phase3-smoke.ps1`

Занҷири пурраи фурӯш бар зидди stack-и БАРХОСТА:

```
login -> select-company -> изолятсияи tenant -> луғатҳо
      -> тамос -> дубликат -> lead -> таъин -> тасдиқи сифат -> табдил
      -> мутобиқати объект -> таваҷҷуҳ -> объекти асосӣ
      -> марҳилаи deal (дуруст ва нодуруст)
      -> намоиш (таъин -> тасдиқ -> анҷом)
      -> банд (hold -> ихтилофи дуюм -> тасдиқ)
      -> timeline -> analytics
      -> замима (боркунӣ/боргирӣ) -> воридот -> содирот
      -> ихтилофи версия (409) -> рӯйдоди WebSocket
      -> тозакунӣ
```

Яъне import/export/attachments на танҳо дар unit-тест, балки дар ҳаёти воқеӣ
(MinIO-и воқеӣ, worker-и воқеӣ, presigned URL-и воқеӣ) санҷида мешаванд.
Хосиятҳои махфият: скрипт ҳеҷ гоҳ токен, URL-и пурраи presigned, почта ва
телефони контактро чоп намекунад (`Hide-Query`). Порт аз `.env`
(`BUILDHUB_NGINX_PORT`, пешфарз 8081) хонда мешавад; хатоҳои интизорӣ
(409/401/403) қисми сенарияанд ва скриптро намепаронанд.

Пешниёз — се seed-и намоишӣ (айнан ҳамон тартиби CI):

```
python manage.py seed_foundation --demo
python manage.py seed_property_inventory --demo
python manage.py seed_sales_crm --demo   # 50 контакт, 60 lead, 35 deal,
                                         # 15 банд, 80 interest, 25 намоиш,
                                         # 50 фаъолият
```

**Натиҷаи иҷрои ниҳоӣ (stack-и dev, порти 8081):** smoke PASS ×2 — 68 қадам,
ду иҷрои пайдарпай; CRM-и пурра бо CPU 20× — 75/75 (48.1m, 0 flaky).
Cleanup-и кафолатнок зинда исбот шуд: `-FailAfterStep 20` → exit 1 +
cleanup-и пурра, 0 сатри боқимонда.

## 5а. Муҳити production-like (порти 8091)

Илова ба dev-stack, занҷири пурра дар стеки production-режими ҶУДОГОНА
санҷида шуд (лоиҳаи якдафъаинаи compose дар порти 8091):

| Қадам | Натиҷа |
|-------|--------|
| Бархезонии стек (тасвирҳои production, DEBUG хомӯш) | ҳамаи сервисҳо **healthy** |
| `migrate` + 3 seed (`seed_foundation` / `seed_property_inventory` / `seed_sales_crm`) | тоза |
| `phase3-smoke.ps1 -BaseUrl http://localhost:8091` | **PASS — 68 қадам** |
| MinIO same-origin | presigned PUT/GET тавассути nginx дар `/storage/` — бе cross-origin (маҳз ҳамон камбудие, ки G7 дар CI мебаст) |
| WebSocket | пайвастшавӣ бо **ws-ticket**-и якдафъаина + сарлавҳаи `Origin` (бе Origin `AllowedHostsOriginValidator` дар production рад мекунад — санҷида шуд) |
| Import / Export | дар worker-и воқеӣ то ҳолати ниҳоӣ исбот шуданд |
| Teardown | `down -v` ТАНҲО барои ҳамин лоиҳаи якдафъаинаи санҷишӣ (қоидаи «`down -v` ҳеҷ гоҳ» ба стеки корӣ дахл дорад ва бетағйир мемонад) |

Ҳамин занҷир акнун дар CI низ ҳатмист: job-и `production-smoke` migrate +
3 seed + `phase3-smoke.ps1 -BaseUrl` (8091)-ро иҷро мекунад ва
`S3_PUBLIC_ENDPOINT_URL=…/storage` дар `.env.prodtest`-и CI гузошта шудааст.

## 6. Job-ҳои амалиётии CI

`production-smoke` stack-и production-ро воқеан бархезонда healthy будан,
сарлавҳаҳои амниятӣ, хомӯшии DEBUG ва 401-ро месанҷад ва акнун илова бар ин
migrate + 3 seed + smoke-и пурраи 68-қадамаро дар порти 8091 иҷро мекунад;
`docker-build` compose-config-ро валидатсия ва ҳарду тасвирро месозад.
Ҳарду блоккунандаанд (тафсилот: `PHASE_3_CI_REPORT_TJ.md`).

## Ҳукм

Роҳандозии Phase 3 ба production ҳеҷ қадами дастии нав талаб намекунад:
`migrate` + ҳамон stack. Ду хатари асосии амалиётӣ — task-и аз registry
афтода ва scope-и throttle-и танзимнашуда — ҳарду бо муҳофизи худкор баста
шудаанд, на бо ёддошти «фаромӯш накунед».
