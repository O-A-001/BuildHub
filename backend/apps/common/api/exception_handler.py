"""Custom DRF exception handler producing the unified error envelope.

Envelope (06-api/errors.md §5): ``{"error": {code, message, details, request_id}}``.
``validation_error.details`` is an ARRAY of ``{field, code, message, params?}``.
"""

from __future__ import annotations

import logging
from typing import Any

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import exceptions as drf_exc
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

from ..context import get_current_request_id
from ..exceptions import AppError
from .errors import DEFAULT_HTTP_STATUS, ErrorCode

log = logging.getLogger("buildhub.api")


def _request_id(context: dict) -> str:
    request = context.get("request") if context else None
    rid = getattr(request, "request_id", None) or get_current_request_id()
    return str(rid) if rid else ""


def _envelope(code: str, message: str, details: Any, request_id: str, status: int) -> Response:
    resp = Response(
        {"error": {"code": code, "message": message, "details": details, "request_id": request_id}},
        status=status,
    )
    if request_id:
        resp["X-Request-ID"] = request_id
    return resp


def _flatten_drf_validation(data: Any, prefix: str = "") -> list[dict]:
    """Turn DRF's nested {field: [msgs]} into the array shape of §7.1."""
    out: list[dict] = []
    if isinstance(data, dict):
        for field, val in data.items():
            path = f"{prefix}{field}" if not prefix else f"{prefix}.{field}"
            out.extend(_flatten_drf_validation(val, path))
    elif isinstance(data, list):
        # a list of messages for `prefix`, or nested serializer errors
        if all(not isinstance(x, (dict, list)) for x in data):
            for msg in data:
                code = getattr(msg, "code", None) or "invalid"
                out.append(
                    {"field": prefix or "non_field_errors", "code": code, "message": str(msg)}
                )
        else:
            for idx, item in enumerate(data):
                out.extend(_flatten_drf_validation(item, f"{prefix}[{idx}]"))
    else:
        code = getattr(data, "code", None) or "invalid"
        out.append({"field": prefix or "non_field_errors", "code": code, "message": str(data)})
    return out


def _detail_text(detail: Any, fallback: str) -> str:
    """``exc.detail``-и DRF ба САТР — вале танҳо агар он воқеан сатр бошад.

    *** ЧАРО ``str(exc.detail)`` ХАТАРНОК АСТ ***

    ``exc.detail`` на ҳамеша сатр аст. ``rest_framework_simplejwt`` -и
    ``InvalidToken`` (вориси ``AuthenticationFailed``) ``dict``-и УГНЕЗДАШУДА
    мегузорад, ва ``str()``-и кӯр сохти дохилии Python-ро ба ҷавоби ОММАВИИ
    API мебаровард:

        "message": "{'detail': ErrorDetail(string='Given token not valid for
         any token type', code='token_not_valid'), 'code': ErrorDetail(...),
         'messages': [{'token_class': ErrorDetail(string='AccessToken', ...)"

    Ду зарар: (а) номи синф, номи майдонҳо ва сохти истиснои китобхона ба
    мизоҷи беруна ошкор мешаванд; (б) frontend дар қабати
    ``errorMessage(locale, code, fallback)`` маҳз ҳамин сатрро ҳамчун
    ``fallback`` ба ЭКРАН мебарорад, агар коди мазкур калиди тарҷума надошта
    бошад.

    ``ErrorDetail``-и DRF вориси ``str`` аст, бинобар ин ҳолати МУҚАРРАРӢ (як
    ҷумлаи тайёр) ҳамон тавр мегузарад — ин муҳофиз танҳо ҳолати ``dict``/
    ``list``-ро мебандад ва ба ҷои он матни устувори домен мегузорад.
    ``code``-и ҷавоб канонӣ мемонад ва frontend матни хонданиро маҳз аз он
    мегирад.
    """
    return detail if isinstance(detail, str) else fallback


def buildhub_exception_handler(exc: Exception, context: dict) -> Response:
    request_id = _request_id(context)

    # 1. Our own AppError — carries a stable code/status/details already.
    if isinstance(exc, AppError):
        if exc.http_status >= 500:
            log.error("app_error", extra={"event": exc.code})
        return _envelope(exc.code, exc.message, exc.details, request_id, exc.http_status)

    # 2. Normalise a few Django-level exceptions DRF would 500 on.
    if isinstance(exc, Http404):
        return _envelope(ErrorCode.NOT_FOUND, "Ёфт нашуд.", None, request_id, 404)
    if isinstance(exc, DjangoPermissionDenied):
        return _envelope(ErrorCode.PERMISSION_DENIED, "Иҷозат дода нашуд.", None, request_id, 403)
    if isinstance(exc, DjangoValidationError):
        details = [
            {"field": "non_field_errors", "code": "invalid", "message": m} for m in exc.messages
        ]
        return _envelope(
            ErrorCode.VALIDATION_ERROR, "Маълумот нодуруст аст.", details, request_id, 400
        )

    # 3. Delegate to DRF, then reshape.
    response = drf_exception_handler(exc, context)
    if response is None:
        log.exception("unhandled_exception", extra={"event": "internal_error"})
        return _envelope(ErrorCode.INTERNAL_ERROR, "Хатои дохилӣ.", None, request_id, 500)

    status = response.status_code
    if isinstance(exc, drf_exc.ValidationError):
        details = _flatten_drf_validation(response.data)
        return _envelope(
            ErrorCode.VALIDATION_ERROR,
            "Маълумоти воридшуда нодуруст аст.",
            details,
            request_id,
            400,
        )
    if isinstance(exc, (drf_exc.NotAuthenticated, drf_exc.AuthenticationFailed)):
        reason = "token_expired" if "expired" in str(exc).lower() else "token_invalid"
        return _envelope(
            ErrorCode.AUTHENTICATION_REQUIRED,
            _detail_text(exc.detail, "Аутентификатсия лозим аст."),
            {"reason": reason},
            request_id,
            401,
        )
    if isinstance(exc, drf_exc.PermissionDenied):
        return _envelope(
            ErrorCode.PERMISSION_DENIED,
            _detail_text(exc.detail, "Иҷозат дода нашуд."),
            None,
            request_id,
            403,
        )
    if isinstance(exc, drf_exc.NotFound):
        return _envelope(ErrorCode.NOT_FOUND, "Ёфт нашуд.", None, request_id, 404)
    if isinstance(exc, drf_exc.MethodNotAllowed):
        return _envelope(
            ErrorCode.METHOD_NOT_ALLOWED,
            _detail_text(exc.detail, "Ин амал дастгирӣ намешавад."),
            None,
            request_id,
            405,
        )
    if isinstance(exc, drf_exc.Throttled):
        # Stub-и DRF майдони ``wait``-ро эълон намекунад, вале ``Throttled``
        # онро дар ``__init__`` ҳамеша мегузорад — нокифоягии stub-и тарафи сеюм.
        wait: float | None = exc.wait  # type: ignore[attr-defined]
        throttle_details = {"retry_after": int(wait) if wait else None}
        resp = _envelope(
            ErrorCode.RATE_LIMITED, "Аз ҳад зиёд дархост.", throttle_details, request_id, 429
        )
        if wait:
            resp["Retry-After"] = str(int(wait))
        return resp

    # Fallback: map status → generic code.
    code = next(
        (c for c, s in DEFAULT_HTTP_STATUS.items() if s == status), ErrorCode.INTERNAL_ERROR
    )
    # ``detail`` ҳамеша САТР нест ва ``str()``-и кӯр сохти дохилиро мебарорад.
    #
    # ``rest_framework_simplejwt.exceptions.InvalidToken`` ``detail``-и
    # УГНЕЗДАШУДА месозад, ва сатри пешина маҳз ҳамонро айнан чоп мекард:
    #
    #     "message": "{'detail': ErrorDetail(string='Given token not valid for
    #      any token type', code='token_not_valid'), 'code': ErrorDetail(...),
    #      'messages': [{'token_class': ErrorDetail(string='AccessToken', ...)"
    #
    # Яъне номи синфи Python, номи майдонҳои дохилӣ ва сохти истиснои китобхона
    # ба ҷавоби ОММАВИИ API мерафтанд. Ин ду хатар дорад: (а) сатре, ки ҳеҷ
    # калиди тарҷума надорад, дар қабати `errorMessage(locale, code, fallback)`
    # -и frontend маҳз ҳамчун ``fallback`` ба ЭКРАН мебарояд; (б) сохти дохилии
    # китобхона ба мизоҷи беруна ошкор мешавад (§PII/бехатарӣ).
    #
    # ``code`` аз status аллакай КАНОНӢ аст ва frontend матнро маҳз аз он
    # мегирад (``error.<code>``), бинобар ин гум шудани ин сатр ба корбар ҳеҷ
    # чиз намебозад — вай ҳеҷ гоҳ матни хонданиро надошт.
    detail = response.data.get("detail") if isinstance(response.data, dict) else None
    message = detail if isinstance(detail, str) else "Хато."
    return _envelope(code, message, None, request_id, status)
