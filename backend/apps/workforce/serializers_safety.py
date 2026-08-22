"""Serializer-ҳои 8.8 (ҳуҷҷатҳо, бехатарӣ, дастрасӣ ба объект).

*** PII: document_number ***

Бе ``workforce.view_sensitive`` (флаги ``pii_visible`` дар context, ки view
ЯК БОР ҳисоб мекунад) рақами ҳуҷҷат ҳамчун ``****XXXX`` маск мешавад — ҳамон
``mask_contact``-и 8.1, то ду татбиқи маскинг пайдо нашавад. Пешфарзи
бехатар: набудани флаг = маск.

*** СТАТУС ***

``status``-и захирашуда (pending/valid/rejected/revoked) аз API навишта
НАМЕШАВАД — танҳо action-ҳои verify/reject/revoke; ``derived_status``
статуси ниҳоии ҳисобшаванда аст (expired/expiring_soon илова мешавад).
"""

from __future__ import annotations

from typing import Any, cast

from rest_framework import serializers

from apps.common import exceptions as err
from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.files.models import FileObject
from apps.projects.models import Project

from .models_qualification import CertificationType
from .models_safety import (
    PPERequirement,
    SafetyInduction,
    SiteAccessRule,
    WorkerDocument,
    WorkerDocumentType,
)
from .models_worker import WorkerProfile
from .services_worker import mask_contact

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]


def _pii_visible(serializer: serializers.Serializer) -> bool:
    return bool(serializer.context.get("pii_visible"))


def _field_value(serializer: serializers.Serializer, attrs: dict, name: str) -> Any:
    if name in attrs:
        return attrs[name]
    return getattr(serializer.instance, name, None)


# =============================================================================
# Навъи ҳуҷҷат
# =============================================================================
class WorkerDocumentTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorkerDocumentType
        fields = [
            "id",
            "code",
            "name",
            "requires_expiry",
            "required_for_site_access",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]

    def validate(self, attrs: dict) -> dict:
        # Дубликати (company, code) -> 409 бо коди устувор, на IntegrityError.
        instance = cast("WorkerDocumentType | None", self.instance)
        company = self.context.get("company")
        code = _field_value(self, attrs, "code")
        if company is not None and code not in (None, ""):
            queryset = WorkerDocumentType.objects.for_company(company).filter(code=code)
            if instance is not None:
                queryset = queryset.exclude(pk=instance.pk)
            if queryset.exists():
                raise err.Conflict(
                    "Навъи ҳуҷҷат бо ин код аллакай мавҷуд аст.",
                    details={"field": "code", "value": str(code)},
                )
        return attrs


# =============================================================================
# Ҳуҷҷати корманд
# =============================================================================
class WorkerDocumentSerializer(serializers.ModelSerializer):
    """Намоиш: рақами ҳуҷҷат мувофиқи ``pii_visible`` маск, статуси ниҳоӣ деривативӣ."""

    document_number = serializers.SerializerMethodField()
    derived_status = serializers.CharField(read_only=True)
    # Ҳамон намунаи `worker_display`-и модул — реестр сутуни «корманд» дорад.
    # Бе дархости иловагӣ: viewset `select_related("worker")` дорад.
    worker_display = serializers.CharField(source="worker.display_name", read_only=True)
    # Реестр сутуни «навъи ҳуҷҷат» дорад; `document_type` ҳатмист (бе null),
    # пас `CharField(source=...)` бехатар аст. `select_related("document_type")`-и
    # viewset (``views_safety.py``) N+1-ро мебандад.
    document_type_name = serializers.CharField(source="document_type.name", read_only=True)

    class Meta:
        model = WorkerDocument
        fields = [
            "id",
            "worker",
            "worker_display",
            "document_type",
            "document_type_name",
            "document_number",
            "issued_date",
            "expiry_date",
            "file",
            "status",
            "derived_status",
            "status_reason",
            "verified_by",
            "verified_at",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_document_number(self, obj: WorkerDocument) -> str:
        if _pii_visible(self):
            return obj.document_number
        return mask_contact(obj.document_number)


class WorkerDocumentWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозӣ; статус танҳо аз action-ҳои verify/reject/revoke меравад."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    document_type = TenantPrimaryKeyRelatedField(WorkerDocumentType)
    file = TenantPrimaryKeyRelatedField(FileObject, required=False, allow_null=True)

    class Meta:
        model = WorkerDocument
        fields = [
            "worker",
            "document_type",
            "document_number",
            "issued_date",
            "expiry_date",
            "file",
        ]

    def validate(self, attrs: dict) -> dict:
        issued = _field_value(self, attrs, "issued_date")
        expiry = _field_value(self, attrs, "expiry_date")
        if issued and expiry and expiry < issued:
            raise serializers.ValidationError(
                {"expiry_date": "Мӯҳлати анҷом аз санаи додан пештар буда наметавонад."}
            )
        doc_type = _field_value(self, attrs, "document_type")
        if doc_type is not None and doc_type.requires_expiry and expiry is None:
            raise serializers.ValidationError(
                {"expiry_date": "Ин навъи ҳуҷҷат мӯҳлати анҷомро талаб мекунад."}
            )
        return attrs


class WorkerDocumentTransitionSerializer(serializers.Serializer):
    """Payload-и verify/reject/revoke: version ҳатмӣ, reason ихтиёрӣ.

    Ҳатмияти reason барои reject/revoke дар қабати service аст — serializer
    инро такрор намекунад, то ду ҳақиқат пайдо нашавад.
    """

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


# =============================================================================
# Омодагии бехатарӣ
# =============================================================================
class SafetyInductionSerializer(serializers.ModelSerializer):
    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    evidence = TenantPrimaryKeyRelatedField(FileObject, required=False, allow_null=True)
    status = serializers.CharField(read_only=True)
    # Ҳарду FK ҳатмианд (бе null) — реестри инструктажҳо ном мехоҳад, на UUID.
    # `select_related("worker", "project")`-и viewset N+1-ро мебандад.
    worker_display = serializers.CharField(source="worker.display_name", read_only=True)
    worker_number = serializers.CharField(source="worker.worker_number", read_only=True)
    project_name = serializers.CharField(source="project.name", read_only=True)

    class Meta:
        model = SafetyInduction
        fields = [
            "id",
            "worker",
            "worker_display",
            "worker_number",
            "project",
            "project_name",
            "induction_type",
            "completed_at",
            "expires_at",
            "trainer",
            "evidence",
            "status",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = [
            "id",
            "worker_display",
            "worker_number",
            "project_name",
            "status",
            *_AUDIT_FIELDS,
        ]

    def validate(self, attrs: dict) -> dict:
        completed = _field_value(self, attrs, "completed_at")
        expires = _field_value(self, attrs, "expires_at")
        if completed and expires and expires < completed:
            raise serializers.ValidationError(
                {"expires_at": "Мӯҳлати анҷом аз лаҳзаи гузаштан пештар буда наметавонад."}
            )
        return attrs


# =============================================================================
# Талаботи СИЗ
# =============================================================================
class PPERequirementSerializer(serializers.ModelSerializer):
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    # `project` ҳатмист (бе null); `select_related("project")`-и viewset ҳаст.
    project_name = serializers.CharField(source="project.name", read_only=True)

    class Meta:
        model = PPERequirement
        fields = ["id", "project", "project_name", "item", "is_mandatory", *_AUDIT_FIELDS]
        read_only_fields = ["id", "project_name", *_AUDIT_FIELDS]
        # 409-и хушсифати худамон ба ҷои validator-и худкори DRF (400-и умумӣ).
        validators: list = []

    def validate(self, attrs: dict) -> dict:
        project = _field_value(self, attrs, "project")
        item = _field_value(self, attrs, "item")
        if project is not None and item:
            queryset = PPERequirement.objects.filter(project=project, item=item)
            if self.instance is not None:
                queryset = queryset.exclude(pk=cast(PPERequirement, self.instance).pk)
            if queryset.exists():
                raise err.Conflict(
                    "Ин талаботи СИЗ барои лоиҳа аллакай сабт шудааст.",
                    details={"project": str(project.pk), "item": str(item)},
                )
        return attrs


# =============================================================================
# Қоидаи дастрасӣ ба объект
# =============================================================================
class SiteAccessRuleSerializer(serializers.ModelSerializer):
    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    # Як қоида ба ҳар лоиҳа — ҷадвал маҳз бо номи лоиҳа хонда мешавад.
    project_name = serializers.CharField(source="project.name", read_only=True)
    required_certification_types = TenantPrimaryKeyRelatedField(
        CertificationType, many=True, required=False
    )
    required_document_types = TenantPrimaryKeyRelatedField(
        WorkerDocumentType, many=True, required=False
    )

    class Meta:
        model = SiteAccessRule
        fields = [
            "id",
            "project",
            "project_name",
            "require_active_assignment",
            "require_safety_induction",
            "required_certification_types",
            "required_document_types",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", "project_name", *_AUDIT_FIELDS]

    def validate(self, attrs: dict) -> dict:
        project = _field_value(self, attrs, "project")
        if project is not None:
            queryset = SiteAccessRule.objects.filter(project=project)
            if self.instance is not None:
                queryset = queryset.exclude(pk=cast(SiteAccessRule, self.instance).pk)
            if queryset.exists():
                raise err.Conflict(
                    "Барои ин лоиҳа қоидаи дастрасӣ аллакай мавҷуд аст.",
                    details={"project": str(project.pk)},
                )
        return attrs
