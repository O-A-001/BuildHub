"""Муҳофиз: `visibility_timeout` бояд аз ДАРОЗТАРИН таъхири мо зиёд бошад.

*** КАМБУДИИ ВОҚЕӢ, КИ ИН ТЕСТ МЕБАНДАД ***

Redis дар Celery навбати ҳақиқӣ нест. Паём ба worker дода мешавад ва то
омадани `ack` дар ZSET-и `unacked` мемонад. Агар дар давоми
`visibility_timeout` `ack` наояд, kombu (`restore_visible`) паёмро «гумшуда»
ҳисоб карда, онро аз нав НАМОЁН мекунад — НУСХАИ ДУЮМИ ҳамон вазифа иҷро
мешавад.

Дар ин лоиҳа ҳамаи шартҳо ҷамъ буданд:
  * `CELERY_TASK_ACKS_LATE = True` — `ack` танҳо ПАС АЗ иҷро меояд;
  * вазифаи бо `countdown` таъхиршуда фавран ба worker дода мешавад ва то
    вақташ дар хотираи ӯ мехобад — тамоми ин муддат `unacked` аст;
  * `broker_transport_options` УМУМАН эълон нашуда буд, яъне
    `visibility_timeout` пешфарзи kombu-и **3600с** буд;
  * вале ҷадвалҳои backoff то **21600с** мераванд.

Натиҷа дар стеки зинда: 33 UUID-и `deliver_webhook` бо фарқи маҳз 3600–3700с
такрор шуданд. Idempotency (`_lock()`) такрори НАВИШТро мебандад, вале
дархости HTTP-и берунӣ БЕРУН аз транзаксия меравад — яъне endpoint-и мизоҷ
метавонист ду POST-и ҳақиқӣ бигирад.

*** ЧАРО ҲАДДҲО АЗ ХУДИ МОДУЛҲО ГИРИФТА МЕШАВАНД ***

Рақами сахтнавишта ин тестро ба ҳуҷҷат табдил медод. `max()`-и ҷадвалҳои
ВОҚЕӢ маънои онро дорад, ки илова кардани backoff-и дарозтар (масалан 48 соат)
ин ҷоро СУРХ мекунад — маҳз он лаҳза, ки хатар бармегардад.
"""

from __future__ import annotations

import pytest
from django.conf import settings

from apps.integrations.tasks_webhook import BACKOFF_SCHEDULE as WEBHOOK_BACKOFF
from apps.notifications.services_delivery import BACKOFF_SCHEDULE as DELIVERY_BACKOFF

pytestmark = pytest.mark.security


#: Дарозтарин таъхире, ки паёми `unacked` метавонад дошта бошад.
LONGEST_BACKOFF = max(max(WEBHOOK_BACKOFF), max(DELIVERY_BACKOFF))


def test_visibility_timeout_is_declared_in_settings():
    """Бе эълон қимат пешфарзи хомӯши kombu (3600с) мемонад."""
    options = getattr(settings, "CELERY_BROKER_TRANSPORT_OPTIONS", None)
    assert isinstance(options, dict), (
        "CELERY_BROKER_TRANSPORT_OPTIONS is not declared; kombu then falls back to "
        "visibility_timeout=3600 and every task delayed longer than an hour runs twice."
    )
    assert "visibility_timeout" in options, options


def test_visibility_timeout_exceeds_every_backoff_step():
    """Ҳадди kombu бояд аз ҳар қадами ҳар ҷадвали backoff БАЛАНДТАР бошад.

    Ин ягона тест аст, ки ҳангоми илова шудани backoff-и дарозтар меафтад.
    """
    timeout = settings.CELERY_BROKER_TRANSPORT_OPTIONS["visibility_timeout"]
    assert timeout > LONGEST_BACKOFF, (
        f"visibility_timeout={timeout}s is not greater than the longest backoff step "
        f"({LONGEST_BACKOFF}s). Any retry scheduled beyond the timeout is redelivered "
        "while the first copy is still pending — the task runs twice."
    )


def test_celery_app_actually_picks_the_option_up():
    """Эълон дар settings кофӣ нест — `app.conf` манбаи ҲАҚИҚИИ kombu аст.

    `config/celery.py` бо `config_from_object(..., namespace="CELERY")` кор
    мекунад. Агар касе номро иваз кунад (масалан `CELERY_BROKER_TRANSPORT_
    OPTIONS` -> `BROKER_TRANSPORT_OPTIONS`), settings дуруст менамуд ва worker
    ҳамон пешфарзи 3600-ро мегирифт — хомӯшона.
    """
    from config.celery import app

    assert (
        app.conf.broker_transport_options.get("visibility_timeout")
        == (settings.CELERY_BROKER_TRANSPORT_OPTIONS["visibility_timeout"])
    ), app.conf.broker_transport_options


def test_late_acks_are_still_on():
    """Асоси мантиқи боло: бе `acks_late` паём фавран `ack` мешуд ва ин
    муҳофиз бемаъно мебуд. Агар касе онро хомӯш кунад, ин ҷо бояд дида шавад."""
    assert settings.CELERY_TASK_ACKS_LATE is True
    assert settings.CELERY_TASK_REJECT_ON_WORKER_LOST is True
