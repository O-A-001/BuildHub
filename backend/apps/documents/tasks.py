"""Реестри Celery-и модули documents (Phase 13).

*** ЧАРО ИН ФАЙЛ ҲАТМИСТ (доми Phase 3/5/6/7/8/9/10) ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаи воқеӣ дар ``tasks_index.py`` зиндагӣ мекунад — бе re-export
дар ин ҷо worker онро НАМЕБИНАД ва job абадан дар навбат мемонад (доми
``process_crm_import``-и Phase 3, ки дар stack-и зинда рух дод).

Номи пурраи вазифа ``apps.documents.tasks.rebuild_document_index`` аст (дар
худи ``@shared_task(name=...)`` собит шудааст), то ҷадвали beat ва
``tests/test_celery_task_registry.py`` ҳамон як номро бинанд.
"""

from __future__ import annotations

from .tasks_index import rebuild_document_index

__all__: list[str] = ["rebuild_document_index"]
