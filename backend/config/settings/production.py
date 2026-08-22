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

# *** ЧАРО `DJANGO_ALLOWED_HOSTS` ДУ БОР САНҶИДА МЕШАВАД ***
#
# Дар `_REQUIRED`-и боло танҳо ҲУЗУРИ калид санҷида мешавад, на МАЗМУНИ он.
# `DJANGO_ALLOWED_HOSTS=*` холӣ нест, пас он санҷишро озодона мегузарад — ва
# `manage.py check` низ ҳеҷ шикоят намекунад. Яъне роҳи осонтарини «то кор
# кунад» (`*`) хомӯшона ба истеҳсол мерафт.
#
# 【ЧАРО ИН МУҲИМ АСТ】`ALLOWED_HOSTS` ЯГОНА дарвозаи санҷиши `Host` аст.
# nginx-и мо ҳимоя НАМЕКУНАД: `infrastructure/nginx/nginx.conf` бо
# `listen 80 default_server; server_name _;` кор мекунад ва ҲАР Host-и
# номаълумро ба ҳамин app мефиристад (ҳеҷ `return 444` нест). Бо `*`:
#   * `apps/common/pagination.py` аз DRF мерос гирифтааст ва линкҳои
#     `next`/`previous`-ро бо `request.build_absolute_uri()` месозад — яъне
#     Host-и ҲАМЛАГАР дар ҳар ҷавоби саҳифабандӣ инъикос мешавад;
#   * ҳар коди ояндае, ки ба `get_host()` такя мекунад, фавран осебпазир
#     мешавад — бе ҳеҷ огоҳӣ.
#
# `localhost`/`127.0.0.1` бо ҳамон сабаби `CORS_ALLOWED_ORIGINS`-и поён рад
# мешаванд: ин пешфарзи `base.py` аст ва дар истеҳсол маънои «касе ин калидро
# умуман нагузоштааст»-ро дорад.
_BAD_HOSTS = [h for h in ALLOWED_HOSTS if h.strip() in ("*", "localhost", "127.0.0.1")]
if _BAD_HOSTS:
    raise RuntimeError(
        "Production startup blocked: DJANGO_ALLOWED_HOSTS contains "
        f"{', '.join(_BAD_HOSTS)}. It is the only Host-header gate we have (nginx is a "
        "catch-all default_server), and a wildcard lets any attacker Host be reflected "
        "into paginated response links. List the real domains explicitly."
    )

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
if "/customer" in _PASSWORD_RESET_BASE:
    # 【ЧАРО ИН ДАРВОЗАИ КӮЧОНИДАН ҲАСТ】(Phase 19) То ин ҷо `PASSWORD_RESET_URL_BASE`
    # ЯГОНА калид буд ва ҳар насби мавҷуда онро ба `/customer/reset-password`
    # гузоштааст (пешфарзи кӯҳна ва `.env.example`-и кӯҳна маҳз ҳамон буд).
    # Акнун ин калид ба КОРМАНД тааллуқ дорад. Бе ин санҷиш кӯчонидан ХОМӮШ
    # мешикаст: корманд ҳамоно ба кабинети муштарӣ мерафт ва ҳеҷ хато сабт
    # намешуд — маҳз ҳамон камбудӣ, ки ин мавҷ ислоҳ мекунад.
    raise RuntimeError(
        "Production startup blocked: PASSWORD_RESET_URL_BASE now belongs to the STAFF "
        "dashboard; move the customer portal link to PORTAL_PASSWORD_RESET_URL_BASE."
    )
PASSWORD_RESET_URL_BASE = _PASSWORD_RESET_BASE

# Асоси ҳамон линк барои МУШТАРИИ портал — ҳамон ду санҷиш ва ҳамон сабаб.
# Ҷудо будани калид маънои онро дорад, ки набудани он низ ошкор мешавад:
# фолбэки хомӯш ба асоси кормандӣ муштариро ба саҳифаи бегона мебурд.
_PORTAL_PASSWORD_RESET_BASE = str(env("PORTAL_PASSWORD_RESET_URL_BASE", default="") or "").strip()
if not _PORTAL_PASSWORD_RESET_BASE:
    raise RuntimeError(
        "Production startup blocked: PORTAL_PASSWORD_RESET_URL_BASE must be set "
        "(the customer reset link must never fall back to the staff dashboard)."
    )
if "localhost" in _PORTAL_PASSWORD_RESET_BASE or "127.0.0.1" in _PORTAL_PASSWORD_RESET_BASE:
    raise RuntimeError(
        "Production startup blocked: PORTAL_PASSWORD_RESET_URL_BASE still points at localhost."
    )
PORTAL_PASSWORD_RESET_URL_BASE = _PORTAL_PASSWORD_RESET_BASE

# Линки ДАЪВАТИ КОРМАНД (Phase 19) — ҳамон намуна ва ҳамон сабаб.
# Мактуби даъват ғайр аз ин линк ҳеҷ чизи фоиданок надорад: токени хом дар
# матн барои гиранда бемаъно аст. Аз ин рӯ асоси нодуруст = ҳазор даъвати
# мурда, ва беҳтар аст, ки насб умуман оғоз нашавад.
_INVITATION_BASE = str(env("INVITATION_URL_BASE", default="") or "").strip()
if not _INVITATION_BASE:
    raise RuntimeError(
        "Production startup blocked: INVITATION_URL_BASE must be set "
        "(staff invitations carry the accept link and nothing else)."
    )
if "localhost" in _INVITATION_BASE or "127.0.0.1" in _INVITATION_BASE:
    raise RuntimeError("Production startup blocked: INVITATION_URL_BASE still points at localhost.")
INVITATION_URL_BASE = _INVITATION_BASE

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

# --- Каналҳои ТАҲВИЛ ва АНБОР (Phase 18.1) ----------------------------------
# *** ЧАРО ИН БАХШ ВУҶУД ДОРАД ***
#
# То ин ҷо `production.py` танҳо СИРРҳоро месанҷид. Вале сирри дуруст
# кафолати кор кардани системаро намедиҳад: се калиди зерин пешфарзи
# «намоишӣ» доранд, ки БЕ ХАТО оғоз мешаванд ва баъд хомӯшона ҳеҷ кор
# намекунанд. Ин аз афтидан БАДТАР аст — афтидан дида мешавад, хомӯшӣ не.
# Ҳар се аз рӯи ҳамон қоидаи боло кор мекунанд: контейнер БАСТА мешавад.

#: Backend-ҳои почта, ки ҳеҷ мактуби ВОҚЕӢ намефиристанд.
#: (Ҳамон рӯйхати `apps/notifications/channels.py::_DEMO_EMAIL_BACKENDS` —
#: он ҷо барои эълони «канали намоишӣ» дар UI, ин ҷо барои бастани насб.)
_DEMO_EMAIL_BACKENDS = (
    "django.core.mail.backends.console.EmailBackend",
    "django.core.mail.backends.locmem.EmailBackend",
    "django.core.mail.backends.dummy.EmailBackend",
    "django.core.mail.backends.filebased.EmailBackend",
)
if EMAIL_BACKEND in _DEMO_EMAIL_BACKENDS:
    # Пешфарзи `base.py` маҳз `console.EmailBackend` аст. Бо он ҳамаи
    # мактубҳо ба `stdout` мераванд: барқарорсозии парол, даъвати муштарӣ,
    # тасдиқи почта, ҳар огоҳинома. Ҳеҷ хато партофта намешавад ва ҳеҷ
    # сигнал намеояд — корбар «мактуб фиристода шуд» мебинад ва абадӣ
    # интизор мешавад. Ин ҳамон «дурӯғи ҳуҷҷатӣ»-и Phase 14 аст, вале дар
    # сатҳи конфигуратсия.
    raise RuntimeError(
        f"Production startup blocked: EMAIL_BACKEND is a demo backend ({EMAIL_BACKEND}). "
        "Password resets and customer invitations would be written to stdout instead "
        "of being delivered."
    )
if EMAIL_BACKEND == "django.core.mail.backends.smtp.EmailBackend" and not EMAIL_HOST_USER:
    # SMTP БЕ эътимоднома қариб ҳамеша хатои конфигуратсия аст: relay-и
    # кушода дар интернет вуҷуд надорад, пас ҳар мактуб дар лаҳзаи
    # `send_mail` рад мешавад. Дар як қисми роҳҳо ин истиснои намоён
    # медиҳад, вале `_deliver_otp` (`apps/authentication/services.py`) бо
    # `fail_silently=True` кор мекунад — яъне коди OTP БЕСАДО гум мешавад.
    # Хатои `EMAIL_HOST_USER` барои оператор ноаён аст, чун ин калид то
    # Phase 18.1 дар `.env.example` умуман набуд.
    raise RuntimeError(
        "Production startup blocked: EMAIL_BACKEND is SMTP but EMAIL_HOST_USER is empty "
        "(the relay would reject every message and OTP delivery fails silently)."
    )

#: Адаптери SMS, ки ҳеҷ паём намефиристад — вай як сатри log менависад ва
#: `True` бармегардонад.
_CONSOLE_SMS_ADAPTER = "apps.notifications.sms.ConsoleSmsAdapter"
# *** ЧАРО ИН ҶО ГУЗАРГОҲ ҲАСТ, ВАЛЕ ПОЧТА ГУЗАРГОҲ НАДОРАД ***
#
# Дар МАХЗАНИ КОД адаптери ВОҚЕИИ SMS вуҷуд надорад — `apps/notifications/
# sms.py` танҳо `ConsoleSmsAdapter` дорад (Q-003 то ҳол кушода аст). Барои
# почта Django backend-и SMTP-и тайёр дорад, пас талаби қатъӣ иҷрошаванда
# аст; барои SMS талаби қатъӣ маънои онро мебуд, ки BuildHub то навишта
# шудани адаптер УМУМАН ба истеҳсол намеравад. Ин ҳадди мо нест.
#
# Бинобар ин ин ҷо на манъи мутлақ, балки ЭЪТИРОФИ ОШКОР талаб мешавад:
# оператор бояд `ALLOW_CONSOLE_SMS=true` нависад. Фарқи он аз ҳолати
# пештара дар ҳамин аст, ки қарор акнун САБТ мешавад — пеш аз ин
# «SMS кор намекунад» ҳолати ПЕШФАРЗ буд ва ҳеҷ кас онро интихоб накарда буд.
#
# 【ЧӢ КОР НАМЕКУНАД, агар эътироф гузошта шавад】Огоҳиномаҳои SMS бехатаранд:
# `apps/notifications/services_delivery.py` адаптери намоиширо мешиносад ва
# `SKIPPED_DEMO` мегузорад, на `sent` — дурӯғ нест. Вале OTP-и SMS роҳи
# ҶУДО дорад (`apps/authentication/services.py::_deliver_otp`), ки ба
# `get_sms_adapter().send(...)` рост муроҷиат мекунад ва ҳар истиснои онро
# фурӯ мебарад. Яъне бо эътирофи `ALLOW_CONSOLE_SMS=true` вуруд бо OTP-и SMS
# КОР НАМЕКУНАД: корбар «код фиристода шуд» мебинад ва ҳеҷ гоҳ кодро
# намегирад. Танҳо OTP-и почта корӣ мемонад.
_ALLOW_CONSOLE_SMS = env.bool("ALLOW_CONSOLE_SMS", default=False)
# Қимати ХОЛӢ низ ҳамин ҷо меафтад ва ин қасдан аст: `SMS_ADAPTER=` ба назар
# «SMS-ро хомӯш кардам» менамояд, вале дар амал `get_sms_adapter()` бо
# `import_string("")` дар лаҳзаи фиристодан МЕАФТАД, ва `channels.py` онро
# ҳамчун канали намоишӣ мешуморад. Ҳамон ҳолати вайрон, бо номи дигар.
if (not SMS_ADAPTER or SMS_ADAPTER == _CONSOLE_SMS_ADAPTER) and not _ALLOW_CONSOLE_SMS:
    raise RuntimeError(
        "Production startup blocked: SMS_ADAPTER is the console adapter, which logs a line "
        "and reports success without sending anything (SMS OTP login would silently break). "
        "Point SMS_ADAPTER at a real gateway, or set ALLOW_CONSOLE_SMS=true to run without "
        "SMS on purpose."
    )

if FILE_STORAGE_BACKEND != "s3":
    # `LocalFileStorage` (`apps/files/storage.py`) URL-и ҚАЛБАКӢ месозад —
    # он танҳо `MEDIA_URL + key` аст ва ҳеҷ ҷо чизе қабул намекунад — ва
    # `delete()`-и он no-op аст. Занҷири шикастан хомӯш ва пурра аст: браузер
    # `PUT`-ро ба ҳеҷ ҷо мефиристад, сатри файл дар ҳолати `pending` мемонад,
    # ва пас аз `FILE_PENDING_TTL_HOURS` вазифаи `cleanup_pending_uploads`
    # онро ҳамчун «ятим» мебарад. Корбар ҳуҷҷатро бор кард, «муваффақ» дид,
    # ва пас аз як рӯз он нест шуд.
    raise RuntimeError(
        f"Production startup blocked: FILE_STORAGE_BACKEND is {FILE_STORAGE_BACKEND!r}. "
        "The local backend hands out URLs that accept nothing — every upload would be "
        "silently lost and then reaped as an orphan."
    )
if not AWS_ACCESS_KEY_ID or not AWS_SECRET_ACCESS_KEY:
    raise RuntimeError(
        "Production startup blocked: S3_ACCESS_KEY / S3_SECRET_KEY must be set when "
        "FILE_STORAGE_BACKEND=s3."
    )
# *** ЧАРО СХЕМАИ ENDPOINT САНҶИДА МЕШАВАД, НА `S3_USE_SSL` ***
#
# `S3FileStorage._client()` ҳамеша `endpoint_url`-и ошкор медиҳад, ва вақте
# endpoint схема дорад, boto3 параметри `use_ssl`-ро ЧАШМПӮШӢ мекунад. Яъне
# `S3_USE_SSL=true` бо `S3_ENDPOINT_URL=http://...` ҳеҷ чизро ҳимоя
# намекунад — маҳз ҳамон танзимоти «ба назар бехатар». Санҷиши ҲАҚИҚӢ схемаи
# худи endpoint аст: бо `http` калиди S3 ва имзои SigV4 дар матни кушод
# мераванд.
#
# ҲАРДУ endpoint санҷида мешавад: бо `AWS_S3_PUBLIC_ENDPOINT_URL`-и `http`
# худи браузери муштарӣ файлро бо пайванди рамзнашуда мебардорад.
for _s3_name, _s3_url in (
    ("S3_ENDPOINT_URL", AWS_S3_ENDPOINT_URL),
    ("S3_PUBLIC_ENDPOINT_URL", AWS_S3_PUBLIC_ENDPOINT_URL),
):
    if not str(_s3_url or "").startswith("https://"):
        raise RuntimeError(
            f"Production startup blocked: {_s3_name} must use https "
            f"(got {_s3_url!r}; boto3 ignores S3_USE_SSL once the endpoint carries a scheme)."
        )

# --- Марзи браузер: CORS / CSRF / proxy (Phase 18.1) ------------------------
# Ҳар се пешфарзи `base.py` ба `localhost` ишора мекунад. Онҳо на «носаҳеҳ»,
# балки ҳатман НОДУРУСТанд дар истеҳсол, ва навъи хатогии ҳар се фарқ мекунад.
for _origin_name, _origins in (
    # Бо пешфарзи `localhost` мизи корӣ ба API умуман дастрасӣ надорад: ҳар
    # дархости `fetch` дар preflight мемонад. Ин хатои НАМОЁН аст, вале дар
    # лаҳзаи насб маълум намешавад — танҳо аввалин корбар онро мебинад.
    ("CORS_ALLOWED_ORIGINS", CORS_ALLOWED_ORIGINS),
    # Бо пешфарзи `localhost` ҳар `POST`-и сессионӣ 403 мегирад — аз ҷумла
    # вуруд ба худи `/admin/`.
    ("CSRF_TRUSTED_ORIGINS", CSRF_TRUSTED_ORIGINS),
):
    if not _origins:
        raise RuntimeError(f"Production startup blocked: {_origin_name} is empty.")
    _local = [o for o in _origins if "localhost" in o or "127.0.0.1" in o]
    if _local:
        raise RuntimeError(
            f"Production startup blocked: {_origin_name} still contains a dev origin: "
            f"{', '.join(_local)}."
        )

# *** ЧАРО `TRUSTED_PROXY` ҚИМАТИ МУАЙЯН НАДОРАД, БАЛКИ ҲУЗУРАШ ТАЛАБ МЕШАВАД ***
#
# Ҳарду қимат метавонанд ДУРУСТ бошанд ва ин ба ТОПОЛОГИЯ вобаста аст: бо
# nginx дар пеш `true` дуруст аст, бо backend-и рост ба интернет
# бароварда — `false`. Мо аз ин ҷо топологияро дида наметавонем, пас қимати
# «дурустро» маҷбур кардан хатои дигар мебуд.
#
# Вале ПЕШФАРЗ (`False`) хатари ХОМӮШ дорад: `NUM_PROXIES=0` маънои онро
# дорад, ки DRF калиди throttle-ро аз `REMOTE_ADDR` мегирад, ки дар пеши
# nginx барои ҲАМА якхела аст — суроғаи худи nginx. Натиҷа: ҳамаи корбарони
# система ба ЯК сатили `login`/`otp` меафтанд. Яъне ё корбарони бегуноҳ
# якдигарро ба `429` мебаранд, ё (агар ҳад фарох бошад) ҳимоя амалан нест.
# Ҳеҷ кадоми ин дар лог намоён нест.
#
# Аз ин рӯ калид бояд дар муҳит ОШКОРО навишта шавад — ҳар қимате, вале
# ИНТИХОБШУДА, на меросӣ.
if not str(env("TRUSTED_PROXY", default="") or "").strip():
    raise RuntimeError(
        "Production startup blocked: TRUSTED_PROXY must be set explicitly (true when the "
        "app sits behind our nginx, false when it is exposed directly). Leaving it unset "
        "makes DRF key every throttle bucket off the proxy address — one shared bucket "
        "for every user."
    )

# *** ЧАРО НАВБАТ ВА КЭШ БОЯД ДАР ДУ БАЗАИ ҶУДОИ REDIS БОШАНД ***
#
# Ҳарду пешфарз ба `REDIS_URL` меафтанд, яъне ба ЯК базаи Redis. Вале
# `cache.clear()`-и Django дар ин backend `FLUSHDB` иҷро мекунад ва
# `KEY_PREFIX`-ро ЧАШМПӮШӢ мекунад — яъне як амали оддии эксплуататсионӣ
# («кэшро тоза кун») ТАМОМИ навбати Celery-ро нест мекунад: ҳар вазифаи
# интизор, ҳар таҳвили webhook, ҳар мактуби навбатбаста. Ин бебозгашт аст ва
# ҳеҷ хато намедиҳад.
#
# Ҳалли он арзон аст — рақами дигари базаи Redis (`/0` ва `/1`), пас талаб
# кардани он ба оператор гарон намеафтад.
if CACHES["default"]["LOCATION"] == CELERY_BROKER_URL:
    raise RuntimeError(
        "Production startup blocked: CELERY_BROKER_URL and the cache share one Redis "
        "database. A routine cache.clear() runs FLUSHDB and would wipe every queued task. "
        "Give them separate database numbers (e.g. redis://redis:6379/0 and /1)."
    )
