"""Реестри router-и модули workforce (Phase 8).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди Phase 5–7: агентҳои домен viewset-ҳоро дар ``views_*.py``
эълон мекунанд ва оркестратор ин ҷо сабт мекунад.

ТАРТИБ: роҳҳои СОБИТ (``analytics/…``, ``reports/…``, ``attendance/check-in/``)
ҲАТМАН пеш аз ``router.urls`` меистанд (доми DefaultRouter-pk-и Phase 4/5).
"""

from rest_framework.routers import DefaultRouter

router = DefaultRouter()

urlpatterns = [
    *router.urls,
]
