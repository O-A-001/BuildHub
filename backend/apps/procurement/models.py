"""Barrel-и моделҳои app-и таъминот (Phase 6).

Ҳамон қарордоди ``apps/construction/models.py`` (Phase 5): Django моделро
танҳо вақте мебинад, ки модули он ҳангоми бор шудани app import шавад. Ҳар
мавҷи Phase 6 файли ``models_<домен>.py``-и худро дорад; бе re-export дар ин
ҷо ``makemigrations`` «No changes» мегӯяд ва ҳар тест дар сохтани базаи тест
меафтад. Ҳар мавҷи нав сатри import-и худро илова мекунад.
"""

from .models_foundation import *  # noqa: F403
from .models_orders import *  # noqa: F403
from .models_requests import *  # noqa: F403
from .models_suppliers import *  # noqa: F403
