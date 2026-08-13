"""Дарвозаи дастрасии API-и берунӣ — feature-и ``api_access`` (Phase 11.23, §25).

*** ҲОЛАТИ ВОҚЕӢ: КАЛИДҲОИ API ДАР ИН ФАЗА СОХТА НАШУДАНД ***

§25 ошкоро мегӯяд, ки «системаи калони developer platform» аз доира БЕРУН
аст. Дар кодбаза ҳеҷ модели ``ApiKey``, ҳеҷ роҳи ``/api-keys/`` ва ҳеҷ
қабати аутентификатсияи бо калид вуҷуд НАДОРАД — ва ин мавҷ онҳоро НАМЕСОЗАД.
Сохтани нимкораи он аз насохтан бадтар мебуд: калиди API дари доимии дастрасӣ
аст ва он ротатсия, доира (scope), маҳдудияти IP ва журнали ҷудо мехоҳад.

Пас ин модул чист? Ду чиз:

1. **Дарвозаи ТАЙЁР.** Вақте ки модели калид меояд, ягона сатри лозимӣ дар
   роҳи сохтани он ``require_api_access(company)`` мешавад. Дарвоза ҳозир
   навишта ва ҳозир тест шудааст — яъне ҳеҷ кас онро дар шитоби мавҷи оянда
   «баъдтар» намемонад. Ҳамон қарори ``permissions_saas.RequiresFeature``,
   ки низ пеш аз васлшавӣ навишта шуда буд.
2. **Ҷои ЯГОНАИ ҷавоб ба савол «оё ин ширкат ҳақи API дорад?»**. Бе он ҳар
   даъваткунанда ``has_feature(company, "api_access")``-и худро менавишт ва
   ду ҷои гуногун ду ҷавоби гуногун медоданд (яке обунаи ғайрифаъолро
   мебинад, дигаре — не).

*** ЧАРО ИН БО ҲИСОБКУНАКИ ДАРХОСТ ЯК ҶО НЕСТ ***

``middleware_usage`` ба саволи «чанд дархост шуд?» ҷавоб медиҳад ва он ба
ҳамаи дархостҳои муштарӣ (браузер, мобил, интеграция) дахл дорад. Feature-и
``api_access`` бошад дар бораи ДАСТРАСИИ БЕРУНӢ бо калид аст — маҳдуд кардани
браузери худи муштарӣ бо он маънои «мизи кориро хомӯш кун»-ро медод. Ду
савол, ду модул.
"""

from __future__ import annotations

from apps.common import exceptions as err

from . import services_entitlements as entitlements
from .feature_registry import Feature
from .limit_registry import Limit

__all__ = [
    "api_access_state",
    "has_api_access",
    "require_api_access",
]


def has_api_access(company) -> bool:
    """Оё плани ҶОРИИ ширкат дастрасии API-и берунӣ медиҳад.

    Обунаи ғайрифаъол (мӯҳлат гузашта, боздошта, бекор) ``False`` медиҳад —
    ин мантиқи ``services_entitlements.has_feature`` аст ва ин ҷо такрор
    НАМЕШАВАД.
    """
    return entitlements.has_feature(company, Feature.API_ACCESS)


def require_api_access(company) -> None:
    """Дарвозаи САХТ → ``feature_not_available`` (403) бо ``upgrade_required``.

    Ин функсия маҳз дар роҳи СОХТАНИ калиди API даъват шавад (вақте ки он
    модел пайдо шавад), на дар роҳи ҳар дархости API: дархости муштарӣ бо
    токени муқаррарии мизи корӣ ба ``api_access`` рабт надорад.
    """
    entitlements.require_feature(company, Feature.API_ACCESS)


def api_access_state(company) -> dict:
    """Ҳолати дастрасии API барои UI: имконият + ҳадди дархост + истифода.

    Се рақам дар ЯК ҷавоб, то саҳифаи «Интегратсия» се дархост нафиристад ва
    ҳолати ним-боршуда нишон надиҳад (ҳамон қарори ``SubscriptionSerializer``).
    ``limit = None`` маънои БЕМАҲДУДИЯТ дорад — ниг. ``get_limit``.
    """
    enabled = has_api_access(company)
    return {
        "enabled": enabled,
        "feature": Feature.API_ACCESS,
        "limit": entitlements.get_limit(company, Limit.API_REQUESTS_MONTH),
        "used": entitlements.get_usage(company, Limit.API_REQUESTS_MONTH),
        "upgrade_required": not enabled,
    }


def guard_api_key_creation(company) -> None:
    """Alias-и маъноӣ барои ҷои ВАСЛШАВИИ оянда.

    Номи ``require_api_access`` техникист; номи ин функсия НИЯТро мегӯяд ва
    ҳангоми пайдо шудани модели калид ``grep``-и «куҷо дарвоза лозим аст?»
    маҳз ба ҳамин ҷо мерасад. Ҳарду як кор мекунанд ва дуюм ҳеҷ мантиқи
    иловагӣ надорад — вагарна ду ҳақиқат пайдо мешуд.
    """
    require_api_access(company)


#: Хатои интизории ``require_api_access`` — барои тест ва барои ҳуҷҷат.
API_ACCESS_ERROR = err.FeatureNotAvailable
