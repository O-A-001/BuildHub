"""Barrel-и task-ҳои апп-и ``integrations``.

Celery task-ҳоро бо ``autodiscover_tasks`` аз ``<app>/tasks.py`` меёбад.
Ҳамон қарордоди ``models.py``: ҳар домен файли ХУДРО дорад ва ин ҷо танҳо
реэкспорт меравад, то ном (``apps.integrations.tasks_webhook.<name>``) устувор
монад ҳатто агар модули дохилӣ ҷойивазкунӣ шавад — вагарна ҳар кӯчонидани файл
``CELERY_BEAT_SCHEDULE``-ро хомӯшона мешикаст.

ДИҚҚАТ: реэкспорт номи task-ро ИВАЗ НАМЕКУНАД. Task-ҳо бо ``name=`` -и ошкор
эълон шудаанд (``apps.integrations.tasks_webhook.deliver_webhook``) ва маҳз
ҳамин ном дар ``CELERY_BEAT_SCHEDULE`` ва дар ``tests/test_celery_task_registry``
меистад. Вазифаи ин барел танҳо он аст, ки import-и ``tasks.py`` модули
``tasks_webhook``-ро БОР кунад — вагарна worker task-ро намебинад ва
``KeyError`` медиҳад (маҳз доми ``process_crm_import``).

Калидҳои API ҳеҷ кори фонӣ надоранд — аз ин рӯ ин ҷо танҳо webhook ҳаст.
"""

from __future__ import annotations

from .tasks_webhook import deliver_webhook, purge_webhook_deliveries, sweep_webhook_retries

__all__ = ["deliver_webhook", "purge_webhook_deliveries", "sweep_webhook_retries"]
