"""Serializer-ҳои содироти CRM (``CRMExportJob``).

Ду қоидаи ҳатмии ин файл (ҳамон қоидаҳои ``serializers_attachments``):

1. **Ҳамаи майдонҳои намоиш танҳо ХОНДАНӢанд.** Ҳар навиштан аз қабати
   ``services_exports`` мегузарад (гейт, филтрҳо, audit).
2. **Метаданнҳои хоми файл (``object_key``, ``bucket``, ``checksum``) ба ҳеҷ
   ҷавоб намебароянд** — танҳо ном/андозаи бехатар; боркашӣ фақат тавассути
   ``download-url`` бо URL-и имзошудаи кӯтоҳумр.

Санҷиши мазмуни ``filters`` (калидҳо/қиматҳо) дар service аст
(``validate_filters``), то коди хато устувор монад ва даъвати мустақими
service ҳам ҳамон ҳимояро гирад.
"""

from __future__ import annotations

from rest_framework import serializers

from .export_models import CRMExportJob

#: Майдонҳои қарордоди хониш — БЕ object_key/bucket/checksum.
_EXPORT_READ_FIELDS = [
    "id",
    "target",
    "format",
    "filters",
    "status",
    "row_count",
    "expires_at",
    "error_note",
    "result_filename",
    "result_size",
    "result_content_type",
    "created_by",
    "created_at",
    "updated_at",
    "row_version",
]


class CRMExportJobSerializer(serializers.ModelSerializer):
    """Намоиши job: ҳолат + метаданни БЕХАТАРи файли натиҷа (бе роҳи хом)."""

    result_filename = serializers.SerializerMethodField()
    result_size = serializers.SerializerMethodField()
    result_content_type = serializers.SerializerMethodField()

    class Meta:
        model = CRMExportJob
        fields = _EXPORT_READ_FIELDS
        read_only_fields = fields

    def get_result_filename(self, obj: CRMExportJob) -> str | None:
        result_file = obj.result_file
        return result_file.original_filename if result_file is not None else None

    def get_result_size(self, obj: CRMExportJob) -> int | None:
        result_file = obj.result_file
        return result_file.size if result_file is not None else None

    def get_result_content_type(self, obj: CRMExportJob) -> str | None:
        result_file = obj.result_file
        return result_file.content_type if result_file is not None else None


class CRMExportJobCreateSerializer(serializers.Serializer):
    """Дархости содироти нав: target + format + филтрҳои домен."""

    target = serializers.ChoiceField(choices=CRMExportJob.Target.choices)
    format = serializers.ChoiceField(
        choices=CRMExportJob.Format.choices, default=CRMExportJob.Format.CSV
    )
    #: Ҳамон калидҳои FilterSet-и рӯйхати домен; мазмун дар service санҷида
    #: мешавад (калиди номаълум -> 400 бо рӯйхати иҷозатдодашуда).
    filters = serializers.JSONField(required=False, default=dict)


class CRMExportDownloadUrlSerializer(serializers.Serializer):
    """Ҷавоби ``download-url`` — URL-и имзошудаи кӯтоҳумр."""

    url = serializers.CharField()
    expires_in = serializers.IntegerField()
