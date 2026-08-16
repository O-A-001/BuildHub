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

# Акнун, ки токен АЗ ҶАВОБ бароварда шуд, ягона роҳи расидани он ба муштарӣ
# мактуб аст — ва мактуб бе асоси линк бемаъно мешавад. Пешфарзи ``base.py``
# ба ``localhost`` ишора мекунад: он барои dev дуруст ва барои production
# ХАТОГИИ ХОМӮШ аст (муштарӣ линкеро мегирад, ки ҳеҷ гоҳ кушода намешавад).
# Аз ин рӯ калид ҳамчун СИРРИ ҲАТМӢ санҷида мешавад — ҳамон намунаи
# ``_REQUIRED``-и боло: беҳтар аст, ки насб оғоз нашавад, назар ба он ки
# ҳазор даъвати мурда фиристода шавад.
_ACTIVATION_BASE = str(env("PORTAL_ACTIVATION_URL_BASE", default="") or "").strip()
if not _ACTIVATION_BASE:
    raise RuntimeError(
        "Production startup blocked: PORTAL_ACTIVATION_URL_BASE must be set "
        "(customer invitations carry the activation link and nothing else)."
    )
if "localhost" in _ACTIVATION_BASE or "127.0.0.1" in _ACTIVATION_BASE:
    raise RuntimeError(
        "Production startup blocked: PORTAL_ACTIVATION_URL_BASE still points at localhost."
    )
PORTAL_ACTIVATION_URL_BASE = _ACTIVATION_BASE

# Линки барқарорсозии парол — АЙНАН ҳамон намуна ва ҳамон сабаб, вале хатари
# он аз даъват БАЛАНДТАР аст. Даъвати мурда танҳо озор медиҳад; линки
# барқарорсозии аз Host-и дархост сохташуда бошад токени ҲАҚИҚИИ қурбониро ба
# соҳаи ҲАМЛАГАР мебарад (ниг. шарҳи `PASSWORD_RESET_URL_BASE` дар `base.py`).
# Аз ин рӯ пешфарзи dev-и `localhost` дар production набояд «хомӯшона» гузарад:
# насб оғоз намешавад, то ҳеҷ мактуби барқарорсозӣ бо асоси нодуруст наравад.
_PASSWORD_RESET_BASE = str(env("PASSWORD_RESET_URL_BASE", default="") or "").strip()
if not _PASSWORD_RESET_BASE:
    raise RuntimeError(
        "Production startup blocked: PASSWORD_RESET_URL_BASE must be set "
        "(the reset link must never be derived from the request Host header)."
    )
if "localhost" in _PASSWORD_RESET_BASE or "127.0.0.1" in _PASSWORD_RESET_BASE:
    raise RuntimeError(
        "Production startup blocked: PASSWORD_RESET_URL_BASE still points at localhost."
    )
PASSWORD_RESET_URL_BASE = _PASSWORD_RESET_BASE

# --- Provider-и ВОҚЕИИ пардохт (Phase 17.1) ---------------------------------
# Ҳамаи санҷишҳо ШАРТӢанд: бе ``STRIPE_SECRET_KEY`` provider умуман дар реестр
# нест (ниг. ``billing_providers``) ва ҳеҷ чиз санҷиданӣ нест. Насби бо роҳи
# дастӣ бояд озодона оғоз шавад.
if STRIPE_SECRET_KEY:
    # 1. Калиди ТЕСТӢ дар production — ҳолати ХОМӮШИ хатарнок: ҳар «пардохт»
    #    муваффақ менамояд ва ҳеҷ пул намеояд. Маҳз ҳамон «пардохт шуд»-и
    #    сохта, ки тамоми ин абстраксия барои пешгирии он навишта шудааст.
    if STRIPE_SECRET_KEY.startswith("sk_test_"):
        raise RuntimeError(
            "Production startup blocked: STRIPE_SECRET_KEY is a test-mode key "
            "(payments would look successful while no money moves)."
        )
    # 2. Provider-и фаъол БЕ сирри webhook маънои онро дорад, ки ҳеҷ тасдиқи
    #    пардохт қабул намешавад (fail-closed) — яъне ҳар ҳисобнома то абад
    #    кушода мемонад ва муштарии пардохткарда хомӯш карда мешавад.
    if not STRIPE_WEBHOOK_SECRET:
        raise RuntimeError(
            "Production startup blocked: STRIPE_WEBHOOK_SECRET must be set "
            "whenever STRIPE_SECRET_KEY is configured (payment confirmations "
            "arrive only through the signed webhook)."
        )
    # 3. Асоси API бояд ``https`` бошад: ``http`` калиди зинда ва тамоми
    #    муомилотро ба матни кушод мебурд.
    if not STRIPE_API_BASE.startswith("https://"):
        raise RuntimeError("Production startup blocked: STRIPE_API_BASE must use https.")
    # 4. Асоси бозгашт ба ``localhost`` — ҳамон намунаи ``PORTAL_ACTIVATION_
    #    URL_BASE``: муштарӣ пас аз пардохт ба саҳифаи ҳеҷ гоҳ кушоданашаванда
    #    мерафт ва ҳеҷ кас намедонист, ки пардохт гузашт ё не.
    if (
        "localhost" in BILLING_CHECKOUT_RETURN_URL_BASE
        or "127.0.0.1" in BILLING_CHECKOUT_RETURN_URL_BASE
    ):
        raise RuntimeError(
            "Production startup blocked: BILLING_CHECKOUT_RETURN_URL_BASE still points at localhost."
        )
