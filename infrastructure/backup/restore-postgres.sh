#!/usr/bin/env bash
# BuildHub — барқарорсозии PostgreSQL аз dump.
#
# Ин скрипт ба базаи НАВ/ҷудогона барқарор мекунад. Базаи КОРӢ бо се қулф
# ҳимоя шудааст (ниг. «Ҳимоя» дар поён).
#
# Истифода:
#   infrastructure/backup/restore-postgres.sh --target-db buildhub_restore_test
#   infrastructure/backup/restore-postgres.sh --dump backups/x.dump \
#       --target-db buildhub_check --drop-existing
#
# Пас аз барқарорсозии ВОҚЕӢ (`--force-live`) скрипт худаш
# `rebuild_document_index`-ро иҷро мекунад — ниг. қадами 6. Барои базаи
# санҷишӣ он танҳо фармони лозимиро чоп мекунад.
#
# Ҳимоя аз бознавиштани базаи КОРӢ:
#   1. `--target-db` ҲАТМӢ аст — пешфарз вуҷуд надорад;
#   2. агар номи ҳадаф ба базаи корӣ баробар бошад, скрипт бе `--force-live`
#      меистад;
#   3. `--force-live` танҳо ҳамроҳи `BUILDHUB_RESTORE_CONFIRM=<номи база>` дар
#      муҳит кор мекунад — тасодуфан навиштани он ғайриимкон аст.
#
# Ҳеҷ гоҳ: `docker compose down`, `down -v`, тағйири volume, тағйири контейнери
# кории postgres. Барқарорсозӣ дар контейнери ЗУДГУЗАРИ мизоҷ иҷро мешавад.

set -euo pipefail
# shellcheck source=lib.sh
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib.sh"

DUMP_PATH=""
TARGET_DB=""
DROP_EXISTING=0
FORCE_LIVE=0
JOBS="${BACKUP_RESTORE_JOBS:-2}"
COUNTS_OUT=""
SKIP_INDEX_REBUILD=0

while [ $# -gt 0 ]; do
    case "$1" in
        --dump)       DUMP_PATH="${2:?--dump қимат мехоҳад}"; shift 2 ;;
        --target-db)  TARGET_DB="${2:?--target-db қимат мехоҳад}"; shift 2 ;;
        --counts-out) COUNTS_OUT="${2:?--counts-out қимат мехоҳад}"; shift 2 ;;
        --jobs)       JOBS="${2:?--jobs қимат мехоҳад}"; shift 2 ;;
        --drop-existing) DROP_EXISTING=1; shift ;;
        --skip-index-rebuild) SKIP_INDEX_REBUILD=1; shift ;;
        --force-live) FORCE_LIVE=1; shift ;;
        # Диапазони СОБИТ (`2,22p`) буд ва ҳангоми васеъ шудани сарлавҳа
        # хомӯшона нисфи ҳуҷҷатро мебурид. Ин ҷо то аввалин сатри ХОЛӢ хонда
        # мешавад — яъне то охири блоки шарҳ, ҳар қадар ки он дароз шавад.
        -h|--help) sed -n '2,/^$/p' "$0"; exit 0 ;;
        *) die "аргументи номаълум: $1" ;;
    esac
done

require_cmd docker
load_backup_env

# --- 0. Ҳимоя -----------------------------------------------------------------
[ -n "$TARGET_DB" ] || die "--target-db ҲАТМӢ аст (масалан: --target-db $BACKUP_RESTORE_TEST_DB)"
case "$TARGET_DB" in
    *[!a-zA-Z0-9_]*) die "номи базаи ҳадаф номумкин: '$TARGET_DB'" ;;
    postgres|template0|template1) die "'$TARGET_DB' базаи системавист — манъ аст" ;;
esac

if [ "$TARGET_DB" = "$PG_DB" ]; then
    if [ "$FORCE_LIVE" -ne 1 ]; then
        die "'$TARGET_DB' базаи КОРИИ ин стек аст. Барои санҷиш номи дигар гиред
      (масалан --target-db $BACKUP_RESTORE_TEST_DB). Барқарорсозии воқеии
      фалокат: --force-live ҳамроҳи BUILDHUB_RESTORE_CONFIRM=$PG_DB"
    fi
    if [ "${BUILDHUB_RESTORE_CONFIRM:-}" != "$TARGET_DB" ]; then
        die "--force-live талаб мекунад: BUILDHUB_RESTORE_CONFIRM=$TARGET_DB"
    fi
    warn "БАЗАИ КОРӢ '$PG_DB' бознавишта мешавад — тасдиқи ошкор дода шудааст"
    DROP_EXISTING=1
fi

[ -n "$PG_PASSWORD" ] || die "POSTGRES_PASSWORD холист — барқарорсозӣ тавассути TCP парол мехоҳад"

# --- 1. Ёфтани dump -----------------------------------------------------------
if [ -z "$DUMP_PATH" ]; then
    DUMP_PATH="$(ls -1t "$BACKUP_DIR"/*.dump 2>/dev/null | head -n 1 || true)"
    [ -n "$DUMP_PATH" ] || die "дар '$BACKUP_DIR' ягон *.dump нест — аввал backup.sh-ро иҷро кунед"
fi
[ -f "$DUMP_PATH" ] || die "dump ёфт нашуд: $DUMP_PATH"

DUMP_DIR="$(cd "$(dirname "$DUMP_PATH")" && pwd)"
DUMP_NAME="$(basename "$DUMP_PATH")"
DUMP_BYTES="$(file_size "$DUMP_PATH")"
ok "dump: $DUMP_NAME ($(human_size "$DUMP_BYTES"))"

# --- 2. Бутунӣ ----------------------------------------------------------------
[ "$(head -c 5 "$DUMP_PATH")" = "PGDMP" ] || die "формати dump нодуруст (сарлавҳаи PGDMP нест)"

SUMFILE="${DUMP_PATH%.dump}.sha256"
if [ -f "$SUMFILE" ]; then
    EXPECTED="$(awk -v f="$DUMP_NAME" '$2 == f {print $1}' "$SUMFILE" | head -n 1)"
    if [ -n "$EXPECTED" ]; then
        ACTUAL="$(sha256_of "$DUMP_PATH")"
        [ "$ACTUAL" = "$EXPECTED" ] || die "checksum мувофиқат намекунад — dump вайрон шудааст"
        ok "checksum тасдиқ шуд"
    fi
else
    warn "файли .sha256 нест — бутунии dump тасдиқ карда нашуд"
fi

export _PG_CLIENT_MOUNT="$DUMP_DIR"
TOC_ENTRIES="$(pg_client pg_restore -l "/backup/$DUMP_NAME" 2>/dev/null | grep -c ';' || true)"
[ "${TOC_ENTRIES:-0}" -gt 0 ] || die "pg_restore сохтори dump-ро хонда натавонист"
ok "сохтори dump хонда шуд ($TOC_ENTRIES вуруди TOC)"

# --- 3. Тайёр кардани базаи ҳадаф ---------------------------------------------
psql_admin() { pg_client psql -h 127.0.0.1 -U "$PG_USER" -d postgres "$@"; }

EXISTS="$(psql_admin -tAc "SELECT 1 FROM pg_database WHERE datname = '$TARGET_DB'" | tr -d '\r[:space:]')"
if [ "$EXISTS" = "1" ]; then
    [ "$DROP_EXISTING" -eq 1 ] || die "базаи '$TARGET_DB' аллакай ҳаст — '--drop-existing' диҳед ё номи дигар гиред"
    log "пӯшидани пайвастҳо ва нест кардани '$TARGET_DB' ..."
    psql_admin -qtAc "SELECT pg_terminate_backend(pid) FROM pg_stat_activity
                      WHERE datname = '$TARGET_DB' AND pid <> pg_backend_pid()" >/dev/null
    psql_admin -qtAc "DROP DATABASE \"$TARGET_DB\"" >/dev/null || die "DROP DATABASE ноком шуд"
fi
psql_admin -qtAc "CREATE DATABASE \"$TARGET_DB\" OWNER \"$PG_USER\"" >/dev/null \
    || die "CREATE DATABASE '$TARGET_DB' ноком шуд"
ok "базаи тоза сохта шуд: $TARGET_DB"

# --- 4. Барқарорсозӣ ----------------------------------------------------------
RESTORE_LOG="$(mktemp)"
trap 'rm -f "$RESTORE_LOG"' EXIT
START_TS=$(date +%s)
set +e
pg_client pg_restore -h 127.0.0.1 -U "$PG_USER" -d "$TARGET_DB" \
    --no-owner --no-privileges -j "$JOBS" "/backup/$DUMP_NAME" >"$RESTORE_LOG" 2>&1
RESTORE_RC=$?
set -e
RESTORE_SEC=$(( $(date +%s) - START_TS ))

ERRORS="$(grep -c 'pg_restore: error' "$RESTORE_LOG" || true)"
if [ "$RESTORE_RC" -ne 0 ] || [ "${ERRORS:-0}" -gt 0 ]; then
    grep 'pg_restore: error' "$RESTORE_LOG" | head -n 10 >&2 || true
    die "pg_restore ноком шуд (rc=$RESTORE_RC, хатоҳо=$ERRORS)"
fi
ok "барқарорсозӣ анҷом ёфт ($RESTORE_SEC сония)"

# --- 5. Тафтиши баъдӣ ---------------------------------------------------------
psql_target() { pg_client psql -h 127.0.0.1 -U "$PG_USER" -d "$TARGET_DB" "$@"; }

COUNTS_TMP="$(mktemp)"
trap 'rm -f "$RESTORE_LOG" "$COUNTS_TMP"' EXIT
psql_target -tA -c "$(row_counts_sql)" | tr -d '\r' | grep -v '^$' > "$COUNTS_TMP"
TABLES="$(wc -l < "$COUNTS_TMP" | tr -d ' ')"
ROWS="$(awk -F'\t' '{s += $2} END {printf "%d", s}' "$COUNTS_TMP")"
INDEXES="$(psql_target -tAc "SELECT count(*) FROM pg_indexes WHERE schemaname='public'" | tr -d '\r[:space:]')"
CONSTRAINTS="$(psql_target -tAc "SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname='public'" | tr -d '\r[:space:]')"

[ "$TABLES" -ge 20 ] || die "танҳо $TABLES ҷадвал барқарор шуд — нопурра"
ok "барқароршуд: $TABLES ҷадвал, $ROWS сатр, $INDEXES индекс, $CONSTRAINTS маҳдудият"

if [ -n "$COUNTS_OUT" ]; then
    cp "$COUNTS_TMP" "$COUNTS_OUT"
    ok "шумораҳо навишта шуданд: $COUNTS_OUT"
fi

# --- 6. Индекси ҷустуҷӯи ҳуҷҷат ----------------------------------------------
#
# *** ЧАРО ИН ҚАДАМ ВУҶУД ДОРАД ***
#
# `documents.DocumentIndexEntry` 100% маълумоти ҲОСИЛАВӢ аст: он аз 27 модели
# воқеии ҳуҷҷат ҷамъ мешавад ва ба ҷустуҷӯи FTS-и маркази ҳуҷҷат хизмат
# мекунад. Runbook ошкоро мегӯяд, ки пас аз ҲАР барқарорсозии Postgres
# `rebuild_document_index` ҲАТМИСТ — вале ҳеҷ автоматика онро иҷро намекард:
# на entrypoint, на ин скрипт ва на `verify-restore.sh`.
#
# Оқибат ХОМӮШ аст ва маҳз бинобар ин хатарнок: ҳуҷҷат дар пойгоҳ ҳаст, вале
# дар ҷустуҷӯ намебарояд. Ҳеҷ хато, ҳеҷ огоҳӣ — танҳо натиҷаи холӣ, то вазифаи
# шабонаи соати 04:15 онро худ ба худ ислоҳ кунад.
#
# *** ЧАРО ТАНҲО ДАР РОҲИ ЗИНДА ***
#
# Барои базаи ЗУДГУЗАРИ санҷишӣ ин фармон маъно надорад: Django ба базаи КОРӢ
# пайваст аст ва индекси базаи дигарро аз нав сохта наметавонад. Барои он ҷо
# скрипт фармони ДАҚИҚРО чоп мекунад, то оператор онро аз ёд наёбад.
#
# Иҷро бехатар ва такроршаванда аст: кафолат дар сатҳи БАЗА аст
# (`UniqueConstraint(company, kind, object_id)` + `update_or_create`), ва дар
# иҷрои зинда `177 -> run 1 -> 177 -> run 2 -> 177` чен шудааст.
if [ "$SKIP_INDEX_REBUILD" -eq 1 ]; then
    warn "индекси ҳуҷҷат аз нав сохта НАШУД (--skip-index-rebuild)"
elif [ "$TARGET_DB" = "$PG_DB" ]; then
    printf 'индекси ҷустуҷӯи ҳуҷҷат аз нав сохта мешавад…\n' >&2
    if dc exec -T backend python manage.py rebuild_document_index; then
        ok "индекси ҷустуҷӯи ҳуҷҷат аз нав сохта шуд"
    else
        # Хомӯш нагузаштан: барқарорсозии бе индекс системаи КОРКУНАНДА
        # медиҳад, ки дар он ҷустуҷӯи ҳуҷҷат хомӯшона холӣ аст — маҳз ҳамон
        # ҳолате, ки оператор онро то шикояти корбар намебинад.
        die "rebuild_document_index ноком шуд — ҷустуҷӯи ҳуҷҷат НОПУРРА аст.
      Онро дастӣ иҷро кунед:
        docker compose exec -T backend python manage.py rebuild_document_index"
    fi
else
    warn "базаи '$TARGET_DB' санҷишӣ аст — индекси ҳуҷҷат даст нахӯрд."
    printf '      Пас аз ба кор андохтани ин база ҲАТМАН иҷро кунед:\n' >&2
    printf '        docker compose exec -T backend python manage.py rebuild_document_index\n' >&2
fi

printf 'RESTORE OK  db=%s tables=%s rows=%s seconds=%s\n' "$TARGET_DB" "$TABLES" "$ROWS" "$RESTORE_SEC"
exit 0
