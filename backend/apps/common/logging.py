"""Structured JSON logging with request/tenant correlation.

PII (passwords, OTPs, tokens, TOTP secrets, raw invitation tokens) must never be
logged. Callers are responsible for not passing such values; this formatter also
avoids serialising unknown record attributes verbatim.
"""

from __future__ import annotations

import datetime as dt
import json
import logging

from .context import get_current_context

#: Рӯйхати САФЕДи майдонҳои `extra`. Ҳар калиди дигар умуман serialize
#: НАМЕШАВАД — ин аз ниқобкунӣ қавитар аст, зеро калиди НАВи номаълум бе
#: тағйири ҳамин сатр ҳеҷ гоҳ ба лог намебарояд.
#:
#: Чор калиди охир (Phase 18.5) барои сатри ДАСТРАСӢ илова шуданд, ки
#: `RequestIDMiddleware` месозад. Ҳамаашон камкардинал ва бе PII мебошанд:
#: `route` ҚОЛАБи URL аст (`api/v1/companies/<uuid:pk>/`), на роҳи хом бо
#: идентификатор ва query — маҳз барои ҳамин он ҷои `path`-ро гирифт.
_SAFE_EXTRA_KEYS = (
    "event",
    "company_id",
    "user_id",
    "task_id",
    "retries",
    "duration_ms",
    "method",
    "route",
    "status_code",
)


class RequestContextFilter(logging.Filter):
    """Attach tenant/request correlation ids to every log record."""

    def filter(self, record: logging.LogRecord) -> bool:
        ctx = get_current_context()
        record.request_id = getattr(record, "request_id", None) or (ctx.request_id if ctx else None)
        record.company_id = getattr(record, "company_id", None) or (ctx.company_id if ctx else None)
        record.user_id = getattr(record, "user_id", None) or (ctx.user_id if ctx else None)
        return True


class QueryStringScrubber(logging.Filter):
    """Аз сатрҳои access-и ASGI query string-ро мебарорад.

    *** МАСЪАЛАИ ВОҚЕӢ ***

    Логгери access-и uvicorn роҳро бо query-и ПУРРА чоп мекунад::

        WebSocket /ws/notifications/?token=eyJhbGciOi… [accepted]

    Роҳи `?token=` дар WebSocket баста шуд ва пайвастшавӣ акнун `403`
    мегирад — вале худи ТОКЕН ба ҳар ҳол ба лог меафтад ва он барои REST
    ҳанӯз кор мекунад. Яъне як хондани лог = сессияи корӣ.

    Ҳамон вектор бо `?ticket=` низ ҳаст: тикет якдафъаина аст, вале дар
    тирезаи то истифода лог онро дорад.

    nginx ин доми ҳамонро дар қабати худ аллакай мебандад (`$bh_path` —
    роҳ БЕ query), вале логи ASGI ҷараёни ҶУДОст ва ҳимояи он то ин ҷо
    вуҷуд надошт.

    *** ЧАРО `record.args`, НА МАТНИ ТАЙЁР ***

    uvicorn паёмро бо `%s` месозад ва роҳ дар `record.args` меистад. Тоза
    кардани матни тайёр маънои дубора формат кардани сатри бегонаро дошт;
    ин ҷо танҳо аргумент иваз мешавад ва формат даст намехӯрад.

    Query ПУРРА бурида мешавад, на танҳо калидҳои маълум: рӯйхати сафед дар
    лог ҳамеша аз рӯйхати сиёҳ бехатартар аст — параметри нави сирдор
    фардо бе ҳеҷ огоҳӣ пайдо мешавад.
    """

    #: Ҷои query дар аргумент — танҳо аломати аввал муҳим аст.
    _MARK = "?"

    def filter(self, record: logging.LogRecord) -> bool:
        args = record.args
        if not isinstance(args, tuple):
            return True
        cleaned = tuple(
            item.split(self._MARK, 1)[0]
            if isinstance(item, str) and self._MARK in item and item.startswith("/")
            else item
            for item in args
        )
        if cleaned != args:
            record.args = cleaned
        return True


class JsonLogFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "ts": dt.datetime.fromtimestamp(record.created, tz=dt.UTC).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "request_id": getattr(record, "request_id", None),
            "company_id": getattr(record, "company_id", None),
            "user_id": getattr(record, "user_id", None),
        }
        for key in _SAFE_EXTRA_KEYS:
            if hasattr(record, key):
                payload[key] = getattr(record, key)
        if record.exc_info:
            payload["exc"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False, default=str)
