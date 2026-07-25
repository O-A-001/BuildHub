"""DRF permission classes enforcing tenant context + RBAC.

These raise ``AppError`` subclasses (rendered by the exception handler with a
stable code) instead of returning False, so clients get precise codes like
``company_required`` / ``membership_inactive`` / ``permission_denied``.
"""

from __future__ import annotations

from rest_framework.permissions import BasePermission

from . import exceptions as err


class IsAuthenticated(BasePermission):
    def has_permission(self, request, view) -> bool:
        if not getattr(request, "user", None) or not request.user.is_authenticated:
            raise err.AuthenticationRequired()
        return True


class HasActiveCompany(BasePermission):
    """Require a resolved, active company + active membership on the request."""

    def has_permission(self, request, view) -> bool:
        if not getattr(request, "user", None) or not request.user.is_authenticated:
            raise err.AuthenticationRequired()
        # Authoritative tenant resolution for API/JWT requests (idempotent).
        from .tenancy import resolve_request_tenant

        resolve_request_tenant(request)
        if getattr(request, "company", None) is None:
            raise err.CompanyRequired()
        membership = getattr(request, "membership", None)
        if membership is None:
            raise err.MembershipRequired()
        if not membership.is_active:
            raise err.MembershipInactive()
        return True


class HasPermission(HasActiveCompany):
    """Resolve the required permission code from the view and check RBAC."""

    def _required_code(self, request, view) -> str | None:
        if hasattr(view, "get_required_permission"):
            return view.get_required_permission(request)
        perms = getattr(view, "required_permissions", None)
        if isinstance(perms, dict):
            return perms.get(getattr(view, "action", None)) or perms.get("default")
        return getattr(view, "required_permission", None)

    def has_permission(self, request, view) -> bool:
        super().has_permission(request, view)
        code = self._required_code(request, view)
        if not code:
            return True
        # Lazy import to avoid apps.common -> apps.permissions import cycle.
        from apps.permissions.services import authz

        if not authz.has_permission(request.membership, code):
            raise err.PermissionDenied(details={"required_permission": code})
        return True
