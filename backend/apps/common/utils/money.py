"""Money value helper — Decimal, currency-aware, never float.

Phase 1 has no finance models, but company base_currency and future payment
modules rely on this being the single, consistent money primitive
(05-data/invariants.md: money = Decimal, reversal-only ledger).
"""

from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Union

Number = Union[int, str, Decimal]

SUPPORTED_CURRENCIES = ("TJS", "USD")
_CENTS = Decimal("0.01")


def to_money(value: Number) -> Decimal:
    """Quantize a value to 2 decimal places using bankers-safe HALF_UP."""
    return Decimal(str(value)).quantize(_CENTS, rounding=ROUND_HALF_UP)


@dataclass(frozen=True)
class Money:
    amount: Decimal
    currency: str

    def __post_init__(self) -> None:
        if self.currency not in SUPPORTED_CURRENCIES:
            raise ValueError(f"Unsupported currency: {self.currency}")
        object.__setattr__(self, "amount", to_money(self.amount))

    def _assert_same_currency(self, other: Money) -> None:
        if self.currency != other.currency:
            raise ValueError("currency_mismatch")

    def add(self, other: Money) -> Money:
        self._assert_same_currency(other)
        return Money(self.amount + other.amount, self.currency)

    def subtract(self, other: Money) -> Money:
        self._assert_same_currency(other)
        return Money(self.amount - other.amount, self.currency)

    def __str__(self) -> str:
        return f"{self.amount} {self.currency}"
