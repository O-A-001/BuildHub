# BuildHub

SaaS-и multi-tenant барои ширкатҳои сохтмонӣ: CRM ва фурӯш, инвентари амвол,
сайти оммавӣ, идоракунии сохтмон, таъминот, анбор ва техника — дар як система.

Рушд **local-first** аст: тамоми стек дар ҳамин компютер бо Docker кор мекунад
ва **CI-и дурдаст вуҷуд надорад** (ҳеҷ `.github/workflows`, ҳеҷ `.gitlab-ci.yml`).
Вале Git ва GitHub **истифода мешаванд**: remote-и `origin`
(`https://github.com/O-A-001/BuildHub.git`) танзим шудааст ва таърих 323 commit
дорад.

## Stack

Django 5.2.16 · DRF 3.16.1 · Channels · Celery · PostgreSQL · Redis · MinIO · nginx
Next.js 15.5.21 (App Router) · TypeScript · npm workspaces · Playwright · vitest

## Оғоз

```powershell
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/start-local.ps1
powershell -ExecutionPolicy Bypass -File infrastructure/scripts/seed-local.ps1
```

Сипас: **http://localhost:8081**

```powershell
# ҳолат ва тандурустӣ
powershell -File infrastructure/scripts/status-local.ps1
powershell -File infrastructure/scripts/health-local.ps1

# қатъ (маълумот нигоҳ дошта мешавад)
powershell -File infrastructure/scripts/stop-local.ps1
```

> `docker compose down -v` ҳеҷ гоҳ иҷро нашавад — базаи додаҳо ва файлҳоро нест мекунад.

## URL-ҳои асосӣ

| | |
|---|---|
| Dashboard | http://localhost:8081 |
| Сайти оммавӣ | http://localhost:8081/c/&lt;slug&gt; |
| API | http://localhost:8081/api/v1/ |
| Swagger | http://localhost:8081/api/docs/ |
| Admin | http://localhost:8081/admin/ |
| MinIO консол | http://localhost:9003 |
| Почтаи санҷишӣ | http://localhost:8026 |

## Барномаҳо

* `backend/` — Django (**29 app**: foundation, properties, crm, public_site,
  construction, procurement, warehouse, equipment, finance, workforce, portal,
  executive, subscriptions, platform_admin, integrations, documents,
  notifications, field, compliance ва ғ.)
* `frontend/apps/dashboard` — барномаи асосӣ (288 саҳифа)
* `frontend/apps/public-site` — сайти оммавии ҳар ширкат (23 саҳифа)
* `frontend/apps/customer-portal` — кабинети харидор (26 саҳифа)
* `frontend/apps/super-admin` — панели платформа (17 саҳифа)
* `frontend/packages/*` — types, api-client, i18n, auth, permissions, ui
* `infrastructure/` — nginx, скриптҳои маҳаллӣ
* `archi/` — ҳуҷҷатҳои муфассали тарҳ

## Ҳуҷҷатҳо

* [docs/PROJECT_OVERVIEW_TJ.md](docs/PROJECT_OVERVIEW_TJ.md) — маҳсулот, модулҳо, URL-ҳо
* [docs/LOCAL_DEVELOPMENT_TJ.md](docs/LOCAL_DEVELOPMENT_TJ.md) — фармонҳои ҳаррӯза ва тестҳо
* [docs/ARCHITECTURE_TJ.md](docs/ARCHITECTURE_TJ.md) — меъморӣ ва қоидаҳои маҳкам
* [docs/PROJECT_HISTORY_TJ.md](docs/PROJECT_HISTORY_TJ.md) — чӣ дар Phase 1–14 сохта шуд ва чӣ мондааст

### Ҳуҷҷатҳои фазаҳо

* [docs/PHASE_7_FINANCE_TJ.md](docs/PHASE_7_FINANCE_TJ.md) · [docs/PHASE_8_WORKFORCE_TJ.md](docs/PHASE_8_WORKFORCE_TJ.md) · [docs/PHASE_9_CUSTOMER_PORTAL_TJ.md](docs/PHASE_9_CUSTOMER_PORTAL_TJ.md) · [docs/PHASE_10_EXECUTIVE_TJ.md](docs/PHASE_10_EXECUTIVE_TJ.md)
* [docs/PHASE_11_SAAS_TJ.md](docs/PHASE_11_SAAS_TJ.md) · [docs/PHASE_12_INTEGRATIONS_TJ.md](docs/PHASE_12_INTEGRATIONS_TJ.md) · [docs/PHASE_13_DOCUMENT_CONTROL_TJ.md](docs/PHASE_13_DOCUMENT_CONTROL_TJ.md) · [docs/PHASE_14_COMMUNICATIONS_TJ.md](docs/PHASE_14_COMMUNICATIONS_TJ.md)
* [docs/PHASE_15_FIELD_PWA_TJ.md](docs/PHASE_15_FIELD_PWA_TJ.md) · [docs/PHASE_16_CUSTOMER_JOURNEY_TJ.md](docs/PHASE_16_CUSTOMER_JOURNEY_TJ.md) · [docs/PHASE_17_PLATFORM_OPERATIONS_TJ.md](docs/PHASE_17_PLATFORM_OPERATIONS_TJ.md)

### Амалиёт (production)

* [docs/PHASE_18_OPERATIONS_RUNBOOK_TJ.md](docs/PHASE_18_OPERATIONS_RUNBOOK_TJ.md) — **дастури амалиёт:** харитаи система, деплой, санҷиши саломатӣ, сенарияҳои «чӣ кор кунам, агар…», таҳқиқи ҳодиса, рӯйхати санҷиши пеш аз деплой ва он чи ВУҶУД НАДОРАД
* [docs/PHASE_18_BACKUP_RESTORE_TJ.md](docs/PHASE_18_BACKUP_RESTORE_TJ.md) — нусхабардорӣ ва барқарорсозӣ
