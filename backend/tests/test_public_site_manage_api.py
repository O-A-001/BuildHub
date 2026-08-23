"""Phase 4.1 — manage API-и вебсайти оммавӣ (/api/v1/public-site/).

Тестҳо URLconf-и ВОҚЕИИ лоиҳаро истифода мебаранд (ҳамон қоидаи маҷмӯаи CRM):
агар васли ``urls_manage`` дар ``apps/common/api/urls_v1.py`` шиканад, маҳз
ҳамин тестҳо меафтанд.

Гурӯҳҳои кафолат: optimistic locking (``expected_version``), иҷозатҳо (аз
ҷумла корбари «танҳо SEO»), изолятсияи tenant (404, на 403) ва audit-и
publish/domain.

Занҷири ПУРРАИ тасдиқи домен (DNS TXT, TLS, такрорсанҷии даврӣ) дар
``test_public_site_domains.py`` аст — ин ҷо танҳо CRUD-и домен мемонад.
"""

from __future__ import annotations

import uuid

import pytest

from apps.audit.models import AuditEvent
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope
from apps.public_site import services
from apps.public_site.models import CompanyDomain, PublicNavigationItem, PublicSiteSettings

pytestmark = pytest.mark.django_db

SETTINGS_URL = "/api/v1/public-site/settings/"
PUBLISH_URL = "/api/v1/public-site/settings/publish/"
UNPUBLISH_URL = "/api/v1/public-site/settings/unpublish/"
DOMAINS_URL = "/api/v1/public-site/domains/"
NAV_URL = "/api/v1/public-site/navigation/"


def _error(response):
    return response.json()["error"]


def _member(company, user, role_code, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role_code)
    create_default_scope(membership, "company")
    return membership


def _custom_member(company, user, codes: list[str]):
    """Узви ширкат бо нақши фармоишӣ, ки МАҲЗ ҳамин кодҳоро дорад."""
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    role = Role.objects.create(
        company=company,
        code=f"custom-{uuid.uuid4().hex[:8]}",
        name="Custom",
        is_system=False,
        is_custom=True,
        is_active=True,
    )
    for permission in Permission.objects.filter(code__in=codes):
        RolePermission.objects.create(role=role, permission=permission)
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


def _logo(company) -> FileObject:
    return FileObject.objects.create(
        company=company,
        category="branding",
        original_filename="logo.png",
        object_key=f"companies/{company.id}/branding/{uuid.uuid4()}",
        bucket="test",
        content_type="image/png",
        size=10,
        status=FileObject.Status.READY,
        is_private=False,
    )


def _make_publishable(company) -> PublicSiteSettings:
    site = services.ensure_site_settings(company)
    site.logo = _logo(company)
    site.contact_phone = "+992900000000"
    site.save()
    return site


@pytest.fixture
def tenant(make_company, auth_client):
    company, owner, _ = make_company(name="Site Co", slug="site-co")
    return company, owner, auth_client(owner, company)


# =============================================================================
# A) Танзимот: lazy GET, PATCH бо expected_version
# =============================================================================
class TestSettingsEndpoint:
    def test_get_lazily_creates_draft(self, tenant):
        company, _, client = tenant
        assert PublicSiteSettings.objects.count() == 0
        response = client.get(SETTINGS_URL)
        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "draft"
        assert body["row_version"] == 1
        assert body["path_slug"] == "site-co"
        assert PublicSiteSettings.objects.filter(company=company).count() == 1

    def test_get_requires_view_permission(self, tenant, make_user, auth_client):
        company, _, _ = tenant
        outsider = make_user()
        _member(company, outsider, "employee")
        response = auth_client(outsider, company).get(SETTINGS_URL)
        assert response.status_code == 403
        assert _error(response)["code"] == "permission_denied"

    def test_a_field_that_is_not_writable_is_refused_not_dropped(self, tenant):
        """【ХАТОИ ВОҚЕӢ】`PATCH` як қисми баданро хомӯшона мепартофт.

        `features` дар serializer-и ХОНИШ майдони ҳақиқист, вале `read_only`;
        майдонҳои НАВИШТАН `feature_projects`, `feature_apartments` ва ғайра
        мебошанд. Дар стеки зинда чунин чен шуд:

            PATCH {"features": {"projects": true, …}, "tagline": "…"} -> 200
            GET   -> "feature_projects": false

        `tagline` навишта шуд, `features` партофта шуд, ҷавоб `200` буд.
        Оператор мутмаин мешавад, ки бахшҳои сайтро фаъол кард.
        """
        company, _, client = tenant
        first = client.get(SETTINGS_URL).json()

        response = client.patch(
            SETTINGS_URL,
            {
                "expected_version": first["row_version"],
                "features": {"projects": True, "apartments": True},
                "tagline": "Матни нав",
            },
            format="json",
        )

        assert response.status_code == 400, response.data
        assert _error(response)["code"] == "validation_error"
        assert _error(response)["details"]["fields"] == ["features"]

        # Ҳеҷ чиз навишта НАШУД — дархости нимкора набояд нисфашро татбиқ кунад.
        after = client.get(SETTINGS_URL).json()
        assert after["row_version"] == first["row_version"]
        assert after["tagline"] == first["tagline"]

    def test_patch_with_unchanged_path_slug_is_not_a_unique_violation(self, tenant):
        """РЕГРЕСС: сабти формаи пурра бо ``path_slug``-и бетағйир 200 аст.

        Frontend ҳангоми «Нигоҳ доштан» ҲАМЕША баданашро пурра мефиристад —
        аз ҷумла ``path_slug``-и мавҷуда. Validator-и uniqueness-и DRF (аз
        UniqueConstraint-и модел) дар serializer-и БЕ instance сатри ҷориро
        аз худаш истисно карда наметавонист ва ҳар сабт 400 «алакай вуҷуд
        дорад» мегирифт (чени зинда: PATCH settings, request_id
        03ebca585fb3b35804a9e24889bb5c83).
        """
        company, _, client = tenant
        first = client.get(SETTINGS_URL).json()
        assert first["path_slug"] != ""

        response = client.patch(
            SETTINGS_URL,
            {
                "expected_version": first["row_version"],
                "path_slug": first["path_slug"],
                "subdomain": first["subdomain"],
                "contact_phone": "+992 900 00 00 00",
                "contact_email": "office@example.tj",
            },
            format="json",
        )

        assert response.status_code == 200, response.data
        body = response.json()
        assert body["path_slug"] == first["path_slug"]
        assert body["contact_phone"] == "+992 900 00 00 00"
        assert body["row_version"] == first["row_version"] + 1

    def test_the_writable_feature_flags_still_work(self, tenant):
        """КОНТРОЛИ МАНФӢ: номи ДУРУСТИ майдон бемонеа мегузарад."""
        company, _, client = tenant
        first = client.get(SETTINGS_URL).json()

        response = client.patch(
            SETTINGS_URL,
            {"expected_version": first["row_version"], "feature_projects": True},
            format="json",
        )

        assert response.status_code == 200, response.data
        assert response.json()["feature_projects"] is True

    def test_patch_requires_expected_version(self, tenant):
        _, _, client = tenant
        client.get(SETTINGS_URL)
        response = client.patch(SETTINGS_URL, {"site_name": "Нав"}, format="json")
        assert response.status_code == 400
        assert _error(response)["code"] == "expected_version_required"

    def test_patch_stale_version_conflict(self, tenant):
        _, _, client = tenant
        client.get(SETTINGS_URL)
        response = client.patch(
            SETTINGS_URL, {"site_name": "Нав", "expected_version": 99}, format="json"
        )
        assert response.status_code == 409
        assert _error(response)["code"] == "stale_version"

    def test_patch_updates_and_bumps_version(self, tenant):
        company, _, client = tenant
        client.get(SETTINGS_URL)
        response = client.patch(
            SETTINGS_URL,
            {"site_name": "Сомонсоз", "tagline": "Иморати сифатнок", "expected_version": 1},
            format="json",
        )
        assert response.status_code == 200
        body = response.json()
        assert body["site_name"] == "Сомонсоз"
        assert body["row_version"] == 2
        row = PublicSiteSettings.objects.get(company=company)
        assert row.tagline == "Иморати сифатнок"

    def test_patch_validates_color(self, tenant):
        _, _, client = tenant
        client.get(SETTINGS_URL)
        response = client.patch(
            SETTINGS_URL,
            {"primary_color": "blue", "expected_version": 1},
            format="json",
        )
        assert response.status_code == 400
        assert _error(response)["code"] == "validation_error"

    def test_patch_reserved_subdomain_rejected(self, tenant):
        _, _, client = tenant
        client.get(SETTINGS_URL)
        response = client.patch(
            SETTINGS_URL, {"subdomain": "admin", "expected_version": 1}, format="json"
        )
        assert response.status_code == 400

    def test_status_is_not_directly_writable(self, tenant):
        """PATCH ҳолати publish-ро иваз карда наметавонад — танҳо endpoint-и махсус.

        Пештар ин ҷо `200` интизор мешуд ва шарҳ ошкоро мегуфт: «майдони
        номаълум — хомӯшона нодида». Маҳз ҳамон рафтор доме буд, ки дар
        стеки зинда `features` -ро мебурд: дархост `200` мегирифт ва нисфи
        он татбиқ намешуд.

        Мақсади тест ҳамон мемонад — `status` бо `PATCH` иваз намешавад —
        вале акнун дархост РАД мешавад, на нимкора қабул: клиент мефаҳмад,
        ки коре нашуд.
        """
        company, _, client = tenant
        client.get(SETTINGS_URL)
        response = client.patch(
            SETTINGS_URL, {"status": "published", "expected_version": 1}, format="json"
        )
        assert response.status_code == 400
        assert _error(response)["details"]["fields"] == ["status"]
        row = PublicSiteSettings.objects.get(company=company)
        assert row.status == PublicSiteSettings.Status.DRAFT


# =============================================================================
# B) Иҷозатҳо: manage / manage_seo
# =============================================================================
class TestSettingsPermissions:
    def test_seo_only_member_can_patch_seo_fields(self, tenant, make_user, auth_client):
        company, _, owner_client = tenant
        owner_client.get(SETTINGS_URL)
        seo_user = make_user()
        _custom_member(company, seo_user, ["public_site.view", "public_site.manage_seo"])
        client = auth_client(seo_user, company)
        response = client.patch(
            SETTINGS_URL,
            {"seo_title": "Сомонсоз — манзил", "robots_index": False, "expected_version": 1},
            format="json",
        )
        assert response.status_code == 200
        assert response.json()["seo_title"] == "Сомонсоз — манзил"

    def test_seo_only_member_cannot_patch_content(self, tenant, make_user, auth_client):
        company, _, owner_client = tenant
        owner_client.get(SETTINGS_URL)
        seo_user = make_user()
        _custom_member(company, seo_user, ["public_site.view", "public_site.manage_seo"])
        client = auth_client(seo_user, company)
        response = client.patch(
            SETTINGS_URL,
            {"site_name": "Ҳакер", "seo_title": "x", "expected_version": 1},
            format="json",
        )
        assert response.status_code == 403

    def test_manage_member_can_patch_seo_too(self, tenant, make_user, auth_client):
        company, _, owner_client = tenant
        owner_client.get(SETTINGS_URL)
        editor = make_user()
        _custom_member(company, editor, ["public_site.view", "public_site.manage"])
        client = auth_client(editor, company)
        response = client.patch(
            SETTINGS_URL, {"seo_title": "аз manage", "expected_version": 1}, format="json"
        )
        assert response.status_code == 200

    def test_view_only_member_reads_but_cannot_write(self, tenant, make_user, auth_client):
        company, _, _ = tenant
        viewer = make_user()
        _member(company, viewer, "branch_manager")  # public_site.view дорад
        client = auth_client(viewer, company)
        assert client.get(SETTINGS_URL).status_code == 200
        response = client.patch(
            SETTINGS_URL, {"site_name": "Не", "expected_version": 1}, format="json"
        )
        assert response.status_code == 403


# =============================================================================
# C) Publish / Unpublish
# =============================================================================
class TestPublishEndpoints:
    def test_publish_requires_permission(self, tenant, make_user, auth_client):
        company, _, _ = tenant
        editor = make_user()
        _custom_member(company, editor, ["public_site.view", "public_site.manage"])
        _make_publishable(company)
        response = auth_client(editor, company).post(
            PUBLISH_URL, {"expected_version": 2}, format="json"
        )
        assert response.status_code == 403

    def test_publish_blockers_return_422(self, tenant):
        _, _, client = tenant
        client.get(SETTINGS_URL)
        response = client.post(PUBLISH_URL, {"expected_version": 1}, format="json")
        assert response.status_code == 422
        error = _error(response)
        assert error["code"] == "business_rule_violation"
        assert "logo_required" in error["details"]["missing"]

    def test_publish_success_and_audit(self, tenant):
        company, _, client = tenant
        site = _make_publishable(company)
        response = client.post(PUBLISH_URL, {"expected_version": site.row_version}, format="json")
        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "published"
        assert body["published_at"] is not None
        assert AuditEvent.objects.filter(action="public_site.published", company=company).exists()

    def test_unpublish_roundtrip(self, tenant):
        company, _, client = tenant
        site = _make_publishable(company)
        client.post(PUBLISH_URL, {"expected_version": site.row_version}, format="json")
        site.refresh_from_db()
        response = client.post(UNPUBLISH_URL, {"expected_version": site.row_version}, format="json")
        assert response.status_code == 200
        assert response.json()["status"] == "unpublished"

    def test_publish_requires_expected_version(self, tenant):
        company, _, client = tenant
        _make_publishable(company)
        response = client.post(PUBLISH_URL, {}, format="json")
        assert response.status_code == 400
        assert _error(response)["code"] == "expected_version_required"


# =============================================================================
# D) Изолятсияи tenant
# =============================================================================
class TestTenantIsolation:
    @pytest.mark.isolation
    def test_settings_are_per_company(self, tenant, make_company, auth_client):
        _, _, client_a = tenant
        company_b, owner_b, _ = make_company(name="B Build", slug="b-build")
        client_b = auth_client(owner_b, company_b)

        body_a = client_a.get(SETTINGS_URL).json()
        body_b = client_b.get(SETTINGS_URL).json()
        assert body_a["id"] != body_b["id"]
        assert body_b["path_slug"] == "b-build"

        # PATCH-и B ба сатри A таъсир намекунад.
        client_b.patch(SETTINGS_URL, {"site_name": "Танҳо Б", "expected_version": 1}, format="json")
        assert client_a.get(SETTINGS_URL).json()["site_name"] == "Site Co"

    @pytest.mark.isolation
    def test_cross_tenant_domain_is_404(self, tenant, make_company, auth_client):
        company_a, _, _ = tenant
        row = services.add_domain(company_a, domain="a.example.com")
        company_b, owner_b, _ = make_company(name="B Build", slug="b-build2")
        client_b = auth_client(owner_b, company_b)

        assert client_b.get(f"{DOMAINS_URL}{row.pk}/").status_code == 404
        assert (
            client_b.post(
                f"{DOMAINS_URL}{row.pk}/verify/",
                {"token": row.verification_token},
                format="json",
            ).status_code
            == 404
        )
        assert client_b.delete(f"{DOMAINS_URL}{row.pk}/").status_code == 404
        row.refresh_from_db()
        assert row.status == CompanyDomain.Status.PENDING

    @pytest.mark.isolation
    def test_cross_tenant_navigation_is_404(self, tenant, make_company, auth_client):
        company_a, _, _ = tenant
        site_a = services.ensure_site_settings(company_a)
        item = services.create_navigation_item(
            site_a, {"label_tg": "Асосӣ", "destination_type": "route", "route": "home"}
        )
        company_b, owner_b, _ = make_company(name="B Build", slug="b-build3")
        client_b = auth_client(owner_b, company_b)
        assert client_b.get(f"{NAV_URL}{item.pk}/").status_code == 404
        assert client_b.delete(f"{NAV_URL}{item.pk}/").status_code == 404
        assert PublicNavigationItem.objects.filter(pk=item.pk).exists()


# =============================================================================
# E) Доменҳо тавассути API
# =============================================================================
class TestDomainEndpoints:
    def test_create_normalizes_and_returns_dns_instructions(self, tenant):
        """Токен ҳамчун ҚИСМИ дастури DNS бармегардад — бе он тасдиқ имконнопазир.

        Пеш ин тест баръакси инро талаб мекард (``verification_token`` дар
        ҷавоб набошад) ва маҳз ҳамон талаб тугмаи «Тасдиқ»-ро абадӣ вайрон
        карда буд: корбар қиматеро, ки бояд дар DNS гузорад, аз ҳеҷ ҷо
        гирифта наметавонист.
        """
        _, _, client = tenant
        response = client.post(DOMAINS_URL, {"domain": "Sale.Example.COM"}, format="json")
        assert response.status_code == 201
        body = response.json()
        assert body["domain"] == "sale.example.com"
        token = CompanyDomain.objects.get(pk=body["id"]).verification_token
        assert token and body["dns_instructions"]["txt_record_value"].endswith(token)
        # Майдони хом ҷудо бароварда намешавад — як шакли ягона камтар хато медиҳад.
        assert "verification_token" not in body

    def test_create_requires_manage_domain(self, tenant, make_user, auth_client):
        company, _, _ = tenant
        editor = make_user()
        _custom_member(company, editor, ["public_site.view", "public_site.manage"])
        response = auth_client(editor, company).post(
            DOMAINS_URL, {"domain": "x.example.com"}, format="json"
        )
        assert response.status_code == 403

    def test_duplicate_domain_409(self, tenant):
        company, _, client = tenant
        client.post(DOMAINS_URL, {"domain": "dup.example.com"}, format="json")
        response = client.post(DOMAINS_URL, {"domain": "dup.example.com"}, format="json")
        assert response.status_code == 409
        assert _error(response)["details"]["reason"] == "domain_taken"

    def test_list_and_destroy(self, tenant):
        company, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "rm.example.com"}, format="json").json()
        assert [row["domain"] for row in client.get(DOMAINS_URL).json()["results"]] == [
            "rm.example.com"
        ]
        assert client.delete(f"{DOMAINS_URL}{created['id']}/").status_code == 204
        assert client.get(DOMAINS_URL).json()["results"] == []
        assert AuditEvent.objects.filter(
            action="public_site.domain_removed", company=company
        ).exists()

    def test_domain_field_is_immutable_via_patch(self, tenant):
        _, _, client = tenant
        created = client.post(DOMAINS_URL, {"domain": "im.example.com"}, format="json").json()
        response = client.patch(
            f"{DOMAINS_URL}{created['id']}/", {"domain": "hack.example.com"}, format="json"
        )
        # ChoiceField-ҳои маҳдуд: майдони номаълум хомӯшона нодида мемонад,
        # вале қимат ҲЕҶ ГОҲ тағйир намеёбад.
        assert response.status_code == 200
        assert response.json()["domain"] == "im.example.com"

    def test_primary_toggle(self, tenant):
        _, _, client = tenant
        first = client.post(
            DOMAINS_URL, {"domain": "p1.example.com", "is_primary": True}, format="json"
        ).json()
        second = client.post(DOMAINS_URL, {"domain": "p2.example.com"}, format="json").json()
        response = client.patch(
            f"{DOMAINS_URL}{second['id']}/", {"is_primary": True}, format="json"
        )
        assert response.status_code == 200
        assert response.json()["is_primary"] is True
        assert CompanyDomain.objects.get(pk=first["id"]).is_primary is False


# =============================================================================
# F) Навигатсия тавассути API
# =============================================================================
class TestNavigationEndpoints:
    def test_create_route_item(self, tenant):
        _, _, client = tenant
        response = client.post(
            NAV_URL,
            {"label_tg": "Асосӣ", "destination_type": "route", "route": "home"},
            format="json",
        )
        assert response.status_code == 201
        assert response.json()["route"] == "home"

    def test_javascript_url_rejected(self, tenant):
        _, _, client = tenant
        response = client.post(
            NAV_URL,
            {
                "label_tg": "Бад",
                "destination_type": "external",
                "external_url": "javascript:alert(1)",
            },
            format="json",
        )
        assert response.status_code == 400
        assert _error(response)["code"] == "validation_error"

    def test_depth_gt_two_rejected_via_api(self, tenant):
        _, _, client = tenant
        root = client.post(
            NAV_URL,
            {"label_tg": "Асосӣ", "destination_type": "route", "route": "home"},
            format="json",
        ).json()
        child = client.post(
            NAV_URL,
            {
                "label_tg": "Лоиҳаҳо",
                "destination_type": "route",
                "route": "projects",
                "parent": root["id"],
            },
            format="json",
        ).json()
        response = client.post(
            NAV_URL,
            {
                "label_tg": "Умқи 3",
                "destination_type": "route",
                "route": "about",
                "parent": child["id"],
            },
            format="json",
        )
        assert response.status_code == 400

    def test_mutations_require_manage(self, tenant, make_user, auth_client):
        company, _, _ = tenant
        viewer = make_user()
        _member(company, viewer, "branch_manager")
        client = auth_client(viewer, company)
        assert client.get(NAV_URL).status_code == 200
        response = client.post(
            NAV_URL,
            {"label_tg": "Асосӣ", "destination_type": "route", "route": "home"},
            format="json",
        )
        assert response.status_code == 403

    def test_update_and_destroy(self, tenant):
        _, _, client = tenant
        created = client.post(
            NAV_URL,
            {"label_tg": "Асосӣ", "destination_type": "route", "route": "home"},
            format="json",
        ).json()
        response = client.patch(
            f"{NAV_URL}{created['id']}/", {"label_ru": "Главная", "order": 5}, format="json"
        )
        assert response.status_code == 200
        assert response.json()["label_ru"] == "Главная"
        assert client.delete(f"{NAV_URL}{created['id']}/").status_code == 204
        assert client.get(NAV_URL).json()["results"] == []
