"""Реестри Celery-и модули executive (Phase 10).

*** ЧАРО ИН ФАЙЛ ҲАТМИСТ (доми Phase 3/5/6/7/8/9) ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаҳои воқеӣ дар ``tasks_alerts.py`` зиндагӣ мекунанд — бе
re-export дар ин ҷо worker онҳоро НАМЕБИНАД ва job абадан дар навбат мемонад
(доми ``process_crm_import``-и Phase 3, ки дар stack-и зинда рух дод).

Номи пурраи ҳар вазифа ``apps.executive.tasks.<name>`` аст (дар худи
``@shared_task(name=...)`` собит шудааст), то ҷадвали beat ва
``tests/test_celery_task_registry.py`` ҳамон як номро бинанд.
"""

from __future__ import annotations

from .tasks_alerts import evaluate_executive_alert_rules, refresh_project_health
from .tasks_snapshots import refresh_executive_snapshots

__all__: list[str] = [
    "evaluate_executive_alert_rules",
    "refresh_executive_snapshots",
    "refresh_project_health",
]
