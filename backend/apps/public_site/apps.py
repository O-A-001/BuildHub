"""Конфигуратсияи app-и public_site — вебсайти оммавии ширкатҳо (Phase 4.1)."""

from django.apps import AppConfig


class PublicSiteConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.public_site"
