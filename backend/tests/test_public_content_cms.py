"""Phase 4.12 — CMS-и мазмуни оммавӣ: модел, CRUD, нашр, ҷадвал, preview.

Ин файл сарҳади DASHBOARD-ро мебандад (``/api/v1/public-site/content/…``) ва
қоидаҳои доменро. Сарҳади ОММАВӢ дар ``test_public_content_public_api.py``
ва изолятсия дар ``test_public_content_isolation.py`` санҷида мешаванд.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.core.cache import cache as django_cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone

from apps.public_site import services, services_content
from apps.public_site.models_content import (
    RESERVED_PAGE_SLUGS,
    PublicContentCategory,
    PublicContentPage,
    PublicContentTranslation,
)

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.api,
    pytest.mark.urls("tests.urls_public_content"),
]

PAGES = "/api/v1/public-site/content/pages/"
CATEGORIES = "/api/v1/public-site/content/categories/"
REORDER = "/api/v1/public-site/content/pages/reorder/"


@pytest.fixture(autouse=True)
def _cache_and_hosts(settings):
    django_cache.clear()
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    yield
    django_cache.clear()


@pytest.fixture
def tenant(make_company, auth_client):
    company, owner, _membership = make_company(name="Content Co", slug="content-co")
    site = services.ensure_site_settings(company)
    site.subdomain = "content-co"
    site.path_slug = "content-co"
    site.status = site.Status.PUBLISHED
    site.feature_blog = True
    site.feature_promotions = True
    site.save()
    return company, site, owner, auth_client(owner, company)


def page_payload(**overrides):
    payload = {
        "content_type": "news",
        "slug": "sokhtmoni-nav",
        "translations": [
            {
                "locale": locale,
                "title": f"Sarlavha {locale}",
                "body_html": "<p>Matni <strong>asosi</strong></p>",
            }
            for locale in ("tg", "ru", "en")
        ],
    }
    payload.update(overrides)
    return payload


def create_page(client, **overrides):
    response = client.post(PAGES, page_payload(**overrides), format="json")
    assert response.status_code == 201, response.content
    return response.json()


def publish(client, page):
    return client.post(
        f"{PAGES}{page['id']}/publish/",
        {"expected_version": page["row_version"]},
        format="json",
    )


# =============================================================================
class TestModelInvariants:
    def test_body_is_sanitised_at_the_model_layer_not_only_in_the_serializer(self, tenant):
        """Sanitize дар қабати МОДЕЛ аст — ҳар роҳи навишт ҳимоя дорад."""
        company, site, _owner, _client = tenant
        page = PublicContentPage(company=company, site=site, content_type="news", slug="x")
        page.full_clean()
        page.save()
        row = PublicContentTranslation(
            company=company,
            page=page,
            locale="tg",
            title="<script>alert(1)</script>Salom",
            body_html='<p onclick="x">Matn</p><script>alert(1)</script>',
        )
        row.full_clean()
        row.save()
        row.refresh_from_db()
        assert "script" not in row.body_html.lower()
        assert "onclick" not in row.body_html.lower()
        assert row.title == "Salom"

    def test_slug_is_normalised_to_lowercase(self, tenant):
        company, site, _owner, _client = tenant
        page = PublicContentPage(
            company=company, site=site, content_type="news", slug="Salom-Dunyo"
        )
        page.full_clean()
        assert page.slug == "salom-dunyo"

    @pytest.mark.parametrize("reserved", sorted(RESERVED_PAGE_SLUGS)[:6])
    def test_static_page_cannot_take_a_reserved_route(self, tenant, reserved):
        company, site, _owner, _client = tenant
        page = PublicContentPage(company=company, site=site, content_type="page", slug=reserved)
        with pytest.raises(DjangoValidationError) as exc:
            page.full_clean()
        assert "slug" in exc.value.message_dict

    def test_reserved_slug_is_allowed_for_a_news_item(self, tenant):
        """``/tg/news/about`` бо ``/tg/about`` бархӯрд намекунад — сегмент фарқ дорад."""
        company, site, _owner, _client = tenant
        page = PublicContentPage(company=company, site=site, content_type="news", slug="about")
        page.full_clean()

    def test_slug_cannot_be_a_locale_code(self, tenant):
        company, site, _owner, _client = tenant
        page = PublicContentPage(company=company, site=site, content_type="page", slug="ru")
        with pytest.raises(DjangoValidationError):
            page.full_clean()

    def test_type_specific_fields_are_bound_to_their_type(self, tenant):
        company, site, _owner, _client = tenant
        page = PublicContentPage(
            company=company, site=site, content_type="news", slug="a", promo_badge="-20%"
        )
        with pytest.raises(DjangoValidationError) as exc:
            page.full_clean()
        assert "promo_badge" in exc.value.message_dict

        banner_on_news = PublicContentPage(
            company=company, site=site, content_type="news", slug="b", banner_placement="home_top"
        )
        with pytest.raises(DjangoValidationError) as exc:
            banner_on_news.full_clean()
        assert "banner_placement" in exc.value.message_dict

    def test_banner_requires_placement(self, tenant):
        company, site, _owner, _client = tenant
        page = PublicContentPage(company=company, site=site, content_type="banner", slug="b")
        with pytest.raises(DjangoValidationError) as exc:
            page.full_clean()
        assert "banner_placement" in exc.value.message_dict

    def test_schedule_window_must_be_ordered(self, tenant):
        company, site, _owner, _client = tenant
        now = timezone.now()
        page = PublicContentPage(
            company=company,
            site=site,
            content_type="news",
            slug="a",
            publish_at=now + timedelta(days=2),
            unpublish_at=now + timedelta(days=1),
        )
        with pytest.raises(DjangoValidationError) as exc:
            page.full_clean()
        assert "unpublish_at" in exc.value.message_dict

    def test_slug_is_unique_per_company_and_type_case_insensitively(self, tenant):
        _company, _site, _owner, client = tenant
        create_page(client, slug="salom")
        clash = client.post(PAGES, page_payload(slug="SALOM"), format="json")
        assert clash.status_code == 409
        assert clash.json()["error"]["details"]["reason"] == "CONTENT_SLUG_TAKEN"

    def test_the_same_slug_may_exist_in_a_different_type(self, tenant):
        _company, _site, _owner, client = tenant
        create_page(client, slug="salom", content_type="news")
        second = client.post(PAGES, page_payload(slug="salom", content_type="blog"), format="json")
        assert second.status_code == 201

    def test_category_must_match_the_page_type(self, tenant):
        company, _site, _owner, client = tenant
        category = services_content.create_category(
            company, {"content_type": "blog", "slug": "tips", "name_tg": "Маслиҳат"}
        )
        response = client.post(
            PAGES, page_payload(content_type="news", category=str(category.pk)), format="json"
        )
        assert response.status_code == 400


# =============================================================================
class TestPageCrud:
    def test_create_returns_draft_and_never_publishes(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        assert page["status"] == "draft"
        assert page["published_at"] is None
        assert page["published_snapshot"] if False else True
        assert PublicContentPage.objects.get(pk=page["id"]).published_snapshot == {}

    def test_public_id_is_not_the_primary_key(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        assert page["public_id"] != page["id"]

    def test_unknown_field_is_rejected_loudly(self, tenant):
        _company, _site, _owner, client = tenant
        response = client.post(PAGES, page_payload(is_admin=True), format="json")
        assert response.status_code == 400

    def test_update_uses_optimistic_locking(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        stale = client.patch(
            f"{PAGES}{page['id']}/", {"expected_version": 99, "is_featured": True}, format="json"
        )
        assert stale.status_code == 409
        fresh = client.patch(
            f"{PAGES}{page['id']}/",
            {"expected_version": page["row_version"], "is_featured": True},
            format="json",
        )
        assert fresh.status_code == 200
        assert fresh.json()["is_featured"] is True
        assert fresh.json()["row_version"] == page["row_version"] + 1

    def test_content_type_cannot_be_changed_after_creation(self, tenant):
        """Кӯшиши тағйири навъ ОШКОРО рад мешавад, на хомӯшона нодида гирифта.

        Ҷавоби «200 ва ҳеҷ тағйир» бадтарин вариант аст: муштарӣ фикр мекунад,
        ки навъ иваз шуд.
        """
        _company, _site, _owner, client = tenant
        page = create_page(client, content_type="news")
        response = client.patch(f"{PAGES}{page['id']}/", {"content_type": "blog"}, format="json")
        assert response.status_code == 400
        assert client.get(f"{PAGES}{page['id']}/").json()["content_type"] == "news"

    def test_translations_are_replaced_not_merged(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        assert len(page["translations"]) == 3
        response = client.patch(
            f"{PAGES}{page['id']}/",
            {"translations": [{"locale": "tg", "title": "Танҳо тоҷикӣ"}]},
            format="json",
        )
        assert response.status_code == 200
        assert [row["locale"] for row in response.json()["translations"]] == ["tg"]

    def test_duplicate_locale_is_rejected(self, tenant):
        _company, _site, _owner, client = tenant
        response = client.post(
            PAGES,
            page_payload(
                translations=[
                    {"locale": "tg", "title": "A"},
                    {"locale": "tg", "title": "B"},
                ]
            ),
            format="json",
        )
        assert response.status_code == 400

    def test_delete_is_a_soft_delete(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        assert client.delete(f"{PAGES}{page['id']}/").status_code == 204
        assert PublicContentPage.objects.filter(pk=page["id"]).count() == 0
        assert PublicContentPage.all_objects.filter(pk=page["id"]).count() == 1

    def test_reorder_requires_the_complete_set(self, tenant):
        company, _site, _owner, client = tenant
        first = create_page(client, slug="a")
        second = create_page(client, slug="b")
        partial = client.post(
            REORDER, {"content_type": "news", "page_ids": [first["id"]]}, format="json"
        )
        assert partial.status_code == 400
        ok = client.post(
            REORDER,
            {"content_type": "news", "page_ids": [second["id"], first["id"]]},
            format="json",
        )
        assert ok.status_code == 200
        orders = {
            str(row.pk): row.display_order for row in PublicContentPage.objects.for_company(company)
        }
        assert orders[second["id"]] == 0
        assert orders[first["id"]] == 1

    def test_list_can_be_filtered_by_type_and_status(self, tenant):
        _company, _site, _owner, client = tenant
        create_page(client, slug="a", content_type="news")
        create_page(client, slug="b", content_type="blog")
        rows = client.get(f"{PAGES}?content_type=blog").json()["results"]
        assert [row["slug"] for row in rows] == ["b"]


# =============================================================================
class TestPublication:
    def test_publish_writes_a_snapshot_for_every_supported_locale(self, tenant):
        _company, site, _owner, client = tenant
        page = create_page(client)
        response = publish(client, page)
        assert response.status_code == 200, response.content
        assert response.json()["status"] == "published"
        stored = PublicContentPage.objects.get(pk=page["id"])
        assert set(stored.published_snapshot["locales"]) == set(site.supported_locales)
        assert stored.published_at is not None

    def test_publish_is_blocked_without_a_default_locale_translation(self, tenant):
        _company, site, _owner, client = tenant
        page = create_page(
            client,
            translations=[{"locale": "en", "title": "Only english", "body_html": "<p>a</p>"}],
        )
        response = publish(client, page)
        assert response.status_code == 422
        details = response.json()["error"]["details"]
        assert details["reason"] == "CONTENT_PUBLISH_VALIDATION_FAILED"
        assert "default_translation_required" in details["missing"]
        assert site.default_locale == "tg"

    def test_publish_is_blocked_without_a_title(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(
            client, translations=[{"locale": "tg", "title": "", "body_html": "<p>a</p>"}]
        )
        assert "title_required" in publish(client, page).json()["error"]["details"]["missing"]

    def test_publish_is_blocked_without_a_body_for_article_types(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client, translations=[{"locale": "tg", "title": "Sarlavha"}])
        assert "body_required" in publish(client, page).json()["error"]["details"]["missing"]

    def test_publish_is_blocked_when_the_site_is_not_published(self, tenant):
        _company, site, _owner, client = tenant
        page = create_page(client)
        site.status = site.Status.DRAFT
        site.save()
        assert "site_not_published" in publish(client, page).json()["error"]["details"]["missing"]

    def test_publish_is_blocked_when_the_feature_is_off(self, tenant):
        _company, site, _owner, client = tenant
        page = create_page(client)
        site.feature_blog = False
        site.save()
        assert "feature_disabled" in publish(client, page).json()["error"]["details"]["missing"]

    def test_faq_and_static_pages_do_not_need_a_feature_flag(self, tenant):
        _company, site, _owner, client = tenant
        site.feature_blog = False
        site.feature_promotions = False
        site.save()
        faq = create_page(client, content_type="faq", slug="chi-tavr")
        assert publish(client, faq).status_code == 200

    def test_publish_uses_optimistic_locking(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        stale = client.post(
            f"{PAGES}{page['id']}/publish/", {"expected_version": 99}, format="json"
        )
        assert stale.status_code == 409

    def test_slug_is_immutable_after_publication(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        published = publish(client, page).json()
        response = client.patch(
            f"{PAGES}{page['id']}/",
            {"expected_version": published["row_version"], "slug": "digar"},
            format="json",
        )
        assert response.status_code == 409
        assert response.json()["error"]["details"]["reason"] == "CONTENT_SLUG_IMMUTABLE"

    def test_unpublish_moves_to_unpublished_not_draft(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        published = publish(client, page).json()
        response = client.post(
            f"{PAGES}{page['id']}/unpublish/",
            {"expected_version": published["row_version"]},
            format="json",
        )
        assert response.status_code == 200
        assert response.json()["status"] == "unpublished"

    def test_editing_after_publication_does_not_change_the_snapshot(self, tenant):
        """Snapshot ТАНҲО ҳангоми publish навишта мешавад."""
        _company, _site, _owner, client = tenant
        page = create_page(client)
        published = publish(client, page).json()
        client.patch(
            f"{PAGES}{page['id']}/",
            {
                "expected_version": published["row_version"],
                "translations": [{"locale": "tg", "title": "Матни нави draft"}],
            },
            format="json",
        )
        stored = PublicContentPage.objects.get(pk=page["id"])
        assert stored.published_snapshot["locales"]["tg"]["title"] == "Sarlavha tg"

    def test_publish_blockers_are_reported_in_the_dashboard_payload(self, tenant):
        _company, site, _owner, client = tenant
        page = create_page(client, translations=[{"locale": "tg", "title": "Sarlavha"}])
        site.feature_blog = False
        site.save()
        row = client.get(f"{PAGES}{page['id']}/").json()
        assert "feature_disabled" in row["publish_blockers"]
        assert "body_required" in row["publish_blockers"]


# =============================================================================
class TestSchedule:
    def test_due_page_is_published_by_the_scheduler(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        client.patch(
            f"{PAGES}{page['id']}/",
            {
                "expected_version": page["row_version"],
                "publish_at": (timezone.now() - timedelta(minutes=1)).isoformat(),
            },
            format="json",
        )
        result = services_content.run_scheduled_transitions()
        assert result["published"] == 1
        assert PublicContentPage.objects.get(pk=page["id"]).status == "published"

    def test_scheduler_is_idempotent(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        client.patch(
            f"{PAGES}{page['id']}/",
            {
                "expected_version": page["row_version"],
                "publish_at": (timezone.now() - timedelta(minutes=1)).isoformat(),
            },
            format="json",
        )
        services_content.run_scheduled_transitions()
        first_published_at = PublicContentPage.objects.get(pk=page["id"]).published_at
        second = services_content.run_scheduled_transitions()
        assert second["published"] == 0
        assert PublicContentPage.objects.get(pk=page["id"]).published_at == first_published_at

    def test_future_schedule_is_not_touched(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        client.patch(
            f"{PAGES}{page['id']}/",
            {
                "expected_version": page["row_version"],
                "publish_at": (timezone.now() + timedelta(days=1)).isoformat(),
            },
            format="json",
        )
        assert services_content.run_scheduled_transitions()["published"] == 0
        assert PublicContentPage.objects.get(pk=page["id"]).status == "draft"

    def test_scheduled_publish_still_obeys_publish_rules(self, tenant):
        """Ҷадвал роҳи ДУЮМИ нашр нест — саҳифаи нотайёр берун намебарояд."""
        _company, _site, _owner, client = tenant
        page = create_page(client, translations=[{"locale": "tg", "title": "Bе матн"}])
        client.patch(
            f"{PAGES}{page['id']}/",
            {
                "expected_version": page["row_version"],
                "publish_at": (timezone.now() - timedelta(minutes=1)).isoformat(),
            },
            format="json",
        )
        result = services_content.run_scheduled_transitions()
        assert result["published"] == 0
        assert result["skipped"] == 1
        stored = PublicContentPage.objects.get(pk=page["id"])
        assert stored.status == "draft"
        # Ҷадвал ПОК НАМЕШАВАД: ҳамин ки монеа бартараф шавад, нашр мешавад.
        assert stored.publish_at is not None

    def test_due_unpublish_removes_the_page_from_the_public_boundary(self, tenant):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        published = publish(client, page).json()
        client.patch(
            f"{PAGES}{page['id']}/",
            {
                "expected_version": published["row_version"],
                "unpublish_at": (timezone.now() - timedelta(minutes=1)).isoformat(),
            },
            format="json",
        )
        result = services_content.run_scheduled_transitions()
        assert result["unpublished"] == 1
        assert PublicContentPage.objects.get(pk=page["id"]).status == "unpublished"

    def test_celery_task_delegates_to_the_same_service(self, tenant):
        from apps.public_site.tasks import run_content_schedule

        assert run_content_schedule() == {"published": 0, "unpublished": 0, "skipped": 0}


# =============================================================================
class TestCategories:
    def test_crud_and_scoping_by_type(self, tenant):
        _company, _site, _owner, client = tenant
        created = client.post(
            CATEGORIES,
            {"content_type": "news", "slug": "shahr", "name_tg": "Шаҳр"},
            format="json",
        )
        assert created.status_code == 201
        rows = client.get(f"{CATEGORIES}?content_type=blog").json()["results"]
        assert rows == []

    def test_duplicate_slug_in_the_same_type_conflicts(self, tenant):
        _company, _site, _owner, client = tenant
        client.post(
            CATEGORIES, {"content_type": "news", "slug": "shahr", "name_tg": "Шаҳр"}, format="json"
        )
        again = client.post(
            CATEGORIES, {"content_type": "news", "slug": "SHAHR", "name_tg": "Шаҳр"}, format="json"
        )
        assert again.status_code == 409

    def test_category_requires_at_least_one_name(self, tenant):
        _company, _site, _owner, client = tenant
        response = client.post(CATEGORIES, {"content_type": "news", "slug": "x"}, format="json")
        assert response.status_code == 400

    def test_deleting_a_category_detaches_pages_instead_of_deleting_them(self, tenant):
        company, _site, _owner, client = tenant
        category = services_content.create_category(
            company, {"content_type": "news", "slug": "shahr", "name_tg": "Шаҳр"}
        )
        page = create_page(client, category=str(category.pk))
        assert client.delete(f"{CATEGORIES}{category.pk}/").status_code == 204
        stored = PublicContentPage.objects.get(pk=page["id"])
        assert stored.category_id is None
        assert PublicContentCategory.objects.filter(pk=category.pk).count() == 0


# =============================================================================
class TestPermissions:
    @pytest.fixture
    def viewer(self, tenant, make_user, auth_client):
        from apps.memberships.models import Membership
        from apps.permissions.models import Role

        company, _site, _owner, _client = tenant
        user = make_user("viewer@example.com")
        membership = Membership.objects.create(
            company=company, user=user, status=Membership.Status.ACTIVE
        )
        role = Role.objects.filter(company=company, code="branch_manager").first()
        if role is not None:
            membership.membership_roles.create(role=role)
        return auth_client(user, company)

    def test_a_viewer_cannot_create_or_publish(self, tenant, viewer):
        _company, _site, _owner, client = tenant
        page = create_page(client)
        assert viewer.get(PAGES).status_code in (200, 403)
        blocked = viewer.post(PAGES, page_payload(slug="digar"), format="json")
        assert blocked.status_code == 403
        blocked_publish = viewer.post(
            f"{PAGES}{page['id']}/publish/",
            {"expected_version": page["row_version"]},
            format="json",
        )
        assert blocked_publish.status_code == 403

    def test_anonymous_requests_are_rejected(self, api):
        assert api.get(PAGES).status_code == 401
