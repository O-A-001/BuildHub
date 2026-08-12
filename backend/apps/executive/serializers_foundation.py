"""Serializer-ҳои пойдевори Маркази назорат (Phase 10 W0).

*** ЧАРО ТАЪРИФИ KPI ``CharField`` АСТ, НА ``ChoiceField`` ***

``code``/``domain``/``unit``/``direction`` аз РЕЕСТРИ КОД меоянд ва корбар
онҳоро ҳеҷ гоҳ намефиристад — ин майдонҳо танҳо read-only-и ҳисоботӣ
мебошанд. ``ChoiceField`` ин ҷо ду зарар медошт: drf-spectacular барои ҳар
кадоме компоненти ``enum`` месохт (чор enum-и нав, ки бо ``status``/``kind``-и
доменҳои пешин бархӯрд мекунад) ва ҳар KPI-и нав схемаи оммавиро вайрон
мекард. Валидатсияи воқеӣ дар ҷои ХУДАШ — ``services_kpi.validate_target_payload``
— меравад ва хатои домениро (``KPI_NOT_FOUND``) медиҳад, на ``400``-и умумӣ.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.common import exceptions as err

from . import services_kpi
from .kpi_registry import KPI_REGISTRY
from .models_foundation import (
    ExecutiveDashboardPreference,
    ExecutiveKPITarget,
    ExecutiveSavedView,
)

__all__ = [
    "ExecutiveKPIDetailSerializer",
    "ExecutiveKPISerializer",
    "ExecutivePreferenceSerializer",
    "ExecutivePreferenceWriteSerializer",
    "ExecutiveSavedViewSerializer",
    "ExecutiveSavedViewWriteSerializer",
    "KPITargetSerializer",
    "KPITargetWriteSerializer",
]

#: Ҳадди рӯйхатҳои JSON-и танзимот. Он ҷои валидатсияи схема НЕСТ — вазифаи
#: ягонаи он пешгирии сатри бемаҳдуд дар база аст (корбар метавонад ҳазор
#: калид фиристад ва ҷадвалро варам кунад).
MAX_WIDGET_KEYS = 100
MAX_WIDGET_KEY_LENGTH = 64


# =============================================================================
# Реестри KPI (read-only)
# =============================================================================
class ExecutiveKPITargetInlineSerializer(serializers.ModelSerializer):
    """Ҳадафи амалкунанда дар дохили сатри KPI."""

    class Meta:
        model = ExecutiveKPITarget
        fields = [
            "id",
            "target_value",
            "warning_threshold",
            "critical_threshold",
            "effective_from",
            "effective_to",
            "project",
        ]
        read_only_fields = fields


class ExecutiveKPISerializer(serializers.Serializer):
    """Як сатри реестри KPI + ҳадафи ҷории он.

    ``value`` ва ``status`` дар ин мавҷ ҚАСДАН НЕСТАНД: ҳисоби қимат ба мавҷи
    оянда тааллуқ дорад ва майдони «ҳамеша null» дар қарордоди оммавӣ бадтар
    аз набудани майдон аст — мизоҷ онро ҳамчун «сифр» мехонад.
    """

    code = serializers.CharField(read_only=True)
    name_key = serializers.CharField(read_only=True)
    domain = serializers.CharField(read_only=True)
    unit = serializers.CharField(read_only=True)
    direction = serializers.CharField(read_only=True)
    source_domain = serializers.CharField(read_only=True)
    description_key = serializers.CharField(read_only=True)
    accepts_target = serializers.BooleanField(read_only=True)
    target = ExecutiveKPITargetInlineSerializer(read_only=True, allow_null=True)


class ExecutiveKPIDetailSerializer(ExecutiveKPISerializer):
    """Таърифи як KPI. Ҳозир айнан ҳамон майдонҳо, вале компоненти ҶУДО —
    то мавҷи оянда ба detail майдон илова кунад ва рӯйхатро вайрон накунад."""


# =============================================================================
# Ҳадафҳои KPI
# =============================================================================
class KPITargetSerializer(serializers.ModelSerializer):
    """Хониши ҳадаф."""

    class Meta:
        model = ExecutiveKPITarget
        fields = [
            "id",
            "kpi_code",
            "project",
            "portfolio",
            "target_value",
            "warning_threshold",
            "critical_threshold",
            "effective_from",
            "effective_to",
            "note",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "portfolio", "row_version", "created_at", "updated_at"]


class KPITargetWriteSerializer(serializers.ModelSerializer):
    """Сохтан/таҳрири ҳадаф.

    ``portfolio`` дар рӯйхат НЕСТ: он сутуни резервии мавҷи оянда аст ва ҳеҷ
    endpoint-и ин мавҷ ба он наменависад (ниг. ``models_foundation``).
    """

    expected_version = serializers.IntegerField(required=False, write_only=True)

    class Meta:
        model = ExecutiveKPITarget
        fields = [
            "kpi_code",
            "project",
            "target_value",
            "warning_threshold",
            "critical_threshold",
            "effective_from",
            "effective_to",
            "note",
            "expected_version",
        ]

    def validate_kpi_code(self, value: str) -> str:
        # Коди бегона → 404-и домен, KPI-и маълумотӣ → 422-и домен.
        services_kpi.validate_target_payload(value)
        return value

    def validate_project(self, value):
        """Лоиҳаи ширкати дигар ҳатто ҳамчун ID қабул намешавад."""
        company = self.context.get("company")
        if value is not None and company is not None and value.company_id != company.id:
            raise err.ExecutiveWrongTenant(details={"project": str(value.pk)})
        return value

    def validate(self, attrs):
        attrs = super().validate(attrs)
        instance = self.instance

        def _current(name):
            if name in attrs:
                return attrs[name]
            return getattr(instance, name, None)

        start = _current("effective_from")
        end = _current("effective_to")
        if start is not None and end is not None and end < start:
            raise err.ExecutiveDateRangeInvalid(
                details={"effective_from": str(start), "effective_to": str(end)}
            )

        # Ҳадҳо бояд ба ҶИҲАТИ KPI мувофиқ бошанд, вагарна ҳисоби
        # ``target_status`` натиҷаи бемаъно медиҳад (масалан ҳадди огоҳии
        # БОЛОТАР аз ҳадаф дар KPI-и «зиёдтар беҳтар» ҳеҷ гоҳ фаъол намешавад).
        kpi_code = _current("kpi_code")
        definition = KPI_REGISTRY.get(kpi_code) if kpi_code else None
        goal = _current("target_value")
        warning = _current("warning_threshold")
        critical = _current("critical_threshold")
        if definition is not None and goal is not None:
            self._check_threshold_order(definition.direction, goal, warning, critical)

        # Такрори ҳадафи ФАЪОЛ → 409-и ошкор, на 500-и constraint-и база.
        if end is None and kpi_code:
            self._check_active_duplicate(kpi_code, _current("project"))
        return attrs

    def _check_active_duplicate(self, kpi_code: str, project) -> None:
        company = self.context.get("company")
        if company is None:
            return
        clash = ExecutiveKPITarget.objects.for_company(company).filter(
            kpi_code=kpi_code, effective_to__isnull=True
        )
        clash = (
            clash.filter(project__isnull=True) if project is None else clash.filter(project=project)
        )
        # ``getattr`` бо пешфарз: ``self.instance`` дар ``many=True`` рӯйхат
        # шуда метавонад — ин serializer ҳеҷ гоҳ чунин истифода намешавад,
        # вале навъи эълоншуда онро иҷозат медиҳад.
        current_pk = getattr(self.instance, "pk", None)
        if current_pk is not None:
            clash = clash.exclude(pk=current_pk)
        if clash.exists():
            raise err.Conflict(
                "Барои ин KPI аллакай ҳадафи фаъол вуҷуд дорад — аввал онро хотима диҳед.",
                details={"kpi_code": kpi_code, "project": str(project.pk) if project else None},
            )

    @staticmethod
    def _check_threshold_order(direction: str, goal, warning, critical) -> None:
        from .kpi_registry import KPIDirection

        if direction == KPIDirection.HIGHER_IS_BETTER:
            # critical <= warning <= target
            ordered = [v for v in (critical, warning, goal) if v is not None]
            if ordered != sorted(ordered):
                raise err.KPITargetInvalid(
                    "Барои KPI-и «зиёдтар беҳтар» тартиб бояд critical ≤ warning ≤ target бошад.",
                    details={"direction": direction},
                )
        elif direction == KPIDirection.LOWER_IS_BETTER:
            # target <= warning <= critical
            ordered = [v for v in (goal, warning, critical) if v is not None]
            if ordered != sorted(ordered):
                raise err.KPITargetInvalid(
                    "Барои KPI-и «камтар беҳтар» тартиб бояд target ≤ warning ≤ critical бошад.",
                    details={"direction": direction},
                )
        elif direction == KPIDirection.TARGET_RANGE:
            # Ҳадҳо ИНҲИРОФанд: ҳарду бояд мусбат ва warning <= critical бошанд.
            for name, value in (("warning_threshold", warning), ("critical_threshold", critical)):
                if value is not None and value < 0:
                    raise err.KPITargetInvalid(
                        "Инҳирофи иҷозатдодашуда манфӣ буда наметавонад.",
                        details={"field": name},
                    )
            if warning is not None and critical is not None and warning > critical:
                raise err.KPITargetInvalid(
                    "Инҳирофи огоҳӣ аз инҳирофи бӯҳронӣ калон буда наметавонад.",
                    details={"direction": direction},
                )


# =============================================================================
# Танзимоти мизи корӣ
# =============================================================================
class ExecutivePreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExecutiveDashboardPreference
        fields = [
            "id",
            "card_order",
            "hidden_widgets",
            "default_project",
            "default_portfolio",
            "date_range_code",
            "compact",
            "row_version",
            "updated_at",
        ]
        read_only_fields = ["id", "default_portfolio", "row_version", "updated_at"]


class ExecutivePreferenceWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExecutiveDashboardPreference
        fields = [
            "card_order",
            "hidden_widgets",
            "default_project",
            "date_range_code",
            "compact",
        ]

    def validate_card_order(self, value):
        return _clean_widget_keys(value, "card_order")

    def validate_hidden_widgets(self, value):
        return _clean_widget_keys(value, "hidden_widgets")

    def validate_default_project(self, value):
        company = self.context.get("company")
        if value is not None and company is not None and value.company_id != company.id:
            raise err.ExecutiveWrongTenant(details={"default_project": str(value.pk)})
        return value


def _clean_widget_keys(value, field_name: str) -> list[str]:
    """Рӯйхати калидҳои виҷет: сатр, кӯтоҳ, бе такрор ва бо ҳадди шумора."""
    if not isinstance(value, list):
        raise serializers.ValidationError({field_name: "Рӯйхат интизор мешавад."})
    if len(value) > MAX_WIDGET_KEYS:
        raise serializers.ValidationError({field_name: f"На бештар аз {MAX_WIDGET_KEYS} калид."})
    cleaned: list[str] = []
    for item in value:
        if not isinstance(item, str) or not item.strip():
            raise serializers.ValidationError({field_name: "Ҳар калид сатри холинабуда бошад."})
        key = item.strip()
        if len(key) > MAX_WIDGET_KEY_LENGTH:
            raise serializers.ValidationError(
                {field_name: f"Дарозии калид аз {MAX_WIDGET_KEY_LENGTH} зиёд аст."}
            )
        if key not in cleaned:
            cleaned.append(key)
    return cleaned


# =============================================================================
# Намудҳои нигоҳдошташуда
# =============================================================================
class ExecutiveSavedViewSerializer(serializers.ModelSerializer):
    #: Оё дархосткунанда соҳиби ин намуд аст — то UI тугмаи «таҳрир»-ро
    #: барои намуди умумии каси дигар нишон надиҳад.
    is_owner = serializers.SerializerMethodField()

    class Meta:
        model = ExecutiveSavedView
        fields = [
            "id",
            "name",
            "slug",
            "scope",
            "filters",
            "route",
            "is_owner",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_is_owner(self, obj) -> bool:
        request = self.context.get("request")
        user = getattr(request, "user", None)
        return bool(user is not None and obj.user_id == user.id)


class ExecutiveSavedViewWriteSerializer(serializers.ModelSerializer):
    expected_version = serializers.IntegerField(required=False, write_only=True)

    class Meta:
        model = ExecutiveSavedView
        fields = ["name", "slug", "scope", "filters", "route", "expected_version"]

    def validate_filters(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Объекти JSON интизор мешавад.")
        return value

    def validate_slug(self, value: str) -> str:
        """Такрори slug → 409-и ОШКОР, на 500-и constraint-и база.

        Бе ин санҷиш ``IntegrityError`` то exception handler мерасид ва
        клиент 500 мегирифт — яъне хатои худи ӯ ба садамаи сервер монанд
        мешуд. Санҷиш ба ``(company, user, slug)`` меравад, ҳамон се сутуни
        constraint.
        """
        request = self.context.get("request")
        company = self.context.get("company") or getattr(request, "company", None)
        user = getattr(request, "user", None)
        if company is None or user is None:
            return value
        clash = ExecutiveSavedView.objects.for_company(company).filter(user=user, slug=value)
        current_pk = getattr(self.instance, "pk", None)
        if current_pk is not None:
            clash = clash.exclude(pk=current_pk)
        if clash.exists():
            raise err.Conflict(
                "Намуд бо чунин slug аллакай вуҷуд дорад.",
                details={"slug": value},
            )
        return value
