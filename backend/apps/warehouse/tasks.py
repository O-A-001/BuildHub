"""Реестри Celery-и ин app (Phase 6).

*** ЧАРО ИН ФАЙЛ ҲАТМИСТ (доми Phase 3/5) ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаҳои воқеӣ дар ``tasks_*.py`` зиндагӣ мекунанд — бе re-export
дар ин ҷо worker ҳеҷ якеро НАМЕБИНАД: ``apply_async`` кор мекунад, вале job
абадӣ дар навбат мемонад. Ҳар task-и нав ин ҷо re-export шавад.
"""

from apps.warehouse.tasks_maintenance import (
    notify_expiring_batches,
    notify_low_stock,
)

__all__ = [
    "notify_expiring_batches",
    "notify_low_stock",
]
