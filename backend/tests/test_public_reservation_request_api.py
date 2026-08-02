"""Phase 4.9 — ``POST /api/public/v1/reservation-requests/`` ва ҷараёни тасдиқ.

**Инварианти асосии ин файл:** сайти оммавӣ банди тасдиқшуда НАМЕСОЗАД.
Дархости меҳмон ҳеҷ гоҳ:

* ``reservations.Reservation`` намесозад;
* ҳолати ``Unit``-ро тағйир намедиҳад;
* ҳолати воқеии инвентарро ошкор намекунад (квартираи банд/фурӯхта ҲАМОН
  ҷавоби муваффақиятро медиҳад).

Банди воқеӣ танҳо аз ``services_inquiry.convert_reservation_request``
(тасдиқи менеҷер бо ``actor``) ва танҳо тавассути хидмати мавҷудаи
``reservations.services.create_hold`` пайдо мешавад.
"""

from __future__ import annotations

import pytest
from django.core.cache import cache

from apps.common import exceptions as err
from apps.crm.models import CRMActivity, CRMContact, Lead, UnitInterest
from apps.properties.models import Unit
from apps.public_site import services_inquiry
from apps.public_site.models_inquiry import (
    PublicInquiry,
    PublicRequestStatus,
    PublicReservationRequest,
)
from apps.reservations.models import Reservation
from tests.test_public_inquiry_api import (
    INQUIRY_URLCONF,
    RESERVATION_REQUESTS,
    payload,
    post,
    tenant_factory,
)

pytestmark = [pytest.mark.django_db, pytest.mark.api]

RESPONSE_KEYS = {"reference", "status", "message_key", "next_steps"}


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


def request_payload(env, **overrides):
    data = payload(apartment=env["profile"].public_slug)
    data.update(overrides)
    return data


def submit(api, env, **overrides):
    return post(api, request_payload(env, **overrides), path=RESERVATION_REQUESTS)


# --- Шакли ҷавоб --------------------------------------------------------------
class TestResponseShape:
    def test_created_returns_exact_key_set(self, api, tenant):
        env = tenant()
        resp = submit(api, env)
        assert resp.status_code == 201, resp.json()
        assert set(resp.json()) == RESPONSE_KEYS

    def test_reference_prefix_is_independent_from_inquiries(self, api, tenant):
        env = tenant()
        inquiry_ref = post(api, payload()).json()["reference"]
        request_ref = submit(api, env).json()["reference"]
        assert inquiry_ref.startswith("INQ-") and inquiry_ref.endswith("000001")
        assert request_ref.startswith("REQ-") and request_ref.endswith("000001")

    def test_row_starts_in_new_status_without_reservation(self, api, tenant):
        env = tenant()
        submit(api, env)
        row = PublicReservationRequest.objects.for_company(env["company"]).get()
        assert row.status == PublicRequestStatus.NEW
        assert row.reservation_id is None
        assert row.unit_id == env["unit"].pk

    def test_response_is_never_cached(self, api, tenant):
        env = tenant()
        resp = submit(api, env)
        assert "no-store" in resp["Cache-Control"]

    def test_optional_fields_are_stored(self, api, tenant):
        env = tenant()
        submit(api, env, financing_type="mortgage", preferred_contact_time="evening")
        row = PublicReservationRequest.objects.for_company(env["company"]).get()
        assert row.financing_type == "mortgage"
        assert row.preferred_contact_time == "evening"

    def test_unknown_enum_values_fall_back(self, api, tenant):
        env = tenant()
        # ``ChoiceField`` қимати бегонаро рад мекунад — ин ҷо қарордоди
        # serializer санҷида мешавад, на фолбэки хомӯшона.
        assert submit(api, env, financing_type="crypto").status_code == 400


# --- Квартира ҳатмист ---------------------------------------------------------
class TestApartmentIsRequired:
    def test_missing_apartment_is_400(self, api, tenant):
        env = tenant()
        body = request_payload(env)
        body.pop("apartment")
        resp = post(api, body, path=RESERVATION_REQUESTS)
        assert resp.status_code == 400
        assert PublicReservationRequest.objects.for_company(env["company"]).count() == 0

    def test_unknown_apartment_is_404(self, api, tenant):
        env = tenant()
        resp = submit(api, env, apartment="no-such-apartment")
        assert resp.status_code == 404
        assert resp.json()["error"]["code"] == "apartment_not_public"
        assert PublicReservationRequest.objects.for_company(env["company"]).count() == 0

    def test_unpublished_apartment_is_404(self, api, tenant):
        env = tenant()
        from apps.properties import public_services

        public_services.unpublish_unit(
            env["profile"], expected_version=env["profile"].row_version, actor=env["owner"]
        )
        assert submit(api, env).status_code == 404

    def test_cross_tenant_apartment_is_404(self, api, tenant):
        alpha = tenant()
        beta = tenant(name="Beta", slug="beta")
        resp = submit(api, alpha, apartment=beta["profile"].public_slug)
        # 404-и ЯКХЕЛА: фарқи «нест» ва «аз они ширкати дигар» худаш маълумот
        # медод.
        assert resp.status_code == 404
        assert resp.json()["error"]["code"] == "apartment_not_public"
        assert PublicReservationRequest.objects.for_company(beta["company"]).count() == 0

    def test_raw_uuid_is_rejected(self, api, tenant):
        env = tenant()
        assert submit(api, env, apartment=str(env["unit"].pk)).status_code == 404


# --- Ҳеҷ банд ва ҳеҷ ошкоршавӣ ------------------------------------------------
class TestNoReservationIsCreated:
    def test_no_reservation_row(self, api, tenant):
        env = tenant()
        submit(api, env)
        assert Reservation.objects.for_company(env["company"]).count() == 0

    def test_unit_status_and_version_unchanged(self, api, tenant):
        env = tenant()
        before = Unit.objects.get(pk=env["unit"].pk)
        submit(api, env)
        after = Unit.objects.get(pk=env["unit"].pk)
        assert after.status == before.status == Unit.Status.AVAILABLE
        assert after.row_version == before.row_version
        assert after.reservation_expires_at == before.reservation_expires_at

    @pytest.mark.parametrize("status", [Unit.Status.RESERVED, Unit.Status.BOOKED, Unit.Status.SOLD])
    def test_busy_unit_gives_identical_success_response(self, api, tenant, status):
        env = tenant()
        Unit.objects.filter(pk=env["unit"].pk).update(status=status)
        resp = submit(api, env)
        assert resp.status_code == 201
        body = resp.json()
        assert set(body) == RESPONSE_KEYS
        assert body["status"] == "received"
        # Ҳеҷ калиди «банд аст», ҳеҷ ҳолати квартира.
        assert "unit_status" not in body and "available" not in str(body)

    def test_sold_unit_still_creates_request_and_lead(self, api, tenant):
        env = tenant()
        Unit.objects.filter(pk=env["unit"].pk).update(status=Unit.Status.SOLD)
        submit(api, env)
        row = PublicReservationRequest.objects.for_company(env["company"]).get()
        assert row.lead_id is not None
        assert row.unit_interest_id is None


# --- Занҷири CRM --------------------------------------------------------------
class TestCrmChain:
    def test_chain_is_created(self, api, tenant):
        env = tenant()
        submit(api, env)
        row = PublicReservationRequest.objects.for_company(env["company"]).get()
        assert row.contact_id is not None
        assert row.lead_id is not None
        assert row.unit_interest_id is not None
        assert row.activity_id is not None
        assert UnitInterest.objects.for_company(env["company"]).get().unit_id == env["unit"].pk
        assert CRMActivity.objects.for_company(env["company"]).count() == 1

    def test_financing_type_lands_on_lead(self, api, tenant):
        env = tenant()
        submit(api, env, financing_type="mortgage")
        assert Lead.objects.for_company(env["company"]).get().financing_type == "mortgage"

    def test_contact_is_shared_with_inquiries(self, api, tenant):
        env = tenant()
        post(api, payload())
        submit(api, env)
        assert CRMContact.objects.for_company(env["company"]).count() == 1


# --- Дарвозаҳо ва идемпотентӣ -------------------------------------------------
class TestGatesAndIdempotency:
    def test_disabled_feature_is_404(self, api, tenant):
        env = tenant(reservations=False)
        resp = submit(api, env)
        assert resp.status_code == 404
        assert resp.json()["error"]["details"]["reason"] == "PUBLIC_RESERVATIONS_DISABLED"

    def test_contact_form_flag_does_not_gate_reservations(self, api, tenant):
        env = tenant(contact_form=False)
        assert submit(api, env).status_code == 201

    def test_double_submit_is_deduplicated(self, api, tenant):
        env = tenant()
        first = submit(api, env)
        second = submit(api, env)
        assert first.status_code == 201 and second.status_code == 200
        assert first.json()["reference"] == second.json()["reference"]
        assert PublicReservationRequest.objects.for_company(env["company"]).count() == 1

    def test_reservation_request_does_not_create_inquiry(self, api, tenant):
        env = tenant()
        submit(api, env)
        assert PublicInquiry.objects.for_company(env["company"]).count() == 0

    def test_honeypot_is_silently_dropped(self, api, tenant):
        env = tenant()
        resp = submit(api, env, company_website="bot")
        assert resp.status_code == 202
        assert resp.json()["reference"] is None
        assert PublicReservationRequest.objects.for_company(env["company"]).count() == 0

    def test_consent_is_required(self, api, tenant):
        env = tenant()
        assert submit(api, env, consent=False).status_code == 400
        assert PublicReservationRequest.objects.for_company(env["company"]).count() == 0


# --- Тасдиқи менеҷер ----------------------------------------------------------
class TestConversion:
    def _submitted(self, api, tenant_factory, **overrides):
        env = tenant_factory()
        submit(api, env, **overrides)
        record = PublicReservationRequest.objects.for_company(env["company"]).get()
        return env, record

    def test_conversion_creates_real_hold(self, api, tenant):
        env, record = self._submitted(api, tenant)
        unit = Unit.objects.get(pk=env["unit"].pk)

        result = services_inquiry.convert_reservation_request(
            record, actor=env["owner"], expected_unit_version=unit.row_version
        )

        assert result.status == PublicRequestStatus.CONVERTED
        assert result.reservation_id is not None
        reservation = Reservation.objects.for_company(env["company"]).get()
        assert reservation.pk == result.reservation_id
        assert reservation.unit_id == env["unit"].pk
        assert reservation.contact_id == record.contact_id
        assert reservation.lead_id == record.lead_id
        # Ҳолати объект танҳо ҳозир — тавассути хидмати инвентар — иваз шуд.
        assert Unit.objects.get(pk=env["unit"].pk).status == Unit.Status.RESERVED

    def test_reference_travels_into_reservation_note(self, api, tenant):
        env, record = self._submitted(api, tenant)
        unit = Unit.objects.get(pk=env["unit"].pk)
        services_inquiry.convert_reservation_request(
            record, actor=env["owner"], expected_unit_version=unit.row_version
        )
        assert Reservation.objects.for_company(env["company"]).get().internal_note == (
            record.reference
        )

    def test_conversion_requires_actor(self, api, tenant):
        env, record = self._submitted(api, tenant)
        unit = Unit.objects.get(pk=env["unit"].pk)
        with pytest.raises(err.ValidationError):
            services_inquiry.convert_reservation_request(
                record, actor=None, expected_unit_version=unit.row_version
            )
        assert Reservation.objects.for_company(env["company"]).count() == 0

    def test_stale_unit_version_blocks_conversion(self, api, tenant):
        env, record = self._submitted(api, tenant)
        with pytest.raises(err.AppError):
            services_inquiry.convert_reservation_request(
                record, actor=env["owner"], expected_unit_version=999
            )
        record.refresh_from_db()
        assert record.status == PublicRequestStatus.NEW
        assert Reservation.objects.for_company(env["company"]).count() == 0

    def test_second_conversion_is_rejected(self, api, tenant):
        env, record = self._submitted(api, tenant)
        unit = Unit.objects.get(pk=env["unit"].pk)
        services_inquiry.convert_reservation_request(
            record, actor=env["owner"], expected_unit_version=unit.row_version
        )
        record.refresh_from_db()
        with pytest.raises(err.AppError) as excinfo:
            services_inquiry.convert_reservation_request(
                record,
                actor=env["owner"],
                expected_unit_version=Unit.objects.get(pk=env["unit"].pk).row_version,
            )
        assert excinfo.value.code == "invalid_state_transition"
        assert Reservation.objects.for_company(env["company"]).count() == 1


# --- Матритсаи ҳолат ----------------------------------------------------------
class TestStatusTransitions:
    def _record(self, api, tenant_factory):
        env = tenant_factory()
        submit(api, env)
        return env, PublicReservationRequest.objects.for_company(env["company"]).get()

    def test_review_then_reject(self, api, tenant):
        env, record = self._record(api, tenant)
        services_inquiry.mark_reviewed(record, actor=env["owner"], internal_note="Занг задем")
        assert record.status == PublicRequestStatus.REVIEWED
        assert record.internal_note == "Занг задем"
        assert record.processed_by_id == env["owner"].pk

        services_inquiry.reject_request(record, actor=env["owner"], reason="Муштарӣ рад кард")
        assert record.status == PublicRequestStatus.REJECTED
        assert record.rejection_reason == "Муштарӣ рад кард"

    def test_reject_requires_reason(self, api, tenant):
        env, record = self._record(api, tenant)
        with pytest.raises(err.ValidationError):
            services_inquiry.reject_request(record, actor=env["owner"], reason="   ")
        record.refresh_from_db()
        assert record.status == PublicRequestStatus.NEW

    def test_terminal_statuses_have_no_exit(self, api, tenant):
        env, record = self._record(api, tenant)
        services_inquiry.reject_request(record, actor=env["owner"], reason="Спам")
        with pytest.raises(err.AppError):
            services_inquiry.mark_reviewed(record, actor=env["owner"])

    def test_transition_matrix_is_complete(self):
        """Ҳар ҳолати модел дар матритса калид дорад — ҳолати «фаромӯшшуда» нест."""
        assert set(services_inquiry.REQUEST_TRANSITIONS) == set(PublicRequestStatus.values)

    def test_status_change_bumps_version_and_audits(self, api, tenant):
        from apps.audit.models import AuditEvent

        env, record = self._record(api, tenant)
        before = record.row_version
        services_inquiry.mark_reviewed(record, actor=env["owner"])
        assert record.row_version == before + 1
        assert AuditEvent.objects.filter(
            company=env["company"],
            action="public_site.publicreservationrequest.status_changed",
        ).exists()

    def test_inquiry_uses_the_same_transitions(self, api, tenant):
        env = tenant()
        post(api, payload())
        inquiry = PublicInquiry.objects.for_company(env["company"]).get()
        services_inquiry.mark_reviewed(inquiry, actor=env["owner"])
        assert inquiry.status == PublicRequestStatus.REVIEWED
