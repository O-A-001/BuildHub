"""Ҳамон ЯГОНА нуқтае, ки ``apps.authentication`` ба ин апп мурочиат мекунад.

*** ЧАРО МОДУЛИ ҶУДОГОНА, НА IMPORT-и МУСТАҚИМ ***

``CompanyJWTAuthentication`` дар ҳар дархости API кор мекунад ва набояд ба
апп-и платформа вобастагии сахт дошта бошад: агар рӯзе ``apps.platform_admin``
аз ``INSTALLED_APPS`` бароварда шавад (масалан дар деплойи «танҳо tenant»),
тамоми аутентификатсия бо ``ImportError`` меафтод. Ин модул сарҳади борик
аст: auth-backend ФАҚАТ ҳамин ду функсияро мешиносад ва import-ро дар дохили
метод, бо коркарди набудани апп, иҷро мекунад.

Илова бар ин — ҳамаи мантиқ (сессия зинда аст? read-only? амали манъшуда?)
дар ҳамин апп мемонад. Агент-и соҳиби ``apps/authentication`` ҳамагӣ панҷ
сатр мебинад ва ҳеҷ қоидаи платформаро дар файли худ нигоҳ намедорад.
"""

from __future__ import annotations

from .constants import CLAIM_IMPERSONATED, CLAIM_SUPPORT_SESSION_ID

__all__ = ["CLAIM_IMPERSONATED", "CLAIM_SUPPORT_SESSION_ID", "verify_support_session"]


def verify_support_session(request, claims):
    """Дарвозаи токени сессияи дастгирӣ.

    Мепартояд:

    * ``impersonation_session_expired`` (401) — сессия баста ё мӯҳлат гузашт;
    * ``impersonation_read_only`` (403) — навиштан дар сессияи танҳо-хониш;
    * ``support_session_restricted`` (403) — амали ҳатман манъшуда.
    """
    from .services_support import verify_support_session as _verify

    return _verify(request, claims)
