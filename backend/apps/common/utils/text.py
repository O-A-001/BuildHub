"""Normalization helpers for emails, phones and company slugs."""

from __future__ import annotations

import re
import unicodedata

_NON_DIGIT = re.compile(r"[^\d]")
_TJ_COUNTRY_CODE = "992"
_SLUG_STRIP = re.compile(r"[^a-z0-9]+")


def normalize_email(email: str | None) -> str:
    """Lower-case and trim an email for uniqueness comparisons."""
    if not email:
        return ""
    return email.strip().lower()


def normalize_phone(phone: str | None, default_country_code: str = _TJ_COUNTRY_CODE) -> str:
    """Return an E.164-like phone string (``+<digits>``).

    Best-effort normalization without an external dependency: keep digits, treat
    a leading ``+`` or ``00`` as an international prefix, otherwise assume the
    default country code (Tajikistan +992). Returns "" for empty input.
    """
    if not phone:
        return ""
    raw = phone.strip()
    had_plus = raw.startswith("+")
    if raw.startswith("00"):
        raw = raw[2:]
        had_plus = True
    digits = _NON_DIGIT.sub("", raw)
    if not digits:
        return ""
    if had_plus:
        return "+" + digits
    # National number -> prepend default country code (strip a leading trunk 0).
    if digits.startswith("0"):
        digits = digits.lstrip("0")
    if digits.startswith(default_country_code):
        return "+" + digits
    return "+" + default_country_code + digits


def slugify_company(value: str) -> str:
    """Produce a DNS-safe slug: lowercase ascii, hyphen separated, <=63 chars."""
    ascii_value = (
        unicodedata.normalize("NFKD", value or "").encode("ascii", "ignore").decode("ascii")
    )
    slug = _SLUG_STRIP.sub("-", ascii_value.lower()).strip("-")
    return slug[:63] or "company"
