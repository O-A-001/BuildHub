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
