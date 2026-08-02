"""View-и ҷустуҷӯи ягонаи оммавӣ (Phase 4.7).

Сарҳади БЕ auth: tenant аз host/slug ҳал мешавад ва танҳо сайти
``published + enabled``-и ширкати фаъол ҷавоб мегирад. Мантиқи домен пурра дар
``search.py`` аст — ин ҷо танҳо HTTP-семантика (locale, throttle, ETag, кэши
браузер) ва ҳуҷҷатгузории OpenAPI.

Ҷустуҷӯ ``preview_token`` ҚАСДАН НАДОРАД: пешнамоиш маънои дидани мазмуни
ҳанӯз нанашршуда дорад, ва як endpoint-и ягона, ки ҳамаи домeнҳоро дар як ҷо
ҷамъ мекунад, барои чунин имтиёз сатҳи хатари беасос мебуд. Таҳриргар ҳар
доменро дар пешнамоиши ХУДИ ҳамон домен мебинад (4.2/4.4/4.5).
"""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.request import Request
from rest_framework.response import Response

from . import search
from .serializers_search import PublicSearchSerializer
from .views_public import PublicSiteBaseView

_PARAMETERS = [
    OpenApiParameter(
        "q",
        str,
        required=True,
        description=(
            f"Матни ҷустуҷӯ: аз {search.MIN_QUERY_LENGTH} то "
            f"{search.MAX_QUERY_LENGTH} аломат пас аз каноникикунонӣ."
        ),
    ),
    OpenApiParameter(
        "types",
        str,
        description=(
            "Навъҳо бо вергул: `projects,buildings,apartments,content`. "
            "Бе он — ҳамаи навъҳои дастраси сайт."
        ),
    ),
    OpenApiParameter("project", str, description="public_slug-и лоиҳа."),
    OpenApiParameter("city", str, description="Шаҳри лоиҳа (мувофиқати пурра)."),
    OpenApiParameter("rooms", str, description="`1,2` ё `4+` (чор ва зиёда) — танҳо квартираҳо."),
    OpenApiParameter("min_price", str, description="Нархи ҳадди ақал (Decimal)."),
    OpenApiParameter("max_price", str, description="Нархи ҳадди аксар (Decimal)."),
    OpenApiParameter(
        "currency",
        str,
        description=(
            "Коди ISO-и 3-ҳарфа. Дар tenant-и дуволюта филтри нарх бе он рад "
            "мешавад — табдили валюта ҲЕҶ ГОҲ иҷро намешавад."
        ),
    ),
    OpenApiParameter("min_area", str, description="Масоҳати ҳадди ақал (Decimal)."),
    OpenApiParameter("max_area", str, description="Масоҳати ҳадди аксар (Decimal)."),
    OpenApiParameter(
        "status",
        str,
        description="`available|reserved|sold|not_available` (бо вергул) — танҳо квартираҳо.",
    ),
    OpenApiParameter("page", int, description="Аз 1; берун аз ҳудуд → 404."),
    OpenApiParameter(
        "page_size",
        int,
        enum=list(search.ALLOWED_PAGE_SIZES),
        description=f"Пешфарз {search.DEFAULT_PAGE_SIZE}.",
    ),
    OpenApiParameter("locale", str, description="tg|ru|en; бе он — default_locale-и сайт."),
]


class PublicSearchView(PublicSiteBaseView):
    """``GET /api/public/v1/search/`` — ҷустуҷӯи ягона дар тамоми сайти tenant."""

    #: Scope-и ҷудогона: ҷустуҷӯ аз хониши оддӣ гаронтар аст (то чор блоки
    #: ҷудогона дар як дархост), бинобар ин он набояд бо ҳамон сатили
    #: ``public_bootstrap`` кор кунад.
    #:
    #: Сатил ба ҷуфти tenant+IP пайваст аст (``PublicScopedRateThrottle``):
    #: дар SSR ҳамаи дархостҳо аз ЯК IP-и контейнери frontend меоянд, ва бо
    #: калиди танҳо-IP ҷустуҷӯи сайти як ширкат ҷустуҷӯи ҳамаи ширкатҳои
    #: дигарро 429 мекард.
    throttle_scope = search.THROTTLE_SCOPE

    @extend_schema(
        tags=["public-search"],
        operation_id="public_search",
        parameters=_PARAMETERS,
        responses=PublicSearchSerializer,
        description=(
            "Ҷустуҷӯи ягона дар лоиҳаҳо, биноҳо, квартираҳо ва мазмуни "
            "саҳифаи асосӣ. Натиҷаҳо аз рӯи навъ ГУРӮҲБАНДӢ мешаванд ва ҳар "
            "гурӯҳ шумораи умумии худро дорад. Танҳо мазмуни НАШРШУДА: матн "
            "ҳамеша аз `published_snapshot` меояд, квартираҳо аз ҳамон "
            "selector-и каталоги Phase 4.5 мегузаранд. Навъе, ки филтри "
            "додашударо иҷро карда наметавонад, аз натиҷа хориҷ мешавад "
            "(масалан `?rooms=3` блоки `content`-ро мебарорад). Мисол: "
            "`?q=tower&types=projects,apartments&rooms=2,3&page_size=20`. "
            "Хатоҳо: 400 `public_search_invalid_query` / "
            "`public_search_invalid_filter` / `locale_not_supported`, 404 "
            "`public_search_page_out_of_range` / `tenant_not_found` / "
            "`site_not_published` / `company_suspended`, 429 `rate_limited`."
        ),
    )
    def get(self, request: Request) -> Response:
        resolved, locale = self.get_public_context(request)
        payload = search.search_payload(
            resolved.company,
            resolved.site,
            locale,
            request.query_params,
        )
        data = dict(PublicSearchSerializer(payload).data)
        return self.conditional_response(request, data)
