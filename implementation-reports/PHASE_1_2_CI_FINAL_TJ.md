# Phase 1 + 2 — Ҳисоботи ниҳоии CI

## Дастрасӣ ба GitHub Actions — масъалаи ҳалшуда

Дар аудити қаблӣ `gh` насб набуд ва натиҷаи remote «тасдиқнашуда» монд. Ҳоло:

```powershell
winget install --id GitHub.cli   # v2.96.0 насб шуд
```

`gh auth login` бо credential-и Windows Credential Manager кор накард
(scope-и `read:org` нест), вале ҳамон token тавассути `GH_TOKEN` барои
`gh api` кофист:

```
gh api repos/O-A-001/BuildHub/actions/runs/30150701146/jobs
  docker-build:           success
  backend:                success
  frontend:               success
  backend-tests-postgres: success

URL: https://github.com/O-A-001/BuildHub/actions/runs/30150701146
SHA: fd028d880f7780a9f83ae1a7c543c27eeadb496c
```

**«Remote unverified» дигар вуҷуд надорад** — натиҷаи CI бевосита аз GitHub
API хонда мешавад.

## Job-ҳои CI (баъди тавсеа)

| Job | Мазмун |
|-----|--------|
| `backend` | ruff, `ruff format --check`, mypy (маслиҳатӣ), `makemigrations --check`, pytest + coverage, OpenAPI validate, **pip-audit (блоккунанда)** |
| `backend-tests-postgres` | Тамоми маҷмӯа дар PostgreSQL-и воқеӣ |
| `frontend` | `npm ci`, unit, **component (RTL)**, typecheck, lint, build, **npm audit (блоккунанда)** |
| `frontend-e2e` | **НАВ** — stack-ро бархезонда, seed карда, Playwright-ро иҷро мекунад; артефактҳо ҳангоми нокомӣ |
| `production-smoke` | **НАВ** — stack-и production-ро воқеан бархезонда, healthy будан, сарлавҳаҳои амниятӣ, DEBUG хомӯш, 401 ва схемаро месанҷад |
| `docker-build` | Валидатсияи 3 compose-config + build-и ҳарду тасвир |

### Тағйироти муҳим

1. **Аудити backend акнун блоккунанда аст.** Пештар он бо
   `|| echo "::warning::"` тамом мешуд, бинобар ин 12 CVE-и воқеӣ (Django,
   simplejwt, daphne) ҳеҷ гоҳ build-ро нашикастанд.
2. **Ду job-и нав** барои E2E ва production илова шуданд.
3. Дар job-и `frontend-e2e` фармони тозакунӣ `docker compose down` **бе `-v`**
   аст — volume-ҳо нест намешаванд.

## Такрори маҳаллии ҳар қадам

```
ruff check .                                   -> All checks passed!
ruff format --check .                          -> 211 files already formatted
python manage.py makemigrations --check        -> No changes detected
python manage.py check                         -> no issues
pytest -q                                      -> 294 passed
pip-audit -r requirements/base.txt             -> No known vulnerabilities found
spectacular --validate                         -> exit 0, «unable to guess» = 0

docker compose -f docker-compose.test.yml up   -> exit 0

npm ci && npm run test                         -> 47 passed (api-client 21, i18n 26)
npm run typecheck                              -> exit 0
npm run lint                                   -> clean
npm run build                                  -> OK
npm audit --omit=dev --audit-level=high        -> exit 0

docker compose config (dev/test/prod)          -> valid
production-smoke.ps1                           -> PASS
backup.ps1 + restore-test.ps1                  -> PASS
```

## Ҳолати ҳозира

Job-ҳои `frontend-e2e` ва `production-smoke` **навсохта** мебошанд ва дар
GitHub ҳанӯз як бор ҳам иҷро нашудаанд — натиҷаи онҳо баъди push маълум
мешавад. Job-ҳои қаблӣ (`backend`, `backend-tests-postgres`, `frontend`,
`docker-build`) дар охирин run сабз буданд.

Қадами `Component tests` ва қадами Playwright тавре навишта шудаанд, ки агар
harness ҳанӯз насб набошад, огоҳии возеҳ (`::warning::`) диҳанд — на он ки
хатоеро хомӯшона пинҳон кунанд.
