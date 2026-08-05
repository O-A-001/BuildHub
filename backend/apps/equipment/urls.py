"""Реестри router-и модули таҷҳизот (Phase 6).

*** ФАЙЛИ ОРКЕСТРАТОР *** — ниг. docstring-и `apps/procurement/urls.py`.
"""

from rest_framework.routers import DefaultRouter

router = DefaultRouter()

# Сабтҳо дар W3 (equipment domain) илова мешаванд.

urlpatterns = [
    *router.urls,
]
