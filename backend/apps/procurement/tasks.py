"""Реестри Celery-и ин app (Phase 6).

*** ЧАРО ИН ФАЙЛ ҲАТМИСТ (доми Phase 3/5) ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаҳои воқеӣ дар ``tasks_*.py`` зиндагӣ мекунанд — бе re-export
дар ин ҷо worker ҳеҷ якеро НАМЕБИНАД: ``apply_async`` кор мекунад, вале job
абадӣ дар навбат мемонад. Ҳар task-и нав ин ҷо re-export шавад.
"""

from apps.procurement.tasks_maintenance import (
    mark_overdue_purchase_orders,
    notify_expected_deliveries,
    notify_pending_procurement_approvals,
)

__all__ = [
    "mark_overdue_purchase_orders",
    "notify_expected_deliveries",
    "notify_pending_procurement_approvals",
]
