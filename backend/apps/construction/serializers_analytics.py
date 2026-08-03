"""Serializer-ҳои dashboard, analytics ва timeline-и сохтмон (Phase 5.9).

Ду хусусияти ин файл:

1. **Ҳеҷ ``ModelSerializer`` дар ҷавобҳои analytics нест.** Ҷавоби analytics
   модел надорад — он ``dict``-и аз чанд aggregate ҳосилшуда мебошад. Вазифаи
   асосии ин serializer-ҳо ҚАРОРДОД аст: ҳар endpoint дар OpenAPI схемаи
   пурраи худро дорад (сифр огоҳии «unable to guess»). Ягона истисно
   ``ConstructionTimelineEventSerializer`` аст — он сатри воқеии
   ``ConstructionStatusHistory``-ро render мекунад.
2. **Фоиз, ҳисса ва вақт — САТР, на float.** Ҳамаи қиматҳои ҳисобшуда
   ``Decimal``-и дар қабати service ба сатр табдилшуда мебошанд (ҳамон
   қарордоди ``COERCE_DECIMAL_TO_STRING``): ҳисса бо 4 рақам, фоиз/соат/рӯз бо
   2 рақам. Дар схема онҳо ``CharField`` мебошанд, то клиент онҳоро ҳамчун
   рақами ДАҚИҚ хонад, на ҳамчун float-и мудаввар.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from apps.common.serializers import UserNameField

from . import services_analytics as analytics
from .models import ConstructionStatusHistory


def _one_of(value: str, allowed: tuple[str, ...]) -> str:
    """Санҷиши рӯйхати иҷозатдодашуда БЕ ``ChoiceField``.

    ``ChoiceField`` дар схема компоненти ``enum`` месозад ва номи он аз ҲАШИ
    маҷмӯи choice ҳисоб мешавад. Луғати ``status``-и ин ҷо иттиҳоди шаш домен
    аст ва бо ҳеҷ модел мувофиқ намеояд, бинобар ин ``ENUM_NAME_OVERRIDES``
    (дар ``config/settings``) онро ном дода наметавонист ва
    drf-spectacular бо огоҳии бархӯрди ном ҷавоб медод — маҳз ҳамон огоҳие, ки
    ``test_schema_generates_without_any_warning`` манъ мекунад. ``CharField`` +
    ин санҷиш ҳамон 400-и қатъиро медиҳад, вале дар схема сатри содда мемонад
    ва рӯйхати иҷозатдодашуда дар ``help_text`` меравад.
    """
    if value not in allowed:
        raise serializers.ValidationError(f"Қимати нодуруст. Яке аз: {', '.join(allowed)}.")
    return value


# =============================================================================
# Филтрҳо
# =============================================================================
class ConstructionAnalyticsQuerySerializer(serializers.Serializer):
    """Филтрҳои query-string-и умумии ҳашт endpoint-и analytics.

    Ҳамаи майдонҳо ИХТИЁРӢ мебошанд ва давраи пешфарз ВУҶУД НАДОРАД: дар
    сохтмон нисфи маълумот дар оянда аст ва тирезаи пешфарз нақшаро пинҳон
    мекард (ниг. docstring-и ``services_analytics``).

    ``status`` ва ``severity`` бар зидди ИТТИҲОДИ луғатҳои ҳашт домен санҷида
    мешаванд — хатои имло 400 мегирад. Вале ба субъекте, ки ин қимат дар
    луғаташ нест, филтр татбиқ намешавад: ``?status=passed`` барои вазифаҳо
    маъно надорад ва набояд рӯйхати вазифаро хомӯшона ба ноль табдил диҳад.
    """

    date_from = serializers.DateField(required=False)
    date_to = serializers.DateField(required=False)
    project = serializers.UUIDField(required=False)
    building = serializers.UUIDField(required=False)
    phase = serializers.UUIDField(required=False)
    work_package = serializers.UUIDField(required=False)
    manager = serializers.UUIDField(required=False)
    status = serializers.CharField(
        required=False, help_text=f"Яке аз: {', '.join(analytics.all_statuses())}"
    )
    severity = serializers.CharField(
        required=False, help_text=f"Яке аз: {', '.join(analytics.all_severities())}"
    )

    def validate_status(self, value: str) -> str:
        return _one_of(value, analytics.all_statuses())

    def validate_severity(self, value: str) -> str:
        return _one_of(value, analytics.all_severities())

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        """Доира бояд ба пеш равад — вагарна ҷавоби холии гумроҳкунанда."""
        date_from = attrs.get("date_from")
        date_to = attrs.get("date_to")
        if date_from is not None and date_to is not None and date_from > date_to:
            raise serializers.ValidationError(
                {"date_from": "Санаи оғоз аз санаи анҷом дертар буда наметавонад."}
            )
        return attrs


class ConstructionTimelineQuerySerializer(ConstructionAnalyticsQuerySerializer):
    """Филтрҳои timeline — ҳамонҳо + навъ ва ID-и объект.

    ``status`` дар ин ҷо маънои ``to_status``-ро дорад: timeline рӯйхати
    ГУЗАРИШҲО аст ва саволи амалӣ «кӣ чиро ба фалон ҳолат гузаронд» мебошад.
    """

    entity_type = serializers.CharField(
        required=False, help_text=f"Яке аз: {', '.join(analytics.TIMELINE_ENTITY_TYPES)}"
    )
    entity_id = serializers.UUIDField(required=False)

    def validate_entity_type(self, value: str) -> str:
        return _one_of(value, analytics.TIMELINE_ENTITY_TYPES)


# =============================================================================
# Қисмҳои муштарак
# =============================================================================
class AnalyticsFiltersSerializer(serializers.Serializer):
    """Филтрҳои амалкунанда — echo, то клиент тахмин назанад."""

    project = serializers.CharField(read_only=True, allow_null=True)
    building = serializers.CharField(read_only=True, allow_null=True)
    phase = serializers.CharField(read_only=True, allow_null=True)
    work_package = serializers.CharField(read_only=True, allow_null=True)
    manager = serializers.CharField(read_only=True, allow_null=True)
    status = serializers.CharField(read_only=True, allow_null=True)
    severity = serializers.CharField(read_only=True, allow_null=True)


class _EnvelopeSerializer(serializers.Serializer):
    """Майдонҳои умумии ҳар ҷавоби analytics."""

    date_from = serializers.DateField(read_only=True, allow_null=True)
    date_to = serializers.DateField(read_only=True, allow_null=True)
    generated_at = serializers.DateTimeField(read_only=True)
    filters = AnalyticsFiltersSerializer(read_only=True)


# =============================================================================
# SUMMARY
# =============================================================================
class SummaryProgressSerializer(serializers.Serializer):
    projects = serializers.IntegerField(read_only=True)
    planned = serializers.CharField(read_only=True)
    actual = serializers.CharField(read_only=True)
    variance = serializers.CharField(read_only=True)
    at_risk_projects = serializers.IntegerField(read_only=True)


class SummaryScheduleSerializer(serializers.Serializer):
    milestones_total = serializers.IntegerField(read_only=True)
    achieved = serializers.IntegerField(read_only=True)
    missed = serializers.IntegerField(read_only=True)
    at_risk = serializers.IntegerField(read_only=True)
    completion_rate = serializers.CharField(read_only=True)


class SummaryTasksSerializer(serializers.Serializer):
    total = serializers.IntegerField(read_only=True)
    open = serializers.IntegerField(read_only=True)
    overdue = serializers.IntegerField(read_only=True)
    blocked = serializers.IntegerField(read_only=True)
    completed = serializers.IntegerField(read_only=True)
    completion_rate = serializers.CharField(read_only=True)


class SummaryDailyReportsSerializer(serializers.Serializer):
    total = serializers.IntegerField(read_only=True)
    submitted = serializers.IntegerField(read_only=True)
    approved = serializers.IntegerField(read_only=True)
    draft = serializers.IntegerField(read_only=True)


class SummaryInspectionsSerializer(serializers.Serializer):
    total = serializers.IntegerField(read_only=True)
    passed = serializers.IntegerField(read_only=True)
    failed = serializers.IntegerField(read_only=True)
    pass_rate = serializers.CharField(read_only=True)


class SummaryDefectsSerializer(serializers.Serializer):
    total = serializers.IntegerField(read_only=True)
    open = serializers.IntegerField(read_only=True)
    overdue = serializers.IntegerField(read_only=True)
    critical_open = serializers.IntegerField(read_only=True)


class SummaryDocumentsSerializer(serializers.Serializer):
    total = serializers.IntegerField(read_only=True)
    pending_review = serializers.IntegerField(read_only=True)
    superseded = serializers.IntegerField(read_only=True)
    unacknowledged = serializers.IntegerField(read_only=True)
    expired_certificates = serializers.IntegerField(read_only=True)
    expiring_certificates = serializers.IntegerField(read_only=True)


class ConstructionSummarySerializer(_EnvelopeSerializer):
    """Ҷавоби ``GET /construction/analytics/summary/``."""

    cached = serializers.BooleanField(read_only=True)
    progress = SummaryProgressSerializer(read_only=True)
    schedule = SummaryScheduleSerializer(read_only=True)
    tasks = SummaryTasksSerializer(read_only=True)
    daily_reports = SummaryDailyReportsSerializer(read_only=True)
    inspections = SummaryInspectionsSerializer(read_only=True)
    defects = SummaryDefectsSerializer(read_only=True)
    documents = SummaryDocumentsSerializer(read_only=True)


# =============================================================================
# PROGRESS
# =============================================================================
class ProgressTrendPointSerializer(serializers.Serializer):
    date = serializers.DateField(read_only=True)
    planned = serializers.CharField(read_only=True)
    actual = serializers.CharField(read_only=True)
    variance = serializers.CharField(read_only=True)
    projects = serializers.IntegerField(read_only=True)


class ProgressByPhaseSerializer(serializers.Serializer):
    node_id = serializers.CharField(read_only=True)
    code = serializers.CharField(read_only=True)
    name = serializers.CharField(read_only=True)
    planned = serializers.CharField(read_only=True)
    actual = serializers.CharField(read_only=True)
    variance = serializers.CharField(read_only=True)


class ProgressByBuildingSerializer(serializers.Serializer):
    building_id = serializers.CharField(read_only=True)
    node_count = serializers.IntegerField(read_only=True)
    planned = serializers.CharField(read_only=True)
    actual = serializers.CharField(read_only=True)
    variance = serializers.CharField(read_only=True)


class ConstructionProgressAnalyticsSerializer(_EnvelopeSerializer):
    """Ҷавоби ``GET /construction/analytics/progress/``."""

    projects = serializers.IntegerField(read_only=True)
    planned = serializers.CharField(read_only=True)
    actual = serializers.CharField(read_only=True)
    variance = serializers.CharField(read_only=True)
    average_delay_days = serializers.CharField(read_only=True)
    at_risk_projects = serializers.IntegerField(read_only=True)
    stale_projects = serializers.IntegerField(read_only=True)
    trend = ProgressTrendPointSerializer(many=True, read_only=True)
    by_phase = ProgressByPhaseSerializer(many=True, read_only=True)
    by_building = ProgressByBuildingSerializer(many=True, read_only=True)


# =============================================================================
# SCHEDULE
# =============================================================================
class ScheduleEntryMetricsSerializer(serializers.Serializer):
    total = serializers.IntegerField(read_only=True)
    not_started = serializers.IntegerField(read_only=True)
    in_progress = serializers.IntegerField(read_only=True)
    completed = serializers.IntegerField(read_only=True)
    on_time = serializers.IntegerField(read_only=True)
    finished_late = serializers.IntegerField(read_only=True)
    overdue = serializers.IntegerField(read_only=True)
    at_risk = serializers.IntegerField(read_only=True)
    on_time_rate = serializers.CharField(read_only=True)
    average_finish_delay_days = serializers.CharField(read_only=True, allow_null=True)
    average_overdue_days = serializers.CharField(read_only=True, allow_null=True)
    average_delay_days = serializers.CharField(read_only=True, allow_null=True)


class ScheduleMilestoneMetricsSerializer(serializers.Serializer):
    total = serializers.IntegerField(read_only=True)
    planned = serializers.IntegerField(read_only=True)
    at_risk = serializers.IntegerField(read_only=True)
    achieved = serializers.IntegerField(read_only=True)
    missed = serializers.IntegerField(read_only=True)
    cancelled = serializers.IntegerField(read_only=True)
    critical_open = serializers.IntegerField(read_only=True)
    completion_rate = serializers.CharField(read_only=True)
    on_time_rate = serializers.CharField(read_only=True)
    average_delay_days = serializers.CharField(read_only=True, allow_null=True)


class ConstructionScheduleAnalyticsSerializer(_EnvelopeSerializer):
    """Ҷавоби ``GET /construction/analytics/schedule/``."""

    entries = ScheduleEntryMetricsSerializer(read_only=True)
    milestones = ScheduleMilestoneMetricsSerializer(read_only=True)


# =============================================================================
# TASKS
# =============================================================================
class TaskStatusBreakdownSerializer(serializers.Serializer):
    draft = serializers.IntegerField(read_only=True)
    planned = serializers.IntegerField(read_only=True)
    ready = serializers.IntegerField(read_only=True)
    in_progress = serializers.IntegerField(read_only=True)
    blocked = serializers.IntegerField(read_only=True)
    on_hold = serializers.IntegerField(read_only=True)
    completed = serializers.IntegerField(read_only=True)
    verified = serializers.IntegerField(read_only=True)
    cancelled = serializers.IntegerField(read_only=True)


class ConstructionTaskAnalyticsSerializer(_EnvelopeSerializer):
    """Ҷавоби ``GET /construction/analytics/tasks/``."""

    total = serializers.IntegerField(read_only=True)
    by_status = TaskStatusBreakdownSerializer(read_only=True)
    open = serializers.IntegerField(read_only=True)
    overdue = serializers.IntegerField(read_only=True)
    blocked = serializers.IntegerField(read_only=True)
    unassigned = serializers.IntegerField(read_only=True)
    completion_rate = serializers.CharField(read_only=True)
    average_open_progress = serializers.CharField(read_only=True)
    average_verification_hours = serializers.CharField(read_only=True, allow_null=True)
    created_in_period = serializers.IntegerField(read_only=True)
    completed_in_period = serializers.IntegerField(read_only=True)
    verified_total = serializers.IntegerField(read_only=True)


# =============================================================================
# DAILY REPORTS
# =============================================================================
class DailyReportStatusBreakdownSerializer(serializers.Serializer):
    draft = serializers.IntegerField(read_only=True)
    submitted = serializers.IntegerField(read_only=True)
    approved = serializers.IntegerField(read_only=True)
    rejected = serializers.IntegerField(read_only=True)
    reopened = serializers.IntegerField(read_only=True)


class DailyReportMissingProjectSerializer(serializers.Serializer):
    project_id = serializers.CharField(read_only=True)
    expected_days = serializers.IntegerField(read_only=True)
    reported_days = serializers.IntegerField(read_only=True)
    missing_days = serializers.IntegerField(read_only=True)


class ConstructionDailyReportAnalyticsSerializer(_EnvelopeSerializer):
    """Ҷавоби ``GET /construction/analytics/daily-reports/``."""

    total = serializers.IntegerField(read_only=True)
    by_status = DailyReportStatusBreakdownSerializer(read_only=True)
    submitted = serializers.IntegerField(read_only=True)
    approved = serializers.IntegerField(read_only=True)
    submission_rate = serializers.CharField(read_only=True)
    approval_rate = serializers.CharField(read_only=True)
    average_approval_hours = serializers.CharField(read_only=True, allow_null=True)
    worker_count_reported = serializers.IntegerField(read_only=True)
    worker_count_detailed = serializers.IntegerField(read_only=True)
    worker_hours = serializers.CharField(read_only=True)
    equipment_entries = serializers.IntegerField(read_only=True)
    equipment_hours = serializers.CharField(read_only=True)
    equipment_downtime_hours = serializers.CharField(read_only=True)
    issues_total = serializers.IntegerField(read_only=True)
    issues_unresolved = serializers.IntegerField(read_only=True)
    issues_critical = serializers.IntegerField(read_only=True)
    missing_window_from = serializers.DateField(read_only=True)
    missing_window_to = serializers.DateField(read_only=True)
    expected_report_days = serializers.IntegerField(read_only=True)
    reported_days = serializers.IntegerField(read_only=True)
    missing_days = serializers.IntegerField(read_only=True)
    missing_by_project = DailyReportMissingProjectSerializer(many=True, read_only=True)


# =============================================================================
# INSPECTIONS
# =============================================================================
class InspectionStatusBreakdownSerializer(serializers.Serializer):
    draft = serializers.IntegerField(read_only=True)
    scheduled = serializers.IntegerField(read_only=True)
    in_progress = serializers.IntegerField(read_only=True)
    passed = serializers.IntegerField(read_only=True)
    failed = serializers.IntegerField(read_only=True)
    conditional = serializers.IntegerField(read_only=True)
    cancelled = serializers.IntegerField(read_only=True)


class CertificateMetricsSerializer(serializers.Serializer):
    total = serializers.IntegerField(read_only=True)
    draft = serializers.IntegerField(read_only=True)
    issued = serializers.IntegerField(read_only=True)
    revoked = serializers.IntegerField(read_only=True)
    expired = serializers.IntegerField(read_only=True)
    expiring_soon = serializers.IntegerField(read_only=True)


class ConstructionInspectionAnalyticsSerializer(_EnvelopeSerializer):
    """Ҷавоби ``GET /construction/analytics/inspections/``."""

    total = serializers.IntegerField(read_only=True)
    by_status = InspectionStatusBreakdownSerializer(read_only=True)
    decided = serializers.IntegerField(read_only=True)
    pass_rate = serializers.CharField(read_only=True)
    fail_rate = serializers.CharField(read_only=True)
    conditional_rate = serializers.CharField(read_only=True)
    repeat_count = serializers.IntegerField(read_only=True)
    repeat_rate = serializers.CharField(read_only=True)
    average_reopened = serializers.CharField(read_only=True)
    overdue_conditions = serializers.IntegerField(read_only=True)
    average_duration_hours = serializers.CharField(read_only=True, allow_null=True)
    items_checked = serializers.IntegerField(read_only=True)
    items_failed = serializers.IntegerField(read_only=True)
    item_fail_rate = serializers.CharField(read_only=True)
    critical_failures = serializers.IntegerField(read_only=True)
    inspections_with_critical_failure = serializers.IntegerField(read_only=True)
    corrective_actions_required = serializers.IntegerField(read_only=True)
    certificates = CertificateMetricsSerializer(read_only=True)


# =============================================================================
# DEFECTS
# =============================================================================
class DefectStatusBreakdownSerializer(serializers.Serializer):
    resolved = serializers.IntegerField(read_only=True)
    verified = serializers.IntegerField(read_only=True)
    rejected = serializers.IntegerField(read_only=True)
    cancelled = serializers.IntegerField(read_only=True)


class DefectSeverityBreakdownSerializer(serializers.Serializer):
    low = serializers.IntegerField(read_only=True)
    medium = serializers.IntegerField(read_only=True)
    high = serializers.IntegerField(read_only=True)
    critical = serializers.IntegerField(read_only=True)


class DefectCategoryRowSerializer(serializers.Serializer):
    code = serializers.CharField(read_only=True)
    name = serializers.CharField(read_only=True)
    total = serializers.IntegerField(read_only=True)
    open = serializers.IntegerField(read_only=True)
    critical = serializers.IntegerField(read_only=True)


class DefectLocationRowSerializer(serializers.Serializer):
    location_id = serializers.CharField(read_only=True)
    #: Ном қасдан ``location_label`` аст, на ``label``: ``label`` дар
    #: ``rest_framework.fields.Field`` аллакай атрибути худи framework
    #: (``str | None``) мебошад ва майдони ҳамном онро бознависӣ мекард —
    #: mypy инро ҳамчун override-и номувофиқ мегирад. Префикс ҳамзамон
    #: ҷуфти ``location_id``/``location_label``-ро дар ҷавоб равшантар мекунад.
    location_label = serializers.CharField(read_only=True)
    kind = serializers.CharField(read_only=True)
    total = serializers.IntegerField(read_only=True)
    open = serializers.IntegerField(read_only=True)


class ConstructionDefectAnalyticsSerializer(_EnvelopeSerializer):
    """Ҷавоби ``GET /construction/analytics/defects/``."""

    total = serializers.IntegerField(read_only=True)
    open = serializers.IntegerField(read_only=True)
    closed = serializers.IntegerField(read_only=True)
    overdue = serializers.IntegerField(read_only=True)
    critical_open = serializers.IntegerField(read_only=True)
    unassigned = serializers.IntegerField(read_only=True)
    by_status = DefectStatusBreakdownSerializer(read_only=True)
    by_severity = DefectSeverityBreakdownSerializer(read_only=True)
    reopened_count = serializers.IntegerField(read_only=True)
    reopen_rate = serializers.CharField(read_only=True)
    average_resolution_hours = serializers.CharField(read_only=True, allow_null=True)
    average_verification_hours = serializers.CharField(read_only=True, allow_null=True)
    by_category = DefectCategoryRowSerializer(many=True, read_only=True)
    by_location = DefectLocationRowSerializer(many=True, read_only=True)


# =============================================================================
# DOCUMENTS
# =============================================================================
class DocumentStatusBreakdownSerializer(serializers.Serializer):
    draft = serializers.IntegerField(read_only=True)
    under_review = serializers.IntegerField(read_only=True)
    approved = serializers.IntegerField(read_only=True)
    rejected = serializers.IntegerField(read_only=True)
    issued = serializers.IntegerField(read_only=True)
    superseded = serializers.IntegerField(read_only=True)
    archived = serializers.IntegerField(read_only=True)


class DocumentApprovalMetricsSerializer(serializers.Serializer):
    total = serializers.IntegerField(read_only=True)
    pending = serializers.IntegerField(read_only=True)
    approved = serializers.IntegerField(read_only=True)
    rejected = serializers.IntegerField(read_only=True)
    average_decision_hours = serializers.CharField(read_only=True, allow_null=True)


class DocumentDistributionMetricsSerializer(serializers.Serializer):
    total = serializers.IntegerField(read_only=True)
    issued = serializers.IntegerField(read_only=True)
    acknowledged = serializers.IntegerField(read_only=True)
    unacknowledged = serializers.IntegerField(read_only=True)
    overdue_acknowledgement = serializers.IntegerField(read_only=True)
    acknowledgement_rate = serializers.CharField(read_only=True)
    average_acknowledgement_hours = serializers.CharField(read_only=True, allow_null=True)


class ConstructionDocumentAnalyticsSerializer(_EnvelopeSerializer):
    """Ҷавоби ``GET /construction/analytics/documents/``."""

    total = serializers.IntegerField(read_only=True)
    by_status = DocumentStatusBreakdownSerializer(read_only=True)
    pending_review = serializers.IntegerField(read_only=True)
    superseded = serializers.IntegerField(read_only=True)
    without_revision = serializers.IntegerField(read_only=True)
    approvals = DocumentApprovalMetricsSerializer(read_only=True)
    distributions = DocumentDistributionMetricsSerializer(read_only=True)
    certificates = CertificateMetricsSerializer(read_only=True)


# =============================================================================
# TIMELINE
# =============================================================================
class ConstructionTimelineEventSerializer(serializers.ModelSerializer):
    """Як рӯйдоди ягонаи домен аз ``ConstructionStatusHistory``.

    Ном қасдан бо префикси ``Construction`` аст: ``apps.crm.serializers_timeline``
    аллакай ``TimelineEventSerializer`` дорад ва drf-spectacular компонентҳоро
    аз рӯи номи СИНФ (бе суффикси ``Serializer``) месозад — ду синфи ҳамном ду
    схемаи гуногунро зери як ном мегузоштанд ва огоҳии бархӯрд медоданд.

    ``changed_by_name`` аз объекти аллакай ``select_related``-шуда мехонад ва
    ЯГОН пурсиши иловагӣ намеорад (ниг. ``UserNameField``).
    """

    changed_by_name = UserNameField(source="changed_by")

    class Meta:
        model = ConstructionStatusHistory
        fields = [
            "id",
            "entity_type",
            "entity_id",
            "project",
            "from_status",
            "to_status",
            "reason",
            "changed_by",
            "changed_by_name",
            "occurred_at",
            "metadata",
        ]
        read_only_fields = fields
