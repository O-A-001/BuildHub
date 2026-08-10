"""Barrel-и моделҳои app-и portal (Phase 9 — портали муштарӣ).

*** ҲОЛО ҚАСДАН ХОЛӢ ***

Ин мавҷ (W0) танҳо пойдевор аст: реестрҳои муштарак (иҷозат, хато,
рақамгузорӣ, рӯйдод) ва дарвозаи амниятӣ. Моделҳои домен (``CustomerProfile``,
``CustomerContract``, ``InstallmentPlan`` ва ғ.) дар мавҷҳои минбаъда меоянд.

Ҳамон қарордоди ``apps/procurement/models.py`` ва ``apps/workforce/models.py``:
Django моделро танҳо вақте мебинад, ки модули он ҳангоми бор шудани app
import шавад. Ҳар мавҷи Phase 9 файли ``models_<домен>.py``-и худро месозад ва
сатри import-и худро МАҲЗ ҲАМИН ҶО илова мекунад — то ягон модел аз
``makemigrations`` берун намонад.

Эзоҳи меъморӣ (аудити қабулшуда): ``CustomerProfile`` ба ``crm.CRMContact``
робитаи ``OneToOne`` мегирад ва PII-и муштарӣ (ном, телефон, email, суроға)
дар CRM мемонад — дар portal ТАКРОР НАМЕШАВАД.
"""

from __future__ import annotations

__all__: list[str] = []
