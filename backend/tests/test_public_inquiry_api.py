"""Phase 4.9 — сарҳади оммавии ``POST /api/public/v1/inquiries/``.

Ин файл ТАНҲО қарордоди HTTP-ро месанҷад: шакли ДАҚИҚи ҷавоб, кодҳои хато,
дарвозаи feature, идемпотентӣ ва он чи ба меҳмон НАМЕБАРОЯД.

Занҷири CRM дар ``test_public_inquiry_crm.py``, ҳимоя дар
``test_public_inquiry_antispam.py``, дархости банд дар
``test_public_reservation_request_api.py``.

ЭЗОҲ оид ба ``ROOT_URLCONF``: ниг. docstring-и ``tests/public_inquiry_urls.py``
— роҳҳо дар модули ҷудогонаанд, зеро ``urls_public.py`` файли муштарак аст.
"""

from __future__ import annotations

import pytest
from django.core.cache import cache

from apps.public_site.models_inquiry import (
    PublicInquiry,
    PublicRequestStatus,
    PublicReservationRequest,
)
from tests.test_apartment_catalog_api import (
    make_building,
    make_floor,
    make_project,
    make_site,
    make_unit,
    publish_unit,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]

#: URLconf-и тестӣ — ниг. ``tests/public_inquiry_urls.py``.
INQUIRY_URLCONF = "tests.public_inquiry_urls"

INQUIRIES = "/api/public/v1/inquiries/"
RESERVATION_REQUESTS = "/api/public/v1/reservation-requests/"
HOST = "alpha.localhost"

#: Маҷмӯи калидҳои ҷавоб — БАРОБАРӢ, на subset. Калиди зиёдатӣ ҳамон қадар
#: хатост, ки намерасидагӣ: ҳар майдони нав дар сарҳади оммавӣ бояд қасдан
#: илова шавад, на «худ ба худ» аз модел барояд.
RESPONSE_KEYS = {"reference", "status", "message_key", "next_steps"}

#: Ҳеҷ гоҳ дар ҷавоб: ID-и дохилӣ, PII-и худи фиристанда ва ҳар нишонаи CRM.
FORBIDDEN_RESPONSE_KEYS = (
    "id",
    "pk",
    "company",
    "company_id",
    "contact",
    "contact_id",
    "lead",
    "lead_id",
    "unit",
    "unit_id",
    "unit_interest",
    "activity",
    "phone",
    "email",
    "full_name",
    "message",
    "ip_hash",
    "fingerprint",
    "user_agent",
    "idempotency_key",
    "row_version",
    "internal_note",
    "processed_by",
)


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    settings.ROOT_URLCONF = INQUIRY_URLCONF
    cache.clear()
    yield
    cache.clear()


def enable_forms(site, *, contact_form=True, reservations=True):
    """Парчамҳои Phase 4.9-ро мекушояд (``make_site`` танҳо каталогро мекушояд)."""
    site.feature_contact_form = contact_form
    site.feature_reservations = reservations
    site.save(update_fields=["feature_contact_form", "feature_reservations", "updated_at"])
    return site


def build_tenant(make_company, name="Alpha", slug="alpha", *, contact_form=True, reservations=True):
    """Ширкати нашршуда бо як квартираи НАШРШУДА ва ҳарду форма кушода.

    Функсияи оддист, на fixture: файлҳои дигари 4.9 ҳамин муҳитро мехоҳанд ва
    ворид кардани худи fixture номи ``tenant``-ро дар сатҳи модул банд мекард,
    ки бо параметри ҳамномаи тестҳо бархӯрд мекунад (ruff F811). Ҳар модул
    fixture-и хурди худро месозад ва ҳамин функсияро даъват мекунад.
    """
    company, owner, _m = make_company(name=name, slug=slug)
    site = enable_forms(make_site(company), contact_form=contact_form, reservations=reservations)
    project, _pp = make_project(company, owner, code=f"P{slug[:2].upper()}")
    building, _bp = make_building(company, owner, project, code=f"B{slug[:2].upper()}")
    floor, _fp = make_floor(company, owner, building, number=1)
    unit = make_unit(company, project, building, floor, number="101")
    profile = publish_unit(unit, owner, title="Квартира")
    return {
        "company": company,
        "owner": owner,
        "site": site,
        "project": project,
        "unit": unit,
        "profile": profile,
    }


def tenant_factory(make_company):
    """Бадани муштараки fixture-и ``tenant`` (ниг. ``build_tenant``)."""

    def _make(name="Alpha", slug="alpha", **kwargs):
        return build_tenant(make_company, name, slug, **kwargs)

    return _make


@pytest.fixture
def tenant(make_company):
    return tenant_factory(make_company)


def payload(**overrides):
    """Формаи минималии дурусти муроҷиат."""
    data = {
        "full_name": "Аҳмад Раҳимов",
        "phone": "+992 44 600 61 61",
        "email": "ahmad@example.com",
        "message": "Салом, нархро фиристед.",
        "consent": True,
    }
    data.update(overrides)
    return data


def post(api, body, *, host=HOST, path=INQUIRIES, **extra):
    return api.post(path, body, format="json", HTTP_HOST=host, **extra)


# --- Шакли ҷавоб --------------------------------------------------------------
class TestResponseShape:
    def test_created_returns_exact_key_set(self, api, tenant):
        tenant()
        resp = post(api, payload())
        assert resp.status_code == 201, resp.json()
        body = resp.json()
        assert set(body) == RESPONSE_KEYS

    def test_reference_format(self, api, tenant):
        tenant()
        body = post(api, payload()).json()
        reference = body["reference"]
        assert reference.startswith("INQ-")
        year, number = reference.split("-")[1], reference.split("-")[2]
        assert len(year) == 4 and year.isdigit()
        assert number == "000001"

    def test_second_inquiry_gets_next_number(self, api, tenant):
        tenant()
        first = post(api, payload()).json()["reference"]
        second = post(api, payload(phone="+992 44 600 61 62", message="Дигар")).json()["reference"]
        assert first.endswith("000001")
        assert second.endswith("000002")

    def test_status_and_i18n_keys_only(self, api, tenant):
        tenant()
        body = post(api, payload()).json()
        assert body["status"] == "received"
        # Backend матни тайёр намедиҳад — танҳо калиди i18n.
        assert body["message_key"].startswith("public.inquiry.")
        assert body["next_steps"]
        assert all(key.startswith("public.inquiry.") for key in body["next_steps"])

    def test_no_internal_fields_leak(self, api, tenant):
        tenant()
        body = post(api, payload()).json()
        for key in FORBIDDEN_RESPONSE_KEYS:
            assert key not in body

    def test_response_is_never_cached(self, api, tenant):
        tenant()
        resp = post(api, payload())
        assert "no-store" in resp["Cache-Control"]
        assert resp["X-Robots-Tag"] == "noindex, nofollow"

    def test_row_is_created_in_new_status(self, api, tenant):
        env = tenant()
        post(api, payload())
        row = PublicInquiry.objects.for_company(env["company"]).get()
        assert row.status == PublicRequestStatus.NEW
        assert row.consent_given is True
        assert row.consent_at is not None


# --- Валидатсия ---------------------------------------------------------------
class TestValidation:
    def test_consent_is_required(self, api, tenant):
        env = tenant()
        body = payload()
        body.pop("consent")
        resp = post(api, body)
        assert resp.status_code == 400
        assert PublicInquiry.objects.for_company(env["company"]).count() == 0

    def test_consent_false_is_rejected(self, api, tenant):
        env = tenant()
        resp = post(api, payload(consent=False))
        assert resp.status_code == 400
        assert resp.json()["error"]["details"]["reason"] == "consent_required"
        assert PublicInquiry.objects.for_company(env["company"]).count() == 0

    @pytest.mark.parametrize("value", ["", "12", "abcdefgh", "+1", "0" * 40])
    def test_invalid_phone_rejected(self, api, tenant, value):
        tenant()
        resp = post(api, payload(phone=value))
        assert resp.status_code == 400

    def test_invalid_email_rejected(self, api, tenant):
        tenant()
        resp = post(api, payload(email="not-an-email"))
        assert resp.status_code == 400
        assert resp.json()["error"]["details"]["field"] == "email"

    def test_email_is_optional(self, api, tenant):
        env = tenant()
        assert post(api, payload(email="")).status_code == 201
        assert PublicInquiry.objects.for_company(env["company"]).get().email == ""

    def test_short_name_rejected(self, api, tenant):
        tenant()
        resp = post(api, payload(full_name="A"))
        assert resp.status_code == 400
        assert resp.json()["error"]["details"]["field"] == "full_name"

    def test_long_message_rejected_not_truncated(self, api, tenant):
        env = tenant()
        resp = post(api, payload(message="я" * 2500))
        assert resp.status_code == 400
        assert resp.json()["error"]["details"]["reason"] == "message_too_long"
        assert PublicInquiry.objects.for_company(env["company"]).count() == 0

    def test_message_is_optional(self, api, tenant):
        tenant()
        assert post(api, payload(message="")).status_code == 201

    def test_phone_is_stored_normalized_with_display(self, api, tenant):
        env = tenant()
        post(api, payload(phone="(44) 600 61 61"))
        row = PublicInquiry.objects.for_company(env["company"]).get()
        assert row.phone == "992446006161"
        assert row.phone_display == "(44) 600 61 61"

    def test_get_is_not_allowed(self, api, tenant):
        tenant()
        assert api.get(INQUIRIES, HTTP_HOST=HOST).status_code == 405


# --- Дарвозаҳои сарҳад --------------------------------------------------------
class TestGates:
    def test_disabled_contact_form_is_404(self, api, tenant):
        env = tenant(contact_form=False)
        resp = post(api, payload())
        assert resp.status_code == 404
        assert resp.json()["error"]["details"]["reason"] == "PUBLIC_CONTACT_FORM_DISABLED"
        assert PublicInquiry.objects.for_company(env["company"]).count() == 0

    def test_unknown_tenant_is_404(self, api, tenant):
        tenant()
        resp = post(api, payload(), host="nobody.localhost")
        assert resp.status_code == 404
        assert resp.json()["error"]["code"] == "tenant_not_found"

    def test_unpublished_site_is_404(self, api, tenant):
        env = tenant()
        site = env["site"]
        site.is_enabled = False
        site.save(update_fields=["is_enabled", "updated_at"])
        resp = post(api, payload())
        assert resp.status_code == 404
        assert resp.json()["error"]["code"] == "site_not_published"

    def test_unsupported_locale_is_400(self, api, tenant):
        tenant()
        resp = post(api, payload(), path=f"{INQUIRIES}?locale=fr")
        assert resp.status_code == 400
        assert resp.json()["error"]["code"] == "locale_not_supported"


# --- Истиноди объект ----------------------------------------------------------
class TestTargetResolution:
    def test_published_apartment_is_linked(self, api, tenant):
        env = tenant()
        slug = env["profile"].public_slug
        assert post(api, payload(apartment=slug)).status_code == 201
        row = PublicInquiry.objects.for_company(env["company"]).get()
        assert row.unit_id == env["unit"].pk
        assert row.topic == PublicInquiry.Topic.APARTMENT
        assert row.project_id == env["project"].pk

    def test_unknown_slug_is_dropped_not_rejected(self, api, tenant):
        """Ҳаволаи кӯҳна набояд паёми муштариро гум кунад."""
        env = tenant()
        assert post(api, payload(apartment="no-such-apartment")).status_code == 201
        row = PublicInquiry.objects.for_company(env["company"]).get()
        assert row.unit_id is None
        assert row.topic == PublicInquiry.Topic.GENERAL

    def test_raw_uuid_is_not_accepted_as_reference(self, api, tenant):
        """ID-и хом ҳеҷ гоҳ ба объект намебарад — танҳо ``public_slug``."""
        env = tenant()
        post(api, payload(apartment=str(env["unit"].pk)))
        assert PublicInquiry.objects.for_company(env["company"]).get().unit_id is None

    def test_cross_tenant_slug_is_not_linked(self, api, tenant):
        alpha = tenant()
        beta = tenant(name="Beta", slug="beta")
        foreign_slug = beta["profile"].public_slug
        assert post(api, payload(apartment=foreign_slug)).status_code == 201
        row = PublicInquiry.objects.for_company(alpha["company"]).get()
        assert row.unit_id is None
        assert PublicInquiry.objects.for_company(beta["company"]).count() == 0

    def test_unpublished_apartment_is_not_linked(self, api, tenant):
        env = tenant()
        from apps.properties import public_services

        public_services.unpublish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        post(api, payload(apartment=env["profile"].public_slug))
        assert PublicInquiry.objects.for_company(env["company"]).get().unit_id is None

    def test_source_page_query_is_stripped(self, api, tenant):
        env = tenant()
        post(api, payload(source_page="/tg/apartments/a-1?token=secret#x"))
        assert PublicInquiry.objects.for_company(env["company"]).get().source_page == (
            "/tg/apartments/a-1"
        )

    def test_absolute_source_page_is_dropped(self, api, tenant):
        env = tenant()
        post(api, payload(source_page="https://evil.example/tg"))
        assert PublicInquiry.objects.for_company(env["company"]).get().source_page == ""


# --- Идемпотентӣ --------------------------------------------------------------
class TestIdempotency:
    def test_client_key_returns_same_reference(self, api, tenant):
        env = tenant()
        body = payload(idempotency_key="form-abc-123456")
        first = post(api, body)
        second = post(api, body)
        assert first.status_code == 201
        assert second.status_code == 200
        assert first.json()["reference"] == second.json()["reference"]
        assert PublicInquiry.objects.for_company(env["company"]).count() == 1

    def test_identical_form_without_key_is_deduplicated(self, api, tenant):
        env = tenant()
        first = post(api, payload())
        second = post(api, payload())
        assert second.status_code == 200
        assert first.json()["reference"] == second.json()["reference"]
        assert PublicInquiry.objects.for_company(env["company"]).count() == 1

    def test_different_message_creates_new_row(self, api, tenant):
        env = tenant()
        post(api, payload())
        second = post(api, payload(message="Саволи дигар дорам."))
        assert second.status_code == 201
        assert PublicInquiry.objects.for_company(env["company"]).count() == 2

    def test_different_apartment_creates_new_row(self, api, tenant):
        env = tenant()
        post(api, payload())
        second = post(api, payload(apartment=env["profile"].public_slug))
        assert second.status_code == 201
        assert PublicInquiry.objects.for_company(env["company"]).count() == 2

    def test_dedupe_window_expires(self, api, tenant, settings):
        env = tenant()
        settings.PUBLIC_INQUIRY_DEDUPE_SECONDS = 1
        post(api, payload())
        row = PublicInquiry.objects.for_company(env["company"]).get()
        # Сатрро «кӯҳна» мекунем — тиреза гузашт, такрор дархости нав аст.
        PublicInquiry.objects.filter(pk=row.pk).update(
            created_at=row.created_at.replace(year=row.created_at.year - 1)
        )
        assert post(api, payload()).status_code == 201
        assert PublicInquiry.objects.for_company(env["company"]).count() == 2

    def test_idempotency_key_is_per_tenant(self, api, tenant):
        alpha = tenant()
        beta = tenant(name="Beta", slug="beta")
        body = payload(idempotency_key="shared-key-00001")
        assert post(api, body).status_code == 201
        assert post(api, body, host="beta.localhost").status_code == 201
        assert PublicInquiry.objects.for_company(alpha["company"]).count() == 1
        assert PublicInquiry.objects.for_company(beta["company"]).count() == 1


# --- Изолятсияи tenant --------------------------------------------------------
class TestIsolation:
    def test_row_belongs_to_resolved_tenant_only(self, api, tenant):
        alpha = tenant()
        beta = tenant(name="Beta", slug="beta")
        post(api, payload(), host="beta.localhost")
        assert PublicInquiry.objects.for_company(alpha["company"]).count() == 0
        assert PublicInquiry.objects.for_company(beta["company"]).count() == 1

    def test_reference_sequences_are_independent(self, api, tenant):
        tenant()
        beta = tenant(name="Beta", slug="beta")
        first = post(api, payload()).json()["reference"]
        other = post(api, payload(), host="beta.localhost").json()["reference"]
        assert first.endswith("000001")
        assert other.endswith("000001")
        assert PublicInquiry.objects.for_company(beta["company"]).get().reference == other

    def test_inquiry_never_creates_reservation_request(self, api, tenant):
        env = tenant()
        post(api, payload(apartment=env["profile"].public_slug))
        assert PublicReservationRequest.objects.for_company(env["company"]).count() == 0
