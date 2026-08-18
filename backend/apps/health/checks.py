"""Ченкунии ВОҚЕИИ вобастагиҳо — база, кэш, broker, worker, анбор.

*** ЧАРО ИН ФАЙЛ ҶУДО АЗ ``views.py`` ***

Ду хонандаи гуногун доранд ва ду қоидаи гуногун:

* ``/api/v1/health/ready/`` — probe-и Kubernetes. Бояд ТЕЗ бошад ва танҳо
  ба вобастагиҳое такя кунад, ки БЕ онҳо дархости оддӣ умуман кор
  намекунад. Ҳар ченкунии сусти иловагӣ дар ин ҷо маънои аз ротация
  баровардани pod-и солимро дорад.
* ``/api/v1/platform/operations/health/`` — панели ОПЕРАТОР. Ин ҷо ӯ ҳақ
  дорад интизор шавад ва бояд ҳама чизро бубинад: worker-ҳо, анбор, ва
  ҳатто он ки чанд миллисония лозим шуд.

*** ҚОИДАИ АСОСӢ: ҲЕҶ ВАЪДАИ ДУРӮҒ ***

Ҳар ченкунӣ маънои ДАҚИҚи худро дар ``detail`` менависад ва ҳеҷ яке
«система солим аст» намегӯяд:

* ``broker`` — «ба URL-и broker пайваст шудан мумкин аст». Ин НАМЕГӮЯД, ки
  worker кор мекунад ё навбат холӣ аст.
* ``celery_workers`` — «чанд worker дар ``timeout`` сония ба ping ҷавоб
  дод». Ин ягона ченкунии ВОҚЕИИ зинда будани worker аст. Агар ҷавоб нашуд,
  натиҷа ``ok=False`` бо ``detail="ҳеҷ worker ҷавоб надод"`` — на «Celery
  хомӯш аст», зеро сабаб метавонад суст будани шабака бошад.
* ``storage`` — вақте ``FILE_STORAGE_BACKEND != "s3"``, ченкунии шабакавӣ
  умуман НЕСТ ва ин ошкоро навишта мешавад (``detail="backend=local"``),
  вагарна ``ok=True``-и он ҳамчун «MinIO кор мекунад» хонда мешуд.

*** ЧАРО ``storage`` ВА ``celery_workers`` ДАР ГЕЙТИ ``ready`` НЕСТАНД ***

Онҳо ба хизматрасонии дархости HTTP ҳатмӣ нестанд. Агар MinIO меафтод ва
``ready`` 503 медод, Kubernetes ҲАМАИ pod-ҳои web-ро аз ротация мебаровард
ва хатои қисман (боркунии файл кор намекунад) ба хомӯшии ПУРРАИ сайт табдил
меёфт. Ҳамон мантиқ барои worker: сайт бе worker хонда мешавад.

Барои он ки ин қарор пинҳон намонад, ҷавоб рӯйхати ``required``-ро ОШКОРО
дар бар мегирад — хонанда мебинад, ки кадом ченкунӣ статусро муайян мекунад
ва кадом не.
"""

from __future__ import annotations

import time
from typing import Any, Final

from django.conf import settings
from django.core.cache import cache
from django.db import connections
from django.utils import timezone

__all__ = [
    "GATING_CHECKS",
    "check_broker",
    "check_cache",
    "check_database",
    "check_storage",
    "deep_status",
    "ping_workers",
    "readiness",
]

#: Ченкунӣ, ки статуси ``/health/ready/``-ро муайян мекунанд. Ҳар се барои
#: коркарди як дархости оддии API ҳатмӣ мебошанд: база — маълумот, кэш —
#: сессия ва throttle, broker — ҳар view-и навишт, ки ``.delay()`` мезанад.
GATING_CHECKS: Final[tuple[str, ...]] = ("database", "cache", "broker")

#: Мӯҳлати пайвасти broker (сония). Кӯтоҳ қасдан: probe набояд аз рӯи
#: ``timeout``-и пешфарзи kubelet дертар шавад.
BROKER_TIMEOUT_SECONDS: Final = 2.0

#: Мӯҳлати ping-и worker (сония) — танҳо дар роҳи оператор.
WORKER_PING_TIMEOUT_SECONDS: Final = 2.0


def _result(ok: bool, detail: str, started: float) -> dict[str, Any]:
    """Шакли ЯГОНАИ натиҷа: ``ok`` + маънои ошкор + вақти воқеӣ."""
    return {
        "ok": bool(ok),
        "detail": detail,
        "latency_ms": round((time.monotonic() - started) * 1000, 2),
    }


def check_database() -> dict[str, Any]:
    """``SELECT 1`` дар пайвасти пешфарз."""
    started = time.monotonic()
    try:
        with connections["default"].cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return _result(True, "SELECT 1 иҷро шуд", started)
    except Exception as exc:
        return _result(False, f"{type(exc).__name__}", started)


def check_cache() -> dict[str, Any]:
    """Навишт-хониши воқеӣ, на танҳо пайваст.

    ``cache.set`` дар backend-и вайрон метавонад хомӯшона муваффақ шавад;
    танҳо хондани ҳамон қимат исботи кор мекунад.
    """
    started = time.monotonic()
    try:
        cache.set("_health", "1", 5)
        ok = cache.get("_health") == "1"
        return _result(ok, "навишт-хонӣ иҷро шуд" if ok else "қимат баргашт наомад", started)
    except Exception as exc:
        return _result(False, f"{type(exc).__name__}", started)


def check_broker() -> dict[str, Any]:
    """Пайвасти ВОҚЕӢ ба ``CELERY_BROKER_URL``.

    ``max_retries=0`` ҳатмист: ``ensure_connection``-и пешфарз то бист бор
    такрор мекунад ва probe даҳҳо сония меистод — маҳз он чи probe набояд
    кунад.

    Ин НАМЕГӮЯД, ки worker зинда аст (ниг. ``ping_workers``).
    """
    started = time.monotonic()
    try:
        from kombu import Connection

        url = getattr(settings, "CELERY_BROKER_URL", "") or ""
        if not url:
            return _result(False, "CELERY_BROKER_URL холист", started)
        with Connection(url, connect_timeout=BROKER_TIMEOUT_SECONDS) as connection:
            connection.ensure_connection(max_retries=0, timeout=BROKER_TIMEOUT_SECONDS)
        return _result(True, "пайваст ба broker кушода шуд", started)
    except Exception as exc:
        return _result(False, f"{type(exc).__name__}", started)


def check_storage() -> dict[str, Any]:
    """``head_bucket`` дар S3/MinIO — ё эълони ошкори «backend маҳаллӣ аст».

    ``head_bucket`` интихоб шуд, на ``list_objects``: он арзонтарин амалест,
    ки ҲАМ пайваст, ҲАМ дурустии калид ва ҲАМ мавҷудияти bucket-ро месанҷад.
    """
    started = time.monotonic()
    backend = getattr(settings, "FILE_STORAGE_BACKEND", "local")
    if backend != "s3":
        # Ҳеҷ ченкунии шабакавӣ иҷро НАШУД — ва ин ошкоро навишта мешавад.
        return _result(True, f"backend={backend} (ченкунии шабакавӣ иҷро нашуд)", started)
    try:
        import boto3

        client = boto3.client(
            "s3",
            endpoint_url=settings.AWS_S3_ENDPOINT_URL,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION_NAME,
            use_ssl=settings.AWS_S3_USE_SSL,
        )
        client.head_bucket(Bucket=settings.AWS_STORAGE_BUCKET_NAME)
        return _result(True, f"head_bucket={settings.AWS_STORAGE_BUCKET_NAME}", started)
    except Exception as exc:
        return _result(False, f"{type(exc).__name__}", started)


def ping_workers(timeout: float = WORKER_PING_TIMEOUT_SECONDS) -> dict[str, Any]:
    """``app.control.ping`` — ягона исботи ЗИНДА будани worker.

    ``health_check_task``-и мавҷуда барои ин кор НАМЕШАВАД: он вазифаи оддист
    ва барои гирифтани натиҷа ба навбат мондан, интизории иҷро ва хондани
    result backend лозим меомад — яъне probe метавонист дақиқаҳо биистад ва
    ҳар даъват як сатри партови навбат месохт.

    ``worker_count == 0`` маънои «дар ``timeout`` сония ҳеҷ кас ҷавоб надод»
    -ро дорад ва на бештар аз он.
    """
    started = time.monotonic()
    try:
        from config.celery import app

        replies = app.control.ping(timeout=timeout) or []
        names = sorted(name for reply in replies for name in reply)
        return {
            **_result(bool(names), f"{len(names)} worker ҷавоб дод", started),
            "worker_count": len(names),
            "workers": names,
            "timeout_seconds": timeout,
        }
    except Exception as exc:
        return {
            **_result(False, f"{type(exc).__name__}", started),
            "worker_count": 0,
            "workers": [],
            "timeout_seconds": timeout,
        }


def readiness() -> dict[str, Any]:
    """Ҷавоби ``/health/ready/``.

    ``checks`` қасдан ``{ном: bool}`` мемонад — қарордоди мавҷуда, ки
    probe-ҳо ва тести ``test_errors_and_health`` ба он такя мекунанд.
    Тафсилот (вақт, синфи хато) дар калиди ҶУДОи ``details`` меравад, то
    иловашавии он ҳеҷ хонандаи кӯҳнаро нашиканад.
    """
    raw = {
        "database": check_database(),
        "cache": check_cache(),
        "broker": check_broker(),
    }
    advisory = {"storage": check_storage()}
    ok = all(raw[name]["ok"] for name in GATING_CHECKS)
    return {
        "status": "ready" if ok else "degraded",
        "checks": {name: result["ok"] for name, result in raw.items()},
        "details": raw,
        "advisory": {name: result["ok"] for name, result in advisory.items()},
        "advisory_details": advisory,
        "required": list(GATING_CHECKS),
        "checked_at": timezone.now(),
    }


def deep_status(*, ping_timeout: float = WORKER_PING_TIMEOUT_SECONDS) -> dict[str, Any]:
    """Ҷавоби панели оператор — ҳамаи ченкуниҳо, аз ҷумла ping-и worker.

    ``status`` ин ҷо аз ҲАМАИ ченкуниҳо ҳисоб мешавад (аз ҷумла worker ва
    анбор), зеро савол дигар аст: на «оё ин pod дархост қабул кунад?», балки
    «оё платформа пурра кор мекунад?».
    """
    checks = {
        "database": check_database(),
        "cache": check_cache(),
        "broker": check_broker(),
        "storage": check_storage(),
        "celery_workers": ping_workers(ping_timeout),
    }
    ok = all(result["ok"] for result in checks.values())
    return {
        "status": "healthy" if ok else "degraded",
        "checks": checks,
        "degraded": sorted(name for name, result in checks.items() if not result["ok"]),
        "checked_at": timezone.now(),
    }
