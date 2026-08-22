"""Гузариши ҳолати лоиҳа — матритса, санҷиш ва навишти қулфшуда.

*** ЧАРО ГУЗАРИШИ ОШКОР, НА МАЙДОНИ ОДДИИ ``status`` ***

`status` дар `ProjectWriteSerializer` набуд ва `PATCH {"status": "active"}`
**200** бармегардонд, дар ҳоле ки ҳолат ҳамон `draft` мемонад — DRF майдони
номаълумро хомӯшона мепартояд. Ҳамин камбудӣ панҷ ҳолати аз ҳафтро дастнорас
мекард ва корбар «муваффақият»-и дурӯғин медид.

Ду роҳи ислоҳ буд: `status`-ро ба serializer илова кардан, ё гузариши ошкор.
Гузариши ошкор интихоб шуд, зеро ҳамаи доменҳои дигари ҳамин repo маҳз ҳамин
намунаро доранд — `Unit` (`properties/services.change_unit_status`), `Lead`,
`DailySiteReport`, `ProgressUpdate`, `Inspection`, `ConstructionTask`. Майдони
хом матритсаи гузаришро ҷои худ намегузошт: `draft -> completed` ва
`cancelled -> active` бе ягон монеа менавиштанд, ва `archived` бе `archived_at`
навишта мешуд — яъне сатр аз рӯйхат нопадид намешуд.

*** ЧАРО ``archived`` ДАР МАТРИТСА НЕСТ ***

`archived` се майдонро якҷо тағйир медиҳад (`status`, `archived_at`,
`is_active`) ва `ProjectViewSet.archive/restore` аллакай маҳз инро мекунад.
Роҳи дуюм ба ҳамон ҳолат ду манбаи ҳақиқат месохт ва `archived_at`-и холӣ
мемонд.

*** ЧАРО ҶАДВАЛИ ТАЪРИХ НЕСТ ***

`Unit` `UnitStatusHistory` дорад, вале `Project` надорад ва
`archive`/`restore`-и мавҷуда низ танҳо ба `audit` менависанд. Ҷадвали нав
муҳоҷират мехост ва ду манбаи ҳақиқат месохт; бинобар ин гузариш ҳамон
роҳи `audit.record`-и `archive`-ро мегирад (`project.status_changed`).
"""

from __future__ import annotations

from typing import Any

from django.db import transaction

from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from .models import Project

#: Иҷозати заминавии ҳар гузариш — ҳамон коде, ки `partial_update` мехоҳад.
CHANGE_STATUS_PERMISSION = "project.update"

#: Матритсаи гузариш. `archived` қасдан НЕСТ — ниг. docstring-и модул.
_TRANSITIONS: dict[str, frozenset[str]] = {
    Project.Status.DRAFT: frozenset(
        {Project.Status.PLANNED, Project.Status.ACTIVE, Project.Status.CANCELLED}
    ),
    Project.Status.PLANNED: frozenset(
        {
            Project.Status.ACTIVE,
            Project.Status.PAUSED,
            Project.Status.DRAFT,
            Project.Status.CANCELLED,
        }
    ),
    Project.Status.ACTIVE: frozenset(
        {Project.Status.PAUSED, Project.Status.COMPLETED, Project.Status.CANCELLED}
    ),
    Project.Status.PAUSED: frozenset({Project.Status.ACTIVE, Project.Status.CANCELLED}),
    # Кушодани дубораи лоиҳаи анҷомёфта — танҳо бо сабаб.
    Project.Status.COMPLETED: frozenset({Project.Status.ACTIVE}),
    # Барқарорсозии лоиҳаи бекоршуда ҳамеша аз `draft` сар мешавад.
    Project.Status.CANCELLED: frozenset({Project.Status.DRAFT}),
    Project.Status.ARCHIVED: frozenset(),
}

#: Гузаришҳое, ки бе сабаб маъно надоранд: таваққуф, бекоркунӣ ва ҳар
#: баргаштан ба қафо. «Чаро лоиҳа истод?» саволест, ки ҳатман ҷавоб мехоҳад.
_REASON_REQUIRED: frozenset[tuple[str, str]] = frozenset(
    {
        (Project.Status.DRAFT, Project.Status.CANCELLED),
        (Project.Status.PLANNED, Project.Status.CANCELLED),
        (Project.Status.ACTIVE, Project.Status.CANCELLED),
        (Project.Status.PAUSED, Project.Status.CANCELLED),
        (Project.Status.PLANNED, Project.Status.PAUSED),
        (Project.Status.ACTIVE, Project.Status.PAUSED),
        (Project.Status.PLANNED, Project.Status.DRAFT),
        (Project.Status.COMPLETED, Project.Status.ACTIVE),
        (Project.Status.CANCELLED, Project.Status.DRAFT),
    }
)


def allowed_status_targets(current: str) -> set[str]:
    """Ҳолатҳое, ки аз ҳолати ҷорӣ бо гузариши оддӣ дастрасанд."""
    return set(_TRANSITIONS.get(current, frozenset()))


def transition_requires_reason(from_status: str, to_status: str) -> bool:
    """Оё ин гузариш сабаби ҳатмӣ мехоҳад?"""
    return (from_status, to_status) in _REASON_REQUIRED


def transition_extra_permission(to_status: str) -> str | None:
    """Иҷозати иловагӣ (ё ``None``).

    Бекор кардани лоиҳа таъсири ҳамон дараҷаи бойгонӣ дорад, бинобар ин
    ҳамон иҷозати `high`-и мавҷударо мехоҳад — коди нави иҷозат сохта
    НАМЕШАВАД, то реестри иҷозатҳо ва seed-и нақшҳо даст нахӯранд.
    """
    if to_status == Project.Status.CANCELLED:
        return "project.archive"
    return None


def allowed_transitions_detail(current: str) -> list[dict[str, Any]]:
    """Барои API: гузаришҳои дастрас бо талаботи сабаб/иҷозат."""
    return sorted(
        (
            {
                "to_status": target,
                "requires_reason": transition_requires_reason(current, target),
                "required_permission": transition_extra_permission(target)
                or CHANGE_STATUS_PERMISSION,
            }
            for target in allowed_status_targets(current)
        ),
        key=lambda item: str(item["to_status"]),
    )


def assert_status_not_in_payload(initial_data: Any, *, action_url: str) -> None:
    """`status` дар `PATCH`/`POST`-и оддӣ — хатои ОШКОР, на партофтани хомӯш.

    Пеш аз ин дархост 200 бармегашт ва ҳеҷ чиз тағйир намеёфт. Ҳоло клиент
    маҳз мефаҳмад, ки кадом роҳро истифода барад.
    """
    if not hasattr(initial_data, "__contains__"):
        return
    if "status" not in initial_data:
        return
    raise err.ValidationError(
        "`status` бо навсозии оддӣ тағйир намеёбад.",
        details={"field": "status", "use_action": action_url},
    )


def change_project_status(
    project: Project,
    *,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    has_permission=None,
) -> Project:
    """Ҳолати лоиҳаро бо санҷиши version ва қулфи сатр тағйир медиҳад.

    Тартиб ҳамон тартиби `change_unit_status` аст: қулф -> version ->
    матритса -> иҷозати иловагӣ -> сабаб -> навишт. Ҳамааш дар як
    transaction, бинобар ин ду дархости ҳамзамон ҳарду муваффақ шуда
    наметавонанд.
    """
    with transaction.atomic():
        locked = lock_and_check(
            Project,
            pk=project.pk,
            company=project.company,
            expected_version=expected_version,
            entity_type="project",
        )
        current = locked.status
        if to_status not in allowed_status_targets(current):
            raise err.InvalidStatusTransition(
                details={
                    "from": current,
                    "to": to_status,
                    "allowed": sorted(allowed_status_targets(current)),
                }
            )

        required_permission = transition_extra_permission(to_status)
        if required_permission and not (has_permission and has_permission(required_permission)):
            raise err.PermissionDenied(details={"required_permission": required_permission})

        if transition_requires_reason(current, to_status) and not (reason or "").strip():
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details={"field": "reason", "from": current, "to": to_status},
            )

        locked.status = to_status
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
    return locked
