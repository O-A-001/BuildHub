"""Local development settings."""

from __future__ import annotations

from .base import *
from .base import env

DEBUG = env.bool("DJANGO_DEBUG", default=True)
ALLOWED_HOSTS = ["*"]

# Trust the tenant header locally for convenience (NEVER in production).
TENANT_HEADER_TRUSTED = env.bool("TENANT_HEADER_TRUSTED", default=True)

# Allow SQLite locally if DATABASE_URL is not set, so newcomers can run
# without Postgres. docker-compose provides Postgres.
if not env("DATABASE_URL", default=""):
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": str(BASE_DIR / "db.sqlite3"),
        }
    }

LOGGING["handlers"]["console"]["formatter"] = env("LOG_FORMATTER", default="plain")
