"""Serializer-ҳои analytics-и CRM.

Ду хусусияти ин файл:

1. **Ҳеҷ ``ModelSerializer`` нест.** Ҷавоби analytics модел надорад — он
   ``dict``-и аз якчанд aggregate ҳосилшуда аст, бинобар ин ҳама serializer-ҳои
   ҷавоб ``serializers.Serializer``-и танҳо-хониш мебошанд. Вазифаи асосии онҳо
   ҚАРОРДОД аст: ҳар endpoint дар OpenAPI схемаи пурраи худро дорад (0 огоҳии
   «unable to guess»).
2. **Пул ва ҳиссаҳо — сатр.** Ҳамаи маблағҳо ``Decimal``-и ҳамчун САТР
   renderшуда мебошанд (мутобиқи ``COERCE_DECIMAL_TO_STRING``); ҳиссаҳо
   (``*_rate``/``conversion_*``) сатри Decimal-и 0..1 бо 4 рақаманд, рӯз/соат —
   бо 2 рақам. Дар схема онҳо ``CharField`` мебошанд, то клиент онҳоро ҳамчун
   сатри дақиқ (на float) хонад.
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers


class AnalyticsQuerySerializer(serializers.Serializer):
    """Филтрҳои query-string-и умумии ҳар ҳашт endpoint.

    Ҳамаи майдонҳо ихтиёрианд. Агар ``date_from``/``date_to`` дода нашавад,
    давраи пешфарз 90 рӯзи охир аст — давраи амалкунанда дар ҷавоб
    (``date_from``/``date_to``) бармегардад.
    """

    date_from = serializers.DateTimeField(required=False)
    date_to = serializers.DateTimeField(required=False)
    project = serializers.UUIDField(required=False)
    building = serializers.UUIDField(required=False)
    sales_team = serializers.UUIDField(required=False)
    assigned_to = serializers.UUIDField(required=False)
    lead_source = serializers.UUIDField(required=False)
    deal_stage = serializers.UUIDField(required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        """Доираи сана бояд ба пеш равад — вагарна ҷавоби холии гумроҳкунанда."""
        date_from = attrs.get("date_from")
        date_to = attrs.get("date_to")
        if date_from is not None and date_to is not None and date_from > date_to:
            raise serializers.ValidationError(
                {"date_from": "Санаи оғоз аз санаи анҷом дертар буда наметавонад."}
            )
        return attrs


class _AnalyticsEnvelopeSerializer(serializers.Serializer):
    """Майдонҳои умумии ҳар ҷавоб: scope ва давраи амалкунанда."""

    scope = serializers.ChoiceField(choices=("own", "team", "company"), read_only=True)
    date_from = serializers.DateTimeField(read_only=True)
    date_to = serializers.DateTimeField(read_only=True)


# --- SUMMARY ------------------------------------------------------------------
class AnalyticsSummarySerializer(_AnalyticsEnvelopeSerializer):
    """Рақамҳои асосии dashboard."""

    new_leads = serializers.IntegerField(read_only=True)
    unassigned_leads = serializers.IntegerField(read_only=True)
    hot_leads = serializers.IntegerField(read_only=True)
    overdue_followups = serializers.IntegerField(read_only=True)
    today_activities = serializers.IntegerField(read_only=True)
    today_showings = serializers.IntegerField(read_only=True)
    active_holds = serializers.IntegerField(read_only=True)
    expiring_holds = serializers.IntegerField(read_only=True)
    pipeline_value = serializers.CharField(read_only=True)
    weighted_pipeline_value = serializers.CharField(read_only=True)
    won_this_period = serializers.IntegerField(read_only=True)
    conversion_rate = serializers.CharField(read_only=True)


# --- FUNNEL -------------------------------------------------------------------
class FunnelStepSerializer(serializers.Serializer):
    """Як қадами воронка — ҳисоб аз ҷадвалҳои ТАЪРИХ."""

    step = serializers.CharField(read_only=True)
    count = serializers.IntegerField(read_only=True)
    conversion_from_previous = serializers.CharField(read_only=True)
    conversion_from_start = serializers.CharField(read_only=True)
    drop_off = serializers.IntegerField(read_only=True)
    avg_transition_days = serializers.CharField(read_only=True, allow_null=True)


class AnalyticsFunnelSerializer(_AnalyticsEnvelopeSerializer):
    steps = FunnelStepSerializer(many=True, read_only=True)


# --- PIPELINE -----------------------------------------------------------------
class PipelineStageRefSerializer(serializers.Serializer):
    """Истиноди марҳила: ID, коди устувор ва номи намоишӣ."""

    id = serializers.CharField(read_only=True)
    code = serializers.CharField(read_only=True)
    name = serializers.CharField(read_only=True)


class PipelineStageSerializer(serializers.Serializer):
    """Метрикаи як марҳилаи фаъоли кушода."""

    stage = PipelineStageRefSerializer(read_only=True)
    deal_count = serializers.IntegerField(read_only=True)
    total_value = serializers.CharField(read_only=True)
    weighted_value = serializers.CharField(read_only=True)
    average_value = serializers.CharField(read_only=True, allow_null=True)
    average_age_days = serializers.CharField(read_only=True, allow_null=True)
    stale_count = serializers.IntegerField(read_only=True)
    expected_close_value = serializers.CharField(read_only=True)


class AnalyticsPipelineSerializer(_AnalyticsEnvelopeSerializer):
    stale_days = serializers.IntegerField(read_only=True)
    stale_definition = serializers.CharField(read_only=True)
    stages = PipelineStageSerializer(many=True, read_only=True)


# --- SOURCES ------------------------------------------------------------------
class SourceRowSerializer(serializers.Serializer):
    """Самаранокии як манбаъ; lead-ҳои бе манбаъ — сатри ``code="unknown"``."""

    # Номи майдон қарордоди API аст (``{"source": null, "code": "unknown"}``);
    # metaclass-и DRF атрибутро ба ``_declared_fields`` мекӯчонад, бинобар ин
    # бо ``Field.source``-и асосӣ бархӯрди воқеӣ нест — танҳо mypy онро мебинад.
    source = serializers.CharField(read_only=True, allow_null=True)  # type: ignore[assignment]
    code = serializers.CharField(read_only=True)
    name = serializers.CharField(read_only=True)
    lead_count = serializers.IntegerField(read_only=True)
    qualified_count = serializers.IntegerField(read_only=True)
    opportunity_count = serializers.IntegerField(read_only=True)
    reservation_count = serializers.IntegerField(read_only=True)
    won_count = serializers.IntegerField(read_only=True)
    conversion_rate = serializers.CharField(read_only=True)
    pipeline_value = serializers.CharField(read_only=True)
    average_deal_value = serializers.CharField(read_only=True, allow_null=True)


class AnalyticsSourcesSerializer(_AnalyticsEnvelopeSerializer):
    sources = SourceRowSerializer(many=True, read_only=True)


# --- AGENTS -------------------------------------------------------------------
class AgentRefSerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    display_name = serializers.CharField(read_only=True)


class AgentRowSerializer(serializers.Serializer):
    """Самаранокии як agent дар доираи permission scope."""

    agent = AgentRefSerializer(read_only=True)
    assigned_leads = serializers.IntegerField(read_only=True)
    new_leads = serializers.IntegerField(read_only=True)
    qualified_leads = serializers.IntegerField(read_only=True)
    active_deals = serializers.IntegerField(read_only=True)
    pipeline_value = serializers.CharField(read_only=True)
    weighted_value = serializers.CharField(read_only=True)
    activities_completed = serializers.IntegerField(read_only=True)
    overdue_activities = serializers.IntegerField(read_only=True)
    showings_completed = serializers.IntegerField(read_only=True)
    reservations_created = serializers.IntegerField(read_only=True)
    reservations_confirmed = serializers.IntegerField(read_only=True)
    conversion_rate = serializers.CharField(read_only=True)
    avg_first_response_hours = serializers.CharField(read_only=True, allow_null=True)


class AnalyticsAgentsSerializer(_AnalyticsEnvelopeSerializer):
    agents = AgentRowSerializer(many=True, read_only=True)


# --- ACTIVITIES ---------------------------------------------------------------
class AnalyticsActivitiesSerializer(_AnalyticsEnvelopeSerializer):
    """Фаъолият: тақсимот, анҷомшуда ва мӯҳлатгузашта (snapshot)."""

    by_status = serializers.DictField(child=serializers.IntegerField(), read_only=True)
    completed_in_period = serializers.IntegerField(read_only=True)
    overdue_now = serializers.IntegerField(read_only=True)
    avg_completion_hours = serializers.CharField(read_only=True, allow_null=True)


# --- SHOWINGS -----------------------------------------------------------------
class AnalyticsShowingsSerializer(_AnalyticsEnvelopeSerializer):
    """Намоишҳо: ҳолат, натиҷа ва ояндаи наздик (snapshot)."""

    by_status = serializers.DictField(child=serializers.IntegerField(), read_only=True)
    total_in_period = serializers.IntegerField(read_only=True)
    no_show_rate = serializers.CharField(read_only=True)
    completed_in_period = serializers.IntegerField(read_only=True)
    upcoming_7_days = serializers.IntegerField(read_only=True)


# --- RESERVATIONS -------------------------------------------------------------
class ReservationsCurrentSerializer(serializers.Serializer):
    """Snapshot-и ҷорӣ — БЕ филтри сана."""

    active_holds = serializers.IntegerField(read_only=True)
    expiring_soon = serializers.IntegerField(read_only=True)
    reserved_inventory_value = serializers.CharField(read_only=True)


class ReservationsPeriodSerializer(serializers.Serializer):
    """Метрикаи таърихии давраи филтр."""

    confirmed = serializers.IntegerField(read_only=True)
    expired = serializers.IntegerField(read_only=True)
    cancelled = serializers.IntegerField(read_only=True)
    released = serializers.IntegerField(read_only=True)
    avg_hold_duration_hours = serializers.CharField(read_only=True, allow_null=True)
    confirmation_rate = serializers.CharField(read_only=True)
    expiry_rate = serializers.CharField(read_only=True)


class AnalyticsReservationsSerializer(_AnalyticsEnvelopeSerializer):
    """Snapshot (``current``) ва давра (``period``) ҚАСДАН ҷудо гурӯҳбандӣ шудаанд."""

    current = ReservationsCurrentSerializer(read_only=True)
    period = ReservationsPeriodSerializer(read_only=True)
