"""Phase 4.6 — сарҳади оммавии ``GET /api/public/v1/apartments/{slug}/``.

Ин файл шакли ҷавоб, сиёсати намоиш (``show_*``), медиа, брошюра, изолятсияи
tenant, cache ва preview-ро мебандад. Домени slug дар
``test_apartment_detail_slug.py``, квартираҳои монанд дар
``test_apartment_detail_similar.py``.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache
from rest_framework.test import APIRequestFactory

from apps.common import exceptions as err
from apps.properties import public_catalog, public_detail, public_services
from apps.properties.models import Unit, UnitMedia, UnitPublicProfile
from apps.properties.public_serializers_detail import PublicApartmentDetailSerializer
from apps.properties.public_views_detail import PublicApartmentDetailView

from .test_apartment_detail_support import (
    FORBIDDEN_KEYS,
    add_brochure,
    add_media,
    build_apartment,
    build_tenant,
    make_unit,
    publish_unit,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]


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


def payload_of(env, *, locale="tg", slug=None, preview_token=None):
    return public_detail.apartment_detail_payload(
        env["company"],
        locale,
        slug=slug if slug is not None else env["profile"].public_slug,
        preview_token=preview_token,
    )


def get_view(env, *, slug=None, locale="tg", token=None, host=None):
    """Endpoint-и воқеӣ тавассути ``APIRequestFactory``.

    Роҳи URL дар ``urls_public.py`` васл мешавад (файли муштарак — гузориш дар
    ``needs``), бинобар ин view ин ҷо мустақим даъват мешавад: тест набояд ба
    тартиби васлкунии orchestrator вобаста бошад.
    """
    query = {"locale": locale}
    if token:
        query["preview_token"] = token
    request = APIRequestFactory().get(
        "/api/public/v1/apartments/x/",
        query,
        HTTP_HOST=host or f"{env['company'].slug}.localhost",
    )
    return PublicApartmentDetailView.as_view()(
        request, slug=slug if slug is not None else env["profile"].public_slug
    )


class TestShape:
    def test_keys_match_the_allowlist_exactly(self, apartment):
        """Маҷмӯи калидҳо БАРОБАР аст, на «зермаҷмӯа» — майдони нав хомӯшона
        ба сарҳади оммавӣ намебарояд."""
        payload = payload_of(apartment)
        assert set(payload) == set(public_detail.DETAIL_FIELDS)

    def test_serializer_keys_match_the_payload(self, apartment):
        data = PublicApartmentDetailSerializer(payload_of(apartment)).data
        assert set(data) == set(public_detail.DETAIL_FIELDS)

    def test_no_internal_key_anywhere_in_the_response(self, apartment):
        data = PublicApartmentDetailSerializer(payload_of(apartment)).data

        seen: list[str] = []

        def walk(node):
            if isinstance(node, dict):
                for key, value in node.items():
                    seen.append(key)
                    walk(value)
            elif isinstance(node, (list, tuple)):
                for item in node:
                    walk(item)

        walk(data)
        assert not [key for key in seen if key in FORBIDDEN_KEYS]

    def test_money_is_a_decimal_string(self, apartment):
        payload = payload_of(apartment)
        assert payload["price"] == "300000.00"
        assert payload["price_per_m2"] == "5000.00"
        assert isinstance(payload["price"], str)
        assert isinstance(payload["total_area"], str)

    def test_parent_summaries_come_from_published_snapshots(self, apartment):
        payload = payload_of(apartment)
        assert payload["project"]["title"] == "Лоиҳа P1 tg"
        assert payload["project"]["summary"] == "Хулосаи лоиҳа tg"
        assert payload["building"]["summary"] == "Хулосаи бино tg"
        assert payload["floor"]["number"] == 1

    def test_breadcrumbs_end_with_the_apartment(self, apartment):
        payload = payload_of(apartment)
        assert payload["breadcrumbs"][-1]["path"] == "/tg/apartments/apt-101"
        assert payload["breadcrumbs"][0]["path"].startswith("/tg/projects/")

    def test_locale_switches_the_text(self, apartment):
        assert payload_of(apartment, locale="ru")["title"] == "Квартираи 101 ru"

    def test_seo_is_indexable_for_a_published_apartment(self, apartment):
        seo = payload_of(apartment)["seo"]
        assert seo["robots"] == "index,follow"
        assert seo["canonical_path"] == "/tg/apartments/apt-101"


class TestVisibilityPolicy:
    def test_hidden_price_returns_null_and_an_i18n_key(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], env["floors"][0][0])
        profile = publish_unit(unit, env["owner"], slug="hidden-price", show_price=False)
        payload = payload_of({**env, "profile": profile})
        assert payload["price"] is None
        assert payload["price_per_m2"] is None
        assert payload["currency"] is None
        assert payload["price_display"] == public_services.UNIT_PRICE_HIDDEN_KEY

    def test_hidden_area_returns_null_for_every_area(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], env["floors"][0][0])
        profile = publish_unit(unit, env["owner"], slug="hidden-area", show_area=False)
        payload = payload_of({**env, "profile": profile})
        assert payload["total_area"] is None
        assert payload["living_area"] is None
        assert payload["kitchen_area"] is None
        assert payload["balcony_area"] is None
        assert payload["terrace_area"] is None

    def test_hidden_number_status_and_parents(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], env["floors"][0][0])
        profile = publish_unit(
            unit,
            env["owner"],
            slug="hidden-blocks",
            show_unit_number=False,
            show_status=False,
            show_project=False,
            show_building=False,
            show_floor=False,
        )
        payload = payload_of({**env, "profile": profile})
        assert payload["number"] is None
        assert payload["status"] is None
        assert payload["project"] is None
        assert payload["building"] is None
        assert payload["floor"] is None

    def test_reserved_unit_reports_the_reserved_status(self, apartment):
        Unit.objects.filter(pk=apartment["unit"].pk).update(status=Unit.Status.RESERVED)
        assert payload_of(apartment)["status"] == "reserved"

    def test_features_are_empty_when_hidden(self, apartment):
        UnitPublicProfile.objects.filter(pk=apartment["profile"].pk).update(show_features=False)
        assert payload_of(apartment)["features"] == []


class TestMedia:
    def test_cover_is_the_first_gallery_item(self, apartment):
        gallery = payload_of(apartment)["gallery"]
        assert gallery[0]["kind"] == "cover"
        assert set(gallery[0]) == set(public_detail.GALLERY_FIELDS)

    def test_public_media_joins_the_gallery(self, apartment):
        add_media(
            apartment["company"],
            apartment["owner"],
            apartment["unit"],
            name="photo-1.png",
            title="Меҳмонхона",
        )
        gallery = payload_of(apartment)["gallery"]
        assert [row["alt"] for row in gallery if row["kind"] == "photo"] == ["Меҳмонхона"]

    def test_private_media_never_reaches_the_gallery(self, apartment):
        add_media(
            apartment["company"],
            apartment["owner"],
            apartment["unit"],
            name="secret.png",
            private=True,
        )
        assert [row["kind"] for row in payload_of(apartment)["gallery"]] == ["cover"]

    def test_non_image_media_never_reaches_the_gallery(self, apartment):
        add_media(
            apartment["company"],
            apartment["owner"],
            apartment["unit"],
            name="clip.mp4",
            kind=UnitMedia.Kind.VIDEO,
            content_type="video/mp4",
        )
        assert [row["kind"] for row in payload_of(apartment)["gallery"]] == ["cover"]

    def test_gallery_is_capped(self, apartment):
        for index in range(public_detail.GALLERY_MAX_ITEMS + 5):
            add_media(
                apartment["company"],
                apartment["owner"],
                apartment["unit"],
                name=f"photo-{index}.png",
                sort_order=index,
            )
        assert len(payload_of(apartment)["gallery"]) == public_detail.GALLERY_MAX_ITEMS

    def test_floor_plan_uses_the_profile_image(self, apartment):
        plan = payload_of(apartment)["floor_plan"]
        assert plan["available"] is True
        assert plan["url"]

    def test_floor_plan_falls_back_to_unit_media(self, apartment):
        UnitPublicProfile.objects.filter(pk=apartment["profile"].pk).update(floor_plan_image=None)
        add_media(
            apartment["company"],
            apartment["owner"],
            apartment["unit"],
            kind=UnitMedia.Kind.FLOORPLAN,
            name="plan.png",
            title="Нақша",
        )
        plan = payload_of(apartment)["floor_plan"]
        assert plan["available"] is True
        assert plan["alt"] == "Нақша"

    def test_missing_floor_plan_is_reported_as_unavailable(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], env["floors"][0][0])
        profile = publish_unit(unit, env["owner"], slug="no-plan")
        plan = payload_of({**env, "profile": profile})["floor_plan"]
        assert plan == {"url": None, "alt": "Квартира tg", "available": False}


class TestBrochure:
    def test_public_building_brochure_is_exposed(self, apartment):
        add_brochure(apartment["company"], apartment["owner"], apartment["building_profile"])
        brochure = payload_of(apartment)["brochure"]
        assert brochure["title"] == "Брошюра"
        assert brochure["content_type"] == "application/pdf"

    def test_private_brochure_is_not_exposed(self, apartment):
        add_brochure(
            apartment["company"],
            apartment["owner"],
            apartment["building_profile"],
            is_public=False,
        )
        assert payload_of(apartment)["brochure"] is None

    def test_brochure_respects_the_building_document_switch(self, apartment):
        add_brochure(apartment["company"], apartment["owner"], apartment["building_profile"])
        profile = apartment["building_profile"]
        profile.show_documents = False
        profile.save(update_fields=["show_documents"])
        assert payload_of(apartment)["brochure"] is None

    def test_missing_brochure_is_null(self, apartment):
        assert payload_of(apartment)["brochure"] is None


class TestAccessRules:
    def test_unknown_slug_is_not_found(self, apartment):
        with pytest.raises(err.NotFound):
            payload_of(apartment, slug="nope")

    def test_draft_apartment_is_not_found(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], env["floors"][0][0])
        profile = public_services.ensure_unit_profile(unit)
        with pytest.raises(err.NotFound):
            payload_of({**env, "profile": profile})

    def test_unpublished_apartment_is_not_found(self, apartment):
        public_services.unpublish_unit(
            apartment["profile"],
            expected_version=apartment["profile"].row_version,
            actor=apartment["owner"],
        )
        with pytest.raises(err.NotFound):
            payload_of(apartment)

    def test_unpublished_parent_building_hides_the_apartment(self, apartment):
        public_services.unpublish_profile(
            apartment["building_profile"],
            expected_version=apartment["building_profile"].row_version,
            actor=apartment["owner"],
        )
        with pytest.raises(err.NotFound):
            payload_of(apartment)

    def test_archived_unit_status_hides_the_apartment(self, apartment):
        Unit.objects.filter(pk=apartment["unit"].pk).update(status=Unit.Status.ARCHIVED)
        with pytest.raises(err.NotFound):
            payload_of(apartment)

    def test_zero_price_removes_the_apartment_from_the_catalog(self, apartment):
        Unit.objects.filter(pk=apartment["unit"].pk).update(
            final_price=Decimal("0.00"), current_price=Decimal("0.00"), base_price=None
        )
        with pytest.raises(err.NotFound):
            payload_of(apartment)

    def test_slug_of_another_tenant_is_not_found(self, apartment, tenant):
        other = tenant(name="Beta", slug="beta")
        unit = make_unit(
            other["company"], other["project"], other["building"], other["floors"][0][0]
        )
        publish_unit(unit, other["owner"], slug="beta-only")
        with pytest.raises(err.NotFound):
            payload_of(apartment, slug="beta-only")

    def test_error_code_is_apartment_not_public(self, apartment):
        with pytest.raises(err.NotFound) as excinfo:
            payload_of(apartment, slug="missing")
        assert excinfo.value.details["reason"] == "APARTMENT_NOT_PUBLIC"


class TestHttpView:
    def test_published_apartment_returns_200(self, apartment):
        response = get_view(apartment)
        assert response.status_code == 200
        assert response.data["slug"] == "apt-101"

    def test_response_carries_an_etag(self, apartment):
        assert get_view(apartment).headers["ETag"]

    def test_unknown_slug_returns_404(self, apartment):
        assert get_view(apartment, slug="missing").status_code == 404

    def test_feature_flag_off_returns_404(self, tenant):
        env = tenant(name="Gamma", slug="gamma", apartments=False)
        unit = make_unit(env["company"], env["project"], env["building"], env["floors"][0][0])
        profile = publish_unit(unit, env["owner"], slug="gamma-apt")
        assert get_view({**env, "profile": profile}).status_code == 404

    def test_invalid_preview_token_returns_401(self, apartment):
        assert get_view(apartment, token="not-a-token").status_code == 401


class TestPreview:
    def test_preview_shows_a_draft_apartment(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], env["floors"][0][0])
        profile = public_services.ensure_unit_profile(unit)
        profile.public_slug = "draft-apt"
        profile.public_title = "Draft title"
        profile.save()
        token, _ = public_catalog.issue_preview_token(env["company"], actor=env["owner"])
        payload = payload_of({**env, "profile": profile}, preview_token=token)
        assert payload["slug"] == "draft-apt"
        assert payload["seo"]["robots"] == "noindex,nofollow"

    def test_preview_response_is_never_stored(self, tenant):
        env = tenant()
        unit = make_unit(env["company"], env["project"], env["building"], env["floors"][0][0])
        profile = public_services.ensure_unit_profile(unit)
        profile.public_slug = "draft-apt-2"
        profile.public_title = "Draft"
        profile.save()
        token, _ = public_catalog.issue_preview_token(env["company"], actor=env["owner"])
        response = get_view({**env, "profile": profile}, slug="draft-apt-2", token=token)
        assert response.status_code == 200
        assert response.headers["Cache-Control"] == "private, no-store, max-age=0"
        assert response.headers["X-Robots-Tag"] == "noindex, nofollow"

    def test_preview_token_of_another_tenant_is_rejected(self, apartment, tenant):
        other = tenant(name="Delta", slug="delta")
        token, _ = public_catalog.issue_preview_token(other["company"], actor=other["owner"])
        with pytest.raises(err.InvalidCredentials):
            payload_of(apartment, preview_token=token)


class TestCache:
    def test_second_read_comes_from_the_cache(self, apartment, django_assert_num_queries):
        """HIT-и cache МАҲЗ як query мехӯрад, на сифр.

        ``PublicSiteSettings`` пеш аз санҷиши cache хонда мешавад, зеро
        ``default_locale`` ба худи калиди ҷавоб таъсир мерасонад. Рақам собит
        аст (ба шумораи сатр вобаста нест) ва БАРОБАР санҷида мешавад — ҳар
        query-и нав фавран сурх мешавад.
        """
        first = payload_of(apartment)
        with django_assert_num_queries(1):
            second = payload_of(apartment)
        assert second == first

    def test_price_change_invalidates_the_cache(self, apartment):
        assert payload_of(apartment)["price"] == "300000.00"
        unit = apartment["unit"]
        unit.final_price = Decimal("250000.00")
        unit.current_price = Decimal("250000.00")
        unit.save()
        assert payload_of(apartment)["price"] == "250000.00"

    def test_preview_never_reads_the_public_cache(self, apartment):
        payload_of(apartment)
        token, _ = public_catalog.issue_preview_token(
            apartment["company"], actor=apartment["owner"]
        )
        profile = apartment["profile"]
        profile.public_title = "Draft only"
        profile.save()
        preview = payload_of(apartment, preview_token=token)
        assert preview["seo"]["robots"] == "noindex,nofollow"


class TestSitemap:
    def test_published_slugs_only_contain_catalog_rows(self, apartment):
        assert public_detail.published_slugs(apartment["company"]) == ["apt-101"]

    def test_unpublished_apartment_leaves_the_sitemap(self, apartment):
        public_services.unpublish_unit(
            apartment["profile"],
            expected_version=apartment["profile"].row_version,
            actor=apartment["owner"],
        )
        assert public_detail.published_slugs(apartment["company"]) == []

    def test_sitemap_entries_include_the_detail_route(self, apartment):
        from apps.public_site.sitemap import build_sitemap_entries

        entries = build_sitemap_entries(apartment["site"])
        detail = [row for row in entries if row["route"] == "apartment_detail"]
        assert detail
        assert {row["path"] for row in detail} >= {"/tg/apartments/apt-101"}
        for row in detail:
            assert len(row["alternates"]) == len(apartment["site"].supported_locales)
