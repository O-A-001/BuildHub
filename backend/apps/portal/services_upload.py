"""Боркунии файл аз ПОРТАЛ — сарҳади ҷудогонаи муштарӣ (Phase 9.8).

*** ЧАРО ENDPOINT-И ДУЮМ, НА КУШОДАНИ `/api/v1/files/**` ***

`apps.files.FileViewSet` `HasPermission` бо `file.upload` дорад ва
`allow_customer_membership` эълон НАКАРДААСТ. Нақши `customer` дар
`ROLE_TEMPLATES` қасдан ХОЛӢ аст (тамоми дастрасии муштарӣ бо ЭГАДОРӢ ҳал
мешавад, ниг. `mixins.py`). Натиҷа: муштарӣ `POST /files/presign-upload/`-ро
403 мегирад ва далели пардохт бор карда НАМЕТАВОНАД.

Ду роҳи ислоҳ буд:

1. ба нақши `customer` иҷозати `file.upload` додан ва дар `FileViewSet`
   `allow_customer_membership = True` гузоштан;
2. endpoint-и ҶУДОГОНАи портал.

Роҳи ЯКУМ рад шуд. `FileViewSet` ба ЯК иҷозат (`file.upload`) се амалро
мебандад ва `category`-и ОЗОД, MIME-и ФАРОХ (Excel, Word, аудио) ва ҳаҷми
25 MiB қабул мекунад. Кушодани он ба муштарӣ маънои онро дошт, ки корбари
беруна ҳамон дарвозаро мегирад, ки корманд дорад — ва ҳар васеъшавии оянда
(масалан action-и нави `bulk-download`) худ ба худ ба портал мерафт. Илова
бар ин, як иҷозати RBAC ба нақши `customer` қоидаи асосии Phase 9-ро
мешикаст: «муштарӣ ҳеҷ иҷозат надорад».

Роҳи ДУЮМ қабул шуд ва ин модул маҳз ҳамон қабати тангро месозад:

* `category` — рӯйхати САФЕДи баста;
* MIME — `PORTAL_UPLOAD_ALLOWED_CONTENT_TYPES` (тангтар аз `FILE_*`);
* ҳаҷм — `PORTAL_UPLOAD_MAX_BYTES` (10 MiB, КАМТАР аз ҳадди умумӣ);
* `is_private=True` ҲАМЕША — параметр умуман қабул намешавад;
* `uploaded_by = request.user` ҲАМЕША.

Худи боркунӣ бошад ҳамон `apps.files.services.initiate_upload`/
`complete_upload`-и мавҷуда аст — нусхабардорӣ НЕСТ, вагарна audit, калиди
объект ва мантиқи S3 ду ҷо мешуданд.

*** ЧАРО `ensure_customer_file` ЛОЗИМ АСТ ***

`TenantPrimaryKeyRelatedField(FileObject)` файлро танҳо дар доираи tenant
маҳдуд мекунад. Вале дар як tenant даҳҳо муштарӣ ҳастанд ва ҳар яке ID-и
файли худро мебинад. Бе санҷиши `uploaded_by` муштарии A метавонист ID-и
файли муштарии B-ро тахмин зада, онро ба `PaymentProof`-и ХУДИ худ васл
кунад — яъне ҳуҷҷати каси дигарро ба корманд ҳамчун далели худ нишон диҳад.
Аз ин рӯ ҲАР ҷои портал, ки файлро қабул мекунад, маҳз ҳамин функсияро
даъват мекунад.
"""

from __future__ import annotations

from typing import Any, Final

from django.conf import settings

from apps.common import exceptions as err

__all__ = [
    "PORTAL_UPLOAD_CATEGORIES",
    "UPLOAD_ENTITY_TYPE",
    "allowed_content_types",
    "complete",
    "ensure_customer_file",
    "max_upload_bytes",
    "presign",
]

#: Slug-и audit (худи `apps.files.services` audit-и худро низ менависад).
UPLOAD_ENTITY_TYPE: Final = "portal_upload"

#: Рӯйхати САФЕДи `category`. Ҳар қимат ба ЯК ҷои маълуми истеъмол мувофиқ
#: аст ва маҳз бо ҳамин ном дар `FileObject.category` мемонад — санҷиши
#: «файл барои ҳамин мақсад бор шудааст» дар `ensure_customer_file` аз ҳамин
#: рӯйхат меояд.
CATEGORY_PAYMENT_PROOF: Final = "payment_proof"
CATEGORY_REQUEST_ATTACHMENT: Final = "request_attachment"
CATEGORY_WARRANTY_EVIDENCE: Final = "warranty_evidence"

PORTAL_UPLOAD_CATEGORIES: Final[frozenset[str]] = frozenset(
    {
        CATEGORY_PAYMENT_PROOF,
        CATEGORY_REQUEST_ATTACHMENT,
        CATEGORY_WARRANTY_EVIDENCE,
    }
)


def allowed_content_types() -> list[str]:
    """MIME-ҳои иҷозатдодашуда — аз танзимот, то tenant онро танг карда тавонад."""
    configured = getattr(settings, "PORTAL_UPLOAD_ALLOWED_CONTENT_TYPES", None)
    if not configured:  # pragma: no cover — танзимоти вайрон
        return ["image/png", "image/jpeg", "image/webp", "application/pdf"]
    return [str(item) for item in configured]


def max_upload_bytes() -> int:
    """Ҳадди ҳаҷм — ҳамеша аз ҳадди УМУМИИ файл зиёд шуда наметавонад.

    `min(...)` қасдан аст: агар касе `PORTAL_UPLOAD_MAX_BYTES`-ро аз
    `FILE_MAX_UPLOAD_BYTES` калонтар гузорад, `initiate_upload` ҳамоно рад
    мекард ва мо хатои 413-и ГУНГро аз қабати поён мегирифтем. Ин ҷо ҳад
    ошкоро танг мемонад.
    """
    portal = int(getattr(settings, "PORTAL_UPLOAD_MAX_BYTES", 10 * 1024 * 1024))
    general = int(getattr(settings, "FILE_MAX_UPLOAD_BYTES", portal))
    return min(portal, general)


def _check_category(category: str) -> str:
    value = (category or "").strip()
    if value not in PORTAL_UPLOAD_CATEGORIES:
        raise err.ValidationError(
            "Категорияи боркунӣ иҷозат дода нашуд.",
            details=[
                {
                    "field": "category",
                    "code": "not_allowed",
                    "message": "Категорияро аз рӯйхати иҷозатдодашуда интихоб кунед.",
                }
            ],
        )
    return value


def _check_content_type(content_type: str) -> str:
    value = (content_type or "").strip().lower()
    allowed = allowed_content_types()
    if value not in allowed:
        # 415 — ҲАМОН коди `apps.files.services.initiate_upload`, то клиент
        # барои ду сарҳад ду мантиқи коркарди хато нанависад.
        raise err.AppError(
            "Навъи файл барои портал иҷозат дода нашуд.",
            code="file_type_not_allowed",
            http_status=415,
            details={"allowed": allowed},
        )
    return value


def _check_size(size: int) -> int:
    value = int(size or 0)
    limit = max_upload_bytes()
    # Ин ҷо сифр умуман қабул намешавад — клиенти портал ҳаҷми воқеиро медонад
    # ва «0» ягона роҳи гурехтан аз ҳад буд.
    #
    # ТАЪРИХ (W2-B): пештар ин санҷиш ЯГОНА буд — `initiate_upload`-и умумӣ
    # `if size and size > limit` дошт ва `size=0`-ро мепарид. Он сӯрох акнун
    # дар роҳи умумӣ низ баста шуд, вале ин санҷиш боқӣ мемонад: ҳадди портал
    # ТАНГТАР аст (`PORTAL_UPLOAD_MAX_BYTES`) ва хатои он ба майдони `size`-и
    # худи форма ишора мекунад.
    if value <= 0:
        raise err.ValidationError(
            "Ҳаҷми файлро нишон диҳед.",
            details=[{"field": "size", "code": "required", "message": "Ҳаҷм аз сифр зиёд бошад."}],
        )
    if value > limit:
        raise err.AppError(
            "Файл аз ҳад калон аст.",
            code="file_too_large",
            http_status=413,
            details={"max_bytes": limit},
        )
    return value


def presign(
    *,
    company,
    user,
    filename: str,
    content_type: str,
    size: int,
    category: str,
    request: Any = None,
) -> tuple[Any, dict[str, Any]]:
    """Presign-и портал — ҳамаи дарвозаҳо, сипас сервиси мавҷудаи `files`."""
    from apps.files import services as file_services

    safe_category = _check_category(category)
    safe_content_type = _check_content_type(content_type)
    safe_size = _check_size(size)

    return file_services.initiate_upload(
        company=company,
        uploaded_by=user,
        filename=filename,
        content_type=safe_content_type,
        size=safe_size,
        category=safe_category,
        # ҲАМЕША хусусӣ — параметр умуман қабул намешавад (ниг. docstring).
        is_private=True,
        request=request,
    )


def complete(*, file_object, checksum: str = "", request: Any = None):
    """Ба итмом расонидани боркунӣ — сервиси мавҷуда, бе такрор."""
    from apps.files import services as file_services

    return file_services.complete_upload(file_object, checksum=checksum, request=request)


def ensure_customer_file(
    *, company, user, file, categories: frozenset[str] | set[str] | None = None
):
    """Санҷиши се-зинаи файле, ки муштарӣ ба ягон сатр васл карданист.

    1. tenant — файли ширкати дигар умуман қабул намешавад;
    2. МУАЛЛИФ — файлро маҳз ҲАМИН корбар бор кардааст (ниг. docstring-и модул);
    3. КАТЕГОРИЯ — файл маҳз барои ҳамин мақсад бор шудааст, яъне замимаи
       дархостро ба ҷои санади кафолат гузоштан мумкин нест.

    Ҳамаи се нокомӣ ЯК хато медиҳанд (`CustomerDocumentNotFound`, 404): ҷавоби
    фарқкунанда ба муштарӣ мегуфт, ки файли додашуда вуҷуд дорад ва танҳо
    азони ӯ нест — ҳамон қоидаи «404, на 403»-и `mixins.py`.
    """
    allowed = frozenset(categories) if categories else PORTAL_UPLOAD_CATEGORIES
    if file is None:
        raise err.CustomerDocumentNotFound()
    if getattr(file, "company_id", None) != getattr(company, "pk", None):
        raise err.CustomerDocumentNotFound(details={"file_id": str(getattr(file, "pk", ""))})
    if getattr(file, "uploaded_by_id", None) != getattr(user, "pk", None):
        raise err.CustomerDocumentNotFound(details={"file_id": str(file.pk)})
    if file.category not in allowed:
        raise err.CustomerDocumentNotFound(details={"file_id": str(file.pk)})
    return file
