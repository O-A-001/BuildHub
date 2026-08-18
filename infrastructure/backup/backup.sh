#!/usr/bin/env bash
# BuildHub — нусхабардории ПУРРА: PostgreSQL + файлҳои MinIO + тозакунии кӯҳна.
#
# Ин файл барои cron аст. Коди хуруҷ: 0 = ҳама хуб, ғайри 0 = ноком
# (вагарна нокомӣ дар cron хомӯшона мемонад).
#
# Истифода:
#   infrastructure/backup/backup.sh [--label nightly] [--skip-minio] [--no-prune]
#
# Cron (Linux, ҳар шаб соати 02:30):
#   30 2 * * * cd /srv/buildhub && COMPOSE_FILE=docker-compose.yml:docker-compose.prod.yml \
#     infrastructure/backup/backup.sh --label nightly >> /var/log/buildhub-backup.log 2>&1

set -euo pipefail
# shellcheck source=lib.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib.sh"

LABEL="manual"
SKIP_MINIO=0
NO_PRUNE=0
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

while [ $# -gt 0 ]; do
    case "$1" in
        --label) LABEL="${2:?--label қимат мехоҳад}"; shift 2 ;;
        --skip-minio) SKIP_MINIO=1; shift ;;
        --no-prune) NO_PRUNE=1; shift ;;
        -h|--help) sed -n '2,14p' "$0"; exit 0 ;;
        *) die "аргументи номаълум: $1" ;;
    esac
done

require_cmd docker
load_backup_env
mkdir -p "$BACKUP_DIR"

STARTED=$(date +%s)
log "нусхабардорӣ оғоз ёфт — label='$LABEL', ҷой='$BACKUP_DIR'"

# --- 1. PostgreSQL ------------------------------------------------------------
DUMP_PATH="$("$HERE/backup-postgres.sh" --label "$LABEL")" || die "нусхаи PostgreSQL ноком шуд"

# --- 2. MinIO -----------------------------------------------------------------
MINIO_STATUS="гузаронда шуд (--skip-minio)"
if [ "$SKIP_MINIO" -eq 0 ]; then
    if MIRROR_DIR="$("$HERE/backup-minio.sh" --label "$LABEL")"; then
        MINIO_STATUS="оина: $MIRROR_DIR"
    else
        die "нусхаи MinIO ноком шуд — нусхаи PostgreSQL нигоҳ дошта шуд: $DUMP_PATH"
    fi
fi

# --- 3. Тозакунии кӯҳна -------------------------------------------------------
# Танҳо файлҳои дар ҳамин ҷо сохташуда нест мешаванд. Папкаи оинаи MinIO
# (`$BACKUP_DIR/minio/`) ҲЕҶ ГОҲ ламс намешавад — он оина аст, на нусхаи рӯзона.
PRUNED=0
if [ "$NO_PRUNE" -eq 0 ]; then
    # N-и охирин ҳимоя мешаванд, ҳатто агар аз рӯи сана кӯҳна бошанд.
    PROTECTED="$(ls -1t "$BACKUP_DIR"/*.dump 2>/dev/null | head -n "$BACKUP_MIN_KEEP" || true)"
    while IFS= read -r old; do
        [ -n "$old" ] || continue
        case "$PROTECTED" in *"$old"*) continue ;; esac
        prefix="${old%.dump}"
        rm -f "$prefix".dump "$prefix".globals.sql "$prefix".counts.tsv \
              "$prefix".sha256 "$prefix".manifest.json
        PRUNED=$((PRUNED + 1))
        log "нест шуд: $(basename "$prefix").*"
    done <<EOF
$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'buildhub-*.dump' -mtime +"$BACKUP_RETENTION_DAYS" 2>/dev/null || true)
EOF
    # Рӯйхат/manifest-и кӯҳнаи MinIO (худи оина не).
    find "$BACKUP_DIR" -maxdepth 1 -type f \
        \( -name 'minio-*.listing.tsv' -o -name 'minio-*.manifest.json' \) \
        -mtime +"$BACKUP_RETENTION_DAYS" -delete 2>/dev/null || true
fi

# --- 4. Ҷамъбаст --------------------------------------------------------------
ELAPSED=$(( $(date +%s) - STARTED ))
KEPT="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'buildhub-*.dump' 2>/dev/null | wc -l | tr -d ' ')"
TOTAL_BYTES="$(find "$BACKUP_DIR" -type f -exec wc -c {} + 2>/dev/null \
    | awk '$2 != "total" { s += $1 } END { printf "%d", s + 0 }')"

printf '\n'
printf 'BACKUP OK\n'
printf '  label        : %s\n' "$LABEL"
printf '  postgres     : %s\n' "$DUMP_PATH"
printf '  minio        : %s\n' "$MINIO_STATUS"
printf '  нигоҳдорӣ    : %s рӯз / ҳадди аққал %s нусха (ҳозир %s dump)\n' \
    "$BACKUP_RETENTION_DAYS" "$BACKUP_MIN_KEEP" "$KEPT"
printf '  нест шуданд  : %s нусхаи кӯҳна\n' "$PRUNED"
printf '  ҳаҷми умумӣ  : %s\n' "$(human_size "$TOTAL_BYTES")"
printf '  вақт         : %s сония\n' "$ELAPSED"
exit 0
