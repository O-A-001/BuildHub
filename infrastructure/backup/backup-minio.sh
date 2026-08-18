#!/usr/bin/env bash
# BuildHub — нусхабардории файлҳои MinIO (байтҳои воқеӣ, на танҳо рӯйхат).
#
# Усул: `mc mirror` аз контейнери зудгузари `minio/mc` ба папкаи host.
#   $BACKUP_DIR/minio/<bucket>/…                 оинаи файлҳо (афзоишӣ)
#   $BACKUP_DIR/minio-<label>-<stamp>.listing.tsv рӯйхати объектҳо (роҳ, ҳаҷм)
#   $BACKUP_DIR/minio-<label>-<stamp>.manifest.json
#
# ДИҚҚАТ: ин ОИНА аст, на таърих. Бо нобаёнӣ `--remove` ДОДА НАМЕШАВАД, яъне
# файли дар MinIO нестшуда дар оина боқӣ мемонад (бехатартар барои backup, вале
# оина танҳо меафзояд). Бо `--mirror-deletes` рафтори баръакс мешавад.
#
# Истифода:
#   infrastructure/backup/backup-minio.sh [--label NAME] [--out DIR] [--mirror-deletes]

set -euo pipefail
# shellcheck source=lib.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib.sh"

LABEL="manual"
OUT_DIR=""
MIRROR_DELETES=0

while [ $# -gt 0 ]; do
    case "$1" in
        --label) LABEL="${2:?--label қимат мехоҳад}"; shift 2 ;;
        --out)   OUT_DIR="${2:?--out қимат мехоҳад}"; shift 2 ;;
        --mirror-deletes) MIRROR_DELETES=1; shift ;;
        -h|--help) sed -n '2,18p' "$0"; exit 0 ;;
        *) die "аргументи номаълум: $1" ;;
    esac
done

case "$LABEL" in
    *[!A-Za-z0-9_-]*) die "label танҳо ҳарф/рақам/'-'/'_' дошта метавонад: $LABEL" ;;
esac

require_cmd docker
load_backup_env
[ -n "$OUT_DIR" ] && BACKUP_DIR="$OUT_DIR"

STAMP="$(utc_stamp)"
MIRROR_DIR="$BACKUP_DIR/minio/$S3_BUCKET"
LISTING="$BACKUP_DIR/minio-$LABEL-$STAMP.listing.tsv"
MANIFEST="$BACKUP_DIR/minio-$LABEL-$STAMP.manifest.json"
mkdir -p "$MIRROR_DIR"
mc_setup

# --- 1. Дастрасии MinIO -------------------------------------------------------
mc_run ls "bh/$S3_BUCKET" >/dev/null 2>&1 \
    || die "bucket 'bh/$S3_BUCKET' дастрас нест (калидҳо ё номи bucket-ро санҷед)"
ok "MinIO дастрас аст — bucket '$S3_BUCKET'"

# --- 2. Оина ------------------------------------------------------------------
MIRROR_ARGS=(mirror --quiet --overwrite)
[ "$MIRROR_DELETES" -eq 1 ] && MIRROR_ARGS+=(--remove)
log "mc mirror ..."
mc_run "${MIRROR_ARGS[@]}" "bh/$S3_BUCKET" "/mirror/$S3_BUCKET" >/dev/null \
    || die "mc mirror ноком шуд"

# --- 3. Рӯйхат ва муқоиса -----------------------------------------------------
# Формати `mc ls --recursive`:
#   [2026-07-30 06:49:08 UTC]    70B STANDARD companies/…/branding/02f1…
#   $1=[сана $2=вақт $3=минтақа] $4=ҳаҷм $5=синф $6..=калид (калид метавонад
#   фосила дошта бошад, бинобар ин то NF ҷамъ карда мешавад).
mc_run ls --recursive "bh/$S3_BUCKET" 2>/dev/null \
    | awk 'NF >= 6 { key = $6; for (i = 7; i <= NF; i++) key = key " " $i;
                     printf "%s\t%s\n", key, $4 }' \
    | LC_ALL=C sort > "$LISTING"

REMOTE_OBJECTS="$(wc -l < "$LISTING" | tr -d ' ')"
LOCAL_OBJECTS="$(find "$MIRROR_DIR" -type f 2>/dev/null | wc -l | tr -d ' ')"
# `wc -c` барои файли муқаррарӣ андозаро аз fstat мегирад — маълумот хонда
# намешавад. Сатри «total»-и `wc` ҳисоб намешавад.
LOCAL_BYTES="$(find "$MIRROR_DIR" -type f -exec wc -c {} + 2>/dev/null \
    | awk '$2 != "total" { s += $1 } END { printf "%d", s + 0 }')"

ok "оина: $LOCAL_OBJECTS файл, $(human_size "$LOCAL_BYTES") дар $MIRROR_DIR"

if [ "$LOCAL_OBJECTS" -lt "$REMOTE_OBJECTS" ]; then
    die "оина нопурра аст: дар MinIO $REMOTE_OBJECTS объект, дар оина $LOCAL_OBJECTS файл"
fi
if [ "$LOCAL_OBJECTS" -gt "$REMOTE_OBJECTS" ]; then
    warn "дар оина $((LOCAL_OBJECTS - REMOTE_OBJECTS)) файли зиёдатӣ ҳаст — онҳо аз MinIO нест шудаанд, вале дар оина монданд (--mirror-deletes нест)"
fi

# --- 4. Manifest --------------------------------------------------------------
cat > "$MANIFEST" <<JSON
{
  "schema_version": 1,
  "kind": "minio",
  "label": "$LABEL",
  "created_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "created_by": "${USER:-${USERNAME:-unknown}}@$(hostname 2>/dev/null || echo unknown)",
  "bucket": "$S3_BUCKET",
  "mirror_dir": "minio/$S3_BUCKET",
  "mirror_deletes": $([ "$MIRROR_DELETES" -eq 1 ] && echo true || echo false),
  "remote_objects": $REMOTE_OBJECTS,
  "mirror_files": $LOCAL_OBJECTS,
  "mirror_bytes": $LOCAL_BYTES,
  "listing_file": "$(basename "$LISTING")",
  "listing_sha256": "$(sha256_of "$LISTING")"
}
JSON
ok "manifest: $(basename "$MANIFEST")"

printf '%s\n' "$MIRROR_DIR"
exit 0
