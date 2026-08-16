# BuildHub

SaaS-и multi-tenant барои ширкатҳои сохтмонӣ: CRM ва фурӯш, инвентари амвол,
сайти оммавӣ, идоракунии сохтмон, таъминот, анбор ва техника — дар як система.

Лоиҳа **local-first** аст: Git, GitHub ва CI-и дурдаст истифода намешаванд.

## Stack

Django 5 · DRF · Channels · Celery · PostgreSQL · Redis · MinIO · nginx
Next.js 15 (App Router) · TypeScript · npm workspaces · Playwright · vitest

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

* `backend/` — Django (20 app: foundation, properties, crm, public_site,
  construction, procurement, warehouse, equipment ва ғ.)
* `frontend/apps/dashboard` — барномаи асосӣ
* `frontend/apps/public-site` — сайти оммавии ҳар ширкат
* `frontend/packages/*` — types, api-client, i18n, auth, permissions, ui
* `infrastructure/` — nginx, скриптҳои маҳаллӣ
* `archi/` — ҳуҷҷатҳои муфассали тарҳ

## Ҳуҷҷатҳо

* [docs/PROJECT_OVERVIEW_TJ.md](docs/PROJECT_OVERVIEW_TJ.md) — маҳсулот, модулҳо, URL-ҳо
* [docs/LOCAL_DEVELOPMENT_TJ.md](docs/LOCAL_DEVELOPMENT_TJ.md) — фармонҳои ҳаррӯза ва тестҳо
* [docs/ARCHITECTURE_TJ.md](docs/ARCHITECTURE_TJ.md) — меъморӣ ва қоидаҳои маҳкам
* [docs/PROJECT_HISTORY_TJ.md](docs/PROJECT_HISTORY_TJ.md) — чӣ дар Phase 1–6 сохта шуд ва чӣ мондааст

### Амалиёт (production)

* [docs/PHASE_18_OPERATIONS_RUNBOOK_TJ.md](docs/PHASE_18_OPERATIONS_RUNBOOK_TJ.md) — **дастури амалиёт:** харитаи система, деплой, санҷиши саломатӣ, сенарияҳои «чӣ кор кунам, агар…», таҳқиқи ҳодиса, рӯйхати санҷиши пеш аз деплой ва он чи ВУҶУД НАДОРАД
* [docs/PHASE_18_BACKUP_RESTORE_TJ.md](docs/PHASE_18_BACKUP_RESTORE_TJ.md) — нусхабардорӣ ва барқарорсозӣ
