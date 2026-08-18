"""Посбони статикӣ: PII набояд ба МАТНИ паёми лог афтад.

*** МАСЪАЛАЕ, КИ ИН ТЕСТ МЕБАНДАД ***

`JsonLogFormatter` рӯйхати сафеди сахт дорад — вале ТАНҲО барои `extra`.
Матни худи паём (`record.getMessage()`) ҳеҷ филтр надорад ва як сатри

    log.info("password reset for %s", user.email)

почтаро рост ба журнал мебарорад. Ҳеҷ тест инро намедид.

*** ЧАРО ТЕСТ, ВА НА ТАНҲО RUFF ***

`G004` (дар `pyproject.toml` фаъол шуд) f-string-и логро мегирад, вале
шакли ТАВСИЯШУДАи `%s` бо аргумент — не; аз нигоҳи ruff он маҳз шакли
дуруст аст. Холигӣ ҳамон ҷо мемонд. Ин тест ҳамон холигиро мебандад: он ба
НОМИ аргумент нигоҳ мекунад, на ба шакли форматкунӣ.

*** ЧАРО AST, НА REGEX ***

Regex-и `log\\.info\\(.*email` ҳам паёми чандсатриро гум мекунад, ҳам
калимаи `email` -ро дар эзоҳ ва матни оддӣ пайдо карда, огоҳии дурӯғ медиҳад.
AST маҳз аргументи ВОҚЕИИ даъватро мебинад.
"""

from __future__ import annotations

import ast
from pathlib import Path

import pytest

import apps

pytestmark = [pytest.mark.security]

APPS_ROOT = Path(apps.__file__).resolve().parent

#: Методҳои сатҳи лог. `log` низ дохил аст (`logger.log(level, msg, ...)`).
_LOG_METHODS = frozenset(
    {"debug", "info", "warning", "warn", "error", "exception", "critical", "log"}
)

#: Объекте, ки даъват аз он логгер ҳисоб мешавад. Танҳо номҳои маъмулӣ —
#: ҳадафи тест пайдо кардани намунаи хатарнок аст, на аудити тамом.
_LOGGER_NAMES = frozenset({"log", "logger", "logging", "access_log", "LOG", "LOGGER"})

#: Реша(ҳо)и номи тағйирёбандае, ки маънои PII доранд. Муқоиса аз рӯи
#: ДОХИЛШАВӢ меравад, бинобар ин `user_email`, `contact_phone` ва
#: `raw_password` низ гирифта мешаванд.
_PII_TOKENS = (
    "email",
    "phone",
    "password",
    "passwd",
    "secret",
    "otp_code",
    "full_name",
    "first_name",
    "last_name",
    "display_name",
    "passport",
)


def _identifier(node: ast.AST) -> str:
    """`user.email` → `"user.email"`, `email` → `"email"`, вагарна `""`."""
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        return f"{_identifier(node.value)}.{node.attr}".lstrip(".")
    return ""


def _is_logger_call(node: ast.Call) -> bool:
    func = node.func
    if not isinstance(func, ast.Attribute) or func.attr not in _LOG_METHODS:
        return False
    root = _identifier(func.value).split(".")[-1]
    return root in _LOGGER_NAMES


def _pii_names_in(node: ast.AST) -> list[str]:
    """Ҳар идентификатори PII-номро дар зердарахт бармегардонад."""
    found: list[str] = []
    for child in ast.walk(node):
        if isinstance(child, (ast.Name, ast.Attribute)):
            name = _identifier(child)
            if any(token in name.lower() for token in _PII_TOKENS):
                found.append(name)
    return found


def _violations_in(path: Path) -> list[str]:
    try:
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    except SyntaxError:  # pragma: no cover — файли вайрон масъалаи ин тест нест
        return []
    problems: list[str] = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call) or not _is_logger_call(node):
            continue
        # Аргументҳои МАТН: онҳо ба `record.getMessage()` мераванд ва ҳеҷ
        # филтр надоранд. `extra=` ин ҷо санҷида НАМЕШАВАД — онро рӯйхати
        # сафеди `JsonLogFormatter` аллакай муҳофизат мекунад.
        args = ast.Module(body=[ast.Expr(a) for a in node.args], type_ignores=[])
        for name in _pii_names_in(args):
            problems.append(f"{_label(path)}:{node.lineno} → {name}")
    return problems


def _label(path: Path) -> str:
    """Роҳи хондашаванда; файли `tmp_path`-и тест берун аз `apps/` аст."""
    try:
        return str(path.relative_to(APPS_ROOT.parent))
    except ValueError:
        return path.name


def test_no_pii_named_values_in_log_messages():
    """Ҳеҷ даъвати лог набояд қимати PII-номро ба МАТНи паём диҳад."""
    violations: list[str] = []
    for path in sorted(APPS_ROOT.rglob("*.py")):
        if "migrations" in path.parts or "tests" in path.parts:
            continue
        violations.extend(_violations_in(path))
    assert not violations, "PII дар матни паёми лог:\n" + "\n".join(violations)


def test_guard_actually_detects_a_violation(tmp_path):
    """Худи посбон бояд намунаи хатарнокро бигирад.

    Бе ин тест «сифр вайронӣ» метавонад маънои «санҷиш хароб аст»-ро дошта
    бошад — ҳамон ваъдаи дурӯғе, ки ин фаза манъ мекунад.
    """
    sample = tmp_path / "bad.py"
    sample.write_text(
        "import logging\n"
        "log = logging.getLogger(__name__)\n"
        "def f(user):\n"
        "    log.info('reset for %s', user.email)\n",
        encoding="utf-8",
    )
    assert _violations_in(sample)
