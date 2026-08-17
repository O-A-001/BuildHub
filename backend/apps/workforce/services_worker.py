"""Қабати service-и кормандон (Phase 8.1): рақам, матритсаи гузариш, PII.

*** ЧАРО ҲИСОБКУНАКИ ХУДӢ, НА DocumentType-И PROCUREMENT ***

``apps/procurement/services_sequences.py`` файли муштараки мавҷи дигар аст;
илова кардани WRK ба он бархӯрди merge меовард. Бинобар ин рақами корманд
бо услуби ``supplier_code`` бахшида мешавад: scan-и max+1 аз болои сатрҳои
мавҷуда зери ``select_for_update`` дар дохили transaction.

*** PII ***

Телефон/email-и шахсӣ аз ин модул ТАНҲО дар шакли маскшуда мебарояд
(``mask_contact``); ба audit ҲЕҶ ГОҲ қимати PII намеравад — танҳо номи
майдонҳои тағйирёфта.
"""

from __future__ import annotations

import re
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.locks import company_number_lock

from .models_worker import WorkerProfile

#: Slug-и audit барои корманд.
ENTITY_TYPE = "worker"

#: Префикс ва пахнои рақами корманд: ``WRK-000001``.
WORKER_NUMBER_PREFIX = "WRK"
WORKER_NUMBER_WIDTH = 6

_NUMBER_RE = re.compile(rf"^{WORKER_NUMBER_PREFIX}-(\d+)$")

#: Матритсаи гузариши ҳолат — нуқтаи ЯГОНАи ҳақиқат (ниг. services_suppliers).
TRANSITIONS: dict[str, set[str]] = {
    WorkerProfile.Status.DRAFT: {WorkerProfile.Status.ACTIVE},
    WorkerProfile.Status.ACTIVE: {
        WorkerProfile.Status.ON_LEAVE,
        WorkerProfile.Status.SUSPENDED,
        WorkerProfile.Status.INACTIVE,
        WorkerProfile.Status.TERMINATED,
    },
    WorkerProfile.Status.ON_LEAVE: {WorkerProfile.Status.ACTIVE},
    WorkerProfile.Status.SUSPENDED: {
        WorkerProfile.Status.ACTIVE,
        WorkerProfile.Status.TERMINATED,
    },
    WorkerProfile.Status.INACTIVE: {
        WorkerProfile.Status.ACTIVE,
        WorkerProfile.Status.ARCHIVED,
    },
    WorkerProfile.Status.TERMINATED: {WorkerProfile.Status.ARCHIVED},
    WorkerProfile.Status.ARCHIVED: set(),
}

#: Гузаришҳое, ки бе сабаб манъанд — аудит бояд «кӣ ва чаро»-ро дошта бошад.
REASON_REQUIRED: set[str] = {
    WorkerProfile.Status.SUSPENDED,
    WorkerProfile.Status.TERMINATED,
}

#: Restore аз бойгонӣ ба ҳамин ҳолат мебарад (на фавран active — корманд
#: бояд огоҳона аз нав фаъол шавад).
RESTORE_TARGET = WorkerProfile.Status.INACTIVE


def mask_contact(value: str | None) -> str:
    """Телефон/email дар шакли бехатар: ``****XXXX`` (танҳо 4 аломати охир).

    Барои қимати кӯтоҳ (≤4 аломат) ҲЕҶ аломате намебарояд — «маскинг»-и
    ``123`` ҳамчун ``****123`` худи қиматро медод.
    """
    if not value:
        return ""
    if len(value) <= 4:
        return "****"
    return f"****{value[-4:]}"


# =============================================================================
# Сохтани корманд
# =============================================================================
def next_worker_number(company) -> str:
    """Рақами навбатӣ: max+1 дар зери қулфи МАСЛИҲАТИИ ширкат.

    【ЧАРО】``all_objects``: рақами сатри soft-delete-шуда ҳам банд аст —
    constraint-и ``uq_worker_company_number`` шарти deleted надорад ва рақам
    ҳеҷ гоҳ такроран бахшида намешавад. Дар дохили transaction даъват шавад.

    【ЧАРО ҚУЛФИ МАСЛИҲАТӢ ИЛОВА ШУД】``select_for_update()``-и поён танҳо
    сатрҳои МАВҶУДАро қулф мекунад ва вориди НАВРО намебандад. Ду transaction
    метавонистанд ҳамон сатрҳоро қулф кунанд, ҳарду ҳамон ``max + 1``-ро
    ҳисоб кунанд ва ҳарду вориди нав кунанд — яке бо ``IntegrityError``
    меафтод. Валидатсияи ниҳоӣ инро дар PostgreSQL гирифт: 5 thread × 4
    сохтан → 4 ``WorkerNumberConflict``, бо вуҷуди се кӯшиши такрор.
    """
    company_number_lock("workforce.worker_number", company.pk)
    numbers = (
        WorkerProfile.all_objects.for_company(company)
        .order_by()
        .select_for_update()
        .values_list("worker_number", flat=True)
    )
    last = 0
    for number in numbers:
        match = _NUMBER_RE.match(number)
        if match:
            last = max(last, int(match.group(1)))
    return f"{WORKER_NUMBER_PREFIX}-{last + 1:0{WORKER_NUMBER_WIDTH}d}"


def _existing_by_user(company, user) -> WorkerProfile | None:
    if user is None:
        return None
    return WorkerProfile.objects.for_company(company).filter(user=user).first()


def create_worker(
    company,
    *,
    actor,
    request: Any = None,
    **data: Any,
) -> WorkerProfile:
    """Корманди нав бо рақами autogen; user-и аллакай пайвандшуда -> 409.

    Ду ҳимоя аз дубликати user: санҷиши пешакӣ (409-и хушсифат бо ID-и сатри
    мавҷуда) ва constraint-и база — вай ду transaction-и ҳамзамонро аз ҳам
    ҷудо мекунад. Audit танҳо майдонҳои БЕ PII-ро сабт мекунад.
    """
    user = data.get("user")
    if user is not None:
        existing = _existing_by_user(company, user)
        if existing is not None:
            raise err.Conflict(
                "Ин корбар аллакай профили фаъоли корманд дорад.",
                details={"user_id": str(user.pk), "worker_id": str(existing.pk)},
            )

    # Се кӯшиш: ҳарифи ҳамзамон метавонад маҳз ҳамин рақамро гирад (дар
    # SQLite қулф no-op аст); ҳар кӯшиш рақамро аз нав ҳисоб мекунад.
    for _attempt in range(3):
        try:
            with transaction.atomic():
                worker = WorkerProfile.objects.create(
                    company=company,
                    worker_number=next_worker_number(company),
                    created_by=actor,
                    updated_by=actor,
                    **data,
                )
        except IntegrityError:
            if user is not None:
                duplicate = _existing_by_user(company, user)
                if duplicate is not None:
                    raise err.Conflict(
                        "Ин корбар аллакай профили фаъоли корманд дорад.",
                        details={"user_id": str(user.pk), "worker_id": str(duplicate.pk)},
                    ) from None
            continue
        audit.record(
            "worker.created",
            company=company,
            actor=actor,
            entity_type=ENTITY_TYPE,
            entity_id=worker.pk,
            entity_label=str(worker)[:255],
            new_values={
                "worker_number": worker.worker_number,
                "status": worker.status,
                "employment_type": worker.employment_type,
                "display_name": worker.display_name,
            },
            severity="notice",
            request=request,
        )
        return worker
    raise err.WorkerNumberConflict(details={"company_id": str(company.pk)})


# =============================================================================
# Гузаришҳои ҳолат
# =============================================================================
def transition(
    worker: WorkerProfile,
    new_status: str,
    *,
    membership,
    reason: str = "",
    request: Any = None,
) -> WorkerProfile:
    """Гузариши ягонаи ҳолат: матритса + reason + audit.

    ``worker`` бояд аллакай зери қулф бошад (``locked_instance`` дар view) —
    ин ҷо танҳо мантиқи домен аст, на қулф.
    """
    old_status = worker.status
    allowed = TRANSITIONS.get(old_status, set())
    if new_status not in allowed:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_TYPE,
                "from": old_status,
                "to": new_status,
                "allowed": sorted(allowed),
            }
        )
    if new_status in REASON_REQUIRED and not reason.strip():
        raise err.ValidationError(
            "Барои ин гузариш сабаб ҳатмист.",
            details={"to": new_status, "field": "reason"},
        )

    worker.status = new_status
    update_fields = ["status", "updated_by", "row_version", "updated_at"]
    if new_status == WorkerProfile.Status.TERMINATED and worker.end_date is None:
        worker.end_date = timezone.localdate()
        update_fields.append("end_date")
    if new_status == WorkerProfile.Status.ARCHIVED:
        worker.archived_at = timezone.now()
        update_fields.append("archived_at")
    worker.updated_by = membership.user
    worker.bump_version()
    worker.save(update_fields=update_fields)

    audit.record(
        f"worker.{new_status}",
        company=worker.company,
        actor=membership.user,
        membership=membership,
        entity_type=ENTITY_TYPE,
        entity_id=worker.pk,
        entity_label=str(worker)[:255],
        old_values={"status": old_status},
        new_values={"status": new_status},
        reason=reason,
        severity="notice",
        request=request,
    )
    return worker


def restore_worker(
    worker: WorkerProfile,
    *,
    membership,
    request: Any = None,
) -> WorkerProfile:
    """Аз бойгонӣ баргардонидан: archived -> inactive, ``archived_at`` тоза.

    Матритсаи пеш танҳо ба СӮИ archived роҳ дорад; роҳи бозгашт ҚАСДАН амали
    ҷудогона аст, то «restore» дар audit аз гузариши оддӣ фарқ кунад.
    """
    if worker.status != WorkerProfile.Status.ARCHIVED:
        raise err.InvalidStatusTransition(
            details={
                "entity": ENTITY_TYPE,
                "from": worker.status,
                "to": RESTORE_TARGET,
                "allowed": [],
                "reason": "not_archived",
            }
        )
    old_status = worker.status
    worker.status = RESTORE_TARGET
    worker.archived_at = None
    worker.updated_by = membership.user
    worker.bump_version()
    worker.save(update_fields=["status", "archived_at", "updated_by", "row_version", "updated_at"])
    audit.record(
        "worker.restored",
        company=worker.company,
        actor=membership.user,
        membership=membership,
        entity_type=ENTITY_TYPE,
        entity_id=worker.pk,
        entity_label=str(worker)[:255],
        old_values={"status": old_status},
        new_values={"status": worker.status},
        severity="notice",
        request=request,
    )
    return worker
