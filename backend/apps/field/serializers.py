"""Serializer-ҳои ``/api/v1/field/…`` — ТАНҲО барои схемаи OpenAPI.

Ҳеҷ яке аз онҳо валидатсия намекунад ва ҳеҷ яке ба ``build_today`` дахл
надорад: ҷавоб дар сервис сохта мешавад ва ин ҷо танҳо ҳуҷҷат мешавад — ҳамон
қарордоди ``apps/executive/views_dashboard.py``.

*** ЧАРО ҲАМАИ БАХШҲО ``required=False`` ҲАСТАНД ***

Ин камбудии схема нест, балки худи қарордоди endpoint: бахше, ки корбар ҳаққи
дидан надорад ё плани ширкат намедиҳад, дар ҷавоб УМУМАН НЕСТ (ниг. docstring-и
``services_today``). Схемаи «ҳамеша ҳаст» ба мизоҷ ваъдаи бардурӯғ медод ва
аввалин прораби бе иҷозати анбор дар PWA хатои ``undefined`` мегирифт.

Рӯйхати ``sections`` маҳз барои ҳамин дар ҷавоб ҳаст: мизоҷ набудани калидро
тахмин намекунад, балки номи бахшҳои мавҷударо МЕХОНАД.
"""

from __future__ import annotations

from rest_framework import serializers

__all__ = ["FieldTodaySerializer"]


class _ProjectRefSerializer(serializers.Serializer):
    project_id = serializers.CharField()
    project_code = serializers.CharField()
    project_name = serializers.CharField()


class FieldShiftSerializer(_ProjectRefSerializer):
    id = serializers.CharField()
    status = serializers.CharField()
    planned_start = serializers.DateTimeField()
    planned_end = serializers.DateTimeField()
    template_name = serializers.CharField()


class FieldAttendanceSerializer(_ProjectRefSerializer):
    id = serializers.CharField()
    status = serializers.CharField()
    check_in = serializers.DateTimeField(allow_null=True)
    check_out = serializers.DateTimeField(allow_null=True)
    late_minutes = serializers.IntegerField()
    worked_minutes = serializers.IntegerField()


class FieldShiftSectionSerializer(serializers.Serializer):
    worker_id = serializers.CharField(
        allow_null=True,
        help_text="``null`` = корбар профили кадрӣ надорад (на «иҷозат нест»).",
    )
    shift = FieldShiftSerializer(allow_null=True)
    attendance = FieldAttendanceSerializer(allow_null=True)
    checked_in = serializers.BooleanField()


class FieldTaskSerializer(_ProjectRefSerializer):
    id = serializers.CharField()
    title = serializers.CharField()
    status = serializers.CharField()
    priority = serializers.CharField()
    planned_end_date = serializers.DateField(allow_null=True)
    progress_percent = serializers.DecimalField(max_digits=5, decimal_places=2)
    is_overdue = serializers.BooleanField()


class FieldTaskSectionSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    overdue = serializers.IntegerField()
    items = FieldTaskSerializer(many=True)


class FieldInspectionSerializer(_ProjectRefSerializer):
    id = serializers.CharField()
    title = serializers.CharField()
    inspection_type = serializers.CharField()
    status = serializers.CharField()
    scheduled_at = serializers.DateTimeField(allow_null=True)


class FieldInspectionSectionSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    items = FieldInspectionSerializer(many=True)


class FieldDefectSerializer(_ProjectRefSerializer):
    id = serializers.CharField()
    short_code = serializers.CharField()
    title = serializers.CharField()
    status = serializers.CharField()
    severity = serializers.CharField()
    priority = serializers.CharField()
    due_date = serializers.DateField(allow_null=True)
    is_overdue = serializers.BooleanField()


class FieldDefectSectionSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    overdue = serializers.IntegerField()
    items = FieldDefectSerializer(many=True)


class FieldDeliverySerializer(_ProjectRefSerializer):
    id = serializers.CharField()
    number = serializers.CharField()
    status = serializers.CharField()
    warehouse_id = serializers.CharField()
    warehouse_name = serializers.CharField()


class FieldDeliverySectionSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    items = FieldDeliverySerializer(many=True)


class FieldEquipmentSerializer(_ProjectRefSerializer):
    id = serializers.CharField()
    status = serializers.CharField()
    equipment_id = serializers.CharField()
    equipment_code = serializers.CharField()
    equipment_name = serializers.CharField()
    expected_return_at = serializers.DateTimeField(allow_null=True)


class FieldEquipmentSectionSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    overdue = serializers.IntegerField()
    items = FieldEquipmentSerializer(many=True)


class FieldNotificationSectionSerializer(serializers.Serializer):
    unread = serializers.IntegerField()


class FieldApprovalSerializer(serializers.Serializer):
    kind = serializers.CharField()
    module = serializers.CharField()
    document_id = serializers.CharField()
    title = serializers.CharField()
    requested_at = serializers.DateTimeField()
    overdue = serializers.BooleanField()
    can_decide = serializers.BooleanField()
    url = serializers.CharField()


class FieldApprovalSectionSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    overdue = serializers.IntegerField()
    items = FieldApprovalSerializer(many=True)


class FieldTodaySerializer(serializers.Serializer):
    """``GET /field/today/`` — ҷамъбасти рӯзи корбар."""

    date = serializers.DateField(help_text="«Имрӯз» дар минтақаи вақти ШИРКАТ.")
    generated_at = serializers.DateTimeField()
    timezone = serializers.CharField()
    sections = serializers.ListField(
        child=serializers.CharField(),
        help_text="Кодҳои бахшҳое, ки дар ҲАМИН ҷавоб ҳастанд.",
    )

    shift = FieldShiftSectionSerializer(required=False)
    tasks = FieldTaskSectionSerializer(required=False)
    inspections = FieldInspectionSectionSerializer(required=False)
    defects = FieldDefectSectionSerializer(required=False)
    deliveries = FieldDeliverySectionSerializer(required=False)
    equipment = FieldEquipmentSectionSerializer(required=False)
    notifications = FieldNotificationSectionSerializer(required=False)
    approvals = FieldApprovalSectionSerializer(required=False)
