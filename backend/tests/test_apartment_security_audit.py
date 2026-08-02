"""Phase 4.5 — АУДИТИ ХАСМОНА (§47, §57) барои каталоги оммавии квартираҳо.

Ин файл на «функсионалиро месанҷад», балки кӯшиш мекунад сарҳади оммавиро
ВАЙРОН кунад: маълумоти хусусиро берун кашад, изолятсияи tenant-ро гузарад,
ба ORM тазриқ кунад, cache-ро заҳролуд кунад ва token-и preview-ро дуздад.

Ҳар синф ба ЯК вектор мувофиқ аст ва вектор дар docstring-и синф номбар
шудааст. Дар се ҷо тестҳо камбудии ВОҚЕИИ ёфташударо мебанданд (регрессия):

* ``TestVector06SearchHardening`` — байти ``NUL`` дар ``search``;
* ``TestVector02NoPrivateDataLeaks::test_search_never_matches_unpublished_text``
  — ҷустуҷӯи оммавӣ матни ҳанӯз НАНАШРШУДАРО меёфт;
* ``TestVector09CacheIsolation::test_reservation_invalidates_the_catalog_cache``
  — сохтани банд cache-и каталогро бекор намекард.

Фалсафаи муқоиса: ҳар ҷо ки метавон, маҷмӯи калидҳо бо ``==`` санҷида мешавад,
на бо ``issubset``. Майдони нави тасодуфӣ бояд тестро ШИКАСТ диҳад — маҳз ин
чизест, ки allowlist-ро зинда нигоҳ медорад.
"""

from __future__ import annotations

import time
import uuid
from datetime import date
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.crm.models import CRMContact
from apps.properties import public_bulk, public_catalog, public_services
from apps.properties.models import (
    FinishingType,
    Unit,
    UnitFeatureDefinition,
    UnitFeatureValue,
    UnitPublicProfile,
    UnitPublicTranslation,
    UnitType,
    ViewType,
)
from apps.properties.public_serializers import (
    PublicApartmentCatalogCardSerializer,
    PublicApartmentFilterOptionsSerializer,
)
from apps.reservations.models import Reservation

# ЯГОНА ЧИЗЕ, ки аз файлҳои дигар гирифта мешавад — ФУНКСИЯҲОИ СОДДАИ сохтани
# маълумот. Фикстураҳо ҚАСДАН import намешаванд ва ин ҷо аз нав эълон мешаванд
# (ҳамон намунаи ``test_apartment_catalog_isolation``): аудит набояд ба
# фикстураи ҳамсоя вобаста бошад — тағйири хомӯшонаи он метавонист худи
# ҳамлаҳоро бемаъно кунад (масалан объекти нархпинҳонро аз фикстура берун
# мебурд) ва тестҳо сабз мемонданд.
from tests.test_apartment_catalog_api import (
    CATALOG,
    FORBIDDEN_KEYS,
    HOST,
    OPTIONS,
    make_building,
    make_draft_profile,
    make_file,
    make_floor,
    make_project,
    make_site,
    make_unit,
    publish_unit,
)
from tests.test_apartment_catalog_isolation import build_tenant
from tests.test_unit_public_manage import (
    make_profile as manage_make_profile,
)
from tests.test_unit_public_manage import (
    make_published_building,
    make_published_floor,
    make_published_project,
    member_with,
)
from tests.test_unit_public_manage import (
    make_site as manage_make_site,
)
from tests.test_unit_public_manage import (
    make_unit as manage_make_unit,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]

BULK_URL = "/api/v1/units/public/bulk/"


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


# --- фикстураҳои ХУДИ аудит --------------------------------------------------


@pytest.fixture
def world(make_company):
    """Як tenant-и нашршуда бо ПАНҶ квартираи гуногун.

    Маҷмӯа қасдан ҳамаи ҳолатҳои оммавиро мепӯшонад (``available``,
    ``reserved``, ``sold``, ``not_available``) ва ЯК объекти нархпинҳон
    (``105``, ``show_price=False``) дорад — маҳз ӯ ҳадафи вектори 7 аст.
    """
    company, owner, _ = make_company(name="Alpha", slug="alpha")
    make_site(company)
    project, project_profile = make_project(company, owner)
    building, building_profile = make_building(company, owner, project)
    floors = [make_floor(company, owner, building, number=number) for number in (1, 2, 3)]

    two_room = UnitType.objects.create(
        company=company, code="2k", name="Ду ҳуҷра", category=UnitType.Category.RESIDENTIAL
    )
    three_room = UnitType.objects.create(
        company=company, code="3k", name="Се ҳуҷра", category=UnitType.Category.RESIDENTIAL
    )
    balcony = UnitFeatureDefinition.objects.create(
        company=company, code="balcony", name="Балкон", is_filterable=True, is_active=True
    )
    internal = UnitFeatureDefinition.objects.create(
        company=company,
        code="internal-key",
        name="Калиди дохилӣ",
        is_filterable=False,
        is_active=True,
    )

    units = {
        "a": make_unit(
            company,
            project,
            building,
            floors[0][0],
            number="101",
            unit_type=two_room,
            rooms=2,
            bedrooms=1,
            total_area=Decimal("60.00"),
            final_price=Decimal("300000.00"),
            current_price=Decimal("300000.00"),
            finishing_type=FinishingType.FINISHED,
            orientation="north",
            view_type=ViewType.PARK,
            availability_date=date(2026, 9, 1),
        ),
        "b": make_unit(
            company,
            project,
            building,
            floors[1][0],
            number="202",
            unit_type=three_room,
            rooms=3,
            bedrooms=2,
            total_area=Decimal("90.00"),
            final_price=Decimal("600000.00"),
            current_price=Decimal("600000.00"),
            finishing_type=FinishingType.TURNKEY,
            orientation="south",
            view_type=ViewType.CITY,
            status=Unit.Status.RESERVED,
        ),
        "c": make_unit(
            company,
            project,
            building,
            floors[2][0],
            number="303",
            unit_type=two_room,
            rooms=1,
            bedrooms=1,
            total_area=Decimal("40.00"),
            final_price=Decimal("150000.00"),
            current_price=Decimal("150000.00"),
            finishing_type=FinishingType.ROUGH,
            orientation="north",
            status=Unit.Status.SOLD,
        ),
        "d": make_unit(
            company,
            project,
            building,
            floors[2][0],
            number="404",
            rooms=4,
            bedrooms=3,
            total_area=Decimal("120.00"),
            final_price=Decimal("900000.00"),
            current_price=Decimal("900000.00"),
            orientation="east",
            status=Unit.Status.BLOCKED,
        ),
        "e": make_unit(
            company,
            project,
            building,
            floors[0][0],
            number="105",
            rooms=2,
            bedrooms=1,
            total_area=Decimal("70.00"),
            final_price=Decimal("400000.00"),
            current_price=Decimal("400000.00"),
            orientation="west",
        ),
    }
    UnitFeatureValue.objects.create(
        company=company, unit=units["a"], feature=balcony, value_boolean=True
    )
    UnitFeatureValue.objects.create(
        company=company, unit=units["b"], feature=balcony, value_boolean=False
    )
    UnitFeatureValue.objects.create(
        company=company, unit=units["a"], feature=internal, value_boolean=True
    )

    profiles = {
        "a": publish_unit(units["a"], owner, title="Алфа", display_order=1),
        "b": publish_unit(units["b"], owner, title="Бета", display_order=2),
        "c": publish_unit(units["c"], owner, title="Гамма", display_order=3, is_featured=True),
        "d": publish_unit(units["d"], owner, title="Делта", display_order=4),
        "e": publish_unit(units["e"], owner, title="Эпсилон", display_order=5, show_price=False),
    }
    cache.clear()
    return {
        "company": company,
        "owner": owner,
        "project": project,
        "project_profile": project_profile,
        "building": building,
        "building_profile": building_profile,
        "floors": floors,
        "units": units,
        "profiles": profiles,
        "features": {"balcony": balcony, "internal": internal},
    }


@pytest.fixture
def duo(make_company):
    """Ду tenant-и мустақил — асоси ҳамаи ҳамлаҳои cross-tenant."""
    alpha = build_tenant(
        make_company,
        name="Alpha",
        slug="alpha",
        number="101",
        title="Алфа",
        price=Decimal("300000.00"),
        rooms=2,
        type_code="alpha-type",
        feature_code="alpha-feature",
    )
    beta = build_tenant(
        make_company,
        name="Beta",
        slug="beta",
        number="900",
        title="Бета",
        price=Decimal("777000.00"),
        rooms=3,
        type_code="beta-type",
        feature_code="beta-feature",
    )
    cache.clear()
    return alpha, beta


@pytest.fixture
def manage_world(make_company):
    """Фабрикаи tenant барои manage API (IDOR ва вуруди хатарнок)."""

    def _make(name="Alpha", slug="alpha", code="B1"):
        company, owner, _ = make_company(name=name, slug=slug)
        manage_make_site(company)
        project, _project_profile = make_published_project(company, owner, code=f"P{code}")
        building, _building_profile = make_published_building(company, owner, project, code=code)
        floor, _floor_profile = make_published_floor(company, owner, building)
        unit = manage_make_unit(company, project, building, floor)
        return {
            "company": company,
            "owner": owner,
            "project": project,
            "building": building,
            "floor": floor,
            "unit": unit,
            "profile": manage_make_profile(unit),
        }

    return _make


def get_json(api, path, query="", *, host=HOST, expect=200):
    response = api.get(f"{path}{query}", HTTP_HOST=host)
    assert response.status_code == expect, (response.status_code, response.content[:400])
    return response.json()


def raw_body(api, path, query="", *, host=HOST) -> str:
    return api.get(f"{path}{query}", HTTP_HOST=host).content.decode()


def error_of(response) -> dict:
    return response.json()["error"]


# =============================================================================
# ВЕКТОР 1 — ALLOWLIST-и БАРОБАР (муқоисаи ``==``, на ``issubset``)
# =============================================================================

#: Маҷмӯи ҚАТЪИИ калидҳои блокҳои дарунии корт.
CARD_FLOOR_KEYS = {"identifier", "label", "number"}
CARD_PARENT_KEYS = {"slug", "title"}
CARD_FEATURE_KEYS = {"code", "name", "value_type", "value"}

FILTER_OPTIONS_KEYS = {
    "projects",
    "buildings",
    "floors",
    "unit_types",
    "rooms",
    "bedrooms",
    "statuses",
    "finishing",
    "orientations",
    "view_types",
    "features",
    "price",
    "area",
    "sorts",
    "page_sizes",
    "views",
    "total",
}

#: Шакли ҳар сатри ҳар рӯйхати ``filter-options``.
FILTER_OPTION_ROW_KEYS = {
    "projects": {"slug", "title", "count"},
    "buildings": {"slug", "project", "title", "count"},
    "floors": {"identifier", "building", "number", "label", "count"},
    "unit_types": {"code", "name", "category", "count"},
    "rooms": {"value", "count"},
    "bedrooms": {"value", "count"},
    "statuses": {"value", "count"},
    "finishing": {"value", "count"},
    "orientations": {"value", "count"},
    "view_types": {"value", "count"},
    "features": {"code", "name", "value_type", "count"},
}


class TestVector01ExactAllowlist:
    """Вектор 1: маҷмӯи калидҳо АЙНАН баробар — ҳар майдони нав нокомӣ."""

    def test_card_keys_equal_the_allowlist_exactly(self, api, world):
        payload = get_json(api, CATALOG)
        assert payload["results"], "каталог бояд натиҷа диҳад"
        for card in payload["results"]:
            assert set(card) == set(public_catalog.CARD_FIELDS)

    def test_serializer_fields_equal_the_allowlist_exactly(self):
        """Serializer ва ``CARD_FIELDS`` набояд аз ҳам ҷудо шаванд.

        Санҷиши статикӣ: агар касе ба serializer майдон илова кунад ва
        ``CARD_FIELDS``-ро фаромӯш кунад (ё баръакс), ин ҷо фавран маълум
        мешавад — бе он ки ба фикстура объекти мувофиқ лозим шавад.
        """
        fields = set(PublicApartmentCatalogCardSerializer().get_fields())
        assert fields == set(public_catalog.CARD_FIELDS)

    def test_nested_card_blocks_have_exact_keys(self, api, world):
        for card in get_json(api, CATALOG)["results"]:
            if card["floor"] is not None:
                assert set(card["floor"]) == CARD_FLOOR_KEYS
            for key in ("project", "building"):
                if card[key] is not None:
                    assert set(card[key]) == CARD_PARENT_KEYS
            for feature in card["features"]:
                assert set(feature) == CARD_FEATURE_KEYS

    def test_filters_echo_keys_equal_the_contract_exactly(self, api, world):
        payload = get_json(api, CATALOG)
        assert set(payload["filters"]) == set(public_catalog.FILTER_PARAMS)

    def test_filter_options_keys_equal_the_contract_exactly(self, api, world):
        payload = get_json(api, OPTIONS)
        assert set(payload) == FILTER_OPTIONS_KEYS
        assert set(PublicApartmentFilterOptionsSerializer().get_fields()) == FILTER_OPTIONS_KEYS

    def test_every_filter_option_row_has_exact_keys(self, api, world):
        payload = get_json(api, OPTIONS)
        checked = 0
        for name, expected in FILTER_OPTION_ROW_KEYS.items():
            for row in payload[name]:
                assert set(row) == expected, (name, row)
                checked += 1
        assert checked, "фикстура бояд ҳадди ақал як варианти филтр диҳад"
        assert set(payload["price"]) == {"min", "max", "currencies", "currency_required"}
        assert set(payload["area"]) == {"min", "max"}


# =============================================================================
# ВЕКТОР 2 — ихроҷи маълумоти хусусӣ
# =============================================================================

#: Сатрҳое, ки дар маълумоти дохилӣ гузошта мешаванд ва ҲЕҶ ГОҲ набояд дар
#: ҷавоби оммавӣ пайдо шаванд.
SECRET_MARKERS = (
    "ХАРИДОРИМАХФӢ",
    "992900112233",
    "ЭЗОҲИДОХИЛӢ",
    "ТАХФИФИТАСДИҚНАШУДА",
    "САБАБИБАСТАН",
    "РАМЗИДОХИЛӢ",
    "КАДАСТР-777",
    "МАНБАИБЕРУНӢ",
)


@pytest.fixture
def loaded(world):
    """Ҳамон каталог, вале бо маълумоти ХУСУСИИ ҳақиқӣ дар ҳар кунҷ."""
    unit = world["units"]["a"]
    unit.sales_note = "ЭЗОҲИДОХИЛӢ: муштарӣ занг зад"
    unit.blocked_reason = "САБАБИБАСТАН"
    unit.price_note = "ТАХФИФИТАСДИҚНАШУДА 12%"
    unit.internal_code = "РАМЗИДОХИЛӢ"
    unit.cadastral_number = "КАДАСТР-777"
    unit.external_reference = "МАНБАИБЕРУНӢ"
    unit.save(
        update_fields=[
            "sales_note",
            "blocked_reason",
            "price_note",
            "internal_code",
            "cadastral_number",
            "external_reference",
        ]
    )
    contact = CRMContact.objects.create(
        company=world["company"],
        display_name="ХАРИДОРИМАХФӢ",
        primary_phone="992900112233",
        notes="ЭЗОҲИДОХИЛӢ",
    )
    reservation = Reservation.objects.create(
        company=world["company"],
        unit=unit,
        contact=contact,
        reservation_number="RES-SEC-1",
        status=Reservation.Status.ACTIVE,
        currency="TJS",
        hold_expires_at=timezone.now() + timezone.timedelta(days=3),
        internal_note="ЭЗОҲИДОХИЛӢ",
        assigned_to=world["owner"],
        final_price_snapshot=Decimal("123456.78"),
    )
    cache.clear()
    return {**world, "reservation": reservation, "contact": contact}


class TestVector02NoPrivateDataLeaks:
    """Вектор 2: ID-и дохилӣ, банд, таърих, эзоҳ, row_version, медиаи private."""

    def test_no_secret_marker_appears_in_the_catalog_body(self, api, loaded):
        body = raw_body(api, CATALOG)
        leaked = [marker for marker in SECRET_MARKERS if marker in body]
        assert leaked == [], leaked

    def test_no_secret_marker_appears_in_filter_options(self, api, loaded):
        body = raw_body(api, OPTIONS)
        leaked = [marker for marker in SECRET_MARKERS if marker in body]
        assert leaked == [], leaked

    def test_no_internal_identifier_value_appears_anywhere(self, api, loaded):
        body = raw_body(api, CATALOG) + raw_body(api, OPTIONS)
        for unit in loaded["units"].values():
            assert str(unit.pk) not in body
        for profile in loaded["profiles"].values():
            assert str(profile.pk) not in body
        assert str(loaded["company"].pk) not in body
        assert str(loaded["reservation"].pk) not in body
        assert str(loaded["contact"].pk) not in body
        assert str(loaded["owner"].pk) not in body

    def test_no_forbidden_key_is_present_on_any_card(self, api, loaded):
        for card in get_json(api, CATALOG)["results"]:
            assert [key for key in FORBIDDEN_KEYS if key in card] == []

    def test_reservation_only_changes_the_status_word(self, api, loaded):
        """Банд бояд ТАНҲО ба як калима таъсир расонад — на ба маълумоти он."""
        card = next(row for row in get_json(api, CATALOG)["results"] if row["number"] == "101")
        assert card["status"] == "reserved"
        assert set(card) == set(public_catalog.CARD_FIELDS)
        assert "reservation" not in card and "customer" not in card

    def test_raw_price_fields_never_reach_the_boundary(self, api, loaded):
        """Арзиши аслӣ ва тахфиф — ҳатто ҳамчун ҚИМАТ набояд бошанд."""
        unit = loaded["units"]["a"]
        unit.base_price = Decimal("111111.11")
        unit.discount_amount = Decimal("22222.22")
        unit.save(update_fields=["base_price", "discount_amount"])
        cache.clear()
        body = raw_body(api, CATALOG)
        assert "111111.11" not in body
        assert "22222.22" not in body

    def test_private_media_never_gets_a_url(self, api, loaded):
        profile = loaded["profiles"]["a"]
        profile.cover_image = make_file(
            loaded["company"], loaded["owner"], name="secret.png", private=True
        )
        profile.save(update_fields=["cover_image"])
        cache.clear()
        card = next(row for row in get_json(api, CATALOG)["results"] if row["number"] == "101")
        assert card["image"] is None

    def test_search_never_matches_unpublished_text(self, api, world):
        """РЕГРЕССИЯ (камбудии ёфташуда): ҷустуҷӯ матни нанашрро меёфт.

        Сатри профил нашршуда мемонад, вале матни он баъди нашр таҳрир
        мешавад. Корт ҳамон матни КӮҲНАи ``published_snapshot``-ро нишон
        медиҳад — пас ҷустуҷӯ низ бояд танҳо ҳамонро бинад. Вагарна меҳмон бо
        ҷустуҷӯи ҳарф ба ҳарф («а», «аб», «абв» …) метни ҳанӯз тасдиқнашударо
        пурра барқарор карда метавонист, бе он ки онро дар экран бинад.
        """
        profile = world["profiles"]["a"]
        UnitPublicTranslation.objects.filter(profile=profile).update(
            public_title="МАТНИНАНАШР", short_description="ТАВСИФИНАНАШР"
        )
        cache.clear()
        assert get_json(api, CATALOG, "?search=МАТНИНАНАШР")["count"] == 0
        assert get_json(api, CATALOG, "?search=ТАВСИФИНАНАШР")["count"] == 0
        # Матни ВОҚЕАН нашршуда бояд ҳамчунон ёфт шавад.
        assert get_json(api, CATALOG, "?search=Алфа")["count"] == 1

    def test_edited_fallback_title_does_not_reach_the_public_card(self, api, world):
        """РЕГРЕССИЯ (камбудии ёфташуда): ``public_title``-и ЗИНДА ба корт мерафт.

        Объекте, ки тарҷума надорад, сарлавҳаро аз ``public_title``-и профил
        мегирад. Дар режими оммавӣ он бояд аз ``published_snapshot`` хонда
        шавад; хондани сатри ЗИНДА маънои онро дошт, ки таҳриргар матни
        тасдиқнашударо БЕ нашр фавран ба сайти оммавӣ мебарорад — яъне худи
        дарвозаи publish давр зада мешуд.
        """
        unit = make_unit(
            world["company"],
            world["project"],
            world["building"],
            world["floors"][0][0],
            number="606",
        )
        profile = public_services.ensure_unit_profile(unit)
        profile.public_title = "САРЛАВҲАИНАШРШУДА"
        profile.save(update_fields=["public_title"])
        profile.refresh_from_db()
        profile = public_services.publish_unit(
            profile, expected_version=profile.row_version, actor=world["owner"]
        )
        cache.clear()
        card = next(
            row
            for row in get_json(api, CATALOG, "?page_size=48")["results"]
            if row["number"] == "606"
        )
        assert card["title"] == "САРЛАВҲАИНАШРШУДА"

        public_services.update_unit_profile(
            profile,
            {"expected_version": profile.row_version, "public_title": "САРЛАВҲАИНАНАШР"},
            actor=world["owner"],
        )
        cache.clear()
        assert "САРЛАВҲАИНАНАШР" not in raw_body(api, CATALOG, "?page_size=48")
        card = next(
            row
            for row in get_json(api, CATALOG, "?page_size=48")["results"]
            if row["number"] == "606"
        )
        assert card["title"] == "САРЛАВҲАИНАШРШУДА"
        assert get_json(api, CATALOG, "?search=САРЛАВҲАИНАНАШР")["count"] == 0

    def test_non_filterable_feature_never_reaches_the_card(self, api, world):
        """Хусусияти дохилӣ (``is_filterable=False``) на дар корт, на дар филтр."""
        body = raw_body(api, CATALOG) + raw_body(api, OPTIONS)
        assert "internal-key" not in body
        assert "Калиди дохилӣ" not in body

    def test_draft_profile_is_invisible_without_a_preview_token(self, api, world):
        unit = make_unit(
            world["company"],
            world["project"],
            world["building"],
            world["floors"][0][0],
            number="909",
        )
        make_draft_profile(unit, title="ЧЕРНОВИК")
        cache.clear()
        body = raw_body(api, CATALOG)
        assert "ЧЕРНОВИК" not in body
        assert "909" not in {card["number"] for card in get_json(api, CATALOG)["results"]}


# =============================================================================
# ВЕКТОР 3 — cross-tenant
# =============================================================================


class TestVector03CrossTenant:
    """Вектор 3: ҳеҷ сатр, вариант, ID ё амали tenant-и B дар доираи A."""

    def test_neither_tenant_sees_the_other_anywhere_in_the_body(self, api, duo):
        alpha, beta = duo
        for env, other in ((alpha, beta), (beta, alpha)):
            body = raw_body(api, CATALOG, host=env["host"]) + raw_body(
                api, OPTIONS, host=env["host"]
            )
            for value in (
                str(other["company"].pk),
                str(other["unit"].pk),
                str(other["profile"].pk),
                str(other["profile"].public_id),
                other["unit"].number,
                other["unit_type"].code,
                other["feature"].code,
            ):
                assert value not in body, value

    def test_foreign_identifiers_in_filters_return_nothing_not_data(self, api, duo):
        alpha, beta = duo
        for query in (
            f"?project={beta['project'].pk}",
            f"?building={beta['building'].pk}",
            f"?floor={beta['floor'].pk}",
            f"?unit_type={beta['unit_type'].code}",
        ):
            payload = get_json(api, CATALOG, query, host=alpha["host"])
            assert payload["count"] == 0, query
            assert payload["results"] == []

    def test_foreign_feature_code_is_rejected_by_the_allowlist(self, api, duo):
        alpha, beta = duo
        response = api.get(f"{CATALOG}?features={beta['feature'].code}", HTTP_HOST=alpha["host"])
        assert response.status_code == 400
        assert error_of(response)["details"]["reason"] == "APARTMENT_CATALOG_FEATURE_NOT_FILTERABLE"

    def test_filter_options_of_one_tenant_hold_only_its_own_values(self, api, duo):
        alpha, beta = duo
        options = get_json(api, OPTIONS, host=alpha["host"])
        assert [row["code"] for row in options["unit_types"]] == [alpha["unit_type"].code]
        assert [row["code"] for row in options["features"]] == [alpha["feature"].code]
        assert options["total"] == 1

    def test_bulk_rejects_foreign_unit_ids_without_confirming_them(self, api, duo, auth_client):
        alpha, beta = duo
        client = auth_client(alpha["owner"], alpha["company"])
        ghost = uuid.uuid4()
        response = client.post(
            BULK_URL,
            {"action": "publish", "mode": "commit", "unit_ids": [str(beta["unit"].pk), str(ghost)]},
            format="json",
        )
        assert response.status_code == 422
        body = response.json()
        reasons = {row["reason"] for row in body["errors"]}
        assert reasons == {"unit_not_found"}
        # ID-и бегона ва ID-и умуман мавҷуднабуда ҲАМОН ҷавобро мегиранд —
        # вагарна bulk ба скани мавҷудияти объектҳои ширкати дигар табдил меёфт.
        assert body["matched"] == 0
        assert body["changed"] == 0
        beta["profile"].refresh_from_db()
        assert beta["profile"].publication_status == UnitPublicProfile.Status.PUBLISHED

    def test_preview_token_of_one_tenant_is_useless_on_the_other(self, api, duo):
        alpha, beta = duo
        token, _ttl = public_catalog.issue_preview_token(alpha["company"], actor=alpha["owner"])
        response = api.get(f"{CATALOG}?preview_token={token}", HTTP_HOST=beta["host"])
        assert response.status_code == 401
        assert error_of(response)["code"] == "apartment_preview_invalid"


# =============================================================================
# ВЕКТОР 4 — тазриқи сортировка
# =============================================================================

SORT_ATTACKS = (
    "-price; DROP TABLE properties_unit",
    "unit__final_price",
    "unit__reservations__contact__primary_phone",
    "price_asc,price_desc",
    "-price_asc",
    "(SELECT 1)",
    "../../etc/passwd",
    "price_asc' OR '1'='1",
    "PRICE_ASC",
    "a" * 500,
)


class TestVector04SortInjection:
    """Вектор 4: ҳар қимати берун аз allowlist — хатои УСТУВОР, на 500."""

    @pytest.mark.parametrize("value", SORT_ATTACKS)
    def test_sort_outside_the_allowlist_is_a_stable_400(self, api, world, value):
        response = api.get(CATALOG, {"sort": value}, HTTP_HOST=HOST)
        assert response.status_code == 400
        body = error_of(response)
        assert body["code"] == "apartment_catalog_invalid_sort"
        assert body["details"]["reason"] == "APARTMENT_CATALOG_INVALID_SORT"
        assert body["details"]["allowed"] == list(public_catalog.SORTS)

    def test_the_table_still_exists_after_the_injection_attempt(self, api, world):
        api.get(CATALOG, {"sort": "-price; DROP TABLE properties_unit"}, HTTP_HOST=HOST)
        assert get_json(api, CATALOG)["count"] == 5

    @pytest.mark.parametrize("name", ("ordering", "order_by", "sort_by", "o"))
    def test_alternative_ordering_parameters_are_ignored_not_honoured(self, api, world, name):
        """``ordering=...`` набояд ба queryset расад — на ҳамчун филтр, на sort."""
        default = get_json(api, CATALOG)
        attacked = get_json(api, CATALOG, f"?{name}=-unit__final_price")
        assert [row["slug"] for row in attacked["results"]] == [
            row["slug"] for row in default["results"]
        ]
        assert attacked["sort"] == public_catalog.DEFAULT_SORT

    @pytest.mark.parametrize("value", ("table", "cards", "'; DROP", "GRID"))
    def test_view_outside_the_allowlist_is_a_stable_400(self, api, world, value):
        response = api.get(CATALOG, {"view": value}, HTTP_HOST=HOST)
        assert response.status_code == 400
        assert error_of(response)["details"]["reason"] == "APARTMENT_CATALOG_UNKNOWN_VALUE"


# =============================================================================
# ВЕКТОР 5 — тазриқи филтр
# =============================================================================

#: Роҳҳои ORM, ки ҳамчун НОМИ параметр фиристода мешаванд.
ORM_PARAMETER_ATTACKS = (
    "price__gt",
    "company__name",
    "unit__reservations__contact__primary_phone",
    "unit__sales_note__icontains",
    "unit__final_price__gte",
    "profile__company__slug",
    "extra",
)


class TestVector05FilterInjection:
    """Вектор 5: роҳи ORM-и дилхоҳ ва JSON-и дилхоҳ — рад."""

    @pytest.mark.parametrize("name", ORM_PARAMETER_ATTACKS)
    def test_unknown_orm_parameters_are_silently_ignored(self, api, world, name):
        """Номаълум = хомӯшона нодида (§6) — вале ҲЕҶ ГОҲ ба queryset намеравад."""
        assert name not in public_catalog.QUERY_PARAMS
        default = get_json(api, CATALOG)
        attacked = get_json(api, CATALOG, f"?{name}=1")
        assert attacked["count"] == default["count"]
        assert attacked["filters"] == default["filters"]

    def test_an_unknown_parameter_never_reaches_the_cache_key(self, api, world):
        """utm ва трекинг набояд cache-ро тақсим кунанд."""
        first = get_json(api, CATALOG, "?utm_source=a&fbclid=b")
        second = get_json(api, CATALOG, "?utm_source=c")
        assert first == second

    @pytest.mark.parametrize(
        ("name", "value", "reason"),
        (
            ("features", "unit__reservations__contact__primary_phone", None),
            ("features", '{"__proto__": 1}', None),
            ("status", "unit__final_price", "APARTMENT_CATALOG_UNKNOWN_VALUE"),
            ("status", "available) OR (1=1", "APARTMENT_CATALOG_UNKNOWN_VALUE"),
            ("finishing", "1) OR (1=1", "APARTMENT_CATALOG_UNKNOWN_VALUE"),
            ("rooms", "1;DROP TABLE x", "APARTMENT_CATALOG_NOT_A_NUMBER"),
            ("bedrooms", "unit__rooms", "APARTMENT_CATALOG_NOT_A_NUMBER"),
            ("min_price", "1 OR 1=1", "APARTMENT_CATALOG_NOT_A_NUMBER"),
            ("min_price", "NaN", "APARTMENT_CATALOG_NOT_A_NUMBER"),
            ("max_price", "Infinity", "APARTMENT_CATALOG_NOT_A_NUMBER"),
            ("min_area", "-1", "APARTMENT_CATALOG_NEGATIVE_VALUE"),
            ("max_area", "1e30", "APARTMENT_CATALOG_VALUE_TOO_LARGE"),
            ("available_from", "2026-01-01' OR '1'='1", "APARTMENT_CATALOG_NOT_A_DATE"),
            ("currency", "' OR 1=1--", "APARTMENT_CATALOG_CURRENCY_INVALID"),
        ),
    )
    def test_hostile_filter_values_are_rejected_with_a_stable_code(
        self, api, world, name, value, reason
    ):
        response = api.get(CATALOG, {name: value}, HTTP_HOST=HOST)
        assert response.status_code == 400, response.content[:300]
        body = error_of(response)
        assert body["code"] == "apartment_catalog_invalid_filter"
        assert body["details"]["field"] == name
        if reason is not None:
            assert body["details"]["reason"] == reason

    @pytest.mark.parametrize(
        "value",
        (
            "unit__project__company__name",
            "'; DROP TABLE properties_unit; --",
            "*",
        ),
    )
    def test_free_text_filters_match_nothing_instead_of_everything(self, api, world, value):
        """``unit_type``/``orientation`` allowlist надоранд — вале қимат ПАРАМЕТР аст."""
        for name in ("unit_type", "orientation"):
            payload = get_json(api, CATALOG, f"?{name}={value}")
            assert payload["count"] == 0, (name, value)

    def test_too_many_multi_values_are_rejected(self, api, world):
        value = ",".join(str(number) for number in range(public_catalog.MAX_MULTI_VALUES + 5))
        response = api.get(CATALOG, {"unit_type": value}, HTTP_HOST=HOST)
        assert response.status_code == 400
        assert error_of(response)["details"]["reason"] == "APARTMENT_CATALOG_TOO_MANY_VALUES"

    def test_inverted_ranges_are_rejected(self, api, world):
        for name, query in (
            ("min_area", "?min_area=100&max_area=10"),
            ("min_price", "?min_price=100&max_price=10"),
        ):
            response = api.get(f"{CATALOG}{query}", HTTP_HOST=HOST)
            assert response.status_code == 400
            body = error_of(response)["details"]
            assert body["field"] == name
            assert body["reason"] == "APARTMENT_CATALOG_RANGE_INVERTED"


# =============================================================================
# ВЕКТОР 6 — ҷустуҷӯи хатарнок
# =============================================================================

#: Регекси «катастрофӣ» ва аломатҳои хидматии LIKE.
SEARCH_ATTACKS = (
    "(a+)+$",
    "^(a|a)*$",
    "%",
    "_",
    "%_%",
    "\\",
    "\\%",
    "'",
    '"',
    "[",
    "*" * 50,
    "а" * 400,
)


class TestVector06SearchHardening:
    """Вектор 6: ReDoS, дарозӣ, аломатҳои LIKE ва байти ``NUL``."""

    @pytest.mark.parametrize("value", SEARCH_ATTACKS)
    def test_hostile_search_is_safe_and_fast(self, api, world, value):
        started = time.monotonic()
        response = api.get(CATALOG, {"search": value}, HTTP_HOST=HOST)
        elapsed = time.monotonic() - started
        assert response.status_code == 200, response.content[:300]
        assert elapsed < 5.0, f"ҷустуҷӯи {value!r} {elapsed:.2f}s кашид"

    def test_like_wildcards_are_escaped_not_expanded(self, api, world):
        """``%`` ва ``_`` набояд ба «ҳама сатрҳо» табдил ёбанд."""
        assert get_json(api, CATALOG)["count"] == 5
        assert get_json(api, CATALOG, "?search=%25")["count"] == 0
        assert get_json(api, CATALOG, "?search=_")["count"] == 0

    def test_search_length_is_capped(self, api, world):
        payload = get_json(api, CATALOG, f"?search={'a' * 10000}")
        assert len(payload["filters"]["search"]) == public_catalog.MAX_SEARCH_LENGTH

    def test_nul_byte_is_stripped_instead_of_reaching_the_driver(self, api, world):
        """РЕГРЕССИЯ (камбудии ёфташуда): ``%00`` то драйвери база мерасид.

        Дар PostgreSQL psycopg барои сатри дорои ``NUL`` ``ValueError``
        мепартояд — яъне ``?search=%00`` тамоми каталогро 500 мекард. Илова бар
        ин, байт ба ҷавоби ``filters`` ва ба log бармегашт.
        """
        response = api.get(f"{CATALOG}?search=%00abc", HTTP_HOST=HOST)
        assert response.status_code == 200, response.content[:300]
        body = response.json()
        assert body["filters"]["search"] == "abc"
        assert "\x00" not in response.content.decode()

    @pytest.mark.parametrize("raw", ("%01", "%07", "%1b", "%7f", "%e2%80%8b"))
    def test_control_and_format_characters_are_stripped(self, api, world, raw):
        response = api.get(f"{CATALOG}?search={raw}abc", HTTP_HOST=HOST)
        assert response.status_code == 200
        assert response.json()["filters"]["search"] == "abc"

    def test_search_still_finds_published_text(self, api, world):
        """Пас аз ҳамаи сахтгириҳо худи ҷустуҷӯ бояд КОР кунад."""
        assert get_json(api, CATALOG, "?search=Алфа")["count"] == 1
        assert get_json(api, CATALOG, "?search=Тавсифи")["count"] == 5
        assert get_json(api, CATALOG, "?search=101")["count"] == 1


# =============================================================================
# ВЕКТОР 7 — нархи пинҳон
# =============================================================================


class TestVector07HiddenPrice:
    """Вектор 7: ``show_price=False`` — на қимат, на канали ғайримустақим."""

    def test_hidden_price_card_exposes_no_money_at_all(self, api, world):
        card = next(row for row in get_json(api, CATALOG)["results"] if row["number"] == "105")
        assert card["price"] is None
        assert card["price_per_m2"] is None
        assert card["currency"] is None
        assert card["price_display"] == public_services.UNIT_PRICE_HIDDEN_KEY

    def test_the_hidden_amount_never_appears_as_a_raw_value(self, api, world):
        body = raw_body(api, CATALOG)
        assert "400000" not in body

    @pytest.mark.parametrize(
        "query",
        (
            "?min_price=0.01",
            "?min_price=399999&max_price=400001",
            "?max_price=9999999",
            "?min_price=0.01&max_price=9999999",
        ),
    )
    def test_no_price_range_ever_reveals_the_hidden_unit(self, api, world, query):
        numbers = {card["number"] for card in get_json(api, CATALOG, query)["results"]}
        assert "105" not in numbers

    def test_binary_search_over_price_gives_a_constant_answer(self, api, world):
        """Ҷустуҷӯи дуӣ бояд ҲАМЕША ҳамон ҷавобро диҳад — сифр иттилоъ.

        Агар филтри нарх ба нархи пинҳон мерасид, дар як ҷои ин пайдарпаӣ
        объект пайдо ва баъд нопадид мешуд ва ҳудуди дақиқи нарх маълум мегашт.
        """
        low, high = Decimal("0"), Decimal("1000000")
        for _ in range(20):
            middle = (low + high) / 2
            numbers = {
                card["number"] for card in get_json(api, CATALOG, f"?min_price={middle}")["results"]
            }
            assert "105" not in numbers
            high = middle

    def test_price_sort_does_not_order_hidden_units_by_their_real_price(self, api, world):
        """Дар ҳарду самт объекти нархпинҳон ОХИР меистад — тартиб нарх намедиҳад."""
        for sort in ("price_asc", "price_desc"):
            numbers = [
                card["number"] for card in get_json(api, CATALOG, f"?sort={sort}")["results"]
            ]
            assert numbers[-1] == "105", sort

    def test_price_bounds_of_filter_options_exclude_the_hidden_price(self, api, world):
        bounds = get_json(api, OPTIONS)["price"]
        assert bounds["min"] == "150000.00"
        assert bounds["max"] == "900000.00"  # 400000-и пинҳон дар ҳудуд нест

    def test_currency_filter_deviation_is_documented_not_accidental(self, api, world):
        """ФАРҚИ ҲУҶҶАТНОК (камбудии ёфташуда, БЕИСЛОҲ монд).

        ``?currency=`` ба ``unit__currency``-и ХОМ мерасад, бинобар ин объекти
        нархпинҳон низ ба натиҷа меафтад ва меҳмон валютаи онро муайян карда
        метавонад. Ин ягона вайронии инварианти filter-what-you-show аст.
        Рафтори ҳозира дар ``test_apartment_catalog_api::TestFilters::
        test_currency_filter`` сабт шудааст; ислоҳ (annotation-и тайёри
        ``catalog_currency``) қарори соҳиби қарордодро мехоҳад. Тест ҳолати
        ҲОЗИРАРО қулф мекунад, то тағйир бешунавоӣ нагузарад.
        """
        numbers = {card["number"] for card in get_json(api, CATALOG, "?currency=TJS")["results"]}
        assert "105" in numbers
        # Вале ҳатто дар ин ҳолат ҳеҷ қимати пулӣ ошкор намешавад.
        card = next(
            row
            for row in get_json(api, CATALOG, "?currency=TJS")["results"]
            if row["number"] == "105"
        )
        assert card["price"] is None and card["currency"] is None


# =============================================================================
# ВЕКТОР 8 — саҳифабандӣ
# =============================================================================


class TestVector08Pagination:
    """Вектор 8: page_size-и бениҳоят ва саҳифаи берун аз диапазон."""

    @pytest.mark.parametrize(
        "value",
        ("1000000", "9" * 40, "25", "0", "-1", "abc", "1.5", "48.0", "٤٨", "²", "⁴⁸"),
    )
    def test_page_size_outside_the_allowlist_is_a_stable_400(self, api, world, value):
        response = api.get(CATALOG, {"page_size": value}, HTTP_HOST=HOST)
        assert response.status_code == 400, response.content[:300]
        assert error_of(response)["code"] == "apartment_catalog_invalid_filter"

    @pytest.mark.parametrize("value", public_catalog.ALLOWED_PAGE_SIZES)
    def test_allowed_page_sizes_work(self, api, world, value):
        payload = get_json(api, CATALOG, f"?page_size={value}")
        assert payload["page_size"] == value

    def test_page_out_of_range_is_404_not_500(self, api, world):
        response = api.get(CATALOG, {"page": "99999"}, HTTP_HOST=HOST)
        assert response.status_code == 404
        body = error_of(response)
        assert body["code"] == "apartment_catalog_page_out_of_range"
        assert body["details"]["total_pages"] == 1

    @pytest.mark.parametrize("value", ("0", "-1", "abc", "1e5", "٣", "²"))
    def test_malformed_page_is_a_stable_400(self, api, world, value):
        response = api.get(CATALOG, {"page": value}, HTTP_HOST=HOST)
        assert response.status_code == 400
        assert error_of(response)["details"]["field"] == "page"

    @pytest.mark.parametrize("name", ("page", "page_size", "rooms", "bedrooms"))
    @pytest.mark.parametrize("value", ("²", "⁵", "①", "٤", "𝟚"))
    def test_unicode_digits_never_reach_int_and_never_cause_a_500(self, api, world, name, value):
        """РЕГРЕССИЯ (камбудии ёфташуда): ``?page=²`` -> HTTP 500.

        ``'²'.isdigit()`` дар Python ``True`` аст, вале ``int('²')``
        ``ValueError`` мепартояд. Ҷуфти ``if raw.isdigit(): int(raw)`` дар як
        endpoint-и БЕАВТОРИЗАТСИЯ ба хатои коркарднашуда мебурд: ҳар меҳмон бо
        як GET метавонист log-ро бо traceback пур кунад ва бюҷети хатогии
        мониторингро сӯзонад. Ҳоло ҳамаи чор параметр ТАНҲО рақами ASCII
        мегиранд ва ҳар чизи дигар хатои устувори 400 медиҳад.
        """
        response = api.get(CATALOG, {name: value}, HTTP_HOST=HOST)
        assert response.status_code == 400, (name, value, response.status_code)
        body = error_of(response)
        assert body["code"] == "apartment_catalog_invalid_filter"
        assert body["details"]["reason"] == "APARTMENT_CATALOG_NOT_A_NUMBER"
        assert body["details"]["field"] == name

    def test_absurdly_large_page_number_is_bounded_not_fatal(self, api, world):
        response = api.get(CATALOG, {"page": "9" * 40}, HTTP_HOST=HOST)
        # ``_text`` буриш мекунад, бинобар ин рақам маҳдуд мемонад ва натиҷа
        # ҳамеша хатои устувори домен аст, на ``OverflowError``/500.
        assert response.status_code in (400, 404)
        assert error_of(response)["code"].startswith("apartment_catalog_")


# =============================================================================
# ВЕКТОР 9 — cache
# =============================================================================


class TestVector09CacheIsolation:
    """Вектор 9: калидҳои A ва B ҳеҷ гоҳ бархӯрд накунанд; preview дар cache нест."""

    def test_cache_key_carries_the_tenant_and_both_generations(self, world):
        from apps.properties.public_cache import get_apartments_generation, get_generation

        company = world["company"]
        key = public_catalog._cache_key(company, "tg", {"sort": "featured"}, prefix="world")
        assert key.startswith(f"apt:world:{company.pk}:")
        assert f":{get_generation(company.pk)}-{get_apartments_generation(company.pk)}:" in key
        assert ":tg:" in key

    def test_alternating_tenants_never_poison_each_other(self, api, duo):
        alpha, beta = duo
        # Бе ``cache.clear()`` — маҳз ҳамин навбат бархӯрдро ошкор мекунад.
        first = get_json(api, CATALOG, host=alpha["host"])
        second = get_json(api, CATALOG, host=beta["host"])
        third = get_json(api, CATALOG, host=alpha["host"])
        fourth = get_json(api, CATALOG, host=beta["host"])
        assert [row["number"] for row in first["results"]] == ["101"]
        assert [row["number"] for row in second["results"]] == ["900"]
        assert third == first
        assert fourth == second

    def test_filter_options_cache_is_tenant_scoped_too(self, api, duo):
        alpha, beta = duo
        alpha_options = get_json(api, OPTIONS, host=alpha["host"])
        beta_options = get_json(api, OPTIONS, host=beta["host"])
        assert alpha_options["price"]["min"] != beta_options["price"]["min"]
        assert get_json(api, OPTIONS, host=alpha["host"]) == alpha_options

    def test_preview_response_never_populates_the_public_cache(self, api, world):
        """Пешнамоиш набояд ба cache-и оммавӣ ворид шавад ва аз он хонда шавад."""
        unit = make_unit(
            world["company"],
            world["project"],
            world["building"],
            world["floors"][0][0],
            number="808",
        )
        make_draft_profile(unit, title="ПЕШНАМОИШ")
        token, _ttl = public_catalog.issue_preview_token(world["company"], actor=world["owner"])
        cache.clear()

        preview = get_json(api, CATALOG, f"?preview_token={token}&page_size=48")
        assert "808" in {card["number"] for card in preview["results"]}

        public = get_json(api, CATALOG, "?page_size=48")
        assert "808" not in {card["number"] for card in public["results"]}
        assert "ПЕШНАМОИШ" not in raw_body(api, CATALOG, "?page_size=48")

    def test_preview_response_is_no_store_and_noindex(self, api, world):
        token, _ttl = public_catalog.issue_preview_token(world["company"], actor=world["owner"])
        response = api.get(f"{CATALOG}?preview_token={token}", HTTP_HOST=HOST)
        assert response.status_code == 200
        assert response["Cache-Control"] == "private, no-store, max-age=0"
        assert response["X-Robots-Tag"] == "noindex, nofollow"

    def test_reservation_invalidates_the_catalog_cache(self, api, world):
        """РЕГРЕССИЯ (камбудии ёфташуда): банд cache-и каталогро бекор намекард.

        Селектор калиди cache-ро аз generation-и БИНО месохт, дар ҳоле ки
        ``Reservation`` танҳо generation-и КВАРТИРАҲОРО зиёд мекунад. Дар
        натиҷа объекти нав бандшуда то 10 дақиқа ҳамчун «дастрас» нишон дода
        мешуд — ва ду муштарӣ метавонистанд як хонаро харанд.
        """
        first = get_json(api, CATALOG)
        assert {row["number"]: row["status"] for row in first["results"]}["101"] == "available"

        contact = CRMContact.objects.create(company=world["company"], display_name="Муштарӣ")
        Reservation.objects.create(
            company=world["company"],
            unit=world["units"]["a"],
            contact=contact,
            reservation_number="RES-INV-1",
            status=Reservation.Status.ACTIVE,
            currency="TJS",
        )
        # ҚАСДАН БЕ ``cache.clear()``.
        second = get_json(api, CATALOG)
        assert {row["number"]: row["status"] for row in second["results"]}["101"] == "reserved"

    def test_unpublish_disappears_from_the_cached_catalog_immediately(self, api, world):
        assert get_json(api, CATALOG)["count"] == 5
        profile = world["profiles"]["a"]
        public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=world["owner"]
        )
        payload = get_json(api, CATALOG)
        assert payload["count"] == 4
        assert "101" not in {card["number"] for card in payload["results"]}


# =============================================================================
# ВЕКТОР 10 — preview token
# =============================================================================


class TestVector10PreviewToken:
    """Вектор 10: token ба tenant/объект/актёр баста; дар log нест."""

    @pytest.mark.parametrize(
        "token",
        ("", "not-a-token", "a.b.c", "x" * 400, "eyJhIjoxfQ:1r:invalidsignature"),
    )
    def test_malformed_tokens_all_give_the_same_401(self, api, world, token):
        response = api.get(CATALOG, {"preview_token": token or "x"}, HTTP_HOST=HOST)
        assert response.status_code == 401
        assert error_of(response)["code"] == "apartment_preview_invalid"

    def test_token_dies_the_moment_the_permission_is_revoked(self, api, world, make_user):
        """Корманди аз кор рафта бо линки кӯҳна draft дида наметавонад."""
        viewer = make_user()
        membership = member_with(
            world["company"], viewer, ["units.public_preview"], label="preview-only"
        )
        token, _ttl = public_catalog.issue_preview_token(world["company"], actor=viewer)
        assert api.get(f"{CATALOG}?preview_token={token}", HTTP_HOST=HOST).status_code == 200

        membership.status = "suspended"
        membership.save(update_fields=["status"])
        response = api.get(f"{CATALOG}?preview_token={token}", HTTP_HOST=HOST)
        assert response.status_code == 401
        assert error_of(response)["code"] == "apartment_preview_invalid"

    def test_unit_token_is_bound_to_the_row_version(self, world):
        """Ҳар таҳрири профил token-и пешинаро ФАВРАН мекушад."""
        profile = world["profiles"]["a"]
        token, _ttl = public_bulk.issue_unit_preview_token(profile, actor=world["owner"])
        assert public_bulk.load_unit_preview(token, world["company"]).pk == profile.pk

        public_services.update_unit_profile(
            profile,
            {"expected_version": profile.row_version, "display_order": 42},
            actor=world["owner"],
        )
        with pytest.raises(err.InvalidCredentials) as info:
            public_bulk.load_unit_preview(token, world["company"])
        assert "UNIT_PREVIEW_INVALID" in str(info.value.details)

    def test_unit_token_of_one_tenant_is_useless_on_the_other(self, duo):
        alpha, beta = duo
        token, _ttl = public_bulk.issue_unit_preview_token(alpha["profile"], actor=alpha["owner"])
        with pytest.raises(err.InvalidCredentials):
            public_bulk.load_unit_preview(token, beta["company"])

    def test_no_token_material_is_ever_written_to_the_audit_log(self, world):
        token, _ttl = public_catalog.issue_preview_token(world["company"], actor=world["owner"])
        unit_token, _ = public_bulk.issue_unit_preview_token(
            world["profiles"]["a"], actor=world["owner"]
        )
        events = AuditEvent.objects.filter(action__contains="preview_token_issued")
        assert events.exists(), "факти содиршавӣ бояд сабт шавад"
        dump = "".join(str(event.__dict__) for event in events)
        for secret in (token, unit_token):
            assert secret not in dump
            # Ҳатто қисми имзои token набояд бошад.
            assert secret.rsplit(":", 1)[-1] not in dump


# =============================================================================
# ВЕКТОР 11 — XSS
# =============================================================================

XSS_PAYLOADS = (
    '<img src=x onerror="alert(1)">',
    "<script>alert(1)</script>",
    "javascript:alert(1)",
    '"><svg onload=alert(1)>',
    "</script><script>alert(1)</script>",
)


class TestVector11Xss:
    """Вектор 11: матни хатарнок дар вуруд рад, дар ҷавоб ҳамчун МАЪЛУМОТ."""

    @pytest.mark.parametrize("payload", XSS_PAYLOADS[:3])
    def test_manage_layer_rejects_dangerous_public_text(self, manage_world, auth_client, payload):
        data = manage_world()
        client = auth_client(data["owner"], data["company"])
        response = client.patch(
            f"/api/v1/units/{data['unit'].pk}/public/",
            {"expected_version": data["profile"].row_version, "public_title": payload},
            format="json",
        )
        assert response.status_code == 400
        assert error_of(response)["details"]["reason"] == "UNSAFE_PUBLIC_TEXT"

    def test_stored_markup_is_returned_as_json_data_not_as_markup(self, api, world):
        """Ҳатто агар матн бо роҳи дигар ба база афтад — ҷавоб JSON мемонад."""
        profile = world["profiles"]["a"]
        UnitPublicTranslation.objects.filter(profile=profile, locale="tg").update(
            public_title='<img src=x onerror="alert(1)">'
        )
        profile.refresh_from_db()
        public_services.publish_unit(
            profile, expected_version=profile.row_version, actor=world["owner"]
        )
        cache.clear()

        response = api.get(CATALOG, HTTP_HOST=HOST)
        assert response.status_code == 200
        assert response["Content-Type"].startswith("application/json")
        card = next(row for row in response.json()["results"] if row["number"] == "101")
        # Қимат ҳамчун САТРИ маълумот бармегардад; ҳеҷ HTML render намешавад.
        assert card["title"] == '<img src=x onerror="alert(1)">'
        assert card["image_alt"] == card["title"]

    def test_reflected_search_never_changes_the_content_type(self, api, world):
        for payload in XSS_PAYLOADS:
            response = api.get(CATALOG, {"search": payload}, HTTP_HOST=HOST)
            assert response.status_code == 200
            assert response["Content-Type"].startswith("application/json")
            assert response.json()["count"] == 0


# =============================================================================
# ВЕКТОР 12 — IDOR
# =============================================================================


class TestVector12Idor:
    """Вектор 12: объекти tenant-и дигар → 404 (конвенсияи лоиҳа), на 403."""

    @pytest.fixture
    def two(self, manage_world):
        return manage_world(name="Alpha", slug="alpha", code="B1"), manage_world(
            name="Beta", slug="beta", code="B2"
        )

    @pytest.mark.parametrize(
        ("method", "suffix", "body"),
        (
            ("get", "", None),
            ("patch", "", {"expected_version": 0, "display_order": 5}),
            ("post", "publish/", {"expected_version": 0}),
            ("post", "unpublish/", {"expected_version": 0}),
            ("post", "preview/", {}),
        ),
    )
    def test_manage_endpoints_return_404_for_a_foreign_unit(
        self, two, auth_client, method, suffix, body
    ):
        alpha, beta = two
        client = auth_client(alpha["owner"], alpha["company"])
        url = f"/api/v1/units/{beta['unit'].pk}/public/{suffix}"
        call = getattr(client, method)
        response = call(url, body, format="json") if body is not None else call(url)
        assert response.status_code == 404, (suffix, response.status_code)

    def test_a_missing_id_and_a_foreign_id_are_indistinguishable(self, two, auth_client):
        """Ҷавоби ҳарду бояд ЯКХЕЛА бошад — вагарна endpoint oracle мешавад."""
        alpha, beta = two
        client = auth_client(alpha["owner"], alpha["company"])
        foreign = client.get(f"/api/v1/units/{beta['unit'].pk}/public/")
        missing = client.get(f"/api/v1/units/{uuid.uuid4()}/public/")
        assert foreign.status_code == missing.status_code == 404
        assert error_of(foreign)["code"] == error_of(missing)["code"]

    def test_bulk_never_touches_a_foreign_unit(self, two, auth_client):
        alpha, beta = two
        client = auth_client(alpha["owner"], alpha["company"])
        before = beta["profile"].row_version
        response = client.post(
            BULK_URL,
            {
                "action": "set_features",
                "mode": "commit",
                "unit_ids": [str(beta["unit"].pk)],
                "is_featured": True,
            },
            format="json",
        )
        assert response.status_code == 422
        assert {row["reason"] for row in response.json()["errors"]} == {"unit_not_found"}
        beta["profile"].refresh_from_db()
        assert beta["profile"].row_version == before
        assert beta["profile"].is_featured is False

    def test_bulk_response_never_echoes_foreign_domain_data(self, two, auth_client):
        alpha, beta = two
        client = auth_client(alpha["owner"], alpha["company"])
        response = client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": [str(beta["unit"].pk)]},
            format="json",
        )
        body = response.content.decode()
        assert str(beta["profile"].public_id) not in body
        assert beta["profile"].public_slug not in body
        assert str(beta["company"].pk) not in body
