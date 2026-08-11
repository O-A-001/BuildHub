"""Реестри router-и Маркази назорати роҳбарият — ``/api/v1/executive/…``.

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди Phase 5–9: агентҳои домен viewset-ҳояшонро дар ``views_*.py``
эълон мекунанд ва оркестратор МАҲЗ ИН ҶО сабт мекунад — то бархӯрди route дар
ЯК ҷо ошкор шавад, на дар runtime.

ТАРТИБ: роҳҳои СОБИТ (``preferences/``, ``dashboard/``, ``projects/…``,
``kpis/values/``) ҲАТМАН пеш аз ``router.urls`` меистанд — вагарна
``DefaultRouter`` калимаи аввали роҳро ҳамчун ``pk`` мегирад (доми Phase 4/5).

Ду доми мушаххаси ҳамин файл:

* ``kpis/values/`` бояд пеш аз ``ExecutiveKPIViewSet``-и router бошад, зеро
  ``lookup_value_regex="[^/]+"``-и он «values»-ро ҳамчун коди KPI мехонд;
* ``projects/compare/`` бояд пеш аз ``projects/<uuid:project_id>/`` бошад —
  ин ҷо ``uuid`` ҳимоя мекунад, вале тартиб ҳамоно ошкор нигоҳ дошта
  мешавад, то ивази навъи роҳ дар оянда доми хомӯш насозад.

АМНИЯТ: ҳар view-и ин router ``HasPermission`` бо калиди ``"default"``-и
пӯшида дорад ва ``allow_customer_membership`` эълон НАМЕКУНАД — узвияти
муштарӣ ба ин сарҳад роҳ надорад.
"""

from __future__ import annotations

from django.urls import path
from rest_framework.routers import DefaultRouter

from .views_alert import (
    AlertMetricListView,
    ExecutiveAlertRuleViewSet,
    ExecutiveAlertViewSet,
    ExecutiveInboxView,
)
from .views_dashboard import EXECUTIVE_DASHBOARD_URLPATTERNS
from .views_foundation import (
    ExecutiveKPIViewSet,
    ExecutivePreferenceView,
    ExecutiveSavedViewViewSet,
    ExecutiveTargetViewSet,
)
from .views_portfolio import ExecutivePortfolioViewSet, ProjectHealthOverrideView
from .views_reports import EXECUTIVE_REPORT_URLPATTERNS
from .views_risk import ExecutiveRiskViewSet, RiskCategoryViewSet, RiskMatrixView
from .views_sections import EXECUTIVE_SECTION_URLPATTERNS
from .views_trends import EXECUTIVE_TREND_URLPATTERNS

router = DefaultRouter()

# --- реестри KPI (танҳо хониш; ``lookup`` коди нуқтадор аст) -------------------
router.register("kpis", ExecutiveKPIViewSet, basename="executive-kpis")

# --- ҳадафҳои KPI -------------------------------------------------------------
router.register("targets", ExecutiveTargetViewSet, basename="executive-targets")

# --- намудҳои нигоҳдошташуда --------------------------------------------------
router.register("saved-views", ExecutiveSavedViewViewSet, basename="executive-saved-views")

# --- портфели лоиҳаҳо (Phase 10.2) --------------------------------------------
router.register("portfolios", ExecutivePortfolioViewSet, basename="executive-portfolios")

# --- феҳристи хатар (Phase 10.5) ----------------------------------------------
router.register("risk-categories", RiskCategoryViewSet, basename="executive-risk-categories")
router.register("risks", ExecutiveRiskViewSet, basename="executive-risks")

# --- огоҳӣ (Phase 10.6) --------------------------------------------------------
router.register("alert-rules", ExecutiveAlertRuleViewSet, basename="executive-alert-rules")
router.register("alerts", ExecutiveAlertViewSet, basename="executive-alerts")

#: Бекоркунии дастии саломатӣ — ``ViewSet`` бе router: он ``pk``-и худро
#: надорад ва ҳамеша ба ЛОИҲА баста аст (як сатр ба як лоиҳа).
_health_override = ProjectHealthOverrideView.as_view(
    {"get": "retrieve", "put": "update", "delete": "destroy"}
)

urlpatterns = [
    # Роҳҳои СОБИТ — ҲАТМАН пеш аз router.urls (доми DefaultRouter-pk).
    path("preferences/", ExecutivePreferenceView.as_view(), name="executive-preferences"),
    # Бахшҳои 10.7/10.8 ҲАТМАН ПЕШ аз ``EXECUTIVE_DASHBOARD_URLPATTERNS``
    # меистанд. Ҳарду роҳи пурраанд ва бархӯрд надоранд, вале тартиб ошкор
    # нигоҳ дошта мешавад: ``dashboard/`` бо ``dashboard/sales/`` як префикс
    # дорад ва иваз кардани яке аз онҳо ба ``<str:...>`` доми хомӯш месохт.
    *EXECUTIVE_SECTION_URLPATTERNS,
    *EXECUTIVE_DASHBOARD_URLPATTERNS,
    # 10.9 — тренд, ҷустуҷӯ, ҳисобот ва бастаи баррасӣ.
    *EXECUTIVE_TREND_URLPATTERNS,
    *EXECUTIVE_REPORT_URLPATTERNS,
    path(
        "projects/<uuid:project_id>/health-override/",
        _health_override,
        name="executive-health-override",
    ),
    # Матритсаи хатар ва inbox — роҳҳои СОБИТ (§58, §66). Онҳо ҳеҷ ``pk``
    # надоранд ва бо ``router.urls`` бархӯрд намекунанд, вале мувофиқи
    # қарордоди ҳамин файл ҳамоно ПЕШ аз router меистанд.
    path("risk-matrix/", RiskMatrixView.as_view(), name="executive-risk-matrix"),
    path("alert-metrics/", AlertMetricListView.as_view(), name="executive-alert-metrics"),
    path("inbox/", ExecutiveInboxView.as_view(), name="executive-inbox"),
    *router.urls,
]
