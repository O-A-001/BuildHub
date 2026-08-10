"""Реестри Celery-и модули workforce (Phase 8).

*** ЧАРО ИН ФАЙЛ ҲАТМИСТ (доми Phase 3/5/6/7) ***

``celery.autodiscover_tasks()`` дар ҳар app ТАНҲО модули ``tasks``-ро import
мекунад. Вазифаҳои воқеӣ дар ``tasks_*.py`` зиндагӣ мекунанд — бе re-export
дар ин ҷо worker онҳоро НАМЕБИНАД ва job абадан дар навбат мемонад.
"""
