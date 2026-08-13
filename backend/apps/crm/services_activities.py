"""Қабати хидматии ``CRMActivity`` — занг, вохӯрӣ, вазифа ва ёддиҳонӣ.

Ин модул ЯГОНА манбаи ҳақиқат барои ``CRMActivity`` аст. Ҳеҷ view, serializer ё
job набояд ``status``, ``outcome``, ``completed_at`` ё ``cancelled_at``-ро
мустақиман нависад: ҳар тағйир бояд аз ин ҷо гузарад, вагарна таърих, аудит ва
optimistic locking гум мешаванд.

Тартиби ҳатмии ҳар mutation (ҳамон қоидаи ``services_interests``):

1. ``expected_version`` аз payload гирифта мешавад;
2. ``transaction.atomic()`` кушода мешавад;
3. сатр бо ``lock_and_check`` қулф ва version-и он бо ҳолати ВОҚЕИИ база
   муқоиса мешавад — маҳз дар ин ҷо, на пеш аз қулф;
4. матритсаи гузариш ва талаботи домен санҷида мешаванд;
5. тағйирот навишта мешавад ва ``row_version`` як воҳид зиёд мешавад;
6. сатри append-only-и ``CRMActivityHistory`` илова мешавад;
7. ``audit.record(...)``;
8. огоҳинома + рӯйдоди realtime (best-effort).

**Матритсаи гузариш маҳз дар ҳамин модул AUTHORITATIVE аст** (``ACTIVITY_
TRANSITIONS``). Endpoint-ҳо (``complete``, ``cancel``, ``reschedule``,
``reopen``) танҳо роҳҳои МАҲДУДи ҳамон матритсаанд; муҳаррики умумӣ
``change_activity_status`` аст, то job-и «мӯҳлат гузашт» (``missed``) ва оғози
фаъолият (``in_progress``) ҳамон як роҳро истифода баранд ва қоида дар ду ҷой
такрор нашавад.

**Чаро ``is_overdue`` дар база НЕСТ.** «Мӯҳлат гузашт» функсияи ВАҚТИ ҶОРӢ аст:
``status in (planned, in_progress) AND scheduled_end < now()``. Агар онро ҳамчун
майдони boolean нигоҳ медоштем, он дар лаҳзаи гузаштани соат фавран дурӯғ мешуд
ва барои рост нигоҳ доштанаш job-и даврӣ бояд ҳар сатрро UPDATE мекард — яъне
навиштани доимии база танҳо барои чизе, ки бо як муқоиса ҳисоб мешавад. Дар
база танҳо ``overdue_marked_at`` мемонад ва он МАЪНОИ ДИГАР дорад: он ягона
вазифааш идемпотентии ОГОҲИНОМА аст (то job як фаъолиятро ду бор эълон накунад),
на ҳолати домен.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from typing import Any

from django.db import transaction
from django.db.models import Q, QuerySet
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from . import events
from .models import ActivityType, CRMActivity, CRMActivityHistory, CRMHistorySource

log = logging.getLogger("buildhub.crm")

#: Slug-и entity барои audit ва ``lock_and_check``.
ACTIVITY_ENTITY = "crm_activity"

VIEW_PERMISSION = "crm_activity.view"
CREATE_PERMISSION = "crm_activity.create"
UPDATE_PERMISSION = "crm_activity.update"
COMPLETE_PERMISSION = "crm_activity.complete"
CANCEL_PERMISSION = "crm_activity.cancel"
REOPEN_PERMISSION = "crm_activity.reopen"
#: Дидани фаъолияти шахсии корбари ДИГАР.
VIEW_PRIVATE_PERMISSION = "crm_activity.view_private"

#: Майдонҳое, ки ``update_activity`` тағйир дода метавонад — рӯйхати САФЕД.
#:
#: ``status``, ``outcome``, ``completed_at``, ``cancelled_at`` ва ``overdue_
#: marked_at`` дар ин ҷо НЕСТАНД: ҳар кадоми онҳо танҳо аз амали худ мегузарад.
#: Пайвандҳо (``contact``/``lead``/``opportunity``/``reservation_id``) низ нестанд
#: — иваз кардани онҳо фаъолиятро аз як занҷири фурӯш ба дигараш мекӯчонд ва
#: таърихи ҳарду занҷир дурӯғ мешуд. Рӯйхати сиёҳ намегирем, зеро майдони НАВИ
#: модел он гоҳ худ аз худ таҳриршаванда мешуд.
UPDATABLE_FIELDS: tuple[str, ...] = (
    "activity_type",
    "subject",
    "description",
    "priority",
    "assigned_to",
    "scheduled_start",
    "scheduled_end",
    "location",
    "meeting_link",
    "external_reference",
    "next_action",
    "next_action_at",
    "is_private",
)

#: Ҳолатҳое, ки фаъолият дар онҳо ҳанӯз «кушода» аст.
OPEN_STATUSES: tuple[str, ...] = (CRMActivity.Status.PLANNED, CRMActivity.Status.IN_PROGRESS)

#: Ҳолатҳои хотимавӣ — аз онҳо танҳо ``reopen`` мебарорад.
TERMINAL_STATUSES: tuple[str, ...] = (CRMActivity.Status.COMPLETED, CRMActivity.Status.CANCELLED)

#: Ҳолатҳое, ки барои онҳо ``reschedule`` маъно дорад.
RESCHEDULABLE_STATUSES: tuple[str, ...] = (*OPEN_STATUSES, CRMActivity.Status.MISSED)


# --- Матритсаи гузариш -------------------------------------------------------
def activity_transitions() -> dict[str, set[str]]:
    """Матритсаи AUTHORITATIVE-и гузаришҳои ҳолати фаъолият.

    ``completed`` ва ``cancelled`` ТЕРМИНАЛӢанд: аз онҳо ягон гузариши оддӣ
    намебарояд. Ягона роҳи баргаштан — амали алоҳидаи ``reopen`` (иҷозати
    ``crm_activity.reopen`` + сабаби ҳатмӣ). Вагарна «эҳё»-и оммавии вохӯриҳои
    нашуда ҳисоботи иҷроро бемаъно мекард.

    ``missed`` терминалӣ НЕСТ: вохӯрии нашуда одатан аз нав таъин мешавад
    (``planned``), ё пас аз занги телефонӣ ҳамон ҷо хотима меёбад.
    """
    s = CRMActivity.Status
    return {
        s.PLANNED: {s.IN_PROGRESS, s.COMPLETED, s.CANCELLED, s.MISSED},
        s.IN_PROGRESS: {s.COMPLETED, s.CANCELLED, s.MISSED},
        s.COMPLETED: set(),
        s.CANCELLED: set(),
        s.MISSED: {s.PLANNED, s.COMPLETED, s.CANCELLED},
    }


#: Ҳолатҳои ҳадаф, ки сабаби ҳатмӣ талаб мекунанд.
_REASON_REQUIRED_TARGETS = frozenset({CRMActivity.Status.CANCELLED})

#: Ҳолатҳои ҳадаф, ки ``outcome``-и ҳатмӣ талаб мекунанд.
_OUTCOME_REQUIRED_TARGETS = frozenset({CRMActivity.Status.COMPLETED})


def allowed_activity_targets(current: str) -> set[str]:
    """Ҳамаи ҳолатҳое, ки аз ҳолати ҷорӣ мувофиқи матритса дастрасанд."""
    return activity_transitions().get(current, set())


def activity_transition_requires_reason(to_status: str) -> bool:
    """Оё ин ҳолати ҳадаф сабаби ҳатмӣ мехоҳад?"""
    return to_status in _REASON_REQUIRED_TARGETS


def activity_transition_requires_outcome(to_status: str) -> bool:
    """Оё ин ҳолати ҳадаф натиҷаи (``outcome``) ҳатмӣ мехоҳад?"""
    return to_status in _OUTCOME_REQUIRED_TARGETS


def allowed_activity_transitions_detail(current: str) -> list[dict]:
    """Барои API: гузаришҳои дастрас бо талаботи сабаб ва натиҷа."""
    return sorted(
        (
            {
                "to_status": target,
                "requires_reason": activity_transition_requires_reason(target),
                "requires_outcome": activity_transition_requires_outcome(target),
            }
            for target in allowed_activity_targets(current)
        ),
        key=lambda item: item["to_status"],
    )


# --- Ёридиҳандаҳои дохилӣ ----------------------------------------------------
def _require_reason(reason: str, *, field: str = "reason", **details: Any) -> str:
    """Сабаби холиро рад мекунад ва матни тозашударо бармегардонад."""
    cleaned = (reason or "").strip()
    if not cleaned:
        raise err.ValidationError(
            "Барои ин амал сабаб ҳатмист.", details={"field": field, **details}
        )
    return cleaned[:255]


def _require_outcome(outcome: str, **details: Any) -> str:
    """Натиҷаи холиро рад мекунад.

    ``outcome`` маҳз он чизест, ки фаъолиятро ба маълумот табдил медиҳад:
    «занг задем» бе «муштарӣ розӣ шуд/рад кард» ба ҳисобот ҳеҷ чиз намедиҳад.
    Барои ҳамин хотима бе он умуман имконнопазир аст.
    """
    cleaned = (outcome or "").strip()
    if not cleaned:
        raise err.ValidationError(
            "Барои хотимаи фаъолият натиҷа (outcome) ҳатмист.",
            details={"field": "outcome", **details},
        )
    return cleaned[:512]


def _same_company(company, *objects: Any) -> None:
    """Ҳамаи истинодҳо бояд ба ҲАМОН tenant тааллуқ дошта бошанд.

    Санҷиш маҳз дар қабати service аст, на дар serializer: serializer-и навишт
    queryset-и худро маҳдуд НАМЕкунад, то ID-и ширкати дигар ба хатои норавшани
    «вуҷуд надорад» табдил наёбад — қарордод коди ошкорои
    ``cross_tenant_reference``-ро талаб мекунад (ҳамон қоидаи
    ``services_interests._same_company``).
    """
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


def _resolve_activity_type(company, activity_type: ActivityType | None) -> ActivityType:
    """Навъи фаъолиятро месанҷад: ``NULL``-и company маънои сатри глобалӣ дорад.

    ``ActivityType`` ``TenantOwnedModel`` нест — он луғати «глобалӣ ё аз они
    ширкат» аст, бинобар ин ``_same_company`` барои он кор намекунад: сатри
    глобалӣ ``company_id is None`` дорад ва ҳама ширкатҳо онро мебинанд.
    """
    if activity_type is None:
        raise err.ValidationError("Навъи фаъолият ҳатмист.", details={"field": "activity_type"})
    if activity_type.company_id not in (None, company.id):
        raise err.CrossTenantReference(
            details={"entity": "activitytype", "entity_id": str(activity_type.pk)}
        )
    return activity_type


def _guard_assignee(company, assignee) -> None:
    """``assigned_to`` бояд узви ФАЪОЛИ ҳамон ширкат бошад.

    Санҷиш маҳз дар ин ҷост, на дар serializer: ID-и корбар (бар хилофи объекти
    tenant-owned) дар queryset-и филтршуда «худ аз худ» ноаён намешавад, бинобар
    ин бе ин санҷиш фаъолиятро ба корбари ширкати ДИГАР таъин кардан мумкин
    мебуд — ва ӯ онро дар рӯйхати худ медид.
    """
    if assignee is None:
        return
    from apps.memberships.models import Membership

    is_member = Membership.objects.filter(
        company=company, user=assignee, status=Membership.Status.ACTIVE
    ).exists()
    if not is_member:
        raise err.CrossTenantReference(
            "Иҷрокунанда бояд узви фаъоли ҳамин ширкат бошад.",
            details={"field": "assigned_to", "entity": "user", "user_id": str(assignee.pk)},
        )


def _guard_schedule(scheduled_start, scheduled_end) -> None:
    """``scheduled_end >= scheduled_start`` — хатои ВОЗЕҲ, на 500-и constraint.

    Дар база ``ck_crm_activity_time_order`` ҳам ҳаст, вале он ``IntegrityError``
    медиҳад ва корбар «server error» мебинад. Ин ҷо ҳамон қоида пеш аз навиштан
    ба хатои 400-и фаҳмо бо номи майдон табдил меёбад.
    """
    if scheduled_start is None or scheduled_end is None:
        return
    if scheduled_end < scheduled_start:
        raise err.ValidationError(
            "Вақти анҷом набояд пеш аз вақти оғоз бошад.",
            details={
                "field": "scheduled_end",
                "reason": "end_before_start",
                "scheduled_start": scheduled_start.isoformat(),
                "scheduled_end": scheduled_end.isoformat(),
            },
        )


def _guard_links(*, contact, lead, opportunity, reservation_id) -> None:
    """Ҳадди ақал ЯК пайванд ҳатмист.

    Фаъолияти «беватан» дар ҳеҷ рӯйхат пайдо намешавад ва танҳо ҷадвалро вазнин
    мекунад. Дар база ``ck_crm_activity_has_link`` ҳамин қоидаро дорад — ин ҷо
    он ба 400-и фаҳмо табдил меёбад.
    """
    if contact is None and lead is None and opportunity is None and reservation_id is None:
        raise err.ValidationError(
            "Фаъолият бояд ҳадди ақал як пайванд дошта бошад.",
            details={
                "reason": "link_required",
                "fields": ["contact", "lead", "opportunity", "reservation_id"],
            },
        )


def _guard_reservation(company, reservation_id) -> None:
    """Истиноди reservation бояд ба ҳамон ширкат тааллуқ дошта бошад.

    ``CRMActivity.reservation_id`` FK нест (ниг. docstring-и модел: FK
    вобастагии ДАВРИИ app-ҳо месохт), бинобар ин ягонагии истинод маҳз ин ҷо —
    дар қабати service — санҷида мешавад. Import маҳаллӣ аст, то давра дар
    вақти import пайдо нашавад.
    """
    if reservation_id is None:
        return
    from apps.reservations.models import Reservation

    exists = Reservation.objects.for_company(company).filter(pk=reservation_id).exists()
    if not exists:
        raise err.CrossTenantReference(
            details={
                "field": "reservation_id",
                "entity": "reservation",
                "entity_id": str(reservation_id),
            }
        )


def assert_no_schedule_conflict(
    company,
    *,
    assignee,
    scheduled_start,
    scheduled_end,
    exclude_pk=None,
) -> None:
    """Бархӯрди ҷадвали ҳамон иҷрокунандаро рад мекунад.

    Ду фосила мепайванданд, агар ``start < other_end`` ВА ``end > other_start``
    бошад. Ламси канорҳо (10:00–11:00 ва 11:00–12:00) бархӯрд ҲИСОБ НАМЕШАВАД —
    вагарна ҷадвали пайдарпайи муқаррарӣ рад мешуд.

    Танҳо фаъолиятҳои КУШОДА (``planned``/``in_progress``) ҳисоб мешаванд:
    вохӯрии бекоршуда ё гузашта ҷои вақтро банд намекунад.
    """
    if assignee is None or scheduled_start is None or scheduled_end is None:
        return
    queryset = CRMActivity.objects.for_company(company).filter(
        assigned_to=assignee,
        status__in=OPEN_STATUSES,
        scheduled_start__lt=scheduled_end,
        scheduled_end__gt=scheduled_start,
    )
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    conflict = queryset.order_by("scheduled_start").first()
    if conflict is None:
        return
    raise err.ActivityScheduleConflict(
        details={
            "reason": "assignee_busy",
            "activity_id": str(conflict.pk),
            "assigned_to": str(assignee.pk),
            "scheduled_start": conflict.scheduled_start.isoformat(),
            "scheduled_end": conflict.scheduled_end.isoformat(),
        }
    )


# --- Намоён будани фаъолияти шахсӣ -------------------------------------------
def private_filter_q(*, user, assignee_field: str | None = "assigned_to") -> Q:
    """``Q``-и намоён будани сатрҳои шахсӣ барои корбари мушаххас.

    Сатри ``is_private=True`` танҳо ба созанда, ба иҷрокунанда ва ба соҳиби
    иҷозати ``*.view_private`` намоён аст. Дигарон онро дар РӮЙХАТ УМУМАН
    намебинанд (маҳз филтр, на ниқоб кардани майдонҳо: худи мавҷудияти вохӯрии
    шахсӣ низ маълумот аст) ва дар DETAIL 404 мегиранд — ҳамон қоидаи
    cross-tenant: «нест» бехатартар аз «мумкин нест» аст.

    ``assignee_field=None`` барои ``CRMNote`` истифода мешавад: ёддошт
    иҷрокунанда надорад, танҳо муаллиф.
    """
    condition = Q(is_private=False)
    if user is not None and getattr(user, "is_authenticated", False):
        condition |= Q(created_by=user)
        if assignee_field:
            condition |= Q(**{assignee_field: user})
    return condition


def visible_activities(
    queryset: QuerySet, *, user, has_permission: Callable[[str], bool] | None = None
) -> QuerySet:
    """Queryset-ро аз фаъолиятҳои шахсии бегона тоза мекунад."""
    if has_permission is not None and has_permission(VIEW_PRIVATE_PERMISSION):
        return queryset
    return queryset.filter(private_filter_q(user=user))


def is_overdue(activity: CRMActivity, *, now=None) -> bool:
    """«Мӯҳлат гузашт» — ҲИСОБШАВАНДА, дар база сабт намешавад.

    Сабаби пурра дар docstring-и модул аст: ин функсияи вақти ҷорӣ аст ва майдони
    boolean-и сабтшуда дар лаҳзаи гузаштани соат дурӯғ мешуд.
    """
    if activity.scheduled_end is None or activity.status not in OPEN_STATUSES:
        return False
    return activity.scheduled_end < (now or timezone.now())


# --- Таърих, аудит, огоҳинома ------------------------------------------------
def record_history(
    activity: CRMActivity,
    *,
    from_status: str,
    to_status: str,
    reason: str,
    source: str,
    metadata: dict | None,
    actor_role: str,
    version_before: int | None,
    actor,
) -> CRMActivityHistory:
    """Сатри append-only-и таърих."""
    return CRMActivityHistory.objects.create(
        company=activity.company,
        activity=activity,
        from_status=from_status or "",
        to_status=to_status or "",
        reason=reason or "",
        source=source,
        metadata=metadata or {},
        actor_role=actor_role or "",
        version_before=version_before,
        version_after=activity.row_version,
        changed_by=actor,
    )


def _audit_activity(
    action: str,
    activity: CRMActivity,
    *,
    actor,
    old: dict | None = None,
    new: dict | None = None,
    reason: str = "",
    severity: str = "notice",
) -> None:
    audit.record(
        f"{ACTIVITY_ENTITY}.{action}",
        company=activity.company,
        actor=actor,
        entity_type=ACTIVITY_ENTITY,
        entity_id=activity.pk,
        entity_label=str(activity)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        source="service",
    )


def event_payload(activity: CRMActivity) -> dict[str, Any]:
    """Бадани МИНИМАЛИИ рӯйдод — бе матн ва бе маълумоти шахсӣ.

    Рӯйдод ба ҳамаи мизоҷони ба канали ширкат пайвастшуда меравад, бинобар ин
    ``subject``, ``description``, ``outcome`` ва ``location`` ба он ҲЕҶ ГОҲ
    намераванд: дар онҳо ном, телефон ва шартҳои шахсии муштарӣ буда метавонад.
    Гиранда бо ``activity_id`` худаш сатрро аз API мехонад ва он ҷо иҷозат ва
    қоидаи ``is_private`` аллакай санҷида мешавад.
    """
    return {
        "activity_id": str(activity.pk),
        "activity_type_id": str(activity.activity_type_id) if activity.activity_type_id else None,
        "status": activity.status,
        "priority": activity.priority,
        "assigned_to": str(activity.assigned_to_id) if activity.assigned_to_id else None,
        "contact_id": str(activity.contact_id) if activity.contact_id else None,
        "lead_id": str(activity.lead_id) if activity.lead_id else None,
        "opportunity_id": str(activity.opportunity_id) if activity.opportunity_id else None,
        "is_private": activity.is_private,
        "scheduled_start": (
            activity.scheduled_start.isoformat() if activity.scheduled_start else None
        ),
        "scheduled_end": activity.scheduled_end.isoformat() if activity.scheduled_end else None,
    }


def _broadcast(activity: CRMActivity, event: str) -> None:
    """Рӯйдоди realtime (best-effort) — бадана МИНИМАЛӢ.

    Хатои қабати рӯйдод ҳеҷ гоҳ амали домениро вайрон намекунад: фаъолият
    аллакай дар база сабт шудааст.

    Ҳамон рӯйдод ба webhook-и берунӣ низ меравад — вале ҲАТМАН пас аз commit
    (``publish_inventory_event``), зеро ин ҷо ҳанӯз дохили транзаксияи сервис
    ҳастем ва мизоҷи берунӣ набояд ҳодисаи rollback-шударо бигирад.
    """
    from apps.integrations.hooks import publish_inventory_event

    payload = event_payload(activity)
    events.broadcast_crm(activity.company_id, event, payload)
    publish_inventory_event(activity.company_id, event, payload)


def _publish_webhook_only(activity: CRMActivity, event: str) -> None:
    """Танҳо webhook-и берунӣ, БЕ пахши realtime (best-effort).

    Барои гузаришҳое, ки шоҳмоти дохилӣ намебинад, вале интегратсияи
    берунӣ бояд бинад. Пас аз commit — ниг. ``publish_inventory_event``.
    """
    from apps.integrations.hooks import publish_inventory_event

    publish_inventory_event(activity.company_id, event, event_payload(activity))


def _notify(
    activity: CRMActivity, *, actor, recipient, event: str, title: str, body: str = ""
) -> None:
    """Огоҳиномаи best-effort. Худи иҷрокунанда огоҳинома намегирад.

    ``body`` ҳеҷ гоҳ матни фаъолиятро дар бар намегирад — ҳамон сабаби
    ``event_payload``: огоҳинома дар паёмак/push-и берунӣ низ пайдо шуда
    метавонад.
    """
    if recipient is None or (actor is not None and recipient.pk == actor.pk):
        return
    from apps.notifications import services as notifications

    try:
        notifications.notify(
            company=activity.company,
            recipient=recipient,
            type=event,
            title=title,
            body=body,
            data={"activity_id": str(activity.pk), "status": activity.status},
        )
    except Exception:  # pragma: no cover - огоҳинома best-effort аст
        log.debug("crm_activity_notify_failed", extra={"activity_id": str(activity.pk)})


# --- A) сохтан ---------------------------------------------------------------
def create_activity(
    *,
    company,
    activity_type: ActivityType,
    actor=None,
    contact=None,
    lead=None,
    opportunity=None,
    reservation_id=None,
    subject: str = "",
    description: str = "",
    priority: str = CRMActivity.Priority.NORMAL,
    assigned_to=None,
    scheduled_start=None,
    scheduled_end=None,
    location: str = "",
    meeting_link: str = "",
    external_reference: str = "",
    next_action: str = "",
    next_action_at=None,
    is_private: bool = False,
    allow_overlap: bool = False,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> CRMActivity:
    """Фаъолияти навро месозад — ҳамеша дар ҳолати ``planned``.

    Тартиб: санҷиши tenant ва пайвандҳо -> ҷадвал -> бархӯрди вақт -> ``INSERT``
    -> сатри аввали таърих -> audit -> огоҳинома/рӯйдод.

    ``status`` параметр НЕСТ ва ҳеҷ гоҳ намешавад: фаъолият танҳо аз ``planned``
    сар мешавад ва ҳар ҳаракати минбаъда бояд аз матритса ва таърих гузарад.
    Вагарна имконе пайдо мешуд, ки касе фаъолиятро фавран ``completed`` созад ва
    ҳисоботи иҷро бо як дархост «пур» карда шавад.
    """
    activity_type = _resolve_activity_type(company, activity_type)
    _same_company(company, contact, lead, opportunity)
    _guard_links(contact=contact, lead=lead, opportunity=opportunity, reservation_id=reservation_id)
    _guard_reservation(company, reservation_id)
    _guard_assignee(company, assigned_to)
    _guard_schedule(scheduled_start, scheduled_end)

    with transaction.atomic():
        if not allow_overlap:
            assert_no_schedule_conflict(
                company,
                assignee=assigned_to,
                scheduled_start=scheduled_start,
                scheduled_end=scheduled_end,
            )
        activity = CRMActivity.objects.create(
            company=company,
            contact=contact,
            lead=lead,
            opportunity=opportunity,
            reservation_id=reservation_id,
            activity_type=activity_type,
            subject=(subject or "")[:255],
            description=description or "",
            status=CRMActivity.Status.PLANNED,
            priority=priority,
            assigned_to=assigned_to,
            created_by=actor,
            scheduled_start=scheduled_start,
            scheduled_end=scheduled_end,
            location=(location or "")[:255],
            meeting_link=meeting_link or "",
            external_reference=(external_reference or "")[:128],
            next_action=(next_action or "")[:255],
            next_action_at=next_action_at,
            is_private=is_private,
        )
        record_history(
            activity,
            from_status="",
            to_status=activity.status,
            reason="",
            source=source,
            metadata={**(metadata or {}), "created": True},
            actor_role=actor_role,
            version_before=None,
            actor=actor,
        )
        _audit_activity(
            "created",
            activity,
            actor=actor,
            new={
                "status": activity.status,
                "activity_type": activity_type.code,
                "assigned_to": str(activity.assigned_to_id) if activity.assigned_to_id else None,
                "is_private": activity.is_private,
            },
        )

    _notify(
        activity,
        actor=actor,
        recipient=activity.assigned_to,
        event="crm.activity.assigned",
        title="Ба шумо фаъолияти нав таъин шуд",
    )
    _broadcast(activity, events.ACTIVITY_CREATED)
    if activity.assigned_to_id is not None:
        _broadcast(activity, events.ACTIVITY_ASSIGNED)
    return activity


# --- B) навсозӣ --------------------------------------------------------------
def update_activity(
    *,
    activity: CRMActivity,
    actor=None,
    expected_version: int,
    allow_overlap: bool = False,
    actor_role: str = "",
    history_source: str = CRMHistorySource.MANUAL,
    metadata: dict | None = None,
    **fields: Any,
) -> CRMActivity:
    """Майдонҳои «мулоим»-и фаъолиятро тағйир медиҳад (ниг. ``UPDATABLE_FIELDS``).

    ``status`` дар ин ҷо НЕСТ ва дар serializer-и навишт низ нест: гузариш танҳо
    аз ``change_activity_status`` ва рӯпӯшҳои он мегузарад, вагарна як ``PATCH``-и
    оддии «таҳрири сарлавҳа» метавонист вохӯриро бе таърих, бе аудит ва бе
    санҷиши матритса хотима диҳад.

    Фаъолияти хотимаёфта (``completed``/``cancelled``) таҳрир НАМЕШАВАД: он
    аллакай далели таърихист. Барои тағйир аввал ``reopen`` лозим аст.

    Сатри таърих дар навсозии оддӣ навишта НАМЕШАВАД (ҳолат тағйир наёфт) — ба
    ҷои он audit-и ``updated`` бо рӯйхати майдонҳо мемонад. Вагарна ҷадвали
    гузаришҳо аз таҳрирҳои матнӣ пур мешуд ва хондашаванда намемонд.
    """
    unknown = sorted(set(fields) - set(UPDATABLE_FIELDS))
    if unknown:
        raise err.ValidationError(
            "Ин майдонҳо аз навсозии оддӣ тағйир намеёбанд.",
            details={"fields": unknown, "allowed": list(UPDATABLE_FIELDS)},
        )

    with transaction.atomic():
        locked = lock_and_check(
            CRMActivity,
            pk=activity.pk,
            company=activity.company,
            expected_version=expected_version,
            entity_type=ACTIVITY_ENTITY,
        )
        if locked.status in TERMINAL_STATUSES:
            raise err.InvalidActivityTransition(
                "Фаъолияти хотимаёфта таҳрир намешавад.",
                details={
                    "from": locked.status,
                    "reason": "terminal_status",
                    "remedy": "reopen",
                },
            )

        if "activity_type" in fields:
            fields["activity_type"] = _resolve_activity_type(
                locked.company, fields["activity_type"]
            )
        if "assigned_to" in fields:
            _guard_assignee(locked.company, fields["assigned_to"])

        start = fields.get("scheduled_start", locked.scheduled_start)
        end = fields.get("scheduled_end", locked.scheduled_end)
        _guard_schedule(start, end)

        previous_assignee_id = locked.assigned_to_id
        touched: list[str] = []
        old_values: dict[str, Any] = {}
        for name in UPDATABLE_FIELDS:
            if name not in fields:
                continue
            old_values[name] = _audit_value(getattr(locked, name))
            setattr(locked, name, fields[name])
            touched.append(name)

        if not touched:
            return locked

        schedule_touched = {"scheduled_start", "scheduled_end", "assigned_to"} & set(touched)
        if schedule_touched and not allow_overlap:
            assert_no_schedule_conflict(
                locked.company,
                assignee=locked.assigned_to,
                scheduled_start=locked.scheduled_start,
                scheduled_end=locked.scheduled_end,
                exclude_pk=locked.pk,
            )

        locked.row_version += 1
        locked.save(update_fields=[*dict.fromkeys(touched), "row_version", "updated_at"])
        _audit_activity(
            "updated",
            locked,
            actor=actor,
            old=old_values,
            new={name: _audit_value(getattr(locked, name)) for name in touched},
            severity="info",
        )
        if metadata:
            # Метаданаи навсозӣ танҳо ҳангоми ошкоро додашуданаш сабт мешавад,
            # то ҷадвали таърих аз сатрҳои «бе гузариш» пур нашавад.
            record_history(
                locked,
                from_status=locked.status,
                to_status=locked.status,
                reason="",
                source=history_source,
                metadata={**metadata, "action": "updated", "fields": touched},
                actor_role=actor_role,
                version_before=locked.row_version - 1,
                actor=actor,
            )

    if locked.assigned_to_id is not None and locked.assigned_to_id != previous_assignee_id:
        _notify(
            locked,
            actor=actor,
            recipient=locked.assigned_to,
            event="crm.activity.assigned",
            title="Ба шумо фаъолият таъин шуд",
        )
        _broadcast(locked, events.ACTIVITY_ASSIGNED)
    return locked


def _audit_value(value: Any) -> Any:
    """Қимати майдонро барои журнал ба шакли JSON-бехатар меорад."""
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(getattr(value, "pk", value))


# --- C) муҳаррики гузариш ----------------------------------------------------
def _guard_transition(locked: CRMActivity, to_status: str) -> None:
    """Матритса + ҳолатҳои терминалӣ. Ҳатман дар дохили қулф даъват шавад."""
    current = locked.status
    allowed = allowed_activity_targets(current)
    if to_status in allowed:
        return
    details: dict[str, Any] = {
        "from": current,
        "to": to_status,
        "allowed": sorted(allowed),
    }
    if current in TERMINAL_STATUSES:
        details["reason"] = "terminal_status"
        details["required_action"] = "reopen"
    raise err.InvalidActivityTransition(details=details)


def _stamp_status_timestamps(activity: CRMActivity, to_status: str, now) -> list[str]:
    """Майдонҳои вақтро мувофиқи ҳолати нав пур мекунад.

    Рӯйхати номи майдонҳои тағйирёфтаро бармегардонад, то ``save`` ҳамеша бо
    ``update_fields``-и дақиқ иҷро шавад: навиштани тамоми сатр метавонад
    тағйироти дархости ҳамзамонро пахш кунад.
    """
    s = CRMActivity.Status
    touched: list[str] = []
    if to_status == s.COMPLETED:
        activity.completed_at = now
        touched.append("completed_at")
    elif to_status == s.CANCELLED:
        activity.cancelled_at = now
        touched.append("cancelled_at")
    return touched


def change_activity_status(
    *,
    activity: CRMActivity,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    outcome: str = "",
    extra_fields: dict | None = None,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[CRMActivity, CRMActivityHistory]:
    """Муҳаррики ЯГОНАИ ҳамаи гузаришҳои ҳолати фаъолият.

    ``complete``/``cancel``/``reschedule``/``reopen`` танҳо рӯпӯшҳои ҳамин
    функсияанд. Гузаришҳое, ки ҳанӯз endpoint-и худро надоранд
    (``planned -> in_progress``, ``-> missed``), маҳз аз ҳамин ҷо мегузаранд —
    ҳамин тавр job-и «мӯҳлат гузашт» ва оғози фаъолият ҳамон як матритса,
    ҳамон як таърих ва ҳамон як аудитро истифода мебаранд.

    Талаботи домен ин ҷо марказонида шудааст: ``outcome`` барои ``completed``
    ва ``reason`` барои ``cancelled`` ҲАТМианд, новобаста аз он ки даъват аз
    кадом роҳ омад.
    """
    with transaction.atomic():
        locked = lock_and_check(
            CRMActivity,
            pk=activity.pk,
            company=activity.company,
            expected_version=expected_version,
            entity_type=ACTIVITY_ENTITY,
        )
        _guard_transition(locked, to_status)
        if activity_transition_requires_reason(to_status):
            reason = _require_reason(reason, to=to_status, from_status=locked.status)
        if activity_transition_requires_outcome(to_status):
            outcome = _require_outcome(outcome, to=to_status, from_status=locked.status)

        now = timezone.now()
        from_status = locked.status
        version_before = locked.row_version

        locked.status = to_status
        touched = ["status", *_stamp_status_timestamps(locked, to_status, now)]
        if outcome:
            locked.outcome = outcome
            touched.append("outcome")
        for field, value in (extra_fields or {}).items():
            setattr(locked, field, value)
            touched.append(field)
        locked.row_version += 1
        locked.save(update_fields=[*dict.fromkeys(touched), "row_version", "updated_at"])

        history = record_history(
            locked,
            from_status=from_status,
            to_status=to_status,
            reason=reason,
            source=source,
            metadata={**(metadata or {}), "fields": sorted(set(touched) - {"status"})},
            actor_role=actor_role,
            version_before=version_before,
            actor=actor,
        )
        _audit_activity(
            "status_changed",
            locked,
            actor=actor,
            old={"status": from_status},
            new={"status": to_status},
            reason=reason,
            severity="warning" if to_status == CRMActivity.Status.CANCELLED else "notice",
        )
    return locked, history


# --- D) хотима ---------------------------------------------------------------
def complete_activity(
    *,
    activity: CRMActivity,
    expected_version: int,
    outcome: str,
    actor=None,
    next_action: str = "",
    next_action_at=None,
    reason: str = "",
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[CRMActivity, CRMActivityHistory]:
    """Фаъолиятро хотима медиҳад — ``outcome`` ҲАТМист (ниг. ``_require_outcome``)."""
    extra: dict[str, Any] = {}
    if next_action:
        extra["next_action"] = next_action[:255]
    if next_action_at is not None:
        extra["next_action_at"] = next_action_at

    completed, history = change_activity_status(
        activity=activity,
        to_status=CRMActivity.Status.COMPLETED,
        expected_version=expected_version,
        actor=actor,
        reason=reason,
        outcome=outcome,
        extra_fields=extra,
        source=source,
        actor_role=actor_role,
        metadata={**(metadata or {}), "action": "complete"},
    )
    _notify(
        completed,
        actor=actor,
        recipient=completed.created_by,
        event="crm.activity.completed",
        title="Фаъолият хотима ёфт",
    )
    _broadcast(completed, events.ACTIVITY_COMPLETED)
    return completed, history


def cancel_activity(
    *,
    activity: CRMActivity,
    expected_version: int,
    reason: str,
    actor=None,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[CRMActivity, CRMActivityHistory]:
    """Фаъолиятро бекор мекунад — ``reason`` ҲАТМист.

    Сабаб маҷбурист, зеро маҳз бекоркуниҳо ҳисоботи «чаро нақша иҷро нашуд»-ро
    месозанд: бе сабаб он ҳисобот танҳо рақами холӣ мемонад.
    """
    cancelled, history = change_activity_status(
        activity=activity,
        to_status=CRMActivity.Status.CANCELLED,
        expected_version=expected_version,
        actor=actor,
        reason=reason,
        source=source,
        actor_role=actor_role,
        metadata={**(metadata or {}), "action": "cancel"},
    )
    _notify(
        cancelled,
        actor=actor,
        recipient=cancelled.assigned_to,
        event="crm.activity.cancelled",
        title="Фаъолият бекор карда шуд",
    )
    # Ин се гузариш пахши realtime НАДОРАНД (қарори Phase 10 — шоҳмот танҳо
    # ҳолати ҷориро мебинад ва бекоркунӣ сатрро аз он мебарорад). Вале барои
    # системаи БЕРУНӢ маҳз ин гузаришҳо муҳиманд, бинобар ин webhook ошкоро
    # фиристода мешавад — бе тағйир додани рафтори канали дохилӣ.
    _publish_webhook_only(cancelled, events.ACTIVITY_CANCELLED)
    return cancelled, history


# --- E) азнавтаъинкунии вақт -------------------------------------------------
def reschedule_activity(
    *,
    activity: CRMActivity,
    expected_version: int,
    scheduled_start,
    scheduled_end,
    actor=None,
    reason: str = "",
    allow_overlap: bool = False,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[CRMActivity, CRMActivityHistory]:
    """Вақти фаъолиятро аз нав таъин мекунад.

    Фаъолияти ``missed`` дар ҳамин амал ба ``planned`` бармегардад — маҳз ҳамин
    гузариши матритса маънои «вохӯрӣ нашуд, аз нав таъин кардем»-ро дорад.
    Ҳолати ``planned``/``in_progress`` ҳамон тавр мемонад: онҳо аллакай кушодаанд
    ва матритса ``in_progress -> planned``-ро иҷозат намедиҳад (баргаштани
    фаъолияти сарзада ба «нақшашуда» маълумотро дурӯғ мекард).

    Ҳарду вақт ҲАТМианд: «аз нав таъин кардан» бе вақти нав маъно надорад ва
    навсозии оддӣ (``PATCH``) барои холӣ кардани ҷадвал ҳаст.
    """
    if scheduled_start is None or scheduled_end is None:
        raise err.ValidationError(
            "Барои азнавтаъинкунӣ вақти нави оғоз ва анҷом ҳатмист.",
            details={"fields": ["scheduled_start", "scheduled_end"], "reason": "schedule_required"},
        )
    _guard_schedule(scheduled_start, scheduled_end)

    with transaction.atomic():
        locked = lock_and_check(
            CRMActivity,
            pk=activity.pk,
            company=activity.company,
            expected_version=expected_version,
            entity_type=ACTIVITY_ENTITY,
        )
        if locked.status not in RESCHEDULABLE_STATUSES:
            raise err.InvalidActivityTransition(
                "Фаъолияти хотимаёфта аз нав таъин намешавад.",
                details={
                    "from": locked.status,
                    "reason": "terminal_status",
                    "required_action": "reopen",
                    "allowed_from": sorted(RESCHEDULABLE_STATUSES),
                },
            )
        if not allow_overlap:
            assert_no_schedule_conflict(
                locked.company,
                assignee=locked.assigned_to,
                scheduled_start=scheduled_start,
                scheduled_end=scheduled_end,
                exclude_pk=locked.pk,
            )

        from_status = locked.status
        version_before = locked.row_version
        old_start = locked.scheduled_start
        old_end = locked.scheduled_end
        # ``missed`` -> ``planned``; ҳолатҳои кушода бетағйир мемонанд.
        to_status = (
            CRMActivity.Status.PLANNED if from_status == CRMActivity.Status.MISSED else from_status
        )

        locked.scheduled_start = scheduled_start
        locked.scheduled_end = scheduled_end
        locked.status = to_status
        # Ёддиҳонӣ ва тамғаи «мӯҳлат гузашт» аз нав ҳисоб мешаванд: вақти нав
        # маънои огоҳиномаи навро дорад, вагарна фаъолияти азнавтаъиншуда
        # хомӯшона бе ёддиҳонӣ мемонд.
        locked.reminder_sent_at = None
        locked.overdue_marked_at = None
        locked.row_version += 1
        locked.save(
            update_fields=[
                "scheduled_start",
                "scheduled_end",
                "status",
                "reminder_sent_at",
                "overdue_marked_at",
                "row_version",
                "updated_at",
            ]
        )
        history = record_history(
            locked,
            from_status=from_status,
            to_status=to_status,
            reason=reason,
            source=source,
            metadata={
                **(metadata or {}),
                "action": "reschedule",
                "previous_start": old_start.isoformat() if old_start else None,
                "previous_end": old_end.isoformat() if old_end else None,
                "scheduled_start": scheduled_start.isoformat(),
                "scheduled_end": scheduled_end.isoformat(),
            },
            actor_role=actor_role,
            version_before=version_before,
            actor=actor,
        )
        _audit_activity(
            "rescheduled",
            locked,
            actor=actor,
            old={
                "scheduled_start": old_start.isoformat() if old_start else None,
                "scheduled_end": old_end.isoformat() if old_end else None,
                "status": from_status,
            },
            new={
                "scheduled_start": scheduled_start.isoformat(),
                "scheduled_end": scheduled_end.isoformat(),
                "status": to_status,
            },
            reason=reason,
        )
    _notify(
        locked,
        actor=actor,
        recipient=locked.assigned_to,
        event="crm.activity.rescheduled",
        title="Вақти фаъолият тағйир ёфт",
    )
    # Ин се гузариш пахши realtime НАДОРАНД (қарори Phase 10 — шоҳмот танҳо
    # ҳолати ҷориро мебинад ва бекоркунӣ сатрро аз он мебарорад). Вале барои
    # системаи БЕРУНӢ маҳз ин гузаришҳо муҳиманд, бинобар ин webhook ошкоро
    # фиристода мешавад — бе тағйир додани рафтори канали дохилӣ.
    _publish_webhook_only(locked, events.ACTIVITY_RESCHEDULED)
    return locked, history


# --- F) аз нав кушодан -------------------------------------------------------
def reopen_activity(
    *,
    activity: CRMActivity,
    expected_version: int,
    reason: str,
    actor=None,
    has_permission: Callable[[str], bool] | None = None,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[CRMActivity, CRMActivityHistory]:
    """Фаъолияти хотимаёфтаро аз нав мекушояд (``-> planned``).

    Ягона роҳи баромадан аз ``completed``/``cancelled``. ДУ шарт ҳатмист:

    * иҷозати ``crm_activity.reopen`` — вагарна ҳар агент метавонист
      «вохӯрии нашуда»-и худро худаш эҳё кунад ва ҳисоботи иҷроро тоза кунад;
    * ``reason`` — сабаб дар сатри таърих мемонад ва маҳз ӯ ин амали
      истиснопазирро шарҳ медиҳад.

    ``outcome`` ва тамғаҳои вақти хотима пок мешаванд, вале сатри таърих онҳоро
    нигоҳ медорад — ҳеҷ маълумот гум намешавад.
    """
    cleaned_reason = _require_reason(reason, action="reopen")
    if has_permission is not None and not has_permission(REOPEN_PERMISSION):
        raise err.PermissionDenied(
            "Барои аз нав кушодани фаъолият иҷозати алоҳида лозим аст.",
            details={"required_permission": REOPEN_PERMISSION},
        )

    with transaction.atomic():
        locked = lock_and_check(
            CRMActivity,
            pk=activity.pk,
            company=activity.company,
            expected_version=expected_version,
            entity_type=ACTIVITY_ENTITY,
        )
        if locked.status not in TERMINAL_STATUSES:
            raise err.InvalidActivityTransition(
                "Танҳо фаъолияти хотимаёфта аз нав кушода мешавад.",
                details={
                    "from": locked.status,
                    "to": CRMActivity.Status.PLANNED,
                    "reason": "not_terminal",
                    "allowed_from": sorted(TERMINAL_STATUSES),
                },
            )

        from_status = locked.status
        version_before = locked.row_version
        previous_outcome = locked.outcome

        locked.status = CRMActivity.Status.PLANNED
        locked.completed_at = None
        locked.cancelled_at = None
        locked.outcome = ""
        locked.overdue_marked_at = None
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "completed_at",
                "cancelled_at",
                "outcome",
                "overdue_marked_at",
                "row_version",
                "updated_at",
            ]
        )
        history = record_history(
            locked,
            from_status=from_status,
            to_status=locked.status,
            reason=cleaned_reason,
            source=source,
            metadata={
                **(metadata or {}),
                "action": "reopen",
                "previous_outcome": previous_outcome,
            },
            actor_role=actor_role,
            version_before=version_before,
            actor=actor,
        )
        _audit_activity(
            "reopened",
            locked,
            actor=actor,
            old={"status": from_status, "outcome": previous_outcome},
            new={"status": locked.status},
            reason=cleaned_reason,
            severity="warning",
        )
    _notify(
        locked,
        actor=actor,
        recipient=locked.assigned_to,
        event="crm.activity.reopened",
        title="Фаъолият аз нав кушода шуд",
    )
    # Ин се гузариш пахши realtime НАДОРАНД (қарори Phase 10 — шоҳмот танҳо
    # ҳолати ҷориро мебинад ва бекоркунӣ сатрро аз он мебарорад). Вале барои
    # системаи БЕРУНӢ маҳз ин гузаришҳо муҳиманд, бинобар ин webhook ошкоро
    # фиристода мешавад — бе тағйир додани рафтори канали дохилӣ.
    _publish_webhook_only(locked, events.ACTIVITY_REOPENED)
    return locked, history


# --- G) амалҳои иҷозатдодашуда -----------------------------------------------
def allowed_actions(activity: CRMActivity, *, has_permission: Callable[[str], bool]) -> dict:
    """Амалҳое, ки барои ин сатр ва ин корбар ҳоло имконпазиранд.

    Frontend бояд МАҲЗ ҳаминро истифода барад — матритса ва иҷозатҳо дар server
    тағйир меёбанд ва такрори онҳо дар клиент ҳатман ду нусхаи аз ҳам мондаи
    қоида месозад.
    """
    open_now = activity.status in OPEN_STATUSES
    terminal = activity.status in TERMINAL_STATUSES
    # (амал, шарти ҳолат, иҷозат, сабаб ҳатмист?)
    catalogue: list[tuple[str, bool, str, bool]] = [
        ("view", True, VIEW_PERMISSION, False),
        ("update", not terminal, UPDATE_PERMISSION, False),
        (
            "complete",
            open_now or activity.status == CRMActivity.Status.MISSED,
            COMPLETE_PERMISSION,
            False,
        ),
        ("cancel", not terminal, CANCEL_PERMISSION, True),
        ("reschedule", activity.status in RESCHEDULABLE_STATUSES, UPDATE_PERMISSION, False),
        ("reopen", terminal, REOPEN_PERMISSION, True),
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
    transitions: list[dict] = []
    if has_permission(UPDATE_PERMISSION):
        transitions = allowed_activity_transitions_detail(activity.status)
    return {
        "activity_id": str(activity.pk),
        "status": activity.status,
        "is_overdue": is_overdue(activity),
        "row_version": activity.row_version,
        "actions": [item["action"] for item in detailed],
        "allowed_actions": detailed,
        "allowed_status_transitions": transitions,
    }
