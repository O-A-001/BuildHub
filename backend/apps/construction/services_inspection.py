"""Қабати хидматии санҷиш ва назорати сифат (Phase 5.6).

Ин модул ЯГОНА манбаи ҳақиқати домен аст: view танҳо payload месанҷад ва ба ин
ҷо медиҳад. Ҳар mutation ҳамон занҷири ҳатмиро иҷро мекунад — қулфи сатр →
муқоисаи ``row_version`` → қоидаи домен → навишт → ``ConstructionStatusHistory``
→ audit; ҳамааш дар ЯК ``transaction.atomic()``.

*** ЧАРО МАТРИТСАИ ГУЗАРИШ ИН ҶОСТ, НА ДАР SERIALIZER ***

Serializer танҳо дар ҷараёни HTTP кор мекунад. Ҳамон гузаришҳо аз вазифаи
Celery, аз воридоти оммавӣ ва аз скрипти маъмурӣ низ иҷро мешаванд — агар
матритса дар serializer мебуд, се роҳи дуюм онро тамоман нодида мегирифтанд.

*** ЧАРО «ДАРВОЗАИ ДУГОНА» БАРОИ ТАСДИҚ ***

``approve`` тасдиқи ҷудогонаи касест, ки санҷишро НАГУЗАРОНДААСТ. Бе ин қоида
инспектор кори худро худаш қабул мекард — маҳз ҳамон ҷудоии вазифа, ки дар
``apps/permissions/constants.py`` барои ``construction.approve`` эзоҳ шудааст.
"""

from __future__ import annotations

import re
from datetime import datetime
from typing import Any

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check
from apps.files import services as file_services
from apps.files.models import FileObject
from apps.memberships.models import Membership

from . import events, notifications
from .models import ConstructionLocation, ConstructionStatusHistory
from .models_inspection import (
    FINAL_STATUSES,
    MAX_TEMPLATE_ITEMS,
    ApprovalDecision,
    CertificateStatus,
    Inspection,
    InspectionApproval,
    InspectionEvidence,
    InspectionItemResult,
    InspectionStatus,
    InspectionTemplate,
    InspectionTemplateItem,
    InspectionType,
    ItemResult,
    ItemSeverity,
    QualityCertificate,
)

#: Slug-ҳои entity — ҳам барои audit, ҳам барои ``lock_and_check`` ва
#: ``ConstructionStatusHistory.entity_type``.
ENTITY_INSPECTION = "construction_inspection"
ENTITY_TEMPLATE = "construction_inspection_template"
ENTITY_CERTIFICATE = "construction_quality_certificate"
ENTITY_EVIDENCE = "construction_inspection_evidence"

#: Кодҳои иҷозат — манбаъ: ``apps/permissions/constants.py``.
VIEW_PERMISSION = "construction.view"
MANAGE_PERMISSION = "construction.manage"
ASSIGN_PERMISSION = "construction.assign"
APPROVE_PERMISSION = "construction.approve"
ARCHIVE_PERMISSION = "construction.archive"
TEMPLATE_PERMISSION = "construction.template_manage"

#: Матритсаи гузариши ҳолати санҷиш. ``cancelled`` НИҲОӢ аст: санҷиши
#: бекоршуда таърих аст, барқарор кардани он маънои иваз кардани таърихро
#: медод — ба ҷои он санҷиши НАВ сохта мешавад.
#:
#: *** ЧАРО ``scheduled → draft`` ИН ҶО НЕСТ ***
#:
#: Матритса на ораз, балки ЭЪЛОНИ оммавист: ``allowed_transitions`` мустақиман
#: ба ``InspectionSerializer.allowed_transitions`` мебарояд ва UI аз он тугма
#: месозад. ``draft``-ро ҳеҷ service таъин намекунад (танҳо
#: ``create_inspection``), бинобар ин нигоҳ доштани он ба корбар тугмаи
#: «баргаштан ба draft»-и БЕ endpoint нишон медод — маҳз ҳамон роҳе, ки дар
#: Phase 4.5 хатогиро то браузер бурда буд.
TRANSITIONS: dict[str, frozenset[str]] = {
    InspectionStatus.DRAFT: frozenset({InspectionStatus.SCHEDULED, InspectionStatus.CANCELLED}),
    InspectionStatus.SCHEDULED: frozenset(
        {InspectionStatus.IN_PROGRESS, InspectionStatus.CANCELLED}
    ),
    InspectionStatus.IN_PROGRESS: frozenset(
        {
            InspectionStatus.PASSED,
            InspectionStatus.FAILED,
            InspectionStatus.CONDITIONAL,
            InspectionStatus.CANCELLED,
        }
    ),
    InspectionStatus.PASSED: frozenset({InspectionStatus.IN_PROGRESS}),
    InspectionStatus.FAILED: frozenset({InspectionStatus.IN_PROGRESS}),
    InspectionStatus.CONDITIONAL: frozenset({InspectionStatus.IN_PROGRESS}),
    InspectionStatus.CANCELLED: frozenset(),
}

#: Файлҳои иҷозатдодашуда барои далели санҷиш ва сертификат. Ҷадвали ҚАТЪИИ
#: MIME↔extension ҳамон қарордоди ``crm.services_attachments``: storage
#: сарлавҳаи объектро хонда наметавонад, бинобар ин мувофиқати эълоншуда
#: сахт санҷида мешавад.
EVIDENCE_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
    "image/webp": (".webp",),
    "application/pdf": (".pdf",),
}
#: Сертификат ҳуҷҷати расмист — акси телефон низ қабул мешавад, вале PDF
#: шакли асосист.
CERTIFICATE_CONTENT_TYPES = EVIDENCE_CONTENT_TYPES

MAX_FILENAME_LENGTH = 128
_CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")
_CHECKSUM_RE = re.compile(r"^[0-9a-fA-F]{32,128}$")


# --- ёридиҳандаҳои умумӣ -----------------------------------------------------
def _clean_reason(reason: str, *, required: bool, field: str = "reason") -> str:
    value = (reason or "").strip()
    if required and not value:
        raise err.ValidationError(
            "Барои ин амал сабаб ҳатмист.", details={"field": field, "reason": "required"}
        )
    return value[:2000]


def assert_transition(current: str, target: str) -> None:
    """Гузаришро аз рӯи матритса месанҷад — ЯГОНА дарвозаи ҳолати санҷиш."""
    allowed = TRANSITIONS.get(current, frozenset())
    if target not in allowed:
        raise err.InvalidStatusTransition(
            details={"from": current, "to": target, "allowed": sorted(allowed)}
        )


def allowed_transitions(current: str) -> list[str]:
    """Барои API: ҳолатҳое, ки аз ҳолати ҷорӣ дастрасанд."""
    return sorted(TRANSITIONS.get(current, frozenset()))


#: Амали API-и ҳар ҷуфти гузариш — ``(аз, ба) → url_path``.
#:
#: *** ЧАРО ҶУФТ, НА ФАҚАТ ҲАДАФ (фарқ аз ``services_defect``) ***
#:
#: Дар нуқс ҳар ҳолати ҳадаф ЯК амал дорад, бинобар ин он ҷо ``TARGET_ACTIONS``
#: кофист. Дар санҷиш ``in_progress`` аз ДУ роҳи тамоман гуногун меояд:
#: ``scheduled → in_progress`` ин ``start``-и оддист, вале
#: ``passed → in_progress`` ``reopen``-и бо сабаб ва бо иҷозати тасдиқ аст.
#: Харитаи танҳо аз рӯи ҳадаф ба UI мегуфт, ки «оғоз» сабаб талаб мекунад — ё
#: бадтараш, ки «бозкушоӣ» иҷозати оддии ``manage`` кофист.
TRANSITION_ACTIONS: dict[tuple[str, str], str] = {
    (InspectionStatus.DRAFT, InspectionStatus.SCHEDULED): "schedule",
    (InspectionStatus.DRAFT, InspectionStatus.CANCELLED): "cancel",
    (InspectionStatus.SCHEDULED, InspectionStatus.IN_PROGRESS): "start",
    (InspectionStatus.SCHEDULED, InspectionStatus.CANCELLED): "cancel",
    (InspectionStatus.IN_PROGRESS, InspectionStatus.PASSED): "submit-results",
    (InspectionStatus.IN_PROGRESS, InspectionStatus.FAILED): "submit-results",
    (InspectionStatus.IN_PROGRESS, InspectionStatus.CONDITIONAL): "submit-results",
    (InspectionStatus.IN_PROGRESS, InspectionStatus.CANCELLED): "cancel",
    (InspectionStatus.PASSED, InspectionStatus.IN_PROGRESS): "reopen",
    (InspectionStatus.FAILED, InspectionStatus.IN_PROGRESS): "reopen",
    (InspectionStatus.CONDITIONAL, InspectionStatus.IN_PROGRESS): "reopen",
}

#: Гузаришҳое, ки САБАБИ ҳатмӣ мехоҳанд — маҳз ҳамонҳое, ки view-и онҳо
#: ``ReasonSerializer``-ро истифода мебарад (``cancel`` ва ``reopen``).
REASON_REQUIRED_TRANSITIONS: frozenset[tuple[str, str]] = frozenset(
    pair for pair, action in TRANSITION_ACTIONS.items() if action in ("cancel", "reopen")
)

#: Иҷозати ҳар гузариш. Пешфарз ``construction.manage``; истиснои ошкор танҳо
#: ду то — ҳамон харитаи ``InspectionViewSet.required_permissions``:
#: ба нақша гузоштан кори диспетчер аст, бозкушоӣ бошад қарори ҚАБУЛКУНАНДА.
TRANSITION_PERMISSION: dict[tuple[str, str], str] = {
    pair: (
        ASSIGN_PERMISSION
        if action == "schedule"
        else APPROVE_PERMISSION
        if action == "reopen"
        else MANAGE_PERMISSION
    )
    for pair, action in TRANSITION_ACTIONS.items()
}


def allowed_actions_detail(current: str) -> list[dict[str, Any]]:
    """Барои API: ҳар гузариши имконпазир бо амал, сабаб ва иҷозати он.

    Шакли сатр АЙНАН ҳамон қарордоди ``services_defect.allowed_actions_detail``
    аст (``action``/``to_status``/``requires_reason``/``required_permission``),
    то мизоҷи мобилӣ барои ҳар домен коди ҷудогона нанависад.
    """
    return sorted(
        (
            {
                "action": TRANSITION_ACTIONS.get((current, target), ""),
                "to_status": target,
                "requires_reason": (current, target) in REASON_REQUIRED_TRANSITIONS,
                "required_permission": TRANSITION_PERMISSION.get(
                    (current, target), MANAGE_PERMISSION
                ),
            }
            for target in TRANSITIONS.get(current, frozenset())
        ),
        key=lambda item: str(item["to_status"]),
    )


def _record_history(
    *,
    entity_type: str,
    entity_id: Any,
    company,
    project,
    from_status: str,
    to_status: str,
    actor,
    reason: str = "",
    metadata: dict | None = None,
) -> ConstructionStatusHistory:
    """Сатри таърих барои ҳар гузариши ҳолат — append-only, бе истисно."""
    return ConstructionStatusHistory.objects.create(
        company=company,
        entity_type=entity_type,
        entity_id=entity_id,
        project=project,
        from_status=from_status or "",
        to_status=to_status,
        reason=reason or "",
        changed_by=actor,
        metadata=metadata or {},
    )


def resolve_location(*, company, project, location: ConstructionLocation | None):
    """Ҷойгиршавиро месанҷад: ҳамон ширкат ва ҳатман ҳамон лоиҳа.

    Ҳамон қоидаи ``ConstructionLocation`` — «ҳамаи инҳо ба ЯК лоиҳа тааллуқ
    доранд» дар як ҷо санҷида мешавад, на дар ҳар serializer.
    """
    if location is None:
        return None
    if location.company_id != company.id:
        raise err.CrossTenantReference(
            details={"entity": "construction_location", "entity_id": str(location.pk)}
        )
    if location.project_id != project.pk:
        raise err.ConstructionLocationInvalid(
            details={"location_id": str(location.pk), "project_id": str(project.pk)}
        )
    return location


def resolve_project(*, company, project):
    """Лоиҳа бояд ба ҳамин ширкат тааллуқ дошта бошад."""
    if project is None:
        raise err.ValidationError("Лоиҳа ҳатмист.", details={"field": "project"})
    if project.company_id != company.id:
        raise err.ConstructionProjectNotFound(details={"project_id": str(project.pk)})
    return project


def validate_inspector(*, company, user):
    """Инспектор бояд узви ФАЪОЛи ҳамин ширкат ва дорои иҷозати кор бошад.

    Бе ин санҷиш ҳуҷҷати сифат номи касеро мегирифт, ки ё аз ширкат рафтааст,
    ё умуман ҳуқуқи санҷиш надорад — яъне имзои беэътибор.
    """
    if user is None:
        return None
    from apps.permissions.services import authz

    membership = (
        Membership.objects.filter(company=company, user=user).select_related("company").first()
    )
    if membership is None:
        # UUID-и корбари ширкати дигар набояд ба «нест»-и норавшан табдил ёбад.
        raise err.CrossTenantReference(details={"entity": "user", "entity_id": str(user.pk)})
    if not membership.is_active:
        raise err.ValidationError(
            "Инспектор узви фаъоли ширкат нест.",
            details={"field": "inspector", "reason": "membership_inactive"},
        )
    if not authz.has_permission(membership, MANAGE_PERMISSION):
        raise err.ValidationError(
            "Инспектор иҷозати гузаронидани санҷишро надорад.",
            details={"field": "inspector", "required_permission": MANAGE_PERMISSION},
        )
    return user


#: Ҳолатҳое, ки дар онҳо шаблон ҳанӯз иваз шуда метавонад — то ``start``
#: snapshot-ро ба сатрҳои натиҷа моддӣ кунад.
PRE_START_STATUSES = frozenset({InspectionStatus.DRAFT, InspectionStatus.SCHEDULED})


def _assert_mutable(inspection: Inspection) -> None:
    """Санҷиши анҷомёфта тағйирнопазир аст — танҳо ``reopen``."""
    if inspection.status in FINAL_STATUSES:
        raise err.Conflict(
            "Санҷиши анҷомёфта тағйир дода намешавад.",
            details={
                "reason": "inspection_finalized",
                "status": inspection.status,
                "inspection_id": str(inspection.pk),
            },
        )


# --- шаблонҳо ----------------------------------------------------------------


def _snapshot_for(*, company, template, inspection_type: str) -> tuple[dict, int, str]:
    """Шаблонро тасдиқ карда, ``(snapshot, version, inspection_type)`` бармегардонад.

    Ҷудо шуд, зеро ду ҷой ба он ниёз доранд: ``create_inspection`` ва
    ``update_inspection``. То ин ҷудоӣ мантиқ ТАНҲО дар create буд, ва натиҷа
    ин буд, ки санҷиши бе шаблон сохташуда ба бунбаст меафтод — ниг. эзоҳи
    ``editable`` дар ``update_inspection``.
    """
    if template is None:
        return {}, 0, inspection_type
    if template.company_id != company.id:
        raise err.CrossTenantReference(
            details={"entity": "inspection_template", "entity_id": str(template.pk)}
        )
    if template.archived_at is not None or not template.is_active:
        raise err.ValidationError(
            "Шаблони ғайрифаъол барои санҷиши нав истифода намешавад.",
            details={"field": "template", "template_id": str(template.pk)},
        )
    return build_snapshot(template), template.version, (inspection_type or template.inspection_type)


def _validate_template_items(items: list[dict]) -> list[dict]:
    """Бандҳои шаблонро месанҷад: коди ягона, шумораи маҳдуд, унвони пур."""
    if not items:
        raise err.ValidationError(
            "Шаблон бояд ҳадди ақал як банд дошта бошад.",
            details={"field": "items", "reason": "empty"},
        )
    if len(items) > MAX_TEMPLATE_ITEMS:
        raise err.ValidationError(
            "Шумораи бандҳои шаблон аз ҳад зиёд аст.",
            details={"field": "items", "max": MAX_TEMPLATE_ITEMS, "received": len(items)},
        )
    seen: set[str] = set()
    cleaned: list[dict] = []
    for index, raw in enumerate(items):
        code = str(raw.get("code") or "").strip()
        title = str(raw.get("title") or "").strip()
        if not code or not title:
            raise err.ValidationError(
                "Ҳар банд код ва унвон талаб мекунад.",
                details={"field": "items", "index": index},
            )
        if code in seen:
            raise err.ValidationError(
                "Коди банд дар шаблон такрор шуд.",
                details={"field": "items", "index": index, "code": code},
            )
        seen.add(code)
        cleaned.append(
            {
                "code": code[:64],
                "title": title[:255],
                "description": str(raw.get("description") or ""),
                "acceptance_criteria": str(raw.get("acceptance_criteria") or ""),
                "is_critical": bool(raw.get("is_critical", False)),
                "requires_evidence": bool(raw.get("requires_evidence", False)),
                "sort_order": int(raw.get("sort_order") or index),
            }
        )
    return cleaned


def create_template(
    *, company, actor, data: dict, items: list[dict], request=None
) -> InspectionTemplate:
    """Шаблони санҷишро бо бандҳояш дар ЯК transaction месозад."""
    cleaned = _validate_template_items(items)
    with transaction.atomic():
        template = InspectionTemplate.objects.create(
            company=company,
            code=str(data["code"]).strip()[:64],
            name=str(data["name"]).strip()[:255],
            inspection_type=data["inspection_type"],
            description=str(data.get("description") or ""),
            is_active=bool(data.get("is_active", True)),
            created_by=actor,
            updated_by=actor,
        )
        _replace_template_items(template, cleaned, actor=actor)
        audit.record(
            f"{ENTITY_TEMPLATE}.created",
            company=company,
            actor=actor,
            entity_type=ENTITY_TEMPLATE,
            entity_id=template.pk,
            entity_label=str(template)[:255],
            new_values={"code": template.code, "items": len(cleaned)},
            severity="notice",
            request=request,
        )
    return template


def _replace_template_items(
    template: InspectionTemplate, items: list[dict], *, actor
) -> list[InspectionTemplateItem]:
    """Бандҳоро пурра иваз мекунад.

    Ивази пурра бехатар аст маҳз аз он сабаб, ки санҷишҳои гузашта ба snapshot
    такя мекунанд, на ба ин сатрҳо (ниг. docstring-и ``models_inspection``).
    """
    InspectionTemplateItem.objects.filter(template=template).delete()
    return InspectionTemplateItem.objects.bulk_create(
        [
            InspectionTemplateItem(
                company=template.company,
                template=template,
                created_by=actor,
                updated_by=actor,
                **item,
            )
            for item in items
        ]
    )


def update_template(
    *,
    template: InspectionTemplate,
    actor,
    data: dict,
    items: list[dict] | None,
    expected_version: int,
    request=None,
) -> InspectionTemplate:
    """Шаблонро навсозӣ мекунад; тағйири бандҳо ``version``-ро зиёд мекунад."""
    cleaned = _validate_template_items(items) if items is not None else None
    with transaction.atomic():
        locked = lock_and_check(
            InspectionTemplate,
            pk=template.pk,
            company=template.company,
            expected_version=expected_version,
            entity_type=ENTITY_TEMPLATE,
        )
        fields = ["updated_by", "row_version", "updated_at"]
        for key in ("name", "inspection_type", "description", "is_active"):
            if key in data:
                setattr(locked, key, data[key])
                fields.append(key)
        if cleaned is not None:
            _replace_template_items(locked, cleaned, actor=actor)
            locked.version += 1
            fields.append("version")
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=fields)
        audit.record(
            f"{ENTITY_TEMPLATE}.updated",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_TEMPLATE,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            new_values={"version": locked.version, "items": len(cleaned or [])},
            request=request,
        )
    return locked


def archive_template(
    *, template: InspectionTemplate, actor, expected_version: int, reason: str = "", request=None
) -> InspectionTemplate:
    """Шаблонро ба бойгонӣ мебарад — ҳазф вуҷуд надорад (таърих мемонад)."""
    with transaction.atomic():
        locked = lock_and_check(
            InspectionTemplate,
            pk=template.pk,
            company=template.company,
            expected_version=expected_version,
            entity_type=ENTITY_TEMPLATE,
        )
        if locked.archived_at is not None:
            raise err.Conflict(
                "Шаблон аллакай дар бойгонӣ аст.",
                details={"reason": "already_archived", "template_id": str(locked.pk)},
            )
        locked.archived_at = timezone.now()
        locked.is_active = False
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["archived_at", "is_active", "updated_by", "row_version", "updated_at"]
        )
        audit.record(
            f"{ENTITY_TEMPLATE}.archived",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_TEMPLATE,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            reason=_clean_reason(reason, required=False),
            severity="warning",
            request=request,
        )
    return locked


def build_snapshot(template: InspectionTemplate) -> dict:
    """Нусхаи шаблон барои санҷиш — ниг. docstring-и ``models_inspection``."""
    items = [
        {
            "key": item.code,
            "title": item.title,
            "description": item.description,
            "acceptance_criteria": item.acceptance_criteria,
            "is_critical": item.is_critical,
            "requires_evidence": item.requires_evidence,
            "sort_order": item.sort_order,
        }
        for item in InspectionTemplateItem.objects.filter(template=template).order_by(
            "sort_order", "code"
        )
    ]
    if not items:
        raise err.ValidationError(
            "Шаблони бе банд барои санҷиш истифода намешавад.",
            details={"field": "template", "template_id": str(template.pk)},
        )
    return {
        "template_id": str(template.pk),
        "code": template.code,
        "name": template.name,
        "inspection_type": template.inspection_type,
        "version": template.version,
        "captured_at": timezone.now().isoformat(),
        "items": items,
    }


# --- санҷиш ------------------------------------------------------------------
def create_inspection(
    *,
    company,
    actor,
    project,
    template: InspectionTemplate | None,
    title: str,
    inspection_type: str,
    location: ConstructionLocation | None = None,
    inspector=None,
    scheduled_at: datetime | None = None,
    notes: str = "",
    request=None,
) -> Inspection:
    """Санҷиши нав дар ҳолати ``draft`` бо snapshot-и шаблон месозад."""
    project = resolve_project(company=company, project=project)
    location = resolve_location(company=company, project=project, location=location)
    inspector = validate_inspector(company=company, user=inspector)

    snapshot, template_version, inspection_type = _snapshot_for(
        company=company, template=template, inspection_type=inspection_type
    )

    # Навъ ё аз payload меояд, ё аз шаблон — вале ҳеҷ гоҳ холӣ намемонад:
    # ҳисоботи сифат маҳз аз рӯи навъ гурӯҳбандӣ мешавад.
    if not inspection_type:
        raise err.ValidationError("Навъи санҷиш ҳатмист.", details={"field": "inspection_type"})
    if inspection_type not in InspectionType.values:
        raise err.ValidationError(
            "Навъи санҷиш нодуруст аст.",
            details={"field": "inspection_type", "allowed": list(InspectionType.values)},
        )
    if not str(title or "").strip():
        raise err.ValidationError("Унвони санҷиш ҳатмист.", details={"field": "title"})

    if scheduled_at is not None and timezone.is_naive(scheduled_at):
        raise err.ValidationError(
            "Сана бояд бо минтақаи вақт бошад.", details={"field": "scheduled_at"}
        )

    with transaction.atomic():
        inspection = Inspection.objects.create(
            company=company,
            project=project,
            location=location,
            template=template,
            template_version=template_version,
            template_snapshot=snapshot,
            title=str(title).strip()[:255],
            inspection_type=inspection_type,
            status=InspectionStatus.DRAFT,
            inspector=inspector,
            scheduled_at=scheduled_at,
            notes=str(notes or ""),
            created_by=actor,
            updated_by=actor,
        )
        _record_history(
            entity_type=ENTITY_INSPECTION,
            entity_id=inspection.pk,
            company=company,
            project=project,
            from_status="",
            to_status=InspectionStatus.DRAFT,
            actor=actor,
            metadata={"template_version": template_version},
        )
        audit.record(
            f"{ENTITY_INSPECTION}.created",
            company=company,
            actor=actor,
            entity_type=ENTITY_INSPECTION,
            entity_id=inspection.pk,
            entity_label=str(inspection)[:255],
            new_values={
                "project_id": str(project.pk),
                "inspection_type": inspection_type,
                "template_id": str(template.pk) if template else "",
                "template_version": template_version,
            },
            severity="notice",
            request=request,
        )
    return inspection


def update_inspection(
    *, inspection: Inspection, actor, data: dict, expected_version: int, request=None
) -> Inspection:
    """Навсозии майдонҳои таҳриршаванда — танҳо то анҷоми санҷиш."""
    # ``conditions_due_at`` ин ҷо НЕСТ: мӯҳлати ислоҳ ҳамроҳи натиҷаи
    # ``conditional`` дар ``submit_results`` таъин мешавад ва пас аз он санҷиш
    # ниҳоӣ (тағйирнопазир) аст — майдони «таҳриршавандаи» ҳеҷ гоҳ
    # нарасидан API-и дурӯғин мебуд.
    #: ``template`` то ОҒОЗ таҳриршаванда аст. Ин аз рӯи ҳавас нест: docstring-и
    #: ``start_inspection`` маҳз ҳаминро ваъда мекунад — «то оғоз шаблон ҳанӯз
    #: иваз шуда метавонад», ва сатрҳои натиҷа қасдан дар ``start`` сохта
    #: мешаванд, на ҳангоми сохтани санҷиш.
    #:
    #: 【КАМБУДИЕ, КИ ИН МЕБАНДАД】``InspectionUpdateSerializer`` майдони
    #: ``template`` надошт, ва serializer калиди номаълумро ХОМӮШОНА мепартофт.
    #: Натиҷа: санҷиши бе шаблон сохташуда HTTP 200-и дурӯғин мегирифт, вале
    #: ҳеҷ гоҳ оғоз намешуд (``start`` → 400 ``field=template``) ва роҳи
    #: барқароршавӣ надошт — объекти мурда. Ягона чораи корбар бекор кардан ва
    #: аз нав сохтан буд.
    editable = {"title", "notes", "location", "inspector", "scheduled_at", "template"}
    unknown = sorted(set(data) - editable)
    if unknown:
        raise err.ValidationError(
            "Ин майдонҳо баъд аз сохтан таҳрир намешаванд.",
            details={"fields": unknown, "editable": sorted(editable)},
        )
    with transaction.atomic():
        locked = lock_and_check(
            Inspection,
            pk=inspection.pk,
            company=inspection.company,
            expected_version=expected_version,
            entity_type=ENTITY_INSPECTION,
        )
        _assert_mutable(locked)
        fields = ["updated_by", "row_version", "updated_at"]
        if "template" in data:
            # Пас аз оғоз snapshot ба сатрҳои НАТИҶА кӯчидааст; иваз кардани
            # шаблон дар он ҷо ҷавобҳои додашударо аз бандҳояшон ҷудо мекард.
            if locked.status not in PRE_START_STATUSES:
                raise err.Conflict(
                    "Шаблон танҳо то оғози санҷиш иваз мешавад.",
                    details={
                        "reason": "template_locked_after_start",
                        "status": locked.status,
                        "allowed_statuses": sorted(PRE_START_STATUSES),
                    },
                )
            snapshot, template_version, inspection_type = _snapshot_for(
                company=locked.company,
                template=data["template"],
                inspection_type=locked.inspection_type,
            )
            locked.template = data["template"]
            locked.template_snapshot = snapshot
            locked.template_version = template_version
            locked.inspection_type = inspection_type
            fields += ["template", "template_snapshot", "template_version", "inspection_type"]
        if "location" in data:
            locked.location = resolve_location(
                company=locked.company, project=locked.project, location=data["location"]
            )
            fields.append("location")
        if "inspector" in data:
            locked.inspector = validate_inspector(company=locked.company, user=data["inspector"])
            fields.append("inspector")
        for key in ("title", "notes", "scheduled_at"):
            if key in data:
                setattr(locked, key, data[key])
                fields.append(key)
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=fields)
        audit.record(
            f"{ENTITY_INSPECTION}.updated",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            new_values={key: str(data[key]) for key in data},
            request=request,
        )
    return locked


def schedule_inspection(
    *,
    inspection: Inspection,
    actor,
    scheduled_at: datetime,
    inspector=None,
    expected_version: int,
    request=None,
) -> Inspection:
    """Санҷишро ба нақша мегузорад: сана + инспектори тасдиқшуда."""
    if scheduled_at is None:
        raise err.ValidationError("Санаи санҷиш ҳатмист.", details={"field": "scheduled_at"})
    if timezone.is_naive(scheduled_at):
        raise err.ValidationError(
            "Сана бояд бо минтақаи вақт бошад.", details={"field": "scheduled_at"}
        )
    with transaction.atomic():
        locked = lock_and_check(
            Inspection,
            pk=inspection.pk,
            company=inspection.company,
            expected_version=expected_version,
            entity_type=ENTITY_INSPECTION,
        )
        assert_transition(locked.status, InspectionStatus.SCHEDULED)
        candidate = inspector if inspector is not None else locked.inspector
        if candidate is None:
            raise err.ValidationError(
                "Барои нақша инспектор ҳатмист.", details={"field": "inspector"}
            )
        locked.inspector = validate_inspector(company=locked.company, user=candidate)
        previous = locked.status
        locked.status = InspectionStatus.SCHEDULED
        locked.scheduled_at = scheduled_at
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "scheduled_at",
                "inspector",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        _record_history(
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            company=locked.company,
            project=locked.project,
            from_status=previous,
            to_status=locked.status,
            actor=actor,
            metadata={"scheduled_at": scheduled_at.isoformat()},
        )
        audit.record(
            f"{ENTITY_INSPECTION}.scheduled",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            new_values={
                "scheduled_at": scheduled_at.isoformat(),
                "inspector_id": str(locked.inspector_id),
            },
            severity="notice",
            request=request,
        )
        # Рӯйдод ПАС АЗ commit — ниг. ``services_task``.
        transaction.on_commit(
            lambda: notifications.emit_inspection(locked, events.INSPECTION_SCHEDULED, actor=actor)
        )
    return locked


def start_inspection(
    *, inspection: Inspection, actor, expected_version: int, request=None
) -> Inspection:
    """Санҷишро оғоз мекунад ва сатрҳои натиҷаро аз snapshot месозад.

    Сатрҳо маҳз ин ҷо (на ҳангоми сохтан) сохта мешаванд: то оғоз шаблон ҳанӯз
    иваз шуда метавонад ва санҷиш метавонад умуман бекор шавад — сохтани
    бармаҳали даҳҳо сатри холӣ маънӣ надошт.

    *** ЧАРО ИН ҶО ``_assert_mutable`` ЛОЗИМ АСТ ***

    Матритса гузариши ``passed → in_progress``-ро иҷозат медиҳад, зеро он ба
    ``reopen`` тааллуқ дорад. Вале ``start`` ҳамон ҳадафро дорад — бе ин
    дарвоза ``POST /start/`` санҷиши анҷомёфта (ҳатто ТАСДИҚШУДА)-ро бе сабаб,
    бе зиёдшавии ``reopened_count`` ва бе иҷозати ``construction.approve`` аз
    нав мекушод ва ``completed_at``-и кӯҳна нисбат ба ``started_at``-и нав
    constraint-и ``ck_inspection_completed_after_start``-ро мешикаст — яъне
    корбар ба ҷои хатои домен 500 мегирифт.
    """
    with transaction.atomic():
        locked = lock_and_check(
            Inspection,
            pk=inspection.pk,
            company=inspection.company,
            expected_version=expected_version,
            entity_type=ENTITY_INSPECTION,
        )
        # Тартиб муҳим аст: аввал матритса (то ``cancelled`` коди устувори
        # ``invalid_status_transition`` гирад), баъд дарвозаи ниҳоӣ будан.
        assert_transition(locked.status, InspectionStatus.IN_PROGRESS)
        _assert_mutable(locked)
        items = locked.snapshot_items
        if not items:
            raise err.ValidationError(
                "Санҷиши бе банд оғоз намешавад.",
                details={"field": "template", "inspection_id": str(locked.pk)},
            )
        if locked.inspector_id is None:
            raise err.ValidationError(
                "Барои оғоз инспектор ҳатмист.", details={"field": "inspector"}
            )
        _materialize_results(locked, actor=actor)
        previous = locked.status
        locked.status = InspectionStatus.IN_PROGRESS
        locked.started_at = timezone.now()
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["status", "started_at", "updated_by", "row_version", "updated_at"]
        )
        _record_history(
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            company=locked.company,
            project=locked.project,
            from_status=previous,
            to_status=locked.status,
            actor=actor,
            metadata={"items": len(items)},
        )
        audit.record(
            f"{ENTITY_INSPECTION}.started",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            new_values={"items": len(items)},
            request=request,
        )
    return locked


def _materialize_results(inspection: Inspection, *, actor) -> None:
    """Сатрҳои натиҷаро аз snapshot месозад (такрорро нодида мегирад).

    Ҳангоми бозкушоӣ сатрҳои мавҷуда ламс намешаванд: ҷавобҳои қаблӣ ҳамчун
    нуқтаи оғоз мемонанд ва инспектор танҳо бандҳои ислоҳшударо иваз мекунад.
    """
    existing = set(
        InspectionItemResult.objects.filter(inspection=inspection).values_list(
            "item_key", flat=True
        )
    )
    fresh = [
        InspectionItemResult(
            company=inspection.company,
            inspection=inspection,
            item_key=item["key"],
            title=item["title"],
            is_critical=bool(item.get("is_critical")),
            requires_evidence=bool(item.get("requires_evidence")),
            sort_order=int(item.get("sort_order") or 0),
            result=ItemResult.NOT_CHECKED,
            created_by=actor,
            updated_by=actor,
        )
        for item in inspection.snapshot_items
        if item["key"] not in existing
    ]
    if fresh:
        InspectionItemResult.objects.bulk_create(fresh)


def _evidence_ready_keys(inspection: Inspection) -> set[str]:
    """Калидҳои бандҳое, ки далели БОРКАРДАШУДА (``ready``) доранд."""
    return set(
        InspectionEvidence.objects.filter(
            inspection=inspection,
            item_result__isnull=False,
            file__status=FileObject.Status.READY,
        ).values_list("item_result__item_key", flat=True)
    )


def derive_outcome(results: list[InspectionItemResult]) -> tuple[str, list[str]]:
    """Натиҷаи пешфарз ва рӯйхати натиҷаҳои иҷозатдодашуда.

    Қоида содда ва бебозгашт аст: банди критикии афтода танҳо ``failed``
    мемонад; афтодани ғайрикритикӣ байни ``conditional`` ва ``failed`` интихоб
    медиҳад; бе афтодан танҳо ``passed``.
    """
    failures = [row for row in results if row.result == ItemResult.FAIL]
    critical = [row for row in failures if row.is_critical]
    if critical:
        return InspectionStatus.FAILED, [InspectionStatus.FAILED]
    if failures:
        return InspectionStatus.CONDITIONAL, [
            InspectionStatus.CONDITIONAL,
            InspectionStatus.FAILED,
        ]
    return InspectionStatus.PASSED, [InspectionStatus.PASSED]


def _apply_result_rows(
    locked: Inspection, provided: dict[str, dict], *, actor
) -> list[InspectionItemResult]:
    """Ҷавобҳоро ба сатрҳои натиҷа менависад ва рӯйхати навшударо бармегардонад.

    Пеш аз ҳар навишт мувофиқати сатрҳо ва ҷавобҳо санҷида мешавад: ҷамъбаст
    (``summarize``) ва дарвозаи банди критикӣ маҳз аз ҳамин сатрҳо ҳисоб
    мешаванд, бинобар ин сатри НАБУДА ҷавоби «афтод»-ро хомӯшона ба ҷамъбасти
    холӣ табдил медод.
    """
    rows = list(InspectionItemResult.objects.filter(inspection=locked).order_by("sort_order"))
    keys = {row.item_key for row in rows}
    if keys != set(provided):
        raise err.Conflict(
            "Сатрҳои натиҷаи санҷиш нопурраанд — санҷиш дуруст оғоз нашудааст.",
            details={
                "reason": "result_rows_out_of_sync",
                "missing_rows": sorted(set(provided) - keys),
                "unexpected_rows": sorted(keys - set(provided)),
            },
        )
    now = timezone.now()
    for row in rows:
        payload = provided[row.item_key]
        row.result = payload["result"]
        row.comment = str(payload.get("comment") or "")
        row.severity = payload.get("severity") or ""
        row.corrective_action_required = bool(payload.get("corrective_action_required", False))
        row.checked_at = now
        row.checked_by = actor
        row.updated_by = actor
        row.row_version += 1
        row.save(
            update_fields=[
                "result",
                "comment",
                "severity",
                "corrective_action_required",
                "checked_at",
                "checked_by",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
    return rows


def _validate_result_payload(locked: Inspection, items: list[dict]) -> dict[str, dict]:
    """Ҷавобҳоро месанҷад: банди номаълум, такрор, нопуррагӣ, вазнинӣ, далел."""
    expected = {item["key"] for item in locked.snapshot_items}
    provided: dict[str, dict] = {}
    for index, raw in enumerate(items or []):
        key = str(raw.get("item_key") or "").strip()
        if key not in expected:
            raise err.ValidationError(
                "Банди номаълум дар натиҷа.",
                details={"field": "items", "index": index, "item_key": key},
            )
        if key in provided:
            raise err.ValidationError(
                "Банд ду маротиба ҷавоб гирифт.",
                details={"field": "items", "index": index, "item_key": key},
            )
        result = str(raw.get("result") or "")
        if result not in ItemResult.values:
            raise err.ValidationError(
                "Ҷавоби банд нодуруст аст.",
                details={"field": "result", "index": index, "allowed": list(ItemResult.values)},
            )
        severity = str(raw.get("severity") or "")
        if result == ItemResult.FAIL and severity not in ItemSeverity.values:
            raise err.ValidationError(
                "Банди афтода вазнинӣ талаб мекунад.",
                details={
                    "field": "severity",
                    "item_key": key,
                    "allowed": list(ItemSeverity.values),
                },
            )
        if result != ItemResult.FAIL and severity:
            raise err.ValidationError(
                "Вазнинӣ танҳо барои банди афтода маъно дорад.",
                details={"field": "severity", "item_key": key},
            )
        provided[key] = {**raw, "item_key": key, "result": result, "severity": severity}

    missing = sorted(expected - set(provided))
    unanswered = sorted(
        key for key, row in provided.items() if row["result"] == ItemResult.NOT_CHECKED
    )
    if missing or unanswered:
        raise err.InspectionResultIncomplete(
            details={"missing_items": missing, "unanswered_items": unanswered}
        )

    # Банде, ки далел талаб мекунад, бе файли ``ready`` қабул намешавад —
    # вагарна «санҷидам» танҳо як сатри матн мемонад.
    ready = _evidence_ready_keys(locked)
    needs_evidence = sorted(
        item["key"]
        for item in locked.snapshot_items
        if item.get("requires_evidence")
        and provided[item["key"]]["result"] != ItemResult.NOT_APPLICABLE
        and item["key"] not in ready
    )
    if needs_evidence:
        raise err.InspectionResultIncomplete(
            details={"missing_evidence": needs_evidence, "reason": "evidence_required"}
        )
    return provided


def submit_results(
    *,
    inspection: Inspection,
    actor,
    items: list[dict],
    outcome: str | None = None,
    notes: str = "",
    conditions_due_at: datetime | None = None,
    expected_version: int,
    request=None,
) -> Inspection:
    """Натиҷаҳоро сабт мекунад ва санҷишро ба ҳолати ниҳоӣ мебарад."""
    with transaction.atomic():
        locked = lock_and_check(
            Inspection,
            pk=inspection.pk,
            company=inspection.company,
            expected_version=expected_version,
            entity_type=ENTITY_INSPECTION,
        )
        if locked.status != InspectionStatus.IN_PROGRESS:
            raise err.InvalidStatusTransition(
                details={
                    "from": locked.status,
                    "to": "submit_results",
                    "reason": "not_in_progress",
                }
            )
        provided = _validate_result_payload(locked, items)
        rows = _apply_result_rows(locked, provided, actor=actor)
        default_outcome, allowed = derive_outcome(rows)
        target = outcome or default_outcome
        if target not in allowed:
            critical = sorted(row.item_key for row in rows if row.is_critical_failure)
            if target == InspectionStatus.PASSED and critical:
                raise err.InspectionCriticalFailure(
                    details={"critical_items": critical, "allowed_outcomes": allowed}
                )
            raise err.ValidationError(
                "Натиҷаи дархостшуда ба ҷавобҳои бандҳо мувофиқ нест.",
                details={
                    "field": "outcome",
                    "requested": target,
                    "allowed": allowed,
                    "failed_items": sorted(
                        row.item_key for row in rows if row.result == ItemResult.FAIL
                    ),
                },
            )
        assert_transition(locked.status, target)
        if target == InspectionStatus.CONDITIONAL:
            if conditions_due_at is None:
                raise err.ValidationError(
                    "Натиҷаи шартӣ мӯҳлати ислоҳро талаб мекунад.",
                    details={"field": "conditions_due_at"},
                )
            if timezone.is_naive(conditions_due_at):
                raise err.ValidationError(
                    "Сана бояд бо минтақаи вақт бошад.",
                    details={"field": "conditions_due_at"},
                )
            locked.conditions_due_at = conditions_due_at
        else:
            # Санҷиши аз нав кушодашуда метавонад пештар ``conditional`` буда
            # бошад — мӯҳлати кӯҳна дар сатри ``passed`` дурӯғ мебуд.
            locked.conditions_due_at = None

        previous = locked.status
        locked.status = target
        locked.completed_at = timezone.now()
        locked.result_summary = summarize(rows)
        if notes:
            locked.notes = str(notes)
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "completed_at",
                "conditions_due_at",
                "result_summary",
                "notes",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        _record_history(
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            company=locked.company,
            project=locked.project,
            from_status=previous,
            to_status=target,
            actor=actor,
            metadata=locked.result_summary,
        )
        audit.record(
            f"{ENTITY_INSPECTION}.results_submitted",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            new_values={"outcome": target, **locked.result_summary},
            severity="notice" if target == InspectionStatus.PASSED else "warning",
            request=request,
        )
        # ``passed`` -> гузашт; ``failed``/``conditional`` -> нагузашт. Ҳарду
        # натиҷа хабари фаврӣ мехоҳанд (§19).
        result_event = (
            events.INSPECTION_PASSED
            if target == InspectionStatus.PASSED
            else events.INSPECTION_FAILED
        )
        transaction.on_commit(
            lambda: notifications.emit_inspection(locked, result_event, actor=actor)
        )
    return locked


def summarize(rows: list[InspectionItemResult]) -> dict:
    """Ҷамъбасти ададии натиҷа — барои ҳисобот ва UI бе пурсиши иловагӣ."""
    return {
        "total": len(rows),
        "passed": sum(1 for row in rows if row.result == ItemResult.PASS),
        "failed": sum(1 for row in rows if row.result == ItemResult.FAIL),
        "not_applicable": sum(1 for row in rows if row.result == ItemResult.NOT_APPLICABLE),
        "critical_failed": sum(1 for row in rows if row.is_critical_failure),
        "corrective_actions": sum(1 for row in rows if row.corrective_action_required),
    }


def failed_items_for_defects(inspection: Inspection) -> list[dict]:
    """Нуқтаи васл барои домени 5.7 (``ConstructionDefect``).

    Ин ҷо ТАНҲО додаҳо тайёр мешаванд — модели нуқс дар домени 5.7 сохта
    мешавад ва ҳамин рӯйхатро ба воситаи service-и худ мехонад. Ду модели
    «нуқс» дар ду домен маҳз ҳамон такрори қиматкунандаест, ки Phase 4-ро
    гарон кард.
    """
    rows = InspectionItemResult.objects.filter(
        inspection=inspection, result=ItemResult.FAIL, corrective_action_required=True
    ).order_by("sort_order", "item_key")
    return [
        {
            "inspection_id": str(inspection.pk),
            "project_id": str(inspection.project_id),
            "location_id": str(inspection.location_id) if inspection.location_id else "",
            "item_result_id": str(row.pk),
            "item_key": row.item_key,
            "title": row.title,
            "severity": row.severity,
            "is_critical": row.is_critical,
            "comment": row.comment,
        }
        for row in rows
    ]


def approve_inspection(
    *,
    inspection: Inspection,
    actor,
    decision: str,
    comment: str = "",
    expected_version: int,
    request=None,
) -> tuple[Inspection, InspectionApproval]:
    """Тасдиқ ё радди санҷиш — ҳатман аз ҷониби шахси ДИГАР.

    Радд санҷишро ба ``in_progress`` бармегардонад: қарори «нашуд» бе роҳи
    ислоҳ маъно надорад.
    """
    if decision not in ApprovalDecision.values:
        raise err.ValidationError(
            "Қарори тасдиқ нодуруст аст.",
            details={"field": "decision", "allowed": list(ApprovalDecision.values)},
        )
    with transaction.atomic():
        locked = lock_and_check(
            Inspection,
            pk=inspection.pk,
            company=inspection.company,
            expected_version=expected_version,
            entity_type=ENTITY_INSPECTION,
        )
        if locked.status not in (
            InspectionStatus.PASSED,
            InspectionStatus.FAILED,
            InspectionStatus.CONDITIONAL,
        ):
            raise err.Conflict(
                "Танҳо санҷиши анҷомёфта ба тасдиқ меравад.",
                details={"reason": "not_completed", "status": locked.status},
            )
        if locked.approved_at is not None:
            raise err.Conflict(
                "Санҷиш аллакай тасдиқ шудааст.",
                details={"reason": "already_approved", "inspection_id": str(locked.pk)},
            )
        if actor is not None and locked.inspector_id == getattr(actor, "pk", None):
            # Ҷудоии вазифа: ниг. docstring-и модул.
            raise err.PermissionDenied(
                details={
                    "reason": "self_approval_forbidden",
                    "required_permission": APPROVE_PERMISSION,
                }
            )
        cleaned_comment = _clean_reason(
            comment, required=decision == ApprovalDecision.REJECTED, field="comment"
        )
        now = timezone.now()
        approval = InspectionApproval.objects.create(
            company=locked.company,
            inspection=locked,
            decision=decision,
            approver=actor,
            decided_at=now,
            comment=cleaned_comment,
            status_at_decision=locked.status,
            created_by=actor,
            updated_by=actor,
        )
        previous = locked.status
        fields = ["updated_by", "row_version", "updated_at"]
        if decision == ApprovalDecision.APPROVED:
            locked.approved_at = now
            locked.approved_by = actor
            fields += ["approved_at", "approved_by"]
        else:
            assert_transition(locked.status, InspectionStatus.IN_PROGRESS)
            locked.status = InspectionStatus.IN_PROGRESS
            locked.completed_at = None
            locked.reopened_count += 1
            fields += ["status", "completed_at", "reopened_count"]
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=fields)
        _record_history(
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            company=locked.company,
            project=locked.project,
            from_status=previous,
            to_status=locked.status,
            actor=actor,
            reason=cleaned_comment,
            metadata={"decision": decision, "approval_id": str(approval.pk)},
        )
        audit.record(
            f"{ENTITY_INSPECTION}.{decision}",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            reason=cleaned_comment,
            new_values={"decision": decision, "status": locked.status},
            severity="notice" if decision == ApprovalDecision.APPROVED else "warning",
            request=request,
        )
    return locked, approval


def reopen_inspection(
    *, inspection: Inspection, actor, reason: str, expected_version: int, request=None
) -> Inspection:
    """Санҷиши анҷомёфтаро бо САБАБ аз нав мекушояд.

    Санҷиши ТАСДИҚШУДА кушода намешавад: он ҳуҷҷати имзошуда аст — ба ҷои он
    санҷиши нав гузаронида мешавад.
    """
    cleaned = _clean_reason(reason, required=True)
    with transaction.atomic():
        locked = lock_and_check(
            Inspection,
            pk=inspection.pk,
            company=inspection.company,
            expected_version=expected_version,
            entity_type=ENTITY_INSPECTION,
        )
        if locked.approved_at is not None:
            raise err.Conflict(
                "Санҷиши тасдиқшуда аз нав кушода намешавад.",
                details={"reason": "approved_immutable", "inspection_id": str(locked.pk)},
            )
        assert_transition(locked.status, InspectionStatus.IN_PROGRESS)
        # Матритса ``scheduled → in_progress``-ро иҷозат медиҳад, вале он роҳи
        # ``start`` аст, на ``reopen``. Бе ин дарвоза ``reopen``-и санҷиши ҳанӯз
        # ОҒОЗНАШУДА онро ба ``in_progress`` мебурд, ки ягон
        # ``InspectionItemResult`` надорад — ва ``submit_results`` баъдӣ ҳатто
        # банди критикии афтодаро ба ҷамъбасти холӣ табдил дода, ба ``passed``
        # мебаровард (дарвозаи ``InspectionCriticalFailure`` тамоман хомӯш).
        if locked.status not in (
            InspectionStatus.PASSED,
            InspectionStatus.FAILED,
            InspectionStatus.CONDITIONAL,
        ):
            raise err.Conflict(
                "Танҳо санҷиши анҷомёфта аз нав кушода мешавад.",
                details={"reason": "not_completed", "status": locked.status},
            )
        previous = locked.status
        locked.status = InspectionStatus.IN_PROGRESS
        locked.completed_at = None
        locked.reopened_count += 1
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "completed_at",
                "reopened_count",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        _record_history(
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            company=locked.company,
            project=locked.project,
            from_status=previous,
            to_status=locked.status,
            actor=actor,
            reason=cleaned,
            metadata={"reopened_count": locked.reopened_count},
        )
        audit.record(
            f"{ENTITY_INSPECTION}.reopened",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            reason=cleaned,
            severity="warning",
            request=request,
        )
    return locked


def cancel_inspection(
    *, inspection: Inspection, actor, reason: str, expected_version: int, request=None
) -> Inspection:
    """Санҷишро бекор мекунад — ҳолати НИҲОӢ, сабаб ҲАТМӢ.

    Бекоркунӣ қарори идоракунист ва бебозгашт аст (``cancelled`` дар матритса
    ҳеҷ баромад надорад) — бинобар ин «чаро» бояд дар таърих бимонад.
    """
    cleaned = _clean_reason(reason, required=True)
    with transaction.atomic():
        locked = lock_and_check(
            Inspection,
            pk=inspection.pk,
            company=inspection.company,
            expected_version=expected_version,
            entity_type=ENTITY_INSPECTION,
        )
        assert_transition(locked.status, InspectionStatus.CANCELLED)
        previous = locked.status
        locked.status = InspectionStatus.CANCELLED
        locked.completed_at = timezone.now()
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=["status", "completed_at", "updated_by", "row_version", "updated_at"]
        )
        _record_history(
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            company=locked.company,
            project=locked.project,
            from_status=previous,
            to_status=locked.status,
            actor=actor,
            reason=cleaned,
        )
        audit.record(
            f"{ENTITY_INSPECTION}.cancelled",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_INSPECTION,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            reason=cleaned,
            severity="warning",
            request=request,
        )
    return locked


# --- далелҳо (файлҳои ПРИВАТ) ------------------------------------------------
def sanitize_filename(filename: str) -> str:
    """Номи файлро безарар мекунад — ҳамон қоидаи ``crm.services_attachments``."""
    name = (filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = _CONTROL_CHARS.sub("", name).strip().lstrip(".")
    if not name:
        raise err.ValidationError("Номи файл нодуруст аст.", details={"field": "filename"})
    if len(name) > MAX_FILENAME_LENGTH:
        stem, dot, ext = name.rpartition(".")
        suffix = f".{ext}" if dot and len(ext) <= 16 else ""
        name = (stem if suffix else name)[: MAX_FILENAME_LENGTH - len(suffix)] + suffix
    return name


def validate_file_meta(
    *, filename: str, content_type: str, size: int, allowed: dict[str, tuple[str, ...]]
) -> tuple[str, str]:
    """Ном, MIME, extension ва андозаро месанҷад (ҷадвали ҚАТЪӢ)."""
    clean_name = sanitize_filename(filename)
    normalized = (content_type or "").split(";")[0].strip().lower()
    if normalized not in allowed:
        raise err.AppError(
            "Навъи файл барои ин ҳуҷҷат иҷозат дода нашудааст.",
            code="file_type_not_allowed",
            http_status=415,
            details={"allowed": sorted(allowed)},
        )
    stem, dot, ext = clean_name.rpartition(".")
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
    try:
        size_value = int(size)
    except (TypeError, ValueError) as exc:
        raise err.ValidationError("Андозаи файл нодуруст аст.", details={"field": "size"}) from exc
    if size_value <= 0:
        raise err.ValidationError("Андозаи файл ҳатмист.", details={"field": "size"})
    if size_value > int(settings.FILE_MAX_UPLOAD_BYTES):
        raise err.AppError(
            "Файл аз ҳад калон аст.",
            code="file_too_large",
            http_status=413,
            details={"max_bytes": int(settings.FILE_MAX_UPLOAD_BYTES)},
        )
    return clean_name, normalized


def request_evidence_upload(
    *,
    inspection: Inspection,
    actor,
    filename: str,
    content_type: str,
    size: int,
    expected_version: int,
    item_key: str = "",
    caption: str = "",
    request=None,
) -> tuple[InspectionEvidence, dict]:
    """Далелро оғоз мекунад: presigned PUT + сатри ``pending``.

    Далел танҳо то анҷоми санҷиш илова мешавад — акси «баъд аз қабул» ҳуҷҷати
    сифатро беэътибор мекард.

    *** ЧАРО ИН ҶО ҲАМ ҚУЛФ ВА ``expected_version`` ҲАСТ ***

    Ҳолати санҷиш дарвозаи ҳамин amal аст. Агар он аз объекти ҚУЛФНАШУДАи дар
    хотира хонда шавад, ``submit-results``/``cancel``-и ҳамзамон метавонад маҳз
    байни санҷиш ва навишт ҷой гирад — ва далел ба санҷиши аллакай НИҲОӢ баста
    мешуд. Ҳамон занҷири ҳатмии модул: қулф → version → қоида → навишт.
    """
    clean_name, normalized = validate_file_meta(
        filename=filename, content_type=content_type, size=size, allowed=EVIDENCE_CONTENT_TYPES
    )
    with transaction.atomic():
        locked = lock_and_check(
            Inspection,
            pk=inspection.pk,
            company=inspection.company,
            expected_version=expected_version,
            entity_type=ENTITY_INSPECTION,
        )
        _assert_mutable(locked)
        if locked.status not in (InspectionStatus.SCHEDULED, InspectionStatus.IN_PROGRESS):
            raise err.Conflict(
                "Далел танҳо ба санҷиши нақшашуда ё ҷорӣ илова мешавад.",
                details={"reason": "inspection_not_active", "status": locked.status},
            )
        item_result = None
        if item_key:
            item_result = InspectionItemResult.objects.filter(
                inspection=locked, item_key=item_key
            ).first()
            if item_result is None:
                raise err.ValidationError(
                    "Банди санҷиш ёфт нашуд — далел ба он баста намешавад.",
                    details={"field": "item_key", "item_key": item_key},
                )
        file_object, presign = file_services.initiate_upload(
            company=locked.company,
            uploaded_by=actor,
            filename=clean_name,
            content_type=normalized,
            size=int(size),
            category="construction/inspection",
            is_private=True,
            request=request,
        )
        evidence = InspectionEvidence.objects.create(
            company=locked.company,
            inspection=locked,
            item_result=item_result,
            file=file_object,
            caption=str(caption or "")[:255],
            created_by=actor,
            updated_by=actor,
        )
        audit.record(
            f"{ENTITY_EVIDENCE}.upload_requested",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_EVIDENCE,
            entity_id=evidence.pk,
            entity_label=clean_name,
            new_values={
                "inspection_id": str(locked.pk),
                "item_key": item_key,
                "content_type": normalized,
                "size": int(size),
            },
            request=request,
        )
    return evidence, presign


def complete_evidence_upload(
    *, evidence: InspectionEvidence, actor, checksum: str = "", expected_version: int, request=None
) -> InspectionEvidence:
    """Боркунии далелро анҷом медиҳад — файл ``ready`` мешавад (idempotent)."""
    cleaned = (checksum or "").strip()
    if cleaned and not _CHECKSUM_RE.match(cleaned):
        raise err.ValidationError(
            "Формати checksum нодуруст аст (hex, 32..128 аломат).",
            details={"field": "checksum"},
        )
    with transaction.atomic():
        locked = lock_and_check(
            InspectionEvidence,
            pk=evidence.pk,
            company=evidence.company,
            expected_version=expected_version,
            entity_type=ENTITY_EVIDENCE,
        )
        file_object = FileObject.objects.select_for_update().filter(pk=locked.file_id).first()
        if file_object is None:
            raise err.NotFound()
        if file_object.status == FileObject.Status.READY:
            return locked  # idempotent — ҳамон қарордоди ``files.complete_upload``
        file_services.complete_upload(file_object, checksum=cleaned, request=request)
        locked.captured_at = timezone.now()
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["captured_at", "updated_by", "row_version", "updated_at"])
        audit.record(
            f"{ENTITY_EVIDENCE}.upload_completed",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_EVIDENCE,
            entity_id=locked.pk,
            entity_label=file_object.original_filename,
            new_values={"file_status": FileObject.Status.READY},
            request=request,
        )
    return locked


def evidence_download_url(*, evidence: InspectionEvidence, actor, request=None) -> tuple[str, int]:
    """URL-и имзошудаи кӯтоҳумр барои далел — ҳар боркашӣ audit мешавад."""
    url = file_services.download_url(evidence.file, actor=actor, request=request)
    audit.record(
        f"{ENTITY_EVIDENCE}.downloaded",
        company=evidence.company,
        actor=actor,
        entity_type=ENTITY_EVIDENCE,
        entity_id=evidence.pk,
        entity_label=evidence.file.original_filename,
        severity="notice",
        metadata={"inspection_id": str(evidence.inspection_id)},
        request=request,
    )
    return url, int(settings.FILE_SIGNED_URL_TTL)


# --- сертификатҳои сифат -----------------------------------------------------
def _duplicate_number(number: str) -> err.Conflict:
    """Хатои ЯГОНАи такрори рақам — ҳам аз санҷиш, ҳам аз ``IntegrityError``.

    Ҳарду роҳ бояд АЙНАН ҳамон бадана диҳанд, вагарна клиент вобаста ба он ки
    рақобат буд ё не, ду ҷавоби гуногун мегирифт.
    """
    return err.Conflict(
        "Сертификат бо ин рақам аллакай сабт шудааст.",
        details={"reason": "duplicate_number", "number": number},
    )


def _is_duplicate_number_error(exc: IntegrityError) -> bool:
    """Оё ``IntegrityError`` маҳз аз ``uq_quality_certificate_number`` аст?

    Матн аз рӯи база фарқ мекунад: PostgreSQL номи constraint-ро медиҳад,
    SQLite танҳо ҷадвал ва сутунро (ниг. ``apps/common/exceptions.py``,
    ``ReservationConflict``). Ҳарду ҳолат «unique» ва «number» доранд, вале
    хатои ``CheckConstraint``-и ҳамин ҷадвал — не.
    """
    text = str(exc).lower()
    return "unique" in text and "number" in text


def create_certificate(
    *, company, actor, project, data: dict, inspection: Inspection | None = None, request=None
) -> QualityCertificate:
    """Сертификатро дар ҳолати ``draft`` сабт мекунад (бе файл ҳанӯз)."""
    project = resolve_project(company=company, project=project)
    if inspection is not None:
        if inspection.company_id != company.id:
            raise err.CrossTenantReference(
                details={"entity": "inspection", "entity_id": str(inspection.pk)}
            )
        if inspection.project_id != project.pk:
            raise err.ValidationError(
                "Санҷиш ба ҳамин лоиҳа тааллуқ надорад.",
                details={"field": "inspection", "project_id": str(project.pk)},
            )
        if inspection.status != InspectionStatus.PASSED:
            # Сертификат натиҷаи қабулро тасдиқ мекунад — санҷиши афтода
            # ҳуҷҷати сифат намедиҳад.
            raise err.ValidationError(
                "Танҳо санҷиши гузашта сертификат мегирад.",
                details={"field": "inspection", "status": inspection.status},
            )
    # Рақам ЯК бор нормализатсия мешавад ва минбаъд ҳамин қимат ҳам санҷида,
    # ҳам навишта мешавад: пештар санҷиш ба матни ПУРРА, вале навишт ба
    # ``number[:128]`` мерафт — рақами дарозтар аз ҳад санҷишро мегузашт ва
    # баъд ба constraint мезад.
    number = str(data["number"]).strip()[:128]
    if not number:
        raise err.ValidationError("Рақами сертификат ҳатмист.", details={"field": "number"})
    issue_date = data["issue_date"]
    expires_at = data.get("expires_at")
    if expires_at is not None and expires_at <= issue_date:
        raise err.ValidationError(
            "Мӯҳлат бояд аз санаи додан дертар бошад.",
            details={"field": "expires_at", "issue_date": str(issue_date)},
        )
    with transaction.atomic():
        # Санҷиши такрор ва навишт дар ЯК transaction: берун аз он ду дархости
        # ҳамзамон ҳарду аз санҷиш мегузаштанд ва дуюмаш ба
        # ``uq_quality_certificate_number`` мезад — яъне 500 ба ҷои 409.
        if QualityCertificate.objects.for_company(company).filter(number=number).exists():
            raise _duplicate_number(number)
        try:
            # Savepoint-и дохилӣ: ``IntegrityError`` transaction-ро вайрон
            # мекунад, бинобар ин бе он ҳатто хатои тозаи домен низ то commit
            # намерасид.
            with transaction.atomic():
                certificate = QualityCertificate.objects.create(
                    company=company,
                    project=project,
                    inspection=inspection,
                    number=number,
                    certificate_type=data.get("certificate_type") or "other",
                    issuer=str(data["issuer"]).strip()[:255],
                    issue_date=issue_date,
                    expires_at=expires_at,
                    notes=str(data.get("notes") or ""),
                    status=CertificateStatus.DRAFT,
                    created_by=actor,
                    updated_by=actor,
                )
        except IntegrityError as exc:
            # Ҳимояи ОХИРИН — ниг. эзоҳи боло. Танҳо constraint-и рақам ба
            # хатои домен табдил меёбад; ҳар чизи дигар бояд боло барояд.
            if not _is_duplicate_number_error(exc):
                raise
            raise _duplicate_number(number) from exc
        _record_history(
            entity_type=ENTITY_CERTIFICATE,
            entity_id=certificate.pk,
            company=company,
            project=project,
            from_status="",
            to_status=CertificateStatus.DRAFT,
            actor=actor,
            metadata={"number": number},
        )
        audit.record(
            f"{ENTITY_CERTIFICATE}.created",
            company=company,
            actor=actor,
            entity_type=ENTITY_CERTIFICATE,
            entity_id=certificate.pk,
            entity_label=str(certificate)[:255],
            new_values={"number": number, "issue_date": str(issue_date)},
            severity="notice",
            request=request,
        )
    return certificate


def request_certificate_upload(
    *,
    certificate: QualityCertificate,
    actor,
    filename: str,
    content_type: str,
    size: int,
    expected_version: int,
    request=None,
) -> tuple[QualityCertificate, dict]:
    """Боркунии скани сертификатро оғоз мекунад (файли ПРИВАТ).

    *** ЧАРО ТАНҲО ``draft`` ***

    ``issue_certificate`` кафолат медиҳад, ки сертификати ``issued`` ҳатман
    файли ``ready`` дорад. Пештар ин ҷо танҳо ``revoked`` баста буд, бинобар ин
    дархости ДУЮМи боркунӣ ба сертификати аллакай ДОДАШУДА иҷозат дошт ва
    ``file`` ба объекти НАВи ``pending`` иваз мешуд: ҳолат ``issued`` мемонд,
    вале ``download-url`` 404 медод — яъне ҳуҷҷати расмии боркашиданашаванда.
    Роҳи ислоҳ ``revoke`` + сабти НАВ аст (ҳамон қоидаи «PATCH вуҷуд надорад»).
    """
    clean_name, normalized = validate_file_meta(
        filename=filename, content_type=content_type, size=size, allowed=CERTIFICATE_CONTENT_TYPES
    )
    with transaction.atomic():
        locked = lock_and_check(
            QualityCertificate,
            pk=certificate.pk,
            company=certificate.company,
            expected_version=expected_version,
            entity_type=ENTITY_CERTIFICATE,
        )
        if locked.status != CertificateStatus.DRAFT:
            raise err.Conflict(
                "Танҳо сертификати draft файл қабул мекунад.",
                details={
                    "reason": "certificate_not_draft",
                    "status": locked.status,
                    "certificate_id": str(locked.pk),
                },
            )
        file_object, presign = file_services.initiate_upload(
            company=locked.company,
            uploaded_by=actor,
            filename=clean_name,
            content_type=normalized,
            size=int(size),
            category="construction/certificate",
            is_private=True,
            request=request,
        )
        locked.file = file_object
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["file", "updated_by", "row_version", "updated_at"])
        audit.record(
            f"{ENTITY_CERTIFICATE}.upload_requested",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_CERTIFICATE,
            entity_id=locked.pk,
            entity_label=clean_name,
            new_values={"file_id": str(file_object.pk), "content_type": normalized},
            request=request,
        )
    return locked, presign


def complete_certificate_upload(
    *,
    certificate: QualityCertificate,
    actor,
    checksum: str = "",
    expected_version: int,
    request=None,
) -> QualityCertificate:
    """Боркунии скани сертификатро анҷом медиҳад (idempotent)."""
    cleaned = (checksum or "").strip()
    if cleaned and not _CHECKSUM_RE.match(cleaned):
        raise err.ValidationError(
            "Формати checksum нодуруст аст (hex, 32..128 аломат).",
            details={"field": "checksum"},
        )
    with transaction.atomic():
        locked = lock_and_check(
            QualityCertificate,
            pk=certificate.pk,
            company=certificate.company,
            expected_version=expected_version,
            entity_type=ENTITY_CERTIFICATE,
        )
        if locked.file_id is None:
            raise err.Conflict(
                "Барои ин сертификат боркунӣ оғоз нашудааст.",
                details={"reason": "upload_not_requested", "certificate_id": str(locked.pk)},
            )
        file_object = FileObject.objects.select_for_update().filter(pk=locked.file_id).first()
        if file_object is None:
            raise err.NotFound()
        if file_object.status != FileObject.Status.READY:
            file_services.complete_upload(file_object, checksum=cleaned, request=request)
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["updated_by", "row_version", "updated_at"])
        audit.record(
            f"{ENTITY_CERTIFICATE}.upload_completed",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_CERTIFICATE,
            entity_id=locked.pk,
            entity_label=file_object.original_filename,
            new_values={"file_status": FileObject.Status.READY},
            request=request,
        )
    return locked


def issue_certificate(
    *, certificate: QualityCertificate, actor, expected_version: int, request=None
) -> QualityCertificate:
    """Сертификатро ба ``issued`` мебарад — ТАНҲО бо файли воқеии ``ready``.

    Маҳз ин ҷо қоидаи «сертификати ҷаълӣ насоз» иҷро мешавад: рақам ва сана бе
    ҳуҷҷати воқеӣ сабти беасос буд.
    """
    with transaction.atomic():
        locked = lock_and_check(
            QualityCertificate,
            pk=certificate.pk,
            company=certificate.company,
            expected_version=expected_version,
            entity_type=ENTITY_CERTIFICATE,
        )
        if locked.status != CertificateStatus.DRAFT:
            raise err.InvalidStatusTransition(
                details={
                    "from": locked.status,
                    "to": CertificateStatus.ISSUED,
                    "allowed": [CertificateStatus.DRAFT],
                }
            )
        file_object = (
            FileObject.objects.filter(pk=locked.file_id).first() if locked.file_id else None
        )
        if file_object is None or file_object.status != FileObject.Status.READY:
            raise err.ValidationError(
                "Сертификат бе файли боркардашуда додашуда ҳисоб намешавад.",
                details={
                    "field": "file",
                    "reason": "file_not_ready",
                    "file_status": file_object.status if file_object else "",
                },
            )
        previous = locked.status
        locked.status = CertificateStatus.ISSUED
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=["status", "updated_by", "row_version", "updated_at"])
        _record_history(
            entity_type=ENTITY_CERTIFICATE,
            entity_id=locked.pk,
            company=locked.company,
            project=locked.project,
            from_status=previous,
            to_status=locked.status,
            actor=actor,
            metadata={"file_id": str(locked.file_id)},
        )
        audit.record(
            f"{ENTITY_CERTIFICATE}.issued",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_CERTIFICATE,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            new_values={"status": locked.status},
            severity="notice",
            request=request,
        )
    return locked


def revoke_certificate(
    *, certificate: QualityCertificate, actor, reason: str, expected_version: int, request=None
) -> QualityCertificate:
    """Сертификатро бо САБАБ бекор мекунад — ҳолати ниҳоӣ."""
    cleaned = _clean_reason(reason, required=True)
    with transaction.atomic():
        locked = lock_and_check(
            QualityCertificate,
            pk=certificate.pk,
            company=certificate.company,
            expected_version=expected_version,
            entity_type=ENTITY_CERTIFICATE,
        )
        if locked.status == CertificateStatus.REVOKED:
            raise err.Conflict(
                "Сертификат аллакай бекор шудааст.",
                details={"reason": "already_revoked", "certificate_id": str(locked.pk)},
            )
        previous = locked.status
        locked.status = CertificateStatus.REVOKED
        locked.revoked_at = timezone.now()
        locked.revoked_reason = cleaned
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "revoked_at",
                "revoked_reason",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        _record_history(
            entity_type=ENTITY_CERTIFICATE,
            entity_id=locked.pk,
            company=locked.company,
            project=locked.project,
            from_status=previous,
            to_status=locked.status,
            actor=actor,
            reason=cleaned,
        )
        audit.record(
            f"{ENTITY_CERTIFICATE}.revoked",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY_CERTIFICATE,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            reason=cleaned,
            severity="warning",
            request=request,
        )
    return locked


def certificate_download_url(
    *, certificate: QualityCertificate, actor, request=None
) -> tuple[str, int]:
    """URL-и имзошудаи кӯтоҳумр барои скани сертификат.

    Сертификати бе файл 404 медиҳад, на 200 бо URL-и холӣ: клиент бояд фарқи
    «ҳуҷҷат нест» ва «ҳуҷҷат ҳаст, вале боркашӣ нашуд»-ро бидонад.
    """
    file_object = certificate.file
    if file_object is None:
        raise err.NotFound()
    audit.record(
        f"{ENTITY_CERTIFICATE}.downloaded",
        company=certificate.company,
        actor=actor,
        entity_type=ENTITY_CERTIFICATE,
        entity_id=certificate.pk,
        entity_label=str(certificate)[:255],
        severity="notice",
        request=request,
    )
    url = file_services.download_url(file_object, actor=actor, request=request)
    return url, int(settings.FILE_SIGNED_URL_TTL)
