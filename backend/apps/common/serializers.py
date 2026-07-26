"""Reusable serializer fields."""

from __future__ import annotations

from rest_framework import serializers


class TenantPrimaryKeyRelatedField(serializers.PrimaryKeyRelatedField):
    """A PK related field scoped to ``request.company``.

    A foreign key id belonging to another tenant simply isn't in the queryset,
    so it fails validation (400) instead of leaking existence — no cross-tenant
    reference can be created.
    """

    def __init__(self, model, **kwargs):
        self._model = model
        kwargs.setdefault("queryset", model._default_manager.none())
        super().__init__(**kwargs)

    def get_queryset(self):
        request = self.context.get("request")
        company = getattr(request, "company", None) if request else None
        manager = self._model.objects
        if company is not None and hasattr(manager, "for_company"):
            return manager.for_company(company)
        return manager.all()
