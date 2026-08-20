"""API-и тахассус (Phase 8.2): касбҳо, малакаҳо, сертификатҳо, талабот.

Ҳамон се қоидаи viewset-ҳои лоиҳа (ниг. ``views_worker``): ҳар action калид
дар ``required_permissions`` дорад ва ``default`` deny-all аст; ҳар mutation
бо ``expected_version`` зери қулф меравад; DELETE = soft-delete бо version.

*** PII ***

``certificate_number`` бе ``workforce.view_sensitive`` маск мешавад (флаги
``pii_visible`` ЯК БОР дар context ҳисоб мешавад). Audit-и сертификат ҲЕҶ ГОҲ
қимати рақамро сабт намекунад — танҳо номи майдонҳои тағйирёфта.
"""

from __future__ import annotations

import datetime as dt
from typing import Any, cast

from django.db import transaction
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status as http_status
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.inventory_views import InventoryViewSetMixin
from apps.common.mixins import AuditContextMixin, ProjectScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.utils import json_safe
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import services_qualification
from .models_qualification import (
    CertificationStatus,
    CertificationType,
    Skill,
    Trade,
    WorkerCertification,
    WorkerSkill,
    WorkforceQualificationRequirement,
)
from .serializers_qualification import (
    CertificationTypeSerializer,
    QualificationRequirementSerializer,
    SkillSerializer,
    TradeSerializer,
    WorkerCertificationSerializer,
    WorkerCertificationWriteSerializer,
    WorkerSkillSerializer,
)
from .serializers_worker import WorkerTransitionSerializer

VIEW_PERMISSION = "workforce.view"
MANAGE_SKILLS_PERMISSION = "workforce.manage_skills"
VERIFY_PERMISSION = "workforce.verify_certification"
SENSITIVE_PERMISSION = "workforce.view_sensitive"

#: Коди «ҳеҷ кас надорад» — action-и фаромӯшшуда пӯшида мемонад.
_PERMISSION_DENY_ALL = "workforce.__unmapped_action__"

_CRUD_PERMISSIONS: dict[str, str] = {
    "list": VIEW_PERMISSION,
    "retrieve": VIEW_PERMISSION,
    "create": MANAGE_SKILLS_PERMISSION,
    "update": MANAGE_SKILLS_PERMISSION,
    "partial_update": MANAGE_SKILLS_PERMISSION,
    "destroy": MANAGE_SKILLS_PERMISSION,
    "default": _PERMISSION_DENY_ALL,
}


class _QualificationCrudViewSet(AuditContextMixin, InventoryViewSetMixin, viewsets.ModelViewSet):
    """CRUD-и умумии 8.2: tenant-scope, version-lock, audit, soft-delete."""

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.WORKFORCE
    required_permissions = _CRUD_PERMISSIONS
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def destroy(self, request, *args, **kwargs):
        expected = self.get_expected_version()
        with transaction.atomic():
            instance = self.locked_instance(expected_version=expected)
            instance.soft_delete(by=request.user)
            self._record("deleted", instance, severity="notice")
        return Response(status=http_status.HTTP_204_NO_CONTENT)


# =============================================================================
# Луғатҳо
# =============================================================================
# *** ЧАРО ``Trade``/``Skill``/``CertificationType`` ДОИРА НАМЕГИРАНД ***
# Ҳар се феҳристи УМУМИШИРКАТӢ мебошанд (касб «бетонрез», малака «кори
# баландӣ», навъи шаҳодатнома «электробехатарӣ») ва майдони ``project``
# надоранд. Маҳдуд кардани онҳо ҳар бригадирро аз сохтани таъинот маҳрум
# мекард ва ҳеҷ маълумоти лоиҳавиро ҳимоя намекард.
class TradeViewSet(_QualificationCrudViewSet):
    queryset = Trade.objects.all()
    serializer_class = TradeSerializer
    audit_entity = "trade"
    filterset_fields: list[str] = []
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]


class SkillViewSet(_QualificationCrudViewSet):
    queryset = Skill.objects.select_related("trade").all()
    serializer_class = SkillSerializer
    audit_entity = "skill"
    filterset_fields = ["trade"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]


class CertificationTypeViewSet(_QualificationCrudViewSet):
    queryset = CertificationType.objects.all()
    serializer_class = CertificationTypeSerializer
    audit_entity = "certification_type"
    filterset_fields = ["requires_expiry"]
    search_fields = ["code", "name"]
    ordering_fields = ["code", "name", "created_at"]
    ordering = ["code"]


# =============================================================================
# Малакаи корманд
# =============================================================================
# Малака ва шаҳодатнома ҷузъи ПАРВАНДАИ КАДРианд — доира намегиранд
# (сабаби пурра дар ``views_worker.py``).
class WorkerSkillViewSet(_QualificationCrudViewSet):
    queryset = WorkerSkill.objects.select_related("worker", "skill").all()
    serializer_class = WorkerSkillSerializer
    audit_entity = "worker_skill"
    filterset_fields = ["worker", "skill", "level", "verified"]
    search_fields: list[str] = []
    ordering_fields = ["level", "created_at"]
    ordering = ["-created_at"]

    def _verification_kwargs(self, serializer, *, instance) -> dict:
        """«Кӣ тасдиқ кард» танҳо аз server меояд, на аз payload-и клиент."""
        if "verified" not in serializer.validated_data:
            return {}
        was_verified = bool(getattr(instance, "verified", False))
        now_verified = serializer.validated_data["verified"]
        if now_verified and not was_verified:
            return {"verified_by": self.request.user, "verified_at": timezone.now()}
        if not now_verified and was_verified:
            return {"verified_by": None, "verified_at": None}
        return {}

    def perform_create(self, serializer):
        instance = serializer.save(
            company=self.request.company,
            **self._actor_kwargs(creating=True),
            **self._verification_kwargs(serializer, instance=None),
        )
        self._record(
            "created",
            instance,
            new={
                "worker": str(instance.worker_id),
                "skill": str(instance.skill_id),
                "level": instance.level,
                "verified": instance.verified,
            },
            severity="notice",
        )

    def perform_update(self, serializer):
        instance = serializer.instance
        kwargs = self._actor_kwargs(creating=False)
        kwargs["row_version"] = instance.row_version + 1
        kwargs.update(self._verification_kwargs(serializer, instance=instance))
        updated = serializer.save(**kwargs)
        self._record(
            "updated",
            updated,
            new={
                "worker": str(updated.worker_id),
                "fields": sorted(serializer.validated_data.keys()),
            },
        )


# =============================================================================
# Сертификати корманд
# =============================================================================
_TRUTHY_STATUS = {choice.value for choice in CertificationStatus}


class WorkerCertificationViewSet(_QualificationCrudViewSet):
    """CRUD + ``verify`` + филтрҳои ``?status=`` ва ``?expiring_within=N``."""

    queryset = WorkerCertification.objects.select_related(
        "worker", "certification_type", "document"
    ).all()
    serializer_class = WorkerCertificationSerializer
    detail_serializer_class = WorkerCertificationSerializer
    audit_entity = services_qualification.ENTITY_CERTIFICATION
    filterset_fields = ["worker", "certification_type", "revoked"]
    search_fields: list[str] = []  # рақами сертификат PII аст — search нест
    ordering_fields = ["issued_date", "expiry_date", "created_at"]
    ordering = ["-created_at"]
    required_permissions = {
        **_CRUD_PERMISSIONS,
        "verify": VERIFY_PERMISSION,
    }

    def get_serializer_class(self):  # type: ignore[override]
        if self.action in {"create", "update", "partial_update"}:
            return WorkerCertificationWriteSerializer
        return WorkerCertificationSerializer

    def get_serializer_context(self):
        context = super().get_serializer_context()
        # Лazy import — ҳамон сабаби permissions_drf: давраи import.
        from apps.permissions.services import authz

        membership = context.get("membership")
        context["pii_visible"] = authz.has_permission(membership, SENSITIVE_PERMISSION)
        return context

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.action != "list":
            return queryset
        params = self.request.query_params if self.request is not None else {}
        wanted = params.get("status") if params else None
        if wanted:
            if wanted not in _TRUTHY_STATUS:
                raise err.ValidationError(
                    "Статуси номаълум.",
                    details={"status": wanted, "allowed": sorted(_TRUTHY_STATUS)},
                )
            # cast: annotate майдони динамикӣ месозад, ки stubs-и model намедонад.
            annotated = cast(Any, services_qualification.annotate_certification_status(queryset))
            queryset = annotated.filter(derived_status=wanted)
        expiring_raw = params.get("expiring_within") if params else None
        if expiring_raw is not None and expiring_raw != "":
            try:
                days = int(expiring_raw)
            except (TypeError, ValueError):
                raise err.ValidationError(
                    "expiring_within бояд адади рӯзҳо бошад.",
                    details={"expiring_within": str(expiring_raw)},
                ) from None
            if days < 0:
                raise err.ValidationError(
                    "expiring_within манфӣ буда наметавонад.",
                    details={"expiring_within": str(expiring_raw)},
                )
            today = timezone.localdate()
            queryset = queryset.filter(
                revoked=False,
                expiry_date__isnull=False,
                expiry_date__gte=today,
                expiry_date__lte=today + dt.timedelta(days=days),
            )
        return queryset

    # --- audit БЕ PII ---------------------------------------------------------
    def perform_create(self, serializer):
        instance = serializer.save(
            company=self.request.company, **self._actor_kwargs(creating=True)
        )
        # Танҳо ID-ҳо ва номи майдонҳо — рақами сертификат ба audit намеравад.
        self._record(
            "created",
            instance,
            new={
                "worker": str(instance.worker_id),
                "certification_type": str(instance.certification_type_id),
                "fields": sorted(serializer.validated_data.keys()),
            },
            severity="notice",
        )

    def perform_update(self, serializer):
        instance = serializer.instance
        kwargs = self._actor_kwargs(creating=False)
        kwargs["row_version"] = instance.row_version + 1
        updated = serializer.save(**kwargs)
        self._record(
            "updated",
            updated,
            new={
                "worker": str(updated.worker_id),
                "fields": sorted(serializer.validated_data.keys()),
            },
        )

    @extend_schema(
        tags=["workforce-qualifications"],
        request=WorkerTransitionSerializer,
        responses=WorkerCertificationSerializer,
    )
    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        payload = WorkerTransitionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        expected = payload.validated_data["expected_version"]
        with transaction.atomic():
            certification = self.locked_instance(expected_version=expected)
            services_qualification.verify_certification(
                certification, membership=request.membership, request=request
            )
        return Response(json_safe(self._render(certification)))


# =============================================================================
# Талаботи тахассусӣ
# =============================================================================
class QualificationRequirementViewSet(ProjectScopedViewSetMixin, _QualificationCrudViewSet):
    #: ``project`` ИХТИЁРӢ аст: талаботи бе лоиҳа қоидаи УМУМИШИРКАТӢ мебошад
    #: («ҳар ҷуфтгар шаҳодатномаи кори баландӣ дошта бошад») ва ба ҳама тааллуқ
    #: дорад — бинобар ин ``nullable``.
    project_scope_field = "project_id"
    project_scope_nullable = True
    queryset = WorkforceQualificationRequirement.objects.select_related(
        "trade",
        "construction_task",
        "project",
        "equipment_category",
        "required_trade",
        "required_certification_type",
        "required_skill",
    ).all()
    serializer_class = QualificationRequirementSerializer
    audit_entity = "qualification_requirement"
    filterset_fields = [
        "scope",
        "trade",
        "construction_task",
        "project",
        "equipment_category",
        "required_trade",
        "required_certification_type",
        "required_skill",
    ]
    search_fields: list[str] = []
    ordering_fields = ["scope", "created_at"]
    ordering = ["-created_at"]
