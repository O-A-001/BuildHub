"""Имзои HMAC-и таҳвили webhook (Phase 12, §W1-B).

*** ЧАРО TIMESTAMP ДАР ХУДИ ИМЗО ***

Имзои ``hmac(secret, body)`` мизоҷро аз ҶАЪЛ ҳимоя мекунад, вале аз ТАКРОР не.
Ҳар кас, ки як бор паёми имзошударо дид (proxy, log-и мизоҷ, WAF), метавонад
онро пас аз як сол айнан такрор фиристад — ва имзо ҳамоно дуруст мешавад.
Барои webhook ин на назариявист: паёми ``invoice.paid`` бо такрор метавонад дар
системаи мизоҷ ду маротиба коркард шавад.

Бинобар ин объекти имзошаванда ``f"{timestamp}.{body}"`` аст, ва мизоҷ ду
чизро месанҷад: имзо дуруст бошад ВА ``abs(now - timestamp) <= 300``. Худи
``timestamp`` дар сарлавҳаи ҷудо меравад — вагарна мизоҷ маҷбур мешуд онро аз
JSON гирад ва ин имзоро ба сохти payload вобаста мекард.

Ҳамон қарордоди Stripe/GitHub; префикси ``v1=`` қасдан аст, то алгоритми
ояндаро (``v2=``) бе шикастани мизоҷони мавҷуда илова кардан мумкин бошад.

*** ЧАРО ``verify_signature`` ДАР КОДИ СЕРВЕРИ МО ***

Мо худамон webhook қабул намекунем, пас дар назари аввал ин функсия зиёдатист.
Вале ду сабаби ошкор дорад:

* **ҳуҷҷат** — мизоҷон маҳз ҳамин 10 сатрро нусхабардорӣ мекунанд; агар он
  дар код набошад, ҳар мизоҷ нусхаи худро менависад ва нисфи онҳо
  ``compare_digest``-ро фаромӯш мекунад (муқоисаи ``==`` ба ҳамлаи вақт кушода
  аст);
* **тест** — тести таҳвил имзоро бо ҲАМИН функсия месанҷад, на бо такрори
  формулаи худ. Вагарна тест ва код як хатогиро дошта метавонистанд.

``SIGNATURE_HEADER`` айнан ҳамон сатрест, ки ``apps/subscriptions/
billing_providers.py`` истифода мебарад — қарордоди ягона дар тамоми маҳсулот.
"""

from __future__ import annotations

import hashlib
import hmac
import time
from typing import Final

__all__ = [
    "DEFAULT_TOLERANCE_SECONDS",
    "DELIVERY_HEADER",
    "EVENT_HEADER",
    "SIGNATURE_HEADER",
    "SIGNATURE_VERSION",
    "TIMESTAMP_HEADER",
    "build_headers",
    "compute_signature",
    "signing_payload",
    "verify_signature",
]

#: Сарлавҳаҳо. Номҳо СОБИТанд ва дар ҳуҷҷати оммавӣ чоп мешаванд.
EVENT_HEADER: Final = "X-BuildHub-Event"
DELIVERY_HEADER: Final = "X-BuildHub-Delivery"
TIMESTAMP_HEADER: Final = "X-BuildHub-Timestamp"
SIGNATURE_HEADER: Final = "X-BuildHub-Signature"

#: Версияи схемаи имзо — ниг. docstring-и модул.
SIGNATURE_VERSION: Final = "v1"

#: Тирезаи қабули мизоҷ (сония). Дар ин ҷо ИҶРО намешавад — мо имзо
#: мегузорем, на месанҷем — вале қимат ҳамин ҷост, то ҳуҷҷат ва
#: ``verify_signature``-и намунавӣ як рақамро гӯянд.
DEFAULT_TOLERANCE_SECONDS: Final = 300

#: Content-Type-и ҳамаи таҳвилҳо.
CONTENT_TYPE: Final = "application/json"


def signing_payload(timestamp: int, raw_body: bytes) -> bytes:
    """Объекти имзошаванда: ``b"<timestamp>." + raw_body``.

    ``raw_body`` маҳз БАЙТҲОи фиристодашаванда аст, на dict-и Python: ҳар
    сериализатсияи такрорӣ (тартиби калидҳо, фосила) имзоро мешиканад.
    """
    return f"{int(timestamp)}.".encode("ascii") + raw_body


def compute_signature(secret: str, *, timestamp: int, raw_body: bytes) -> str:
    """``v1=<hex>`` — қимати сарлавҳаи ``X-BuildHub-Signature``."""
    digest = hmac.new(
        secret.encode("utf-8"),
        signing_payload(timestamp, raw_body),
        hashlib.sha256,
    ).hexdigest()
    return f"{SIGNATURE_VERSION}={digest}"


def build_headers(
    *,
    secret: str,
    event_code: str,
    delivery_id: str,
    raw_body: bytes,
    timestamp: int | None = None,
    extra: dict[str, str] | None = None,
) -> dict[str, str]:
    """Ҳамаи сарлавҳаҳои як таҳвил.

    ``extra`` (``headers_extra``-и endpoint) АВВАЛ гузошта мешавад ва баъд
    сарлавҳаҳои МО рӯи он менишинанд. Ин тартиб қасдан аст: мизоҷ набояд
    битавонад бо ``headers_extra`` имзо ё ``X-BuildHub-Event``-ро иваз кунад.
    """
    moment = int(time.time()) if timestamp is None else int(timestamp)
    headers: dict[str, str] = {str(k): str(v) for k, v in (extra or {}).items()}
    headers.update(
        {
            "Content-Type": CONTENT_TYPE,
            EVENT_HEADER: event_code,
            DELIVERY_HEADER: str(delivery_id),
            TIMESTAMP_HEADER: str(moment),
            SIGNATURE_HEADER: compute_signature(secret, timestamp=moment, raw_body=raw_body),
        }
    )
    return headers


def verify_signature(
    secret: str,
    *,
    raw_body: bytes,
    timestamp: str | int,
    signature: str,
    tolerance_seconds: int = DEFAULT_TOLERANCE_SECONDS,
    now: int | None = None,
) -> bool:
    """Намунаи расмии тасдиқ дар тарафи МИЗОҶ.

    Се санҷиш ва ҳар се ҳатмист:

    1. ``timestamp`` рақам бошад;
    2. ``abs(now - timestamp) <= tolerance_seconds`` — бе он такрори бегона
       (replay) абадӣ эътибор дорад;
    3. муқоиса бо ``hmac.compare_digest`` — вақти доимӣ.

    ``tolerance_seconds <= 0`` санҷиши вақтро ХОМӮШ мекунад ва танҳо барои
    тестҳои детерминистӣ аст; дар код набояд истифода шавад.
    """
    try:
        moment = int(timestamp)
    except (TypeError, ValueError):
        return False

    if tolerance_seconds > 0:
        current = int(time.time()) if now is None else int(now)
        if abs(current - moment) > tolerance_seconds:
            return False

    expected = compute_signature(secret, timestamp=moment, raw_body=raw_body)
    return hmac.compare_digest(expected, str(signature or ""))
