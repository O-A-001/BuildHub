"""Қабати хидматии ``CRMNote`` — ёддошти APPEND-ONLY бо занҷири ревизия.

Ин модул ЯГОНА манбаи ҳақиқат барои ``CRMNote`` аст. Ду қоидаи асосӣ:

1. **Матн дар ҷои худ ҲЕҶ ГОҲ таҳрир намешавад.** ``revise_note`` сатри НАВ
   месозад (``supersedes`` -> сатри кӯҳна) ва сатри кӯҳнаро ``is_current=False``
   мекунад. Сабаб дар docstring-и модели ``CRMNote`` пурра шарҳ дода шудааст:
   ёддошт далели муошират аст ва таҳрири хомӯшона онро бе арзиш мекунад.
2. **``DELETE`` вуҷуд надорад.** ``archive_note`` танҳо soft delete
   (``deleted_at``) мегузорад: ба ёддошт таърихи фурӯш, аудит ва занҷири
   ревизияҳо истинод мекунанд, бинобар ин ҳазфи ҷисмонӣ маълумоти ҳамсояро низ
   вайрон мекард.

Тартиби ҳатмии ҳар mutation ҳамон қоидаи умумист: ``expected_version`` ->
``transaction.atomic()`` -> ``lock_and_check`` ДОХИЛИ қулф -> санҷиши қоида ->
тағйир + ``row_version += 1`` -> audit -> рӯйдод.

**Чаро ``CRMNote`` сатри худ таърих надорад.** Занҷири ревизия ХУДАШ таърих
аст: ҳар сатр матни пурра, муаллиф, вақт ва истинод ба сатри пешин дорад.
Ҷадвали дуюм ҳамон маълумотро такрор мекард.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from typing import Any

from django.db import IntegrityError, transaction
from django.db.models import QuerySet
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from . import events
from .models import CRMNote
from .services_activities import private_filter_q

log = logging.getLogger("buildhub.crm")

#: Slug-и entity барои audit ва ``lock_and_check``.
NOTE_ENTITY = "crm_note"

VIEW_PERMISSION = "crm_note.view"
CREATE_PERMISSION = "crm_note.create"
REVISE_PERMISSION = "crm_note.revise"
ARCHIVE_PERMISSION = "crm_note.archive"
#: Дидани ёддошти шахсии корбари ДИГАР.
VIEW_PRIVATE_PERMISSION = "crm_note.view_private"

#: Дарозии пешнамоиши матн дар РӮЙХАТ (ниг. ``NoteListSerializer``).
PREVIEW_LENGTH = 120


# --- Ёридиҳандаҳои дохилӣ ----------------------------------------------------
def _same_company(company, *objects: Any) -> None:
    """Ҳамаи истинодҳо бояд ба ҲАМОН tenant тааллуқ дошта бошанд."""
    for obj in objects:
        if obj is None:
            continue
        if getattr(obj, "company_id", None) != company.id:
            raise err.CrossTenantReference(
                details={
                    "entity": obj.__class__.__name__.lower(),
                    "entity_id": str(getattr(obj, "pk", "")),
                }
            )


def _require_body(body: str) -> str:
    """Матни холиро рад мекунад — ёддошти бе матн маъно надорад."""
    cleaned = (body or "").strip()
    if not cleaned:
        raise err.ValidationError("Матни ёддошт холӣ буда наметавонад.", details={"field": "body"})
    return cleaned


def _guard_links(*, contact, lead, opportunity, reservation_id) -> None:
    """Ҳадди ақал ЯК пайванд ҳатмист (ҳамон қоидаи ``CRMActivity``)."""
    if contact is None and lead is None and opportunity is None and reservation_id is None:
        raise err.ValidationError(
            "Ёддошт бояд ҳадди ақал як пайванд дошта бошад.",
            details={
                "reason": "link_required",
                "fields": ["contact", "lead", "opportunity", "reservation_id"],
            },
        )


def _guard_reservation(company, reservation_id) -> None:
    """Истиноди reservation бояд ба ҳамон ширкат тааллуқ дошта бошад.

    ``reservation_id`` FK нест (вобастагии даврии app-ҳо), бинобар ин ягонагии
    истинод маҳз дар қабати service санҷида мешавад. Import маҳаллӣ аст.
    """
    if reservation_id is None:
        return
    from apps.reservations.models import Reservation

    if not Reservation.objects.for_company(company).filter(pk=reservation_id).exists():
        raise err.CrossTenantReference(
            details={
                "field": "reservation_id",
                "entity": "reservation",
                "entity_id": str(reservation_id),
            }
        )


def visible_notes(
    queryset: QuerySet, *, user, has_permission: Callable[[str], bool] | None = None
) -> QuerySet:
    """Queryset-ро аз ёддоштҳои шахсии бегона тоза мекунад.

    Ҳамон қоидаи ``CRMActivity``, вале бе иҷрокунанда: ёддошт ``assigned_to``
    надорад, бинобар ин танҳо муаллиф ва соҳиби ``crm_note.view_private`` онро
    мебинанд. Дигарон дар РӮЙХАТ умуман намебинанд ва дар DETAIL 404 мегиранд.
    """
    if has_permission is not None and has_permission(VIEW_PRIVATE_PERMISSION):
        return queryset
    return queryset.filter(private_filter_q(user=user, assignee_field=None))


def _audit_note(
    action: str,
    note: CRMNote,
    *,
    actor,
    old: dict | None = None,
    new: dict | None = None,
    reason: str = "",
    severity: str = "notice",
) -> None:
    """Журнали аудит — БЕ матни ёддошт.

    Дар ``old``/``new`` танҳо ID-ҳо ва парчамҳо мераванд: журнали аудит ба
    доираи хеле васеътари корбарон (``audit.view``) кушода аст ва матни ёддошт
    метавонад маълумоти шахсии муштариро дар бар гирад.
    """
    audit.record(
        f"{NOTE_ENTITY}.{action}",
        company=note.company,
        actor=actor,
        entity_type=NOTE_ENTITY,
        entity_id=note.pk,
        entity_label=str(note)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        source="service",
    )


def event_payload(note: CRMNote) -> dict[str, Any]:
    """Бадани МИНИМАЛИИ рӯйдод — матни ёддошт ба он ҲЕҶ ГОҲ намеравад.

    Рӯйдод ба канали умумии ширкат меравад, бинобар ин ҳатто пешнамоиши матн
    дар он ҷой надорад: ``is_private``-и ёддошт дар канали realtime санҷида
    намешавад. Гиранда бо ``note_id`` сатрро аз API мехонад ва он ҷо ҳам иҷозат
    ва ҳам қоидаи шахсӣ будан татбиқ мешавад.
    """
    return {
        "note_id": str(note.pk),
        "contact_id": str(note.contact_id) if note.contact_id else None,
        "lead_id": str(note.lead_id) if note.lead_id else None,
        "opportunity_id": str(note.opportunity_id) if note.opportunity_id else None,
        "is_private": note.is_private,
        "is_current": note.is_current,
        "supersedes": str(note.supersedes_id) if note.supersedes_id else None,
    }


def _broadcast(note: CRMNote, event: str) -> None:
    """Рӯйдоди realtime (best-effort) — бадана МИНИМАЛӢ.

    Webhook-и берунӣ ҳатман пас аз commit — ниг. ``publish_inventory_event``.
    """
    from apps.integrations.hooks import publish_inventory_event

    payload = event_payload(note)
    events.broadcast_crm(note.company_id, event, payload)
    publish_inventory_event(note.company_id, event, payload)


def _notify_owner(note: CRMNote, *, actor, event: str, title: str) -> None:
    """Огоҳиномаи best-effort ба масъули deal (ё lead) — БЕ матни ёддошт."""
    holder = note.opportunity or note.lead
    recipient = getattr(holder, "assigned_to", None) if holder is not None else None
    if recipient is None or (actor is not None and recipient.pk == actor.pk):
        return
    from apps.notifications import services as notifications

    try:
        notifications.notify(
            company=note.company,
            recipient=recipient,
            type=event,
            title=title,
            data={"note_id": str(note.pk)},
        )
    except Exception:  # pragma: no cover - огоҳинома best-effort аст
        log.debug("crm_note_notify_failed", extra={"note_id": str(note.pk)})


# --- A) сохтан ---------------------------------------------------------------
def create_note(
    *,
    company,
    body: str,
    actor=None,
    contact=None,
    lead=None,
    opportunity=None,
    reservation_id=None,
    is_private: bool = False,
    actor_role: str = "",
    metadata: dict | None = None,
) -> CRMNote:
    """Сатри аввали занҷири ёддошт (``supersedes=None``, ``is_current=True``)."""
    cleaned_body = _require_body(body)
    _same_company(company, contact, lead, opportunity)
    _guard_links(contact=contact, lead=lead, opportunity=opportunity, reservation_id=reservation_id)
    _guard_reservation(company, reservation_id)

    with transaction.atomic():
        note = CRMNote.objects.create(
            company=company,
            contact=contact,
            lead=lead,
            opportunity=opportunity,
            reservation_id=reservation_id,
            body=cleaned_body,
            is_private=is_private,
            supersedes=None,
            is_current=True,
            created_by=actor,
            updated_by=actor,
        )
        _audit_note(
            "created",
            note,
            actor=actor,
            new={
                "is_private": note.is_private,
                "contact_id": str(note.contact_id) if note.contact_id else None,
                "lead_id": str(note.lead_id) if note.lead_id else None,
                "opportunity_id": str(note.opportunity_id) if note.opportunity_id else None,
                "length": len(cleaned_body),
                **({"metadata": metadata} if metadata else {}),
            },
        )
    _notify_owner(note, actor=actor, event="crm.note.created", title="Ёддошти нав илова шуд")
    _broadcast(note, events.NOTE_CREATED)
    return note


# --- B) ревизия --------------------------------------------------------------
def revise_note(
    *,
    note: CRMNote,
    expected_version: int,
    body: str,
    actor=None,
    is_private: bool | None = None,
    reason: str = "",
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[CRMNote, CRMNote]:
    """Ревизияи нави ёддошт месозад ва сатри кӯҳнаро ғайриҷорӣ мекунад.

    Бармегардонад: ``(revision, previous)``.

    Танҳо аз сатри ҶОРӢ: ревизия аз сатри кӯҳна занҷири шохадор месохт ва
    саволи «матни ҳақиқӣ кадом аст» ҷавоби ягона намедошт. Барои ҳамин
    ``note_not_current`` (400) — клиент бояд ба сатри ҷорӣ гузарад, на дархостро
    такрор кунад; ID-и сатри ҷорӣ дар ``details`` дода мешавад.

    ``created_by``-и ревизия муаллифи АСЛӢ мемонад, ``updated_by`` бошад
    таҳриркунанда. Ду сабаб: (1) қоидаи «ёддошти шахсиро танҳо муаллиф мебинад»
    ҳангоми таҳрири ҳамкор набояд соҳибро иваз кунад; (2) занҷир ҳамеша ба як
    муаллиф тааллуқ дорад ва ҳисоботи «кӣ чанд ёддошт навишт» дуруст мемонад.

    Пайвандҳо (``contact``/``lead``/``opportunity``/``reservation_id``) аз сатри
    кӯҳна нусхабардорӣ мешаванд ва тағйир дода намешаванд: кӯчонидани ёддошт ба
    занҷири дигари фурӯш таҳрир нест, балки ёддошти НАВ аст.
    """
    cleaned_body = _require_body(body)

    with transaction.atomic():
        locked = lock_and_check(
            CRMNote,
            pk=note.pk,
            company=note.company,
            expected_version=expected_version,
            entity_type=NOTE_ENTITY,
        )
        if not locked.is_current:
            current = (
                CRMNote.objects.for_company(locked.company)
                .filter(supersedes=locked, is_current=True)
                .first()
            )
            raise err.NoteNotCurrent(
                details={
                    "reason": "not_current",
                    "note_id": str(locked.pk),
                    "current_note_id": str(current.pk) if current is not None else None,
                }
            )

        version_before = locked.row_version
        try:
            # Savepoint-и алоҳида: агар ``uq_crm_note_current_revision`` сатрро
            # рад кунад (ду ``revise``-и ҳамзамон), transaction-и берунӣ дар
            # ҳолати «шикаста» намемонад ва мо хатои домении тозаро мепартоем.
            with transaction.atomic():
                revision = CRMNote.objects.create(
                    company=locked.company,
                    contact=locked.contact,
                    lead=locked.lead,
                    opportunity=locked.opportunity,
                    reservation_id=locked.reservation_id,
                    body=cleaned_body,
                    is_private=locked.is_private if is_private is None else is_private,
                    supersedes=locked,
                    is_current=True,
                    created_by=locked.created_by,
                    updated_by=actor,
                )
        except IntegrityError as exc:
            raise err.Conflict(
                "Барои ин ёддошт аллакай ревизияи нав сохта шудааст.",
                details={"reason": "concurrent_revision", "note_id": str(locked.pk)},
            ) from exc

        locked.is_current = False
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["is_current", "updated_by", "row_version", "updated_at"])

        _audit_note(
            "revised",
            revision,
            actor=actor,
            old={"note_id": str(locked.pk), "version_before": version_before},
            new={
                "note_id": str(revision.pk),
                "is_private": revision.is_private,
                "length": len(cleaned_body),
                **({"metadata": metadata} if metadata else {}),
            },
            reason=reason,
            severity="info",
        )
    _broadcast(revision, events.NOTE_REVISED)
    return revision, locked


# --- C) бойгонӣ (soft delete) ------------------------------------------------
def archive_note(
    *,
    note: CRMNote,
    expected_version: int,
    actor=None,
    reason: str = "",
    actor_role: str = "",
    metadata: dict | None = None,
) -> CRMNote:
    """Ёддоштро ба бойгонӣ мебарад — SOFT, ҳеҷ гоҳ ``DELETE``.

    ``deleted_at`` гузошта мешавад, бинобар ин manager-и пешфарз сатрро дигар
    намебинад, вале худи сатр (ва тамоми занҷири ревизия) дар база мемонад:
    ба он аудит ва таърихи фурӯш истинод мекунанд.

    ``is_current`` низ хомӯш мешавад, то «ҷорӣ» ҳамеша маънои «зинда ва ҷорӣ»-ро
    дошта бошад ва ревизия ба сатри бойгонишуда сохта нашавад.
    """
    with transaction.atomic():
        locked = lock_and_check(
            CRMNote,
            pk=note.pk,
            company=note.company,
            expected_version=expected_version,
            entity_type=NOTE_ENTITY,
        )
        locked.deleted_at = timezone.now()
        locked.deleted_by = actor
        locked.is_current = False
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "deleted_at",
                "deleted_by",
                "is_current",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        _audit_note(
            "archived",
            locked,
            actor=actor,
            old={"is_current": True},
            new={
                "is_current": False,
                "deleted_at": locked.deleted_at.isoformat(),
                **({"metadata": metadata} if metadata else {}),
            },
            reason=reason,
            severity="warning",
        )
    _broadcast(locked, events.NOTE_ARCHIVED)
    return locked


# --- D) амалҳои иҷозатдодашуда -----------------------------------------------
def allowed_actions(note: CRMNote, *, has_permission: Callable[[str], bool]) -> dict:
    """Амалҳое, ки барои ин ёддошт ва ин корбар ҳоло имконпазиранд."""
    current = note.is_current and note.deleted_at is None
    catalogue: list[tuple[str, bool, str, bool]] = [
        ("view", True, VIEW_PERMISSION, False),
        ("revise", current, REVISE_PERMISSION, False),
        ("archive", current, ARCHIVE_PERMISSION, False),
    ]
    detailed = [
        {
            "action": action,
            "requires_reason": requires_reason,
            "required_permission": permission,
        }
        for action, available, permission, requires_reason in catalogue
        if available and has_permission(permission)
    ]
    return {
        "note_id": str(note.pk),
        "is_current": note.is_current,
        "is_private": note.is_private,
        "row_version": note.row_version,
        "actions": [item["action"] for item in detailed],
        "allowed_actions": detailed,
    }
