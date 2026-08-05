"""Реестри router-и модули анбор (Phase 6).

*** ФАЙЛИ ОРКЕСТРАТОР *** — ниг. docstring-и `apps/procurement/urls.py`.
"""

from rest_framework.routers import DefaultRouter

router = DefaultRouter()

# Сабтҳо аз рӯи мавҷҳо илова мешаванд (W1: materials, W2: stock core, W3: issues).

urlpatterns = [
    *router.urls,
]
