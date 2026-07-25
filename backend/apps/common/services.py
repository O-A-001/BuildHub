"""Service-layer conventions: ServiceResult and transaction helpers.

Domain logic lives in service functions (apps/<domain>/services.py). They raise
``AppError`` subclasses on failure and return domain objects / ``ServiceResult``
on success. Views stay thin (06-api/api-principles, ADR-001 layering).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Generic, TypeVar

from django.db import transaction

T = TypeVar("T")


@dataclass
class ServiceResult(Generic[T]):
    value: T | None = None
    created: bool = False
    meta: dict[str, Any] = field(default_factory=dict)


def atomic():
    """Explicit atomic block for multi-step services (provisioning, accept...)."""
    return transaction.atomic()


def on_commit(func) -> None:
    """Run side effects (notifications, events) only after the tx commits."""
    transaction.on_commit(func)
