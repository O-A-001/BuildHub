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


def _column_length(name: str) -> int:
    """Дарозии сутунро аз ХУДИ модел мегирад.

    ``_meta.get_field`` иттиҳодияеро бармегардонад, ки дар он ``ForeignObjectRel``
    ва ``GenericForeignKey`` ``max_length`` НАДОРАНД. Ин ҷо ҳамаи номҳо
    ``CharField``-анд, вале назораткунандаи навъҳо инро дида наметавонад —
    бинобар ин санҷиш ошкор аст ва ҳангоми ба навъи дигар табдил ёфтани
    майдон ХАТОГИИ БАЛАНД медиҳад, на буриши хомӯш ба қимати тасодуфӣ.
    """
    length = getattr(AuditEvent._meta.get_field(name), "max_length", None)
    if not isinstance(length, int):
        raise TypeError(f"AuditEvent.{name} ҳадди дарозӣ надорад")
    return length


#: Ҳадди дарозии майдонҳои матнии `AuditEvent`, ки аз ХУДИ модел гирифта
#: мешавад — то рақами сахтнавишта ҳангоми тағйири миграция кӯҳна нашавад.
_MAX_LENGTHS: dict[str, int] = {
    name: _column_length(name)
    for name in ("action", "category", "entity_type", "entity_id", "entity_label", "actor_role")
}


def _fit(field: str, value: str) -> str:
    """Матнро ба ҳадди сутун мебурад.

    *** ЧАРО БУРИДАН, НА ГУЗОШТАНИ ХОМ ***

    `audit.record` аз ҳар роҳи ҳассос даъват мешавад ва ҳеҷ даъваткунанда
    дарозии ниҳоии тамғаро кафолат дода наметавонад: он аз маълумоти воқеӣ
    сохта мешавад. Ҳар сатри аз ҳад дароз `DataError: value too long` медиҳад,
    ки ТАМОМИ транзаксияро мекушад — яъне на танҳо сабти аудит гум мешавад,
    балки худи амали корбар низ бо 500 меафтад.

    Ин назариявӣ нест. `POST /api/v1/platform/plans/reorder/` маҳз ҳамин тавр
    меафтод: `services_plans.reorder_plans` ҳамаи кодҳои планро бо вергул
    мепайваст ва дар каталоги 19-планӣ 284 аломат мешуд (ҳад 255). Оператор
    ба ҷои тартиби нав «Хатои дохилӣ» мегирифт.

    Аудит набояд ҳеҷ гоҳ сабаби нокомии амал бошад. Маълумоти пурра дар
    `old_values`/`new_values`/`metadata` (JSON, бе ҳад) мемонад; ин ҷо танҳо
    тамғаи хондание бурида мешавад ва буридан бо `…` намоён мемонад.
    """
    limit = _MAX_LENGTHS.get(field)
    if limit is None or len(value) <= limit:
        return value
    return value[: limit - 1] + "…"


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
        actor_role = _fit(
            "actor_role",
            ",".join(membership.membership_roles.values_list("role__code", flat=True)),
        )
    return AuditEvent.objects.create(
        company=company,
        actor=actor,
        membership=membership,
        actor_role=actor_role,
        action=_fit("action", action),
        category=_fit("category", category or (action.split(".")[0] if "." in action else "")),
        entity_type=_fit("entity_type", entity_type),
        entity_id=_fit("entity_id", str(entity_id) if entity_id else ""),
        entity_label=_fit("entity_label", entity_label),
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
