"""Serializer-ҳои содирот ва несткунӣ.

Ду қоидаи ҳатмии ин файл:

1. **Ҳамаи майдонҳои намоиш танҳо ХОНДАНӢанд.** Ҳар навиштан аз қабати
   ``services_export``/``services_deletion`` мегузарад (гейт, давраи ҳаёт,
   audit).
2. **Метаданнҳои хоми файл (``object_key``, ``bucket``, ``checksum``) ба ҳеҷ
   ҷавоб намебароянд** — танҳо ном/андоза; боркашӣ фақат тавассути
   ``download-url`` бо URL-и имзошудаи кӯтоҳумр.
"""

from __future__ import annotations

from rest_framework import serializers

from .models import AccountDeletionRequest, DataExportJob, DeletionScope, ExportScope

_EXPORT_READ_FIELDS = [
    "id",
    "scope",
    "subject_user",
    "status",
    "row_count",
    "datasets",
    "truncated",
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


class DataExportJobSerializer(serializers.ModelSerializer):
    """Намоиши job: ҳолат + метаданни БЕХАТАРи архив (бе роҳи хом)."""

    result_filename = serializers.SerializerMethodField()
    result_size = serializers.SerializerMethodField()
    result_content_type = serializers.SerializerMethodField()

    class Meta:
        model = DataExportJob
        fields = _EXPORT_READ_FIELDS
        read_only_fields = fields

    def get_result_filename(self, obj: DataExportJob) -> str | None:
        # Санҷиш маҳз рӯи ХУДИ объект, на рӯи ``result_file_id``: барои type
        # checker танҳо ин шакл «файл ҳаст»-ро исбот мекунад.
        result_file = obj.result_file
        return result_file.original_filename if result_file is not None else None

    def get_result_size(self, obj: DataExportJob) -> int | None:
        result_file = obj.result_file
        return result_file.size if result_file is not None else None

    def get_result_content_type(self, obj: DataExportJob) -> str | None:
        result_file = obj.result_file
        return result_file.content_type if result_file is not None else None


class DataExportJobCreateSerializer(serializers.Serializer):
    """Дархости содироти нав.

    ``subject_user_id`` танҳо барои ``scope=user`` маъно дорад; холӣ будани он
    маънои «маълумоти ХУДИ ман»-ро дорад. Гейти иҷозат дар service аст
    (``services_export.resolve_subject``) — корбари бегона 404 мегирад, на 403.
    """

    scope = serializers.ChoiceField(choices=ExportScope.choices)
    subject_user_id = serializers.UUIDField(required=False, allow_null=True)


class ExportDownloadUrlSerializer(serializers.Serializer):
    """Ҷавоби ``download-url`` — URL-и имзошудаи кӯтоҳумр."""

    url = serializers.CharField()
    expires_in = serializers.IntegerField()


# --- несткунӣ -----------------------------------------------------------------
_DELETION_READ_FIELDS = [
    "id",
    "scope",
    "subject_user",
    "status",
    "effect",
    "execute_after",
    "requested_by",
    "cancelled_at",
    "cancelled_by",
    "completed_at",
    "result",
    "error_note",
    "created_at",
    "updated_at",
    "row_version",
]


class AccountDeletionRequestSerializer(serializers.ModelSerializer):
    """Намоиши дархост.

    ``reason`` ба ҷавоб НАМЕБАРОЯД: он матни озоди корбар аст ва метавонад
    маълумоти шахсии шахси сеюмро дошта бошад; рӯйхати дархостҳоро бошад
    маъмури ширкат мебинад.
    """

    class Meta:
        model = AccountDeletionRequest
        fields = _DELETION_READ_FIELDS
        read_only_fields = fields


class AccountDeletionRequestCreateSerializer(serializers.Serializer):
    """Дархости несткунии нав.

    ``acknowledge_effect`` ҲАТМАН ``True`` бояд бошад. Ин на расмият, балки
    талаботи «ҳеҷ ваъдаи дурӯғ» дар шакли СОХТОРӢ мебошад: мизоҷ дар як
    дархост ҳам амалро мехоҳад, ҳам тасдиқ мекунад, ки маънои воқеии онро
    (анонимизатсия, на ҳазфи пурра) фаҳмидааст. Матни ҳамон маънӣ аз
    ``GET .../disclosure/`` меояд ва аз ҲАМОН реестре сохта мешавад, ки амалро
    иҷро мекунад.
    """

    scope = serializers.ChoiceField(choices=DeletionScope.choices)
    subject_user_id = serializers.UUIDField(required=False, allow_null=True)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=500)
    acknowledge_effect = serializers.BooleanField()

    def validate_acknowledge_effect(self, value: bool) -> bool:
        if not value:
            raise serializers.ValidationError("Барои идома тасдиқи фаҳмидани оқибати амал ҳатмист.")
        return value


class DeletionDisclosureSerializer(serializers.Serializer):
    """Матни ошкори «чӣ мешавад ва чӣ мемонад».

    ``execution_enabled=False`` маънои онро дорад, ки иҷрокунандаи худкор
    хомӯш аст: дархост қабул НАМЕШАВАД (503) ва ``grace_days`` ``null``
    мебошад — ҳеҷ санаи мушаххас ваъда дода намешавад.
    """

    effect = serializers.CharField()
    grace_days = serializers.IntegerField(allow_null=True)
    execution_enabled = serializers.BooleanField()
    summary = serializers.CharField()
    retained = serializers.DictField(child=serializers.CharField())
