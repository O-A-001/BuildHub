"""Barrel-и моделҳои app-и workforce (Phase 8).

Ҳамон қарордоди ``apps/procurement/models.py`` (Phase 6): Django моделро
танҳо вақте мебинад, ки модули он ҳангоми бор шудани app import шавад. Ҳар
мавҷи Phase 8 файли ``models_<домен>.py``-и худро дорад ва сатри import-и
худро ин ҷо илова мекунад.
"""

from .models_assignment import *  # noqa: F403
from .models_attendance import *  # noqa: F403
from .models_org import *  # noqa: F403
from .models_qualification import *  # noqa: F403
from .models_safety import *  # noqa: F403
from .models_time import *  # noqa: F403
from .models_worker import *  # noqa: F403
