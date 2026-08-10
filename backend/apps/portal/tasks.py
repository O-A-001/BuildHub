"""Реестри Celery-и модули portal (Phase 9).

*** ЧАРО ИН ФАЙЛ ҲАТМИСТ (доми Phase 3/5/6/7/8) ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаҳои воқеӣ дар ``tasks_*.py`` зиндагӣ мекунанд — бе re-export
дар ин ҷо worker онҳоро НАМЕБИНАД ва job абадан дар навбат мемонад.

Номи пурраи ҳар вазифа ``apps.portal.tasks.<name>`` аст (дар худи
``@shared_task(name=...)`` собит шудааст), то ҷадвали beat ва
``tests/test_celery_task_registry.py`` ҳамон як номро бинанд.
"""

from __future__ import annotations

from .tasks_reminders import mark_overdue_installments, notify_installments_due_soon

__all__: list[str] = [
    "mark_overdue_installments",
    "notify_installments_due_soon",
]
