"""Реестри router-и модули таъминот (Phase 6).

*** ФАЙЛИ ОРКЕСТРАТОР ***

Ҳамон қарордоди `apps/construction/urls.py` (Phase 5): агентҳои домен ин
файлро ТАҒЙИР НАМЕДИҲАНД — онҳо viewset-ҳояшонро дар `views_*.py` эълон
мекунанд ва оркестратор ин ҷо сабт мекунад. Ҳамин тавр бархӯрди route дар
ЯК ҷо ошкор мешавад, на дар runtime.
"""

from rest_framework.routers import DefaultRouter

router = DefaultRouter()

# Сабтҳо аз рӯи мавҷҳо илова мешаванд (W1: foundation, W2: suppliers, W3: PR/PO).

urlpatterns = [
    *router.urls,
]
