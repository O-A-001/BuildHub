"""Барели моделҳои warehouse (Phase 6).

Ҳамон қоидаи `apps/construction/models.py`: Django моделро танҳо вақте
мебинад, ки модули он ҳангоми боркунии app import шавад. Ҳар мавҷ файли
`models_*.py`-и худро дорад ва сатри import-и худро ин ҷо илова мекунад.

`models_catalog_links` (MaterialSupplier) ҚАСДАН ИН ҶО НЕСТ — он ба
`procurement.Supplier`-и мавҷи W2 вобаста аст; ниг. docstring-и он файл.
"""

from .models_catalog import *  # noqa: F403
