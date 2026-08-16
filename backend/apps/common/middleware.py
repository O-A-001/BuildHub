"""Request-ID and tenant middleware.

``RequestIDMiddleware`` assigns/propagates a correlation id and seeds the log
context. ``TenantMiddleware`` performs best-effort tenant resolution for
session-authenticated requests (e.g. the admin) and always clears the tenant
context at the end of the request so nothing leaks between requests.
For JWT/API requests the authoritative resolution happens in the
``HasActiveCompany`` permission (after DRF authentication).
"""

from __future__ import annotations

import logging
import time
import uuid

from .context import TenantContext, clear_current_context, set_current_context

_REQUEST_ID_HEADER = "HTTP_X_REQUEST_ID"

#: Логи дастрасии сохторӣ. Номи алоҳида (на `django.request`) қасдан: он ҷо
#: сатҳ `ERROR` аст ва дархости муваффақ умуман сабт намешавад.
access_log = logging.getLogger("buildhub.access")

#: Ҷойгузини `route` вақте URL ҳал нашуд (404, ё истисно пеш аз resolver).
#: Қимати СОБИТ — роҳи хом ин ҷо гузошта НАМЕШАВАД, вагарна кардиналият
#: беохир мешуд ва идентификатори дарунии роҳ ба лог мебаромад.
_UNRESOLVED_ROUTE = "<unresolved>"


def _valid_uuid(value: str) -> bool:
    try:
        uuid.UUID(str(value))
        return True
    except (ValueError, AttributeError, TypeError):
        return False


def _route_of(request) -> str:
    """ҚОЛАБи URL, на роҳи хом.

    `resolver_match` пас аз ҳалли URL пайдо мешавад ва `route` дар он қолаби
    эъломшуда аст (`api/v1/companies/<uuid:pk>/`). Маҳз ҳамин шакл барои
    ҷамъбаст лозим аст: роҳи хом ҳам идентификатори tenant-ро мебарорад, ҳам
    ҳар дархостро ба гурӯҳи алоҳида табдил медиҳад.
    """
    match = getattr(request, "resolver_match", None)
    route = getattr(match, "route", None) if match is not None else None
    return route or _UNRESOLVED_ROUTE


class RequestIDMiddleware:
    """Идентификатори корреляция + як сатри ДАСТРАСИИ сохторӣ дар ҳар дархост.

    *** ЧАРО САТРИ ДАСТРАСӢ МАҲЗ ИН ҶО ***
    Ин middleware дар `MIDDLEWARE` БЕРУНӢТАРИН аст, яъне ченаки вақт тамоми
    занҷир (auth, tenant, view, serializer) -ро дар бар мегирад. Ҷои дигар
    ҳамеша қисми занҷирро аз ҳисоб мепартофт. Ғайр аз ин, гузоштани он ба
    middleware-и НАВ тағйири `config/settings`-ро талаб мекард — файле, ки
    ин мавҷ соҳиби дигар дорад.

    *** ЧАРО ЛОГ, НА PROMETHEUS ***
    `duration_ms` дар сатри JSON бо ҳамон `request_id` меояд, ки nginx дар
    журнали худ менависад. Яъне «саҳифа суст аст» ба се ченаки МУҚОИСАШАВАНДА
    ҷудо мешавад: `$request_time` (nginx, аз мизоҷ),
    `$upstream_response_time` (шабака + backend) ва `duration_ms` (худи
    Django). Ин ҳамон саволест, ки метрика ҷавоб медод — вале бе вобастагӣ,
    бе endpoint-и нав ва бе хатари кардиналият.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        incoming = request.META.get(_REQUEST_ID_HEADER)
        request_id = incoming if incoming and _valid_uuid(incoming) else str(uuid.uuid4())
        request.request_id = request_id
        token = set_current_context(TenantContext(request_id=request_id, source="request"))
        # `perf_counter` (на `time.time`): танзими соати система набояд
        # давомнокии манфӣ диҳад.
        started = time.perf_counter()
        response = None
        try:
            response = self.get_response(request)
        finally:
            from .context import reset_current_context

            duration_ms = int((time.perf_counter() - started) * 1000)
            # ҚАРЗИ ОШКОР: `company_id`/`user_id` дар ҳамин сатр ҳамеша `null`
            # мебошанд. Сабаб поён шарҳ дода шудааст (`TenantMiddleware`
            # контекстро пештар пок мекунад). Ҳамин ҷо коррелятсия аз рӯи
            # `request_id` меравад; барои буриши tenant-ӣ сатрҳои ДОМЕНИИ
            # ҳамон `request_id` истифода мешаванд — онҳо ҳанӯз дар дохили
            # контекст навишта мешаванд ва `company_id` доранд.
            #
            # `status_code` ҳангоми истиснои коркарднашуда 500 аст: дар он
            # ҳолат `response` вуҷуд надорад, вале дархост барои мизоҷ маҳз
            # 500 меафтад ва сатри лог бояд ҳамонро нишон диҳад.
            try:
                access_log.info(
                    "http_request",
                    extra={
                        # `request_id` ОШКОРО дода мешавад, на аз
                        # `RequestContextFilter`.
                        #
                        # 【НУҚСИ ЧЕНШУДА】`TenantMiddleware` ДОХИЛӢ аст ва
                        # `finally`-и он `clear_current_context()` мекунад.
                        # `finally`-и дохилӣ ҲАМЕША пеш аз берунӣ иҷро
                        # мешавад, яъне то расидани ин сатр контекст аллакай
                        # холӣ буд ва филтр `"request_id": null` медод — маҳз
                        # ҳамон майдоне, ки тамоми ин мавҷ барои он аст.
                        # Санҷида шуд: пеш аз ин сатр логи nginx ID дошт, логи
                        # Django `null`.
                        "request_id": request_id,
                        "event": "http_request",
                        "method": request.method,
                        "route": _route_of(request),
                        "status_code": getattr(response, "status_code", 500),
                        "duration_ms": duration_ms,
                    },
                )
            except Exception:  # pragma: no cover — лог ҳеҷ гоҳ дархостро нашиканад
                pass
            reset_current_context(token)
        response["X-Request-ID"] = request_id
        return response


class TenantMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        request._tenant_resolved = False
        request.company = None
        request.membership = None
        request.branch = None
        request.tenant_context = None

        user = getattr(request, "user", None)
        if user is not None and getattr(user, "is_authenticated", False):
            # Session-authenticated (admin/browsable API): best effort, never 500.
            from . import exceptions as err
            from .tenancy import resolve_request_tenant

            try:
                resolve_request_tenant(request)
            except err.AppError as exc:
                request.tenant_error = exc
        try:
            return self.get_response(request)
        finally:
            clear_current_context()
