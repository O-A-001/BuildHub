#!/usr/bin/env bash
# BuildHub — нусхабардории PostgreSQL.
#
# Чӣ месозад (дар `$BACKUP_DIR`, номҳо бо сана-вақти UTC):
#   buildhub-<label>-<stamp>.dump           pg_dump -Fc (фишурда, боэътимод)
#   buildhub-<label>-<stamp>.globals.sql    рол/нақшҳо (БЕ ҳеш парол)
#   buildhub-<label>-<stamp>.counts.tsv     шумораи ДАҚИҚИ сатрҳои ҳар ҷадвал
#   buildhub-<label>-<stamp>.sha256         checksum барои тафтиши бутунӣ
#   buildhub-<label>-<stamp>.manifest.json  метаданҳо
#
# Танҳо МЕХОНАД. Ҳеҷ volume, ҳеҷ контейнер, ҳеҷ база тағйир намеёбад.
#
# Истифода:
#   infrastructure/backup/backup-postgres.sh [--label NAME] [--out DIR]
# Production:
#   COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml \
#     infrastructure/backup/backup-postgres.sh --label nightly

set -euo pipefail
# shellcheck source=lib.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib.sh"

LABEL="manual"
OUT_DIR=""

while [ $# -gt 0 ]; do
    case "$1" in
        --label) LABEL="${2:?--label қимат мехоҳад}"; shift 2 ;;
        --out)   OUT_DIR="${2:?--out қимат мехоҳад}"; shift 2 ;;
        -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
        *) die "аргументи номаълум: $1" ;;
    esac
done

case "$LABEL" in
    *[!A-Za-z0-9_-]*) die "label танҳо ҳарф/рақам/'-'/'_' дошта метавонад: $LABEL" ;;
esac

require_cmd docker
load_backup_env
[ -n "$OUT_DIR" ] && BACKUP_DIR="$OUT_DIR"
mkdir -p "$BACKUP_DIR"

STAMP="$(utc_stamp)"
BASE="$BACKUP_DIR/buildhub-$LABEL-$STAMP"
DUMP="$BASE.dump"
GLOBALS="$BASE.globals.sql"
COUNTS="$BASE.counts.tsv"
SUMFILE="$BASE.sha256"
MANIFEST="$BASE.manifest.json"

# Файлҳои нимкора набояд ҳамчун нусхаи дуруст боқӣ монанд.
cleanup_partial() {
    local code=$?
    if [ "$code" -ne 0 ]; then
        rm -f "$DUMP" "$GLOBALS" "$COUNTS" "$SUMFILE" "$MANIFEST"
        warn "нусхаи нимкора нест карда шуд"
    fi
    exit "$code"
}
trap cleanup_partial EXIT

# --- 1. Дастрасии база --------------------------------------------------------
dc exec -T "$PG_SERVICE" pg_isready -U "$PG_USER" -d "$PG_DB" >/dev/null 2>&1 \
    || die "postgres дастрас нест (хидмат: $PG_SERVICE, база: $PG_DB)"
PG_VERSION="$(psql_live -tAc 'SHOW server_version' | tr -d '\r')"
ok "postgres дастрас аст — v$PG_VERSION, база '$PG_DB'"

# --- 2. pg_dump ---------------------------------------------------------------
# Формати custom (`-Fc`): фишурда, интихобан барқароршаванда, ба `pg_restore -j`
# мувофиқ. Ҷараён рост ба файли host меравад — дар контейнер ҷой намегирад.
log "pg_dump ..."
dc exec -T "$PG_SERVICE" pg_dump -U "$PG_USER" -d "$PG_DB" \
    -Fc -Z "$BACKUP_PG_COMPRESSION" > "$DUMP" \
    || die "pg_dump ноком шуд"

DUMP_BYTES="$(file_size "$DUMP")"
[ "$DUMP_BYTES" -gt 1024 ] || die "dump хеле хурд аст ($DUMP_BYTES байт) — эҳтимол холӣ"
# Сарлавҳаи формати custom. Агар ин ҷо набошад — файл ҳангоми интиқол вайрон шуд.
[ "$(head -c 5 "$DUMP")" = "PGDMP" ] || die "сарлавҳаи 'PGDMP' нест — dump вайрон аст"
ok "dump: $(basename "$DUMP") ($(human_size "$DUMP_BYTES"))"

# --- 3. Ролҳо (globals) -------------------------------------------------------
# `--no-role-passwords` қасдан: hash-и паролҳо ба файли нусха намеафтад.
# Ҳангоми барқарорсозӣ ба сервери нав паролҳо аз нав гузошта мешаванд.
if dc exec -T "$PG_SERVICE" pg_dumpall -U "$PG_USER" --globals-only --no-role-passwords \
        > "$GLOBALS" 2>/dev/null; then
    ok "globals: $(basename "$GLOBALS") ($(human_size "$(file_size "$GLOBALS")"))"
else
    rm -f "$GLOBALS"; GLOBALS=""
    warn "pg_dumpall --globals-only ноком шуд — ролҳо нусхабардорӣ нашуданд"
fi

# --- 4. Шумораи сатрҳо --------------------------------------------------------
# ФОРАВАН БАЪДИ dump гирифта мешавад. Дар базаи фаъол дар ин фосила навиштан
# мумкин аст — verify-restore.sh барои ин `--allow-drift` дорад.
COUNTS_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
# SQL тавассути argv меравад, на stdin: интиқоли stdin ба `docker compose exec`
# дар Docker Desktop-и Windows боэътимод нест (санҷида шуд — байтҳо мерасанд, вале
# вайроншуда).
psql_live -tA -c "$(row_counts_sql)" | tr -d '\r' | grep -v '^$' > "$COUNTS" \
    || die "шумориши сатрҳо ноком шуд"
TABLE_COUNT="$(wc -l < "$COUNTS" | tr -d ' ')"
TOTAL_ROWS="$(awk -F'\t' '{s += $2} END {printf "%d", s}' "$COUNTS")"
[ "$TABLE_COUNT" -ge 20 ] || die "танҳо $TABLE_COUNT ҷадвал ёфт шуд — база нопурра менамояд"
ok "маълумот: $TABLE_COUNT ҷадвал, $TOTAL_ROWS сатр"

# --- 5. Checksum --------------------------------------------------------------
DUMP_SHA="$(sha256_of "$DUMP")"
{
    printf '%s  %s\n' "$DUMP_SHA" "$(basename "$DUMP")"
    [ -n "$GLOBALS" ] && printf '%s  %s\n' "$(sha256_of "$GLOBALS")" "$(basename "$GLOBALS")"
    printf '%s  %s\n' "$(sha256_of "$COUNTS")" "$(basename "$COUNTS")"
} > "$SUMFILE"
ok "sha256: ${DUMP_SHA:0:16}…"

# --- 6. Manifest --------------------------------------------------------------
cat > "$MANIFEST" <<JSON
{
  "schema_version": 1,
  "kind": "postgres",
  "label": "$LABEL",
  "created_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "created_by": "${USER:-${USERNAME:-unknown}}@$(hostname 2>/dev/null || echo unknown)",
  "compose_file": "${COMPOSE_FILE:-docker-compose.yml}",
  "database": "$PG_DB",
  "postgres_version": "$PG_VERSION",
  "dump_file": "$(basename "$DUMP")",
  "dump_format": "custom",
  "dump_compression": $BACKUP_PG_COMPRESSION,
  "dump_bytes": $DUMP_BYTES,
  "dump_sha256": "$DUMP_SHA",
  "globals_file": $([ -n "$GLOBALS" ] && printf '"%s"' "$(basename "$GLOBALS")" || printf 'null'),
  "counts_file": "$(basename "$COUNTS")",
  "counts_taken_at": "$COUNTS_AT",
  "table_count": $TABLE_COUNT,
  "total_rows": $TOTAL_ROWS
}
JSON
ok "manifest: $(basename "$MANIFEST")"

trap - EXIT
printf '%s\n' "$DUMP"   # stdout = роҳи dump (барои скриптҳои дигар)
exit 0
