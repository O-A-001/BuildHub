"""Serializer-ҳои идораи планҳо (Phase 11.18).

*** ЧАРО ПРЕФИКСИ ``Platform`` ҲАТМИСТ ***

``drf-spectacular`` номи компонентро аз номи СИНФ мегирад ва гейти
``--fail-on-warn`` ҳар бархӯрдро мегирад. ``PlanSerializer`` аллакай банд аст
(``apps/subscriptions/serializers.py`` — каталоги ОММАВӢ). Ду синфи ҳамном
компоненти ``Plan2Serializer``-и хэшдор месохтанд ва ҳар client-и тавлидшуда
дар мавҷи навбатӣ номро ҷой иваз мекард — ҳамон дарси ``RoleEnum``.

*** ЧАРО ДУ СИНФИ ҶУДО БАРОИ ХОНИШ ВА НАВИШТАН ***

Ҷавоби панел майдонҳое дорад, ки дар бадани дархост маъно надоранд ва набояд
дошта бошанд: ``is_archived``, ``active_subscriptions``, ``archived_at``.
Як синфи муштарак бо ``read_only_fields`` ҳамин фарқро пинҳон мекард ва
рӯзе яке аз онҳо ба бадани навиштан мебаромад.

*** ЧАРО ``entitlements``/``limits`` ин ҷо ВАЛИДАТСИЯ НАМЕШАВАНД ***

Реестрҳо дар КОД зиндагӣ мекунанд ва ягона ҷои санҷиш ``services_plans``
аст. Такрори санҷиш дар serializer ду ҳақиқат месохт ва статуси хаторо низ
дигар мекард (400-и ``validation_error`` ба ҷои 422-и ``plan_feature_unknown``).
Serializer танҳо ШАКЛро месанҷад (объект аст ё не), маъноро — сервис.
"""

from __future__ import annotations

from rest_framework import serializers

from apps.subscriptions.models import BillingPeriod

__all__ = [
    "PlatformPlanCreateSerializer",
    "PlatformPlanReorderSerializer",
    "PlatformPlanSerializer",
    "PlatformPlanUpdateSerializer",
]


class PlatformPlanSerializer(serializers.Serializer):
    """Плани панели платформа — бо майдонҳои ДОХИЛӢ, ки каталоги оммавӣ надорад."""

    id = serializers.UUIDField(read_only=True)
    code = serializers.CharField(read_only=True)
    name = serializers.CharField(read_only=True)
    description = serializers.CharField(read_only=True, allow_blank=True)
    billing_period = serializers.CharField(read_only=True)
    monthly_price = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    annual_price = serializers.DecimalField(max_digits=16, decimal_places=2, read_only=True)
    currency = serializers.CharField(read_only=True)
    trial_days = serializers.IntegerField(read_only=True)
    is_public = serializers.BooleanField(read_only=True)
    is_active = serializers.BooleanField(read_only=True)
    sort_order = serializers.IntegerField(read_only=True)
    entitlements = serializers.DictField(read_only=True)
    limits = serializers.DictField(read_only=True)
    archived_at = serializers.DateTimeField(read_only=True, allow_null=True)
    is_archived = serializers.BooleanField(read_only=True)
    #: Шумораи обунаҳои ЗИНДА бо ин план — қарори архивро огоҳона мекунад
    #: (ниг. docstring-и ``services_plans``).
    active_subscriptions = serializers.IntegerField(read_only=True)
    created_at = serializers.DateTimeField(read_only=True)
    updated_at = serializers.DateTimeField(read_only=True)


class PlatformPlanCreateSerializer(serializers.Serializer):
    """Бадани ``POST /platform/plans/``.

    ``code`` ва ``name`` ягона майдонҳои ҲАТМӢ мебошанд: ҳамаи боқимонда
    дар модел пешфарзи маънодор доранд (``trial_days=14``, ``currency="TJS"``,
    ``billing_period="monthly"``) ва такрори онҳо дар serializer маънои
    нусхаи дуюми пешфарз дошт.
    """

    code = serializers.SlugField(max_length=50)
    name = serializers.CharField(max_length=100)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    billing_period = serializers.ChoiceField(choices=BillingPeriod.choices, required=False)
    monthly_price = serializers.DecimalField(max_digits=16, decimal_places=2, required=False)
    annual_price = serializers.DecimalField(max_digits=16, decimal_places=2, required=False)
    currency = serializers.CharField(max_length=3, required=False)
    trial_days = serializers.IntegerField(min_value=0, required=False)
    is_public = serializers.BooleanField(required=False)
    is_active = serializers.BooleanField(required=False)
    sort_order = serializers.IntegerField(min_value=0, required=False)
    entitlements = serializers.DictField(required=False)
    limits = serializers.DictField(required=False, allow_null=True)


class PlatformPlanUpdateSerializer(PlatformPlanCreateSerializer):
    """``PATCH`` — ҳамон майдонҳо, вале ҳеҷ кадомашон ҳатмӣ нест.

    ``code`` ҳамчун майдон боқӣ мемонад (мизоҷ метавонад тамоми объектро
    баргардонад), вале сервис онро ТАҒЙИРНОПАЗИР мешуморад ва фарқи воқеӣ
    422/400 мегирад — ниг. ``services_plans.update_plan``.
    """

    code = serializers.SlugField(max_length=50, required=False)
    name = serializers.CharField(max_length=100, required=False)


class PlatformPlanReorderItemSerializer(serializers.Serializer):
    id = serializers.UUIDField()
    sort_order = serializers.IntegerField(min_value=0)


class PlatformPlanReorderSerializer(serializers.Serializer):
    """``{"items": [{"id": …, "sort_order": …}]}`` — тартиби нави каталог."""

    items = PlatformPlanReorderItemSerializer(many=True, allow_empty=False)


class PlatformPlanArchiveSerializer(serializers.Serializer):
    """Сабаби архив — ихтиёрӣ, вале ба аудит меафтад."""

    reason = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")
