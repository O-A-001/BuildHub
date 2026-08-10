"""Реестри Celery-и модули молия (Phase 7).

*** ЧАРО ИН ФАЙЛ ҲАТМИСТ (доми Phase 3/5/6) ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаҳои воқеӣ дар ``tasks_*.py`` зиндагӣ мекунанд — бе re-export
дар ин ҷо worker онҳоро НАМЕБИНАД ва job абадан дар навбат мемонад.

Номи пурраи ҳар вазифа ``apps.finance.tasks.<name>`` аст (дар худи
``@shared_task(name=...)`` собит шудааст), бинобар ин ҷадвали beat ва
``tests/test_celery_task_registry.py`` ҳамон як номро мебинанд.
"""

from .tasks_maintenance import (
    notify_budget_thresholds,
    notify_overdue_invoices,
    refresh_finance_analytics,
)

__all__ = [
    "notify_budget_thresholds",
    "notify_overdue_invoices",
    "refresh_finance_analytics",
]
