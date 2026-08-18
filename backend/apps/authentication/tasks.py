"""Maintenance tasks for authentication.

*** needs_from_orchestrator (Phase 18.2) ***

``cleanup_expired_refresh_tokens`` сабти ``CELERY_BEAT_SCHEDULE`` НАДОРАД —
``config/settings/**`` берун аз доираи ин кор аст, ва тибқи ҳамон қоидае, ки
дар ``apps/construction/tasks_maintenance.py`` навишта шудааст, сабтҳои beat
ба ОРКЕСТРАТОР тааллуқ доранд. То он даме ки сабти зерин илова нашавад,
``tests/test_celery_task_registry.py::test_every_declared_task_is_reachable``
ҚАСДАН сурх мемонад ва маҳз номи ҳамин task-ро мегӯяд — ин посбон барои
ҳамин навишта шуда буд ва пинҳон кардани он (масалан илова кардан ба
``_TASKS_THAT_RUN_ON_DEMAND``) дурӯғ мебуд: вазифа бо дархост даъват
НАМЕШАВАД, он даврист.

Ба ``CELERY_BEAT_SCHEDULE``-и ``config/settings/base.py`` илова кунед::

    "cleanup-expired-refresh-tokens": {
        "task": "apps.authentication.tasks.cleanup_expired_refresh_tokens",
        # Шабона: ҷадвал бо рӯз меафзояд, на бо дақиқа, ва ҳазфи оммавӣ
        # набояд ба соатҳои сербор афтад.
        "schedule": crontab(minute="20", hour="3"),
        "options": {"queue": "maintenance"},
    },
"""

from __future__ import annotations

import logging
from datetime import timedelta

from celery import shared_task
from django.db.models import Q
from django.utils import timezone

log = logging.getLogger("buildhub.tasks")

#: Андозаи порчаи ҳазфи токенҳо.
#:
#: 【ЧАРО ПОРЧА-ПОРЧА, НА ЯК `DELETE`】``flushexpiredtokens``-и SimpleJWT як
#: ``DELETE``-и бемаҳдуд мезанад. ``BlacklistedToken`` ба ``OutstandingToken``
#: бо ``OneToOneField(on_delete=CASCADE)`` баста аст, бинобар ин коллектори
#: Django ҳамаи сатрҳои вобастаро ПЕШ аз ҳазф ба хотира меғунҷонад ва як
#: транзаксия ҳарду ҷадвалро қулф мекунад. Ченаки базаи dev (2026-08-16):
#: 10 057 сатри ``OutstandingToken`` (5 912 кБ) ва 4 825 сатри
#: ``BlacklistedToken``, ки аз онҳо 5 817 аллакай мӯҳлаташон гузаштааст —
#: яъне аввалин иҷро зиёда аз нисфи ҷадвалро мебарад. Ҷадвал танҳо меафзояд:
#: ҳар ``login``/``refresh`` як сатри нав месозад. Порча ҳам хотираро ва ҳам
#: давомнокии қулфро маҳдуд мекунад.
TOKEN_CLEANUP_BATCH_SIZE = 1_000

#: Мӯҳлати иловагӣ пас аз ``exp``-и токен.
#:
#: 【ЧАРО НА ФАВРАН】Сатр танҳо он вақт бефоида мешавад, ки худи токен дигар
#: қабул нашавад. ``exp``-ро аллакай худи SimpleJWT месанҷад, вале соати
#: сервер ва соати мизоҷ метавонанд каме фарқ кунанд ва ``LEEWAY`` низ вуҷуд
#: дорад. Як рӯзи захира кафолат медиҳад, ки ҳеҷ токени ҲАНӮЗ эътибордор
#: (ва бинобар ин ҳеҷ сабти blacklist-и ҲАНӮЗ зарурӣ) барвақт нест нашавад.
TOKEN_CLEANUP_GRACE = timedelta(days=1)


@shared_task(name="apps.authentication.tasks.cleanup_expired_otp", queue="maintenance")
def cleanup_expired_otp() -> int:
    """Remove day-old OTP challenges that are expired or already consumed."""
    from .models import OTPChallenge

    cutoff = timezone.now() - timedelta(days=1)
    deleted, _ = OTPChallenge.objects.filter(
        Q(created_at__lt=cutoff) & (Q(expires_at__lt=timezone.now()) | Q(consumed_at__isnull=False))
    ).delete()
    return deleted


@shared_task(
    name="apps.authentication.tasks.cleanup_expired_refresh_tokens",
    queue="maintenance",
)
def cleanup_expired_refresh_tokens(batch_size: int | None = None) -> int:
    """Токенҳои refresh-и мӯҳлаташон гузаштаро аз ``token_blacklist`` мебарорад.

    【КАДОМ КАМБУДИРО ИН МЕБАНДАД】``rest_framework_simplejwt.token_blacklist``
    дар ``INSTALLED_APPS`` аст, яъне ҲАР вуруд ва ҳар ``refresh`` як сатри
    ``OutstandingToken`` меофарад, ва ҳар баромад боз як ``BlacklistedToken``.
    Ҳеҷ чиз онҳоро намебардошт: SimpleJWT танҳо фармони ``flushexpiredtokens``
    дорад, ва он фармони management аст — на task-и Celery. Дар натиҷа ҷадвал
    ЯКТАРАФА меафзуд (10 050 сатр дар базаи dev) ва ҳеҷ посбони лоиҳа инро
    намедид: ``test_every_declared_task_is_reachable`` танҳо task-ҳоро
    месанҷад, на фармонҳои management.

    【ЧАРО ҲАЗФ БЕХАТАР АСТ】Сатри ``OutstandingToken`` танҳо барои он вуҷуд
    дорад, ки токени ҲАНӮЗ эътибордорро бекор кардан мумкин бошад. Пас аз
    ``exp`` худи SimpleJWT токенро новобаста аз blacklist рад мекунад, бинобар
    ин сатр дигар ба ҳеҷ қарор таъсир намерасонад. Ҳамин мантиқ дар худи
    ``flushexpiredtokens`` аст; ин ҷо танҳо порча ва мӯҳлати захира илова шуд.

    Бармегардонад: шумораи сатрҳои ``OutstandingToken``-и ҳазфшуда.
    """
    from django.apps import apps as django_apps

    # Барнома метавонад бе ин app кор кунад (``BLACKLIST_AFTER_ROTATION``
    # хомӯш); он гоҳ ҷадвал умуман вуҷуд надорад ва task бояд бесадо, вале
    # ОШКОРО бигзарад, на бо ``ProgrammingError`` афтад.
    if not django_apps.is_installed("rest_framework_simplejwt.token_blacklist"):
        log.info("cleanup_refresh_tokens_skipped", extra={"event": "cleanup_refresh_tokens"})
        return 0

    from rest_framework_simplejwt.token_blacklist.models import OutstandingToken

    cutoff = timezone.now() - TOKEN_CLEANUP_GRACE
    batch = int(batch_size or TOKEN_CLEANUP_BATCH_SIZE)
    expired = OutstandingToken.objects.filter(expires_at__lte=cutoff)

    removed = 0
    while True:
        # ``values_list`` + ``pk__in``: як ``LIMIT``-и оддӣ ба ``delete()``
        # дода намешавад (Django буридани queryset-и ҳазфшавандаро манъ
        # мекунад), бинобар ин порча аз рӯи калид ҷамъ мешавад.
        batch_ids = list(expired.values_list("pk", flat=True)[:batch])
        if not batch_ids:
            break
        deleted, _per_model = OutstandingToken.objects.filter(pk__in=batch_ids).delete()
        removed += len(batch_ids)
        if len(batch_ids) < batch:
            break

    if removed:
        log.info(
            "cleanup_refresh_tokens",
            extra={"event": "cleanup_refresh_tokens", "removed": removed},
        )
    return removed
