"""Сарлавҳаи кабинети муштарӣ ва timeline-и корманд (Phase 9.9, §74–§77).

*** ЯК ENDPOINT, НА ҲАФТТО ***

Саҳифаи аввали кабинет ҳафт блок дорад. Агар ҳар блок дархости худро мекард,
кушодани кабинет ҳафт RTT ва ҳафт дарвозаи ҷудогонаи амниятӣ мешуд — ва
маҳз дарвозаи фаромӯшшуда сӯрохи навбатӣ мебуд. Ин ҷо ЯК функсия ҳама чизро
ҷамъ мекунад ва ЯК ҷои санҷиш дорад.

*** §75 — МЕТРИКАИ ДОХИЛӢ ҲЕҶ ГОҲ ***

Ба ҷавоб ТАНҲО калидҳои дар ҳамин модул навишташуда меафтанд. Рӯйхати
ОШКОРИ манъ (``FORBIDDEN_DASHBOARD_KEYS``) на танҳо ҳуҷҷат аст — тести
``test_portal_dashboard`` маҳз ҳамин рӯйхатро дар ҷавоби воқеӣ мегардонад,
бинобар ин илова кардани майдони нави хатарнок тестро мешиканад, на аудити
шашмоҳаро.

Сабаб: маржа, буҷет, хароҷоти сохтмон ва номи таъминкунанда маълумоти
РАҚОБАТИИ ширкатанд. Муштарӣ, ки маржаи 32%-ро мебинад, пагоҳ дар музокирот
онро истифода мебарад; муштарӣ, ки номи пудратчиро мебинад, метавонад
мустақим ба ӯ муроҷиат кунад. Ҳеҷ кадоме аз онҳо ба «ҳолати квартираи ман»
дахл надорад.

*** ЧАРО TIMELINE АЗ ҶАДВАЛҲО, НА АЗ AUDIT ***

``AuditEvent`` сабти ТЕХНИКӢ аст: он ҳар ``PATCH``-и хурдро низ дорад ва
``old_values``/``new_values``-и он метавонад ёддошти дохилиро дар бар гирад.
Timeline-и корманд бошад ҳикояи КОРӢ аст — «шартнома имзо шуд», «пардохт
тасдиқ шуд». Аз ин рӯ он аз худи ҷадвалҳои домен ҷамъ мешавад ва ҳар сатр
ошкоро интихоб мегардад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any, Final

from django.db.models import Sum

from .models_contract import (
    CUSTOMER_VISIBLE_DOCUMENT_VISIBILITIES,
    CustomerContract,
    CustomerContractDocument,
    DocumentVisibility,
)
from .models_customer import CustomerProfile
from .models_handover import ACTIVE_HANDOVER_STATUSES, PropertyHandover
from .models_payment import CustomerPayment, CustomerPaymentStatus
from .models_property import ACTIVE_PROPERTY_STATUSES, CustomerProperty
from .models_request import OPEN_REQUEST_STATUSES, CustomerRequest
from .models_warranty import WarrantyRequest

#: Рӯйхати ОШКОРИ калидҳое, ки дар ҷавоби портал ҲЕҶ ГОҲ намеоянд (§75).
#:
#: Ин рӯйхат қарордоди ИҶРОШАВАНДА аст — ниг. docstring-и модул.
FORBIDDEN_DASHBOARD_KEYS: Final[frozenset[str]] = frozenset(
    {
        "margin",
        "budget",
        "cost",
        "supplier",
        "contractor",
        "worker",
        "internal_note",
        "lead_score",
        "defect",
    }
)

#: Чанд ҳуҷҷати охирин дар сарлавҳа нишон дода мешавад.
RECENT_DOCUMENTS_LIMIT: Final = 5

#: Чанд сатри timeline бармегардад (§77).
TIMELINE_LIMIT: Final = 100

_ZERO = Decimal("0")


# =============================================================================
# Блокҳои сарлавҳа
# =============================================================================
def _property_block(customer: CustomerProfile) -> dict[str, Any]:
    """Объекти АСОСӢ + рӯйхати кӯтоҳи ҳамаи объектҳо.

    «Асосӣ» = аввалин алоқаи фаъол аз рӯи санаи сохт. Муштарӣ метавонад чанд
    квартира дошта бошад ва кабинет бояд ҳамаашро нишон диҳад, вале сарлавҳа
    як объекти пешфарзро мехоҳад.
    """
    links = list(
        CustomerProperty.objects.for_company_id(customer.company_id)
        .select_related("unit", "project")
        .filter(customer=customer, status__in=sorted(ACTIVE_PROPERTY_STATUSES))
        .order_by("created_at")
    )
    rows = [
        {
            "id": link.id,
            "project_name": getattr(link.project, "name", "") or "",
            "unit_number": getattr(link.unit, "number", "") or "",
            "status": link.status,
            "role": link.role,
        }
        for link in links
    ]
    return {"primary": rows[0] if rows else None, "items": rows, "count": len(rows)}


def _finance_block(customer: CustomerProfile) -> dict[str, Any]:
    """Тавозун — ҲАМОН функсияи §42, бе ҳисоби дуюм.

    Дубора навиштани ҷамъбаст ин ҷо маънои ду ҷавоби гуногун ба як савол дошт
    (``/portal/balance/`` ва сарлавҳа).
    """
    from .services_payment import customer_balance

    balance = customer_balance(customer)
    return {
        "currency": balance["currency"],
        "contract_value": balance["contract_value"],
        "paid": balance["paid"],
        "outstanding": balance["outstanding"],
        "overdue": balance["overdue"],
        "next_due_date": balance["next_due_date"],
        "next_due_amount": balance["next_due_amount"],
    }


def _progress_block(customer: CustomerProfile) -> dict[str, Any]:
    """Фоизи НАШРШУДА ва навтарин навсозӣ."""
    from .services_progress import customer_visible_publications

    publication = (
        customer_visible_publications(customer).order_by("-as_of_date", "-published_at").first()
    )
    if publication is None:
        return {"overall_percent": None, "latest_update": None}
    snapshot = publication.published_snapshot or {}
    percent = snapshot.get("building_percent") or snapshot.get("percent")
    return {
        "overall_percent": percent,
        "latest_update": {
            "id": publication.id,
            "title": publication.title,
            "as_of_date": publication.as_of_date,
        },
    }


def _documents_block(customer: CustomerProfile) -> dict[str, Any]:
    """Ҳуҷҷатҳои НАМОЁН + шумораи ҳуҷҷатҳои амалталаб."""
    visible = (
        CustomerContractDocument.objects.for_company_id(customer.company_id)
        .select_related("file")
        .filter(customer=customer, visibility__in=sorted(CUSTOMER_VISIBLE_DOCUMENT_VISIBILITIES))
        .order_by("-created_at")
    )
    recent = [
        {
            "id": row.id,
            "title": row.title,
            "document_type": row.document_type,
            "issued_at": row.issued_at,
            "created_at": row.created_at,
        }
        for row in visible[:RECENT_DOCUMENTS_LIMIT]
    ]
    requires_action = visible.filter(visibility=DocumentVisibility.CUSTOMER_REQUIRED).count()
    return {"recent": recent, "requires_action_count": requires_action}


def _requests_block(customer: CustomerProfile) -> dict[str, Any]:
    queryset = CustomerRequest.objects.for_company_id(customer.company_id).filter(customer=customer)
    unread = queryset.aggregate(total=Sum("unread_for_customer"))["total"] or 0
    return {
        "open_count": queryset.filter(status__in=sorted(OPEN_REQUEST_STATUSES)).count(),
        "unread_count": int(unread),
    }


def _handover_block(customer: CustomerProfile) -> dict[str, Any]:
    """Раванди ФАЪОЛи супоридан (ё ``None``)."""
    from .services_handover import handover_summary

    handover = (
        PropertyHandover.objects.for_company_id(customer.company_id)
        .filter(customer=customer, status__in=sorted(ACTIVE_HANDOVER_STATUSES))
        .order_by("-created_at")
        .first()
    )
    if handover is None:
        return {
            "status": None,
            "readiness": False,
            "appointment": None,
            "blockers_count": 0,
        }
    summary = handover_summary(handover)
    return {
        "id": summary["id"],
        "status": summary["status"],
        "readiness": summary["readiness"],
        "appointment": summary["appointment"],
        "blockers_count": summary["blockers_count"],
    }


def _notifications_block(customer: CustomerProfile) -> dict[str, Any]:
    from apps.notifications.models import Notification

    if customer.user_id is None:
        return {"unread_count": 0}
    count = (
        Notification.objects.for_company_id(customer.company_id)
        .filter(recipient_id=customer.user_id, status=Notification.Status.UNREAD)
        .count()
    )
    return {"unread_count": count}


def build_dashboard(customer: CustomerProfile) -> dict[str, Any]:
    """Сарлавҳаи кабинет — ҳама чиз аз СЕРВЕР (§74).

    Клиент ҳеҷ чиз ҳисоб намекунад: на тавозун, на фоиз, на шумораи
    хонданашуда. Ин на танҳо қулайӣ аст — ҳисоби клиентӣ маънои онро дошт,
    ки барои ҳисоб кардан ба ӯ маълумоти ХОМ додан лозим меомад.
    """
    return {
        "property": _property_block(customer),
        "finance": _finance_block(customer),
        "progress": _progress_block(customer),
        "documents": _documents_block(customer),
        "requests": _requests_block(customer),
        "handover": _handover_block(customer),
        "notifications": _notifications_block(customer),
    }


# =============================================================================
# Timeline-и КОРМАНД (§77)
# =============================================================================
def _stamp(value: Any) -> dt.datetime | None:
    return value if isinstance(value, dt.datetime) else None


def build_customer_timeline(
    customer: CustomerProfile, *, limit: int = TIMELINE_LIMIT
) -> list[dict[str, Any]]:
    """Рӯйдодҳои КОРИИ як муштарӣ, аз навтарин ба кӯҳна.

    Манбаъ — ҷадвалҳои домен, на audit (ниг. docstring-и модул). Ҳар сатр
    ``{kind, at, title, reference, status}`` дорад; ``reference`` рақами
    ҳуҷҷат аст, то корманд онро зуд ёбад.
    """
    company_id = customer.company_id
    rows: list[dict[str, Any]] = []

    for contract in CustomerContract.objects.for_company_id(company_id).filter(customer=customer):
        rows.append(
            {
                "kind": "contract",
                "at": _stamp(contract.created_at),
                "title": "Шартнома",
                "reference": contract.contract_number,
                "status": contract.status,
                "entity_id": contract.id,
            }
        )

    for payment in CustomerPayment.objects.for_company_id(company_id).filter(customer=customer):
        rows.append(
            {
                "kind": "payment",
                "at": _stamp(payment.confirmed_at) or _stamp(payment.created_at),
                "title": (
                    "Пардохт тасдиқ шуд"
                    if payment.status == CustomerPaymentStatus.CONFIRMED
                    else "Пардохт сабт шуд"
                ),
                "reference": payment.payment_number,
                "status": payment.status,
                "entity_id": payment.id,
            }
        )

    for document in CustomerContractDocument.objects.for_company_id(company_id).filter(
        customer=customer
    ):
        rows.append(
            {
                "kind": "document",
                "at": _stamp(document.created_at),
                "title": document.title or "Ҳуҷҷат",
                "reference": document.document_type,
                "status": document.visibility,
                "entity_id": document.id,
            }
        )

    for row in CustomerRequest.objects.for_company_id(company_id).filter(customer=customer):
        rows.append(
            {
                "kind": "request",
                "at": _stamp(row.created_at),
                "title": row.subject,
                "reference": row.request_number,
                "status": row.status,
                "entity_id": row.id,
            }
        )

    for handover in PropertyHandover.objects.for_company_id(company_id).filter(customer=customer):
        rows.append(
            {
                "kind": "handover",
                "at": _stamp(handover.created_at),
                "title": "Супоридани объект",
                "reference": handover.handover_number,
                "status": handover.status,
                "entity_id": handover.id,
            }
        )

    for claim in WarrantyRequest.objects.for_company_id(company_id).filter(customer=customer):
        rows.append(
            {
                "kind": "warranty",
                "at": _stamp(claim.created_at),
                "title": "Даъвои кафолатӣ",
                "reference": claim.request_number,
                "status": claim.status,
                "entity_id": claim.id,
            }
        )

    rows = [row for row in rows if row["at"] is not None]
    rows.sort(key=lambda item: item["at"], reverse=True)
    return rows[:limit]


__all__ = [
    "FORBIDDEN_DASHBOARD_KEYS",
    "RECENT_DOCUMENTS_LIMIT",
    "TIMELINE_LIMIT",
    "build_customer_timeline",
    "build_dashboard",
]
