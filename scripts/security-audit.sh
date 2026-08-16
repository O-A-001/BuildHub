#!/usr/bin/env bash
# =============================================================================
# Аудити такроршавандаи вобастагиҳо (Phase 18.7)
# =============================================================================
# ЧАРО ИН СКРИПТ ЛОЗИМ АСТ:
#   Версияҳо дар requirements/*.txt ва package-lock.json pin шудаанд ва
#   худ ба худ навсозӣ намешаванд. Бе санҷиши МУНТАЗАМ як CVE-и нав метавонад
#   моҳҳо ноаён монад. Ин скрипт ду сканери расмиро дар муҳити ВОҚЕИИ иҷро
#   (контейнер) медавонад ва хулосаро чоп мекунад.
#
#   * pip-audit  — вобастагиҳои Python дар контейнери `backend` (rebuild НЕСТ,
#     танҳо насби муваққатии худи pip-audit).
#   * npm audit  — вобастагиҳои JS дар `frontend/` (танҳо prod бо --omit=dev).
#
# ГИТХАБ ACTIONS/CI СОХТА НАМЕШАВАД (талаби ошкори корфармо). Онро дастӣ ё
# тавассути `make audit` пеш аз ҳар релиз давонед.
#
# ИСТИФОДА:
#   scripts/security-audit.sh            # ҳар ду сканер
#   scripts/security-audit.sh --python   # танҳо pip-audit
#   scripts/security-audit.sh --node     # танҳо npm audit
#   scripts/security-audit.sh --json OUT # натиҷаро JSON-и мошинхон нависед
#
# Коди баромад: 0 = ягон осебпазирӣ, 1 = осебпазирӣ ёфт шуд, 2 = хатои иҷро.
# =============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
RUN_PY=1
RUN_NODE=1
JSON_DIR=""

while [ $# -gt 0 ]; do
  case "$1" in
    --python) RUN_NODE=0 ;;
    --node) RUN_PY=0 ;;
    --json) JSON_DIR="${2:?--json ба папкаи натиҷа ниёз дорад}"; shift ;;
    -h|--help) sed -n '2,30p' "$0"; exit 0 ;;
    *) echo "Аргументи номаълум: $1" >&2; exit 2 ;;
  esac
  shift
done

[ -n "$JSON_DIR" ] && mkdir -p "$JSON_DIR"

found=0

hr() { printf '=%.0s' {1..78}; echo; }

# ---------------------------------------------------------------------------
# Python — pip-audit дар контейнери backend
# ---------------------------------------------------------------------------
if [ "$RUN_PY" = "1" ]; then
  hr; echo "pip-audit — вобастагиҳои Python (контейнери backend)"; hr
  if ! docker compose ps backend --status running >/dev/null 2>&1; then
    echo "ХАТО: контейнери 'backend' кор намекунад. Аввал \`make up\` кунед." >&2
    exit 2
  fi
  # pip-audit-ро танҳо агар набошад насб мекунем — rebuild НЕСТ.
  docker compose exec -T --user root backend sh -c \
    'command -v pip-audit >/dev/null 2>&1 || pip install --quiet pip-audit'
  if [ -n "$JSON_DIR" ]; then
    docker compose exec -T --user root backend pip-audit --progress-spinner=off -f json \
      > "$JSON_DIR/pip-audit.json" || found=1
    docker compose exec -T --user root backend pip-audit --progress-spinner=off || found=1
  else
    docker compose exec -T --user root backend pip-audit --progress-spinner=off || found=1
  fi
fi

# ---------------------------------------------------------------------------
# Node — npm audit (танҳо prod)
# ---------------------------------------------------------------------------
if [ "$RUN_NODE" = "1" ]; then
  hr; echo "npm audit --omit=dev — вобастагиҳои prod-и frontend"; hr
  if [ -n "$JSON_DIR" ]; then
    ( cd "$ROOT/frontend" && npm audit --omit=dev --json > "$JSON_DIR/npm-audit.json" ) || found=1
  fi
  ( cd "$ROOT/frontend" && npm audit --omit=dev ) || found=1
fi

hr
if [ "$found" = "1" ]; then
  echo "НАТИҶА: осебпазирӣ ёфт шуд — боло нигаред ва docs/PHASE_18_SECURITY_AUDIT_TJ.md-ро нав кунед."
else
  echo "НАТИҶА: ягон осебпазирии маълум ёфт нашуд."
fi
exit "$found"
