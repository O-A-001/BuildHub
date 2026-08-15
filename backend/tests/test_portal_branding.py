"""Phase 16 — брендинги ширкат ва реестри канал дар портали муштарӣ.

Ду сарҳади нав, ду хатари ҷудо:

1. ``GET /portal/branding/`` манбаи худро аз ``PublicSiteSettings`` мегирад —
   моделе, ки даҳҳо майдони ДОХИЛӢ дорад (ҳолати нашр, subdomain, analytics,
   SEO, парчамҳои feature). Тести марказии ин файл РЕКУРСИВӢ тамоми ҷавобро
   мегардонад ва рӯйхати ошкори калидҳои мамнӯъро меҷӯяд — ҳамон усули
   ``test_portal_dashboard`` (§75), то майдони нави оянда хомӯшона нагурезад.

2. ``GET /portal/channels/`` набояд ҲЕҶ ГОҲ рӯйхати собит
   диҳад. Ду тести баръакс (``is_demo`` ва канали ВОҚЕАН кор мекунанда) маҳз
   инро месанҷанд: агар касе рӯзе ҷавобро сахт нависад, яке аз ин ду сурх
   мешавад.
"""

from __future__ import annotations

from typing import Any

import pytest
from django.test import override_settings

from apps.files.models import FileObject
from apps.portal.models_customer import CustomerProfile, PortalStatus
from apps.public_site.models import PublicSiteSettings

from .portal_handover_fixtures import (
    activate,
    make_customer,
    make_file,
    portal_client,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]

PORTAL_BRANDING = "/api/v1/portal/branding/"
PORTAL_CHANNELS = "/api/v1/portal/channels/"

SMTP_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
CONSOLE_BACKEND = "django.core.mail.backends.console.EmailBackend"
REAL_SMS_ADAPTER = "apps.notifications.sms.TajikGatewaySmsAdapter"

#: Ҷавоби брендинг МАҲЗ ҳамин се калидро дорад. Рӯйхат ҚАСДАН такрор мешавад
#: (на аз serializer гирифта мешавад): маҳз ҳамин такрор майдони иловашударо
#: дар review намоён мекунад.
BRANDING_KEYS = {"company_name", "logo_url", "primary_color"}

#: Калидҳое, ки ҳеҷ гоҳ ба муштарӣ намебароянд. Қисми зиёдашон майдонҳои
#: ВОҚЕИИ ``PublicSiteSettings``/``Company``/обуна мебошанд — яъне рӯйхат
#: хаёлӣ нест, он маҳз ҳамон чизест, ки як қадам дуртар меистад.
FORBIDDEN_BRANDING_KEYS = {
    # --- обуна ва план (маълумоти тиҷоратии ширкат) ---
    "subscription",
    "plan",
    "plan_code",
    "seats",
    "seats_used",
    "billing",
    "trial_ends_at",
    # --- ҳолати дохилии ширкат ---
    "status",
    "is_enabled",
    "is_active",
    "archived_at",
    "deleted_at",
    "settings",
    "registration_number",
    "tax_number",
    "legal_name",
    # --- шумораи корманд ва узвият ---
    "employees",
    "employees_count",
    "members_count",
    "membership",
    "owner",
    # --- дохилии сайти оммавӣ ---
    "subdomain",
    "path_slug",
    "analytics",
    "seo_title",
    "seo_description",
    "seo_keywords",
    "published_at",
    "row_version",
    "features",
    # --- анбор ---
    "object_key",
    "bucket",
    "file",
    "file_id",
    "logo_id",
    "checksum",
}


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """Сатили throttle БАЙНИ тестҳо зинда мемонад — ҳамон қарори 9.9.

    Ҳар тест як бор ``/portal/auth/activate/`` мезанад ва ``portal_activate``
    ҳадди худро дорад. Бе тозакунӣ тести шашум ``rate_limited`` мегирад ва
    сурхии он ба брендинг ҳеҷ рабте надорад.
    """
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


def _walk_keys(node: Any):
    """Ҳамаи калидҳои JSON — РЕКУРСИВӢ, аз ҷумла дар дохили рӯйхатҳо."""
    if isinstance(node, dict):
        for key, value in node.items():
            yield key
            yield from _walk_keys(value)
    elif isinstance(node, list):
        for item in node:
            yield from _walk_keys(item)


def _customer_client(api, make_company, *, name="Acme", slug="acme"):
    """Ширкат + муштарии ФАЪОЛ бо клиенти портал."""
    company, owner, _membership = make_company(name, slug=slug)
    customer = activate(api, company, make_customer(company, owner), owner)
    return company, owner, portal_client(company, customer)


def _public_logo(company, owner, *, name="logo.png"):
    """Файли ОММАВИИ тайёр — маҳз ҳамон шарте, ки сайти оммавӣ талаб мекунад."""
    file_object = make_file(company, owner, category="branding", name=name)
    file_object.is_private = False
    file_object.save(update_fields=["is_private"])
    return file_object


def _site(company, **fields) -> PublicSiteSettings:
    """Сатри танзимоти сайт БЕ ``ensure_site_settings``.

    Худи view он функсияро қасдан даъват намекунад (вай сатрро lazy МЕСОЗАД),
    бинобар ин тест низ бояд ҳолати «сатр ҳаст» ва «сатр нест»-ро ошкоро
    сохта тавонад.
    """
    return PublicSiteSettings.objects.create(company=company, **fields)


# =============================================================================
# 1. Брендинг — маълумоти дуруст
# =============================================================================
def test_branding_returns_the_company_name_logo_and_colour(api, make_company):
    company, owner, client = _customer_client(api, make_company, slug="brand-ok")
    logo = _public_logo(company, owner)
    _site(company, site_name="Сафед Дара", primary_color="#0F766E", logo=logo)

    resp = client.get(PORTAL_BRANDING)
    assert resp.status_code == 200, resp.content
    body = resp.json()

    assert set(body) == BRANDING_KEYS
    assert body["company_name"] == "Сафед Дара"
    assert body["primary_color"] == "#0F766E"
    assert body["logo_url"] is not None


def test_branding_uses_the_company_name_when_the_site_has_none(api, make_company):
    """``site_name``-и холӣ ҳолати ОДДИСТ: сатр lazy сохта мешавад ва то

    аввалин таҳрир метавонад холӣ монад. Кабинет набояд бе ном монад.
    """
    company, _owner, client = _customer_client(
        api, make_company, name="Бинокор", slug="brand-empty-name"
    )
    _site(company, site_name="   ")

    body = client.get(PORTAL_BRANDING).json()
    assert body["company_name"] == "Бинокор"


def test_branding_falls_back_to_the_company_without_any_site_row(api, make_company):
    """Ширкати БЕ сайти оммавӣ — 200 ва fallback, на хато ва на 404.

    Ин ҳолати аксарияти ширкатҳои нав аст: онҳо сайти оммавӣ намехоҳанд.
    Хатои 404/500 ин ҷо сарлавҳаи кабинетро мешикаст.
    """
    company, _owner, client = _customer_client(api, make_company, name="Нав", slug="brand-none")
    assert not PublicSiteSettings.objects.filter(company=company).exists()

    resp = client.get(PORTAL_BRANDING)
    assert resp.status_code == 200, resp.content
    body = resp.json()

    assert body["company_name"] == "Нав"
    assert body["logo_url"] is None
    # Ранг ``null`` аст, на пешфарзи модел: ширкат ҳеҷ рангро интихоб
    # накардааст ва мизоҷ палитраи ХУДРО нигоҳ медорад.
    assert body["primary_color"] is None
    # Хониш ҳеҷ сатр насохт — GET-и муштарӣ ҳолати ширкатро тағйир намедиҳад.
    assert not PublicSiteSettings.objects.filter(company=company).exists()


def test_branding_hides_the_manufactured_default_colour(api, make_company):
    """Сатр ҲАСТ, вале ранг интихоб НАШУДААСТ — ҷавоб ``null``.

    *** ЧАРО ИН ҲОЛАТ АСОСӢ АСТ, НА НОДИР ***

    Тести «сатр умуман нест» танҳо ширкати комилан навро мепӯшонад.
    ``ensure_site_settings`` сатрро LAZY месозад ва он аз саҳифаи объектҳо, аз
    рӯйхати лоиҳаҳо ва аз танзимоти сайт даъват мешавад — яъне ҳар ширкате, ки
    як бор яке аз он экранҳоро кушодааст, аллакай сатр дорад ва
    ``primary_color``-и он пешфарзи СОХТАИ модел (``#1D4ED8``) аст.

    Бе ин тест портал палитраи ХУДРО бо ранге иваз мекард, ки маъмури ширкат
    ҳеҷ гоҳ намедид ва интихоб намекард.

    Сатр ин ҷо ҚАСДАН бо худи ``ensure_site_settings`` сохта мешавад — маҳз
    ҳамон роҳи ПРОДАКШН, на ``objects.create``-и тестӣ.
    """
    from apps.public_site.services import ensure_site_settings

    company, _owner, client = _customer_client(api, make_company, name="Нав", slug="brand-default")
    site = ensure_site_settings(company)
    # Пешфарзи модел воқеан навишта шудааст — тест ба фарзия такя намекунад.
    assert site.primary_color == "#1D4ED8"

    body = client.get(PORTAL_BRANDING).json()
    assert body["primary_color"] is None, body
    # Ном ҳамоно меояд: пешфарзи ранг тамоми брендингро хомӯш намекунад.
    assert body["company_name"] == "Нав"


def test_branding_ignores_the_default_colour_written_in_lower_case(api, make_company):
    """``#1d4ed8`` ҳамон пешфарз аст — ҳарфи регистр интихобро намесозад.

    Майдон матни озод аст ва форма (ё скрипти импорт) метавонад ҳамон рангро бо
    ҳарфи хурд нависад. Муқоисаи ҳассос ба регистр ҳамон нуқсро аз дари паҳлӯ
    бармегардонд.
    """
    company, _owner, client = _customer_client(api, make_company, slug="brand-default-lower")
    _site(company, site_name="Сафед Дара", primary_color="#1d4ed8")

    assert client.get(PORTAL_BRANDING).json()["primary_color"] is None


def test_branding_returns_a_colour_that_differs_from_the_default(api, make_company):
    """Ҷуфти БАРЪАКС: ранги воқеан интихобшуда ҳатман мерасад.

    Бе ин тест ислоҳи болоӣ метавонист ба «ҳамеша ``null``» табдил ёбад ва
    брендинги ширкат хомӯшона мемурд.
    """
    company, _owner, client = _customer_client(api, make_company, slug="brand-chosen")
    _site(company, site_name="Сафед Дара", primary_color="#0F766E")

    assert client.get(PORTAL_BRANDING).json()["primary_color"] == "#0F766E"


def test_branding_falls_back_to_the_company_logo(api, make_company):
    """Логотипи сайт нест — логотипи ШИРКАТ гирифта мешавад.

    Ҳамон зинҷири ``public_site.services`` ва ``onboarding_steps``: ширкате,
    ки сайти оммавӣ намехоҳад, ҳамоно логотипи худро дорад.
    """
    company, owner, client = _customer_client(api, make_company, slug="brand-company-logo")
    company.logo = _public_logo(company, owner, name="company.png")
    company.save(update_fields=["logo"])
    _site(company, site_name="Сафед Дара")

    body = client.get(PORTAL_BRANDING).json()
    assert body["logo_url"] is not None


# =============================================================================
# 2. Брендинг — ҳеҷ маълумоти дохилӣ
# =============================================================================
def test_branding_never_leaks_internal_company_fields(api, make_company):
    """Тести ОШКОР, ки бо ҳар майдони нави ``PublicSiteSettings`` кор мекунад."""
    company, owner, client = _customer_client(api, make_company, slug="brand-privacy")
    company.legal_name = "ҶДММ «Сафед Дара»"
    company.registration_number = "0110200123456"
    company.tax_number = "123456789"
    company.settings = {"internal_note": "ЁДДОШТИ-ДОХИЛӢ"}
    company.save(update_fields=["legal_name", "registration_number", "tax_number", "settings"])
    _site(
        company,
        site_name="Сафед Дара",
        subdomain="safed-dara",
        seo_title="SEO-и дохилӣ",
        analytics={"ga4": "G-XXXX"},
        feature_projects=True,
    )

    body = client.get(PORTAL_BRANDING).json()

    keys = {key.lower() for key in _walk_keys(body)}
    assert keys == BRANDING_KEYS
    for forbidden in FORBIDDEN_BRANDING_KEYS:
        assert forbidden not in keys, forbidden

    # Қиматҳо низ: чизе, ки калид надорад, набояд дар матни ҷавоб пайдо шавад.
    payload = str(body)
    for secret in (
        "ЁДДОШТИ-ДОХИЛӢ",
        "0110200123456",
        "123456789",
        "G-XXXX",
        "SEO-и дохилӣ",
        "safed-dara",
    ):
        assert secret not in payload, secret


def test_branding_never_exposes_the_raw_storage_key(api, make_company, monkeypatch):
    """Логотип ҳамеша аз ИМЗОи анбор меояд, на аз калиди хом.

    *** ЧАРО MONKEYPATCH ***
    ``LocalFileStorage``-и муҳити тест ба ҷои имзо ``MEDIA_URL + key``
    бармегардонад, яъне калид дар роҳи URL мемонад ва санҷиши содаи «калид дар
    матн нест» бемаъно мешуд. Ин ҷо анбор бо имзои ВОҚЕИШАКЛ иваз мешавад ва
    тест чизи дурустро месанҷад: view URL-ро ХУДАШ аз калид намесозад, балки
    онро аз қабати анбор мегирад.
    """
    company, owner, client = _customer_client(api, make_company, slug="brand-signed")
    logo = _public_logo(company, owner)
    _site(company, site_name="Сафед Дара", logo=logo)

    signed = "https://cdn.example.com/branding/opaque?X-Amz-Signature=deadbeef&X-Amz-Expires=300"

    class _SigningStorage:
        def presign_download(self, key: str) -> str:
            assert key == logo.object_key
            return signed

    monkeypatch.setattr("apps.files.storage.get_storage", lambda: _SigningStorage())

    body = client.get(PORTAL_BRANDING).json()
    assert body["logo_url"] == signed
    assert logo.object_key not in str(body)
    # ID-и ``FileObject`` низ намебарояд: бо он роҳи кормандии `/files/` кӯшиш
    # кардан мумкин мешуд.
    assert str(logo.pk) not in str(body)


def test_branding_never_signs_a_private_logo_file(api, make_company):
    """Файли МАХФӢ URL намегирад — ҳатто агар FK ба он ишора кунад.

    ``PublicSiteSettings`` ҳангоми НАВИШТАН файли private-ро рад мекунад
    (``_resolve_file``), вале файл метавонад БАЪДТАР махфӣ карда шавад. Қоида
    ҳангоми ХОНИШ такрор мешавад — ҳамон қарори ``_photos``-и пешрафт.
    """
    company, owner, client = _customer_client(api, make_company, slug="brand-private")
    logo = _public_logo(company, owner)
    _site(company, site_name="Сафед Дара", logo=logo)
    logo.is_private = True
    logo.save(update_fields=["is_private"])

    body = client.get(PORTAL_BRANDING).json()
    assert body["logo_url"] is None
    # Ном ва ранг ҳамоно меоянд: як файли баста тамоми сарлавҳаро намебандад.
    assert body["company_name"] == "Сафед Дара"


def test_branding_never_signs_an_unready_logo(api, make_company):
    """Файли ``pending`` ҳанӯз байт надорад — имзо ба мизоҷ расми шикаста медод."""
    company, owner, client = _customer_client(api, make_company, slug="brand-unready")
    logo = _public_logo(company, owner)
    logo.status = FileObject.Status.PENDING
    logo.save(update_fields=["status"])
    _site(company, site_name="Сафед Дара", logo=logo)

    assert client.get(PORTAL_BRANDING).json()["logo_url"] is None


def test_branding_never_signs_a_deleted_logo(api, make_company):
    """Файли НЕСТКАРДАШУДА — шарти ҷудо аз ``status``, бинобар ин тести ҷудо.

    ``delete_file`` ``deleted_at``-ро мегузорад ва ``status``-ро ба ``deleted``
    мебарад, вале ин ду майдон мустақиланд ва вазифаи гуногун доранд (ниг.
    эзоҳи ``FileObject``). Санҷиши танҳо ``status`` шарти ``deleted_at``-ро
    тестнашуда мегузошт: файли нестшуда байти худро ба ``purge_deleted_files``
    медиҳад ва ба муштарӣ URL-и шикаста мерафт.

    Ин ҷо ``status`` ҚАСДАН ``ready`` мемонад — маҳз ҳамин ``deleted_at``-ро
    ягона сабаби рад мегардонад.
    """
    from django.utils import timezone

    company, owner, client = _customer_client(api, make_company, slug="brand-deleted")
    logo = _public_logo(company, owner)
    _site(company, site_name="Сафед Дара", logo=logo)

    logo.deleted_at = timezone.now()
    logo.save(update_fields=["deleted_at"])
    assert logo.status == FileObject.Status.READY

    body = client.get(PORTAL_BRANDING).json()
    assert body["logo_url"] is None
    assert body["company_name"] == "Сафед Дара"


# =============================================================================
# 3. Изолятсияи tenant
# =============================================================================
def test_customer_of_company_a_never_sees_the_branding_of_company_b(api, make_company):
    first, owner_a, client_a = _customer_client(api, make_company, name="Acme", slug="brand-a")
    second, owner_b, _client_b = _customer_client(api, make_company, name="Beta", slug="brand-b")

    _site(first, site_name="Ширкати A", primary_color="#111111", logo=_public_logo(first, owner_a))
    _site(
        second,
        site_name="Ширкати B",
        primary_color="#222222",
        logo=_public_logo(second, owner_b, name="b.png"),
    )

    body = client_a.get(PORTAL_BRANDING).json()
    assert body["company_name"] == "Ширкати A"
    assert body["primary_color"] == "#111111"
    assert "Ширкати B" not in str(body)
    assert "#222222" not in str(body)

    # Ҳар муштарӣ ширкати ХУДРО мебинад — ҳеҷ парамeтр ин интихобро намедиҳад.
    other = _client_b.get(PORTAL_BRANDING).json()
    assert other["company_name"] == "Ширкати B"

    # *** САРЛАВҲАИ СОХТА ТЕНАНТРО ИВАЗ НАМЕКУНАД ***
    # ``resolve_request_tenant`` аввал даъвои ``company_id``-и ТОКЕНро мехонад
    # ва ``X-Company-ID``-ро ТАНҲО ҳангоми набудани он ба назар мегирад
    # (``apps/common/tenancy.py``). Яъне ҷавоб на 403 аст ва на 404 — вай
    # ҳамоно брендинги ширкати ХУДИ дархосткунанда мебошад. Ин натиҷаи
    # МУСТАҲКАМТАР аст: роҳи гузариш умуман вуҷуд надорад, на он ки кӯшиш рад
    # шавад.
    forged = client_a.get(PORTAL_BRANDING, HTTP_X_COMPANY_ID=str(second.id))
    assert forged.status_code == 200, forged.content
    assert forged.json()["company_name"] == "Ширкати A"
    assert "Ширкати B" not in forged.content.decode()


def test_branding_never_signs_a_logo_that_belongs_to_another_company(api, make_company):
    """Ҳимояи ОХИРИН: FK-и вайрони байнитенантӣ URL намегирад.

    Чунин пайванд бо роҳи муқаррарӣ сохта намешавад (``_resolve_file``
    ``for_company``-ро талаб мекунад), вале сатри база метавонад бо migration,
    admin ё скрипт вайрон шавад. Санҷиш дар қабати ҷавоб такрор мешавад.
    """
    first, _owner_a, client_a = _customer_client(api, make_company, name="Acme", slug="brand-fk-a")
    second, owner_b, _client_b = _customer_client(api, make_company, name="Beta", slug="brand-fk-b")

    foreign_logo = _public_logo(second, owner_b, name="foreign.png")
    _site(first, site_name="Ширкати A", logo=foreign_logo)

    assert client_a.get(PORTAL_BRANDING).json()["logo_url"] is None


# =============================================================================
# 4. Дарвоза: танҳо муштарии фаъол
# =============================================================================
def test_branding_and_channels_reject_anonymous_callers(api, make_company):
    company, _owner, _client = _customer_client(api, make_company, slug="brand-anon")
    for path in (PORTAL_BRANDING, PORTAL_CHANNELS):
        resp = api.get(path, HTTP_X_COMPANY_ID=str(company.id))
        assert resp.status_code == 401, (path, resp.content)


def test_branding_and_channels_reject_staff(api, make_company, auth_client):
    """Дарвозаи ДУТАРАФА: корманд ба портали муштарӣ роҳ надорад."""
    company, owner, _client = _customer_client(api, make_company, slug="brand-staff")
    staff = auth_client(owner, company)
    for path in (PORTAL_BRANDING, PORTAL_CHANNELS):
        assert staff.get(path).status_code == 403, path


@pytest.mark.parametrize("closed_status", [PortalStatus.SUSPENDED, PortalStatus.DISABLED])
def test_branding_and_channels_close_for_a_suspended_or_disabled_customer(
    api, make_company, closed_status
):
    """Муштарии БАСТА ҳарду роҳро низ гум мекунад — ҳамон коди ``403``.

    *** ЧАРО ИН ТЕСТ БЕ ОН ЯК СИСТЕМИ БЕПОСБОН МЕМОНД ***

    Дар ``views_portal_branding`` сатри ``resolve_customer_profile(request)``
    натиҷаро истифода НАМЕБАРАД — вай танҳо барои ҳамин дарвоза ҳаст. Ҳар
    «тозакунандаи» коди ояндаро ҳеҷ чиз бознамедошт: ду сатри зоҳиран бефоида
    нест мешуданд, ҳамаи тестҳои дигар сабз мемонданд, ва ҳисоби басташуда
    ба як оракли хурд табдил меёфт — «оё ширкат ҳанӯз зинда аст, оё логотип ва
    номашро иваз кард». Маҳз ин ҷо ҳамон сатрҳо баста мешаванд.

    ``IsCustomerMembership`` ин ҳолатро НАМЕГИРАД: узвият ҳамоно ``customer``
    аст ва танҳо ``portal_status`` иваз шудааст.
    """
    company, _owner, client = _customer_client(api, make_company, slug=f"brand-{closed_status}")
    profile = CustomerProfile.objects.for_company(company).get()
    profile.portal_status = closed_status
    profile.save(update_fields=["portal_status"])

    for path in (PORTAL_BRANDING, PORTAL_CHANNELS):
        resp = client.get(path)
        assert resp.status_code == 403, (path, resp.content)
        # Коди хато ҳамон чизест, ки тамоми боқимондаи портал медиҳад — экрани
        # муштарӣ як паём дорад, на дуто.
        assert resp.json()["error"]["code"] == "customer_portal_disabled", resp.content


# =============================================================================
# 5. Реестри канал дар портал
# =============================================================================
@override_settings(EMAIL_BACKEND=CONSOLE_BACKEND, DEBUG=False)
def test_portal_channels_report_a_demo_channel_as_demo(api, make_company):
    """Насби бе провайдер: почта ва SMS НАМОИШианд, in-app кор мекунад."""
    _company, _owner, client = _customer_client(api, make_company, slug="chan-demo")

    resp = client.get(PORTAL_CHANNELS)
    assert resp.status_code == 200, resp.content
    rows = {row["code"]: row for row in resp.json()}

    # Тартиб СОБИТ аст ва мизоҷ ба он такя мекунад.
    assert [row["code"] for row in resp.json()] == ["in_app", "email", "sms"]

    assert rows["in_app"]["is_available"] is True
    assert rows["in_app"]["is_demo"] is False

    assert rows["email"]["is_demo"] is True
    assert rows["email"]["is_available"] is False

    assert rows["sms"]["is_demo"] is True
    assert rows["sms"]["is_available"] is False

    # Ном ҳамчун КАЛИДИ тарҷума меояд, на матн — як ном барои як канал дар
    # тамоми маҳсул (``@buildhub/i18n``).
    assert rows["email"]["name_key"] == "notifications.channel.email.name"


@override_settings(EMAIL_BACKEND=SMTP_BACKEND, SMS_ADAPTER=REAL_SMS_ADAPTER)
def test_portal_channels_report_a_real_channel_as_working(api, make_company):
    """Ҳолати БАРЪАКС — маҳз он чизе, ки рӯйхати собит ҳеҷ гоҳ намедод.

    Рӯзе, ки канали почтаи муштарӣ воқеан васл мешавад, ҳамин тест исбот
    мекунад, ки экран онро ФАЪОЛ нишон медиҳад. Бе ин ҷуфти тест матни
    «ҳанӯз васл нашудааст» абадӣ мемонд ва ба дурӯғ табдил меёфт.
    """
    _company, _owner, client = _customer_client(api, make_company, slug="chan-real")

    rows = {row["code"]: row for row in client.get(PORTAL_CHANNELS).json()}
    assert rows["email"]["is_available"] is True
    assert rows["email"]["is_demo"] is False
    assert rows["sms"]["is_available"] is True
    assert rows["sms"]["is_demo"] is False


def test_portal_channels_never_expose_the_provider_hint(api, make_company):
    """``provider_hint`` номи ТЕХНИКИИ backend аст — ба харидор намебарояд."""
    _company, _owner, client = _customer_client(api, make_company, slug="chan-hint")

    rows = client.get(PORTAL_CHANNELS).json()
    for row in rows:
        assert set(row) == {"code", "name_key", "is_available", "is_demo"}
    assert "provider_hint" not in str(rows)
    assert "EmailBackend" not in str(rows)
    assert "ConsoleSmsAdapter" not in str(rows)


def test_portal_channels_are_identical_for_every_tenant(api, make_company):
    """Реестр ба НАСБ тааллуқ дорад, на ба ширкат — ҳеҷ маълумоти tenant."""
    _first, _owner_a, client_a = _customer_client(api, make_company, name="Acme", slug="chan-a")
    _second, _owner_b, client_b = _customer_client(api, make_company, name="Beta", slug="chan-b")

    assert client_a.get(PORTAL_CHANNELS).json() == client_b.get(PORTAL_CHANNELS).json()
