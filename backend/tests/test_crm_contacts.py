"""Контактҳои CRM: нормализатсия, дубликат, merge, ниқобкунӣ, иҷозат.

Тестҳо маҳз аз URLconf-и ВОҚЕӢ (``/api/v1/crm/contacts/``) мегузаранд, на аз
router-и махсуси тестӣ: ҳамин тавр васлкунии маршрутҳо низ тафтиш мешавад ва
«тест сабз, вале endpoint васл нашуда» имконнопазир мемонад.
"""

from __future__ import annotations

import datetime as dt
from urllib.parse import quote

import pytest

from apps.audit.models import AuditEvent
from apps.crm import services_contacts as services
from apps.crm.models import (
    ContactEmail,
    ContactPhone,
    CRMActivity,
    CRMContact,
    CRMNote,
    Lead,
    Opportunity,
    PropertyShowing,
    UnitInterest,
)
from apps.crm.normalizers import build_display_name, normalize_email, normalize_phone
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/crm/contacts/"


# --- ёрирасонҳо ---------------------------------------------------------------
def _member(company, user, role):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _contact(company, **extra):
    values = {
        "contact_type": CRMContact.ContactType.PERSON,
        "first_name": "Ali",
        "last_name": "Karimov",
        "display_name": "Karimov Ali",
        "primary_phone": "992446006161",
        "email": "ali@example.com",
        "document_reference": "passport ****1234",
        "notes": "муштарии доимӣ",
    }
    values.update(extra)
    return CRMContact.objects.create(company=company, **values)


def _payload(**extra):
    body = {
        "contact_type": "person",
        "first_name": "Nodira",
        "last_name": "Rahimova",
        "primary_phone": "+992 44 600 61 61",
        "email": "  Nodira@Example.COM ",
    }
    body.update(extra)
    return body


# --- 1. Нормализатсия ---------------------------------------------------------
def test_normalize_phone_collapses_written_variants():
    """Ҳамаи шаклҳои навишти як рақам ба як сатр меафтанд."""
    variants = ["+992 44 600 61 61", "992-44-600-61-61", "00992446006161", "(992) 44 600 6161"]
    assert {normalize_phone(v) for v in variants} == {"992446006161"}


def test_normalize_phone_adds_country_code_to_national_number():
    """Рақами миллӣ бо ва бе trunk-и «0» ҳамон натиҷа медиҳад."""
    assert normalize_phone("446006161") == "992446006161"
    assert normalize_phone("0446006161") == "992446006161"


def test_normalize_phone_empty_returns_empty_string():
    assert normalize_phone("") == ""
    assert normalize_phone(None) == ""
    assert normalize_phone("---") == ""


def test_normalize_phone_keeps_foreign_country_prefix():
    """Ба рақами хориҷӣ коди Тоҷикистон часпонида намешавад."""
    assert normalize_phone("+7 916 123 45 67") == "79161234567"


def test_normalize_email_trims_and_lowercases():
    assert normalize_email("  Ali@Example.COM ") == "ali@example.com"
    assert normalize_email(None) == ""


def test_build_display_name_person_and_company():
    assert build_display_name("person", first_name="Ali", last_name="Karimov") == "Karimov Ali"
    assert build_display_name("company", organization_name="BuildHub LLC") == "BuildHub LLC"
    # Агар майдони асосӣ холӣ бошад — ба варианти дигар бармегардад.
    assert build_display_name("company", first_name="Ali") == "Ali"


# --- 2. Ошкор кардани дубликат ------------------------------------------------
def test_find_duplicates_by_phone(make_company):
    company, _owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company)
    found = services.find_duplicates(company, phone="+992 44 600 61 61")
    assert list(found) == [existing]


def test_find_duplicates_by_email(make_company):
    company, _owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company, primary_phone="")
    found = services.find_duplicates(company, email="ALI@example.com")
    assert list(found) == [existing]


def test_find_duplicates_matches_additional_phone_row(make_company):
    """Рақам метавонад ҳамчун телефони иловагӣ нишаста бошад — ин ҳам дубликат."""
    company, _owner, _ = make_company("Acme", slug="acme")
    other = _contact(company, primary_phone="", email="other@example.com")
    ContactPhone.objects.create(
        company=company, contact=other, phone_normalized="992900000001", phone_display="900000001"
    )
    found = services.find_duplicates(company, phone="900 000 001")
    assert list(found) == [other]


def test_find_duplicates_is_tenant_isolated(make_company):
    company_a, _owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _contact(company_b)
    assert list(services.find_duplicates(company_a, phone="992446006161")) == []


def test_create_duplicate_phone_returns_409(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(URL, _payload(email="new@example.com"), format="json")
    assert resp.status_code == 409, resp.json()
    body = resp.json()["error"]
    assert body["code"] == "duplicate_contact"
    assert str(existing.id) in body["details"]["duplicate_ids"]


def test_marketing_consent_gets_a_server_stamped_date(make_company, auth_client):
    """Парчами розигӣ бе сана бояд кор кунад — сервер санаро мегузорад.

    Phase 14 дар сатҳи база `marketing_consent=True` бе `consent_at`-ро манъ
    кард (розигии бе сана ҳангоми ҳисоботи ҳуқуқӣ ҳеҷ чизро исбот намекунад).
    Мизоҷони мавҷуд бошад танҳо парчамро мефиристанд — бе штампи сервер ин
    дархости муқаррарӣ ба `IntegrityError` ва 500 мерасид.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    resp = client.post(
        URL,
        _payload(primary_phone="+992 90 555 44 33", email="consent@example.com")
        | {"marketing_consent": True},
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["consent_at"] is not None


def test_existing_consent_date_is_never_overwritten(make_company, auth_client):
    """Навсозии оддии контакт таърихи аслии розигиро НАМЕКӮЧОНАД.

    Штампи кӯр далели ҳуқуқии «розигӣ кай дода шуд»-ро ба имрӯз мебурд.
    """
    from django.utils import timezone

    company, owner, _ = make_company("Acme", slug="acme")
    original = timezone.now() - dt.timedelta(days=400)
    contact = _contact(company)
    CRMContact.objects.filter(pk=contact.pk).update(
        marketing_consent=True, consent_at=original
    )
    client = auth_client(owner, company)

    resp = client.patch(
        f"{URL}{contact.id}/",
        {"expected_version": 1, "first_name": "Нав", "marketing_consent": True},
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    contact.refresh_from_db()
    assert contact.consent_at == original


def test_create_duplicate_email_returns_409(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(
        URL,
        _payload(primary_phone="+992 90 111 22 33", email="ALI@Example.com"),
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["details"]["duplicate_ids"] == [str(existing.id)]
    assert resp.json()["error"]["details"]["duplicates"][0]["matched_on"] == ["email"]


def test_force_requires_permission(make_company, make_user, auth_client):
    """Агенти оддӣ `crm_contact.merge` надорад — force ба ӯ дода намешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _contact(company, primary_phone="", email="shared@example.com")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    client = auth_client(agent, company)
    resp = client.post(
        URL,
        _payload(primary_phone="+992 90 111 22 33", email="shared@example.com", force=True),
        format="json",
    )
    assert resp.status_code == 403, resp.json()
    assert resp.json()["error"]["details"]["required_permission"] == "crm_contact.merge"


def test_force_allows_duplicate_for_manager(make_company, make_user, auth_client):
    """Оилаи як рақам: идоракунанда бо `force` контакти дуюмро сохта метавонад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    _contact(company, email="father@example.com")
    manager = make_user("manager@example.com")
    _member(company, manager, "sales_manager")
    client = auth_client(manager, company)
    resp = client.post(
        URL,
        _payload(
            first_name="Zarina",
            secondary_phone="+992 44 600 61 61",
            primary_phone="",
            email="daughter@example.com",
            force=True,
        ),
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    assert CRMContact.objects.for_company(company).count() == 2


def test_force_cannot_override_database_unique_constraint(make_company, auth_client):
    """`force` санҷиши service-ро убур мекунад, вале инварианти базаро НЕ."""
    company, owner, _ = make_company("Acme", slug="acme")
    _contact(company)
    client = auth_client(owner, company)
    resp = client.post(URL, _payload(email="new@example.com", force=True), format="json")
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["details"]["reason"] == "unique_constraint"


def test_duplicates_endpoint_lists_matches(make_company, auth_client):
    """Ҳамон рақам дар контакти дигар ҳамчун телефони дуюм нишастааст."""
    company, owner, _ = make_company("Acme", slug="acme")
    first = _contact(company)
    second = _contact(
        company,
        primary_phone="",
        secondary_phone="992446006161",
        email="second@example.com",
    )
    client = auth_client(owner, company)
    resp = client.get(f"{URL}{first.id}/duplicates/")
    assert resp.status_code == 200, resp.json()
    ids = [row["id"] for row in resp.json()["results"]]
    assert ids == [str(second.id)]


# --- 3. Сохтан ва навсозӣ -----------------------------------------------------
def test_create_normalizes_phone_and_email(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(URL, _payload(), format="json")
    assert resp.status_code == 201, resp.json()
    contact = CRMContact.objects.for_company(company).get()
    assert contact.primary_phone == "992446006161"
    assert contact.email == "nodira@example.com"


def test_create_builds_display_name(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(URL, _payload(), format="json")
    assert resp.status_code == 201
    assert resp.json()["display_name"] == "Rahimova Nodira"


def test_company_contact_requires_organization_name(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(
        URL,
        {"contact_type": "company", "primary_phone": "+992 90 000 00 01"},
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "validation_error"


def test_update_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.patch(f"{URL}{contact.id}/", {"city": "Душанбе"}, format="json")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "expected_version_required"


def test_update_with_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.patch(
        f"{URL}{contact.id}/", {"city": "Хуҷанд", "expected_version": 99}, format="json"
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"
    contact.refresh_from_db()
    assert contact.city == ""


def test_update_taking_another_contacts_phone_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    first = _contact(company)
    second = _contact(company, primary_phone="992900000002", email="second@example.com")
    client = auth_client(owner, company)
    resp = client.patch(
        f"{URL}{second.id}/",
        {"primary_phone": "+992 44 600 61 61", "expected_version": second.row_version},
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["details"]["duplicate_ids"] == [str(first.id)]


# --- 4. Ниқобкунии маълумоти ҳассос -------------------------------------------
def test_list_masks_sensitive_fields(make_company, auth_client):
    """Рӯйхат ҳатто барои owner ҳам маълумоти ҳассосро пурра намедиҳад."""
    company, owner, _ = make_company("Acme", slug="acme")
    _contact(company)
    client = auth_client(owner, company)
    row = client.get(URL).json()["results"][0]
    assert row["primary_phone"] == "+992•••••6161"
    assert row["email"] == "a•••@example.com"
    assert "document_reference" not in row
    assert "notes" not in row


def test_detail_masks_without_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    manager = make_user("manager@example.com")
    _member(company, manager, "sales_manager")  # crm_contact.view_sensitive надорад
    client = auth_client(manager, company)
    body = client.get(f"{URL}{contact.id}/").json()
    assert body["primary_phone"] == "+992•••••6161"
    assert body["email"] == "a•••@example.com"
    assert body["document_reference"] == "•••1234"
    assert body["notes"] == "•••"
    assert body["sensitive_masked"] is True


def test_detail_full_with_view_sensitive_permission(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)  # owner ҳамаи иҷозатҳоро дорад
    body = client.get(f"{URL}{contact.id}/").json()
    assert body["primary_phone"] == "992446006161"
    assert body["email"] == "ali@example.com"
    assert body["document_reference"] == "passport ****1234"
    assert body["notes"] == "муштарии доимӣ"
    assert body["sensitive_masked"] is False


def test_audit_stores_masked_values(make_company, auth_client):
    """Журнали аудит набояд рақами хом ё матни ёддоштро нигоҳ дорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(URL, _payload(notes="хеле махфӣ"), format="json")
    assert resp.status_code == 201
    event = AuditEvent.objects.filter(action="crm_contact.created").latest("created_at")
    assert event.new_values["primary_phone"] == "+992•••••6161"
    assert event.new_values["email"] == "n•••@example.com"
    assert "хеле махфӣ" not in str(event.new_values)


# --- 5. Изолятсияи tenant ва гейти иҷозат -------------------------------------
def test_contact_of_another_company_is_404(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _contact(company_b)
    client = auth_client(owner_a, company_a)
    assert client.get(f"{URL}{foreign.id}/").status_code == 404


def test_list_is_tenant_isolated(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _contact(company_a, email="a@example.com")
    _contact(company_b, email="b@example.com")
    client = auth_client(owner_a, company_a)
    body = client.get(URL).json()
    assert body["count"] == 1


def test_list_requires_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    employee = make_user("emp@example.com")
    _member(company, employee, "employee")  # ягон иҷозати CRM надорад
    client = auth_client(employee, company)
    assert client.get(URL).status_code == 403


def test_create_requires_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    employee = make_user("emp@example.com")
    _member(company, employee, "employee")
    client = auth_client(employee, company)
    assert client.post(URL, _payload(), format="json").status_code == 403


def test_archive_requires_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    manager = make_user("manager@example.com")
    _member(company, manager, "sales_manager")  # crm_contact.archive надорад
    client = auth_client(manager, company)
    resp = client.post(
        f"{URL}{contact.id}/archive/",
        {"expected_version": contact.row_version},
        format="json",
    )
    assert resp.status_code == 403


# --- 6. Бойгонӣ ва барқарорсозӣ ------------------------------------------------
def test_archive_and_restore_roundtrip(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)

    archived = client.post(
        f"{URL}{contact.id}/archive/",
        {"expected_version": contact.row_version, "reason": "такрорӣ"},
        format="json",
    )
    assert archived.status_code == 200, archived.json()
    assert archived.json()["archived_at"] is not None
    assert client.get(URL).json()["count"] == 0

    contact.refresh_from_db()
    restored = client.post(
        f"{URL}{contact.id}/restore/",
        {"expected_version": contact.row_version},
        format="json",
    )
    assert restored.status_code == 200, restored.json()
    assert restored.json()["archived_at"] is None
    assert client.get(URL).json()["count"] == 1


def test_archive_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(f"{URL}{contact.id}/archive/", {}, format="json")
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] in {"expected_version_required", "validation_error"}


def test_double_archive_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    first = client.post(
        f"{URL}{contact.id}/archive/", {"expected_version": contact.row_version}, format="json"
    )
    assert first.status_code == 200
    contact.refresh_from_db()
    second = client.post(
        f"{URL}{contact.id}/archive/", {"expected_version": contact.row_version}, format="json"
    )
    assert second.status_code == 409
    assert second.json()["error"]["details"]["reason"] == "already_archived"


def test_restore_of_non_archived_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{contact.id}/restore/", {"expected_version": contact.row_version}, format="json"
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["details"]["reason"] == "not_archived"


# --- 7. Муттаҳидсозӣ (merge) ---------------------------------------------------
def _linked_pair(company, owner):
    """Ду контакт месозад ва ба манбаъ ҳамаи навъҳои пайвандро мечаспонад."""
    from decimal import Decimal

    from apps.crm.models import ActivityType, DealStage
    from apps.projects.models import Project
    from apps.properties.models import Building, Unit

    target = _contact(company, primary_phone="992900000001", email="target@example.com")
    source = _contact(
        company,
        first_name="Alisher",
        display_name="Karimov Alisher",
        primary_phone="992900000002",
        email="source@example.com",
        city="Хуҷанд",
    )

    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")
    unit = Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number="1",
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
    )
    stage = DealStage.objects.create(company=company, code="new", name="New")
    activity_type = ActivityType.objects.create(company=company, code="call", name="Call")

    lead = Lead.objects.create(company=company, contact=source, title="L1")
    opportunity = Opportunity.objects.create(
        company=company, contact=source, lead=lead, stage=stage, title="D1"
    )
    UnitInterest.objects.create(company=company, contact=source, opportunity=opportunity, unit=unit)
    CRMActivity.objects.create(
        company=company, contact=source, activity_type=activity_type, subject="занг"
    )
    CRMNote.objects.create(company=company, contact=source, body="ёддошт")
    PropertyShowing.objects.create(
        company=company,
        contact=source,
        unit=unit,
        scheduled_start="2026-08-01T09:00:00Z",
        scheduled_end="2026-08-01T10:00:00Z",
    )
    ContactPhone.objects.create(company=company, contact=source, phone_normalized="992555000001")
    ContactEmail.objects.create(
        company=company, contact=source, email_normalized="extra@example.com"
    )
    return target, source, unit


def _merge_body(source, target, **extra):
    body = {
        "source_id": str(source.id),
        "expected_version": target.row_version,
        "expected_source_version": source.row_version,
        "reason": "як шахс ду бор сабт шуд",
    }
    body.update(extra)
    return body


def test_merge_moves_all_links_and_archives_source(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    target, source, _unit = _linked_pair(company, owner)
    client = auth_client(owner, company)

    resp = client.post(f"{URL}{target.id}/merge/", _merge_body(source, target), format="json")
    assert resp.status_code == 200, resp.json()

    for model in (Lead, Opportunity, UnitInterest, CRMActivity, CRMNote, PropertyShowing):
        assert model.objects.for_company(company).filter(contact=source).count() == 0
        assert model.objects.for_company(company).filter(contact=target).count() == 1

    source.refresh_from_db()
    assert source.archived_at is not None
    assert source.is_active is False
    # Soft-archive, на ҳазф: сатр дар база мемонад.
    assert CRMContact.all_objects.filter(pk=source.pk).exists()


def test_merge_moves_reservations(make_company, auth_client):
    from decimal import Decimal

    from apps.reservations.models import Reservation

    company, owner, _ = make_company("Acme", slug="acme")
    target, source, unit = _linked_pair(company, owner)
    reservation = Reservation.objects.create(
        company=company,
        reservation_number="RES-2026-000001",
        contact=source,
        unit=unit,
        status=Reservation.Status.PENDING,
        base_price_snapshot=Decimal("100000.00"),
    )
    client = auth_client(owner, company)
    resp = client.post(f"{URL}{target.id}/merge/", _merge_body(source, target), format="json")
    assert resp.status_code == 200, resp.json()
    reservation.refresh_from_db()
    assert reservation.contact_id == target.id


def test_merge_keeps_every_contact_channel(make_company, auth_client):
    """Ҳеҷ телефон ва email гум намешавад — онҳо ба сатрҳои иловагӣ мераванд."""
    company, owner, _ = make_company("Acme", slug="acme")
    target, source, _unit = _linked_pair(company, owner)
    client = auth_client(owner, company)
    resp = client.post(f"{URL}{target.id}/merge/", _merge_body(source, target), format="json")
    assert resp.status_code == 200, resp.json()

    numbers = set(
        ContactPhone.objects.for_company(company)
        .filter(contact=target)
        .values_list("phone_normalized", flat=True)
    )
    assert {"992900000002", "992555000001"} <= numbers
    addresses = set(
        ContactEmail.objects.for_company(company)
        .filter(contact=target)
        .values_list("email_normalized", flat=True)
    )
    assert {"source@example.com", "extra@example.com"} <= addresses

    target.refresh_from_db()
    assert target.primary_phone == "992900000001"  # ҳадаф аз они худро нигоҳ дошт


def test_merge_field_choices_take_source_values(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    target, source, _unit = _linked_pair(company, owner)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{target.id}/merge/",
        _merge_body(source, target, field_choices={"city": "source", "first_name": "source"}),
        format="json",
    )
    assert resp.status_code == 200, resp.json()
    target.refresh_from_db()
    assert target.city == "Хуҷанд"
    assert target.first_name == "Alisher"


def test_merge_with_stale_target_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    target, source, _unit = _linked_pair(company, owner)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{target.id}/merge/",
        _merge_body(source, target, expected_version=99),
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"
    source.refresh_from_db()
    assert source.archived_at is None  # rollback: ҳеҷ чиз тағйир наёфт


def test_merge_with_stale_source_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    target, source, _unit = _linked_pair(company, owner)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{target.id}/merge/",
        _merge_body(source, target, expected_source_version=99),
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"
    assert Lead.objects.for_company(company).filter(contact=source).count() == 1


def test_merge_requires_permission(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    target, source, _unit = _linked_pair(company, owner)
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")  # crm_contact.merge надорад
    client = auth_client(agent, company)
    resp = client.post(f"{URL}{target.id}/merge/", _merge_body(source, target), format="json")
    assert resp.status_code == 403


def test_merge_with_itself_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{contact.id}/merge/",
        _merge_body(contact, contact),
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "contact_merge_conflict"


def test_merge_rejects_unknown_field_choice(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    target, source, _unit = _linked_pair(company, owner)
    client = auth_client(owner, company)
    resp = client.post(
        f"{URL}{target.id}/merge/",
        _merge_body(source, target, field_choices={"row_version": "source"}),
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "validation_error"


def test_merge_is_tenant_isolated(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    target = _contact(company_a, primary_phone="992900000011", email="t@example.com")
    foreign = _contact(company_b, primary_phone="992900000012", email="f@example.com")
    client = auth_client(owner_a, company_a)
    resp = client.post(f"{URL}{target.id}/merge/", _merge_body(foreign, target), format="json")
    assert resp.status_code == 404


def test_merge_records_masked_audit(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    target, source, _unit = _linked_pair(company, owner)
    client = auth_client(owner, company)
    resp = client.post(f"{URL}{target.id}/merge/", _merge_body(source, target), format="json")
    assert resp.status_code == 200, resp.json()
    event = AuditEvent.objects.filter(action="crm_contact.merged").latest("created_at")
    assert event.old_values["source"]["primary_phone"] == "+992•••••0002"
    assert event.new_values["merge"]["moved"]["leads"] == 1
    assert event.reason == "як шахс ду бор сабт шуд"


def test_merge_of_archived_target_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    target, source, _unit = _linked_pair(company, owner)
    client = auth_client(owner, company)
    client.post(
        f"{URL}{target.id}/archive/", {"expected_version": target.row_version}, format="json"
    )
    target.refresh_from_db()
    resp = client.post(f"{URL}{target.id}/merge/", _merge_body(source, target), format="json")
    assert resp.status_code == 409
    assert resp.json()["error"]["details"]["reason"] == "target_archived"


# --- 8. Филтр ва ҷустуҷӯ -------------------------------------------------------
def test_filter_by_city_and_vip(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _contact(company, city="Душанбе", is_vip=True)
    _contact(company, primary_phone="992900000003", email="b@example.com", city="Хуҷанд")
    client = auth_client(owner, company)
    body = client.get(f"{URL}?city=Душанбе&is_vip=true").json()
    assert body["count"] == 1
    assert body["results"][0]["city"] == "Душанбе"


def test_search_by_phone_fragment(make_company, auth_client):
    """Ҷустуҷӯ бо шакли форматшудаи рақам низ кор мекунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    _contact(company)
    _contact(company, primary_phone="992900000004", email="other@example.com")
    client = auth_client(owner, company)
    body = client.get(f"{URL}?search=44 600").json()
    assert body["count"] == 1
    assert body["results"][0]["primary_phone"] == "+992•••••6161"


def test_search_with_incidental_digit_does_not_bleed_into_phones(make_company, auth_client):
    """*** Ном бо рақами тасодуфӣ ба ҷустуҷӯи телефон табдил намеёбад. ***

    Регрессия: ибораи «Barno-X5Y» (ном + рақами тасодуфӣ) пештар ба шохаи
    телефон меафтод — «5» аз он бурида мешуд ва ҲАМАИ контактҳои дорои «5» дар
    телефон бармегаштанд. Дар рӯйхати калон натиҷаи аслӣ аз саҳифа берун
    мемонд (маҳз ҳамин picker-ҳои CRM-ро дар E2E ноустувор мекард). Шохаи
    телефон танҳо барои ибораи телефонмонанд (рақам ва ҷудокунандаҳо) аст.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    _contact(company)  # телефонаш 992446006161 — рақами «5» надорад
    # Телефон чун дар база: НОРМАЛИЗАТСИЯшуда (танҳо рақам) нигоҳ дошта мешавад.
    _contact(
        company,
        primary_phone="992555555555",
        email="five@example.com",
        last_name="Barno-X5Y",
        display_name="Barno-X5Y",
    )
    client = auth_client(owner, company)

    # Ном бо рақам: танҳо мувофиқати НОМ, на ҳамаи телефонҳои дорои «5».
    body = client.get(f"{URL}?search=Barno-X5Y").json()
    assert body["count"] == 1
    assert body["results"][0]["display_name"] == "Barno-X5Y"

    # Худи рақами тасодуфӣ ҳамчун ибораи телефонмонанд кор мекунад.
    assert client.get(f"{URL}?search=5555").json()["count"] == 1


def test_search_by_document_reference(make_company, auth_client):
    """Ҷустуҷӯ аз рӯи ҳуҷҷат қарордоди РАСМӢ аст, на тасодуф.

    Маркерҳои устувори demo (``DEMO-DOC-001``) ва дарёфти муштарӣ бо рақами
    шиноснома маҳз ба ҳамин такя мекунанд. Пештар чунин ибора танҳо аз ҳисоби
    шохаи телефонӣ (рақамҳои «001» дар телефонҳои бегона) натиҷа медод.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    _contact(company)  # document_reference: passport ****1234
    _contact(
        company,
        primary_phone="992377777777",
        email="doc@example.com",
        last_name="Мансурова",
        display_name="Мансурова Дилором",
        document_reference="DEMO-DOC-042",
    )
    client = auth_client(owner, company)

    body = client.get(f"{URL}?search=DEMO-DOC-042").json()
    assert body["count"] == 1
    assert body["results"][0]["display_name"] == "Мансурова Дилором"

    # Мутобиқати қисмӣ низ кор мекунад (ҳамон рафторе, ки e2e истифода мебарад).
    assert client.get(f"{URL}?search=DEMO-DOC-").json()["count"] == 1


def test_search_by_name(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _contact(company)
    _contact(
        company,
        primary_phone="992900000005",
        email="z@example.com",
        last_name="Zaripov",
        display_name="Zaripov Ali",
    )
    client = auth_client(owner, company)
    body = client.get(f"{URL}?search=Zaripov").json()
    assert body["count"] == 1


def test_filter_by_created_at_range(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    client = auth_client(owner, company)
    after = quote(contact.created_at.isoformat())
    assert client.get(f"{URL}?created_after={after}").json()["count"] == 1
    future = quote("2099-01-01T00:00:00+00:00")
    assert client.get(f"{URL}?created_after={future}").json()["count"] == 0
