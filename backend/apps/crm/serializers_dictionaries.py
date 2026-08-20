"""Serializer-ҳои луғатҳои CRM, дастаи фурӯш ва endpoint-ҳои ``meta``.

Ду қоидаи ҳатмии ин файл:

1. **Serializer ҳеҷ гоҳ ``save()`` намекунад.** Ҳар навиштан аз
   ``services_dictionaries`` мегузарад (ҳимояи сатри глобалӣ, сатри системавӣ,
   такрори ``code``, санҷиши tenant, audit). Барои ҳамин ``ModelSerializer``-ҳо
   комилан read-only ҳастанд ва барои навиштан ``Serializer``-и оддӣ истифода
   мешавад.
2. **FK-ҳои дархости навишт бо tenant МАҲДУД НАМЕШАВАНД.** Ҳамон қарордоди
   ``serializers_interests``: queryset-и филтршуда ID-и ширкати дигарро ба
   хатои норавшани «вуҷуд надорад» табдил медод, ҳол он ки Phase 3 коди ошкорои
   ``cross_tenant_reference``-ро талаб мекунад. Санҷиш дар қабати service аст.

**Дар бораи ``code`` дар serializer-и навсозӣ.** Он ``required=False`` аст ва
``default`` НАДОРАД: ``PATCH``-и бо танҳо ``name`` набояд ``code``-ро ба қимати
пешфарз баргардонад. Майдони нафиристодашуда умуман дар ``validated_data``
пайдо намешавад ва ба service намерасад.
"""

from __future__ import annotations

from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.projects.models import Project

from .models import ActivityType, DealStage, LeadSource, LostReason, SalesTeam

User = get_user_model()

#: Майдонҳои муштараки ҳамаи луғатҳо (``_DictionaryModel``).
_BASE_READ_FIELDS = [
    "id",
    "company",
    "is_global",
    "code",
    "name",
    "description",
    "is_active",
    "sort_order",
    "created_at",
    "updated_at",
]


class _DictionaryReadSerializer(serializers.ModelSerializer):
    """Асоси намоиши луғат — ҳама чиз read-only (ниг. docstring-и модул).

    ``is_global`` майдони база нест, балки ҳосили ``company IS NULL``. Он ошкоро
    бармегардад, то frontend бидонад, ки тугмаи «таҳрир»-ро нишон додан лозим
    НЕСТ: сатри глобалӣ ба ҳамаи ширкатҳо тааллуқ дорад ва танҳо хонда мешавад.
    """

    is_global = serializers.SerializerMethodField()

    def get_is_global(self, obj) -> bool:
        return obj.company_id is None


class LeadSourceSerializer(_DictionaryReadSerializer):
    """Манбаи lead — намоиш."""

    class Meta:
        model = LeadSource
        fields = [*_BASE_READ_FIELDS, "source_type"]
        read_only_fields = fields


class LostReasonSerializer(_DictionaryReadSerializer):
    """Сабаби гум шудани lead/deal — намоиш."""

    class Meta:
        model = LostReason
        fields = _BASE_READ_FIELDS
        read_only_fields = fields


class ActivityTypeSerializer(_DictionaryReadSerializer):
    """Навъи фаъолият — намоиш."""

    class Meta:
        model = ActivityType
        fields = _BASE_READ_FIELDS
        read_only_fields = fields


class DealStageSerializer(_DictionaryReadSerializer):
    """Марҳилаи қубури фурӯш — намоиш.

    ``is_system`` ошкоро бармегардад: маҳз он ба frontend мегӯяд, ки ``code`` ва
    хомӯшкунӣ дар ин сатр дастнорасанд (ниг. ``services_dictionaries.guard_system``).
    """

    # *** ЧАРО `name` ҲИСОБ КАРДА МЕШАВАД ***
    #
    # 12 марҳилаи системавӣ аз `DealStage.Code` меоянд ва номи онҳо дар
    # пойгоҳ ХОЛӢ нигоҳ дошта мешавад — вагарна матн дар сатр яхбаста
    # мемонад ва ширкати тоҷикӣ «Needs Analysis / Ready For Contract»
    # мебинад, дар ҳар се локал якхела (чени зинда, 20.08.2026).
    #
    # Тартиб: номи ХУДИ ширкат (агар онро гузошта бошад) -> ҷадвали
    # `crm.meta` барои локали дархост -> локали захира -> label-и англисии
    # модел. Яъне сатри аз нав номгузоришуда ҳеҷ гоҳ бознависӣ намешавад ва
    # коди нави тарҷуманашуда низ матни хондашаванда мегирад.
    name = serializers.SerializerMethodField()

    def get_name(self, obj) -> str:
        from apps.crm import meta as crm_meta

        request = self.context.get("request")
        locale = (
            crm_meta.resolve_locale(request)
            if request is not None
            else crm_meta.LABEL_FALLBACK_LOCALE
        )
        return crm_meta.deal_stage_name(obj, locale)

    class Meta:
        model = DealStage
        fields = [*_BASE_READ_FIELDS, "is_closed", "is_system", "color", "icon"]
        read_only_fields = fields


class SalesTeamSerializer(serializers.ModelSerializer):
    """Дастаи фурӯш — намоиш; ``members``/``projects`` рӯйхати ID."""

    class Meta:
        model = SalesTeam
        fields = [
            "id",
            "company",
            "code",
            "name",
            "manager",
            "members",
            "projects",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


# --- дархостҳои навишт --------------------------------------------------------
class _DictionaryCreateSerializer(serializers.Serializer):
    """Асоси дархости сохтани сатри луғат.

    ``company`` дар ин ҷо НЕСТ ва ҳеҷ гоҳ намешавад: он аз контексти дархост
    гирифта мешавад. Вагарна клиент метавонист ``company=null`` фиристад ва
    сатри ГЛОБАЛӢ созад, ки онро ҳамаи ширкатҳои дигар мебинанд.
    """

    name = serializers.CharField(max_length=120)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)
    sort_order = serializers.IntegerField(min_value=0, required=False)


class _DictionaryUpdateSerializer(serializers.Serializer):
    """Асоси дархости навсозӣ — ягон майдон ``default`` НАДОРАД."""

    name = serializers.CharField(max_length=120, required=False)
    description = serializers.CharField(max_length=255, required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)
    sort_order = serializers.IntegerField(min_value=0, required=False)


class LeadSourceCreateSerializer(_DictionaryCreateSerializer):
    """Сохтани манбаи lead."""

    code = serializers.SlugField(max_length=40)
    source_type = serializers.ChoiceField(choices=LeadSource.SourceType.choices, required=False)


class LeadSourceUpdateSerializer(_DictionaryUpdateSerializer):
    """Навсозии манбаи lead."""

    code = serializers.SlugField(max_length=40, required=False)
    source_type = serializers.ChoiceField(choices=LeadSource.SourceType.choices, required=False)


class LostReasonCreateSerializer(_DictionaryCreateSerializer):
    """Сохтани сабаби бохт."""

    code = serializers.SlugField(max_length=40)


class LostReasonUpdateSerializer(_DictionaryUpdateSerializer):
    """Навсозии сабаби бохт."""

    code = serializers.SlugField(max_length=40, required=False)


class ActivityTypeCreateSerializer(_DictionaryCreateSerializer):
    """Сохтани навъи фаъолият.

    ``code`` рӯйхати МАҲДУД дорад (``ActivityType.Code``), то ҳисоботи байни
    ширкатҳо муқоисашаванда монад; ``name`` бошад матни озоди ширкат аст.
    """

    code = serializers.ChoiceField(choices=ActivityType.Code.choices)


class ActivityTypeUpdateSerializer(_DictionaryUpdateSerializer):
    """Навсозии навъи фаъолият."""

    code = serializers.ChoiceField(choices=ActivityType.Code.choices, required=False)


class DealStageCreateSerializer(_DictionaryCreateSerializer):
    """Сохтани марҳилаи қубур.

    ``is_system`` дар payload вуҷуд надорад: сатри системавиро танҳо
    ``ensure_system_deal_stages`` месозад — вагарна ширкат метавонист сатри
    «ҳазфнашаванда»-и худро сохта, худашро дар доми он монад.
    """

    code = serializers.SlugField(max_length=40)
    is_closed = serializers.BooleanField(required=False)
    color = serializers.CharField(max_length=16, required=False, allow_blank=True)
    icon = serializers.CharField(max_length=64, required=False, allow_blank=True)


class DealStageUpdateSerializer(_DictionaryUpdateSerializer):
    """Навсозии марҳилаи қубур."""

    code = serializers.SlugField(max_length=40, required=False)
    is_closed = serializers.BooleanField(required=False)
    color = serializers.CharField(max_length=16, required=False, allow_blank=True)
    icon = serializers.CharField(max_length=64, required=False, allow_blank=True)


class SalesTeamCreateSerializer(serializers.Serializer):
    """Сохтани дастаи фурӯш.

    ``manager``/``members``/``projects`` queryset-и МАҲДУДНАШУДА доранд — ниг.
    docstring-и модул: ID-и ширкати дигар бояд ``cross_tenant_reference`` диҳад,
    на «вуҷуд надорад».
    """

    name = serializers.CharField(max_length=150)
    code = serializers.SlugField(max_length=40)
    manager = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True
    )
    members = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), many=True, required=False
    )
    projects = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(), many=True, required=False
    )
    is_active = serializers.BooleanField(required=False)


class SalesTeamUpdateSerializer(serializers.Serializer):
    """Навсозии дастаи фурӯш — ягон майдон ``default`` НАДОРАД.

    ``members``/``projects``-и нафиристодашуда даст нарасида мемонанд; агар
    фиристода шаванд, рӯйхат ПУРРА иваз мешавад.
    """

    name = serializers.CharField(max_length=150, required=False)
    code = serializers.SlugField(max_length=40, required=False)
    manager = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), required=False, allow_null=True
    )
    members = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(), many=True, required=False
    )
    projects = serializers.PrimaryKeyRelatedField(
        queryset=Project.objects.all(), many=True, required=False
    )
    is_active = serializers.BooleanField(required=False)


# --- ҷавобҳои ``meta`` (барои OpenAPI) ---------------------------------------
class EnumItemSerializer(serializers.Serializer):
    """Як унсури enum: қимати мошинӣ + матни тоҷикии намоиш."""

    value = serializers.CharField()
    # ЭЗОҲ: `label` номи махфузи `serializers.Field` аст (ҳамон ҳолати `source`
    # дар `serializers_interests`). Дар вақти иҷро `SerializerMetaclass`
    # майдонҳои эълоншударо аз атрибутҳои синф ба `_declared_fields` мебарорад,
    # бинобар ин ҳеҷ пахшкунӣ намемонад. mypy metaclass-ро моделсозӣ намекунад
    # ва инро ҳамчун ихтилоф мебинад.
    label = serializers.CharField()  # type: ignore[assignment]


class EnumCatalogueSerializer(serializers.Serializer):
    """Ҷавоби ``/meta/enums/`` — ҳамаи enum-ҳои CRM дар як дархост.

    ``enums`` луғати «номи enum -> рӯйхати унсурҳо» аст. Он ҳамчун харита
    (на рӯйхат) бармегардад, то frontend бидуни ҷустуҷӯ ба enum-и лозима
    мурочиат кунад.
    """

    enums = serializers.DictField(child=EnumItemSerializer(many=True))


class StatusCatalogueSerializer(serializers.Serializer):
    """Ҷавоби ``/meta/statuses/`` — ҳолатҳо аз рӯи ДОМЕН."""

    statuses = serializers.DictField(child=EnumItemSerializer(many=True))
