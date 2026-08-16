#!/usr/bin/env bash
# BuildHub — китобхонаи муштараки скриптҳои нусхабардорӣ.
#
# Ин файл ИҶРО намешавад — он бо `source` бор карда мешавад.
# Ҳама скриптҳо ҳам дар Linux (production) ва ҳам дар Git Bash-и Windows
# (Docker Desktop) кор мекунанд.
#
# ҚОИДАИ ҚАТЪӢ: ҳеҷ скрипти ин ҷо ва ҳеҷ скрипте, ки инро бор мекунад,
# `docker compose down -v` иҷро НАМЕКУНАД ва volume-и кориро ламс намекунад.

# Git Bash роҳҳои Unix-ро ба роҳи Windows табдил медиҳад ва аргументҳои
# `docker`-ро вайрон мекунад (`/tmp/x` -> `C:/.../tmp/x`). Дар Linux бе таъсир.
export MSYS_NO_PATHCONV=1
export MSYS2_ARG_CONV_EXCL='*'

# --- Логгинг -----------------------------------------------------------------
# Ҳама паёмҳои хидматӣ ба stderr мераванд, то stdout барои маълумот тоза монад.
if [ -t 2 ] && [ -z "${NO_COLOR:-}" ]; then
    _C_RED=$'\033[31m'; _C_GRN=$'\033[32m'; _C_YEL=$'\033[33m'; _C_OFF=$'\033[0m'
else
    _C_RED=''; _C_GRN=''; _C_YEL=''; _C_OFF=''
fi

log()  { printf '%s  %s\n' "$(date -u +%H:%M:%S)" "$*" >&2; }
ok()   { printf '%sPASS%s  %s\n' "$_C_GRN" "$_C_OFF" "$*" >&2; }
warn() { printf '%sWARN%s  %s\n' "$_C_YEL" "$_C_OFF" "$*" >&2; }
die()  { printf '%sFAIL%s  %s\n' "$_C_RED" "$_C_OFF" "$*" >&2; exit 1; }

require_cmd() {
    command -v "$1" >/dev/null 2>&1 || die "фармони '$1' ёфт нашуд"
}

# --- Роҳи реша ----------------------------------------------------------------
# `lib.sh` дар `<root>/infrastructure/backup/` мезияд.
_lib_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$_lib_dir/../.." && pwd)"
export REPO_ROOT

# --- Хондани .env -------------------------------------------------------------
# `source .env` ХАВФНОК аст (иҷрои код). Ин ҷо танҳо KEY=VALUE хонда мешавад ва
# тағйирёбандаи аллакай дар муҳит буда БОЗНАВИШТА НАМЕШАВАД — яъне
# `POSTGRES_PASSWORD=... ./backup.sh` ҳамеша болотар аз `.env` меистад.
load_env_file() {
    local file="$1" line key value
    [ -f "$file" ] || return 0
    while IFS= read -r line || [ -n "$line" ]; do
        line="${line%$'\r'}"                       # CRLF-и Windows
        case "$line" in ''|'#'*) continue ;; esac
        case "$line" in *'='*) ;; *) continue ;; esac
        key="${line%%=*}"
        value="${line#*=}"
        key="${key#export }"
        key="$(printf '%s' "$key" | tr -d '[:space:]')"
        case "$key" in
            [A-Za-z_]*) ;;
            *) continue ;;
        esac
        # нохунакҳои иҳотакунандаро мебарорем
        case "$value" in
            \"*\") value="${value:1:${#value}-2}" ;;
            \'*\') value="${value:1:${#value}-2}" ;;
        esac
        if [ -z "${!key-}" ]; then
            export "$key=$value"
        fi
    done < "$file"
}

load_backup_env() {
    load_env_file "${BUILDHUB_ENV_FILE:-$REPO_ROOT/.env}"

    # --- Postgres ---
    PG_SERVICE="${BACKUP_PG_SERVICE:-postgres}"
    PG_DB="${POSTGRES_DB:-buildhub}"
    PG_USER="${POSTGRES_USER:-buildhub}"
    PG_PASSWORD="${POSTGRES_PASSWORD:-}"

    # --- MinIO / S3 ---
    MINIO_SERVICE="${BACKUP_MINIO_SERVICE:-minio}"
    S3_BUCKET="${S3_BUCKET:-buildhub}"
    S3_ACCESS_KEY="${S3_ACCESS_KEY:-}"
    S3_SECRET_KEY="${S3_SECRET_KEY:-}"

    # --- Нусхабардорӣ ---
    BACKUP_DIR="${BACKUP_DIR:-$REPO_ROOT/backups}"
    # Роҳи нисбӣ хатарнок аст: скрипт метавонад аз ҳар папка иҷро шавад ва
    # нусха дар ҷои тасодуфӣ меафтад. Онро нисбат ба решаи репозиторий мекунем.
    case "$BACKUP_DIR" in
        /*|[A-Za-z]:[\\/]*) ;;
        *) BACKUP_DIR="$REPO_ROOT/${BACKUP_DIR#./}" ;;
    esac
    BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
    BACKUP_MIN_KEEP="${BACKUP_MIN_KEEP:-3}"
    BACKUP_PG_COMPRESSION="${BACKUP_PG_COMPRESSION:-6}"
    BACKUP_RESTORE_TEST_DB="${BACKUP_RESTORE_TEST_DB:-buildhub_restore_test}"
    # Тасвирҳо — ҳамон версияҳое, ки docker-compose.yml истифода мебарад.
    BACKUP_PG_IMAGE="${BACKUP_PG_IMAGE:-postgres:16-alpine}"
    BACKUP_MC_IMAGE="${BACKUP_MC_IMAGE:-minio/mc:RELEASE.2024-10-08T09-37-26Z}"

    export PG_SERVICE PG_DB PG_USER PG_PASSWORD
    export MINIO_SERVICE S3_BUCKET S3_ACCESS_KEY S3_SECRET_KEY
    export BACKUP_DIR BACKUP_RETENTION_DAYS BACKUP_MIN_KEEP BACKUP_PG_COMPRESSION
    export BACKUP_RESTORE_TEST_DB BACKUP_PG_IMAGE BACKUP_MC_IMAGE
}

# --- Docker -------------------------------------------------------------------
# `docker compose` худаш `COMPOSE_FILE`-ро мехонад, бинобар ин барои production
# кофист: `COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml ./backup.sh`
dc() { (cd "$REPO_ROOT" && docker compose "$@"); }

service_cid() {
    local svc="$1" cid
    cid="$(dc ps -q "$svc" 2>/dev/null | head -n 1 || true)"
    [ -n "$cid" ] || die "контейнери хидмати '$svc' кор намекунад"
    printf '%s' "$cid"
}

# Роҳи host барои `docker -v`: дар Windows ба шакли `C:\...` лозим аст.
host_path() {
    if command -v cygpath >/dev/null 2>&1; then
        cygpath -w "$1"
    else
        printf '%s' "$1"
    fi
}

# --- Ёрирасонҳои Postgres ------------------------------------------------------
# Иҷро дар дохили контейнери КОРИИ postgres (танҳо хондан).
psql_live() {
    dc exec -T "$PG_SERVICE" psql -U "$PG_USER" -d "$PG_DB" "$@"
}

# Иҷро дар контейнери ЗУДГУЗАРИ мизоҷ (postgres:16-alpine) — ба худи контейнери
# корӣ чизе НАМЕНАВИСАД. Netns-и postgres муштарак аст, бинобар ин 127.0.0.1.
# Парол тавассути муҳит (`-e PGPASSWORD` бе қимат) меравад — на дар argv, то дар
# `ps` дида нашавад.
pg_client() {
    local cid mount_ro=() extra=()
    cid="$(service_cid "$PG_SERVICE")"
    if [ -n "${_PG_CLIENT_MOUNT:-}" ]; then
        mount_ro=(-v "$(host_path "$_PG_CLIENT_MOUNT"):/backup:ro")
    fi
    [ -n "$PG_PASSWORD" ] && extra=(-e PGPASSWORD)
    PGPASSWORD="$PG_PASSWORD" docker run --rm \
        --network "container:$cid" \
        "${mount_ro[@]}" "${extra[@]}" \
        "$BACKUP_PG_IMAGE" "$@"
}

# --- Ёрирасонҳои MinIO ---------------------------------------------------------
# Контейнери зудгузари `mc` дар netns-и худи minio. Папкаи оина ҳамчун
# `/mirror` васл мешавад. Сирр тавассути МУҲИТ (`-e MC_HOST_bh` бе қимат)
# мегузарад — на дар argv, вагарна дар `ps` дида мешавад.
mc_setup() {
    [ -n "$S3_ACCESS_KEY" ] || die "S3_ACCESS_KEY холист — онро аз муҳит/.env диҳед"
    [ -n "$S3_SECRET_KEY" ] || die "S3_SECRET_KEY холист — онро аз муҳит/.env диҳед"
    export MC_HOST_bh="http://$S3_ACCESS_KEY:$S3_SECRET_KEY@127.0.0.1:9000"
    _MC_CID="$(service_cid "$MINIO_SERVICE")"
    mkdir -p "$BACKUP_DIR/minio"
}

mc_run() {
    docker run --rm --network "container:$_MC_CID" -e MC_HOST_bh \
        -v "$(host_path "$BACKUP_DIR/minio"):/mirror" \
        "$BACKUP_MC_IMAGE" "$@"
}

# Шумораи объектҳои bucket (0 агар bucket набошад).
mc_object_count() {
    mc_run ls --recursive "bh/$1" 2>/dev/null | grep -c . || true
}

# SQL: шумораи ДАҚИҚИ сатрҳо барои ҲАМАИ ҷадвалҳои schema-и public.
# `reltuples` тахминист ва барои санҷиши барқарорсозӣ мувофиқ НЕСТ.
row_counts_sql() {
    cat <<'SQL'
SELECT c.relname || E'\t' ||
       (xpath('/row/c/text()',
              query_to_xml(format('SELECT count(*) AS c FROM public.%I', c.relname),
                           false, true, '')))[1]::text
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY c.relname;
SQL
}

# --- Файлҳо -------------------------------------------------------------------
sha256_of() {
    if command -v sha256sum >/dev/null 2>&1; then
        sha256sum "$1" | awk '{print $1}'
    elif command -v shasum >/dev/null 2>&1; then
        shasum -a 256 "$1" | awk '{print $1}'
    else
        die "sha256sum/shasum ёфт нашуд"
    fi
}

file_size() {
    if stat -c %s "$1" >/dev/null 2>&1; then stat -c %s "$1"; else stat -f %z "$1"; fi
}

human_size() {
    awk -v b="$1" 'BEGIN{
        split("B KB MB GB TB", u, " "); i=1;
        while (b >= 1024 && i < 5) { b /= 1024; i++ }
        printf (i == 1 ? "%d %s" : "%.1f %s"), b, u[i]
    }'
}

utc_stamp() { date -u +%Y%m%dT%H%M%SZ; }
