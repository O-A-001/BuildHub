"""Барели моделҳои warehouse (Phase 6).

Ҳамон қоидаи `apps/construction/models.py`: Django моделро танҳо вақте
мебинад, ки модули он ҳангоми боркунии app import шавад. Ҳар мавҷ файли
`models_*.py`-и худро дорад ва сатри import-и худро ин ҷо илова мекунад.

`models_catalog_links` (MaterialSupplier) дар W2 фаъол шуд — вобастагии он
(`procurement.Supplier`) акнун мавҷуд аст ва мигратсияи 0002 онро дар бар
мегирад.
"""

from .models_catalog import *  # noqa: F403
from .models_catalog_links import *  # noqa: F403
from .models_issues import *  # noqa: F403
from .models_receiving import *  # noqa: F403
from .models_stock import *  # noqa: F403
