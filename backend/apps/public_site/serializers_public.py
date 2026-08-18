"""Serializer-ҳои МАХСУСи Public API (Phase 4.1) — allowlist-и қатъӣ.

Ҳеҷ serializer-и дохилӣ ин ҷо дубора истифода НАМЕшавад: сарҳади оммавӣ
маҷмӯи маҳдуди майдонҳоро медиҳад ва маҳз ҳамон шакли bootstrap-и қарордоди
PHASE_4_1_DISCOVERY_TJ.md §5-ро. Ҳар блок serializer-и ошкорои худро дорад,
бинобар ин:

* калиди нав ба ҷавоб ТАСОДУФАН намеафтад (майдони эълоннашуда партофта
  мешавад — allowlist сохторӣ);
* калиди намерасида хатои ошкоро медиҳад, на ҷавоби нопурра;
* schema-и OpenAPI аз худи ҳамин синфҳо тавлид мешавад — ҳуҷҷат ва рафтор
  аз як манбаъ.

Майдонҳои private (verification_token, secret-ҳои analytics, media-и private)
ин ҷо УМУМАН эълон нашудаанд — роҳи ягонаи баромади онҳо вуҷуд надорад.
URL-и файлҳо танҳо presigned-и кӯтоҳмуддат ва танҳо барои файли ХУДИ ҳамин
ширкат дода мешавад.

*** ЯК ИСТИСНОИ ОШКОР: `tenant.public_id` ***

Ин ҷумла пештар «ID-ҳои дохилӣ»-ро низ дар бар мегирифт ва ин ДУРӮҒ буд:
``public_id`` маҳз калиди аслии ``Company`` аст (``PublicTenantSerializer``,
поён). Аудит инро ҳамчун ихроҷ гузориш дод.

Он ҳамчун ихроҷ ислоҳ НАШУД, зеро ҳамон UUID сохторан дар роҳи ҲАР файли
оммавӣ ҳаст: ``/storage/<bucket>/companies/<PK>/...``. Хориҷ кардани як
майдон онро пинҳон намекунад — барои ин префикси анборро низ ба
шиносаи ношаффоф гардондан лозим меомад, ки ҳар URL-и аллакай
фиристодашударо мешиканад.

Пас ин ҷо ҳақиқат навишта мешавад, на кафолати дурӯғ: UUID-и ширкат дар
сарҳади оммавӣ намоён аст ва ҳамчун сирр ҳисоб НАМЕШАВАД. Он идентификатор
аст, на эътимоднома — ҳар дархости маълумот ҳамоно аз ҳалли tenant ва
дарвозаи иҷозат мегузарад.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import urlsplit, urlunsplit

from django.conf import settings
from drf_spectacular.utils import extend_schema_serializer
from rest_framework import serializers

# Манбаи ягонаи ҳақиқат барои калидҳои feature/analytics — validators-и app
# (нусхаи дуюм нест; ҳамон 10 калиди қарордоди §5).
from apps.public_site.validators import ANALYTICS_KEYS, FEATURE_KEYS


# --- Ҷузъҳои bootstrap --------------------------------------------------------
class PublicTenantSerializer(serializers.Serializer):
    """Шиносоии оммавии tenant: slug ва UUID-и ширкат.

    ``public_id`` майдони алоҳида НЕСТ — он калиди аслии ``Company`` аст.
    Сабаби нигоҳ доштани он дар сарлавҳаи модул шарҳ дода шудааст.
    """

    slug = serializers.CharField()
    public_id = serializers.UUIDField()


class PublicContactsSerializer(serializers.Serializer):
    """Тамосҳои ширкат; майдони холӣ ``null`` дода мешавад, на сатри холӣ."""

    phone = serializers.CharField(allow_null=True)
    email = serializers.CharField(allow_null=True)
    whatsapp = serializers.CharField(allow_null=True)
    telegram = serializers.CharField(allow_null=True)
    instagram = serializers.CharField(allow_null=True)
    facebook = serializers.CharField(allow_null=True)
    youtube = serializers.CharField(allow_null=True)


class PublicMapSerializer(serializers.Serializer):
    lat = serializers.FloatField(allow_null=True)
    lng = serializers.FloatField(allow_null=True)


class PublicStatsSerializer(serializers.Serializer):
    completed_projects = serializers.IntegerField()
    active_projects = serializers.IntegerField()
    delivered_units = serializers.IntegerField()


class PublicCompanySerializer(serializers.Serializer):
    name = serializers.CharField()
    description = serializers.CharField(allow_blank=True)
    logo_url = serializers.CharField(allow_null=True)
    contacts = PublicContactsSerializer()
    address = serializers.CharField(allow_blank=True)
    map = PublicMapSerializer()
    stats = PublicStatsSerializer()


class PublicSiteInfoSerializer(serializers.Serializer):
    name = serializers.CharField()
    tagline = serializers.CharField(allow_blank=True)
    status = serializers.CharField()


class PublicThemeColorsSerializer(serializers.Serializer):
    primary = serializers.CharField()
    secondary = serializers.CharField()
    accent = serializers.CharField()
    background = serializers.CharField()
    surface = serializers.CharField()
    text = serializers.CharField()


class PublicThemeFontsSerializer(serializers.Serializer):
    heading = serializers.CharField()
    body = serializers.CharField()


class PublicThemeSerializer(serializers.Serializer):
    colors = PublicThemeColorsSerializer()
    fonts = PublicThemeFontsSerializer()
    header_style = serializers.CharField()
    footer_style = serializers.CharField()


class PublicLocalesSerializer(serializers.Serializer):
    default = serializers.CharField()
    supported = serializers.ListField(child=serializers.CharField())


class PublicNavLabelsSerializer(serializers.Serializer):
    tg = serializers.CharField(allow_blank=True)
    ru = serializers.CharField(allow_blank=True)
    en = serializers.CharField(allow_blank=True)


# Номи компонент ошкоро дода мешавад: serializer-и ҳамноми manage (A1) низ
# ҳаст ва бе ин drf-spectacular бархӯрди ном медод.
@extend_schema_serializer(component_name="PublicSiteNavChild")
class PublicNavigationChildSerializer(serializers.Serializer):
    """Банди сатҳи дуюм — умқи меню ≤2, бинобар ин дигар ``children`` надорад."""

    key = serializers.CharField()
    labels = PublicNavLabelsSerializer()
    type = serializers.CharField()
    route = serializers.CharField(allow_null=True)
    url = serializers.CharField(allow_null=True)
    new_tab = serializers.BooleanField()


@extend_schema_serializer(component_name="PublicSiteNavItem")
class PublicNavigationItemSerializer(PublicNavigationChildSerializer):
    children = PublicNavigationChildSerializer(many=True)


class PublicFeaturesSerializer(serializers.Serializer):
    projects = serializers.BooleanField()
    apartments = serializers.BooleanField()
    favorites = serializers.BooleanField()
    compare = serializers.BooleanField()
    reservations = serializers.BooleanField()
    mortgage = serializers.BooleanField()
    map = serializers.BooleanField()
    blog = serializers.BooleanField()
    promotions = serializers.BooleanField()
    contact_form = serializers.BooleanField()


class PublicSeoSerializer(serializers.Serializer):
    title = serializers.CharField(allow_blank=True)
    description = serializers.CharField(allow_blank=True)
    keywords = serializers.CharField(allow_blank=True)
    robots_index = serializers.BooleanField()
    robots_follow = serializers.BooleanField()


class PublicBrandingSerializer(serializers.Serializer):
    logo = serializers.CharField(allow_null=True)
    logo_dark = serializers.CharField(allow_null=True)
    favicon = serializers.CharField(allow_null=True)
    og_image = serializers.CharField(allow_null=True)


class PublicBootstrapSerializer(serializers.Serializer):
    """Шакли ПУРРАИ ҷавоби ``GET /api/public/v1/site/bootstrap/`` (қарордод §5)."""

    tenant = PublicTenantSerializer()
    site = PublicSiteInfoSerializer()
    company = PublicCompanySerializer()
    theme = PublicThemeSerializer()
    locales = PublicLocalesSerializer()
    navigation = PublicNavigationItemSerializer(many=True)
    features = PublicFeaturesSerializer()
    seo = PublicSeoSerializer()
    # Танҳо идентификаторҳои ОММАВИИ tracker (allowlist-и ANALYTICS_KEYS);
    # ҳеҷ secret-и analytics ҳеҷ гоҳ намебарояд. Сайти бе analytics — ``null``.
    analytics = serializers.JSONField(allow_null=True)
    branding = PublicBrandingSerializer()


class PublicCompanyResponseSerializer(serializers.Serializer):
    """Ҷавоби ``GET /api/public/v1/company/`` — шиносоӣ + корти ширкат."""

    tenant = PublicTenantSerializer()
    company = PublicCompanySerializer()


class PublicSiteSettingsResponseSerializer(serializers.Serializer):
    """Ҷавоби ``GET /api/public/v1/site/settings/`` — танзимоти намоишӣ,
    бе блокҳои вазнин (company/navigation)."""

    site = PublicSiteInfoSerializer()
    theme = PublicThemeSerializer()
    locales = PublicLocalesSerializer()
    seo = PublicSeoSerializer()
    branding = PublicBrandingSerializer()


class PublicRobotsSerializer(serializers.Serializer):
    """Сиёсати robots ҳамчун JSON — matni robots.txt-ро frontend месозад."""

    index = serializers.BooleanField()
    follow = serializers.BooleanField()


class PublicSitemapAlternateSerializer(serializers.Serializer):
    locale = serializers.CharField()
    path = serializers.CharField()


class PublicSitemapEntrySerializer(serializers.Serializer):
    route = serializers.CharField()
    locale = serializers.CharField()
    path = serializers.CharField()
    alternates = PublicSitemapAlternateSerializer(many=True)
    lastmod = serializers.DateTimeField()


class PublicSitemapResponseSerializer(serializers.Serializer):
    entries = PublicSitemapEntrySerializer(many=True)
    #: Бахшҳои НОХОЛӢ (`core|projects|apartments|content`) — манбаи sitemap
    #: index. Рӯйхат ҳамеша ҳаст, ҳатто вақте як бахш дархост шудааст: frontend
    #: аз ҳамин мефаҳмад, ки `sitemapindex` сохтан лозим аст ё не.
    sections = serializers.ListField(child=serializers.CharField(), required=False)


class PublicRedirectSerializer(serializers.Serializer):
    """Ҳадафи 301 ҳамчун роҳи ДОХИЛӢ ё ``null`` (redirect лозим нест)."""

    path = serializers.CharField(allow_null=True)


# --- Ёварҳои сохтани payload --------------------------------------------------
def _clean(value: Any) -> str | None:
    """Сатри холӣ/None → ``None``; дигар — сатри буридашуда."""
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _public_media_origin() -> str | None:
    """Origin-и endpoint-и БРАУЗЕРИИ анбор (``scheme://host:port``) ё ``None``.

    ``S3_PUBLIC_ENDPOINT_URL`` (масалан ``http://localhost:8081/storage``)
    суроғаест, ки барои он presigned-и мизоҷ имзо мешавад. Аз он танҳо origin
    гирифта мешавад — маҳз ҳамин ҷузъ муайян мекунад, кадом URL «худӣ» аст.

    Танзимоти носолим/холӣ ``None`` медиҳад: дар он ҳолат ҳеҷ URL даст
    расонида намешавад (fail-safe — рафтори пешинаи мутлақ нигоҳ дошта
    мешавад, на роҳи вайрони нисбӣ).
    """
    configured = str(getattr(settings, "AWS_S3_PUBLIC_ENDPOINT_URL", "") or "").strip()
    if not configured:
        return None
    parts = urlsplit(configured)
    if not parts.scheme or not parts.netloc:
        return None
    return f"{parts.scheme.lower()}://{parts.netloc.lower()}"


def _origin_relative_media_url(url: str) -> str:
    """URL-и мутлақи анбори ХУДӢ → роҳи ORIGIN-НИСБӢ (``/storage/...``).

    *** ЧАРО ИН ЛОЗИМ АСТ ***
    ``S3_PUBLIC_ENDPOINT_URL`` хости СОБИТ дорад (``localhost:8081``), вале
    сайти tenant аз зерсоҳа (``demo.localhost:8081``) хизмат мешавад. Барои
    браузер инҳо ду origin-и ҷудогонаанд ва ``img-src 'self'``-и CSP расмро
    манъ мекунад — ҳамаи суратҳои сайт бо ``naturalWidth = 0`` мемонанд.
    nginx бошад ``/storage/``-ро дар ҲАР ДУ server block proxy мекунад, ва
    имзои presigned (SigV2: ``AWSAccessKeyId``/``Signature``/``Expires``) ба
    host вобаста НЕСТ — пас роҳи нисбӣ ҳам кор мекунад, ҳам same-origin аст.

    *** ЧАРО ТАНҲО ХОСТИ МУВОФИҚ ***
    URL-и хости БЕГОНА (CDN-и берунӣ, анбори дигар) даст расонида намешавад:
    буридани origin-и он пайвандро мешикаст.

    Query-и имзо ПУРРА нигоҳ дошта мешавад — бе он MinIO 403 медиҳад.
    """
    origin = _public_media_origin()
    if origin is None:
        return url
    parts = urlsplit(url)
    # Аллакай нисбӣ (backend-и local дар dev/тест) — ҳеҷ коре лозим нест.
    if not parts.netloc:
        return url
    if f"{parts.scheme.lower()}://{parts.netloc.lower()}" != origin:
        return url
    relative = urlunsplit(("", "", parts.path, parts.query, parts.fragment))
    return relative if relative.startswith("/") else f"/{relative}"


def _public_file_url(file_object: Any, company: Any, *, absolute: bool = False) -> str | None:
    """URL-и presigned-и кӯтоҳмуддат — ТАНҲО барои файли омодаи ХУДИ ширкат.

    Файли ширкати дигар (ҳар гуна хатои пайванд) ҳеҷ гоҳ URL намегирад —
    ҳимояи охирини isolation дар сатҳи serializer.

    ``absolute=False`` (пешфарз) роҳи ORIGIN-НИСБӢ медиҳад: маҳз он чизест,
    ки ба ``<img>``-и дохили саҳифа лозим аст (ниг. ``_origin_relative_media_url``).

    ``absolute=True`` суроғаи МУТЛАҚРО нигоҳ медорад ва ТАНҲО он ҷо даъват
    мешавад, ки истеъмолкунанда берун аз саҳифа аст ва роҳи нисбиро ҳал карда
    НАМЕТАВОНАД: ``og:image``/metadata (Next.js бе ``metadataBase`` роҳи
    нисбиро ба origin-и нодуруст мебандад), ва ``favicon`` (route-и
    ``Response.redirect`` суроғаи мутлақ талаб мекунад).
    """
    from apps.files.models import FileObject
    from apps.files.storage import get_storage

    if file_object is None:
        return None
    if str(file_object.company_id) != str(company.id):
        return None
    if file_object.is_private:
        return None
    if file_object.status not in (FileObject.Status.READY, FileObject.Status.UPLOADED):
        return None
    url = get_storage().presign_download(file_object.object_key)
    if not url:
        return None
    return url if absolute else _origin_relative_media_url(url)


def effective_features(site: Any) -> dict[str, bool]:
    """Парчамҳои амалкунанда: маҳз FEATURE_KEYS, ҳама пешфарз False.

    ``site.features`` property-и модел аст (feature_* boolean-ҳо); ин ҷо
    натиҷа боз ба FEATURE_KEYS маҳдуд мешавад — allowlist-и дукарата.
    """
    stored = dict(getattr(site, "features", None) or {})
    return {key: bool(stored.get(key, False)) for key in FEATURE_KEYS}


def _public_analytics(site: Any) -> dict[str, str] | None:
    """Блоки analytics: танҳо калидҳои allowlist (идентификаторҳои оммавии
    tracker); холӣ → ``null``. Ҳеҷ калиди дигар — ҳатто агар ба база рост
    рафта бошад — ба ҷавоби оммавӣ роҳ надорад."""
    stored = site.analytics
    if not isinstance(stored, dict):
        return None
    public = {key: str(stored[key]) for key in ANALYTICS_KEYS if stored.get(key)}
    return public or None


def _navigation_entry(item: Any) -> dict[str, Any]:
    is_route = item.destination_type == "route"
    return {
        # Калиди устувор барои frontend: барои route — худи route (масалан
        # "home"), барои пайванди беруна — UUID-и банд (route надорад).
        "key": item.route if is_route and item.route else str(item.pk),
        "labels": {
            "tg": item.label_tg or "",
            "ru": item.label_ru or "",
            "en": item.label_en or "",
        },
        "type": item.destination_type,
        "route": item.route if is_route else None,
        "url": _clean(item.external_url) if not is_route else None,
        "new_tab": bool(item.open_in_new_tab),
    }


def build_navigation(nav_items: list[Any], features: dict[str, bool]) -> list[dict[str, Any]]:
    """Аз рӯйхати ҳамвори бандҳои намоён дарахти ≤2 сатҳ месозад.

    Банди дорои ``required_feature``-и хомӯш нишон дода намешавад (маънои
    худи майдон ҳамин аст); фарзандони банди пинҳоншуда низ намебароянд.
    """

    def visible(item: Any) -> bool:
        required = getattr(item, "required_feature", "") or ""
        return not required or features.get(required, False)

    roots = [i for i in nav_items if i.parent_id is None and visible(i)]
    entries: list[dict[str, Any]] = []
    for root in roots:
        entry = _navigation_entry(root)
        entry["children"] = [
            _navigation_entry(child)
            for child in nav_items
            if child.parent_id == root.pk and visible(child)
        ]
        entries.append(entry)
    return entries


def build_bootstrap_payload(
    site: Any,
    company: Any,
    nav_items: list[Any],
    stats: dict[str, int],
) -> dict[str, Any]:
    """Payload-и bootstrap-ро маҳз дар шакли қарордод месозад.

    Натиҷа аз ``PublicBootstrapSerializer`` мегузарад: калиди зиёдатӣ партофта
    мешавад (allowlist), калиди намерасида хатои ошкоро медиҳад.
    """
    features = effective_features(site)
    logo_url = _public_file_url(site.logo, company)
    raw: dict[str, Any] = {
        "tenant": {"slug": company.slug, "public_id": company.id},
        "site": {
            "name": site.site_name,
            "tagline": site.tagline or "",
            "status": site.status,
        },
        "company": {
            "name": company.name,
            "description": site.description or "",
            "logo_url": logo_url,
            "contacts": {
                "phone": _clean(site.contact_phone),
                "email": _clean(site.contact_email),
                "whatsapp": _clean(site.whatsapp),
                "telegram": _clean(site.telegram),
                "instagram": _clean(site.instagram),
                "facebook": _clean(site.facebook),
                "youtube": _clean(site.youtube),
            },
            "address": site.address or "",
            "map": {
                "lat": float(site.map_lat) if site.map_lat is not None else None,
                "lng": float(site.map_lng) if site.map_lng is not None else None,
            },
            "stats": stats,
        },
        "theme": {
            "colors": {
                "primary": site.primary_color,
                "secondary": site.secondary_color,
                "accent": site.accent_color,
                "background": site.background_color,
                "surface": site.surface_color,
                "text": site.text_color,
            },
            "fonts": {"heading": site.heading_font, "body": site.body_font},
            "header_style": site.header_style,
            "footer_style": site.footer_style,
        },
        "locales": {
            "default": site.default_locale,
            "supported": list(site.supported_locales or []),
        },
        "navigation": build_navigation(nav_items, features),
        "features": features,
        "seo": {
            "title": site.seo_title or "",
            "description": site.seo_description or "",
            "keywords": site.seo_keywords or "",
            "robots_index": bool(site.robots_index),
            "robots_follow": bool(site.robots_follow),
        },
        "analytics": _public_analytics(site),
        "branding": {
            "logo": logo_url,
            "logo_dark": _public_file_url(getattr(site, "logo_dark", None), company),
            # Favicon-ро route-и `app/favicon.ico` бо `Response.redirect`
            # мебарад — он суроғаи МУТЛАҚ талаб мекунад (роҳи нисбӣ хато
            # мепартояд), бинобар ин ин ҷо истисно.
            "favicon": _public_file_url(site.favicon, company, absolute=True),
            # og:image-и сатҳи сайт ба metadata-и Next.js меравад ва онро
            # crawler берун аз саҳифа мехонад → ҳатман МУТЛАҚ.
            "og_image": _public_file_url(site.og_image, company, absolute=True),
        },
    }
    return dict(PublicBootstrapSerializer(raw).data)
