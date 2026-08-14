"""Дарвозаи ЯГОНАИ қарори тасдиқ барои ҷараёнҳои беруни ``procurement``.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД (ва чаро дар он МАНТИҚ НЕСТ) ***

Қоидаи «кӣ метавонад қарор диҳад» дар лоиҳа ЯК ҷо зиндагӣ мекунад —
``apps.procurement.services_approvals.ensure_decision_guards``: узвияти ФАЪОЛ,
ҲАМ-tenant будан ва манъи ХУД-ТАСДИҚ бо истиснои ошкори
``ProcurementSettings.self_approval_allowed``. Ҳар нусхаи дуюми ин қоида
ногузир аз аслаш ҷудо мешуд ва яке аз санҷишҳоро гум мекард — маҳз ҳамин
ҳодиса дар ҳуҷҷати сохтмон, шартномаи муштарӣ ва ҳуҷҷати корманд рӯй дода
буд (се ҷараёни худсохт, ҳеҷ дарвоза).

Бинобар ин ин ҷо **мантиқ нест**: функсия танҳо узвиятро меёбад ва идораро
ба ҳамон муҳаррики марказӣ медиҳад. Ҳеҷ санҷиши нав, ҳеҷ танзимоти нав, ҳеҷ
коди хатои нав — то UI барои як ҳодиса ду паём нагирад.

*** ЧАРО ДАЪВАТИ МУСТАҚИМ, НА КӮЧОНИДАНИ МУҲАРРИК ***

Мантиқро ба ``apps/common`` кӯчонидан маънои таҳрири
``services_approvals``-ро дошт — файле, ки PR/PO/GRN/Supplier ва Маркази
назорат ба он такя мекунанд. Даъвати мустақим ҳамон натиҷаро бе ламси
муҳаррики кории тасдиқ медиҳад ва вобастагӣ (``construction``/``portal``/
``workforce`` → ``procurement``) аллакай дар лоиҳа мавҷуд аст
(``services_sequences``, ``models_foundation.DocumentType``).

*** ЧАРО IMPORT-и ТАНБАЛ ***

``apps.common`` поёнтарин қабат аст ва ҳеҷ апп-и домениро дар сатҳи модул
import карда наметавонад — вагарна ҳар апп тавассути ``common`` ба
``procurement`` баста мешуд ва даври import месохт.
"""

from __future__ import annotations

from typing import Any

from . import exceptions as err

__all__ = ["ensure_decision_guards", "resolve_approver_membership"]


def resolve_approver_membership(company: Any, user: Any) -> Any:
    """Узвияти қароргиранда дар ҳамон ширкат; набудан = убури сарҳади tenant.

    ``TenantMismatch`` (403) мебарояд, на ``PermissionDenied``: корбаре, ки
    дар ин ширкат умуман узвият надорад, «иҷозат кам» надорад — ӯ берун аз
    сарҳади tenant аст. Ҳамон коде, ки муҳаррики марказӣ барои узвияти
    ширкати дигар медиҳад.
    """
    from apps.memberships.models import Membership

    if user is None:
        raise err.ValidationError(
            "Қарори тасдиқ бе корбари муайян сабт намешавад.",
            details={"reason": "approver_required"},
        )
    membership = (
        Membership.objects.filter(company=company, user=user).select_related("company").first()
    )
    if membership is None:
        raise err.TenantMismatch(details={"entity": "membership", "user_id": str(user.pk)})
    return membership


def ensure_decision_guards(
    document: Any, *, membership: Any = None, actor: Any = None, company: Any = None
) -> None:
    """Ҳамон дарвозаи қарори ``procurement``, вале барои сервисҳои ``actor``-дор.

    ``document`` бояд се атрибути муҳаррикро дошта бошад: ``company_id``,
    ``created_by_id`` ва ``pk`` (ҳамаи меросбарони ``InventoryModel`` доранд).

    Ё ``membership`` дода мешавад (сервисҳое, ки онро аллакай доранд —
    ``workforce``), ё ``actor`` (сервисҳое, ки танҳо корбар доранд —
    ``construction``/``portal``); дар ҳолати дуюм узвият аз рӯи
    ``company`` (ё ``document.company``) ёфта мешавад.
    """
    from apps.procurement.services_approvals import ensure_decision_guards as _engine

    if membership is None:
        membership = resolve_approver_membership(company or document.company, actor)
    _engine(document, membership)
