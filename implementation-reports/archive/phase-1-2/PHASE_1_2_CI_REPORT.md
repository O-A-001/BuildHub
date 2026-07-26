# Phase 1 + 2 — CI & Infrastructure Report

> [!WARNING]
> **Ин ҳисобот ТАЪРИХӢ ва superseded аст.** Он ҳолати ҷории BuildHub-ро нишон
> намедиҳад: рақами тест, commit, CI run ва даъвоҳои дохили он метавонанд
> кӯҳна бошанд. Барои acceptance ё қарор истифода нашавад.
>
> Манбаи асосии ҳақиқат:
> [`../../PHASE_1_2_FINAL_SUMMARY_TJ.md`](../../PHASE_1_2_FINAL_SUMMARY_TJ.md)

## GitHub Actions (`.github/workflows/ci.yml`)

`gh` (GitHub CLI) is **not installed in this environment**, so remote run status
could not be read programmatically. Every CI step was instead reproduced
locally, command for command, with the results recorded below. Remote status
must be confirmed in the Actions tab after the push.

### Jobs and their gates

| Job | Steps | Local reproduction |
|-----|-------|--------------------|
| `backend` | ruff, `ruff format --check`, mypy (advisory), `makemigrations --check`, pytest + coverage, OpenAPI generate + validate, **pip-audit (blocking)**, full pip-audit (advisory) | all green — see below |
| `backend-tests-postgres` | builds and runs `docker-compose.test.yml` | **177 passed, exit 0, coverage 86%** |
| `frontend` | `npm ci`, test, typecheck, lint, build, **`npm audit --omit=dev --audit-level=high`**, full audit (advisory) | all green — 14 tests, build 13 routes, audit exit 0 |
| `docker-build` | compose config ×3, backend image, frontend image | all three configs valid; both images build |

### Changes made in this audit

1. **Backend dependency audit is now blocking.** It previously ended in
   `|| echo "::warning::…"`, so 12 real CVEs in runtime dependencies (Django,
   simplejwt, daphne) could never fail the build. CI now runs
   `pip-audit -r requirements/base.txt` as a hard gate, with the full audit kept
   advisory for dev tooling — mirroring the frontend's split.
2. **Action runtimes updated** to clear the Node 20 EOL deprecation warnings:
   `actions/checkout@v4→v5`, `actions/setup-node@v4→v5` (node 20→22 LTS),
   `actions/setup-python@v5→v6`. Inputs unchanged, so job behaviour is identical.

No `|| true`, no `continue-on-error`, and no skipped/xfailed tests are used to
make any gate green.

## Local reproduction of every CI command

```
# backend quality
ruff check .                                  -> All checks passed!
ruff format --check .                         -> 193 files already formatted
python manage.py makemigrations --check       -> No changes detected
python manage.py check                        -> System check identified no issues
pytest -q                                     -> 177 passed
pip-audit -r requirements/base.txt            -> No known vulnerabilities found

# OpenAPI (in-container, container-local path)
python manage.py spectacular --file /tmp/openapi.yaml --validate  -> exit 0

# postgres suite
docker compose -f docker-compose.test.yml up --build \
  --abort-on-container-exit --exit-code-from backend-test          -> exit 0, 177 passed

# frontend
npm ci && npm run test && npm run typecheck && npm run lint && npm run build
npm audit --omit=dev --audit-level=high                            -> exit 0

# compose configs
docker compose config                                              -> valid
docker compose -f docker-compose.test.yml config                   -> valid
docker compose -f docker-compose.yml -f docker-compose.prod.yml config -> valid
```

### OpenAPI note

`spectacular --validate` exits 0. It prints 13 "unable to guess serializer"
notices for Phase-1 authentication `APIView`s (login, refresh, OTP, TOTP,
select-company, me). These are pre-existing, do not affect schema validity, and
no Phase-2 endpoint produces one.

## Docker runtime evidence

```
$ docker compose ps
backend              Up (healthy)
celery-beat          Up
celery-worker        Up (healthy)
frontend-dashboard   Up (healthy)
mailpit              Up (healthy)
minio                Up
nginx                Up (healthy)
postgres             Up (healthy)
redis                Up (healthy)
```

9/9 services running, no restart loops. Log scan for `ERROR|CRITICAL|Traceback|
connection refused` over the last 200 lines of backend, celery-worker and nginx
returns only the 13 known drf-spectacular serializer notices emitted at startup —
no runtime errors.

### Restart / recovery (no volumes removed)

```
$ docker compose restart postgres redis backend celery-worker frontend-dashboard nginx
recovery time: 22s to all-healthy
$ smoke.ps1                          -> PASS
$ projects=2, units=43               -> data persisted across restart
```

`docker compose down -v` was never used; no data volume was removed at any point
in this audit.

### Production compose

Verified with `docker compose -f docker-compose.yml -f docker-compose.prod.yml config`:

| Before | After |
|--------|-------|
| backend 8001, dashboard 3001, minio 9002/9003, mailpit 8026/1026, nginx 8081 | **nginx 8081 only** |

The prod override used `ports: []`, which Compose **merges** rather than
replacing — a silent no-op that left every service published on the host.
Replaced with `ports: !reset []` (Compose spec 2.24+; running v5.1.4).

`minio-init` now runs with `set -e` and a bounded 60s wait; previously a failed
bucket creation still exited 0 and satisfied the
`service_completed_successfully` gate.
