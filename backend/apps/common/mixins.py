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

from typing import TYPE_CHECKING, Any, ClassVar

from django.core.exceptions import ImproperlyConfigured
from django.db.models import Q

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


class ProjectScopedViewSetMixin(_ViewBase):
    """Доираи ЛОИҲА — қабати дуюм, ПАС аз ҷудокунии tenant.

    ``TenantScopedViewSetMixin`` ба саволи «кадом ШИРКАТ» ҷавоб медиҳад. Ин
    mixin ба саволи дуюм ҷавоб медиҳад: «дар дохили ҳамин ширкат кадом
    ЛОИҲАҲО». Ҳарду як хел кор мекунанд — сатр умуман ба queryset намеафтад,
    бинобар ин ҳар ``retrieve``/``update``/``action``-и объекти берун аз
    доира **404** медиҳад, на 403 (қарордоди 06-api/errors.md §14).

    *** ҚАРОРДОД: ҲАР VIEWSET РОҲИ МАЙДОНИ ХУДРО ЭЪЛОН МЕКУНАД ***

    Пешфарз НЕСТ ва ҳеҷ гоҳ набояд бошад: роҳи лоиҳа дар ҳар ҷадвал дигар
    аст (``project_id``, ``budget__project_id``, ``contract__project_id``,
    ``unit__building__project_id``). Пешфарзи «оқилона» дар ҷадвале, ки
    ҳамон майдонро надорад, ба ``FieldError``-и вақти иҷро мебурд ё бадтар —
    ба филтри хомӯшона нодуруст. Аз ин рӯ ``project_scope_field``-и
    эълоннашуда ``ImproperlyConfigured`` мепартояд ҳангоми ПАЙДО шудани
    аввалин дархост, на баъд аз як соли беэътиноӣ::

        class VendorInvoiceViewSet(ProjectScopedViewSetMixin, ...):
            project_scope_field = "project_id"

        class BudgetLineViewSet(ProjectScopedViewSetMixin, ...):
            project_scope_field = "budget__project_id"

    *** ДОМИ ЯКУМ: ``None`` ≠ ``()`` ***

    ``authz.project_scope_ids`` барои корбари умумиширкатӣ ``None`` (бе
    филтр) ва барои корбари БЕ ягон таъинот ``()`` (сифр сатр) медиҳад. Як
    ``if not ids:``-и бепарво ҳарду ҳолатро як хел мегирифт ва тамоми
    ширкатро ба корбари бе лоиҳа мекушод. Барои ҳамин ин ҷо ``is None``-и
    ошкор аст ва худи филтр ба ``authz.project_scope_q`` вогузор мешавад —
    он аз нав навишта НАМЕШАВАД.

    *** ДОМИ ДУЮМ: FK-и ИХТИЁРӢ ***

    ``CostCenter.project``, ``Warehouse.project``, ``Equipment.current_project``
    метавонанд ``NULL`` бошанд ва сатри БЕ лоиҳа умумиширкатист (анбори
    марказӣ, шӯъбаи маъмурӣ). Барои чунин ҷадвал ``project_scope_nullable =
    True`` гузошта мешавад ва шарт ба
    ``Q(<path>__isnull=True) | Q(<field>__in=[…])`` мубаддал мегардад —
    ҳамон намунаи ``apps/executive/services_search.py``.
    """

    #: Роҳи ORM то ID-и лоиҳа. ҲАТМӢ — пешфарз надорад (ниг. docstring).
    project_scope_field: ClassVar[str | None] = None
    #: ``True`` агар FK ихтиёрӣ бошад ва сатри бе лоиҳа умумиширкатӣ бошад.
    project_scope_nullable: ClassVar[bool] = False

    @staticmethod
    def _authz():
        """Import-и дертар: ``apps.permissions`` худаш ба ``apps.common``
        такя мекунад ва import-и сатҳи модул даври import месохт."""
        from apps.permissions.services import authz

        return authz

    def get_project_scope_ids(self) -> tuple[Any, ...] | None:
        """``None`` = тамоми ширкат, ``tuple`` = маҳз ҳамин лоиҳаҳо."""
        return self._authz().project_scope_ids(getattr(self.request, "membership", None))

    def project_scope_condition(self) -> Q | None:
        """Шарти филтр (ё ``None``, агар маҳдудият набошад)."""
        field = type(self).project_scope_field
        if not field:
            raise ImproperlyConfigured(
                f"{type(self).__name__} ProjectScopedViewSetMixin-ро истифода мебарад, "
                "вале `project_scope_field`-ро эълон накардааст."
            )
        ids = self.get_project_scope_ids()
        if ids is None:
            return None
        condition = self._authz().project_scope_q(ids, field)
        if type(self).project_scope_nullable:
            # ``project_id`` -> ``project``; ``warehouse__project_id`` ->
            # ``warehouse__project``. ``__isnull`` маҳз ба ХУДИ алоқа зада
            # мешавад, ҳамон тавре ки ``executive/services_search.py`` мекунад.
            relation = field[:-3] if field.endswith("_id") else field
            condition |= Q(**{f"{relation}__isnull": True})
        return condition

    def get_queryset(self) -> TenantQuerySet:
        queryset = super().get_queryset()
        condition = self.project_scope_condition()
        if condition is None:
            return queryset
        return queryset.filter(condition)


class AuditContextMixin(_ViewBase):
    """Expose the current membership/company to serializers and audit calls."""

    def get_serializer_context(self) -> dict[str, Any]:
        context = super().get_serializer_context()
        context["company"] = getattr(self.request, "company", None)
        context["membership"] = getattr(self.request, "membership", None)
        return context
