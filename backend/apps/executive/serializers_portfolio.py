"""Serializer-ҳои портфели лоиҳаҳо (Phase 10.2).

``project_ids`` дар ҷавоб БЕВОСИТА аз ``services_portfolio.portfolio_project_ids``
меояд ва бо scope-и дархосткунанда БУРИДА мешавад. Сатри портфел ҳеҷ гоҳ
лоиҳаи берун аз scope-ро номбар намекунад — вагарна корбар танҳо аз рӯи
шумораи ID-ҳо мефаҳмид, ки ширкат чанд лоиҳаи дигар дорад.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.common import exceptions as err

from .models_portfolio import PortfolioStatus, ProjectHealthOverride, ProjectPortfolio
from .services_health import HEALTH_STATUSES

__all__ = [
    "HealthOverrideEnvelopeSerializer",
    "HealthOverrideWriteSerializer",
    "PortfolioProjectWriteSerializer",
    "PortfolioSerializer",
    "PortfolioWriteSerializer",
    "ProjectHealthOverrideSerializer",
]


class PortfolioSerializer(serializers.ModelSerializer):
    """Хониши портфел + лоиҳаҳои ДАСТРАС."""

    project_ids = serializers.SerializerMethodField()
    project_count = serializers.SerializerMethodField()

    class Meta:
        model = ProjectPortfolio
        fields = [
            "id",
            "name",
            "code",
            "description",
            "manager",
            "status",
            "sort_order",
            "project_ids",
            "project_count",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def _ids(self, obj) -> tuple:
        # Натиҷа дар контекст кэш мешавад: serializer барои ҳар сатр ду бор
        # даъват мешавад (``project_ids`` ва ``project_count``) ва бе кэш ду
        # пурсиш ба ҳар портфел мерафт.
        cache = self.context.setdefault("_portfolio_ids", {})
        if obj.pk not in cache:
            from .services_portfolio import portfolio_project_ids

            cache[obj.pk] = portfolio_project_ids(obj, scope_ids=self.context.get("scope_ids"))
        return cache[obj.pk]

    def get_project_ids(self, obj) -> list[str]:
        return [str(pk) for pk in self._ids(obj)]

    def get_project_count(self, obj) -> int:
        return len(self._ids(obj))


class PortfolioWriteSerializer(serializers.Serializer):
    """Сохтан/таҳрири портфел.

    ``ModelSerializer`` НЕСТ ва ин қасдан: навиштан аз ``services_portfolio``
    меравад (се дарвозаи tenant/scope/такрор) ва ``.save()``-и serializer
    онҳоро гузашта метавонист.
    """

    name = serializers.CharField(max_length=255)
    code = serializers.RegexField(r"^[A-Za-z0-9_-]{1,32}$", max_length=32)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    manager = serializers.UUIDField(required=False, allow_null=True)
    status = serializers.ChoiceField(
        choices=PortfolioStatus.choices, required=False, default=PortfolioStatus.ACTIVE
    )
    sort_order = serializers.IntegerField(required=False, default=0)
    expected_version = serializers.IntegerField(required=False, write_only=True)


class PortfolioProjectWriteSerializer(serializers.Serializer):
    """``POST /executive/portfolios/{id}/projects/``."""

    project = serializers.UUIDField()
    note = serializers.CharField(required=False, allow_blank=True, default="")


class ProjectHealthOverrideSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectHealthOverride
        fields = [
            "id",
            "project",
            "manual_status",
            "reason",
            "expires_at",
            "set_by",
            "row_version",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class HealthOverrideEnvelopeSerializer(serializers.Serializer):
    """Лифофаи ҷавоби ``health-override``.

    Сатр набошад ҳам ҷавоб ҳамеша объекти JSON мемонад — ``null``-и холӣ
    ``Content-Type``-и дуруст намедод ва мизоҷ онро парс карда наметавонист.
    """

    override = ProjectHealthOverrideSerializer(allow_null=True)


class HealthOverrideWriteSerializer(serializers.Serializer):
    """Бекоркунии дастии саломатӣ (§138).

    ``reason`` МАҶБУРИСТ ва холӣ буда наметавонад — ҳамон шарт дар база
    ``CheckConstraint`` аст. Такрори он ин ҷо барои он аст, ки корбар 422-и
    фаҳмо гирад, на 500-и constraint.
    """

    manual_status = serializers.ChoiceField(choices=[(s, s) for s in HEALTH_STATUSES])
    reason = serializers.CharField(max_length=2000)
    expires_at = serializers.DateTimeField(required=False, allow_null=True)
    expected_version = serializers.IntegerField(required=False, write_only=True)

    def validate_reason(self, value: str) -> str:
        cleaned = (value or "").strip()
        if not cleaned:
            raise err.ValidationError("Сабаби бекоркунӣ ҳатмист.", details={"field": "reason"})
        return cleaned
