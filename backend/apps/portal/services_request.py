"""Қабати service-и дархостҳои муштарӣ (Phase 9.7).

*** ЧОР МАСЪАЛАИ АСОСӢ ***

1. **Матни бехатар.** ``plain_text`` ягона дарвозаи матн аст: ҳам serializer-и
   портал, ҳам serializer-и корманд маҳз онро даъват мекунанд. Ду татбиқи
   тозакунӣ маънои ду рафтори гуногунро дошт ва маҳз тарафи фаромӯшшуда
   осебпазир мешуд.
2. **Rate limit (§56).** Дар сатҳи ДОМЕН, на танҳо throttle-и HTTP. Throttle
   ба ҳар дархости HTTP нигоҳ мекунад ва пас аз restart-и cache сифр мешавад;
   ин ҷо ҳисоб аз ХУДИ ҷадвал меояд ва як скрипт наметавонад бо интизори як
   дақиқа сад дархост созад.
3. **Гузариш аз матритса.** Ҳамон қарордоди ``services_property``/
   ``services_contract``: ЯК ҷои ҳақиқат ва сабаби ҲАТМӢ барои ҳолатҳои
   хотима.
4. **Ҳамгироии CRM (§58).** Дархост дар timeline-и CRM пайдо мешавад, вале
   мазмуни он дар portal мемонад — ниг. docstring-и ``models_request``.

*** ЧАРО РӮЙДОДИ CRM НАВЪИ НАВ НАМЕСОЗАД ***

``ActivityType.Code`` луғати БАСТА аст ва ҳисоботи байниширкатӣ ба он такя
мекунад. Навъи нав («portal_request») ҳамаи ҳисоботҳои мавҷударо мешикаст.
Ба ҷои он навъи СИСТЕМАВИИ мавҷуда — ``message`` — истифода мешавад, айнан
ҳамон тавре ки ``public_site.services_inquiry.resolve_message_activity_type``
барои формаи сайт мекунад. Фарқи манбаъ дар ``metadata={"channel": "portal"}``
мемонад.
"""

from __future__ import annotations

import datetime as dt
import html
import logging
import re
from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.versioning import lock_and_check

from . import events, notifications
from .models_customer import CustomerProfile
from .models_property import CustomerProperty
from .models_request import (
    CLOSED_REQUEST_STATUSES,
    CustomerRequest,
    CustomerRequestAttachment,
    CustomerRequestMessage,
    CustomerRequestPriority,
    CustomerRequestStatus,
    CustomerRequestStatusHistory,
    CustomerRequestType,
    RequestAuthorKind,
)

log = logging.getLogger("buildhub.portal")

#: Slug-и audit.
ENTITY_TYPE = "customer_request"
MESSAGE_ENTITY_TYPE = "customer_request_message"

#: Матритсаи гузариш — нуқтаи ЯГОНАи ҳақиқат.
#:
#: ``closed`` ва ``cancelled`` ҳолатҳои ХОТИМАанд. ``resolved`` не: агар
#: муштарӣ бигӯяд «ҳал нашуд», дархост ба ``in_progress`` бармегардад — ин аз
#: сохтани дархости дуюм беҳтар аст, зеро тамоми мукотиба дар як ҷо мемонад.
TRANSITIONS: dict[str, set[str]] = {
    CustomerRequestStatus.OPEN: {
        CustomerRequestStatus.IN_PROGRESS,
        CustomerRequestStatus.WAITING_CUSTOMER,
        CustomerRequestStatus.RESOLVED,
        CustomerRequestStatus.CANCELLED,
    },
    CustomerRequestStatus.IN_PROGRESS: {
        CustomerRequestStatus.WAITING_CUSTOMER,
        CustomerRequestStatus.RESOLVED,
        CustomerRequestStatus.OPEN,
        CustomerRequestStatus.CANCELLED,
    },
    CustomerRequestStatus.WAITING_CUSTOMER: {
        CustomerRequestStatus.IN_PROGRESS,
        CustomerRequestStatus.RESOLVED,
        CustomerRequestStatus.OPEN,
        CustomerRequestStatus.CANCELLED,
    },
    CustomerRequestStatus.RESOLVED: {
        CustomerRequestStatus.CLOSED,
        CustomerRequestStatus.IN_PROGRESS,
    },
    CustomerRequestStatus.CLOSED: set(),
    CustomerRequestStatus.CANCELLED: set(),
}

#: Гузаришҳое, ки сабаб ТАЛАБ мекунанд — бе «чаро» таърих бефоида аст.
REASON_REQUIRED_STATUSES: frozenset[str] = frozenset(
    {
        CustomerRequestStatus.RESOLVED,
        CustomerRequestStatus.CLOSED,
        CustomerRequestStatus.CANCELLED,
    }
)

#: Ягона гузарише, ки МУШТАРӢ иҷро карда метавонад: дархости ҳанӯз
#: даступуштнашударо бекор кунад. Ҳар чизи дигар қарори корманд аст.
CUSTOMER_TRANSITIONS: dict[str, set[str]] = {
    CustomerRequestStatus.OPEN: {CustomerRequestStatus.CANCELLED},
}

#: Пешфарзи маҳдудияти шабонарӯзӣ (§56).
DEFAULT_DAILY_LIMIT = 10
DEFAULT_URGENT_DAILY_LIMIT = 1

#: Тирезаи ҳисоб — 24 соати ҒУЛТОН, на «аз нисфи шаб».
#:
#: 【ЧАРО】Тирезаи тақвимӣ дар соати 23:59 аз нав сар мешавад ва як скрипт
#: метавонист дар ду дақиқа ду маротиба ҳадро масраф кунад. Тирезаи ғултон
#: ин сӯрохро надорад ва ба минтақаи вақти tenant низ вобаста нест.
RATE_WINDOW = dt.timedelta(days=1)

#: Тег ва аломатҳои идоракунӣ — ҳарду аз матн бароварда мешаванд.
_TAG_RE = re.compile(r"<[^>]*>")
_CONTROL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


# =============================================================================
# Матн
# =============================================================================
def plain_text(value: str | None) -> str:
    """Матни муаллифро ба матни ОДДИИ бехатар табдил медиҳад.

    Тозакунӣ ДУ бор иҷро мешавад: ``&lt;script&gt;`` пас аз ``html.unescape``
    ба теги воқеӣ табдил меёбад ва як гузашт онро намебинад. Ин доми классикии
    sanitizer-ҳои соддаи «як regex» аст.
    """
    text = _TAG_RE.sub(" ", value or "")
    text = html.unescape(text)
    text = _TAG_RE.sub(" ", text)
    text = _CONTROL_RE.sub("", text)
    return text.strip()


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def request_queryset():
    """Queryset-и пурра — ҳамаи сервисҳо ва view-ҳо ҳаминро истифода мебаранд."""
    return CustomerRequest.objects.select_related(
        "customer", "customer__contact", "property", "property__unit", "assigned_to"
    )


def check_tenant(company, obj, *, label: str) -> None:
    if obj is None:
        return
    if getattr(obj, "company_id", None) != company.pk:
        raise err.CustomerWrongTenant(details={label: str(getattr(obj, "pk", ""))})


def daily_limit() -> int:
    return int(getattr(settings, "PORTAL_REQUEST_DAILY_LIMIT", DEFAULT_DAILY_LIMIT))


def urgent_daily_limit() -> int:
    return int(getattr(settings, "PORTAL_REQUEST_URGENT_DAILY_LIMIT", DEFAULT_URGENT_DAILY_LIMIT))


def check_rate_limit(*, customer: CustomerProfile, priority: str, now=None) -> None:
    """Маҳдудияти шабонарӯзии сохтани дархост (§56).

    Дархости БЕКОРШУДА низ ба ҳисоб меравад: вагарна як скрипт метавонист
    беохир «соз → бекор кун» кунад ва маҳдудият маъное намемонд.
    """
    now = now or timezone.now()
    since = now - RATE_WINDOW
    base = CustomerRequest.objects.for_company_id(customer.company_id).filter(
        customer=customer, created_at__gte=since
    )
    total = base.count()
    limit = daily_limit()
    if total >= limit:
        raise err.CustomerRequestRateLimited(
            details={"limit": limit, "window_hours": int(RATE_WINDOW.total_seconds() // 3600)},
        )
    if priority == CustomerRequestPriority.URGENT:
        urgent_limit = urgent_daily_limit()
        if base.filter(priority=CustomerRequestPriority.URGENT).count() >= urgent_limit:
            raise err.CustomerRequestRateLimited(
                "Шумо аз ҳадди дархостҳои таъҷилӣ гузаштед.",
                details={"limit": urgent_limit, "priority": CustomerRequestPriority.URGENT},
            )


def resolve_request_activity_type(company):
    """``ActivityType``-и системавии ``message`` (ниг. docstring-и модул).

    Тартиб: сатри ФАЪОЛИ ширкат → сатри ФАЪОЛИ глобалӣ → сохтани сатри ширкат.
    Ҳамон алгоритми ``public_site.services_inquiry`` — навъи НАВ сохта
    намешавад.
    """
    from apps.crm.models import ActivityType

    code = ActivityType.Code.MESSAGE
    own = ActivityType.objects.filter(company=company, code=code, is_active=True).first()
    if own is not None:
        return own
    shared = ActivityType.objects.filter(company__isnull=True, code=code, is_active=True).first()
    if shared is not None:
        return shared
    activity_type, _created = ActivityType.objects.get_or_create(
        company=company,
        code=code,
        defaults={"name": "Паём", "is_active": True},
    )
    return activity_type


def _create_crm_activity(request_row: CustomerRequest, *, actor=None):
    """Фаъолияти CRM барои timeline. BEST-EFFORT.

    Нокомии CRM набояд муроҷиати муштариро рад кунад: дархост аллакай сохта
    шудааст ва муштарӣ интизори ҷавоб аст. ``create_activity`` ``atomic``-и
    ХУДРО дорад, бинобар ин истиснои он то savepoint бармегардад ва
    transaction-и беруна солим мемонад.
    """
    from apps.crm.models import CRMHistorySource
    from apps.crm.services_activities import create_activity

    customer = request_row.customer
    try:
        return create_activity(
            company=request_row.company,
            activity_type=resolve_request_activity_type(request_row.company),
            contact=customer.contact,
            subject=f"{request_row.request_number}: {request_row.subject}",
            description=request_row.description,
            priority=request_row.priority,
            source=CRMHistorySource.SYSTEM,
            actor=actor,
            metadata={"channel": "portal", "request_id": str(request_row.pk)},
        )
    except Exception:  # pragma: no cover — қабати CRM best-effort аст
        log.warning(
            "portal_request_crm_activity_failed",
            extra={"request_id": str(request_row.pk)},
        )
        return None


def _record_history(
    request_row: CustomerRequest,
    *,
    from_status: str,
    to_status: str,
    reason: str = "",
    actor=None,
    actor_kind: str = RequestAuthorKind.STAFF,
) -> CustomerRequestStatusHistory:
    return CustomerRequestStatusHistory.objects.create(
        company=request_row.company,
        request=request_row,
        from_status=from_status,
        to_status=to_status,
        reason=reason[:255],
        actor=actor,
        actor_kind=actor_kind,
        created_by=actor,
        updated_by=actor,
    )


def _event_payload(request_row: CustomerRequest) -> dict[str, Any]:
    """Payload-и рӯйдод — ТАНҲО ID ва таснифоти сервер (ниг. ``events.py``)."""
    return {
        "request_id": str(request_row.pk),
        "customer_id": str(request_row.customer_id),
        "status": request_row.status,
        "request_kind": request_row.request_type,
    }


# =============================================================================
# Сохтан
# =============================================================================
def create_request(
    *,
    company,
    customer: CustomerProfile,
    subject: str,
    description: str = "",
    request_type: str = CustomerRequestType.GENERAL,
    priority: str = CustomerRequestPriority.NORMAL,
    property: CustomerProperty | None = None,
    actor=None,
    request: Any = None,
    enforce_rate_limit: bool = True,
) -> CustomerRequest:
    """Дархости нав дар ҳолати ``open`` + паёми аввал + фаъолияти CRM.

    ``enforce_rate_limit`` танҳо барои ҷараёни КОРМАНД хомӯш мешавад: корманд
    аз номи муштарӣ дархост сохта метавонад ва ҳадди худсарпоӣ ба ӯ дахл
    надорад.
    """
    from apps.procurement.models_foundation import DocumentType
    from apps.procurement.services_sequences import allocate_number

    check_tenant(company, customer, label="customer_id")
    check_tenant(company, property, label="property_id")

    if request_type not in CustomerRequestType.values:
        raise err.ValidationError(
            "Навъи дархост номаълум аст.",
            details={"request_type": request_type, "allowed": list(CustomerRequestType.values)},
        )
    if priority not in CustomerRequestPriority.values:
        raise err.ValidationError(
            "Дараҷаи муҳиммии дархост номаълум аст.",
            details={"priority": priority, "allowed": list(CustomerRequestPriority.values)},
        )
    if property is not None and property.customer_id != customer.pk:
        # Cross-customer -> 404, на 403: ҷавоби 403 мавҷудияти объектро
        # тасдиқ мекард (§98, банди 1).
        raise err.CustomerPropertyNotFound(details={"property_id": str(property.pk)})

    clean_subject = plain_text(subject)[:255]
    clean_description = plain_text(description)
    if not clean_subject:
        raise err.ValidationError(
            "Мавзӯи дархост ҳатмист.",
            details=[{"field": "subject", "code": "required", "message": "Мавзӯъро нависед."}],
        )

    if enforce_rate_limit:
        check_rate_limit(customer=customer, priority=priority)

    now = timezone.now()
    with transaction.atomic():
        number = allocate_number(company, DocumentType.CUSTOMER_REQUEST)
        request_row = CustomerRequest.objects.create(
            company=company,
            customer=customer,
            property=property,
            request_number=number,
            request_type=request_type,
            subject=clean_subject,
            description=clean_description,
            priority=priority,
            status=CustomerRequestStatus.OPEN,
            last_message_at=now,
            # Паёми аввал барои КОРМАНД хонданашуда аст; муштарӣ худаш онро
            # навишт, бинобар ин барои ӯ хонданашуда нест.
            unread_for_staff=1,
            unread_for_customer=0,
            created_by=actor,
            updated_by=actor,
        )
        if clean_description:
            CustomerRequestMessage.objects.create(
                company=company,
                request=request_row,
                author_kind=RequestAuthorKind.CUSTOMER,
                author=customer.user,
                body=clean_description,
                read_by_customer_at=now,
                created_by=actor,
                updated_by=actor,
            )
        _record_history(
            request_row,
            from_status="",
            to_status=CustomerRequestStatus.OPEN,
            actor=actor,
            actor_kind=RequestAuthorKind.CUSTOMER,
        )
        activity = _create_crm_activity(request_row, actor=actor)
        if activity is not None:
            request_row.crm_activity_id = activity.pk
            request_row.save(update_fields=["crm_activity_id", "updated_at"])

    audit.record(
        f"{ENTITY_TYPE}.created",
        company=company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=request_row.pk,
        entity_label=str(request_row),
        new_values={
            "request_type": request_type,
            "priority": priority,
            "status": request_row.status,
        },
        severity="notice",
        request=request,
    )
    return request_row


# =============================================================================
# Мукотиба
# =============================================================================
def add_message(
    *,
    request_row: CustomerRequest,
    author_kind: str,
    body: str,
    author=None,
    attachments: list | None = None,
    actor=None,
    request: Any = None,
) -> CustomerRequestMessage:
    """Паёми навро илова мекунад ва ҳисобкунакҳои хонданашударо нав мекунад.

    Ҳар ду ҳисобкунак дар як ``UPDATE``-и қулфшуда навсозӣ мешаванд, вагарна
    ду паёми ҳамзамон як инкрементро гум мекарданд.
    """
    if author_kind not in RequestAuthorKind.values:
        raise err.ValidationError(
            "Навъи муаллифи паём номаълум аст.",
            details={"author_kind": author_kind, "allowed": list(RequestAuthorKind.values)},
        )
    if not request_row.accepts_messages:
        raise err.CustomerRequestTransitionInvalid(
            "Дархости басташуда паёми нав қабул намекунад.",
            details={"status": request_row.status},
        )
    clean_body = plain_text(body)
    if not clean_body:
        raise err.ValidationError(
            "Матни паём холӣ буда наметавонад.",
            details=[{"field": "body", "code": "required", "message": "Матнро нависед."}],
        )

    now = timezone.now()
    with transaction.atomic():
        locked = (
            CustomerRequest.objects.for_company_id(request_row.company_id)
            .order_by()
            .select_for_update()
            .filter(pk=request_row.pk)
            .first()
        )
        if locked is None:  # pragma: no cover — сатр байни хониш нест шуд
            raise err.CustomerRequestNotFound()

        message = CustomerRequestMessage.objects.create(
            company=locked.company,
            request=locked,
            author_kind=author_kind,
            author=author,
            body=clean_body,
            # Муаллиф паёми худро хондашуда мешуморад.
            read_by_customer_at=now if author_kind == RequestAuthorKind.CUSTOMER else None,
            read_by_staff_at=now if author_kind == RequestAuthorKind.STAFF else None,
            created_by=actor,
            updated_by=actor,
        )
        for item in attachments or []:
            check_tenant(locked.company, item, label="file_id")
            CustomerRequestAttachment.objects.create(
                company=locked.company,
                message=message,
                file=item,
                created_by=actor,
                updated_by=actor,
            )

        locked.last_message_at = now
        if author_kind == RequestAuthorKind.CUSTOMER:
            locked.unread_for_staff += 1
        else:
            locked.unread_for_customer += 1
        locked.updated_by = actor
        locked.bump_version()
        locked.save(
            update_fields=[
                "last_message_at",
                "unread_for_staff",
                "unread_for_customer",
                "updated_by",
                "row_version",
                "updated_at",
            ]
        )

        if author_kind == RequestAuthorKind.STAFF:
            payload = _event_payload(locked)
            notifications.broadcast_after_commit(locked.company_id, events.REQUEST_REPLIED, payload)
            notifications.notify_customer(
                customer=locked.customer,
                event=events.REQUEST_REPLIED,
                data=payload,
                dedupe_key=f"{events.REQUEST_REPLIED}:{message.pk}",
            )

    audit.record(
        f"{MESSAGE_ENTITY_TYPE}.created",
        company=request_row.company,
        actor=actor,
        entity_type=MESSAGE_ENTITY_TYPE,
        entity_id=message.pk,
        entity_label=str(message),
        # Матн ба audit НАМЕРАВАД — танҳо кӣ ва кай.
        new_values={"author_kind": author_kind, "request_id": str(request_row.pk)},
        request=request,
    )
    return message


def mark_read(*, request_row: CustomerRequest, side: str, actor=None) -> CustomerRequest:
    """Ҳамаи паёмҳои тарафи МУҚОБИЛро хондашуда мекунад ва ҳисобро сифр.

    ``side`` тарафи ХОНАНДА аст: ``customer`` паёмҳои кормандро мехонад ва
    баръакс.
    """
    if side not in {RequestAuthorKind.CUSTOMER, RequestAuthorKind.STAFF}:
        raise err.ValidationError(
            "Тарафи хониш номаълум аст.",
            details={
                "side": side,
                "allowed": [RequestAuthorKind.CUSTOMER, RequestAuthorKind.STAFF],
            },
        )
    now = timezone.now()
    field = "read_by_customer_at" if side == RequestAuthorKind.CUSTOMER else "read_by_staff_at"
    counter = "unread_for_customer" if side == RequestAuthorKind.CUSTOMER else "unread_for_staff"

    with transaction.atomic():
        locked = (
            CustomerRequest.objects.for_company_id(request_row.company_id)
            .order_by()
            .select_for_update()
            .filter(pk=request_row.pk)
            .first()
        )
        if locked is None:  # pragma: no cover
            raise err.CustomerRequestNotFound()
        CustomerRequestMessage.objects.for_company_id(locked.company_id).filter(
            request=locked, **{f"{field}__isnull": True}
        ).update(**{field: now, "updated_at": now})
        setattr(locked, counter, 0)
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=[counter, "updated_by", "row_version", "updated_at"])
    return locked


# =============================================================================
# Гузариши ҳолат ва таъинот
# =============================================================================
def transition_request(
    *,
    request_row: CustomerRequest,
    to_status: str,
    expected_version: int,
    actor=None,
    actor_kind: str = RequestAuthorKind.STAFF,
    reason: str = "",
    request: Any = None,
) -> CustomerRequest:
    """Ҳолати дархостро тибқи матритса иваз мекунад (зери қулфи сатр).

    Муштарӣ матритсаи ХУДРО дорад (``CUSTOMER_TRANSITIONS``) — вай наметавонад
    дархости худро «ҳалшуда» эълон кунад ва бо ин ҳисоботи SLA-и ширкатро
    таъсир расонад.
    """
    if to_status not in CustomerRequestStatus.values:
        raise err.ValidationError(
            "Ҳолати дархост номаълум аст.",
            details={"to_status": to_status, "allowed": list(CustomerRequestStatus.values)},
        )

    with transaction.atomic():
        locked = lock_and_check(
            CustomerRequest,
            pk=request_row.pk,
            company=request_row.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        from_status = locked.status
        allowed = TRANSITIONS.get(from_status, set())
        if actor_kind == RequestAuthorKind.CUSTOMER:
            allowed = allowed & CUSTOMER_TRANSITIONS.get(from_status, set())
        if to_status not in allowed:
            raise err.CustomerRequestTransitionInvalid(
                details={
                    "from_status": from_status,
                    "to_status": to_status,
                    "allowed": sorted(allowed),
                },
            )
        clean_reason = plain_text(reason)
        if to_status in REASON_REQUIRED_STATUSES and not clean_reason:
            raise err.ValidationError(
                "Барои ин гузариш сабаб ҳатмист.",
                details=[{"field": "reason", "code": "required", "message": "Сабабро нависед."}],
            )

        now = timezone.now()
        updates = ["status", "updated_by", "row_version", "updated_at"]
        locked.status = to_status
        locked.updated_by = actor
        if to_status == CustomerRequestStatus.RESOLVED:
            locked.resolved_at = now
            updates.append("resolved_at")
        if to_status in CLOSED_REQUEST_STATUSES:
            locked.closed_at = now
            updates.append("closed_at")
        locked.bump_version()
        locked.save(update_fields=updates)

        _record_history(
            locked,
            from_status=from_status,
            to_status=to_status,
            reason=clean_reason,
            actor=actor,
            actor_kind=actor_kind,
        )

        if to_status == CustomerRequestStatus.RESOLVED:
            payload = _event_payload(locked)
            notifications.broadcast_after_commit(
                locked.company_id, events.REQUEST_RESOLVED, payload
            )
            notifications.notify_customer(
                customer=locked.customer,
                event=events.REQUEST_RESOLVED,
                data=payload,
                dedupe_key=f"{events.REQUEST_RESOLVED}:{locked.pk}",
            )

    audit.record(
        f"{ENTITY_TYPE}.status_changed",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values={"status": from_status},
        new_values={"status": to_status},
        reason=clean_reason,
        severity="notice",
        request=request,
    )
    return locked


def assign_request(
    *,
    request_row: CustomerRequest,
    assignee,
    expected_version: int,
    actor=None,
    request: Any = None,
) -> CustomerRequest:
    """Масъулро таъин мекунад — ҳатман узви ФАЪОЛи ҳамон ширкат.

    Санҷиш маҳз ин ҷост, на дар serializer: ID-и корбар (бар хилофи объекти
    tenant-owned) дар queryset-и филтршуда «худ ба худ» ноаён намешавад —
    ҳамон дарси ``crm.services_activities._guard_assignee``.
    """
    if assignee is not None:
        from apps.memberships.models import Membership

        is_member = Membership.objects.filter(
            company=request_row.company, user=assignee, status=Membership.Status.ACTIVE
        ).exists()
        if not is_member:
            raise err.ValidationError(
                "Масъул узви фаъоли ин ширкат нест.",
                details={"assigned_to": str(getattr(assignee, "pk", ""))},
            )

    with transaction.atomic():
        locked = lock_and_check(
            CustomerRequest,
            pk=request_row.pk,
            company=request_row.company,
            expected_version=expected_version,
            entity_type=ENTITY_TYPE,
        )
        previous = locked.assigned_to_id
        locked.assigned_to = assignee
        locked.updated_by = actor
        locked.bump_version()
        locked.save(update_fields=["assigned_to", "updated_by", "row_version", "updated_at"])

    audit.record(
        f"{ENTITY_TYPE}.assigned",
        company=locked.company,
        actor=actor,
        entity_type=ENTITY_TYPE,
        entity_id=locked.pk,
        entity_label=str(locked),
        old_values={"assigned_to": str(previous) if previous else None},
        new_values={"assigned_to": str(locked.assigned_to_id) if locked.assigned_to_id else None},
        request=request,
    )
    return locked


__all__ = [
    "CUSTOMER_TRANSITIONS",
    "ENTITY_TYPE",
    "MESSAGE_ENTITY_TYPE",
    "REASON_REQUIRED_STATUSES",
    "TRANSITIONS",
    "add_message",
    "assign_request",
    "check_rate_limit",
    "check_tenant",
    "create_request",
    "daily_limit",
    "mark_read",
    "plain_text",
    "request_queryset",
    "resolve_request_activity_type",
    "transition_request",
    "urgent_daily_limit",
]
