from __future__ import annotations

from rest_framework import serializers

from .models import FileObject


class FileObjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = FileObject
        fields = [
            "id",
            "category",
            "original_filename",
            "content_type",
            "size",
            "checksum",
            "status",
            "is_private",
            "created_at",
            "completed_at",
        ]
        read_only_fields = fields


class PresignUploadSerializer(serializers.Serializer):
    filename = serializers.CharField(max_length=255)
    content_type = serializers.CharField(max_length=120)
    # ``min_value=1``, на ``0``: ``size=0`` ҳадди ҳаҷм ва квотаро якбора
    # мепарид (ниг. ``services.initiate_upload``). Ҳамаи serializer-ҳои домен
    # аллакай ``min_value=1`` доранд — ин ягона истиснои боқимонда буд.
    size = serializers.IntegerField(min_value=1)
    category = serializers.CharField(max_length=50, required=False, default="general")
    # ⚠️ ПЕШНИҲОД, на қарор. Махфияти ВОҚЕИ дар
    # ``apps.files.views.resolve_is_private`` аз рӯи КАТЕГОРИЯ ҳисоб мешавад:
    # ``False`` танҳо дар категорияи ошкоро оммавӣ эҳтиром мегардад, вагарна
    # файл ХУСУСӢ мемонад (fail-closed). ``True`` ҳамеша эҳтиром мешавад —
    # мизоҷ ҳамеша метавонад тангтар кунад. Ҷавоби ``FileObjectSerializer``
    # қимати ҲАҚИҚИро бармегардонад, бинобар ин мизоҷ ҳеҷ гоҳ дар бораи
    # махфияти файл гумроҳ намемонад.
    is_private = serializers.BooleanField(required=False, default=True)


class CompleteUploadSerializer(serializers.Serializer):
    file_id = serializers.UUIDField()
    checksum = serializers.CharField(required=False, allow_blank=True, default="")
