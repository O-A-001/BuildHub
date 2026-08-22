#!/usr/bin/env bash
# Backend entrypoint. Deterministic, idempotent, no infinite waits.
#
# Env flags:
#   RUN_MIGRATIONS=1      run `migrate` before starting (backend service only; workers set 0)
#   RUN_MIGRATIONS=plan   print the pending plan and START ANYWAY — `migrate` is a
#                         separate, human-driven deploy step (see below)
#   BOOTSTRAP_ON_START=1  run idempotent `bootstrap_buildhub` (system foundation data:
#                         permissions, system roles, plan catalogue when empty). NEVER demo.
#                         Default 1 — a fresh install must accept a signup without a manual step.
#   SEED_ON_START=1       legacy: `seed_foundation` only (permissions/roles). Kept for
#                         existing deployments; `bootstrap_buildhub` is a superset.
#   COLLECTSTATIC=1       run `collectstatic --noinput` (production/static-serving setups)
#   DB_WAIT_RETRIES=60    max DB connection attempts (2s apart) before failing
#   MIGRATE_LOCK_TIMEOUT=600  seconds to wait for the advisory lock before failing
set -euo pipefail

RUN_MIGRATIONS="${RUN_MIGRATIONS:-0}"
SEED_ON_START="${SEED_ON_START:-0}"
BOOTSTRAP_ON_START="${BOOTSTRAP_ON_START:-1}"
COLLECTSTATIC="${COLLECTSTATIC:-0}"
DB_WAIT_RETRIES="${DB_WAIT_RETRIES:-60}"
MIGRATE_LOCK_TIMEOUT="${MIGRATE_LOCK_TIMEOUT:-600}"

echo "[entrypoint] waiting for database (max ${DB_WAIT_RETRIES} attempts)..."
python - "$DB_WAIT_RETRIES" <<'PY'
import os, sys, time
import psycopg
url = os.environ.get("DATABASE_URL", "")
retries = int(sys.argv[1])
if not url:
    print("[entrypoint] no DATABASE_URL set; skipping DB wait")
    sys.exit(0)
for attempt in range(1, retries + 1):
    try:
        psycopg.connect(url, connect_timeout=3).close()
        print(f"[entrypoint] database is up (attempt {attempt})")
        sys.exit(0)
    except Exception as exc:  # noqa: BLE001
        print(f"[entrypoint] db not ready ({attempt}/{retries}): {exc}")
        time.sleep(2)
print("[entrypoint] database never became ready", file=sys.stderr)
sys.exit(1)
PY

# ---------------------------------------------------------------------------
# МИГРАТСИЯ (Phase 18.9)
# ---------------------------------------------------------------------------
#
# *** МАСЪАЛАЕ, КИ ИН БЛОК МЕБАНДАД ***
# Пештар ин ҷо танҳо `manage.py migrate` буд ва он дар ҳар оғози контейнер
# кор мекард. То даме ки `backend` як нусха дошт, ин бехатар менамуд. Вале
# ҳамин ки он ба чанд replica миқёс шавад (маҳз он чи Масъалаи 1 ҳал мекунад),
# ҲАМА якбора `migrate` мезананд: ду process-и Django метавонанд як миграцияро
# ҳамзамон оғоз кунанд, зеро ҷадвали `django_migrations` то ОХИРИ миграция
# сабт намегирад. Натиҷа — хатои «relation already exists», ва бадтараш
# схемаи нимкора.
#
# *** ҲАЛ: ҚУЛФИ МАСЛИҲАТИИ POSTGRES ***
# Қулф ба СЕССИЯ баста аст, на ба транзаксия: скрипти поён пайвастро кушода
# нигоҳ медорад ва `migrate`-ро ҳамчун зерprocess иҷро мекунад. Replica-и
# дуюм интизор мешавад, баъд ҳамон `migrate`-ро мезанад ва «No migrations to
# apply» мегирад — яъне натиҷа айнан ҳамон, вале СИДФИЯ (serialized).
# Агар контейнер бимирад, Postgres қулфро худаш бо пайваст озод мекунад —
# қулфи «часпида» намемонад.
#
# *** ЧАРО `--plan` ПЕШ АЗ ТАТБИҚ ***
# Ин ягона роҳест, ки дар журнали deploy сабт монад, ки маҳз КАДОМ миграция
# татбиқ шуд. Ҳангоми таҳқиқи ҳодиса «чӣ тағйир ёфт?» аз ҳамин сатрҳо ҷавоб
# мегирад. Он ҳеҷ чизро тағйир намедиҳад.
#
# *** ЧАРО НОКОМӢ = МАРГИ КОНТЕЙНЕР ***
# `set -e` нигоҳ дошта мешавад ва ҳеҷ `|| true` илова намешавад: сервери бо
# схемаи нимкора кор мекарда аз сервери набуда БАДТАР аст.
if [ "$RUN_MIGRATIONS" = "plan" ]; then
  # Дарвозаи ДАСТӢ: контейнер миграцияро ТАТБИҚ НАМЕКУНАД, танҳо нақшаро
  # нишон медиҳад. Барои deploy-и бо тирезаи хизматрасонӣ, ки дар он
  # `migrate` қадами ҷудогонаи оператор аст (масалан миграцияи ҷадвалқулфкунанда).
  echo "[entrypoint] migrations: PLAN ONLY (RUN_MIGRATIONS=plan) — nothing will be applied"
  python manage.py migrate --plan
elif [ "$RUN_MIGRATIONS" = "1" ]; then
  echo "[entrypoint] applying migrations (advisory-locked)..."
  python - "$MIGRATE_LOCK_TIMEOUT" <<'PY'
import os, subprocess, sys, time

import psycopg

# Калиди доимии 64-бита. Ҳар қимат мешавад — муҳим он аст, ки ҲАМАИ
# контейнерҳои BuildHub ҳамонро истифода баранд ва бо лоиҳаи дигари ҳамон
# кластер бархӯрд накунад.
LOCK_KEY = 8_018_0901_2026
deadline = time.monotonic() + int(sys.argv[1])
url = os.environ.get("DATABASE_URL", "")

if not url:
    print("[entrypoint] no DATABASE_URL; running migrate without a lock")
    sys.exit(subprocess.run([sys.executable, "manage.py", "migrate", "--noinput"]).returncode)

# `autocommit` ҳатмист: қулфи маслиҳатии сатҳи СЕССИЯ набояд дар транзаксияи
# кушода бошад, вагарна он то commit нигоҳ дошта мешавад ва `migrate`-и
# зерprocess ба ҳамон сатрҳо бархӯрд мекунад.
with psycopg.connect(url, autocommit=True) as conn:
    while True:
        got = conn.execute("SELECT pg_try_advisory_lock(%s)", (LOCK_KEY,)).fetchone()[0]
        if got:
            break
        if time.monotonic() >= deadline:
            print("[entrypoint] migration lock still held after the timeout — "
                  "another deploy is migrating, or a lock leaked", file=sys.stderr)
            sys.exit(1)
        print("[entrypoint] another container is migrating; waiting...")
        time.sleep(3)

    print("[entrypoint] migration lock acquired; pending plan:")
    subprocess.run([sys.executable, "manage.py", "migrate", "--plan"], check=False)
    rc = subprocess.run([sys.executable, "manage.py", "migrate", "--noinput"]).returncode
    conn.execute("SELECT pg_advisory_unlock(%s)", (LOCK_KEY,))

sys.exit(rc)
PY
fi

# *** ЧАРО BOOTSTRAP ПЕШФАРЗ ФАЪОЛ АСТ ВА НОКОМИИ ОН ФОҶИА АСТ ***
#
# `migrate` танҳо СХЕМАро месозад. Дар стеки production-монанди воқеӣ чен шуд:
# пас аз он `permissions=0 · roles=0 · plans=0`, ва `POST /api/v1/signup/`
# ҷавоби `422 signup_plan_invalid` медиҳад — яъне ҳеҷ ширкат сабти ном шуда
# наметавонад ва ҳеҷ корбар ҳеҷ иҷозат надорад.
#
# `SEED_ON_START` пешфарз `0` буд ва дар истеҳсол низ `0` мемонад, пас насби
# нав хомӯшона ба ҳолати кор накардан меомад ва ҳеҷ чиз инро намегуфт.
#
# Баръакси seed-и кӯҳна ин ҷо `|| echo` НЕСТ: маълумоти асосии набуда хатои
# ниҳонӣ месозад, ки ҳамчун «саҳифаи вуруд кор намекунад» зоҳир мешавад.
# Беҳтар аст контейнер фавран биафтад ва сабабро бигӯяд.
#
# Фармон идемпотентӣ аст ва каталоги планро танҳо ҳангоми ХОЛӢ будан пур
# мекунад — нархи дастии истеҳсол ҳеҷ гоҳ бознависӣ намешавад.
if [ "$BOOTSTRAP_ON_START" = "1" ]; then
  echo "[entrypoint] bootstrapping system foundation (idempotent, no demo)..."
  python manage.py bootstrap_buildhub
fi

# Мероси мутобиқат: насбҳои мавҷуда метавонанд ҳанӯз `SEED_ON_START=1` дошта
# бошанд. `bootstrap_buildhub` зермаҷмӯаи онро дар бар мегирад, пас такрор
# зараре надорад ва идемпотентӣ аст.
if [ "$SEED_ON_START" = "1" ]; then
  echo "[entrypoint] seeding foundation (idempotent, no demo)..."
  python manage.py seed_foundation || echo "[entrypoint] seed skipped/failed (non-fatal)"
fi

if [ "$COLLECTSTATIC" = "1" ]; then
  echo "[entrypoint] collecting static..."
  python manage.py collectstatic --noinput
fi

echo "[entrypoint] exec: $*"
exec "$@"
