"""Phase 4.1 — қабати модел/service-и вебсайти оммавӣ.

Ҳар тест ЯК кафолати мушаххаси қарордоди §4/§6-ро мустаҳкам мекунад: чаро
танзимот lazy ва ҲАМЕША draft сохта мешавад, чаро subdomain-и reserved рад
мешавад, чаро медиаи private ҳеҷ гоҳ ба сайти оммавӣ намерасад, чаро publish
бе валидатсияи пурра имконнопазир аст ва чаро token-и домейн ҳеҷ гоҳ ба audit
намеравад.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError as DjangoValidationError

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.companies.models import Company
from apps.files.models import FileObject
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.public_site import dns_check, services, validators
from apps.public_site.models import CompanyDomain, PublicNavigationItem, PublicSiteSettings

pytestmark = pytest.mark.django_db

_SEQ = {"n": 0}


class _StubResolver:
    """Зонаи DNS-и назоратшаванда — ҳеҷ тест ба шабакаи воқеӣ намебарояд."""

    def __init__(self) -> None:
        self.zone: dict[str, list[str]] = {}

    def txt(self, name: str) -> list[str]:
        return list(self.zone.get(name, []))

    def addresses(self, name: str) -> list[str]:
        return []


@pytest.fixture
def dns_missing():
    """Зонаи холӣ: ҳеҷ сабти тасдиқ вуҷуд надорад."""
    stub = _StubResolver()
    dns_check.set_resolver(stub)
    yield stub
    dns_check.set_resolver(None)


@pytest.fixture
def dns_ok(dns_missing):
    """`dns_ok(row)` сабти ДУРУСТИ ҳамон сатрро ба зона мегузорад."""

    def _publish(row: CompanyDomain) -> None:
        dns_missing.zone[dns_check.expected_txt_name(row.domain)] = [
            dns_check.expected_txt_value(row.verification_token)
        ]

    return _publish


def _file(company, *, is_private=False, status=FileObject.Status.READY) -> FileObject:
    _SEQ["n"] += 1
    return FileObject.objects.create(
        company=company,
        category="branding",
        original_filename=f"logo{_SEQ['n']}.png",
        object_key=f"companies/{company.id}/branding/{uuid.uuid4()}",
        bucket="test",
        content_type="image/png",
        size=10,
        status=status,
        is_private=is_private,
    )


def _project(company, *, status=Project.Status.ACTIVE, **extra) -> Project:
    _SEQ["n"] += 1
    code = f"P{_SEQ['n']}"
    return Project.objects.create(company=company, name=code, code=code, status=status, **extra)


def _unit(company, project, *, status=Unit.Status.SOLD) -> Unit:
    _SEQ["n"] += 1
    tag = f"U{_SEQ['n']}"
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=tag,
        status=status,
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _publishable(settings_obj: PublicSiteSettings) -> PublicSiteSettings:
    """Ҳадди ақалли §25-ро пур мекунад: logo + контакт (боқӣ аз ensure ҳаст)."""
    settings_obj.logo = _file(settings_obj.company)
    settings_obj.contact_phone = "+992900000000"
    settings_obj.save()
    return settings_obj


# =============================================================================
# A) Lazy ensure — ҳеҷ сайт худкор publish намешавад
# =============================================================================
class TestEnsureSiteSettings:
    def test_lazy_creates_draft_with_company_defaults(self, make_company):
        company, _, _ = make_company(slug="acme")
        assert PublicSiteSettings.objects.count() == 0
        row = services.ensure_site_settings(company)
        assert row.status == PublicSiteSettings.Status.DRAFT
        assert row.published_at is None
        assert row.is_public is False
        assert row.site_name == company.name
        assert row.path_slug == "acme"
        assert row.default_locale == company.default_language
        assert row.row_version == 1

    def test_second_call_returns_same_row(self, make_company):
        company, _, _ = make_company()
        first = services.ensure_site_settings(company)
        second = services.ensure_site_settings(company)
        assert first.pk == second.pk
        assert PublicSiteSettings.objects.count() == 1


# =============================================================================
# B) Validation-и танзимот
# =============================================================================
class TestSettingsValidation:
    @pytest.fixture
    def site(self, make_company):
        company, _, _ = make_company()
        return services.ensure_site_settings(company)

    @pytest.mark.parametrize("sub", sorted(validators.RESERVED_SUBDOMAINS)[:5])
    def test_reserved_subdomain_rejected(self, site, sub):
        with pytest.raises(DjangoValidationError):
            services.apply_settings_update(site, {"subdomain": sub})

    @pytest.mark.parametrize("sub", ["-bad", "bad-", "ba_d", "тоҷикӣ", "a" * 64])
    def test_malformed_subdomain_rejected(self, site, sub):
        with pytest.raises(DjangoValidationError):
            services.apply_settings_update(site, {"subdomain": sub})

    def test_subdomain_is_normalized_to_lowercase(self, site):
        row = services.apply_settings_update(site, {"subdomain": "  AcMe-1  "})
        assert row.subdomain == "acme-1"

    def test_subdomain_collision_conflict(self, site, make_company):
        other, _, _ = make_company(name="Other LLC", slug="other")
        other_site = services.ensure_site_settings(other)
        services.apply_settings_update(other_site, {"subdomain": "taken"})
        with pytest.raises(err.Conflict):
            services.apply_settings_update(site, {"subdomain": "taken"})

    def test_path_slug_collision_conflict(self, site, make_company):
        other, _, _ = make_company(name="Other LLC", slug="other-slug")
        services.ensure_site_settings(other)
        with pytest.raises(err.Conflict):
            services.apply_settings_update(site, {"path_slug": "other-slug"})

    @pytest.mark.parametrize("color", ["#fff", "123456", "#12345g", "red", "#1234567"])
    def test_invalid_color_rejected(self, site, color):
        with pytest.raises(DjangoValidationError):
            services.apply_settings_update(site, {"primary_color": color})

    def test_font_outside_allowlist_rejected(self, site):
        with pytest.raises(DjangoValidationError):
            services.apply_settings_update(site, {"heading_font": "Comic Sans MS"})

    def test_font_from_allowlist_accepted(self, site):
        row = services.apply_settings_update(site, {"heading_font": "Montserrat"})
        assert row.heading_font == "Montserrat"

    @pytest.mark.parametrize("locales", [[], ["de"], ["tg", "tg"], "tg", ["tg", "xx"]], ids=repr)
    def test_bad_supported_locales_rejected(self, site, locales):
        with pytest.raises(DjangoValidationError):
            services.apply_settings_update(site, {"supported_locales": locales})

    def test_default_locale_must_be_supported(self, site):
        with pytest.raises(DjangoValidationError):
            services.apply_settings_update(
                site, {"supported_locales": ["ru", "en"], "default_locale": "tg"}
            )

    def test_unknown_field_rejected(self, site):
        with pytest.raises(err.ValidationError):
            services.apply_settings_update(site, {"status": "published"})

    def test_update_bumps_row_version_and_audits(self, site):
        old_version = site.row_version
        row = services.apply_settings_update(site, {"tagline": "Иморати боэътимод"})
        assert row.row_version == old_version + 1
        event = AuditEvent.objects.filter(
            action="public_site.settings_updated", company=site.company
        ).first()
        assert event is not None
        assert event.new_values["tagline"] == "Иморати боэътимод"


# =============================================================================
# C) Медиаи брендинг — ҳеҷ файли махфӣ ё бегона
# =============================================================================
class TestBrandingFiles:
    @pytest.fixture
    def site(self, make_company):
        company, _, _ = make_company()
        return services.ensure_site_settings(company)

    def test_public_ready_file_accepted(self, site):
        logo = _file(site.company)
        row = services.apply_settings_update(site, {"logo": logo.pk})
        assert row.logo_id == logo.pk

    def test_private_file_rejected(self, site):
        private = _file(site.company, is_private=True)
        with pytest.raises(err.ValidationError) as exc_info:
            services.apply_settings_update(site, {"logo": private.pk})
        assert exc_info.value.details[0]["code"] == "file_not_public"

    def test_not_ready_file_rejected(self, site):
        pending = _file(site.company, status=FileObject.Status.PENDING)
        with pytest.raises(err.ValidationError) as exc_info:
            services.apply_settings_update(site, {"favicon": pending.pk})
        assert exc_info.value.details[0]["code"] == "file_not_ready"

    def test_foreign_company_file_hidden_as_not_found(self, site, make_company):
        other, _, _ = make_company(name="Other LLC", slug="other-files")
        foreign = _file(other)
        with pytest.raises(err.ValidationError) as exc_info:
            services.apply_settings_update(site, {"og_image": foreign.pk})
        # Файли бегона ва файли вуҷуднадошта ҚАСДАН як хато медиҳанд.
        assert exc_info.value.details[0]["code"] == "file_not_found"

    def test_clearing_file_field_allowed(self, site):
        logo = _file(site.company)
        services.apply_settings_update(site, {"logo": logo.pk})
        row = services.apply_settings_update(site, {"logo": None})
        assert row.logo_id is None


# =============================================================================
# D) Publish / Unpublish — валидатсияи §25, transactional, audit
# =============================================================================
class TestPublishLifecycle:
    @pytest.fixture
    def site(self, make_company):
        company, _, _ = make_company()
        return services.ensure_site_settings(company)

    def test_publish_blockers_reported(self, site):
        with pytest.raises(err.BusinessRuleViolation) as exc_info:
            services.publish_site(site)
        missing = exc_info.value.details["missing"]
        assert "logo_required" in missing
        assert "contact_required" in missing
        assert site.status == PublicSiteSettings.Status.DRAFT

    def test_publish_requires_site_name(self, site):
        _publishable(site)
        site.site_name = "  "
        with pytest.raises(err.BusinessRuleViolation) as exc_info:
            services.publish_site(site)
        assert "site_name_required" in exc_info.value.details["missing"]

    def test_publish_requires_identifier(self, site):
        _publishable(site)
        site.subdomain = ""
        site.path_slug = ""
        with pytest.raises(err.BusinessRuleViolation) as exc_info:
            services.publish_site(site)
        assert "identifier_required" in exc_info.value.details["missing"]

    def test_publish_rejects_inactive_company(self, site):
        _publishable(site)
        site.company.status = Company.Status.SUSPENDED
        site.company.save(update_fields=["status", "updated_at"])
        site.refresh_from_db()
        with pytest.raises(err.BusinessRuleViolation) as exc_info:
            services.publish_site(site)
        assert "company_not_active" in exc_info.value.details["missing"]

    def test_company_logo_is_accepted_as_fallback(self, site):
        site.contact_email = "sales@example.com"
        site.save()
        site.company.logo = _file(site.company)
        site.company.save(update_fields=["logo", "updated_at"])
        site.refresh_from_db()
        row = services.publish_site(site)
        assert row.status == PublicSiteSettings.Status.PUBLISHED

    def test_publish_success_sets_state_and_audits(self, site):
        _publishable(site)
        old_version = site.row_version
        row = services.publish_site(site)
        assert row.status == PublicSiteSettings.Status.PUBLISHED
        assert row.published_at is not None
        assert row.is_public is True
        assert row.row_version == old_version + 1
        assert AuditEvent.objects.filter(
            action="public_site.published", company=site.company
        ).exists()

    def test_unpublish_only_from_published(self, site):
        with pytest.raises(err.Conflict):
            services.unpublish_site(site)
        _publishable(site)
        services.publish_site(site)
        row = services.unpublish_site(site)
        assert row.status == PublicSiteSettings.Status.UNPUBLISHED
        assert row.is_public is False
        assert AuditEvent.objects.filter(
            action="public_site.unpublished", company=site.company
        ).exists()


# =============================================================================
# E) Доменҳо — normalization, token, verify-и дастӣ
# =============================================================================
class TestDomains:
    @pytest.fixture
    def company(self, make_company):
        company, _, _ = make_company()
        return company

    def test_add_domain_normalizes_and_generates_token(self, company):
        row = services.add_domain(company, domain="HTTPS://Sale.Acme.TJ:443/page")
        assert row.domain == "sale.acme.tj"
        assert row.status == CompanyDomain.Status.PENDING
        assert len(row.verification_token) >= 32

    def test_add_domain_punycode_normalization(self, company):
        row = services.add_domain(company, domain="Сомона.ТҶ")
        assert row.domain.startswith("xn--")

    @pytest.mark.parametrize("bad", ["", "just-a-label", "bad_domain.tj", "a b.tj"])
    def test_invalid_domain_rejected(self, company, bad):
        with pytest.raises(DjangoValidationError):
            services.add_domain(company, domain=bad)

    def test_duplicate_domain_conflict_across_companies(self, company, make_company):
        other, _, _ = make_company(name="Other LLC", slug="other-dom")
        services.add_domain(other, domain="taken.example.com")
        with pytest.raises(err.Conflict):
            services.add_domain(company, domain="taken.example.com")

    def test_token_never_reaches_audit(self, company):
        row = services.add_domain(company, domain="secret.example.com")
        for event in AuditEvent.objects.filter(entity_type=services.DOMAIN_ENTITY):
            assert row.verification_token not in str(event.new_values)
            assert row.verification_token not in str(event.metadata)

    def test_verify_without_dns_record_fails_and_audits(self, company, dns_missing):
        row = services.add_domain(company, domain="v1.example.com")
        # Нокомии санҷиш ИСТИСНО намепартояд: он натиҷаи маълумотист, на
        # хатои дархост. Занҷири пурра дар ``test_public_site_domains.py``.
        services.verify_domain(row, with_tls=False)
        row.refresh_from_db()
        assert row.status == CompanyDomain.Status.FAILED
        assert row.failure_reason == "txt_missing"
        assert AuditEvent.objects.filter(action="public_site.domain_verify_failed").exists()

    def test_verify_with_dns_record_marks_verified_not_active(self, company, dns_ok):
        row = services.add_domain(company, domain="v2.example.com")
        dns_ok(row)
        row = services.verify_domain(row, with_tls=False)
        # `verified`, НЕ `active`: DNS моликиятро исбот мекунад, вале
        # nginx/TLS-ро платформа худкор насб намекунад.
        assert row.status == CompanyDomain.Status.VERIFIED
        assert row.verified_at is not None
        assert AuditEvent.objects.filter(action="public_site.domain_verified").exists()

    def test_retry_after_failed_verification_succeeds(self, company, dns_missing, dns_ok):
        row = services.add_domain(company, domain="v3.example.com")
        services.verify_domain(row, with_tls=False)
        assert row.status == CompanyDomain.Status.FAILED
        dns_ok(row)
        row = services.verify_domain(row, with_tls=False)
        assert row.status == CompanyDomain.Status.VERIFIED

    def test_disabled_domain_cannot_be_verified(self, company, dns_ok):
        row = services.add_domain(company, domain="v4.example.com")
        dns_ok(row)
        row.status = CompanyDomain.Status.DISABLED
        row.save(update_fields=["status", "updated_at"])
        with pytest.raises(err.Conflict):
            services.verify_domain(row)

    def test_single_primary_per_company(self, company):
        first = services.add_domain(company, domain="p1.example.com", is_primary=True)
        second = services.add_domain(company, domain="p2.example.com", is_primary=True)
        first.refresh_from_db()
        assert second.is_primary is True
        assert first.is_primary is False

    def test_update_domain_limited_fields(self, company, dns_ok):
        row = services.add_domain(company, domain="u1.example.com")
        with pytest.raises(err.ValidationError):
            services.update_domain(row, {"domain": "hijack.example.com"})
        # Фаъолкунӣ бе verification рад мешавад.
        with pytest.raises(err.Conflict):
            services.update_domain(row, {"status": CompanyDomain.Status.ACTIVE})
        dns_ok(row)
        row = services.verify_domain(row, with_tls=False)
        row = services.update_domain(row, {"status": CompanyDomain.Status.DISABLED})
        assert row.status == CompanyDomain.Status.DISABLED
        row = services.update_domain(row, {"status": CompanyDomain.Status.ACTIVE})
        assert row.status == CompanyDomain.Status.ACTIVE

    def test_remove_domain_soft_deletes_and_audits(self, company):
        row = services.add_domain(company, domain="rm.example.com")
        services.remove_domain(row)
        assert CompanyDomain.objects.filter(pk=row.pk).count() == 0
        assert CompanyDomain.all_objects.filter(pk=row.pk).count() == 1
        assert AuditEvent.objects.filter(action="public_site.domain_removed").exists()


# =============================================================================
# F) Навигатсия — allowlist, умқ, схемаҳои URL
# =============================================================================
class TestNavigation:
    @pytest.fixture
    def site(self, make_company):
        company, _, _ = make_company()
        return services.ensure_site_settings(company)

    def _item(self, site, **extra) -> PublicNavigationItem:
        data = {"label_tg": "Асосӣ", "destination_type": "route", "route": "home"}
        data.update(extra)
        return services.create_navigation_item(site, data)

    def test_route_from_allowlist_created(self, site):
        item = self._item(site)
        assert item.route == "home"

    def test_route_outside_allowlist_rejected(self, site):
        with pytest.raises(DjangoValidationError):
            self._item(site, route="admin")

    def test_label_required(self, site):
        with pytest.raises(DjangoValidationError):
            services.create_navigation_item(site, {"destination_type": "route", "route": "home"})

    @pytest.mark.parametrize(
        "url",
        [
            "javascript:alert(1)",
            "data:text/html;base64,PHNjcmlwdD4=",
            "ftp://files.example.com",
            "//evil.example.com",
            'https://example.com/"onmouseover="alert(1)',
            "https://example.com/path with space",
            "https://example.com/?q=<script>",
        ],
    )
    def test_unsafe_external_url_rejected(self, site, url):
        with pytest.raises(DjangoValidationError):
            self._item(site, destination_type="external", route="", external_url=url)

    def test_https_external_url_accepted(self, site):
        item = self._item(
            site,
            destination_type="external",
            route="",
            external_url="https://t.me/acme_building",
            open_in_new_tab=True,
        )
        assert item.external_url == "https://t.me/acme_building"

    def test_route_and_external_are_mutually_exclusive(self, site):
        with pytest.raises(DjangoValidationError):
            self._item(site, external_url="https://example.com")
        with pytest.raises(DjangoValidationError):
            self._item(
                site, destination_type="external", route="home", external_url="https://example.com"
            )

    def test_unknown_required_feature_rejected(self, site):
        with pytest.raises(DjangoValidationError):
            self._item(site, required_feature="crm")

    def test_depth_limited_to_two(self, site):
        root = self._item(site)
        child = self._item(site, label_tg="Лоиҳаҳо", route="projects", parent=root.pk)
        assert child.parent_id == root.pk
        with pytest.raises(DjangoValidationError):
            self._item(site, label_tg="Умқи 3", route="about", parent=child.pk)

    def test_item_with_children_cannot_become_child(self, site):
        root = self._item(site)
        self._item(site, label_tg="Фарзанд", route="projects", parent=root.pk)
        other_root = self._item(site, label_tg="Дигар", route="about")
        with pytest.raises(DjangoValidationError):
            services.update_navigation_item(root, {"parent": other_root.pk})

    def test_self_parent_rejected(self, site):
        root = self._item(site)
        with pytest.raises((DjangoValidationError, err.ValidationError)):
            services.update_navigation_item(root, {"parent": root.pk})

    def test_parent_from_other_site_not_found(self, site, make_company):
        other, _, _ = make_company(name="Other LLC", slug="other-nav")
        other_site = services.ensure_site_settings(other)
        foreign_root = self._item(other_site)
        with pytest.raises(err.ValidationError):
            self._item(site, parent=foreign_root.pk)

    def test_delete_removes_children_too(self, site):
        root = self._item(site)
        child = self._item(site, label_tg="Фарзанд", route="projects", parent=root.pk)
        services.delete_navigation_item(root)
        assert PublicNavigationItem.objects.filter(pk=root.pk).count() == 0
        assert PublicNavigationItem.objects.filter(pk=child.pk).count() == 0
        assert PublicNavigationItem.all_objects.filter(pk=child.pk).count() == 1


# =============================================================================
# G) Омори public — танҳо маълумоти ҶОРИИ ҳамин tenant
# =============================================================================
class TestPublicStats:
    def test_counters_scoped_and_filtered(self, make_company):
        company, _, _ = make_company()
        other, _, _ = make_company(name="Other LLC", slug="other-stats")

        active = _project(company, status=Project.Status.ACTIVE)
        completed = _project(company, status=Project.Status.COMPLETED)
        _project(company, status=Project.Status.DRAFT)
        _project(company, status=Project.Status.ACTIVE, is_active=False)
        _unit(company, active, status=Unit.Status.SOLD)
        _unit(company, completed, status=Unit.Status.SOLD)
        _unit(company, active, status=Unit.Status.AVAILABLE)

        # Маълумоти ширкати дигар ҳеҷ гоҳ ҳисоб намешавад.
        other_project = _project(other, status=Project.Status.COMPLETED)
        _unit(other, other_project, status=Unit.Status.SOLD)

        stats = services.public_stats(company)
        assert stats == {
            "completed_projects": 1,
            "active_projects": 1,
            "delivered_units": 2,
        }

    def test_stats_empty_company(self, make_company):
        company, _, _ = make_company()
        assert services.public_stats(company) == {
            "completed_projects": 0,
            "active_projects": 0,
            "delivered_units": 0,
        }
