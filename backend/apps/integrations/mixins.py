"""Mixin-ҳои сарҳади БЕРУНӢ (Phase 12, §W0-A)."""

from __future__ import annotations

from typing import Any

from apps.common.throttling import RATE_LIMIT_STATE_ATTR

__all__ = ["RateLimitHeadersMixin"]


class RateLimitHeadersMixin:
    """Сарлавҳаҳои ``RateLimit-Limit`` / ``-Remaining`` / ``-Reset``.

    *** ЧАРО ИН MIXIN УМУМАН ЛОЗИМ АСТ ***

    Мизоҷи ОДАМ ҳангоми ``429`` метавонад саҳифаро аз нав кушояд. Мизоҷи
    МОШИНӢ чунин имкон надорад: агар ба ӯ гуфта нашавад, ки то ҳад чанд
    дархост мондааст, вай ҳамеша то худи ``429`` меравад ва баъд ба ҳалқаи
    retry меафтад. Ҳамин се сарлавҳа ба интегратсия имкон медиҳанд, ки суръати
    худро ПЕШАКӢ танзим кунад.

    *** ЧАРО ДАР ``finalize_response``, НА ДАР THROTTLE ***

    DRF объекти throttle-ро дар ``check_throttles`` месозад ва пас аз бозгашт
    мепартояд — ҳеҷ қабати дигар ба ҳолати сатил дастрасӣ надорад. Аз ин рӯ
    ``ApiKeyScopedRateThrottle`` ҳолатро ба ХУДИ ``request`` мечаспонад
    (``RATE_LIMIT_STATE_ATTR``) ва ин ҷо он хонда мешавад. Ҳолати набуда хатои
    нест: он маънои «ин дархост умуман throttle надошт»-ро дорад ва сарлавҳа
    гузошта намешавад.

    Номҳо аз draft-и IETF ``RateLimit`` гирифта шудаанд (``RateLimit-Limit``,
    ``RateLimit-Remaining``, ``RateLimit-Reset``) — ҳамон номҳое, ки Stripe ва
    GitHub истифода мебаранд, то мизоҷ парсери тайёрро кор фармояд.
    """

    def finalize_response(self, request, response, *args: Any, **kwargs: Any):
        response = super().finalize_response(request, response, *args, **kwargs)  # type: ignore[misc]
        state = getattr(request, RATE_LIMIT_STATE_ATTR, None)
        if isinstance(state, dict):
            response["RateLimit-Limit"] = str(state.get("limit", ""))
            response["RateLimit-Remaining"] = str(state.get("remaining", ""))
            response["RateLimit-Reset"] = str(state.get("reset", ""))
        return response
