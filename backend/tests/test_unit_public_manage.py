"""Phase 4.5 — manage API-и профили оммавии квартира (§7-и қарордод).

Ин файл ТАНҲО қабати HTTP-ро месанҷад:

``GET|PATCH /api/v1/units/{id}/public/`` ва
``POST /api/v1/units/{id}/public/{publish,unpublish,preview}/``.

Қоидаҳои домен (mapping-и ҳолат, нарх, волидайн) дар
``test_unit_public_profile.py`` санҷида мешаванд ва ин ҷо такрор намешаванд —
ин ҷо танҳо он чиз санҷида мешавад, ки маҳз ба сарҳади API тааллуқ дорад:
иҷозат, optimistic locking, tenant isolation, шакли ҷавоб ва аудит.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.projects import public_services as project_public_services
from apps.projects.models import Project, ProjectPublicTranslation
from apps.properties import public_bulk, public_services
from apps.properties.models import (
    Building,
    BuildingPublicTranslation,
    Floor,
    FloorPublicTranslation,
    Unit,
    UnitPublicProfile,
    UnitPublicTranslation,
)
from apps.public_site import services as site_services
from apps.public_site.models import PublicSiteSettings

pytestmark = [pytest.mark.django_db, pytest.mark.api]


@pytest.fixture(autouse=True)
def _clear_cache():
    cache.clear()
    yield
    cache.clear()


# --- ёридиҳандаҳо -----------------------------------------------------------


def make_site(company):
    site = site_services.ensure_site_settings(company)
    site.subdomain = company.slug
    site.path_slug = company.slug
    site.status = PublicSiteSettings.Status.PUBLISHED
    site.is_enabled = True
    site.site_name = company.name
    site.seo_description = "Public apartments"
    site.feature_projects = True
    site.default_locale = "tg"
    site.save()
    return site


def make_file(company, owner, *, name="cover.png", content_type="image/png", private=False):
    return FileObject.objects.create(
        company=company,
        uploaded_by=owner,
        category="public-units",
        original_filename=name,
        object_key=f"companies/{company.pk}/public-units/{name}",
        bucket="test",
        content_type=content_type,
        size=128,
        status=FileObject.Status.READY,
        is_private=private,
    )


def make_published_project(company, owner, *, code="P1"):
    project = Project.objects.create(
        company=company,
        name=f"Internal {code}",
        code=code,
        slug=f"internal-{code.lower()}",
        status=Project.Status.ACTIVE,
        is_active=True,
        city="Dushanbe",
        currency="TJS",
    )
    profile = project_public_services.ensure_profile(project)
    profile.public_slug = f"project-{code.lower()}"
    profile.save()
    for locale in ("tg", "ru", "en"):
        ProjectPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=f"Лоиҳа {locale}",
            short_description=f"Short {locale}",
            full_description=f"Full {locale}",
        )
    profile = project_public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return project, profile


def make_published_building(company, owner, project, *, code="B1"):
    building = Building.objects.create(
        company=company,
        project=project,
        name=f"Internal {code}",
        code=code,
        status=Building.Status.UNDER_CONSTRUCTION,
        floors_above_ground=5,
        address="Rudaki 1",
        is_active=True,
    )
    profile = public_services.ensure_profile(building)
    profile.public_slug = f"building-{code.lower()}"
    profile.cover_image = make_file(company, owner, name=f"{code.lower()}-hero.png")
    profile.save()
    for locale in ("tg", "ru", "en"):
        BuildingPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=f"Бино {locale}",
            short_description=f"Short {locale}",
        )
    profile = public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return building, profile


def make_published_floor(company, owner, building, *, number=1):
    floor = Floor.objects.create(
        company=company,
        building=building,
        number=number,
        label=f"Internal floor {number}",
        floor_type=Floor.FloorType.RESIDENTIAL,
        is_active=True,
    )
    profile = public_services.ensure_floor_profile(floor)
    for locale in ("tg", "ru", "en"):
        FloorPublicTranslation.objects.create(
            profile=profile, locale=locale, public_label=f"Ошёна {number} {locale}"
        )
    profile = public_services.publish_floor_profile(
        profile, expected_version=profile.row_version, actor=owner
    )
    return floor, profile


def make_unit(company, project, building, floor=None, *, number="12", **kwargs):
    values = {
        "status": Unit.Status.AVAILABLE,
        "is_active": True,
        "rooms": 2,
        "total_area": Decimal("64.50"),
        "currency": "TJS",
        "price_per_m2": Decimal("9000.00"),
        "final_price": Decimal("580500.00"),
        "current_price": Decimal("580500.00"),
        "sales_note": "Муштарӣ занг зад — тахфифи 5% ваъда шуд",
        "internal_code": "INT-SECRET-1",
        "blocked_reason": "сабаби дохилӣ",
    }
    values.update(kwargs)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        floor_number=floor.number if floor is not None else None,
        number=number,
        **values,
    )


def make_profile(unit, *, title="Квартираи оммавӣ"):
    profile = public_services.ensure_unit_profile(unit)
    for locale in ("tg", "ru", "en"):
        UnitPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            public_title=f"{title} {locale}",
            short_description=f"Short {locale}",
        )
    return public_services.ensure_unit_profile(unit)


def member_with(company, user, codes, *, label="custom"):
    """Узвият бо МАҲЗ ҳамин иҷозатҳо — на камтар, на бештар.

    Template-ҳои системавӣ ё ҳамаашро медиҳанд (director) ё танҳо дидан
    (branch_manager); барои санҷиши «manage дорад, publish не» нақши фармоишии
    ширкат лозим аст.
    """
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    create_default_scope(membership, "company")
    role = Role.objects.create(
        company=company, code=f"{label}-{user.pk.hex[:8]}", name=label, is_custom=True
    )
    for code in codes:
        permission = Permission.objects.filter(code=code).first()
        assert permission is not None, f"иҷозати {code} дар реестр нест"
        RolePermission.objects.create(role=role, permission=permission)
    MembershipRole.objects.create(membership=membership, role=role)
    return membership


def member_with_role(company, user, role_code):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role_code)
    create_default_scope(membership, "company")
    return membership


def assign_to_project(company, user, project, role="engineer"):
    """Таъиноти лоиҳа — БЕ он корбари лоиҳавӣ ҳеҷ сатрро НАМЕБИНАД.

    ``UnitViewSet`` ду қабат дорад: ширкат (``TenantScopedViewSetMixin``) ВА
    лоиҳа (``ProjectScopedViewSetMixin``). Нақши фармоишии ``member_with``
    ва ``branch_manager`` ``project.view_all`` надоранд, бинобар ин доираи
    онҳо ``()`` аст ва ҳар воҳид барояшон **404** — рафтори ДУРУСТ. Тестҳои
    поён матритсаи ИҶОЗАТ-ро месанҷанд, на доираро, бинобар ин актёр бояд
    ба лоиҳаи саҳна воқеан таъин шуда бошад. Ҳамон ёридиҳанда, ки дар
    ``tests/test_finance_invoice.py`` барои 152 тест истифода мешавад.
    """
    from apps.construction.models import ConstructionRoleAssignment

    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role=role
    )


@pytest.fixture
def env(make_company):
    """Ширкати пурраи нашршуда + як квартираи тайёр барои нашр."""

    def _make(name="Alpha", slug="alpha", code="B1"):
        company, owner, _ = make_company(name=name, slug=slug)
        make_site(company)
        project, project_profile = make_published_project(company, owner, code=f"P{code}")
        building, building_profile = make_published_building(company, owner, project, code=code)
        floor, floor_profile = make_published_floor(company, owner, building)
        unit = make_unit(company, project, building, floor)
        return {
            "company": company,
            "owner": owner,
            "project": project,
            "project_profile": project_profile,
            "building": building,
            "building_profile": building_profile,
            "floor": floor,
            "floor_profile": floor_profile,
            "unit": unit,
            "profile": make_profile(unit),
        }

    return _make


def url(unit, suffix=""):
    return f"/api/v1/units/{unit.pk}/public/{suffix}"


# =============================================================================
# GET — хониши танзимот
# =============================================================================


class TestReadPublicProfile:
    def test_get_returns_the_profile_and_lazily_creates_it(self, env, auth_client):
        data = env()
        unit = make_unit(
            data["company"], data["project"], data["building"], data["floor"], number="99"
        )
        assert not UnitPublicProfile.objects.filter(unit=unit).exists()

        client = auth_client(data["owner"], data["company"])
        response = client.get(url(unit))

        assert response.status_code == 200
        body = response.json()
        assert body["publication_status"] == "draft"
        assert body["is_public"] is False
        assert UnitPublicProfile.objects.filter(unit=unit).count() == 1

    def test_response_never_leaks_internal_unit_fields(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        body = client.get(url(data["unit"])).json()
        text = str(body)
        for leaked in (
            "sales_note",
            "INT-SECRET-1",
            "blocked_reason",
            "сабаби дохилӣ",
            "тахфифи",
            "reservation",
            "price_history",
        ):
            assert leaked not in text, leaked

    def test_response_carries_the_row_version_for_optimistic_locking(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        body = client.get(url(data["unit"])).json()
        assert body["row_version"] == data["profile"].row_version
        assert body["public_status"] == "available"

    def test_view_only_membership_may_read(self, env, auth_client, make_user):
        data = env()
        watcher = make_user("watcher@example.com")
        member_with_role(data["company"], watcher, "branch_manager")
        assign_to_project(data["company"], watcher, data["project"])
        client = auth_client(watcher, data["company"])
        assert client.get(url(data["unit"])).status_code == 200

    def test_membership_without_the_view_permission_is_denied(self, env, auth_client, make_user):
        data = env()
        stranger = make_user("stranger@example.com")
        member_with_role(data["company"], stranger, "employee")
        client = auth_client(stranger, data["company"])
        response = client.get(url(data["unit"]))
        assert response.status_code == 403
        assert response.json()["error"]["details"]["required_permission"] == (
            "units.public_view_config"
        )


# =============================================================================
# PATCH — таҳрири танзимот
# =============================================================================


class TestUpdatePublicProfile:
    def test_patch_updates_and_bumps_the_version(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        before = client.get(url(data["unit"])).json()

        response = client.patch(
            url(data["unit"]),
            {
                "expected_version": before["row_version"],
                "display_order": 12,
                "show_price": False,
                "translations": [{"locale": "tg", "public_title": "Хонаи офтобӣ"}],
            },
            format="json",
        )

        assert response.status_code == 200
        body = response.json()
        assert body["display_order"] == 12
        assert body["show_price"] is False
        assert body["row_version"] == before["row_version"] + 1
        assert [row["public_title"] for row in body["translations"]] == ["Хонаи офтобӣ"]

    def test_patch_rejects_a_stale_version(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        stale = client.get(url(data["unit"])).json()["row_version"]
        client.patch(
            url(data["unit"]),
            {"expected_version": stale, "display_order": 1},
            format="json",
        )
        response = client.patch(
            url(data["unit"]),
            {"expected_version": stale, "display_order": 2},
            format="json",
        )
        assert response.status_code == 409
        assert response.json()["error"]["details"]["reason"] == "UNIT_STALE_VERSION"

    def test_patch_without_expected_version_is_rejected(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        response = client.patch(url(data["unit"]), {"display_order": 3}, format="json")
        assert response.status_code == 400

    def test_patch_rejects_an_unsupported_locale(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]
        response = client.patch(
            url(data["unit"]),
            {
                "expected_version": version,
                "translations": [{"locale": "fr", "public_title": "Appartement"}],
            },
            format="json",
        )
        assert response.status_code == 400

    def test_patch_rejects_unsafe_public_text(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]
        response = client.patch(
            url(data["unit"]),
            {"expected_version": version, "public_title": "<script>alert(1)</script>"},
            format="json",
        )
        assert response.status_code == 400
        assert response.json()["error"]["details"]["reason"] == "UNSAFE_PUBLIC_TEXT"

    def test_patch_requires_the_manage_permission(self, env, auth_client, make_user):
        data = env()
        watcher = make_user("watcher2@example.com")
        member_with_role(data["company"], watcher, "branch_manager")
        assign_to_project(data["company"], watcher, data["project"])
        client = auth_client(watcher, data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]
        response = client.patch(
            url(data["unit"]), {"expected_version": version, "display_order": 4}, format="json"
        )
        assert response.status_code == 403
        assert response.json()["error"]["details"]["required_permission"] == "units.public_manage"

    def test_changing_media_needs_the_media_permission(self, env, auth_client, make_user):
        """Матнро таҳрир кардан мумкин, вале расми оммавиро не."""
        data = env()
        editor = make_user("editor@example.com")
        member_with(
            data["company"],
            editor,
            ["units.public_view_config", "units.public_manage"],
        )
        assign_to_project(data["company"], editor, data["project"])
        client = auth_client(editor, data["company"])
        image = make_file(data["company"], data["owner"], name="ok.webp", content_type="image/webp")
        version = client.get(url(data["unit"])).json()["row_version"]

        allowed = client.patch(
            url(data["unit"]), {"expected_version": version, "display_order": 5}, format="json"
        )
        assert allowed.status_code == 200

        denied = client.patch(
            url(data["unit"]),
            {"expected_version": allowed.json()["row_version"], "cover_image": str(image.pk)},
            format="json",
        )
        assert denied.status_code == 403
        assert denied.json()["error"]["details"]["required_permission"] == (
            "units.public_media_manage"
        )

    def test_foreign_tenant_media_is_rejected(self, env, auth_client):
        data = env()
        other = env(name="Beta", slug="beta", code="B2")
        client = auth_client(data["owner"], data["company"])
        foreign = make_file(other["company"], other["owner"], name="foreign.png")
        version = client.get(url(data["unit"])).json()["row_version"]
        response = client.patch(
            url(data["unit"]),
            {"expected_version": version, "cover_image": str(foreign.pk)},
            format="json",
        )
        assert response.status_code == 400

    def test_patch_writes_an_audit_event(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]
        client.patch(
            url(data["unit"]), {"expected_version": version, "is_featured": True}, format="json"
        )
        assert AuditEvent.objects.filter(
            company=data["company"], action="units.public_profile_updated"
        ).exists()


# =============================================================================
# publish / unpublish
# =============================================================================


class TestPublishEndpoints:
    def test_publish_puts_the_unit_into_the_catalog(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]

        response = client.post(
            url(data["unit"], "publish/"), {"expected_version": version}, format="json"
        )

        assert response.status_code == 200
        body = response.json()
        assert body["publication_status"] == "published"
        assert body["is_public"] is True
        assert body["published_at"] is not None

    def test_publish_reports_every_blocker_when_the_parent_is_not_published(self, env, auth_client):
        data = env()
        public_services.unpublish_profile(
            data["building_profile"],
            expected_version=data["building_profile"].row_version,
            actor=data["owner"],
        )
        client = auth_client(data["owner"], data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]

        response = client.post(
            url(data["unit"], "publish/"), {"expected_version": version}, format="json"
        )

        assert response.status_code == 400
        details = response.json()["error"]["details"]
        assert details["reason"] == "UNIT_PUBLISH_VALIDATION_FAILED"
        assert "parent_building_not_published" in details["missing"]

    def test_publish_rejects_an_invalid_price(self, env, auth_client, make_company):
        data = env()
        Unit.objects.filter(pk=data["unit"].pk).update(
            final_price=Decimal("0.00"), current_price=None, base_price=None
        )
        client = auth_client(data["owner"], data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]

        response = client.post(
            url(data["unit"], "publish/"), {"expected_version": version}, format="json"
        )

        assert response.status_code == 400
        assert "price_invalid" in response.json()["error"]["details"]["missing"]

    def test_publish_rejects_a_stale_version(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]
        response = client.post(
            url(data["unit"], "publish/"), {"expected_version": version + 4}, format="json"
        )
        assert response.status_code == 409
        assert response.json()["error"]["details"]["reason"] == "UNIT_STALE_VERSION"

    def test_publish_requires_its_own_permission(self, env, auth_client, make_user):
        """Таҳрир кардан ҳақи нашр НАМЕДИҲАД."""
        data = env()
        editor = make_user("editor2@example.com")
        member_with(
            data["company"],
            editor,
            ["units.public_view_config", "units.public_manage"],
        )
        assign_to_project(data["company"], editor, data["project"])
        client = auth_client(editor, data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]
        response = client.post(
            url(data["unit"], "publish/"), {"expected_version": version}, format="json"
        )
        assert response.status_code == 403
        assert response.json()["error"]["details"]["required_permission"] == "units.public_publish"

    def test_unpublish_removes_the_unit_and_clears_featured(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]
        published = client.post(
            url(data["unit"], "publish/"), {"expected_version": version}, format="json"
        ).json()
        featured = client.patch(
            url(data["unit"]),
            {"expected_version": published["row_version"], "is_featured": True},
            format="json",
        ).json()

        response = client.post(
            url(data["unit"], "unpublish/"),
            {"expected_version": featured["row_version"]},
            format="json",
        )

        assert response.status_code == 200
        body = response.json()
        assert body["publication_status"] == "unpublished"
        assert body["is_public"] is False
        assert body["is_featured"] is False

    def test_publish_and_unpublish_are_audited(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        version = client.get(url(data["unit"])).json()["row_version"]
        published = client.post(
            url(data["unit"], "publish/"), {"expected_version": version}, format="json"
        ).json()
        client.post(
            url(data["unit"], "unpublish/"),
            {"expected_version": published["row_version"]},
            format="json",
        )
        actions = set(
            AuditEvent.objects.filter(company=data["company"]).values_list("action", flat=True)
        )
        assert "units.public_profile_published" in actions
        assert "units.public_profile_unpublished" in actions


# =============================================================================
# preview
# =============================================================================


class TestPreviewEndpoint:
    def test_preview_returns_a_signed_token_and_a_catalog_url(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        response = client.post(url(data["unit"], "preview/"), {}, format="json")

        assert response.status_code == 200
        body = response.json()
        assert body["expires_in"] == public_services.PREVIEW_MAX_AGE_SECONDS
        assert body["url"].startswith(f"/c/{data['company'].slug}/tg/apartments?preview_token=")
        assert body["token"] in body["url"]

    def test_preview_token_resolves_back_to_the_same_profile(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        token = client.post(url(data["unit"], "preview/"), {}, format="json").json()["token"]
        loaded = public_bulk.load_unit_preview(token, data["company"])
        assert loaded.pk == data["profile"].pk

    def test_editing_the_profile_invalidates_an_earlier_token(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        token = client.post(url(data["unit"], "preview/"), {}, format="json").json()["token"]
        version = client.get(url(data["unit"])).json()["row_version"]
        client.patch(
            url(data["unit"]), {"expected_version": version, "display_order": 9}, format="json"
        )
        with pytest.raises(err.InvalidCredentials) as caught:
            public_bulk.load_unit_preview(token, data["company"])
        assert caught.value.details["reason"] == "UNIT_PREVIEW_INVALID"

    def test_a_token_of_one_tenant_is_useless_in_another(self, env, auth_client):
        data = env()
        other = env(name="Beta", slug="beta", code="B2")
        client = auth_client(data["owner"], data["company"])
        token = client.post(url(data["unit"], "preview/"), {}, format="json").json()["token"]
        with pytest.raises(err.InvalidCredentials):
            public_bulk.load_unit_preview(token, other["company"])

    def test_a_tampered_token_is_rejected(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        token = client.post(url(data["unit"], "preview/"), {}, format="json").json()["token"]
        with pytest.raises(err.InvalidCredentials):
            public_bulk.load_unit_preview(f"{token}x", data["company"])

    def test_token_is_useless_after_the_permission_is_revoked(self, env, auth_client, make_user):
        data = env()
        previewer = make_user("previewer@example.com")
        membership = member_with(
            data["company"],
            previewer,
            ["units.public_view_config", "units.public_preview"],
        )
        assign_to_project(data["company"], previewer, data["project"])
        client = auth_client(previewer, data["company"])
        token = client.post(url(data["unit"], "preview/"), {}, format="json").json()["token"]
        assert public_bulk.load_unit_preview(token, data["company"]).pk == data["profile"].pk

        MembershipRole.objects.filter(membership=membership).delete()
        with pytest.raises(err.InvalidCredentials):
            public_bulk.load_unit_preview(token, data["company"])

    def test_preview_requires_its_own_permission(self, env, auth_client, make_user):
        data = env()
        watcher = make_user("watcher3@example.com")
        member_with_role(data["company"], watcher, "branch_manager")
        client = auth_client(watcher, data["company"])
        response = client.post(url(data["unit"], "preview/"), {}, format="json")
        assert response.status_code == 403
        assert response.json()["error"]["details"]["required_permission"] == "units.public_preview"

    def test_issuing_a_token_is_audited_without_the_token_value(self, env, auth_client):
        data = env()
        client = auth_client(data["owner"], data["company"])
        token = client.post(url(data["unit"], "preview/"), {}, format="json").json()["token"]
        events = AuditEvent.objects.filter(
            company=data["company"], action="units.public_preview_token_issued"
        )
        assert events.exists()
        for event in events:
            assert token not in str(event.new_values)
            assert token not in str(event.metadata)
            assert token not in event.entity_label


# =============================================================================
# Tenant isolation (IDOR)
# =============================================================================


class TestTenantIsolation:
    @pytest.mark.parametrize(
        ("suffix", "method"),
        [
            ("", "get"),
            ("", "patch"),
            ("publish/", "post"),
            ("unpublish/", "post"),
            ("preview/", "post"),
        ],
    )
    def test_another_tenants_unit_is_always_404(self, env, auth_client, suffix, method):
        alpha = env(name="Alpha", slug="alpha", code="B1")
        beta = env(name="Beta", slug="beta", code="B2")
        client = auth_client(alpha["owner"], alpha["company"])

        response = getattr(client, method)(
            url(beta["unit"], suffix), {"expected_version": 0}, format="json"
        )

        assert response.status_code == 404

    def test_publishing_in_one_tenant_does_not_touch_another(self, env, auth_client):
        alpha = env(name="Alpha", slug="alpha", code="B1")
        beta = env(name="Beta", slug="beta", code="B2")
        client = auth_client(alpha["owner"], alpha["company"])
        version = client.get(url(alpha["unit"])).json()["row_version"]
        client.post(url(alpha["unit"], "publish/"), {"expected_version": version}, format="json")

        beta_profile = UnitPublicProfile.objects.get(unit=beta["unit"])
        assert beta_profile.publication_status == UnitPublicProfile.Status.DRAFT
        assert beta_profile.is_public is False
