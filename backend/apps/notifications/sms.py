"""SMS adapter interface + console implementation.

No real SMS gateway is integrated in Phase 1 (Q-003 is open). The interface is
stable so a Tajik provider can be plugged in later without touching callers.
Never log the full message body / OTP in production.
"""

from __future__ import annotations

import logging
from abc import ABC, abstractmethod

from django.conf import settings
from django.utils.module_loading import import_string

log = logging.getLogger("buildhub.sms")


class SmsAdapter(ABC):
    @abstractmethod
    def send(self, to: str, message: str) -> bool:
        """Send an SMS. Return True on accepted-for-delivery."""


class ConsoleSmsAdapter(SmsAdapter):
    """Dev adapter: logs that an SMS would be sent (without the body)."""

    def send(self, to: str, message: str) -> bool:
        log.info("sms_console", extra={"event": "sms_send", "duration_ms": len(message)})
        if settings.DEBUG:
            # Only in DEBUG do we print the body, to aid local testing.
            print(f"[SMS -> {to}] {message}")
        return True


def get_sms_adapter() -> SmsAdapter:
    return import_string(settings.SMS_ADAPTER)()
