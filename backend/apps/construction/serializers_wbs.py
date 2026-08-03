"""Serializer-ҳои WBS, ҷойгиршавӣ ва шаблон (Phase 5.1).

*** ЧАРО ИН ҶО ҚОИДАИ ДОМЕН НЕСТ ***

Serializer танҳо ШАКЛи маълумотро месанҷад: навъ, дарозӣ, ҳатмӣ будан. Ҳар
чизе, ки ба ҳолати база вобаста аст — умқи дарахт, давра, тааллуқи истинод ба
лоиҳа, матритсаи гузариш — дар `services_wbs`/`services_location` аст. Сабаб
техникӣ аст, на услубӣ: `validate()` берун аз транзаксия ва бе қулфи сатр кор
мекунад, бинобар ин ҳар санҷиши он то лаҳзаи навишт метавонад кӯҳна шавад.

`expected_version` дар ҳамаи дархостҳои mutation ҲАТМист — қарордоди умумии
optimistic locking (`apps/common/versioning.py`).
"""

from __future__ import annotations

from typing import Any

from rest_framework import serializers

from apps.accounts.models import User
from apps.common.serializers import UserNameField

from .models import ConstructionLocation, WorkBreakdownNode
from .models_template import WbsTemplate, WbsTemplateNode


# --- WBS: хондан ------------------------------------------------------------
class WbsNodeSerializer(serializers.ModelSerializer):
    """Намоиши пурраи гиреҳ; `ancestor_ids` барои сохтани дарахт дар UI."""

    ancestor_ids = serializers.SerializerMethodField()
    responsible_user_name = UserNameField(source="responsible_user")

    class Meta:
        model = WorkBreakdownNode
        fields = [
            "id",
            "project",
            "stage",
            "parent",
            "path",
            "depth",
            "ancestor_ids",
            "node_type",
            "code",
            "name",
            "description",
            "sort_order",
            "status",
            "weight",
            "responsible_user",
            "responsible_user_name",
            "archived_at",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields

    def get_ancestor_ids(self, obj: WorkBreakdownNode) -> list[str]:
        return obj.ancestor_ids


# --- WBS: навиштан ----------------------------------------------------------
# *** ЧАРО МАЙДОНИ `parent` `type: ignore[assignment]` МЕГИРАД ***
#
# `Field.parent` дар DRF атрибути ХИДМАТӢ аст (истинод ба serializer-и
# волидайн), бинобар ин эълони майдони бо ҳамон ном барои type checker
# «бознависии атрибути синфи асосӣ» менамояд. Дар RUNTIME ин хатар НЕСТ:
# `SerializerMetaclass._get_declared_fields` майдонҳои эълоншударо аз фазои
# номи синф ПОП мекунад ва онҳо ба `_declared_fields` мераванд — `Field.parent`
# ламс намешавад. Номи `parent` бошад қарордоди API аст (калиди JSON = номи
# атрибут) ва иваз кардани он сарҳадро танҳо бадтар мекард.
class WbsNodeCreateSerializer(serializers.Serializer):
    """`project` аз URL меояд, на аз payload — ду манбаи лоиҳа ихтилоф месохт."""

    parent = serializers.UUIDField(  # type: ignore[assignment]
        required=False, allow_null=True, default=None
    )
    stage = serializers.UUIDField(required=False, allow_null=True, default=None)
    node_type = serializers.ChoiceField(
        choices=WorkBreakdownNode.NodeType.choices,
        default=WorkBreakdownNode.NodeType.WORK_PACKAGE,
    )
    code = serializers.CharField(max_length=64)
    name = serializers.CharField(max_length=255)
    description = serializers.CharField(
        max_length=4000, required=False, allow_blank=True, default=""
    )
    sort_order = serializers.IntegerField(
        required=False, allow_null=True, min_value=0, default=None
    )
    #: Вазн ҳамеша `Decimal` аст — `FloatField` ҳисоби пешрафтро
    #: такрорнашаванда мекард.
    weight = serializers.DecimalField(max_digits=10, decimal_places=4, required=False, default=None)
    responsible_user = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True, default=None
    )


class WbsNodeUpdateSerializer(serializers.Serializer):
    """PATCH-и атрибутҳо. `parent` ва `status` ин ҷо НЕСТанд.

    Кӯчонидан ва иваз кардани ҳолат амалҳои алоҳидаанд (`move/`, `status/`,
    `archive/`), зеро ҳар кадоми онҳо қоидаи худро (давра, умқ, фарзанди фаъол)
    доранд ва пинҳон кардани онҳо дар PATCH-и умумӣ маънои онро дошт, ки як
    дархости «номро иваз кун» метавонад дарахтро вайрон кунад.
    """

    stage = serializers.UUIDField(required=False, allow_null=True)
    node_type = serializers.ChoiceField(choices=WorkBreakdownNode.NodeType.choices, required=False)
    code = serializers.CharField(max_length=64, required=False)
    name = serializers.CharField(max_length=255, required=False)
    description = serializers.CharField(max_length=4000, required=False, allow_blank=True)
    sort_order = serializers.IntegerField(required=False, min_value=0)
    weight = serializers.DecimalField(max_digits=10, decimal_places=4, required=False)
    responsible_user = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True
    )
    expected_version = serializers.IntegerField(min_value=0)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        editable = set(attrs) - {"expected_version"}
        if not editable:
            raise serializers.ValidationError(
                {"detail": "Ҳадди ақал як майдон барои навсозӣ лозим аст."}
            )
        return attrs


class WbsMoveSerializer(serializers.Serializer):
    """`new_parent=null` = кӯчонидан ба решаи лоиҳа."""

    new_parent = serializers.UUIDField(required=False, allow_null=True, default=None)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class WbsStatusSerializer(serializers.Serializer):
    to_status = serializers.ChoiceField(choices=WorkBreakdownNode.Status.choices)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class WbsArchiveSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField(min_value=0)


class WbsReorderSerializer(serializers.Serializer):
    """`ordered_ids` бояд МАҲЗ ҳамаи фарзандони ҷорӣ бошад (ниг. service)."""

    # `type: ignore` — ниг. шарҳи `WbsNodeCreateSerializer`.
    parent = serializers.UUIDField(  # type: ignore[assignment]
        required=False, allow_null=True, default=None
    )
    ordered_ids = serializers.ListField(
        child=serializers.UUIDField(), allow_empty=False, max_length=500
    )


# --- Ҷойгиршавӣ -------------------------------------------------------------
class ConstructionLocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConstructionLocation
        fields = [
            "id",
            "project",
            "kind",
            "building",
            "block",
            "entrance",
            "floor",
            "unit",
            "zone",
            "label",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class ConstructionLocationWriteSerializer(serializers.Serializer):
    """Истинодҳо ҳамчун UUID-и хом қабул мешаванд — қасдан.

    `TenantPrimaryKeyRelatedField` ID-и ширкати дигарро ба
    `validation_error`-и 400 табдил медод ва валидатсия ба ДУ ҷо тақсим мешуд.
    Тамоми санҷиш (ширкат, лоиҳа, занҷир) дар `services_location` аст ва як
    коди хато медиҳад — `construction_location_invalid`.
    """

    project = serializers.UUIDField()
    kind = serializers.ChoiceField(choices=ConstructionLocation.Kind.choices)
    building = serializers.UUIDField(required=False, allow_null=True, default=None)
    block = serializers.UUIDField(required=False, allow_null=True, default=None)
    entrance = serializers.UUIDField(required=False, allow_null=True, default=None)
    floor = serializers.UUIDField(required=False, allow_null=True, default=None)
    unit = serializers.UUIDField(required=False, allow_null=True, default=None)
    zone = serializers.ChoiceField(
        choices=ConstructionLocation.Zone.choices, required=False, allow_blank=True, default=""
    )


# --- Шаблонҳо ---------------------------------------------------------------
class WbsTemplateNodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = WbsTemplateNode
        fields = [
            "id",
            "template",
            "parent",
            "path",
            "depth",
            "node_type",
            "code",
            "name",
            "description",
            "sort_order",
            "weight",
            "default_duration_days",
        ]
        read_only_fields = fields


class WbsTemplateSerializer(serializers.ModelSerializer):
    node_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = WbsTemplate
        fields = [
            "id",
            "code",
            "name",
            "description",
            "scope",
            "is_system",
            "is_active",
            "version",
            "node_count",
            "created_at",
            "updated_at",
            "row_version",
        ]
        read_only_fields = fields


class WbsTemplateDetailSerializer(WbsTemplateSerializer):
    nodes = WbsTemplateNodeSerializer(many=True, read_only=True)

    class Meta(WbsTemplateSerializer.Meta):
        fields = [*WbsTemplateSerializer.Meta.fields, "nodes"]
        read_only_fields = fields


class WbsTemplateApplySerializer(serializers.Serializer):
    """`dry_run=True` пешфарз аст — татбиқ амали бебозгашт аст.

    Пешфарзи хатарнок дар API-и дохилӣ маънои онро дошт, ки як дархости
    санҷишӣ дарахти воқеиро месозад.
    """

    project = serializers.UUIDField()
    # `type: ignore` — ниг. шарҳи `WbsNodeCreateSerializer`.
    parent = serializers.UUIDField(  # type: ignore[assignment]
        required=False, allow_null=True, default=None
    )
    stage = serializers.UUIDField(required=False, allow_null=True, default=None)
    dry_run = serializers.BooleanField(default=True)
    idempotency_key = serializers.CharField(
        max_length=128, required=False, allow_blank=True, default=""
    )


class WbsTemplateApplyItemSerializer(serializers.Serializer):
    template_node_id = serializers.UUIDField()
    node_id = serializers.UUIDField(allow_null=True)
    source_code = serializers.CharField()
    code = serializers.CharField()
    renamed = serializers.BooleanField()
    name = serializers.CharField()
    node_type = serializers.CharField()
    depth = serializers.IntegerField()
    sort_order = serializers.IntegerField()
    weight = serializers.DecimalField(max_digits=10, decimal_places=4)


class WbsTemplateApplyResultSerializer(serializers.Serializer):
    dry_run = serializers.BooleanField()
    already_applied = serializers.BooleanField()
    template_id = serializers.UUIDField()
    template_version = serializers.IntegerField()
    project_id = serializers.UUIDField()
    parent_id = serializers.UUIDField(allow_null=True)
    idempotency_key = serializers.CharField()
    created_count = serializers.IntegerField()
    renamed_codes = serializers.DictField(child=serializers.CharField())
    items = WbsTemplateApplyItemSerializer(many=True)
