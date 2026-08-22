"""
Base settings for BuildHub backend.

Environment-driven (12-factor). See .env.example. Values that are secret or
environment-specific MUST come from the environment; safe dev defaults are
provided so that `test` and `local` run without a populated .env.

Source of truth: 04-architecture/multi-tenancy.md, 06-api/*, 08-security/*.
"""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path
from typing import Any

import environ
from celery.schedules import crontab

BASE_DIR = Path(__file__).resolve().parent.parent.parent  # backend/

env = environ.Env()
# Read .env if present (local dev). In CI/prod, real env vars take precedence.
_env_file = BASE_DIR / ".env"
if _env_file.exists():
    env.read_env(str(_env_file))

# --- Core -------------------------------------------------------------------
SECRET_KEY = env("DJANGO_SECRET_KEY", default="dev-insecure-change-me-in-production")
DEBUG = env.bool("DJANGO_DEBUG", default=False)
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1"])

# --- Applications -----------------------------------------------------------
DJANGO_APPS = [
    "daphne",  # ASGI server; must be before staticfiles for runserver
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Phase 13 — ҷустуҷӯи матнии PostgreSQL (`SearchVector`/`SearchVectorField`).
    #
    # 【ЧАРО ДАР МУҲИТИ SQLITE ҲАМ ЭЪЛОН МЕШАВАД】Тестҳо дар SQLite мераванд, вале
    # рӯйхати `INSTALLED_APPS` барои ҳарду муҳит ЯКХЕЛА мемонад: рӯйхати ба
    # vendor вобаста маънои ду графи гуногуни мигратсия дошт ва
    # `makemigrations --check` дар CI ва дар production натиҷаи гуногун медод.
    # Худи апп дар SQLite ҳеҷ коре намекунад — он танҳо lookup-ҳоро дар
    # `connection_created`-и PostgreSQL сабт мекунад.
    "django.contrib.postgres",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "django_filters",
    "drf_spectacular",
    "corsheaders",
    "channels",
]

LOCAL_APPS = [
    "apps.common",
    "apps.accounts",
    "apps.companies",
    "apps.subscriptions",
    "apps.memberships",
    "apps.permissions",
    "apps.audit",
    "apps.authentication",
    "apps.files",
    "apps.notifications",
    "apps.health",
    "apps.projects",
    "apps.properties",
    "apps.crm",
    "apps.reservations",
    "apps.public_site",
    "apps.construction",
    "apps.procurement",
    "apps.warehouse",
    "apps.equipment",
    "apps.finance",
    "apps.workforce",
    "apps.portal",
    "apps.executive",
    # Phase 11.4–11.6 — панели админи платформа (сарҳади БЕРУН аз tenant).
    "apps.platform_admin",
    # Phase 12 — интегратсияҳо: калидҳои API, webhook-ҳо ва сарҳади берунӣ.
    "apps.integrations",
    # Phase 13 — маркази ҳуҷҷат. Апп модели «ҳуҷҷат» НАМЕСОЗАД: он реестри
    # ТАВСИФӢ + индекси ҷустуҷӯ рӯи 24 модели МАВҶУДА аст
    # (ниг. `apps/documents/registry.py`).
    "apps.documents",
    # Phase 15 — BuildHub Field (PWA-и объект). Апп МОДЕЛ надорад ва
    # мигратсия намесозад: он танҳо як ҷамъбасти сатҳи КОРБАР рӯи queryset-ҳои
    # МАВҶУДАи сохтмон/қувваи корӣ/анбор/таҷҳизот аст
    # (ниг. `apps/field/services_today.py`).
    "apps.field",
    # Phase 17.5 — риояи қонун: содироти маълумот ва несткунии ҳисоб.
    # Апп ду модели ХУДРО дорад (кори содирот ва дархости несткунӣ), вале
    # маълумоти доменро ТАКРОР намекунад: он рӯи реестри ошкор аз болои
    # моделҳои мавҷуда кор мекунад — ниг. `registry_export.py` ва
    # `registry_anonymize.py`.
    "apps.compliance",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

# --- Middleware -------------------------------------------------------------
MIDDLEWARE = [
    "apps.common.middleware.RequestIDMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    # Tenant resolution runs after authentication so it can read request.user.
    "apps.common.middleware.TenantMiddleware",
    # Phase 11.23 — ҳисобкунаки `api_requests_month`.
    #
    # 【ЧАРО МАҲЗ ПОЁНИ РӮЙХАТ】Он дар фазаи ҶАВОБ кор мекунад ва контексти
    # tenant-ро мехонад. `TenantMiddleware` ҳамон контекстро дар `finally`-и
    # ХУДАШ пок мекунад; `finally`-и middleware-и БЕРУНӢ пас аз `__call__`-и
    # ҳамаи дохилиҳо иҷро мешавад — яъне дар ин ҷо контекст ҳанӯз зинда аст.
    # Ҷойивазкунии ин ду сатр ҳисобкунакро хомӯшона ба сифр мебарад.
    "apps.subscriptions.middleware_usage.ApiUsageMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

# --- Database ---------------------------------------------------------------
# Default to Postgres via env; local/test settings may override to SQLite.
DATABASES = {
    "default": env.db(
        "DATABASE_URL",
        default="postgres://buildhub:buildhub@localhost:5432/buildhub",
    )
}
# *** ЧАРО ПЕШФАРЗ 0, НА 60 (Phase 18, валидатсияи ниҳоӣ) ***
#
# Лоиҳа ASGI-ро иҷро мекунад (Channels + WebSocket ҳатмист). Дар ASGI Django
# пайвастро ТАНҲО дар сарҳади дархост ва ТАНҲО дар ҳамон thread мебандад
# (`close_old_connections` ба сигналҳои `request_started`/`request_finished`
# васл аст). Thread-е, ки дигар ҳеҷ дархост намегирад, пайвасти худро АБАДӢ
# нигоҳ медорад — `CONN_MAX_AGE` ба он ҳеҷ дахл надорад, зеро касе онро
# намепурсад.
#
# Дар маҷмӯаи E2E маҳз ҳамин рух дод: login бо
# `FATAL: sorry, too many clients already` 500 дод. Ченкунӣ дар лаҳзаи оромӣ
# 62 пайвасти БЕКОРи контейнери `backend` нишон дод, ки кӯҳнатаринаш ПАНҶ
# ДАҚИҚА бекор буд — дар ҳоле ки ҳад 60 сония аст. Ҳадди PostgreSQL 100 аст.
#
# Гузариш ба gunicorn бо чанд коргар (Phase 18.9) инро бадтар кард: ҳар коргар
# маҷмӯи thread-ҳои ХУДРО дорад.
#
# `CONN_MAX_AGE=0` пайвастро пас аз ҳар дархост мебандад. Нархи он дар як
# шабакаи маҳаллӣ якчанд миллисония аст; фоидаи он ин аст, ки шумораи пайваст
# аз шумораи thread ҶУДО мешавад ва система зери бор намеафтад.
#
# Барои насбе, ки PgBouncer дорад, онро аз `DB_CONN_MAX_AGE` боло бардоштан
# мумкин аст — вале маҳз он ҷо pooling кори pooler аст, на кори Django.
DATABASES["default"].setdefault("CONN_MAX_AGE", env.int("DB_CONN_MAX_AGE", default=0))
DATABASES["default"].setdefault("ATOMIC_REQUESTS", False)
# *** ЧАРО БЕ ИН `CONN_MAX_AGE` ХАТАРНОК АСТ ***
#
# `CONN_MAX_AGE=60` пайвастро БАЙНИ дархостҳо зинда нигоҳ медорад. Вале
# пайваст метавонад аз тарафи ДИГАР мурда бошад: pgbouncer онро партофт,
# Postgres restart шуд, NAT-и байни контейнерҳо сессияро бурид. Django инро
# намедонад ва пайвасти мурдаро ба дархости НАВБАТӢ медиҳад — натиҷа
# `InterfaceError`/`OperationalError`-и 500 ба КОРБАР, на ба мо. Ва ин 500
# маҳз пас аз ҳар restart-и база рух медиҳад, яъне дар лаҳзае, ки система
# бояд худ ба худ барқарор мешуд.
#
# `CONN_HEALTH_CHECKS` пеш аз истифода як `ping`-и арзон мезанад ва пайвасти
# мурдаро БЕСАДО иваз мекунад. Ин ягона ҳамроҳи дурусти `CONN_MAX_AGE > 0`
# аст; бе он мо танҳо нимаи фоидаи pooling-ро гирифта, тамоми хатари онро
# нигоҳ доштем.
DATABASES["default"].setdefault("CONN_HEALTH_CHECKS", True)

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
AUTH_USER_MODEL = "accounts.User"

# --- Password hashing & validation -----------------------------------------
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
    "django.contrib.auth.hashers.BCryptSHA256PasswordHasher",
]

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
        "OPTIONS": {"min_length": env.int("PASSWORD_MIN_LENGTH", default=10)},
    },
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# --- I18N / TZ (Assumptions A-006, A-007) -----------------------------------
LANGUAGE_CODE = "tg"
# *** ЧАРО ИН РӮЙХАТ АКНУН СЕ ЗАБОН ДОРАД ***
#
# То ин ислоҳ ин ҷо ду забон буд (``tg``, ``ru``), дар ҳоле ки маҳсулот се
# дорад: ``apps.common.locale.LOCALES == ("tg", "ru", "en")``, ``User.Language``
# ҳар серо ҳамчун ``choices`` мегирад, ``Company.default_language`` низ, ва
# реестри қолаби мактуб (``notifications.templates``) ҳар серо тарҷума мекунад.
#
# Ҳозир ин номувофиқатӣ ЗАРАР надорад ва ин бояд ошкор гуфта шавад: ``LANGUAGES``
# -ро танҳо ``LocaleMiddleware``/``set_language`` мехонанд, ки дар лоиҳа НЕСТанд
# (``USE_I18N`` барои форматкунӣ фаъол аст, ``.po`` умуман нест — матни BuildHub
# дар ҷадвалҳои маълумот зиндагӣ мекунад, ниг. docstring-и ``apps/common/
# locale.py``). Вале маҳз бинобар ин он доми хомӯш аст: рӯзе, ки касе
# ``LocaleMiddleware``-ро фаъол мекунад ё ``django.views.i18n.set_language``-ро
# васл менамояд, забони ``en`` бе ҳеҷ хато ва бе ҳеҷ log хомӯшона рад мешавад ва
# сабабаш дар ин файл ҷустуҷӯ намешавад.
#
# 【ЧАРО ``LOCALES`` ИН ҶО IMPORT НАМЕШАВАД】``settings`` пеш аз бор шудани
# реестри аппҳо иҷро мегардад. ``apps/common/locale.py`` ҳозир танҳо ба
# ``typing`` вобаста аст ва import-и он кор мекард, вале ин қоидаро ба файле
# мебаст, ки ҳеҷ гоҳ эълон накардааст «ман набояд Django-ро ламс кунам» — як
# import-и ояндаи ``django.db`` дар ҳамон модул тамоми танзимотро мешикаст.
# Ба ҷои вобастагии шикананда паритет дар тест баста мешавад
# (``tests/test_notifications_locale.py``), ки ҳарду рӯйхатро муқоиса мекунад:
# забони чорум ҳамон ҷо СУРХ медиҳад, на дар маҳсулот.
#
# Номи ҳар забон бо ХУДИ ҳамон забон навишта мешавад (``Тоҷикӣ``, на ``Tajik``):
# рӯйхати интихоби забон ҳамеша барои касе намоиш дода мешавад, ки забони ҷориро
# НАМЕФАҲМАД.
LANGUAGES = [("tg", "Тоҷикӣ"), ("ru", "Русский"), ("en", "English")]
TIME_ZONE = env("DJANGO_TIME_ZONE", default="Asia/Dushanbe")
USE_I18N = True
USE_TZ = True  # store in UTC, present in local tz

# --- Static / Media ---------------------------------------------------------
STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"

# --- Redis / Cache / Channels ----------------------------------------------
REDIS_URL = env("REDIS_URL", default="redis://localhost:6379/0")
# *** ҚАРОР: КЭШ ХАТОГУЗАРОН НАМЕШАВАД (Phase 18.1) ***
#
# `django.core.cache.backends.redis.RedisCache` (backend-и ХУДИ Django)
# `IGNORE_EXCEPTIONS` дастгирӣ намекунад — он танҳо дар `django-redis`-и
# тарафи сеюм ҳаст. Яъне афтидани Redis = 500 дар ҳар дархосте, ки ба кэш
# мерасад. Ин ОМӮХТА шуд ва ҚАСДАН тағйир дода НАШУД:
#
# 1. **Throttle ба ҳамин кэш такя мекунад** (`ScopedRateThrottle` аз
#    `django.core.cache` мехонад). Кэши «хомӯш» маънои throttle-и ХОМӮШ
#    дорад: `login`, `otp` ва `password_reset` бе ҳадди суръат мемонанд. Ин
#    аз 500 БАДТАР аст — 500 хизматро мебандад, кэши хатогузарон бошад дарро
#    барои интихоби пароли қувваи бераҳмона мекушояд ва ҳеҷ кас инро
#    намебинад.
# 2. **Афтидани Redis дар ин лоиҳа қатъии ҚИСМӢ нест.** Ҳамон Redis broker-и
#    Celery (`CELERY_BROKER_URL`) ва қабати WebSocket (`CHANNEL_LAYERS`) аст.
#    Бе он ҳеҷ вазифаи фонӣ, ҳеҷ огоҳинома ва ҳеҷ навсозии зинда кор
#    намекунад. «Кор мекунем, танҳо кэш нест» дурӯғ мебуд — маҳз ҳамон
#    дурӯғи ҳуҷҷатӣ, ки `services_delivery` барои каналҳои намоишӣ манъ
#    мекунад. Беҳтар аст, ки `ready`-и health рост гӯяд ва orchestrator
#    трафикро назди худ нагирад.
# 3. Idempotency ба кэш вобаста НЕСТ (`apps/common/idempotency.py` аз ҷадвали
#    база кор мекунад), пас хатари такрори амали молиявӣ ин ҷо нест — вале ин
#    сабаби фаъол кардани хатогузаронӣ намешавад, балки танҳо банди 1-ро
#    ягона хатари ҳалкунанда мегузорад.
#
# Агар рӯзе кэши «нарм» лозим шавад, он бояд ба ҷои ин парчами умумӣ БАРОИ
# ХАР ҶОЙ ҶУДО ҳал шавад (кэши analytics метавонад биафтад, сатили throttle
# НЕ) — на бо як `IGNORE_EXCEPTIONS`-и глобалӣ.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": env("CACHE_URL", default=REDIS_URL),
        "KEY_PREFIX": "buildhub",
    }
}
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {"hosts": [env("CHANNELS_REDIS_URL", default=REDIS_URL)]},
    }
}

# --- Celery -----------------------------------------------------------------
CELERY_BROKER_URL = env("CELERY_BROKER_URL", default=REDIS_URL)
CELERY_RESULT_BACKEND = env("CELERY_RESULT_BACKEND", default=REDIS_URL)
CELERY_TASK_ACKS_LATE = True
CELERY_TASK_REJECT_ON_WORKER_LOST = True

# *** ЧАРО `visibility_timeout` ОШКОРО ЭЪЛОН МЕШАВАД ***
#
# Redis дар Celery навбати ҲАҚИҚӢ нест: паём ба worker дода мешавад ва дар
# ZSET-и `unacked` мемонад, то ки `ack` ояд. Агар дар давоми
# `visibility_timeout` (пешфарзи kombu — **3600с**) `ack` наояд, kombu паёмро
# «гумшуда» ҳисоб мекунад ва онро аз нав НАМОЁН мегардонад — яъне НУСХАИ
# ДУЮМИ ҳамон вазифа ба worker меравад.
#
# Бо `task_acks_late = True`-и боло `ack` танҳо ПАС АЗ иҷро меояд. Ва вазифаи
# бо `countdown`/`eta` таъхиршуда дар ҳамон лаҳза ба worker дода мешавад ва то
# фаро расидани вақташ дар ХОТИРАИ ӯ мехобад — тамоми ин муддат паём `unacked`
# аст. Ҷадвалҳои backoff-и мо аз 3600 ДАРОЗТАРанд:
#   * `apps/integrations/tasks_webhook.py::BACKOFF_SCHEDULE` → то 21600с (6 соат)
#   * `apps/notifications/services_delivery.py::BACKOFF_SCHEDULE` → то 7200с
# Яъне ҳар кӯшиши такрории `deliver_webhook`-и бо таъхири >1 соат ҲАТМАН ду
# маротиба иҷро мешуд. Ин фарзия нест: дар логи стеки зинда 33 UUID-и
# `deliver_webhook` бо фарқи маҳз 3600–3700с такрор шуда буданд.
#
# Idempotency ин ҷо ҳимояи охирин аст (`_lock()` бо `select_for_update`), вале
# дархости HTTP-и берунӣ БЕРУН аз транзаксия меравад — яъне такрор метавонад
# ба POST-и дукаратаи endpoint-и мизоҷ табдил ёбад. Ҳалли дуруст — набояд
# умуман такрор шавад.
#
# Қимат бояд аз БУЗУРГТАРИН таъхири мумкин зиёд бошад (24 соат ⋙ 6 соат).
# Ҳангоми илова кардани backoff-и дарозтар тести
# `tests/test_celery_visibility_timeout.py` СУРХ мешавад.
CELERY_BROKER_TRANSPORT_OPTIONS = {"visibility_timeout": 86_400}
CELERY_TASK_TIME_LIMIT = 300
CELERY_TASK_SOFT_TIME_LIMIT = 240
CELERY_TASK_DEFAULT_QUEUE = "default"
# ``webhooks`` навбати ҶУДОСТ (Phase 12) ва на аз рӯи завқ: таҳвили webhook
# ягона кори фонист, ки ба шабакаи БЕГОНА мебарояд ва бо timeout чен мешавад.
# Дар навбати умумӣ як endpoint-и сустҷавоби мизоҷ метавонист worker-ро банд
# кунад ва огоҳиномаву файлҳо дар навбат мемонданд.
CELERY_TASK_QUEUES_NAMES = ["default", "notifications", "files", "maintenance", "webhooks"]
CELERY_TIMEZONE = TIME_ZONE
CELERY_TASK_ALWAYS_EAGER = env.bool("CELERY_TASK_ALWAYS_EAGER", default=False)

# Ҷадвали корҳои даврӣ (Celery Beat) — манбаи ЯГОНАИ ҳақиқат.
# ``config/celery.py`` онро тавассути ``config_from_object`` мехонад ва дигар
# нусхаи дуюми ҷадвал надорад; вагарна task-и нав ба settings илова мешуду дар
# худи app хомӯшона гум мешуд.
#: TTL-и кэши ҷамъбасти analytics-и сохтмон (сония). Кӯтоҳ аст, зеро
#: dashboard бояд пас аз навсозии ҳолат зуд тоза шавад.
CONSTRUCTION_ANALYTICS_CACHE_TTL = env.int("CONSTRUCTION_ANALYTICS_CACHE_TTL", default=60)

#: Фосилаи флеши таҳвилҳои ба таъхир афтода (дақиқа) — МУДОФИАИ ДУЮМИ §W1-A.
#:
#: 【ЧАРО 10 ДАҚИҚА】Роҳи асосӣ ``eta``-и Celery аст ва он дақиқ кор мекунад;
#: ин вазифа танҳо он вақт коре меёбад, ки брокер паёмро ГУМ карда бошад
#: (restart-и Redis, куштани worker бо ``acks_late``). Дар ҳолати муқаррарӣ он
#: ҳеҷ сатр намеёбад ва амалан ройгон аст. 10 дақиқа интихоб шуд, зеро худи
#: таъхир бо СОАТ чен мешавад (тирезаи соатҳои хомӯшӣ) ва дақиқтар кардан ҳеҷ
#: фоидаи намоён надорад — ҳамон мантиқи `webhooks-sweep-retries` (5 дақиқа
#: барои backoff-и 1-дақиқаӣ).
#:
#: Ин ҷо, на дар бахши огоҳинома: ``CELERY_BEAT_SCHEDULE``-и поён онро мехонад
#: ва танзимот бояд ПЕШ аз ҷадвал эълон шавад.
DEFERRED_FLUSH_MINUTES = env.int("DEFERRED_FLUSH_MINUTES", default=10)

CELERY_BEAT_SCHEDULE = {
    "cleanup-expired-otp": {
        "task": "apps.authentication.tasks.cleanup_expired_otp",
        "schedule": crontab(minute="*/15"),
        "options": {"queue": "maintenance"},
    },
    "cleanup-expired-invitations": {
        "task": "apps.memberships.tasks.cleanup_expired_invitations",
        "schedule": crontab(minute="0", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    "cleanup-idempotency-records": {
        "task": "apps.common.tasks.cleanup_idempotency_records",
        "schedule": crontab(minute="30", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    # Мӯҳлати банди объектҳо. Ҳар 5 дақиқа кофӣ аст: мӯҳлат бо соат ҳисоб
    # мешавад, бинобар ин таъхири то 5 дақиқа зарар надорад, вале объект дер
    # намонда ба бозор бармегардад. Task идемпотент аст — такрори иҷро (ё ду
    # worker-и ҳамзамон) як бандро ду бор коркард намекунад.
    "reservations-expire-holds": {
        "task": "apps.reservations.tasks.expire_reservations",
        "schedule": crontab(minute="*/5"),
        "options": {"queue": "maintenance"},
    },
    # Ёддиҳонии CRM. Ҳар 5 дақиқа — ҳамон қадами фосилаи ``scanned``: агар
    # камтар-камтар мешуд, ёддиҳонӣ метавонист аз фосилаи худ берун монад ва
    # умуман фиристода нашавад. Task-ҳо ба навбати ``notifications`` мераванд,
    # то кори вазнини хидматӣ навбати огоҳиномаро банд накунад.
    "crm-activity-reminders": {
        "task": "apps.crm.tasks.send_activity_reminders",
        "schedule": crontab(minute="*/5"),
        "options": {"queue": "notifications"},
    },
    "crm-showing-reminders": {
        "task": "apps.crm.tasks.send_showing_reminders",
        "schedule": crontab(minute="*/5"),
        "options": {"queue": "notifications"},
    },
    # Тамғаи «мӯҳлат гузашт» таъхирро осон таҳаммул мекунад (он ҳолати
    # фаъолиятро тағйир намедиҳад), бинобар ин ҳар 15 дақиқа кофӣ аст ва
    # база бесабаб сканкунӣ намешавад.
    "crm-activities-overdue": {
        "task": "apps.crm.tasks.mark_overdue_activities",
        "schedule": crontab(minute="*/15"),
        "options": {"queue": "maintenance"},
    },
    # Тозакунии боркуниҳои ЯТИМи замимаҳои CRM (файли pending, ки ҳеҷ гоҳ
    # complete нашуд). Ҳар соат кофист: TTL бо соат ҳисоб мешавад
    # (CRM_ATTACHMENT_PENDING_TTL_HOURS) ва таъхири то як соат зарар надорад.
    # Task идемпотент аст — иҷрои такрорӣ ҳамон сатрро ду бор коркард намекунад.
    "crm-attachments-cleanup-orphans": {
        "task": "apps.crm.tasks.cleanup_orphan_uploads",
        "schedule": crontab(minute="45", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    # --- W2-A: давраи ҳаёти файл ------------------------------------------
    # Тозакунии УМУМИИ боркуниҳои нотамом — барои ҲАМАИ домейнҳо, на танҳо
    # CRM. Ҳар соат кофист (TTL бо соат ҳисоб мешавад). Дақиқаи 50 қасдан
    # ПАС аз тозакунии CRM (дақиқаи 45) аст: CRM аввал замимаҳои нимкораи
    # худро бо файлашон мебарад, ва пас аз он ин task танҳо файлҳои воқеан
    # бесоҳибро мебинад — ду task як сатрро ду бор коркард намекунанд.
    "files-cleanup-pending-uploads": {
        "task": "apps.files.tasks.cleanup_pending_uploads",
        "schedule": crontab(minute="50", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    # Retention: байтҳои файли ҳазфшудаи кӯҳна аз анбор бароварда мешаванд.
    # Шабона ва ҲАР РӮЗ ЯК БОР: мӯҳлат бо РӮЗ ҳисоб мешавад, кор ба анбори
    # берунӣ мебарояд ва пешфарз умуман хомӯш аст (FILE_RETENTION_ENABLED).
    "files-purge-deleted": {
        "task": "apps.files.tasks.purge_deleted_files",
        "schedule": crontab(minute="20", hour="3"),
        "options": {"queue": "files"},
    },
    # Job-ҳои воридоти CRM, ки то confirm нарасидаанд (uploaded/validating/
    # ready) ва аз CRM_IMPORT_JOB_TTL_HOURS кӯҳнатаранд -> expired. Ҳар соат
    # кофист: TTL бо соат ҳисоб мешавад ва таъхири то як соат зарар надорад.
    # Task идемпотент аст — сатри аллакай expired дигар номзад нест.
    "crm-imports-expire-stale": {
        "task": "apps.crm.tasks_imports.expire_stale_import_jobs",
        "schedule": crontab(minute="15", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    # Содироти мӯҳлатгузашта: job expired мешавад ва файли натиҷа нест мегардад,
    # то нусхаи содиротӣ аз мӯҳлаташ дарозтар дар нигоҳдорӣ намонад.
    "crm-exports-cleanup-expired": {
        "task": "apps.crm.tasks_exports.cleanup_expired_exports",
        "schedule": crontab(minute="30", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 5: идоракунии сохтмон -------------------------------------
    # Ҳамаашон идемпотентанд ва аз рӯи tenant batch кор мекунанд. Соатҳо
    # қасдан ҷудо карда шуданд: се вазифаи огоҳинома субҳи барвақт мераванд,
    # то корманд рӯзро бо рӯйхати тайёр оғоз кунад, ва вазифаҳои сангини
    # ҳисоб дар шаб.
    "construction-mark-overdue-tasks": {
        "task": "apps.construction.tasks_maintenance.mark_overdue_construction_tasks",
        "schedule": crontab(minute="5", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    "construction-notify-due-tasks": {
        "task": "apps.construction.tasks_maintenance.notify_due_tasks",
        "schedule": crontab(minute="10", hour="6"),
        "options": {"queue": "notifications"},
    },
    "construction-notify-upcoming-milestones": {
        "task": "apps.construction.tasks_maintenance.notify_upcoming_milestones",
        "schedule": crontab(minute="20", hour="6"),
        "options": {"queue": "notifications"},
    },
    "construction-mark-missed-milestones": {
        "task": "apps.construction.tasks_maintenance.mark_missed_milestones",
        "schedule": crontab(minute="30", hour="0"),
        "options": {"queue": "maintenance"},
    },
    "construction-find-missing-daily-reports": {
        "task": "apps.construction.tasks_maintenance.find_missing_daily_reports",
        "schedule": crontab(minute="40", hour="7"),
        "options": {"queue": "notifications"},
    },
    "construction-notify-overdue-defects": {
        "task": "apps.construction.tasks_maintenance.notify_overdue_defects",
        "schedule": crontab(minute="50", hour="6"),
        "options": {"queue": "notifications"},
    },
    "construction-notify-pending-inspections": {
        "task": "apps.construction.tasks_maintenance.notify_pending_inspections",
        "schedule": crontab(minute="55", hour="6"),
        "options": {"queue": "notifications"},
    },
    "construction-notify-pending-document-reviews": {
        "task": "apps.construction.tasks_maintenance.notify_pending_document_reviews",
        "schedule": crontab(minute="15", hour="7"),
        "options": {"queue": "notifications"},
    },
    "construction-refresh-analytics-cache": {
        "task": "apps.construction.tasks_maintenance.refresh_construction_analytics_cache",
        "schedule": crontab(minute="0", hour="*/2"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 6: таъминот, анбор ва таҷҳизот -------------------------------
    "procurement-mark-overdue-purchase-orders": {
        "task": "apps.procurement.tasks.mark_overdue_purchase_orders",
        "schedule": crontab(minute="15", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    "procurement-notify-expected-deliveries": {
        "task": "apps.procurement.tasks.notify_expected_deliveries",
        "schedule": crontab(minute="5", hour="7"),
        "options": {"queue": "maintenance"},
    },
    "procurement-notify-pending-approvals": {
        "task": "apps.procurement.tasks.notify_pending_procurement_approvals",
        "schedule": crontab(minute="15", hour="9"),
        "options": {"queue": "maintenance"},
    },
    "warehouse-notify-low-stock": {
        "task": "apps.warehouse.tasks.notify_low_stock",
        "schedule": crontab(minute="25", hour="6"),
        "options": {"queue": "maintenance"},
    },
    "warehouse-notify-expiring-batches": {
        "task": "apps.warehouse.tasks.notify_expiring_batches",
        "schedule": crontab(minute="35", hour="6"),
        "options": {"queue": "maintenance"},
    },
    "equipment-notify-overdue-returns": {
        "task": "apps.equipment.tasks.notify_overdue_equipment_returns",
        "schedule": crontab(minute="45", hour="8"),
        "options": {"queue": "maintenance"},
    },
    "equipment-notify-due-maintenance": {
        "task": "apps.equipment.tasks.notify_due_maintenance",
        "schedule": crontab(minute="55", hour="8"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 7: молияи лоиҳа ----------------------------------------------
    "finance-notify-overdue-invoices": {
        "task": "apps.finance.tasks.notify_overdue_invoices",
        "schedule": crontab(minute="5", hour="9"),
        "options": {"queue": "maintenance"},
    },
    "finance-notify-budget-thresholds": {
        "task": "apps.finance.tasks.notify_budget_thresholds",
        "schedule": crontab(minute="20", hour="7"),
        "options": {"queue": "maintenance"},
    },
    "finance-refresh-analytics": {
        "task": "apps.finance.tasks.refresh_finance_analytics",
        "schedule": crontab(minute="10", hour="*/2"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 8: workforce -------------------------------------------------
    "workforce-detect-absences": {
        "task": "apps.workforce.tasks.detect_worker_absences",
        "schedule": crontab(minute="30", hour="10"),
        "options": {"queue": "maintenance"},
    },
    "workforce-detect-missing-checkouts": {
        "task": "apps.workforce.tasks.detect_missing_checkouts",
        "schedule": crontab(minute="0", hour="22"),
        "options": {"queue": "maintenance"},
    },
    "workforce-notify-expiring-certifications": {
        "task": "apps.workforce.tasks.notify_expiring_certifications",
        "schedule": crontab(minute="40", hour="7"),
        "options": {"queue": "maintenance"},
    },
    "workforce-notify-expiring-documents": {
        "task": "apps.workforce.tasks.notify_expiring_worker_documents",
        "schedule": crontab(minute="50", hour="7"),
        "options": {"queue": "maintenance"},
    },
    "workforce-refresh-availability": {
        "task": "apps.workforce.tasks.refresh_worker_availability",
        "schedule": crontab(minute="20", hour="*/4"),
        "options": {"queue": "maintenance"},
    },
    "workforce-notify-pending-timesheets": {
        "task": "apps.workforce.tasks.notify_pending_timesheet_approvals",
        "schedule": crontab(minute="10", hour="9"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 9: портали муштарӣ -------------------------------------------
    # Тамға пеш аз ёддиҳонӣ меравад (00:35 -> 08:05), то муштарӣ ҳолати
    # ҲАМИН рӯзро бинад, на ҳолати дирӯзаро. Ҳарду идемпотентанд: сатри
    # аллакай ``overdue`` номзад нест ва калиди ҳаррӯза огоҳиномаи дуюмро
    # мебандад.
    "portal-mark-overdue-installments": {
        "task": "apps.portal.tasks.mark_overdue_installments",
        "schedule": crontab(minute="35", hour="0"),
        "options": {"queue": "maintenance"},
    },
    "portal-notify-installments-due-soon": {
        "task": "apps.portal.tasks.notify_installments_due_soon",
        "schedule": crontab(minute="5", hour="8"),
        "options": {"queue": "notifications"},
    },
    # --- Phase 10: Маркази назорати роҳбарият (§99) ------------------------
    # Ҳарду вазифа ИДЕМПОТЕНТанд: муҳаррики огоҳӣ бо ``fingerprint``
    # дедупликатсия мекунад (§64), гарм кардани кэш бошад upsert-и
    # детерминистист. Такрори иҷро (retry, ду worker) сатри дуюм намесозад.
    #
    # Дақиқаҳо қасдан аз вазифаҳои Phase 5–9 ҷудо гирифта шудаанд: муҳаррик
    # ``project_kpi_rows``-и вазнинро (25 пурсиш ба ҳар ширкат) меронад ва
    # ҳамзамонии он бо job-ҳои таҳлилии дигар базаро бесабаб бор мекард.
    "executive-evaluate-alert-rules": {
        "task": "apps.executive.tasks.evaluate_executive_alert_rules",
        "schedule": crontab(minute="25", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    "executive-refresh-project-health": {
        "task": "apps.executive.tasks.refresh_project_health",
        "schedule": crontab(minute="45", hour="*/4"),
        "options": {"queue": "maintenance"},
    },
    # Суратгирии ҳаррӯза (§81, §82). Соати 01:15 ҚАСДАН пас аз
    # ``portal-mark-overdue-installments`` (00:35) аст: пеш аз он қистҳои
    # ҳанӯз тамғанашуда ҳамчун «дар вақт» ях мешуданд ва графики қарзи
    # мӯҳлатгузашта абадан паст мемонд. Вазифа upsert аст ва сурати рӯзи
    # ГУЗАШТАро бознависӣ намекунад — такрори иҷро бехатар аст.
    "executive-refresh-snapshots": {
        "task": "apps.executive.tasks.refresh_executive_snapshots",
        "schedule": crontab(minute="15", hour="1"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 11: платформаи SaaS (обуна, биллинг, истифода) ---------------
    # *** ЧАРО ҲАМАИ ИНҲО СОАТИ БА СОАТ КОР МЕКУНАНД, НА ЯК БОР ДАР ШАБ ***
    # Ин ягона гурӯҳи вазифаҳоест, ки ба минтақаи вақти ХУДИ ШИРКАТ вобаста
    # аст (§33). «Нимишаб» дар система як лаҳзаи ягона надорад: ширкатҳои мо
    # метавонанд то 26 соат фарқ дошта бошанд. Иҷрои шабонаи ЯК-каратаи бо
    # вақти сервер барои нисфи муштариён дар нимаи рӯзи корӣ меафтод.
    # Вазифаҳо худашон рӯзи МАҲАЛЛИИ ҳар ширкатро ҳисоб мекунанд
    # (``company_time.company_localdate``) ва ҳамаашон ИДЕМПОТЕНТанд, бинобар
    # ин иҷрои соат ба соат бехатар аст: сатре, ки ҳанӯз номзад нест, коркард
    # намешавад, ва сатри аллакай коркардшуда такрор намегирад.
    "saas-expire-trials": {
        "task": "apps.subscriptions.tasks.expire_trials",
        "schedule": crontab(minute="5", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    # *** ЧАРО САТИ 15 ДАҚИҚА, ЯЪНЕ ПЕШ АЗ ``saas-generate-recurring-invoices``
    # (35) ***
    # Обунаи «дар охири давра бекор» набояд ҳисобномаи давраи НАВро гирад.
    # Филтри ҳисобномадиҳӣ аллакай ``cancel_at_period_end=False`` дорад, вале
    # тартиб ҳимояи дуюм аст: агар рӯзе он филтр иваз шавад, обунаи мурда то
    # ҳисобномадиҳӣ аллакай ``expired`` мешавад ва ба ҳар ҳол ҳисобнома
    # намегирад. Ҳамон мулоҳизаи «ҳисобномаи даврӣ ПЕШ аз занҷири қарз».
    "saas-expire-subscriptions": {
        "task": "apps.subscriptions.tasks.expire_subscriptions",
        "schedule": crontab(minute="15", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    "saas-notify-trials-ending": {
        "task": "apps.subscriptions.tasks.notify_trials_ending",
        "schedule": crontab(minute="20", hour="*/3"),
        "options": {"queue": "notifications"},
    },
    # Ҳисобномаи даврӣ ПЕШ аз занҷири қарз меравад (35 → 50 дақиқа): вагарна
    # ``process_past_due`` метавонист ширкатеро ҷазо диҳад, ки ҳисобномаи
    # давраи наваш ҳанӯз бароварда нашуда буд.
    "saas-generate-recurring-invoices": {
        "task": "apps.subscriptions.tasks.generate_recurring_invoices",
        "schedule": crontab(minute="35", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    "saas-process-past-due": {
        "task": "apps.subscriptions.tasks.process_past_due",
        "schedule": crontab(minute="50", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    "saas-notify-invoices-due": {
        "task": "apps.subscriptions.tasks.notify_invoices_due",
        "schedule": crontab(minute="40", hour="*/6"),
        "options": {"queue": "notifications"},
    },
    # Сурати истифода ва созишдиҳии анбор — вазифаҳои вазнинтар, бинобар ин
    # камтар-камтар ва дар соатҳои камбор.
    "saas-capture-usage-snapshots": {
        "task": "apps.subscriptions.tasks.capture_usage_snapshots",
        "schedule": crontab(minute="10", hour="*/6"),
        "options": {"queue": "maintenance"},
    },
    "saas-reconcile-storage-usage": {
        "task": "apps.subscriptions.tasks.reconcile_storage_usage",
        "schedule": crontab(minute="55", hour="2"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 12: муҳаррики webhook ---------------------------------------
    # *** ЧАРО SWEEP ҲАР 5 ДАҚИҚА ВА ЧАРО ӮМУМАН ЛОЗИМ АСТ ***
    # Ҷадвали такрори таҳвил бо ``countdown``-и Celery партофта мешавад ва он
    # дар БРОКЕР зиндагӣ мекунад. Restart-и Redis (ё куштани worker бо
    # ``acks_late``) чунин паёмро гум мекунад — ва таҳвил абадӣ дар
    # ``pending`` мемонд, бе ҳеҷ аломати намоён. Ҳолати ҲАҚИҚӢ дар база аст
    # (``WebhookDelivery.next_attempt_at``) ва ин вазифа маҳз аз он мехонад.
    # Фосилаи 5 дақиқа аз кӯтоҳтарин қадами backoff (1 дақиқа) бузургтар аст,
    # бинобар ин sweep дар роҳи муқаррарӣ амалан ҳеҷ чиз намеёбад ва сарбории
    # иловагӣ намедиҳад — вай МУДОФИАИ ДУЮМ аст, на ҷадвали асосӣ.
    "webhooks-sweep-retries": {
        "task": "apps.integrations.tasks_webhook.sweep_webhook_retries",
        "schedule": crontab(minute="*/5"),
        "options": {"queue": "webhooks"},
    },
    # Журнали таҳвил зуд мерӯяд (ҳазорҳо сатр дар як рӯз барои як ширкати
    # фаъол). Тозакунӣ як бор дар шаб кофист ва танҳо сатрҳои НИҲОИИ аз
    # ``WEBHOOK_DELIVERY_RETENTION_DAYS`` кӯҳнатарро мебарад.
    "webhooks-purge-deliveries": {
        "task": "apps.integrations.tasks_webhook.purge_webhook_deliveries",
        "schedule": crontab(minute="25", hour="3"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 13: маркази ҳуҷҷат --------------------------------------------
    # Индекси ҳуҷҷат ҲОСИЛАВӢ аст: он аз 24 модели домен сохта мешавад ва
    # ҳеҷ маълумоти худро надорад. То васл шудани сигналҳо (мавҷи 1) ин ҷадвал
    # ЯГОНА роҳи пур шудани он аст — ниг. қарзи ошкор дар
    # `apps/documents/services_index.py`.
    #
    # 【ЧАРО СОАТИ 4:15 ВА ЯК БОР ДАР ШАБ】Reindex тамоми ҷадвалҳои ҳуҷҷати
    # ҳар ширкатро мехонад — ин гаронтарин кори даврии лоиҳа аст. Он баъд аз
    # `webhooks-purge-deliveries` (3:25) гузошта шудааст, то ду кори вазнин
    # рӯи як база рост наоянд.
    "documents-rebuild-index": {
        "task": "apps.documents.tasks.rebuild_document_index",
        "schedule": crontab(minute="15", hour="4"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 14 W0-B: retention-и огоҳинома -------------------------------
    # Ҷадвали `notifications_notification` аз ҳама зудтар мерӯяд (як ширкат бо
    # 50 корманд ва 20 рӯйдод дар як рӯз = 1000 сатр/рӯз) ва ба ҲАР дархости
    # рӯйхати огоҳинома дахл мекунад. Бар хилофи файл ва журнали аудит он
    # ҳуҷҷат НЕСТ — балки НУСХАИ сигнал, ва далели аслӣ дар ҷадвали домен
    # мемонад; бинобар ин тозакунӣ пешфарз ФАЪОЛ аст (ниг. docstring-и
    # `purge_notifications`). Сатри НОХОНДА ҳеҷ гоҳ ҳазф намешавад.
    #
    # Шабона ва ҲАР РӮЗ ЯК БОР: мӯҳлат бо РӮЗ ҳисоб мешавад. Соати 4:45
    # ПАС аз `documents-rebuild-index` (4:15) гузошта шудааст, то ду кори
    # вазнин рӯи як база рост наоянд — ҳамон қоидаи 3:25/4:15.
    "notifications-purge": {
        "task": "apps.notifications.tasks.purge_notifications",
        "schedule": crontab(minute="45", hour="4"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 14 W1-A: иҷрои таъхири соатҳои хомӯшӣ ------------------------
    # *** ЧАРО ИН ВАЗИФА ҲАТМИСТ, ГАРЧАНДЕ ``eta`` АЛЛАКАЙ ГУЗОШТА МЕШАВАД ***
    # ``send_notification`` ҳангоми ба таъхир афтодани паём ду кор мекунад:
    # сатри `deferred` бо `scheduled_for` менависад ВА `release_deferred_delivery`
    # -ро бо `eta` мепартояд. `eta` дар БРОКЕР зиндагӣ мекунад — restart-и
    # Redis (ё куштани worker бо `acks_late`) онро гум мекунад, ва он гоҳ паём
    # АБАДӢ намеравад, бе ягон аломати намоён. Ҳақиқат дар база аст
    # (`DeliveryAttempt.scheduled_for`) ва ин вазифа маҳз аз он мехонад — айнан
    # ҳамон қарори `webhooks-sweep-retries`-и Phase 12, ки дар QA-и зинда
    # арзиши худро исбот кард.
    #
    # Навбати `notifications` (на `maintenance`): вазифа худи таҳвилро ба
    # ҳаракат меорад ва набояд паси кори вазнини хидматӣ дар навбат истад.
    "notifications-flush-deferred": {
        "task": "apps.notifications.tasks.flush_deferred_deliveries",
        "schedule": crontab(minute=f"*/{DEFERRED_FLUSH_MINUTES}"),
        "options": {"queue": "notifications"},
    },
    # --- Phase 17: доменҳо, нигоҳдорӣ ва ду ваъдаи иҷронашудаи кӯҳна ----------
    #
    # 【СЕ САБТИ ПОЁН СЕ TASK-И АЛЛАКАЙ НАВИШТАШУДАРО ЗИНДА МЕКУНАНД】
    # Ҳар се `@shared_task`-и дуруст доштанд, дар `tasks.py`-и барел эълон шуда
    # буданд ва тестҳои воҳиди худро доштанд — вале дар ҲЕҶ ҷадвал набуданд.
    # Яъне онҳо ҳеҷ гоҳ иҷро намешуданд ва ҳеҷ сигнали нокомӣ намедоданд:
    # хомӯшии комил, ки танҳо аз рафтори «фича кор намекунад» маълум мешавад.
    #
    # 【ЧАРО ИН СИНФИ ХАТО БА ЧАШМ НАМЕРАСИД】`test_celery_task_registry.py`
    # маҳз барои гирифтани он навишта шудааст, вале рӯйхати `EXPECTED_TASKS`-и
    # он ДАСТӢ аст. Task-е, ки касе ба он рӯйхат илова накард, аз санҷиш
    # комилан берун мемонад — ҳамон камбудии «рӯйхати дастӣ» дар `REQUIRED_DOMAINS`.
    "public-site-recheck-domains": {
        # Сабти DNS дарҳол паҳн намешавад: TTL-и зона метавонад соатҳо бошад.
        # Бе такрорсанҷӣ корбар сабтро дуруст мегузошт, «Ноком» мегирифт ва
        # бояд худаш дар ёд медошт, ки баъд аз як соат боз кӯшиш кунад.
        "task": "apps.public_site.tasks.recheck_pending_domains",
        "schedule": crontab(minute="*/15"),
        "options": {"queue": "maintenance"},
    },
    "public-site-content-schedule": {
        # ВАЪДАИ ИҶРОНАШУДАИ Phase 4. `publish_at`/`unpublish_at` дар модел,
        # serializer, api-client ва саҳифаи CMS пурра дастрасанд — маркетолог
        # «пагоҳ соати 09:00 нашр кун» мегузошт ва саҳифа ҲЕҶ ГОҲ нашр намешуд.
        # Худи `tasks.py`-и он файл менависад, ки ном маҳз `tasks` аст, зеро
        # autodiscovery танҳо инро мебинад — вале ҷадвал фаромӯш шуда буд.
        "task": "apps.public_site.tasks.run_content_schedule",
        "schedule": crontab(minute="*/5"),
        "options": {"queue": "maintenance"},
    },
    # --- Phase 17.5: риояи қонун ---------------------------------------------
    "compliance-exports-cleanup-expired": {
        # Архиви содирот ТАМОМИ PII-и ширкатро дар ЯК файл дорад. Бе ин task он
        # пас аз анҷоми мӯҳлат ҳам абадӣ дар анбор мемонд — яъне маҳз ҳамон
        # хатаре, ки худи фича барои идора кардани он сохта шудааст.
        "task": "apps.compliance.tasks.cleanup_expired_data_exports",
        "schedule": crontab(minute="40", hour="*/1"),
        "options": {"queue": "maintenance"},
    },
    "compliance-process-due-deletions": {
        # Давра бо РӮЗ ҳисоб мешавад, пас як бор дар шаб кофист. Худи task
        # пешфарз ХОМӮШ аст (`COMPLIANCE_DELETION_ENABLED=False`) — ҳамон
        # қоидаи `AUDIT_RETENTION_ENABLED`: амали бебозгашт набояд танҳо аз
        # мавҷудияти сабти beat оғоз шавад.
        "task": "apps.compliance.tasks.process_due_account_deletions",
        "schedule": crontab(minute="50", hour="3"),
        "options": {"queue": "maintenance"},
    },
    "cleanup-expired-refresh-tokens": {
        # `OutstandingToken`/`BlacklistedToken`-и SimpleJWT бе ҳеҷ тозакунӣ
        # меафзуданд: дар базаи dev 10 057 сатр ҷамъ шуда буд, ки 58%-аш аллакай
        # мӯҳлаташ гузашта буд.
        #
        # Ин ҷадвалҳо аз посбони `test_every_declared_task_is_reachable` низ
        # берун монда буданд, зеро SimpleJWT фармони `flushexpiredtokens`-и
        # management дорад, на task-и Celery — яъне посбон онро дида
        # наметавонист. Task-и худамон ин холигоҳро мебандад.
        "task": "apps.authentication.tasks.cleanup_expired_refresh_tokens",
        "schedule": crontab(minute="20", hour="3"),
        "options": {"queue": "maintenance"},
    },
    "audit-cleanup-events": {
        # Сиёсати нигоҳдории аудит навишта шуда буд (`apps/audit/retention.py`
        # бо batch, dry-run ва амалҳои ҲИМОЯШУДА), вале ҳеҷ гоҳ иҷро намешуд.
        # `AUDIT_RETENTION_ENABLED` пешфарз `False` аст, пас ин сабт худ ба худ
        # чизе намебарад — он танҳо парчамро КОРӢ мекунад. Бе он парчам
        # маънои худро надошт: рӯшан кардани он ҳам ҳеҷ таъсир намедод.
        "task": "apps.audit.retention.cleanup_audit_events",
        "schedule": crontab(minute="40", hour="3"),
        "options": {"queue": "maintenance"},
    },
}

# --- Нигоҳдории журнали audit (§16) -----------------------------------------
# *** ЧАРО ИН КАЛИДҲО ИН ҶО ПАЙДО ШУДАНД (Phase 18.1) ***
#
# `apps/audit/retention.py` сиёсати пурраи нигоҳдорӣ дорад (batch, dry-run,
# амалҳои ҲИМОЯШУДА) ва сабти beat-и `audit-cleanup-events` онро ҳар шаб
# даъват мекунад. Вале ҳеҷ як аз калидҳои зерин дар ҳеҷ файли settings эълон
# НАШУДА БУД: `retention.py` онҳоро бо `getattr(settings, ..., default)`
# мехонад, ва `getattr` дар набудани атрибут ба default мефарояд. Натиҷа:
# `AUDIT_RETENTION_ENABLED` ҳамеша `False` буд ва task ҳар шаб
# `reason="disabled"` бармегардонд. Гузоштани `AUDIT_RETENTION_ENABLED=true`
# дар `.env` ҲЕҶ ТАЪСИР надошт — `env()` барои он даъват намешуд. Яъне фича
# танҳо бо тағйири КОД фаъол мешуд.
#
# Эълони ошкор танзимотро ба муҳит мебарорад ва ҳамзамон онро дар як ҷо
# намоён мекунад — ҳамон қоидаи `APPROVAL_DELEGATION_MAX_DAYS`.
#
# 【ПЕШФАРЗ ХОМӮШ МЕМОНАД】Эълон кардан маънои фаъол кардан НЕСТ. Ҳазфи
# журнали audit бебозгашт аст ва бояд қарори ОШКОРи оператор бошад.
AUDIT_RETENTION_ENABLED = env.bool("AUDIT_RETENTION_ENABLED", default=False)
#: Танҳо ҳисоб кун ва ҳисобот деҳ — ҳеҷ чиз ҳазф накун. Роҳи дурусти санҷиши
#: сиёсат ПЕШ аз `AUDIT_RETENTION_ENABLED=true`.
AUDIT_RETENTION_DRY_RUN = env.bool("AUDIT_RETENTION_DRY_RUN", default=False)
#: Пас аз чанд рӯз ҳодисаи audit ҳазфшаванда мешавад (пешфарзи `retention.py`
#: 365 аст ва ин ҷо такрор мешавад, то оператор рақамро БИБИНАД).
AUDIT_RETENTION_DAYS = env.int("AUDIT_RETENTION_DAYS", default=365)
#: Андозаи порчаи ҳазф — транзаксияи азим ва қулфи дарози ҷадвалро пешгирӣ
#: мекунад (ҳамон тартиби `FILE_RETENTION_BATCH_SIZE`).
AUDIT_RETENTION_BATCH_SIZE = env.int("AUDIT_RETENTION_BATCH_SIZE", default=1_000)
#: Префиксҳои action, ки ҲЕҶ ГОҲ ҳазф намешаванд — далели ҳуқуқӣ/амниятӣ.
#: Аз муҳит ГИРИФТА НАМЕШАВАД: як сатри нодурусти `.env` (масалан навиштани
#: рӯйхати кӯтоҳтар) занҷири далели вурудро хомӯшона ҳазфшаванда мекард.
#: `retention.py` бе ин атрибут ҳам ҳамин рӯйхатро дорад; такрори ошкор
#: барои оператор аст, на барои танзим.
AUDIT_PROTECTED_ACTIONS = ["auth.", "role.", "membership."]
#: Ҳодисаҳои `critical` ҳеҷ гоҳ ҳазф намешаванд — ҳамон сабаб, ҳамон қоида.
AUDIT_RETENTION_PROTECTED_SEVERITIES = ["critical"]
#: Мӯҳлати ҷудо барои ширкати мушаххас: ``{"<company_uuid>": 730}``. Пешфарз
#: холӣ — ҳама ба `AUDIT_RETENTION_DAYS` тобеанд.
AUDIT_RETENTION_COMPANY_DAYS: dict[str, int] = {}

# --- Email (dev: Mailpit or console) ---------------------------------------
EMAIL_BACKEND = env("EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend")
EMAIL_HOST = env("EMAIL_HOST", default="localhost")
EMAIL_PORT = env.int("EMAIL_PORT", default=1025)
EMAIL_HOST_USER = env("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = env.bool("EMAIL_USE_TLS", default=False)
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", default="no-reply@buildhub.local")

# --- Биллинги платформа (Phase 11.9) ----------------------------------------
# Секрети HMAC-и webhook-и provider-и пардохт.
#
# *** ЧАРО ПЕШФАРЗ ХОЛИСТ ВА ЧАРО ИН ДУРУСТ АСТ ***
# Ҳар пешфарзи «кории» дар код (``"dev-secret"``) рӯзе ба production мерафт ва
# ҳар кас метавонист webhook-и қалбакӣ фиристад — яъне ҳисобномаро бе пул
# «пардохтшуда» кунад. Сатри холӣ маънои fail-CLOSED дорад:
# ``ManualProvider.verify_signature`` ``False`` бармегардонад ва ҲАР дархост
# 400 мегирад. Барои муҳити воқеӣ он аз env гузошта мешавад ва ҳеҷ гоҳ ба лог
# ё ба ҷавоби API намеравад.
BILLING_WEBHOOK_SECRET = env("BILLING_WEBHOOK_SECRET", default="")

# --- Provider-и ВОҚЕИИ пардохт (Phase 17.1) ---------------------------------
# *** ЧАРО ХОЛӢ БУДАНИ КАЛИД PROVIDER-РО АЗ РЕЕСТР ТАМОМАН МЕБАРОРАД ***
# Ин аз «demo mode»-и хомӯш ФАРҚ дорад. Provider-и воқеии бе калид, ки дар
# каталог мемонад, ду роҳи бад дошт: ё ҳар даъвати ӯ ба хатои норавшани шабака
# меафтод, ё касе барои «қулайии тест» ба ӯ шохаи қалбакии «пардохт шуд»
# менавишт — маҳз ҳамон чизе, ки ``apps/subscriptions/billing_providers.py``
# манъ мекунад. Набудани пурра дар реестр ягона ҷавоби ростқавлона медиҳад:
# ``billing_payment_provider_unknown`` (422).
STRIPE_SECRET_KEY = env("STRIPE_SECRET_KEY", default="")
# Сирри имзои webhook-и Stripe (``whsec_…``). Холӣ = fail-CLOSED, ҳамон қоидаи
# ``BILLING_WEBHOOK_SECRET``: бе он ``verify_signature`` ҳамеша ``False``
# медиҳад ва ҳеҷ «пардохт шуд»-и тасдиқнашуда қабул намешавад.
STRIPE_WEBHOOK_SECRET = env("STRIPE_WEBHOOK_SECRET", default="")
# Асоси API. Аз муҳит гирифта мешавад, то тестҳои интегратсионӣ ба сервери
# сохта (mock) ишора кунанд ва ҳеҷ гоҳ ба Stripe-и ВОҚЕӢ нараванд.
STRIPE_API_BASE = env("STRIPE_API_BASE", default="https://api.stripe.com/v1")
# Версияи API-и Stripe МУСТАҲКАМ гузошта мешавад: бе он Stripe версияи
# ҳисобро мегирад ва навсозии он метавонад сохти ҳодисаро бе ҳеҷ тағйири коди
# мо иваз кунад — яъне webhook-и биллинг рӯзе бе deploy вайрон мешуд.
STRIPE_API_VERSION = env("STRIPE_API_VERSION", default="2024-06-20")
# *** ЧАРО TIMEOUT МУҲИМ АСТ ***
# Даъвати provider дар ДОХИЛИ транзаксия меравад (ниг. docstring-и
# ``services_subscription``) ва то анҷоми он қулфи сатри обуна нигоҳ дошта
# мешавад. Бе timeout-и кӯтоҳ як Stripe-и сустҷавоб пайвастҳои базаро банд
# мекард.
STRIPE_TIMEOUT_SECONDS = env.float("STRIPE_TIMEOUT_SECONDS", default=15.0)
# Тирезаи қабули имзои webhook (сония) — ҳимоя аз replay. Ҳамон 300-и
# ``apps/integrations/signing.DEFAULT_TOLERANCE_SECONDS``.
STRIPE_WEBHOOK_TOLERANCE_SECONDS = env.int("STRIPE_WEBHOOK_TOLERANCE_SECONDS", default=300)
# Валютаҳое, ки Stripe воқеан қабул мекунад. ``TJS`` дар ин рӯйхат НЕСТ ва
# наметавонад бошад — Stripe онро намедонад. Дарвоза дар тарафи МО меистад, то
# хато бо сабаби фаҳмо барояд, на дар ҷавоби ношиноси provider.
STRIPE_CURRENCIES = env.list("STRIPE_CURRENCIES", default=["USD"])

# Provider-и пешфарз барои ``POST /billing/invoices/{id}/checkout/``, вақте
# мизоҷ онро ошкоро намегӯяд. Қимати ба реестри ЗИНДА нарасида ба ``manual``
# бармегардад — ниг. ``billing_providers.default_provider_code``.
BILLING_DEFAULT_PROVIDER = env("BILLING_DEFAULT_PROVIDER", default="manual")
# Асоси URL-и бозгашт пас аз саҳифаи пардохти мизбонӣ.
#
# *** ЧАРО АСОС ҲАМЕША АЗ ИН ҶО МЕОЯД ***
# Мизоҷ танҳо РОҲ (``/billing/invoices``) фиристода метавонад ва он ба ҳамин
# асос часпонида мешавад. Қабули URL-и мутлақ аз body ин сарҳадро ба redirect-и
# кушода табдил медод: провайдер браузери корбарро пас аз пардохт маҳз ба он
# мебарад, ва саҳифаи бегона ба чашми ӯ қисми ҷараёни пардохти МО менамуд.
BILLING_CHECKOUT_RETURN_URL_BASE = env(
    # 【ЧАРО 8081/settings/billing, НА 3001/billing】Ду хато дар як сатр буд:
    # dashboard роҳи `/billing` УМУМАН надорад (он `/settings/billing` аст), ва
    # порти 3001 порти МУСТАҚИМИ контейнер аст, ки аз nginx мегурезад — яъне
    # баргашт аз провайдер ҳам ба роҳи вайрон ва ҳам ба сарҳади нодуруст
    # мерафт. Дар зинда ин `…/billing/settings/billing/invoices` медод.
    "BILLING_CHECKOUT_RETURN_URL_BASE",
    default="http://localhost:8081/settings/billing",
)

# --- Интегратсияҳо: калидҳои API ва webhook-ҳо (Phase 12) --------------------
# *** ТАМҒАИ МУҲИТ ***
# Калиди хом сохти ``<тамға><prefix>.<secret>`` дорад. Тамға дар база нигоҳ
# дошта НАМЕШАВАД ва танҳо барои ОДАМ аст: калиди санҷишӣ бояд дар screenshot
# ё дар тикети дастгирӣ дар як нигоҳ аз калиди воқеӣ фарқ кунад. Ҳангоми
# ХОНДАН ҳарду тамға қабул мешаванд (ниг. ``ApiKeyAuthentication``), вагарна
# нусхабардории базаи production ба stage ҳамаи калидҳоро якбора мешикаст.
API_KEY_PREFIX_LIVE = env("API_KEY_PREFIX_LIVE", default="bh_live_")
API_KEY_PREFIX_TEST = env("API_KEY_PREFIX_TEST", default="bh_test_")
#: Фосилаи навсозии ``last_used_at`` (сония).
#:
#: Бе фосила ҳар ``GET``-и танҳо-хониш ба як навиштани база табдил меёфт ва
#: интегратсияи серкор ҷадвали калидҳоро қулфбандӣ мекард. Дақиқии «кай охирин
#: бор истифода шуд» то як дақиқа комилан кофист.
API_KEY_LAST_USED_INTERVAL_SECONDS = env.int("API_KEY_LAST_USED_INTERVAL_SECONDS", default=60)

# *** САРҲАДЕ, КИ КАЛИД ДАР ОН УМУМАН ҚАБУЛ МЕШАВАД ***
# ``ApiKeyAuthentication`` дар ``DEFAULT_AUTHENTICATION_CLASSES`` меистад, яъне
# ба ҲАР endpoint-и система мерасад. Бе ин рӯйхат як калиди ``crm.read``
# метавонист ба ``/api/v1/finance/…`` фиристода шавад ва он ҷо кор мекард:
# сарҳади дохилӣ ``HasApiKeyScope`` надорад ва танҳо RBAC-и узвиятро месанҷад —
# яъне тамоми системаи доираҳо як қадам паҳлӯ карда мешуд. Рӯйхат ҳамон
# дарвозаро дар ЯК ҷои намоён нигоҳ медорад.
API_KEY_ALLOWED_PATH_PREFIXES = env.list("API_KEY_ALLOWED_PATH_PREFIXES", default=["/api/ext/v1/"])

# *** ЧАРО ПЕШФАРЗИ DEV ОШКОРО «БАД» АСТ ***
# Сирри webhook-и МИЗОҶ дар база рамзгузорӣ мешавад (мавҷи W0-B). Пешфарзи
# «кории» дар код рӯзе ба production мерафт, бинобар ин пешфарз тамғаи
# ``dev-…``-и намоён дорад ва ``config/settings/production.py`` онро ба
# рӯйхати сирри ҲАТМӢ дохил мекунад — ҳамон намунаи ``TOTP_ENCRYPTION_KEY``.
WEBHOOK_ENCRYPTION_KEY = env(
    "WEBHOOK_ENCRYPTION_KEY", default="dev-not-secret-32bytes-fernet-key-00000000000="
)
#: Timeout-и як кӯшиши таҳвил (сония). Кӯтоҳ қасдан: endpoint-и сустҷавоби як
#: мизоҷ набояд worker-и навбати ``webhooks``-ро дақиқаҳо банд кунад.
WEBHOOK_DELIVERY_TIMEOUT = env.int("WEBHOOK_DELIVERY_TIMEOUT", default=10)
#: Шумораи умумии кӯшишҳо (аввалин + такрорҳо).
WEBHOOK_MAX_ATTEMPTS = env.int("WEBHOOK_MAX_ATTEMPTS", default=5)

# *** ПАРЧАМИ ЯГОНАИ «ҲАДАФИ МАҲАЛЛӢ ИҶОЗАТ АСТ» ***
# Дар муҳити маҳаллӣ разработчик бояд ба ``http://localhost:8000/hook``
# фиристода тавонад, вагарна интегратсияро умуман санҷида намешавад. Вале ин
# иҷозат ба ``DEBUG`` ТАНҲО баста нест: ``DEBUG`` рӯзе метавонад дар
# staging-и ба интернет кушода ``True`` шавад ва он гоҳ тамоми дарвозаи SSRF
# хомӯшона меафтод. Парчами ОШКОР ин хатарро намоён мекунад;
# ``config/settings/production.py`` онро МУСТАҲКАМ ``False`` мекунад ва аз
# муҳит НАМЕГИРАД. Он якбора се чизро мекушояд: схемаи ``http://``, порти
# дилхоҳ ва суроғаҳои хусусӣ/loopback — ниг. ``apps/integrations/ssrf.py``.
WEBHOOK_ALLOW_LOCAL = env.bool("WEBHOOK_ALLOW_LOCAL", default=DEBUG)
#: Чанд рӯз журнали таҳвил нигоҳ дошта мешавад (``purge_webhook_deliveries``).
#: Танҳо сатрҳои НИҲОӢ ҳазф мешаванд — ``pending``-и кӯҳна метавонад натиҷаи
#: қатъии дуру дароз бошад ва ҳазфи он рӯйдоди мизоҷро бесадо гум мекард.
WEBHOOK_DELIVERY_RETENTION_DAYS = env.int("WEBHOOK_DELIVERY_RETENTION_DAYS", default=30)

# --- Object storage (S3 / MinIO) -------------------------------------------
FILE_STORAGE_BACKEND = env("FILE_STORAGE_BACKEND", default="local")  # local|s3
AWS_ACCESS_KEY_ID = env("S3_ACCESS_KEY", default="")
AWS_SECRET_ACCESS_KEY = env("S3_SECRET_KEY", default="")
AWS_STORAGE_BUCKET_NAME = env("S3_BUCKET", default="buildhub")
AWS_S3_ENDPOINT_URL = env("S3_ENDPOINT_URL", default="http://localhost:9000")
# Browser-reachable endpoint used to SIGN client-facing (up/download) URLs. In
# Docker the server talks to MinIO at the internal host (e.g. http://minio:9000),
# but a presigned URL handed to the browser must be signed for a host the browser
# can resolve. Defaults to the internal endpoint for single-host/local setups.
AWS_S3_PUBLIC_ENDPOINT_URL = env("S3_PUBLIC_ENDPOINT_URL", default=AWS_S3_ENDPOINT_URL)
AWS_S3_REGION_NAME = env("S3_REGION", default="us-east-1")
AWS_S3_USE_SSL = env.bool("S3_USE_SSL", default=False)
# Умри URL-и имзошуда. Он бояд аз `PUBLIC_SITE_CACHE_TTL` ХЕЛЕ дарозтар
# бошад — сабаб дар шарҳи ҳамон танзимот (ҷавоби кэшшуда набояд имзои
# мурдаро дар бар гирад). 900с ҳам ISR-и Next (60с) ва ҳам кэши сайти
# оммавӣ (120с) -ро бо захираи калон мепӯшонад.
FILE_SIGNED_URL_TTL = env.int("FILE_SIGNED_URL_TTL", default=900)  # seconds
FILE_MAX_UPLOAD_BYTES = env.int("FILE_MAX_UPLOAD_BYTES", default=26_214_400)  # 25 MiB
FILE_ALLOWED_CONTENT_TYPES = env.list(
    "FILE_ALLOWED_CONTENT_TYPES",
    default=[
        "image/png",
        "image/jpeg",
        "image/webp",
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-excel",
        "text/csv",
        # --- Замимаҳои CRM (Phase 3E1): office ва аудио барои сабти занг ---
        # Замимаҳои CRM аз ҲАМОН қубури ягонаи ``files.initiate_upload``
        # мегузаранд, бинобар ин навъҳои иловагӣ маҳз дар ин рӯйхати умумӣ
        # кушода мешаванд; қоидаҳои сахттари ҳар навъи замима (расм барои
        # photo, аудио танҳо барои call_recording) дар
        # ``apps/crm/services_attachments.py`` санҷида мешаванд.
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "audio/mpeg",
        "audio/wav",
        "audio/ogg",
    ],
)

# --- Давраи ҳаёти файл (W2-A): ятимҳо ва retention ---------------------------
#: Пас аз чанд СОАТ боркунии нотамом (сатри ``pending``, ки ҳеҷ гоҳ ``complete``
#: нашуд) «ятим» ҳисоб мешавад — ``apps.files.tasks.cleanup_pending_uploads``.
#:
#: 【ЧАРО 24 СОАТ, НА ЧАНД ДАҚИҚА】TTL бояд аз ``FILE_SIGNED_URL_TTL`` (300
#: сония) ХЕЛЕ дарозтар бошад: боркунӣ метавонад дароз кашад, мизоҷ метавонад
#: URL-и нав гирад, ва қадами ``complete`` метавонад ПАС аз навишта шудани
#: байтҳо ноком шавад. TTL-и кӯтоҳ файли ВОҚЕАН боршударо мебурд. Ин ҳамон
#: рақами ``CRM_ATTACHMENT_PENDING_TTL_HOURS`` аст ва қасдан ҳамон: ду
#: тозакунӣ ба ҳамон қубур нигоҳ мекунанд ва мӯҳлатҳои гуногун рафтори
#: нофаҳморо медоданд.
FILE_PENDING_TTL_HOURS = env.int("FILE_PENDING_TTL_HOURS", default=24)
#: Андозаи батчи як иҷрои тозакунӣ (сатрҳои боқимонда иҷрои навбатӣ мегиранд).
FILE_PENDING_CLEANUP_BATCH_SIZE = env.int("FILE_PENDING_CLEANUP_BATCH_SIZE", default=200)

#: Оё байтҳои файли soft-delete-шудаи кӯҳна аз анбор бароварда шаванд.
#:
#: 【ЧАРО ПЕШФАРЗ ХОМӮШ】Ҳамон қоидаи ``AUDIT_RETENTION_ENABLED``: тозакунии
#: ХУДКОРи ҳуҷҷати мизоҷ бе қарори ОШКОРи ӯ хатарнок аст. Ҳангоми хомӯш будан
#: task ҳисоб мекунад ва лог менависад, вале ҳеҷ байтро даст намерасонад.
FILE_RETENTION_ENABLED = env.bool("FILE_RETENTION_ENABLED", default=False)
#: Пас аз чанд рӯзи soft-delete байтҳо аз анбор бароварда мешаванд. САТРИ
#: БАЗА ва сабтҳои audit ҲАМЕША мемонанд — вагарна занҷири ``PROTECT`` мешикаст
#: ва ҷавоби «ин файл кай ва аз ҷониби кӣ гузошта шуда буд» абадӣ гум мешуд.
FILE_RETENTION_DAYS = env.int("FILE_RETENTION_DAYS", default=90)
#: Андозаи батчи як иҷрои retention.
FILE_RETENTION_BATCH_SIZE = env.int("FILE_RETENTION_BATCH_SIZE", default=200)

#: Ҳадди давомнокии як делегатсияи тасдиқ (рӯз).
#:
#: 【ЧАРО ҲАД УМУМАН ҲАСТ】Делегатсия ҳуқуқи қарори як корбарро ба дигаре
#: медиҳад. Делегатсияи БЕОХИР ҳамон эскалатсияи имтиёзест, ки Phase 12 дар
#: калидҳои API баст: он як маротиба сохта мешавад ва баъд касе онро аз ёд
#: мебарорад. Мӯҳлати ҳатмӣ маҷбур мекунад, ки супориш даврӣ аз нав тасдиқ
#: шавад.
#:
#: `services_delegation.max_delegation_days()` инро бо `getattr` мехонад ва
#: ҳангоми набудан ба пешфарзи сахтгиронаи худ меафтад — вале калид ин ҷо
#: ОШКОРО эълон мешавад, чун ҳар танзимоти монанди лоиҳа
#: (`IDEMPOTENCY_TTL_SECONDS`, `WEBHOOK_MAX_ATTEMPTS`): танзимоти пинҳон,
#: ки танҳо дар як файли сервис ном дорад, барои оператор ёфтанашаванда аст.
APPROVAL_DELEGATION_MAX_DAYS = env.int("APPROVAL_DELEGATION_MAX_DAYS", default=180)

# --- Cookie-ҳои аутентификатсия (refresh дар HttpOnly) ----------------------
# `refresh` дар cookie-и HttpOnly нигоҳ дошта мешавад, бинобар ин браузер
# бояд иҷозати фиристодани cookie-ро дошта бошад (CORS credentials).
AUTH_COOKIE_SAMESITE = env("AUTH_COOKIE_SAMESITE", default="Lax")
AUTH_COOKIE_DOMAIN = env("AUTH_COOKIE_DOMAIN", default="")

# Сарлавҳаи X-Forwarded-Host ТАНҲО вақте эътимоднок аст, ки дар пеши backend
# reverse proxy-и худи мо (nginx) истодааст. Пешфарз False — муҳити нав ҳеҷ
# гоҳ «худ аз худ» ба сарлавҳаи ҷаълшаванда бовар намекунад.
TRUSTED_PROXY = env.bool("TRUSTED_PROXY", default=False)

# --- DRF --------------------------------------------------------------------
REST_FRAMEWORK = {
    # Тартиб МАЪНОДОР аст: JWT аввал мемонад, зеро амалан ҳамаи дархостҳо аз
    # мизи корӣ меоянд ва набояд аз санҷиши иловагӣ гузаранд. Ҳар ду синф
    # калимаи калидии сарлавҳаи ХУДРО мешиносад ва ҳангоми надидани он ``None``
    # бармегардонад — бинобар ин бархӯрд вуҷуд надорад (Phase 12).
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "apps.authentication.auth_backends.CompanyJWTAuthentication",
        "apps.authentication.auth_backends.ApiKeyAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": ("rest_framework.permissions.IsAuthenticated",),
    "DEFAULT_PAGINATION_CLASS": "apps.common.pagination.DefaultPageNumberPagination",
    "PAGE_SIZE": 25,
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.OrderingFilter",
        "rest_framework.filters.SearchFilter",
    ),
    "EXCEPTION_HANDLER": "apps.common.api.exception_handler.buildhub_exception_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    # *** ЧАРО ИН ОШКОРО ЭЪЛОН МЕШАВАД ***
    #
    # Ин пешфарзи ХУДИ DRF аст ва бе ин сатр ҳам ҳамин тавр кор мекунад — вале
    # маҳз ҳамин ҷои хатарнокаш аст. Тамоми қарордоди пули маҳсулот ба он такя
    # мекунад, ки `Decimal` ҳамчун САТР меояд: мизоҷон `typeof x === "string"`
    # месанҷанд, ва `float` дар ин лоиҳа барои пул МАНЪ аст.
    #
    # Агар касе рӯзе ин пешфарзро иваз кунад (ё нусхаи DRF онро иваз кунад),
    # ҳар маблағ ба рақами JSON табдил меёбад, санҷиши мизоҷ хомӯшона меафтад ва
    # саҳифа «шартнома нест» менависад — на хато, балки ҶАВОБИ ДУРӮҒ. Маҳз ҳамин
    # ҳолат дар саҳифаи объекти портал ёфт шуд.
    #
    # Эълони ошкор қарордодро аз пешфарзи ноаёни китобхонаи бегона ба танзимоти
    # ХУДИ мо мекӯчонад.
    "COERCE_DECIMAL_TO_STRING": True,
    "DEFAULT_THROTTLE_CLASSES": ("rest_framework.throttling.ScopedRateThrottle",),
    # *** ЧАРО `NUM_PROXIES` ЛОЗИМ АСТ ***
    # Бе он DRF барои калиди throttle элементи ЧАПТАРИНи `X-Forwarded-For`-ро
    # мегирад — маҳз ҳамон қиматеро, ки клиент худаш менависад. Яъне пас аз
    # `429` як дархост бо `X-Forwarded-For: 203.0.113.7` сатили НАВ мегирифт ва
    # ҳар ҳадди суръат бо як сарлавҳа гузаранда мешуд (смоки Phase 4 §26).
    # Бо `NUM_PROXIES=1` DRF элементи ОХИРИНро мегирад — онро худи nginx илова
    # мекунад ва клиент ба он таъсир расонида наметавонад. Бе proxy-и
    # эътимоднок 0 аст: он гоҳ ТАНҲО `REMOTE_ADDR` ба ҳисоб меравад.
    "NUM_PROXIES": 1 if TRUSTED_PROXY else 0,
    "DEFAULT_THROTTLE_RATES": {
        "login": env("THROTTLE_LOGIN", default="10/min"),
        "otp": env("THROTTLE_OTP", default="5/min"),
        # --- Барқарорсозии парол (Phase 16) ---
        # 【ЧАРО ДУ SCOPE-и ҶУДО】Зинаи ЯКУМ (дархости истинод) ҳар дархости
        # муваффақ як номаи ВОҚЕИРО ба почтаи каси дигар мефиристад — ҳадди
        # фарох на серверро, балки қуттии почтаи бегонаро зарар мезад, бинобар
        # ин он ҳамон тартиби `otp` (5/дақ) аст. Зинаи ДУЮМ (гузоштани пароли
        # нав) ду баробар фарохтар аст: корбари ҳақиқӣ метавонад чанд бор
        # пароли рад шударо иваз кунад, ва ҳимояи АСОСИИ он ҷо энтропияи
        # токен + `max_attempts`-и худи challenge аст, на ин сатил.
        "password_reset": env("THROTTLE_PASSWORD_RESET", default="5/min"),
        "password_reset_confirm": env("THROTTLE_PASSWORD_RESET_CONFIRM", default="10/min"),
        # --- Танзими 2FA (Phase 18) ---
        # `POST /auth/2fa/setup/` БО auth аст, вале то ҳол ҳеҷ ҳад надошт. Ҳар
        # дархост сирри нави крипто месозад ва (пас аз ислоҳи Phase 18) пароли
        # ҷориро месанҷад, агар дастгоҳи фаъол мавҷуд бошад — яъне бе сатил он
        # ҳам ҳалқаи ройгони санҷиши парол мешуд, ҳам роҳи ифлос кардани
        # ҷадвали дастгоҳҳо. 10/дақ аз кори ВОҚЕИИ корбар (як насб дар чанд
        # моҳ) ба маротиб фарохтар аст ва танҳо такрори мошиниро мебандад.
        "totp_setup": env("THROTTLE_TOTP_SETUP", default="10/min"),
        "invitation": env("THROTTLE_INVITATION", default="20/min"),
        "default_write": env("THROTTLE_WRITE", default="120/min"),
        # --- CRM ва банди объект (Phase 3) ---
        # Номҳо бо ``apps.common.throttling.ThrottleScope`` як хеланд. Scope-и
        # дар ин ҷо набуда маҳдудият НАМЕдиҳад (танҳо огоҳӣ дар log), бинобар
        # ин ҳар scope-и нав ҳатман ҳамин ҷо илова мешавад.
        "crm_read": env("THROTTLE_CRM_READ", default="240/min"),
        "crm_write": env("THROTTLE_CRM_WRITE", default="120/min"),
        "crm_reservation_create": env("THROTTLE_RESERVATION_CREATE", default="30/min"),
        "crm_reservation_confirm": env("THROTTLE_RESERVATION_CONFIRM", default="30/min"),
        # Matching аз хониши оддӣ гаронтар аст (даҳҳо объект + холгузорӣ дар
        # Python), бинобар ин ҳадди он аз ``crm_read`` сахттар аст.
        "crm_matching": env("THROTTLE_CRM_MATCHING", default="60/min"),
        # `ContactViewSet` ин ду scope-ро аз Phase 3 эълон мекард, вале rate
        # надоштанд — яъне навиштан ва муттаҳидкунии тамос дар қабати DRF
        # маҳдуд НАМЕшуданд. Ҳамон камбудии `public_inquiry`, танҳо дар домени
        # дигар; system check-и нав ҳарду-ро якбора ошкор кард.
        "crm_contact_write": env("THROTTLE_CRM_CONTACT_WRITE", default="120/min"),
        # Муттаҳидкунӣ амали вазнин ва бебозгашт аст — ҳадди сахттар.
        "crm_contact_merge": env("THROTTLE_CRM_CONTACT_MERGE", default="30/min"),
        # --- Вебсайти оммавӣ (Phase 4.1) ---
        # Сарҳади бе auth аст, бинобар ин калиди сатил IP мешавад (на корбар).
        # Ҳамаи endpoint-ҳои public як scope-ро истифода мебаранд. Дар SSR ҳамаи
        # дархостҳои Next.js аз IP-и дохилии ягонаи frontend меоянд; 120/min ҳангоми
        # кушодани саҳифаҳои project/building/floor трафики қонуниро маҳдуд мекард.
        # 600/min ҳанӯз abuse-ро маҳдуд мекунад ва тавассути env танзимшаванда аст.
        "public_bootstrap": env("THROTTLE_PUBLIC_BOOTSTRAP", default="600/min"),
        # Ҷустуҷӯи оммавӣ гаронтар аст (чанд ҷадвал + рейтинг) — ҳадди алоҳида.
        "public_search": env("THROTTLE_PUBLIC_SEARCH", default="120/min"),
        # *** ЧАРО ИН САТР АЛОҲИДА ШАРҲ ДОРАД ***
        # `views_inquiry.py` аз рӯзи Phase 4.9 `throttle_scope = "public_inquiry"`
        # эълон мекард, вале ҳамин калид ин ҷо ГУМ буд. Дар чунин ҳолат
        # `get_rate()` `None` бармегардонад ва `allow_request()` ҲАМЕША `True`
        # медиҳад — яъне қабати HTTP-и ҳимоя барои ҳарду формаи оммавӣ
        # (`/inquiries/` ва `/reservation-requests/`) тамоман хомӯш буд ва танҳо
        # `antispam.enforce_rate_limits` мемонд. Огоҳии log касро бедор накард,
        # бинобар ин ҳоло `apps.common.throttling` мавҷудияти ҳар scope-и
        # эълоншударо ҳамчун system check талаб мекунад.
        # POST-и меҳмон нисбат ба хониш хеле камтар бояд бошад — ин ҷо ҳадди
        # сахт мегузорем; қабати дуюм (IP + телефон) дар `antispam` мемонад.
        "public_inquiry": env("THROTTLE_PUBLIC_INQUIRY", default="20/min"),
        # --- Портали муштарӣ (Phase 9.1) ---
        # Ҳарду сарҳади БЕ auth-и порталанд ва калиди сатил tenant+IP аст
        # (``PublicScopedRateThrottle``). Ҳадди вуруд аз ``login``-и кормандӣ
        # каме фарохтар аст (муштарӣ паролро камтар менависад ва зудтар хато
        # мекунад), вале фаъолсозӣ сахттар: он токени якдафъаинаро масраф
        # мекунад ва bruteforce-и он маънои гирифтани ҳисоби каси дигарро
        # дорад.
        "portal_login": env("THROTTLE_PORTAL_LOGIN", default="10/min"),
        "portal_activate": env("THROTTLE_PORTAL_ACTIVATE", default="5/min"),
        # --- Дархостҳои муштарӣ (Phase 9.7) ---
        # Сарҳади БО auth аст (калид ширкат+корбар). Ин ҳадди HTTP аст ва
        # abuse-и лаҳзавиро мебандад; ҳадди КОРИИ «10 дар як рӯз» дар
        # `portal.services_request.check_rate_limit` аз ХУДИ ҷадвал меояд —
        # ниг. шарҳи `ThrottleScope.PORTAL_REQUEST`.
        "portal_request": env("THROTTLE_PORTAL_REQUEST", default="30/min"),
        # --- Боркунии файл аз портал (Phase 9.8) ---
        # Аз `portal_request` фарохтар: як дархост метавонад чанд замима дошта
        # бошад ва ҳар замима як `presign` + як `complete` аст. Вале ҳамоно
        # маҳдуд: ҳар `presign` сатри `FileObject(pending)` ва калиди S3
        # месозад, бинобар ин цикли бемаҳдудият анбори партовро мезояд.
        "portal_upload": env("THROTTLE_PORTAL_UPLOAD", default="60/min"),
        # --- Сарҳади умумии файл (Phase 18.7) ---
        # Ин сарҳад ҚАСДАН бе throttle буд ва фарзия ин буд, ки «корманд
        # корбари боварибахш аст». Probe-и зинда онро рад кард: 150 дархости
        # ҳамзамон пули пайвасти Postgres-ро тамом кард ва ТАМОМИ backend ба
        # 500 афтод, бе ягон 429.
        #
        # 240/min аз `portal_upload` (60/min) чор баробар баландтар аст —
        # корманд воқеан партияи ҳуҷҷат бор мекунад ва ҳар файл ду дархост
        # мегирад (`presign` + `complete`). Ҳадаф маҳдуд кардани КОРИ ОДӢ нест,
        # балки бастани цикли бемаҳдудият.
        "file_write": env("THROTTLE_FILE_WRITE", default="240/min"),
        # --- Каталоги планҳо (Phase 11) ---
        # Сарҳади БЕ auth: саҳифаи `/signup` ва саҳифаи нархҳо онро мехонанд.
        # Ҷавоб комилан статикӣ ва хурд аст (5 сатр), бинобар ин ҳад фарох аст;
        # вазифаи он scraping-и цикливиро мулоим кардан аст, на маҳдуд кардани
        # меҳмони воқеӣ. Дар SSR ҳамаи дархостҳо аз ЯК IP-и frontend меоянд.
        "saas_plans": env("THROTTLE_SAAS_PLANS", default="120/min"),
        # --- Бақайдгирӣ ва тасдиқи email (Phase 11.2) ---
        # *** ЧАРО ҲАД БО СОАТ ЧЕН МЕШАВАД, НА БО ДАҚИҚА ***
        # `POST /api/v1/signup/` ягона нуқтаи системаест, ки як дархост як
        # tenant-и ПУРРА месозад: корбар + ширкат + филиал + узвият + нақш +
        # обуна + онбординг. Ҳадди «дар як дақиқа» ин ҷо бемаъно аст — одами
        # ҳақиқӣ дар як дақиқа як ширкат месозад, вале бот дар ҳамон дақиқа
        # даҳҳо ширкати партовро месохт ва ҷадвалҳои асосиро ифлос мекард.
        # Калиди сатил tenant+IP аст (`PublicScopedRateThrottle`), вале дар
        # signup tenant ҳанӯз НЕСТ, бинобар ин ҳад амалан ба IP меафтад —
        # маҳз рафтори дурусти саҳифаи бақайдгирӣ.
        "saas_signup": env("THROTTLE_SAAS_SIGNUP", default="5/hour"),
        # Тасдиқ ва фиристодани такрории рамз. Аз signup фарохтар (корбари
        # ҳақиқӣ рамзро гум мекунад ва такрор мепурсад), вале ҳамоно маҳдуд:
        # ҳамин ҳалқа bruteforce-и рамзи 6-рақама низ ҳаст. Қабати ДУЮМ дар
        # худи `OTPChallenge.max_attempts` мемонад.
        "saas_verify_email": env("THROTTLE_SAAS_VERIFY_EMAIL", default="20/hour"),
        # --- Webhook-и provider-и пардохт (Phase 11.9) ---
        # Фиристанда МОШИН аст: provider метавонад пас аз нокомии шабака
        # даҳҳо ҳодисаро якбора такрор кунад ва ҳадди «одамӣ» маҳз ҳамон
        # retry-и қонуниро мебаст — пардохт гум мешуд. Ҳамзамон ҳад ҳатмист:
        # дархости бе имзо низ ба ин ҷо мерасад.
        "saas_webhook": env("THROTTLE_SAAS_WEBHOOK", default="300/min"),
        # --- Панели платформа (Phase 11.4) ---
        # Аз `login`-и кормандӣ САХТТАР: як ҳисоби платформавии рабудашуда ба
        # ҲАМАИ tenant-ҳо дастрасӣ медиҳад, на ба яктояш.
        "platform_login": env("THROTTLE_PLATFORM_LOGIN", default="5/min"),
        # Чор scope-и панел аз `apps/platform_admin/constants.py` меоянд.
        # Ҳамон зинабандӣ: хондан фарох, навиштан тангтар, амали бебозгашт
        # (боздоштани ширкат) боз ҳам тангтар, ва кушодани сессияи дастгирӣ —
        # ҳадди САХТТАРИН дар тамоми система, зеро он калиди ҳисоби БЕГОНА аст.
        "platform_read": env("THROTTLE_PLATFORM_READ", default="120/min"),
        "platform_write": env("THROTTLE_PLATFORM_WRITE", default="30/min"),
        "platform_suspend": env("THROTTLE_PLATFORM_SUSPEND", default="10/min"),
        "platform_impersonate": env("THROTTLE_PLATFORM_IMPERSONATE", default="5/min"),
        # --- Интегратсияҳо ва API-и берунӣ (Phase 12) ---
        # *** ЧАРО ҲАДДИ ХОНИШ АЗ ``crm_read``-и ДОХИЛӢ ФАРОХТАР АСТ ***
        # Фиристанда ОДАМ нест. Интегратсияи муқаррарӣ маълумотро саҳифа-саҳифа
        # мекашад ва ҳадди «одамӣ» маҳз ҳамон синхронизатсияи қонуниро мебаст.
        # Ҳимояи АСОСИИ ин сарҳад ин ҷо НЕСТ: он ҳадди ФУРӮХТАШУДАи
        # ``api_requests_month``-и план аст (429 бо ``api_rate_limit_exceeded``,
        # ниг. ``apps/integrations/permissions_api.py``). Ин scope сатили
        # ЛАҲЗАВӢ аст ва танҳо таркиши якбораро мулоим мекунад. Калиди сатил
        # худи КАЛИД аст, на ширкат — як интегратсияи нодуруст набояд
        # боқимондаро хомӯш кунад.
        "api_ext_read": env("THROTTLE_API_EXT_READ", default="600/min"),
        # Навиштан панҷ баробар тангтар: ҳар дархост ҳолати доменро иваз мекунад.
        "api_ext_write": env("THROTTLE_API_EXT_WRITE", default="120/min"),
        # Идораи худи калидҳо — САХТТАРИН ҳадди сарҳади ДОХИЛӢ. Ҳар дархости
        # муваффақ як эътимодномаи НАВи доимӣ месозад; 20 дар як дақиқа барои
        # ҳар кори воқеии одам кофист ва скрипти автоматиро фавран нишон медиҳад.
        "api_key_manage": env("THROTTLE_API_KEY_MANAGE", default="20/min"),
        # Идораи webhook-ҳо (мавҷи W0-B). Аз калид фарохтар: озмоиши endpoint ва
        # такрори таҳвил амалҳои муқаррарии ислоҳи хатоянд, вале ҳар кадом
        # дархости БЕРУНӢ месозад — бинобар ин ҳад ҳатмист.
        "webhook_manage": env("THROTTLE_WEBHOOK_MANAGE", default="30/min"),
        # --- Маркази ҳуҷҷат (Phase 13) ---
        # Ҷустуҷӯ аз хониши оддии реестр гаронтар аст (`tsquery` + `SearchRank`
        # рӯи ҷадвали денормализатсияшуда) — ҳамон мантиқи `crm_matching`.
        "document_search": env("THROTTLE_DOCUMENT_SEARCH", default="60/min"),
        # Содирот тамоми саҳифаро дар як дархост месозад — ҳадди САХТ, то он
        # ба роҳи осони кашидани тамоми феҳристи ҳуҷҷатҳо табдил наёбад.
        "document_export": env("THROTTLE_DOCUMENT_EXPORT", default="10/min"),
        # --- Маркази иртибот (Phase 14) ---
        # ЯГОНА блоки scope, ки ҷаҳони БЕРУНро муҳофизат мекунад, на захираи
        # моро: оқибати аз ҳад гузаштан на «сервер суст шуд», балки «домени мо
        # ба рӯйхати сиёҳи spam афтод» мебошад — ва он бебозгашт аст.
        # Ниг. эзоҳи муфассал дар `apps/common/throttling.py::ThrottleScope`.
        "message_send": env("THROTTLE_MESSAGE_SEND", default="30/min"),
        # Ҳимояи ВОҚЕИИ фиристодани оммавӣ `message_bulk_limit_exceeded`
        # (шумораи гирандагон) аст; ин сатил танҳо такрори тасодуфии тугма ва
        # скрипти вайроншударо мебандад.
        "message_send_bulk": env("THROTTLE_MESSAGE_SEND_BULK", default="5/min"),
        # Пешнамоиш амали ТАҲРИР аст (муаллиф натиҷаро зуд-зуд мебинад) —
        # ҳадди фарохтарини блок, вале ҳамоно ҳад.
        "template_preview": env("THROTTLE_TEMPLATE_PREVIEW", default="60/min"),
        # --- BuildHub Field (Phase 15) ---
        # Як дархост ҷои 8–10 дархости алоҳидаро мегирад ва мувофиқан гаронтар
        # аст, вале фиристандаи он телефони прораб дар шабакаи ноустувори
        # объект аст: PWA ҷамъбастро ҳангоми ҳар бозгашт ба экран ва пас аз
        # ҳар барқароршавии алоқа нав мекунад. 60/дақ ба ҳамин ҳисоб аст —
        # барои одам як маротиба дар сония, ки ҳеҷ гоҳ намерасад, вале
        # ҳалқаи вайроншудаи retry-ро фавран мебандад.
        "field_today": env("THROTTLE_FIELD_TODAY", default="60/min"),
    },
    "UNAUTHENTICATED_USER": None,
}

# --- SimpleJWT (ADR-007) ----------------------------------------------------
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=env.int("JWT_ACCESS_MINUTES", default=15)),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=env.int("JWT_REFRESH_DAYS", default=14)),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": False,
    "ALGORITHM": "HS256",
    "SIGNING_KEY": env("JWT_SIGNING_KEY", default=SECRET_KEY),
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
    "TOKEN_TYPE_CLAIM": "token_type",
}

# --- OTP / TOTP (ADR-007, authentication-security) --------------------------
OTP_CODE_LENGTH = env.int("OTP_CODE_LENGTH", default=6)
OTP_TTL_SECONDS = env.int("OTP_TTL_SECONDS", default=300)
OTP_MAX_ATTEMPTS = env.int("OTP_MAX_ATTEMPTS", default=5)
OTP_RESEND_COOLDOWN_SECONDS = env.int("OTP_RESEND_COOLDOWN_SECONDS", default=60)
OTP_EXPOSE_CODE = env.bool("OTP_EXPOSE_CODE", default=False)  # never True in prod
SMS_ADAPTER = env("SMS_ADAPTER", default="apps.notifications.sms.ConsoleSmsAdapter")
#: Чанд рӯз огоҳиномаи ХОНДАШУДА нигоҳ дошта мешавад (``purge_notifications``).
#:
#: *** ЧАРО ПЕШФАРЗ ФАЪОЛ АСТ (бар хилофи ``FILE_RETENTION_ENABLED``) ***
#: Файл ва журнали аудит ҳуҷҷатанд — ҳазфи худкори онҳо бояд қарори ОШКОРи
#: соҳиб бошад. Огоҳинома НУСХАИ сигнал аст: далели аслӣ дар ҷадвали домен
#: мемонад (вазифа, ҳисобнома, санҷиш) ва сатри «ба шумо гуфта шуд» пас аз се
#: моҳ ба ҳеҷ кас лозим нест. Дар айни замон маҳз ҳамин ҷадвал зудтарин
#: рӯишро дорад. Парчами ``_ENABLED``-и ҷудо сохта НАШУД: ``0`` (ё қимати
#: манфӣ) вазифаро ХОМӮШ мекунад ва ин як калид ба ҷои ду мешавад.
#:
#: Сатри НОХОНДА новобаста аз синну сол ҲЕҶ ГОҲ ҳазф намешавад — ниг.
#: ``apps/notifications/tasks.py::purge_notifications``.
NOTIFICATION_RETENTION_DAYS = env.int("NOTIFICATION_RETENTION_DAYS", default=90)

# --- Таҳвил ва фиристодани оммавӣ (Phase 14, §W1-A) --------------------------
#: Чанд маротиба таҳвили НОКОМ такрор мешавад (ғайр аз кӯшиши аввал).
#:
#: 【ЧАРО 3, НА 5-и WEBHOOK】Такрор танҳо ба хатоҳои ГУЗАРАНДА тааллуқ дорад
#: (қатъии SMTP, greylisting) — суроғаи нодуруст фавран қатъ мешавад ва ба ин
#: рақам умуман намерасад. Ҷадвали backoff 1д/5д/30д/2с аст, яъне се такрор
#: тирезаи ~2.6-соата медиҳад. Бештар маъно надорад: бар хилофи webhook (ки
#: факти устуворро мебарад), огоҳинома ба ВАҚТ баста аст — «мӯҳлат пагоҳ
#: мегузарад» пас аз шаш соат паёми дигар аст.
EMAIL_MAX_RETRIES = env.int("EMAIL_MAX_RETRIES", default=3)

#: ``DEFERRED_FLUSH_MINUTES`` ҚАСДАН дар боло — маҳз пеш аз
#: ``CELERY_BEAT_SCHEDULE`` — эълон шудааст, зеро ҷадвали beat онро мехонад
#: (ҳамон қарори ``CONSTRUCTION_ANALYTICS_CACHE_TTL``). Ду ҷои эълон маънои
#: онро дошт, ки тағйири фосила дар як ҷо ва фаромӯш шудани он дар ҷадвал
#: ҳеҷ хатогӣ намедиҳад ва танҳо аз рафтори аҷиб маълум мешавад.

#: Ҳадди гирандагони ЯК фиристодани оммавӣ.
#:
#: 【ЧАРО 5 000】Ин ҳадди «хатои инсонӣ» аст, на ҳадди иқтидор. Партияи
#: воқеии корӣ дар BuildHub садҳо гиранда дорад (кормандони як ширкат,
#: муштариёни як лоиҳа); рақами панҷҳазора аз ҳар кори қонунӣ хеле болотар
#: аст, вале «филтрро фаромӯш кардам ва ба тамоми базаи CRM фиристодам»-ро
#: мебандад. Он бо ``CRM_IMPORT_MAX_ROWS`` (5 000) баробар аст ва ин қасдан:
#: рӯйхате, ки як бор ворид шудааст, ҳадди аққал як бор пурра фиристода
#: шуда метавонад.
BULK_MAX_RECIPIENTS = env.int("BULK_MAX_RECIPIENTS", default=5_000)

#: Ҳадди СОАТИИ як ширкат барои паёми оммавӣ.
#:
#: 【ЧАРО 20 000 = 4 × ҳадди як даъват】Ҳадди боло як ДАЪВАТро мебандад,
#: вале даҳ даъвати иҷозатдодашуда паси ҳам ҳамон зарарро медиҳанд (скрипт,
#: интегратсияи берунӣ, тугмаи дубора-дубора зада шуда). Чор партияи пурра
#: дар як соат барои ҳар кори воқеӣ кофист ва дар айни ҳол ҳалқаи хатогиро
#: пеш аз он ки навбати ҳамаи tenant-ҳоро банд кунад, қатъ мекунад.
BULK_HOURLY_CAP = env.int("BULK_HOURLY_CAP", default=20_000)

#: Андозаи порчаи ``bulk_create``.
#:
#: 【ЧАРО 500】Ҳамон тартиби ``CRM_IMPORT_BATCH_SIZE``/``FILE_RETENTION_BATCH_SIZE``:
#: як ``INSERT`` бо 500 сатр дар PostgreSQL ҳанӯз як пакети шабакавии оқилона
#: аст ва хотираи worker-ро намекушад, дар ҳоле ки шумораи рафтуомадро 500
#: маротиба кам мекунад. Порчаи хеле калон (10 000) як изораи азим ва як қулфи
#: дароз медод; порчаи хурд (50) фоидаи ``bulk_create``-ро гум мекард.
BULK_BATCH_SIZE = env.int("BULK_BATCH_SIZE", default=500)

#: Мӯҳлати зиндагии ПЛАНи пешнамоиш (сония).
#:
#: 【ЧАРО ЯК СОАТ】План снапшоти рӯйхат аст ва бо гузашти вақт кӯҳна мешавад:
#: гирандаи нав илова мешавад, обуна бекор карда мешавад, корманд аз ширкат
#: меравад. Як соат барои «пешнамоишро бубин, бо роҳбар маслиҳат кун, тугмаро
#: зан» кофист; дарозтар кардани он маънои фиристодан аз рӯи рӯйхати дирӯза
#: мебуд. Гум шудани план хатар надорад — он аз нав сохта мешавад.
BULK_PLAN_TTL_SECONDS = env.int("BULK_PLAN_TTL_SECONDS", default=3_600)
# Fernet key for encrypting TOTP secrets at rest. Dev default is NOT secure.
TOTP_ENCRYPTION_KEY = env(
    "TOTP_ENCRYPTION_KEY", default="dev-not-secret-32bytes-fernet-key-00000000000="
)
TOTP_ISSUER = env("TOTP_ISSUER", default="BuildHub")

# --- Idempotency ------------------------------------------------------------
IDEMPOTENCY_TTL_SECONDS = env.int("IDEMPOTENCY_TTL_SECONDS", default=86_400)

# --- Портали муштарӣ (Phase 9) ----------------------------------------------
# *** ЧАРО ИН КАЛИД УМУМАН ҲАСТ ***
# Токени даъвати муштарӣ якдафъаина аст ва дар база танҳо sha256-и он мемонад.
# Дар production он бо email/SMS меравад ва дар ҳеҷ ҷавоби API намебарояд.
# Вале барои демо, QA ва тестҳои e2e як роҳи гирифтани токен ЛОЗИМ аст —
# вагарна ҳар санҷиш маҷбур мешуд ба ҷадвали дохилӣ даст расонад ё почтаи
# сохта хонад. Аз ин рӯ калиди ОШКОР гузошта мешавад: ``True`` танҳо дар
# dev/test, ва ``config/settings/production.py`` дар вақти оғоз онро месанҷад
# (ҳамон намунаи ``OTP_EXPOSE_CODE``).
PORTAL_EXPOSE_INVITE_TOKEN = env.bool("PORTAL_EXPOSE_INVITE_TOKEN", default=DEBUG)

# --- Линки фаъолсозии портал (Phase 16, §W1) ---------------------------------
# *** ЧАРО ПЕШФАРЗ АКНУН ХОЛӢ НЕСТ ***
# Пештар пешфарз сатри холӣ буд ва ``build_activation_url`` дар ин ҳолат худи
# токени ХОМро бармегардонд. Яъне муштарӣ дар мактуб ба ҷои линк як сатри
# тасодуфӣ мегирифт ва ҳеҷ роҳи фаҳмидан надошт, ки бо он чӣ кор кунад — линки
# ВАЙРОН бадтар аз хатои возеҳ аст. Акнун:
#
# * dev/тест — пешфарзи КОРКУНАНДА (nginx-и ҳамин repo: ``localhost:8081``,
#   ``basePath: "/customer"`` дар ``frontend/apps/customer-portal``);
# * production — калид ҲАТМӢ аст ва ``config/settings/production.py`` набудани
#   онро дар вақти ОҒОЗ мебандад (ҳамон намунаи сирри ҳатмӣ), вагарна ширкат
#   мактубҳои бо линки ``localhost`` мефиристод.
#
# 【ЧАРО ``?token=``, НА ``/<token>``】Саҳифаи фаъолсозӣ
# (``frontend/apps/customer-portal/app/activate/page.tsx``) токенро аз
# ``useSearchParams().get("token")`` мехонад ва сегменти динамикӣ (``[token]``)
# УМУМАН надорад. Шакли кӯҳнаи ``<base>/<token>`` ҳамеша 404 медод.
# Ин ҷо танҳо АСОС нигоҳ дошта мешавад; худи query-ро
# ``apps/portal/services_customer.build_activation_url`` месозад.
PORTAL_ACTIVATION_URL_BASE = env(
    "PORTAL_ACTIVATION_URL_BASE", default="http://localhost:8081/customer/activate"
)

# --- Барқарорсозии парол (Phase 16) ------------------------------------------
# *** ЧАРО АСОСИ ЛИНК ҲАТМАН АЗ ТАНЗИМОТ МЕОЯД ***
# Нусхаи аввали ҷараён ҳангоми набудани ин калид линкро аз ХУДИ ДАРХОСТ
# (`request.build_absolute_uri`) месохт ва ба `ALLOWED_HOSTS` такя мекард.
# Ин ҳимоя ХАЁЛӢ буд: `DJANGO_ALLOWED_HOSTS`-и худи ҳамин repo барои
# зерсоҳаҳои tenant wildcard-и `.localhost` дорад, яъне дархост бо
# `Host: attacker-tenant.localhost` мегузашт ва қурбонӣ номаи бо токени
# ҲАҚИҚӢ, вале бо host-и ҲАМЛАГАР мегирифт — як клик ва ҳисоб рабуда мешуд.
# Host сарлавҳаи клиент аст ва ҳеҷ гоҳ манбаи линки сирдор шуда наметавонад.
#
# Ҳамон намунаи `PORTAL_ACTIVATION_URL_BASE`: dev пешфарзи КОРКУНАНДА
# (nginx-и ҳамин repo — `localhost:8081`, `basePath: "/customer"`), production
# бошад калидро ҲАТМӢ мекунад ва `config/settings/production.py` набудани
# он — ва ишораи `localhost`-ро — дар вақти ОҒОЗ мебандад.
#
# 【ЧАРО ЯК КАЛИДИ ПУРРА, НА «АСОС + РОҲ»】Ду калид маънои он дошт, ки хатои
# як ҷониб (`/customer` дар асос ва боз дар роҳ) линки 404 медиҳад ва ҳеҷ кас
# инро намебинад — токен дар ҷавоби API ҳеҷ гоҳ намебарояд. Query-ро
# (`?cid=…&token=…`) худи `apps/authentication/services.py` илова мекунад.
# 【ЧАРО ДУ КАЛИД, НА ЯК】(Phase 19) Саҳифаи барқарорсозӣ то ин ҷо ТАНҲО дар
# `frontend/apps/customer-portal` вуҷуд дошт ва ин калиди ЯГОНА ҳамаро ба
# `/customer/reset-password` мебурд. Дар натиҷа КОРМАНДИ ширкат — соҳиб,
# прораб, муҳосиб — линке мегирифт, ки ӯро ба кабинети МУШТАРӢ мебурд:
# саҳифаи бегона, бо матни бегона ва бо тугмаи «бозгашт ба вуруди муштарӣ».
# Ҷараёни ӯ маҳз ҳамон ҷо канда мешуд. Ҳоло ҳар шунаванда асоси ХУДРО дорад
# ва интихоб дар СЕРВЕР меравад
# (`apps/authentication/services.password_reset_url_base_for`).
#
# Ин калиди БЕПРЕФИКС ба КОРМАНД тааллуқ дорад — ҳамон қоидаи nginx-и ҳамин
# repo, ки `location /` -ро ба `frontend-dashboard` мебарад, дар ҳоле ки
# муштарӣ ва консол префикс доранд (`/customer`, `/platform`).
PASSWORD_RESET_URL_BASE = env(
    "PASSWORD_RESET_URL_BASE", default="http://localhost:8081/reset-password"
)

# Асоси ҳамон линк барои МУШТАРИИ портал. Префикси `PORTAL_` ҳамон қоидаи
# `PORTAL_ACTIVATION_URL_BASE`-ро мегирад ва пешфарзаш ба ҳамон саҳифаи
# `frontend/apps/customer-portal/app/reset-password/page.tsx` ишора мекунад,
# ки то ҳол ЯГОНА саҳифаи барқарорсозӣ буд.
#
# 【ЧАРО ИНТИХОБ ДАР СЕРВЕР АСТ, НА ДАР ФОРМА】Форма набояд бипурсад «шумо
# корманд ҳастед ё муштарӣ»: ҷавоби корбар ба он савол ҳеҷ чиз исбот намекунад
# ва аз ҳама муҳимтар — ҳар шохаи КЛИЕНТӢ роҳи «ин почта ҳаст»-ро аз роҳи
# «нест» ҷудо мекард. Сервер бошад интихобро ТАНҲО дар дохили шохаи «корбар
# вуҷуд дорад» мекунад, ки аллакай пас аз ҷавоби ягона меистад.
PORTAL_PASSWORD_RESET_URL_BASE = env(
    "PORTAL_PASSWORD_RESET_URL_BASE", default="http://localhost:8081/customer/reset-password"
)

# --- Линки даъвати КОРМАНД (Phase 19) ----------------------------------------
# *** ЧАРО ИН КАЛИД ТО ҲОЛ НАБУД ВА ЧАРО ИН КАМБУДИИ P0 БУД ***
# `apps/notifications/tasks.send_invitation_email` дар матни мактуб танҳо
# «Токени даъват: <32 аломати тасодуфӣ>» менавишт. Гиранда сатреро мегирифт,
# ки бо он ҳеҷ кор карда наметавонист: на саҳифае номбар мешуд, на роҳе. Яъне
# ҳалқаи «ширкат дастаи худро ҷамъ мекунад» дар ҳамон ҷо канда мешуд, дар
# ҳоле ки backend-и қабул пурра кор мекард.
#
# Ҳамон намунаи `PORTAL_ACTIVATION_URL_BASE` — ва ҳамон сабаб:
#
# * dev/тест — пешфарзи КОРКУНАНДА (nginx-и ҳамин repo: `location /` ->
#   `frontend-dashboard`, саҳифаи `app/accept-invitation/page.tsx`);
# * production — калид ҲАТМӢ аст ва `config/settings/production.py` набудани
#   онро — ва ишораи `localhost`-ро — дар вақти ОҒОЗ мебандад.
#
# 【ЧАРО `?token=`, НА `/<token>`】Саҳифаи қабул токенро аз
# `useSearchParams().get("token")` мехонад ва сегменти динамикӣ
# (`accept-invitation/[token]/`) УМУМАН надорад — ҳамон дарси
# `build_activation_url`, ки як бор ҳазор линки 404 сохта буд. Ин ҷо танҳо
# АСОС мемонад; query-ро `apps/memberships/services.build_invitation_url`
# месозад.
INVITATION_URL_BASE = env("INVITATION_URL_BASE", default="http://localhost:8081/accept-invitation")

# *** ЧАРО ИН СЕ РАҚАМ ДАР SETTINGS-АНД, НА ДАР КОД ***
# Мӯҳлат, cooldown ва ҳадди кӯшиш параметрҳои СИЁСАТи амниятианд: пас аз
# ҳодиса ops бояд онҳоро дар як дақиқа сахттар карда тавонад, на deploy-и нави
# коди Python интизор шавад. Пешфарзи кодӣ дар
# `apps/authentication/services.py` танҳо ҳамчун тӯри эҳтиётӣ мемонад.
#
# 【ЧАРО 30 ДАҚИҚА, НА 3 ШАБОНАРӮЗИ DJANGO】Истинод дар қуттии почта мемонад
# ва ҳар соати иловагӣ тирезаи истифодаи почтаи РАБУДАШУДАро васеъ мекунад.
# Барои кушодани нома аз телефон 30 дақиқа кофист.
PASSWORD_RESET_TTL_SECONDS = env.int("PASSWORD_RESET_TTL_SECONDS", default=1800)
# 【ЧАРО COOLDOWN АЗ THROTTLE ҶУДОСТ】Throttle сатили IP аст ва ботнет онро
# давр зада метавонад; ин ҷо калид худи ГИРАНДА аст — қуттии почтаи як одам
# ҳатто аз ҳазор IP бомбборон намешавад.
PASSWORD_RESET_COOLDOWN_SECONDS = env.int("PASSWORD_RESET_COOLDOWN_SECONDS", default=60)
PASSWORD_RESET_MAX_ATTEMPTS = env.int("PASSWORD_RESET_MAX_ATTEMPTS", default=5)

# --- Ҳадди дархостҳои муштарӣ (Phase 9.7, §56) -------------------------------
# *** ЧАРО ДАР ДОМЕН, НА ТАНҲО ДАР THROTTLE ***
# Throttle сатили лаҳзавӣ дар cache аст: пас аз restart-и Redis он сифр
# мешавад ва «10 дар як рӯз» дигар кафолат надорад. Ин ду калид ҳадди КОРӢ
# мебошанд ва аз ХУДИ ҷадвали дархостҳо (тирезаи 24-соатаи ғултон) ҳисоб
# мешаванд. Ҳадди `urgent` алоҳидааст: агар ҳама дархост «таъҷилӣ» бошад,
# навбати корманд маъно гум мекунад.
PORTAL_REQUEST_DAILY_LIMIT = env.int("PORTAL_REQUEST_DAILY_LIMIT", default=10)
PORTAL_REQUEST_URGENT_DAILY_LIMIT = env.int("PORTAL_REQUEST_URGENT_DAILY_LIMIT", default=1)

# --- Боркунии файл аз ПОРТАЛ (Phase 9.8) -------------------------------------
# *** ЧАРО ҲАДДИ ҶУДОГОНА ВА ТАНГТАР АЗ `FILE_*` ***
# `FILE_MAX_UPLOAD_BYTES`/`FILE_ALLOWED_CONTENT_TYPES` сарҳади КОРМАНДанд ва
# барои воридоти Excel, ҳуҷҷати Word ва сабти занг фарох гузошта шудаанд.
# Муштарӣ корбари БЕРУНА аст ва ҳамагӣ се чиз мефиристад: скриншоти пардохт,
# аксии нуқс ва PDF. Ҳар формати иловагӣ сатҳи ҳамларо васеъ мекунад ва ҳеҷ
# фоидаи корӣ надорад, бинобар ин рӯйхат ин ҷо БАСТА ва ҳаҷм хурдтар аст.
# Ҳадди ҷорӣ (10 MiB) аз ҳадди умумӣ (25 MiB) КАМТАР аст — санҷиши
# `test_portal_uploads` маҳз ҳамин муносибатро талаб мекунад.
PORTAL_UPLOAD_MAX_BYTES = env.int("PORTAL_UPLOAD_MAX_BYTES", default=10 * 1024 * 1024)
PORTAL_UPLOAD_ALLOWED_CONTENT_TYPES = env.list(
    "PORTAL_UPLOAD_ALLOWED_CONTENT_TYPES",
    default=["image/png", "image/jpeg", "image/webp", "application/pdf"],
)

# --- Омодагии супоридан (Phase 9.8, §63) -------------------------------------
# *** ЧАРО СИЁСАТ ДАР ТАНЗИМОТ, НА ДАР КОД ***
# «Кай калидро додан мумкин аст» қарори ТИҶОРАТист, на техникӣ: як ширкат то
# сентҳои охирин интизор мешавад, дигаре бо қарзи хурд ҳам месупорад. Ин ду
# калид ПЕШФАРЗи tenant-анд; ҳар ширкат метавонад онро дар `PortalHandoverPolicy`
# (ниг. `apps/portal/models_handover.py`) бознависӣ кунад.
#: `none` — қарз ба супоридан халал намерасонад; `no_overdue` — танҳо қисти
#: ГУЗАШТА мамониат мекунад; `fully_paid` — ҳар қарзи кушода мамониат мекунад.
PORTAL_HANDOVER_PAYMENT_POLICY = env("PORTAL_HANDOVER_PAYMENT_POLICY", default="no_overdue")
#: Ҳадди фоизи нашршудаи сохтмон, ки объектро «омода» мешуморад.
PORTAL_HANDOVER_PROGRESS_THRESHOLD = env.int("PORTAL_HANDOVER_PROGRESS_THRESHOLD", default=100)

# --- Банди объект (reservations, Phase 3) ------------------------------------
# Мӯҳлати банд қоидаи бизнес аст, на константаи код: ширкатҳо онро вобаста ба
# бозор танзим мекунанд, бинобар ин аз муҳит хонда мешавад.
#: Мӯҳлати пешфарзи банди муваққатӣ (soft hold), соат.
RESERVATION_DEFAULT_HOLD_HOURS = env.int("RESERVATION_DEFAULT_HOLD_HOURS", default=48)
#: Ҳадди УМУМИИ мӯҳлати як банд (аз оғоз то мӯҳлати ниҳоӣ), соат. Дарозкунӣ
#: наметавонад аз ин ҳад гузарад — вагарна «муваққатӣ» будани банд маъно
#: намемонад ва объект абадӣ аз бозор берун мешавад.
RESERVATION_MAX_HOLD_HOURS = env.int("RESERVATION_MAX_HOLD_HOURS", default=168)
#: Андозаи батчи корбарии task-и мӯҳлатгузашта (як иҷро чанд бандро гирад).
RESERVATION_EXPIRY_BATCH_SIZE = env.int("RESERVATION_EXPIRY_BATCH_SIZE", default=100)

# --- Ёддиҳонии CRM (activity / showing, Phase 3) -----------------------------
# Ин ҳам қоидаи бизнес аст, на константаи код: як ширкат мехоҳад агент як соат
# пеш огоҳ шавад, дигаре — 15 дақиқа пеш.
#: Чанд дақиқа ПЕШ аз оғози фаъолият/намоиш ёддиҳонӣ фиристода шавад.
CRM_REMINDER_LEAD_MINUTES = env.int("CRM_REMINDER_LEAD_MINUTES", default=60)
#: Андозаи батчи як иҷрои task-и ёддиҳонӣ.
CRM_REMINDER_BATCH_SIZE = env.int("CRM_REMINDER_BATCH_SIZE", default=100)
#: Андозаи батчи як иҷрои task-и «мӯҳлат гузашт» (аз ёддиҳонӣ калонтар, зеро
#: он огоҳинома ба ҳар сатр талаб намекунад ва арзонтар аст).
CRM_OVERDUE_BATCH_SIZE = env.int("CRM_OVERDUE_BATCH_SIZE", default=200)
#: Пас аз чанд рӯзи БЕҲАРАКАТӢ deal-и кушода «кӯҳна» (stale) ҳисоб мешавад.
#: Таърифи пурра: deal-и OPEN, ки (next_action_at < now) Ё (next_action_at IS
#: NULL ВА updated_at < now - ҳамин қадар рӯз). Ин қоидаи бизнес аст, на
#: константаи код — ҳар ширкат суръати кории худро дорад, бинобар ин аз муҳит
#: хонда мешавад (ниг. apps/crm/analytics_crm.py, endpoint-и pipeline).
CRM_STALE_DEAL_DAYS = env.int("CRM_STALE_DEAL_DAYS", default=14)

# --- Замимаҳои CRM (Phase 3E1) ------------------------------------------------
# Ҳадди андоза қоидаи бизнес аст, на константаи код — аз муҳит хонда мешавад.
#: Ҳадди андозаи як замимаи CRM, МБ (мегабайт).
CRM_ATTACHMENT_MAX_MB = env.int("CRM_ATTACHMENT_MAX_MB", default=25)
#: Пас аз чанд СОАТ боркунии нотамом (файли pending, ки ҳеҷ гоҳ complete
#: нашуд) «ятим» ҳисоб мешавад ва task-и тозакунӣ онро бо файлаш нест мекунад.
CRM_ATTACHMENT_PENDING_TTL_HOURS = env.int("CRM_ATTACHMENT_PENDING_TTL_HOURS", default=24)

# --- Воридоти CRM (contacts/leads, Phase 3E2) --------------------------------
# Ҳудудҳо қоидаи муҳитанд, на константаи код — ширкати калон метавонад ҳадди
# сатрҳоро боло барад, муҳити хурд бошад онро танг мекунад.
#: Ҳадди шумораи САТРҲОи як файли воридот.
CRM_IMPORT_MAX_ROWS = env.int("CRM_IMPORT_MAX_ROWS", default=5000)
#: Ҳадди андозаи файли воридот, байт (пешфарз 10 МиБ).
CRM_IMPORT_MAX_BYTES = env.int("CRM_IMPORT_MAX_BYTES", default=10_485_760)
#: Ҳадди шумораи СУТУНҲО — файли «паҳн» аломати нодурустӣ ё ҳамла аст.
CRM_IMPORT_MAX_COLUMNS = env.int("CRM_IMPORT_MAX_COLUMNS", default=60)
#: Муҳофизи zip-bomb: ҳадди ҳаҷми УМУМИИ кушодашудаи архиви XLSX, байт.
CRM_IMPORT_MAX_UNCOMPRESSED_BYTES = env.int("CRM_IMPORT_MAX_UNCOMPRESSED_BYTES", default=52_428_800)
#: Андозаи batch-и коркард: ҳар batch atomic аст ва checkpoint-и худро дорад.
CRM_IMPORT_BATCH_SIZE = env.int("CRM_IMPORT_BATCH_SIZE", default=200)
#: Пас аз чанд СОАТ job-и то confirm нарасида (uploaded/validating/ready)
#: «партофташуда» ҳисоб мешавад ва task-и даврӣ онро expired мекунад.
CRM_IMPORT_JOB_TTL_HOURS = env.int("CRM_IMPORT_JOB_TTL_HOURS", default=48)

# --- Маълумоти demo (seed_sales_crm) ----------------------------------------
# ``seed_sales_crm --reset-demo`` сатрҳои маркердори demo-ро ҶИСМОНӢ нест
# мекунад. Чунин амал дар база бебозгашт аст, бинобар ин он ду дарвоза дорад:
# ``DEBUG=True`` (мошини рушд) Ё ин парчами ОШКОРО. Пешфарз ``False`` аст, то
# муҳити нав (staging, CI, контейнери production) ҳеҷ гоҳ «худ аз худ» иҷозат
# нагирад; ``production.py`` онро ба ``False`` мустаҳкам мекунад ва ҳатто
# тағйири тасодуфии env онро кушода наметавонад.
ALLOW_DEMO_RESET = env.bool("ALLOW_DEMO_RESET", default=False)

# --- Tenant resolution (data-isolation) -------------------------------------
# Trusting the X-Company-ID header is ONLY for dev/testing behind a trusted
# boundary. In production this MUST be False (subdomain / authenticated context).
TENANT_HEADER_TRUSTED = env.bool("TENANT_HEADER_TRUSTED", default=False)
TENANT_HEADER = "X-Company-ID"
TENANT_BASE_DOMAIN = env("TENANT_BASE_DOMAIN", default="localhost")

# --- Вебсайти оммавӣ (public_site, Phase 4.1) --------------------------------
# Домен(ҳо)-и базавии платформа барои subdomain-ҳои сайтҳои оммавӣ:
# host-и намуди `<sub>.<base>` ҳамчун subdomain-и tenant ҳал мешавад.
# CSV; dev: `localhost` (масалан company-a.localhost).
PUBLIC_BASE_DOMAINS = env.list("PUBLIC_BASE_DOMAINS", default=["localhost"])
#: TTL-и cache-и resolve ва bootstrap-и сайти оммавӣ, сония.
#
# *** ЧАРО ИН РАҚАМ БО `FILE_SIGNED_URL_TTL` БАЙНИ ХУД БАСТА АСТ ***
#
# Bootstrap-и сайти оммавӣ URL-ҳои presigned-и MinIO дорад (логотип, расми
# лоиҳа). Ҳарду TTL 300 сония буданд ва ин ҳисоб намешуд: ҷавоб дар лаҳзаи
# 0 кэш мешавад ва то лаҳзаи 300 дода мешавад, вале имзои дарунаш низ дар
# лаҳзаи 300 мемирад. Илова бар ин ISR-и Next `revalidate=60` як қабати
# дигари кэш мегузорад.
#
# Натиҷа — тирезаи мунтазами ~40–60 сония дар ҳар давр, ки МЕҲМОН ба ҷои
# расм 403 мегирад. QA-и зинда инро бо полли 20-намунагӣ гирифт: намунаи №8
# боқимондаи имзо −14с, логотип 403; №9 −34с, 403; боқӣ ҳама 200.
#
# Ҳал: кэши сайти оммавӣ бояд аз умри имзо КӮТОҲТАР бошад, то ҳар ҷавоби
# додашуда имзои ҳанӯз зинда дошта бошад. Ин ҷо кэш 120с ва имзо 900с аст —
# захираи 780-сонияӣ ҳам ISR ва ҳам кэши байнироҳиро мепӯшонад.
#
# Ҳангоми тағйири ҳар ду рақам ин нобаробарӣ бояд нигоҳ дошта шавад;
# `tests/test_public_media_urls.py` онро иҷрошаванда мекунад.
PUBLIC_SITE_CACHE_TTL = env.int("PUBLIC_SITE_CACHE_TTL", default=120)
# Fallback-и dev: агар ҳеҷ қоида tenant-ро наёбад, ҳамин slug истифода
# мешавад — ТАНҲО вақте DEBUG=True (дар resolution.py санҷида мешавад).
PUBLIC_SITE_DEV_TENANT = env("PUBLIC_SITE_DEV_TENANT", default="")

#: Ҳадафи сабти ``CNAME``, ки ба соҳиби домени фармоишӣ нишон дода мешавад
#: (Phase 17.4).
#:
#: 【ЧАРО КАЛИДИ ҶУДО, НА ``PUBLIC_BASE_DOMAINS[0]``】Он рӯйхат ба саволи «кадом
#: host-ҳо ҳамчун subdomain-и tenant ҲАЛ мешаванд» ҷавоб медиҳад. Ҳадафи CNAME
#: саволи ТАМОМАН дигар аст: «мизоҷ домени худро ба КУҶО нишон диҳад». Дар dev
#: онҳо тасодуфан ба ҳам мувофиқанд, вале дар production ҳаргиз: он ҷо ҳадаф
#: одатан балансиргар ё маҳали edge аст, на домени бренд.
#:
#: Fallback ба ``PUBLIC_BASE_DOMAINS[0]`` қасдан нигоҳ дошта шуд, вале он дар
#: dev ``localhost`` медиҳад — яъне дастури CNAME то гузоштани ин калид НОҚИС
#: аст. UI ҳамин ҳолатро ошкоро мегӯяд, на ки суроғаи бемаъно нишон диҳад.
PUBLIC_SITE_DOMAIN_TARGET = env("PUBLIC_SITE_DOMAIN_TARGET", default="")

# --- Phase 17.5: риояи қонун (содирот ва несткунии ҳисоб) --------------------
#: Чанд соат архиви содирот зинда мемонад.
#:
#: 【ЧАРО КӮТОҲ】Ин файл ТАМОМИ PII-и ширкатро дар як ҷо дорад — он аз ҳар
#: ҷадвали алоҳида хатарноктар аст. Мӯҳлат кӯтоҳ аст ва `cleanup_expired_data_exports`
#: онро мебарад.
COMPLIANCE_EXPORT_TTL_HOURS = env.int("COMPLIANCE_EXPORT_TTL_HOURS", default=24)
COMPLIANCE_EXPORT_MAX_ROWS_PER_DATASET = env.int(
    "COMPLIANCE_EXPORT_MAX_ROWS_PER_DATASET", default=50_000
)
COMPLIANCE_EXPORT_MAX_TOTAL_ROWS = env.int("COMPLIANCE_EXPORT_MAX_TOTAL_ROWS", default=500_000)
#: Аз ин ҳад гузашт — job МЕАФТАД, на ки архиви буридашударо «муваффақ» эълон
#: кунад. Содироти нопурра, ки худро пурра нишон медиҳад, аз хатои ошкор бадтар
#: аст: корбар онро ҳамчун нусхаи комил нигоҳ медорад.
COMPLIANCE_EXPORT_MAX_BYTES = env.int("COMPLIANCE_EXPORT_MAX_BYTES", default=512 * 1024 * 1024)
#: Давраи интизорӣ пеш аз иҷрои несткунӣ — дар ин муддат бекор кардан мумкин аст.
COMPLIANCE_DELETION_GRACE_DAYS = env.int("COMPLIANCE_DELETION_GRACE_DAYS", default=30)
#: Пешфарз ХОМӮШ — ҳамон қоидаи `AUDIT_RETENTION_ENABLED`/`FILE_RETENTION_ENABLED`.
#: Амали бебозгашт набояд танҳо аз мавҷудияти сабти beat оғоз шавад.
COMPLIANCE_DELETION_ENABLED = env.bool("COMPLIANCE_DELETION_ENABLED", default=False)

# --- CORS / CSRF ------------------------------------------------------------
CORS_ALLOWED_ORIGINS = env.list("CORS_ALLOWED_ORIGINS", default=["http://localhost:3000"])
# Cookie-и HttpOnly талаб мекунад, ки браузер credentials фиристад.
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOW_HEADERS = [
    "accept",
    "authorization",
    "content-type",
    "origin",
    "user-agent",
    "x-company-id",
    "x-csrf-token",
    "x-request-id",
    "idempotency-key",
]
CSRF_TRUSTED_ORIGINS = env.list(
    "CSRF_TRUSTED_ORIGINS", default=["http://localhost:3000", "http://localhost:8000"]
)

# --- drf-spectacular --------------------------------------------------------
SPECTACULAR_SETTINGS = {
    "TITLE": "BuildHub API",
    "DESCRIPTION": "BuildHub — multi-tenant construction ERP SaaS. Phase 1 Foundation.",
    "VERSION": "0.1.0",
    "SERVE_INCLUDE_SCHEMA": False,
    "SCHEMA_PATH_PREFIX": "/api/v1",
    # *** ЧАРО СХЕМА ДАР ИСТЕҲСОЛ БАСТА МЕШАВАД (Phase 18.1) ***
    #
    # Бе ин ду калид drf-spectacular пешфарзи `AllowAny` мегирад — яъне
    # `/api/schema/`, `/api/docs/` ва `/api/redoc/` дар истеҳсол ба ҲАР КАС
    # кушода буданд. Ин на «ҳуҷҷат», балки харитаи пурраи ҳамла аст: ҳамаи
    # роҳҳо (аз ҷумла `/api/v1/platform/...`-и супер-админ), номи ҳар майдон,
    # ҳар enum ва ҳар қоидаи валидатсия. Барои ёфтани сатҳи ҳамла кофист як
    # `GET` — ҳеҷ ҳадс задан лозим нест.
    #
    # 【ЧАРО `IsAdminUser`, НА `IsAuthenticated`】Схема қарордоди ДОХИЛИИ
    # мизи корӣ аст, на ҳуҷҷати мизоҷони берунӣ. Ҳар корбари ширкати дилхоҳ
    # (аз ҷумла ҳисоби портали муштарӣ) набояд роҳҳои платформаро бинад.
    # Барои мизоҷони берунӣ марзи ҷудо ҳаст — `/api/ext/v1/`.
    #
    # 【ДАР DEV КУШОДА МЕМОНАД — ОШКОРО】`SchemaAccessPermission` ҳангоми
    # `DEBUG=True` ба ҳама иҷозат медиҳад: разработчик бояд `/api/docs/`-ро
    # бе ворид шудан кушода тавонад, вагарна ҳуҷҷат аз кор мемонад. Яъне ин
    # ҳимоя ТАНҲО дар муҳити `DEBUG=False` фаъол аст.
    #
    # 【ЧАРО СИНФИ ҶУДО, НА ШАРТИ `if DEBUG` ДАР ҲАМИН ҶО】Дар ин ҷо `DEBUG`
    # ҳанӯз қимати НИМКОРАИ `base.py` аст — `production.py` онро баъдтар
    # `False` мекунад. Шарти ин ҷо бо `DJANGO_DEBUG=true`-и тасодуфӣ схемаро
    # дар истеҳсол кушода мемонд. Ниг. шарҳи муфассал дар
    # `config/schema_access.py` (модули ҷудо — вагарна ҳалқаи импорт).
    "SERVE_PERMISSIONS": ["config.schema_access.SchemaAccessPermission"],
    # `SERVE_AUTHENTICATION` бе ин рӯйхат ба `DEFAULT_AUTHENTICATION_CLASSES`
    # мефарояд, ки танҳо JWT ва калиди API-ро мешиносад — ҳеҷ кадоми онҳо аз
    # БРАУЗЕР намеояд. Натиҷа ин мебуд: маъмури воридшуда ҳам `/api/docs/`-ро
    # кушода наметавонист ва ҳимоя амалан ба «схема барои ҳеҷ кас» табдил
    # меёфт. `SessionAuthentication` ҳамон сессияи `/admin/`-ро мехонад.
    "SERVE_AUTHENTICATION": [
        "rest_framework.authentication.SessionAuthentication",
        "apps.authentication.auth_backends.CompanyJWTAuthentication",
    ],
    "COMPONENT_SPLIT_REQUEST": True,
    # Номҳои МАЪНОДОР барои компонентҳои enum.
    #
    # Даҳҳо модел майдонҳои ҳамноми ``status``/``source``/``kind``/``target``
    # доранд, вале маҷмӯи choice-ҳояшон гуногун аст. Бе ин ҷадвал
    # drf-spectacular ба онҳо номи хэшдор мебахшад (``Status154Enum``,
    # ``SourceB43Enum``…), ки дар ҳар client-и тавлидшуда бемаъно менамояд ва
    # ҳангоми иловашавии модели нав БЕТАЪСИР ҳам нест — хэш ҷойивазкунӣ мекунад.
    #
    # Калид — номи ниҳоии компонент, қимат — роҳ ба ХУДИ маҷмӯи choice.
    # drf-spectacular роҳро тавассути ``deep_import_string`` мекушояд ва
    # ``.choices``-ро худаш мегирад, бинобар ин синф бе суффикс нишон дода
    # мешавад. Мутобиқат бо хэши маҷмӯи choice муайян мешавад, на бо номи
    # майдон — аз ин рӯ ``to_status``/``statuses`` худ ба худ ҳамон номро
    # мегиранд, ки ``status``-и модели мувофиқ гирифтааст.
    "ENUM_NAME_OVERRIDES": {
        # --- Phase 12: интегратсияҳо ва API ----------------------------------
        # ``status`` дар система аллакай даҳҳо set дорад. Set-и нави ҳолати
        # калиди API бе ин сатр номи hash-дори ``StatusEcbEnum`` мегирифт —
        # яъне номи компоненти ОММАВӢ ба тартиби бор шудани модулҳо баста
        # мешуд ва ҳар мавҷи нав онро ҷойиваз мекард (дарси ``RoleEnum``).
        "ApiKeyStatusEnum": "apps.integrations.models_api_key.ApiKeyStatus",
        # --- W2-F: сарҳади идораи дархостҳои оммавӣ -------------------------
        # 【ЧАРО ИН ҶО, НА `CharField(read_only=True)` ДАР SERIALIZER】
        # `PublicRequestStatus` то ин мавҷ ба схема УМУМАН намерасид — сарҳади
        # идора вуҷуд надошт. Бо пайдо шудани он маҷмӯи нав бо номи майдони
        # `status` меомад ва бо даҳҳо `status`-и дигар бархӯрд мекард;
        # `drf-spectacular` ҳалро ба ХЭШ мебурд (`StatusEf7Enum`). Хатар на
        # зиштии ном аст, балки УСТУВОРИИ он — ҳамон дарси `RoleEnum`.
        #
        # Роҳи муваққатии `CharField` схемаро сабз мекард, вале қиматҳои
        # эҳтимолиро аз қарордоди ОММАВӢ пинҳон медошт: мизоҷ намедонист, ки
        # `new|reviewed|converted|rejected` кадомҳоянд. Ин ҷо номи устувор
        # дода мешавад ва майдон enum-и пурра мемонад.
        "PublicRequestStatusEnum": "apps.public_site.models_inquiry.PublicRequestStatus",
        # §W1-B ду set-и НАВИ ``status`` меорад ва ҳарду бо ҳамон ном
        # (``ApiKeyStatusEnum``-и боло ва даҳҳо ``status``-и дигар) бархӯрд
        # мекунанд. Префиксҳо ошкоранд, зеро ду ҳолат маънои тамоман гуногун
        # доранд: ҳолати КАНАЛ (``active``/``paused``/``disabled_by_failures``)
        # ва ҳолати як ТАҲВИЛ (``pending``…``dropped``).
        "WebhookEndpointStatusEnum": "apps.integrations.models_webhook.WebhookEndpointStatus",
        "WebhookDeliveryStatusEnum": "apps.integrations.models_webhook.WebhookDeliveryStatus",
        # *** ШАШ МАҶМӮИ ДОМЕН, КИ САРҲАДИ БЕРУНӢ ОШКОР КАРД ***
        #
        # Ин шаш set аз рӯзи аввал дар система буданд, вале то Phase 12 танҳо
        # дар ЯК компонент пайдо мешуданд ва spectacular номи тозаро худаш
        # мебаровард. `/api/ext/v1/` ҳамон майдонро дар компоненти ДУЮМ
        # (`Ext…`) такрор кард — ва бархӯрди номи `status` ба ҳадде расид, ки
        # ҳалли худкор ба хэш гузашт (`Status829Enum`, `StatusFadEnum`…).
        #
        # Хатар на дар зиштии ном аст, балки дар УСТУВОРИИ он: хэш аз тартиби
        # бор шудани модулҳо ҳисоб мешавад, яъне ҳар мавҷи нав метавонист номи
        # компоненти ОММАВИРО хомӯшона иваз кунад ва мизоҷони аз схема
        # тавлидшуда мешикастанд (ҳамон дарси `RoleEnum`).
        #
        # Пин кардани ҲАР ДУ тараф лозим нест: калид ба ХУДИ маҷмӯи choice
        # мебандад, бинобар ин компоненти дохилӣ ва `Ext…` як номро мегиранд.
        "PurchaseOrderStatusEnum": "apps.procurement.models_orders.PurchaseOrder.Status",
        "SupplierStatusEnum": "apps.procurement.models_suppliers.Supplier.Status",
        "StockMovementTypeEnum": "apps.warehouse.models_stock.StockMovement.MovementType",
        "VendorInvoiceStatusEnum": "apps.finance.models_invoice.VendorInvoice.Status",
        "WorkerStatusEnum": "apps.workforce.models_worker.WorkerProfile.Status",
        "AttendanceStatusEnum": "apps.workforce.models_attendance.AttendanceStatus",
        # --- Phase 11.8–11.9: биллинги ПЛАТФОРМА ------------------------------
        # ``status`` дар система аллакай даҳҳо set дорад. Ду set-и нави ин мавҷ
        # (ҳолати ҳисобномаи ПЛАТФОРМА ва ҳолати пардохти ПЛАТФОРМА) бе ин ду
        # сатр номи hash-дори ``Status20dEnum`` мегирифтанд — яъне номи
        # компоненти оммавӣ ба тартиби бор шудани модулҳо баста мешуд ва ҳар
        # мавҷи нав онро ҷойиваз мекард (ҳамон дарси ``RoleEnum``).
        #
        # Префикси ``Billing`` §10-ро дар худи СХЕМА такрор мекунад: мизоҷ бояд
        # ҳисобномаи платформаро (BuildHub → ширкат) аз ҳисобномаи таъминотчӣ
        # (``apps/procurement``) ва аз пардохти муштарӣ (``apps/portal``) дар
        # як нигоҳ фарқ кунад.
        "BillingInvoiceStatusEnum": "apps.subscriptions.models_billing.InvoiceStatus",
        "BillingPaymentStatusEnum": "apps.subscriptions.models_billing.PaymentStatus",
        "BillingPaymentProviderEnum": ("apps.subscriptions.models_billing.BillingPayment.Provider"),
        # --- Phase 11.2: забони формаи бақайдгирӣ -----------------------------
        # `preferred_language` дар система ДУ маҷмӯи choice дорад: забони
        # КОРМАНД (`accounts.User.Language` — tg/ru бо label-и тоҷикӣ) ва забони
        # МУШТАРӢ (`crm.CRMContact.Language` — аллакай ҳамчун
        # `ContactLanguageEnum` пин шудааст). То Phase 11 маҷмӯи корманд
        # рақиб надошт ва номи тозаро худ мегирифт; формаи signup ҳамон
        # маҷмӯъро дар компоненти ДАРХОСТ такрор мекунад ва spectacular
        # бархӯрдро бо номи hash-дор (`PreferredLanguage508Enum`) ҳал мекард —
        # яъне ҳар мавҷи нав метавонист номи компоненти оммавиро ҷойиваз кунад
        # (дарси `RoleEnum`). Пин кардан ҳарду истифодаро ба ЯК компонент меорад.
        "PreferredLanguageEnum": "apps.accounts.models.User.Language",
        # Ҳолати қадами онбординг маҷмӯи МОДЕЛӢ надорад (он дар сервис ҳисоб
        # мешавад), бинобар ин рӯйхати literal дода мешавад — ин ҷо label ба
        # value баробар аст ва чунин шакл иҷозат дода мешавад.
        "OnboardingStepStatusEnum": ["pending", "completed", "skipped"],
        # --- Phase 11: платформаи SaaS ---------------------------------------
        # Ҳарду set ҲОЗИР бархӯрд НАДОРАНД ва spectacular номи тозаро худаш
        # мебарорад. Бо вуҷуди ин онҳо ОШКОРО пин мешаванд — ҳамон қарори
        # `ExecutiveDateRangeEnum`: `status` дар система аллакай даҳҳо set
        # дорад ва ҳамин ки домени оянда set-и ҳамномро орад, номи компоненти
        # ОММАВИИ мо ба `Status778Enum`-и хэшдор иваз мешуд — яъне клиентҳои
        # генератсияшуда бе ҳеҷ тағйири код мешикастанд (дарси `RoleEnum`).
        # ДИҚҚАТ: роҳи КЛАСС дода мешавад, на рӯйхати literal — literal танҳо
        # вақте кор мекунад, ки label == value, вале ин enum-ҳо label-и
        # хонданӣ доранд (`"Grace period"`, `"Моҳона"`).
        "SubscriptionStatusEnum": "apps.subscriptions.models.Subscription.Status",
        "BillingPeriodEnum": "apps.subscriptions.models.BillingPeriod",
        # --- Phase 10.5–10.6: хатар ва огоҳӣ ---------------------------------
        # Нӯҳ set-и нав дар майдонҳое меоянд, ки дар система аллакай даҳҳо
        # маротиба вомехӯранд: ``status``, ``to_status``, ``severity``,
        # ``category``, ``source``, ``operator``, ``level``, ``visibility``.
        # Бе override spectacular ба ҳар кадом номи hash-дор медиҳад
        # (``Status778Enum``) ва ҳар мавҷи нав онро ҷойиваз мекунад — маҳз
        # ҳамон дарси ``RoleEnum``.
        #
        # ДИҚҚАТ: роҳи КЛАСС дода мешавад, на рӯйхати literal — literal танҳо
        # вақте кор мекунад, ки label == value, вале ин enum-ҳо label-и
        # хонданӣ доранд (``"In progress"`` ва ғ.).
        "ExecutiveRiskStatusEnum": "apps.executive.models_risk.RiskStatus",
        # ``RiskLevel`` (low/medium/high/critical) АЙНАН ҳамон set-и
        # ``SeverityLevelEnum``-и Phase 5 аст ва ҚАСДАН override НАМЕГИРАД:
        # ду ном барои ЯК set хатои «duplication issues»-и худи spectacular
        # медиҳад (ҳамон қарори ``ContractApprovalDecision``-и Phase 9).
        # Ҳарду домен як компонентро мубодила мекунанд.
        "ExecutiveRiskSourceEnum": "apps.executive.models_risk.RiskSource",
        "ExecutiveRiskVisibilityEnum": "apps.executive.models_risk.RiskVisibility",
        "ExecutiveRiskMitigationStatusEnum": "apps.executive.models_risk.MitigationStatus",
        "ExecutiveAlertCategoryEnum": "apps.executive.models_alert.AlertCategory",
        "ExecutiveAlertOperatorEnum": "apps.executive.models_alert.AlertOperator",
        "ExecutiveAlertSeverityEnum": "apps.executive.models_alert.AlertSeverity",
        "ExecutiveAlertStatusEnum": "apps.executive.models_alert.AlertStatus",
        # --- Phase 10: Маркази назорати роҳбарият ----------------------------
        # ``scope`` дар система аллакай СЕ set дошт (``CRMAnalyticsScopeEnum``,
        # ``ConstructionWbsTemplateScopeEnum``, ``QualificationRequirementScopeEnum``)
        # ва ҳар се ошкоро пин шудаанд. Set-и ЧОРУМ (намуди нигоҳдошташуда)
        # бе ин сатр номи hash-дори ``Scope2d2Enum`` мегирифт — яъне
        # компоненти оммавӣ ба хэши маҷмӯи choice баста мешуд ва ҳар мавҷи нав
        # онро ҷойиваз мекард (дарси ``RoleEnum``).
        # ДИҚҚАТ: роҳи КЛАСС дода мешавад, на рӯйхати literal — literal танҳо
        # вақте кор мекунад, ки label == value.
        "ExecutiveSavedViewScopeEnum": "apps.executive.models_foundation.SavedViewScope",
        # ``status``-и портфел set-и ЧАНДУМИН «status»-и система аст. Бе ин
        # сатр он номи hash-дори ``Status778Enum`` мегирифт — яъне номи
        # компоненти оммавӣ ба тартиби бор шудани модулҳо баста мешуд ва ҳар
        # домени нав онро ҷойиваз мекард (ҳамон дарси ``RoleEnum``).
        "ExecutivePortfolioStatusEnum": "apps.executive.models_portfolio.PortfolioStatus",
        # ``date_range_code`` ҳозир бархӯрд надорад, вале ошкоро пин мешавад:
        # ҳамин ки домени оянда set-и дуюми давра орад, номи компоненти
        # оммавии мо ба hash иваз мешуд (ҳамон қарори Phase 9.6–9.7).
        "ExecutiveDateRangeEnum": "apps.executive.models_foundation.ExecutiveDateRange",
        # --- Phase 9: портали муштарӣ ---------------------------------------
        # Панҷ бархӯрди нав: ``status``/``to_status``/``role``/``channel`` дар
        # портал set-ҳои худро доранд ва бо доменҳои пешин ҳамном мешаванд.
        # ДИҚҚАТ: ин ҷо роҳи КЛАСС дода мешавад, на рӯйхати literal — literal
        # танҳо вақте кор мекунад, ки label == value, вале ин enum-ҳо label-и
        # хонданӣ доранд (``"Co-buyer"`` ва ғ.).
        "CustomerPortalStatusEnum": "apps.portal.models_customer.PortalStatus",
        "CustomerInvitationChannelEnum": ("apps.portal.models_customer.CustomerInvitation.Channel"),
        "CustomerPropertyStatusEnum": "apps.portal.models_property.PropertyLinkStatus",
        "CustomerPropertyRoleEnum": "apps.portal.models_property.PropertyRole",
        # --- Phase 9.3–9.5: шартнома, қист ва пардохти муштарӣ ---------------
        # Мавҷи AR боз шаш бархӯрди нав овард: ``status``, ``to_status``,
        # ``document_type``, ``contract_type``, ``method`` ва ``decision`` дар
        # ин домен set-ҳои худро доранд ва бо AP-и Phase 7 ҳамном мешаванд.
        # Ҳама роҳи КЛАСС мегиранд (label != value).
        "CustomerContractStatusEnum": "apps.portal.models_contract.CustomerContractStatus",
        "CustomerContractTypeEnum": "apps.portal.models_contract.CustomerContractType",
        "CustomerContractPartyRoleEnum": "apps.portal.models_contract.ContractPartyRole",
        # ``ContractApprovalDecision`` (approved/rejected) АЙНАН ҳамон set-и
        # ``ConstructionApprovalDecisionEnum`` аст ва ҚАСДАН override
        # НАМЕГИРАД: ду ном барои ЯК set хатои «duplication issues»-и худи
        # spectacular медиҳад. Ҳарду домен як компонентро мубодила мекунанд.
        "CustomerDocumentTypeEnum": "apps.portal.models_contract.CustomerDocumentType",
        "CustomerDocumentVisibilityEnum": "apps.portal.models_contract.DocumentVisibility",
        "InstallmentPlanStatusEnum": "apps.portal.models_installment.InstallmentPlanStatus",
        "InstallmentItemStatusEnum": "apps.portal.models_installment.InstallmentItemStatus",
        "InstallmentFrequencyEnum": "apps.portal.models_installment.InstallmentFrequency",
        "InstallmentAdjustmentKindEnum": (
            "apps.portal.models_installment.InstallmentAdjustmentKind"
        ),
        # --- Phase 9.6–9.7: пешрафт ва дархостҳои муштарӣ --------------------
        # ``CustomerRequestStatus`` дар ду майдон меояд (``status`` ва
        # ``to_status``) ва ҳарду бо set-ҳои доменҳои пешин бархӯрд мекунанд —
        # бе override spectacular номи hash-дори ``StatusF08Enum`` месозад.
        # Роҳи КЛАСС дода мешавад, на рӯйхати literal (label != value).
        "CustomerRequestStatusEnum": "apps.portal.models_request.CustomerRequestStatus",
        # ``RequestAuthorKind`` низ дар ду майдон меояд (``author_kind`` ва
        # ``actor_kind``) — як set бо ду ном хатои «duplication issues» медод.
        "CustomerRequestAuthorKindEnum": "apps.portal.models_request.RequestAuthorKind",
        # ``ProgressPublicationStatus`` ва ``CustomerRequestType`` ҳозир
        # бархӯрд надоранд, вале ошкоро пин мешаванд: ҳамин ки домени оянда
        # set-и дуюми ``publication_status``/``request_type`` орад, номи
        # компоненти оммавии мо ба hash иваз мешуд (дарси ``RoleEnum``).
        "CustomerProgressPublicationStatusEnum": (
            "apps.portal.models_progress.ProgressPublicationStatus"
        ),
        "CustomerRequestTypeEnum": "apps.portal.models_request.CustomerRequestType",
        # --- Phase 9.8: супоридан ва кафолат ---------------------------------
        # Ҳашт set-и нав. Ҳамаи онҳо дар майдонҳои ҳамноми доменҳои пешин
        # меоянд (``status``, ``to_status``, ``result``, ``category``,
        # ``document_type``, ``warranty_type``, ``reported_by_kind``,
        # ``payment_policy``), бинобар ин номи ОШКОР мегиранд — вагарна
        # spectacular номи hash-дор месозад ва ҳар мавҷи нав онро ҷойиваз
        # мекунад (дарси ``RoleEnum``).
        "HandoverStatusEnum": "apps.portal.models_handover.HandoverStatus",
        "HandoverAppointmentStatusEnum": ("apps.portal.models_handover.HandoverAppointmentStatus"),
        "HandoverChecklistResultEnum": ("apps.portal.models_handover.HandoverChecklistItemResult"),
        # ТАРАФИ МУҚОБИЛ: то Phase 9.8 майдони ``result`` танҳо як set дошт ва
        # spectacular онро бе ном ҳал мекард. Ҳозир ду set шуд ва ҲАРДУ бояд
        # ном гиранд — вагарна номи компоненти мавҷудаи Phase 5 ба
        # ``Result99bEnum``-и hash-дор иваз мешавад.
        "ConstructionInspectionItemResultEnum": ("apps.construction.models_inspection.ItemResult"),
        "HandoverDocumentTypeEnum": "apps.portal.models_handover.HandoverDocumentType",
        "HandoverDefectReporterEnum": "apps.portal.models_handover.HandoverDefectReporter",
        "HandoverPaymentPolicyEnum": "apps.portal.models_handover.HandoverPaymentPolicy",
        "WarrantyTypeEnum": "apps.portal.models_warranty.WarrantyType",
        "WarrantyRequestCategoryEnum": ("apps.portal.models_warranty.WarrantyRequestCategory"),
        "WarrantyRequestStatusEnum": "apps.portal.models_warranty.WarrantyRequestStatus",
        "CustomerPaymentStatusEnum": "apps.portal.models_payment.CustomerPaymentStatus",
        "CustomerPaymentMethodEnum": "apps.portal.models_payment.CustomerPaymentMethod",
        "PaymentProofStatusEnum": "apps.portal.models_payment.PaymentProofStatus",
        # 【ТАРАФИ МУҚОБИЛ】Ҳамин ки set-и дуюми ``contract_type`` пайдо шуд,
        # spectacular ҲАРДУРО дар бархӯрд мешуморад ва номи мавҷудаи Phase 7-ро
        # ба ``ContractType378Enum``-и hash-дор иваз мекард — яъне як мавҷи нав
        # компоненти оммавии кӯҳнаро менумерад. Пин кардани номи ҚАБЛӢ схемаро
        # бетағйир мемонад (ҳамон қарори ``RoleEnum``-и боло).
        "ContractTypeEnum": "apps.finance.models_contract.ProjectContract.ContractType",
        # 【ЧАРО ТАРАФИ МУҚОБИЛ ҲАМ ПИН МЕШАВАД】Ҳамин ки дуюмин set-и
        # ``role`` пайдо шуд, spectacular ҲАРДУРО дар бархӯрд мешуморад ва
        # номи ``RoleEnum``-и мавҷударо ба ``RoleC43Enum``-и hash-дор иваз
        # мекард — яъне як мавҷи нав компоненти оммавии Phase 8-ро
        # менумерад. Пин кардани номи ҚАБЛӢ схемаро бетағйир мемонад.
        "RoleEnum": "apps.workforce.models_org.WorkTeamMember.Role",
        # --- Phase 8: workforce ---------------------------------------------
        "AttendanceSourceEnum": "apps.workforce.models_attendance.AttendanceSource",
        "TimesheetEntrySourceEnum": "apps.workforce.models_time.TimesheetEntrySource",
        "WorkTeamStatusEnum": "apps.workforce.models_org.WorkTeam.Status",
        "LeaveRequestStatusEnum": "apps.workforce.models_time.LeaveStatus",
        "WorkforceAssignmentStatusEnum": "apps.workforce.models_assignment.AssignmentStatus",
        "WorkerSkillLevelEnum": "apps.workforce.models_qualification.SkillLevel",
        # --- Phase 7: молияи лоиҳа ------------------------------------------
        # 11 бархӯрди нав: майдонҳои status/kind/method/source/source_type дар
        # доменҳои молиявӣ ва фазаҳои пешин set-ҳои гуногун доранд.
        "BudgetStatusEnum": "apps.finance.models_budget.ProjectBudget.Status",
        "BudgetLineSourceEnum": "apps.finance.models_budget.BudgetLineSource",
        "EstimateKindEnum": "apps.finance.models_estimate.Estimate.Kind",
        "ContractMilestoneStatusEnum": "apps.finance.models_contract.ContractMilestone.Status",
        "CommitmentStatusEnum": "apps.finance.models_contract.Commitment.Status",
        "CommitmentSourceTypeEnum": "apps.finance.models_contract.Commitment.SourceType",
        "CostTransactionStatusEnum": "apps.finance.models_cost.ProjectCostTransaction.Status",
        "CostTransactionSourceTypeEnum": (
            "apps.finance.models_cost.ProjectCostTransaction.SourceType"
        ),
        "CostTransferStatusEnum": "apps.finance.models_cost.CostTransfer.Status",
        "PaymentMethodEnum": "apps.finance.models_invoice.PaymentRecord.Method",
        "PaymentStatusEnum": "apps.finance.models_invoice.PaymentRecord.Status",
        "FinanceCostCenterKindEnum": "apps.finance.models_foundation.CostCenter.Kind",
        # Тарафи муқобили бархӯрд (Phase 3/5) — то ҳарду ном устувор бошанд.
        "ProgressMeasurementMethodEnum": "apps.construction.models_progress.ProgressMethod",
        "CrmLeadSourceTypeEnum": "apps.crm.models.LeadSource.SourceType",
        # --- Phase 6: таъминот, анбор ва таҷҳизот ---------------------------
        # Шаш бархӯрди нав: майдонҳои status/document_type/locale/kind/
        # condition дар зиёда аз як компонент як set-и гуногун доранд.
        "WarehouseStatusEnum": "apps.warehouse.models_stock.Warehouse.Status",
        "ApprovalDocumentTypeEnum": "apps.procurement.models_foundation.ApprovalDocumentType",
        # Ду манбаи locale (SupplierContact.Locale ва public_site inline
        # choices) АЙНАН ҳамон се қиматро доранд — як номи умумӣ бо рӯйхати
        # literal ҳардуро фаро мегирад (услуби OTPPurposeEnum-и Phase 5).
        "AppLocaleEnum": ["tg", "ru", "en"],
        "EquipmentMaintenanceKindEnum": "apps.equipment.models_equipment.MaintenanceKind",
        "MaterialReturnConditionEnum": "apps.warehouse.models_issues.MaterialReturn.Condition",
        "PropertyUnitConditionEnum": "apps.properties.models.UnitCondition",
        # --- Phase 5: идоракунии сохтмон ------------------------------------
        # Даҳҳо serializer майдонҳои `status`/`kind`/`severity`/`to_status`-ро
        # доранд ва spectacular номҳои hash-дор (`StatusFdeEnum`) месохт. Ҳар
        # enum ин ҷо номи БЕНАЗИРи хониш мегирад. `to_status` ҳамон set-и
        # `status`-ро истифода мебарад, бинобар ин калиди алоҳида лозим нест.
        "ConstructionWbsNodeStatusEnum": "apps.construction.models.WorkBreakdownNode.Status",
        # 【ЧАРО СЕЮМИН SET-и ``role`` ПИН МЕШАВАД】Сарҳади нави
        # ``/construction/role-assignments/`` set-и ``role``-и
        # ``ConstructionRoleAssignment``-ро ба схема меорад. Ин СЕЮМИН
        # маҷмӯи ҳамноми ``role`` аст (``RoleEnum``-и workforce ва
        # ``CustomerContractPartyRoleEnum``-и портал аллакай пин шудаанд), ва
        # spectacular ҳалро ба ХЭШ мебурд — ``RoleF74Enum``. Хатар ҳамон
        # дарси ``RoleEnum``: хэш аз тартиби бор шудани модулҳо ҳисоб мешавад
        # ва мавҷи оянда номи компоненти ОММАВИРО хомӯшона иваз мекард.
        "ConstructionRoleEnum": "apps.construction.models.ConstructionRoleAssignment.Role",
        "ConstructionDailyReportStatusEnum": "apps.construction.models_daily.DailyReportStatus",
        "ConstructionInspectionStatusEnum": "apps.construction.models_inspection.InspectionStatus",
        "ConstructionCertificateStatusEnum": "apps.construction.models_inspection.CertificateStatus",
        "ConstructionDocumentStatusEnum": "apps.construction.models_document.DocumentStatus",
        "ConstructionTransmittalStatusEnum": "apps.construction.models_document.TransmittalStatus",
        "ConstructionTaskStatusEnum": "apps.construction.models_task.ConstructionTask.Status",
        "ConstructionDefectStatusEnum": "apps.construction.models_defect.DefectStatus",
        "ConstructionProgressStatusEnum": "apps.construction.models_progress.ProgressStatus",
        "ConstructionScheduleStatusEnum": "apps.construction.models_schedule.ConstructionSchedule.Status",
        "ConstructionMilestoneStatusEnum": "apps.construction.models_schedule.ConstructionMilestone.Status",
        # severity: DefectSeverity == DailyReportIssue.Severity == Permission.Risk
        # (low/medium/high/critical) → ЯК компонент; як калид кофист.
        "SeverityLevelEnum": "apps.construction.models_defect.DefectSeverity",
        "ConstructionInspectionItemSeverityEnum": "apps.construction.models_inspection.ItemSeverity",
        # kind
        "ConstructionLocationKindEnum": "apps.construction.models.ConstructionLocation.Kind",
        "ConstructionDailyMaterialNoteKindEnum": "apps.construction.models_daily.DailyReportMaterialNote.Kind",
        "ConstructionDailyAttachmentKindEnum": "apps.construction.models_daily.DailyReportAttachment.Kind",
        "ConstructionTaskAttachmentKindEnum": "apps.construction.models_task.ConstructionTaskAttachment.Kind",
        "ConstructionDefectEvidenceKindEnum": "apps.construction.models_defect.DefectEvidence.Kind",
        "ConstructionProgressEvidenceKindEnum": "apps.construction.models_progress.ProgressEvidence.Kind",
        "ConstructionNonWorkingDayKindEnum": "apps.construction.models_schedule.NonWorkingDay.Kind",
        # doc_type / category / purpose / scope
        "ConstructionDocumentTypeEnum": "apps.construction.models_document.DocumentType",
        "ConstructionDefectCategoryEnum": "apps.construction.models_defect.DefectCategory",
        "ConstructionDistributionPurposeEnum": "apps.construction.models_document.DistributionPurpose",
        "ConstructionWbsTemplateScopeEnum": "apps.construction.models_template.WbsTemplate.Scope",
        # decision: ApprovalDecision == ProgressApproval.Decision → ЯК компонент.
        "ConstructionApprovalDecisionEnum": "apps.construction.models_inspection.ApprovalDecision",
        "ConstructionDocumentApprovalDecisionEnum": "apps.construction.models_document.DocumentApprovalDecision",
        # Шарикони ғайри-construction: пас аз номгузории enum-и сохтмон дар ин
        # майдонҳо ЯК set мемонад, вале spectacular аъзои боқимондаро то
        # номгузории ошкор ҳанӯз hash мекунад. Ин бархӯрдҳо маҳз аз Phase 5
        # пайдо шуданд, бинобар ин ҳарду ҷониб ном мегиранд.
        "UnitTypeCategoryEnum": "apps.properties.models.UnitType.Category",
        # OTP ва CRM analytics — `ChoiceField`-и матни оддӣ (label == value),
        # бинобар ин ҳамчун рӯйхати literal, на роҳи класс.
        # ``password_reset`` аз ин рӯйхат бароварда шуд: сарҳади оммавии
        # ``/auth/otp/**`` дигар онро қабул намекунад (ниг.
        # ``apps/authentication/serializers.py::OTP_PUBLIC_PURPOSE_CHOICES``).
        "OTPPurposeEnum": ["login", "phone_verification", "invitation"],
        "CRMAnalyticsScopeEnum": ["own", "team", "company"],
        # --- status ---------------------------------------------------------
        "UnitStatusEnum": "apps.properties.models.Unit.Status",
        "BuildingStatusEnum": "apps.properties.models.Building.Status",
        "ProjectStatusEnum": "apps.projects.models.Project.Status",
        "ConstructionStageStatusEnum": "apps.projects.models.ConstructionStage.Status",
        "UnitImportJobStatusEnum": "apps.properties.models.ImportJob.Status",
        "LeadStatusEnum": "apps.crm.models.Lead.Status",
        "OpportunityStatusEnum": "apps.crm.models.Opportunity.Status",
        "ActivityStatusEnum": "apps.crm.models.CRMActivity.Status",
        "ShowingStatusEnum": "apps.crm.models.PropertyShowing.Status",
        "ReservationStatusEnum": "apps.reservations.models.Reservation.Status",
        "CRMImportJobStatusEnum": "apps.crm.import_models.CRMImportJob.Status",
        # --- source ---------------------------------------------------------
        "CRMHistorySourceEnum": "apps.crm.models.CRMHistorySource",
        "UnitHistorySourceEnum": "apps.properties.models.HistorySource",
        # --- kind / doc_type ------------------------------------------------
        "UnitImportJobKindEnum": "apps.properties.models.ImportJob.Kind",
        "UnitMediaKindEnum": "apps.properties.models.UnitMedia.Kind",
        "AttachmentMediaKindEnum": "apps.properties.attachment_models.AttachmentMediaKind",
        "UnitDocumentTypeEnum": "apps.properties.models.UnitDocument.DocType",
        "AttachmentDocTypeEnum": "apps.properties.attachment_models.AttachmentDocType",
        # --- target ---------------------------------------------------------
        "CRMExportTargetEnum": "apps.crm.export_models.CRMExportJob.Target",
        "CRMImportTargetEnum": "apps.crm.import_models.CRMImportTarget",
        # --- сатрҳои дигар ---------------------------------------------------
        "ContactLanguageEnum": "apps.crm.models.CRMContact.Language",
        "OTPChannelEnum": "apps.authentication.serializers.OTP_CHANNEL_CHOICES",
        # --- Phase 17.5: риояи қонун -----------------------------------------
        # Чор set-и нав: ду ``scope`` ва ду ``status``. `scope` дар система
        # аллакай чор set дошт ва ҳамаашон пин шудаанд; `status` даҳҳо.
        # Бе ин чор сатр spectacular номҳои hash-дор месохт
        # (``Scope808Enum``, ``Scope0c9Enum``, ``Status388Enum``) — яъне номи
        # компоненти ОММАВӢ ба тартиби бор шудани модулҳо баста мешуд ва ҳар
        # мавҷи нав онро ҷойивазмекард (ҳамон дарси ``RoleEnum``).
        #
        # ДИҚҚАТ: роҳи КЛАСС дода мешавад, на рӯйхати literal — enum-ҳо label-и
        # хондании инглисӣ доранд.
        "DataExportScopeEnum": "apps.compliance.models.ExportScope",
        "DataExportStatusEnum": "apps.compliance.models.DataExportJob.Status",
        "AccountDeletionScopeEnum": "apps.compliance.models.DeletionScope",
        "AccountDeletionStatusEnum": ("apps.compliance.models.AccountDeletionRequest.Status"),
    },
}

# --- Logging (structured JSON) ---------------------------------------------
LOG_LEVEL = env("LOG_LEVEL", default="INFO")
# Сохтори dictConfig гуногунҷинс аст — эъломияи ошкоро лозим аст, то
# танзимоти муҳитҳо (масалан ``LOGGING["root"]["level"]``) иваз шаванд.
LOGGING: dict[str, Any] = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "json": {"()": "apps.common.logging.JsonLogFormatter"},
        "plain": {"format": "%(asctime)s %(levelname)s %(name)s %(message)s"},
    },
    "filters": {
        "request_context": {"()": "apps.common.logging.RequestContextFilter"},
        # Логи access-и ASGI роҳро бо query-и ПУРРА чоп мекунад. `?token=`
        # дар WebSocket аллакай рад мешавад, вале худи токен ба лог меафтад
        # ва барои REST кор мекунад — ниг. docstring-и филтр.
        "scrub_query": {"()": "apps.common.logging.QueryStringScrubber"},
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": env("LOG_FORMATTER", default="json"),
            "filters": ["request_context"],
        },
        # Ҳамон handler + тозакунии query. Ҷудо аст, зеро тозакунӣ танҳо ба
        # логи access-и ASGI дахл дорад: дар логи худи барнома `?` дар
        # аргумент маънои дигар дошта метавонад.
        "console_scrubbed": {
            "class": "logging.StreamHandler",
            "formatter": env("LOG_FORMATTER", default="json"),
            "filters": ["request_context", "scrub_query"],
        },
    },
    "root": {"handlers": ["console"], "level": LOG_LEVEL},
    "loggers": {
        "django.request": {"handlers": ["console"], "level": "ERROR", "propagate": False},
        "buildhub": {"handlers": ["console"], "level": LOG_LEVEL, "propagate": False},
        # *** ЧАРО ДУ ЛОГГЕРИ БЕГОНА ИН ҶО ЭЪЛОН МЕШАВАНД ***
        #
        # Ҳеҷ кадоми онҳо то ин ҷо танзим нашуда буданд ва бо пешфарзи худи
        # китобхона кор мекарданд — яъне ҳеҷ филтр надоштанд.
        #
        # `uvicorn.error` номи гумроҳкунанда дорад: маҳз ӯ сатри
        # `'%s - "WebSocket %s" [accepted]'`-ро дар сатҳи INFO менависад
        # (`uvicorn/protocols/websockets/websockets_impl.py`), яъне роҳи
        # ПУРРА бо query. `uvicorn.access` бошад ҷараёни HTTP-ро мебарад.
        #
        # `propagate: False` ҳатмист: вагарна ҳамон сатр аз нав ба root
        # мерафт ва бе тозакунӣ чоп мешуд.
        "uvicorn.error": {
            "handlers": ["console_scrubbed"],
            "level": LOG_LEVEL,
            "propagate": False,
        },
        "uvicorn.access": {
            "handlers": ["console_scrubbed"],
            "level": LOG_LEVEL,
            "propagate": False,
        },
    },
}

# --- Мушоҳида: Sentry (Phase 18.5) ------------------------------------------
#
# 【ЧАРО ҲАМАИ ПЕШФАРЗҲО ХОЛӢ/СИФРАНД】Бе `SENTRY_DSN` модул комилан хомӯш
# мемонад ва ҳеҷ хато намедиҳад — dev набояд ба хидмати берунӣ вобаста шавад.
#
# 【ЧАРО `traces_sample_rate` = 0, на «хеле паст»】Гузоштани DSN танҳо маънои
# «хатоҳоро бубин» дорад. Агар пешфарз аз сифр боло мебуд, ҳамон як сатри
# конфигуратсия хомӯшона фиристодани transaction-ро низ оғоз мекард — яъне
# ҳаҷм ва хароҷоти ғайричашмдошт. Ин қарори ошкори оператор бошад.
SENTRY_DSN = env("SENTRY_DSN", default="")
SENTRY_ENVIRONMENT = env("SENTRY_ENVIRONMENT", default="")
SENTRY_RELEASE = env("SENTRY_RELEASE", default="")
SENTRY_TRACES_SAMPLE_RATE = env("SENTRY_TRACES_SAMPLE_RATE", default="0")

# --- Security defaults (tightened in production.py) --------------------------
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_HTTPONLY = False

# *** ЧАРО `SameSite` ОШКОРО ЭЪЛОН МЕШАВАД ***
#
# Django пешфарз `Lax` медиҳад ва рафтор бе ин ду сатр ҳам ҳамин аст — вале
# ин ҳамон ҳолати `COERCE_DECIMAL_TO_STRING` аст: пешфарзи ноаёни китобхонаи
# бегона, ки тамоми ҳимояи CSRF ба он такя мекунад. Агар нусхаи Django онро
# рӯзе иваз кунад (ё касе аз рӯи одат `None` гузорад, то cookie дар iframe
# кор кунад), ҳимоя ХОМӮШОНА мешиканад. `AUTH_COOKIE_SAMESITE` дар ҳамин
# лоиҳа маҳз бо ҳамин сабаб аллакай ошкоро эълон шудааст — ин ду сатр онро
# ба ду cookie-и боқимонда паҳн мекунад.
#
# `Lax` (на `Strict`) қасдан аст: `Strict` cookie-ро дар гузариш аз ҳар линки
# берунӣ (мактуби даъват, линки барқарорсозии парол) намефиристад ва корбар
# ба саҳифаи «шумо вориди система нестед» мерасид.
SESSION_COOKIE_SAMESITE = env("SESSION_COOKIE_SAMESITE", default="Lax")
CSRF_COOKIE_SAMESITE = env("CSRF_COOKIE_SAMESITE", default="Lax")

# *** ҲАДДИ БАДАНАИ ДАРХОСТ ***
#
# Бе ин ду ҳад Django пешфарзи худро мегузорад (2.5 МБ / 1000 майдон), вале
# он пешфарз барои ин лоиҳа НОДУРУСТ аст ва самти хатогӣ хатарнок:
#
# * Файлҳо ба backend УМУМАН намеоянд — онҳо бо URL-и имзошуда рост ба S3
#   мераванд (`apps/files/storage.py`). Яъне баданаи калон ба backend танҳо
#   JSON аст ва 2.5 МБ барои он аз ҳад зиёд фарох аст. Ҳадди ТАНГТАР
#   (`FILE_MAX_UPLOAD_BYTES` ба он тааллуқ надорад) сатҳи ҳамлаи «як дархости
#   256-мегабайтӣ хотираи worker-ро мехӯрад»-ро мебандад.
# * `DATA_UPLOAD_MAX_NUMBER_FIELDS` муҳофизат аз ҳамлаи бархӯрди хэши
#   параметрҳост. Воридоти CRM ва амалҳои дастаҷамъӣ JSON мефиристанд (як
#   майдон), на форма бо ҳазор input — пас 1000 кофист ва зиёд кардани он
#   лозим нест.
DATA_UPLOAD_MAX_MEMORY_SIZE = env.int("DATA_UPLOAD_MAX_MEMORY_SIZE", default=5_242_880)  # 5 MiB
DATA_UPLOAD_MAX_NUMBER_FIELDS = env.int("DATA_UPLOAD_MAX_NUMBER_FIELDS", default=1_000)
