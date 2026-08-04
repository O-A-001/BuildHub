"""Қабати хидматии пешрафт, ченкунӣ ва далел (Phase 5.5).

Ин модул ЯГОНА манбаи ҳақиқат барои қоидаҳои домен аст. Serializer танҳо шакли
payload-ро месанҷад ва ба ин ҷо медиҳад — матритсаи гузариш, леджери миқдор ва
сиёсати аз нақша гузаштан ҳеҷ гоҳ дар қабати намоиш такрор намешаванд.

*** ЧАРО ҲАМАИ ГУЗАРИШҲО АЗ ЯК ФУНКСИЯ МЕГУЗАРАНД ***

Ҳар гузариш бояд се коре кунад, ки фаромӯш кардани ҳар яке хатои хомӯш медиҳад:
сатрро қулф кунад ва ``row_version``-ро санҷад, сатри ``ConstructionStatusHistory``
нависад ва audit кунад. Дар Phase 4 маҳз ҳамин се қадам дар шаш ҷои мустақил
такрор шуданд ва дар ду ҷои онҳо таърих гум мешуд. Ин ҷо ``_transition``
ягона аст.

*** ЧАРО ТАСДИҚ ЯК ҶАДВАЛИ ҶУДОГОНА ДОРАД ***

``ConstructionStatusHistory`` мегӯяд «ҳолат аз X ба Y гузашт». Ҳангоми баҳс бо
пудратчӣ саволи аслӣ дигар аст: «шумо КАДОМ рақамро қабул кардед?». Бинобар ин
``ProgressApproval`` фоиз/миқдори маҳз ҳамон лаҳзаро нусхабардорӣ мекунад ва
append-only мемонад.
"""

from __future__ import annotations

import logging
import re
from decimal import Decimal, InvalidOperation
from typing import Any

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.files import services as file_services
from apps.files.models import FileObject

from . import events, notifications
from .models import ConstructionLocation, ConstructionStatusHistory, WorkBreakdownNode
from .models_progress import (
    EFFECTIVE_STATUSES,
    MAX_PERCENT,
    MeasurementUnit,
    ProgressApproval,
    ProgressEvidence,
    ProgressMeasurement,
    ProgressMethod,
    ProgressStatus,
    ProgressUpdate,
)
from .services_rollup import ZERO, clamp_percent, q2, q4

log = logging.getLogger("buildhub.construction")

#: Slug-ҳои entity — ҳам барои audit, ҳам барои ``lock_and_check``, ҳам барои
#: ``ConstructionStatusHistory.entity_type``.
ENTITY_UPDATE = "progress_update"
ENTITY_MEASUREMENT = "progress_measurement"
ENTITY_EVIDENCE = "progress_evidence"

#: Кодҳои иҷозат — манбаъ: ``apps/permissions/constants.py``.
VIEW_PERMISSION = "construction.view"
MANAGE_PERMISSION = "construction.manage"
APPROVE_PERMISSION = "construction.approve"

#: Матритсаи гузариши ЯГОНА барои эълон ва ченкунӣ.
_TRANSITIONS: dict[str, frozenset[str]] = {
    ProgressStatus.DRAFT: frozenset({ProgressStatus.SUBMITTED, ProgressStatus.REJECTED}),
    ProgressStatus.SUBMITTED: frozenset(
        {ProgressStatus.APPROVED, ProgressStatus.REJECTED, ProgressStatus.DRAFT}
    ),
    # Аз тасдиқшуда танҳо бозгардонӣ — ва он ҳатман сатри нав месозад,
    # бинобар ин аз ``transition`` дастрас нест (ниг. ``_assert_transition``).
    ProgressStatus.APPROVED: frozenset({ProgressStatus.REVERSED}),
    ProgressStatus.REJECTED: frozenset({ProgressStatus.DRAFT}),
    ProgressStatus.REVERSED: frozenset(),
}

#: Гузаришҳое, ки сабаби ҳатмӣ мехоҳанд — рад ва бозгардонӣ ҳамеша бояд
#: шарҳ дошта бошанд, вагарна ҳисоботи «чаро кор қабул нашуд» холӣ мемонад.
_REASON_REQUIRED: frozenset[tuple[str, str]] = frozenset(
    {
        (ProgressStatus.DRAFT, ProgressStatus.REJECTED),
        (ProgressStatus.SUBMITTED, ProgressStatus.REJECTED),
        (ProgressStatus.APPROVED, ProgressStatus.REVERSED),
    }
)

#: Ҳолатҳое, ки сатрро тағйирнопазир мекунанд.
IMMUTABLE_STATUSES: frozenset[str] = frozenset({ProgressStatus.APPROVED, ProgressStatus.REVERSED})

#: MIME<->extension барои далел. Ҷадвали ҚАТЪӢ, чун дар CRM: MIME-и рост бо
#: extension-и дурӯғ (ва баръакс) рад мешавад.
_IMAGE_TYPES: dict[str, tuple[str, ...]] = {
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
    "image/webp": (".webp",),
}
_SHEET_TYPES: dict[str, tuple[str, ...]] = {
    "application/pdf": (".pdf",),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": (".xlsx",),
    "application/vnd.ms-excel": (".xls",),
    "text/csv": (".csv",),
}
EVIDENCE_CONTENT_TYPES: dict[str, dict[str, tuple[str, ...]]] = {
    ProgressEvidence.Kind.PHOTO: _IMAGE_TYPES,
    ProgressEvidence.Kind.MEASUREMENT_SHEET: _SHEET_TYPES,
    ProgressEvidence.Kind.DOCUMENT: {**_IMAGE_TYPES, **_SHEET_TYPES},
    ProgressEvidence.Kind.OTHER: {**_IMAGE_TYPES, **_SHEET_TYPES},
}

MAX_EVIDENCE_FILENAME = 128
_CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")
_CHECKSUM_RE = re.compile(r"^[0-9a-fA-F]{32,128}$")


# --- Матритсаи гузариш -------------------------------------------------------
def allowed_status_targets(current: str) -> set[str]:
    """Ҳолатҳои дастрас аз ҳолати ҷорӣ."""
    return set(_TRANSITIONS.get(current, frozenset()))


def transition_requires_reason(from_status: str, to_status: str) -> bool:
    """Оё ин гузариш сабаби ҳатмӣ мехоҳад?"""
    return (from_status, to_status) in _REASON_REQUIRED


def transition_extra_permission(from_status: str, to_status: str) -> str | None:
    """Иҷозати иловагии гузариш (ё ``None``).

    Тасдиқ ва бозгардонӣ аз ``construction.manage`` ҷудо шудаанд — маҳз ҳамин
    ҷудоӣ «худам кор кардам, худам қабул кардам»-ро манъ мекунад.
    """
    if to_status in (ProgressStatus.APPROVED, ProgressStatus.REVERSED):
        return APPROVE_PERMISSION
    return None


def allowed_transitions_detail(current: str) -> list[dict[str, Any]]:
    """Барои API: гузаришҳои дастрас бо талаботи сабаб/иҷозат."""
    return sorted(
        (
            {
                "to_status": target,
                "requires_reason": transition_requires_reason(current, target),
                "required_permission": transition_extra_permission(current, target),
            }
            for target in allowed_status_targets(current)
        ),
        key=lambda item: str(item["to_status"]),
    )


# --- Ёридиҳандаҳои санҷиш ----------------------------------------------------
def to_decimal(value: Any, *, field: str) -> Decimal:
    """Ҳар вуруди рақамиро ба ``Decimal`` табдил медиҳад.

    ``float`` қасдан аз сатр мегузарад: ``Decimal(0.1)`` рақами дақиқи дуӣ
    медиҳад (``0.1000000000000000055…``) ва ҷамъи леджерро ба таври ноаён
    вайрон мекунад.
    """
    if isinstance(value, Decimal):
        return value
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError) as exc:
        raise err.ValidationError("Қимати рақамӣ нодуруст аст.", details={"field": field}) from exc


def validate_percent(value: Any, *, method: str, field: str = "percent") -> Decimal:
    """Фоизро месанҷад ва ба аниқии ягона меорад."""
    percent = q2(to_decimal(value, field=field))
    if percent < ZERO or percent > MAX_PERCENT:
        raise err.ValidationError(
            "Фоиз бояд дар ҳудуди 0..100 бошад.",
            details={"field": field, "received": str(percent)},
        )
    if method == ProgressMethod.MILESTONE and percent not in (ZERO, MAX_PERCENT):
        raise err.ValidationError(
            "Барои усули milestone танҳо 0 ё 100 иҷозат аст.",
            details={"field": field, "received": str(percent)},
        )
    return percent


def resolve_node(*, company, project, wbs_node: Any) -> WorkBreakdownNode:
    """Гиреҳи WBS-ро дар доираи ҳамон company ВА ҳамон лоиҳа тасдиқ мекунад.

    Гиреҳи tenant-и дигар ҳамчун «ёфт нашуд» бармегардад, то мавҷудияти сатри
    ширкати бегона ошкор нашавад.
    """
    node_id = getattr(wbs_node, "pk", wbs_node)
    node = WorkBreakdownNode.objects.for_company(company).filter(pk=node_id).first()
    if node is None:
        raise err.WbsNodeNotFound(details={"wbs_node_id": str(node_id)})
    if node.project_id != project.pk:
        raise err.WbsNodeNotFound(details={"wbs_node_id": str(node_id), "reason": "other_project"})
    return node


def resolve_location(*, company, project, location: Any) -> ConstructionLocation | None:
    """Ҷойгиршавиро месанҷад: ҳамон company ва ҳамон лоиҳа."""
    if location is None:
        return None
    location_id = getattr(location, "pk", location)
    row = ConstructionLocation.objects.for_company(company).filter(pk=location_id).first()
    if row is None or row.project_id != project.pk:
        raise err.ConstructionLocationInvalid(details={"location_id": str(location_id)})
    return row


def _check_permission(has_permission: Any, code: str | None) -> None:
    if code and not (has_permission and has_permission(code)):
        raise err.PermissionDenied(details={"required_permission": code})


def _record_history(
    *,
    instance: Any,
    entity_type: str,
    from_status: str,
    to_status: str,
    reason: str,
    actor,
    metadata: dict[str, Any] | None = None,
) -> ConstructionStatusHistory:
    """Сатри таърих барои ҳар гузариш — бе истисно.

    ``metadata`` барои ҳодисаҳое, ки на танҳо ҳолатро, балки ШАРТИ сатрро иваз
    мекунанд (масалан ивази миқдори нақшавӣ) — то далели «чӣ иваз шуд» дар
    ҳамон сатри таърих бошад, на танҳо дар журнали audit.
    """
    return ConstructionStatusHistory.objects.create(
        company_id=instance.company_id,
        project_id=instance.project_id,
        entity_type=entity_type,
        entity_id=instance.pk,
        from_status=from_status,
        to_status=to_status,
        reason=(reason or "")[:1000],
        changed_by=actor,
        metadata={"row_version": instance.row_version, **(metadata or {})},
    )


def broadcast_progress(company_id: Any, event: str, payload: dict[str, Any] | None = None) -> None:
    """Хабари realtime ба гурӯҳи ширкат — best effort.

    Набудани channel layer ҳеҷ гоҳ дархостро намешиканад: тасдиқи пешрафт
    амали база аст, намоиши зинда бошад қулайӣ.
    """
    try:
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        layer = get_channel_layer()
        if layer is None:
            return
        async_to_sync(layer.group_send)(
            f"company.{company_id}",
            {"type": "construction.event", "payload": {"event": event, **(payload or {})}},
        )
    except Exception:  # pragma: no cover - realtime best effort
        log.debug("construction_broadcast_failed", extra={"event": "construction_broadcast_failed"})


# --- Эълони пешрафт ----------------------------------------------------------
def current_declared_percent(*, company, wbs_node) -> Decimal:
    """Фоизи амалкунандаи гиреҳ — эълони ОХИРИНИ тасдиқшуда."""
    row = (
        ProgressUpdate.objects.for_company(company)
        .filter(wbs_node=wbs_node, status=ProgressStatus.APPROVED)
        .order_by("-approved_at", "-created_at", "-id")
        .values_list("percent", flat=True)
        .first()
    )
    return q2(Decimal(row)) if row is not None else ZERO


def ledger_totals(*, company, wbs_node) -> dict[str, Decimal]:
    """Ҷамъи леджери гиреҳ дар ЯК пурсиш.

    ``approved`` он аст, ки ҷамъбаст истифода мебарад (ниг.
    ``EFFECTIVE_STATUSES``); ``pending`` сатрҳои ҳанӯз тасдиқнашударо ҳам дар бар
    мегирад ва маҳз он барои санҷиши «аз нақша гузашт» истифода мешавад —
    вагарна ду ченкунии интизорӣ ҳарду мегузаштанд ва танҳо ҳангоми тасдиқ
    маълум мешуд, ки ҷамъ аз нақша баланд аст.

    Танҳо ``rejected`` аз ҳарду ҷамъ берун мемонад: сатри радшуда ҳеҷ гоҳ
    таъсир надошт, дар ҳоле ки сатри бозгардонидашуда таъсир ДОШТ ва бо ҷуфти
    манфии худ ботил мешавад.
    """
    approved = ZERO
    pending = ZERO
    planned = ZERO
    rows = (
        ProgressMeasurement.objects.for_company(company)
        .filter(wbs_node=wbs_node)
        .exclude(status=ProgressStatus.REJECTED)
        .order_by("measured_at", "created_at", "id")
        .values_list("status", "increment", "planned_quantity")
    )
    for status, increment, planned_quantity in rows:
        pending += Decimal(increment)
        planned = Decimal(planned_quantity)
        if status in EFFECTIVE_STATUSES:
            approved += Decimal(increment)
    return {"approved": q4(approved), "pending": q4(pending), "planned": q4(planned)}


def _find_by_idempotency_key(company: Any, node: Any, key: str) -> ProgressMeasurement | None:
    """Сатри мавҷуда бо ҳамон калиди идемпотентӣ дар доираи ҳамон гиреҳ."""
    return (
        ProgressMeasurement.objects.for_company(company)
        .filter(wbs_node=node, idempotency_key=key)
        .first()
    )


def record_progress_update(
    *,
    company,
    project,
    wbs_node: Any,
    actor=None,
    percent: Any = 0,
    method: str = ProgressMethod.PERCENT,
    note: str = "",
    task_id: Any = None,
    location: Any = None,
    reported_at=None,
    request=None,
) -> ProgressUpdate:
    """Эълони нави пешрафтро дар ҳолати ``draft`` месозад.

    Барои усули ``quantity`` фоиз аз леджер ҲИСОБ мешавад ва қимати
    фиристодашуда нодида гирифта мешавад: вагарна ду манбаи ҳақиқат мешуд —
    миқдори ҳуҷҷатнок ва рақами дастӣ.
    """
    if method not in ProgressMethod.values:
        raise err.ValidationError(
            "Усули пешрафт нодуруст аст.",
            details={"field": "method", "allowed": list(ProgressMethod.values)},
        )
    node = resolve_node(company=company, project=project, wbs_node=wbs_node)
    location_row = resolve_location(company=company, project=project, location=location)

    if method == ProgressMethod.QUANTITY:
        totals = ledger_totals(company=company, wbs_node=node)
        if totals["planned"] <= ZERO:
            raise err.ProgressMeasurementInvalid(
                details={"reason": "no_planned_quantity", "wbs_node_id": str(node.pk)}
            )
        value = q2(clamp_percent(totals["approved"] / totals["planned"] * Decimal("100")))
    else:
        value = validate_percent(percent, method=method)

    previous = current_declared_percent(company=company, wbs_node=node)
    with transaction.atomic():
        instance = ProgressUpdate.objects.create(
            company=company,
            project=project,
            wbs_node=node,
            task_id=task_id,
            location=location_row,
            method=method,
            percent=value,
            previous_percent=previous,
            delta_percent=q2(value - previous),
            note=(note or "")[:4000],
            status=ProgressStatus.DRAFT,
            reported_by=actor,
            reported_at=reported_at or timezone.now(),
            created_by=actor,
            updated_by=actor,
        )
        _record_history(
            instance=instance,
            entity_type=ENTITY_UPDATE,
            from_status="",
            to_status=ProgressStatus.DRAFT,
            reason="",
            actor=actor,
        )
        audit.record(
            f"{ENTITY_UPDATE}.created",
            company=company,
            actor=actor,
            entity_type=ENTITY_UPDATE,
            entity_id=instance.pk,
            entity_label=str(instance)[:255],
            new_values={
                "wbs_node_id": str(node.pk),
                "method": method,
                "percent": str(value),
                "previous_percent": str(previous),
            },
            severity="notice",
            request=request,
        )
        # Рӯйдод ПАС АЗ commit — ниг. ``services_task``.
        transaction.on_commit(
            lambda: notifications.emit_progress(instance, events.PROGRESS_UPDATED, actor=actor)
        )
    return instance


def edit_progress_update(
    *,
    instance: ProgressUpdate,
    expected_version: int,
    actor=None,
    percent: Any = None,
    note: Any = None,
    request=None,
) -> ProgressUpdate:
    """Эълони ҲАНӮЗ тасдиқнашударо таҳрир мекунад.

    Сатри тасдиқшуда тағйирнопазир аст: ислоҳ танҳо бо бозгардонӣ.
    """
    with transaction.atomic():
        locked = lock_and_check(
            ProgressUpdate,
            pk=instance.pk,
            company=instance.company_id,
            expected_version=expected_version,
            entity_type=ENTITY_UPDATE,
        )
        _assert_mutable(locked, entity_type=ENTITY_UPDATE)
        before = {"percent": str(locked.percent), "note": locked.note}
        fields = ["row_version", "updated_by", "updated_at"]
        if percent is not None:
            value = validate_percent(percent, method=locked.method)
            locked.percent = value
            locked.delta_percent = q2(value - locked.previous_percent)
            fields += ["percent", "delta_percent"]
        if note is not None:
            locked.note = str(note)[:4000]
            fields.append("note")
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=fields)
        audit.record(
            f"{ENTITY_UPDATE}.updated",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_UPDATE,
            entity_id=locked.pk,
            old_values=before,
            new_values={"percent": str(locked.percent), "note": locked.note},
            request=request,
        )
        transaction.on_commit(
            lambda: notifications.emit_progress(locked, events.PROGRESS_UPDATED, actor=actor)
        )
    return locked


def _assert_mutable(instance: Any, *, entity_type: str) -> None:
    """Сатри тасдиқшуда/бозгардонидашуда таҳрир намешавад."""
    if instance.status in IMMUTABLE_STATUSES:
        raise err.ProgressMeasurementInvalid(
            "Сатри тасдиқшуда тағйирнопазир аст — ислоҳ танҳо бо бозгардонӣ.",
            details={
                "reason": "immutable_status",
                "status": instance.status,
                "entity_type": entity_type,
                "remedy": "reverse",
            },
        )


def _assert_transition(current: str, to_status: str, *, entity_type: str) -> None:
    """Матритсаро месанҷад ва роҳи «миёнбури» бозгардониро мебандад."""
    if to_status == ProgressStatus.REVERSED:
        raise err.ProgressMeasurementInvalid(
            "Бозгардонӣ сатри ислоҳии нав талаб мекунад.",
            details={"reason": "use_reverse_action", "entity_type": entity_type},
        )
    if to_status not in allowed_status_targets(current):
        code = (
            err.ProgressMeasurementInvalid
            if entity_type == ENTITY_MEASUREMENT
            else err.TaskTransitionInvalid
        )
        raise code(
            details={
                "from": current,
                "to": to_status,
                "allowed": sorted(allowed_status_targets(current)),
                "entity_type": entity_type,
            }
        )


def _transition(
    model: type[Any],
    *,
    instance: Any,
    entity_type: str,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    has_permission=None,
    request=None,
) -> Any:
    """Гузариши ЯГОНА барои эълон ва ченкунӣ.

    Тартиб: қулфи сатр → санҷиши version → матритса → сабаб → иҷозати иловагӣ →
    навишт → таърих → санади тасдиқ → audit. Ҳамааш дар ЯК transaction, бинобар
    ин ду тасдиқи ҳамзамон ҳарду муваффақ шуда наметавонанд.
    """
    with transaction.atomic():
        locked = lock_and_check(
            model,
            pk=instance.pk,
            company=instance.company_id,
            expected_version=expected_version,
            entity_type=entity_type,
        )
        current = locked.status
        _assert_transition(current, to_status, entity_type=entity_type)
        if transition_requires_reason(current, to_status) and not (reason or "").strip():
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details={"field": "reason", "from": current, "to": to_status},
            )
        _check_permission(has_permission, transition_extra_permission(current, to_status))

        locked.status = to_status
        fields = ["status", "row_version", "updated_by", "updated_at"]
        if to_status == ProgressStatus.APPROVED:
            locked.approved_at = timezone.now()
            fields.append("approved_at")
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=fields)

        _record_history(
            instance=locked,
            entity_type=entity_type,
            from_status=current,
            to_status=to_status,
            reason=reason,
            actor=actor,
        )
        if to_status in (ProgressStatus.APPROVED, ProgressStatus.REJECTED):
            _write_approval(
                locked, entity_type=entity_type, decision=to_status, note=reason, actor=actor
            )
        audit.record(
            f"{entity_type}.{to_status}",
            company=locked.company,
            actor=actor,
            entity_type=entity_type,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            old_values={"status": current},
            new_values={"status": to_status},
            reason=(reason or "")[:255],
            severity="notice" if to_status == ProgressStatus.APPROVED else "info",
            request=request,
        )
        # Рӯйдоди канонии §19 танҳо барои ЭЪЛОНИ пешрафт (на ченкунӣ): созандаи
        # ``progress_payload`` ва ``notify_progress_event`` ба ``ProgressUpdate``
        # баста шудаанд, бинобар ин домени ченкунӣ (``ProgressMeasurement``)-ро
        # хориҷ мекунем.
        if entity_type == ENTITY_UPDATE and to_status == ProgressStatus.APPROVED:
            transaction.on_commit(
                lambda: notifications.emit_progress(locked, events.PROGRESS_APPROVED, actor=actor)
            )
    if to_status == ProgressStatus.APPROVED:
        broadcast_progress(
            locked.company_id,
            f"{entity_type}.approved",
            {"id": str(locked.pk), "project_id": str(locked.project_id)},
        )
    return locked


def _write_approval(
    instance: Any, *, entity_type: str, decision: str, note: str, actor
) -> ProgressApproval:
    """Санади тасдиқ/рад бо нусхаи рақами ҳамон лаҳза."""
    target = (
        {"measurement": instance}
        if entity_type == ENTITY_MEASUREMENT
        else {"progress_update": instance}
    )
    return ProgressApproval.objects.create(
        company_id=instance.company_id,
        project_id=instance.project_id,
        decision=decision,
        note=(note or "")[:2000],
        approved_percent=getattr(instance, "percent", None),
        approved_quantity=getattr(instance, "increment", None),
        decided_by=actor,
        **target,
    )


def transition_progress_update(
    *,
    instance: ProgressUpdate,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    has_permission=None,
    request=None,
) -> ProgressUpdate:
    """Гузариши ҳолати эълони пешрафт."""
    return _transition(
        ProgressUpdate,
        instance=instance,
        entity_type=ENTITY_UPDATE,
        to_status=to_status,
        expected_version=expected_version,
        actor=actor,
        reason=reason,
        has_permission=has_permission,
        request=request,
    )


def reverse_progress_update(
    *,
    instance: ProgressUpdate,
    expected_version: int,
    reason: str,
    actor=None,
    has_permission=None,
    request=None,
) -> tuple[ProgressUpdate, ProgressUpdate]:
    """Эълони тасдиқшударо бо сатри НАВИ ислоҳӣ бекор мекунад.

    Сатри нав фоизро ба ҳолати пеш аз эълони хато бармегардонад ва фавран
    тасдиқшуда таваллуд мешавад: агар он интизори тасдиқ мешуд, рақами хато
    то он вақт дар ҳисобот зинда мемонд — маҳз ҳамон чизе, ки бозгардонӣ бояд
    манъ кунад.
    """
    if not (reason or "").strip():
        raise err.ValidationError("Барои бозгардонӣ сабаб ҳатмист.", details={"field": "reason"})
    _check_permission(has_permission, APPROVE_PERMISSION)
    with transaction.atomic():
        locked = lock_and_check(
            ProgressUpdate,
            pk=instance.pk,
            company=instance.company_id,
            expected_version=expected_version,
            entity_type=ENTITY_UPDATE,
        )
        if locked.status != ProgressStatus.APPROVED:
            raise err.ProgressMeasurementInvalid(
                "Танҳо эълони тасдиқшуда бозгардонида мешавад.",
                details={"reason": "not_approved", "status": locked.status},
            )
        now = timezone.now()
        reversal = ProgressUpdate.objects.create(
            company_id=locked.company_id,
            project_id=locked.project_id,
            wbs_node_id=locked.wbs_node_id,
            task_id=locked.task_id,
            location_id=locked.location_id,
            method=locked.method,
            percent=locked.previous_percent,
            previous_percent=locked.percent,
            delta_percent=q2(locked.previous_percent - locked.percent),
            note=f"Бозгардонӣ: {reason}"[:4000],
            status=ProgressStatus.APPROVED,
            reported_by=actor,
            reported_at=now,
            approved_at=now,
            reversal_of=locked,
            created_by=actor,
            updated_by=actor,
        )
        previous_status = locked.status
        locked.status = ProgressStatus.REVERSED
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["status", "row_version", "updated_by", "updated_at"])

        _record_history(
            instance=locked,
            entity_type=ENTITY_UPDATE,
            from_status=previous_status,
            to_status=ProgressStatus.REVERSED,
            reason=reason,
            actor=actor,
        )
        _record_history(
            instance=reversal,
            entity_type=ENTITY_UPDATE,
            from_status="",
            to_status=ProgressStatus.APPROVED,
            reason=reason,
            actor=actor,
        )
        _write_approval(
            reversal,
            entity_type=ENTITY_UPDATE,
            decision=ProgressStatus.APPROVED,
            note=reason,
            actor=actor,
        )
        audit.record(
            f"{ENTITY_UPDATE}.reversed",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_UPDATE,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            old_values={"percent": str(locked.percent)},
            new_values={"percent": str(reversal.percent), "reversal_id": str(reversal.pk)},
            reason=reason[:255],
            severity="warning",
            request=request,
        )
    broadcast_progress(
        locked.company_id,
        f"{ENTITY_UPDATE}.reversed",
        {"id": str(locked.pk), "reversal_id": str(reversal.pk)},
    )
    return locked, reversal


# --- Ченкунии миқдор ---------------------------------------------------------
def record_measurement(
    *,
    company,
    project,
    wbs_node: Any,
    unit: str,
    planned_quantity: Any,
    completed_quantity: Any,
    actor=None,
    note: str = "",
    task_id: Any = None,
    location: Any = None,
    measured_at=None,
    idempotency_key: str = "",
    allow_over_plan: bool = False,
    has_permission=None,
    request=None,
) -> tuple[ProgressMeasurement, bool]:
    """Ченкунии нав месозад. Бармегардонад ``(сатр, сохта_шуд)``.

    Идемпотентӣ: дастгоҳи майдон офлайн кор мекунад ва пас аз барқарорсозии
    алоқа ҳамон ченкуниро такрор мефиристад. Бо калиди якхела сатри МАВҶУДА
    бармегардад — на дубликат ва на хато. Санҷиш ва INSERT дар ЯК transaction
    мебошанд ва бархӯрди калид ба сатри мавҷуда табдил меёбад, на ба 500.

    ``planned_quantity`` вуруди озод НЕСТ: агар гиреҳ аллакай нақша дошта
    бошад, рақами дигар ивази нақша ҳисоб мешавад ва иҷозати
    ``construction.approve`` мехоҳад (ниг. шарҳи дохилӣ).
    """
    if unit not in MeasurementUnit.values:
        raise err.ProgressMeasurementInvalid(
            details={"field": "unit", "allowed": list(MeasurementUnit.values)}
        )
    node = resolve_node(company=company, project=project, wbs_node=wbs_node)
    location_row = resolve_location(company=company, project=project, location=location)

    planned = q4(to_decimal(planned_quantity, field="planned_quantity"))
    completed = q4(to_decimal(completed_quantity, field="completed_quantity"))
    if planned < ZERO:
        raise err.ProgressMeasurementInvalid(
            details={"field": "planned_quantity", "reason": "negative"}
        )
    if completed <= ZERO:
        # Сифр ҳам рад мешавад: «0 м³ рехта шуд» ҳодиса нест ва танҳо леджерро
        # бо сатрҳои холӣ пур мекард.
        raise err.ProgressMeasurementInvalid(
            details={
                "field": "completed_quantity",
                "reason": "negative" if completed < ZERO else "zero",
            }
        )

    key = (idempotency_key or "").strip()[:128]

    with transaction.atomic():
        # Санҷиши идемпотентӣ ДОХИЛИ transaction аст. Берун аз он ду такрори
        # ҳамзамони як калид ҳарду аз пеш-санҷиш мегузаштанд ва дуюмаш ба
        # ``uq_progress_meas_idem_key`` бархӯрда ба корбар 500 медод — маҳз
        # ҳамон дастгоҳи офлайн, ки ин функсия бояд ӯро наҷот диҳад.
        if key:
            existing = _find_by_idempotency_key(company, node, key)
            if existing is not None:
                return existing, False

        totals = ledger_totals(company=company, wbs_node=node)
        established = totals["planned"]
        previous = totals["pending"]
        cumulative = q4(previous + completed)

        # Нақшаи гиреҳ ҳуҷҷати нархгузорист, на майдони озоди ҳар сатр. Агар
        # ҳар ченкунии нав метавонист онро иваз кунад, санҷиши «аз нақша
        # гузашт» умуман маънӣ надошт: корбар барои гузаштан танҳо дар сатри
        # худ рақами калонтари нақша менавишт ва ҳамон рақам (ниг.
        # ``services_rollup._fetch_quantities`` — нақша аз сатри ОХИРИН) нақшаи
        # расмии гиреҳ мешуд. Бинобар ин ивази нақша ҳамон иҷозатеро мехоҳад,
        # ки худи аз нақша гузаштан.
        plan_changed = established > ZERO and planned != established
        if plan_changed and not (has_permission and has_permission(APPROVE_PERMISSION)):
            raise err.PermissionDenied(
                details={
                    "required_permission": APPROVE_PERMISSION,
                    "reason": "plan_change",
                    "established_quantity": str(established),
                    "requested_quantity": str(planned),
                    "wbs_node_id": str(node.pk),
                }
            )

        if planned > ZERO and cumulative > planned:
            # Сиёсат: аз нақша гузаштан бе иҷозати тасдиқ манъ. Ҳаҷми зиёдатӣ
            # ба пудратчӣ пул аст, бинобар ин қарорро касе қабул мекунад, ки
            # ҳуқуқи тасдиқ дорад.
            if not allow_over_plan:
                raise err.ProgressExceedsPlan(
                    details={
                        "planned_quantity": str(planned),
                        "cumulative": str(cumulative),
                        "excess": str(q4(cumulative - planned)),
                        "wbs_node_id": str(node.pk),
                    }
                )
            _check_permission(has_permission, APPROVE_PERMISSION)

        try:
            # Savepoint: бархӯрди калид набояд тамоми transaction-ро заҳролуд
            # кунад — пас аз он мо бояд боз як пурсиш карда тавонем.
            with transaction.atomic():
                instance = ProgressMeasurement.objects.create(
                    company=company,
                    project=project,
                    wbs_node=node,
                    task_id=task_id,
                    location=location_row,
                    unit=unit,
                    planned_quantity=planned,
                    completed_quantity=completed,
                    previous_quantity=previous,
                    increment=completed,
                    cumulative=cumulative,
                    note=(note or "")[:4000],
                    status=ProgressStatus.DRAFT,
                    measured_by=actor,
                    measured_at=measured_at or timezone.now(),
                    idempotency_key=key,
                    created_by=actor,
                    updated_by=actor,
                )
        except IntegrityError as exc:
            # Ҷуфти ҳамзамон байни пеш-санҷиш ва INSERT commit шуд. Ин ҳолати
            # МУНТАЗАРА аст, на садама: ҷавоб ҳамон сатри мавҷуда мешавад.
            if key:
                duplicate = _find_by_idempotency_key(company, node, key)
                if duplicate is not None:
                    return duplicate, False
            raise err.ProgressMeasurementInvalid(
                "Сабти ченкунӣ ба маҳдудияти база бархӯрд.",
                details={"reason": "integrity_conflict", "wbs_node_id": str(node.pk)},
            ) from exc

        _record_history(
            instance=instance,
            entity_type=ENTITY_MEASUREMENT,
            from_status="",
            to_status=ProgressStatus.DRAFT,
            reason="",
            actor=actor,
            metadata=(
                {"planned_quantity_changed": {"from": str(established), "to": str(planned)}}
                if plan_changed
                else None
            ),
        )
        audit.record(
            f"{ENTITY_MEASUREMENT}.created",
            company=company,
            actor=actor,
            entity_type=ENTITY_MEASUREMENT,
            entity_id=instance.pk,
            entity_label=str(instance)[:255],
            new_values={
                "wbs_node_id": str(node.pk),
                "unit": unit,
                "completed_quantity": str(completed),
                "cumulative": str(cumulative),
            },
            severity="notice",
            request=request,
        )
        if plan_changed:
            audit.record(
                f"{ENTITY_MEASUREMENT}.plan_changed",
                company=company,
                actor=actor,
                entity_type=ENTITY_MEASUREMENT,
                entity_id=instance.pk,
                entity_label=str(instance)[:255],
                old_values={"planned_quantity": str(established)},
                new_values={"planned_quantity": str(planned)},
                severity="warning",
                metadata={"wbs_node_id": str(node.pk)},
                request=request,
            )
    return instance, True


def transition_measurement(
    *,
    instance: ProgressMeasurement,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    has_permission=None,
    request=None,
) -> ProgressMeasurement:
    """Гузариши ҳолати ченкунӣ."""
    return _transition(
        ProgressMeasurement,
        instance=instance,
        entity_type=ENTITY_MEASUREMENT,
        to_status=to_status,
        expected_version=expected_version,
        actor=actor,
        reason=reason,
        has_permission=has_permission,
        request=request,
    )


def reverse_measurement(
    *,
    instance: ProgressMeasurement,
    expected_version: int,
    reason: str,
    actor=None,
    has_permission=None,
    request=None,
) -> tuple[ProgressMeasurement, ProgressMeasurement]:
    """Ченкунии тасдиқшударо бо сатри МАНФИИ нав ботил мекунад.

    ``completed_quantity``-и сатри нав МУСБАТ мемонад (санҷиши база), вале
    ``increment`` манфӣ мешавад — маҳз ҳамин ҷудоии «вуруди хом» ва «таъсири
    имзодор» имкон медиҳад леджер ҳам таърихро нигоҳ дорад, ҳам ҷамъи дурустро
    диҳад.
    """
    if not (reason or "").strip():
        raise err.ValidationError("Барои бозгардонӣ сабаб ҳатмист.", details={"field": "reason"})
    _check_permission(has_permission, APPROVE_PERMISSION)
    with transaction.atomic():
        locked = lock_and_check(
            ProgressMeasurement,
            pk=instance.pk,
            company=instance.company_id,
            expected_version=expected_version,
            entity_type=ENTITY_MEASUREMENT,
        )
        if locked.status != ProgressStatus.APPROVED:
            raise err.ProgressMeasurementInvalid(
                "Танҳо ченкунии тасдиқшуда бозгардонида мешавад.",
                details={"reason": "not_approved", "status": locked.status},
            )
        totals = ledger_totals(company=locked.company_id, wbs_node=locked.wbs_node_id)
        previous = totals["pending"]
        now = timezone.now()
        reversal = ProgressMeasurement.objects.create(
            company_id=locked.company_id,
            project_id=locked.project_id,
            wbs_node_id=locked.wbs_node_id,
            task_id=locked.task_id,
            location_id=locked.location_id,
            unit=locked.unit,
            planned_quantity=locked.planned_quantity,
            completed_quantity=locked.completed_quantity,
            previous_quantity=previous,
            increment=q4(-locked.increment),
            cumulative=q4(previous - locked.increment),
            note=f"Бозгардонӣ: {reason}"[:4000],
            status=ProgressStatus.APPROVED,
            measured_by=actor,
            measured_at=now,
            approved_at=now,
            reversal_of=locked,
            created_by=actor,
            updated_by=actor,
        )
        previous_status = locked.status
        locked.status = ProgressStatus.REVERSED
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["status", "row_version", "updated_by", "updated_at"])

        _record_history(
            instance=locked,
            entity_type=ENTITY_MEASUREMENT,
            from_status=previous_status,
            to_status=ProgressStatus.REVERSED,
            reason=reason,
            actor=actor,
        )
        _record_history(
            instance=reversal,
            entity_type=ENTITY_MEASUREMENT,
            from_status="",
            to_status=ProgressStatus.APPROVED,
            reason=reason,
            actor=actor,
        )
        _write_approval(
            reversal,
            entity_type=ENTITY_MEASUREMENT,
            decision=ProgressStatus.APPROVED,
            note=reason,
            actor=actor,
        )
        audit.record(
            f"{ENTITY_MEASUREMENT}.reversed",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_MEASUREMENT,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            old_values={"increment": str(locked.increment)},
            new_values={"increment": str(reversal.increment), "reversal_id": str(reversal.pk)},
            reason=reason[:255],
            severity="warning",
            request=request,
        )
    broadcast_progress(
        locked.company_id,
        f"{ENTITY_MEASUREMENT}.reversed",
        {"id": str(locked.pk), "reversal_id": str(reversal.pk)},
    )
    return locked, reversal


# --- Далел (ҳамаи файлҳо PRIVATE) --------------------------------------------
def sanitize_filename(filename: str) -> str:
    """Номи файлро безарар мекунад: бе роҳ, бе аломати идоракунӣ, кӯтоҳ."""
    name = (filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = _CONTROL_CHARS.sub("", name).strip().lstrip(".")
    if not name:
        raise err.ValidationError("Номи файл нодуруст аст.", details={"field": "filename"})
    if len(name) > MAX_EVIDENCE_FILENAME:
        stem, dot, ext = name.rpartition(".")
        suffix = f".{ext}" if dot and len(ext) <= 16 else ""
        name = (stem if suffix else name)[: MAX_EVIDENCE_FILENAME - len(suffix)] + suffix
    return name


def validate_evidence_file(*, kind: str, filename: str, content_type: str) -> tuple[str, str]:
    """Ном, MIME ва extension-и далелро месанҷад.

    Ҳамон қарори ``crm.services_attachments``: storage сарлавҳаи объектро хонда
    наметавонад, бинобар ин ба ҷои magic bytes ҷуфти МAIME<->extension қатъӣ
    санҷида мешавад — акси «.jpg» бо MIME-и ҳуҷҷат рад мешавад.
    """
    allowed = EVIDENCE_CONTENT_TYPES.get(kind)
    if allowed is None:
        raise err.ValidationError(
            "Навъи далел нодуруст аст.",
            details={"field": "kind", "allowed": sorted(EVIDENCE_CONTENT_TYPES)},
        )
    clean = sanitize_filename(filename)
    normalized = (content_type or "").split(";")[0].strip().lower()
    if normalized not in allowed:
        raise err.AppError(
            "Навъи файл барои ин далел иҷозат дода нашудааст.",
            code="file_type_not_allowed",
            http_status=415,
            details={"kind": kind, "allowed": sorted(allowed)},
        )
    stem, dot, ext = clean.rpartition(".")
    extension = f".{ext.lower()}" if dot and stem else ""
    if extension not in allowed[normalized]:
        raise err.AppError(
            "Extension-и файл ба MIME-и эълоншуда мувофиқ нест.",
            code="file_extension_mismatch",
            http_status=415,
            details={
                "content_type": normalized,
                "extension": extension,
                "allowed_extensions": list(allowed[normalized]),
            },
        )
    return clean, normalized


def _resolve_evidence_target(
    *, company, progress_update: Any = None, measurement: Any = None
) -> tuple[dict[str, Any], Any]:
    """Маҳз ЯК ҳадафи далелро тасдиқ мекунад ва объекти онро бармегардонад."""
    provided = [item for item in (progress_update, measurement) if item is not None]
    if len(provided) != 1:
        raise err.ValidationError(
            "Маҳз ЯК пайванд лозим аст: progress_update ё measurement.",
            details={"expected": "exactly_one"},
        )
    if progress_update is not None:
        row = (
            ProgressUpdate.objects.for_company(company)
            .filter(pk=getattr(progress_update, "pk", progress_update))
            .first()
        )
        if row is None:
            raise err.NotFound()
        return {"progress_update": row}, row
    row = (
        ProgressMeasurement.objects.for_company(company)
        .filter(pk=getattr(measurement, "pk", measurement))
        .first()
    )
    if row is None:
        raise err.NotFound()
    return {"measurement": row}, row


def request_evidence_upload(
    *,
    company,
    actor,
    progress_update: Any = None,
    measurement: Any = None,
    kind: str = ProgressEvidence.Kind.PHOTO,
    filename: str,
    content_type: str,
    size: int,
    caption: str = "",
    captured_at=None,
    location: Any = None,
    request=None,
) -> tuple[ProgressEvidence, dict[str, Any]]:
    """Боркунии далелро оғоз мекунад — presigned PUT + сатри ``pending``.

    ``is_private=True`` МАҶБУРӢ аст: акси майдон ҷои кор, чеҳраи коргар ва
    ҳолати объектро нишон медиҳад ва ҳеҷ гоҳ набояд бо URL-и оммавӣ дастрас
    бошад.
    """
    links, target = _resolve_evidence_target(
        company=company, progress_update=progress_update, measurement=measurement
    )
    if target.status == ProgressStatus.REVERSED:
        raise err.Conflict(
            "Ба сатри бозгардонидашуда далел илова намешавад.",
            details={"reason": "reversed", "status": target.status},
        )
    clean_name, normalized = validate_evidence_file(
        kind=kind, filename=filename, content_type=content_type
    )
    location_row = resolve_location(company=company, project=target.project, location=location)
    try:
        size_value = int(size)
    except (TypeError, ValueError) as exc:
        raise err.ValidationError("Андозаи файл нодуруст аст.", details={"field": "size"}) from exc
    if size_value <= 0:
        raise err.ValidationError("Андозаи файл ҳатмист.", details={"field": "size"})

    with transaction.atomic():
        file_object, presign = file_services.initiate_upload(
            company=company,
            uploaded_by=actor,
            filename=clean_name,
            content_type=normalized,
            size=size_value,
            category=f"construction/progress/{kind}",
            is_private=True,
            request=request,
        )
        evidence = ProgressEvidence.objects.create(
            company=company,
            project=target.project,
            file=file_object,
            kind=kind,
            caption=(caption or "")[:255],
            captured_at=captured_at,
            location=location_row,
            created_by=actor,
            updated_by=actor,
            **links,
        )
        audit.record(
            f"{ENTITY_EVIDENCE}.upload_requested",
            company=company,
            actor=actor,
            entity_type=ENTITY_EVIDENCE,
            entity_id=evidence.pk,
            entity_label=clean_name,
            new_values={
                "kind": kind,
                "file_id": str(file_object.pk),
                "content_type": normalized,
                "size": size_value,
            },
            request=request,
        )
    return evidence, presign


def complete_evidence_upload(
    *,
    evidence: ProgressEvidence,
    actor,
    expected_version: int,
    checksum: str = "",
    request=None,
) -> ProgressEvidence:
    """Боркуниро анҷом медиҳад — файл ``ready`` мешавад (идемпотент)."""
    cleaned = (checksum or "").strip()
    if cleaned and not _CHECKSUM_RE.match(cleaned):
        raise err.ValidationError(
            "Формати checksum нодуруст аст (hex, 32..128 аломат).",
            details={"field": "checksum"},
        )
    with transaction.atomic():
        locked = lock_and_check(
            ProgressEvidence,
            pk=evidence.pk,
            company=evidence.company_id,
            expected_version=expected_version,
            entity_type=ENTITY_EVIDENCE,
        )
        file_object = FileObject.objects.select_for_update().filter(pk=locked.file_id).first()
        if file_object is None:
            raise err.NotFound()
        if file_object.status == FileObject.Status.READY:
            if cleaned and file_object.checksum and cleaned.lower() != file_object.checksum.lower():
                raise err.Conflict(
                    "Checksum ба файли аллакай тасдиқшуда мувофиқ нест.",
                    details={"reason": "checksum_mismatch"},
                )
            return locked
        file_services.complete_upload(file_object, checksum=cleaned, request=request)
        locked.row_version += 1
        locked.updated_by = actor
        locked.save(update_fields=["row_version", "updated_by", "updated_at"])
        audit.record(
            f"{ENTITY_EVIDENCE}.upload_completed",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_EVIDENCE,
            entity_id=locked.pk,
            new_values={"file_id": str(file_object.pk), "file_status": FileObject.Status.READY},
            request=request,
        )
    return locked


def evidence_download_url(*, evidence: ProgressEvidence, actor, request=None) -> tuple[str, int]:
    """URL-и имзошудаи КӮТОҲУМР барои далел + audit-и боркашӣ.

    Файли ғайри-private рад мешавад: агар сатре бо роҳи дигар оммавӣ сохта
    шуда бошад, ин ҷо охирин ҷоест, ки метавонад онро боздорад.
    """
    if not evidence.file.is_private:
        raise err.Conflict(
            "Далели пешрафт бояд private бошад.",
            details={"reason": "evidence_not_private", "file_id": str(evidence.file_id)},
        )
    url = file_services.download_url(evidence.file, actor=actor, request=request)
    audit.record(
        f"{ENTITY_EVIDENCE}.downloaded",
        company=evidence.company,
        actor=actor,
        entity_type=ENTITY_EVIDENCE,
        entity_id=evidence.pk,
        entity_label=evidence.file.original_filename,
        severity="notice",
        metadata={"file_id": str(evidence.file_id), "kind": evidence.kind},
        request=request,
    )
    return url, int(settings.FILE_SIGNED_URL_TTL)
