"""Phase 4.13 — сарҳади оммавии ``GET /api/public/v1/offices/``.

Ин файл се чизро мебандад:

1. **Сарҳади маълумот.** Маҷмӯи калидҳо БАРОБАР санҷида мешавад (``==``, на
   ``issubset``): ҳеҷ ID-и хом, ҳеҷ ҳолати нашр, ҳеҷ ``published_snapshot``.
2. **Дарвозаҳои намоиш.** Ҳар парчами ``show_*`` блоки худро ПУРРА мебандад —
   маълумот сервере, ки онро «пинҳон» кардааст, тарк намекунад.
3. **Изолятсияи tenant.** Офиси ширкати дигар ҳеҷ гоҳ намебарояд.

``urls_public.py`` файли МУШТАРАК аст ва дар ин фаза даст расонида намешавад,
бинобар ин route бо ``pytest.mark.urls`` дар худи ин модул эълон мешавад. Пас
аз васл кардани сатр аз ҷониби orchestrator тестҳо бе тағйир кор мекунанд —
роҳ ва ном айнан ҳамонанд.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache
from django.urls import path

from apps.public_site import services_office, views_office
from apps.public_site.models_office import PublicOffice, PublicOfficeTranslation
from tests.test_apartment_catalog_api import make_site

pytestmark = [pytest.mark.django_db, pytest.mark.api]

OFFICES = "/api/public/v1/offices/"
HOST = "alpha.localhost"

#: URL-и локалӣ — ҳамон роҳ ва ном, ки ба ``urls_public.py`` илова мешавад.
urlpatterns = [
    path(
        "api/public/v1/offices/",
        views_office.PublicOfficeListView.as_view(),
        name="public-offices",
    ),
]

pytest_urls = pytest.mark.urls("tests.test_public_offices_api")

#: Маҷмӯи ПУРРАи калидҳои корти офис — қарордоди сарҳад.
OFFICE_KEYS = {
    "key",
    "public_id",
    "office_type",
    "is_primary",
    "title",
    "description",
    "directions",
    "address",
    "city",
    "district",
    "region",
    "country",
    "postal_code",
    "lat",
    "lng",
    "phones",
    "emails",
    "working_hours",
    "map_url",
    "geo_uri",
}

#: Калидҳое, ки ҲЕҶ ГОҲ ба сарҳади оммавӣ намебароянд.
FORBIDDEN_KEYS = (
    "id",
    "pk",
    "company",
    "company_id",
    "name",
    "publication_status",
    "is_public",
    "published_snapshot",
    "published_at",
    "published_by",
    "row_version",
    "display_order",
    "show_map",
    "show_phones",
    "show_emails",
    "show_working_hours",
    "latitude",
    "longitude",
    "deleted_at",
    "created_at",
    "updated_at",
)


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


def make_office(company, *, name="Дафтари марказӣ", **kwargs):
    """Офиси пурраи «дар ҳолати draft» — ҳамон роҳи қабати service."""
    payload = {
        "name": name,
        "office_type": PublicOffice.OfficeType.HEAD,
        "address": "ш. Душанбе, к. Рӯдакӣ 55",
        "city": "Душанбе",
        "country": "Тоҷикистон",
        "latitude": Decimal("38.560000"),
        "longitude": Decimal("68.787000"),
        "phones": ["+992 44 600 61 61"],
        "emails": ["info@example.tj"],
        "working_hours": [
            {"day": 0, "is_closed": False, "opens": "09:00", "closes": "18:00"},
            {"day": 6, "is_closed": True},
        ],
    }
    payload.update(kwargs)
    return services_office.create_office(company, payload)


def add_translations(office, *, title="Дафтари марказӣ", locales=("tg", "ru", "en")):
    for locale in locales:
        PublicOfficeTranslation.objects.create(
            office=office,
            locale=locale,
            title=f"{title} [{locale}]",
            address_line=f"Address {locale}",
            description=f"Description {locale}",
            directions=f"Directions {locale}",
        )
    return office


def publish(office):
    office.refresh_from_db()
    return services_office.publish_office(office)


@pytest.fixture
def tenant(make_company):
    company, owner, _membership = make_company(name="Alpha", slug="alpha")
    site = make_site(company)
    return company, owner, site


def get_offices(api, query="", *, host=HOST, expect=200):
    response = api.get(f"{OFFICES}{query}", HTTP_HOST=host)
    assert response.status_code == expect, response.content
    return response.json()


# --- шакли ҷавоб ---------------------------------------------------------------
@pytest_urls
def test_published_office_appears_with_exact_key_set(api, tenant):
    company, _owner, _site = tenant
    publish(add_translations(make_office(company)))

    payload = get_offices(api)

    assert payload["count"] == 1
    assert set(payload) == {"locale", "count", "primary_key", "results"}
    row = payload["results"][0]
    assert set(row) == OFFICE_KEYS
    for forbidden in FORBIDDEN_KEYS:
        assert forbidden not in row


@pytest_urls
def test_draft_office_is_never_public(api, tenant):
    company, _owner, _site = tenant
    add_translations(make_office(company))

    assert get_offices(api)["results"] == []


@pytest_urls
def test_unpublished_office_leaves_the_catalog_immediately(api, tenant):
    company, _owner, _site = tenant
    office = publish(add_translations(make_office(company)))
    assert get_offices(api)["count"] == 1

    services_office.unpublish_office(office)

    assert get_offices(api)["count"] == 0


@pytest_urls
def test_text_comes_from_the_published_snapshot_not_the_live_table(api, tenant):
    company, _owner, _site = tenant
    office = publish(add_translations(make_office(company)))
    PublicOfficeTranslation.objects.filter(office=office, locale="tg").update(
        title="ТАҲРИРИ НАНАШРШУДА"
    )
    cache.clear()

    row = get_offices(api, "?locale=tg")["results"][0]

    assert row["title"] == "Дафтари марказӣ [tg]"


@pytest_urls
def test_locale_fallback_uses_the_site_default(api, tenant):
    company, _owner, _site = tenant
    publish(add_translations(make_office(company), locales=("tg",)))

    row = get_offices(api, "?locale=en")["results"][0]

    assert row["title"] == "Дафтари марказӣ [tg]"


@pytest_urls
def test_office_without_translation_falls_back_to_internal_name(api, tenant):
    company, _owner, _site = tenant
    office = make_office(company, name="Fallback Office")
    add_translations(office, locales=("tg",))
    publish(office)
    # Snapshot-и нашршуда мавҷуд аст, вале сатри локали дархост нест ва
    # локали пешфарз низ пас аз тоза кардани snapshot холӣ мешавад.
    office.published_snapshot = {"version": 1, "translations": {}}
    office.save(update_fields=["published_snapshot"])
    cache.clear()

    assert get_offices(api)["results"][0]["title"] == "Fallback Office"


# --- дарвозаҳои намоиш ------------------------------------------------------------
@pytest_urls
def test_show_map_false_removes_coordinates_entirely(api, tenant):
    company, _owner, _site = tenant
    office = make_office(company, show_map=False)
    publish(add_translations(office))

    row = get_offices(api)["results"][0]

    assert row["lat"] is None
    assert row["lng"] is None
    # Истиноди беруна низ координатро дар бар мегирад — он бояд ҳамроҳи он
    # нест шавад, вагарна пинҳонкунӣ бемаъно мебуд.
    assert row["map_url"] is None
    assert row["geo_uri"] is None


@pytest_urls
def test_navigation_links_use_the_published_coordinates(api, tenant):
    company, _owner, _site = tenant
    publish(add_translations(make_office(company)))

    row = get_offices(api)["results"][0]

    assert row["geo_uri"] == "geo:38.560000,68.787000"
    assert "mlat=38.560000" in row["map_url"]


@pytest_urls
def test_show_phones_false_removes_every_phone(api, tenant):
    company, _owner, _site = tenant
    publish(add_translations(make_office(company, show_phones=False)))

    assert get_offices(api)["results"][0]["phones"] == []


@pytest_urls
def test_show_emails_false_removes_every_email(api, tenant):
    company, _owner, _site = tenant
    publish(add_translations(make_office(company, show_emails=False)))

    assert get_offices(api)["results"][0]["emails"] == []


@pytest_urls
def test_show_working_hours_false_removes_the_schedule(api, tenant):
    company, _owner, _site = tenant
    publish(add_translations(make_office(company, show_working_hours=False)))

    assert get_offices(api)["results"][0]["working_hours"] == []


@pytest_urls
def test_working_hours_are_sorted_and_normalised(api, tenant):
    company, _owner, _site = tenant
    office = make_office(
        company,
        working_hours=[
            {"day": 5, "is_closed": True},
            {"day": 1, "is_closed": False, "opens": "10:00", "closes": "19:00"},
        ],
    )
    publish(add_translations(office))

    hours = get_offices(api)["results"][0]["working_hours"]

    assert [row["day"] for row in hours] == [1, 5]
    assert hours[1] == {"day": 5, "is_closed": True, "opens": "", "closes": ""}


# --- тартиб ва офиси асосӣ ---------------------------------------------------------
@pytest_urls
def test_primary_office_is_first_and_reported_by_key(api, tenant):
    company, _owner, _site = tenant
    second = make_office(company, name="Second", display_order=0)
    primary = make_office(company, name="Primary", display_order=5, is_primary=True)
    publish(add_translations(second, title="Second"))
    publish(add_translations(primary, title="Primary"))

    payload = get_offices(api)

    assert payload["results"][0]["is_primary"] is True
    assert payload["primary_key"] == payload["results"][0]["key"]
    assert payload["primary_key"] == f"office:{primary.public_id}"


@pytest_urls
def test_display_order_drives_the_list_order(api, tenant):
    company, _owner, _site = tenant
    later = make_office(company, name="B", display_order=9)
    earlier = make_office(company, name="A", display_order=1)
    publish(add_translations(later, title="B"))
    publish(add_translations(earlier, title="A"))

    keys = [row["key"] for row in get_offices(api)["results"]]

    assert keys == [f"office:{earlier.public_id}", f"office:{later.public_id}"]


# --- дарвозаҳои сайт ------------------------------------------------------------
@pytest_urls
def test_unpublished_site_hides_offices(api, tenant, settings):
    company, _owner, site = tenant
    publish(add_translations(make_office(company)))
    site.status = site.Status.DRAFT
    site.save(update_fields=["status"])

    get_offices(api, expect=404)


@pytest_urls
def test_unknown_host_returns_the_same_404(api, tenant):
    publish(add_translations(make_office(tenant[0])))

    get_offices(api, host="nobody.localhost", expect=404)


@pytest_urls
def test_unsupported_locale_is_rejected(api, tenant):
    publish(add_translations(make_office(tenant[0])))

    body = get_offices(api, "?locale=fr", expect=400)

    assert body["error"]["code"] == "locale_not_supported"


# --- изолятсияи tenant -------------------------------------------------------------
@pytest_urls
def test_offices_of_another_tenant_never_leak(api, make_company, tenant):
    company, _owner, _site = tenant
    publish(add_translations(make_office(company, name="Alpha office"), title="Alpha"))

    other, _other_owner, _m = make_company(name="Beta", slug="beta")
    make_site(other)
    publish(add_translations(make_office(other, name="Beta office"), title="Beta"))

    alpha_titles = [row["title"] for row in get_offices(api)["results"]]
    beta_titles = [row["title"] for row in get_offices(api, host="beta.localhost")["results"]]

    assert alpha_titles == ["Alpha [tg]"]
    assert beta_titles == ["Beta [tg]"]


# --- cache -------------------------------------------------------------------------
@pytest_urls
def test_publishing_a_new_office_invalidates_the_cached_payload(api, tenant):
    company, _owner, _site = tenant
    publish(add_translations(make_office(company, name="First"), title="First"))
    assert get_offices(api)["count"] == 1

    publish(add_translations(make_office(company, name="Second"), title="Second"))

    assert get_offices(api)["count"] == 2
