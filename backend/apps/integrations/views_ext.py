"""Сарҳади БЕРУНӢ ``/api/ext/v1/`` — API-и интегратсияҳо (Phase 12, §W0-A/§W1-A).

*** ЧАРО ПРЕФИКСИ ТАМОМАН НАВ, НА ``/api/v1/integrations/…`` ***

Ду сарҳад ду қарордоди ГУНОГУН доранд ва ҳеҷ гоҳ бо ҳам омехта нахоҳанд шуд:

* ``/api/v1/**`` — сарҳади мизи корӣ. Ҳар мавҷ метавонад майдон илова кунад,
  serializer-ро иваз кунад ва endpoint-и навро озод созад: ягона мизоҷи он
  frontend-и МОСТ ва он бо ҳамон commit меравад.
* ``/api/ext/v1/**`` — қарордоди ОММАВӢ бо мизоҷони бегона, ки коди худро
  моҳҳо тағйир намедиҳанд. Ҳар тағйири он шикастани мизоҷ аст.

Бо як префикс ин фарқ хомӯшона гум мешуд ва рӯзе як тағйири «хурди дохилӣ»
интегратсияи мизоҷро мешикаст. Префикси ҷудо ҳамин марзро дар ХУДИ URL
намоён мекунад — ва ҳамзамон ба ҳеҷ роҳи мавҷуда бархӯрд намекунад.

*** ЧАРО ДОМЕНҲОИ ТИҶОРАТӢ (``§W1-A``) МАҲЗ ИНҲОЯНД ***

``W0-A`` пойдевор буд ва як ресурс (``projects``) кофӣ буд, то чор қабат
санҷида шавад. ``W1-A`` ҳамон қолабро ба доменҳое паҳн мекунад, ки БЕ онҳо
интегратсия харида намешавад:

* ``properties.read`` — сайти амвол ва портали шарикон рӯйхати хона мехоҳанд;
* ``crm.read``/``crm.write`` — форми сайт → CRM ва баргаштани ҳолати lead;
* ``customers.read`` — ҳисобдорӣ ва рассылка танҳо ХАРИДОРон лозим доранд.

Ҳар ресурс танҳо як ``required_scopes`` эълон мекунад — тамоми қулфҳо
(доира, throttle, ҳисоби квота, изолятсияи tenant) дар ``ExtApiViewSet``
мемонанд ва зерсинф онҳоро фаромӯш карда наметавонад.
"""

from __future__ import annotations

from collections.abc import Set as AbstractSet
from typing import Any, ClassVar

from django.db import transaction
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.response import Response

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.common.idempotency import idempotent
from apps.common.mixins import ProjectScopedViewSetMixin, TenantScopedViewSetMixin
from apps.common.throttling import ApiKeyScopedRateThrottle, ThrottleScope
from apps.crm import services_contacts, services_leads
from apps.crm.models import CRMContact, CRMHistorySource, Lead, LeadStatusHistory, Opportunity
from apps.portal.models_customer import CustomerProfile
from apps.projects.models import Project
from apps.properties.models import Building, Unit

from .filters_ext import (
    ExtBuildingFilter,
    ExtContactFilter,
    ExtCustomerFilter,
    ExtDealFilter,
    ExtLeadFilter,
    ExtProjectFilter,
    ExtUnitFilter,
)
from .mixins import RateLimitHeadersMixin
from .pagination_ext import ExtCursorPagination
from .permissions_api import HasApiKeyScope
from .scope_registry import ApiScope
from .serializers_ext import (
    ExtBuildingSerializer,
    ExtContactSerializer,
    ExtCustomerSerializer,
    ExtDealSerializer,
    ExtLeadCreateSerializer,
    ExtLeadSerializer,
    ExtLeadUpdateSerializer,
    ExtProjectSerializer,
    ExtUnitSerializer,
)

__all__ = [
    "ExtApiViewSet",
    "ExtBuildingViewSet",
    "ExtCompanyWideViewSet",
    "ExtContactViewSet",
    "ExtCustomerViewSet",
    "ExtDealViewSet",
    "ExtLeadViewSet",
    "ExtProjectViewSet",
    "ExtUnitViewSet",
]

EXT_TAG = "Integrations API"

#: Параметрҳое, ки дар ҲАР роҳи берунӣ иҷозат доранд.
#:
#: ``limit``/``cursor`` — пагинатсия (``ExtCursorPagination``); ``format`` —
#: интихоби намуди ҷавоби худи DRF (``?format=json``). Ҳар чизи дигар бояд
#: аз ``filterset_class`` ошкоро эълон шуда бошад.
_ALWAYS_ALLOWED_PARAMS: frozenset[str] = frozenset({"limit", "cursor", "format"})


class ExtApiViewSet(
    RateLimitHeadersMixin,
    ProjectScopedViewSetMixin,
    TenantScopedViewSetMixin,
    viewsets.ReadOnlyModelViewSet,
):
    """Асоси ҳар ресурси сарҳади берунӣ.

    Шаш чиз ҳамеша ҳамроҳанд ва зерсинф онҳоро фаромӯш карда наметавонад:
    дарвозаи scope, throttle-и per-калид, сарлавҳаҳои ``RateLimit-*``,
    пагинатсияи КУРСОРӢ, рад кардани параметри НОМАЪЛУМ ва — аз ин тағйир —
    доираи ЛОИҲАи узвияти калид.
    ``authentication_classes`` қасдан эълон НАМЕШАВАД: рӯйхати умумии
    ``DEFAULT_AUTHENTICATION_CLASSES`` ҳам JWT-ро дорад ва ҳам калидро, вале
    ``HasApiKeyScope`` дархости бе калидро ҳамон ҷо рад мекунад — яъне
    дарвоза ЯК ҷост, на ду.

    *** КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН СИНФ МЕБАНДАД ***

    Калиди API ба УЗВИЯТ баста мешавад (``ApiKey.membership``) ва §W2-C
    аллакай талаб мекунад, ки калид аз соҳиби худ пурқувваттар набошад —
    ``HasApiKeyScope`` иҷозатҳои ҲОЗИРАи ҳамон узвиятро месанҷад. Вале доираи
    ЛОИҲАи ҳамон узвият сарфи назар мешуд: ``ExtApiViewSet`` танҳо
    ``TenantScopedViewSetMixin`` дошт ва дар тамоми ``views_ext.py`` /
    ``views_ext_ops.py`` ягон ``ProjectScopedViewSetMixin`` набуд.

    Дар стеки зинда бо корбари ба ЯК лоиҳа маҳдуд чунин чен шуд::

        POST /api/v1/integrations/api-keys/ {"scopes": [...]}  -> 201
        GET  /api/ext/v1/projects/           -> 4  ['HR221872','QALIM3','QALIM2','QA164616']
        GET  /api/ext/v1/finance/invoices/   -> 13
        GET  /api/ext/v1/construction/tasks/ -> 32
        # ҳамон корбар, ҳамон дам, бо JWT:
        GET  /api/v1/projects/               -> 1  ['HR221872']

    Яъне сарҳади ОММАВӢ аз сарҳади дохилӣ КУШОДАТАР буд ва як ``POST``-и
    сохтани калид тамоми қабати доираро як қадам паҳлӯ мекард.

    *** ҚАРОРДОДИ ЗЕРСИНФ ***

    Ҳар ресурс ``project_scope_field``-и ХУДРО эълон мекунад — пешфарз НЕСТ
    ва ``ProjectScopedViewSetMixin`` эълоннашударо ``ImproperlyConfigured``
    мекунад ҳангоми АВВАЛИН дархост. Ресурсе, ки воқеан роҳи лоиҳа надорад
    (феҳристи умумиширкатӣ), аз ``ExtCompanyWideViewSet`` мерос мегирад ва
    сабабро дар docstring-и худ менависад — «фаромӯш кардан» ва «қарори
    асоснок» бо як нигоҳ фарқ мекунанд.

    Роҳи ҳар ресурс АЙНАН ҳамон роҳест, ки endpoint-и ДОХИЛИИ ҳамон модел
    истифода мебарад. Ин қасдан аст: ду роҳи гуногун барои як ҷадвал маънои
    онро дошт, ки як сарҳад сатреро мебинад, ки дигаре намебинад — ва маҳз
    ҳамин фарқ камбудии ҳозира буд.
    """

    permission_classes = [HasApiKeyScope]
    throttle_classes = [ApiKeyScopedRateThrottle]
    throttle_scope_map: ClassVar[dict[str, str]] = {
        "list": ThrottleScope.API_EXT_READ,
        "retrieve": ThrottleScope.API_EXT_READ,
        # Калиди ``"default"`` ҳатмист: action-и НАВИШТАНи оянда набояд бе ҳад
        # монад. Пешфарз ҳамеша ҳадди ТАНГТАР аст.
        "default": ThrottleScope.API_EXT_WRITE,
    }
    #: Курсор барои ҲАМА — ниг. ``pagination_ext.ExtCursorPagination``.
    pagination_class = ExtCursorPagination
    #: ``OrderingFilter``/``SearchFilter``-и умумӣ қасдан хориҷ карда шуданд:
    #: тартиб бо курсор баста аст (``?ordering=`` онро вайрон мекард) ва
    #: ``?search=`` дар ҳар ҷо ба индекси ихтиёрӣ роҳ медод. Ҷустуҷӯ он ҷо ки
    #: воқеан лозим аст, ҳамчун филтри ОШКОР эълон мешавад.
    filter_backends = [DjangoFilterBackend]
    #: Танҳо хониш дар сатҳи асос. Ресурси навишт инро ошкоро васеъ мекунад
    #: (``ExtLeadViewSet``) — яъне «навиштан» ҳеҷ гоҳ тасодуфан пайдо намешавад.
    http_method_names = ["get", "head", "options"]

    def allowed_query_params(self) -> AbstractSet[str]:
        """Рӯйхати САФЕДи параметрҳои ин роҳ."""
        allowed = set(_ALWAYS_ALLOWED_PARAMS)
        filterset = getattr(self, "filterset_class", None)
        if filterset is not None:
            allowed |= set(filterset.base_filters)
        return allowed

    def initial(self, request, *args: Any, **kwargs: Any) -> None:
        """Параметри НОМАЪЛУМ → ``400 validation_error``.

        *** ЧАРО ХОМӮШӢ ИН ҶО ХАТОИ ХАВФНОК АСТ ***

        DRF параметри нашинохтаро хомӯшона мепартояд. Дар сарҳади дохилӣ ин
        ба назар намерасад: разработчики мо ҳамон рӯз хаторо дар браузер
        мебинад. Дар сарҳади БЕРУНӢ натиҷа дигар аст — интегратсияи мизоҷ бо
        ``?stauts=sold`` (хатои имло) ``200 OK`` бо ҲАМАИ хонаҳо мегирад ва
        онҳоро ҳамчун «фурӯхташуда» ба сайти худ мегузорад. Хато моҳҳо пинҳон
        мемонад ва айби мо ҳисоб мешавад.

        Санҷиш ПАС АЗ ``super()`` меравад, то дархости бе эътимоднома ``401``
        гирад, на ``400``: коди хатои аввалин бояд сабаби АСЛИРО нишон диҳад.
        """
        super().initial(request, *args, **kwargs)
        allowed = self.allowed_query_params()
        unknown = sorted(set(request.query_params) - allowed)
        if unknown:
            raise err.ValidationError(
                "Параметри пурсиши номаълум.",
                details={
                    "unknown_params": unknown,
                    "allowed_params": sorted(allowed),
                },
            )


class ExtCompanyWideViewSet(ExtApiViewSet):
    """Ресурси УМУМИШИРКАТӢ — доираи лоиҳа НАМЕГИРАД.

    *** ЧАРО ИН СИНФ ВУҶУД ДОРАД ***

    ``ProjectScopedViewSetMixin`` пешфарз надорад ва ин дуруст аст: ҷадвале,
    ки роҳи лоиҳа дорад, набояд онро фаромӯш кунад. Вале як қисми ресурсҳо
    роҳи лоиҳа УМУМАН надоранд — феҳристи таъминкунандагон, дафтари контакт,
    рӯйхати кормандон. Барои онҳо ягона роҳи «эълон» гузоштани
    ``project_scope_field``-и сохта мебуд (масалан ``company_id``), ки
    филтри бемаъно месохт ва хонандаро гумроҳ мекард.

    Аз ин рӯ рад кардани доира ОШКОР аст: зерсинф аз ин синф мерос мегирад ва
    сабабро дар docstring-и ХУДАШ менависад. Ҳамон тарзи фикри
    ``tests/test_tenant_scope_contract.py``: истисно иҷозат аст, вале танҳо
    ҳамчун сатри НОМБАРШУДА, на ҳамчун хомӯшӣ.

    Санҷиши қарордод дар ``tests/test_ext_api_project_scope.py`` меистад: он
    ҳар ресурси ``/api/ext/v1/`` -ро мешуморад ва талаб мекунад, ки ё
    ``project_scope_field`` дошта бошад, ё дар рӯйхати ОШКОРи ресурсҳои
    умумиширкатӣ бошад. Ресурси НАВи фаромӯшшуда тестро месӯзонад.
    """

    #: Ошкоро ``None``: ин ҷадвал роҳи лоиҳа надорад.
    project_scope_field = None

    def project_scope_condition(self):
        """Бе филтр — вале маҳз ин ҷо, на бо пешфарзи хомӯши синфи асосӣ."""
        return None


# =============================================================================
# projects.read
# =============================================================================
@extend_schema(tags=[EXT_TAG])
class ExtProjectViewSet(ExtApiViewSet):
    """``GET /api/ext/v1/projects/`` ва ``/projects/{id}/``.

    Лоиҳаи ширкати БЕГОНА ҳатто бо ID-и дуруст ``404`` мегирад, на ``403``:
    ``TenantScopedViewSetMixin`` queryset-ро ба ``request.company`` мебандад ва
    объект умуман вуҷуд надорад. Дар сарҳади берунӣ ин муҳимтар аз сарҳади
    дохилист — ``403`` ба мизоҷи бегона мавҷудияти ҳамон ID-ро тасдиқ мекард.

    ЭЗОҲ (§W1-A): пештар ин ҷо ``ProjectSerializer``-и ДОХИЛӢ истифода мешуд ва
    он ``created_by``/``updated_by`` дошт — яъне ҳар мизоҷи интегратсия ID-и
    кормандони моро мегирифт. Ҳоло ``ExtProjectSerializer`` бо рӯйхати сафеди
    ошкор кор мекунад.
    """

    #: Дар ҷадвали ХУДИ лоиҳа роҳ калиди ибтидоист — ҳамон қарори
    #: ``ProjectViewSet.project_scope_field = "id"``.
    project_scope_field = "id"

    queryset = Project.objects.all()
    serializer_class = ExtProjectSerializer
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.PROJECTS_READ,)
    filterset_class = ExtProjectFilter


# =============================================================================
# properties.read
# =============================================================================
@extend_schema(tags=[EXT_TAG])
class ExtBuildingViewSet(ExtApiViewSet):
    """``GET /buildings/`` ва ``/buildings/{id}/`` — ``properties.read``."""

    #: ``BuildingViewSet``-и дохилӣ. ``Building.project`` FK-и ҲАТМист —
    #: бинои «беруни лоиҳа» вуҷуд надорад, пас ``nullable`` намемонад.
    project_scope_field = "project_id"

    queryset = Building.objects.all()
    serializer_class = ExtBuildingSerializer
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.PROPERTIES_READ,)
    filterset_class = ExtBuildingFilter


@extend_schema(tags=[EXT_TAG])
class ExtUnitViewSet(ExtApiViewSet):
    """``GET /units/`` ва ``/units/{id}/`` — ``properties.read``.

    *** ЧАРО ИН ҶО ``select_related`` НЕСТ ***

    ``ExtUnitSerializer`` ҳамаи FK-ҳоро ҳамчун UUID-и ХОМ медиҳад (``project``,
    ``building``, ``floor``…), яъне DRF ба ``unit.project_id`` мерасад ва
    объекти алоқамандро умуман БОР НАМЕКУНАД (``use_pk_only_optimization``).
    ``select_related`` дар ин ҳолат N+1-ро ҳал намекунад — он вуҷуд надорад —
    балки танҳо панҷ ``JOIN``-и бефоида ба ҳар саҳифа илова мекард. Буҷети
    дархост бо тест муҳофизат мешавад, на бо эҳтиёткории «ба ҳар ҳол».
    """

    #: ҲАМОН роҳи ``UnitViewSet``-и дохилӣ: аз ``building``-и СОХТОРӢ, на аз
    #: сутуни денормализатсияшудаи ``Unit.project``.
    project_scope_field = "building__project_id"

    queryset = Unit.objects.all()
    serializer_class = ExtUnitSerializer
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.PROPERTIES_READ,)
    filterset_class = ExtUnitFilter


# =============================================================================
# crm.read / crm.write
# =============================================================================
@extend_schema(tags=[EXT_TAG])
class ExtContactViewSet(ExtCompanyWideViewSet):
    """``GET /crm/contacts/`` ва ``/crm/contacts/{id}/`` — ``crm.read``.

    ДОИРАИ ЛОИҲА НАМЕГИРАД. ``CRMContact`` майдони лоиҳа надорад ва дафтари
    тамос дар сатҳи ШИРКАТ нигоҳ дошта мешавад: як харидор метавонад дар се
    лоиҳа объект бинад ва як контакт барои ҳамаи онҳо аст. Endpoint-и ДОХИЛИИ
    ҳамон модел (``CRMContactViewSet``) низ доира надорад — сарҳади берунӣ аз
    дохилӣ кушодатар намешавад.
    """

    queryset = CRMContact.objects.all()
    serializer_class = ExtContactSerializer
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.CRM_READ,)
    filterset_class = ExtContactFilter


@extend_schema(tags=[EXT_TAG])
class ExtDealViewSet(ExtCompanyWideViewSet):
    """``GET /crm/deals/`` ва ``/crm/deals/{id}/`` — ``crm.read``.

    ДОИРАИ ЛОИҲА НАМЕГИРАД. ``Opportunity.primary_project`` вуҷуд дорад, вале
    он ``null=True`` ва ИХТИЁРист — «лоиҳаи асосии таваҷҷуҳ», на мансубият;
    муштарӣ метавонад ҳамзамон ду лоиҳаро баррасӣ кунад
    (``UnitInterest``-и бисёр-ба-як) ё ҳанӯз ҳеҷ кадомро интихоб накарда
    бошад. Филтр аз рӯи он воронкаро барои ҳар кас ғайр аз соҳиб холӣ
    мекард. Endpoint-и ДОХИЛИИ ҳамон модел (``OpportunityViewSet``) низ
    доира надорад — сарҳади берунӣ аз дохилӣ кушодатар намешавад.
    """

    queryset = Opportunity.objects.all()
    serializer_class = ExtDealSerializer
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.CRM_READ,)
    filterset_class = ExtDealFilter


@extend_schema(tags=[EXT_TAG])
class ExtLeadViewSet(ExtCompanyWideViewSet):
    """``/crm/leads/`` — ягона ресурси НАВИШТи ``§W1-A``.

    ДОИРАИ ЛОИҲА НАМЕГИРАД. ``Lead.preferred_project`` майдони ХОҲИШи
    муштарист (``null=True``), на мансубият: lead-и «ҳанӯз намедонам кадом
    лоиҳа» ҳолати МУҚАРРАРӢ аст ва филтр кардани он тамоми воронкаро барои
    ҳар кас ғайр аз соҳиб холӣ мекард. ``LeadViewSet``-и дохилӣ низ доира
    надорад.

    *** ЧАРО МАҲЗ САХТАНИ LEAD ***

    Ин кейси классикии интегратсия аст: форма дар сайти мизоҷ → lead дар CRM.
    Ҳар чизи дигари навишт (гузариши ҳолат, таъин, конверсия) матритса,
    огоҳинома ва қулфи оптимистӣ дорад ва бо ``PATCH``-и содда ифода
    намешавад — ниг. ``ExtLeadUpdateSerializer``.

    ``required_scopes_map`` калиди ``"default"`` дорад ва он ``crm.write`` аст,
    на ``crm.read``: action-и НАВИ дар харита набуда бояд ба доираи ТАНГТАР
    афтад, вагарна фаромӯшии эълон ба васеъшавии хомӯши ҳуқуқ табдил меёфт.
    """

    queryset = Lead.objects.all()
    serializer_class = ExtLeadSerializer
    required_scopes_map: ClassVar[dict[str, tuple[str, ...]]] = {
        "list": (ApiScope.CRM_READ,),
        "retrieve": (ApiScope.CRM_READ,),
        "create": (ApiScope.CRM_WRITE,),
        "partial_update": (ApiScope.CRM_WRITE,),
        "default": (ApiScope.CRM_WRITE,),
    }
    filterset_class = ExtLeadFilter
    #: ``put`` НЕСТ: ивазкунии ПУРРАи lead аз сарҳади берунӣ маънои нест
    #: кардани майдонҳоеро дошт, ки мизоҷ умуман намебинад.
    http_method_names = ["get", "post", "patch", "head", "options"]

    def get_serializer_class(self):
        if self.action == "create":
            return ExtLeadCreateSerializer
        if self.action == "partial_update":
            return ExtLeadUpdateSerializer
        return ExtLeadSerializer

    # --- сохтан --------------------------------------------------------------
    def _resolve_contact(self, company, data: dict[str, Any], *, actor) -> CRMContact:
        """Контакти мавҷударо меёбад ё нави онро месозад.

        *** ЧАРО ТАКРОР ``409`` НЕСТ, БАЛКИ ҲАМОН КОНТАКТ ***

        Дар сарҳади ДОХИЛӢ ``create_contact`` ҳангоми дубликат ``409`` медиҳад
        ва ин дуруст аст: он ҷо ОДАМ нишастааст, ки бояд қарор кунад —
        якҷоя кунад ё сабти нав созад.

        Форми сайт чунин одам надорад. Ҳамон шахс ду ҳафта пас бо саволи нав
        боз менависад — ва ин lead-и ДУЮМи ҳамон контакт аст, на контакти
        дуюм. Аз ин рӯ ин ҷо аввал ``find_duplicates`` (ҳамон қабати сервис,
        бо нормализатсияи телефон) пурсида мешавад ва танҳо ҳангоми набудани
        мутобиқат ``create_contact`` даъват мешавад.

        Мантиқи ёфтан/сохтан НУСХАБАРДОРӢ намешавад — ҳарду функсия аз
        ``crm.services_contacts`` мебошанд.
        """
        existing = (
            services_contacts.find_duplicates(company, phone=data["phone"], email=data["email"])
            .order_by("created_at")
            .first()
        )
        if existing is not None:
            return existing

        consented = bool(data["marketing_consent"] or data["personal_data_consent"])
        return services_contacts.create_contact(
            company=company,
            data={
                "contact_type": (
                    CRMContact.ContactType.COMPANY
                    if data["organization_name"] and not data["first_name"]
                    else CRMContact.ContactType.PERSON
                ),
                "first_name": data["first_name"],
                "last_name": data["last_name"],
                "organization_name": data["organization_name"],
                "primary_phone": data["phone"],
                "email": data["email"],
                "marketing_consent": data["marketing_consent"],
                "personal_data_consent": data["personal_data_consent"],
                # Манбаи розигӣ барои таҳқиқоти баъдӣ ҳатмист: пас аз шикояти
                # «ман обуна нашуда будам» бояд маълум бошад, ки розигӣ аз
                # кадом канал омад.
                "consent_source": "api_ext",
                "consent_at": timezone.now() if consented else None,
            },
            actor=actor,
        )

    @extend_schema(
        tags=[EXT_TAG],
        request=ExtLeadCreateSerializer,
        responses={201: ExtLeadSerializer},
    )
    @idempotent("ext_lead_create")
    def create(self, request, *args: Any, **kwargs: Any) -> Response:
        """``POST /crm/leads/`` — форми сайт → CRM.

        *** ЧАРО ``@idempotent`` ҲАТМИСТ ***

        Форми сайт ду бор фиристода мешавад ҳамеша: корбар тугмаро дубора
        мезанад, шабака timeout медиҳад ва мизоҷ retry мекунад. Бе идемпотентӣ
        агенти фурӯш ду lead-и якхела мебинад ва ба ҳамон одам ду бор занг
        мезанад. Бо ``Idempotency-Key`` дархости дуюм ҲАМОН ҷавобро мегирад
        ва сатри дуюм умуман сохта намешавад.
        """
        payload = self.get_serializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        company = request.company
        actor = request.user

        with transaction.atomic():
            contact = self._resolve_contact(company, data, actor=actor)
            lead = Lead.objects.create(
                company=company,
                contact=contact,
                title=data["title"],
                source=data["source"],
                source_detail=data["source_detail"],
                campaign_reference=data["campaign_reference"],
                status=Lead.Status.NEW,
                currency=data["currency"],
                preferred_project=data["preferred_project"],
                preferred_location=data["preferred_location"],
                preferred_rooms_min=data["preferred_rooms_min"],
                preferred_rooms_max=data["preferred_rooms_max"],
                preferred_price_min=data["preferred_price_min"],
                preferred_price_max=data["preferred_price_max"],
                created_by=actor,
                updated_by=actor,
            )
            # Сатри аввали таърих ҳамон қарордоди ``LeadViewSet.perform_create``
            # аст: бе он ҷадвали таърих аз миёна сар мешавад ва «lead кай ва аз
            # куҷо пайдо шуд» ҷавоб надорад. ``source=api`` маҳз ин ҷараёнро
            # аз дасти агент фарқ мекунад.
            LeadStatusHistory.objects.create(
                company=company,
                lead=lead,
                from_status="",
                to_status=lead.status,
                reason="",
                source=CRMHistorySource.API,
                metadata={"created": True, "channel": "ext_api"},
                actor_role="",
                version_before=None,
                version_after=lead.row_version,
                changed_by=actor,
            )

        audit.record(
            f"{services_leads.LEAD_ENTITY}.created",
            company=company,
            actor=actor,
            entity_type=services_leads.LEAD_ENTITY,
            entity_id=lead.pk,
            entity_label=str(lead)[:255],
            new_values={"status": lead.status, "contact": str(contact.pk)},
            category="crm",
            severity="notice",
            source="ext_api",
            request=request,
        )
        return Response(ExtLeadSerializer(lead).data, status=status.HTTP_201_CREATED)

    # --- навсозӣ -------------------------------------------------------------
    @extend_schema(
        tags=[EXT_TAG],
        request=ExtLeadUpdateSerializer,
        responses={200: ExtLeadSerializer},
    )
    def partial_update(self, request, *args: Any, **kwargs: Any) -> Response:
        """``PATCH /crm/leads/{id}/`` — ғанисозии lead.

        ``UpdateModelMixin``-и стандартӣ қасдан ошкоро иваз карда шуд: ҷавоб
        бояд ҲАМОН ``ExtLeadSerializer``-и хониш бошад, на serializer-и
        навишт. Вагарна мизоҷ пас аз ``PATCH`` шакли ДИГАРи объектро мегирифт
        ва маҷбур мешуд боз як ``GET`` кунад.
        """
        lead = self.get_object()
        payload = self.get_serializer(lead, data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        payload.save(updated_by=request.user)
        lead.refresh_from_db()
        return Response(ExtLeadSerializer(lead).data)


# =============================================================================
# customers.read
# =============================================================================
@extend_schema(tags=[EXT_TAG])
class ExtCustomerViewSet(ExtCompanyWideViewSet):
    """``GET /customers/`` ва ``/customers/{id}/`` — ``customers.read``.

    ДОИРАИ ЛОИҲА НАМЕГИРАД. ``CustomerProfile`` майдони лоиҳа надорад: як
    харидор метавонад дар чанд лоиҳа моликият дошта бошад ва алоқаи ӯ ба
    лоиҳа тавассути ``CustomerProperty`` меравад. Ҳамон қарори
    ``portal``-и дохилӣ.

    ``select_related("contact")`` ин ҷо ВОҚЕАН лозим аст (бар хилофи
    ``ExtUnitViewSet``): ``display_name``/``primary_phone``/``email`` хосиятҳои
    модел мебошанд ва ҳар кадом ба ``self.contact`` мерасад. Бе он як саҳифаи
    50-сатра 50 пурсиши иловагӣ медод.
    """

    queryset = CustomerProfile.objects.select_related("contact").all()
    serializer_class = ExtCustomerSerializer
    required_scopes: ClassVar[tuple[str, ...]] = (ApiScope.CUSTOMERS_READ,)
    filterset_class = ExtCustomerFilter
