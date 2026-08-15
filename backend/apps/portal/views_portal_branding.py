"""Брендинги ширкат ва реестри каналҳо дар портал — ду ҷадвали ФАҚАТ-ХОНДАНӢ.

*** ЧАРО ДУ САРҲАД ДАР ЯК ФАЙЛ ***

Ҳарду ҷавоб як ҷинсанд ва маҳз бо ҳамин аз тамоми боқимондаи портал фарқ
мекунанд: онҳо ба ``CustomerProfile`` ВОБАСТА НЕСТАНД. Брендинг ба ШИРКАТ
тааллуқ дорад (ҳамаи муштариёни як ширкат айнан як ҷавоб мегиранд), реестри
канал бошад — ба НАСБ (ҳамаи ширкатҳо айнан як ҷавоб мегиранд). Ҳеҷ яке
модели портал, queryset ва эгадорӣ надорад, бинобар ин ҳеҷ яке ``ViewSet``
нест: ``GenericViewSet`` бе queryset-и воқеӣ ба хонанда мегуфт, ки ин ҷо
рӯйхати сатрҳо ҳаст ва онро филтр кардан лозим — ҳол он ки чунин чиз нест.

*** ЧАРО ҲАРДУ ГЕЙТИ ПУРРАИ ПОРТАЛРО ДОРАНД ***

``IsCustomerMembership`` мегӯяд «дархосткунанда узви МУШТАРИИ ҳамин ширкат
аст», вале ``CustomerProfile``-и ӯ метавонад ``suspended``/``disabled``
бошад. Ҳамаи роҳҳои дигари портал дар чунин ҳолат ``customer_portal_disabled``
медиҳанд. Агар ин ду роҳ 200 медоданд, онҳо ба ҳисоби бастагӣ як оракули
хурд мешуданд: «оё ширкат ҳанӯз зинда аст, оё номашро иваз кард». Аз ин рӯ
``resolve_customer_profile`` ин ҷо низ даъват мешавад — як пурсиши индексдор
дар як дархост (натиҷа дар худи ``request`` кэш мешавад).

*** THROTTLE-и ҶУДО НЕСТ — ҚАРЗИ ОШКОР ***

Scope-и нав калиди нав дар ``DEFAULT_THROTTLE_RATES`` (``config/settings/**``)
талаб мекунад ва ``apps.common.throttling`` набудани онро ҳамчун system check
рад мекунад; он файл дар ин мавҷ ба агенти дигар тааллуқ дорад. Ҳарду ҷавоб
сабуканд (реестр умуман ба база намезанад, брендинг ду сатри индексдор
мехонад), бинобар ин хароҷоти онҳо ба хароҷоти дархости оддии портал баробар
аст. Ҳамон эзоҳи ``NotificationChannelListView``.
"""

from __future__ import annotations

from typing import Any

from drf_spectacular.utils import extend_schema
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.permissions_drf import IsCustomerMembership
from apps.notifications.channels import channel_catalog_payload

from .mixins import resolve_customer_profile
from .serializers_portal import PortalBrandingSerializer, PortalChannelSerializer

PORTAL_BRANDING_TAG = "portal-branding"

#: Ҳолатҳои файл, ки ҳанӯз (ё дигар) байт доранд.
_SERVABLE_FILE_STATUSES = ("ready", "uploaded")


def _signed_logo_url(file_object: Any, company: Any) -> str | None:
    """URL-и имзошудаи кӯтоҳумри логотип, ё ``None``.

    Панҷ шарт, ва ҳар яке сабаби ҷудо дорад:

    * файл нест — ширкат логотип нагузоштааст;
    * ``company_id`` мувофиқ нест — ҳимояи ОХИРИНи изолятсия дар сатҳи
      serializer: пайванди вайрони байнитенантӣ ҳеҷ гоҳ URL намегирад;
    * ``deleted_at`` — файл нест карда шудааст ва байти он метавонад аллакай
      аз анбор рафта бошад (``purge_deleted_files``);
    * ``is_private`` — логотип матни БРЕНДИНГ аст, яъне маводи қасдан кушода.
      Агар ширкат маҳз ҳамон файлро махфӣ эълон карда бошад, портал ин
      қарорро бекор намекунад — ҳамон қоидаи ``public_site._resolve_file``;
    * ҳолати нотайёр — ба калиде имзо гузоштан, ки ҳанӯз байт надорад, ба
      мизоҷ расми шикаста медиҳад.

    Дар ҳар панҷ ҳолат ҷавоб ``None`` аст, на хато: набудани логотип ҳолати
    ОДДИСТ ва кабинетро намебандад.
    """
    if file_object is None:
        return None
    if str(getattr(file_object, "company_id", "")) != str(company.id):
        return None
    if getattr(file_object, "deleted_at", None) is not None:
        return None
    if getattr(file_object, "is_private", True):
        return None
    if str(getattr(file_object, "status", "")) not in _SERVABLE_FILE_STATUSES:
        return None

    from apps.files.storage import get_storage

    return get_storage().presign_download(file_object.object_key) or None


def _chosen_primary_color(site: Any) -> str | None:
    """Ранге, ки ширкат ВОҚЕАН интихоб кардааст — вагарна ``None``.

    *** ЧАРО САНҶИШИ «САТР ҲАСТ» КИФОЯ НЕСТ ***

    ``PublicSiteSettings.primary_color`` пешфарзи модел дорад (``#1D4ED8``) ва
    ``ensure_site_settings`` сатрро LAZY месозад — вай аз саҳифаи объектҳо,
    аз танзимоти сайт ва аз чанд ҷои дигар даъват мешавад. Яъне ҳар ширкате,
    ки як бор ҳамон саҳифаҳоро кушодааст, аллакай сатр дорад ва ранги он
    пешфарзи СОХТА аст, на интихоби одам. Баргардонидани он ба мизоҷ мегуфт
    «ширкат маҳз ҳамин рангро интихоб кард» ва портал палитраи ХУДРО
    (``--accent``) бо ранге иваз мекард, ки ҳеҷ кас нагузоштааст.

    *** ЧАРО МУҚОИСА БО НАМУНАИ НАСАБТШУДА, НА МИГРАТСИЯ ***

    Пешфарзи моделро ба ``""`` табдил додан мумкин буд, вале ҳамон майдонро
    сайти ОММАВӢ ҳамчун ранги ҳатмии тема мехонад
    (``serializers_public``: ``{"primary": site.primary_color}``) — сатри холӣ
    он ҷо темаи бе ранг медод. Аз ин рӯ модел даст нарасонда мешавад ва ин ҷо
    ҳамон усули аллакай мавҷуди ``companies.onboarding_steps._branding_applied``
    такрор мешавад: намунаи НАСАБТШУДА пешфарзи ҷориро медиҳад ва ҳангоми
    тағйири он худ ба худ дуруст мемонад.

    *** ҚАРЗИ ОШКОР ***

    Ширкате, ки ҚАСДАН маҳз ``#1D4ED8``-ро интихоб мекунад, ҳамчун
    «интихобнакарда» ҳисоб мешавад ва портал ранги худро (``#1d6fd6``) нигоҳ
    медорад. Ду ранг ба чашм тақрибан якхелаанд, бинобар ин зарари ин хатои
    манфӣ аз зарари баръакс (ранги сохта ҳамчун интихоби ширкат) хеле хурдтар
    аст.
    """
    value = str(getattr(site, "primary_color", "") or "").strip()
    if not value:
        return None

    from apps.public_site.models import PublicSiteSettings

    default = str(PublicSiteSettings().primary_color or "").strip()
    # Ҳарфи регистр аҳамият надорад: майдон матни озод аст ва форма метавонад
    # ҳамон рангро бо ҳарфи хурд нависад.
    return None if value.casefold() == default.casefold() else value


def build_branding(company: Any) -> dict[str, Any]:
    """Брендинги ширкат аз моделҳои МАВҶУД — ҳеҷ модели нав.

    *** ЗИНҶИРИ МАНБАЪ ***

    1. ``PublicSiteSettings`` (Phase 4) — ЯГОНА ҷое, ки ширкат ранг ва
       логотипи худро воқеан танзим мекунад (``views_manage``);
    2. ``Company`` — ном ҳамеша ҳаст; логотипи он fallback-и логотипи сайт аст
       (ҳамон зинҷири ``public_site.services``: «logo-и сайт, вагарна logo-и
       ширкат»).

    *** ЧАРО ҲОЛАТИ НАШРИ САЙТ ИН ҶО АҲАМИЯТ НАДОРАД ***

    ``PublicSiteSettings.status``/``is_enabled`` ба саволи «оё сайти ОММАВӢ
    кушода аст» ҷавоб медиҳанд. Хонандаи ин ҷавоб бошад муштарии ХУДИ ҳамин
    ширкат аст, ки аллакай ба кабинет ворид шудааст. Ширкате, ки сайти
    оммавӣ намехоҳад, ҳамоно логотип ва ранги худро дорад ва кабинети он
    набояд беном монад — ҳамон мулоҳизаи ``onboarding_steps._branding_applied``.

    *** ЧАРО ``ensure_site_settings`` ДАЪВАТ НАМЕШАВАД ***

    Он сатрро lazy МЕСОЗАД. Ҳар кушодани саҳифаи муштарӣ як навишти база
    мешуд ва GET-и муштарӣ ҳолати ширкатро тағйир медод — рафтори ноаён ва
    комилан нолозим барои хониш.
    """
    site = getattr(company, "public_site", None)

    site_name = str(getattr(site, "site_name", "") or "").strip()
    company_name = site_name or str(company.name or "").strip()

    logo_url = _signed_logo_url(getattr(site, "logo", None), company)
    if logo_url is None:
        logo_url = _signed_logo_url(getattr(company, "logo", None), company)

    # Сатр набошад Ё ранги он ҳамон пешфарзи СОХТАИ модел бошад — ширкат
    # интихоб накардааст ва мизоҷ палитраи ХУДРО нигоҳ медорад. Ниг.
    # ``_chosen_primary_color``.
    primary_color = _chosen_primary_color(site)

    return {
        "company_name": company_name,
        "logo_url": logo_url,
        "primary_color": primary_color,
    }


class PortalBrandingView(APIView):
    """``GET /api/v1/portal/branding/`` — ном, логотип ва ранги ширкат."""

    permission_classes = [IsCustomerMembership]
    allow_customer_membership = True
    http_method_names = ["get", "head", "options"]

    @extend_schema(
        tags=[PORTAL_BRANDING_TAG],
        summary="Брендинги ширкат барои сарлавҳаи кабинет",
        responses={200: PortalBrandingSerializer},
    )
    def get(self, request):
        # Гейти ягона — ниг. docstring-и модул. Профил истифода намешавад:
        # брендинг ба ШИРКАТ тааллуқ дорад, на ба муштарӣ.
        resolve_customer_profile(request)
        return Response(PortalBrandingSerializer(build_branding(request.company)).data)


class PortalChannelListView(APIView):
    """``GET /api/v1/portal/channels/`` — ҳолати ВОҚЕИИ каналҳои таҳвил.

    *** ЧАРО ИН ЛОЗИМ АСТ ***

    Экрани «Профил ва танзимот» то ин мавҷ рӯйхати СОБИТи каналҳоро дошт ва
    зери ҳар яке менавишт «ҳолати канал маълум нест». То даме, ки ҳеҷ канали
    воқеӣ набуд, ин рост буд. Рӯзе, ки канали почта воқеан васл мешавад, ҳамон
    матн ба дурӯғ табдил меёфт — ва ҳеҷ тест инро намедид, зеро рӯйхат дар
    мизоҷ сахт навишта шуда буд. Акнун саҳифа ҳолатро аз ҲАМОН реестре
    мехонад, ки худи таҳвил онро месанҷад (``apps/notifications/channels.py``).

    *** ЧАРО НА ЗЕРИ ``notifications/`` ***

    Ҷавоб ба огоҳиномаҳои МУШТАРӢ ҳеҷ рабте надорад: ҳамаи ширкатҳо ва ҳамаи
    муштариён айнан як се сатрро мегиранд. Ҷой додани он зери префикси
    router-и ``notifications`` онро ба доми ``pk``-и ``DefaultRouter``
    мебурд — ниг. эзоҳи ``urls.py``.
    """

    permission_classes = [IsCustomerMembership]
    allow_customer_membership = True
    http_method_names = ["get", "head", "options"]

    @extend_schema(
        tags=[PORTAL_BRANDING_TAG],
        summary="Каналҳои таҳвили огоҳинома дар ҳолати ҷории насб",
        responses={200: PortalChannelSerializer(many=True)},
    )
    def get(self, request):
        resolve_customer_profile(request)
        return Response(PortalChannelSerializer(channel_catalog_payload(), many=True).data)


__all__ = [
    "PORTAL_BRANDING_TAG",
    "PortalBrandingView",
    "PortalChannelListView",
    "build_branding",
]
