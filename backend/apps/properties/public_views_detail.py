"""View-и оммавии саҳифаи тафсилоти квартира (Phase 4.6).

Модули ҶУДОГОНА аст, на илова ба ``public_views.py``: ҳамон файл ҳамзамон дар
даст будааст ва қарордоди фаза танҳо ИЛОВАИ модулро иҷозат медиҳад. Рафтори
HTTP айнан ҳамонест, ки Phase 4.5 барои каталог гузошт — ҳамон контекст, ҳамон
сарлавҳаҳои preview, ҳамон дарвозаи ``feature_apartments``.
"""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.response import Response

from . import public_detail
from .public_serializers_detail import PublicApartmentDetailSerializer
from .public_views import _PREVIEW_HEADERS, PublicApartmentCatalogBaseView


class PublicApartmentDetailView(PublicApartmentCatalogBaseView):
    """``GET /api/public/v1/apartments/{slug}/``.

    Дарвозаи ``feature_apartments`` ва мантиқи preview аз
    ``PublicApartmentCatalogBaseView`` меоянд — ду endpoint набояд ду нусхаи
    ҷудогонаи ҳамон қоида дошта бошанд.
    """

    @extend_schema(
        tags=["public-apartments"],
        operation_id="public_apartment_detail",
        parameters=[
            OpenApiParameter("locale", str, description="tg|ru|en; бе он — default_locale-и сайт."),
            OpenApiParameter(
                "preview_token",
                str,
                required=False,
                description="Токени пешнамоиш (signed); ҷавоб no-store ва noindex мешавад.",
            ),
        ],
        responses=PublicApartmentDetailSerializer,
        description=(
            "Тафсилоти як квартираи нашршуда: лоиҳа/бино/ошёна, ҳолати оммавӣ, "
            "нарх ва нарх ба м² (нархи пинҳон -> null), масоҳатҳо, хусусиятҳо, "
            "галерея, нақшаи ошёна, брошюраи оммавӣ ва квартираҳои монанд. "
            "Майдони `slug` ҲАМЕША slug-и каноникӣ аст: slug-и кӯҳна тавассути "
            "таърихи redirect ҳал мешавад ва саҳифа redirect-и доимӣ мекунад. "
            "Хатоҳо: 404 `apartment_not_public` / `tenant_not_found` / "
            "`site_not_published`, 401 `apartment_preview_invalid` / "
            "`apartment_preview_expired`, 429 `rate_limited`."
        ),
    )
    def get(self, request, slug):
        resolved, locale, preview_token = self.get_catalog_context(request)
        payload = public_detail.apartment_detail_payload(
            resolved.company,
            locale,
            slug=slug,
            preview_token=preview_token,
        )
        data = dict(PublicApartmentDetailSerializer(payload).data)
        if preview_token:
            return Response(data, headers=_PREVIEW_HEADERS)
        return self.conditional_response(request, data)
