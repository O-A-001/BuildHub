"""Root URL configuration — mounts API v1 and OpenAPI schema/docs."""

from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularRedocView,
    SpectacularSwaggerView,
)

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/", include("apps.common.api.urls_v1")),
    # Public API-и вебсайти оммавӣ — бе auth, сарҳади ҷудогона аз API-и дохилӣ.
    path("api/public/v1/", include("apps.public_site.urls_public")),
    # Phase 12 — API-и БЕРУНИИ интегратсияҳо (аутентификатсия бо калиди API).
    #
    # 【ЧАРО ПРЕФИКСИ НАВ】``/api/ext/v1/`` бо ҳеҷ префикси мавҷуда бархӯрд
    # намекунад ва марзи қарордодро дар ХУДИ URL намоён мекунад: ``/api/v1/``
    # қарордоди мизи кории МОСТ ва бо ҳар мавҷ иваз мешавад, ``/api/ext/v1/``
    # бошад қарордоди ОММАВӢ бо мизоҷони бегона аст. Ниг.
    # ``apps/integrations/views_ext.py``.
    path("api/ext/v1/", include("apps.integrations.urls_ext")),
    # OpenAPI schema + docs
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path(
        "api/docs/",
        SpectacularSwaggerView.as_view(url_name="schema"),
        name="swagger-ui",
    ),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
]

# *** ЧАРО `api/health/`-и dev БАРДОШТА ШУД (Phase 18.1) ***
#
# Ин сатр ҲАМОН `apps.health.urls`-ро васл мекард, ки аллакай дар
# `api/v1/health/` васл шудааст (`apps/common/api/urls_v1.py`). Он на танҳо
# такрори бефоида буд, балки зараровар:
#
# 1. Номҳои URL (`health-live`, `health-ready`) ДУ бор сабт мешуданд ва
#    `reverse()` ҳамеша сабти ОХИРИНро мегирад. Яъне дар `DEBUG=True` ҳар
#    `reverse("health-ready")` ба роҳи dev ишора мекард, ва ҳамон код дар
#    истеҳсол роҳи дигарро медод — фарқи ХОМӮШИ рафтор байни ду муҳит.
# 2. `SECURE_REDIRECT_EXEMPT`-и `production.py` танҳо `^api/v1/health/`-ро
#    истисно мекунад, пас роҳи дуюм дар истеҳсол ба ҳар ҳол ба 301 меафтод.
#
# Роҳи ҲАҚИҚӢ ва ЯГОНАИ health — `api/v1/health/{live,ready}/`; healthcheck-и
# контейнер маҳз ҳамонро мезанад.
