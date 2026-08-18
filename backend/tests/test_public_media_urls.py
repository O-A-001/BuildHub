"""Шакли URL-и медиаи сарҳади ОММАВӢ (муҳофиз аз камбудии CSP).

*** КАМБУДИЕ, КИ ИН ФАЙЛ ОНРО ЗАБТ МЕКУНАД ***
``S3_PUBLIC_ENDPOINT_URL`` хости СОБИТ дорад (``http://localhost:8081/storage``),
дар ҳоле ки сайти tenant аз зерсоҳа (``demo.localhost:8081``) хизмат мешавад.
Барои браузер инҳо ду origin-и ҷудогонаанд, ва ``img-src 'self'``-и CSP
(``infrastructure/nginx/nginx.conf``) ҳар суратро манъ мекард — тамоми
расмҳои сайт бо ``naturalWidth = 0`` мемонданд. Ҳеҷ тест инро намегирифт,
зеро E2E танҳо атрибути ``alt``-ро месанҷид.

Ҳалли қабулшуда: ``_public_file_url`` роҳи ORIGIN-НИСБӢ медиҳад (nginx
``/storage/``-ро дар ҳар ду server block proxy мекунад, ва имзои SigV2 ба
host вобаста нест), ва ТАНҲО истеъмолкунандаи беруназсаҳифавӣ (og:image,
favicon-redirect) бо ``absolute=True`` суроғаи мутлақро мегирад.

ЭЗОҲ: ``apps/files/storage.py`` ин ҷо ЛАМС НАМЕШАВАД — почта ва dashboard
суроғаи мутлақ мехоҳанд (``test_presigned_urls_use_public_endpoint``).
"""

from __future__ import annotations

import uuid
from typing import Any
from urllib.parse import parse_qs, urlsplit

import pytest
from django.test import override_settings

from apps.files.models import FileObject
from apps.public_site import serializers_public
from apps.public_site.serializers_public import _origin_relative_media_url, _public_file_url

pytestmark = pytest.mark.django_db

#: Ҳамон қимате, ки дар `.env`-и стек аст — хости СОБИТ + префикси роҳ.
PUBLIC_ENDPOINT = "http://localhost:8081/storage"

#: Query-и имзои SigV2-и MinIO. Агар ҳатто як параметр гум шавад, MinIO 403
#: медиҳад — бинобар ин ҳар тест онро пурра муқоиса мекунад.
SIGNATURE_QS = "AWSAccessKeyId=buildhub&Signature=g23GcQlcpg8%3D&Expires=1785688121"


class _StubStorage:
    """Анбори қалбакӣ: URL-и собити presigned бармегардонад.

    Худи имзо ин ҷо аҳамият надорад — санҷиш дар бораи ШАКЛИ URL аст, на дар
    бораи крипто. Собит будани қимат тестро детерминистӣ мекунад.
    """

    def __init__(self, url: str) -> None:
        self.url = url
        self.calls: list[str] = []

    def presign_download(self, key: str) -> str:
        self.calls.append(key)
        return self.url


@pytest.fixture
def stub_storage(monkeypatch):
    """``get_storage()``-ро дар қабати оммавӣ иваз мекунад."""

    def _install(url: str) -> _StubStorage:
        storage = _StubStorage(url)
        monkeypatch.setattr("apps.files.storage.get_storage", lambda: storage)
        return storage

    return _install


@pytest.fixture
def public_file(make_company):
    """``FileObject``-и омодаи оммавӣ + ширкати он."""
    company, _owner, _membership = make_company("Media LLC", slug="media-llc")
    file_object = FileObject.objects.create(
        company=company,
        category="branding",
        original_filename="logo.png",
        object_key=f"companies/{company.id}/branding/{uuid.uuid4()}",
        bucket="buildhub",
        content_type="image/png",
        size=1024,
        status=FileObject.Status.READY,
        # Пешфарзи модел `True` аст — файли оммавӣ ошкоро эълон мешавад.
        is_private=False,
    )
    return file_object, company


def _presigned(path: str = "/storage/buildhub/companies/x/branding/y") -> str:
    return f"{PUBLIC_ENDPOINT.split('/storage')[0]}{path}?{SIGNATURE_QS}"


# --- Роҳи нисбӣ барои `<img>`-и дохили саҳифа --------------------------------
@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_card_url_is_origin_relative(public_file, stub_storage):
    """Пешфарз — роҳи ORIGIN-НИСБӢ: маҳз он аз `img-src 'self'` мегузарад."""
    file_object, company = public_file
    stub_storage(_presigned())

    url = _public_file_url(file_object, company)

    assert url is not None
    assert url.startswith("/storage/")
    # Ҳеҷ схема/хост намемонад — вагарна барои зерсоҳа боз origin-и бегона мешуд.
    assert urlsplit(url).scheme == ""
    assert urlsplit(url).netloc == ""


@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_relative_url_keeps_full_signature_query(public_file, stub_storage):
    """Query-и имзо ПУРРА нигоҳ дошта мешавад — бе он MinIO 403 медиҳад."""
    file_object, company = public_file
    stub_storage(_presigned())

    url = _public_file_url(file_object, company)

    assert url is not None
    assert parse_qs(urlsplit(url).query) == parse_qs(SIGNATURE_QS)


@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_relative_url_preserves_path_exactly(public_file, stub_storage):
    """Роҳ (bucket + object key) як ба як мемонад — фақат origin бурида мешавад."""
    path = "/storage/buildhub/companies/abc/apartments/photo%20one.png"
    file_object, company = public_file
    stub_storage(_presigned(path))

    url = _public_file_url(file_object, company)

    assert url == f"{path}?{SIGNATURE_QS}"


# --- Суроғаи мутлақ барои истеъмолкунандаи беруназсаҳифавӣ -------------------
@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_absolute_flag_returns_untouched_presigned_url(public_file, stub_storage):
    """``absolute=True`` — og:image/JSON-LD/favicon-redirect: URL бетағйир."""
    file_object, company = public_file
    presigned = _presigned()
    stub_storage(presigned)

    assert _public_file_url(file_object, company, absolute=True) == presigned


@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_bootstrap_branding_splits_relative_and_absolute(make_company, stub_storage):
    """Bootstrap: logo/logo_dark нисбӣ, favicon/og_image МУТЛАҚ.

    Ин маҳз он ҷудошавист, ки саҳифаро кор мекунонад: ``<img>``-и header
    same-origin мешавад, вале ``app/favicon.ico`` (``Response.redirect``) ва
    ``metadata.openGraph.images`` суроғаи мутлақро мегиранд.
    """
    company, _owner, _membership = make_company("Brand LLC", slug="brand-llc")
    presigned = _presigned()
    stub_storage(presigned)

    def _file(category: str) -> FileObject:
        return FileObject.objects.create(
            company=company,
            category=category,
            original_filename=f"{category}.png",
            object_key=f"companies/{company.id}/{category}/{uuid.uuid4()}",
            bucket="buildhub",
            content_type="image/png",
            size=512,
            status=FileObject.Status.READY,
            is_private=False,
        )

    site = _FakeSite(
        logo=_file("logo"),
        logo_dark=_file("logo_dark"),
        favicon=_file("favicon"),
        og_image=_file("og_image"),
    )
    payload = serializers_public.build_bootstrap_payload(
        site,
        company,
        [],
        {"completed_projects": 0, "active_projects": 0, "delivered_units": 0},
    )

    branding = payload["branding"]
    assert branding["logo"].startswith("/storage/")
    assert branding["logo_dark"].startswith("/storage/")
    assert branding["favicon"] == presigned
    assert branding["og_image"] == presigned
    # `company.logo_url` ҳамон логотипи `<img>`-и header аст — низ нисбӣ.
    assert payload["company"]["logo_url"].startswith("/storage/")


# --- Хости бегона ва танзимоти носолим ---------------------------------------
@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_foreign_host_url_is_left_untouched(public_file, stub_storage):
    """URL-и хости БЕГОНА даст расонида намешавад — буридани origin онро мешикаст."""
    foreign = f"https://cdn.example.com/assets/photo.png?{SIGNATURE_QS}"
    file_object, company = public_file
    stub_storage(foreign)

    assert _public_file_url(file_object, company) == foreign


@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_different_port_is_a_different_origin(public_file, stub_storage):
    """Ҳамон host, вале порти дигар = origin-и дигар → бетағйир."""
    other = f"http://localhost:9000/buildhub/companies/x/y?{SIGNATURE_QS}"
    file_object, company = public_file
    stub_storage(other)

    assert _public_file_url(file_object, company) == other


@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL="")
def test_missing_endpoint_setting_keeps_url_unchanged(public_file, stub_storage):
    """Танзимоти холӣ — fail-safe: рафтори пешинаи мутлақ нигоҳ дошта мешавад."""
    presigned = _presigned()
    file_object, company = public_file
    stub_storage(presigned)

    assert _public_file_url(file_object, company) == presigned


@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_local_backend_relative_url_is_not_double_prefixed(public_file, stub_storage):
    """Backend-и local аллакай роҳи нисбӣ медиҳад — он бетағйир мемонад."""
    file_object, company = public_file
    stub_storage("/media/companies/x/logo.png")

    assert _public_file_url(file_object, company) == "/media/companies/x/logo.png"


@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_scheme_and_host_match_is_case_insensitive():
    """Host дар URL метавонад бо ҳарфи калон бошад — ҳамон origin аст."""
    url = f"HTTP://LOCALHOST:8081/storage/buildhub/x?{SIGNATURE_QS}"

    assert _origin_relative_media_url(url).startswith("/storage/")


# --- Изолятсия бетағйир мемонад ----------------------------------------------
@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_isolation_still_wins_over_url_shape(public_file, stub_storage, make_company):
    """Файли ширкати ДИГАР ҳеҷ URL намегирад — на нисбӣ, на мутлақ."""
    file_object, _company = public_file
    other_company, _owner, _membership = make_company("Other LLC", slug="other-llc")
    stub_storage(_presigned())

    assert _public_file_url(file_object, other_company) is None
    assert _public_file_url(file_object, other_company, absolute=True) is None


@override_settings(AWS_S3_PUBLIC_ENDPOINT_URL=PUBLIC_ENDPOINT)
def test_private_and_unready_files_get_no_url(public_file, stub_storage):
    """Private ё нообода — ҳеҷ URL, ҳатто дар роҳи мутлақ."""
    file_object, company = public_file
    stub_storage(_presigned())

    file_object.is_private = True
    assert _public_file_url(file_object, company) is None
    assert _public_file_url(file_object, company, absolute=True) is None

    file_object.is_private = False
    file_object.status = FileObject.Status.DELETED
    assert _public_file_url(file_object, company) is None
    assert _public_file_url(file_object, company, absolute=True) is None


class _FakeSite:
    """Ҳадди ақали ``PublicSiteSettings`` барои ``build_bootstrap_payload``.

    Модели воқеӣ ин ҷо лозим нест: тест дар бораи ШАКЛИ URL аст, ва объекти
    сабук вобастагии тестро ба схемаи модел намебандад.
    """

    def __init__(self, **files: Any) -> None:
        self.logo = files.get("logo")
        self.logo_dark = files.get("logo_dark")
        self.favicon = files.get("favicon")
        self.og_image = files.get("og_image")
        self.site_name = "Media site"
        self.tagline = ""
        self.status = "published"
        self.description = ""
        self.contact_phone = ""
        self.contact_email = ""
        self.whatsapp = ""
        self.telegram = ""
        self.instagram = ""
        self.facebook = ""
        self.youtube = ""
        self.address = ""
        self.map_lat = None
        self.map_lng = None
        self.primary_color = "#1d4ed8"
        self.secondary_color = "#0f172a"
        self.accent_color = "#f59e0b"
        self.background_color = "#ffffff"
        self.surface_color = "#f8fafc"
        self.text_color = "#0f172a"
        self.heading_font = "Inter"
        self.body_font = "Inter"
        self.header_style = "classic"
        self.footer_style = "classic"
        self.default_locale = "tg"
        self.supported_locales = ["tg"]
        self.seo_title = ""
        self.seo_description = ""
        self.seo_keywords = ""
        self.robots_index = True
        self.robots_follow = True
        self.analytics = None
        self.features = {}


# =============================================================================
# Умри имзо ↔ умри кэш
# =============================================================================
def test_a_cached_public_page_never_serves_a_dead_signature():
    """`PUBLIC_SITE_CACHE_TTL` бояд аз `FILE_SIGNED_URL_TTL` КӮТОҲТАР бошад.

    *** КАМБУДИЕ, КИ ИН ТЕСТ ОНРО МЕБАНДАД (QA-и зинда, Phase 18) ***

    Bootstrap-и сайти оммавӣ URL-и presigned дорад ва ҳамчун ЯК ҷавоб кэш
    мешавад. Ҳарду TTL 300 сония буданд: ҷавоб дар лаҳзаи 0 кэш мешуд ва то
    лаҳзаи 300 дода мешуд, вале имзои дарунаш низ дар ҳамон лаҳза мемурд.

    Натиҷа — тирезаи мунтазам, ки МЕҲМОН ба ҷои логотип ва расми лоиҳа 403
    мегирифт. Полли 20-намунагӣ дар стеки зинда инро гирифт: боқимондаи
    имзо −14с ва −34с, ҳарду 403.

    Танҳо иваз кардани як рақам камбудиро бармегардонад, бинобар ин ин ҷо
    худи НОБАРОБАРӢ санҷида мешавад, на қиматҳои мушаххас. Захира ба ISR-и
    Next (`revalidate=60`) ва ҳар кэши байнироҳӣ ҷой мемонад.
    """
    from django.conf import settings

    cache_ttl = settings.PUBLIC_SITE_CACHE_TTL
    signed_ttl = settings.FILE_SIGNED_URL_TTL
    isr_window = 60

    assert cache_ttl + isr_window < signed_ttl, (
        f"кэши сайти оммавӣ {cache_ttl}с + ISR {isr_window}с ба умри имзои "
        f"{signed_ttl}с намеғунҷад — меҳмон расми 403 мебинад"
    )
