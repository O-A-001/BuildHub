"""Қабати service-и 8.3: матритсаи пудратчӣ, дарвозаи blocked, узвияти даста.

*** ЧАРО ``ensure_contractor_usable`` ин ҷо таъриф шудааст ***

Ҳамон дарси ``ensure_supplier_usable``-и Phase 6: таъиноти нав ба пудратчӣ
аз ЯК дарвоза мегузарад — 8.3 онро дар пайванди корманд истифода мебарад ва
8.4 (assignments) маҳз ҳамин функсияро даъват мекунад, то қоидаи «blocked
таъинот намегирад» дар ду ҷой дубора навишта нашавад.

*** ТАЪРИХ ***

Хуруҷ аз пудратчӣ/даста сатрро ҲЕҶ ГОҲ ҳазф намекунад — ``ended_at``/
``left_at`` мегузорад. Constraint-ҳои шартии модел танҳо сатри фаъолро
ягона мекунанд, бинобар ин бозгашт сатри нави таърихӣ месозад.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err

from .models_org import ContractorWorkerLink, WorkforceContractor, WorkTeam, WorkTeamMember
from .models_worker import WorkerProfile

#: Slug-ҳои audit.
CONTRACTOR_ENTITY = "workforce_contractor"
LINK_ENTITY = "contractor_worker_link"
TEAM_ENTITY = "work_team"
TEAM_MEMBER_ENTITY = "work_team_member"

#: Матритсаи гузариши пудратчӣ — нуқтаи ЯГОНАи ҳақиқат (услуби suppliers).
#: Бойгонӣ танҳо аз ҳолатҳои ғайрифаъол (draft/suspended/blocked): пудратчии
#: active аввал бояд боздошта шавад, то пайвандҳои кушодааш огоҳона баста
#: шаванд.
CONTRACTOR_TRANSITIONS: dict[str, set[str]] = {
    WorkforceContractor.Status.DRAFT: {
        WorkforceContractor.Status.APPROVED,
        WorkforceContractor.Status.BLOCKED,
        WorkforceContractor.Status.ARCHIVED,
    },
    WorkforceContractor.Status.APPROVED: {
        WorkforceContractor.Status.ACTIVE,
        WorkforceContractor.Status.SUSPENDED,
        WorkforceContractor.Status.BLOCKED,
    },
    WorkforceContractor.Status.ACTIVE: {
        WorkforceContractor.Status.SUSPENDED,
        WorkforceContractor.Status.BLOCKED,
    },
    WorkforceContractor.Status.SUSPENDED: {
        WorkforceContractor.Status.ACTIVE,
        WorkforceContractor.Status.BLOCKED,
        WorkforceContractor.Status.ARCHIVED,
    },
    WorkforceContractor.Status.BLOCKED: {WorkforceContractor.Status.ARCHIVED},
    WorkforceContractor.Status.ARCHIVED: set(),
}

#: Боздошт ва блок бе сабаб манъанд — audit бояд «кӣ ва чаро»-ро дошта бошад.
CONTRACTOR_REASON_REQUIRED: set[str] = {
    WorkforceContractor.Status.SUSPENDED,
    WorkforceContractor.Status.BLOCKED,
}


# =============================================================================
# Пудратчӣ: гузаришҳо ва дарвозаи ягона
# =============================================================================
def contractor_transition(
    contractor: WorkforceContractor,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request: Any = None,
) -> WorkforceContractor:
    """Гузариши ягонаи ҳолати пудратчӣ: матритса + reason + audit.

    ``contractor`` бояд аллакай зери қулф бошад (``locked_instance`` дар
    view) — ин ҷо танҳо мантиқи домен аст, на қулф.
    """
    old_status = contractor.status
    allowed = CONTRACTOR_TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": CONTRACTOR_ENTITY,
                "from": old_status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    if new_status in CONTRACTOR_REASON_REQUIRED and not reason.strip():
        raise err.ValidationError(
            "Барои ин гузариш сабаб ҳатмист.",
            details={"to": new_status, "field": "reason"},
        )

    contractor.status = new_status
    update_fields = ["status", "updated_by", "row_version", "updated_at"]
    if new_status == WorkforceContractor.Status.ARCHIVED:
        contractor.archived_at = timezone.now()
        update_fields.append("archived_at")
    contractor.updated_by = membership.user
    contractor.bump_version()
    contractor.save(update_fields=update_fields)

    audit.record(
        f"{CONTRACTOR_ENTITY}.{new_status}",
        company=contractor.company,
        actor=membership.user,
        membership=membership,
        entity_type=CONTRACTOR_ENTITY,
        entity_id=contractor.pk,
        entity_label=str(contractor)[:255],
        old_values={"status": old_status},
        new_values={"status": new_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return contractor


def ensure_contractor_usable(contractor: WorkforceContractor) -> None:
    """Дарвозаи ягона: пудратчии blocked таъиноти нав намегирад (422).

    8.3 онро дар пайванди корманд, 8.4 дар assignments истифода мебарад —
    қоида дар ЯК ҷо зиндагӣ мекунад. Пудратчии бойгонишуда барои таъинот
    умуман «вуҷуд надорад» (404) — ҳамон услуби ``ensure_supplier_usable``.
    """
    if contractor.status == WorkforceContractor.Status.BLOCKED:
        raise err.ContractorBlocked(details={"contractor_id": str(contractor.pk)})
    if contractor.status == WorkforceContractor.Status.ARCHIVED:
        raise err.ContractorNotFound(details={"contractor_id": str(contractor.pk)})


# =============================================================================
# Пайванди корманд ба пудратчӣ
# =============================================================================
def _active_link(contractor: WorkforceContractor, worker: WorkerProfile):
    return (
        ContractorWorkerLink.objects.for_company(contractor.company)
        .filter(contractor=contractor, worker=worker, ended_at__isnull=True)
        .first()
    )


def link_worker(
    contractor: WorkforceContractor,
    worker: WorkerProfile,
    *,
    membership,
    started_at: dt.date | None = None,
    request: Any = None,
) -> ContractorWorkerLink:
    """Пайванди нав; blocked -> 422, пайванди фаъоли такрорӣ -> 409.

    Ду ҳимоя аз дубликат: санҷиши пешакӣ (409-и хушсифат бо ID-и сатри
    мавҷуда) ва constraint-и шартии база — вай ду transaction-и ҳамзамонро
    аз ҳам ҷудо мекунад (ҳамон услуби create_worker).
    """
    if worker.company_id != contractor.company_id:
        raise err.CrossTenantReference(
            details={"worker_id": str(worker.pk), "contractor_id": str(contractor.pk)}
        )
    ensure_contractor_usable(contractor)
    existing = _active_link(contractor, worker)
    if existing is not None:
        raise err.Conflict(
            "Ин корманд аллакай пайванди фаъол бо ин пудратчӣ дорад.",
            details={"worker_id": str(worker.pk), "link_id": str(existing.pk)},
        )
    if started_at is None:
        started_at = timezone.localdate()
    try:
        with transaction.atomic():
            link = ContractorWorkerLink.objects.create(
                company=contractor.company,
                contractor=contractor,
                worker=worker,
                started_at=started_at,
                created_by=membership.user,
                updated_by=membership.user,
            )
    except IntegrityError:
        duplicate = _active_link(contractor, worker)
        raise err.Conflict(
            "Ин корманд аллакай пайванди фаъол бо ин пудратчӣ дорад.",
            details={
                "worker_id": str(worker.pk),
                "link_id": str(duplicate.pk) if duplicate else None,
            },
        ) from None
    audit.record(
        f"{LINK_ENTITY}.created",
        company=contractor.company,
        actor=membership.user,
        membership=membership,
        entity_type=LINK_ENTITY,
        entity_id=link.pk,
        entity_label=str(link)[:255],
        new_values={
            "contractor": str(contractor.pk),
            "worker": str(worker.pk),
            "started_at": started_at.isoformat(),
        },
        severity="notice",
        request=request,
    )
    return link


def end_link(
    link: ContractorWorkerLink,
    *,
    membership,
    ended_at: dt.date | None = None,
    request: Any = None,
) -> ContractorWorkerLink:
    """Анҷоми пайванд: ``ended_at`` мегузорад, сатр таърих мемонад."""
    if link.ended_at is not None:
        raise err.Conflict(
            "Пайванд аллакай анҷом ёфтааст.",
            details={"link_id": str(link.pk), "ended_at": link.ended_at.isoformat()},
        )
    if ended_at is None:
        ended_at = timezone.localdate()
    if ended_at < link.started_at:
        raise err.ValidationError(
            "Санаи анҷом аз санаи оғоз пештар буда наметавонад.",
            details={"field": "ended_at"},
        )
    link.ended_at = ended_at
    link.updated_by = membership.user
    link.bump_version()
    link.save(update_fields=["ended_at", "updated_by", "row_version", "updated_at"])
    audit.record(
        f"{LINK_ENTITY}.ended",
        company=link.company,
        actor=membership.user,
        membership=membership,
        entity_type=LINK_ENTITY,
        entity_id=link.pk,
        entity_label=str(link)[:255],
        new_values={"ended_at": ended_at.isoformat()},
        severity="notice",
        request=request,
    )
    return link


# =============================================================================
# Даста: узвият ва leader
# =============================================================================
def _active_membership(team: WorkTeam, worker: WorkerProfile) -> WorkTeamMember | None:
    return (
        WorkTeamMember.objects.for_company(team.company)
        .filter(team=team, worker=worker, left_at__isnull=True)
        .first()
    )


def add_member(
    team: WorkTeam,
    worker: WorkerProfile,
    *,
    membership,
    role: str = WorkTeamMember.Role.MEMBER,
    joined_at: dt.date | None = None,
    is_primary: bool = False,
    request: Any = None,
) -> WorkTeamMember:
    """Узви нав: worker бояд ҳамон tenant ва ФАЪОЛ бошад; дубликат -> 409.

    Корманди суспендшуда/ғайрифаъол узв шуда наметавонад (422
    ``worker_not_active``) — рӯйхати даста рӯйхати кории имрӯза аст, на
    таърих.
    """
    if worker.company_id != team.company_id:
        raise err.CrossTenantReference(
            details={"worker_id": str(worker.pk), "team_id": str(team.pk)}
        )
    if worker.status != WorkerProfile.Status.ACTIVE:
        raise err.WorkerNotActive(details={"worker_id": str(worker.pk), "status": worker.status})
    existing = _active_membership(team, worker)
    if existing is not None:
        raise err.TeamMemberDuplicate(
            details={"worker_id": str(worker.pk), "member_id": str(existing.pk)}
        )
    if joined_at is None:
        joined_at = timezone.localdate()
    try:
        with transaction.atomic():
            member = WorkTeamMember.objects.create(
                company=team.company,
                team=team,
                worker=worker,
                role=role,
                joined_at=joined_at,
                is_primary=is_primary,
                created_by=membership.user,
                updated_by=membership.user,
            )
    except IntegrityError:
        duplicate = _active_membership(team, worker)
        raise err.TeamMemberDuplicate(
            details={
                "worker_id": str(worker.pk),
                "member_id": str(duplicate.pk) if duplicate else None,
            }
        ) from None
    audit.record(
        f"{TEAM_MEMBER_ENTITY}.added",
        company=team.company,
        actor=membership.user,
        membership=membership,
        entity_type=TEAM_MEMBER_ENTITY,
        entity_id=member.pk,
        entity_label=str(member)[:255],
        new_values={
            "team": str(team.pk),
            "worker": str(worker.pk),
            "role": role,
            "joined_at": joined_at.isoformat(),
        },
        severity="notice",
        request=request,
    )
    return member


def remove_member(
    team: WorkTeam,
    worker: WorkerProfile,
    *,
    membership,
    left_at: dt.date | None = None,
    request: Any = None,
) -> WorkTeamMember:
    """Хуруҷ аз даста: ``left_at`` мегузорад — сатр таърих мемонад.

    Агар корманд leader-и даста бошад, ``team.leader`` тоза мешавад —
    инварианти «leader узви фаъол аст» вайрон намешавад.
    """
    member = _active_membership(team, worker)
    if member is None:
        raise err.NotFound(
            "Узвияти фаъол ёфт нашуд.",
            details={"team_id": str(team.pk), "worker_id": str(worker.pk)},
        )
    if left_at is None:
        left_at = timezone.localdate()
    if left_at < member.joined_at:
        raise err.ValidationError(
            "Санаи хуруҷ аз санаи ҳамроҳшавӣ пештар буда наметавонад.",
            details={"field": "left_at"},
        )
    member.left_at = left_at
    member.updated_by = membership.user
    member.bump_version()
    member.save(update_fields=["left_at", "updated_by", "row_version", "updated_at"])

    if team.leader_id == worker.pk:
        team.leader = None
        team.updated_by = membership.user
        team.bump_version()
        team.save(update_fields=["leader", "updated_by", "row_version", "updated_at"])

    audit.record(
        f"{TEAM_MEMBER_ENTITY}.removed",
        company=team.company,
        actor=membership.user,
        membership=membership,
        entity_type=TEAM_MEMBER_ENTITY,
        entity_id=member.pk,
        entity_label=str(member)[:255],
        new_values={"left_at": left_at.isoformat()},
        severity="notice",
        request=request,
    )
    return member


def set_leader(
    team: WorkTeam,
    worker: WorkerProfile,
    *,
    membership,
    request: Any = None,
) -> WorkTeam:
    """Leader танҳо аз байни узвҳои ФАЪОЛИ даста таъин мешавад (422)."""
    member = _active_membership(team, worker)
    if member is None:
        raise err.BusinessRuleViolation(
            "Leader бояд узви фаъоли даста бошад.",
            details={"team_id": str(team.pk), "worker_id": str(worker.pk)},
        )
    old_leader = str(team.leader_id) if team.leader_id else None
    team.leader = worker
    team.updated_by = membership.user
    team.bump_version()
    team.save(update_fields=["leader", "updated_by", "row_version", "updated_at"])
    audit.record(
        f"{TEAM_ENTITY}.leader_set",
        company=team.company,
        actor=membership.user,
        membership=membership,
        entity_type=TEAM_ENTITY,
        entity_id=team.pk,
        entity_label=str(team)[:255],
        old_values={"leader": old_leader},
        new_values={"leader": str(worker.pk)},
        severity="notice",
        request=request,
    )
    return team
