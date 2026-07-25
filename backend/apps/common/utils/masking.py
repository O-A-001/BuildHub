"""PII / secret masking for audit payloads and logs.

Never persist raw passwords, OTP codes, tokens, TOTP secrets or recovery codes.
``mask_sensitive`` redacts known-sensitive keys (recursively) before a payload
is written to the audit log.
"""

from __future__ import annotations

import json
from typing import Any

SENSITIVE_KEYS = frozenset(
    {
        "password",
        "new_password",
        "old_password",
        "current_password",
        "token",
        "access",
        "refresh",
        "refresh_token",
        "access_token",
        "otp",
        "otp_code",
        "code",
        "code_hash",
        "token_hash",
        "totp_secret",
        "secret",
        "recovery_code",
        "recovery_codes",
        "secret_encrypted",
    }
)

_REDACTED = "***"


def mask_sensitive(value: Any) -> Any:
    if isinstance(value, dict):
        return {
            k: (_REDACTED if k.lower() in SENSITIVE_KEYS else mask_sensitive(v))
            for k, v in value.items()
        }
    if isinstance(value, (list, tuple)):
        return [mask_sensitive(v) for v in value]
    return value


def safe_json(value: Any) -> Any:
    """JSON-serialisable, masked representation suitable for audit old/new values."""
    masked = mask_sensitive(value)
    # Round-trip through json to guarantee serialisability (dates -> str, etc.).
    return json.loads(json.dumps(masked, default=str, ensure_ascii=False))
