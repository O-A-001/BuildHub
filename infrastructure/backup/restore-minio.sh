#!/usr/bin/env bash
# BuildHub — барқарорсозии файлҳо аз оинаи MinIO ба bucket.
#
# Оина: `$BACKUP_DIR/minio/<bucket>/…` (аз `backup-minio.sh`).
#
# Истифода:
#   infrastructure/backup/restore-minio.sh --target-bucket buildhub-restore-test
#   infrastructure/backup/restore-minio.sh --source buildhub --target-bucket buildhub \
#       --force-live            # + BUILDHUB_RESTORE_CONFIRM=buildhub
#
# Ҳимоя: `--target-bucket` ҲАТМӢ; агар он ба bucket-и КОРӢ баробар бошад,
# `--force-live` ва `BUILDHUB_RESTORE_CONFIRM=<номи bucket>` лозиманд.
#
# Ин скрипт ҳеҷ гоҳ bucket нест НАМЕКУНАД (`mc rb` истифода намешавад) —
# файлҳо танҳо нусхабардорӣ мешаванд.

set -euo pipefail
# shellcheck source=lib.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib.sh"

SOURCE_NAME=""
TARGET_BUCKET=""
FORCE_LIVE=0

while [ $# -gt 0 ]; do
    case "$1" in
        --source)        SOURCE_NAME="${2:?--source қимат мехоҳад}"; shift 2 ;;
        --target-bucket) TARGET_BUCKET="${2:?--target-bucket қимат мехоҳад}"; shift 2 ;;
        --force-live)    FORCE_LIVE=1; shift ;;
        -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
        *) die "аргументи номаълум: $1" ;;
    esac
done

require_cmd docker
load_backup_env
[ -n "$SOURCE_NAME" ] || SOURCE_NAME="$S3_BUCKET"

[ -n "$TARGET_BUCKET" ] || die "--target-bucket ҲАТМӢ аст (масалан: --target-bucket ${S3_BUCKET}-restore-test)"
case "$TARGET_BUCKET" in
    *[!a-z0-9.-]*) die "номи bucket танҳо ҳарфи хурд/рақам/'.'/'-' дошта метавонад: $TARGET_BUCKET" ;;
esac
if [ "$TARGET_BUCKET" = "$S3_BUCKET" ]; then
    [ "$FORCE_LIVE" -eq 1 ] || die "'$TARGET_BUCKET' bucket-и КОРӢ аст — номи дигар гиред ё --force-live диҳед"
    [ "${BUILDHUB_RESTORE_CONFIRM:-}" = "$TARGET_BUCKET" ] \
        || die "--force-live талаб мекунад: BUILDHUB_RESTORE_CONFIRM=$TARGET_BUCKET"
    warn "bucket-и КОРӢ '$S3_BUCKET' пур карда мешавад (файлҳои мавҷуда бознавишта мешаванд)"
fi

SRC_DIR="$BACKUP_DIR/minio/$SOURCE_NAME"
[ -d "$SRC_DIR" ] || die "оина ёфт нашуд: $SRC_DIR — аввал backup-minio.sh-ро иҷро кунед"
SRC_FILES="$(find "$SRC_DIR" -type f | wc -l | tr -d ' ')"
[ "$SRC_FILES" -gt 0 ] || die "оина холист: $SRC_DIR"
ok "оина: $SRC_FILES файл дар $SRC_DIR"

mc_setup
mc_run mb --ignore-existing "bh/$TARGET_BUCKET" >/dev/null || die "сохтани bucket ноком шуд"
# Bucket-и барқароршуда набояд оммавӣ бошад (ҳамон сиёсати minio-init).
mc_run anonymous set none "bh/$TARGET_BUCKET" >/dev/null 2>&1 || true
ok "bucket омода: $TARGET_BUCKET"

log "mc mirror -> bh/$TARGET_BUCKET ..."
mc_run mirror --quiet --overwrite "/mirror/$SOURCE_NAME" "bh/$TARGET_BUCKET" >/dev/null \
    || die "барқарорсозии файлҳо ноком шуд"

RESTORED="$(mc_object_count "$TARGET_BUCKET")"
ok "дар bucket '$TARGET_BUCKET': $RESTORED объект"
[ "$RESTORED" -ge "$SRC_FILES" ] || die "нопурра: $RESTORED < $SRC_FILES"

printf 'MINIO RESTORE OK  bucket=%s objects=%s\n' "$TARGET_BUCKET" "$RESTORED"
exit 0
