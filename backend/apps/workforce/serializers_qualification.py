"""Serializer-ҳои тахассус (Phase 8.2).

*** PII: certificate_number ***

Бе ``workforce.view_sensitive`` (флаги ``pii_visible`` дар context, ки view
ЯК БОР ҳисоб мекунад) рақами сертификат ҳамчун ``****XXXX`` маск мешавад —
ҳамон ``mask_contact``-и 8.1, то ду татбиқи маскинг пайдо нашавад. Пешфарзи
бехатар: набудани флаг = маск.

*** Дубликати код дар доираи ширкат ***

Constraint-и база IntegrityError-и 500 медод; serializer пешакӣ 409-и
хушсифат медиҳад (ҳамон услуби ``_check_unique``-и equipment).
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

from .models_qualification import (
    CertificationType,
    Skill,
    Trade,
    WorkerCertification,
    WorkerSkill,
    WorkforceQualificationRequirement,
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


def _check_unique_code(serializer: serializers.Serializer, *, model, attrs: dict, message: str):
    """Дубликати (company, code) -> 409 бо коди устувор, на IntegrityError."""
    company = serializer.context.get("company")
    code = _field_value(serializer, attrs, "code")
    if company is None or code in (None, ""):
        return
    queryset = model.objects.for_company(company).filter(code=code)
    if serializer.instance is not None:
        queryset = queryset.exclude(pk=serializer.instance.pk)
    if queryset.exists():
        raise err.Conflict(message, details={"field": "code", "value": str(code)})


# =============================================================================
# Луғатҳо
# =============================================================================
class TradeSerializer(serializers.ModelSerializer):
    class Meta:
        model = Trade
        fields = ["id", "code", "name", "description", *_AUDIT_FIELDS]
        read_only_fields = ["id", *_AUDIT_FIELDS]

    def validate(self, attrs: dict) -> dict:
        _check_unique_code(
            self, model=Trade, attrs=attrs, message="Касб бо ин код аллакай мавҷуд аст."
        )
        return attrs


class SkillSerializer(serializers.ModelSerializer):
    trade = TenantPrimaryKeyRelatedField(Trade, required=False, allow_null=True)

    class Meta:
        model = Skill
        fields = ["id", "trade", "code", "name", *_AUDIT_FIELDS]
        read_only_fields = ["id", *_AUDIT_FIELDS]

    def validate(self, attrs: dict) -> dict:
        _check_unique_code(
            self, model=Skill, attrs=attrs, message="Малака бо ин код аллакай мавҷуд аст."
        )
        return attrs


class CertificationTypeSerializer(serializers.ModelSerializer):
    class Meta:
        model = CertificationType
        fields = ["id", "code", "name", "requires_expiry", "validity_months", *_AUDIT_FIELDS]
        read_only_fields = ["id", *_AUDIT_FIELDS]

    def validate(self, attrs: dict) -> dict:
        _check_unique_code(
            self,
            model=CertificationType,
            attrs=attrs,
            message="Навъи сертификат бо ин код аллакай мавҷуд аст.",
        )
        return attrs


# =============================================================================
# Малакаи корманд
# =============================================================================
class WorkerSkillSerializer(serializers.ModelSerializer):
    """``verified_by``/``verified_at`` танҳо хонда мешаванд — view ҳангоми
    флип шудани ``verified`` онҳоро мемонад/тоза мекунад, то «кӣ тасдиқ кард»
    ҳеҷ гоҳ аз тарафи клиент қалбакӣ нашавад."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    skill = TenantPrimaryKeyRelatedField(Skill)
    # Ҷадвали малакаҳо номи малакаро нишон медиҳад, на UUID-и хом.
    # `select_related("skill")`-и viewset N+1-ро мебандад.
    skill_name = serializers.CharField(source="skill.name", read_only=True)

    class Meta:
        model = WorkerSkill
        fields = [
            "id",
            "worker",
            "skill",
            "skill_name",
            "level",
            "verified",
            "verified_by",
            "verified_at",
            "notes",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", "verified_by", "verified_at", *_AUDIT_FIELDS]
        # DRF 3.15 аз UniqueConstraint-и (worker, skill) validator-и худкор
        # месозад, ки 400-и умумӣ медиҳад; мо дар validate() худамон 409-и
        # хушсифати лоиҳаро медиҳем — validator-и худкорро хомӯш мекунем.
        validators: list = []

    def validate(self, attrs: dict) -> dict:
        instance = cast("WorkerSkill | None", self.instance)
        worker = _field_value(self, attrs, "worker")
        skill = _field_value(self, attrs, "skill")
        if worker is not None and skill is not None:
            queryset = WorkerSkill.objects.filter(worker=worker, skill=skill)
            if instance is not None:
                queryset = queryset.exclude(pk=instance.pk)
            if queryset.exists():
                raise err.Conflict(
                    "Ин малака барои корманд аллакай сабт шудааст.",
                    details={"worker": str(worker.pk), "skill": str(skill.pk)},
                )
        return attrs


# =============================================================================
# Сертификати корманд
# =============================================================================
class WorkerCertificationSerializer(serializers.ModelSerializer):
    """Намоиш: рақами сертификат мувофиқи ``pii_visible`` маск, статус деривативӣ.

    ``worker_display`` — ҳамон намунаи ``WorkTeamMemberSerializer``/
    ``WorkerAssignmentSerializer``: реестр сутуни «корманд» дорад, бинобар ин
    ном ҳамроҳи UUID меояд ва UI маҷбур намешавад порчаи UUID нишон диҳад.
    Дархости иловагӣ намезанад — viewset ``select_related("worker")`` дорад.
    """

    certificate_number = serializers.SerializerMethodField()
    status = serializers.CharField(read_only=True)
    worker_display = serializers.CharField(source="worker.display_name", read_only=True)

    class Meta:
        model = WorkerCertification
        fields = [
            "id",
            "worker",
            "worker_display",
            "certification_type",
            "certificate_number",
            "issued_by",
            "issued_date",
            "expiry_date",
            "revoked",
            "revoked_reason",
            "document",
            "verified_by",
            "verified_at",
            "status",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_certificate_number(self, obj: WorkerCertification) -> str:
        if _pii_visible(self):
            return obj.certificate_number
        return mask_contact(obj.certificate_number)


class WorkerCertificationWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозӣ; verify танҳо аз action-и ``verify`` меравад."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile)
    certification_type = TenantPrimaryKeyRelatedField(CertificationType)
    document = TenantPrimaryKeyRelatedField(FileObject, required=False, allow_null=True)

    class Meta:
        model = WorkerCertification
        fields = [
            "worker",
            "certification_type",
            "certificate_number",
            "issued_by",
            "issued_date",
            "expiry_date",
            "revoked",
            "revoked_reason",
            "document",
        ]

    def validate(self, attrs: dict) -> dict:
        instance = cast("WorkerCertification | None", self.instance)
        issued = _field_value(self, attrs, "issued_date")
        expiry = _field_value(self, attrs, "expiry_date")
        if issued and expiry and expiry < issued:
            raise serializers.ValidationError(
                {"expiry_date": "Мӯҳлати анҷом аз санаи додан пештар буда наметавонад."}
            )
        cert_type = _field_value(self, attrs, "certification_type")
        if cert_type is not None and cert_type.requires_expiry and expiry is None:
            raise serializers.ValidationError(
                {"expiry_date": "Ин навъи сертификат мӯҳлати анҷомро талаб мекунад."}
            )
        revoked = attrs.get("revoked", getattr(instance, "revoked", False))
        reason = _field_value(self, attrs, "revoked_reason") or ""
        if revoked and not str(reason).strip():
            raise serializers.ValidationError({"revoked_reason": "Барои бекоркунӣ сабаб ҳатмист."})
        return attrs


# =============================================================================
# Талаботи тахассусӣ
# =============================================================================
#: scope -> номи майдони лангар (барои task_type/site лангари FK ҳоло нест).
_SCOPE_ANCHOR: dict[str, str | None] = {
    WorkforceQualificationRequirement.Scope.TRADE: "trade",
    WorkforceQualificationRequirement.Scope.TASK_TYPE: None,
    WorkforceQualificationRequirement.Scope.CONSTRUCTION_TASK: "construction_task",
    WorkforceQualificationRequirement.Scope.EQUIPMENT_TYPE: "equipment_category",
    WorkforceQualificationRequirement.Scope.PROJECT: "project",
    WorkforceQualificationRequirement.Scope.SITE: None,
}


class QualificationRequirementSerializer(serializers.ModelSerializer):
    trade = TenantPrimaryKeyRelatedField(Trade, required=False, allow_null=True)
    required_trade = TenantPrimaryKeyRelatedField(Trade, required=False, allow_null=True)
    required_certification_type = TenantPrimaryKeyRelatedField(
        CertificationType, required=False, allow_null=True
    )
    required_skill = TenantPrimaryKeyRelatedField(Skill, required=False, allow_null=True)

    class Meta:
        model = WorkforceQualificationRequirement
        fields = [
            "id",
            "scope",
            "trade",
            "construction_task",
            "project",
            "equipment_category",
            "required_trade",
            "required_certification_type",
            "required_skill",
            "min_level",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]

    def get_fields(self):
        fields = super().get_fields()
        # Лангарҳои дигар ҳам tenant-scoped бошанд (модели худӣ нестанд,
        # бинобар ин на дар эълони синф, балки ин ҷо иваз мешаванд).
        from apps.construction.models_task import ConstructionTask
        from apps.equipment.models_equipment import EquipmentCategory
        from apps.projects.models import Project

        fields["construction_task"] = ProjectScopedPrimaryKeyRelatedField(
            ConstructionTask, project_field="project_id", required=False, allow_null=True
        )
        fields["project"] = ProjectScopedPrimaryKeyRelatedField(
            Project, project_field="id", required=False, allow_null=True
        )
        fields["equipment_category"] = TenantPrimaryKeyRelatedField(
            EquipmentCategory, required=False, allow_null=True
        )
        return fields

    def validate(self, attrs: dict) -> dict:
        scope = _field_value(self, attrs, "scope")
        anchor_field = _SCOPE_ANCHOR.get(scope)
        if anchor_field is not None and _field_value(self, attrs, anchor_field) is None:
            raise serializers.ValidationError(
                {anchor_field: f"Барои scope={scope} ин майдон ҳатмист."}
            )
        required_any = any(
            _field_value(self, attrs, name) is not None
            for name in ("required_trade", "required_certification_type", "required_skill")
        )
        if not required_any:
            raise serializers.ValidationError(
                "Ақаллан як талабот лозим аст: касб, сертификат ё малака."
            )
        min_level = _field_value(self, attrs, "min_level")
        if min_level not in (None, "") and _field_value(self, attrs, "required_skill") is None:
            raise serializers.ValidationError(
                {"min_level": "min_level танҳо ҳамроҳи required_skill маъно дорад."}
            )
        return attrs
