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
