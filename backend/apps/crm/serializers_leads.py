"""Serializer-ҳои Lead ва Opportunity.

Қоидаи асосии ин файл: **ҳолат ва марҳила дар serializer-и навишт НЕСТАНД**.

``Lead.status`` ва ``Opportunity.stage``/``status`` танҳо аз action-ҳои
махсус (``change-status``, ``change-stage``, ``convert``, ``mark-won``,
``mark-lost``) мегузаранд. Агар онҳо дар serializer-и навишт мебуданд, як
``PATCH``-и оддии «таҳрири сарлавҳа» метавонист ҳолатро бе таърих, бе аудит ва
бе санҷиши матритса иваз кунад — яъне тамоми қабати гузариш бемаъно мешуд.
"""

from __future__ import annotations

from django.db.models import Q
from rest_framework import serializers

from apps.accounts.models import User
from apps.common.serializers import (
    ProjectScopedPrimaryKeyRelatedField,
    TenantPrimaryKeyRelatedField,
    UserNameField,
)
from apps.projects.models import Project
from apps.properties.models import Unit, UnitType

from .models import (
    CRMContact,
    DealStage,
    Lead,
    LeadSource,
    LeadStatusHistory,
    LostReason,
    Opportunity,
    OpportunityStageHistory,
    SalesTeam,
)


class DictionaryPrimaryKeyRelatedField(TenantPrimaryKeyRelatedField):
    """FK ба луғати «глобалӣ ё аз они ширкат» (``company`` метавонад NULL бошад).

    ``TenantPrimaryKeyRelatedField`` барои ин луғатҳо кор намекунад: онҳо
    ``TenantOwnedModel`` нестанд ва manager-и онҳо ``for_company`` надорад,
    бинобар ин он ба ``objects.all()`` бармегашт ва сатри ширкати ДИГАР қабул
    мешуд. Ин ҷо доира ошкоро сохта мешавад.

    ``is_active`` дар ин ҷо филтр НАМЕШАВАД: сатри ғайрифаъол бояд ба қабати
    service расад, то он хатои домении дақиқ (``invalid_deal_stage_transition``)
    диҳад, на «чунин ID вуҷуд надорад».
    """

    def get_queryset(self):
        request = self.context.get("request")
        company = getattr(request, "company", None) if request else None
        queryset = self._model.objects.all()
        if company is None:
            return queryset.filter(company__isnull=True)
        return queryset.filter(Q(company__isnull=True) | Q(company=company))


# --- Lead --------------------------------------------------------------------
#: Майдонҳое, ки танҳо аз action-и махсус тағйир меёбанд.
_LEAD_ACTION_ONLY = [
    "status",
    "qualified_at",
    "converted_at",
    "lost_at",
    "archived_at",
]

_LEAD_AUDIT = [
    "id",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "row_version",
]

_LEAD_READ_FIELDS = [
    "id",
    "contact",
    "title",
    "source",
    "source_detail",
    "campaign_reference",
    "status",
    "priority",
    "temperature",
    "assigned_to",
    "team",
    "estimated_budget_min",
    "estimated_budget_max",
    "currency",
    "preferred_project",
    "preferred_unit_type",
    "preferred_rooms_min",
    "preferred_rooms_max",
    "preferred_area_min",
    "preferred_area_max",
    "preferred_price_min",
    "preferred_price_max",
    "preferred_floor_min",
    "preferred_floor_max",
    "preferred_location",
    "preferred_features",
    "purchase_timeline",
    "financing_type",
    "first_contact_at",
    "last_contact_at",
    "next_follow_up_at",
    "qualified_at",
    "converted_at",
    "lost_at",
    "lost_reason",
    "lost_comment",
    "score",
    "archived_at",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "row_version",
]


class LeadListSerializer(serializers.ModelSerializer):
    """Намуди сабук барои ҷадвал — матни дароз ва талаботи муфассал нест.

    Майдонҳои ``*_name`` танҳо НАМОИШӢанд ва ба қарордоди навишт дахл надоранд.
    Бе онҳо ҷадвали frontend ё UUID-и хом нишон медод, ё барои ҳар сатр
    дархости иловагӣ мефиристод (N+1). Ҳамаи манбаъҳо дар ``LeadViewSet``
    ``select_related`` шудаанд, бинобар ин ин майдонҳо ЯГОН query-и иловагӣ
    намеоранд — буҷети query бо тест муҳофизат мешавад.

    ``status``/``priority``/``temperature`` қасдан код мемонанд: тарҷумаи онҳо
    аз ``/crm/meta/enums/`` меояд, то матни намоиш дар ду ҷо такрор нашавад.
    """

    contact_name = serializers.CharField(source="contact.display_name", read_only=True, default="")
    source_name = serializers.CharField(source="source.name", read_only=True, default="")
    assigned_to_name = UserNameField(source="assigned_to")
    team_name = serializers.CharField(source="team.name", read_only=True, default="")
    preferred_project_name = serializers.CharField(
        source="preferred_project.name", read_only=True, default=""
    )

    class Meta:
        model = Lead
        fields = [
            "id",
            "contact",
            "contact_name",
            "title",
            "source",
            "source_name",
            "status",
            "priority",
            "temperature",
            "assigned_to",
            "assigned_to_name",
            "team",
            "team_name",
            "estimated_budget_min",
            "estimated_budget_max",
            "currency",
            "preferred_project",
            "preferred_project_name",
            "next_follow_up_at",
            "score",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class LeadSerializer(serializers.ModelSerializer):
    class Meta:
        model = Lead
        fields = _LEAD_READ_FIELDS
        read_only_fields = [*_LEAD_AUDIT, *_LEAD_ACTION_ONLY]


class LeadWriteSerializer(serializers.ModelSerializer):
    """Сохтан ва таҳрири lead. ``status`` дар ин ҷо УМУМАН нест."""

    contact = TenantPrimaryKeyRelatedField(model=CRMContact)
    # ЭЗОҲ: майдони модел маҳз ``source`` ном дорад, вале ``source`` дар
    # ``rest_framework.fields.Field`` атрибути хидматӣ (сатр) аст. Дар runtime
    # ихтилоф нест — metaclass-и serializer ҳамаи майдонҳоро аз namespace-и синф
    # ба ``_declared_fields`` мебарорад — вале type checker эъломияи синфи
    # асосиро мебинад. Номи майдонро иваз кардан мумкин нест (қарордоди API).
    source = DictionaryPrimaryKeyRelatedField(  # type: ignore[assignment]
        model=LeadSource, required=False, allow_null=True
    )
    team = TenantPrimaryKeyRelatedField(model=SalesTeam, required=False, allow_null=True)
    preferred_project = ProjectScopedPrimaryKeyRelatedField(
        model=Project, project_field="id", required=False, allow_null=True
    )
    preferred_unit_type = serializers.PrimaryKeyRelatedField(
        queryset=UnitType.objects.all(), required=False, allow_null=True
    )

    class Meta:
        model = Lead
        fields = [
            "contact",
            "title",
            "source",
            "source_detail",
            "campaign_reference",
            "priority",
            "temperature",
            "team",
            "estimated_budget_min",
            "estimated_budget_max",
            "currency",
            "preferred_project",
            "preferred_unit_type",
            "preferred_rooms_min",
            "preferred_rooms_max",
            "preferred_area_min",
            "preferred_area_max",
            "preferred_price_min",
            "preferred_price_max",
            "preferred_floor_min",
            "preferred_floor_max",
            "preferred_location",
            "preferred_features",
            "purchase_timeline",
            "financing_type",
            "next_follow_up_at",
            "score",
        ]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        company = getattr(request, "company", None) if request else None
        unit_type_field = self.fields["preferred_unit_type"]
        # ``queryset`` танҳо дар relational field вуҷуд дорад.
        if isinstance(unit_type_field, serializers.RelatedField):
            unit_type_field.queryset = UnitType.objects.filter(
                Q(company__isnull=True) | Q(company=company)
            )

    def validate(self, attrs):
        """Доираҳо ва пулро тафтиш мекунад (константаҳои база такрор мешаванд).

        ``CheckConstraint``-ҳои модел манбаи ниҳоии ҳақиқатанд, вале онҳо 500-и
        ``IntegrityError`` медиҳанд — ин ҷо ҳамон қоида ба хатои 400-и фаҳмо бо
        номи майдон табдил меёбад.
        """

        def pick(field):
            return attrs.get(field, getattr(self.instance, field, None))

        ranges = (
            ("estimated_budget_min", "estimated_budget_max"),
            ("preferred_area_min", "preferred_area_max"),
            ("preferred_price_min", "preferred_price_max"),
            ("preferred_rooms_min", "preferred_rooms_max"),
            ("preferred_floor_min", "preferred_floor_max"),
        )
        for low_name, high_name in ranges:
            low, high = pick(low_name), pick(high_name)
            if low is not None and high is not None and low > high:
                raise serializers.ValidationError(
                    {high_name: "Ҳадди боло аз ҳадди поён хурд буда наметавонад."}
                )
        money_fields = (
            "estimated_budget_min",
            "estimated_budget_max",
            "preferred_price_min",
            "preferred_price_max",
            "preferred_area_min",
            "preferred_area_max",
        )
        for field in money_fields:
            value = attrs.get(field)
            if value is not None and value < 0:
                raise serializers.ValidationError({field: "Қимат манфӣ буда наметавонад."})
        score = attrs.get("score")
        if score is not None and not (0 <= score <= 100):
            raise serializers.ValidationError({"score": "Хол бояд дар ҳудуди 0..100 бошад."})
        return attrs


class LeadStatusHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = LeadStatusHistory
        fields = [
            "id",
            "lead",
            "from_status",
            "to_status",
            "reason",
            "source",
            "metadata",
            "actor_role",
            "version_before",
            "version_after",
            "changed_by",
            "created_at",
        ]
        read_only_fields = fields


# --- Дархостҳои action-и Lead ------------------------------------------------
class ChangeLeadStatusSerializer(serializers.Serializer):
    """``expected_version`` ҳатмист — optimistic locking."""

    to_status = serializers.ChoiceField(choices=Lead.Status.choices)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()


class AssignLeadSerializer(serializers.Serializer):
    """Узвияти ``assigned_to`` дар қабати service тафтиш мешавад.

    Queryset-и корбарон ин ҷо маҳдуд намешавад: маҳдуд кардани он ID-и
    корбарони ширкати дигарро ба хатои «вуҷуд надорад» табдил медод, ҳол он ки
    қарордод ``cross_tenant_reference``-и ошкорро талаб мекунад.
    """

    assigned_to = serializers.PrimaryKeyRelatedField(queryset=User.objects.all())
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()


class ReopenLeadSerializer(serializers.Serializer):
    """Аз нав кушодани lead-и гумшуда — сабаб ҲАТМист."""

    reason = serializers.CharField(max_length=255)
    expected_version = serializers.IntegerField()


class ConvertLeadSerializer(serializers.Serializer):
    """Конверсия ба deal. Ҳамаи майдонҳо ихтиёрӣанд — пешфарзҳо аз худи lead."""

    title = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    estimated_value = serializers.DecimalField(
        max_digits=16, decimal_places=2, required=False, allow_null=True
    )
    expected_close_date = serializers.DateField(required=False, allow_null=True)
    probability_percent = serializers.IntegerField(
        min_value=0, max_value=100, required=False, default=0
    )
    sales_team = TenantPrimaryKeyRelatedField(model=SalesTeam, required=False, allow_null=True)
    primary_project = ProjectScopedPrimaryKeyRelatedField(
        model=Project, project_field="id", required=False, allow_null=True
    )
    primary_unit = ProjectScopedPrimaryKeyRelatedField(
        model=Unit, project_field="building__project_id", required=False, allow_null=True
    )
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()


# --- Opportunity -------------------------------------------------------------
_OPPORTUNITY_READ_FIELDS = [
    "id",
    "lead",
    "contact",
    "title",
    "stage",
    "status",
    "priority",
    "assigned_to",
    "sales_team",
    "estimated_value",
    "expected_close_date",
    "probability_percent",
    "weighted_value",
    "currency",
    "primary_project",
    "primary_unit",
    "offered_price",
    "discount_type",
    "discount_value",
    "final_offered_price",
    "next_action",
    "next_action_at",
    "won_at",
    "lost_at",
    "lost_reason",
    "lost_comment",
    "external_reference",
    "stage_entered_at",
    "archived_at",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "row_version",
]

#: Майдонҳое, ки танҳо аз action-и махсус меоянд (mark-won/mark-lost/change-stage).
_OPPORTUNITY_ACTION_ONLY = [
    "stage",
    "status",
    "won_at",
    "lost_at",
    "lost_reason",
    "lost_comment",
    "external_reference",
    "stage_entered_at",
    "archived_at",
]

#: Аз ҷониби server ҳисоб мешавад — frontend манбаи ҳақиқат нест.
_OPPORTUNITY_COMPUTED = ["weighted_value"]


class OpportunityListSerializer(serializers.ModelSerializer):
    """Сатри ҷадвали deal — ҳамон қоидаи ``LeadListSerializer``.

    ``stage_code`` дар паҳлӯи ``stage_name`` меистад: ном матни озоди ширкат
    аст ва тарҷума мешавад, вале мантиқи frontend (ранг, тартиб, шарти тугма)
    бояд ба КОДи устувор такя кунад, на ба матни намоиш.
    """

    contact_name = serializers.CharField(source="contact.display_name", read_only=True, default="")
    lead_title = serializers.CharField(source="lead.title", read_only=True, default="")
    # `stage.name`-и хом хонда НАМЕШАВАД: марҳилаи СИСТЕМАВӢ дар пойгоҳ номи
    # холӣ дорад ва матни он аз ҷадвали `crm.meta` барои локали дархост меояд
    # (ниг. `crm.meta.deal_stage_name`). `stage_code` бетағйир мемонад — маҳз
    # он устувор аст ва мантиқи frontend ба он такя мекунад.
    stage_name = serializers.SerializerMethodField()
    stage_code = serializers.CharField(source="stage.code", read_only=True, default="")

    def get_stage_name(self, obj) -> str:
        from apps.crm import meta as crm_meta

        if obj.stage_id is None:
            return ""
        request = self.context.get("request")
        locale = (
            crm_meta.resolve_locale(request)
            if request is not None
            else crm_meta.LABEL_FALLBACK_LOCALE
        )
        return crm_meta.deal_stage_name(obj.stage, locale)

    assigned_to_name = UserNameField(source="assigned_to")
    sales_team_name = serializers.CharField(source="sales_team.name", read_only=True, default="")
    primary_project_name = serializers.CharField(
        source="primary_project.name", read_only=True, default=""
    )
    #: Маҳз ``Unit.number`` рақами объектро нигоҳ медорад (``code``/``label``
    #: ихтиёрӣанд ва метавонанд холӣ бошанд).
    primary_unit_number = serializers.CharField(
        source="primary_unit.number", read_only=True, default=""
    )

    class Meta:
        model = Opportunity
        fields = [
            "id",
            "lead",
            "lead_title",
            "contact",
            "contact_name",
            "title",
            "stage",
            "stage_name",
            "stage_code",
            "status",
            "priority",
            "assigned_to",
            "assigned_to_name",
            "sales_team",
            "sales_team_name",
            "estimated_value",
            "weighted_value",
            "probability_percent",
            "currency",
            "expected_close_date",
            "primary_project",
            "primary_project_name",
            "primary_unit",
            "primary_unit_number",
            "stage_entered_at",
            "created_at",
            "row_version",
        ]
        read_only_fields = fields


class OpportunitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Opportunity
        fields = _OPPORTUNITY_READ_FIELDS
        read_only_fields = [
            "id",
            "lead",
            "created_by",
            "updated_by",
            "created_at",
            "updated_at",
            "row_version",
            *_OPPORTUNITY_ACTION_ONLY,
            *_OPPORTUNITY_COMPUTED,
        ]


class OpportunityWriteSerializer(serializers.ModelSerializer):
    """``stage`` ва ``status`` дар ин ҷо нестанд — ниг. docstring-и модул."""

    contact = TenantPrimaryKeyRelatedField(model=CRMContact)
    lead = TenantPrimaryKeyRelatedField(model=Lead, required=False, allow_null=True)
    sales_team = TenantPrimaryKeyRelatedField(model=SalesTeam, required=False, allow_null=True)
    primary_project = ProjectScopedPrimaryKeyRelatedField(
        model=Project, project_field="id", required=False, allow_null=True
    )
    primary_unit = ProjectScopedPrimaryKeyRelatedField(
        model=Unit, project_field="building__project_id", required=False, allow_null=True
    )

    class Meta:
        model = Opportunity
        fields = [
            "lead",
            "contact",
            "title",
            "priority",
            "sales_team",
            "estimated_value",
            "expected_close_date",
            "probability_percent",
            "currency",
            "primary_project",
            "primary_unit",
            "offered_price",
            "discount_type",
            "discount_value",
            "final_offered_price",
            "next_action",
            "next_action_at",
        ]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        # Пайванди lead баъди сохтан тағйирнопазир аст: ``uq_opportunity_lead``
        # як deal ба як lead кафолат медиҳад ва кӯчонидани он таърихи конверсияро
        # вайрон мекард.
        if self.instance is not None:
            self.fields["lead"].read_only = True

    def validate(self, attrs):
        for field in ("estimated_value", "offered_price", "final_offered_price", "discount_value"):
            value = attrs.get(field)
            if value is not None and value < 0:
                raise serializers.ValidationError({field: "Пул манфӣ буда наметавонад."})
        probability = attrs.get("probability_percent")
        if probability is not None and not (0 <= probability <= 100):
            raise serializers.ValidationError(
                {"probability_percent": "Эҳтимолият бояд дар ҳудуди 0..100 бошад."}
            )
        return attrs


class OpportunityStageHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = OpportunityStageHistory
        fields = [
            "id",
            "opportunity",
            "from_stage",
            "to_stage",
            "from_status",
            "to_status",
            "reason",
            "source",
            "metadata",
            "actor_role",
            "version_before",
            "version_after",
            "changed_by",
            "created_at",
        ]
        read_only_fields = fields


# --- Дархостҳои action-и Opportunity -----------------------------------------
class ChangeStageSerializer(serializers.Serializer):
    to_stage = DictionaryPrimaryKeyRelatedField(model=DealStage)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    expected_version = serializers.IntegerField()


class AssignOpportunitySerializer(AssignLeadSerializer):
    """Ҳамон қарордоди ``AssignLeadSerializer``."""


class MarkWonSerializer(serializers.Serializer):
    """Ҳам ``reason`` ва ҳам ``external_reference`` ҳатмиянд.

    Сабаб дар ``services_opportunities.mark_won`` муфассал шарҳ дода шудааст:
    дар Phase 3 шартнома/пардохт нест, бинобар ин истиноди берунӣ ягона исботи
    бурд аст.
    """

    reason = serializers.CharField(max_length=255)
    external_reference = serializers.CharField(max_length=128)
    expected_version = serializers.IntegerField()


class MarkLostSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=255)
    lost_reason = DictionaryPrimaryKeyRelatedField(model=LostReason)
    lost_comment = serializers.CharField(
        max_length=512, required=False, allow_blank=True, default=""
    )
    expected_version = serializers.IntegerField()
