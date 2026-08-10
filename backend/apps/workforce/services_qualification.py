"""Қабати service-и тахассус (Phase 8.2): статуси сертификат, verify, талаботсанҷӣ.

*** ДУ ТАТБИҚИ ЯК СТАТУС ***

Статуси сертификат деривативӣ аст (ниг. ``models_qualification``): property
барои як объект, ``annotate_certification_status`` барои филтр дар SQL. Ҳар
тағйири мантиқ бояд ҲАРДУРО дар як vaqt дигар кунад — тестҳо мувофиқаташонро
месанҷанд.

*** PII ***

Рақами сертификат аз ин модул ҲЕҶ ГОҲ ба audit/log намеравад — audit танҳо
ID-ҳо ва номи майдонҳоро сабт мекунад.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Iterable
from typing import Any

from django.db import models
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err

from .models_qualification import (
    EXPIRING_SOON_DAYS,
    SKILL_LEVEL_ORDER,
    CertificationStatus,
    WorkerCertification,
    WorkforceQualificationRequirement,
)
from .models_worker import WorkerProfile

#: Slug-и audit барои сертификати корманд.
ENTITY_CERTIFICATION = "worker_certification"


# =============================================================================
# Статуси деривативӣ дар SQL
# =============================================================================
def annotate_certification_status(
    queryset: models.QuerySet[WorkerCertification], *, today: dt.date | None = None
) -> models.QuerySet[WorkerCertification]:
    """Ҳамон мантиқи ``WorkerCertification.status``, вале ҳамчун annotate.

    Тартиби ``When``-ҳо айнан тартиби афзалияти property аст: revoked >
    expired > pending_verification > expiring_soon > valid.
    """
    today = today or timezone.localdate()
    soon = today + dt.timedelta(days=EXPIRING_SOON_DAYS)
    return queryset.annotate(
        derived_status=models.Case(
            models.When(revoked=True, then=models.Value(CertificationStatus.REVOKED.value)),
            models.When(
                expiry_date__isnull=False,
                expiry_date__lt=today,
                then=models.Value(CertificationStatus.EXPIRED.value),
            ),
            models.When(
                verified_at__isnull=True,
                then=models.Value(CertificationStatus.PENDING_VERIFICATION.value),
            ),
            models.When(
                expiry_date__isnull=False,
                expiry_date__lte=soon,
                then=models.Value(CertificationStatus.EXPIRING_SOON.value),
            ),
            default=models.Value(CertificationStatus.VALID.value),
            output_field=models.CharField(),
        )
    )


# =============================================================================
# Тасдиқи сертификат
# =============================================================================
def verify_certification(
    certification: WorkerCertification,
    *,
    membership,
    request: Any = None,
) -> WorkerCertification:
    """Тасдиқ: verified_by/verified_at-ро мегузорад; сатр бояд зери қулф бошад.

    Сертификати revoked ё expired тасдиқнашаванда аст — тасдиқи ҳуҷҷати
    беэътибор маъно надорад; такрорӣ -> 409, то UI-и дубора-пахшкарда амали
    хомӯшонаи «аз нав тасдиқ» насозад.
    """
    if certification.revoked:
        raise err.CertificationInvalid(
            "Сертификати бекоршуда тасдиқ намешавад.",
            details={"certification_id": str(certification.pk), "reason": "revoked"},
        )
    if certification.status == CertificationStatus.EXPIRED:
        raise err.CertificationExpired(
            details={
                "certification_id": str(certification.pk),
                "expiry_date": certification.expiry_date.isoformat()
                if certification.expiry_date
                else None,
            }
        )
    if certification.verified_at is not None:
        raise err.Conflict(
            "Сертификат аллакай тасдиқ шудааст.",
            details={"certification_id": str(certification.pk)},
        )

    certification.verified_by = membership.user
    certification.verified_at = timezone.now()
    certification.updated_by = membership.user
    certification.bump_version()
    certification.save(
        update_fields=["verified_by", "verified_at", "updated_by", "row_version", "updated_at"]
    )
    audit.record(
        "worker_certification.verified",
        company=certification.company,
        actor=membership.user,
        membership=membership,
        entity_type=ENTITY_CERTIFICATION,
        entity_id=certification.pk,
        entity_label=str(certification)[:255],  # бе PII, ниг. __str__
        new_values={
            "worker": str(certification.worker_id),
            "certification_type": str(certification.certification_type_id),
            "status": certification.status,
        },
        severity="notice",
        request=request,
    )
    return certification


# =============================================================================
# Талаботсанҷӣ
# =============================================================================
def _check_trade(worker: WorkerProfile, requirement) -> dict | None:
    if requirement.required_trade_id is None:
        return None
    if worker.primary_trade_id == requirement.required_trade_id:
        return None
    return {
        "requirement_id": str(requirement.pk),
        "kind": "trade",
        "required": requirement.required_trade.code,
        "reason": "trade_mismatch",
    }


def _check_certification(worker: WorkerProfile, requirement, *, today: dt.date) -> dict | None:
    if requirement.required_certification_type_id is None:
        return None
    # Танҳо сертификати АМАЛКУНАНДА қонеъ мекунад: на revoked, на expired.
    # (pending_verification/expiring_soon ҳанӯз амалкунанда аст.)
    has_active = (
        worker.certifications.filter(
            certification_type_id=requirement.required_certification_type_id,
            revoked=False,
        )
        .filter(models.Q(expiry_date__isnull=True) | models.Q(expiry_date__gte=today))
        .exists()
    )
    if has_active:
        return None
    return {
        "requirement_id": str(requirement.pk),
        "kind": "certification",
        "required": requirement.required_certification_type.code,
        "reason": "certification_missing_or_inactive",
    }


def _check_skill(worker: WorkerProfile, requirement) -> dict | None:
    if requirement.required_skill_id is None:
        return None
    row = worker.skills.filter(skill_id=requirement.required_skill_id).first()
    if row is None:
        return {
            "requirement_id": str(requirement.pk),
            "kind": "skill",
            "required": requirement.required_skill.code,
            "reason": "skill_missing",
        }
    if requirement.min_level and SKILL_LEVEL_ORDER.get(row.level, 0) < SKILL_LEVEL_ORDER.get(
        requirement.min_level, 0
    ):
        return {
            "requirement_id": str(requirement.pk),
            "kind": "skill",
            "required": requirement.required_skill.code,
            "reason": "skill_level_too_low",
            "min_level": requirement.min_level,
            "current_level": row.level,
        }
    return None


def evaluate_worker_qualifications(
    worker: WorkerProfile,
    requirements: WorkforceQualificationRequirement | Iterable[WorkforceQualificationRequirement],
) -> dict[str, Any]:
    """Оё корманд талабот(ҳо)-ро қонеъ мекунад? -> ``{satisfied, missing}``.

    Ҳамаро месанҷад: касби асосӣ, сертификати амалкунанда (на expired/на
    revoked), малакаи сатҳи кофӣ. ``missing`` барои ҲАР норасоӣ сатри
    мустақил дорад — UI метавонад пурра нишон диҳад, на танҳо аввалинро.
    """
    if isinstance(requirements, WorkforceQualificationRequirement):
        requirements = [requirements]
    today = timezone.localdate()
    missing: list[dict] = []
    for requirement in requirements:
        for check in (
            _check_trade(worker, requirement),
            _check_certification(worker, requirement, today=today),
            _check_skill(worker, requirement),
        ):
            if check is not None:
                missing.append(check)
    return {"satisfied": not missing, "missing": missing}
