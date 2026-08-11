"""Ҳисоби ҳолати ҳадафи KPI (§14) — ЯГОНА ҷои ин мантиқ дар система.

*** ЧАРО ИН МАНТИҚ ДАР BACKEND АСТ ***

Ранги «сабз/зард/сурх» дар назди роҳбар қарори бизнес аст, на оройиш. Агар
frontend онро такрор кунад, ду ҳисобкунак пайдо мешавад ва рӯзе рақами як хел
дар мобил зард ва дар веб сабз мешавад. Бинобар ин API ҳолати ТАЙЁРро
бармегардонад ва frontend танҳо рангро ба ҳолат мутобиқ мекунад.

Қоидаҳо (§14)
-------------
Ҳолат аз ЧИҲАТИ реестр (``KPIDefinition.direction``) вобаста аст, на аз худи
рақам. Барои ҳар ҷиҳат мантиқ гуногун аст ва маҳз ҳамин ҷадвал қарордоди
оммавист:

``higher_is_better`` (масалан ``sales.win_rate``) — ҳадҳо ПОИНТАР аз ҳадафанд
    (``critical <= warning <= target``):
    * ``value < critical_threshold`` → ``critical``
    * ``value < warning_threshold`` → ``warning``
    * ``value >= target_value`` → ``good``
    * вагарна (поинтар аз ҳадаф, вале ҳадди огоҳӣ гузошта нашуда) → ``warning``

``lower_is_better`` (масалан ``construction.tasks_overdue``) — оинаи дақиқи
    боло, ҳадҳо БОЛОТАР аз ҳадафанд (``target <= warning <= critical``):
    * ``value > critical_threshold`` → ``critical``
    * ``value > warning_threshold`` → ``warning``
    * ``value <= target_value`` → ``good``
    * вагарна → ``warning``

``target_range`` (масалан ``finance.budget_utilization``) — ҳам камӣ ва ҳам
    зиёдӣ бад аст. Ин ҷо ҳадҳо на сарҳади мутлақ, балки ИНҲИРОФИ ИҶОЗАТДОДА аз
    ҳадафанд (``|value - target|``):
    * ``|value - target| > critical_threshold`` → ``critical``
    * ``|value - target| > warning_threshold`` → ``warning``
    * вагарна → ``good``
    Агар ҳеҷ як ҳадд гузошта нашуда бошад, инҳироф умуман иҷозат дода
    намешавад: ``value == target`` → ``good``, вагарна ``warning``.

``informational`` (масалан ``warehouse.stock_value``) — ҲАМЕША ``no_target``.
    Ба чунин KPI ҳадаф умуман гузошта намешавад: сатри ``ExecutiveKPITarget``
    бо коди маълумотӣ ҳангоми валидатсия бо ``KPI_TARGET_INVALID`` рад
    мешавад (``validate_target_payload``). Ин ҷо санҷиш такрор мешавад, то
    маълумоти кӯҳнаи база (масалан пас аз тағйири ҷиҳат дар реестр) низ
    ҳолати бемаъно насозад.

Ҳолати ``no_target`` боз дар се ҳолат бармегардад: ҳадаф нест, ``target_value``
холист, ё худи ҚИМАТ ҳанӯз ҳисоб нашудааст (``value is None``). Дар ҳамаи ин
се ҳолат ранг додан дурӯғ мебуд.
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation
from typing import Any, Final

from apps.common import exceptions as err

from .kpi_registry import KPI_REGISTRY, KPIDirection

__all__ = [
    "STATUS_CRITICAL",
    "STATUS_GOOD",
    "STATUS_NO_TARGET",
    "STATUS_VALUES",
    "STATUS_WARNING",
    "resolve_target",
    "target_status",
    "validate_target_payload",
]

STATUS_GOOD: Final = "good"
STATUS_WARNING: Final = "warning"
STATUS_CRITICAL: Final = "critical"
STATUS_NO_TARGET: Final = "no_target"

#: Ҳамаи қиматҳои имконпазир — frontend аз ҳамин рӯйхат харитаи ранг месозад.
STATUS_VALUES: Final[tuple[str, ...]] = (
    STATUS_GOOD,
    STATUS_WARNING,
    STATUS_CRITICAL,
    STATUS_NO_TARGET,
)


def _as_decimal(value: Any) -> Decimal | None:
    """Қиматро ба ``Decimal`` меорад; чизи ҳисобнашаванда → ``None``.

    ``bool`` ошкоро рад мешавад: дар Python ``True`` як навъи ``int`` аст ва
    бе ин санҷиш «ҳа» ба ҳадафи ``1`` баробар мешуд.
    """
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, Decimal):
        return value
    try:
        return Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        return None


def target_status(
    *,
    kpi_code: str,
    value: Decimal | None,
    target: Any | None,
) -> str:
    """Ҳолати KPI-ро нисбат ба ҳадаф ҳисоб мекунад — ниг. ҷадвали docstring-и модул.

    ``target`` сатри ``ExecutiveKPITarget`` аст (навъ ҳамчун ``Any`` эълон
    шудааст, то ин модул ба ORM вобастагии сахт надошта бошад ва дар тест бо
    объекти оддӣ низ санҷида шавад).

    Бармегардонад: ``"good" | "warning" | "critical" | "no_target"``.
    """
    definition = KPI_REGISTRY.get(kpi_code)
    if definition is None:
        # Коди бегона — ҳеҷ ҷиҳат надорад, пас ҳеҷ ҳолат ҳам надорад.
        return STATUS_NO_TARGET
    if definition.direction == KPIDirection.INFORMATIONAL:
        return STATUS_NO_TARGET
    if target is None:
        return STATUS_NO_TARGET

    current = _as_decimal(value)
    goal = _as_decimal(getattr(target, "target_value", None))
    warning = _as_decimal(getattr(target, "warning_threshold", None))
    critical = _as_decimal(getattr(target, "critical_threshold", None))
    if current is None or goal is None:
        return STATUS_NO_TARGET

    if definition.direction == KPIDirection.HIGHER_IS_BETTER:
        if critical is not None and current < critical:
            return STATUS_CRITICAL
        if warning is not None and current < warning:
            return STATUS_WARNING
        if current >= goal:
            return STATUS_GOOD
        return STATUS_WARNING

    if definition.direction == KPIDirection.LOWER_IS_BETTER:
        if critical is not None and current > critical:
            return STATUS_CRITICAL
        if warning is not None and current > warning:
            return STATUS_WARNING
        if current <= goal:
            return STATUS_GOOD
        return STATUS_WARNING

    # target_range: ҳадҳо ИНҲИРОФИ иҷозатдодаанд, на сарҳади мутлақ.
    deviation = abs(current - goal)
    if critical is not None and deviation > critical:
        return STATUS_CRITICAL
    if warning is not None and deviation > warning:
        return STATUS_WARNING
    if warning is None and critical is None:
        return STATUS_GOOD if deviation == 0 else STATUS_WARNING
    return STATUS_GOOD


def resolve_target(company, kpi_code: str, *, project=None, on_date=None):
    """Ҳадафи АМАЛКУНАНДАи як KPI-ро меёбад (ё ``None``).

    Зинанизом: ҳадафи ЛОИҲА аз ҳадафи ШИРКАТ болотар аст. Яъне агар барои
    ҳамон KPI ҳам сатри лоиҳавӣ ва ҳам сатри умумӣ бошад, сатри лоиҳавӣ
    ғолиб меояд — вагарна ҳадафи умумии ширкат ҳадафи мушаххаси лоиҳаро
    хомӯшона бекор мекард.

    Давра: ``effective_from <= on_date`` ва (``effective_to IS NULL`` ё
    ``effective_to >= on_date``). Дар байни якчанд сатри мувофиқ навтарин
    (``-effective_from``) гирифта мешавад — ҳадафи бознигаришуда ҳамеша
    болотар аст.

    ``on_date`` дода нашуда бошад — санаи ИМРӮЗАИ ширкат (``timezone``-и
    лоиҳа дар ин мавҷ ҳанӯз ҷудо нест, бинобар ин ``timezone.localdate()``).
    """
    from django.db.models import Q
    from django.utils import timezone

    from .models_foundation import ExecutiveKPITarget

    if on_date is None:
        on_date = timezone.localdate()

    rows = (
        ExecutiveKPITarget.objects.for_company(company)
        .filter(kpi_code=kpi_code, effective_from__lte=on_date)
        .filter(Q(effective_to__isnull=True) | Q(effective_to__gte=on_date))
    )
    if project is not None:
        specific = rows.filter(project=project).order_by("-effective_from", "-created_at").first()
        if specific is not None:
            return specific
    return rows.filter(project__isnull=True).order_by("-effective_from", "-created_at").first()


def validate_target_payload(kpi_code: str, *, direction: str | None = None) -> None:
    """Дарвозаи ЯГОНАИ «оё ба ин KPI умуман ҳадаф гузоштан мумкин аст».

    Ду хатои ҷудо:

    * коди бегона → ``KPI_NOT_FOUND`` (404) — реестр чунин KPI надорад;
    * KPI-и ``informational`` → ``KPI_TARGET_INVALID`` (422) — KPI ҳаст, вале
      ҳадаф барои он маъно надорад (ниг. docstring-и модул).

    ``direction`` танҳо барои тест аст: он имкон медиҳад мантиқ бе реестр
    санҷида шавад.
    """
    definition = KPI_REGISTRY.get(kpi_code)
    if definition is None:
        raise err.KPINotFound(details={"kpi_code": kpi_code})
    actual = direction or definition.direction
    if actual == KPIDirection.INFORMATIONAL:
        raise err.KPITargetInvalid(
            "Ба KPI-и маълумотӣ ҳадаф гузоштан мумкин нест.",
            details={"kpi_code": kpi_code, "direction": actual},
        )
