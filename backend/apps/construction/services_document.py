"""Қабати хидматии ҳуҷҷатҳои сохтмон (Phase 5.8).

Ин модул ЯГОНА манбаи ҳақиқат барои домени ҳуҷҷат аст: view танҳо payload
месанҷад ва ба ин ҷо медиҳад. Ҳар қоида маҳз як ҷо зиндагӣ мекунад —
матритсаи гузариш, ягонагии ревизия, тағйирнопазирии ревизияи бароваршуда,
сатҳи махфият ва тақсимот.

**Ҷараёни ревизия.** Боркунӣ пурра аз `apps.files.services` мегузарад
(системаи дуюми upload вуҷуд надорад):

1. `add_revision` — санҷиши ҳолати ҳуҷҷат, ягонагии `revision_code`, ном/MIME/
   андоза/checksum → `files.initiate_upload` (presigned PUT) → сатри ревизия бо
   файли `pending`;
2. клиент файлро мустақиман ба storage мебардорад;
3. `complete_revision` — файл `ready` мешавад ва ҳамин ревизия `current` мешавад;
4. `issue_revision_download_url` — URL-и имзошудаи КӮТОҲУМР + audit-и боркашӣ.

**Дар бораи `expected_version`.** ҲАМАИ амалҳои ҳуҷҷат version-и ҲУҶҶАТ-ро
талаб мекунанд, ҳатто вақте сатри ревизия навишта мешавад. Сабаб: ҳуҷҷат
воҳиди мувофиқати домен аст (ҳолат + ревизияи ҷорӣ) ва ду клиенти
ҳамзамон, ки ду ревизия меафзоянд, бояд бархӯрдро БИНАНД, на ҳарду муваффақ
шаванд. Тартиби қулф ҳамеша «аввал ҳуҷҷат, баъд ревизия» аст — тартиби
устувор deadlock-и байниҳамдигариро аз байн мебарад.

**Дар бораи magic bytes.** Абстраксияи storage (`apps.files.storage.FileStorage`)
танҳо presign/delete медиҳад — хондани сарлавҳаи объект вуҷуд надорад, бинобар
ин имзои аввали файлро дар сервер санҷидан имконнопазир аст. Ба ивази он
ҷадвали MIME↔extension ҚАТЪӢ (аз рӯи навъи ҳуҷҷат), checksum-и ҲАТМӢ ва
audit-и ҳар боркашӣ кор мекунанд. Ҳамон қарори бошууронаи Phase 3E1.

**Дар бораи `object_key`.** Роҳи хоми объект дар ҳеҷ serializer, ҳеҷ audit ва
ҳеҷ огоҳинома нест. Ягона роҳи расидан ба файл — URL-и имзошудаи кӯтоҳумр, ки
ПАС аз санҷиши tenant + иҷозат + сатҳи махфият дода мешавад.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from datetime import date
from typing import Any

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Exists, OuterRef
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.api.errors import ErrorCode
from apps.common.approvals import ensure_decision_guards
from apps.common.versioning import lock_and_check
from apps.files import services as file_services
from apps.files.models import FileObject
from apps.notifications import services as notifications

from . import events
from .models_document import (
    ConstructionDocument,
    ConstructionDocumentApproval,
    ConstructionDocumentDistribution,
    ConstructionDocumentRevision,
    DocumentApprovalDecision,
    DocumentConfidentiality,
    DocumentStatus,
    DocumentTransmittal,
    DocumentType,
    TransmittalStatus,
)
from .notifications import emit_document

#: Slug-и entity барои audit, `lock_and_check` ва `ConstructionStatusHistory`.
ENTITY = "construction_document"
REVISION_ENTITY = "construction_document_revision"
TRANSMITTAL_ENTITY = "construction_transmittal"

#: Кодҳои иҷозат — манбаъ: `apps/permissions/constants.py` (кодҳои НАВ сохта
#: намешаванд, қарордоди Phase 5).
VIEW_PERMISSION = "construction.view"
MANAGE_PERMISSION = "construction.manage"
APPROVE_PERMISSION = "construction.approve"
ARCHIVE_PERMISSION = "construction.archive"

#: Сатҳи махфият → иҷозати ЗАРУРӢ.
#:
#: Чаро маҳз ин се код. Рӯйхати иҷозатҳои Phase 5 пӯшида аст ва коди нав сохта
#: намешавад. Тақсимоти табиӣ аз рӯи хатар: `internal` — ҳар кас, ки нақшаро
#: мебинад; `restricted` — маҳз онҳое, ки бо ҳуҷҷат КОР мекунанд; `confidential`
#: — ҳамон доираи танг, ки ҳуқуқи тасдиқ дорад (тавсифи `construction.approve`
#: ошкоро «ҳуҷҷат»-ро дар бар мегирад).
CONFIDENTIALITY_PERMISSION: dict[str, str] = {
    DocumentConfidentiality.INTERNAL: VIEW_PERMISSION,
    DocumentConfidentiality.RESTRICTED: MANAGE_PERMISSION,
    DocumentConfidentiality.CONFIDENTIAL: APPROVE_PERMISSION,
}

# --- Ҷадвали иҷозатдодашудаи MIME↔extension ----------------------------------
#: Расмҳо — сканҳо ва акси майдон.
IMAGE_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "image/jpeg": (".jpg", ".jpeg"),
    "image/png": (".png",),
    "image/webp": (".webp",),
}
#: Худи ҳуҷҷат — PDF ва office.
OFFICE_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "application/pdf": (".pdf",),
    "application/msword": (".doc",),
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": (".docx",),
    "application/vnd.ms-excel": (".xls",),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": (".xlsx",),
}
#: Маҷмӯи пешфарз барои ҳар навъи ҳуҷҷат.
DEFAULT_ALLOWED_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    **OFFICE_CONTENT_TYPES,
    **IMAGE_CONTENT_TYPES,
}
#: Нақша ва акс формати office қабул НАМЕКУНАНД: нақшаи `.docx` маънои онро
#: дорад, ки дар майдон ҳар кас онро дигар хел мебинад — маҳз ҳамин сабаби
#: маъмултарини кор аз рӯи нусхаи нодуруст аст.
DRAWING_CONTENT_TYPES: dict[str, tuple[str, ...]] = {
    "application/pdf": (".pdf",),
    **IMAGE_CONTENT_TYPES,
}
ALLOWED_BY_DOC_TYPE: dict[str, dict[str, tuple[str, ...]]] = {
    DocumentType.DRAWING: DRAWING_CONTENT_TYPES,
    DocumentType.PHOTO_LOG: DRAWING_CONTENT_TYPES,
}

#: Дарозии ниҳоии номи файл баъди sanitize (extension нигоҳ дошта мешавад).
MAX_FILENAME_LENGTH = 128

_CONTROL_CHARS = re.compile(r"[\x00-\x1f\x7f]")
#: Checksum ҳамчун hex (MD5..SHA-512); формати дигар рад мешавад.
_CHECKSUM_RE = re.compile(r"^[0-9a-fA-F]{32,128}$")
#: `revision_code` — танҳо ҳарф/рақам/нуқта/тире (масалан `A`, `R02`, `C-03.1`).
_REVISION_CODE_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$")

# --- Матритсаи гузариши ҳолат ------------------------------------------------
#: Аз кадом ҳолат ба кадом ҳолат гузаштан мумкин аст.
#:
#: `under_review → draft` ва `approved → draft` танҳо тавассути `add_revision`
#: ба даст меоянд: ревизияи НАВ тасдиқи ревизияи КӮҲНА-ро бекор мекунад.
#: Ҳуҷҷати `issued` ревизияи нав қабул намекунад — роҳи дуруст `supersede` аст
#: (ҳамон сабаб: нусхае, ки дар майдон аст, набояд «ноаён» иваз шавад).
ALLOWED_TRANSITIONS: dict[str, frozenset[str]] = {
    DocumentStatus.DRAFT: frozenset({DocumentStatus.UNDER_REVIEW, DocumentStatus.ARCHIVED}),
    DocumentStatus.UNDER_REVIEW: frozenset(
        {
            DocumentStatus.APPROVED,
            DocumentStatus.REJECTED,
            DocumentStatus.DRAFT,
            DocumentStatus.ARCHIVED,
        }
    ),
    DocumentStatus.APPROVED: frozenset(
        {DocumentStatus.ISSUED, DocumentStatus.DRAFT, DocumentStatus.ARCHIVED}
    ),
    DocumentStatus.REJECTED: frozenset({DocumentStatus.DRAFT, DocumentStatus.ARCHIVED}),
    DocumentStatus.ISSUED: frozenset({DocumentStatus.SUPERSEDED, DocumentStatus.ARCHIVED}),
    DocumentStatus.SUPERSEDED: frozenset({DocumentStatus.ARCHIVED}),
    DocumentStatus.ARCHIVED: frozenset(),
}

#: Ҳолатҳое, ки ревизияи нав қабул мекунанд.
REVISABLE_STATUSES: frozenset[str] = frozenset(
    {
        DocumentStatus.DRAFT,
        DocumentStatus.UNDER_REVIEW,
        DocumentStatus.APPROVED,
        DocumentStatus.REJECTED,
    }
)

#: Ҳолатҳои ХОТИМАЁФТА — сабти таърихӣ пас аз хотима на таҳрир мешавад ва на
#: расман фиристода мешавад. Ҳамон маҷмӯа дар `update_document` ва
#: `create_transmittal` кор мекунад, то ду ҷо аз ҳам дур наравад.
FINALIZED_STATUSES: frozenset[str] = frozenset({DocumentStatus.SUPERSEDED, DocumentStatus.ARCHIVED})

#: Навъҳои огоҳиномаи дохилӣ (provider-и берунӣ сохта НАМЕШАВАД —
#: `apps.notifications.services.notify` аллакай қубури ягонаи мавҷуда аст).
NOTIFY_TRANSMITTAL_ISSUED = "construction.transmittal_issued"


def allowed_transitions(current: str) -> list[str]:
    """Ҳолатҳои имконпазир аз ҳолати ҷорӣ (барои `details`-и хато ва API)."""
    return sorted(ALLOWED_TRANSITIONS.get(current, frozenset()))


# --- Ёридиҳандаҳои санҷиш ----------------------------------------------------
def sanitize_filename(filename: str) -> str:
    """Номи файлро безарар мекунад: бе роҳ, бе аломатҳои идоракунӣ, кӯтоҳ.

    Ҷузъҳои роҳ (`../`, `..\\`) ҷудо мешаванд, аломатҳои идоракунӣ нест
    мешаванд ва дарозӣ бо нигоҳ доштани extension бурида мешавад.
    """
    name = (filename or "").replace("\\", "/").rsplit("/", 1)[-1]
    name = _CONTROL_CHARS.sub("", name).strip()
    # «..» дар аввал ном нест — танҳо боқимондаи роҳи нопурра аст.
    name = name.lstrip(".")
    if not name:
        raise err.ValidationError("Номи файл нодуруст аст.", details={"field": "filename"})
    if len(name) > MAX_FILENAME_LENGTH:
        stem, dot, ext = name.rpartition(".")
        suffix = f".{ext}" if dot and len(ext) <= 16 else ""
        keep = MAX_FILENAME_LENGTH - len(suffix)
        name = (stem if suffix else name)[:keep] + suffix
    return name


def _extension(filename: str) -> str:
    """Extension-и хурдкардашуда бо нуқта (`".pdf"`) ё сатри холӣ."""
    stem, dot, ext = filename.rpartition(".")
    if not dot or not stem:
        return ""
    return f".{ext.lower()}"


def allowed_content_types(doc_type: str) -> dict[str, tuple[str, ...]]:
    """Ҷадвали MIME↔extension барои навъи додашудаи ҳуҷҷат."""
    return ALLOWED_BY_DOC_TYPE.get(doc_type, DEFAULT_ALLOWED_CONTENT_TYPES)


def validate_checksum(checksum: str) -> str:
    """Checksum ҲАТМӢ ва ҳамчун hex-и 32..128 аломат."""
    cleaned = (checksum or "").strip()
    if not cleaned:
        raise err.ValidationError("Checksum ҳатмист.", details={"field": "checksum"})
    if not _CHECKSUM_RE.match(cleaned):
        raise err.ValidationError(
            "Формати checksum нодуруст аст (hex, 32..128 аломат).",
            details={"field": "checksum"},
        )
    return cleaned.lower()


def validate_revision_code(code: str) -> str:
    """`revision_code` бояд кӯтоҳ ва бе аломати хатарнок бошад."""
    cleaned = (code or "").strip()
    if not _REVISION_CODE_RE.match(cleaned):
        raise err.ValidationError(
            "Коди ревизия нодуруст аст (ҳарф/рақам/нуқта/тире, то 32 аломат).",
            details={"field": "revision_code"},
        )
    return cleaned.upper()


def validate_file_meta(
    *, doc_type: str, filename: str, content_type: str, size: int
) -> tuple[str, str]:
    """Ном, MIME, extension ва андозаро месанҷад.

    Бармегардонад `(номи безараршуда, MIME-и нормализатсияшуда)`. Ҳар
    номувофиқат рад бо коди устувор (415/413) мешавад, на қабули хомӯшона.
    """
    clean_name = sanitize_filename(filename)
    normalized_ct = (content_type or "").split(";")[0].strip().lower()
    allowed = allowed_content_types(doc_type)
    if normalized_ct not in allowed:
        raise err.AppError(
            "Навъи файл барои ин навъи ҳуҷҷат иҷозат дода нашудааст.",
            code=ErrorCode.FILE_TYPE_NOT_ALLOWED,
            http_status=415,
            details={"doc_type": doc_type, "allowed": sorted(allowed)},
        )
    ext = _extension(clean_name)
    if ext not in allowed[normalized_ct]:
        # Extension spoofing: MIME рост, extension дурӯғ (ё баръакс) → рад.
        raise err.AppError(
            "Extension-и файл ба MIME-и эълоншуда мувофиқ нест.",
            code=ErrorCode.FILE_TYPE_NOT_ALLOWED,
            http_status=415,
            details={
                "content_type": normalized_ct,
                "extension": ext,
                "allowed_extensions": list(allowed[normalized_ct]),
            },
        )
    try:
        size_value = int(size)
    except (TypeError, ValueError) as exc:
        raise err.ValidationError("Андозаи файл нодуруст аст.", details={"field": "size"}) from exc
    if size_value <= 0:
        raise err.ValidationError("Андозаи файл ҳатмист.", details={"field": "size"})
    max_bytes = int(settings.FILE_MAX_UPLOAD_BYTES)
    if size_value > max_bytes:
        raise err.AppError(
            "Файл аз ҳад калон аст.",
            code=ErrorCode.FILE_TOO_LARGE,
            http_status=413,
            details={"max_bytes": max_bytes},
        )
    return clean_name, normalized_ct


def validate_document_links(*, company, project, location=None) -> None:
    """Лоиҳа ва ҷойгиршавӣ ҳатман аз ҲАМИН ширкат ва як лоиҳа бошанд.

    Истиноди tenant-и дигар ҳамчун 404 (`construction_wrong_tenant`) бармегардад
    — мавҷудияти сатри ширкати бегона ошкор намешавад.
    """
    if project is None or getattr(project, "company_id", None) != company.id:
        raise err.ConstructionWrongTenant(details={"entity": "project"})
    if location is None:
        return
    if getattr(location, "company_id", None) != company.id:
        raise err.ConstructionWrongTenant(details={"entity": "construction_location"})
    if location.project_id != project.pk:
        raise err.ConstructionLocationInvalid(
            details={"location_id": str(location.pk), "project_id": str(project.pk)}
        )


def _resolve_recipients(*, company, user_ids: list[Any]):
    """Корбарони гиранда — ҳатман узви ФАЪОЛи ҲАМИН ширкат.

    Бе ин санҷиш transmittal метавонист ба корбари ширкати дигар огоҳинома
    фиристад — ва худи номи ҳуҷҷат аллакай маълумоти тиҷоратист.
    """
    from apps.memberships.models import Membership

    unique_ids = list(dict.fromkeys(user_ids))
    if not unique_ids:
        raise err.ValidationError(
            "Ақаллан як гиранда лозим аст.", details={"field": "recipient_ids"}
        )
    memberships = Membership.objects.filter(
        company=company, user_id__in=unique_ids, status=Membership.Status.ACTIVE
    ).select_related("user")
    found = {str(row.user_id): row.user for row in memberships}
    missing = [str(uid) for uid in unique_ids if str(uid) not in found]
    if missing:
        raise err.ConstructionWrongTenant(details={"entity": "recipient", "missing": missing})
    return [found[str(uid)] for uid in unique_ids]


def _resolve_approvers(*, company, user_ids: list[Any]):
    """Тасдиқкунандагон — узви ФАЪОЛ ВА дорои иҷозати `construction.approve`.

    Санҷиши узвият танҳо кофӣ НЕСТ. Endpoint-и `approve`/`reject` дар
    `views_document.required_permissions` ба `construction.approve` баста аст,
    бинобар ин корбари бе ин иҷозат ҳатто ҳамчун тасдиқкунандаи НОМБАРШУДА
    қарор гузошта наметавонад — ӯ 403 мегирад. Каси дигар низ наметавонад:
    `_decide` сатри `ConstructionDocumentApproval`-и худи даъватгарро талаб
    мекунад. Дар натиҷа ҳуҷҷат дар `under_review` банд мемонд ва ягона роҳи
    баромадан боркунии ревизияи нав ё бойгонӣ буд. Бинобар ин номувофиқатӣ маҳз
    дар ЛАҲЗАИ ТАЪИНОТ рад мешавад, на пас аз он ки ҳолат аллакай иваз шуд.
    """
    from apps.memberships.models import Membership
    from apps.permissions.services import authz

    unique_ids = list(dict.fromkeys(user_ids))
    if not unique_ids:
        raise err.ValidationError(
            "Ақаллан як тасдиқкунанда лозим аст.", details={"field": "approver_ids"}
        )
    memberships = {
        str(row.user_id): row
        for row in Membership.objects.filter(
            company=company, user_id__in=unique_ids, status=Membership.Status.ACTIVE
        ).select_related("user")
    }
    # Тартиб муҳим аст: «нест дар ин ширкат» ПЕШ аз «иҷозат надорад», вагарна
    # ҷавоб мегуфт, ки корбари ширкати бегона умуман вуҷуд дорад.
    missing = [str(uid) for uid in unique_ids if str(uid) not in memberships]
    if missing:
        raise err.ConstructionWrongTenant(details={"entity": "recipient", "missing": missing})
    weak = [
        str(uid)
        for uid in unique_ids
        if not authz.has_permission(memberships[str(uid)], APPROVE_PERMISSION)
    ]
    if weak:
        raise err.ValidationError(
            "Тасдиқкунандаи интихобшуда иҷозати тасдиқи ҳуҷҷат надорад.",
            details={
                "field": "approver_ids",
                "reason": "approver_cannot_approve",
                "required_permission": APPROVE_PERMISSION,
                "users": weak,
            },
        )
    return [memberships[str(uid)].user for uid in unique_ids]


# --- Намоён будани сатрҳо ----------------------------------------------------
def restrict_visible(queryset, *, has_permission: Callable[[str], bool], include_archived=False):
    """Сатрҳои болои сатҳи иҷозати корбарро аз queryset ХОРИҶ мекунад.

    На ниқоб — сатр умуман набуда мешавад, бинобар ин detail 404 медиҳад, на
    403: мавҷудияти ҳуҷҷати махфӣ худаш маълумот аст. Ҳамон қарори замимаҳои
    махфии Phase 3E1.

    Функсия queryset-и ТАЙЁРи tenant-scoped мегирад, то viewset ва тестҳо як
    мантиқи намоёниро тақсим кунанд ва он ду ҷо аз ҳам дур наравад.
    """
    denied = [
        level for level, code in CONFIDENTIALITY_PERMISSION.items() if not has_permission(code)
    ]
    if denied:
        queryset = queryset.exclude(confidentiality__in=denied)
    if not include_archived:
        queryset = queryset.filter(archived_at__isnull=True)
    return queryset


def visible_documents(*, company, has_permission: Callable[[str], bool], include_archived=False):
    """Queryset-и ҳуҷҷатҳое, ки корбари ҷорӣ дида метавонад."""
    queryset = ConstructionDocument.objects.for_company(company).select_related(
        "project", "location", "current_revision", "current_revision__file"
    )
    return restrict_visible(
        queryset, has_permission=has_permission, include_archived=include_archived
    )


def restrict_visible_transmittals(queryset, *, has_permission: Callable[[str], bool]):
    """Transmittal-ро аз queryset ХОРИҶ мекунад, агар ЯГОН ҳуҷҷати он болотар бошад.

    Мактуби ҳамроҳӣ мазмуни ҳуҷҷатро не, вале рӯйхати онро ошкоро нишон медиҳад:
    `DocumentTransmittalSerializer.distributions` UUID-и ҳуҷҷат ва ревизияро
    медиҳад, ва мавзӯи худи мактуб низ дар доираи ҳамон ҳуҷҷатҳо навишта
    мешавад. Бе ин филтр кафолати домен — «ҳуҷҷати confidential барои корбари
    беиҷозат УМУМАН вуҷуд надорад» — дурӯғ мебуд: ҳуҷҷат аз `documents/` пинҳон,
    вале ҳамон UUID аз `transmittals/` дастрас мешуд.

    Қоида ҚАТЪӢ аст: як ҳуҷҷати нонамоён тамоми мактубро мебандад. Мактуб як
    ҳуҷҷати расмии ЯКПОРЧА аст — «ҳамин мактуб ҳаст, вале як сатри он барои шумо
    нест» худаш эълони мавҷудияти он сатр мебуд.
    """
    denied = [
        level for level, code in CONFIDENTIALITY_PERMISSION.items() if not has_permission(code)
    ]
    if not denied:
        return queryset
    hidden = ConstructionDocumentDistribution.objects.filter(
        transmittal=OuterRef("pk"), document__confidentiality__in=denied
    )
    return queryset.filter(~Exists(hidden))


def visible_transmittals(*, company, has_permission: Callable[[str], bool]):
    """Queryset-и transmittal-ҳое, ки корбари ҷорӣ дида метавонад."""
    queryset = DocumentTransmittal.objects.for_company(company).select_related("project")
    return restrict_visible_transmittals(queryset, has_permission=has_permission)


def assert_can_read(
    *, document: ConstructionDocument, has_permission: Callable[[str], bool]
) -> None:
    """Сатҳи махфиятро месанҷад; норасоии иҷозат → 404, на 403."""
    required = CONFIDENTIALITY_PERMISSION[document.confidentiality]
    if not has_permission(required):
        raise err.NotFound()


# --- Таърихи ҳолат -----------------------------------------------------------
def _record_history(
    *, entity_type: str, instance, from_status: str, to_status: str, actor, reason="", metadata=None
):
    """Сатри `ConstructionStatusHistory` — ЯГОНА таърихи домени сохтмон."""
    from .models import ConstructionStatusHistory

    return ConstructionStatusHistory.objects.create(
        company=instance.company,
        entity_type=entity_type,
        entity_id=instance.pk,
        project_id=instance.project_id,
        from_status=from_status,
        to_status=to_status,
        reason=(reason or "")[:2000],
        changed_by=actor,
        metadata=metadata or {},
    )


def document_history(document: ConstructionDocument):
    """Таърихи гузаришҳои ҳамин ҳуҷҷат (навтарин аввал)."""
    from .models import ConstructionStatusHistory

    return ConstructionStatusHistory.objects.for_company(document.company).filter(
        entity_type=ENTITY, entity_id=document.pk
    )


def _assert_transition(current: str, target: str) -> None:
    """Матритсаи гузариш — ЯГОНА ҷои қарор дар бораи «мумкин ё не»."""
    if target not in ALLOWED_TRANSITIONS.get(current, frozenset()):
        raise err.AppError(
            "Гузариши ҳолати ҳуҷҷат иҷозат дода намешавад.",
            code=ErrorCode.INVALID_STATE_TRANSITION,
            details={"from": current, "to": target, "allowed": allowed_transitions(current)},
        )


def _apply_transition(
    locked: ConstructionDocument,
    target: str,
    *,
    actor,
    reason: str = "",
    extra_fields: dict[str, Any] | None = None,
    metadata: dict[str, Any] | None = None,
):
    """Гузаришро месанҷад, менависад ва таърих мегузорад — дар як ҷо.

    Даъватгар ҳатман аллакай `lock_and_check`-ро иҷро карда бошад: ин функсия
    худаш қулф намекунад ва берун аз transaction маъно надорад.
    """
    current = locked.status
    _assert_transition(current, target)
    fields = ["status", "updated_by", "row_version", "updated_at"]
    for name, value in (extra_fields or {}).items():
        setattr(locked, name, value)
        fields.append(name)
    locked.status = target
    locked.updated_by = actor
    locked.row_version += 1
    locked.save(update_fields=sorted(set(fields)))
    _record_history(
        entity_type=ENTITY,
        instance=locked,
        from_status=current,
        to_status=target,
        actor=actor,
        reason=reason,
        metadata=metadata,
    )
    return locked


def _audit(action: str, document: ConstructionDocument, *, actor, request, **kwargs):
    return audit.record(
        f"{ENTITY}.{action}",
        company=document.company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=document.pk,
        entity_label=str(document)[:255],
        request=request,
        **kwargs,
    )


# --- Ягонагии рақам ----------------------------------------------------------
def _lock_project_numbering(project) -> None:
    """Сатри лоиҳаро қулф мекунад — рақам маҳз дар доираи ЛОИҲА ягона аст.

    Чаро на танҳо `IntegrityError`. Санҷиши такрор `iexact` аст (`DR-1` ва
    `dr-1` як рақаманд), вале `UniqueConstraint`-и база ҳарфи калон/хурдро ФАРҚ
    мекунад. Бинобар ин ду дархости ҲАМЗАМОН бо `dr-1` ва `DR-1` ҳарду аз
    санҷиш мегузаштанд ва база низ онҳоро намегирифт — ду ҳуҷҷат бо ЯК рақами
    мантиқӣ. Қулфи сатри лоиҳа ин дархостҳоро пай дар пай мекунад, бинобар ин
    дуюмаш сатри аввалро МЕБИНАД ва 409 мегирад.

    Дар SQLite `select_for_update` no-op аст (ҳамон қарордоди
    `apps/common/versioning.py`), дар PostgreSQL қулфи воқеии сатр.
    """
    from apps.projects.models import Project

    Project.objects.select_for_update().filter(pk=project.pk).first()


def _duplicate_document_number(number: str) -> err.Conflict:
    """Хатои ЯГОНАи такрори рақам — ҳам аз санҷиш, ҳам аз `IntegrityError`.

    Ҳарду роҳ бояд АЙНАН ҳамон бадана диҳанд, вагарна клиент вобаста ба он ки
    рақобат буд ё не, ду ҷавоби гуногун мегирифт.
    """
    return err.Conflict(
        "Дар ин лоиҳа ҳуҷҷат бо ҳамин рақам аллакай ҳаст.",
        details={
            "field": "document_number",
            "reason": "duplicate_document_number",
            "number": number,
        },
    )


def _duplicate_transmittal_number(number: str) -> err.Conflict:
    """Ҳамон қоида барои рақами transmittal."""
    return err.Conflict(
        "Дар ин лоиҳа transmittal бо ҳамин рақам аллакай ҳаст.",
        details={
            "field": "transmittal_number",
            "reason": "duplicate_transmittal_number",
            "number": number,
        },
    )


def _assert_document_number_free(*, company, project, number: str) -> None:
    """Қабати ЯКУМ: санҷиши барномавии такрор (`iexact`, бо қулфи лоиҳа)."""
    if (
        ConstructionDocument.objects.for_company(company)
        .filter(project=project, document_number__iexact=number)
        .exists()
    ):
        raise _duplicate_document_number(number)


def _assert_transmittal_number_free(*, company, project, number: str) -> None:
    """Ҳамон қабати якум барои рақами transmittal."""
    if (
        DocumentTransmittal.objects.for_company(company)
        .filter(project=project, transmittal_number__iexact=number)
        .exists()
    ):
        raise _duplicate_transmittal_number(number)


def _is_duplicate_number_error(exc: IntegrityError) -> bool:
    """Оё `IntegrityError` маҳз аз constraint-и рақам аст?

    Матн аз рӯи база фарқ мекунад: PostgreSQL номи constraint-ро медиҳад
    (`uq_condoc_project_number`), SQLite танҳо ҷадвал ва сутунро. Ҳарду ҳолат
    «unique» ва «number» доранд, вале хатои `CheckConstraint`-и ҳамин ҷадвал —
    не. Ҳамон намунаи `services_inspection._is_duplicate_number_error`.
    """
    text = str(exc).lower()
    return "unique" in text and "number" in text


# --- Сохтан ва навсозии ҳуҷҷат -----------------------------------------------
def create_document(*, company, actor, data: dict[str, Any], request=None) -> ConstructionDocument:
    """Ҳуҷҷати нав ҳамеша дар ҳолати `draft` бе ревизия таваллуд мешавад.

    `status`-и payload қасдан хонда НАМЕШАВАД: ҳолат танҳо тавассути амалҳои
    номбаршуда (`submit-review`, `approve`, `issue`, ...) иваз мешавад, вагарна
    матритсаи гузариш маънои худро гум мекард.
    """
    project = data["project"]
    location = data.get("location")
    validate_document_links(company=company, project=project, location=location)
    number = (data.get("document_number") or "").strip()
    if not number:
        raise err.ValidationError("Рақами ҳуҷҷат ҳатмист.", details={"field": "document_number"})
    # Қулф, санҷиш ва навишт дар ЯК transaction: берун аз он ду дархости
    # ҳамзамон ҳарду аз санҷиш мегузаштанд ва дуюмаш ба
    # `uq_condoc_project_number` мезад — яъне 500 ба ҷои 409.
    with transaction.atomic():
        _lock_project_numbering(project)
        _assert_document_number_free(company=company, project=project, number=number)
        try:
            # Savepoint-и дохилӣ: `IntegrityError` transaction-ро вайрон мекунад,
            # бинобар ин бе он ҳатто хатои тозаи домен низ то commit намерасид.
            with transaction.atomic():
                document = ConstructionDocument.objects.create(
                    company=company,
                    project=project,
                    location=location,
                    document_number=number,
                    title=(data.get("title") or "").strip(),
                    description=data.get("description") or "",
                    doc_type=data.get("doc_type") or DocumentType.DRAWING,
                    discipline=data.get("discipline") or ConstructionDocument.Discipline.GENERAL,
                    confidentiality=data.get("confidentiality") or DocumentConfidentiality.INTERNAL,
                    # Муаллиф ҳамеша даъватгар аст: «касе дигар онро сохт» дар
                    # назорати ҳуҷҷат далели бардурӯғ месохт.
                    author=actor,
                    status=DocumentStatus.DRAFT,
                    created_by=actor,
                    updated_by=actor,
                )
        except IntegrityError as exc:
            # Ҳимояи ОХИРИН. Танҳо constraint-и рақам ба хатои домен табдил
            # меёбад; ҳар чизи дигар бояд боло барояд — вагарна нуқсони воқеӣ
            # ҳамчун «рақам такрор аст» пинҳон мешуд.
            if not _is_duplicate_number_error(exc):
                raise
            raise _duplicate_document_number(number) from exc
        _record_history(
            entity_type=ENTITY,
            instance=document,
            from_status="",
            to_status=DocumentStatus.DRAFT,
            actor=actor,
            reason="created",
        )
        _audit(
            "created",
            document,
            actor=actor,
            request=request,
            severity="notice",
            new_values={
                "document_number": document.document_number,
                "doc_type": document.doc_type,
                "confidentiality": document.confidentiality,
            },
        )
    return document


def update_document(
    *,
    document: ConstructionDocument,
    actor,
    data: dict[str, Any],
    expected_version: int,
    request=None,
) -> ConstructionDocument:
    """Метаданнаи ҳуҷҷатро иваз мекунад — БЕ ҳолат ва БЕ ревизия.

    Ҳуҷҷати `superseded`/`archived` таҳрир намешавад: сабти таърихӣ пас аз
    хотима набояд аз нав навишта шавад.

    `reviewer`/`approver` қасдан дар рӯйхати таҳрир НЕСТАНД: онҳоро танҳо
    ҷараён (`submit-review`, `approve`) мегузорад. Агар PATCH онҳоро иваз карда
    метавонист, дар сатр «тасдиқкунанда» касе меистод, ки ҳеҷ гоҳ имзо
    нагузоштааст.
    """
    editable = {
        "title",
        "description",
        "doc_type",
        "discipline",
        "confidentiality",
        "location",
    }
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDocument,
            pk=document.pk,
            company=document.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.status in FINALIZED_STATUSES:
            raise err.Conflict(
                "Ҳуҷҷати хотимаёфта таҳрир намешавад.",
                details={"status": locked.status, "reason": "document_finalized"},
            )
        if "location" in data:
            validate_document_links(
                company=locked.company, project=locked.project, location=data.get("location")
            )
        before = {
            "title": locked.title,
            "doc_type": locked.doc_type,
            "discipline": locked.discipline,
            "confidentiality": locked.confidentiality,
        }
        changed = ["updated_by", "row_version", "updated_at"]
        for field in editable:
            if field in data:
                setattr(locked, field, data[field])
                changed.append(field)
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(update_fields=sorted(set(changed)))
        _audit(
            "updated",
            locked,
            actor=actor,
            request=request,
            old_values=before,
            new_values={
                "title": locked.title,
                "doc_type": locked.doc_type,
                "discipline": locked.discipline,
                "confidentiality": locked.confidentiality,
            },
        )
    return locked


# --- Ревизияҳо ---------------------------------------------------------------
def add_revision(
    *,
    document: ConstructionDocument,
    actor,
    revision_code: str,
    filename: str,
    content_type: str,
    size: int,
    checksum: str,
    expected_version: int,
    notes: str = "",
    request=None,
) -> tuple[ConstructionDocumentRevision, dict]:
    """Ревизияи НАВ месозад ва боркунии presigned медиҳад.

    Қоидаҳо (ҳамааш дар як қулф):

    * такрори `revision_code` → `DocumentRevisionConflict` (409) — ревизияи
      мавҷуда ҲЕҶ ГОҲ overwrite намешавад;
    * ҳуҷҷати `issued`/`superseded`/`archived` ревизия қабул намекунад — роҳи
      дуруст `supersede` аст;
    * ревизияи нав тасдиқи ревизияи кӯҳнаро БЕКОР мекунад: ҳуҷҷат ба `draft`
      бармегардад, вагарна имзои Rev A ҳамчун имзои Rev B ҳисоб мешуд.
    """
    code = validate_revision_code(revision_code)
    clean_name, normalized_ct = validate_file_meta(
        doc_type=document.doc_type, filename=filename, content_type=content_type, size=size
    )
    clean_checksum = validate_checksum(checksum)

    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDocument,
            pk=document.pk,
            company=document.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.status not in REVISABLE_STATUSES:
            raise err.AppError(
                "Ҳуҷҷат дар ин ҳолат ревизияи нав қабул намекунад.",
                code=ErrorCode.INVALID_STATE_TRANSITION,
                details={
                    "status": locked.status,
                    "revisable": sorted(REVISABLE_STATUSES),
                    "reason": "document_not_revisable",
                },
            )
        if (
            ConstructionDocumentRevision.objects.for_company(locked.company)
            .filter(document=locked, revision_code=code)
            .exists()
        ):
            raise err.DocumentRevisionConflict(
                details={"revision_code": code, "document_id": str(locked.pk)}
            )
        file_object, presign = file_services.initiate_upload(
            company=locked.company,
            uploaded_by=actor,
            filename=clean_name,
            content_type=normalized_ct,
            size=int(size),
            category="construction/document",
            is_private=True,
            request=request,
        )
        revision = ConstructionDocumentRevision.objects.create(
            company=locked.company,
            document=locked,
            revision_code=code,
            file=file_object,
            checksum=clean_checksum,
            file_size=int(size),
            content_type=normalized_ct,
            notes=(notes or "")[:2000],
            created_by=actor,
            updated_by=actor,
        )
        # Ревизияи нав ҳамеша давраи тасдиқро аз нав оғоз мекунад.
        if locked.status != DocumentStatus.DRAFT:
            _apply_transition(
                locked,
                DocumentStatus.DRAFT,
                actor=actor,
                reason="revision_added",
                metadata={"revision_code": code},
            )
        else:
            locked.updated_by = actor
            locked.row_version += 1
            locked.save(update_fields=["updated_by", "row_version", "updated_at"])
        _audit(
            "revision_added",
            locked,
            actor=actor,
            request=request,
            severity="notice",
            new_values={
                "revision_id": str(revision.pk),
                "revision_code": code,
                "content_type": normalized_ct,
                "file_size": int(size),
            },
        )
    return revision, presign


def complete_revision(
    *,
    revision: ConstructionDocumentRevision,
    actor,
    checksum: str = "",
    expected_version: int,
    request=None,
) -> ConstructionDocumentRevision:
    """Боркуниро анҷом медиҳад ва ҳамин ревизияро `current` мекунад.

    * такрори `complete` IDEMPOTENT аст (ҳамон қарордоди `files.complete_upload`);
    * checksum-и фиристодашуда бояд ба checksum-и эълоншудаи ревизия мувофиқ
      бошад — вагарна 409: ду манбаъ як файлро бо ду checksum «тасдиқ» карда
      наметавонанд;
    * `current_revision` ҳамеша ба ревизияи ҲАМИН ҳуҷҷат ишора мекунад, зеро он
      маҳз аз сатри қулфшуда гирифта мешавад.
    """
    provided = (checksum or "").strip().lower()
    if provided and provided != revision.checksum.lower():
        raise err.Conflict(
            "Checksum ба checksum-и эълоншудаи ревизия мувофиқ нест.",
            details={"reason": "checksum_mismatch", "revision_id": str(revision.pk)},
        )
    with transaction.atomic():
        # Тартиби қулф: аввал ҳуҷҷат, баъд ревизия (ниг. docstring-и модул).
        locked_document = lock_and_check(
            ConstructionDocument,
            pk=revision.document_id,
            company=revision.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        locked_revision = (
            ConstructionDocumentRevision.objects.for_company(revision.company)
            .select_for_update()
            .filter(pk=revision.pk, document=locked_document)
            .first()
        )
        if locked_revision is None:
            raise err.NotFound()
        file_object = (
            FileObject.objects.select_for_update().filter(pk=locked_revision.file_id).first()
        )
        if file_object is None:
            raise err.NotFound()
        if locked_document.current_revision_id != locked_revision.pk:
            # Ин даъват ревизияи ҶОРИРО иваз мекунад — ва маҳз ҳамин ҷо ягона
            # роҳи гардиши матритсаи гузариш буд: `complete` на `REVISABLE_STATUSES`
            # медид, на «танҳо ба пеш». Оқибатҳо: ревизияи ҳуҷҷати БАРОВАРДАШУДА
            # хомӯшона иваз мешуд (нусхаи майдон дигар мешуд, вале `is_immutable`
            # ба ревизияи кӯҳна мемонд) ва дар `under_review` сатрҳои
            # `ConstructionDocumentApproval` ба ревизияи кӯҳна ЯТИМ мемонданд —
            # аз он ҳолат на approve имконпазир буд, на reject.
            if locked_document.status != DocumentStatus.DRAFT:
                raise err.AppError(
                    "Ревизияи ҷории ҳуҷҷат дар ин ҳолат иваз намешавад.",
                    code=ErrorCode.INVALID_STATE_TRANSITION,
                    details={
                        "status": locked_document.status,
                        "expected": DocumentStatus.DRAFT,
                        "reason": "current_revision_locked",
                    },
                )
            if file_object.status == FileObject.Status.READY:
                # Ревизияе, ки аллакай як бор анҷом ёфтааст ва ҷорӣ НЕСТ, аз нав
                # ҷорӣ намешавад: ин «анҷоми боркунӣ» набуда, бозгашти ХОМӮШИ
                # ревизияи ҷорӣ ба нусхаи кӯҳна мебуд — бе ҳеҷ сатри таърих.
                raise err.Conflict(
                    "Ревизия аллакай анҷом ёфтааст ва аз нав ҷорӣ намешавад.",
                    details={
                        "reason": "revision_already_completed",
                        "revision_id": str(locked_revision.pk),
                        "current_revision_id": str(locked_document.current_revision_id or ""),
                    },
                )
        if file_object.status != FileObject.Status.READY:
            if file_object.status not in (FileObject.Status.PENDING, FileObject.Status.UPLOADED):
                raise err.Conflict(
                    "Файл дар ҳолати анҷомшаванда нест.",
                    details={"reason": "file_not_completable", "file_status": file_object.status},
                )
            file_services.complete_upload(
                file_object, checksum=locked_revision.checksum, request=request
            )
        if locked_document.current_revision_id != locked_revision.pk:
            locked_document.current_revision = locked_revision
            locked_document.updated_by = actor
            locked_document.row_version += 1
            locked_document.save(
                update_fields=["current_revision", "updated_by", "row_version", "updated_at"]
            )
        _audit(
            "revision_completed",
            locked_document,
            actor=actor,
            request=request,
            new_values={
                "revision_id": str(locked_revision.pk),
                "revision_code": locked_revision.revision_code,
            },
        )
    return locked_revision


def issue_revision_download_url(
    *,
    revision: ConstructionDocumentRevision,
    actor,
    has_permission: Callable[[str], bool],
    request=None,
) -> tuple[str, int]:
    """URL-и имзошудаи КӮТОҲУМР медиҳад — ва ҳар боркаширо audit мекунад.

    Тартиб қасдан ҳамин аст: аввал сатҳи махфият, баъд ҳолати файл ва танҳо
    БАЪД имзо. URL то `FILE_SIGNED_URL_TTL` зинда аст; `object_key`-и хом на ба
    ҷавоб мебарояд, на ба audit.
    """
    document = revision.document
    assert_can_read(document=document, has_permission=has_permission)
    url = file_services.download_url(revision.file, actor=actor, request=request)
    audit.record(
        f"{ENTITY}.revision_downloaded",
        company=revision.company,
        actor=actor,
        entity_type=REVISION_ENTITY,
        entity_id=revision.pk,
        entity_label=f"{document.document_number}:{revision.revision_code}"[:255],
        severity="notice",
        metadata={
            "document_id": str(document.pk),
            "revision_code": revision.revision_code,
            "content_type": revision.content_type,
            "confidentiality": document.confidentiality,
            "is_immutable": revision.is_immutable,
        },
        request=request,
    )
    return url, int(settings.FILE_SIGNED_URL_TTL)


# --- Ҷараёни тасдиқ ----------------------------------------------------------
def submit_review(
    *,
    document: ConstructionDocument,
    actor,
    approver_ids: list[Any],
    expected_version: int,
    reason: str = "",
    request=None,
) -> ConstructionDocument:
    """Ҳуҷҷатро ба баррасӣ мефиристад ва сатрҳои тасдиқи ИНТИЗОРӢ месозад.

    Бе ревизияи ҷорӣ баррасӣ маъно надорад — чизе барои хондан нест.
    """
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDocument,
            pk=document.pk,
            company=document.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.current_revision_id is None:
            raise err.ValidationError(
                "Ҳуҷҷат ревизияи ҷорӣ надорад.",
                details={"field": "current_revision", "reason": "revision_required"},
            )
        approvers = _resolve_approvers(company=locked.company, user_ids=approver_ids)
        _apply_transition(
            locked,
            DocumentStatus.UNDER_REVIEW,
            actor=actor,
            reason=reason,
            extra_fields={"reviewer": approvers[0]},
            metadata={"approver_count": len(approvers)},
        )
        # Сатрҳои қарори ревизияи ҶОРӢ. Ревизияи дигар сатрҳои худро дорад —
        # маҳз ҳамин ҷудоӣ имзои Rev A-ро ба Rev B намегузаронад.
        for index, approver in enumerate(approvers, start=1):
            ConstructionDocumentApproval.objects.update_or_create(
                company=locked.company,
                revision_id=locked.current_revision_id,
                approver=approver,
                defaults={
                    "document": locked,
                    "sequence": index,
                    "decision": DocumentApprovalDecision.PENDING,
                    "decided_at": None,
                    "comment": "",
                    "updated_by": actor,
                },
                # `created_by` танҳо ҳангоми сохтан навишта мешавад — вагарна
                # фиристодани такрорӣ муаллифи аслии сатрро мепӯшонд.
                create_defaults={
                    "document": locked,
                    "sequence": index,
                    "decision": DocumentApprovalDecision.PENDING,
                    "created_by": actor,
                    "updated_by": actor,
                },
            )
        _audit(
            "review_requested",
            locked,
            actor=actor,
            request=request,
            severity="notice",
            new_values={"approvers": [str(user.pk) for user in approvers]},
        )
        # Рӯйдод ПАС АЗ commit — ниг. ``services_task``.
        #
        # *** ЧАРО ИН ҶО ФАҚАТ ЯК МЕХАНИЗМ АСТ ***
        #
        # То ин ислоҳ ҳамин ҷо ДУ роҳи мустақил кор мекард: ҳалқаи болоӣ барои
        # ҳар тасдиқкунанда ``notifications.notify(...)``-и мустақимро даъват
        # мекард ва ин ҷо қубури рӯйдод боз як сатр месохт. Тасдиқкунандаи
        # аввал ҳамзамон ``reviewer`` мешавад, яъне дар ҳарду рӯйхат буд — ва
        # ДУ огоҳинома бо ДУ мактуб мегирифт. ``dedupe_key`` кӯмак намекард,
        # зеро навъҳо фарқ мекарданд (``construction.document_review_requested``
        # ва ``construction.document.review_requested``).
        #
        # Қубур механизми МЕЪМОРӢ аст — каталоги рӯйдод, пахши realtime,
        # webhook ва калиди дедупликатсия дорад — бинобар ин маҳз он монд.
        # Ягона чизе, ки роҳи мустақим иловатар медод, ТАСДИҚКУНАНДАГОНИ ДУЮМ
        # ВА МИНБАЪДА буданд: рӯйхати пешфарзи қубур аз майдонҳои ҳуҷҷат сохта
        # мешавад ва онҳоро намедид. Акнун онҳо ОШКОРО дода мешаванд.
        approver_ids = [user.pk for user in approvers]
        transaction.on_commit(
            lambda: emit_document(
                locked,
                events.DOCUMENT_REVIEW_REQUESTED,
                actor=actor,
                extra_recipient_ids=approver_ids,
            )
        )
    return locked


def _decide(
    *,
    document: ConstructionDocument,
    actor,
    decision: str,
    comment: str,
    expected_version: int,
    request=None,
) -> ConstructionDocument:
    """Қарори як тасдиқкунандаро сабт мекунад ва ҳолати ҳуҷҷатро ҳисоб мекунад.

    Ҳуҷҷат танҳо он гоҳ `approved` мешавад, ки ҲАМАИ сатрҳои ревизияи ҷорӣ
    қарор гирифта бошанд. Як рад — ҳуҷҷат фавран `rejected`: интизории қарори
    боқимонда пас аз рад маъно надорад.

    【ХУД-ТАСДИҚ】 «дар рӯйхати тасдиқкунандагон ҳастӣ» худ аз худ кофӣ НЕСТ:
    муаллиф метавонад худашро ба рӯйхат дарорад ва ҳуҷҷати худро имзо кунад.
    Бинобар ин дарвозаи ЯГОНАИ лоиҳа (`apps.common.approvals`, ки
    `procurement.services_approvals.ensure_decision_guards`-ро даъват мекунад)
    ПЕШ аз ёфтани сатри қарор иҷро мешавад — ҳамон тартибе, ки муҳаррики
    марказӣ дорад: аввал «оё умуман ҳақ дорӣ қарор диҳӣ», баъд «оё маҳз ту
    навбат дорӣ».
    """
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDocument,
            pk=document.pk,
            company=document.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.status != DocumentStatus.UNDER_REVIEW:
            raise err.AppError(
                "Қарор танҳо барои ҳуҷҷати дар баррасӣ буда сабт мешавад.",
                code=ErrorCode.INVALID_STATE_TRANSITION,
                details={"status": locked.status, "expected": DocumentStatus.UNDER_REVIEW},
            )
        ensure_decision_guards(locked, actor=actor, company=locked.company)
        revision_id = locked.current_revision_id
        row = (
            ConstructionDocumentApproval.objects.for_company(locked.company)
            .filter(revision_id=revision_id, approver=actor)
            .first()
        )
        if row is None:
            raise err.PermissionDenied(
                "Шумо дар рӯйхати тасдиқкунандагони ин ревизия нестед.",
                details={"required_permission": APPROVE_PERMISSION, "reason": "not_an_approver"},
            )
        row.decision = decision
        row.comment = (comment or "")[:2000]
        row.decided_at = timezone.now()
        row.updated_by = actor
        row.row_version += 1
        row.save(
            update_fields=[
                "decision",
                "comment",
                "decided_at",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )

        rows = list(
            ConstructionDocumentApproval.objects.for_company(locked.company).filter(
                revision_id=revision_id
            )
        )
        if decision == DocumentApprovalDecision.REJECTED:
            _apply_transition(
                locked,
                DocumentStatus.REJECTED,
                actor=actor,
                reason=row.comment,
                extra_fields={"approver": actor},
                metadata={"revision_id": str(revision_id)},
            )
        elif all(item.decision != DocumentApprovalDecision.PENDING for item in rows):
            _apply_transition(
                locked,
                DocumentStatus.APPROVED,
                actor=actor,
                reason=row.comment,
                extra_fields={"approver": actor},
                metadata={"revision_id": str(revision_id), "approvals": len(rows)},
            )
        else:
            # Ҳанӯз ҳама қарор надодаанд — ҳолат бетағйир, вале version бояд
            # ҳаракат кунад, вагарна клиент тағйири сатрҳои қарорро намебинад.
            locked.updated_by = actor
            locked.row_version += 1
            locked.save(update_fields=["updated_by", "row_version", "updated_at"])
        _audit(
            "decision_recorded",
            locked,
            actor=actor,
            request=request,
            severity="notice",
            new_values={"decision": decision, "revision_id": str(revision_id)},
        )
        # Танҳо гузариши воқеӣ ба ``approved`` хабар медиҳад: як «approve»-и
        # тасдиқкунандаи алоҳида ҳангоми интизори дигарон ҳанӯз ``under_review``
        # аст ва рӯйдоди ``approved`` дар домени §19 надорад (``rejected`` низ).
        if locked.status == DocumentStatus.APPROVED:
            transaction.on_commit(
                lambda: emit_document(locked, events.DOCUMENT_APPROVED, actor=actor)
            )
    return locked


def approve_document(
    *,
    document: ConstructionDocument,
    actor,
    expected_version: int,
    comment: str = "",
    with_comments: bool = False,
    request=None,
) -> ConstructionDocument:
    """Қарори мусбати як тасдиқкунанда."""
    decision = (
        DocumentApprovalDecision.APPROVED_WITH_COMMENTS
        if with_comments
        else DocumentApprovalDecision.APPROVED
    )
    return _decide(
        document=document,
        actor=actor,
        decision=decision,
        comment=comment,
        expected_version=expected_version,
        request=request,
    )


def reject_document(
    *,
    document: ConstructionDocument,
    actor,
    expected_version: int,
    reason: str,
    request=None,
) -> ConstructionDocument:
    """Рад — сабаб ҲАТМӢ: муаллиф бояд донад, чиро ислоҳ кунад."""
    if not (reason or "").strip():
        raise err.ValidationError("Барои рад сабаб ҳатмист.", details={"field": "reason"})
    return _decide(
        document=document,
        actor=actor,
        decision=DocumentApprovalDecision.REJECTED,
        comment=reason,
        expected_version=expected_version,
        request=request,
    )


def issue_document(
    *,
    document: ConstructionDocument,
    actor,
    expected_version: int,
    effective_date: date | None = None,
    reason: str = "",
    request=None,
) -> ConstructionDocument:
    """Ҳуҷҷатро расман мебарорад ва ревизияи ҷориро ТАҒЙИРНОПАЗИР мекунад.

    * танҳо аз `approved` (`DocumentNotApproved`) — ин коди мушаххас аз коди
      умумии гузариш муҳимтар аст, зеро клиент бояд «аввал тасдиқ кунед»-ро
      нишон диҳад;
    * файли ревизия бояд боркунишуда (`ready`) бошад — вагарна ҳуҷҷате
      бароварда мешуд, ки мазмунаш вуҷуд надорад;
    * `issue`-и такрорӣ ғайриимкон аст: `issued` дигар ба `issued` намегузарад.
    """
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDocument,
            pk=document.pk,
            company=document.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        if locked.status != DocumentStatus.APPROVED:
            raise err.DocumentNotApproved(
                details={"status": locked.status, "expected": DocumentStatus.APPROVED}
            )
        revision = (
            ConstructionDocumentRevision.objects.for_company(locked.company)
            .select_for_update()
            .select_related("file")
            .filter(pk=locked.current_revision_id, document=locked)
            .first()
        )
        if revision is None:
            raise err.ValidationError(
                "Ҳуҷҷат ревизияи ҷорӣ надорад.",
                details={"field": "current_revision", "reason": "revision_required"},
            )
        if revision.file.status != FileObject.Status.READY:
            raise err.Conflict(
                "Файли ревизия ҳанӯз боркунӣ нашудааст.",
                details={"reason": "revision_file_not_ready", "file_status": revision.file.status},
            )
        now = timezone.now()
        if not revision.is_immutable:
            revision.issued_at = now
            revision.is_immutable = True
            revision.updated_by = actor
            revision.row_version += 1
            revision.save(
                update_fields=[
                    "issued_at",
                    "is_immutable",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
        _apply_transition(
            locked,
            DocumentStatus.ISSUED,
            actor=actor,
            reason=reason,
            extra_fields={"effective_date": effective_date or now.date()},
            metadata={"revision_id": str(revision.pk), "revision_code": revision.revision_code},
        )
        _audit(
            "issued",
            locked,
            actor=actor,
            request=request,
            severity="warning",
            new_values={
                "revision_id": str(revision.pk),
                "revision_code": revision.revision_code,
                "effective_date": str(locked.effective_date),
            },
        )
        transaction.on_commit(lambda: emit_document(locked, events.DOCUMENT_ISSUED, actor=actor))
    return locked


def supersede_document(
    *,
    document: ConstructionDocument,
    actor,
    expected_version: int,
    superseded_by: ConstructionDocument | None = None,
    reason: str = "",
    request=None,
) -> ConstructionDocument:
    """Ҳуҷҷати бароваршударо бекор мекунад ва ба ивазкунанда ишора мекунад.

    Ивазкунанда (агар дода шавад) ҳатман аз ҳамон ширкат ва ҳамон лоиҳа бошад
    ва худи ҳамон ҳуҷҷат набошад — вагарна занҷири ивазшавӣ давра мешуд.
    """
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDocument,
            pk=document.pk,
            company=document.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        replacement_id = None
        if superseded_by is not None:
            if superseded_by.company_id != locked.company_id:
                raise err.ConstructionWrongTenant(details={"entity": "superseded_by"})
            if superseded_by.pk == locked.pk:
                raise err.ValidationError(
                    "Ҳуҷҷат худашро иваз карда наметавонад.",
                    details={"field": "superseded_by", "reason": "self_reference"},
                )
            if superseded_by.project_id != locked.project_id:
                raise err.ConstructionLocationInvalid(
                    details={"field": "superseded_by", "reason": "different_project"}
                )
            replacement_id = str(superseded_by.pk)
        _apply_transition(
            locked,
            DocumentStatus.SUPERSEDED,
            actor=actor,
            reason=reason,
            extra_fields={
                "superseded_by": superseded_by,
                "superseded_date": timezone.now().date(),
            },
            metadata={"superseded_by": replacement_id},
        )
        _audit(
            "superseded",
            locked,
            actor=actor,
            request=request,
            severity="warning",
            reason=(reason or "")[:255],
            new_values={"superseded_by": replacement_id},
        )
    return locked


def archive_document(
    *,
    document: ConstructionDocument,
    actor,
    expected_version: int,
    reason: str = "",
    request=None,
) -> ConstructionDocument:
    """Ҳуҷҷатро ба бойгонӣ мебарад — ҳазфи API вуҷуд надорад."""
    with transaction.atomic():
        locked = lock_and_check(
            ConstructionDocument,
            pk=document.pk,
            company=document.company,
            expected_version=expected_version,
            entity_type=ENTITY,
        )
        _apply_transition(
            locked,
            DocumentStatus.ARCHIVED,
            actor=actor,
            reason=reason,
            extra_fields={"archived_at": timezone.now()},
        )
        _audit(
            "archived",
            locked,
            actor=actor,
            request=request,
            severity="warning",
            reason=reason[:255],
        )
    return locked


# --- Transmittal ва тақсимот -------------------------------------------------
def _distributable_revision(document: ConstructionDocument) -> ConstructionDocumentRevision:
    """Ревизияе, ки воқеан фиристода мешавад — бо санҷиши омодагии файл."""
    revision = (
        ConstructionDocumentRevision.objects.for_company(document.company)
        .select_related("file")
        .filter(pk=document.current_revision_id, document=document)
        .first()
    )
    if revision is None:
        raise err.ValidationError(
            "Ҳуҷҷат ревизияи ҷорӣ надорад.",
            details={
                "field": "documents",
                "reason": "revision_required",
                "document_id": str(document.pk),
            },
        )
    if revision.file.status != FileObject.Status.READY:
        raise err.Conflict(
            "Файли ревизия ҳанӯз боркунӣ нашудааст.",
            details={"reason": "revision_file_not_ready", "document_id": str(document.pk)},
        )
    return revision


def create_transmittal(
    *,
    company,
    actor,
    data: dict[str, Any],
    documents: list[ConstructionDocument],
    recipient_ids: list[Any],
    request=None,
) -> DocumentTransmittal:
    """Transmittal-и `draft` бо сатрҳои тақсимот месозад (ҳанӯз нафиристода).

    Ҳамаи ҳуҷҷатҳо ҳатман аз ҲАМОН лоиҳа бошанд: transmittal мактуби расмии як
    лоиҳа аст ва омехтани лоиҳаҳо ҳисоботи «чӣ ба кӣ дода шуд»-ро вайрон мекард.
    """
    project = data["project"]
    validate_document_links(company=company, project=project)
    number = (data.get("transmittal_number") or "").strip()
    if not number:
        raise err.ValidationError(
            "Рақами transmittal ҳатмист.", details={"field": "transmittal_number"}
        )
    if not documents:
        raise err.ValidationError("Ақаллан як ҳуҷҷат лозим аст.", details={"field": "document_ids"})
    for document in documents:
        if document.company_id != company.id:
            raise err.ConstructionWrongTenant(details={"entity": "document"})
        if document.project_id != project.pk:
            raise err.ConstructionLocationInvalid(
                details={"field": "document_ids", "reason": "different_project"}
            )
        if document.status in FINALIZED_STATUSES:
            # Transmittal «ЯГОНА далели расмии он ки чӣ дода шуд» аст. Ҳуҷҷати
            # бойгонишуда аз истифода гирифта шудааст, ҳуҷҷати `superseded`
            # расман бекор шуда ва ивазкунанда дорад — фиристодани ҳарду ҳамчун
            # ҳуҷҷати расмӣ маҳз ҳамон далелро дурӯғ мекард.
            raise err.Conflict(
                "Ҳуҷҷати хотимаёфта расман фиристода намешавад.",
                details={
                    "field": "document_ids",
                    "reason": "document_finalized",
                    "document_id": str(document.pk),
                    "status": document.status,
                },
            )
    recipients = _resolve_recipients(company=company, user_ids=recipient_ids)

    with transaction.atomic():
        # Ҳамон қоидаи `create_document`: қулфи лоиҳа + санҷиш + savepoint.
        _lock_project_numbering(project)
        _assert_transmittal_number_free(company=company, project=project, number=number)
        try:
            with transaction.atomic():
                transmittal = DocumentTransmittal.objects.create(
                    company=company,
                    project=project,
                    transmittal_number=number,
                    subject=(data.get("subject") or "").strip(),
                    note=data.get("note") or "",
                    purpose=data.get("purpose") or DocumentTransmittal.Purpose.FOR_INFORMATION,
                    due_date=data.get("due_date"),
                    status=TransmittalStatus.DRAFT,
                    created_by=actor,
                    updated_by=actor,
                )
        except IntegrityError as exc:
            if not _is_duplicate_number_error(exc):
                raise
            raise _duplicate_transmittal_number(number) from exc
        for document in documents:
            revision = _distributable_revision(document)
            for recipient in recipients:
                ConstructionDocumentDistribution.objects.create(
                    company=company,
                    transmittal=transmittal,
                    document=document,
                    revision=revision,
                    recipient=recipient,
                    created_by=actor,
                    updated_by=actor,
                )
        _record_history(
            entity_type=TRANSMITTAL_ENTITY,
            instance=transmittal,
            from_status="",
            to_status=TransmittalStatus.DRAFT,
            actor=actor,
            reason="created",
        )
        audit.record(
            f"{TRANSMITTAL_ENTITY}.created",
            company=company,
            actor=actor,
            entity_type=TRANSMITTAL_ENTITY,
            entity_id=transmittal.pk,
            entity_label=str(transmittal)[:255],
            severity="notice",
            new_values={
                "documents": [str(document.pk) for document in documents],
                "recipients": [str(user.pk) for user in recipients],
            },
            request=request,
        )
    return transmittal


def issue_transmittal(
    *, transmittal: DocumentTransmittal, actor, expected_version: int, request=None
) -> DocumentTransmittal:
    """Transmittal-ро мефиристад: `issued_at` + огоҳиномаи ДОХИЛӢ.

    Огоҳинома тавассути `apps.notifications.services.notify` меравад — қубури
    мавҷудаи in-app/WebSocket. Provider-и почта ин ҷо сохта НАМЕШАВАД.
    """
    with transaction.atomic():
        locked = lock_and_check(
            DocumentTransmittal,
            pk=transmittal.pk,
            company=transmittal.company,
            expected_version=expected_version,
            entity_type=TRANSMITTAL_ENTITY,
        )
        if locked.status != TransmittalStatus.DRAFT:
            raise err.AppError(
                "Танҳо transmittal-и лоиҳавӣ фиристода мешавад.",
                code=ErrorCode.INVALID_STATE_TRANSITION,
                details={"status": locked.status, "expected": TransmittalStatus.DRAFT},
            )
        distributions = list(
            ConstructionDocumentDistribution.objects.for_company(locked.company)
            .select_related("document", "revision", "recipient")
            .filter(transmittal=locked)
        )
        if not distributions:
            raise err.ValidationError(
                "Transmittal сатри тақсимот надорад.", details={"reason": "no_distributions"}
            )
        now = timezone.now()
        previous = locked.status
        for row in distributions:
            row.issued_at = now
            row.updated_by = actor
            row.row_version += 1
            row.save(update_fields=["issued_at", "updated_by", "row_version", "updated_at"])
        locked.status = TransmittalStatus.ISSUED
        locked.issued_by = actor
        locked.issued_at = now
        locked.updated_by = actor
        locked.row_version += 1
        locked.save(
            update_fields=[
                "status",
                "issued_by",
                "issued_at",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )
        _record_history(
            entity_type=TRANSMITTAL_ENTITY,
            instance=locked,
            from_status=previous,
            to_status=TransmittalStatus.ISSUED,
            actor=actor,
            metadata={"distributions": len(distributions)},
        )
        for rows in _group_by_recipient(distributions).values():
            notifications.notify(
                company=locked.company,
                recipient=rows[0].recipient,
                type=NOTIFY_TRANSMITTAL_ISSUED,
                title=f"Transmittal {locked.transmittal_number}",
                body=locked.subject,
                # Танҳо идентификатор ва рақам — на роҳи файл ва на URL.
                data={
                    "transmittal_id": str(locked.pk),
                    "project_id": str(locked.project_id),
                    "purpose": locked.purpose,
                    "document_ids": [str(row.document_id) for row in rows],
                },
            )
        audit.record(
            f"{TRANSMITTAL_ENTITY}.issued",
            company=locked.company,
            actor=actor,
            entity_type=TRANSMITTAL_ENTITY,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            severity="warning",
            new_values={"distributions": len(distributions)},
            request=request,
        )
    return locked


def _group_by_recipient(
    distributions: list[ConstructionDocumentDistribution],
) -> dict[Any, list[ConstructionDocumentDistribution]]:
    """Як огоҳинома ба ҳар гиранда, на як огоҳинома ба ҳар сатр."""
    grouped: dict[Any, list[ConstructionDocumentDistribution]] = {}
    for row in distributions:
        grouped.setdefault(row.recipient_id, []).append(row)
    return grouped


def acknowledge_transmittal(
    *, transmittal: DocumentTransmittal, actor, expected_version: int, request=None
) -> DocumentTransmittal:
    """Гиранда гирифтани ҳуҷҷатро тасдиқ мекунад.

    Тасдиқ идемпотент аст (такрор ҳамон вақтро нигоҳ медорад) ва танҳо сатрҳои
    ХУДИ даъватгарро мебандад — касе тасдиқи дигаронро гузошта наметавонад.
    """
    with transaction.atomic():
        locked = lock_and_check(
            DocumentTransmittal,
            pk=transmittal.pk,
            company=transmittal.company,
            expected_version=expected_version,
            entity_type=TRANSMITTAL_ENTITY,
        )
        if locked.status not in (TransmittalStatus.ISSUED, TransmittalStatus.ACKNOWLEDGED):
            raise err.AppError(
                "Тасдиқ танҳо баъди фиристодан имконпазир аст.",
                code=ErrorCode.INVALID_STATE_TRANSITION,
                details={"status": locked.status, "expected": TransmittalStatus.ISSUED},
            )
        own = list(
            ConstructionDocumentDistribution.objects.for_company(locked.company).filter(
                transmittal=locked, recipient=actor
            )
        )
        if not own:
            raise err.NotFound()
        now = timezone.now()
        for row in own:
            if row.acknowledged_at is not None:
                continue
            row.acknowledged_at = now
            row.updated_by = actor
            row.row_version += 1
            row.save(update_fields=["acknowledged_at", "updated_by", "row_version", "updated_at"])
        pending = (
            ConstructionDocumentDistribution.objects.for_company(locked.company)
            .filter(transmittal=locked, acknowledged_at__isnull=True)
            .exists()
        )
        previous = locked.status
        if not pending and locked.status != TransmittalStatus.ACKNOWLEDGED:
            locked.status = TransmittalStatus.ACKNOWLEDGED
            locked.acknowledged_at = now
            locked.updated_by = actor
            locked.row_version += 1
            locked.save(
                update_fields=[
                    "status",
                    "acknowledged_at",
                    "updated_by",
                    "row_version",
                    "updated_at",
                ]
            )
            _record_history(
                entity_type=TRANSMITTAL_ENTITY,
                instance=locked,
                from_status=previous,
                to_status=TransmittalStatus.ACKNOWLEDGED,
                actor=actor,
            )
        else:
            locked.updated_by = actor
            locked.row_version += 1
            locked.save(update_fields=["updated_by", "row_version", "updated_at"])
        audit.record(
            f"{TRANSMITTAL_ENTITY}.acknowledged",
            company=locked.company,
            actor=actor,
            entity_type=TRANSMITTAL_ENTITY,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            new_values={"rows": len(own)},
            request=request,
        )
    return locked
