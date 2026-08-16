#!/usr/bin/env bash
# BuildHub — санҷиши ПУРРАИ давраи нусхабардорӣ (restore drill).
#
#   backup  ->  restore ба базаи ҶУДОГОНА  ->  муқоисаи сатр ба сатр  ->  тозакунӣ
#
# «Нусхаи санҷиданашуда нусха нест». Ин скрипт маҳз ҳамин санҷиш аст ва бояд
# мунтазам (масалан ҳафтае як бор) иҷро шавад.
#
# БЕХАТАРӢ: базаи корӣ ҳатто хонда намешавад ба ғайр аз `pg_dump`; барқарорсозӣ
# ҳамеша ба базаи алоҳида (`BACKUP_RESTORE_TEST_DB`) меравад ва он дар охир
# нест карда мешавад. Ҳеҷ `down`, ҳеҷ `down -v`, ҳеҷ тағйири volume.
#
# Истифода:
#   infrastructure/backup/verify-restore.sh
#   infrastructure/backup/verify-restore.sh --dump backups/x.dump --skip-minio
#   infrastructure/backup/verify-restore.sh --allow-drift   # барои базаи фаъол
#
# Коди хуруҷ: 0 = давра тасдиқ шуд, 1 = нусха БОЭЪТИМОД НЕСТ.

set -euo pipefail
# shellcheck source=lib.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib.sh"

DUMP_PATH=""
SKIP_MINIO=0
KEEP_DB=0
ALLOW_DRIFT=0
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

while [ $# -gt 0 ]; do
    case "$1" in
        --dump) DUMP_PATH="${2:?--dump қимат мехоҳад}"; shift 2 ;;
        --skip-minio) SKIP_MINIO=1; shift ;;
        --keep-db) KEEP_DB=1; shift ;;
        --allow-drift) ALLOW_DRIFT=1; shift ;;
        -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
        *) die "аргументи номаълум: $1" ;;
    esac
done

require_cmd docker
load_backup_env

TEST_DB="$BACKUP_RESTORE_TEST_DB"
[ "$TEST_DB" != "$PG_DB" ] || die "BACKUP_RESTORE_TEST_DB ба базаи корӣ баробар аст — иваз кунед"

WORK="$(mktemp -d)"
FAILURES=0
note_fail() { printf '  - %s\n' "$*" >> "$WORK/failures.txt"; FAILURES=$((FAILURES + 1)); }

drop_test_db() {
    [ "$KEEP_DB" -eq 1 ] && return 0
    pg_client psql -h 127.0.0.1 -U "$PG_USER" -d postgres -qtAc \
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity
         WHERE datname = '$TEST_DB' AND pid <> pg_backend_pid()" >/dev/null 2>&1 || true
    pg_client psql -h 127.0.0.1 -U "$PG_USER" -d postgres -qtAc \
        "DROP DATABASE IF EXISTS \"$TEST_DB\"" >/dev/null 2>&1 || true
}
trap 'drop_test_db; rm -rf "$WORK"' EXIT

printf '=== BuildHub restore drill — %s ===\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# --- 0. Гарди бехатарӣ --------------------------------------------------------
# Ҳеҷ скрипти нусхабардорӣ набояд стекро хомӯш кунад ё volume-ро нест намояд.
# Шарҳҳо аз санҷиш хориҷ мешаванд (дар онҳо худи ҳамин манъиятҳо навишта шудаанд).
DANGER=0
for f in "$HERE"/*.sh; do
    if sed 's/#.*//' "$f" | grep -qE '(compose[^|;]*\bdown\b|docker[[:space:]]+volume[[:space:]]+rm|\-\-volumes)'; then
        printf 'ХАВФ: %s фармони хомӯшкунӣ/нестсозии volume дорад\n' "$(basename "$f")" >&2
        DANGER=1
    fi
done
[ "$DANGER" -eq 0 ] || die "гарди бехатарӣ ноком шуд"
# ЭҲТИЁТ: дар ин паём номи фармонҳои манъшуда НАВИШТА НАШАВАД — гард худи
# худро мегирад (маҳз ҳамин ҳолат ҳангоми таҳия рух дод).
ok "гарди бехатарӣ: фармони хомӯшкунии стек ё нестсозии volume ёфт нашуд"

# --- 1. Ҳолати хидматҳо ПЕШ аз санҷиш -----------------------------------------
dc ps --format '{{.Service}} {{.State}}' | LC_ALL=C sort > "$WORK/ps-before.txt"
SERVICES_BEFORE="$(wc -l < "$WORK/ps-before.txt" | tr -d ' ')"
ok "хидматҳо пеш аз санҷиш: $SERVICES_BEFORE"

# --- 2. Нусхабардорӣ ----------------------------------------------------------
if [ -z "$DUMP_PATH" ]; then
    log "гирифтани нусхаи нав (label=drill) ..."
    DUMP_PATH="$("$HERE/backup-postgres.sh" --label drill)" || die "нусхабардорӣ ноком шуд"
fi
[ -f "$DUMP_PATH" ] || die "dump ёфт нашуд: $DUMP_PATH"
SRC_COUNTS="${DUMP_PATH%.dump}.counts.tsv"
[ -f "$SRC_COUNTS" ] || die "файли шумораҳо ёфт нашуд: $SRC_COUNTS"
DUMP_BYTES="$(file_size "$DUMP_PATH")"
ok "нусха: $(basename "$DUMP_PATH") ($(human_size "$DUMP_BYTES"))"

# --- 3. Барқарорсозӣ ба базаи ҶУДОГОНА ----------------------------------------
log "барқарорсозӣ ба базаи '$TEST_DB' ..."
"$HERE/restore-postgres.sh" --dump "$DUMP_PATH" --target-db "$TEST_DB" \
    --drop-existing --counts-out "$WORK/restored.tsv" \
    || die "барқарорсозӣ ноком шуд — НУСХА БОЭЪТИМОД НЕСТ"

# --- 4. Муқоисаи сатр ба сатр -------------------------------------------------
awk -F'\t' '
    NR == FNR { src[$1] = $2; nsrc++; srows += $2; next }
    { dst[$1] = $2; ndst++; drows += $2 }
    END {
        for (t in src) {
            if (!(t in dst)) { print "MISSING\t" t "\t" src[t] "\t-"; bad++ }
            else if (src[t] != dst[t]) { print "DIFF\t" t "\t" src[t] "\t" dst[t]; bad++ }
        }
        for (t in dst) if (!(t in src)) { print "EXTRA\t" t "\t-\t" dst[t]; bad++ }
        print "SUMMARY\t" nsrc "\t" ndst "\t" srows "\t" drows "\t" (bad + 0)
    }
' "$SRC_COUNTS" "$WORK/restored.tsv" > "$WORK/diff.txt"

SUM_LINE="$(grep '^SUMMARY' "$WORK/diff.txt")"
SRC_TABLES="$(printf '%s' "$SUM_LINE" | cut -f2)"
DST_TABLES="$(printf '%s' "$SUM_LINE" | cut -f3)"
SRC_ROWS="$(printf '%s' "$SUM_LINE" | cut -f4)"
DST_ROWS="$(printf '%s' "$SUM_LINE" | cut -f5)"
BAD="$(printf '%s' "$SUM_LINE" | cut -f6)"

printf '  ҷадвалҳо : манбаъ=%s  барқароршуда=%s\n' "$SRC_TABLES" "$DST_TABLES"
printf '  сатрҳо   : манбаъ=%s  барқароршуда=%s\n' "$SRC_ROWS" "$DST_ROWS"

if [ "$BAD" -gt 0 ]; then
    grep -v '^SUMMARY' "$WORK/diff.txt" | head -n 20 >&2
    if [ "$ALLOW_DRIFT" -eq 1 ]; then
        warn "$BAD фарқият — бо --allow-drift ҳамчун огоҳӣ қабул шуд (базаи фаъол)"
    else
        note_fail "$BAD ҷадвал мувофиқат намекунад (боло нишон дода шуд)"
    fi
else
    ok "ҳамаи $SRC_TABLES ҷадвал ва $SRC_ROWS сатр АЙНАН мувофиқанд"
fi

# --- 5. Санҷиши мазмун (на танҳо шумора) --------------------------------------
# Ҷадвалҳои калидӣ бояд маълумоти хондашаванда дошта бошанд, на танҳо сохтор.
SPOT="$(pg_client psql -h 127.0.0.1 -U "$PG_USER" -d "$TEST_DB" -tA -F'|' -c "
    SELECT (SELECT count(*) FROM information_schema.tables WHERE table_schema='public'),
           (SELECT count(*) FROM django_migrations),
           (SELECT count(DISTINCT id) FROM companies_company),
           (SELECT count(*) FROM accounts_user WHERE email IS NOT NULL)
" 2>/dev/null | tr -d '\r')" || SPOT=""
if [ -n "$SPOT" ]; then
    ok "санҷиши мазмун (tables|migrations|companies|users): $SPOT"
    MIGRATIONS="$(printf '%s' "$SPOT" | cut -d'|' -f2)"
    [ "${MIGRATIONS:-0}" -gt 0 ] || note_fail "ҷадвали django_migrations холист — схема нопурра"
else
    note_fail "санҷиши мазмун иҷро нашуд (ҷадвалҳои калидӣ хонда нашуданд)"
fi

# --- 6. MinIO -----------------------------------------------------------------
MINIO_LINE="гузаронда шуд (--skip-minio)"
if [ "$SKIP_MINIO" -eq 0 ]; then
    if "$HERE/backup-minio.sh" --label drill >/dev/null; then
        LATEST_MF="$(ls -1t "$BACKUP_DIR"/minio-drill-*.manifest.json 2>/dev/null | head -n 1 || true)"
        if [ -n "$LATEST_MF" ]; then
            R_OBJ="$(grep -o '"remote_objects": *[0-9]*' "$LATEST_MF" | grep -o '[0-9]*')"
            L_OBJ="$(grep -o '"mirror_files": *[0-9]*' "$LATEST_MF" | grep -o '[0-9]*')"
            L_BYTES="$(grep -o '"mirror_bytes": *[0-9]*' "$LATEST_MF" | grep -o '[0-9]*')"
            MINIO_LINE="объектҳо=$R_OBJ  файлҳои оина=$L_OBJ  ($(human_size "$L_BYTES"))"
            if [ "$L_OBJ" -lt "$R_OBJ" ]; then
                note_fail "оинаи MinIO нопурра: $L_OBJ < $R_OBJ"
            else
                ok "MinIO: $MINIO_LINE"
            fi

            # --- 6б. Барқарорсозии ВОҚЕИИ файлҳо ба bucket-и ҷудогона ---------
            # Bucket-и санҷишӣ танҳо дар сурате нест карда мешавад, ки маҳз
            # ҳамин иҷро онро сохта бошад — bucket-и бегона ҳеҷ гоҳ ламс намешавад.
            TEST_BUCKET="${BACKUP_RESTORE_TEST_BUCKET:-$S3_BUCKET-restore-test}"
            if [ "$TEST_BUCKET" = "$S3_BUCKET" ]; then
                note_fail "BACKUP_RESTORE_TEST_BUCKET ба bucket-и корӣ баробар аст"
            else
                mc_setup
                PRE_EXISTED=0
                if mc_run ls "bh/$TEST_BUCKET" >/dev/null 2>&1; then PRE_EXISTED=1; fi
                if [ "$PRE_EXISTED" -eq 1 ]; then
                    warn "bucket '$TEST_BUCKET' аллакай вуҷуд дорад — санҷиши барқарорсозии файлҳо гузаронда шуд"
                elif "$HERE/restore-minio.sh" --target-bucket "$TEST_BUCKET" >/dev/null; then
                    RESTORED_OBJ="$(mc_object_count "$TEST_BUCKET")"
                    if [ "$RESTORED_OBJ" -ge "$L_OBJ" ]; then
                        ok "файлҳо ба bucket-и санҷишӣ барқарор шуданд: $RESTORED_OBJ объект"
                        MINIO_LINE="$MINIO_LINE  барқароршуда=$RESTORED_OBJ"
                    else
                        note_fail "барқарорсозии файлҳо нопурра: $RESTORED_OBJ < $L_OBJ"
                    fi
                    mc_run rb --force "bh/$TEST_BUCKET" >/dev/null 2>&1 \
                        && ok "bucket-и санҷишӣ '$TEST_BUCKET' нест карда шуд" \
                        || note_fail "bucket-и санҷишӣ нест нашуд: $TEST_BUCKET"
                else
                    note_fail "барқарорсозии файлҳои MinIO ноком шуд"
                fi
            fi
        else
            note_fail "manifest-и MinIO ёфт нашуд"
        fi
    else
        note_fail "нусхабардории MinIO ноком шуд"
        MINIO_LINE="НОКОМ"
    fi
fi

# --- 7. Тозакунӣ ва ҳолати хидматҳо ПАС ---------------------------------------
drop_test_db
STILL="$(pg_client psql -h 127.0.0.1 -U "$PG_USER" -d postgres -tAc \
    "SELECT count(*) FROM pg_database WHERE datname = '$TEST_DB'" | tr -d '\r[:space:]')"
if [ "$KEEP_DB" -eq 1 ]; then
    warn "базаи санҷишӣ '$TEST_DB' нигоҳ дошта шуд (--keep-db)"
elif [ "$STILL" = "0" ]; then
    ok "базаи санҷишӣ '$TEST_DB' нест карда шуд"
else
    note_fail "базаи санҷишӣ нест нашуд"
fi

dc ps --format '{{.Service}} {{.State}}' | LC_ALL=C sort > "$WORK/ps-after.txt"
if diff -q "$WORK/ps-before.txt" "$WORK/ps-after.txt" >/dev/null; then
    ok "ҳамаи $SERVICES_BEFORE хидмат ҳамон тавр кор мекунанд"
else
    diff "$WORK/ps-before.txt" "$WORK/ps-after.txt" >&2 || true
    note_fail "ҳолати хидматҳо иваз шуд"
fi

# --- 8. Ҳисобот ---------------------------------------------------------------
printf '\n'
if [ "$FAILURES" -eq 0 ]; then
    printf 'RESTORE DRILL: PASS\n'
else
    printf 'RESTORE DRILL: FAIL (%s)\n' "$FAILURES"
    cat "$WORK/failures.txt"
fi
printf '  dump      : %s (%s)\n' "$(basename "$DUMP_PATH")" "$(human_size "$DUMP_BYTES")"
printf '  ҷадвалҳо  : %s -> %s\n' "$SRC_TABLES" "$DST_TABLES"
printf '  сатрҳо    : %s -> %s\n' "$SRC_ROWS" "$DST_ROWS"
printf '  minio     : %s\n' "$MINIO_LINE"
printf '  базаи корӣ: ЛАМС НАШУД (%s)\n' "$PG_DB"
[ "$FAILURES" -eq 0 ] || exit 1
exit 0
