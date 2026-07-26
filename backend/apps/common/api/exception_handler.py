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
            ErrorCode.AUTHENTICATION_REQUIRED, str(exc.detail), {"reason": reason}, request_id, 401
        )
    if isinstance(exc, drf_exc.PermissionDenied):
        return _envelope(ErrorCode.PERMISSION_DENIED, str(exc.detail), None, request_id, 403)
    if isinstance(exc, drf_exc.NotFound):
        return _envelope(ErrorCode.NOT_FOUND, "Ёфт нашуд.", None, request_id, 404)
    if isinstance(exc, drf_exc.MethodNotAllowed):
        return _envelope(ErrorCode.METHOD_NOT_ALLOWED, str(exc.detail), None, request_id, 405)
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
    message = response.data.get("detail") if isinstance(response.data, dict) else "Хато."
    return _envelope(code, str(message), None, request_id, status)
