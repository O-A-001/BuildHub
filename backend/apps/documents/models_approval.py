"""Делегатсияи ҳуқуқи ТАСДИҚ (Phase 13, W1-A).

*** КАДОМ ХОЛИГОҲРО ИН МОДЕЛ МЕПӮШАД ***

То ин лаҳза дар лоиҳа ягон роҳи «ивазкунандаи тасдиқкунанда» ВУҶУД НАДОШТ.
Занҷири тасдиқ ба қадами мушаххас (``ApprovalStep.approver_user``/
``approver_role``) баста аст, бинобар ин рухсатии як директор тамоми ҷараёни
хариди ширкатро мебаст: ҳуҷҷат дар ``submitted`` мемонд, то ӯ баргардад. Роҳи
ягонаи «ҳал»-и он дар амалия иваз кардани СИЁСАТ буд — яъне тағйири доимии
қоидаи тасдиқ барои як ҳафтаи рухсатӣ.

``ApprovalDelegation`` маҳз ҳамин холигоҳро мебандад: сатри МУВАҚҚАТӢ, ки
мегӯяд «дар ин тиреза супоришҳои ман ба фалонӣ мераванд».

*** ЧАРО ҲАРДУ САНА ҲАТМӢ АСТ ***

Делегатсияи БЕОХИР ҳамон эскалатсияи имтиёзест, ки Phase 12 дар калидҳои API
баст (``ApiKey.expires_at``): сатре, ки ҳеҷ гоҳ намемирад, пас аз шаш моҳ ҳеҷ
кас дар хотир надорад ва аудит намепурсад. Бинобар ин ``starts_at``/``ends_at``
ҳарду ҳатмӣ мебошанд ва давомнокӣ бо ``services_delegation.MAX_DELEGATION_DAYS``
маҳдуд аст.

*** ЧАРО ``document_types`` РӮЙХАТИ JSON АСТ, НА FK ***

Навъҳои супориши тасдиқ аз СЕ вокабуляри гуногун меоянд (муҳаррики марказии
``ApprovalDocumentType``, ``ConstructionDocumentApproval`` ва
``CustomerContractApproval``) ва рӯйхати ягонаи онҳо дар КОД зиндагӣ мекунад —
``apps/documents/services_inbox.py::inbox_kinds()``. Ҷадвали луғат ҳамон рӯйхатро
дучанд мекард ва ҳар мавҷ мигратсияи маълумот талаб мекард. Рӯйхати ХОЛӢ маънои
«ҳамаи навъҳо»-ро дорад; ҳар коди номаълум дар сервис 422 мегирад, бинобар ин
JSON-и «озод» ба база намеафтад.

*** ЧАРО ДУ МАҲДУДИЯТИ CHECK ***

``delegator != delegate`` ва ``ends_at > starts_at`` дар сервис низ санҷида
мешаванд (бо коди хатои хондашаванда), вале маҳдудияти база ҳимояи ОХИРин аст:
``loaddata``, ``bulk_create``-и мигратсия ва shell-и маъмур аз қабати сервис
намегузаранд.
"""

from __future__ import annotations

from typing import Any

from django.conf import settings
from django.db import models
from django.utils import timezone

from apps.common.models import TenantOwnedModel, VersionedModel

__all__ = ["ApprovalDelegation"]


class ApprovalDelegation(TenantOwnedModel, VersionedModel):
    """«Дар ин тиреза супоришҳои тасдиқи ман ба фалонӣ мераванд»."""

    #: Соҳиби АСЛИИ ҳуқуқи қарор. Ҳамеша ``Membership``, на ``User``: ҳуқуқи
    #: тасдиқ ба УЗВИЯТ дар ширкати мушаххас тааллуқ дорад, ва як корбар
    #: метавонад дар ду ширкат ду маҷмӯи тамоман гуногуни нақшҳо дошта бошад.
    delegator = models.ForeignKey(
        "memberships.Membership",
        on_delete=models.CASCADE,
        related_name="approval_delegations_given",
    )
    #: Касе, ки ба ҷои делегатор қарор мегирад.
    delegate = models.ForeignKey(
        "memberships.Membership",
        on_delete=models.CASCADE,
        related_name="approval_delegations_received",
    )

    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()

    #: Кодҳои навъи супориш (``services_inbox.inbox_kinds()``). ХОЛӢ = ҳама.
    document_types = models.JSONField(default=list, blank=True)
    #: Матни ОЗОДи корбар («ба рухсатӣ меравам»). Ба payload-и рӯйдод НАМЕРАВАД —
    #: ниг. ``events.ALLOWED_PAYLOAD_KEYS``.
    reason = models.TextField(blank=True, default="")

    #: Бекоркунии ПЕШ АЗ МӮҲЛАТ. Сатр soft-delete НАМЕШАВАД: делегатсияи
    #: бекоршуда далели аудит аст ва бояд дар рӯйхати таърих намоён монад.
    is_active = models.BooleanField(default=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    revoked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        db_table = "documents_approval_delegation"
        ordering = ["-starts_at", "-created_at"]
        indexes = [
            # Пурсиши ГАРМТАРИН: «кадом делегатсияҳо ҲОЗИР ба ман кор мекунанд».
            # Он дар ҳар даъвати ``pending_approvals_for`` меравад.
            models.Index(
                fields=["company", "delegate", "is_active", "starts_at", "ends_at"],
                name="ix_apprdeleg_delegate_win",
            ),
            models.Index(
                fields=["company", "delegator", "is_active"],
                name="ix_apprdeleg_delegator",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(ends_at__gt=models.F("starts_at")),
                name="ck_apprdeleg_window_forward",
            ),
            models.CheckConstraint(
                condition=~models.Q(delegator=models.F("delegate")),
                name="ck_apprdeleg_not_self",
            ),
        ]

    def __str__(self) -> str:
        # БЕ ном ва БЕ ``reason`` — ин сатр ба audit ва log меравад.
        return f"delegation:{self.delegator_id}->{self.delegate_id}"

    # -------------------------------------------------------------------------
    # Ҳолат
    # -------------------------------------------------------------------------
    def is_live(self, at: Any = None) -> bool:
        """Оё делегатсия дар лаҳзаи ``at`` ВОҚЕАН амал мекунад.

        Танҳо тирезаи ФАЪОЛ: делегатсияи гузашта ва ояндаро ҳеҷ ҷои код
        «наздик» ҳисоб намекунад — ним соат пеш аз оғоз он ҳанӯз ҳуқуқ намедиҳад.
        """
        moment = at or timezone.now()
        return (
            self.is_active
            and self.revoked_at is None
            and self.deleted_at is None
            and self.starts_at <= moment < self.ends_at
        )

    def covers(self, kind: str) -> bool:
        """Оё ин делегатсия навъи супориши ``kind``-ро дар бар мегирад."""
        types = self.document_types or []
        return not types or kind in types
