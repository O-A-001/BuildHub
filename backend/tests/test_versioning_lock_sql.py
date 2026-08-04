"""Гейт: қулфи `lock_and_check` набояд ба outer join бархӯрад.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

Дар PostgreSQL ``SELECT ... FOR UPDATE`` бо тарафи nullable-и outer join
МАНЪ аст::

    FOR UPDATE cannot be applied to the nullable side of an outer join

Ин join-ро худи мо намесозем — Django онро ПИНҲОНӢ илова мекунад: агар
``Meta.ordering`` аз рӯи ХУДИ FK бошад (``"project"``, на ``"project_id"``),
Django ба ҷадвали алоқаманд join мекунад, то аз рӯи ``Meta.ordering``-и ОН
тартиб диҳад. FK-и nullable = LEFT OUTER JOIN.

SQLite ``FOR UPDATE``-ро тамоман нодида мегирад, бинобар ин 4957 тести
маҳаллӣ сабз буданд, дар ҳоле ки endpoint-и тақвим дар PostgreSQL 500
медод. Танҳо гейти PostgreSQL инро гирифт (6 нокомӣ).

Ин тестҳо ҳам хатарро исбот мекунанд (назорати мусбат), ҳам ислоҳро.
"""

from __future__ import annotations

import uuid

import pytest
from django.apps import apps

pytestmark = [pytest.mark.django_db]

OUTER_JOIN = "LEFT OUTER JOIN"


def _sql(queryset) -> str:
    return str(queryset.query).upper()


def _versioned_models() -> list[type]:
    """Ҳамаи моделҳои versioned (онҳое, ки ``row_version`` доранд)."""
    found = []
    for model in apps.get_models():
        if model._meta.abstract or model._meta.proxy:
            continue
        if any(f.name == "row_version" for f in model._meta.fields):
            found.append(model)
    return found


def test_the_hazard_is_real_a_fk_ordering_creates_an_outer_join() -> None:
    """НАЗОРАТИ МУСБАТ: бе тоза кардани тартиб join воқеан пайдо мешавад.

    Агар ин тест рӯзе афтад, маънояш он аст, ки Django рафтори худро иваз
    кардааст ё ``WorkingCalendar.Meta.ordering`` дигар аз рӯи FK нест — он гоҳ
    тести поёнӣ бемаъно мешавад ва бояд аз нав дида шавад.
    """
    from apps.construction.models_schedule import WorkingCalendar

    assert "project" in WorkingCalendar._meta.ordering, "ин тест ба тартиби аз рӯи FK такя мекунад"
    hazardous = WorkingCalendar.objects.all().filter(pk=uuid.uuid4())
    assert OUTER_JOIN in _sql(
        hazardous
    ), "интизор мерафт, ки тартиб аз рӯи FK-и nullable outer join созад"


def test_clearing_the_ordering_removes_the_outer_join() -> None:
    """Ислоҳ: ``order_by()``-и холӣ join-и пинҳониро мебарад."""
    from apps.construction.models_schedule import WorkingCalendar

    locked = WorkingCalendar.objects.all().order_by().filter(pk=uuid.uuid4())
    assert OUTER_JOIN not in _sql(locked)


def test_lock_and_check_builds_a_join_free_query_for_every_versioned_model() -> None:
    """Ҳеҷ модели versioned набояд зери қулф outer join дошта бошад.

    Ин ҷорӯби умумист: моделҳои НАВ низ худкор дохил мешаванд, пас агар касе
    модели versioned-и нав бо ``ordering`` аз рӯи FK-и nullable илова кунад,
    ин гейт сурх мешавад — на гейти PostgreSQL пас аз як соат.
    """
    offenders = []
    for model in _versioned_models():
        queryset = model.objects.all().order_by().filter(pk=uuid.uuid4())
        if OUTER_JOIN in _sql(queryset):
            offenders.append(model._meta.label)
    assert offenders == [], f"моделҳои дорои outer join зери қулф: {offenders}"


def test_lock_and_check_itself_strips_the_ordering() -> None:
    """Худи ``lock_and_check`` набояд ба тартиби модел такя кунад.

    Санҷиши рафторӣ: даъват бо `pk`-и мавҷуднабуда бояд ``NotFound`` диҳад,
    на ``NotSupportedError``. Дар SQLite ин ҳамеша мегузарад; дар PostgreSQL
    маҳз ҳамин ҷо камбудӣ буд.
    """
    from apps.common import exceptions as err
    from apps.common.versioning import lock_and_check
    from apps.construction.models_schedule import WorkingCalendar

    with pytest.raises(err.NotFound):
        lock_and_check(
            WorkingCalendar,
            pk=uuid.uuid4(),
            company=None,
            expected_version=0,
            entity_type="construction.working_calendar",
        )
