"""Реестри Celery-и модули workforce (Phase 8).

*** ЧАРО ИН ФАЙЛ ҲАТМИСТ (доми Phase 3/5/6/7) ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаҳои воқеӣ дар ``tasks_*.py`` зиндагӣ мекунанд — бе re-export
дар ин ҷо worker онҳоро НАМЕБИНАД ва job абадан дар навбат мемонад.

Номи пурраи ҳар вазифа ``apps.workforce.tasks.<name>`` аст (дар худи
``@shared_task(name=...)`` собит шудааст), бинобар ин ҷадвали beat ва
``tests/test_celery_task_registry.py`` ҳамон як номро мебинанд.
"""

from .tasks_maintenance import (
    detect_missing_checkouts,
    detect_worker_absences,
    notify_expiring_certifications,
    notify_expiring_worker_documents,
    notify_pending_timesheet_approvals,
    refresh_worker_availability,
)

__all__ = [
    "detect_missing_checkouts",
    "detect_worker_absences",
    "notify_expiring_certifications",
    "notify_expiring_worker_documents",
    "notify_pending_timesheet_approvals",
    "refresh_worker_availability",
]
