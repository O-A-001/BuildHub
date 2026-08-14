"""Қабати service-и 8.8: статуси ҳуҷҷат, verify/reject/revoke, дастрасӣ ба объект.

*** ДУ ТАТБИҚИ ЯК СТАТУС ***

Статуси ниҳоии ҳуҷҷат деривативӣ аст (ниг. ``models_safety``): property
``derived_status`` барои як объект, ``annotate_document_status`` барои филтр
дар SQL. Ҳар тағйири мантиқ бояд ҲАРДУРО дар як вақт дигар кунад — тестҳо
мувофиқаташонро месанҷанд.

*** evaluate_site_access ***

Ҳамон фалсафаи ``evaluate_worker_qualifications``: функсия ҲУКМ намекунад
(exception намепартояд), балки ҳисобот бармегардонад — ``blocked`` рӯйхати
сабабҳои манъ бо коди мошинӣ, ``warnings`` огоҳиҳои ғайриманъкунанда
(expiring_soon). UI ва интегратсияҳои оянда (турникет, чекпост) ҳама
сабабҳоро якбора мебинанд, на танҳо аввалинро.

*** PII ***

Рақами ҳуҷҷат аз ин модул ҲЕҶ ГОҲ ба audit/log намеравад — audit танҳо
ID-ҳо ва номи майдонҳоро сабт мекунад.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

from django.db import models
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.approvals import ensure_decision_guards

from .models_assignment import AssignmentStatus, WorkerAssignment
from .models_org import WorkforceContractor
from .models_qualification import EXPIRING_SOON_DAYS
from .models_safety import (
    SafetyInduction,
    SiteAccessRule,
    WorkerDocument,
    WorkerDocumentStatus,
    WorkerDocumentType,
)
from .models_worker import WorkerProfile

#: Slug-и audit барои ҳуҷҷати корманд.
ENTITY_DOCUMENT = "worker_document"


# =============================================================================
# Статуси деривативӣ дар SQL
# =============================================================================
def annotate_document_status(
    queryset: models.QuerySet[WorkerDocument], *, today: dt.date | None = None
) -> models.QuerySet[WorkerDocument]:
    """Ҳамон мантиқи ``WorkerDocument.derived_status``, вале ҳамчун annotate.

    Тартиби ``When``-ҳо айнан тартиби афзалияти property аст: revoked/rejected >
    expired > pending > expiring_soon > valid. Номи annotate ҚАСДАН
    ``derived_status_db`` аст — ``derived_status`` property-и модел аст ва
    Django ба он қимати сатрро гузошта наметавонад (no setter).
    """
    today = today or timezone.localdate()
    soon = today + dt.timedelta(days=EXPIRING_SOON_DAYS)
    return queryset.annotate(
        derived_status_db=models.Case(
            models.When(
                status__in=[WorkerDocumentStatus.REVOKED, WorkerDocumentStatus.REJECTED],
                then=models.F("status"),
            ),
            models.When(
                expiry_date__isnull=False,
                expiry_date__lt=today,
                then=models.Value(WorkerDocumentStatus.EXPIRED.value),
            ),
            models.When(
                status=WorkerDocumentStatus.PENDING,
                then=models.Value(WorkerDocumentStatus.PENDING.value),
            ),
            models.When(
                expiry_date__isnull=False,
                expiry_date__lte=soon,
                then=models.Value(WorkerDocumentStatus.EXPIRING_SOON.value),
            ),
            default=models.Value(WorkerDocumentStatus.VALID.value),
            output_field=models.CharField(),
        )
    )


# =============================================================================
# Гузаришҳои статуси ҳуҷҷат (verify / reject / revoke)
# =============================================================================
def _record_document_transition(
    document: WorkerDocument, action: str, *, membership, request: Any = None
) -> None:
    # Танҳо ID-ҳо ва статус — рақами ҳуҷҷат ба audit ҲЕҶ ГОҲ намеравад.
    audit.record(
        f"{ENTITY_DOCUMENT}.{action}",
        company=document.company,
        actor=membership.user,
        membership=membership,
        entity_type=ENTITY_DOCUMENT,
        entity_id=document.pk,
        entity_label=str(document)[:255],  # бе PII, ниг. __str__
        new_values={
            "worker": str(document.worker_id),
            "document_type": str(document.document_type_id),
            "status": document.status,
            "derived_status": document.derived_status,
        },
        reason=document.status_reason,
        severity="notice",
        request=request,
    )


def _save_document_status(document: WorkerDocument, *, actor, fields: list[str]) -> None:
    document.updated_by = actor
    document.bump_version()
    document.save(update_fields=[*fields, "updated_by", "row_version", "updated_at"])


def verify_document(document: WorkerDocument, *, membership, request: Any = None) -> WorkerDocument:
    """Тасдиқ: pending -> valid; verified_by/verified_at-ро мемонад.

    Ҳуҷҷати expired тасдиқнашаванда аст (422 worker_document_expired) —
    тасдиқи ҳуҷҷати мӯҳлатгузашта маъно надорад; rejected/revoked аввал бояд
    аз нав пешниҳод шавад; такрорӣ -> 409, то UI-и дубора-пахшкарда амали
    хомӯшонаи «аз нав тасдиқ» насозад. Сатр бояд зери қулф бошад (view).

    【ХУД-ТАСДИҚ】 боркунандаи скан онро худаш тасдиқ карда наметавонад —
    вагарна «ҳуҷҷати тасдиқшуда» танҳо маънои «ман файлро бор кардам»-ро
    медошт. Дарвоза ҳамон дарвозаи ягонаи лоиҳа аст (ниг.
    ``apps.common.approvals``) ва пеш аз ҳар санҷиши ҳолат меистад.
    """
    ensure_decision_guards(document, membership=membership)
    if document.derived_status == WorkerDocumentStatus.EXPIRED:
        raise err.WorkerDocumentExpired(
            details={
                "document_id": str(document.pk),
                "expiry_date": document.expiry_date.isoformat() if document.expiry_date else None,
            }
        )
    if document.status in (WorkerDocumentStatus.REJECTED, WorkerDocumentStatus.REVOKED):
        raise err.Conflict(
            "Ҳуҷҷати радшуда/бекоршуда тасдиқ намешавад.",
            details={"document_id": str(document.pk), "status": document.status},
        )
    if document.status == WorkerDocumentStatus.VALID:
        raise err.Conflict(
            "Ҳуҷҷат аллакай тасдиқ шудааст.",
            details={"document_id": str(document.pk)},
        )
    document.status = WorkerDocumentStatus.VALID
    document.status_reason = ""
    document.verified_by = membership.user
    document.verified_at = timezone.now()
    _save_document_status(
        document,
        actor=membership.user,
        fields=["status", "status_reason", "verified_by", "verified_at"],
    )
    _record_document_transition(document, "verified", membership=membership, request=request)
    return document


def reject_document(
    document: WorkerDocument, *, membership, reason: str, request: Any = None
) -> WorkerDocument:
    """Рад: танҳо pending -> rejected, сабаб ҳатмист (audit «чаро»-ро дорад).

    Рад ҳамон ҚАРОРи ҳуҷҷат аст, на амали алоҳида — бинобар ин ҳамон
    дарвозаи худ-тасдиқ. Вагарна боркунанда роҳи гурезро мегирифт: сканро
    худаш рад мекард ва даври қарори мустақилро ба сифр мебурд (ҳамон
    сабабе, ки муҳаррики марказӣ ``decide``-ро барои approve ВА reject як
    хел мегузаронад).
    """
    if not str(reason or "").strip():
        raise err.ValidationError("Барои рад кардан сабаб ҳатмист.", details={"field": "reason"})
    ensure_decision_guards(document, membership=membership)
    if document.status != WorkerDocumentStatus.PENDING:
        raise err.Conflict(
            "Танҳо ҳуҷҷати pending рад мешавад.",
            details={"document_id": str(document.pk), "status": document.status},
        )
    document.status = WorkerDocumentStatus.REJECTED
    document.status_reason = reason
    document.verified_by = None
    document.verified_at = None
    _save_document_status(
        document,
        actor=membership.user,
        fields=["status", "status_reason", "verified_by", "verified_at"],
    )
    _record_document_transition(document, "rejected", membership=membership, request=request)
    return document


def revoke_document(
    document: WorkerDocument, *, membership, reason: str, request: Any = None
) -> WorkerDocument:
    """Бекор: ҳуҷҷати тасдиқшуда (ё pending) -> revoked, сабаб ҳатмист.

    【ЧАРО ИН ҶО ДАРВОЗАИ ХУД-ТАСДИҚ НЕСТ】 бекоркунӣ қарори тасдиқ нест —
    он ГИРИФТАНИ статуси аллакай додашуда аст. Агар боркунанда фаҳмад, ки
    скани ӯ қалбакӣ/бекор шудааст, ӯ бояд онро ФАВРАН бекор карда тавонад:
    манъи «худ-бекоркунӣ» кормандро бо иҷозати эътибории беэътибор дар
    объект нигоҳ медошт то пайдо шудани шахси дуюм — регресси бехатарӣ, на
    ҷудоии вазифа.
    """
    if not str(reason or "").strip():
        raise err.ValidationError("Барои бекоркунӣ сабаб ҳатмист.", details={"field": "reason"})
    if document.status in (WorkerDocumentStatus.REVOKED, WorkerDocumentStatus.REJECTED):
        raise err.Conflict(
            "Ҳуҷҷат аллакай радшуда/бекоршуда аст.",
            details={"document_id": str(document.pk), "status": document.status},
        )
    document.status = WorkerDocumentStatus.REVOKED
    document.status_reason = reason
    _save_document_status(document, actor=membership.user, fields=["status", "status_reason"])
    _record_document_transition(document, "revoked", membership=membership, request=request)
    return document


# =============================================================================
# Дастрасӣ ба объект
# =============================================================================
#: Статусҳои корманд, ки роҳро мебанданд (спец. 8.8: suspended/terminated).
_BLOCKING_WORKER_STATUSES = {
    WorkerProfile.Status.SUSPENDED,
    WorkerProfile.Status.TERMINATED,
}


def _check_worker_active(worker: WorkerProfile) -> dict | None:
    if worker.status not in _BLOCKING_WORKER_STATUSES:
        return None
    return {
        "code": "worker_not_active",
        "kind": "worker",
        "status": worker.status,
    }


def _check_contractors_usable(worker: WorkerProfile) -> list[dict]:
    """Пудратчии blocked/archived корманди худро ба объект намебарорад.

    Ҳамон семантикаи ``services_org.ensure_contractor_usable``, вале бе
    exception — ин ҷо ҳисобот аст, на дарвоза.
    """
    blocked: list[dict] = []
    links = worker.contractor_links.filter(ended_at__isnull=True).select_related("contractor")
    for link in links:
        contractor = link.contractor
        if contractor.status in (
            WorkforceContractor.Status.BLOCKED,
            WorkforceContractor.Status.ARCHIVED,
        ):
            blocked.append(
                {
                    "code": "contractor_blocked",
                    "kind": "contractor",
                    "contractor_id": str(contractor.pk),
                    "status": contractor.status,
                }
            )
    return blocked


def _check_assignment(worker: WorkerProfile, project, *, today: dt.date) -> dict | None:
    has_active = WorkerAssignment.objects.filter(
        worker=worker,
        project=project,
        status=AssignmentStatus.ACTIVE,
        start_date__lte=today,
    ).filter(models.Q(end_date__isnull=True) | models.Q(end_date__gte=today))
    if has_active.exists():
        return None
    return {"code": "assignment_missing", "kind": "assignment"}


def _check_induction(worker: WorkerProfile, project, *, moment: dt.datetime) -> dict | None:
    inductions = SafetyInduction.objects.filter(
        worker=worker, project=project, completed_at__lte=moment
    )
    if not inductions.exists():
        return {"code": "induction_missing", "kind": "induction"}
    valid = inductions.filter(models.Q(expires_at__isnull=True) | models.Q(expires_at__gte=moment))
    if valid.exists():
        return None
    return {"code": "induction_expired", "kind": "induction"}


def _check_certifications(
    worker: WorkerProfile, rule_cert_types, *, today: dt.date
) -> tuple[list[dict], list[dict]]:
    blocked: list[dict] = []
    warnings: list[dict] = []
    soon = today + dt.timedelta(days=EXPIRING_SOON_DAYS)
    for cert_type in rule_cert_types:
        # Амалкунанда = на revoked, на expired (pending/expiring_soon мешаванд)
        # — ҳамон мантиқи evaluate_worker_qualifications.
        active = list(
            worker.certifications.filter(certification_type=cert_type, revoked=False).filter(
                models.Q(expiry_date__isnull=True) | models.Q(expiry_date__gte=today)
            )
        )
        if not active:
            blocked.append(
                {
                    "code": "certification_missing_or_inactive",
                    "kind": "certification",
                    "certification_type": cert_type.code,
                }
            )
            continue
        # Ҳамааш ба қарибӣ мегузарад -> огоҳӣ (на манъ).
        if all(c.expiry_date is not None and c.expiry_date <= soon for c in active):
            warnings.append(
                {
                    "code": "certification_expiring_soon",
                    "kind": "certification",
                    "certification_type": cert_type.code,
                    "expiry_date": max(
                        c.expiry_date for c in active if c.expiry_date is not None
                    ).isoformat(),
                }
            )
    return blocked, warnings


def _check_documents(
    worker: WorkerProfile, doc_types, *, today: dt.date
) -> tuple[list[dict], list[dict]]:
    blocked: list[dict] = []
    warnings: list[dict] = []
    soon = today + dt.timedelta(days=EXPIRING_SOON_DAYS)
    for doc_type in doc_types:
        # Амалкунанда = на rejected/revoked, на expired (pending мешавад) —
        # ҳамон қарордоди is_active-и модел.
        active = list(
            WorkerDocument.objects.filter(worker=worker, document_type=doc_type)
            .exclude(status__in=[WorkerDocumentStatus.REJECTED, WorkerDocumentStatus.REVOKED])
            .filter(models.Q(expiry_date__isnull=True) | models.Q(expiry_date__gte=today))
        )
        if not active:
            blocked.append(
                {
                    "code": "document_missing_or_expired",
                    "kind": "document",
                    "document_type": doc_type.code,
                }
            )
            continue
        if all(d.expiry_date is not None and d.expiry_date <= soon for d in active):
            warnings.append(
                {
                    "code": "document_expiring_soon",
                    "kind": "document",
                    "document_type": doc_type.code,
                    "expiry_date": max(
                        d.expiry_date for d in active if d.expiry_date is not None
                    ).isoformat(),
                }
            )
    return blocked, warnings


def evaluate_site_access(
    worker: WorkerProfile, project, *, moment: dt.datetime | None = None
) -> dict[str, Any]:
    """Оё корманд ба объект даромада метавонад? -> ``{allowed, blocked, warnings}``.

    Ҳисобҳои сана аз MOMENT мераванд (дарси марзи нимашаб): ``localdate(moment)``,
    на ``localdate()`` — то арзёбии таърихӣ/тестӣ бо соати девор вобаста нашавад.
    ``blocked`` ҲАМАИ сабабҳоро дорад, на танҳо аввалинро — UI пурра нишон
    медиҳад, интегратсияи чекпост бо ``allowed`` ҳукм мекунад.
    """
    moment = moment or timezone.now()
    today = timezone.localdate(moment)
    blocked: list[dict] = []
    warnings: list[dict] = []

    worker_block = _check_worker_active(worker)
    if worker_block is not None:
        blocked.append(worker_block)
    blocked.extend(_check_contractors_usable(worker))

    rule = (
        SiteAccessRule.objects.filter(project=project)
        .prefetch_related("required_certification_types", "required_document_types")
        .first()
    )
    require_assignment = rule.require_active_assignment if rule else True
    require_induction = rule.require_safety_induction if rule else True

    if require_assignment:
        assignment_block = _check_assignment(worker, project, today=today)
        if assignment_block is not None:
            blocked.append(assignment_block)
    if require_induction:
        induction_block = _check_induction(worker, project, moment=moment)
        if induction_block is not None:
            blocked.append(induction_block)

    cert_types = list(rule.required_certification_types.all()) if rule else []
    cert_blocked, cert_warnings = _check_certifications(worker, cert_types, today=today)
    blocked.extend(cert_blocked)
    warnings.extend(cert_warnings)

    # Талаботи ҳуҷҷат = қоидаи лоиҳа + навъҳои умумии required_for_site_access
    # (иттиҳод, бе такрор) — ниг. шарҳи WorkerDocumentType.
    doc_types = {dt_.pk: dt_ for dt_ in (rule.required_document_types.all() if rule else [])}
    for global_type in WorkerDocumentType.objects.for_company(worker.company).filter(
        required_for_site_access=True
    ):
        doc_types.setdefault(global_type.pk, global_type)
    doc_blocked, doc_warnings = _check_documents(worker, doc_types.values(), today=today)
    blocked.extend(doc_blocked)
    warnings.extend(doc_warnings)

    return {"allowed": not blocked, "blocked": blocked, "warnings": warnings}


__all__ = [
    "ENTITY_DOCUMENT",
    "annotate_document_status",
    "evaluate_site_access",
    "reject_document",
    "revoke_document",
    "verify_document",
]
