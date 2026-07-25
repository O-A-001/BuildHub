"""Symmetric encryption for TOTP secrets at rest (Fernet).

The Fernet key is derived from ``settings.TOTP_ENCRYPTION_KEY`` via SHA-256 so
any string configured in the environment yields a valid 32-byte key. In
production this MUST be a strong, secret value.
"""

from __future__ import annotations

import base64
import hashlib

from cryptography.fernet import Fernet
from django.conf import settings


def _fernet() -> Fernet:
    digest = hashlib.sha256(settings.TOTP_ENCRYPTION_KEY.encode("utf-8")).digest()
    key = base64.urlsafe_b64encode(digest)
    return Fernet(key)


def encrypt_secret(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode("utf-8")).decode("ascii")


def decrypt_secret(token: str) -> str:
    return _fernet().decrypt(token.encode("ascii")).decode("utf-8")
