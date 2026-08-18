"""Реестри Celery-и апли ``subscriptions`` (Phase 11.31).

*** ЧАРО ИН ФАЙЛ ҲАТМИСТ (доми Phase 3/5/6/7/8/9/10) ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаҳои воқеӣ дар ``tasks_billing.py`` зиндагӣ мекунанд — бе
re-export дар ин ҷо worker онҳоро НАМЕБИНАД: web ``.delay()`` карда метавонад
(ном ба паём меравад), вале worker бо ``KeyError`` рад мекунад ва job абадан
дар навбат мемонад. Маҳз ҳамин камбудӣ бо ``process_crm_import`` дар stack-и
зинда рух дод.

Номи пурраи ҳар вазифа ``apps.subscriptions.tasks.<name>`` аст (дар худи
``@shared_task(name=...)`` собит шудааст), то ҷадвали beat ва
``tests/test_celery_task_registry.py`` ҳамон як номро бинанд.
"""

from __future__ import annotations

from .tasks_billing import (
    capture_usage_snapshots,
    expire_subscriptions,
    expire_trials,
    generate_recurring_invoices,
    notify_invoices_due,
    notify_trials_ending,
    process_past_due,
    reconcile_storage_usage,
)

__all__: list[str] = [
    "capture_usage_snapshots",
    "expire_subscriptions",
    "expire_trials",
    "generate_recurring_invoices",
    "notify_invoices_due",
    "notify_trials_ending",
    "process_past_due",
    "reconcile_storage_usage",
]
