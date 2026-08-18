"""Reusable, value-adding view mixins (no over-abstraction).

``TenantScopedViewSetMixin`` scopes the queryset to ``request.company``, which is
the single most important isolation control at the API layer
(08-security/tenant-isolation-security.md).

*** КАФОЛАТ ЧӢ ҲАСТ ВА ЧӢ НЕСТ ***

Ин mixin кафолати МУТЛАҚ намедиҳад, ки «ҳар queryset ``.for_company()``
мегирад»: зерсинф метавонад ``get_queryset``-ро БЕ ``super()`` бознависӣ кунад
ва он гоҳ на ``.for_company()`` иҷро мешавад, на гарди ``CompanyRequired``.
Ин дар лоиҳа ҚАСДАН истифода мешавад — барои моделҳое, ки ``TenantOwnedModel``
НЕСТАНД ва сатри ҶАҲОНИИ муштарак доранд (``company__isnull=True``):
``UnitTypeViewSet``, ``UnitFeatureDefinitionViewSet``. Онҳо ба ҷои
``.for_company()`` шарти ошкори ``Q(company__isnull=True) | Q(company=company)``
мегузоранд ва ``company is None``-ро ХУДАШОН рад мекунанд.

Кафолати воқеӣ ҳамин аст: ҳар зерсинфи ин mixin ё ``super().get_queryset()``-ро
даъват мекунад, ё дар allowlist-и ошкори ``tests/test_tenant_scope_contract.py``
номбар аст ва он тест талаб мекунад, ки роҳи алтернативӣ ҳам ба ширкат маҳдуд
бошад ва ҳам ``company is None``-ро рад кунад.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from . import exceptions as err
from .protocols import GenericViewProtocol

if TYPE_CHECKING:
    from .models import TenantQuerySet

    # Дар runtime синфи асосӣ ``object`` мемонад — protocol танҳо ба type
    # checker мегӯяд, ки mixin ҳатман бо viewset якҷоя истифода мешавад.
    _ViewBase = GenericViewProtocol
else:
    _ViewBase = object


class TenantScopedViewSetMixin(_ViewBase):
    """Scope the queryset to ``request.company`` for tenant-owned models.

    The base ``queryset`` on the view MUST be unscoped (``Model.objects.all()``);
    this mixin applies ``.for_company(company)`` on every request. A cross-tenant
    object therefore never appears in the queryset -> lookups return 404
    (06-api/errors.md §14), not 403.

    A subclass that overrides ``get_queryset`` without ``super()`` opts out of
    this and must enforce the scope itself — see the module docstring.
    """

    def get_queryset(self) -> TenantQuerySet:
        queryset = super().get_queryset()
        company = getattr(self.request, "company", None)
        if company is None:
            raise err.CompanyRequired()
        return queryset.for_company(company)

    def perform_create(self, serializer: Any) -> None:
        serializer.save(company=self.request.company)


class AuditContextMixin(_ViewBase):
    """Expose the current membership/company to serializers and audit calls."""

    def get_serializer_context(self) -> dict[str, Any]:
        context = super().get_serializer_context()
        context["company"] = getattr(self.request, "company", None)
        context["membership"] = getattr(self.request, "membership", None)
        return context
