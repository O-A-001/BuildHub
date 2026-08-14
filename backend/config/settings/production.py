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

# Every signing/encryption secret must be a real, non-placeholder value. The
# repo ships dev defaults for these (base.py) — booting production with them
# would make tokens forgeable / TOTP seeds decryptable.
_PLACEHOLDER_MARKERS = ("dev-", "change-me", "insecure", "not-secret", "example")
_SECRETS = {
    "DJANGO_SECRET_KEY": SECRET_KEY,
    # SIMPLE_JWT["SIGNING_KEY"] defaults to SECRET_KEY when JWT_SIGNING_KEY is unset.
    "JWT_SIGNING_KEY": SIMPLE_JWT.get("SIGNING_KEY", "") or SECRET_KEY,
    "TOTP_ENCRYPTION_KEY": TOTP_ENCRYPTION_KEY,
    # Phase 12: сирри webhook-и МИЗОҶ бо ҳамин калид рамзгузорӣ мешавад. Бо
    # пешфарзи dev ҳар кас метавонист сирри имзои ҳамаи интегратсияҳоро
    # кушояд ва аз номи мо ҳодисаи қалбакӣ фиристад.
    "WEBHOOK_ENCRYPTION_KEY": WEBHOOK_ENCRYPTION_KEY,
}
for _name, _value in _SECRETS.items():
    _v = str(_value or "")
    if not _v:
        raise RuntimeError(f"Production startup blocked: {_name} is empty.")
    if any(marker in _v.lower() for marker in _PLACEHOLDER_MARKERS):
        raise RuntimeError(f"Production startup blocked: {_name} still holds a dev placeholder.")
    if len(_v) < 32:
        raise RuntimeError(f"Production startup blocked: {_name} is shorter than 32 characters.")

# Tenant header must never be blindly trusted in production.
TENANT_HEADER_TRUSTED = False

# Дарвозаи SSRF-и webhook дар production ҲЕҶ ГОҲ суст намешавад. Қимат МУСТАҲКАМ
# аст ва аз муҳит гирифта НАМЕШАВАД — ҳамон қарори ``ALLOW_DEMO_RESET``: як
# сатри нодурусти ``.env`` барои кушодани роҳ ба ``169.254.169.254`` (метадатаи
# cloud бо эътимодномаи IAM) ва ба тамоми шабакаи дохилӣ кифоя мебуд.
WEBHOOK_ALLOW_LOCAL = False

# Демо-сидҳо дар production ҳеҷ гоҳ маълумотро нест карда наметавонанд: ин ҷо
# қимат МУСТАҲКАМ (hard-coded) аст, на аз муҳит — вагарна як сатри нодурусти
# ``.env`` барои нест кардани маълумоти воқеии мизоҷ кифоя мебуд.
ALLOW_DEMO_RESET = False

# --- HTTPS / cookies / HSTS -------------------------------------------------
SECURE_SSL_REDIRECT = env.bool("SECURE_SSL_REDIRECT", default=True)
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
# The container healthcheck speaks plain HTTP to 127.0.0.1; without this the
# SSL redirect turns it into a 301 and the service never becomes healthy
# (nginx/celery gate on service_healthy and the stack never starts).
SECURE_REDIRECT_EXEMPT = [r"^api/v1/health/"]
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = env.int("SECURE_HSTS_SECONDS", default=31_536_000)
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_REFERRER_POLICY = "same-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"

if OTP_EXPOSE_CODE:
    raise RuntimeError("Production startup blocked: OTP_EXPOSE_CODE must be False.")

# Токени даъвати муштарӣ ҳеҷ гоҳ дар ҷавоби API-и production намебарояд
# (ҳамон намунаи боло; ниг. ``PORTAL_EXPOSE_INVITE_TOKEN`` дар ``base.py``).
PORTAL_EXPOSE_INVITE_TOKEN = False
