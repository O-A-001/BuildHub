"""Test settings — fast, isolated, SQLite in-memory, eager Celery."""

from __future__ import annotations

from .base import *

DEBUG = False
ALLOWED_HOSTS = ["testserver", "localhost", "127.0.0.1"]

if env("DATABASE_URL", default=""):
    DATABASES = {"default": env.db("DATABASE_URL")}
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": ":memory:",
        }
    }

# Fast password hashing in tests.
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# In-memory / local backends — no external services required for the suite.
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

# Tenant header is trusted in tests so we can exercise multi-tenant flows.
TENANT_HEADER_TRUSTED = True
FILE_STORAGE_BACKEND = "local"
OTP_EXPOSE_CODE = True  # tests read the OTP directly
PORTAL_EXPOSE_INVITE_TOKEN = True  # тестҳо токени даъватро аз ҷавоб мегиранд

# Deterministic Fernet key for TOTP encryption in tests.
TOTP_ENCRYPTION_KEY = "dev-not-secret-32bytes-fernet-key-00000000000="

LOGGING["root"]["level"] = "CRITICAL"
