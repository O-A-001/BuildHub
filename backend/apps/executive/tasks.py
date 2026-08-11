"""Реестри Celery-и модули executive (Phase 10).

*** ЧАРО ИН ФАЙЛ ҲОЗИР ХОЛӢ АСТ, ВАЛЕ ВУҶУД ДОРАД ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаҳои воқеӣ дар ``tasks_*.py`` зиндагӣ мекунанд — бе re-export
дар ин ҷо worker онҳоро НАМЕБИНАД ва job абадан дар навбат мемонад (доми
``process_crm_import``-и Phase 3, ки дар stack-и зинда рух дод).

Мавҷи W0 ҳеҷ вазифаи фонӣ надорад: он ҳанӯз ҳеҷ чиз ҳисоб намекунад. Файл
аз ҳозир мавҷуд аст, то мавҷи ояндаи snapshot/alert танҳо як сатри import
илова кунад ва барои autodiscovery чизе «эҷод» накунад.

Номи пурраи ҳар вазифаи оянда ``apps.executive.tasks.<name>`` мешавад (дар
худи ``@shared_task(name=...)`` собит), то ҷадвали beat ва
``tests/test_celery_task_registry.py`` ҳамон як номро бинанд.
"""

from __future__ import annotations

__all__: list[str] = []
