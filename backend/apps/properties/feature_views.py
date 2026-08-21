"""UnitFeature API — таърифи хусусиятҳо ва қиматҳои онҳо барои объектҳо.

Ин модул худкифоя аст: serializer-ҳо, helper-ҳои доменӣ ва viewset-ҳо дар як
ҷо ҷойгиранд, то файлҳои муштарак (``serializers.py``/``views.py``) тағйир
дода нашаванд.

Ду сатҳи маълумот:

* ``UnitFeatureDefinition`` — луғати хусусиятҳо. Метавонад глобалӣ бошад
  (``company=NULL``, барои ҳама ширкатҳо танҳо барои хондан) ё аз они як
  ширкат. Ҳалли доира (resolution) ба ``UnitTypeViewSet`` монанд аст.
* ``UnitFeatureValue`` — қимати як хусусият барои як объект. Барои ҳар ҷуфти
  ``(unit, feature)`` танҳо ЯК сатр иҷозат дода мешавад; такрор ба хатои
  домении ``conflict`` (409) меорад, вале upsert тавассути PATCH дастрас аст.

Қимат ҳамеша мувофиқи ``feature.value_type`` тафтиш мешавад ва танҳо ба
сутуни мувофиқ навишта мешавад — қиматҳои дигар холӣ мемонанд. Пул/касрҳо
ҳамеша ``Decimal`` мебошанд, ҳеҷ гоҳ ``float``.
"""

from __future__ import annotations

from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from typing import TYPE_CHECKING, cast

from django.db import IntegrityError, transaction
from django.db.models import Q
from drf_spectacular.utils import extend_schema, extend_schema_field
from rest_framework import serializers, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.common.mixins import ProjectScopedViewSetMixin, TenantScopedViewSetMixin
from apps.common.permissions_drf import HasPermission
from apps.common.protocols import GenericViewProtocol
from apps.common.serializers import ProjectScopedPrimaryKeyRelatedField

from .models import Unit, UnitFeatureDefinition, UnitFeatureValue

if TYPE_CHECKING:
    # Дар runtime синфи асосӣ ``object`` мемонад (ниг. ``apps/common/protocols.py``).
    _ViewBase = GenericViewProtocol
else:
    _ViewBase = object

#: Иҷозатҳои модул (дар ``apps/permissions/constants.py`` аллакай сабт шудаанд).
FEATURE_VIEW_PERMISSION = "unit_feature.view"
FEATURE_MANAGE_PERMISSION = "unit_feature.manage"

#: Ҳамаи сутунҳои қимат бо қимати "холӣ"-и худ.
EMPTY_VALUE_COLUMNS: dict[str, object] = {
    "value_boolean": None,
    "value_text": "",
    "value_integer": None,
    "value_decimal": None,
    "value_choice": "",
}

#: Дақиқии сутуни ``value_decimal`` (``decimal_places=2``).
_DECIMAL_QUANT = Decimal("0.01")


def _request_company(context):
    """Ширкати дархости ҷориро аз контексти serializer мегирад."""
    request = context.get("request") if context else None
    return getattr(request, "company", None) if request else None


# --- тафтиши қимат ----------------------------------------------------------
def _decimal_from(raw) -> Decimal:
    """Қимати хомро ба ``Decimal`` табдил медиҳад (``float`` мустақим не)."""
    if isinstance(raw, bool) or raw is None:
        raise serializers.ValidationError({"value": "Қимат бояд адади касрӣ бошад."})
    if isinstance(raw, Decimal):
        value = raw
    elif isinstance(raw, (int, float, str)):
        try:
            # str() истифода мешавад, то хатои дуҷонибаи float ба Decimal нарасад.
            value = Decimal(str(raw).strip())
        except (InvalidOperation, ValueError) as exc:
            raise serializers.ValidationError({"value": "Қимат бояд адади касрӣ бошад."}) from exc
    else:
        raise serializers.ValidationError({"value": "Қимат бояд адади касрӣ бошад."})
    if not value.is_finite():
        raise serializers.ValidationError({"value": "Қимат бояд адади маҳдуд бошад."})
    return value.quantize(_DECIMAL_QUANT, rounding=ROUND_HALF_UP)


def resolve_feature_value_columns(feature: UnitFeatureDefinition, raw) -> dict:
    """Қимати хомро мувофиқи ``feature.value_type`` тафтиш ва ҷойгир мекунад.

    Танҳо як сутун пур мешавад; боқимонда ба қимати холии худ бармегардад, то
    ҳангоми иваз кардани навъ маълумоти кӯҳна боқӣ намонад.
    """
    value_type = UnitFeatureDefinition.ValueType
    columns = dict(EMPTY_VALUE_COLUMNS)

    if feature.value_type == value_type.BOOLEAN:
        # bool-ро аввал месанҷем: дар Python ``isinstance(True, int)`` дуруст аст.
        if not isinstance(raw, bool):
            raise serializers.ValidationError({"value": "Қимат бояд boolean бошад."})
        columns["value_boolean"] = raw

    elif feature.value_type == value_type.INTEGER:
        if isinstance(raw, bool) or not isinstance(raw, int):
            raise serializers.ValidationError({"value": "Қимат бояд адади бутун бошад."})
        columns["value_integer"] = raw

    elif feature.value_type == value_type.DECIMAL:
        columns["value_decimal"] = _decimal_from(raw)

    elif feature.value_type == value_type.TEXT:
        if not isinstance(raw, str):
            raise serializers.ValidationError({"value": "Қимат бояд матн бошад."})
        if len(raw) > 255:
            raise serializers.ValidationError({"value": "Матн аз 255 аломат зиёд аст."})
        columns["value_text"] = raw

    elif feature.value_type == value_type.CHOICE:
        if not isinstance(raw, str):
            raise serializers.ValidationError({"value": "Қимат бояд яке аз вариантҳо бошад."})
        allowed = [str(item) for item in (feature.choices or [])]
        if raw not in allowed:
            raise serializers.ValidationError(
                {"value": f"Варианти нодуруст. Иҷозатдодашуда: {', '.join(allowed) or '-'}."}
            )
        columns["value_choice"] = raw

    else:  # pragma: no cover - навъи номаълум дар модел вуҷуд надорад
        raise serializers.ValidationError({"value": "Навъи хусусият дастгирӣ намешавад."})

    return columns


# --- helper-ҳои доменӣ ------------------------------------------------------
def _conflict(unit, feature) -> err.Conflict:
    """Хатои домении такрори ҷуфти ``(unit, feature)``."""
    return err.Conflict(
        "Барои ин объект қимати ин хусусият аллакай сабт шудааст.",
        details={
            "reason": "duplicate_unit_feature",
            "unit": str(unit.pk),
            "feature": str(feature.pk),
        },
    )


def _existing_value(company, unit, feature, *, exclude_pk=None):
    """Қимати мавҷудаи ҷуфти ``(unit, feature)``-ро дар доираи ширкат меёбад."""
    queryset = UnitFeatureValue.objects.for_company(company).filter(unit=unit, feature=feature)
    if exclude_pk is not None:
        queryset = queryset.exclude(pk=exclude_pk)
    return queryset.select_for_update().first()


def create_unit_feature_value(*, company, unit, feature, value_columns):
    """Қимати навро месозад; такрор ба ``conflict`` (409) меорад."""
    with transaction.atomic():
        if _existing_value(company, unit, feature) is not None:
            raise _conflict(unit, feature)
        try:
            return UnitFeatureValue.objects.create(
                company=company, unit=unit, feature=feature, **value_columns
            )
        except IntegrityError as exc:
            # Race: constraint-и база кафолати ниҳоӣ аст.
            raise _conflict(unit, feature) from exc


def upsert_unit_feature_value(*, company, unit, feature, value_columns):
    """Қиматро месозад ё навсозӣ мекунад. Бармегардонад ``(instance, created)``."""
    with transaction.atomic():
        existing = _existing_value(company, unit, feature)
        if existing is None:
            try:
                created = UnitFeatureValue.objects.create(
                    company=company, unit=unit, feature=feature, **value_columns
                )
            except IntegrityError as exc:  # pragma: no cover - race дар SQLite нест
                raise _conflict(unit, feature) from exc
            return created, True
        for name, value in value_columns.items():
            setattr(existing, name, value)
        existing.save(update_fields=[*value_columns.keys(), "updated_at"])
        return existing, False


def apply_unit_feature_value(instance: UnitFeatureValue, validated_data: dict):
    """Қимати сабти мавҷударо навсозӣ мекунад (бо санҷиши такрор)."""
    unit = validated_data.get("unit", instance.unit)
    feature = validated_data.get("feature", instance.feature)
    value_columns = validated_data["value_columns"]
    moved = unit.pk != instance.unit_id or feature.pk != instance.feature_id
    with transaction.atomic():
        if moved and _existing_value(instance.company, unit, feature, exclude_pk=instance.pk):
            raise _conflict(unit, feature)
        instance.unit = unit
        instance.feature = feature
        for name, value in value_columns.items():
            setattr(instance, name, value)
        try:
            instance.save(update_fields=["unit", "feature", *value_columns.keys(), "updated_at"])
        except IntegrityError as exc:  # pragma: no cover - race дар SQLite нест
            raise _conflict(unit, feature) from exc
    return instance


# --- serializer-ҳо: таърифи хусусият ----------------------------------------
class UnitFeatureDefinitionSerializer(serializers.ModelSerializer):
    """Хониши таърифи хусусият (глобалӣ ё аз они ширкат)."""

    is_global = serializers.SerializerMethodField()
    is_editable = serializers.SerializerMethodField()

    class Meta:
        model = UnitFeatureDefinition
        fields = [
            "id",
            "company",
            "code",
            "name",
            "description",
            "value_type",
            "applies_to_category",
            "choices",
            "is_filterable",
            "is_active",
            "sort_order",
            "is_global",
            "is_editable",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_is_global(self, obj) -> bool:
        """Хусусияти глобалӣ (``company=NULL``) барои ҳама дастрас аст."""
        return obj.company_id is None

    def get_is_editable(self, obj) -> bool:
        """Танҳо хусусияти худи ширкат таҳриршаванда аст."""
        return obj.company_id is not None


class UnitFeatureDefinitionWriteSerializer(serializers.ModelSerializer):
    """Сохтан/таҳрири таърифи хусусияти ширкат.

    ``company`` ҳеҷ гоҳ аз клиент гирифта намешавад — viewset онро аз
    контексти дархост мегузорад, бинобар ин хусусияти глобалӣ сохта намешавад.
    """

    class Meta:
        model = UnitFeatureDefinition
        fields = [
            "code",
            "name",
            "description",
            "value_type",
            "applies_to_category",
            "choices",
            "is_filterable",
            "is_active",
            "sort_order",
        ]

    def validate_code(self, value: str) -> str:
        """Код дар доираи ширкат ягона бошад (constraint-и база 500 намедиҳад)."""
        company = _request_company(self.context)
        instance = cast("UnitFeatureDefinition | None", self.instance)
        queryset = UnitFeatureDefinition.objects.filter(company=company, code=value)
        if instance is not None:
            queryset = queryset.exclude(pk=instance.pk)
        if queryset.exists():
            raise serializers.ValidationError("Хусусият бо ин код аллакай мавҷуд аст.")
        return value

    def validate(self, attrs):
        """Барои навъи ``choice`` рӯйхати вариантҳо ҳатмист."""
        instance = cast("UnitFeatureDefinition | None", self.instance)
        value_type = attrs.get(
            "value_type",
            instance.value_type if instance else UnitFeatureDefinition.ValueType.BOOLEAN,
        )
        raw_choices = attrs.get("choices", instance.choices if instance else [])

        if value_type == UnitFeatureDefinition.ValueType.CHOICE:
            if not isinstance(raw_choices, list) or not raw_choices:
                raise serializers.ValidationError(
                    {"choices": "Барои навъи choice рӯйхати вариантҳо ҳатмист."}
                )
            cleaned: list[str] = []
            for item in raw_choices:
                if not isinstance(item, str) or not item.strip():
                    raise serializers.ValidationError(
                        {"choices": "Ҳар вариант бояд сатри холинабуда бошад."}
                    )
                if len(item) > 64:
                    raise serializers.ValidationError({"choices": "Вариант аз 64 аломат зиёд аст."})
                cleaned.append(item)
            if len(set(cleaned)) != len(cleaned):
                raise serializers.ValidationError({"choices": "Вариантҳо такрор шудаанд."})
            attrs["choices"] = cleaned
        else:
            # Вариантҳо танҳо барои choice маъно доранд.
            attrs["choices"] = []
        return attrs


# --- serializer-ҳо: қимати хусусият -----------------------------------------
class UnitFeatureRelatedField(serializers.PrimaryKeyRelatedField):
    """FK ба таърифи хусусият: глобалӣ ЁЕ аз они ширкати ҷорӣ.

    Таърифи ширкати дигар дар queryset нест, бинобар ин истиноди байнитенантӣ
    сохта намешавад (400 бе ошкор кардани мавҷудият).
    """

    def __init__(self, **kwargs):
        kwargs.setdefault("queryset", UnitFeatureDefinition.objects.none())
        super().__init__(**kwargs)

    def get_queryset(self):
        company = _request_company(self.context)
        if company is None:
            return UnitFeatureDefinition.objects.filter(company__isnull=True)
        return UnitFeatureDefinition.objects.filter(Q(company__isnull=True) | Q(company=company))


class UnitFeatureValueSerializer(serializers.ModelSerializer):
    """Хониши қимат бо коди/номи хусусият ва қимати ҳалшуда."""

    feature_code = serializers.CharField(source="feature.code", read_only=True)
    feature_name = serializers.CharField(source="feature.name", read_only=True)
    value_type = serializers.CharField(source="feature.value_type", read_only=True)
    value = serializers.SerializerMethodField()

    class Meta:
        model = UnitFeatureValue
        fields = [
            "id",
            "unit",
            "feature",
            "feature_code",
            "feature_name",
            "value_type",
            "value",
            "value_boolean",
            "value_text",
            "value_integer",
            "value_decimal",
            "value_choice",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    # Навъи қимат аз ``feature.value_type`` вобаста аст: ``boolean`` -> bool,
    # ``text``/``choice`` -> str, ``integer`` -> int, ``decimal`` -> str (то
    # дақиқӣ гум нашавад). Агар қимат гузошта нашуда бошад — ``null``.
    @extend_schema_field(
        {
            "oneOf": [{"type": "boolean"}, {"type": "string"}, {"type": "integer"}],
            "nullable": True,
            "description": (
                "Қимати воқеии хусусият мувофиқи `value_type`: "
                "`boolean` → boolean, `text`/`choice`/`decimal` → string, "
                "`integer` → integer. `decimal` ҳамчун сатр меояд."
            ),
        }
    )
    def get_value(self, obj):
        """Қимати воқеӣ; ``decimal`` ҳамчун сатр то дақиқӣ гум нашавад."""
        value_type = UnitFeatureDefinition.ValueType
        if obj.feature.value_type == value_type.DECIMAL:
            return None if obj.value_decimal is None else str(obj.value_decimal)
        return obj.value


class UnitFeatureValueWriteSerializer(serializers.Serializer):
    """Навиштани қимат: ``{unit, feature, value}``.

    ``value`` мувофиқи ``feature.value_type`` тафтиш мешавад ва ба сутуни
    мувофиқ навишта мешавад; навъи нодуруст ``ValidationError`` (400) медиҳад.
    """

    unit = ProjectScopedPrimaryKeyRelatedField(model=Unit, project_field="building__project_id")
    feature = UnitFeatureRelatedField()
    value = serializers.JSONField()

    def validate(self, attrs):
        """``unit``/``feature``-ро ҳал карда, қиматро ба сутунҳо мегузорад."""
        instance = self.instance
        unit = attrs.get("unit") or (instance.unit if instance is not None else None)
        feature = attrs.get("feature") or (instance.feature if instance is not None else None)
        if unit is None:
            raise serializers.ValidationError({"unit": "Объект ҳатмист."})
        if feature is None:
            raise serializers.ValidationError({"feature": "Хусусият ҳатмист."})
        if "value" not in attrs:
            raise serializers.ValidationError({"value": "Қимат ҳатмист."})

        attrs["unit"] = unit
        attrs["feature"] = feature
        attrs["value_columns"] = resolve_feature_value_columns(feature, attrs["value"])
        return attrs

    def create(self, validated_data):
        company = validated_data.get("company") or _request_company(self.context)
        return create_unit_feature_value(
            company=company,
            unit=validated_data["unit"],
            feature=validated_data["feature"],
            value_columns=validated_data["value_columns"],
        )

    def update(self, instance, validated_data):
        return apply_unit_feature_value(instance, validated_data)


# --- viewset-ҳо -------------------------------------------------------------
class UnitFeatureDefinitionViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    """Таърифи хусусиятҳо: глобалӣ (танҳо хондан) + аз они ширкат."""

    queryset = UnitFeatureDefinition.objects.all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": FEATURE_VIEW_PERMISSION,
        "retrieve": FEATURE_VIEW_PERMISSION,
        "create": FEATURE_MANAGE_PERMISSION,
        "update": FEATURE_MANAGE_PERMISSION,
        "partial_update": FEATURE_MANAGE_PERMISSION,
        "destroy": FEATURE_MANAGE_PERMISSION,
    }
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["value_type", "applies_to_category", "is_filterable", "is_active"]
    search_fields = ["code", "name"]
    ordering_fields = ["sort_order", "name", "code", "created_at"]
    ordering = ["sort_order", "name"]

    def get_queryset(self):
        # Модел ``TenantOwnedModel`` нест — доираро дастӣ мегузорем: глобалӣ + ширкат.
        company = getattr(self.request, "company", None)
        if company is None:
            raise err.CompanyRequired()
        return UnitFeatureDefinition.objects.filter(Q(company__isnull=True) | Q(company=company))

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update"):
            return UnitFeatureDefinitionWriteSerializer
        return UnitFeatureDefinitionSerializer

    def create(self, request, *args, **kwargs):
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        self.perform_create(write)
        return Response(UnitFeatureDefinitionSerializer(write.instance).data, status=201)

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        write = self.get_serializer(instance, data=request.data, partial=partial)
        write.is_valid(raise_exception=True)
        self.perform_update(write)
        return Response(UnitFeatureDefinitionSerializer(write.instance).data)

    def perform_create(self, serializer):
        serializer.save(company=self.request.company)

    def perform_update(self, serializer):
        # Таърифи глобалиро тенант таҳрир карда наметавонад.
        if serializer.instance.company_id is None:
            raise err.PermissionDenied("Хусусияти глобалиро тағйир додан мумкин нест.")
        serializer.save()

    def perform_destroy(self, instance):
        if instance.company_id is None:
            raise err.PermissionDenied("Хусусияти глобалиро ҳазф кардан мумкин нест.")
        instance.delete()


class UnitFeatureValueViewSet(
    ProjectScopedViewSetMixin, TenantScopedViewSetMixin, viewsets.ModelViewSet
):
    """Қиматҳои хусусият барои объектҳо (як қимат барои ҳар ``(unit, feature)``).

    ТАЪРИФИ хусусият (``UnitFeatureDefinition``) доира НАМЕГИРАД: он луғати
    умумиширкатӣ/глобалист ва ба лоиҳа ҳеҷ рабте надорад. ҚИМАТ бошад ба
    ОБЪЕКТИ мушаххас баста аст ва бо он ҳамон доираро мегирад — вагарна
    майдони «Ҳаммоми алоҳида: ҳа» аз хонаи лоиҳаи бегона хонда мешуд.
    """

    #: Доираи лоиҳа — ҳамон роҳи ``UnitViewSet`` (``unit`` FK-и ҳатмист).
    project_scope_field = "unit__building__project_id"
    queryset = UnitFeatureValue.objects.select_related("unit", "feature").all()
    permission_classes = [HasPermission]
    required_permissions = {
        "list": FEATURE_VIEW_PERMISSION,
        "retrieve": FEATURE_VIEW_PERMISSION,
        "create": FEATURE_MANAGE_PERMISSION,
        "update": FEATURE_MANAGE_PERMISSION,
        "partial_update": FEATURE_MANAGE_PERMISSION,
        "destroy": FEATURE_MANAGE_PERMISSION,
        "upsert": FEATURE_MANAGE_PERMISSION,
    }
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    filterset_fields = ["unit", "feature"]
    ordering_fields = ["created_at"]
    ordering = ["unit", "feature"]

    def get_serializer_class(self):
        if self.action in ("create", "update", "partial_update", "upsert"):
            return UnitFeatureValueWriteSerializer
        return UnitFeatureValueSerializer

    def create(self, request, *args, **kwargs):
        """POST — қимати нав; ҷуфти такрорӣ 409 ``conflict`` медиҳад."""
        write = self.get_serializer(data=request.data)
        write.is_valid(raise_exception=True)
        write.save(company=request.company)
        return Response(UnitFeatureValueSerializer(write.instance).data, status=201)

    def update(self, request, *args, **kwargs):
        """PATCH дар сатҳи объект — қиматро иваз мекунад."""
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        write = self.get_serializer(instance, data=request.data, partial=partial)
        write.is_valid(raise_exception=True)
        write.save()
        return Response(UnitFeatureValueSerializer(write.instance).data)

    def perform_destroy(self, instance):
        instance.soft_delete(by=self.request.user)

    @extend_schema(
        tags=["unit-features"],
        request=UnitFeatureValueWriteSerializer,
        responses=UnitFeatureValueSerializer,
    )
    @action(detail=False, methods=["patch"], url_path="upsert")
    def upsert(self, request):
        """PATCH дар сатҳи рӯйхат — қиматро месозад ё навсозӣ мекунад."""
        write = UnitFeatureValueWriteSerializer(
            data=request.data, context=self.get_serializer_context()
        )
        write.is_valid(raise_exception=True)
        data = write.validated_data
        instance, created = upsert_unit_feature_value(
            company=request.company,
            unit=data["unit"],
            feature=data["feature"],
            value_columns=data["value_columns"],
        )
        return Response(UnitFeatureValueSerializer(instance).data, status=201 if created else 200)


class UnitFeaturesMixin(_ViewBase):
    """Amali ``features`` барои ``UnitViewSet`` (``/units/{id}/features/``).

    Ҳамчун mixin ҷудо нигоҳ дошта мешавад, то ``views.py``-и муштарак тағйир
    дода нашавад: ``class UnitViewSet(UnitFeaturesMixin, ...)``.

    ``get_required_permission`` дида баромада мешавад, зеро ``features`` дар
    ``required_permissions``-и ``UnitViewSet`` нест — набудани калид маънои
    НАБУДАНИ санҷиши иҷозатро дорад, ки қобили қабул нест.
    """

    #: Иҷозат вобаста ба метод: хондан vs навиштан.
    unit_features_permissions = {
        "GET": FEATURE_VIEW_PERMISSION,
        "POST": FEATURE_MANAGE_PERMISSION,
    }

    def get_required_permission(self, request) -> str | None:
        """Иҷозати заруриро ҳал мекунад (мантиқи ``HasPermission`` такрор)."""
        current = getattr(self, "action", None)
        if current == "features":
            method = (request.method or "GET").upper()
            # Метод номаълум бошад — иҷозати сахттарин талаб карда мешавад.
            return self.unit_features_permissions.get(method, FEATURE_MANAGE_PERMISSION)
        perms = getattr(self, "required_permissions", None)
        if isinstance(perms, dict):
            return perms.get(current) or perms.get("default")
        return getattr(self, "required_permission", None)

    @extend_schema(
        tags=["units"],
        request=UnitFeatureValueWriteSerializer,
        responses=UnitFeatureValueSerializer(many=True),
    )
    @action(detail=True, methods=["get", "post"], url_path="features")
    def features(self, request, pk=None):
        """GET — рӯйхати қиматҳои объект; POST — гузоштани як қимат (upsert)."""
        unit = self.get_object()  # tenant scoping -> cross-tenant 404

        if request.method.upper() == "GET":
            queryset = (
                UnitFeatureValue.objects.for_company(request.company)
                .filter(unit=unit)
                .select_related("feature")
                .order_by("feature__sort_order", "feature__name")
            )
            return Response(UnitFeatureValueSerializer(queryset, many=True).data)

        # QueryDict (form) -> dict-и оддӣ, то қиматҳо рӯйхат нашаванд.
        payload = request.data.dict() if hasattr(request.data, "dict") else dict(request.data)
        # ``unit`` аз URL гирифта мешавад — payload онро иваз карда наметавонад.
        payload["unit"] = str(unit.pk)
        write = UnitFeatureValueWriteSerializer(data=payload, context=self.get_serializer_context())
        write.is_valid(raise_exception=True)
        data = write.validated_data
        instance, created = upsert_unit_feature_value(
            company=request.company,
            unit=data["unit"],
            feature=data["feature"],
            value_columns=data["value_columns"],
        )
        return Response(UnitFeatureValueSerializer(instance).data, status=201 if created else 200)
