"""Пайгирии хатоҳо (Sentry) — бе конфигуратсия комилан ХОМӮШ.

*** ЧАРО ИН ФАЙЛ УМУМАН ҲАСТ ***

То ин мавҷ истиснои production ТАНҲО ба stdout мерафт. Ротацияи пешфарзи
Docker онро мебурд ва пас аз restart-и контейнер матн абадӣ гум мешуд. Яъне
ҳеҷ кас намедонист, ки чизе шикастааст: ягона «сигнал» шикояти корбар буд.
Ин файл ҳамон холигиро мебандад — ва танҳо онро.

*** ЧАРО SENTRY, НА ЧИЗИ ДИГАР ***

Талабот се чиз буд: ҷамъбасти истисно (fingerprint), нигоҳдории муддати дароз
ва ҳамгироии ОМОДА бо Django ва Celery. `logging`-и худамон ҳеҷ якеро
намедиҳад; ELK/Loki сервери нав ва диски нав мехоҳад; Sentry вобастагии як
пакети Python аст ва бе DSN сатри код иҷро намекунад. Худи ҳамин «бе DSN
умуман хомӯш» шарти асосӣ буд — dev набояд ба хидмати берунӣ вобаста шавад.

*** ЧАРО SCRUB ДУ ҚАБАТ ДОРАД ВА ЧАРО РЕЕСТРИ НАВ СОХТА НАШУД ***

Лоиҳа аллакай ДУ реестри тайёр дорад:

  * ``apps.common.utils.masking.SENSITIVE_KEYS`` — рӯйхати КАЛИДҲОи хатарнок
    (``password``, ``token``, ``totp_secret``, ``recovery_codes``...);
  * ``apps.platform_admin.signals_celery.scrub`` — тозакунии МАТН (почта,
    токени дароз, ``secret=...``), ки барои панели cross-tenant навишта шуда
    буд.

Реестри сеюм сохтан маънои онро дошт, ки пас аз ду моҳ се рӯйхати ГУНОГУН
мешавад ва калиди нав танҳо ба яктояш илова мегардад. Аз ин рӯ ин ҷо ҳеҷ
рӯйхати нав нест — танҳо композитсияи ҳамон дуто: аввал ниқоби калид, баъд
тозакунии матн дар ҳар барги сатрӣ.

*** ЧАРО IMPORT-и ``platform_admin`` ДОХИЛИ ФУНКСИЯ АСТ ***

``apps.common`` қабати ПОЁНӢ аст ва ``platform_admin`` худаш ба он такя
мекунад. Import-и сатҳи модул ҳалқа месохт ва боз бадтар — ``init_sentry()``
метавонад пеш аз омода шудани реестри аппҳо даъват шавад. Import-и дохилӣ
ҳарду хавфро мебандад; модул дар Python кэш мешавад, бинобар ин арзиши даъвати
такрорӣ сифр аст.
"""

from __future__ import annotations

import logging
import os
from collections.abc import Mapping
from typing import Any

from .context import get_current_context
from .utils.masking import mask_sensitive

try:  # pragma: no cover — вобаста ба муҳит
    import sentry_sdk
except ImportError:  # pragma: no cover
    sentry_sdk = None  # type: ignore[assignment]

log = logging.getLogger("buildhub.observability")

__all__ = [
    "SAFE_REQUEST_HEADERS",
    "init_sentry",
    "scrub_breadcrumb",
    "scrub_event",
    "scrub_text",
    "sentry_options",
]

#: Ҷойгузини матне, ки тоза карда НАШУД. Фиристодани матни хом ҳангоми
#: дастнорас будани тозакунанда қоидаи «ҳеҷ PII»-ро мешиканад, бинобар ин
#: рафтори пешфарз партофтани матн аст, на гузаронидани он.
SCRUB_UNAVAILABLE = "[scrub-unavailable]"

#: Сарлавҳаҳое, ки ба Sentry мемонанд. Рӯйхати САФЕД (на сиёҳ) қасдан:
#: сарлавҳаи нави номаълум бояд ХУДКОР партофта шавад, вагарна ҳар интеграцияи
#: нав (``X-Api-Key``, ``X-Portal-Token``) хомӯшона ба Sentry мерафт.
SAFE_REQUEST_HEADERS = frozenset(
    {
        "accept",
        "accept-encoding",
        "accept-language",
        "content-length",
        "content-type",
        "host",
        "user-agent",
        "x-request-id",
    }
)

#: Калидҳои контексте, ки ПАС аз тозакунӣ баргардонида мешаванд.
#: Ниг. ``_attach_correlation`` — сабаби «пас аз» он ҷо шарҳ дода шудааст.
_CORRELATION_KEYS = ("request_id", "company_id", "user_id")


# --------------------------------------------------------------------------
# Тозакунӣ (пок, бе вобастагӣ ба SDK — барои ҳамин тестшаванда)
# --------------------------------------------------------------------------


def scrub_text(value: Any) -> str:
    """Матни озодро тавассути реестри МАВҶУДАи лоиҳа мегузаронад.

    ЭЗОҲ: тозакунандаи ``platform_admin`` матнро ба 500 аломат мебурад. Ин ҷо
    он қасдан бетағйир мемонад — сарҳади ягона барои ҳарду канал беҳтар аз ду
    рафтори гуногун аст, ва 500 аломат барои матни истисно кофист.
    """
    if not isinstance(value, str) or not value:
        return value if isinstance(value, str) else ""
    try:
        from apps.platform_admin.signals_celery import scrub as _scrub
    except Exception:  # pragma: no cover — танҳо ҳангоми вайронии насб
        return SCRUB_UNAVAILABLE
    return _scrub(value)


def _walk_text(value: Any) -> Any:
    """Ҳар барги САТРиро тоза мекунад, сохторро нигоҳ медорад."""
    if isinstance(value, Mapping):
        return {str(key): _walk_text(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_walk_text(item) for item in value]
    if isinstance(value, str):
        return scrub_text(value)
    return value


def _clean(value: Any) -> Any:
    """Ду қабат: ниқоби КАЛИД (реестри masking), сипас тозакунии МАТН.

    Тартиб муҳим аст. ``mask_sensitive`` қимати калиди хатарнокро ба ``***``
    табдил медиҳад — сатри кӯтоҳе, ки қабати дуюм ба он даст намерасонад. Акси
    он аввал матнро мебурид ва баъд ҳамон қиматро ниқоб мекард: натиҷа якхела,
    вале коркарди беҳуда.
    """
    return _walk_text(mask_sensitive(value))


def _clean_request(request: Any) -> dict[str, Any]:
    """Бахши ``request``-и ҳодиса: query, cookie ва badan УМУМАН партофта мешаванд.

    *** ЧАРО QUERY ПАРТОФТА МЕШАВАД, НА ТОЗА ***
    Дар ҳамин система query-и presigned-и MinIO ``X-Amz-Signature`` дорад ва
    истиноди тасдиқи почта токен дорад. Ҳар рӯйхати сафеди параметр як рӯз аз
    параметри нав ақиб мемонад; партофтани пурра ин мусобиқаро тамоман мебандад.
    Роҳ (path) бе query барои ёфтани нуқтаи хато кофист.
    """
    if not isinstance(request, Mapping):
        return {}
    clean: dict[str, Any] = {}
    url = request.get("url")
    if isinstance(url, str):
        clean["url"] = url.split("?", 1)[0]
    method = request.get("method")
    if isinstance(method, str):
        clean["method"] = method
    headers = request.get("headers")
    if isinstance(headers, Mapping):
        clean["headers"] = {
            str(name): _walk_text(item)
            for name, item in headers.items()
            if str(name).lower() in SAFE_REQUEST_HEADERS
        }
    return clean


def _clean_exception(exception: Any) -> Any:
    """Матни истисноро тоза мекунад ва тағйирёбандаҳои маҳаллиро МЕПАРТОЯД.

    ``include_local_variables=False`` дар ``init_sentry`` ҳамин корро мекунад,
    вале ин ҷо такрор мешавад қасдан: агар касе рӯзе он параметрро иваз кунад,
    ҳодиса ҳамоно бе ``vars`` меравад. Маҳз дар ``vars`` пароли хом, ``otp`` ва
    бадани дархост мезияд — ин гаронтарин нуқтаи PII дар тамоми ҳодиса аст.
    """
    if not isinstance(exception, Mapping):
        return exception
    values = exception.get("values")
    if not isinstance(values, list):
        return exception
    cleaned_values = []
    for item in values:
        if not isinstance(item, Mapping):
            continue
        entry = dict(item)
        if isinstance(entry.get("value"), str):
            entry["value"] = scrub_text(entry["value"])
        stacktrace = entry.get("stacktrace")
        if isinstance(stacktrace, Mapping):
            frames = stacktrace.get("frames")
            if isinstance(frames, list):
                entry["stacktrace"] = {
                    **stacktrace,
                    "frames": [
                        {k: v for k, v in frame.items() if k != "vars"}
                        if isinstance(frame, Mapping)
                        else frame
                        for frame in frames
                    ],
                }
        cleaned_values.append(entry)
    return {**exception, "values": cleaned_values}


def _attach_correlation(event: dict[str, Any]) -> None:
    """``request_id``/``company_id``/``user_id``-ро ПАС аз тозакунӣ мечаспонад.

    *** ЧАРО МАҲЗ ПАС АЗ ***
    Тозакунандаи матн ҳар сатри 24+ аломати ``[A-Za-z0-9_-]``-ро токен
    мешуморад — ва UUID-и ``request_id`` маҳз чунин сатр аст. Агар тег пеш аз
    тозакунӣ гузошта мешуд, он ба ``[redacted]`` табдил меёфт ва ҳамон ЯГОНА
    чизе гум мешуд, ки Sentry-ро бо логи Django ва логи nginx мепайвандад.

    Ин се қимат идентификатор мебошанд, на PII: онҳо аллакай дар ҳар сатри логи
    ``JsonLogFormatter`` ҳастанд, бинобар ин ин ҷо сарҳади нав кушода намешавад.
    """
    ctx = get_current_context()
    if ctx is None:
        return
    tags = event.get("tags")
    tags = dict(tags) if isinstance(tags, Mapping) else {}
    for key in _CORRELATION_KEYS:
        value = getattr(ctx, key, None)
        if value:
            tags[key] = str(value)
    if tags:
        event["tags"] = tags


def scrub_event(event: Any, hint: Any = None) -> Any:
    """``before_send``: ҳодисаро пеш аз баромадан ба шабака тоза мекунад.

    Функсия ПОК аст (луғат мегирад, луғат медиҳад) ва ба SDK вобаста нест —
    маҳз барои ҳамин онро бе Sentry ҳам тест кардан мумкин аст.

    Ҳангоми ҳар хатои дохилӣ ҳодиса ПАРТОФТА мешавад (``None``). Ин қасдан аст:
    ҳодисаи нофиристода нисбат ба ҳодисаи қисман тозашуда бехатартар аст.
    """
    if not isinstance(event, Mapping):
        return None
    try:
        clean: dict[str, Any] = {}
        for key, value in event.items():
            if key == "request":
                clean[key] = _clean_request(value)
            elif key == "exception":
                clean[key] = _clean_exception(value)
            elif key == "user":
                # ``send_default_pii=False`` инро холӣ мемонад; агар коде
                # дастӣ корбар гузорад, танҳо ID мемонад — на почта, на ном.
                clean[key] = (
                    {"id": str(value["id"])}
                    if isinstance(value, Mapping) and value.get("id")
                    else {}
                )
            elif key in ("breadcrumbs", "extra", "contexts", "logentry", "message", "tags"):
                clean[key] = _clean(value)
            else:
                clean[key] = value
        _attach_correlation(clean)
        return clean
    except Exception:  # pragma: no cover — fail-closed
        log.warning("sentry_scrub_failed", extra={"event": "sentry_scrub_failed"})
        return None


def scrub_breadcrumb(crumb: Any, hint: Any = None) -> Any:
    """``before_breadcrumb``: breadcrumb аз лог матни озод дорад.

    Он ба ``before_send`` низ мерасад, вале тоза кардани он ДАР ҶОЙ арзонтар
    аст: breadcrumb-и ифлос то лаҳзаи фиристодан дар хотираи процесс мемонад.
    """
    if not isinstance(crumb, Mapping):
        return None
    try:
        return _clean(crumb)
    except Exception:  # pragma: no cover — fail-closed
        return None


# --------------------------------------------------------------------------
# Оғозкунӣ
# --------------------------------------------------------------------------


def _config(name: str, default: str = "") -> str:
    """Аввал ``settings``, сипас муҳит.

    *** ЧАРО ДУ САРЧАШМА ***
    Модул бояд ҲОЗИР кор кунад, ҳатто агар ``config/settings`` ҳанӯз калидҳои
    ``SENTRY_*``-ро эълон накарда бошад. Вақте интегратор онҳоро тавассути
    ``django-environ`` илова мекунад, ``settings`` ғолиб меояд ва ин ҷо ҳеҷ
    тағйире лозим нест — сатри dead-code намемонад.
    """
    from django.conf import settings

    value = getattr(settings, name, None)
    if value in (None, ""):
        value = os.environ.get(name, "")
    return str(value) if value not in (None, "") else default


def _sample_rate(raw: str) -> float:
    """Қимати нодурустро ба 0.0 мебарад, на ба истисно.

    Хатои чопӣ дар ``.env`` набояд оғози процессро бишиканад — «бе трейс кор
    кардан» аз «умуман набаромадан» беҳтар аст.
    """
    try:
        rate = float(raw)
    except (TypeError, ValueError):
        return 0.0
    return min(max(rate, 0.0), 1.0)


def _environment_fallback() -> str:
    """``production``/``test``/``dev`` аз ``DJANGO_SETTINGS_MODULE``.

    Бе ин ҳамаи ҳодисаҳо дар як халта меафтоданд ва хатои dev аз хатои
    production фарқ намекард.
    """
    module = os.environ.get("DJANGO_SETTINGS_MODULE", "")
    return module.rsplit(".", 1)[-1] or "unknown"


def sentry_options() -> dict[str, Any]:
    """Танзимоти ҳисобшуда — бе таъсири канорӣ, барои тест ва ташхис."""
    return {
        "dsn": _config("SENTRY_DSN"),
        "environment": _config("SENTRY_ENVIRONMENT") or _environment_fallback(),
        "release": _config("SENTRY_RELEASE") or None,
        "traces_sample_rate": _sample_rate(_config("SENTRY_TRACES_SAMPLE_RATE", "0")),
    }


def init_sentry() -> bool:
    """Sentry-ро оғоз мекунад. ``False`` = хомӯш (ва ин ҳолати МУҚАРРАРӢ аст).

    Ҳеҷ гоҳ истисно намепартояд: мушоҳида набояд сабаби наомадани сервис шавад.
    """
    options = sentry_options()
    if not options["dsn"]:
        # Роҳи МУҚАРРАРИИ dev/тест: ҳеҷ огоҳӣ, ҳеҷ садо.
        return False
    if sentry_sdk is None:
        log.warning(
            "sentry_dsn_set_without_sdk",
            extra={"event": "sentry_dsn_set_without_sdk"},
        )
        return False
    try:
        if sentry_sdk.is_initialized():
            return True
        from sentry_sdk.integrations.celery import CeleryIntegration
        from sentry_sdk.integrations.django import DjangoIntegration
        from sentry_sdk.integrations.logging import LoggingIntegration

        sentry_sdk.init(
            dsn=options["dsn"],
            environment=options["environment"],
            release=options["release"],
            integrations=[
                DjangoIntegration(),
                CeleryIntegration(),
                # ``ERROR`` ҳодиса месозад, ``INFO`` танҳо breadcrumb. Бе ин
                # ҳар ``log.warning`` ҳодисаи алоҳида мешуд ва ҳисоб дар як
                # рӯз пур мегардид — сигнали воқеӣ дар садо гум мешуд.
                LoggingIntegration(level=logging.INFO, event_level=logging.ERROR),
            ],
            # Се сатри зерин ҳастаи қоидаи «ҳеҷ PII» мебошанд.
            send_default_pii=False,
            include_local_variables=False,
            max_request_body_size="never",
            traces_sample_rate=options["traces_sample_rate"],
            before_send=scrub_event,
            before_send_transaction=scrub_event,
            before_breadcrumb=scrub_breadcrumb,
        )
    except Exception:  # pragma: no cover — насби вайрон, версияи номувофиқ
        log.warning("sentry_init_failed", extra={"event": "sentry_init_failed"})
        return False
    log.info(
        "sentry_initialised",
        extra={"event": "sentry_initialised"},
    )
    return True
