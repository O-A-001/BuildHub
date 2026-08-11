"""Гейти ``seed_portal`` — намоиши Phase 9 дар базаи ТОЗА кор кунад.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

Сиди намоишӣ ягона ҷоест, ки сервисҳои Phase 9-ро дар ЯК занҷир пай дар пай
даъват мекунад: муштарӣ -> даъват -> фаъолсозӣ -> объект -> шартнома ->
нақшаи қистҳо -> пардохт -> нашри пешрафт -> супоридан -> кафолат ->
дархост. Агар ягон дарвоза (ҳолати unit, санади имзо, тавозуни ҷадвал,
``Σ allocations``, blocker-и нашр, §63) вайрон шавад, маҳз ин ҷо аввал маълум
мешавад — на дар браузери демонстратсия.

Кафолатҳои мушаххас:

1. иҷрои ДУЮМ чизи нав НАМЕСОЗАД («гузашт»);
2. ҳар се муштарӣ бо пароли эълоншуда ба портал ВОРИД мешаванд;
3. муштарии 1 сарлавҳаи кориро мебинад ва тавозунаш мантиқист
   (пардохт > 0 ва қарз > 0, вале қарзи мӯҳлатгузашта нест);
4. муштарии 2 сатри ``overdue``, пардохти ``rejected`` ва handover-и
   БАСТА бо blocker-ҳо дорад;
5. муштарии 3 объекти ``handed_over``, handover-и ``completed`` ва даъвои
   кафолатии ``under_review`` дорад;
6. муштарии 1 ба маълумоти муштарии 2 умуман РОҲ НАДОРАД — 404, на 403.
"""

from __future__ import annotations

from io import StringIO

import pytest
from django.core.management import call_command
from rest_framework.test import APIClient

from apps.companies.models import Company
from apps.portal.management.commands.seed_portal import (
    CUSTOMER_EMAILS,
    CUSTOMER_PASSWORD,
    PENDING_INVITE_EMAIL,
)
from apps.portal.models_contract import CustomerContract, CustomerContractStatus
from apps.portal.models_customer import CustomerInvitation, CustomerProfile, PortalStatus
from apps.portal.models_handover import HandoverStatus, PropertyHandover
from apps.portal.models_installment import (
    InstallmentItemStatus,
    InstallmentPlan,
    InstallmentScheduleItem,
)
from apps.portal.models_payment import (
    CustomerPayment,
    CustomerPaymentStatus,
    CustomerReceipt,
    PaymentProof,
    PaymentProofStatus,
)
from apps.portal.models_progress import (
    CustomerProgressMedia,
    CustomerProgressPublication,
    ProgressPublicationStatus,
)
from apps.portal.models_property import CustomerProperty, PropertyLinkStatus
from apps.portal.models_request import CustomerRequest, CustomerRequestStatus
from apps.portal.models_warranty import (
    WarrantyPeriod,
    WarrantyRequest,
    WarrantyRequestStatus,
)

pytestmark = [pytest.mark.django_db]

DEMO_SLUG = "demo"

PORTAL_LOGIN = "/api/v1/portal/auth/login/"
PORTAL_DASHBOARD = "/api/v1/portal/dashboard/"
PORTAL_INSTALLMENTS = "/api/v1/portal/installments/"
PORTAL_CONTRACTS = "/api/v1/portal/contracts/"
PORTAL_HANDOVER = "/api/v1/portal/handover/"
PORTAL_WARRANTY = "/api/v1/portal/warranty/"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    """Се вуруд дар як тест ба throttle-и ``portal_login`` дучор нашавад."""
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


def _seed_portal() -> str:
    out = StringIO()
    call_command("seed_portal", "--demo", stdout=out, stderr=StringIO())
    return out.getvalue()


@pytest.fixture
def seeded():
    """Базаи тоза -> пойдевор -> workforce -> портал. Ҳамаи тестҳо аз ҳамин нуқта."""
    call_command("seed_foundation", "--demo", stdout=StringIO(), stderr=StringIO())
    call_command("seed_workforce", "--demo", stdout=StringIO(), stderr=StringIO())
    _seed_portal()
    return Company.objects.get(slug=DEMO_SLUG)


def _counts(company) -> dict[str, int]:
    """Аксбардории шумораи сатрҳо — асоси санҷиши идемпотентӣ."""
    return {
        "customers": CustomerProfile.objects.for_company(company).count(),
        "invitations": CustomerInvitation.objects.for_company(company).count(),
        "properties": CustomerProperty.objects.for_company(company).count(),
        "contracts": CustomerContract.objects.for_company(company).count(),
        "plans": InstallmentPlan.objects.for_company(company).count(),
        "items": InstallmentScheduleItem.objects.for_company(company).count(),
        "payments": CustomerPayment.objects.for_company(company).count(),
        "receipts": CustomerReceipt.objects.for_company(company).count(),
        "proofs": PaymentProof.objects.for_company(company).count(),
        "publications": CustomerProgressPublication.objects.for_company(company).count(),
        "handovers": PropertyHandover.objects.for_company(company).count(),
        "warranty_periods": WarrantyPeriod.objects.for_company(company).count(),
        "warranty_requests": WarrantyRequest.objects.for_company(company).count(),
        "requests": CustomerRequest.objects.for_company(company).count(),
        "media": CustomerProgressMedia.objects.for_company(company).count(),
    }


def _customer(company, email: str) -> CustomerProfile:
    return CustomerProfile.objects.for_company(company).get(contact__email=email)


def _login(company, email: str, password: str = CUSTOMER_PASSWORD) -> APIClient:
    """Вуруди ВОҚЕӢ аз ``/api/v1/portal/auth/login/`` — на токени сунъӣ."""
    client = APIClient()
    resp = client.post(
        PORTAL_LOGIN,
        {"identifier": email, "password": password},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert resp.status_code == 200, resp.content
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {resp.json()['access']}")
    client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
    return client


# =============================================================================
# 1. Идемпотентӣ
# =============================================================================
def test_second_run_creates_nothing_new(seeded) -> None:
    before = _counts(seeded)
    output = _seed_portal()

    assert "гузашт" in output, "иҷрои дуюм бояд ошкоро «гузашт» гӯяд"
    assert _counts(seeded) == before


def test_command_without_demo_flag_does_nothing() -> None:
    out = StringIO()
    call_command("seed_portal", stdout=out, stderr=StringIO())
    assert "--demo" in out.getvalue()
    assert CustomerProfile.all_objects.count() == 0


def test_missing_prerequisites_report_a_readable_error() -> None:
    """Бе ``seed_foundation`` фармон паёми фаҳмо медиҳад, на traceback."""
    out, errors = StringIO(), StringIO()
    call_command("seed_portal", "--demo", stdout=out, stderr=errors)
    assert "seed_foundation" in errors.getvalue()
    assert CustomerProfile.all_objects.count() == 0


# =============================================================================
# 2. Ҳаҷми маълумот
# =============================================================================
def test_seed_creates_the_expected_object_graph(seeded) -> None:
    counts = _counts(seeded)
    assert counts["customers"] == 4, "се муштарии фаъол + як даъвати қабулнашуда"
    assert counts["invitations"] == 4
    assert counts["properties"] == 3
    assert counts["contracts"] == 3
    assert counts["plans"] == 3
    # Ҳар нақша 12+ сатр — талаби §99.
    assert counts["items"] == 36
    for plan in InstallmentPlan.objects.for_company(seeded):
        assert InstallmentScheduleItem.objects.for_company(seeded).filter(plan=plan).count() >= 12
    assert counts["payments"] == 11
    # Расид ФАВРАН ҳангоми тасдиқ дода мешавад — барои ҳар пардохти тасдиқшуда.
    assert counts["receipts"] == 10
    assert counts["proofs"] == 1
    assert counts["publications"] == 2
    assert counts["handovers"] == 3
    assert counts["warranty_periods"] == 1
    assert counts["warranty_requests"] == 1
    assert counts["requests"] == 3
    assert counts["media"] == 4

    profiles = CustomerProfile.objects.for_company(seeded)
    assert profiles.filter(portal_status=PortalStatus.ACTIVE).count() == 3
    assert profiles.filter(portal_status=PortalStatus.INVITED).count() == 1
    # Рақамгузории autogen-и service: CUS-000001..CUS-000004 (БЕ сол).
    assert set(profiles.values_list("customer_number", flat=True)) == {
        "CUS-000001",
        "CUS-000002",
        "CUS-000003",
        "CUS-000004",
    }
    for profile in profiles:
        assert profile.preferred_language == "tg"
        # PII-и сохта: телефони воқеӣ ҳеҷ ҷо нест.
        assert profile.contact.primary_phone == ""

    assert (
        CustomerContract.objects.for_company(seeded)
        .filter(status=CustomerContractStatus.ACTIVE)
        .count()
        == 3
    )


def test_pending_invitation_is_still_usable(seeded) -> None:
    """Даъвати қабулнашуда ҷараёни фаъолсозиро санҷиданӣ мекунад."""
    customer = _customer(seeded, PENDING_INVITE_EMAIL)
    assert customer.portal_status == PortalStatus.INVITED
    assert customer.user_id is None
    invitation = CustomerInvitation.objects.for_company(seeded).get(customer=customer)
    assert invitation.status == "pending"


def test_progress_publications_are_published_in_three_locales(seeded) -> None:
    publications = list(
        CustomerProgressPublication.objects.for_company(seeded).order_by("as_of_date")
    )
    assert len(publications) == 2
    for publication in publications:
        assert publication.publication_status == ProgressPublicationStatus.PUBLISHED
        assert set(publication.published_snapshot["translations"]) == {"tg", "ru", "en"}
        # Акси нашр ҲАТМАН оммавист — файли хусусӣ ба муштарӣ намеравад.
        media = list(publication.media.all())
        assert len(media) == 2
        for row in media:
            assert row.file.is_private is False
            assert row.file.status == "ready"
        # Snapshot аксҳоро дар лаҳзаи нашр мунҷамид кардааст.
        assert len(publication.published_snapshot["photo_ids"]) == 2
    # Нашри охирин 100% медиҳад — маҳз он дарвозаи омодагии супоридан аст.
    assert publications[-1].published_snapshot["percent"] == "100.00"


# =============================================================================
# 3. Ҳисобҳои воқеии портал
# =============================================================================
@pytest.mark.parametrize("email", CUSTOMER_EMAILS)
def test_every_demo_customer_can_log_in(seeded, email) -> None:
    client = _login(seeded, email)
    resp = client.get("/api/v1/portal/me/")
    assert resp.status_code == 200, resp.content
    assert resp.json()["portal_status"] == PortalStatus.ACTIVE


def test_custom_password_argument_is_honoured() -> None:
    """``--customer-password`` парол ва ҷамъбастро ҳарду иваз мекунад."""
    call_command("seed_foundation", "--demo", stdout=StringIO(), stderr=StringIO())
    call_command("seed_workforce", "--demo", stdout=StringIO(), stderr=StringIO())
    out = StringIO()
    custom = "QaPortal!2026"
    call_command(
        "seed_portal",
        "--demo",
        "--customer-password",
        custom,
        stdout=out,
        stderr=StringIO(),
    )
    company = Company.objects.get(slug=DEMO_SLUG)

    assert custom in out.getvalue()
    assert CUSTOMER_PASSWORD not in out.getvalue()
    _login(company, CUSTOMER_EMAILS[0], password=custom)


def test_wrong_password_is_refused(seeded) -> None:
    client = APIClient()
    resp = client.post(
        PORTAL_LOGIN,
        {"identifier": CUSTOMER_EMAILS[0], "password": "not-the-demo-password"},
        format="json",
        HTTP_X_COMPANY_ID=str(seeded.id),
    )
    assert resp.status_code in {400, 401}, resp.content


# =============================================================================
# 4. Сенарияи СОЛИМ (муштарии 1)
# =============================================================================
def test_healthy_customer_dashboard_is_consistent(seeded) -> None:
    client = _login(seeded, CUSTOMER_EMAILS[0])
    resp = client.get(PORTAL_DASHBOARD)
    assert resp.status_code == 200, resp.content
    body = resp.json()

    assert body["property"]["count"] == 1
    finance = body["finance"]
    assert float(finance["paid"]) > 0
    assert float(finance["outstanding"]) > 0
    # Сенарияи СОЛИМ: қарзи мӯҳлатгузашта НЕСТ ва қисти навбатӣ маълум аст.
    assert float(finance["overdue"]) == 0
    assert finance["next_due_date"] is not None
    assert body["progress"]["overall_percent"] == "100.00"
    assert body["requests"]["open_count"] == 1
    assert body["handover"]["status"] == HandoverStatus.READY
    assert body["handover"]["blockers_count"] == 0


def test_healthy_customer_has_a_partial_payment(seeded) -> None:
    customer = _customer(seeded, CUSTOMER_EMAILS[0])
    plan = InstallmentPlan.objects.for_company(seeded).get(customer=customer)
    items = InstallmentScheduleItem.objects.for_company(seeded).filter(plan=plan)
    assert items.filter(status=InstallmentItemStatus.PAID).count() == 3
    assert items.filter(status=InstallmentItemStatus.PARTIALLY_PAID).count() == 1
    assert items.filter(status=InstallmentItemStatus.OVERDUE).count() == 0
    # Ҷавоби корманд ба дархости кушода — талаби §99.
    request_row = CustomerRequest.objects.for_company(seeded).get(customer=customer)
    assert request_row.status == CustomerRequestStatus.OPEN
    assert request_row.messages.filter(author_kind="staff").exists()


# =============================================================================
# 5. Сенарияи МУШКИЛ (муштарии 2)
# =============================================================================
def test_troubled_customer_has_overdue_rejected_and_proof(seeded) -> None:
    customer = _customer(seeded, CUSTOMER_EMAILS[1])
    plan = InstallmentPlan.objects.for_company(seeded).get(customer=customer)
    items = InstallmentScheduleItem.objects.for_company(seeded).filter(plan=plan)
    assert items.filter(status=InstallmentItemStatus.OVERDUE).exists()

    payments = CustomerPayment.objects.for_company(seeded).filter(customer=customer)
    assert payments.filter(status=CustomerPaymentStatus.REJECTED).count() == 1
    assert payments.filter(status=CustomerPaymentStatus.CONFIRMED).exists()

    proof = PaymentProof.objects.for_company(seeded).get(customer=customer)
    assert proof.status == PaymentProofStatus.SUBMITTED
    assert proof.reviewed_at is None

    assert (
        CustomerRequest.objects.for_company(seeded).get(customer=customer).status
        == CustomerRequestStatus.WAITING_CUSTOMER
    )


def test_troubled_customer_handover_is_blocked(seeded) -> None:
    customer = _customer(seeded, CUSTOMER_EMAILS[1])
    handover = PropertyHandover.objects.for_company(seeded).get(customer=customer)
    assert handover.status != HandoverStatus.READY
    codes = {row["code"] for row in handover.blockers_snapshot}
    assert codes, "handover-и баста бояд сабабро сабтшуда дошта бошад"
    assert {"payment_overdue", "documents_missing"} <= codes

    body = _login(seeded, CUSTOMER_EMAILS[1]).get(PORTAL_DASHBOARD).json()
    assert body["handover"]["readiness"] is False
    assert float(body["finance"]["overdue"]) > 0


# =============================================================================
# 6. Сенарияи БАЪД АЗ СУПОРИДАН (муштарии 3)
# =============================================================================
def test_handed_over_customer_has_a_completed_handover_and_warranty(seeded) -> None:
    customer = _customer(seeded, CUSTOMER_EMAILS[2])
    link = CustomerProperty.objects.for_company(seeded).get(customer=customer)
    assert link.status == PropertyLinkStatus.HANDED_OVER

    handover = PropertyHandover.objects.for_company(seeded).get(customer=customer)
    assert handover.status == HandoverStatus.COMPLETED
    assert handover.accepted_at is not None
    assert handover.completed_at is not None
    # Checklist ва санади қабул — талаби §99.
    assert handover.checklist.items.count() == 5
    assert handover.documents.filter(document_type="handover_act").exists()
    acceptance = handover.acceptance
    assert acceptance.accepted_by_customer and acceptance.accepted_by_staff
    # Ҷудоии вазифа: ду тарафро ду корбари ГУНОГУН имзо кардаанд.
    assert acceptance.accepted_by_customer_user_id != acceptance.accepted_by_staff_user_id

    claim = WarrantyRequest.objects.for_company(seeded).get(customer=customer)
    assert claim.status == WarrantyRequestStatus.UNDER_REVIEW

    # Дархости ҲАЛШУДА — талаби §99 (``open`` дар муштарии 1, ``resolved`` ин ҷо).
    request_row = CustomerRequest.objects.for_company(seeded).get(customer=customer)
    assert request_row.status == CustomerRequestStatus.RESOLVED
    assert request_row.resolved_at is not None
    assert request_row.messages.filter(author_kind="staff").exists()

    client = _login(seeded, CUSTOMER_EMAILS[2])
    resp = client.get(PORTAL_WARRANTY)
    assert resp.status_code == 200, resp.content
    assert len(resp.json()["results"]) == 1


# =============================================================================
# 7. Изолятсия
# =============================================================================
def test_customer_one_cannot_reach_customer_two_data(seeded) -> None:
    stranger = _customer(seeded, CUSTOMER_EMAILS[1])
    plan = InstallmentPlan.objects.for_company(seeded).get(customer=stranger)
    contract = CustomerContract.objects.for_company(seeded).get(customer=stranger)
    handover = PropertyHandover.objects.for_company(seeded).get(customer=stranger)

    client = _login(seeded, CUSTOMER_EMAILS[0])
    assert client.get(f"{PORTAL_INSTALLMENTS}{plan.pk}/").status_code == 404
    assert client.get(f"{PORTAL_CONTRACTS}{contract.pk}/").status_code == 404
    assert client.get(f"{PORTAL_HANDOVER}{handover.pk}/").status_code == 404
    # Рӯйхат низ танҳо сатрҳои ХУДИ ӯро мебинад.
    own = client.get(PORTAL_INSTALLMENTS).json()["results"]
    assert len(own) == 1
    assert own[0]["id"] != str(plan.pk)
