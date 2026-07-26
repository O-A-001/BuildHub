"""Router-и алоҳида барои UnitFeature API.

Файли ҷудогона нигоҳ дошта мешавад, то ``apps/properties/urls.py``-и муштарак
тағйир дода нашавад. Барои фаъол кардан кофист:

    path("", include("apps.properties.feature_urls"))

ё ҳамин ду ``router.register``-ро ба router-и мавҷуда илова кардан.
"""

from __future__ import annotations

from rest_framework.routers import DefaultRouter

from .feature_views import UnitFeatureDefinitionViewSet, UnitFeatureValueViewSet

router = DefaultRouter()
router.register("unit-features", UnitFeatureDefinitionViewSet, basename="unit-feature")
router.register("unit-feature-values", UnitFeatureValueViewSet, basename="unit-feature-value")

urlpatterns = router.urls
