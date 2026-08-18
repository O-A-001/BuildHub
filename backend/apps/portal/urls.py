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
роҳ НАДОРАД — ин ду тарафи як дарвоза аст.

Истиснои ошкор СЕ роҳ аст ва ҳамаи онҳо дар ``views_portal_auth`` ҷойгиранд —
ҳар секаш ``AllowAny`` мебошанд, зеро ҳанӯз ҳеҷ узвият вуҷуд надорад:

* ``auth/login/`` — ``PortalLoginView``, дарвозаи се-зина дар худи view;
* ``auth/activate/`` — ``PortalActivateView``, токени даъватнома;
* ``auth/refresh/`` — ``PortalRefreshView``, ``authentication_classes = []``
  ва ``AllowAny``; ҷои санҷиш cookie-и refresh + CSRF-и портал аст
  (``cookies.enforce_portal_csrf``), на дарвозаи DRF.

``auth/logout/`` ва ``me/`` истисно НЕСТАНД — онҳо ``IsCustomerMembership``
доранд. Ҳар роҳи нави ``AllowAny`` бояд ҳамин рӯйхатро дароз кунад.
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
from .views_portal_billing import (
    PortalBalanceViewSet,
    PortalContractViewSet,
    PortalDocumentViewSet,
    PortalInstallmentViewSet,
    PortalPaymentProofViewSet,
    PortalPaymentViewSet,
)
from .views_portal_branding import PortalBrandingView, PortalChannelListView
from .views_portal_dashboard import PortalDashboardViewSet
from .views_portal_handover import PortalHandoverViewSet, PortalWarrantyRequestViewSet
from .views_portal_progress import PortalProgressViewSet
from .views_portal_property import PortalPropertyViewSet
from .views_portal_request import PortalNotificationViewSet, PortalRequestViewSet
from .views_portal_upload import PortalUploadViewSet

router = DefaultRouter()

# --- 9.2: объектҳои ман -------------------------------------------------------
router.register("properties", PortalPropertyViewSet, basename="portal-properties")

# --- 9.3: шартномаҳо ва ҳуҷҷатҳо ---------------------------------------------
router.register("contracts", PortalContractViewSet, basename="portal-contracts")
router.register("documents", PortalDocumentViewSet, basename="portal-documents")

# --- 9.4: қистҳо --------------------------------------------------------------
router.register("installments", PortalInstallmentViewSet, basename="portal-installments")

# --- 9.5: пардохтҳо, тавозун ва далелҳо --------------------------------------
# ``balance`` префикси СОБИТ аст ва ҳеҷ ``pk`` надорад: он ҳамеша тавозуни
# ХУДИ дархосткунандаро медиҳад (ID-и муштарӣ дар роҳ маъно надорад ва танҳо
# роҳи кӯшиши хондани тавозуни каси дигар мешуд).
router.register("balance", PortalBalanceViewSet, basename="portal-balance")
router.register("payments", PortalPaymentViewSet, basename="portal-payments")
router.register("payment-proofs", PortalPaymentProofViewSet, basename="portal-payment-proofs")

# --- 9.6: пешрафти сохтмон ----------------------------------------------------
router.register("progress", PortalProgressViewSet, basename="portal-progress")

# --- 9.7: дархостҳо ва огоҳиномаҳо -------------------------------------------
# ``notifications`` action-и собити ``unread-count``/``read-all`` дорад ва онҳо
# ``detail=False``-анд, бинобар ин DefaultRouter худаш онҳоро ПЕШ аз route-и
# ``{pk}`` мегузорад — доми Phase 4 ин ҷо такрор намешавад.
router.register("requests", PortalRequestViewSet, basename="portal-requests")
router.register("notifications", PortalNotificationViewSet, basename="portal-notifications")

# --- 9.8: боркунии файл аз портал (ислоҳи 1) ---------------------------------
# ``uploads`` ҳеҷ ``{pk}`` надорад — ҳарду action ``detail=False``-анд ва
# DefaultRouter онҳоро ҳамчун роҳи собит месозад.
router.register("uploads", PortalUploadViewSet, basename="portal-uploads")

# --- 9.8: супоридан ва кафолат -----------------------------------------------
router.register("handover", PortalHandoverViewSet, basename="portal-handover")
router.register("warranty", PortalWarrantyRequestViewSet, basename="portal-warranty")

# --- 9.9: сарлавҳаи кабинет ---------------------------------------------------
# ``dashboard`` низ ``pk`` надорад: он ҳамеша маълумоти ХУДИ дархосткунандаро
# медиҳад (ҳамон қарори ``balance``).
router.register("dashboard", PortalDashboardViewSet, basename="portal-dashboard")

urlpatterns = [
    # Роҳҳои СОБИТ — ҲАТМАН пеш аз router.urls (доми DefaultRouter-pk).
    path("auth/login/", PortalLoginView.as_view(), name="portal-auth-login"),
    path("auth/activate/", PortalActivateView.as_view(), name="portal-auth-activate"),
    path("auth/refresh/", PortalRefreshView.as_view(), name="portal-auth-refresh"),
    path("auth/logout/", PortalLogoutView.as_view(), name="portal-auth-logout"),
    path("me/", PortalMeView.as_view(), name="portal-me"),
    # --- 16: брендинги ширкат ва реестри канал -------------------------------
    # Ҳарду ``pk`` надоранд ва ба ҳеҷ модели портал вобаста нестанд, бинобар
    # ин ҳарду роҳи СОБИТанд, на префикси router.
    #
    # *** ЧАРО ``channels/``, НА ``notifications/channels/`` ***
    # Номи дуюм бо кабинети корманд (``/api/v1/notifications/channels/``)
    # ҳамшакл мешуд, вале он ЗЕРИ префикси router-и ``notifications`` меафтод
    # ва танҳо аз ҳисоби тартиби ҳамин рӯйхат кор мекард — маҳз ҳамон доми
    # ``pk``-и Phase 4/5, ки аввалин тағйири тартиб хомӯшона мешиканад.
    # Каталоги каналҳо ба рӯйхати огоҳиномаҳои муштарӣ ҳеҷ рабте надорад
    # (вай ба НАСБ тааллуқ дорад), бинобар ин зери он ҷой гирифтанаш танҳо
    # шабоҳати зоҳирӣ мебуд.
    path("branding/", PortalBrandingView.as_view(), name="portal-branding"),
    path("channels/", PortalChannelListView.as_view(), name="portal-channels"),
    *router.urls,
]
