"""Optimistic locking-и ҳатмӣ барои ҳамаи mutation-ҳои versioned.

Қоидаи асосӣ: version-и интизориро (``expected_version``) НАБОЯД берун аз
transaction санҷид. Байни санҷиш ва навиштан race имконпазир аст, бинобар ин
ҳар mutation бояд:

1. сатрро бо ``SELECT ... FOR UPDATE`` қулф кунад;
2. ``row_version``-ро бо ҳолати ВОҚЕИИ базаи додаҳо муқоиса кунад;
3. танҳо баъд business validation ва навиштанро иҷро кунад.

Дар SQLite ``select_for_update`` no-op аст (тестҳои маҳаллӣ), дар PostgreSQL
қулфи воқеии сатр мешавад.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any, Literal, overload

from django.db import transaction

from . import exceptions as err
from .protocols import GenericViewProtocol

if TYPE_CHECKING:
    # Дар runtime синфи асосӣ ``object`` мемонад (ниг. ``apps/common/protocols.py``).
    _ViewBase = GenericViewProtocol
else:
    _ViewBase = object

#: Калидҳое, ки клиент метавонад version-и интизориро бо онҳо фиристад.
VERSION_KEYS = ("expected_version", "row_version")


@overload
def parse_expected_version(data: Any, *, required: Literal[True] = ...) -> int: ...


@overload
def parse_expected_version(data: Any, *, required: bool) -> int | None: ...


def parse_expected_version(data: Any, *, required: bool = True) -> int | None:
    """``expected_version``-ро аз payload мехонад ва тафтиш мекунад.

    Барои mutation-ҳо ҳатмист: набудани он 400 ``expected_version_required``,
    қимати ғайри-integer 400 ``invalid_expected_version`` медиҳад. Пештар
    қимати нодуруст хомӯшона нодида гирифта мешуд — яъне қулф умуман кор
    намекард.
    """
    raw = None
    for key in VERSION_KEYS:
        if key in data and data.get(key) not in (None, ""):
            raw = data.get(key)
            break

    if raw is None:
        if required:
            raise err.ExpectedVersionRequired()
        return None

    # bool зернавъи int аст, вале version-и мантиқӣ маъно надорад.
    if isinstance(raw, bool):
        raise err.InvalidExpectedVersion(details={"received": str(raw)})
    try:
        value = int(raw)
    except (TypeError, ValueError) as exc:
        raise err.InvalidExpectedVersion(details={"received": str(raw)}) from exc
    if value < 0:
        raise err.InvalidExpectedVersion(details={"received": str(raw), "reason": "negative"})
    return value


def lock_and_check(model, *, pk, company, expected_version: int, entity_type: str):
    """Сатрро қулф мекунад ва version-ро дар дохили transaction месанҷад.

    Ҳатман дар дохили ``transaction.atomic()`` даъват шавад — вагарна қулф
    фавран озод мешавад ва кафолати ягон нест.
    """
    manager = model.objects
    queryset = manager.for_company(company) if hasattr(manager, "for_company") else manager.all()
    # *** ЧАРО `order_by()`-и ХОЛӢ ***
    # `Meta.ordering` бисёр модели мо аз рӯи FK аст (масалан
    # `["company", "project", "code"]`). Тартиб аз рӯи ХУДИ FK — на
    # `project_id` — Django-ро маҷбур мекунад ба ҷадвали алоқаманд JOIN кунад,
    # то аз рӯи `Meta.ordering`-и ОН тартиб диҳад. Агар FK nullable бошад, ин
    # LEFT OUTER JOIN мешавад, ва PostgreSQL рад мекунад:
    #   FOR UPDATE cannot be applied to the nullable side of an outer join
    # SQLite `FOR UPDATE`-ро тамоман нодида мегирад, бинобар ин ин камбудӣ
    # маҳаллӣ НОАЁН буд ва танҳо гейти PostgreSQL онро гирифт (6 нокомӣ дар
    # `WorkingCalendar`). Ҳангоми филтр аз рӯи `pk` тартиб ҳарчӣ бошад маъно
    # надорад — ҳадди аксар як сатр бармегардад — пас онро тоза мекунем.
    # Ин ҳамаи моделҳои versioned-ро якбора мебандад, на танҳо тақвимро.
    instance = queryset.order_by().select_for_update().filter(pk=pk).first()
    if instance is None:
        raise err.NotFound()
    if instance.row_version != expected_version:
        raise err.StaleVersion(
            entity_type=entity_type,
            entity_id=instance.pk,
            expected=expected_version,
            current=instance.row_version,
        )
    return instance


class LockedVersionMixin(_ViewBase):
    """Барои viewset-ҳо: version-и ҳатмӣ + қулфи сатр дар як ҷо."""

    #: Барои кадом action-ҳо version ҳатмӣ нест (масалан GET-ҳо).
    version_exempt_actions: tuple[str, ...] = ()
    #: Slug-и entity барои audit — синфи ниҳоӣ онро таъин мекунад.
    audit_entity: str

    @overload
    def get_expected_version(self, *, required: Literal[True] = ...) -> int: ...

    @overload
    def get_expected_version(self, *, required: bool) -> int | None: ...

    def get_expected_version(self, *, required: bool = True) -> int | None:
        """Version-и интизориро аз payload мегирад.

        Ҳангоми ``required=True`` (пешфарз) ҳамеша ``int`` бармегардонад —
        набудани калид хатои 400 медиҳад. Ин барои type checker муҳим аст:
        ба ``lock_and_check`` ҳеҷ гоҳ ``None`` намерасад.
        """
        return parse_expected_version(self.request.data, required=required)

    def locked_instance(self, *, expected_version: int | None = None):
        """Объекти ҷориро қулф карда, version-ашро месанҷад.

        Дар дохили ``transaction.atomic()`` истифода шавад.
        """
        if expected_version is None:
            expected_version = self.get_expected_version()
        instance = self.get_object()  # tenant scoping + 404-и cross-tenant
        return lock_and_check(
            type(instance),
            pk=instance.pk,
            company=self.request.company,
            expected_version=expected_version,
            entity_type=self.audit_entity,
        )

    def atomic_locked(self, func, *, expected_version: int | None = None):
        """Amali mutation-ро дар transaction бо сатри қулфшуда иҷро мекунад."""
        if expected_version is None:
            expected_version = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected_version)
            return func(instance)
