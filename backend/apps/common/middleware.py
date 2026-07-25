"""Request-ID and tenant middleware.

``RequestIDMiddleware`` assigns/propagates a correlation id and seeds the log
context. ``TenantMiddleware`` performs best-effort tenant resolution for
session-authenticated requests (e.g. the admin) and always clears the tenant
context at the end of the request so nothing leaks between requests.
For JWT/API requests the authoritative resolution happens in the
``HasActiveCompany`` permission (after DRF authentication).
"""

from __future__ import annotations

import uuid

from .context import TenantContext, clear_current_context, set_current_context

_REQUEST_ID_HEADER = "HTTP_X_REQUEST_ID"


def _valid_uuid(value: str) -> bool:
    try:
        uuid.UUID(str(value))
        return True
    except (ValueError, AttributeError, TypeError):
        return False


class RequestIDMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        incoming = request.META.get(_REQUEST_ID_HEADER)
        request_id = incoming if incoming and _valid_uuid(incoming) else str(uuid.uuid4())
        request.request_id = request_id
        token = set_current_context(TenantContext(request_id=request_id, source="request"))
        try:
            response = self.get_response(request)
        finally:
            from .context import reset_current_context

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
