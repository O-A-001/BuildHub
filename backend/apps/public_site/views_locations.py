"""``GET /api/public/v1/locations/`` — координатҳои ОММАВИИ tenant (Phase 4.8).

ҲАДАФ. Харитаи сайти оммавӣ ба ЯК дархост ниёз дорад: ҳамаи маркерҳо (лоиҳаҳо
ва офис), маркази пешфарз ва чорчӯбаи онҳо. Ҳеҷ endpoint-и алоҳида ба ҳар
маркер — вагарна харитаи 30-лоиҳагӣ 30 дархост мекард.

СИЁСАТИ МАЪЛУМОТ (сарҳади бехатарӣ, на ороиш):

1. **Танҳо координати оммавӣ.** Лоиҳа маркер мегирад ТАНҲО агар профили
   оммавии он нашршуда бошад ВА ``show_location=True`` бошад. Ин ҳамон
   парчамест, ки саҳифаи тафсилоти лоиҳа истифода мебарад — харита сарҳади
   нави ошкоршавӣ намесозад.
2. **Ҳеҷ координати сохта.** Агар лоиҳа ``latitude``/``longitude`` надошта
   бошад, он маркер НАДОРАД. Ҳеҷ гоҳ аз номи шаҳр координат сохта намешавад:
   маркери нодуруст аз набудани маркер бадтар аст.
3. **Матн ҳамеша аз ``published_snapshot``.** Ҳамон қоидаи Phase 4.4/4.5:
   агар аз ҷадвали зиндаи тарҷумаҳо хонда мешуд, меҳмон матни ҳанӯз
   нанашршудаи таҳриргарро мебинад.
4. **``feature_map`` дарвоза.** Хомӯш → 404. Ҳамчунин агар
   ``feature_projects`` хомӯш бошад, маркери лоиҳа дода намешавад: онҳо ба
   route-и ``/projects/<slug>`` истинод мекунанд, ки дар он ҳолат 404 медиҳад.
5. **Ҳеҷ ID-и хом.** Танҳо ``public_id`` ва ``public_slug``.

CACHE. Ҳамон механизми generation-и ``apps.projects.public_cache``: калид
``locations:<company>:<generation>:<locale>``, TTL 600s. Он ҳисобкунак аллакай
ба ``Project``, ``ProjectPublicProfile``, ``ProjectPublicTranslation``,
``Building``, ``Unit``, ``PublicSiteSettings`` ва ``FileObject`` пайваст аст —
маҳз ҳамон маҷмӯаи ҳодисаҳо, ки ба ин payload таъсир мерасонанд. Ҳисобкунаки
НАВ сохта нашуд, вагарна ду ҳисобкунаки такрорӣ пайдо мешуд ва яке аз онҳо
дер ё зуд фаромӯш мегардид.

БУҶЕТИ QUERY. Пурра **2 query**: як барои маркерҳои лоиҳа (шумораи хонаҳои
дастрас ва нархи ҳадди ақал бо ``annotate`` ҳисоб мешаванд, на бо як пурсиш ба
ҳар лоиҳа) ва як барои офисҳои Phase 4.13. Матни офис аз
``published_snapshot``-и ҳамон сатр меояд, бинобар ин ҷадвали тарҷумаҳо хонда
намешавад. Тест инро бо БАРОБАРӢ мебандад, то касе беэҳтиёт N+1 барнагардонад.
"""

from __future__ import annotations

from decimal import Decimal
from typing import Any

from django.db.models import Count, Min, Q
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework.request import Request
from rest_framework.response import Response

from apps.common import exceptions as err
from apps.projects.models import Project, ProjectPublicProfile
from apps.projects.public_cache import get_generation, get_payload, set_payload
from apps.properties import public_services
from apps.properties.models import Unit
from apps.public_site.serializers_locations import PublicLocationsResponseSerializer
from apps.public_site.serializers_public import _public_file_url
from apps.public_site.views_public import PublicSiteBaseView

#: Zoom-и истиноди беруна. 16 — сатҳи «кӯча/бино»; барои гузариш ба навигатор
#: аз координати дақиқ муҳимтар нест, вале аз zoom-и шаҳрӣ фоиданоктар аст.
_EXTERNAL_MAP_ZOOM = 16

#: Шаш рақами баъди вергул — маҳз дақиқии ``DecimalField(max_digits=9,
#: decimal_places=6)``-и модел. Форматкунӣ аз худи Decimal меравад, то
#: намояндагии float (``41.29999999999999``) ба URL наафтад.
_COORD_FORMAT = "{:.6f}"


def _coord(value: Any) -> str:
    """Координатаи Decimal → сатри канонӣ барои URL."""
    return _COORD_FORMAT.format(value)


def _external_map_url(lat: Any, lng: Any) -> str:
    """Истиноди беруна ба OpenStreetMap бо маркер.

    ЧАРО ИСТИНОДИ БЕРУНА, НА КИТОБХОНАИ ХАРИТА: дар лоиҳа ҳеҷ китобхонаи
    харита нест (``leaflet``/``maplibre``/``mapbox``/Google) ва иловаи
    dependency-и нав манъ аст. Истинод ҳеҷ dependency, ҳеҷ JS ва ҳеҷ
    fingerprint-и корбар талаб намекунад.
    """
    lat_text, lng_text = _coord(lat), _coord(lng)
    return (
        f"https://www.openstreetmap.org/?mlat={lat_text}&mlon={lng_text}"
        f"#map={_EXTERNAL_MAP_ZOOM}/{lat_text}/{lng_text}"
    )


def _geo_uri(lat: Any, lng: Any) -> str:
    """``geo:`` URI — дар мобилӣ навигатори худи дастгоҳро мекушояд."""
    return f"geo:{_coord(lat)},{_coord(lng)}"


def _snapshot_translation(profile: ProjectPublicProfile, locale: str, default_locale: str) -> dict:
    """Матни НАШРШУДА барои локали дархост (fallback — локали пешфарзи сайт).

    Ҳеҷ гоҳ ба ``profile.translations`` (ҷадвали зинда) намеравад.
    """
    snapshot = profile.published_snapshot or {}
    rows = snapshot.get("translations") if isinstance(snapshot, dict) else None
    if not isinstance(rows, dict):
        return {}
    row = rows.get(locale)
    if not isinstance(row, dict):
        row = rows.get(default_locale)
    return row if isinstance(row, dict) else {}


def _address_label(translation: dict, project: Project) -> str:
    """Суроғаи МАТНИИ маркер — ҳатмист (дастрасӣ: §4-и супориш).

    ``Project.address`` ҚАСДАН истифода намешавад: он суроғаи дохилист ва
    сарҳади оммавии 4.3 онро ҳеҷ гоҳ надодааст. Ин ҷо ҳамон манбаъҳо:
    ``location_label``-и нашршуда, вагарна «шаҳр, ноҳия».
    """
    label = str(translation.get("location_label") or "").strip()
    if label:
        return label
    parts = [part.strip() for part in (project.city, project.district) if part and part.strip()]
    return ", ".join(parts)


#: Хонаи «дастрас» аз рӯи ҳамон қоидаи корти каталоги лоиҳаҳо (4.3).
_AVAILABLE_UNIT = Q(
    project__units__is_public=True,
    project__units__is_active=True,
    project__units__deleted_at__isnull=True,
    project__units__building__is_active=True,
    project__units__building__deleted_at__isnull=True,
    project__units__status=Unit.Status.AVAILABLE,
)

#: Ҳамон хона, вале ИЛОВАТАН бо гейти намоён будани нарх. Инварианти
#: «filter-what-you-show»: ``marker_min_final``-и ХОМ парчами
#: ``UnitPublicProfile.show_price``-ро сарфи назар мекард ва маркери харита
#: нархи маҳз пинҳонкардаро медод. Қоида аз ЯГОНА ҷои марказӣ гирифта мешавад,
#: то нусхаи панҷум пайдо нашавад.
_PRICED_UNIT = _AVAILABLE_UNIT & public_services.unit_price_visible_q("project__units__")


def _project_markers(company, site, locale: str) -> list[dict[str, Any]]:
    """Маркерҳои лоиҳаҳои нашршуда бо координати оммавӣ — ЯК query."""
    if not site.feature_projects:
        # Маркер ба route-и лоиҳа истинод мекунад; feature хомӯш бошад, он
        # route 404 медиҳад ва маркер ба бунбаст мебарад.
        return []

    rows = (
        ProjectPublicProfile.objects.filter(
            company=company,
            is_public=True,
            publication_status=ProjectPublicProfile.Status.PUBLISHED,
            show_location=True,
            project__is_active=True,
            project__deleted_at__isnull=True,
            project__latitude__isnull=False,
            project__longitude__isnull=False,
        )
        .exclude(project__status__in=(Project.Status.ARCHIVED, Project.Status.CANCELLED))
        .select_related("project", "cover_image", "hero_image", "project__cover_image")
        .annotate(
            marker_available_units=Count("project__units", filter=_AVAILABLE_UNIT, distinct=True),
            marker_min_final=Min("project__units__final_price", filter=_PRICED_UNIT),
            marker_min_current=Min("project__units__current_price", filter=_PRICED_UNIT),
        )
        .order_by("display_order", "public_id")
    )

    default_locale = str(site.default_locale)
    markers: list[dict[str, Any]] = []
    for profile in rows:
        project = profile.project
        translation = _snapshot_translation(profile, locale, default_locale)
        title = str(translation.get("title") or project.name)
        # Ҳамон тартиби корти каталог: cover -> hero -> расми дохилии лоиҳа.
        image_source = profile.cover_image or profile.hero_image or project.cover_image
        starting_price: Decimal | None = None
        if profile.show_starting_price:
            starting_price = profile.starting_price_override
            if starting_price is None:
                starting_price = profile.marker_min_final or profile.marker_min_current
        markers.append(
            {
                "kind": "project",
                # Калиди устувори DOM/React — ID-и хоми база нест.
                "key": f"project:{profile.public_id}",
                "public_id": str(profile.public_id),
                "slug": profile.public_slug,
                "title": title,
                "short_description": str(translation.get("short_description") or ""),
                "address": _address_label(translation, project),
                "city": project.city or "",
                "district": project.district or "",
                "region": project.region or "",
                "country": project.country or "",
                "lat": float(project.latitude),
                "lng": float(project.longitude),
                "status": str(translation.get("status_label") or project.status or ""),
                "available_units": (
                    profile.marker_available_units if profile.show_available_units else 0
                ),
                "starting_price": starting_price,
                # Валюта танҳо ҳамроҳи нархи воқеан намоишшаванда — вагарна
                # он худаш дар бораи объекти нархпинҳон маълумот медод
                # (ҳамон қоидаи §-и нархи каталоги квартираҳо).
                "currency": project.currency if starting_price is not None else None,
                "image": _public_file_url(image_source, company),
                "image_alt": str(translation.get("image_alt") or title),
                "detail_path": f"/{locale}/projects/{profile.public_slug}",
                "map_url": _external_map_url(project.latitude, project.longitude),
                "geo_uri": _geo_uri(project.latitude, project.longitude),
            }
        )
    return markers


def _office_markers(company, site, locale: str) -> list[dict[str, Any]]:
    """Маркерҳои офис — МАНБАИ ЯГОНА бо ``GET /api/public/v1/offices/``.

    То ин ҷо манбаи ягонаи ин рӯйхат ``PublicSiteSettings.map_lat/map_lng`` буд
    ва модели воқеии офиси Phase 4.13 тамоман хонда намешуд. Натиҷа: ду
    endpoint-и ОММАВӢ дар бораи ҳамон маълумот ҷавоби мухолиф медоданд —
    ``/offices/`` ду офис, ``/locations/`` рӯйхати холӣ. Ҳоло сатр маҳз аз
    ``services_office.office_public_row`` сохта мешавад (ҳамон функсияе, ки
    ``/offices/`` истифода мебарад), бинобар ин ду сарҳад аз ҳам дур шуда
    наметавонанд: ``show_map``/``show_phones``/``show_emails`` дар як ҷо татбиқ
    мешаванд ва офиси бе координати ОММАВӢ маркер намегирад (банди 2-и
    docstring-и модул — ҳеҷ координати сохта).

    ``PublicSiteSettings`` fallback-и tenant-и КӮҲНА мемонад: агар ширкат ҳанӯз
    ягон офиси нашршудаи 4.13 надошта бошад, харитаи он набояд холӣ шавад.
    Ҳамин ки ҳатто ЯК офиси нашршуда пайдо шуд, манбаъ пурра ба модели 4.13
    мегузарад — вагарна нуқтаи «head» такрори офиси асосӣ мешуд.
    """
    # Import-и дохилифунксионалӣ: ``services_office`` худаш ``views_locations``-ро
    # мехонад (``_external_map_url``), ва import-и сатҳи модул давраи import
    # месохт — ҳамон қароре, ки дар ``services_office`` навишта шудааст.
    from .services_office import office_public_row, published_offices

    default_locale = str(site.default_locale)
    markers: list[dict[str, Any]] = []
    has_offices = False
    for office in published_offices(company):
        has_offices = True
        row = office_public_row(office, locale, default_locale)
        if row["lat"] is None or row["lng"] is None:
            # ``show_map=False`` ё координат нест — маркер вуҷуд надорад.
            continue
        markers.append(
            {
                "kind": "office",
                "key": row["key"],
                "title": row["title"],
                "address": row["address"],
                "lat": row["lat"],
                "lng": row["lng"],
                # Харита як сатр ҷой дорад; рӯйхати пурра дар ``/offices/`` аст.
                # Тартиб маънои соҳавӣ дорад — рақами аввал рақами асосист.
                "phone": row["phones"][0] if row["phones"] else None,
                "email": row["emails"][0] if row["emails"] else None,
                "map_url": row["map_url"],
                "geo_uri": row["geo_uri"],
            }
        )
    if has_offices:
        return markers
    if site.map_lat is None or site.map_lng is None:
        return []
    return [
        {
            "kind": "office",
            "key": "office:head",
            "title": (site.site_name or company.name or "").strip(),
            "address": (site.address or "").strip(),
            "lat": float(site.map_lat),
            "lng": float(site.map_lng),
            "phone": (site.contact_phone or "").strip() or None,
            "email": (site.contact_email or "").strip() or None,
            "map_url": _external_map_url(site.map_lat, site.map_lng),
            "geo_uri": _geo_uri(site.map_lat, site.map_lng),
        }
    ]


def _bounds_and_center(
    markers: list[dict[str, Any]],
    offices: list[dict[str, Any]],
) -> tuple[dict[str, float] | None, dict[str, float] | None]:
    """Чорчӯба аз ҲАМАИ маркерҳо; марказ — офис, вагарна миёнаи чорчӯба."""
    points = [(row["lat"], row["lng"]) for row in (*offices, *markers)]
    if not points:
        return None, None
    lats = [lat for lat, _ in points]
    lngs = [lng for _, lng in points]
    bounds = {
        "north": max(lats),
        "south": min(lats),
        "east": max(lngs),
        "west": min(lngs),
    }
    if offices:
        center = {"lat": offices[0]["lat"], "lng": offices[0]["lng"]}
    else:
        center = {
            "lat": (bounds["north"] + bounds["south"]) / 2,
            "lng": (bounds["east"] + bounds["west"]) / 2,
        }
    return bounds, center


def build_locations_payload(company, site, locale: str) -> dict[str, Any]:
    """Payload-и сериализатсияшуда (JSON-safe) — маҳз ҳамон чизе, ки view медиҳад."""
    projects = _project_markers(company, site, locale)
    offices = _office_markers(company, site, locale)
    bounds, center = _bounds_and_center(projects, offices)
    raw = {
        "locale": locale,
        "center": center,
        "bounds": bounds,
        "counts": {
            "projects": len(projects),
            "offices": len(offices),
            "total": len(projects) + len(offices),
        },
        "offices": offices,
        "projects": projects,
    }
    return dict(PublicLocationsResponseSerializer(raw).data)


def locations_payload(company, site, locale: str) -> dict[str, Any]:
    """Ҳамон payload, вале аз cache-и generation-ӣ (TTL 600s)."""
    key = f"locations:{company.id}:{get_generation(company.id)}:{locale}"
    cached = get_payload(key)
    if cached is not None:
        return cached
    payload = build_locations_payload(company, site, locale)
    set_payload(key, payload)
    return payload


class PublicLocationsView(PublicSiteBaseView):
    """``GET /api/public/v1/locations/`` — ҳамаи маркерҳои оммавӣ дар як ҷавоб."""

    @extend_schema(
        tags=["public-site"],
        operation_id="public_locations",
        parameters=[
            OpenApiParameter(
                name="locale",
                type=str,
                location=OpenApiParameter.QUERY,
                required=False,
                description="tg|ru|en; бе он — default_locale-и сайт.",
            )
        ],
        responses=PublicLocationsResponseSerializer,
        description=(
            "Координатҳои ОММАВИИ tenant барои харита: лоиҳаҳои нашршуда бо "
            "`show_location=True` ва офиси ширкат. Ҳар маркер суроғаи матнӣ, "
            "истиноди берунаи навигатсия (`map_url`, `geo_uri`) ва роҳи "
            "тафсилот дорад, бинобар ин ҳеҷ маълумот ТАНҲО дар харита намемонад. "
            "Лоиҳаи бе координат ё бо `show_location=False` умуман бармегардонида "
            "намешавад — координати «тахминӣ» сохта намешавад. Хатоҳо: 404 "
            "`not_found` (feature_map хомӯш), 404 `tenant_not_found` / "
            "`site_not_published` / `company_suspended`, 400 "
            "`locale_not_supported`, 429 `rate_limited`."
        ),
    )
    def get(self, request: Request) -> Response:
        resolved, locale = self.get_public_context(request)
        if not resolved.site.feature_map:
            # Ҳамон намунаи дигар endpoint-ҳо: feature хомӯш → 404-и оддӣ,
            # то сарҳади оммавӣ танзимоти дохилии tenant-ро ошкор накунад.
            raise err.NotFound(
                "Locations are not available.",
                details={"reason": "MAP_FEATURE_DISABLED"},
            )
        payload = locations_payload(resolved.company, resolved.site, locale)
        return self.conditional_response(request, payload)
