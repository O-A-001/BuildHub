"""Serializer-ҳои кормандон (Phase 8.1).

*** PII: ҚОИДАИ МАСКИНГ ***

Бе ``workforce.view_sensitive`` (флаги ``pii_visible`` дар context, ки view
онро ЯК БОР ҳисоб мекунад):

- ``personal_phone`` / ``personal_email`` -> ``****XXXX`` (4 аломати охир);
- ``date_of_birth`` -> ``null``;
- ``addresses`` / ``emergency_contacts`` -> рӯйхати ХОЛӢ.

Пешфарзи бехатар: агар флаг дар context тамоман набошад, PII МАСК мешавад —
serializer-и «фаромӯшшуда» ҳеҷ гоҳ маълумоти пурраро намедиҳад.

``worker_number`` ва ``status`` дар write serializer НЕСТАНД: рақам autogen
ва immutable аст, ҳолат танҳо аз action-ҳои гузариш тағйир меёбад.
"""

from __future__ import annotations

from typing import Any, cast

from rest_framework import serializers

from apps.accounts.models import User
from apps.common import exceptions as err
from apps.common.serializers import TenantPrimaryKeyRelatedField
from apps.companies.models import Branch
from apps.files.models import FileObject

from .models_qualification import Trade
from .models_worker import WorkerAddress, WorkerEmergencyContact, WorkerProfile
from .services_worker import mask_contact

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]


def _pii_visible(serializer: serializers.Serializer) -> bool:
    return bool(serializer.context.get("pii_visible"))


class WorkerAddressSerializer(serializers.ModelSerializer):
    """Шакли пурра — танҳо аз viewset-е меояд, ки view_sensitive-ро талаб мекунад."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile)

    class Meta:
        model = WorkerAddress
        fields = [
            "id",
            "worker",
            "country",
            "region",
            "city",
            "district",
            "address_line",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]


class WorkerEmergencyContactSerializer(serializers.ModelSerializer):
    """Шакли пурра — танҳо бо view_sensitive хонда мешавад."""

    worker = TenantPrimaryKeyRelatedField(WorkerProfile)

    class Meta:
        model = WorkerEmergencyContact
        fields = [
            "id",
            "worker",
            "name",
            "relation",
            "phone",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = ["id", *_AUDIT_FIELDS]


class WorkerSerializer(serializers.ModelSerializer):
    """Намоиши корманд; PII мувофиқи ``pii_visible`` маск мешавад."""

    personal_phone = serializers.SerializerMethodField()
    personal_email = serializers.SerializerMethodField()
    date_of_birth = serializers.SerializerMethodField()
    addresses = serializers.SerializerMethodField()
    emergency_contacts = serializers.SerializerMethodField()

    class Meta:
        model = WorkerProfile
        fields = [
            "id",
            "worker_number",
            "user",
            "first_name",
            "last_name",
            "middle_name",
            "display_name",
            "photo",
            "work_phone",
            "personal_phone",
            "work_email",
            "personal_email",
            "date_of_birth",
            "gender",
            "employment_type",
            "status",
            "hire_date",
            "end_date",
            "primary_branch",
            "primary_trade",
            "notes",
            "addresses",
            "emergency_contacts",
            "created_by",
            "updated_by",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields

    def get_personal_phone(self, obj: WorkerProfile) -> str:
        if _pii_visible(self):
            return obj.personal_phone
        return mask_contact(obj.personal_phone)

    def get_personal_email(self, obj: WorkerProfile) -> str:
        if _pii_visible(self):
            return obj.personal_email
        return mask_contact(obj.personal_email)

    def get_date_of_birth(self, obj: WorkerProfile) -> str | None:
        if _pii_visible(self) and obj.date_of_birth is not None:
            return obj.date_of_birth.isoformat()
        return None

    def get_addresses(self, obj: WorkerProfile) -> list[dict[str, Any]]:
        if not _pii_visible(self):
            return []
        rows = obj.addresses.all()
        return cast(
            "list[dict[str, Any]]",
            WorkerAddressSerializer(rows, many=True, context=self.context).data,
        )

    def get_emergency_contacts(self, obj: WorkerProfile) -> list[dict[str, Any]]:
        if not _pii_visible(self):
            return []
        rows = obj.emergency_contacts.all()
        return cast(
            "list[dict[str, Any]]",
            WorkerEmergencyContactSerializer(rows, many=True, context=self.context).data,
        )


class WorkerWriteSerializer(serializers.ModelSerializer):
    """Сохтан/навсозӣ: ``worker_number`` ва ``status`` ин ҷо НЕСТАНД.

    Рақам autogen ва immutable аст, ҳолат танҳо аз action-ҳои гузариш —
    PATCH-и одӣ ҳеҷ кадомро «пинҳонӣ» иваз карда наметавонад.
    """

    user = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True
    )
    photo = TenantPrimaryKeyRelatedField(FileObject, required=False, allow_null=True)
    primary_branch = TenantPrimaryKeyRelatedField(Branch, required=False, allow_null=True)
    primary_trade = TenantPrimaryKeyRelatedField(Trade, required=False, allow_null=True)

    class Meta:
        model = WorkerProfile
        fields = [
            "user",
            "first_name",
            "last_name",
            "middle_name",
            "display_name",
            "photo",
            "work_phone",
            "personal_phone",
            "work_email",
            "personal_email",
            "date_of_birth",
            "gender",
            "employment_type",
            "hire_date",
            "end_date",
            "primary_branch",
            "primary_trade",
            "notes",
        ]

    def validate(self, attrs: dict) -> dict:
        instance = cast("WorkerProfile | None", self.instance)
        company = self.context.get("company")

        user = attrs["user"] if "user" in attrs else getattr(instance, "user", None)
        if user is not None and company is not None:
            queryset = WorkerProfile.objects.for_company(company).filter(user=user)
            if instance is not None:
                queryset = queryset.exclude(pk=instance.pk)
            duplicate = queryset.first()
            if duplicate is not None:
                raise err.Conflict(
                    "Ин корбар аллакай профили фаъоли корманд дорад.",
                    details={"user_id": str(user.pk), "worker_id": str(duplicate.pk)},
                )

        hire_date = attrs.get("hire_date", getattr(instance, "hire_date", None))
        end_date = attrs.get("end_date", getattr(instance, "end_date", None))
        if hire_date and end_date and end_date < hire_date:
            raise serializers.ValidationError(
                {"end_date": "Санаи анҷом аз санаи кироя пештар буда наметавонад."}
            )
        return attrs


class WorkerTransitionSerializer(serializers.Serializer):
    """Payload-и action-ҳои гузариш: version ҳатмӣ, reason ихтиёрӣ.

    Ҳатмияти reason барои suspend/terminate дар қабати service аст
    (``REASON_REQUIRED``) — serializer инро такрор намекунад, то ду ҳақиқат
    пайдо нашавад.
    """

    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(required=False, allow_blank=True, default="")
