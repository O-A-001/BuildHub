"""Management Inbox (Phase 10.6, §66, §67, §68, §132).

*** ЧАРО INBOX ЯК ENDPOINT АСТ, ВАЛЕ СЕ МАНБАЪ ДОРАД ***

Роҳбар субҳ ЯК рӯйхат мехоҳад: «чӣ кор бояд кунам». Он рӯйхат аз се ҷои
гуногун меояд — огоҳии система, хатари феҳрист ва ҳуҷҷати интизори имзои ӯ.
Маҷбур кардани UI ба се дархост маънои се ҳолати боркунӣ ва се тартиби
гуногунро дошт.

*** §66 — «ТАСДИҚҲОИ ИНТИЗОРИИ МАН» МУҲАРРИКИ НАВ НЕСТ ***

Ҳеҷ мантиқи тасдиқ ин ҷо ТАКРОР НАМЕШАВАД. Функсияи оммавии
``apps.procurement.services_approvals.pending_approvals_for(membership)``
даъват мешавад — маҳз ҳамон файле, ки ``advance_chain`` дар он аст ва
``_membership_matches_step``-и private дар он зиндагӣ мекунад. Агар қоидаи
навбат рӯзе иваз шавад, inbox ҳамроҳи он иваз мешавад.

*** §132 — ҲЕҶ БАНДИ «МУРДА» ***

Ҳар банди inbox ``source_link`` дорад: ``{type, id, url}``. Роҳи frontend аз
``SOURCE_URL_TEMPLATES`` меояд — ЯК ҷадвал, на сатрҳои пароканда дар се
сервис. Навъи ношинос ``url=""`` мегирад ва ин дар тест ошкор мешавад, на
дар браузери корбар.

*** ЧАРО ``resolved`` ТИРЕЗА ДОРАД ***

Бахши «ҳалшуда» бо мурури вақт беохир калон мешавад. Он ба ``RESOLVED_
WINDOW_DAYS`` рӯзи охир маҳдуд аст: inbox рӯйхати КОР аст, на бойгонӣ —
таърихи пурра дар ``GET /executive/alerts/?status=resolved`` мемонад.
"""

from __future__ import annotations

import datetime as dt
from typing import Any, Final

from django.db.models import Q
from django.utils import timezone

from .models_alert import OPEN_ALERT_STATUSES, AlertSeverity, AlertStatus, ExecutiveAlert
from .models_risk import OPEN_RISK_STATUSES, ProjectRisk, RiskLevel
from .services_alert import alert_queryset
from .services_risk import risk_queryset

__all__ = [
    "INBOX_SECTIONS",
    "MAX_SECTION_ITEMS",
    "RESOLVED_WINDOW_DAYS",
    "SOURCE_URL_TEMPLATES",
    "inbox",
    "source_link",
]

#: Бахшҳои §66 бо тартиби НАМОИШ. Тартиб қарордоди оммавист: frontend аз
#: ҳамин рӯйхат бахшҳоро месозад ва ҳеҷ бахш ҳеҷ гоҳ нопадид намешавад
#: (холӣ мешавад, вале ҳаст) — ҳамон қарори ``health_counts``.
INBOX_SECTIONS: Final[tuple[str, ...]] = (
    "critical",
    "due_today",
    "overdue",
    "awaiting_my_decision",
    "acknowledged",
    "resolved",
)

#: Ҳадди ҳар бахш. Рӯйхати 500-бандӣ ҳеҷ кас намехонад ва ҷавобро вазнин
#: мекунад (ҳамон ``MAX_ACTION_ITEMS``-и мизи корӣ).
MAX_SECTION_ITEMS: Final = 50

#: Тирезаи бахши «ҳалшуда» — ниг. docstring-и модул.
RESOLVED_WINDOW_DAYS: Final = 7

#: §132 — навъи объект → роҳи frontend. ЯК ҷадвал барои тамоми Марказ.
SOURCE_URL_TEMPLATES: Final[dict[str, str]] = {
    "project": "/executive/projects/{id}",
    "risk": "/executive/risks/{id}",
    "alert": "/executive/alerts/{id}",
    "purchase_request": "/procurement/requests/{id}",
    "purchase_order": "/procurement/orders/{id}",
    "project_budget": "/finance/budgets/{id}",
    "estimate": "/finance/estimates/{id}",
    "project_contract": "/finance/contracts/{id}",
    "vendor_invoice": "/finance/invoices/{id}",
    "change_order": "/finance/change-orders/{id}",
}


def source_link(source_type: str, source_id: Any) -> dict[str, str]:
    """``{type, id, url}``. Навъи ношинос ``url=""`` мегирад — на истиснои сахт.

    Истиснои сахт маънои онро дошт, ки як огоҳии кӯҳна тамоми inbox-и
    роҳбарро мешикаст. Ба ҷои он банд бо ``url`` -и холӣ меояд ва тести
    §132 онро ошкор мекунад.
    """
    template = SOURCE_URL_TEMPLATES.get(source_type or "", "")
    identifier = "" if source_id is None else str(source_id)
    return {
        "type": source_type or "",
        "id": identifier,
        "url": template.format(id=identifier) if template and identifier else "",
    }


# =============================================================================
# Бандҳо
# =============================================================================
def _alert_item(alert: ExecutiveAlert) -> dict[str, Any]:
    return {
        "kind": "alert",
        "id": str(alert.pk),
        "title_key": alert.title_key,
        "severity": alert.severity,
        "category": alert.category,
        "status": alert.status,
        "project_id": str(alert.project_id) if alert.project_id else None,
        "due_date": None,
        "occurrence_count": alert.occurrence_count,
        "ready_for_review": alert.ready_for_review,
        "last_seen_at": alert.last_seen_at,
        # §132 — банд ҳамеша ба объекти ВОҚЕӢ мебарад. Агар огоҳӣ манбаъ
        # надошта бошад, ба худи он мебарад: «ҳеҷ ҷо» ҳеҷ гоҳ ҷавоб нест.
        "source_link": (
            source_link(alert.source_type, alert.source_id)
            if alert.source_type and alert.source_id
            else source_link("alert", alert.pk)
        ),
    }


def _risk_item(risk: ProjectRisk) -> dict[str, Any]:
    return {
        "kind": "risk",
        "id": str(risk.pk),
        "title_key": "executive.risk.item",
        "severity": risk.level,
        "category": str(risk.category_id),
        "status": risk.status,
        "project_id": str(risk.project_id) if risk.project_id else None,
        "due_date": risk.due_date,
        "exposure": risk.exposure,
        "source_link": source_link("risk", risk.pk),
    }


def _approval_item(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "kind": "approval",
        "id": row["source_id"],
        "title_key": f"executive.inbox.approval.{row['document_type']}",
        "severity": AlertSeverity.WARNING,
        "category": "compliance",
        "status": row["status"],
        "project_id": row["project_id"],
        "due_date": None,
        "number": row["number"],
        "amount": row["amount"],
        "currency": row["currency"],
        "step_sequence": row["step_sequence"],
        "source_link": {
            "type": row["source_type"],
            "id": row["source_id"],
            # URL аз худи ``pending_approvals_for`` меояд — реестри ҳуҷҷат
            # он ҷост ва ду ҷадвали роҳ ногузир аз ҳам ҷудо мешуданд.
            "url": row["url"],
        },
    }


# =============================================================================
# Дарвоза
# =============================================================================
def inbox(
    company,
    *,
    membership,
    scope_ids: tuple[Any, ...] | None,
    include_restricted: bool,
    now: dt.datetime | None = None,
) -> dict[str, Any]:
    """``GET /executive/inbox/`` — шаш бахши §66.

    ЧОР пурсиш барои тамоми ҷавоб (огоҳиҳои зинда, огоҳиҳои ҳалшуда,
    хатарҳои кушода, супоришҳои ман) + пурсишҳои ``pending_approvals_for``.
    Ҳеҷ пурсиш дар дохили давр аз рӯи банд нест.
    """
    from apps.procurement.services_approvals import pending_approvals_for

    moment = now or timezone.now()
    today = timezone.localtime(moment).date()
    user_id = getattr(getattr(membership, "user", None), "pk", None)

    alerts = list(
        alert_queryset(company, scope_ids=scope_ids)
        .filter(status__in=OPEN_ALERT_STATUSES)
        .order_by("-severity", "-last_seen_at")[: MAX_SECTION_ITEMS * 4]
    )
    resolved = list(
        alert_queryset(company, scope_ids=scope_ids)
        .filter(
            status=AlertStatus.RESOLVED,
            resolved_at__gte=moment - dt.timedelta(days=RESOLVED_WINDOW_DAYS),
        )
        .order_by("-resolved_at")[:MAX_SECTION_ITEMS]
    )
    risks = list(
        risk_queryset(company, scope_ids=scope_ids, include_restricted=include_restricted)
        .filter(status__in=OPEN_RISK_STATUSES)
        .filter(Q(level=RiskLevel.CRITICAL) | Q(due_date__isnull=False))
        .order_by("due_date", "-exposure")[: MAX_SECTION_ITEMS * 4]
    )
    assigned_alert_ids: set[Any] = set()
    if user_id is not None:
        from .models_alert import ExecutiveAlertAssignment

        assigned_alert_ids = set(
            ExecutiveAlertAssignment.objects.for_company(company)
            .filter(user_id=user_id, alert__status__in=OPEN_ALERT_STATUSES)
            .values_list("alert_id", flat=True)
        )

    critical = [_alert_item(alert) for alert in alerts if alert.severity == AlertSeverity.CRITICAL]
    critical += [_risk_item(risk) for risk in risks if risk.level == RiskLevel.CRITICAL]

    due_today = [
        _risk_item(risk) for risk in risks if risk.due_date is not None and risk.due_date == today
    ]
    overdue = [
        _risk_item(risk) for risk in risks if risk.due_date is not None and risk.due_date < today
    ]

    awaiting = [_approval_item(row) for row in pending_approvals_for(membership)]
    awaiting += [_alert_item(alert) for alert in alerts if alert.pk in assigned_alert_ids]

    acknowledged = [
        _alert_item(alert)
        for alert in alerts
        if alert.status in (AlertStatus.ACKNOWLEDGED, AlertStatus.IN_PROGRESS)
    ]

    sections = {
        "critical": critical[:MAX_SECTION_ITEMS],
        "due_today": due_today[:MAX_SECTION_ITEMS],
        "overdue": overdue[:MAX_SECTION_ITEMS],
        "awaiting_my_decision": awaiting[:MAX_SECTION_ITEMS],
        "acknowledged": acknowledged[:MAX_SECTION_ITEMS],
        "resolved": [_alert_item(alert) for alert in resolved][:MAX_SECTION_ITEMS],
    }
    return {
        "generated_at": moment,
        "counts": {name: len(sections[name]) for name in INBOX_SECTIONS},
        "sections": sections,
    }
