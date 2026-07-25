"""Reusable, value-adding view mixins (no over-abstraction).

``TenantScopedViewSetMixin`` guarantees every queryset is company-scoped, which
is the single most important isolation control at the API layer
(08-security/tenant-isolation-security.md).
"""

from __future__ import annotations

from . import exceptions as err


class TenantScopedViewSetMixin:
    """Scope the queryset to ``request.company`` for tenant-owned models.

    The base ``queryset`` on the view MUST be unscoped (``Model.objects.all()``);
    this mixin applies ``.for_company(company)`` on every request. A cross-tenant
    object therefore never appears in the queryset -> lookups return 404
    (06-api/errors.md §14), not 403.
    """

    def get_queryset(self):
        queryset = super().get_queryset()
        company = getattr(self.request, "company", None)
        if company is None:
            raise err.CompanyRequired()
        return queryset.for_company(company)

    def perform_create(self, serializer):
        serializer.save(company=self.request.company)


class AuditContextMixin:
    """Expose the current membership/company to serializers and audit calls."""

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context["company"] = getattr(self.request, "company", None)
        context["membership"] = getattr(self.request, "membership", None)
        return context
