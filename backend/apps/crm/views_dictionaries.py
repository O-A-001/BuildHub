"""API-и луғатҳои CRM, дастаи фурӯш ва endpoint-ҳои ``meta``.

Чор қоидаи ҳатмии ин файл:

1. **Ҳар action калиди худро дар ``required_permissions`` дорад.** Калиди набуда
   маънои «БЕ санҷиш»-ро дорад (ниг. ``HasPermission._required_code``) — яъне як
   action-и фаромӯшшуда фавран сӯрохи амниятӣ мешавад, на хато.
2. **Ҳеҷ мантиқи домен дар view нест.** View танҳо payload-ро месанҷад ва ба
   ``services_dictionaries`` медиҳад; ҳимояи сатри глобалӣ, сатри системавӣ,
   такрори ``code``, санҷиши tenant ва audit дар қабати service мемонанд.
3. **``DELETE`` вуҷуд надорад (405).** Сатри луғат ҳазф намешавад, балки бо
   ``is_active=False`` ғайрифаъол мешавад: ба он lead ва deal-ҳои КӮҲНА истинод
   мекунанд ва ҳазф ё ҷадвали таърихро мешикаст, ё ``PROTECT``-и FK-ро.
   ``http_method_names`` инро дар сатҳи транспорт мебандад ва
   ``mixins.DestroyModelMixin`` умуман васл намешавад.
4. **``include_inactive`` танҳо ба ``list`` тааллуқ дорад.** Дар action-ҳои
   ҷузъӣ (``retrieve``/``partial_update``) доира ҲАМЕША сатрҳои ғайрифаъолро
   дар бар мегирад — вагарна сатри хомӯшшуда аз рӯи ID низ 404 медод ва онро
   дигар барқарор кардан имконнопазир мешуд.

**Изолятсияи tenant.** Луғатҳо ``TenantOwnedModel`` НЕСТАНД (``company``
метавонад NULL бошад), бинобар ин ``TenantScopedViewSetMixin`` дар ин ҷо кор
намекунад ва доира ошкоро аз ``services_dictionaries.dictionary_queryset``
меояд. Натиҷа ҳамон аст: сатри ширкати ДИГАР ба queryset намеафтад ва
дархости он 404 медиҳад, на 403.
"""

from __future__ import annotations

from typing import Any, ClassVar

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common import exceptions as err
from apps.common.mixins import AuditContextMixin
from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import RequiresFeature

from . import meta as crm_meta
from . import services_dictionaries as services
from .filters_dictionaries import (
    ActivityTypeFilter,
    DealStageFilter,
    LeadSourceFilter,
    LostReasonFilter,
    SalesTeamFilter,
)
from apps.crm.services_opportunities import ensure_system_deal_stages
from .models import ActivityType, DealStage, LeadSource, LostReason, SalesTeam
from .serializers_dictionaries import (
    ActivityTypeCreateSerializer,
    ActivityTypeSerializer,
    ActivityTypeUpdateSerializer,
    DealStageCreateSerializer,
    DealStageSerializer,
    DealStageUpdateSerializer,
    EnumCatalogueSerializer,
    LeadSourceCreateSerializer,
    LeadSourceSerializer,
    LeadSourceUpdateSerializer,
    LostReasonCreateSerializer,
    LostReasonSerializer,
    LostReasonUpdateSerializer,
    SalesTeamCreateSerializer,
    SalesTeamSerializer,
    SalesTeamUpdateSerializer,
    StatusCatalogueSerializer,
)

#: Ҳар action ошкоро номбар шудааст: калиди набуда маънои «бе маҳдудият»-ро
#: дорад, бинобар ин рӯйхати пурра дар як ҷо нигоҳ дошта мешавад.
DICTIONARY_THROTTLE_SCOPES: dict[str, str] = {
    "list": ThrottleScope.CRM_READ,
    "retrieve": ThrottleScope.CRM_READ,
    "create": ThrottleScope.CRM_WRITE,
    "partial_update": ThrottleScope.CRM_WRITE,
    "default": ThrottleScope.CRM_WRITE,
}

#: Қиматҳое, ки ҳамчун «ҳа» қабул мешаванд (ҳамон қоидаи ``include_archived``).
_TRUTHY = ("1", "true", "yes")


def _flag(request, name: str) -> bool:
    """Парчами query-и boolean-ро мехонад."""
    return str(request.query_params.get(name, "")).lower() in _TRUTHY


class _BaseDictionaryViewSet(
    AuditContextMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Асоси ҳамаи ViewSet-ҳои луғат: рӯйхат, сохтан, хондан, таҳрир.

    Зерсинф танҳо модел, serializer-ҳо, филтр ва иҷозатҳоро эълон мекунад — ҳеҷ
    мантиқи такрорӣ нест. Ҳамин сохт кафолат медиҳад, ки қоидаи «сатри глобалӣ
    танҳо хондашаванда» ва «ғайрифаъол пинҳон, вале дастрас» дар ҳамаи панҷ
    луғат ЯКХЕЛА кор мекунад ва дар яке аз онҳо фаромӯш намешавад.
    """

    #: Slug-и entity барои audit — зерсинф онро ҲАТМАН эълон мекунад.
    audit_entity: ClassVar[str] = ""
    model: ClassVar[Any] = None
    read_serializer_class: ClassVar[Any] = None
    create_serializer_class: ClassVar[Any] = None
    update_serializer_class: ClassVar[Any] = None

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = DICTIONARY_THROTTLE_SCOPES
    # ``delete`` ва ``put`` умуман нестанд — ниг. docstring-и модул.
    http_method_names = ["get", "post", "patch", "head", "options"]
    search_fields = ["code", "name", "description"]
    ordering_fields = ["sort_order", "code", "name", "created_at"]
    ordering = ["sort_order", "code"]

    # --- доира --------------------------------------------------------------
    def _company(self):
        company = getattr(self.request, "company", None)
        if company is None:
            raise err.CompanyRequired()
        return company

    def _include_inactive(self) -> bool:
        """Дар ``list`` — аз query; дар ҳама ҷои дигар — ҲАМЕША ``True``.

        Ниг. қоидаи 4-и docstring-и модул: сатри ғайрифаъол ҳазф нашудааст ва
        аз рӯи ID бояд хонда ва барқарор карда шавад.
        """
        if self.action != "list":
            return True
        return _flag(self.request, "include_inactive")

    def get_queryset(self):
        return services.dictionary_queryset(
            self.model, self._company(), include_inactive=self._include_inactive()
        )

    def get_serializer_class(self):
        if self.action == "create":
            return self.create_serializer_class
        if self.action == "partial_update":
            return self.update_serializer_class
        return self.read_serializer_class

    def _render(self, entry, *, status_code: int = 200) -> Response:
        serializer = self.read_serializer_class(entry, context=self.get_serializer_context())
        return Response(serializer.data, status=status_code)

    # --- сохтан ва навсозӣ ---------------------------------------------------
    def create(self, request, *args, **kwargs):
        """Сатри НАВИ луғат — ҳамеша аз они ШИРКАТ.

        ``company`` аз контексти дархост меояд; сатри глобалӣ аз API сохта
        намешавад (ниг. ``services_dictionaries.create_dictionary_entry``).
        """
        payload = self.create_serializer_class(data=request.data)
        payload.is_valid(raise_exception=True)
        entry = services.create_dictionary_entry(
            model=self.model,
            company=self._company(),
            data=dict(payload.validated_data),
            entity=self.audit_entity,
            actor=request.user,
        )
        return self._render(entry, status_code=201)

    def partial_update(self, request, *args, **kwargs):
        """Таҳрири сатри луғат.

        ``PUT`` қасдан вуҷуд надорад: навсозии пурра маънои «ҳамаи майдонҳоро
        фиристед»-ро медод ва ҳар клиенти нимкора ``sort_order``/``is_active``-ро
        хомӯшона ба қимати пешфарз бармегардонд.
        """
        entry = self.get_object()
        payload = self.update_serializer_class(data=request.data)
        payload.is_valid(raise_exception=True)
        entry = services.update_dictionary_entry(
            entry=entry,
            data=dict(payload.validated_data),
            entity=self.audit_entity,
            actor=request.user,
        )
        return self._render(entry)


@extend_schema(tags=["crm-dictionaries"])
class LeadSourceViewSet(_BaseDictionaryViewSet):
    """Манбаи lead: рӯйхат (глобалӣ + ширкат), сохтан, таҳрир."""

    audit_entity = services.LEAD_SOURCE_ENTITY
    model = LeadSource
    queryset = LeadSource.objects.all()
    read_serializer_class = LeadSourceSerializer
    create_serializer_class = LeadSourceCreateSerializer
    update_serializer_class = LeadSourceUpdateSerializer
    filterset_class = LeadSourceFilter
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_SOURCES_PERMISSION,
        "partial_update": services.MANAGE_SOURCES_PERMISSION,
    }


@extend_schema(tags=["crm-dictionaries"])
class LostReasonViewSet(_BaseDictionaryViewSet):
    """Сабаби гум шудани lead/deal: рӯйхат, сохтан, таҳрир."""

    audit_entity = services.LOST_REASON_ENTITY
    model = LostReason
    queryset = LostReason.objects.all()
    read_serializer_class = LostReasonSerializer
    create_serializer_class = LostReasonCreateSerializer
    update_serializer_class = LostReasonUpdateSerializer
    filterset_class = LostReasonFilter
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_LOST_REASONS_PERMISSION,
        "partial_update": services.MANAGE_LOST_REASONS_PERMISSION,
    }


@extend_schema(tags=["crm-dictionaries"])
class DealStageViewSet(_BaseDictionaryViewSet):
    """Марҳилаи қубури фурӯш.

    Ин ягона луғатест, ки сатрҳои ``is_system=True`` дорад: ба онҳо конверсия,
    mark-won/lost ва талаботи марҳила аз рӯи ``code`` мурочиат мекунанд. Қоидаи
    онҳо дар ``services_dictionaries.guard_system`` аст.
    """

    audit_entity = services.DEAL_STAGE_ENTITY
    model = DealStage
    queryset = DealStage.objects.all()
    read_serializer_class = DealStageSerializer
    create_serializer_class = DealStageCreateSerializer
    update_serializer_class = DealStageUpdateSerializer
    filterset_class = DealStageFilter
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_STAGES_PERMISSION,
        "partial_update": services.MANAGE_STAGES_PERMISSION,
    }

    def list(self, request, *args, **kwargs):
        """*** ЧАРО РӮЙХАТ ЛУҒАТРО ХУДАШ МЕСОЗАД ***

        ``ensure_system_deal_stages`` қасдан танбал аст ва то ин ҷо танҳо
        ҳангоми КОНВЕРСИЯ даъват мешуд. Натиҷаи барои корбар намоён чунин буд:

            # фавран пас аз сабти номи ширкат
            GET /api/v1/crm/deal-stages/  -> 200 {"count": 0, "results": []}
            # пас аз аввалин POST /crm/leads/{id}/convert/
            GET /api/v1/crm/deal-stages/  -> 200 count=12

        Яъне тахтаи Kanban-и ширкати НАВ холӣ кушода мешавад ва чунин менамояд,
        ки модули фурӯш умуман кор намекунад — маҳз дар лаҳзае, ки корбар
        аввалин бор ба он менигарад.

        Ин ҷо ``get_or_create`` бо калиди ``(company, code)`` истифода мешавад,
        пас даъвати такрорӣ ҳеҷ сатри нав намесозад ва хондани рӯйхат
        идемпотент мемонад.
        """
        ensure_system_deal_stages(request.company)
        return super().list(request, *args, **kwargs)


@extend_schema(tags=["crm-dictionaries"])
class ActivityTypeViewSet(_BaseDictionaryViewSet):
    """Навъи фаъолият: рӯйхат, сохтан, таҳрир."""

    audit_entity = services.ACTIVITY_TYPE_ENTITY
    model = ActivityType
    queryset = ActivityType.objects.all()
    read_serializer_class = ActivityTypeSerializer
    create_serializer_class = ActivityTypeCreateSerializer
    update_serializer_class = ActivityTypeUpdateSerializer
    filterset_class = ActivityTypeFilter
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_ACTIVITY_TYPES_PERMISSION,
        "partial_update": services.MANAGE_ACTIVITY_TYPES_PERMISSION,
    }


@extend_schema(tags=["crm-dictionaries"])
class SalesTeamViewSet(
    AuditContextMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Дастаи фурӯш: рӯйхат, сохтан, таҳрир.

    Аз ``_BaseDictionaryViewSet`` ҷудост, зеро ``SalesTeam`` луғат нест:
    ``TenantOwnedModel`` аст (сатри глобалӣ надорад), ``sort_order`` надорад ва
    ду M2M дорад, ки ҳар кадом санҷиши tenant-и худро мехоҳад.
    """

    audit_entity = services.SALES_TEAM_ENTITY
    queryset = SalesTeam.objects.select_related("manager").all()
    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope_map = DICTIONARY_THROTTLE_SCOPES
    http_method_names = ["get", "post", "patch", "head", "options"]
    filterset_class = SalesTeamFilter
    search_fields = ["code", "name"]
    ordering_fields = ["name", "code", "created_at"]
    ordering = ["name", "code"]
    required_permissions = {
        "list": services.VIEW_PERMISSION,
        "retrieve": services.VIEW_PERMISSION,
        "create": services.MANAGE_TEAMS_PERMISSION,
        "partial_update": services.MANAGE_TEAMS_PERMISSION,
    }

    def _company(self):
        company = getattr(self.request, "company", None)
        if company is None:
            raise err.CompanyRequired()
        return company

    def get_queryset(self):
        include_inactive = self.action != "list" or _flag(self.request, "include_inactive")
        queryset = services.sales_team_queryset(self._company(), include_inactive=include_inactive)
        # ``prefetch_related`` барои ду M2M ҲАТМист: serializer ``members`` ва
        # ``projects``-ро render мекунад, бинобар ин бе он ҳар сатри саҳифа ду
        # дархости иловагӣ медод (N+1). Ҳудуди шумораи дархост бо тест
        # муҳофизат мешавад. Доира (scope) дар service мемонад — ин ҷо танҳо
        # стратегияи хониш аст.
        return queryset.prefetch_related("members", "projects")

    def get_serializer_class(self):
        if self.action == "create":
            return SalesTeamCreateSerializer
        if self.action == "partial_update":
            return SalesTeamUpdateSerializer
        return SalesTeamSerializer

    def _render(self, team, *, status_code: int = 200) -> Response:
        serializer = SalesTeamSerializer(team, context=self.get_serializer_context())
        return Response(serializer.data, status=status_code)

    def create(self, request, *args, **kwargs):
        """Дастаи нав — ҳар узв ва ҳар лоиҳа аз ҳамон ширкат бояд бошад."""
        payload = SalesTeamCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        team = services.create_sales_team(
            company=self._company(), data=dict(payload.validated_data), actor=request.user
        )
        return self._render(team, status_code=201)

    def partial_update(self, request, *args, **kwargs):
        """Таҳрири даста; ``members``/``projects``-и нафиристодашуда даст нарасида мемонанд."""
        team = self.get_object()
        payload = SalesTeamUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        team = services.update_sales_team(
            team=team, data=dict(payload.validated_data), actor=request.user
        )
        return self._render(team)


# --- endpoint-ҳои ``meta`` ----------------------------------------------------
class _MetaView(APIView):
    """Асоси endpoint-ҳои ``meta`` — танҳо хондан, бе ҳеҷ маълумоти tenant.

    Иҷозати ``crm_settings.view`` ба ҳамаи нақшҳои CRM (аз ҷумла ``sales_agent``)
    дода мешавад: бе рӯйхати ҳолатҳо ҳатто формаи оддии lead кор намекунад.
    Аутентификатсия ва контексти ширкат ҳамоно ҳатмист — ин ҷадвали дохилии
    домен аст, на маълумоти оммавӣ.
    """

    permission_classes = [HasPermission, RequiresFeature]
    required_feature = Feature.CRM
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.CRM_READ
    required_permission = services.VIEW_PERMISSION


#: Параметри ошкорои локал барои ҳар ду endpoint-и ``meta``.
#:
#: Ҳатто агар клиент онро нафиристад, ҷавоб ҳамоно локализатсия мешавад
#: (забони корбар -> забони ширкат -> ``tg``) — ниг.
#: ``apps.common.locale.resolve_locale``, ки ин ҷо ЯГОНА қоида барои тамоми
#: сарҳади дохилист.
#:
#: ``Accept-Language`` дар ин тартиб НЕСТ ва қасдан бардошта шудааст: он
#: танзимоти браузер аст ва интихоби ошкори худи корбарро дар профили ӯ бекор
#: мекард (сабаби пурра — docstring-и ``apps.common.locale``).
#:
#: Рамзи ношинос хато НАМЕДИҲАД, балки ба зинаи навбатӣ мегузарад: ин сарҳади
#: дохилист ва ҷадвали барчасп барои ҳар локал ҷавоби дуруст дорад.
_LOCALE_PARAM = OpenApiParameter(
    "locale",
    str,
    description="tg|ru|en. Бе он — забони корбар, баъд забони ширкат ва tg.",
)


class CRMEnumsView(_MetaView):
    """``GET /crm/meta/enums/`` — ҲАМАИ enum-ҳои CRM дар ЯК дархост."""

    @extend_schema(tags=["crm-meta"], responses=EnumCatalogueSerializer, parameters=[_LOCALE_PARAM])
    def get(self, request, *args, **kwargs):
        """Реестри enum-ҳо: ``{"enums": {"LeadStatus": [{"value","label"}, ...]}}``.

        Қиматҳо аз худи ``TextChoices``-и модел гирифта мешаванд (ниг.
        ``apps.crm.meta``), бинобар ин ин ҷавоб ҳеҷ гоҳ аз модел ҷудо намешавад
        ва frontend набояд ягон enum-ро hardcode кунад.

        ``label`` ба локали дархост вобаста аст, ``value`` — НЕ. Бе ин ҷудоӣ
        филтр ва форма пас аз иваз кардани забон мешикастанд.
        """
        return Response({"enums": crm_meta.all_enums(crm_meta.resolve_locale(request))})


class CRMStatusesView(_MetaView):
    """``GET /crm/meta/statuses/`` — ҳолатҳо аз рӯи ДОМЕН."""

    @extend_schema(
        tags=["crm-meta"], responses=StatusCatalogueSerializer, parameters=[_LOCALE_PARAM]
    )
    def get(self, request, *args, **kwargs):
        """Ҳолатҳои lead, deal, фаъолият, намоиш, банд ва таваҷҷуҳ.

        Аз ``/meta/enums/`` ҷудост, зеро UI-и ҷадвал бояд бидонад, ки КАДОМ enum
        ба кадом объект тааллуқ дорад — «ҳамаи enum-ҳо» ба ин савол ҷавоб
        намедиҳад. Локал ҳамон тавре ҳал мешавад, ки дар ``/meta/enums/``.
        """
        return Response({"statuses": crm_meta.status_sets(crm_meta.resolve_locale(request))})
