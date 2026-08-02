"""Phase 4.6 — блоки «квартираҳои монанд»: доира, маҳдудият, детерминизм ва
изолятсияи tenant."""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache

from apps.properties import public_detail, public_services
from apps.properties.models import Unit, UnitPublicProfile

from .test_apartment_detail_support import (
    build_apartment,
    build_tenant,
    make_unit,
    publish_unit,
)

pytestmark = [pytest.mark.django_db]


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def tenant(make_company):
    def _make(name="Alpha", slug="alpha", *, apartments=True):
        return build_tenant(make_company, name, slug, apartments=apartments)

    return _make


@pytest.fixture
def apartment(tenant):
    return build_apartment(tenant)


def add_sibling(env, *, number, slug, **kwargs):
    unit = make_unit(
        env["company"],
        env["project"],
        env["building"],
        env["floors"][0][0],
        number=number,
        unit_type=env["unit_type"],
        **kwargs,
    )
    return unit, publish_unit(unit, env["owner"], title=f"Квартира {number}", slug=slug)


def similar_slugs(env):
    return [
        row["slug"]
        for row in public_detail.apartment_detail_payload(
            env["company"], "tg", slug=env["profile"].public_slug
        )["similar"]
    ]


class TestScope:
    def test_the_apartment_itself_is_excluded(self, apartment):
        add_sibling(apartment, number="102", slug="apt-102")
        assert "apt-101" not in similar_slugs(apartment)

    def test_a_sibling_of_the_same_building_is_included(self, apartment):
        add_sibling(apartment, number="102", slug="apt-102")
        assert similar_slugs(apartment) == ["apt-102"]

    def test_result_is_capped(self, apartment):
        for index in range(public_detail.SIMILAR_LIMIT + 3):
            add_sibling(apartment, number=f"20{index}", slug=f"apt-20{index}")
        assert len(similar_slugs(apartment)) == public_detail.SIMILAR_LIMIT

    def test_a_far_price_is_excluded(self, apartment):
        add_sibling(
            apartment,
            number="900",
            slug="apt-900",
            final_price=Decimal("2000000.00"),
            current_price=Decimal("2000000.00"),
        )
        assert similar_slugs(apartment) == []

    def test_a_different_shape_is_excluded(self, apartment):
        other_type = apartment["unit_type"].__class__.objects.create(
            company=apartment["company"],
            code="5k",
            name="Панҷ ҳуҷра",
            category=apartment["unit_type"].category,
        )
        unit = make_unit(
            apartment["company"],
            apartment["project"],
            apartment["building"],
            apartment["floors"][0][0],
            number="501",
            rooms=5,
            unit_type=other_type,
        )
        publish_unit(unit, apartment["owner"], slug="apt-501")
        assert similar_slugs(apartment) == []

    def test_an_unpublished_sibling_never_appears(self, apartment):
        unit, profile = add_sibling(apartment, number="102", slug="apt-102")
        public_services.unpublish_unit(
            profile, expected_version=profile.row_version, actor=apartment["owner"]
        )
        assert similar_slugs(apartment) == []

    def test_a_sold_sibling_still_appears(self, apartment):
        unit, _ = add_sibling(apartment, number="102", slug="apt-102")
        Unit.objects.filter(pk=unit.pk).update(status=Unit.Status.SOLD)
        assert similar_slugs(apartment) == ["apt-102"]

    def test_another_tenant_never_appears(self, apartment, tenant):
        other = tenant(name="Beta", slug="beta")
        unit = make_unit(
            other["company"], other["project"], other["building"], other["floors"][0][0]
        )
        publish_unit(unit, other["owner"], slug="beta-apt")
        assert similar_slugs(apartment) == []


class TestDeterminism:
    def test_featured_comes_first(self, apartment):
        add_sibling(apartment, number="102", slug="apt-102")
        _, featured = add_sibling(apartment, number="103", slug="apt-103")
        UnitPublicProfile.objects.filter(pk=featured.pk).update(is_featured=True)
        assert similar_slugs(apartment)[0] == "apt-103"

    def test_order_is_stable_between_calls(self, apartment):
        for index in range(3):
            add_sibling(apartment, number=f"30{index}", slug=f"apt-30{index}")
        first = similar_slugs(apartment)
        assert first == similar_slugs(apartment)

    def test_similar_cards_use_the_catalog_card_shape(self, apartment):
        add_sibling(apartment, number="102", slug="apt-102")
        card = public_detail.apartment_detail_payload(apartment["company"], "tg", slug="apt-101")[
            "similar"
        ][0]
        assert set(card) == set(public_detail.public_catalog.CARD_FIELDS)


class TestPricePolicy:
    def test_hidden_price_does_not_narrow_the_range(self, apartment):
        """Квартираи нархпинҳон ба ҳар ҳол монанд ҳисоб мешавад.

        Вагарна набудани он дар рӯйхат худаш сигнал мешуд, ки нархи он берун
        аз диапазони ±35% аст — яъне филтр канали ошкоршавӣ мегашт.
        """
        _, sibling = add_sibling(
            apartment,
            number="102",
            slug="apt-102",
            final_price=Decimal("9000000.00"),
            current_price=Decimal("9000000.00"),
        )
        UnitPublicProfile.objects.filter(pk=sibling.pk).update(show_price=False)
        assert similar_slugs(apartment) == ["apt-102"]

    def test_a_different_currency_is_excluded(self, apartment):
        add_sibling(apartment, number="102", slug="apt-102", currency="USD")
        assert similar_slugs(apartment) == []
