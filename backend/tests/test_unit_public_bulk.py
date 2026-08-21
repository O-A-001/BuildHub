"""Phase 4.5 — амалиёти ГУРӮҲИИ каталоги квартираҳо (§7-и қарордод).

Панҷ амал (``publish``, ``unpublish``, ``set_visibility``, ``set_features``,
``clear_featured``) ва панҷ кафолати сахт:

1. **Preview ҳеҷ чиз наменависад** ва шумораи дақиқи «чандто воқеан тағйир
   меёбад»-ро медиҳад.
2. **Ҳама ё ҳеҷ** — як сатри хатодор тамоми batch-ро нигоҳ медорад.
3. **Tenant-scope** — ID-и ширкати бегона ва ID-и мавҷуднабуда ҲАМОН хаторо
   мегиранд, то endpoint ба скани мавҷудияти ID табдил наёбад.
4. **Идемпотентӣ** — такрори дархост ҳолатро тағйир намедиҳад.
5. **Audit** — танҳо баъди ``commit``, бо шумораҳои дақиқ.
"""

from __future__ import annotations

from decimal import Decimal

import pytest
from django.core.cache import cache

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.construction.models import ConstructionRoleAssignment
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.projects import public_services as project_public_services
from apps.projects.models import Project, ProjectPublicTranslation
from apps.properties import public_bulk, public_cache, public_services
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

BULK_URL = "/api/v1/units/public/bulk/"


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


def make_image(company, owner, *, name="cover.png"):
    from apps.files.models import FileObject

    return FileObject.objects.create(
        company=company,
        uploaded_by=owner,
        category="public-units",
        original_filename=name,
        object_key=f"companies/{company.pk}/public-units/{name}",
        bucket="test",
        content_type="image/png",
        size=128,
        status=FileObject.Status.READY,
        is_private=False,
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
    return project, project_public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )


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
    profile.cover_image = make_image(company, owner, name=f"{code.lower()}-hero.png")
    profile.save()
    for locale in ("tg", "ru", "en"):
        BuildingPublicTranslation.objects.create(
            profile=profile,
            locale=locale,
            title=f"Бино {locale}",
            short_description=f"Short {locale}",
        )
    return building, public_services.publish_profile(
        profile, expected_version=profile.row_version, actor=owner
    )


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
    return floor, public_services.publish_floor_profile(
        profile, expected_version=profile.row_version, actor=owner
    )


def make_unit(env, *, number, **kwargs):
    values = {
        "status": Unit.Status.AVAILABLE,
        "is_active": True,
        "rooms": 2,
        "total_area": Decimal("64.50"),
        "currency": "TJS",
        "price_per_m2": Decimal("9000.00"),
        "final_price": Decimal("580500.00"),
        "current_price": Decimal("580500.00"),
    }
    values.update(kwargs)
    unit = Unit.objects.create(
        company=env["company"],
        project=env["project"],
        building=env["building"],
        floor=env["floor"],
        floor_number=env["floor"].number,
        number=number,
        **values,
    )
    profile = public_services.ensure_unit_profile(unit)
    for locale in ("tg", "ru", "en"):
        UnitPublicTranslation.objects.create(
            profile=profile, locale=locale, public_title=f"Хона {number} {locale}"
        )
    return unit


def member_with(company, user, codes, *, label="custom"):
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


@pytest.fixture
def tenant(make_company):
    """Ширкати пурраи нашршуда + n квартираи тайёр барои нашр."""

    def _make(name="Alpha", slug="alpha", code="B1", units=3):
        company, owner, _ = make_company(name=name, slug=slug)
        make_site(company)
        project, _project_profile = make_published_project(company, owner, code=f"P{code}")
        building, _building_profile = make_published_building(company, owner, project, code=code)
        floor, floor_profile = make_published_floor(company, owner, building)
        env = {
            "company": company,
            "owner": owner,
            "project": project,
            "building": building,
            "floor": floor,
            "floor_profile": floor_profile,
        }
        env["units"] = [make_unit(env, number=f"{index + 1}") for index in range(units)]
        return env

    return _make


def ids(units):
    return [str(unit.pk) for unit in units]


def profile_of(unit):
    return UnitPublicProfile.objects.get(unit=unit)


# =============================================================================
# preview -> commit
# =============================================================================


class TestPreviewAndCommit:
    def test_preview_counts_rows_without_writing_anything(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])

        response = client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": ids(env["units"])},
            format="json",
        )

        assert response.status_code == 200
        body = response.json()
        assert body["mode"] == "preview"
        assert body["requested"] == 3
        assert body["matched"] == 3
        assert body["changed"] == 3
        assert body["unchanged"] == 0
        assert body["valid"] is True
        assert all(
            profile_of(unit).publication_status == UnitPublicProfile.Status.DRAFT
            for unit in env["units"]
        )

    def test_preview_does_not_create_a_public_profile(self, tenant, auth_client):
        """Пешнамоиш ҲЕҶ сатр намесозад — на ҳатто профили draft.

        Сохтани сатр signal-и cache-ро ба кор меандохт ва «пешнамоиш» дигар
        пешнамоиш намебуд.
        """
        env = tenant()
        naked = Unit.objects.create(
            company=env["company"],
            project=env["project"],
            building=env["building"],
            floor=env["floor"],
            number="NOPROFILE",
            status=Unit.Status.AVAILABLE,
            is_active=True,
            currency="TJS",
            final_price=Decimal("100000.00"),
        )
        client = auth_client(env["owner"], env["company"])

        body = client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": [str(naked.pk)]},
            format="json",
        ).json()

        assert not UnitPublicProfile.objects.filter(unit=naked).exists()
        assert body["items"][0]["public_id"] is None
        assert body["items"][0]["publication_status"] == "draft"
        # Бе матни локали пешфарз чунин объект воқеан нашр намешавад.
        assert "default_locale_title" in body["errors"][0]["details"]["missing"]

    def test_commit_creates_the_missing_profile(self, tenant, auth_client):
        """``commit`` бар хилофи ``preview`` профили нарасидаро месозад."""
        env = tenant()
        naked = Unit.objects.create(
            company=env["company"],
            project=env["project"],
            building=env["building"],
            floor=env["floor"],
            number="LAZY",
            status=Unit.Status.AVAILABLE,
            is_active=True,
            currency="TJS",
            final_price=Decimal("100000.00"),
        )
        client = auth_client(env["owner"], env["company"])

        response = client.post(
            BULK_URL,
            {
                "action": "set_visibility",
                "mode": "commit",
                "unit_ids": [str(naked.pk)],
                "visibility": {"show_price": False},
            },
            format="json",
        )

        assert response.status_code == 200
        profile = UnitPublicProfile.objects.get(unit=naked)
        assert profile.publication_status == UnitPublicProfile.Status.DRAFT
        assert profile.show_price is False

    def test_commit_publishes_every_row(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])

        response = client.post(
            BULK_URL,
            {"action": "publish", "mode": "commit", "unit_ids": ids(env["units"])},
            format="json",
        )

        assert response.status_code == 200
        assert response.json()["changed"] == 3
        for unit in env["units"]:
            profile = profile_of(unit)
            assert profile.publication_status == UnitPublicProfile.Status.PUBLISHED
            assert profile.is_public is True
            assert profile.published_snapshot is not None

    def test_repeating_a_commit_changes_nothing(self, tenant, auth_client):
        """Идемпотентӣ: retry-и шабака набояд ҳолатро вайрон кунад."""
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        payload = {"action": "publish", "mode": "commit", "unit_ids": ids(env["units"])}
        client.post(BULK_URL, payload, format="json")
        versions = {unit.pk: profile_of(unit).row_version for unit in env["units"]}

        response = client.post(BULK_URL, payload, format="json")

        assert response.status_code == 200
        body = response.json()
        assert body["changed"] == 0
        assert body["unchanged"] == 3
        assert body["valid"] is True
        assert {unit.pk: profile_of(unit).row_version for unit in env["units"]} == versions

    def test_a_partially_published_batch_only_touches_the_missing_rows(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        first = env["units"][0]
        public_services.publish_unit(
            profile_of(first), expected_version=profile_of(first).row_version, actor=env["owner"]
        )

        response = client.post(
            BULK_URL,
            {"action": "publish", "mode": "commit", "unit_ids": ids(env["units"])},
            format="json",
        )

        assert response.status_code == 200
        assert response.json()["changed"] == 2
        assert response.json()["unchanged"] == 1

    def test_unpublish_clears_public_and_featured(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        client.post(
            BULK_URL,
            {"action": "publish", "mode": "commit", "unit_ids": ids(env["units"])},
            format="json",
        )
        UnitPublicProfile.objects.filter(company=env["company"]).update(is_featured=True)

        response = client.post(
            BULK_URL,
            {"action": "unpublish", "mode": "commit", "unit_ids": ids(env["units"])},
            format="json",
        )

        assert response.status_code == 200
        for unit in env["units"]:
            profile = profile_of(unit)
            assert profile.publication_status == UnitPublicProfile.Status.UNPUBLISHED
            assert profile.is_public is False
            assert profile.is_featured is False


# =============================================================================
# хатогии САТРӢ ва «ҳама ё ҳеҷ»
# =============================================================================


class TestRowLevelErrors:
    def test_one_bad_row_blocks_the_whole_batch(self, tenant, auth_client):
        env = tenant()
        broken = make_unit(env, number="BAD", final_price=Decimal("0.00"), current_price=None)
        client = auth_client(env["owner"], env["company"])

        response = client.post(
            BULK_URL,
            {
                "action": "publish",
                "mode": "commit",
                "unit_ids": [*ids(env["units"]), str(broken.pk)],
            },
            format="json",
        )

        assert response.status_code == 422
        body = response.json()
        assert body["valid"] is False
        assert body["errors"][0]["unit"] == str(broken.pk)
        assert body["errors"][0]["reason"] == "publish_validation_failed"
        assert "price_invalid" in body["errors"][0]["details"]["missing"]
        # ҲЕҶ сатр навишта нашуд — на ҳатто сатрҳои тоза.
        assert not UnitPublicProfile.objects.filter(
            company=env["company"], publication_status=UnitPublicProfile.Status.PUBLISHED
        ).exists()

    def test_the_error_names_the_exact_unit_and_reason(self, tenant, auth_client):
        env = tenant()
        broken = make_unit(env, number="NOFLOORPUB")
        public_services.unpublish_floor_profile(
            env["floor_profile"],
            expected_version=env["floor_profile"].row_version,
            actor=env["owner"],
        )
        client = auth_client(env["owner"], env["company"])

        body = client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": [str(broken.pk)]},
            format="json",
        ).json()

        assert body["valid"] is False
        assert body["errors"][0]["unit"] == str(broken.pk)
        assert "parent_floor_not_published" in body["errors"][0]["details"]["missing"]

    def test_preview_reports_errors_but_still_returns_200(self, tenant, auth_client):
        env = tenant()
        broken = make_unit(env, number="BAD2", final_price=Decimal("0.00"), current_price=None)
        client = auth_client(env["owner"], env["company"])
        response = client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": [str(broken.pk)]},
            format="json",
        )
        assert response.status_code == 200
        assert response.json()["valid"] is False

    def test_a_failing_audit_write_rolls_the_whole_batch_back(self, tenant, monkeypatch):
        """Batch як транзаксия аст: хатои audit сатрҳои аллакай навишташударо бармегардонад.

        Санҷиш дар сатҳи service меравад, на HTTP: exception handler-и DRF ҳар
        хатои ғайричашмдоштро ба 500 табдил медиҳад ва худи rollback-ро пинҳон
        мекунад.
        """
        env = tenant()

        def boom(*args, **kwargs):
            raise RuntimeError("audit down")

        monkeypatch.setattr(public_bulk.audit, "record", boom)
        with pytest.raises(RuntimeError):
            public_bulk.bulk_update_unit_profiles(
                env["company"],
                action="publish",
                unit_ids=ids(env["units"]),
                commit=True,
                actor=env["owner"],
                project_scope=None,
            )
        assert not UnitPublicProfile.objects.filter(
            company=env["company"], publication_status=UnitPublicProfile.Status.PUBLISHED
        ).exists()


# =============================================================================
# Tenant scope
# =============================================================================


class TestTenantScope:
    def test_a_foreign_unit_id_is_reported_not_silently_dropped(self, tenant, auth_client):
        alpha = tenant(name="Alpha", slug="alpha", code="B1")
        beta = tenant(name="Beta", slug="beta", code="B2")
        client = auth_client(alpha["owner"], alpha["company"])

        response = client.post(
            BULK_URL,
            {
                "action": "publish",
                "mode": "commit",
                "unit_ids": [*ids(alpha["units"]), str(beta["units"][0].pk)],
            },
            format="json",
        )

        assert response.status_code == 422
        body = response.json()
        assert body["valid"] is False
        assert body["errors"] == [
            {"unit": str(beta["units"][0].pk), "reason": "unit_not_found", "details": {}}
        ]
        assert profile_of(beta["units"][0]).publication_status == UnitPublicProfile.Status.DRAFT
        assert not UnitPublicProfile.objects.filter(
            company=alpha["company"], publication_status=UnitPublicProfile.Status.PUBLISHED
        ).exists()

    def test_a_foreign_id_and_a_missing_id_look_identical(self, tenant, auth_client):
        """Вагарна endpoint ба oracle-и «оё ин ID вуҷуд дорад?» табдил меёфт."""
        import uuid

        alpha = tenant(name="Alpha", slug="alpha", code="B1")
        beta = tenant(name="Beta", slug="beta", code="B2")
        client = auth_client(alpha["owner"], alpha["company"])

        foreign = client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": [str(beta["units"][0].pk)]},
            format="json",
        ).json()["errors"][0]
        missing = client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": [str(uuid.uuid4())]},
            format="json",
        ).json()["errors"][0]

        assert foreign["reason"] == missing["reason"] == "unit_not_found"
        assert foreign["details"] == missing["details"] == {}

    def test_clear_featured_without_ids_only_touches_the_own_tenant(self, tenant, auth_client):
        alpha = tenant(name="Alpha", slug="alpha", code="B1")
        beta = tenant(name="Beta", slug="beta", code="B2")
        UnitPublicProfile.objects.filter(company=alpha["company"]).update(is_featured=True)
        UnitPublicProfile.objects.filter(company=beta["company"]).update(is_featured=True)
        client = auth_client(alpha["owner"], alpha["company"])

        response = client.post(
            BULK_URL, {"action": "clear_featured", "mode": "commit"}, format="json"
        )

        assert response.status_code == 200
        assert response.json()["changed"] == 3
        assert not UnitPublicProfile.objects.filter(
            company=alpha["company"], is_featured=True
        ).exists()
        assert (
            UnitPublicProfile.objects.filter(company=beta["company"], is_featured=True).count() == 3
        )


# =============================================================================
# Тафтиши вуруд
# =============================================================================


class TestInputValidation:
    def test_more_than_five_hundred_ids_are_rejected(self, tenant, auth_client):
        import uuid

        env = tenant()
        client = auth_client(env["owner"], env["company"])
        response = client.post(
            BULK_URL,
            {
                "action": "publish",
                "mode": "preview",
                "unit_ids": [str(uuid.uuid4()) for _ in range(public_bulk.BULK_LIMIT + 1)],
            },
            format="json",
        )
        assert response.status_code == 400

    def test_exactly_the_limit_is_accepted_by_the_service(self, tenant):
        """Ҳадди 500 худаш иҷозат дода мешавад — 501 не."""
        import uuid

        env = tenant()
        at_limit = [str(uuid.uuid4()) for _ in range(public_bulk.BULK_LIMIT)]
        result = public_bulk.bulk_update_unit_profiles(
            env["company"],
            action="publish",
            unit_ids=at_limit,
            commit=False,
            actor=env["owner"],
            project_scope=None,
        )
        assert result["requested"] == public_bulk.BULK_LIMIT
        with pytest.raises(err.BulkLimitExceeded):
            public_bulk.bulk_update_unit_profiles(
                env["company"],
                action="publish",
                unit_ids=[*at_limit, str(uuid.uuid4())],
                commit=False,
                actor=env["owner"],
                project_scope=None,
            )

    def test_duplicate_ids_are_rejected(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        unit_id = str(env["units"][0].pk)
        response = client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": [unit_id, unit_id]},
            format="json",
        )
        assert response.status_code == 400
        assert response.json()["error"]["details"]["reason"] == "UNIT_BULK_DUPLICATE_ID"

    def test_publish_without_ids_is_rejected(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        response = client.post(BULK_URL, {"action": "publish", "mode": "preview"}, format="json")
        assert response.status_code == 400
        assert response.json()["error"]["details"]["reason"] == "UNIT_BULK_IDS_REQUIRED"

    def test_an_unknown_action_is_rejected(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        response = client.post(
            BULK_URL,
            {"action": "delete_everything", "mode": "commit", "unit_ids": ids(env["units"])},
            format="json",
        )
        assert response.status_code == 400

    def test_an_unknown_visibility_flag_is_rejected(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        response = client.post(
            BULK_URL,
            {
                "action": "set_visibility",
                "mode": "commit",
                "unit_ids": ids(env["units"]),
                "visibility": {"show_owner_phone": True},
            },
            format="json",
        )
        assert response.status_code == 400
        assert response.json()["error"]["details"]["reason"] == "UNIT_BULK_VISIBILITY_INVALID"


# =============================================================================
# set_visibility / set_features / clear_featured
# =============================================================================


class TestVisibilityAndFeatured:
    def test_set_visibility_applies_only_the_listed_flags(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])

        response = client.post(
            BULK_URL,
            {
                "action": "set_visibility",
                "mode": "commit",
                "unit_ids": ids(env["units"]),
                "visibility": {"show_price": False, "show_price_per_m2": False},
            },
            format="json",
        )

        assert response.status_code == 200
        assert response.json()["changed"] == 3
        for unit in env["units"]:
            profile = profile_of(unit)
            assert profile.show_price is False
            assert profile.show_price_per_m2 is False
            assert profile.show_area is True  # даст нахӯрдааст

    def test_set_visibility_is_idempotent(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        payload = {
            "action": "set_visibility",
            "mode": "commit",
            "unit_ids": ids(env["units"]),
            "visibility": {"show_price": False},
        }
        client.post(BULK_URL, payload, format="json")
        assert client.post(BULK_URL, payload, format="json").json()["changed"] == 0

    def test_set_features_marks_and_orders(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])

        response = client.post(
            BULK_URL,
            {
                "action": "set_features",
                "mode": "commit",
                "unit_ids": ids(env["units"]),
                "is_featured": True,
                "display_order": 7,
            },
            format="json",
        )

        assert response.status_code == 200
        for unit in env["units"]:
            profile = profile_of(unit)
            assert profile.is_featured is True
            assert profile.display_order == 7

    def test_clear_featured_with_explicit_ids(self, tenant, auth_client):
        env = tenant()
        UnitPublicProfile.objects.filter(company=env["company"]).update(is_featured=True)
        client = auth_client(env["owner"], env["company"])

        response = client.post(
            BULK_URL,
            {
                "action": "clear_featured",
                "mode": "commit",
                "unit_ids": [str(env["units"][0].pk)],
            },
            format="json",
        )

        assert response.status_code == 200
        assert response.json()["changed"] == 1
        assert profile_of(env["units"][0]).is_featured is False
        assert profile_of(env["units"][1]).is_featured is True


# =============================================================================
# Иҷозатҳо
# =============================================================================


class TestPermissions:
    def test_bulk_requires_the_bulk_permission(self, tenant, auth_client, make_user):
        env = tenant()
        editor = make_user("bulk-editor@example.com")
        member_with(
            env["company"],
            editor,
            ["units.public_view_config", "units.public_manage", "units.public_publish"],
        )
        client = auth_client(editor, env["company"])
        response = client.post(
            BULK_URL,
            {"action": "publish", "mode": "commit", "unit_ids": ids(env["units"])},
            format="json",
        )
        assert response.status_code == 403
        assert response.json()["error"]["details"]["required_permission"] == (
            "units.public_bulk_manage"
        )

    def test_bulk_publish_also_requires_the_publish_permission(
        self, tenant, auth_client, make_user
    ):
        """Вагарна ҳадди нашр бо як дархости гурӯҳӣ давр зада мешуд."""
        env = tenant()
        operator = make_user("bulk-operator@example.com")
        member_with(
            env["company"],
            operator,
            ["units.public_view_config", "units.public_manage", "units.public_bulk_manage"],
        )
        # 【ЧАРО ТАЪИНОТ ИЛОВА ШУД】Мавзӯи ин тест ИҶОЗАТ аст, на доира. Нақши
        # фармоишӣ `project.view_all` надорад, бинобар ин бе
        # `ConstructionRoleAssignment` доираи ин корбар ХОЛӢ мешавад — вай ин
        # квартираҳоро дар `/units/` умуман намебинад ва аз ин мавҷ ба онҳо
        # амали гурӯҳӣ ҳам иҷро карда наметавонад. Интизории тест (403 барои
        # `publish`, 200 барои `set_visibility`) тағйир НАМЕЁБАД.
        ConstructionRoleAssignment.objects.create(
            company=env["company"], project=env["project"], user=operator, role="engineer"
        )
        client = auth_client(operator, env["company"])

        denied = client.post(
            BULK_URL,
            {"action": "publish", "mode": "commit", "unit_ids": ids(env["units"])},
            format="json",
        )
        assert denied.status_code == 403
        assert denied.json()["error"]["details"]["required_permission"] == "units.public_publish"

        allowed = client.post(
            BULK_URL,
            {
                "action": "set_visibility",
                "mode": "commit",
                "unit_ids": ids(env["units"]),
                "visibility": {"show_price": False},
            },
            format="json",
        )
        assert allowed.status_code == 200

    def test_a_view_only_membership_is_denied(self, tenant, auth_client, make_user):
        env = tenant()
        watcher = make_user("bulk-watcher@example.com")
        member_with_role(env["company"], watcher, "branch_manager")
        client = auth_client(watcher, env["company"])
        response = client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": ids(env["units"])},
            format="json",
        )
        assert response.status_code == 403


# =============================================================================
# Audit ва cache
# =============================================================================


class TestAuditAndCache:
    def test_commit_writes_one_batch_audit_event_with_exact_counts(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        client.post(
            BULK_URL,
            {"action": "publish", "mode": "commit", "unit_ids": ids(env["units"])},
            format="json",
        )
        event = AuditEvent.objects.filter(
            company=env["company"], action="units.public_bulk_publish"
        ).first()
        assert event is not None
        assert event.new_values["requested"] == 3
        assert event.new_values["changed"] == 3
        assert sorted(event.new_values["unit_ids"]) == sorted(ids(env["units"]))

    def test_preview_writes_no_audit_event(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": ids(env["units"])},
            format="json",
        )
        assert not AuditEvent.objects.filter(
            company=env["company"], action__startswith="units.public_bulk_"
        ).exists()

    def test_commit_bumps_the_apartment_cache_generation(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        before = public_cache.get_apartments_generation(env["company"].pk)

        client.post(
            BULK_URL,
            {"action": "publish", "mode": "commit", "unit_ids": ids(env["units"])},
            format="json",
        )

        assert public_cache.get_apartments_generation(env["company"].pk) != before

    def test_preview_does_not_bump_the_cache_generation(self, tenant, auth_client):
        env = tenant()
        client = auth_client(env["owner"], env["company"])
        before = public_cache.get_apartments_generation(env["company"].pk)
        client.post(
            BULK_URL,
            {"action": "publish", "mode": "preview", "unit_ids": ids(env["units"])},
            format="json",
        )
        assert public_cache.get_apartments_generation(env["company"].pk) == before
