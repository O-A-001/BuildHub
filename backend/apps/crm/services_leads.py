"""Қабати хидматии Lead — матритсаи гузариш, таъин ва конверсия.

Ин модул ЯГОНА манбаи ҳақиқат барои ҳолати ``Lead`` аст. Ҳеҷ view,
serializer ё job набояд `lead.status`-ро мустақиман нависад: ҳар гузариш бояд
аз ин ҷо гузарад, вагарна таърих, аудит ва optimistic locking гум мешаванд.

Тартиби ҳатмии ҳар mutation (ҳамон қоидаи Phase 2):

1. ``expected_version`` аз payload гирифта мешавад;
2. ``transaction.atomic()`` кушода мешавад;
3. сатр бо ``lock_and_check`` қулф ва version-и он бо ҳолати ВОҚЕИИ база
   муқоиса мешавад — маҳз дар ин ҷо, на пеш аз қулф;
4. матритсаи гузариш ва сабаби ҳатмӣ санҷида мешаванд;
5. тағйирот навишта мешавад ва ``row_version`` як воҳид зиёд мешавад;
6. сатри append-only-и ``LeadStatusHistory`` илова мешавад;
7. ``audit.record(...)``;
8. огоҳинома ба масъул.

Чаро санҷиш дар ДОХИЛИ қулф аст: агар версияро пеш аз ``select_for_update``
месанҷидем, байни санҷиш ва навиштан дархости дигар метавонист ҳолатро иваз
кунад ва ҳарду гузариш муваффақ мешуданд (масалан ду бор ``lost``).
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from .models import CRMHistorySource, Lead, LeadStatusHistory

if TYPE_CHECKING:  # pragma: no cover - танҳо барои type checker
    from .models import Opportunity

#: Slug-и entity барои audit ва ``lock_and_check``.
LEAD_ENTITY = "crm_lead"

#: Иҷозати иловагӣ барои аз нав кушодани lead-и гумшуда.
REOPEN_PERMISSION = "crm_lead.reopen"


# --- Матритсаи гузариш -------------------------------------------------------
def lead_transitions() -> dict[str, set[str]]:
    """Матритсаи AUTHORITATIVE-и гузаришҳои ҳолати lead.

    ``converted`` ва ``archived`` терминалӣанд. ``lost`` низ бо гузариши оддӣ
    терминалӣ аст: баргаштан ба ``contacted`` танҳо тавассути амали алоҳидаи
    ``reopen`` (иҷозати ``crm_lead.reopen`` + сабаби ҳатмӣ) мумкин аст —
    вагарна «эҳё»-и оммавии lead-ҳои гумшуда оморро бемаъно мекард.
    """
    s = Lead.Status
    return {
        s.NEW: {s.ASSIGNED, s.CONTACTED, s.UNQUALIFIED, s.LOST},
        s.ASSIGNED: {s.CONTACTED, s.UNQUALIFIED, s.LOST},
        s.CONTACTED: {s.QUALIFIED, s.UNQUALIFIED, s.LOST},
        s.QUALIFIED: {s.CONVERTED, s.LOST},
        s.UNQUALIFIED: {s.CONTACTED, s.LOST},
        s.CONVERTED: set(),
        s.LOST: set(),
        s.ARCHIVED: set(),
    }


#: Ҳолатҳое, ки бо `change-status`-и оддӣ дастрас НЕСТАНД — танҳо амали худи
#: онҳо. ``converted`` мисоли равшан аст: гузаштан ба он бе сохтани
#: ``Opportunity`` маънои lead-и «табдилёфта»-и бе deal-ро медиҳад, яъне
#: маълумоти вайрон. Барои ҳамин он танҳо аз `convert_lead` мегузарад.
_ACTION_ONLY_TARGETS: dict[str, str] = {Lead.Status.CONVERTED: "convert"}

#: Ҳолатҳои ҳадаф, ки сабаби ҳатмӣ талаб мекунанд.
_REASON_REQUIRED_TARGETS = frozenset({Lead.Status.UNQUALIFIED, Lead.Status.LOST})


def allowed_lead_targets(current: str) -> set[str]:
    """Ҳамаи ҳолатҳое, ки аз ҳолати ҷорӣ мувофиқи матритса дастрасанд."""
    return lead_transitions().get(current, set())


def manual_lead_targets(current: str) -> set[str]:
    """Ҳолатҳое, ки маҳз бо `change-status` гузошта мешаванд."""
    return allowed_lead_targets(current) - set(_ACTION_ONLY_TARGETS)


def lead_transition_requires_reason(to_status: str) -> bool:
    """Оё ин ҳолати ҳадаф сабаби ҳатмӣ мехоҳад?"""
    return to_status in _REASON_REQUIRED_TARGETS


def allowed_lead_transitions_detail(current: str) -> list[dict]:
    """Барои API: гузаришҳои дастрас бо талаботи сабаб."""
    return sorted(
        (
            {"to_status": target, "requires_reason": lead_transition_requires_reason(target)}
            for target in manual_lead_targets(current)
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
    return cleaned


def _stamp_status_timestamps(lead: Lead, to_status: str, now) -> list[str]:
    """Майдонҳои вақтро мувофиқи ҳолати нав пур мекунад.

    Рӯйхати номи майдонҳои тағйирёфтаро бармегардонад, то ``save`` ҳамеша бо
    ``update_fields``-и дақиқ иҷро шавад (навиштани тамоми сатр метавонад
    тағйироти дархости ҳамзамонро пахш кунад).
    """
    s = Lead.Status
    touched: list[str] = []
    if to_status == s.CONTACTED:
        if lead.first_contact_at is None:
            lead.first_contact_at = now
            touched.append("first_contact_at")
        lead.last_contact_at = now
        touched.append("last_contact_at")
    elif to_status == s.QUALIFIED:
        lead.qualified_at = now
        touched.append("qualified_at")
    elif to_status == s.CONVERTED:
        lead.converted_at = now
        touched.append("converted_at")
    elif to_status == s.LOST:
        lead.lost_at = now
        touched.append("lost_at")
    return touched


def _record_history(
    lead: Lead,
    *,
    from_status: str,
    to_status: str,
    reason: str,
    source: str,
    metadata: dict | None,
    actor_role: str,
    version_before: int,
    actor,
) -> LeadStatusHistory:
    """Сатри append-only-и таърих."""
    return LeadStatusHistory.objects.create(
        company=lead.company,
        lead=lead,
        from_status=from_status,
        to_status=to_status,
        reason=reason or "",
        source=source,
        metadata=metadata or {},
        actor_role=actor_role or "",
        version_before=version_before,
        version_after=lead.row_version,
        changed_by=actor,
    )


def _audit_lead(
    action: str,
    lead: Lead,
    *,
    actor,
    old: dict | None = None,
    new: dict | None = None,
    reason: str = "",
    severity: str = "notice",
) -> None:
    audit.record(
        f"{LEAD_ENTITY}.{action}",
        company=lead.company,
        actor=actor,
        entity_type=LEAD_ENTITY,
        entity_id=lead.pk,
        entity_label=str(lead)[:255],
        old_values=old,
        new_values=new,
        reason=reason,
        severity=severity,
        source="service",
    )


def _notify_assignee(lead: Lead, *, actor, event: str, title: str, body: str = "") -> None:
    """Огоҳиномаи бехатар: набудани масъул ё худи иҷрокунанда — беамал.

    Огоҳинома ҳеҷ гоҳ набояд tranzaksiya-и домениро вайрон кунад, бинобар ин
    хатои қабати огоҳинома фурӯ бурда мешавад — ҳолати lead аллакай сабт шудааст.
    """
    recipient = lead.assigned_to
    if recipient is None or (actor is not None and recipient.pk == actor.pk):
        return
    from apps.notifications import services as notifications

    try:
        notifications.notify(
            company=lead.company,
            recipient=recipient,
            type=event,
            title=title,
            body=body,
            data={"lead_id": str(lead.pk), "status": lead.status},
        )
    except Exception:  # pragma: no cover - огоҳинома best-effort аст
        pass


def _apply_transition(
    locked: Lead,
    *,
    to_status: str,
    reason: str,
    source: str,
    metadata: dict | None,
    actor_role: str,
    actor,
    extra_fields: dict | None = None,
) -> LeadStatusHistory:
    """Гузаришро ба сатри АЛЛАКАЙ ҚУЛФШУДА татбиқ мекунад.

    Ҳамаи амалҳо (change-status, convert, reopen) маҳз ҳаминро истифода
    мебаранд, то навиштани ҳолат, ``row_version`` ва таърих дар ЯК ҷой монад.
    """
    now = timezone.now()
    from_status = locked.status
    version_before = locked.row_version

    locked.status = to_status
    touched = ["status", *_stamp_status_timestamps(locked, to_status, now)]
    for field, value in (extra_fields or {}).items():
        setattr(locked, field, value)
        touched.append(field)
    locked.updated_by = actor
    locked.row_version += 1
    locked.save(update_fields=[*dict.fromkeys(touched), "updated_by", "row_version", "updated_at"])

    return _record_history(
        locked,
        from_status=from_status,
        to_status=to_status,
        reason=reason,
        source=source,
        metadata=metadata,
        actor_role=actor_role,
        version_before=version_before,
        actor=actor,
    )


def _guard_transition(locked: Lead, to_status: str, *, allow_action_only: bool = False) -> None:
    """Матритса + ҳолатҳои терминалӣ. Ҳатман дар дохили қулф даъват шавад."""
    current = locked.status
    if current == Lead.Status.CONVERTED:
        # Коди алоҳида: «аллакай табдил ёфт» аз «гузариши нодуруст» маънои
        # тамоман дигар дорад — клиент бояд ба deal равад, на ҳолатро иваз кунад.
        raise err.LeadAlreadyConverted(
            details={
                "lead_id": str(locked.pk),
                "from": current,
                "to": to_status,
            }
        )
    allowed = allowed_lead_targets(current) if allow_action_only else manual_lead_targets(current)
    if to_status not in allowed:
        details: dict[str, Any] = {
            "from": current,
            "to": to_status,
            "allowed": sorted(manual_lead_targets(current)),
        }
        required_action = _ACTION_ONLY_TARGETS.get(to_status)
        if required_action and to_status in allowed_lead_targets(current):
            # Гузариш худ аз худ дуруст аст, вале роҳи он амали дигар аст.
            details["reason"] = "action_required"
            details["required_action"] = required_action
        raise err.InvalidLeadTransition(details=details)


# --- Амалҳои оммавӣ ----------------------------------------------------------
def change_lead_status(
    lead: Lead,
    *,
    to_status: str,
    expected_version: int,
    actor=None,
    reason: str = "",
    source: str = CRMHistorySource.MANUAL,
    metadata: dict | None = None,
    actor_role: str = "",
) -> tuple[Lead, LeadStatusHistory]:
    """Ҳолати lead-ро бо санҷиши version ва қулфи сатр тағйир медиҳад.

    ``reason`` барои ``-> unqualified`` ва ``-> lost`` ҲАТМист: ин ду ҳолат
    ҳисоботи «чаро мо мизоҷро гум кардем»-ро ташкил медиҳанд ва бе сабаб он
    ҳисобот бемаъно мешавад.
    """
    with transaction.atomic():
        locked = lock_and_check(
            Lead,
            pk=lead.pk,
            company=lead.company,
            expected_version=expected_version,
            entity_type=LEAD_ENTITY,
        )
        _guard_transition(locked, to_status)
        if lead_transition_requires_reason(to_status):
            reason = _require_reason(reason, to=to_status, from_status=locked.status)

        from_status = locked.status
        history = _apply_transition(
            locked,
            to_status=to_status,
            reason=reason,
            source=source,
            metadata=metadata,
            actor_role=actor_role,
            actor=actor,
        )
        _audit_lead(
            "status_changed",
            locked,
            actor=actor,
            old={"status": from_status},
            new={"status": to_status},
            reason=reason,
        )
    _notify_assignee(
        locked,
        actor=actor,
        event="crm_lead.status_changed",
        title="Ҳолати lead тағйир ёфт",
        body=f"{from_status} -> {to_status}",
    )
    return locked, history


def assign_lead(
    lead: Lead,
    *,
    assignee,
    actor=None,
    expected_version: int,
    reason: str = "",
    source: str = CRMHistorySource.MANUAL,
    metadata: dict | None = None,
    actor_role: str = "",
) -> tuple[Lead, LeadStatusHistory]:
    """Масъули lead-ро таъин мекунад.

    ``assignee`` бояд узви ФАЪОЛИ ҲАМОН ширкат бошад. Санҷиш маҳз дар ин ҷост,
    на дар serializer: ID-и корбар (бар хилофи объектҳои tenant-owned) дар
    queryset-и филтршуда «худ аз худ» ноаён намешавад, бинобар ин бе ин санҷиш
    корбари ширкати дигарро таъин кардан мумкин мебуд.

    ``new -> assigned`` ба таври худкор иҷро мешавад: таъини масъул маҳз ҳамон
    воқеаест, ки ҳолати ``assigned``-ро маъно медиҳад.
    """
    from apps.memberships.models import Membership

    if assignee is None:
        raise err.ValidationError("Масъул бояд нишон дода шавад.", details={"field": "assigned_to"})
    is_member = Membership.objects.filter(
        company=lead.company, user=assignee, status=Membership.Status.ACTIVE
    ).exists()
    if not is_member:
        raise err.CrossTenantReference(
            "Масъул бояд узви фаъоли ҳамин ширкат бошад.",
            details={"field": "assigned_to", "entity": "user", "user_id": str(assignee.pk)},
        )

    with transaction.atomic():
        locked = lock_and_check(
            Lead,
            pk=lead.pk,
            company=lead.company,
            expected_version=expected_version,
            entity_type=LEAD_ENTITY,
        )
        if locked.status in (Lead.Status.CONVERTED, Lead.Status.ARCHIVED):
            raise err.InvalidLeadTransition(
                "Lead-и хотимаёфтаро аз нав таъин кардан мумкин нест.",
                details={"from": locked.status, "reason": "terminal_status"},
            )
        previous_assignee = locked.assigned_to_id
        to_status = Lead.Status.ASSIGNED if locked.status == Lead.Status.NEW else locked.status
        assign_metadata = {
            **(metadata or {}),
            "previous_assigned_to": str(previous_assignee) if previous_assignee else None,
            "assigned_to": str(assignee.pk),
        }
        history = _apply_transition(
            locked,
            to_status=to_status,
            reason=reason,
            source=source,
            metadata=assign_metadata,
            actor_role=actor_role,
            actor=actor,
            extra_fields={"assigned_to": assignee},
        )
        _audit_lead(
            "assigned",
            locked,
            actor=actor,
            old={"assigned_to": str(previous_assignee) if previous_assignee else None},
            new={"assigned_to": str(assignee.pk), "status": locked.status},
            reason=reason,
        )
    _notify_assignee(
        locked,
        actor=actor,
        event="crm_lead.assigned",
        title="Ба шумо lead таъин шуд",
        body=locked.title or str(locked.pk),
    )
    return locked, history


def reopen_lead(
    lead: Lead,
    *,
    expected_version: int,
    reason: str,
    actor=None,
    source: str = CRMHistorySource.MANUAL,
    metadata: dict | None = None,
    actor_role: str = "",
) -> tuple[Lead, LeadStatusHistory]:
    """Lead-и гумшударо аз нав мекушояд (``lost -> contacted``).

    Иҷозати ``crm_lead.reopen`` дар қабати view санҷида мешавад; сабаб ин ҷо
    ҲАТМист. Ин ягона роҳи баромадан аз ``lost`` аст — ``change-status`` онро
    иҷозат намедиҳад, то оммавӣ «эҳё» кардани lead-ҳои гумшуда ҳисоботро
    вайрон накунад.
    """
    reason = _require_reason(reason, action="reopen")

    with transaction.atomic():
        locked = lock_and_check(
            Lead,
            pk=lead.pk,
            company=lead.company,
            expected_version=expected_version,
            entity_type=LEAD_ENTITY,
        )
        if locked.status == Lead.Status.CONVERTED:
            raise err.LeadAlreadyConverted(details={"lead_id": str(locked.pk)})
        if locked.status != Lead.Status.LOST:
            raise err.InvalidLeadTransition(
                "Танҳо lead-и гумшударо аз нав кушодан мумкин аст.",
                details={
                    "from": locked.status,
                    "to": Lead.Status.CONTACTED,
                    "reason": "not_lost",
                },
            )
        history = _apply_transition(
            locked,
            to_status=Lead.Status.CONTACTED,
            reason=reason,
            source=source,
            metadata={**(metadata or {}), "reopened": True},
            actor_role=actor_role,
            actor=actor,
            # Сабаби гумшавӣ пок мешавад, вале сатри таърих онро нигоҳ медорад.
            extra_fields={"lost_at": None, "lost_reason": None, "lost_comment": ""},
        )
        _audit_lead(
            "reopened",
            locked,
            actor=actor,
            old={"status": Lead.Status.LOST},
            new={"status": locked.status},
            reason=reason,
            severity="warning",
        )
    _notify_assignee(
        locked,
        actor=actor,
        event="crm_lead.reopened",
        title="Lead аз нав кушода шуд",
        body=reason,
    )
    return locked, history


def convert_lead(
    *,
    lead: Lead,
    actor=None,
    expected_version: int,
    title: str = "",
    estimated_value=None,
    expected_close_date=None,
    probability_percent: int | None = None,
    sales_team=None,
    primary_project=None,
    primary_unit=None,
    stage=None,
    reason: str = "",
    source: str = CRMHistorySource.CONVERSION,
    metadata: dict | None = None,
    actor_role: str = "",
) -> tuple[Lead, Opportunity, bool]:
    """Lead-и тасдиқшударо ба ``Opportunity`` табдил медиҳад.

    Танҳо аз ``qualified``. Амал ИДЕМПОТЕНТ аст: агар барои ин lead аллакай
    deal вуҷуд дошта бошад, ҳамон deal бармегардад ва дуюмаш САХТ намешавад.
    Идемпотентӣ ду қабат дорад:

    1. хониши дохили қулф (``lead`` қулф аст, бинобар ин дархости дуюми ҳамон
       lead то commit-и аввал интизор мешавад);
    2. ``uq_opportunity_lead`` дар САТҲИ база — кафолати ниҳоӣ барои ҳолате, ки
       ду transaction дар ду коргар ба ҳам расанд.

    Бармегардонад: ``(lead, opportunity, created)``.
    """
    from .models import Opportunity
    from .services_opportunities import (
        compute_weighted_value,
        record_stage_history,
        resolve_initial_stage,
    )

    with transaction.atomic():
        locked = lock_and_check(
            Lead,
            pk=lead.pk,
            company=lead.company,
            expected_version=expected_version,
            entity_type=LEAD_ENTITY,
        )

        existing = Opportunity.objects.for_company(locked.company).filter(lead=locked).first()
        if existing is not None:
            # Идемпотентӣ: ҳеҷ чиз тағйир намеёбад ва хато партофта намешавад.
            return locked, existing, False

        if locked.status == Lead.Status.CONVERTED:
            # Ҳолати «табдилёфта», вале бе deal — маълумоти номувофиқ.
            raise err.LeadAlreadyConverted(
                details={"lead_id": str(locked.pk), "reason": "opportunity_missing"}
            )
        _guard_transition(locked, Lead.Status.CONVERTED, allow_action_only=True)

        target_stage = stage or resolve_initial_stage(locked.company)
        probability = int(probability_percent or 0)
        value = estimated_value if estimated_value is not None else locked.estimated_budget_max
        now = timezone.now()

        opportunity = Opportunity.objects.create(
            company=locked.company,
            lead=locked,
            contact=locked.contact,
            title=title or locked.title or f"Deal {locked.pk}",
            stage=target_stage,
            status=Opportunity.Status.OPEN,
            priority=locked.priority,
            assigned_to=locked.assigned_to,
            sales_team=sales_team or locked.team,
            estimated_value=value,
            expected_close_date=expected_close_date,
            probability_percent=probability,
            weighted_value=compute_weighted_value(value, probability),
            currency=locked.currency,
            primary_project=primary_project or locked.preferred_project,
            primary_unit=primary_unit,
            stage_entered_at=now,
            created_by=actor,
            updated_by=actor,
        )
        record_stage_history(
            opportunity,
            from_stage=None,
            to_stage=target_stage,
            from_status="",
            to_status=Opportunity.Status.OPEN,
            reason=reason,
            source=source,
            metadata={"converted_from_lead": str(locked.pk)},
            actor_role=actor_role,
            version_before=None,
            actor=actor,
        )

        _apply_transition(
            locked,
            to_status=Lead.Status.CONVERTED,
            reason=reason,
            source=source,
            metadata={**(metadata or {}), "opportunity_id": str(opportunity.pk)},
            actor_role=actor_role,
            actor=actor,
        )
        _audit_lead(
            "converted",
            locked,
            actor=actor,
            new={"status": locked.status, "opportunity_id": str(opportunity.pk)},
            reason=reason,
        )
        audit.record(
            "crm_opportunity.created",
            company=locked.company,
            actor=actor,
            entity_type="crm_opportunity",
            entity_id=opportunity.pk,
            entity_label=str(opportunity)[:255],
            new_values={"lead_id": str(locked.pk), "stage": target_stage.code},
            severity="notice",
            source="service",
        )

    _notify_assignee(
        locked,
        actor=actor,
        event="crm_lead.converted",
        title="Lead ба deal табдил ёфт",
        body=opportunity.title,
    )
    return locked, opportunity, True


def allowed_actions(lead: Lead, *, has_permission) -> dict:
    """Амалҳои имконпазир барои ин lead — манбаи ягонаи ҳақиқат барои frontend.

    Frontend ҳеҷ гоҳ набояд рӯйхати ҳолатҳоро hardcode кунад: матритса ва
    иҷозатҳо дар server тағйир меёбанд ва UI бояд ҳамин ҷавобро пайравӣ кунад.
    """
    terminal = lead.status in (Lead.Status.CONVERTED, Lead.Status.ARCHIVED)
    actions = ["view"]
    if not terminal and has_permission("crm_lead.update"):
        actions.append("update")
    if not terminal and has_permission("crm_lead.assign"):
        actions.append("assign")
    if lead.status == Lead.Status.QUALIFIED and has_permission("crm_lead.create"):
        actions.append("convert")
    if lead.status == Lead.Status.LOST and has_permission(REOPEN_PERMISSION):
        actions.append("reopen")

    transitions: list[dict] = []
    if not terminal and has_permission("crm_lead.change_status"):
        transitions = allowed_lead_transitions_detail(lead.status)

    return {
        "lead_id": str(lead.pk),
        "status": lead.status,
        "row_version": lead.row_version,
        "actions": actions,
        "allowed_status_transitions": transitions,
    }
