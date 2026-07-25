"""Secure token generation and hashing.

Raw tokens (invitation tokens, OTP codes) are returned to the caller exactly
once and only their hash is ever persisted. Hashing uses SHA-256; tokens carry
enough entropy (>=32 bytes) that a fast hash is acceptable here — we are not
hashing low-entropy secrets (passwords use Argon2 via Django).
"""

from __future__ import annotations

import hashlib
import hmac
import secrets


def generate_token(nbytes: int = 32) -> str:
    """URL-safe random token with >= ``nbytes`` bytes of entropy."""
    return secrets.token_urlsafe(nbytes)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def verify_token(token: str, token_hash: str) -> bool:
    return hmac.compare_digest(hash_token(token), token_hash or "")


def generate_numeric_code(length: int = 6) -> str:
    """Numeric OTP code, zero-padded, cryptographically random."""
    upper = 10**length
    return str(secrets.randbelow(upper)).zfill(length)
