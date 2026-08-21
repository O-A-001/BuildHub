"""Қоидаҳои таъиноти нақши лоиҳа — ЯГОНА ҷои навишт ба `ConstructionRoleAssignment`.

*** ЧАРО МАНТИҚ ДАР VIEW НЕСТ ***

Ҳамон сабабе, ки дар ``services_location`` навишта шудааст: ба ин ҷадвал
ҳоло на танҳо API, балки ``seed_executive`` низ менависад, ва фардо
онбординги ширкат ва import-и кормандон низ хоҳанд навишт. Агар идемпотентӣ
ва сатри аудит дар view мемонданд, ҳар роҳи дигар онҳоро гум мекард.
"""

from __future__ import annotations

from typing import Any

from django.db import transaction

from apps.audit import services as audit

from .models import ConstructionRoleAssignment

#: Навъи объект дар журнали аудит. Реестр —
#: ``apps/audit/actions.py`` (модули ``construction``), матни се забон —
#: ``frontend/packages/i18n/src/audit/objects.ts``.
ENTITY = "construction_role_assignment"


def _label(assignment: ConstructionRoleAssignment) -> str:
    """Матни хондашаванда барои журнал: «Лоиҳа · нақш · корбар».

    Журнал ID-и хом нишон медиҳад ва пас аз ҳазфи сатр ҳеҷ роҳи фаҳмидани
    «кӣ аз кадом лоиҳа бароварда шуд» намемонад — маҳз он лаҳза, ки касе
    журналро мехонад.
    """
    user = getattr(assignment, "user", None)
    project = getattr(assignment, "project", None)
    who = getattr(user, "email", "") or str(assignment.user_id)
    where = getattr(project, "code", "") or str(assignment.project_id)
    return f"{where} · {assignment.role} · {who}"[:255]


def _values(assignment: ConstructionRoleAssignment) -> dict[str, Any]:
    return {
        "project": str(assignment.project_id),
        "user": str(assignment.user_id),
        "role": assignment.role,
        "is_primary": assignment.is_primary,
        "location": str(assignment.location_id) if assignment.location_id else None,
    }


def _demote_current_primary(
    company_id: Any,
    project_id: Any,
    role: str,
    *,
    keep: Any = None,
    actor: Any = None,
) -> None:
    """Дар як лоиҳа барои ҳар нақш танҳо ЯК масъули асосӣ (``uq_construction_role_primary``).

    Бе ин қадам дархости дуюми ``is_primary=true`` ба ``IntegrityError`` —
    яъне **500** — мебурд, дар ҳоле ки корбар танҳо мехост масъулро ИВАЗ
    кунад. Маҳдудияти базавӣ дар ҷои худ мемонад; ин ҷо роҳи қонунии
    расидан ба он ҳолат дода мешавад.
    """
    rows = ConstructionRoleAssignment.objects.for_company_id(company_id).filter(
        project_id=project_id, role=role, is_primary=True
    )
    if keep is not None:
        rows = rows.exclude(pk=keep)
    for row in rows:
        row.is_primary = False
        row.updated_by = actor
        row.row_version += 1
        row.save(update_fields=["is_primary", "updated_by", "row_version", "updated_at"])


def assign_role(
    company: Any,
    project: Any,
    user: Any,
    role: str,
    *,
    location: Any = None,
    is_primary: bool = False,
    actor: Any = None,
    request: Any = None,
) -> tuple[ConstructionRoleAssignment, bool]:
    """Таъинотро месозад (ё сатри мавҷударо бармегардонад).

    ИДЕМПОТЕНТ: калиди корӣ ҳамон ҷуфти ``uq_construction_role_unique``
    (``project`` + ``user`` + ``role``, танҳо сатрҳои нест-накарда) аст.
    Дархости такрорӣ сатри дуюм НАМЕСОЗАД ва ``created=False`` медиҳад —
    вагарна ду сатри якхела ҳамон як доираро медоданд ва бардоштани яке аз
    онҳо «дастрасӣ ҳанӯз ҳаст»-и хомӯш мемонд.

    Бармегардонад ``(таъинот, сохта_шуд)``.
    """
    with transaction.atomic():
        if is_primary:
            _demote_current_primary(company.pk, project.pk, role, actor=actor)
        assignment, created = ConstructionRoleAssignment.objects.get_or_create(
            company=company,
            project=project,
            user=user,
            role=role,
            defaults={
                "location": location,
                "is_primary": is_primary,
                "created_by": actor,
                "updated_by": actor,
            },
        )
    if created:
        audit.record(
            f"{ENTITY}.created",
            company=company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=assignment.pk,
            entity_label=_label(assignment),
            new_values=_values(assignment),
            # `notice`, на `info`: ин сатр ба корбар доираи ЛОИҲА медиҳад —
            # ҳамон дараҷаи `role.assigned`-и `memberships`.
            severity="notice",
            request=request,
        )
    return assignment, created


def update_role(
    assignment: ConstructionRoleAssignment,
    *,
    role: str | None = None,
    is_primary: bool | None = None,
    actor: Any = None,
    request: Any = None,
) -> ConstructionRoleAssignment:
    """Нақш (ва/ё нишони «масъули асосӣ»)-и таъиноти мавҷударо иваз мекунад."""
    before = _values(assignment)
    new_role = role or assignment.role
    new_primary = assignment.is_primary if is_primary is None else is_primary
    with transaction.atomic():
        if new_primary:
            _demote_current_primary(
                assignment.company_id,
                assignment.project_id,
                new_role,
                keep=assignment.pk,
                actor=actor,
            )
        assignment.role = new_role
        assignment.is_primary = new_primary
        assignment.updated_by = actor
        assignment.row_version += 1
        assignment.save(
            update_fields=["role", "is_primary", "updated_by", "row_version", "updated_at"]
        )
    audit.record(
        f"{ENTITY}.updated",
        company=assignment.company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=assignment.pk,
        entity_label=_label(assignment),
        old_values=before,
        new_values=_values(assignment),
        severity="notice",
        request=request,
    )
    return assignment


def remove_assignment(
    assignment: ConstructionRoleAssignment,
    *,
    actor: Any = None,
    request: Any = None,
) -> None:
    """Таъинотро мебардорад (soft-delete).

    ``severity="warning"``: бардоштани таъинот дастрасии корбарро ба тамоми
    маълумоти лоиҳа қатъ мекунад ва маҳз ҳамин сатр ба саволи «чаро ӯ дигар
    ҳеҷ чиз намебинад» ҷавоб медиҳад.
    """
    values = _values(assignment)
    label = _label(assignment)
    assignment.soft_delete(by=actor)
    audit.record(
        f"{ENTITY}.removed",
        company=assignment.company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=assignment.pk,
        entity_label=label,
        old_values=values,
        severity="warning",
        request=request,
    )
