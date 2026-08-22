"""Serializer-ҳои 8.3 (пудратчӣ, пайванд, даста, узвият).

*** PII ***

``contact_phone``-и пудратчӣ PII-и сабук аст: бе ``workforce.view_sensitive``
(флаги ``pii_visible`` дар context) бо ``mask_contact`` маск мешавад — ҳамон
қоидаи serializers_worker. Ҷустуҷӯ аз болои он намеравад.

*** СТATUS/LEADER НАВИШТА НАМЕШАВАНД ***

Ҳолати пудратчӣ танҳо аз action-ҳои гузариш, ``leader``-и даста танҳо аз
action-и ``set-leader`` тағйир меёбад — PATCH-и одӣ ҳеҷ кадомро «пинҳонӣ»
иваз карда наметавонад. Ҳолати даста (active/inactive/archived) матритса
надорад ва навишта мешавад; ``archived_at``-ро view ҳамоҳанг мекунад.
"""

from __future__ import annotations

from typing import Any, cast

from rest_framework import serializers

from apps.common import exceptions as err
from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.procurement.models_suppliers import Supplier
from apps.projects.models import Project

from .models_org import ContractorWorkerLink, WorkforceContractor, WorkTeam, WorkTeamMember
from .models_worker import WorkerProfile
from .services_worker import mask_contact

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]


def _pii_visible(serializer: serializers.Serializer) -> bool:
    return bool(serializer.context.get("pii_visible"))


def _validate_unique_code(serializer: serializers.ModelSerializer, attrs: dict, model) -> None:
    """Дубликати ``code`` дар доираи ширкат -> 409-и хушсифат, на IntegrityError."""
    # ``serializer.instance`` барои mypy метавонад Sequence бошад (many=True);
    # ин ҷо ҳамеша сатри ягона ё None аст.
    instance = cast("Any", serializer.instance)
    company = serializer.context.get("company")
    code = attrs.get("code", getattr(instance, "code", None))
    if not code or company is None:
        return
    queryset = model.objects.for_company(company).filter(code=code)
    if instance is not None:
        queryset = queryset.exclude(pk=instance.pk)
    duplicate = queryset.first()
    if duplicate is not None:
        raise err.Conflict(
            "Ин код дар доираи ширкат аллакай банд аст.",
            details={"code": code, "existing_id": str(duplicate.pk)},
        )


# =============================================================================
# Пудратчӣ
# =============================================================================
class WorkforceContractorSerializer(serializers.ModelSerializer):
    """Намоиш; ``contact_phone`` мувофиқи ``pii_visible`` маск мешавад."""

    contact_phone = serializers.SerializerMethodField()

    class Meta:
        model = WorkforceContractor
        fields = [
            "id",
            "supplier",
            "name",
            "code",
            "status",
            "specialization",
            "contact_name",
            "contact_phone",
            "insurance_expiry",
            "notes",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_contact_phone(self, obj: WorkforceContractor) -> str:
        if _pii_visible(self):
            return obj.contact_phone
        return mask_contact(obj.contact_phone)


class WorkforceContractorWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозӣ: ``status`` ин ҷо НЕСТ — танҳо action-ҳои гузариш."""

    supplier = TenantPrimaryKeyRelatedField(Supplier, required=False, allow_null=True)

    class Meta:
        model = WorkforceContractor
        fields = [
            "supplier",
            "name",
            "code",
            "specialization",
            "contact_name",
            "contact_phone",
            "insurance_expiry",
            "notes",
        ]

    def validate(self, attrs: dict) -> dict:
        _validate_unique_code(self, attrs, WorkforceContractor)
        return attrs


class ContractorTransitionSerializer(serializers.Serializer):
    """Payload-и action-ҳои гузариш: version ҳатмӣ, reason ихтиёрӣ.

    Ҳатмияти reason барои suspend/block дар қабати service аст
    (``CONTRACTOR_REASON_REQUIRED``) — ду ҳақиқат пайдо намешавад.
    """

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")


# =============================================================================
# Пайванди корманд ба пудратчӣ
# =============================================================================
class ContractorWorkerLinkSerializer(serializers.ModelSerializer):
    # Ҳамон намунаи `WorkTeamMemberSerializer`: ҷадвали пайвандҳо сутуни
    # «корманд» дорад. `select_related("worker")`-и viewset N+1-ро мебандад.
    worker_display = serializers.CharField(source="worker.display_name", read_only=True)

    class Meta:
        model = ContractorWorkerLink
        fields = [
            "id",
            "contractor",
            "worker",
            "worker_display",
            "started_at",
            "ended_at",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class ContractorWorkerLinkCreateSerializer(serializers.Serializer):
    """Сохтани пайванд — аз service мегузарад (дарвозаи blocked + дубликат)."""

    contractor = TenantPrimaryKeyRelatedField(WorkforceContractor)
    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    started_at = serializers.DateField(required=False, allow_null=True, default=None)


class ContractorWorkerLinkEndSerializer(serializers.Serializer):
    """Payload-и action-и end: version ҳатмӣ, санаи анҷом ихтиёрӣ."""

    expected_version = serializers.IntegerField(min_value=0)
    ended_at = serializers.DateField(required=False, allow_null=True, default=None)


# =============================================================================
# Даста
# =============================================================================
class WorkTeamMemberSerializer(serializers.ModelSerializer):
    worker_display = serializers.CharField(source="worker.display_name", read_only=True)

    class Meta:
        model = WorkTeamMember
        fields = [
            "id",
            "team",
            "worker",
            "worker_display",
            "role",
            "joined_at",
            "left_at",
            "is_primary",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class WorkTeamMemberUpdateSerializer(serializers.ModelSerializer):
    """Навсозии узвият: танҳо ``role`` ва ``is_primary`` — на worker/team/left_at."""

    class Meta:
        model = WorkTeamMember
        fields = ["role", "is_primary"]


class WorkTeamSerializer(serializers.ModelSerializer):
    members = serializers.SerializerMethodField()

    class Meta:
        model = WorkTeam
        fields = [
            "id",
            "project",
            "name",
            "code",
            "team_type",
            "leader",
            "status",
            "members",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_members(self, obj: WorkTeam) -> list[dict]:
        rows = obj.members.all()
        return cast(
            "list[dict]",
            WorkTeamMemberSerializer(rows, many=True, context=self.context).data,
        )


class WorkTeamWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозӣ: ``leader`` ин ҷо НЕСТ — танҳо action-и set-leader."""

    project = ProjectScopedPrimaryKeyRelatedField(
        Project, project_field="id", required=False, allow_null=True
    )

    class Meta:
        model = WorkTeam
        fields = ["project", "name", "code", "team_type", "status"]

    def validate(self, attrs: dict) -> dict:
        _validate_unique_code(self, attrs, WorkTeam)
        return attrs


class TeamSetLeaderSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    worker = TenantPrimaryKeyRelatedField(WorkerProfile)


class TeamAddMemberSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    role = serializers.ChoiceField(
        choices=WorkTeamMember.Role.choices, default=WorkTeamMember.Role.MEMBER
    )
    joined_at = serializers.DateField(required=False, allow_null=True, default=None)
    is_primary = serializers.BooleanField(required=False, default=False)


class TeamRemoveMemberSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    left_at = serializers.DateField(required=False, allow_null=True, default=None)
