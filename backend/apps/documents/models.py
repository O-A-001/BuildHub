"""Barrel-и моделҳои app-и documents (Phase 13 — маркази ҳуҷҷат).

Ҳамон қарордоди ``apps/executive/models.py`` ва ``apps/portal/models.py``:
Django моделро танҳо вақте мебинад, ки модули он ҳангоми бор шудани app import
шавад. Ҳар мавҷи Phase 13 файли ``models_<домен>.py``-и худро месозад ва сатри
import-и худро МАҲЗ ҲАМИН ҶО илова мекунад — то ягон модел аз
``makemigrations`` берун намонад.

ДИҚҚАТ: ``registry.py`` дар ин ҷо НЕСТ ва набояд бошад — он ҷадвал нест, балки
модули коди ТАВСИФӢ аст (ниг. docstring-и он). Ҳамон қарори
``executive/kpi_registry.py``.
"""

from __future__ import annotations

from .models_approval import ApprovalDelegation
from .models_index import DocumentIndexEntry

__all__ = ["ApprovalDelegation", "DocumentIndexEntry"]
