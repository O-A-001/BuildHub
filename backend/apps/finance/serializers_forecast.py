"""Serializer-ҳои пешбинӣ, тафовут ва ҷараёни пул (Phase 7.7).

Ҳамон қарордоди мавҷҳои пешин: serializer танҳо ШАКЛро месанҷад (навъ, ҳудуд,
ҳатмӣ будан). Ҳар қоидае, ки ба ҳолати база вобаста аст — сабаби ҳатмии усули
дастӣ, идемпотентии snapshot, давраи молиявӣ — дар ``services_forecast`` бо
транзаксия ва қулф иҷро мешавад.

*** ЧАРО ҲАМАИ РАҚАМҲОИ ҲИСОБ ТАНҲО-ХОНДАНӢ-АНД ***

``etc``/``eac``/``vac`` ва ҳашт рақами дигар аз формула меоянд. Агар клиент
метавонист яке аз онҳоро фиристад, ду ҳақиқат пайдо мешуд — рақами
фиристодашуда ва рақами ҳисобшуда — ва фарқи онҳо танҳо дар ҷаласаи роҳбарият
ошкор мешуд. Serializer-и воридот (``ProjectForecastWriteSerializer``) МАҲЗ се
майдони танзимро дорад ва дигар ҳеҷ чиз.

*** ЧАРО ``ProjectForecastSnapshot`` SERIALIZER-И НАВИШТ НАДОРАД ***

Snapshot тағйирнопазир аст (ниг. ``models_forecast``). Serializer-и навишт
роҳи техникии тағйир додани далели таърихӣ месохт — ҳатто агар view онро
ҳозир истифода намебурд.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from rest_framework import serializers

from .models_forecast import (
    PERIOD_LENGTH,
    ProjectCashFlowEntry,
    ProjectForecast,
    ProjectForecastSnapshot,
)
from .services_forecast import DEFAULT_CASH_FLOW_MONTHS, MAX_CASH_FLOW_MONTHS

#: Пул: 16.2 — ҳамон қарордоди модел.
_MONEY_KWARGS: dict[str, Any] = {"max_digits": 16, "decimal_places": 2}
#: Рақами ҳисобшуда: ҳамеша танҳо-хонданӣ.
_MONEY_OUT: dict[str, Any] = {**_MONEY_KWARGS, "read_only": True}


class ProjectForecastSerializer(serializers.ModelSerializer):
    """Намоиши ТАНЗИМИ пешбинӣ (бе рақамҳои ҳисоб — онҳо ҷудо меоянд)."""

    class Meta:
        model = ProjectForecast
        fields = [
            "id",
            "project",
            "currency",
            "etc_method",
            "etc_amount",
            "manual_reason",
            "last_calculated_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ProjectForecastWriteSerializer(serializers.Serializer):
    """Воридоти танзим — маҳз се майдон ва ``expected_version``.

    ``expected_version`` дар сатҳи serializer ИХТИЁРӢ аст ва дар сатҳи service
    ҳатмӣ мешавад, ҳамин ки сатр вуҷуд дошта бошад (ниг.
    ``services_forecast.set_forecast``): аввалин POST сатр насохта version
    надорад, вале ҳар POST-и баъдӣ бе он бесадо навишти рақибро гум мекард.
    """

    etc_method = serializers.ChoiceField(choices=ProjectForecast.EtcMethod.choices)
    etc_amount = serializers.DecimalField(
        **_MONEY_KWARGS, required=False, allow_null=True, min_value=Decimal("0")
    )
    #: ҲАТМӢ мешавад, агар ``etc_method="manual"`` бошад — санҷиш дар service
    #: ва дар сатҳи БАЗА (``ck_project_forecast_manual_reason``).
    manual_reason = serializers.CharField(required=False, allow_blank=True, default="")
    currency = serializers.RegexField(
        regex=r"^[A-Z]{3}$",
        required=False,
        default="TJS",
        error_messages={"invalid": "Асъор бояд коди се-ҳарфаи ISO 4217 бошад (масалан TJS)."},
    )
    expected_version = serializers.IntegerField(required=False, allow_null=True, min_value=0)


class ForecastCalculationSerializer(serializers.Serializer):
    """Рақамҳои ҳисоб — ҳама танҳо-хонданӣ, ҳеҷ калиди «ҷамъи умумӣ» нест.

    ``accrual`` дар ҷавоб ҲАСТ, вале ба ``eac`` дохил намешавад — ниг.
    docstring-и ``services_forecast``.
    """

    project_id = serializers.CharField(read_only=True)
    currency = serializers.CharField(read_only=True)
    etc_method = serializers.CharField(read_only=True)
    effective_etc_method = serializers.CharField(read_only=True)
    original_budget = serializers.DecimalField(**_MONEY_OUT)
    current_budget = serializers.DecimalField(**_MONEY_OUT)
    committed = serializers.DecimalField(**_MONEY_OUT)
    accrual = serializers.DecimalField(**_MONEY_OUT)
    actual = serializers.DecimalField(**_MONEY_OUT)
    paid = serializers.DecimalField(**_MONEY_OUT)
    actual_against_commitments = serializers.DecimalField(**_MONEY_OUT)
    remaining_commitment = serializers.DecimalField(**_MONEY_OUT)
    #: Ҳиссаи ``0…1`` ё ``null``, агар apps/construction ҳанӯз ҷамъбаст надошта
    #: бошад. ``null`` ва ``0`` ду ҳолати ГУНОГУНанд.
    progress = serializers.DecimalField(
        max_digits=5, decimal_places=4, read_only=True, allow_null=True
    )
    etc = serializers.DecimalField(**_MONEY_OUT)
    eac = serializers.DecimalField(**_MONEY_OUT)
    vac = serializers.DecimalField(**_MONEY_OUT)
    calculated_at = serializers.DateTimeField(read_only=True)


class ProjectForecastDetailSerializer(serializers.Serializer):
    """Ҷавоби ``GET/POST …/forecast/`` — танзим + рақамҳо дар ЯК ҷавоб.

    Ду дархости ҷудо (танзим ва ҳисоб) маънои онро дошт, ки саҳифа рақамҳоро
    бо усули КӮҲНА нишон медиҳад, то дархости дуюм бирасад.
    """

    forecast = ProjectForecastSerializer(read_only=True, allow_null=True)
    calculation = ForecastCalculationSerializer(read_only=True)


class ProjectForecastSnapshotSerializer(serializers.ModelSerializer):
    """Намоиши snapshot — ҳамаи майдонҳо танҳо-хонданӣ (ниг. docstring-и модул)."""

    class Meta:
        model = ProjectForecastSnapshot
        fields = [
            "id",
            "project",
            "period",
            "taken_at",
            "original_budget",
            "current_budget",
            "committed",
            "actual",
            "paid",
            "remaining_commitment",
            "etc",
            "eac",
            "vac",
            "payload",
            "created_by",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class ForecastSnapshotCreateSerializer(serializers.Serializer):
    """Воридоти ``POST …/forecast/snapshots/``.

    ``period`` ихтиёрист — набудани он маънои «моҳи ҷорӣ» дорад, ки дар 95%-и
    ҳолатҳо маҳз ҳамон аст. Формати ``YYYY-MM`` дар
    ``services_forecast.normalize_period`` тафтиш мешавад: як ҷои ҳақиқат
    барои API, воридот ва Celery.
    """

    period = serializers.CharField(
        required=False, allow_blank=True, max_length=PERIOD_LENGTH, default=""
    )


class ForecastSnapshotQuerySerializer(serializers.Serializer):
    """Филтри рӯйхати snapshot-ҳо.

    ``limit`` ҳадди сахт дорад: таърихи лоиҳаи чандсола садҳо сатр аст ва
    ҷавоби бемаҳдуд ҳам шабака ҳам браузерро мекушт.
    """

    limit = serializers.IntegerField(required=False, min_value=1, max_value=120, default=24)
    period = serializers.CharField(
        required=False, allow_blank=True, max_length=PERIOD_LENGTH, default=""
    )


class CashFlowQuerySerializer(serializers.Serializer):
    """Филтри ҷадвали пул — ``months`` бо ҳадди сахт (ниг. ``MAX_CASH_FLOW_MONTHS``)."""

    months = serializers.IntegerField(
        required=False,
        min_value=1,
        max_value=MAX_CASH_FLOW_MONTHS,
        default=DEFAULT_CASH_FLOW_MONTHS,
    )


class CashFlowRowSerializer(serializers.Serializer):
    """Як моҳи ҷадвал — се рақами ҶУДО, ки ҳеҷ гоҳ ҷамъ намешаванд."""

    period = serializers.CharField(read_only=True)
    planned_outgoing = serializers.DecimalField(**_MONEY_OUT)
    actual_paid = serializers.DecimalField(**_MONEY_OUT)
    forecast_outgoing = serializers.DecimalField(**_MONEY_OUT)
    notes = serializers.CharField(read_only=True, allow_blank=True)


class ProjectCashFlowEntrySerializer(serializers.ModelSerializer):
    """Сатри захирашудаи ҷадвал — навишт танҳо аз ``refresh_cash_flow``."""

    class Meta:
        model = ProjectCashFlowEntry
        fields = [
            "id",
            "project",
            "period",
            "planned_outgoing",
            "actual_paid",
            "forecast_outgoing",
            "notes",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields
