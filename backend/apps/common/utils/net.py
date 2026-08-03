"""IP-и клиент — қиматест, ки КЛИЕНТ онро ҷаъл карда НАМЕТАВОНАД.

*** ЧАРО ИН МОДУЛ ҲАСТ ***
Ҳадди суръат, антиспам ва audit ҳама аз рӯи IP кор мекунанд. Агар IP аз
элементи ЧАПТАРИНи ``X-Forwarded-For`` гирифта шавад, ҳар бот танҳо бо як
сарлавҳаи оддӣ сатили (bucket) навро мегирад ва ҳамаи он ҳадҳо бемаъно
мешаванд — смоки Phase 4 маҳз ҳаминро ошкор кард: пас аз ``429`` як дархост бо
``X-Forwarded-For: 203.0.113.x`` боз ``200`` мегирифт.

*** ТОПОЛОГИЯ ***
Занҷир ин аст: браузер → nginx → backend. nginx сарлавҳаро ИЛОВА мекунад
(``proxy_add_x_forwarded_for``), яъне:

    X-Forwarded-For: <ҳар чизе ки клиент навишт>, <IP-и ВОҚЕИИ клиент>

Клиент танҳо ба ЧАП илова карда метавонад; элементи ОХИРИНро худи nginx
менависад. Бинобар ин ҳамеша элементи ОХИРИН гирифта мешавад, на аввалин.
``X-Real-IP`` (nginx онро бо ``$remote_addr`` ИВАЗ мекунад) фолбэки дуюм аст,
ва ``REMOTE_ADDR`` — сеюм.

Бе ``TRUSTED_PROXY`` ҳеҷ сарлавҳа умуман хонда намешавад: дар он ҳолат ҳеҷ
proxy-и эътимоднок вуҷуд надорад ва ҳар сарлавҳа ҷаълист.
"""

from __future__ import annotations

from typing import Any

from django.conf import settings

__all__ = ["client_ip"]


def client_ip(request: Any) -> str:
    """IP-и клиенти ҷаълнашаванда ё сатри холӣ."""
    if request is None:
        return ""
    meta = getattr(request, "META", None) or {}

    if getattr(settings, "TRUSTED_PROXY", False):
        forwarded = str(meta.get("HTTP_X_FORWARDED_FOR") or "")
        parts = [part.strip() for part in forwarded.split(",") if part.strip()]
        if parts:
            # ОХИРИН — маҳз онро proxy-и мо илова кардааст.
            return parts[-1]
        real_ip = str(meta.get("HTTP_X_REAL_IP") or "").strip()
        if real_ip:
            return real_ip

    return str(meta.get("REMOTE_ADDR") or "")
