"""Production settings — strict security, fail fast on missing secrets."""

from __future__ import annotations

from .base import *
from .base import env

DEBUG = False

# --- Fail fast: required secrets/config must be present ----------------------
_REQUIRED = ["DJANGO_SECRET_KEY", "DATABASE_URL", "REDIS_URL", "DJANGO_ALLOWED_HOSTS"]
_missing = [k for k in _REQUIRED if not env(k, default="")]
if _missing:
    raise RuntimeError(
        f"Production startup blocked: missing required env vars: {', '.join(_missing)}"
    )

if SECRET_KEY == "dev-insecure-change-me-in-production":
    raise RuntimeError("Production startup blocked: DJANGO_SECRET_KEY is the dev default.")

# Tenant header must never be blindly trusted in production.
TENANT_HEADER_TRUSTED = False

# --- HTTPS / cookies / HSTS -------------------------------------------------
SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=True)
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=31_536_000)
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_REFERRER_POLICY = "same-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"

if OTP_EXPOSE_CODE:
    raise RuntimeError("Production startup blocked: OTP_EXPOSE_CODE must be False.")
