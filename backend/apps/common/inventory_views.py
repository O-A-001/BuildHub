"""Shared viewset behaviour for tenant-owned, versioned inventory entities.

Provides company scoping (via ``TenantScopedViewSetMixin``), automatic
``created_by``/``updated_by`` stamping, optimistic-lock enforcement on update
(``expected_version``/``row_version`` in the payload), ``row_version`` bump, and
consistent audit events. Archive/restore/destroy stay on the concrete viewsets
because they depend on per-model status fields.
"""

from __future__ import annotations

from rest_framework.response import Response

from apps.audit import services as audit

from . import exceptions as err
from .mixins import TenantScopedViewSetMixin
from .utils import safe_json


class InventoryViewSetMixin(TenantScopedViewSetMixin):
    #: audit/entity slug, e.g. "project" -> emits "project.created" / "project.updated"
    audit_entity: str = "entity"
    #: serializer used to render create/update responses (falls back to write serializer)
    detail_serializer_class = None

    def _render(self, instance):
        cls = self.detail_serializer_class or self.get_serializer_class()
        return cls(instance, context=self.get_serializer_context()).data

    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        self.perform_create(write)
        data = self._render(write.instance)
        return Response(data, status=201, headers=self.get_success_headers(data))

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        write = self.get_serializer(instance, data=request.data, partial=partial)
        write.is_valid(raise_exception=True)
        self.perform_update(write)
        return Response(self._render(write.instance))

    def _model_fields(self) -> set[str]:
        return {f.name for f in self.queryset.model._meta.get_fields()}

    def _actor_kwargs(self, *, creating: bool) -> dict:
        fields = self._model_fields()
        kwargs: dict = {}
        if "updated_by" in fields:
            kwargs["updated_by"] = self.request.user
        if creating and "created_by" in fields:
            kwargs["created_by"] = self.request.user
        return kwargs

    def _record(self, action: str, instance, *, old=None, new=None, severity="info", reason=""):
        audit.record(
            f"{self.audit_entity}.{action}",
            company=self.request.company,
            actor=self.request.user,
            membership=self.request.membership,
            entity_type=self.audit_entity,
            entity_id=instance.pk,
            entity_label=str(instance)[:255],
            old_values=old,
            new_values=new,
            reason=reason,
            severity=severity,
            request=self.request,
        )

    def check_optimistic_version(self, instance) -> None:
        raw = self.request.data.get("expected_version", self.request.data.get("row_version"))
        if raw in (None, ""):
            return
        try:
            expected = int(raw)
        except (TypeError, ValueError):
            return
        if expected != instance.row_version:
            raise err.StaleVersion(
                entity_type=self.audit_entity,
                entity_id=instance.pk,
                expected=expected,
                current=instance.row_version,
            )

    def perform_create(self, serializer):
        instance = serializer.save(
            company=self.request.company, **self._actor_kwargs(creating=True)
        )
        self._record("created", instance, new=safe_json(serializer.data), severity="notice")

    def perform_update(self, serializer):
        instance = serializer.instance
        self.check_optimistic_version(instance)
        before = self.get_serializer(instance).data
        kwargs = self._actor_kwargs(creating=False)
        kwargs["row_version"] = instance.row_version + 1
        updated = serializer.save(**kwargs)
        self._record("updated", updated, old=safe_json(before), new=safe_json(serializer.data))
