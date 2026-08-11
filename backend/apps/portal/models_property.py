"""Алоқаи муштарӣ ↔ объект (Phase 9.2).

*** ЧАРО ЯК МОДЕЛ, НА СЕТО ***

Тарҳи аввалия се модел пешбинӣ мекард: ``CustomerProperty`` (эгадорӣ),
``CustomerPurchase`` (муомила) ва ``CustomerBookingLink`` (пайванд ба банди
Phase 3). Ҳар се як сатрро тавсиф мекарданд — «фалон муштарӣ ба фалон
квартира чӣ муносибат дорад» — ва ҳар се ҳамон ҷуфти ``(customer, unit)``-ро
калид мегирифтанд. Натиҷа: се ҷои ҳақиқат ва се ҷои race.

Бинобар ин ЯК модел мемонад ва пайванди Phase 3 ҳамчун ду FK-и ИХТИЁРӢ
(``reservation``, ``opportunity``) дар худи ҳамон сатр меистад. Муомила
(шартнома, қист, пардохт) дар мавҷҳои 9.3+ моделҳои ХУДРО мегирад ва ба
ҳамин сатр FK хоҳад дошт — вале такрори эгадорӣ намекунад.

*** ИНВАРИАНТ ***

Як ``(customer, unit)`` танҳо ЯК алоқаи ФАЪОЛ дорад (``cancelled`` фаъол
ҳисоб намешавад) — партиал unique дар сатҳи БАЗА, на танҳо дар Python:
ду дархости ҳамзамони «алоқа сохтан» дар сатҳи Python ҳарду «холӣ» мебинанд.
Ҳамзамон ЧАНД ҳамхаридор ба ЯК unit ИҶОЗАТ аст (constraint ``customer``-ро
низ дар бар мегирад), ва таърихи бекоршуда ҳамеша нигоҳ дошта мешавад.
"""

from __future__ import annotations

from django.db import models

from apps.common.domain import InventoryModel

from .models_customer import CustomerProfile

__all__ = [
    "ACTIVE_PROPERTY_STATUSES",
    "CustomerProperty",
    "PropertyLinkStatus",
    "PropertyRole",
]


class PropertyRole(models.TextChoices):
    """Нақши муштарӣ нисбат ба объект."""

    BUYER = "buyer", "Buyer"
    CO_BUYER = "co_buyer", "Co-buyer"
    AUTHORIZED_PERSON = "authorized_person", "Authorized person"
    FUTURE_OWNER = "future_owner", "Future owner"


class PropertyLinkStatus(models.TextChoices):
    """Ҳолати алоқа — аз банд то супоридан."""

    RESERVED = "reserved", "Reserved"
    CONTRACT_PENDING = "contract_pending", "Contract pending"
    CONTRACTED = "contracted", "Contracted"
    ACTIVE = "active", "Active"
    HANDOVER_PENDING = "handover_pending", "Handover pending"
    HANDED_OVER = "handed_over", "Handed over"
    CANCELLED = "cancelled", "Cancelled"


#: Ҳолатҳое, ки алоқаро ФАЪОЛ мешуморанд (яъне unit-ро барои ҳамин муштарӣ
#: банд мекунанд). Танҳо ``cancelled`` берун мемонад — ҳамон мантиқи
#: ``ACTIVE_RESERVATION_STATUSES``-и Phase 3.
ACTIVE_PROPERTY_STATUSES: frozenset[str] = frozenset(
    set(PropertyLinkStatus.values) - {PropertyLinkStatus.CANCELLED}
)


class CustomerProperty(InventoryModel):
    """Пайванди муштарӣ ба объекти мушаххас."""

    Role = PropertyRole
    Status = PropertyLinkStatus

    customer = models.ForeignKey(
        CustomerProfile, on_delete=models.CASCADE, related_name="properties"
    )
    #: ``PROTECT``: объекте, ки муштарӣ дорад, ҳеҷ гоҳ хомӯшона нест намешавад.
    unit = models.ForeignKey(
        "properties.Unit", on_delete=models.PROTECT, related_name="customer_links"
    )
    #: Денормализатсия аз ``unit.project`` — портал ва мизи корӣ ҳамеша аз рӯи
    #: лоиҳа филтр мекунанд ва JOIN-и иловагӣ ба ҳар дархост арзон нест.
    project = models.ForeignKey(
        "projects.Project", on_delete=models.PROTECT, related_name="customer_properties"
    )
    reservation = models.ForeignKey(
        "reservations.Reservation",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="customer_properties",
    )
    opportunity = models.ForeignKey(
        "crm.Opportunity",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="customer_properties",
    )
    role = models.CharField(max_length=24, choices=PropertyRole.choices, default=PropertyRole.BUYER)
    status = models.CharField(
        max_length=24, choices=PropertyLinkStatus.choices, default=PropertyLinkStatus.RESERVED
    )
    #: Ҳиссаи моликият барои ҳамхаридорон (0..100). Холӣ = 100% ё номуайян.
    share_percent = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    cancel_reason = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        db_table = "portal_customer_property"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["customer", "unit"],
                condition=models.Q(deleted_at__isnull=True)
                & ~models.Q(status=PropertyLinkStatus.CANCELLED),
                name="uq_customer_property_active",
            ),
            models.CheckConstraint(
                condition=models.Q(share_percent__isnull=True)
                | (models.Q(share_percent__gte=0) & models.Q(share_percent__lte=100)),
                name="ck_customer_property_share_range",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"]),
            models.Index(fields=["company", "unit"]),
            models.Index(fields=["company", "project"]),
            models.Index(fields=["customer", "status"]),
        ]

    def __str__(self) -> str:
        # БЕ PII — танҳо ID-ҳо ва ҳолат.
        return f"customer-property:{self.customer_id}:{self.unit_id}:{self.status}"

    @property
    def is_active_link(self) -> bool:
        return self.status in ACTIVE_PROPERTY_STATUSES and not self.is_deleted
