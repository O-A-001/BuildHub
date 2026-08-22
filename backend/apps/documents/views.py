"""Сарҳади маркази ҳуҷҷат — ``/api/v1/documents/…`` (Phase 13, W0-A).

Чор endpoint:

* ``GET /documents/kinds/``  — каталоги реестр (навъҳои РАВОи корбар);
* ``GET /documents/``        — реестри ФЕДЕРАТСИЯшуда аз индекс;
* ``GET /documents/search/`` — ҳамон реестр + ҷустуҷӯи матнӣ (throttle);
* ``GET /documents/export/`` — ҲАМОН реестр ҳамчун CSV-и ҷараёнӣ (throttle).

*** ҚОИДАИ ЯГОНАИ АМНИЯТӢ ***

``document.register_view``/``document.search``/``document.export`` ТАНҲО дари
вурудро мекушоянд. Ҳар САТР аз рӯи ``DocumentKind.view_permission``-и навъи
ХУДАШ филтр мешавад, ва сатри махфӣ илова бар он ``confidential_permission``-ро
талаб мекунад. Ин дар ЯК ҷо — ``_allowed_kinds`` →
``services_index.index_queryset`` — иҷро мешавад, то ҳеҷ endpoint онро
«фаромӯш» карда натавонад. СОДИРОТ низ маҳз ҳамон роҳро мегузарад ва ҳеҷ гоҳ
роҳи осони гардиши дарвозаи феҳрист нест.

Ниг. эзоҳи муфассал дар ``apps/documents/registry.py``.

*** ЧАРО ``RequiresFeature`` НЕСТ ***

Ҳар view-и домени лоиҳа ``required_feature``-и худро дорад
(``Feature.CONSTRUCTION``, ``Feature.FINANCE``…). Маркази ҳуҷҷат рӯи ҲАМАИ
модулҳо кор мекунад ва ба ҳеҷ яки онҳо намебандад: бастани он ба як имконият
маънои «бе плани сохтмон ҳуҷҷатҳои CRM-ро ҳам намебинӣ»-ро медошт. Ҷои
маҳдудияти план ин ҷо нест — навъе, ки модули он дар план нест, сатр ҳам
надорад ва худ ба худ дар ҷавоб намеояд.

Истиснои ЯГОНА ``/documents/export/`` аст: он на МОДУЛ, балки ХУСУСИЯТИ
``Feature.EXPORTS``-ро месанҷад (``starter`` содирот намехарад). ХОНИШ
кушода мемонад, содирот — не. Ниг. ``DocumentExportView.get``.

*** ЧАРО РОҲҲОИ СОБИТ ВА БЕ ROUTER ***

``kinds/`` ва ``search/`` роҳҳои СОБИТанд. Ҳамон қарордоди Phase 5–10: агар
рӯзе ``DefaultRouter`` илова шавад, онҳо ҲАТМАН пеш аз ``router.urls``
меистанд, вагарна router калимаи аввалро ҳамчун ``pk`` мехонад (доми Phase 4/5).
"""

from __future__ import annotations

from typing import Any, ClassVar

from django.http import StreamingHttpResponse
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import mixins, viewsets
from rest_framework.negotiation import BaseContentNegotiation
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions_drf import HasPermission
from apps.common.throttling import CompanyScopedRateThrottle, ThrottleScope
from apps.subscriptions.feature_registry import Feature
from apps.subscriptions.permissions_saas import require_feature_gate

from . import services_export, services_index
from .models_index import DocumentIndexEntry
from .registry import kinds_for_permissions
from .serializers import DocumentIndexEntrySerializer, DocumentKindSerializer, kind_catalog

__all__ = [
    "DOCUMENTS_TAG",
    "DocumentExportView",
    "DocumentKindListView",
    "DocumentRegistryViewSet",
    "DocumentSearchView",
]

#: Тэги OpenAPI — ЯК сатр барои тамоми модул.
DOCUMENTS_TAG = "Documents"

VIEW_PERMISSION = "document.register_view"
SEARCH_PERMISSION = "document.search"
EXPORT_PERMISSION = services_export.EXPORT_PERMISSION

#: Калиди «ҳеҷ гоҳ иҷозат надеҳ» барои методи ношинос — ҳамон намунаи
#: ``apps/executive/views_alert.py``. Коди мавҷуднабуда ба ҳеҷ нақш дода
#: намешавад, бинобар ин ``has_permission`` ҳамеша ``False`` медиҳад.
_PERMISSION_DENY_ALL = "document.__deny_all__"


#: Номҳои алтернативии филтри сана.
#:
#: 【ЧАРО ДУ НОМ】``DjangoFilterBackend`` номи `<майдон>__<lookup>`-ро месозад
#: (``document_date__gte``), содирот бошад ``parse_filters``-и дастӣ дорад ва
#: номҳои кӯтоҳи ``date_from``/``date_to``-ро мехонад. Ҳамон се филтр дар ду
#: endpoint ду ном доштанд ва мизоҷ бояд дар ёд медошт, ки дар кадом саҳифа
#: кадомашро фиристад — доми хомӯш барои ҳар истеъмолкунандаи оянда.
#:
#: Ба ҷои таҳрири номи мавҷуда (он аллакай дар мизоҷ ва тестҳо қулф аст),
#: номҳои кӯтоҳ ҳамчун АЛИАС қабул мешаванд: ҳарду шакл кор мекунад.
_DATE_ALIASES: dict[str, str] = {
    "date_from": "document_date__gte",
    "date_to": "document_date__lte",
}


def _validate_registry_filters(request: Request) -> None:
    """``kind``/``module``-и ношиносро РАД мекунад — ҳамон дарвозаи содирот.

    *** ЧАРО ИН ЛОЗИМ АСТ ***

    ``DjangoFilterBackend`` барои ``kind`` филтри матнии оддӣ месозад: коди
    хатонавишт ба ``WHERE kind = 'nope'`` табдил меёбад ва саҳифа бо ҷавоби
    ``200`` ва рӯйхати ХОЛӢ бармегардад. Корбар инро «ҳуҷҷат нест» мехонад ва
    ҷустуҷӯро бас мекунад — ҳамон доме, ки сарҳади берунии Phase 12 бо рад
    кардани параметри ношинос баст.

    Содирот аллакай ``services_export.parse_filters``-ро дорад ва ``422``
    медиҳад. Ин ҷо ҳамон дарвоза ба феҳрист ва ҷустуҷӯ гузошта мешавад, то се
    endpoint-и ЯК филтр як хел рафтор кунанд.
    """
    services_export.parse_filters(request.query_params)


def _apply_date_aliases(request: Request) -> None:
    """``date_from``/``date_to`` → номҳои ``DjangoFilterBackend``."""
    params = request.query_params
    missing = {
        target: params[alias]
        for alias, target in _DATE_ALIASES.items()
        if params.get(alias) and not params.get(target)
    }
    if not missing:
        return
    mutable = params.copy()
    for target, value in missing.items():
        mutable[target] = value
    # ``query_params``-и DRF кэши ``request._request.GET`` аст — маҳз ҳамонро
    # иваз мекунем, вагарна backend-и филтр нусхаи кӯҳнаро мебинад.
    #
    # ``type: ignore``: Django ``HttpRequest.GET``-ро ҳамчун тағйирнопазир
    # эълон мекунад, вале ин ҷо маҳз нусхаи ТОЗА гузошта мешавад — ҳамон
    # намунаи ``QueryDict.copy()`` дар худи ҳуҷҷати Django.
    request._request.GET = mutable  # type: ignore[assignment]


def _project_scope(request: Request) -> tuple[Any, ...] | None:
    """Доираи лоиҳаи даъваткунанда — ЯГОНА ҷои ҳисоби он дар сарҳади ҳуҷҷат.

    ``None`` = тамоми ширкат, ``()`` = ҳеҷ лоиҳа. Ҳар се endpoint (феҳрист,
    ҷустуҷӯ, содирот) маҳз ҳаминро ба ``services_index.index_queryset``
    медиҳанд — ниг. сабаб дар docstring-и ҳамон функсия.
    """
    from apps.permissions.services import authz

    return authz.project_scope_ids(getattr(request, "membership", None))


def _allowed_kinds(request: Request) -> dict[str, bool]:
    """``код -> оё сатрҳои махфӣ низ равоянд`` барои узвияти дархост.

    ЯГОНА ҷои ҳисоби дастрасии навъ дар тамоми сарҳад — ниг. қоидаи амниятӣ
    дар docstring-и модул.
    """
    from apps.permissions.services import authz

    membership = getattr(request, "membership", None)
    return kinds_for_permissions(lambda code: authz.has_permission(membership, code))


class DocumentKindListView(APIView):
    """``GET /documents/kinds/`` — каталоги навъҳои РАВОи корбар."""

    permission_classes = [HasPermission]
    _METHOD_PERMISSIONS: ClassVar[dict[str, str]] = {
        "GET": VIEW_PERMISSION,
        "HEAD": VIEW_PERMISSION,
        "OPTIONS": VIEW_PERMISSION,
    }

    def get_required_permission(self, request: Request) -> str:
        return self._METHOD_PERMISSIONS.get(request.method or "", _PERMISSION_DENY_ALL)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Каталоги навъҳои ҳуҷҷат (танҳо навъҳои барои корбар раво)",
        responses={200: DocumentKindSerializer(many=True)},
    )
    def get(self, request: Request) -> Response:
        return Response(kind_catalog(_allowed_kinds(request)))


class DocumentRegistryViewSet(mixins.ListModelMixin, viewsets.GenericViewSet):
    """``GET /documents/`` — реестри федератсияшуда аз индекс.

    ``TenantScopedViewSetMixin`` истифода НАМЕШАВАД ва ин қасдан аст: филтри
    ин сарҳад аз филтри оддии ``company`` сахттар аст (навъ + махфият) ва
    навиштани он ба ``services_index.index_queryset`` дода шудааст, то ҳарду
    endpoint айнан ЯК филтрро истифода баранд.
    """

    #: ``queryset``-и холӣ ҲАТМИСТ: ``DjangoFilterBackend`` ва
    #: ``drf-spectacular`` моделро аз худи синф мехонанд, вале
    #: ``get_queryset``-и динамикӣ дар вақти сохтани схема ``request`` надорад.
    queryset = DocumentIndexEntry.objects.none()
    serializer_class = DocumentIndexEntrySerializer
    permission_classes = [HasPermission]
    required_permissions: ClassVar[dict[str, str]] = {
        "list": VIEW_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    filter_backends = [DjangoFilterBackend]
    filterset_fields: ClassVar[dict[str, list[str]]] = {
        "kind": ["exact", "in"],
        "module": ["exact", "in"],
        "owner_id": ["exact"],
        "is_confidential": ["exact"],
        "document_date": ["gte", "lte"],
    }
    # Танҳо хониш: маркази ҳуҷҷат ҳеҷ чиз намесозад ва таҳрир намекунад —
    # ниг. docstring-и ``serializers.py``.
    http_method_names = ["get", "head", "options"]

    def get_queryset(self) -> Any:
        return services_index.index_queryset(
            self.request.company, _allowed_kinds(self.request), _project_scope(self.request)
        )

    def initial(self, request: Request, *args: Any, **kwargs: Any) -> None:
        super().initial(request, *args, **kwargs)
        _validate_registry_filters(request)
        _apply_date_aliases(request)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Реестри ягонаи ҳуҷҷатҳои ҳамаи модулҳо",
        parameters=[
            OpenApiParameter("kind", str, description="Коди навъ аз /documents/kinds/"),
            OpenApiParameter("module", str, description="construction|properties|portal|…"),
            OpenApiParameter("owner_id", str, description="ID-и объекти соҳиб"),
            OpenApiParameter("document_date__gte", str, description="Санаи ибтидо (YYYY-MM-DD)"),
            OpenApiParameter("document_date__lte", str, description="Санаи интиҳо (YYYY-MM-DD)"),
            OpenApiParameter("is_confidential", bool, description="Танҳо махфӣ / танҳо оддӣ"),
        ],
        responses={200: DocumentIndexEntrySerializer(many=True)},
    )
    def list(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        return super().list(request, *args, **kwargs)


class DocumentSearchView(mixins.ListModelMixin, viewsets.GenericViewSet):
    """``GET /documents/search/?q=`` — ҷустуҷӯи cross-domain.

    Throttle-и ҶУДО дорад (``document_search``): як дархост ба ҷадвали
    денормализатсияшудаи даҳҳо ҳазор сатрӣ бо ``tsquery`` мезанад — ниг.
    сабаб дар ``apps/common/throttling.py``.
    """

    #: Ниг. эзоҳи ``queryset`` дар ``DocumentRegistryViewSet``.
    queryset = DocumentIndexEntry.objects.none()
    serializer_class = DocumentIndexEntrySerializer
    permission_classes = [HasPermission]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.DOCUMENT_SEARCH
    required_permissions: ClassVar[dict[str, str]] = {
        "list": SEARCH_PERMISSION,
        "default": _PERMISSION_DENY_ALL,
    }
    filter_backends = [DjangoFilterBackend]
    filterset_fields: ClassVar[dict[str, list[str]]] = {
        "kind": ["exact", "in"],
        "module": ["exact", "in"],
        "owner_id": ["exact"],
        "document_date": ["gte", "lte"],
    }
    http_method_names = ["get", "head", "options"]

    def get_queryset(self) -> Any:
        queryset = services_index.index_queryset(
            self.request.company, _allowed_kinds(self.request), _project_scope(self.request)
        )
        return services_index.search_index(queryset, self.request.query_params.get("q", ""))

    def initial(self, request: Request, *args: Any, **kwargs: Any) -> None:
        super().initial(request, *args, **kwargs)
        _validate_registry_filters(request)
        _apply_date_aliases(request)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        summary="Ҷустуҷӯи матнии ҳуҷҷат дар ҳамаи модулҳо",
        parameters=[
            OpenApiParameter("q", str, description="Матни ҷустуҷӯ (ном, рақам, номи файл)"),
            OpenApiParameter("kind", str, description="Коди навъ аз /documents/kinds/"),
            OpenApiParameter("module", str, description="construction|properties|portal|…"),
        ],
        responses={200: DocumentIndexEntrySerializer(many=True)},
    )
    def list(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        return super().list(request, *args, **kwargs)


class _RawFileNegotiation(BaseContentNegotiation):
    """Муҳокимаи навъи мазмунро хомӯш мекунад — ҳамон ҳилла дар
    ``apps/executive/views_reports.py``.

    Бе он браузер (ки ``Accept: text/html,…`` мефиристад) аз ин endpoint
    ``406 Not Acceptable`` мегирифт: renderer-ҳои пешфарзи DRF танҳо JSON
    медиҳанд. Ҷавоб ин ҷо ``StreamingHttpResponse``-и ХОМ аст ва ҳеҷ renderer
    лозим надорад — тугмаи «Содирот» дар браузер бояд ФАЙЛ гирад, на хато.
    """

    def select_renderer(self, request: Request, renderers: Any, format_suffix: Any = None) -> Any:
        return renderers[0], renderers[0].media_type

    def select_parser(self, request: Request, parsers: Any) -> Any:
        return parsers[0] if parsers else None


class DocumentExportView(APIView):
    """``GET /documents/export/`` — ҲАМОН феҳрист ҳамчун CSV-и ҷараёнӣ.

    *** ЧОР ҚАРОРИ ИН САРҲАД ***

    1. **Ҳамон дарвозаи иҷозат бо феҳрист.** ``_allowed_kinds`` →
       ``services_export.export_queryset`` → ``services_index.index_queryset``
       — айнан ҳамон занҷир, ки ``GET /documents/`` дорад. Ҳеҷ филтри
       такрорнависӣ ин ҷо нест (сабаб дар ``services_export``).
    2. **Throttle-и ҶУДО (``document_export``, 10/дақ).** Содирот аз ҷустуҷӯ
       низ гаронтар аст: он тамоми маҷмӯаро мехонад, на як саҳифаро.
    3. **Аудит ПЕШ аз ҷараён.** Ниг. ``services_export.record_export``.
    4. **Дарвозаи ``Feature.EXPORTS``** — ниг. шарҳи ``get`` дар поён.
    """

    permission_classes = [HasPermission]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = ThrottleScope.DOCUMENT_EXPORT
    #: Ниг. ``_RawFileNegotiation`` — бе он браузер 406 мегирифт.
    content_negotiation_class = _RawFileNegotiation
    _METHOD_PERMISSIONS: ClassVar[dict[str, str]] = {
        "GET": EXPORT_PERMISSION,
        "HEAD": EXPORT_PERMISSION,
        "OPTIONS": EXPORT_PERMISSION,
    }

    def get_required_permission(self, request: Request) -> str:
        return self._METHOD_PERMISSIONS.get(request.method or "", _PERMISSION_DENY_ALL)

    @extend_schema(
        tags=[DOCUMENTS_TAG],
        operation_id="documents_registry_export",
        summary="Содироти CSV-и реестри ҳуҷҷатҳо (ҳамон филтрҳои феҳрист)",
        parameters=[
            OpenApiParameter("kind", str, description="Коди навъ; такрор ё бо вергул"),
            OpenApiParameter("module", str, description="construction|properties|portal|…"),
            OpenApiParameter("owner_id", str, description="ID-и объекти соҳиб (UUID)"),
            OpenApiParameter("date_from", str, description="Санаи ибтидо (YYYY-MM-DD)"),
            OpenApiParameter("date_to", str, description="Санаи интиҳо (YYYY-MM-DD)"),
            OpenApiParameter("is_confidential", bool, description="Танҳо махфӣ / танҳо оддӣ"),
            OpenApiParameter("q", str, description="Матни ҷустуҷӯ (ном, рақам, номи файл)"),
        ],
        responses={(200, "text/csv"): bytes},
    )
    # *** ЧАРО ДАРВОЗАИ ``EXPORTS`` МАҲЗ ИН ҶО ***
    #
    # Маркази ҳуҷҷат ҳастаи маҳсул аст ва дар ҲАМАИ планҳо кушода мемонад —
    # барои ҳамин на ин синф ва на ягон view-и дигари модул ``RequiresFeature``
    # НАДОРАД — сабаби пурра дар docstring-и модул («ЧАРО ``RequiresFeature``
    # НЕСТ»). Худи СОДИРОТ бошад имконияти ҷудогонаи фурӯхташаванда аст: план
    # ``starter`` (490 сомонӣ) онро НАДОРАД, ва ``professional`` (1490 сомонӣ)
    # маҳз бо ҷумлаи «Ҳамаи модулҳо, содирот ва таҳлили амиқ» фурӯхта мешавад.
    #
    # 【ЧЕНИ ВОҚЕӢ】``grep -rn "EXPORTS" apps/`` то ин тағйир: ``finance``,
    # ``executive`` ва ``crm`` дарвоза доштанд, вале ``/documents/export/`` —
    # НЕ. Яъне ҳар ширкати ``starter`` тамоми реестри 27 навъи ҳуҷҷатро як CSV
    # карда мебаровард — ҳамон чизе, ки барои он 1000 сомонии иловагӣ талаб
    # мешавад, ва аз ҳисоботи молия ҳам васеътар.
    #
    # ⚠️ ВОРИДОТ (``ImportJobViewSet`` дар ``apps/properties``) дарвоза
    # НАМЕГИРАД ва набояд бигирад: он маълумоти ХУДИ корбарро ба система
    # меорад, на аз он мебарорад. Боргирии файли ба система бор кардаи худи
    # корбар низ содирот нест.
    @require_feature_gate(Feature.EXPORTS)
    def get(self, request: Request) -> StreamingHttpResponse:
        filters = services_export.parse_filters(request.query_params)
        queryset = services_export.export_queryset(
            request.company, _allowed_kinds(request), filters, _project_scope(request)
        )
        total = queryset.count()
        limit = services_export.max_export_rows()
        rows = min(total, limit)
        filename = services_export.export_filename(request.company, now=timezone.now())
        services_export.record_export(
            company=request.company,
            actor=request.user,
            membership=getattr(request, "membership", None),
            filters=filters,
            rows=rows,
            total=total,
            filename=filename,
            request=request,
        )
        response = StreamingHttpResponse(
            services_export.stream_csv(queryset, total=total, limit=limit),
            content_type=services_export.CSV_CONTENT_TYPE,
        )
        response["Content-Disposition"] = services_export.content_disposition(filename)
        # Буридан ДУ бор эълон мешавад — ин ҷо ва дар сатри охирини худи CSV.
        # Ниг. «буридани хомӯш манъ аст» дар ``services_export``.
        response["X-Export-Rows"] = str(rows)
        response["X-Export-Total"] = str(total)
        response["X-Export-Row-Limit"] = str(limit)
        response["X-Export-Truncated"] = "true" if total > rows else "false"
        return response
