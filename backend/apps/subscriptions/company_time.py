"""Re-export: мантиқи воқеӣ дар ``apps/common/company_time.py`` аст.

*** ЧАРО ФАЙЛ БОҚӢ МОНД ***

``company_localdate`` аз рӯзи Phase 11 дар ин ҷо буд ва аз ``tasks_billing``,
аз ``tests/test_saas_billing.py`` ва аз эзоҳҳои ``platform_admin`` бо ҳамин
роҳ (``apps.subscriptions.company_time``) хонда мешавад. Дар Phase 14 модул ба
``apps/common`` кӯчид (соатҳои хомӯшии огоҳинома ба ҳамон минтақаи вақт ниёз
доранд — ниг. docstring-и он ҷо), вале роҳи КӮҲНА ҳамчун re-export нигоҳ дошта
шуд: ҳеҷ истифодабарандаи мавҷуда тағйир додан лозим нест ва — муҳимтараш —
ЯГОН нусхаи дуюми мантиқ пайдо намешавад.

**Ин ҷо ҳеҷ гоҳ мантиқ илова накунед.** Ҳар функсияи нави вақти ширкат ба
``apps/common/company_time.py`` меравад ва танҳо ба ин рӯйхат илова мешавад.
"""

from __future__ import annotations

from apps.common.company_time import (
    company_day_bounds,
    company_localdate,
    company_localtime,
    company_timezone,
)

__all__ = [
    "company_day_bounds",
    "company_localdate",
    "company_localtime",
    "company_timezone",
]
