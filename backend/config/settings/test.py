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

# *** ЧАРО ИН ҶО ОШКОРО ГУЗОШТА МЕШАВАД ***
#
# `base.py` онро ҳамчун `env.bool("WEBHOOK_ALLOW_LOCAL", default=DEBUG)` эълон
# мекунад. Ин қимат дар лаҳзаи ИМПОРТИ `base.py` ҳисоб мешавад, яъне `DEBUG = False`
# -и сатри болои ҳамин файл ба он ДИГАР таъсир намерасонад. Дар контейнери dev,
# ки `DJANGO_DEBUG=true` дорад, натиҷа ин буд: дарвозаи SSRF дар ТАМОМИ
# тестҳои docker хомӯш мемонд ва
# `test_private_url_is_rejected_at_the_api_boundary` 201-и ҷои 422 мегирифт.
#
# SSRF дар ин лоиҳа «SECURITY CRITICAL» ном дорад ва санҷиши он набояд ба
# тағйирёбандаи муҳити мошини разработчик вобаста бошад: маҳз ҳамон муҳит,
# ки дарвозаро мекушояд, санҷиши онро низ хомӯш мекард.
#
# `PORTAL_EXPOSE_INVITE_TOKEN`-и болотар ҳамон доми ҳосилшавиро дорад ва маҳз
# барои ҳамин он низ ошкоро гузошта шудааст.
WEBHOOK_ALLOW_LOCAL = False

# Deterministic Fernet key for TOTP encryption in tests.
TOTP_ENCRYPTION_KEY = "dev-not-secret-32bytes-fernet-key-00000000000="

LOGGING["root"]["level"] = "CRITICAL"
