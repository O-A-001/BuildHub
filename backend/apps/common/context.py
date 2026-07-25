"""
Request-scoped tenant context.

Uses ``contextvars`` so the context is async-safe and isolated per task/request.
The context MUST be cleared at the end of each request (done by
``TenantMiddleware``) and set explicitly inside Celery tasks — never rely on a
leaked value.

Source of truth: 04-architecture/data-isolation.md.
"""

from __future__ import annotations

import contextlib
import contextvars
from collections.abc import Iterator
from dataclasses import dataclass


@dataclass(frozen=True)
class TenantContext:
    company_id: str | None = None
    membership_id: str | None = None
    user_id: str | None = None
    branch_id: str | None = None
    request_id: str | None = None
    source: str = "unknown"  # header | subdomain | authenticated | task | system


_current: contextvars.ContextVar[TenantContext | None] = contextvars.ContextVar(
    "buildhub_tenant_context", default=None
)


def set_current_context(ctx: TenantContext | None) -> contextvars.Token:
    return _current.set(ctx)


def reset_current_context(token: contextvars.Token) -> None:
    _current.reset(token)


def clear_current_context() -> None:
    _current.set(None)


def get_current_context() -> TenantContext | None:
    return _current.get()


def get_current_company_id() -> str | None:
    ctx = _current.get()
    return ctx.company_id if ctx else None


def get_current_user_id() -> str | None:
    ctx = _current.get()
    return ctx.user_id if ctx else None


def get_current_request_id() -> str | None:
    ctx = _current.get()
    return ctx.request_id if ctx else None


@contextlib.contextmanager
def tenant_context(ctx: TenantContext) -> Iterator[TenantContext]:
    """Temporarily bind a tenant context (used by Celery tasks and services)."""
    token = _current.set(ctx)
    try:
        yield ctx
    finally:
        _current.reset(token)
