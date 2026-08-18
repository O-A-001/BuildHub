"""Task-ҳои даврии app-и ``public_site`` (Phase 4.12).

Ин файл маҳз ``tasks.py`` ном дорад, зеро autodiscovery-и Celery ТАНҲО ҳамин
номро мебинад. Task-и дар модули дигар эълоншуда ба registry-и worker
намерасад ва job абадӣ дар навбат мемонад — маҳз ҳамин камбудӣ дар
``tests/test_celery_task_registry.py`` баста шудааст.

Худи мантиқ ин ҷо НЕСТ: task танҳо ``services_content.run_scheduled_transitions``
-ро даъват мекунад, то нашри ҷадвалбандӣшуда АЙНАН ҳамон қоидаҳои
``publish_page``-ро гузарад. Роҳи дуюми нашр вуҷуд надорад.
"""

from __future__ import annotations

import logging
from typing import Any

from celery import shared_task

log = logging.getLogger("buildhub.public_site")


@shared_task(name="apps.public_site.tasks.run_content_schedule")
def run_content_schedule() -> dict[str, Any]:
    """Гузаришҳои ҷадвалбандӣшудаи мазмун (publish/unpublish).

    Идемпотент: ``publish_at``/``unpublish_at`` пас аз иҷро пок мешаванд ва
    сатр бо ``select_for_update`` қулф мегардад, бинобар ин ду worker-и
    ҳамзамон як саҳифаро ду бор коркард намекунанд.
    """
    from apps.public_site import services_content

    result = services_content.run_scheduled_transitions()
    if result["published"] or result["unpublished"] or result["skipped"]:
        log.info(
            "public_content_schedule_run",
            extra={"event": "content_schedule_run", **result},
        )
    return result


@shared_task(name="apps.public_site.tasks.recheck_pending_domains")
def recheck_pending_domains() -> dict[str, Any]:
    """Такрорсанҷии худкори DNS/TLS-и доменҳо.

    【ЧАРО ин task лозим аст】Сабти DNS дарҳол паҳн намешавад: TTL-и зона
    метавонад соатҳо бошад. Бе такрорсанҷӣ корбар сабтро дуруст мегузошт,
    тугмаро зер мекард, «Ноком» мегирифт ва бармегашт — то худаш дар ёд
    дошта бошад, ки баъд аз як соат боз кӯшиш кунад. Ҳоло платформа худаш
    мебинад, ки сабт пайдо шуд.

    【Ҳудуди кор】Дар ҳар иҷро ҳадди аксар ``AUTO_RECHECK_BATCH`` сатр коркард
    мешавад ва танҳо онҳое, ки аз ҳама дертар санҷида шудаанд. Домене, ки
    ``AUTO_RECHECK_MAX_ATTEMPTS`` бор ноком шудааст (корбар DNS-ро танзим
    накард ва домейнро партофт), дигар пурсиш тавлид намекунад — вале тугмаи
    ДАСТИИ «Тасдиқ» барои он ҳамеша кор мекунад ва ҳисобакро сифр мекунад.

    【ЧАРО ҳолати ``active`` поён бурда намешавад】Ниг. ``_apply_check_outcome``:
    як нокомии гузарои DNS (timeout-и як resolver) набояд сайти зиндаро
    хомӯш кунад. Барои домени ``verified``/``active`` танҳо мушоҳида — TLS ва
    вақт — нав мешавад.
    """
    from django.db.models import F, Q

    from apps.public_site import dns_check, services
    from apps.public_site.models import CompanyDomain

    rows = list(
        CompanyDomain.objects.filter(
            Q(
                status__in=(CompanyDomain.Status.PENDING, CompanyDomain.Status.FAILED),
                check_attempts__lt=dns_check.AUTO_RECHECK_MAX_ATTEMPTS,
            )
            | Q(status__in=(CompanyDomain.Status.VERIFIED, CompanyDomain.Status.ACTIVE))
        )
        # Роҳи ``path`` ҳеҷ DNS надорад — санҷидани он пурсиши бекора мебуд.
        .exclude(domain_type=CompanyDomain.DomainType.PATH)
        # NULL аввал: домене, ки ҳеҷ гоҳ санҷида нашудааст, аз ҳама таъҷилист.
        .order_by(F("last_checked_at").asc(nulls_first=True))[: dns_check.AUTO_RECHECK_BATCH]
    )
    result = {"checked": 0, "verified": 0, "failed": 0}
    for row in rows:
        # Хатои як домен набояд қатори боқимондаро қатъ кунад: як зонаи
        # шикаста тамоми такрорсанҷиро аз кор мемонд.
        try:
            services.recheck_domain(row)
        except Exception:
            log.warning("domain_recheck_failed", extra={"domain": row.domain}, exc_info=True)
            continue
        result["checked"] += 1
        if row.failure_reason:
            result["failed"] += 1
        else:
            result["verified"] += 1
    if result["checked"]:
        log.info("public_domain_recheck_run", extra={"event": "domain_recheck_run", **result})
    return result
