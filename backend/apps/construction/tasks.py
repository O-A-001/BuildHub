"""Реестри Celery-и модули сохтмон.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД, ГАРЧАНДЕ ХОЛӢ МЕНАМОЯД ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаҳои воқеӣ дар ``tasks_maintenance.py`` зиндагӣ мекунанд (файл
калон аст ва нӯҳ вазифаро дар бар мегирад), бинобар ин бе ин re-export worker
ҳеҷ якеро НАМЕБИНАД: ``apply_async`` кор мекунад, вале ҳеҷ гоҳ иҷро намешавад
ва job абадӣ дар навбат мемонад.

Маҳз ҳамин камбудӣ дар Phase 3 бо ``tasks_imports``/``tasks_exports`` рух дод
ва job-ҳо дар ҳолати ``processing`` мехобиданд. Тести
``backend/tests/test_celery_task_registry.py`` роҳи боркунии worker-ро тақлид
мекунад ва маҳз ҳаминро месанҷад.
"""

from apps.construction.tasks_maintenance import (
    find_missing_daily_reports,
    mark_missed_milestones,
    mark_overdue_construction_tasks,
    notify_due_tasks,
    notify_overdue_defects,
    notify_pending_document_reviews,
    notify_pending_inspections,
    notify_upcoming_milestones,
    refresh_construction_analytics_cache,
)

__all__ = [
    "find_missing_daily_reports",
    "mark_missed_milestones",
    "mark_overdue_construction_tasks",
    "notify_due_tasks",
    "notify_overdue_defects",
    "notify_pending_document_reviews",
    "notify_pending_inspections",
    "notify_upcoming_milestones",
    "refresh_construction_analytics_cache",
]
