"""Реестри router-и портали МУШТАРӢ — ``/api/v1/portal/…`` (Phase 9).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди Phase 5–8: агентҳои домен viewset-ҳояшонро дар ``views_*.py``
эълон мекунанд ва оркестратор МАҲЗ ИН ҶО сабт мекунад — то бархӯрди route дар
ЯК ҷо ошкор шавад, на дар runtime.

ТАРТИБ: роҳҳои СОБИТ (``auth/…``, ``me/`` ва ғ.) ҲАТМАН пеш аз
``router.urls`` меистанд — вагарна ``DefaultRouter`` калимаи аввали роҳро
ҳамчун ``pk`` мегирад (доми Phase 4/5).

АМНИЯТ: ҲАР view-и ин router бояд ``IsCustomerMembership``-ро истифода барад
(ниг. ``apps/common/permissions_drf.py``). Корманди оддӣ ба портали муштарӣ
роҳ НАДОРАД — ин ду тарафи як дарвоза аст. Истиснои ягона роҳҳои
``auth/login/`` ва ``auth/activate/``-и БЕ auth-анд, ки худашон дарвозаи
се-зинаро иҷро мекунанд (ниг. ``views_portal_auth``).
"""

from __future__ import annotations

from django.urls import path
from rest_framework.routers import DefaultRouter

from .views_portal_auth import (
    PortalActivateView,
    PortalLoginView,
    PortalLogoutView,
    PortalMeView,
    PortalRefreshView,
)
from .views_portal_property import PortalPropertyViewSet

router = DefaultRouter()

# --- 9.2: объектҳои ман -------------------------------------------------------
router.register("properties", PortalPropertyViewSet, basename="portal-properties")

urlpatterns = [
    # Роҳҳои СОБИТ — ҲАТМАН пеш аз router.urls (доми DefaultRouter-pk).
    path("auth/login/", PortalLoginView.as_view(), name="portal-auth-login"),
    path("auth/activate/", PortalActivateView.as_view(), name="portal-auth-activate"),
    path("auth/refresh/", PortalRefreshView.as_view(), name="portal-auth-refresh"),
    path("auth/logout/", PortalLogoutView.as_view(), name="portal-auth-logout"),
    path("me/", PortalMeView.as_view(), name="portal-me"),
    *router.urls,
]
