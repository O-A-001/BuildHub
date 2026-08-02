"""Audit recording service. All sensitive-action code paths call ``record``."""

from __future__ import annotations

from typing import Any

from apps.common.context import get_current_context
from apps.common.utils import client_ip, safe_json

from .models import AuditEvent


def _extract_request_meta(request) -> dict:
    if request is None:
        return {}
    # IP ҳамон мантиқи ЯГОНА (ниг. `apps.common.utils.net`): элементи
    # ЧАПТАРИНи `X-Forwarded-For` ҷаълшаванда аст ва audit-и ҷаълӣ аз audit-и
    # набуда бадтар мебуд.
    ip = client_ip(request) or None
    return {
        "ip": ip,
        "user_agent": (request.META.get("HTTP_USER_AGENT") or "")[:400],
        "request_id": getattr(request, "request_id", "") or "",
    }


def record(
    action: str,
    *,
    company=None,
    actor=None,
    membership=None,
    entity_type: str = "",
    entity_id: Any = "",
    entity_label: str = "",
    old_values: Any = None,
    new_values: Any = None,
    reason: str = "",
    category: str = "",
    severity: str = AuditEvent.Severity.INFO,
    source: str = "api",
    request=None,
    metadata: dict | None = None,
) -> AuditEvent:
    """Write an immutable audit event with masked payloads."""
    ctx = get_current_context()
    meta = _extract_request_meta(request)
    actor_role = ""
    if membership is not None:
        actor_role = ",".join(membership.membership_roles.values_list("role__code", flat=True))
    return AuditEvent.objects.create(
        company=company,
        actor=actor,
        membership=membership,
        actor_role=actor_role,
        action=action,
        category=category or (action.split(".")[0] if "." in action else ""),
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id else "",
        entity_label=entity_label,
        old_values=safe_json(old_values) if old_values is not None else None,
        new_values=safe_json(new_values) if new_values is not None else None,
        reason=reason,
        request_id=meta.get("request_id") or (ctx.request_id if ctx else "") or "",
        correlation_id=(ctx.request_id if ctx else "") or "",
        ip=meta.get("ip"),
        user_agent=meta.get("user_agent", ""),
        source=source,
        severity=severity,
        metadata=metadata or {},
    )
