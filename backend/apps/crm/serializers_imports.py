"""Serializer-ҳои воридоти CRM (``CRMImportJob``).

Майдонҳои дохилӣ (``source_rows``, ``source_headers``) ҚАСДАН ба API
намебароянд: онҳо метавонанд то 5000 сатр дошта бошанд ва мазмуни хоми
файлро такрор мекунанд. Клиент preview-и 10-сатра ва ҳисобкунакҳоро мебинад.
"""

from __future__ import annotations

from rest_framework import serializers

from .import_models import CRMImportJob

#: Майдонҳои умумии рӯйхат ва тафсилот.
_IMPORT_JOB_FIELDS = [
    "id",
    "target",
    "status",
    "original_filename",
    "column_mapping",
    "duplicate_strategy",
    "total_rows",
    "processed_rows",
    "created",
    "updated",
    "skipped",
    "failed",
    "progress",
    "errors_file",
    "error_note",
    "created_by",
    "started_at",
    "finished_at",
    "created_at",
    "row_version",
]


class CRMImportJobListSerializer(serializers.ModelSerializer):
    """Рӯйхат — бе preview (он метавонад калон бошад)."""

    original_filename = serializers.CharField(source="file.original_filename", read_only=True)

    class Meta:
        model = CRMImportJob
        fields = _IMPORT_JOB_FIELDS
        read_only_fields = fields


class CRMImportJobSerializer(CRMImportJobListSerializer):
    """Тафсилот — бо preview (10 сатри аввал + таҳлили дубликат + mapping)."""

    class Meta:
        model = CRMImportJob
        fields = [*_IMPORT_JOB_FIELDS, "preview"]
        read_only_fields = fields


class CRMImportUploadSerializer(serializers.Serializer):
    """Payload-и сохтани job: файл + target."""

    file = serializers.FileField()
    target = serializers.ChoiceField(choices=CRMImportJob.Target.choices)


class CRMImportPreviewSerializer(serializers.Serializer):
    """Payload-и ихтиёрии preview: mapping-и озмоишӣ барои таҳлили дубликат."""

    column_mapping = serializers.JSONField(required=False, allow_null=True)


class CRMImportConfirmSerializer(serializers.Serializer):
    """Payload-и confirm: mapping-и ниҳоӣ + стратегияи дубликат."""

    column_mapping = serializers.JSONField(required=False, allow_null=True)
    duplicate_strategy = serializers.ChoiceField(
        choices=CRMImportJob.DuplicateStrategy.choices,
        required=False,
        default=CRMImportJob.DuplicateStrategy.SKIP,
    )


class CRMImportCancelSerializer(serializers.Serializer):
    """Payload-и cancel: сабаби ихтиёрӣ."""

    reason = serializers.CharField(required=False, allow_blank=True, max_length=255, default="")


class CRMImportErrorsUrlSerializer(serializers.Serializer):
    """Ҷавоби endpoint-и errors: URL-и кӯтоҳумр."""

    url = serializers.CharField()
    expires_in = serializers.IntegerField()
