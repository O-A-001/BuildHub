"""Қабати хидматии ``PropertyShowing`` — намоиши объект ба муштарӣ.

Ин модул ЯГОНА манбаи ҳақиқат барои ``PropertyShowing`` аст. Ҳеҷ view,
serializer ё job набояд ``status``, ``outcome`` ё вақти намоишро мустақиман
нависад: ҳар тағйир бояд аз ин ҷо гузарад, вагарна таърих, аудит ва optimistic
locking гум мешаванд.

Тартиби ҳатмии ҳар mutation (ҳамон қоидаи ``services_activities``):

1. ``expected_version`` аз payload гирифта мешавад;
2. ``transaction.atomic()`` кушода мешавад;
3. сатр бо ``lock_and_check`` қулф ва version-и он бо ҳолати ВОҚЕИИ база
   муқоиса мешавад — маҳз дар ин ҷо, на пеш аз қулф;
4. матритсаи гузариш ва талаботи домен санҷида мешаванд;
5. тағйирот навишта мешавад ва ``row_version`` як воҳид зиёд мешавад;
6. сатри append-only-и ``ShowingStatusHistory`` илова мешавад;
7. ``audit.record(...)``;
8. огоҳинома + рӯйдоди realtime (best-effort).

**Матритсаи гузариш маҳз дар ҳамин модул AUTHORITATIVE аст**
(``showing_transitions``). Endpoint-ҳо (``confirm``, ``complete``, ``cancel``,
``reschedule``, ``mark-no-show``) танҳо роҳҳои МАҲДУДи ҳамон матритсаанд;
муҳаррики умумӣ ``change_showing_status`` аст, то job-ҳои оянда («ёддиҳонӣ»,
«худкор no_show») ҳамон як роҳро истифода баранд ва қоида дар ду ҷой такрор
нашавад.

**Чаро бархӯрди ҷадвал ОГОҲӢ аст, на манъ.** Дар ``CRMActivity`` бархӯрд рад
мешавад, зеро он вазифаи дохилии агент аст. Намоиши объект бошад кори САҲРОӢ
аст: агент рӯзи корӣ вохӯриҳои ПАЙИҲАМ таъин мекунад, мизоҷон дер мемонанд,
як агент дар як блок ду оиларо якҷоя мебарад ва диспетчер вақтро тахминӣ
мегузорад. Манъи сахт дар ин ҷо кори ВОҚЕИРО мешикаст: агент ба ҷои ислоҳи
ҷадвал сабтро умуман намекард ва мо намоишро аз даст медодем — яъне маҳз он
маълумотеро, ки талаботи марҳилаи deal ба он такя мекунад. Бинобар ин пешфарз
``warnings[]`` аст, ва ҳар кас ки манъи сахтро мехоҳад (диспетчерӣ, интеграция)
дар payload ``strict=true`` мефиристад ва ``activity_schedule_conflict`` (409)
мегирад.
"""

from __future__ import annotations

import logging
from collections.abc import Callable
from typing import Any

from django.db import transaction

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.properties.models import Unit

from . import events, services_interests
from .models import CRMHistorySource, PropertyShowing, ShowingStatusHistory, UnitInterest

log = logging.getLogger("buildhub.crm")

#: Slug-и entity барои audit ва ``lock_and_check``.
SHOWING_ENTITY = "crm_showing"

VIEW_PERMISSION = "crm_showing.view"
CREATE_PERMISSION = "crm_showing.create"
UPDATE_PERMISSION = "crm_showing.update"
CANCEL_PERMISSION = "crm_showing.cancel"

#: Майдонҳое, ки ``update_showing`` тағйир дода метавонад — рӯйхати САФЕД.
#:
#: ``status``, ``outcome`` ва ``reminder_sent_at`` дар ин ҷо НЕСТАНД: ҳар кадоми
#: онҳо танҳо аз амали худ мегузарад. Пайвандҳо (``contact``/``lead``/
#: ``opportunity``/``unit``) низ нестанд — иваз кардани онҳо намоишро аз як
#: занҷири фурӯш ба дигараш мекӯчонд ва ҳам таърихи ҳарду занҷир, ҳам сатри
#: худкори ``UnitInterest`` дурӯғ мешуданд. Рӯйхати сиёҳ намегирем, зеро майдони
#: НАВИ модел он гоҳ худ аз худ таҳриршаванда мешуд.
UPDATABLE_FIELDS: tuple[str, ...] = (
    "assigned_agent",
    "scheduled_start",
    "scheduled_end",
    "meeting_location",
    "customer_comment",
    "agent_comment",
    "next_step",
)

#: Ҳолатҳое, ки намоиш дар онҳо ҳанӯз «зинда» аст ва ҷои вақтро банд мекунад.
ACTIVE_STATUSES: tuple[str, ...] = (
    PropertyShowing.Status.SCHEDULED,
    PropertyShowing.Status.CONFIRMED,
    PropertyShowing.Status.RESCHEDULED,
)

#: Ҳолатҳои хотимавӣ — аз онҳо ягон гузариш намебарояд.
TERMINAL_STATUSES: tuple[str, ...] = (
    PropertyShowing.Status.COMPLETED,
    PropertyShowing.Status.CANCELLED,
)

#: Ҳолатҳое, ки барои онҳо ``reschedule`` маъно дорад.
RESCHEDULABLE_STATUSES: tuple[str, ...] = (*ACTIVE_STATUSES, PropertyShowing.Status.NO_SHOW)


# --- Сиёсати ҳолати объект ---------------------------------------------------
#: Ҳолатҳое, ки намоиши навро ҲЕҶ ГОҲ иҷозат намедиҳанд.
#:
#: ``archived`` объекти аз ҳисоб бароварда аст — он дигар ба каталог намегардад,
#: бинобар ин «нишон додани» он ба мизоҷ маъно надорад ва ``force`` кӯмак
#: намекунад (ҳамон қоидаи ``services_interests.BLOCKED_UNIT_STATUSES``).
BLOCKED_UNIT_STATUSES: tuple[str, ...] = (Unit.Status.ARCHIVED,)

#: Ҳолатҳое, ки танҳо бо ``force=True`` мегузаранд ва ОГОҲӢ бармегардонанд.
#:
#: ``sold``/``cancelled`` — объект аз бозор баромадааст. Вале намоиши он ҳанӯз
#: маъно дорад: онро ҳамчун НАМУНА (планировкаи якхела дар ошёнаи дигар) нишон
#: медиҳанд ва фурӯш метавонад бекор шавад. Барои ҳамин на манъ, балки иҷозат бо
#: ҷавобгарии ошкорои иҷрокунанда.
FORCE_REQUIRED_UNIT_STATUSES: tuple[str, ...] = (Unit.Status.SOLD, Unit.Status.CANCELLED)


# --- Матритсаи гузариш -------------------------------------------------------
def showing_transitions() -> dict[str, set[str]]:
    """Матритсаи AUTHORITATIVE-и гузаришҳои ҳолати намоиш.

    ``completed`` ва ``cancelled`` ТЕРМИНАЛӢанд: намоиш далели таърихист ва
    «эҳё»-и он ҳисоботи талаботи марҳилаи deal-ро бемаъно мекард (як deal
    метавонист бо як намоиши борҳо аз нав кушодашуда тамоми қубурро гузарад).

    ``rescheduled`` ҳолати ГУЗАРАНДА аст — «вақт кӯчид, тасдиқи нав ҳанӯз нест».
    Аз он се роҳ мебарояд: ``scheduled`` (вақти нав қатъӣ шуд), ``confirmed``
    (мизоҷ ҳамон ҷо тасдиқ кард) ва ``cancelled``.

    ``no_show`` терминалӣ НЕСТ: мизоҷи наомада одатан ба вақти дигар кӯчонида
    мешавад (``rescheduled``) — вале ин гузариш иҷозати ``crm_showing.update``
    талаб мекунад, то оморти «мизоҷ наомад» бо як пахш пок карда нашавад.
    """
    s = PropertyShowing.Status
    return {
        s.SCHEDULED: {s.CONFIRMED, s.RESCHEDULED, s.CANCELLED, s.NO_SHOW, s.COMPLETED},
        s.CONFIRMED: {s.COMPLETED, s.RESCHEDULED, s.CANCELLED, s.NO_SHOW},
        s.RESCHEDULED: {s.SCHEDULED, s.CONFIRMED, s.CANCELLED},
        s.COMPLETED: set(),
        s.CANCELLED: set(),
        s.NO_SHOW: {s.RESCHEDULED},
    }


#: Ҳолатҳои ҳадаф, ки сабаби ҳатмӣ талаб мекунанд.
_REASON_REQUIRED_TARGETS = frozenset(
    {PropertyShowing.Status.CANCELLED, PropertyShowing.Status.NO_SHOW}
)

#: Ҳолатҳои ҳадаф, ки ``outcome``-и ҳатмӣ талаб мекунанд.
_OUTCOME_REQUIRED_TARGETS = frozenset({PropertyShowing.Status.COMPLETED})

#: Гузаришҳое, ки вақти НАВ талаб мекунанд (танҳо аз ``reschedule`` мегузаранд).
_SCHEDULE_REQUIRED_TARGETS = frozenset(
    {PropertyShowing.Status.RESCHEDULED, PropertyShowing.Status.SCHEDULED}
)


def allowed_showing_targets(current: str) -> set[str]:
    """Ҳамаи ҳолатҳое, ки аз ҳолати ҷорӣ мувофиқи матритса дастрасанд."""
    return showing_transitions().get(current, set())


def showing_transition_requires_reason(to_status: str) -> bool:
    """Оё ин ҳолати ҳадаф сабаби ҳатмӣ мехоҳад? (``cancel`` ва ``no_show``)"""
    return to_status in _REASON_REQUIRED_TARGETS


def showing_transition_requires_outcome(to_status: str) -> bool:
    """Оё ин ҳолати ҳадаф натиҷаи (``outcome``) ҳатмӣ мехоҳад? (``complete``)"""
    return to_status in _OUTCOME_REQUIRED_TARGETS


def showing_transition_requires_schedule(to_status: str) -> bool:
    """Оё ин ҳолати ҳадаф вақти НАВ мехоҳад?

    ``rescheduled`` ва бозгашт ба ``scheduled`` танҳо аз ``reschedule``
    мегузаранд: «кӯчонидан» бе вақти нав маъно надорад.
    """
    return to_status in _SCHEDULE_REQUIRED_TARGETS


def allowed_showing_transitions_detail(current: str) -> list[dict]:
    """Барои API: гузаришҳои дастрас бо талаботи сабаб, натиҷа ва вақт."""
    return sorted(
        (
            {
                "to_status": target,
                "requires_reason": showing_transition_requires_reason(target),
                "requires_outcome": showing_transition_requires_outcome(target),
                "requires_schedule": showing_transition_requires_schedule(target),
            }
            for target in allowed_showing_targets(current)
        ),
        key=lambda item: item["to_status"],
    )


def reschedule_target(current: str) -> str:
    """Ҳолати ҳадафи амали ``reschedule`` барои ҳолати ҷорӣ.

    Аз ҳолати зинда/наомада намоиш аввал ба ``rescheduled`` меафтад («вақт
    кӯчид, тасдиқи нав нест»), ва азнавтаъинкунии НАВБАТӢ онро ба ``scheduled``
    бармегардонад — маҳз ҳамон гузариши ``rescheduled -> scheduled (бо вақти
    нав)``-и матритса. Ҳамин тавр ҳисоботи «чанд бор кӯчид» худ аз худ
    ҷамъ мешавад ва ягон гузариши матритса берун намемонад.
    """
    s = PropertyShowing.Status
    return s.SCHEDULED if current == s.RESCHEDULED else s.RESCHEDULED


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

    ``outcome`` маҳз он чизест, ки намоишро ба маълумот табдил медиҳад:
    «объектро нишон додем» бе «ба мизоҷ маъқул шуд/нашуд ва чаро» ба ҳисобот ва
    ба талаботи марҳилаи ``negotiation`` ҳеҷ чиз намедиҳад. Барои ҳамин хотима
    бе он умуман имконнопазир аст.
    """
    cleaned = (outcome or "").strip()
    if not cleaned:
        raise err.ValidationError(
            "Барои хотимаи намоиш натиҷа (outcome) ҳатмист.",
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


def _guard_links(*, contact, lead, opportunity) -> None:
    """Мувофиқати lead / opportunity / contact-ро месанҷад.

    Ҳамон ду инварианти ``services_interests._guard_links``, ва ин ҷо онҳо
    ҳатмитаранд: намоиш метавонад сатри ``UnitInterest``-ро ХУДКОР созад, ва он
    сатр маҳз ҳамин пайвандҳоро мерос мегирад. Агар deal ба lead-и дигар ё
    контакти дигар тааллуқ дошта бошад, як намоиш ду занҷири фурӯшро ба ҳам
    мечаспонд ва ҳисоботи талабот бемаъно мешуд.
    """
    if lead is not None and opportunity is not None and opportunity.lead_id != lead.pk:
        raise err.ValidationError(
            "Deal ба ин lead тааллуқ надорад.",
            details={
                "field": "opportunity",
                "reason": "opportunity_lead_mismatch",
                "lead_id": str(lead.pk),
                "opportunity_lead_id": (str(opportunity.lead_id) if opportunity.lead_id else None),
            },
        )
    for name, holder in (("lead", lead), ("opportunity", opportunity)):
        if holder is None:
            continue
        if holder.contact_id != contact.pk:
            raise err.ValidationError(
                "Контакт ба ин lead/deal мувофиқ нест.",
                details={
                    "field": "contact",
                    "reason": f"{name}_contact_mismatch",
                    "contact_id": str(contact.pk),
                    "expected_contact_id": str(holder.contact_id),
                },
            )


def _guard_agent(company, agent) -> None:
    """``assigned_agent`` бояд узви ФАЪОЛИ ҳамон ширкат бошад.

    Санҷиш маҳз дар ин ҷост, на дар serializer: ID-и корбар (бар хилофи объекти
    tenant-owned) дар queryset-и филтршуда «худ аз худ» ноаён намешавад, бинобар
    ин бе ин санҷиш намоишро ба корбари ширкати ДИГАР таъин кардан мумкин мебуд —
    ва ӯ онро дар тақвими худ медид.
    """
    if agent is None:
        return
    from apps.memberships.models import Membership

    is_member = Membership.objects.filter(
        company=company, user=agent, status=Membership.Status.ACTIVE
    ).exists()
    if not is_member:
        raise err.CrossTenantReference(
            "Агент бояд узви фаъоли ҳамин ширкат бошад.",
            details={"field": "assigned_agent", "entity": "user", "user_id": str(agent.pk)},
        )


def _guard_schedule(scheduled_start, scheduled_end) -> None:
    """``scheduled_end >= scheduled_start`` — хатои ВОЗЕҲ, на 500-и constraint.

    Дар база ``ck_showing_time_order`` ҳам ҳаст, вале он ``IntegrityError``
    медиҳад ва корбар «server error» мебинад. Ин ҷо ҳамон қоида пеш аз навиштан
    ба хатои 400-и фаҳмо бо номи майдон табдил меёбад.
    """
    if scheduled_start is None or scheduled_end is None:
        raise err.ValidationError(
            "Вақти оғоз ва анҷоми намоиш ҳатмист.",
            details={"fields": ["scheduled_start", "scheduled_end"], "reason": "schedule_required"},
        )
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


def _lock_unit(*, unit_id, company) -> Unit:
    """Сатри объектро қулф мекунад (бе санҷиши version).

    Қулф лозим аст, то байни хондани ҳолат ва навиштани намоиш касе объектро ба
    ``sold``/``archived`` набарад — вагарна сиёсати ҳолат ба маълумоти кӯҳна асос
    меёфт (ҳамон қоидаи ``services_interests._lock_unit``).
    """
    unit = Unit.objects.for_company(company).select_for_update().filter(pk=unit_id).first()
    if unit is None:
        raise err.NotFound()
    return unit


def evaluate_unit_status(unit: Unit, *, force: bool = False) -> list[dict[str, Any]]:
    """Сиёсати ҳолати объектро татбиқ мекунад ва рӯйхати ОГОҲӢ бармегардонад.

    Сиёсати пурра (ҳуҷҷати расмии ин қоида маҳз ҳамин docstring аст):

    * ``archived`` -> РАД: ``unit_not_available``; ``force`` кӯмак намекунад;
    * ``sold``, ``cancelled`` -> бе ``force=True`` РАД (``unit_not_available``);
      бо ``force=True`` иҷозат, вале дар ҷавоб ``warnings: [...]``;
    * ҳамаи ҳолатҳои дигар (``draft``, ``available``, ``reserved``, ``booked``,
      ``blocked``, ``not_for_sale``) -> иҷозат бе огоҳӣ.

    Фарқ аз ``services_interests.evaluate_unit_status`` қасдан аст: он ҷо сабти
    таваҷҷуҳ ба объекти машғул ОГОҲӢ мегирад, зеро он ваъдаи фурӯш аст. Намоиш
    бошад ваъда нест — объекти банд ё баста бемалол нишон дода мешавад
    (планировка, манзара, ҳамсоягӣ), бинобар ин барои он огоҳии зиёдатӣ намедиҳем.
    """
    status = unit.status
    base_details: dict[str, Any] = {"unit_id": str(unit.pk), "status": status}

    if status in BLOCKED_UNIT_STATUSES:
        raise err.UnitNotAvailable(
            "Объекти бойгонишуда намоиш дода намешавад.",
            details={**base_details, "reason": "unit_archived", "forceable": False},
        )

    if status in FORCE_REQUIRED_UNIT_STATUSES:
        if not force:
            raise err.UnitNotAvailable(
                "Объект аз бозор баромадааст; барои намоиш ``force`` лозим аст.",
                details={**base_details, "reason": "unit_closed", "forceable": True},
            )
        return [
            {
                "code": "unit_closed",
                "status": status,
                "message": "Объект аз бозор баромадааст — намоиш бо ҷавобгарии иҷрокунанда шуд.",
            }
        ]
    return []


# --- Бархӯрди ҷадвал ---------------------------------------------------------
def find_schedule_conflict(
    company,
    *,
    agent,
    scheduled_start,
    scheduled_end,
    exclude_pk=None,
) -> PropertyShowing | None:
    """Намоиши дигари ҳамон агентро дар ҳамон фосила меёбад (ё ``None``).

    Ду фосила мепайванданд, агар ``start < other_end`` ВА ``end > other_start``
    бошад. Ламси канорҳо (10:00–11:00 ва 11:00–12:00) бархӯрд ҲИСОБ НАМЕШАВАД —
    вагарна ҷадвали пайдарпайи муқаррарии агент рад мешуд.

    Танҳо намоишҳои ЗИНДА (``scheduled``/``confirmed``/``rescheduled``) ҳисоб
    мешаванд: намоиши бекоршуда, анҷомёфта ё нашуда ҷои вақтро банд намекунад.
    """
    if agent is None or scheduled_start is None or scheduled_end is None:
        return None
    queryset = PropertyShowing.objects.for_company(company).filter(
        assigned_agent=agent,
        status__in=ACTIVE_STATUSES,
        scheduled_start__lt=scheduled_end,
        scheduled_end__gt=scheduled_start,
    )
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    return queryset.order_by("scheduled_start").first()


def evaluate_schedule_conflict(
    company,
    *,
    agent,
    scheduled_start,
    scheduled_end,
    strict: bool = False,
    exclude_pk=None,
) -> list[dict[str, Any]]:
    """Бархӯрди ҷадвалро ба ОГОҲӢ (пешфарз) ё ба хатои 409 (``strict``) табдил медиҳад.

    Сабаби интихоби огоҳӣ ҳамчун пешфарз пурра дар docstring-и модул шарҳ дода
    шудааст: агентҳо аксаран вохӯриҳои паиҳам доранд ва манъи сахт кори воқеиро
    мешиканад — сабт умуман нашуда мемонад ва мо намоишро аз даст медиҳем.
    """
    conflict = find_schedule_conflict(
        company,
        agent=agent,
        scheduled_start=scheduled_start,
        scheduled_end=scheduled_end,
        exclude_pk=exclude_pk,
    )
    if conflict is None:
        return []
    details = {
        "reason": "agent_busy",
        "showing_id": str(conflict.pk),
        "assigned_agent": str(agent.pk),
        "scheduled_start": conflict.scheduled_start.isoformat(),
        "scheduled_end": conflict.scheduled_end.isoformat(),
    }
    if strict:
        raise err.ActivityScheduleConflict(
            "Агент дар ин фосилаи вақт намоиши дигар дорад.", details=details
        )
    return [
        {
            "code": "agent_schedule_overlap",
            "message": "Агент дар ин фосилаи вақт намоиши дигар дорад.",
            **details,
        }
    ]


# --- Таърих, аудит, огоҳинома ------------------------------------------------
def record_history(
    showing: PropertyShowing,
    *,
    from_status: str,
    to_status: str,
    reason: str,
    source: str,
    metadata: dict | None,
    actor_role: str,
    version_before: int | None,
    actor,
) -> ShowingStatusHistory:
    """Сатри append-only-и таърих."""
    return ShowingStatusHistory.objects.create(
        company=showing.company,
        showing=showing,
        from_status=from_status or "",
        to_status=to_status or "",
        reason=reason or "",
        source=source,
        metadata=metadata or {},
        actor_role=actor_role or "",
        version_before=version_before,
        version_after=showing.row_version,
        changed_by=actor,
    )


def _audit_showing(
    action: str,
    showing: PropertyShowing,
    *,
    actor,
    old: dict | None = None,
    new: dict | None = None,
    reason: str = "",
    severity: str = "notice",
) -> None:
    audit.record(
        f"{SHOWING_ENTITY}.{action}",
        company=showing.company,
        actor=actor,
        entity_type=SHOWING_ENTITY,
        entity_id=showing.pk,
        entity_label=str(showing)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        source="service",
    )


def event_payload(showing: PropertyShowing) -> dict[str, Any]:
    """Бадани МИНИМАЛИИ рӯйдод — бе матн ва бе маълумоти шахсӣ.

    Рӯйдод ба ҳамаи мизоҷони ба канали ширкат пайвастшуда меравад, бинобар ин
    ``meeting_location``, ``customer_comment``, ``agent_comment``, ``outcome`` ва
    ``next_step`` ба он ҲЕҶ ГОҲ намераванд: дар онҳо ном, суроға, телефон ва
    шартҳои шахсии муштарӣ буда метавонад. Гиранда бо ``showing_id`` худаш
    сатрро аз API мехонад ва он ҷо иҷозат аллакай санҷида мешавад.
    """
    return {
        "showing_id": str(showing.pk),
        "status": showing.status,
        "unit_id": str(showing.unit_id) if showing.unit_id else None,
        "contact_id": str(showing.contact_id) if showing.contact_id else None,
        "lead_id": str(showing.lead_id) if showing.lead_id else None,
        "opportunity_id": str(showing.opportunity_id) if showing.opportunity_id else None,
        "assigned_agent": str(showing.assigned_agent_id) if showing.assigned_agent_id else None,
        "scheduled_start": showing.scheduled_start.isoformat(),
        "scheduled_end": showing.scheduled_end.isoformat(),
    }


def _broadcast(showing: PropertyShowing, event: str) -> None:
    """Рӯйдоди realtime (best-effort) — бадана МИНИМАЛӢ.

    Хатои қабати рӯйдод ҳеҷ гоҳ амали домениро вайрон намекунад: намоиш аллакай
    дар база сабт шудааст.

    Webhook-и берунӣ ҳатман пас аз commit — ниг. ``publish_inventory_event``.
    """
    from apps.integrations.hooks import publish_inventory_event

    payload = event_payload(showing)
    events.broadcast_crm(showing.company_id, event, payload)
    publish_inventory_event(showing.company_id, event, payload)


def _notify(
    showing: PropertyShowing, *, actor, recipient, event: str, title: str, body: str = ""
) -> None:
    """Огоҳиномаи best-effort. Худи иҷрокунанда огоҳинома намегирад.

    ``body`` ҳеҷ гоҳ матни намоишро дар бар намегирад — ҳамон сабаби
    ``event_payload``: огоҳинома дар паёмак/push-и берунӣ низ пайдо шуда
    метавонад.
    """
    if recipient is None or (actor is not None and recipient.pk == actor.pk):
        return
    from apps.notifications import services as notifications

    try:
        notifications.notify(
            company=showing.company,
            recipient=recipient,
            type=event,
            title=title,
            body=body,
            data={"showing_id": str(showing.pk), "status": showing.status},
        )
    except Exception:  # pragma: no cover - огоҳинома best-effort аст
        log.debug("crm_showing_notify_failed", extra={"showing_id": str(showing.pk)})


#: Ҳолат -> номи рӯйдод. Дар як ҷо нигоҳ дошта мешавад, то муҳаррик ва рӯпӯшҳо
#: ҳамон як номро истифода баранд ва номи нав фаромӯш нашавад.
_STATUS_EVENTS: dict[str, str] = {
    PropertyShowing.Status.SCHEDULED: events.SHOWING_SCHEDULED,
    PropertyShowing.Status.CONFIRMED: events.SHOWING_CONFIRMED,
    PropertyShowing.Status.RESCHEDULED: events.SHOWING_RESCHEDULED,
    PropertyShowing.Status.COMPLETED: events.SHOWING_COMPLETED,
    PropertyShowing.Status.CANCELLED: events.SHOWING_CANCELLED,
    PropertyShowing.Status.NO_SHOW: events.SHOWING_NO_SHOW,
}


# --- Сатри худкори UnitInterest ----------------------------------------------
def ensure_unit_interest(
    showing: PropertyShowing,
    *,
    actor=None,
    force: bool = False,
    has_permission: Callable[[str], bool] | None = None,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[UnitInterest | None, list[dict[str, Any]]]:
    """Барои (deal, объект) сатри ``UnitInterest``-и фаъолро КАФОЛАТ медиҳад.

    Қоида:

    * агар намоиш ба ``opportunity`` пайваст НАБОШАД, ҳеҷ таваҷҷуҳ сохта
      намешавад — ``UnitInterest`` танҳо дар доираи deal маъно дорад
      (``uq_unit_interest_opp_unit`` низ маҳз бо ``opportunity`` кор мекунад), ва
      сатри «бесоҳиб» дар ҳисоботи талабот танҳо садо (noise) мебуд;
    * агар барои ҳамон (deal, объект) аллакай таваҷҷуҳи ФАЪОЛ бошад, сатри нав
      сохта НАМЕШАВАД — намоиши такрорӣ набояд рӯйхати интихоби мизоҷро дубора
      кунад ва дараҷаи аллакай баландшударо ба ``viewed`` паст занад;
    * вагарна сатри нав бо ``source="showing"`` ва
      ``interest_level="viewed"`` сохта мешавад. Маҳз ``showing`` (на
      ``manual``) — ниг. docstring-и ``CRMHistorySource.SHOWING``: ҳисоботи
      «таваҷҷуҳ аз куҷо меояд» бояд интихоби бошууронаи агентро аз сабти худкори
      ҷараёни намоиш ҷудо кунад.

    Таваҷҷуҳ ТАЪСИРИ ПАҲЛӮИСТ, на мақсади амал: агар сохтани он рад шавад
    (масалан иҷозати ``crm_unit_interest.manage`` барои объекти ``sold`` нест),
    худи намоиш НАБОЯД шикаст хӯрад — хато ба ``warnings`` табдил меёбад.
    """
    if showing.opportunity_id is None:
        return None, []

    existing = services_interests.active_duplicate(
        showing.company, opportunity_id=showing.opportunity_id, unit_id=showing.unit_id
    )
    if existing is not None:
        return existing, []

    try:
        interest, _warnings = services_interests.create_interest(
            company=showing.company,
            contact=showing.contact,
            unit=showing.unit,
            opportunity=showing.opportunity,
            actor=actor,
            interest_level=UnitInterest.InterestLevel.VIEWED,
            source=CRMHistorySource.SHOWING,
            force=force,
            has_permission=has_permission,
            actor_role=actor_role,
            metadata={**(metadata or {}), "showing_id": str(showing.pk)},
        )
    except err.AppError as exc:
        log.info(
            "crm_showing_interest_skipped",
            extra={"showing_id": str(showing.pk), "code": exc.code},
        )
        return None, [
            {
                "code": "unit_interest_not_created",
                "reason": exc.code,
                "message": "Сатри худкори таваҷҷуҳ сохта нашуд — намоиш бетаъсир монд.",
            }
        ]
    return interest, []


# --- A) сохтан ---------------------------------------------------------------
def create_showing(
    *,
    company,
    contact,
    unit,
    scheduled_start,
    scheduled_end,
    actor=None,
    lead=None,
    opportunity=None,
    assigned_agent=None,
    meeting_location: str = "",
    customer_comment: str = "",
    agent_comment: str = "",
    next_step: str = "",
    strict: bool = False,
    force: bool = False,
    has_permission: Callable[[str], bool] | None = None,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[PropertyShowing, list[dict[str, Any]]]:
    """Намоиши навро месозад — ҳамеша дар ҳолати ``scheduled``.

    Тартиб: санҷиши tenant ва пайвандҳо -> агент -> ҷадвал -> қулфи объект ->
    сиёсати ҳолати объект -> бархӯрди ҷадвал -> ``INSERT`` -> сатри худкори
    ``UnitInterest`` -> сатри аввали таърих -> audit -> огоҳинома/рӯйдод.

    ``status`` параметр НЕСТ ва ҳеҷ гоҳ намешавад: намоиш танҳо аз ``scheduled``
    сар мешавад ва ҳар ҳаракати минбаъда бояд аз матритса ва таърих гузарад.
    Вагарна имконе пайдо мешуд, ки касе намоишро фавран ``completed`` созад ва
    марҳилаи ``negotiation``-и deal-ро бе ягон вохӯрии воқеӣ кушояд.

    Бармегардонад: ``(showing, warnings)`` — ``warnings`` рӯйхати dict аст ва
    ҳатто ҳангоми муваффақият холӣ буда метавонад.
    """
    _same_company(company, contact, unit, lead, opportunity)
    _guard_links(contact=contact, lead=lead, opportunity=opportunity)
    _guard_agent(company, assigned_agent)
    _guard_schedule(scheduled_start, scheduled_end)

    with transaction.atomic():
        locked_unit = _lock_unit(unit_id=unit.pk, company=company)
        warnings = evaluate_unit_status(locked_unit, force=force)
        warnings += evaluate_schedule_conflict(
            company,
            agent=assigned_agent,
            scheduled_start=scheduled_start,
            scheduled_end=scheduled_end,
            strict=strict,
        )
        showing = PropertyShowing.objects.create(
            company=company,
            contact=contact,
            lead=lead,
            opportunity=opportunity,
            unit=locked_unit,
            scheduled_start=scheduled_start,
            scheduled_end=scheduled_end,
            assigned_agent=assigned_agent,
            status=PropertyShowing.Status.SCHEDULED,
            meeting_location=(meeting_location or "")[:255],
            customer_comment=(customer_comment or "")[:512],
            agent_comment=(agent_comment or "")[:512],
            next_step=(next_step or "")[:255],
            created_by=actor,
        )
        _interest, interest_warnings = ensure_unit_interest(
            showing,
            actor=actor,
            force=force,
            has_permission=has_permission,
            actor_role=actor_role,
            metadata=metadata,
        )
        warnings += interest_warnings
        record_history(
            showing,
            from_status="",
            to_status=showing.status,
            reason="",
            source=source,
            metadata={
                **(metadata or {}),
                "created": True,
                "warnings": [item["code"] for item in warnings],
            },
            actor_role=actor_role,
            version_before=None,
            actor=actor,
        )
        _audit_showing(
            "created",
            showing,
            actor=actor,
            new={
                "status": showing.status,
                "unit_id": str(showing.unit_id),
                "assigned_agent": (
                    str(showing.assigned_agent_id) if showing.assigned_agent_id else None
                ),
                "warnings": [item["code"] for item in warnings],
            },
        )

    _notify(
        showing,
        actor=actor,
        recipient=showing.assigned_agent,
        event="crm.showing.scheduled",
        title="Ба шумо намоиши нав таъин шуд",
    )
    _broadcast(showing, events.SHOWING_SCHEDULED)
    return showing, warnings


# --- B) навсозӣ --------------------------------------------------------------
def _audit_value(value: Any) -> Any:
    """Қимати майдонро барои журнал ба шакли JSON-бехатар меорад."""
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if hasattr(value, "isoformat"):
        return value.isoformat()
    return str(getattr(value, "pk", value))


def update_showing(
    *,
    showing: PropertyShowing,
    actor=None,
    expected_version: int,
    strict: bool = False,
    actor_role: str = "",
    history_source: str = CRMHistorySource.MANUAL,
    metadata: dict | None = None,
    **fields: Any,
) -> tuple[PropertyShowing, list[dict[str, Any]]]:
    """Майдонҳои «мулоим»-и намоишро тағйир медиҳад (ниг. ``UPDATABLE_FIELDS``).

    ``status`` дар ин ҷо НЕСТ ва дар serializer-и навишт низ нест: гузариш танҳо
    аз ``change_showing_status`` ва рӯпӯшҳои он мегузарад, вагарна як ``PATCH``-и
    оддии «ислоҳи ҷои вохӯрӣ» метавонист намоишро бе таърих, бе аудит ва бе
    санҷиши матритса ``completed`` кунад — ва ҳамон лаҳза талаботи марҳилаи
    ``negotiation`` иҷрошуда ҳисоб мешуд.

    Намоиши хотимаёфта (``completed``/``cancelled``) таҳрир НАМЕШАВАД: он аллакай
    далели таърихист ва ``reopen`` барои намоиш умуман вуҷуд надорад.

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

    warnings: list[dict[str, Any]] = []
    with transaction.atomic():
        locked = lock_and_check(
            PropertyShowing,
            pk=showing.pk,
            company=showing.company,
            expected_version=expected_version,
            entity_type=SHOWING_ENTITY,
        )
        if locked.status in TERMINAL_STATUSES:
            raise err.InvalidActivityTransition(
                "Намоиши хотимаёфта таҳрир намешавад.",
                details={"from": locked.status, "reason": "terminal_status"},
            )

        if "assigned_agent" in fields:
            _guard_agent(locked.company, fields["assigned_agent"])

        start = fields.get("scheduled_start", locked.scheduled_start)
        end = fields.get("scheduled_end", locked.scheduled_end)
        _guard_schedule(start, end)

        previous_agent_id = locked.assigned_agent_id
        touched: list[str] = []
        old_values: dict[str, Any] = {}
        for name in UPDATABLE_FIELDS:
            if name not in fields:
                continue
            old_values[name] = _audit_value(getattr(locked, name))
            setattr(locked, name, fields[name])
            touched.append(name)

        if not touched:
            return locked, warnings

        if {"scheduled_start", "scheduled_end", "assigned_agent"} & set(touched):
            warnings += evaluate_schedule_conflict(
                locked.company,
                agent=locked.assigned_agent,
                scheduled_start=locked.scheduled_start,
                scheduled_end=locked.scheduled_end,
                strict=strict,
                exclude_pk=locked.pk,
            )

        locked.row_version += 1
        locked.save(update_fields=[*dict.fromkeys(touched), "row_version", "updated_at"])
        _audit_showing(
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

    if locked.assigned_agent_id is not None and locked.assigned_agent_id != previous_agent_id:
        _notify(
            locked,
            actor=actor,
            recipient=locked.assigned_agent,
            event="crm.showing.scheduled",
            title="Ба шумо намоиш таъин шуд",
        )
    return locked, warnings


# --- C) муҳаррики гузариш ----------------------------------------------------
def _guard_transition(locked: PropertyShowing, to_status: str) -> None:
    """Матритса + ҳолатҳои терминалӣ. Ҳатман дар дохили қулф даъват шавад."""
    current = locked.status
    allowed = allowed_showing_targets(current)
    if to_status in allowed:
        return
    details: dict[str, Any] = {"from": current, "to": to_status, "allowed": sorted(allowed)}
    if current in TERMINAL_STATUSES:
        details["reason"] = "terminal_status"
    raise err.InvalidActivityTransition(
        "Гузариши ҳолати намоиш иҷозат дода намешавад.", details=details
    )


def change_showing_status(
    *,
    showing: PropertyShowing,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    outcome: str = "",
    scheduled_start=None,
    scheduled_end=None,
    strict: bool = False,
    extra_fields: dict | None = None,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[PropertyShowing, ShowingStatusHistory, list[dict[str, Any]]]:
    """Муҳаррики ЯГОНАИ ҳамаи гузаришҳои ҳолати намоиш.

    ``confirm``/``complete``/``cancel``/``reschedule``/``mark_no_show`` танҳо
    рӯпӯшҳои ҳамин функсияанд. Гузаришҳое, ки ҳанӯз endpoint-и худро надоранд
    (масалан ``no_show``-и худкор аз job-и ёддиҳонӣ), маҳз аз ҳамин ҷо мегузаранд
    — ҳамин тавр ҳама як матритса, як таърих ва як аудитро истифода мебаранд.

    Талаботи домен ин ҷо марказонида шудааст, новобаста аз он ки даъват аз кадом
    роҳ омад:

    * ``outcome`` барои ``completed`` ҲАТМист;
    * ``reason`` барои ``cancelled`` ва ``no_show`` ҲАТМист;
    * вақти НАВ барои ``rescheduled``/бозгашт ба ``scheduled`` ҲАТМист.

    Бармегардонад: ``(showing, history, warnings)``.
    """
    warnings: list[dict[str, Any]] = []
    with transaction.atomic():
        locked = lock_and_check(
            PropertyShowing,
            pk=showing.pk,
            company=showing.company,
            expected_version=expected_version,
            entity_type=SHOWING_ENTITY,
        )
        _guard_transition(locked, to_status)
        if showing_transition_requires_reason(to_status):
            reason = _require_reason(reason, to=to_status, from_status=locked.status)
        if showing_transition_requires_outcome(to_status):
            outcome = _require_outcome(outcome, to=to_status, from_status=locked.status)
        if showing_transition_requires_schedule(to_status):
            _guard_schedule(scheduled_start, scheduled_end)
            warnings += evaluate_schedule_conflict(
                locked.company,
                agent=locked.assigned_agent,
                scheduled_start=scheduled_start,
                scheduled_end=scheduled_end,
                strict=strict,
                exclude_pk=locked.pk,
            )

        from_status = locked.status
        version_before = locked.row_version
        old_start = locked.scheduled_start
        old_end = locked.scheduled_end

        locked.status = to_status
        touched = ["status"]
        if outcome:
            locked.outcome = outcome
            touched.append("outcome")
        if showing_transition_requires_schedule(to_status):
            locked.scheduled_start = scheduled_start
            locked.scheduled_end = scheduled_end
            # Вақти нав маънои ёддиҳонии навро дорад, вагарна намоиши
            # кӯчонидашуда хомӯшона бе огоҳинома мемонд.
            locked.reminder_sent_at = None
            touched += ["scheduled_start", "scheduled_end", "reminder_sent_at"]
        for field, value in (extra_fields or {}).items():
            setattr(locked, field, value)
            touched.append(field)
        locked.row_version += 1
        locked.save(update_fields=[*dict.fromkeys(touched), "row_version", "updated_at"])

        history_metadata: dict[str, Any] = {
            **(metadata or {}),
            "fields": sorted(set(touched) - {"status"}),
            "warnings": [item["code"] for item in warnings],
        }
        if showing_transition_requires_schedule(to_status):
            history_metadata |= {
                "previous_start": old_start.isoformat() if old_start else None,
                "previous_end": old_end.isoformat() if old_end else None,
                "scheduled_start": locked.scheduled_start.isoformat(),
                "scheduled_end": locked.scheduled_end.isoformat(),
            }
        history = record_history(
            locked,
            from_status=from_status,
            to_status=to_status,
            reason=reason,
            source=source,
            metadata=history_metadata,
            actor_role=actor_role,
            version_before=version_before,
            actor=actor,
        )
        _audit_showing(
            "status_changed",
            locked,
            actor=actor,
            old={"status": from_status},
            new={"status": to_status},
            reason=reason,
            severity=(
                "warning"
                if to_status in (PropertyShowing.Status.CANCELLED, PropertyShowing.Status.NO_SHOW)
                else "notice"
            ),
        )
    _broadcast(locked, _STATUS_EVENTS[to_status])
    return locked, history, warnings


# --- D) рӯпӯшҳои амалҳо ------------------------------------------------------
def confirm_showing(
    *,
    showing: PropertyShowing,
    expected_version: int,
    actor=None,
    reason: str = "",
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[PropertyShowing, ShowingStatusHistory, list[dict[str, Any]]]:
    """Тасдиқи намоиш — мизоҷ омаданашро тасдиқ кард (``scheduled``/``rescheduled``)."""
    confirmed, history, warnings = change_showing_status(
        showing=showing,
        to_status=PropertyShowing.Status.CONFIRMED,
        expected_version=expected_version,
        actor=actor,
        reason=reason,
        source=source,
        actor_role=actor_role,
        metadata={**(metadata or {}), "action": "confirm"},
    )
    _notify(
        confirmed,
        actor=actor,
        recipient=confirmed.assigned_agent,
        event="crm.showing.confirmed",
        title="Намоиш тасдиқ шуд",
    )
    return confirmed, history, warnings


def complete_showing(
    *,
    showing: PropertyShowing,
    expected_version: int,
    outcome: str,
    actor=None,
    next_step: str = "",
    reason: str = "",
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[PropertyShowing, ShowingStatusHistory, list[dict[str, Any]]]:
    """Намоишро хотима медиҳад — ``outcome`` ҲАТМист (ниг. ``_require_outcome``).

    Маҳз ин ҳолат талаботи марҳилаи ``negotiation``-и deal-ро мекушояд, бинобар
    ин он бе натиҷаи сабтшуда имконнопазир аст.
    """
    extra: dict[str, Any] = {}
    if next_step:
        extra["next_step"] = next_step[:255]

    completed, history, warnings = change_showing_status(
        showing=showing,
        to_status=PropertyShowing.Status.COMPLETED,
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
        event="crm.showing.completed",
        title="Намоиш анҷом ёфт",
    )
    return completed, history, warnings


def cancel_showing(
    *,
    showing: PropertyShowing,
    expected_version: int,
    reason: str,
    actor=None,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[PropertyShowing, ShowingStatusHistory, list[dict[str, Any]]]:
    """Намоишро бекор мекунад — ``reason`` ҲАТМист.

    Сабаб маҷбурист, зеро маҳз бекоркуниҳо ҳисоботи «чаро нақшаи намоиш иҷро
    нашуд»-ро месозанд: бе сабаб он ҳисобот танҳо рақами холӣ мемонад.
    """
    cancelled, history, warnings = change_showing_status(
        showing=showing,
        to_status=PropertyShowing.Status.CANCELLED,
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
        recipient=cancelled.assigned_agent,
        event="crm.showing.cancelled",
        title="Намоиш бекор карда шуд",
    )
    return cancelled, history, warnings


def mark_no_show(
    *,
    showing: PropertyShowing,
    expected_version: int,
    reason: str,
    actor=None,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[PropertyShowing, ShowingStatusHistory, list[dict[str, Any]]]:
    """Қайд мекунад, ки мизоҷ наомад — ``reason`` ҲАТМист.

    ``no_show`` терминалӣ нест: аз он ``reschedule`` мебарорад. Вале сабаб
    ҳатмист, зеро маҳз ин ҳолат ба скоринги мизоҷ ва ба нақшаи кории агент
    таъсир мерасонад ва «наомад»-и бесабаб ҳисоботро дурӯғ мекунад.
    """
    missed, history, warnings = change_showing_status(
        showing=showing,
        to_status=PropertyShowing.Status.NO_SHOW,
        expected_version=expected_version,
        actor=actor,
        reason=reason,
        source=source,
        actor_role=actor_role,
        metadata={**(metadata or {}), "action": "mark_no_show"},
    )
    _notify(
        missed,
        actor=actor,
        recipient=missed.created_by,
        event="crm.showing.no_show",
        title="Мизоҷ ба намоиш наомад",
    )
    return missed, history, warnings


def reschedule_showing(
    *,
    showing: PropertyShowing,
    expected_version: int,
    scheduled_start,
    scheduled_end,
    actor=None,
    reason: str = "",
    strict: bool = False,
    source: str = CRMHistorySource.MANUAL,
    actor_role: str = "",
    metadata: dict | None = None,
) -> tuple[PropertyShowing, ShowingStatusHistory, list[dict[str, Any]]]:
    """Вақти намоишро аз нав таъин мекунад.

    Ҳолати ҳадаф аз ``reschedule_target`` меояд: аз ҳолати зинда/наомада намоиш
    ба ``rescheduled`` меафтад, ва азнавтаъинкунии навбатӣ онро ба ``scheduled``
    бармегардонад. Ҳарду вақт ҲАТМианд — «кӯчонидан» бе вақти нав маъно надорад.

    Бархӯрди ҷадвал ин ҷо низ ОГОҲӢ аст (``strict=true`` -> 409): ниг. docstring-и
    модул.
    """
    if showing.status not in RESCHEDULABLE_STATUSES:
        # Санҷиши пешакӣ танҳо барои паёми фаҳмо; санҷиши ҲАҚИҚӢ дар дохили
        # қулфи ``change_showing_status`` аст ва он race-ро низ мебандад.
        raise err.InvalidActivityTransition(
            "Намоиши хотимаёфта аз нав таъин намешавад.",
            details={
                "from": showing.status,
                "reason": "terminal_status",
                "allowed_from": sorted(RESCHEDULABLE_STATUSES),
            },
        )
    target = reschedule_target(showing.status)
    rescheduled, history, warnings = change_showing_status(
        showing=showing,
        to_status=target,
        expected_version=expected_version,
        actor=actor,
        reason=reason,
        scheduled_start=scheduled_start,
        scheduled_end=scheduled_end,
        strict=strict,
        source=source,
        actor_role=actor_role,
        metadata={**(metadata or {}), "action": "reschedule"},
    )
    if target != PropertyShowing.Status.RESCHEDULED:
        # Бозгашт ба ``scheduled`` аз рӯи ҳолат рӯйдоди ``scheduled`` медиҳад,
        # вале барои гиранда ин ҳамоно КӮЧОНИДАНИ вақт аст — бинобар ин
        # ``crm.showing.rescheduled`` низ ошкоро фиристода мешавад.
        _broadcast(rescheduled, events.SHOWING_RESCHEDULED)
    _notify(
        rescheduled,
        actor=actor,
        recipient=rescheduled.assigned_agent,
        event="crm.showing.rescheduled",
        title="Вақти намоиш тағйир ёфт",
    )
    return rescheduled, history, warnings


# --- E) амалҳои иҷозатдодашуда -----------------------------------------------
def allowed_actions(showing: PropertyShowing, *, has_permission: Callable[[str], bool]) -> dict:
    """Амалҳое, ки барои ин сатр ва ин корбар ҳоло имконпазиранд.

    Frontend бояд МАҲЗ ҳаминро истифода барад — матритса ва иҷозатҳо дар server
    тағйир меёбанд ва такрори онҳо дар клиент ҳатман ду нусхаи аз ҳам мондаи
    қоида месозад.
    """
    status = showing.status
    terminal = status in TERMINAL_STATUSES
    targets = allowed_showing_targets(status)
    s = PropertyShowing.Status
    # (амал, шарти ҳолат, иҷозат, сабаб ҳатмист?)
    catalogue: list[tuple[str, bool, str, bool]] = [
        ("view", True, VIEW_PERMISSION, False),
        ("update", not terminal, UPDATE_PERMISSION, False),
        ("confirm", s.CONFIRMED in targets, UPDATE_PERMISSION, False),
        ("complete", s.COMPLETED in targets, UPDATE_PERMISSION, False),
        ("cancel", s.CANCELLED in targets, CANCEL_PERMISSION, True),
        ("reschedule", status in RESCHEDULABLE_STATUSES, UPDATE_PERMISSION, False),
        ("mark_no_show", s.NO_SHOW in targets, UPDATE_PERMISSION, True),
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
        transitions = allowed_showing_transitions_detail(status)
    return {
        "showing_id": str(showing.pk),
        "status": status,
        "row_version": showing.row_version,
        "actions": [item["action"] for item in detailed],
        "allowed_actions": detailed,
        "allowed_status_transitions": transitions,
    }
