"""Serializer-ҳои мизи кории КОРМАНД барои нашри пешрафт (Phase 9.6).

Ин ҷо ``ModelSerializer`` иҷозат дода мешавад: гиранда корманди дорои
``customers.manage_progress_publication`` аст ва майдонҳои хидматӣ
(``published_snapshot``, ``source_snapshot``, ``row_version``) маҳз ба ӯ лозим
доранд. Сарҳади муштарӣ файли ҶУДОГОНА дорад
(``serializers_portal_progress``) — ва маҳз ин ҷудоӣ кафолат медиҳад, ки
майдони нав ба портал тасодуфан намеафтад.

*** ЧАРО ҲОЛАТИ НАШР ДАР WRITE SERIALIZER НЕСТ ***

``publication_status``, ``published_at``, ``published_by`` ва
``published_snapshot`` танҳо аз ``services_progress.publish``/``unpublish``
меоянд. Агар онҳо навишташаванда мебуданд, як ``PATCH``-и оддӣ метавонист
нашрро бе ягон blocker кушояд.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
)
from apps.files.models import FileObject
from apps.projects.models import Project
from apps.properties.models import Building

from .models_customer import PortalLanguage
from .models_progress import (
    CustomerProgressMedia,
    CustomerProgressPublication,
    CustomerProgressTranslation,
)

_AUDIT_FIELDS = ["archived_at", "created_at", "updated_at", "row_version"]

_VISIBILITY_FIELDS = ["show_percent", "show_milestones", "show_photos", "show_forecast_month"]


class ProgressTranslationSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomerProgressTranslation
        fields = ["id", "locale", "summary", "body", *_AUDIT_FIELDS]
        read_only_fields = fields


class ProgressMediaSerializer(serializers.ModelSerializer):
    """Акс барои корманд.

    ``is_private`` ошкоро бармегардад, то экрани корманд пеш аз пахши тугмаи
    «Нашр» бубинад, ки кадом файл blocker медиҳад. ``object_key``/``bucket``
    ҳеҷ гоҳ намебароянд.
    """

    file_name = serializers.CharField(source="file.original_filename", read_only=True, default="")
    file_status = serializers.CharField(source="file.status", read_only=True, default="")
    is_private = serializers.BooleanField(source="file.is_private", read_only=True, default=True)

    class Meta:
        model = CustomerProgressMedia
        fields = [
            "id",
            "publication",
            "file",
            "file_name",
            "file_status",
            "is_private",
            "caption",
            "sort_order",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class ProgressPublicationSerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source="project.name", read_only=True, default="")
    building_name = serializers.CharField(source="building.name", read_only=True, default="")
    translations = ProgressTranslationSerializer(many=True, read_only=True)
    media = ProgressMediaSerializer(many=True, read_only=True)

    class Meta:
        model = CustomerProgressPublication
        fields = [
            "id",
            "project",
            "project_name",
            "building",
            "building_name",
            "title",
            "period_label",
            "as_of_date",
            "publication_status",
            "published_at",
            "published_by",
            "published_snapshot",
            "source_snapshot",
            *_VISIBILITY_FIELDS,
            "translations",
            "media",
            *_AUDIT_FIELDS,
        ]
        read_only_fields = fields


class ProgressPublicationCreateSerializer(serializers.Serializer):
    """Сохтани нашр — ҳамеша дар ҳолати ``draft``.

    ``publication_status`` ин ҷо ҚАСДАН НЕСТ: нашр амали ошкори ҷудогона аст
    (``POST .../publish/``) ва бе blocker-ҳо намегузарад.
    """

    project = ProjectScopedPrimaryKeyRelatedField(Project, project_field="id")
    building = ProjectScopedPrimaryKeyRelatedField(
        Building, project_field="project_id", required=False, allow_null=True, default=None
    )
    title = serializers.CharField(max_length=255)
    period_label = serializers.CharField(
        max_length=64, required=False, allow_blank=True, default=""
    )
    as_of_date = serializers.DateField()
    show_percent = serializers.BooleanField(required=False, default=True)
    show_milestones = serializers.BooleanField(required=False, default=True)
    show_photos = serializers.BooleanField(required=False, default=True)
    #: Пешфарз ХОМӮШ — ниг. ``models_progress``.
    show_forecast_month = serializers.BooleanField(required=False, default=False)


class ProgressPublicationUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = CustomerProgressPublication
        fields = [
            "title",
            "period_label",
            "as_of_date",
            *_VISIBILITY_FIELDS,
        ]
        extra_kwargs = {name: {"required": False} for name in fields}


class ProgressTranslationWriteSerializer(serializers.Serializer):
    locale = serializers.ChoiceField(choices=PortalLanguage.choices)
    summary = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
    body = serializers.CharField(required=False, allow_blank=True, default="")


class ProgressMediaCreateSerializer(serializers.Serializer):
    file = TenantPrimaryKeyRelatedField(FileObject)
    caption = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    sort_order = serializers.IntegerField(required=False, min_value=0, max_value=32767, default=0)


class ProgressPublishSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)


class ProgressUnpublishSerializer(serializers.Serializer):
    expected_version = serializers.IntegerField(min_value=0)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class ProgressBlockersSerializer(serializers.Serializer):
    """Ҷавоби ``GET .../blockers/`` — ҳамон рӯйхате, ки ``publish`` месанҷад."""

    missing = serializers.ListField(child=serializers.CharField(max_length=64))
    can_publish = serializers.BooleanField()


__all__ = [
    "ProgressBlockersSerializer",
    "ProgressMediaCreateSerializer",
    "ProgressMediaSerializer",
    "ProgressPublicationCreateSerializer",
    "ProgressPublicationSerializer",
    "ProgressPublicationUpdateSerializer",
    "ProgressPublishSerializer",
    "ProgressTranslationSerializer",
    "ProgressTranslationWriteSerializer",
    "ProgressUnpublishSerializer",
]
