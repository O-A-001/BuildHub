"""Реестри router-и Маркази назорати роҳбарият — ``/api/v1/executive/…``.

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди Phase 5–9: агентҳои домен viewset-ҳояшонро дар ``views_*.py``
эълон мекунанд ва оркестратор МАҲЗ ИН ҶО сабт мекунад — то бархӯрди route дар
ЯК ҷо ошкор шавад, на дар runtime.

ТАРТИБ: роҳҳои СОБИТ (``preferences/``) ҲАТМАН пеш аз ``router.urls``
меистанд — вагарна ``DefaultRouter`` калимаи аввали роҳро ҳамчун ``pk``
мегирад (доми Phase 4/5).

АМНИЯТ: ҳар view-и ин router ``HasPermission`` бо калиди ``"default"``-и
пӯшида дорад ва ``allow_customer_membership`` эълон НАМЕКУНАД — узвияти
муштарӣ ба ин сарҳад роҳ надорад.
"""

from __future__ import annotations

from django.urls import path
from rest_framework.routers import DefaultRouter

from .views_foundation import (
    ExecutiveKPIViewSet,
    ExecutivePreferenceView,
    ExecutiveSavedViewViewSet,
    ExecutiveTargetViewSet,
)

router = DefaultRouter()

# --- реестри KPI (танҳо хониш; ``lookup`` коди нуқтадор аст) -------------------
router.register("kpis", ExecutiveKPIViewSet, basename="executive-kpis")

# --- ҳадафҳои KPI -------------------------------------------------------------
router.register("targets", ExecutiveTargetViewSet, basename="executive-targets")

# --- намудҳои нигоҳдошташуда --------------------------------------------------
router.register("saved-views", ExecutiveSavedViewViewSet, basename="executive-saved-views")

urlpatterns = [
    # Роҳи СОБИТ — ҲАТМАН пеш аз router.urls (доми DefaultRouter-pk).
    path("preferences/", ExecutivePreferenceView.as_view(), name="executive-preferences"),
    *router.urls,
]
