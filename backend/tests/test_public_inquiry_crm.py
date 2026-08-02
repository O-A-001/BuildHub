"""Phase 4.9 — интегратсияи муроҷиати оммавӣ бо CRM-и Phase 3.

Инвариантҳое, ки ин файл мебандад:

1. занҷир ПУРРА сохта мешавад: ``CRMContact`` → ``Lead`` → ``UnitInterest`` →
   ``CRMActivity``, ва ҳар яке ба сатри дархост баста мешавад;
2. кашфи дубликат аз рӯи майдони НОРМАЛИЗАТСИЯшуда кор мекунад — ҳамон рақам
   дар чор шакли навишт контакти панҷум намесозад;
3. контакти МАВҶУДА ҳеҷ гоҳ аз сарҳади беном таҳрир намешавад;
4. ҳеҷ истиноди cross-tenant: контакти ширкати дигар ҳеҷ гоҳ такрор истифода
   намешавад;
5. ҳолати объект дар сарҳади оммавӣ ОШКОР намешавад — квартираи фурӯхташуда
   ҷавоби якхелаи муваффақият медиҳад;
6. сатри audit ҳеҷ PII надорад;
7. атомистӣ: нокомии миёна ҳеҷ сатри «нимкора» намемонад.
"""

from __future__ import annotations

import pytest
from django.core.cache import cache
from django.db import IntegrityError

from apps.audit.models import AuditEvent
from apps.crm.models import CRMActivity, CRMContact, CRMHistorySource, Lead, UnitInterest
from apps.properties.models import Unit
from apps.public_site import services_inquiry
from apps.public_site.models_inquiry import PublicInquiry
from tests.test_public_inquiry_api import INQUIRY_URLCONF, payload, post, tenant_factory

pytestmark = [pytest.mark.django_db, pytest.mark.api]


@pytest.fixture
def tenant(make_company):
    """Ҳамон муҳити ``test_public_inquiry_api`` (ниг. ``build_tenant`` он ҷо)."""
    return tenant_factory(make_company)


@pytest.fixture(autouse=True)
def _public_hosts(settings):
    settings.ALLOWED_HOSTS = ["testserver", "localhost", ".localhost"]
    settings.ROOT_URLCONF = INQUIRY_URLCONF
    cache.clear()
    yield
    cache.clear()


# --- Занҷири пурра ------------------------------------------------------------
class TestCrmChain:
    def test_full_chain_is_created_and_linked(self, api, tenant):
        env = tenant()
        assert post(api, payload(apartment=env["profile"].public_slug)).status_code == 201

        row = PublicInquiry.objects.for_company(env["company"]).get()
        assert row.contact_id is not None
        assert row.lead_id is not None
        assert row.unit_interest_id is not None
        assert row.activity_id is not None

        # Ҳар сатр дар ҳамон tenant аст.
        for related in (row.contact, row.lead, row.unit_interest, row.activity):
            assert related.company_id == env["company"].pk

    def test_contact_is_created_with_normalized_phone(self, api, tenant):
        env = tenant()
        post(api, payload(phone="+992 44 600 61 61"))
        contact = CRMContact.objects.for_company(env["company"]).get()
        assert contact.primary_phone == "992446006161"
        assert contact.email == "ahmad@example.com"
        assert contact.personal_data_consent is True
        assert contact.consent_source == "public_site"
        assert contact.consent_at is not None

    def test_contact_display_name_is_filled(self, api, tenant):
        env = tenant()
        post(api, payload(full_name="Аҳмад Раҳимов"))
        assert CRMContact.objects.for_company(env["company"]).get().display_name == "Аҳмад Раҳимов"

    def test_lead_uses_website_source_and_new_status(self, api, tenant):
        env = tenant()
        post(api, payload(apartment=env["profile"].public_slug))
        lead = Lead.objects.for_company(env["company"]).get()
        assert lead.status == Lead.Status.NEW
        assert lead.source is not None
        assert lead.source.code == services_inquiry.WEBSITE_SOURCE_CODE
        assert lead.source.source_type == "website"
        # Таъинот кори менеҷер аст — форма ҳеҷ кас таъин намекунад.
        assert lead.assigned_to_id is None
        assert lead.preferred_project_id == env["project"].pk

    def test_lead_title_carries_reference_not_pii(self, api, tenant):
        env = tenant()
        body = post(api, payload()).json()
        lead = Lead.objects.for_company(env["company"]).get()
        assert body["reference"] in lead.title
        assert "Аҳмад" not in lead.title
        assert "992446006161" not in lead.title

    def test_unit_interest_is_linked_to_lead_without_opportunity(self, api, tenant):
        env = tenant()
        post(api, payload(apartment=env["profile"].public_slug))
        interest = UnitInterest.objects.for_company(env["company"]).get()
        assert interest.unit_id == env["unit"].pk
        assert interest.lead_id == Lead.objects.for_company(env["company"]).get().pk
        # Deal аз муроҷиати вебсайт худ ба худ таваллуд намешавад.
        assert interest.opportunity_id is None
        assert interest.source == CRMHistorySource.SYSTEM

    def test_no_interest_without_apartment(self, api, tenant):
        env = tenant()
        post(api, payload())
        assert UnitInterest.objects.for_company(env["company"]).count() == 0
        assert PublicInquiry.objects.for_company(env["company"]).get().unit_interest_id is None

    def test_activity_is_planned_and_unassigned(self, api, tenant):
        env = tenant()
        post(api, payload())
        activity = CRMActivity.objects.for_company(env["company"]).get()
        assert activity.status == CRMActivity.Status.PLANNED
        assert activity.assigned_to_id is None
        assert activity.activity_type.code == "message"
        assert activity.contact_id is not None
        assert activity.lead_id is not None

    def test_dictionaries_are_reused_not_duplicated(self, api, tenant):
        env = tenant()
        post(api, payload())
        post(api, payload(phone="+992 44 600 61 62", message="Дуюм"))
        from apps.crm.models import ActivityType, LeadSource

        assert (
            LeadSource.objects.filter(
                company=env["company"], code=services_inquiry.WEBSITE_SOURCE_CODE
            ).count()
            == 1
        )
        assert ActivityType.objects.filter(company=env["company"], code="message").count() == 1


# --- Кашфи дубликат -----------------------------------------------------------
class TestDuplicateDetection:
    @pytest.mark.parametrize(
        "second_phone",
        ["992-44-600-61-61", "(44) 600 61 61", "0446006161", "+992 44 600 61 61"],
    )
    def test_same_number_in_any_format_reuses_contact(self, api, tenant, second_phone):
        env = tenant()
        post(api, payload(phone="+992 44 600 61 61"))
        post(api, payload(phone=second_phone, message="Саволи дуюм"))
        assert CRMContact.objects.for_company(env["company"]).count() == 1
        assert PublicInquiry.objects.for_company(env["company"]).count() == 2

    def test_same_email_different_phone_reuses_contact(self, api, tenant):
        env = tenant()
        post(api, payload())
        post(api, payload(phone="+992 44 600 61 62", message="Дигар"))
        assert CRMContact.objects.for_company(env["company"]).count() == 1

    def test_different_person_creates_second_contact(self, api, tenant):
        env = tenant()
        post(api, payload())
        post(
            api,
            payload(full_name="Дилшод Каримов", phone="+992 90 111 22 33", email="d@example.com"),
        )
        assert CRMContact.objects.for_company(env["company"]).count() == 2

    def test_existing_contact_is_never_modified(self, api, tenant):
        """Меҳмони беном набояд маълумоти муштарии мавҷударо иваз кунад."""
        env = tenant()
        contact = CRMContact.objects.create(
            company=env["company"],
            contact_type=CRMContact.ContactType.PERSON,
            display_name="Муштарии VIP",
            primary_phone="992446006161",
            email="vip@example.com",
            is_vip=True,
        )
        post(api, payload(full_name="Ҳакер", email="hacker@example.com"))
        contact.refresh_from_db()
        assert contact.display_name == "Муштарии VIP"
        assert contact.email == "vip@example.com"
        assert contact.is_vip is True
        # Вале маълумоти нав дар худи дархост мемонад — менеҷер онро мебинад.
        row = PublicInquiry.objects.for_company(env["company"]).get()
        assert row.full_name == "Ҳакер"
        assert row.email == "hacker@example.com"
        assert row.contact_id == contact.pk

    def test_contact_of_other_tenant_is_not_reused(self, api, tenant):
        alpha = tenant()
        beta = tenant(name="Beta", slug="beta")
        CRMContact.objects.create(
            company=beta["company"],
            contact_type=CRMContact.ContactType.PERSON,
            display_name="Бегона",
            primary_phone="992446006161",
        )
        post(api, payload())
        alpha_contact = CRMContact.objects.for_company(alpha["company"]).get()
        assert alpha_contact.display_name == "Аҳмад Раҳимов"
        assert CRMContact.objects.for_company(beta["company"]).count() == 1


# --- Ҳолати объект ошкор намешавад --------------------------------------------
class TestUnitStatusIsNeverLeaked:
    @pytest.mark.parametrize("status", [Unit.Status.SOLD, Unit.Status.BLOCKED])
    def test_closed_unit_still_accepts_inquiry(self, api, tenant, status):
        env = tenant()
        Unit.objects.filter(pk=env["unit"].pk).update(status=status)
        resp = post(api, payload(apartment=env["profile"].public_slug))
        assert resp.status_code == 201
        body = resp.json()
        # Ҷавоб бо ҳолати оддӣ ФАРҚ надорад.
        assert set(body) == {"reference", "status", "message_key", "next_steps"}
        assert body["status"] == "received"

    def test_sold_unit_creates_lead_without_interest(self, api, tenant):
        env = tenant()
        Unit.objects.filter(pk=env["unit"].pk).update(status=Unit.Status.SOLD)
        post(api, payload(apartment=env["profile"].public_slug))
        row = PublicInquiry.objects.for_company(env["company"]).get()
        assert row.unit_id == env["unit"].pk
        assert row.lead_id is not None
        # Хидмати CRM ба объекти фурӯхта таваҷҷуҳ намесозад — ва мо онро
        # хомӯшона мегузорем, на ба меҳмон эълон мекунем.
        assert row.unit_interest_id is None
        assert UnitInterest.objects.for_company(env["company"]).count() == 0

    def test_reserved_unit_creates_interest_with_warning_path(self, api, tenant):
        env = tenant()
        Unit.objects.filter(pk=env["unit"].pk).update(status=Unit.Status.RESERVED)
        post(api, payload(apartment=env["profile"].public_slug))
        assert UnitInterest.objects.for_company(env["company"]).count() == 1

    def test_unit_status_is_not_changed_by_inquiry(self, api, tenant):
        env = tenant()
        before = Unit.objects.get(pk=env["unit"].pk)
        post(api, payload(apartment=env["profile"].public_slug))
        after = Unit.objects.get(pk=env["unit"].pk)
        assert after.status == before.status
        assert after.row_version == before.row_version


# --- Audit --------------------------------------------------------------------
class TestAudit:
    def test_audit_event_is_recorded_without_pii(self, api, tenant):
        env = tenant()
        body = post(api, payload()).json()
        event = AuditEvent.objects.filter(
            company=env["company"], action="public_site.inquiry.created"
        ).get()
        assert event.entity_label == body["reference"]
        serialized = str(event.new_values)
        for secret in ("Аҳмад Раҳимов", "992446006161", "ahmad@example.com", "нархро"):
            assert secret not in serialized
        assert event.new_values["reference"] == body["reference"]
        assert event.new_values["has_email"] is True

    def test_audit_actor_is_anonymous(self, api, tenant):
        env = tenant()
        post(api, payload())
        event = AuditEvent.objects.filter(
            company=env["company"], action="public_site.inquiry.created"
        ).get()
        assert event.actor_id is None
        assert event.source == "public_site"


# --- Атомистӣ -----------------------------------------------------------------
class TestAtomicity:
    def test_failure_in_crm_leaves_no_partial_rows(self, api, tenant, monkeypatch):
        """Агар қадами миёна афтад, ҳеҷ сатр (на дархост, на контакт) намемонад."""
        env = tenant()

        def boom(**kwargs):
            raise IntegrityError("боварибахш нашуд")

        monkeypatch.setattr(services_inquiry, "_create_activity", boom)
        # Хатои ғайриинтизор ба 500 табдил мешавад (envelope-и ягона), вале
        # чизи муҳим ин ҷо на рамзи HTTP, балки ROLLBACK-и пурра аст.
        assert post(api, payload()).status_code == 500

        assert PublicInquiry.objects.for_company(env["company"]).count() == 0
        assert CRMContact.objects.for_company(env["company"]).count() == 0
        assert Lead.objects.for_company(env["company"]).count() == 0
