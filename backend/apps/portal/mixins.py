"""Mixin-и ЭГАДОРИИ портал — сарҳади асосии Phase 9.

*** ЯГОНА ҚОИДА ***

Муштарӣ ҳеҷ иҷозати RBAC надорад (``ROLE_TEMPLATES["customer"]`` қасдан
холист). Тамоми дастрасии ӯ бо ЭГАДОРӢ ҳал мешавад ва маҳз ин mixin онро
татбиқ мекунад: ҳар queryset ҳам ба ``company``, ҳам ба ``CustomerProfile``-и
дархосткунанда маҳдуд мешавад.

*** ЧАРО 404, НА 403 ***

Объекти муштарии ДИГАР умуман ба queryset намеояд, бинобар ин
``get_object()`` ``Http404`` медиҳад. Ҷавоби 403 худи МАВҶУДИЯТи объектро
тасдиқ мекард — яъне як муштарӣ метавонист бо санҷиши UUID-ҳо фаҳмад, ки
кадом объектҳо фурӯхта шудаанд. Ҳамон қоидаи cross-tenant-и Phase 1.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import TYPE_CHECKING, Any

from apps.common import exceptions as err
from apps.common.permissions_drf import IsCustomerMembership
from apps.common.protocols import GenericViewProtocol

from .models_customer import ACTIVE_PORTAL_STATUSES, CustomerProfile

if TYPE_CHECKING:
    from rest_framework.permissions import _PermissionClass

    _ViewBase = GenericViewProtocol
else:
    _ViewBase = object

#: Атрибути дархост бо профили ҳалшуда — кэши як дархост.
REQUEST_ATTR = "customer_profile"


def resolve_customer_profile(request) -> CustomerProfile:
    """``CustomerProfile``-и дархосткунандаро аз (ширкат, корбар) ҳал мекунад.

    Натиҷа дар худи ``request`` кэш мешавад: як дархост метавонад serializer,
    queryset ва audit-ро дошта бошад ва ҳар се ҳамин профилро мехоҳанд.
    """
    cached = getattr(request, REQUEST_ATTR, None)
    if cached is not None:
        return cached

    company = getattr(request, "company", None)
    if company is None:
        raise err.CompanyRequired()

    profile = (
        CustomerProfile.objects.for_company(company)
        .select_related("contact", "preference")
        .filter(user=getattr(request, "user", None))
        .first()
    )
    if profile is None or profile.portal_status not in ACTIVE_PORTAL_STATUSES:
        # Ҳамон коди хато барои «профил нест» ва «портал баста» — вагарна
        # ҷавоб мегуфт, ки корбар профил дорад ё не.
        raise err.CustomerPortalDisabled()

    setattr(request, REQUEST_ATTR, profile)
    return profile


class CustomerScopedViewSetMixin(_ViewBase):
    """Queryset-ро ҳам ба tenant, ҳам ба худи муштарӣ маҳдуд мекунад."""

    #: Дарвозаи ду-тарафа: корманд ба портал роҳ надорад.
    #:
    #: Аннотатсия АЙНАН ҳамон навъи ``APIView.permission_classes``-и stub аст:
    #: бе он mypy эъломияи mixin ва эъломияи ``APIView``-ро дар MRO-и viewset
    #: ҳамчун бархӯрд мешуморад.
    permission_classes: Sequence[_PermissionClass] = [IsCustomerMembership]
    #: Истиснои ошкор аз дарвозаи ``member_type``-и ``HasActiveCompany``.
    allow_customer_membership = True
    #: Номи майдони FK ба ``CustomerProfile`` дар модели ҷорӣ. Viewset-и
    #: зинҷири дуюм (масалан пардохт → шартнома → муштарӣ) метавонад роҳи
    #: худро диҳад: ``customer_field = "contract__customer"``.
    customer_field: str = "customer"

    @property
    def customer_profile(self) -> CustomerProfile:
        return resolve_customer_profile(self.request)

    def get_customer_profile(self) -> CustomerProfile:
        return resolve_customer_profile(self.request)

    def get_queryset(self):
        queryset = super().get_queryset()
        company = getattr(self.request, "company", None)
        if company is None:
            raise err.CompanyRequired()
        profile = self.get_customer_profile()
        # ҲАР ДУ филтр ҳатмист: ``for_company`` изолятсияи tenant, филтри
        # дуюм — эгадорӣ. Яке аз онҳо танҳо нисфи ҳимоя аст.
        return queryset.for_company(company).filter(**{self.customer_field: profile})

    def get_serializer_context(self) -> dict[str, Any]:
        context = super().get_serializer_context()
        context["company"] = getattr(self.request, "company", None)
        context["customer"] = self.get_customer_profile()
        return context
