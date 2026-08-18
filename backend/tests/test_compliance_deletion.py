"""Несткунии ҳисоб (``AccountDeletionRequest``) — дархост, интизорӣ, иҷро.

Ин маҷмӯа се чизи асосиро мустаҳкам мекунад:

1. **Ваъда бо амал баробар аст.** Ошкорнома мегӯяд «анонимизатсия, на ҳазфи
   пурра» ва тестҳо маҳз ҳаминро месанҷанд: сатри контакт МЕМОНАД, вале ном ва
   телефони он НЕСТ мешавад.
2. **Ҳеҷ маълумоти ширкати дигар даст намехӯрад** — ҷои асосии хатар.
3. **Давраи интизорӣ воқеӣ аст**: то ``execute_after`` ҳеҷ чиз рӯй намедиҳад ва
   бекор кардан мумкин мебошад.
"""

from __future__ import annotations

import json
from datetime import timedelta
from decimal import Decimal

import pytest
from django.test import override_settings
from django.utils import timezone

from apps.accounts.models import User
from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.companies.models import Company
from apps.compliance import services_deletion as services
from apps.compliance.models import AccountDeletionRequest, DeletionScope
from apps.compliance.tasks import process_due_account_deletions
from apps.crm.models import ContactPhone, CRMContact
from apps.files.models import FileObject
from apps.memberships.models import Membership

from .test_compliance_export import checker, contact, grant

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/compliance/deletion-requests/"

_SEQ = {"res": 0, "unit": 0}


# --- ёрирасонҳо ---------------------------------------------------------------
#: Дархост ТАНҲО ҳангоми фаъол будани иҷрокунанда қабул мешавад — вагарна
#: ``request_deletion`` 503 медиҳад (ниг. ``test_request_is_refused_when_the
#: _executor_is_disabled``). Ҳамаи тестҳои давраи ҳаёт маҳз ҳамин ҳолати
#: «фаъол»-ро тафтиш мекунанд, бинобар ин байрақ дар ёрирасон гузошта мешавад
#: ва ба settings-и воқеӣ ҳеҷ дахл надорад.
DELETION_ON = override_settings(COMPLIANCE_DELETION_ENABLED=True)


def request_deletion(company, actor, membership, *, scope=DeletionScope.COMPANY, **extra):
    with DELETION_ON:
        return services.request_deletion(
            company=company,
            actor=actor,
            scope=scope,
            has_permission=checker(membership),
            **extra,
        )


def due_now(row: AccountDeletionRequest) -> AccountDeletionRequest:
    """Давраи интизориро ба гузашта мебарад — бе интизории воқеӣ дар тест."""
    AccountDeletionRequest.objects.filter(pk=row.pk).update(
        execute_after=timezone.now() - timedelta(minutes=1)
    )
    row.refresh_from_db()
    return row


def reservation_with_price(company) -> object:
    """Сатри МОЛИЯВӢ бо маблағ — далели он, ки он пас аз несткунӣ мемонад."""
    from apps.projects.models import Project
    from apps.properties.models import Building, Unit
    from apps.reservations.models import Reservation

    _SEQ["unit"] += 1
    _SEQ["res"] += 1
    tag = f"CMP{_SEQ['unit']}"
    project = Project.objects.create(company=company, name=tag, code=tag)
    building = Building.objects.create(company=company, project=project, name=tag, code=tag)
    unit = Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=tag,
        status=Unit.Status.AVAILABLE,
        base_price=Decimal("100000.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )
    return Reservation.objects.create(
        company=company,
        contact=contact(company),
        unit=unit,
        reservation_number=f"CMP-{_SEQ['res']:05d}",
        final_price_snapshot=Decimal("100000.00"),
    )


# --- ошкорнома ----------------------------------------------------------------
@override_settings(COMPLIANCE_DELETION_ENABLED=True)
def test_disclosure_never_promises_full_erasure():
    disclosure = services.effect_disclosure()

    assert disclosure["effect"] == AccountDeletionRequest.Effect.ANONYMIZE
    assert disclosure["execution_enabled"] is True
    assert disclosure["grace_days"] > 0
    assert "нест карда мешавад" in disclosure["summary"]
    # Ошкорнома ҲАТМАН мегӯяд, ки чӣ МЕМОНАД.
    assert {"financial", "audit", "billing", "files"} <= set(disclosure["retained"])


@override_settings(COMPLIANCE_DELETION_ENABLED=False)
def test_disclosure_does_not_promise_a_date_while_the_executor_is_off():
    """Ҳангоми хомӯш будани иҷрокунанда ошкорнома санаро ваъда НАМЕДИҲАД."""
    disclosure = services.effect_disclosure()

    assert disclosure["execution_enabled"] is False
    # Рақами давраи интизорӣ ваъдаи иҷронашаванда мешуд — ``null``.
    assert disclosure["grace_days"] is None
    assert "фаъол НЕСТ" in disclosure["summary"]
    # Ваъда ҳамоно шартӣ аст, вале матни «чӣ мемонад» тағйир намеёбад.
    assert {"financial", "audit", "billing", "files"} <= set(disclosure["retained"])


# --- дархост ва давраи интизорӣ -----------------------------------------------
def test_request_starts_a_grace_period(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))

    row = request_deletion(company, owner, membership, reason="ширкат баста мешавад")

    assert row.status == AccountDeletionRequest.Status.PENDING
    assert row.effect == AccountDeletionRequest.Effect.ANONYMIZE
    assert row.execute_after > timezone.now()
    assert AuditEvent.objects.filter(
        company=company, action="compliance_deletion.requested", severity="critical"
    ).exists()


def test_company_deletion_requires_permission(make_company, make_user):
    company, _owner, _ = make_company()
    stranger = make_user()
    membership = grant(company, stranger, ())

    with pytest.raises(err.PermissionDenied) as exc:
        request_deletion(company, stranger, membership)

    assert exc.value.details["required_permission"] == "compliance.request_deletion"


@override_settings(COMPLIANCE_DELETION_ENABLED=False)
def test_request_is_refused_while_the_executor_is_disabled(make_company):
    """Ваъдаи иҷронашаванда дода намешавад — ҳеҷ сатр, ҳеҷ ``execute_after``.

    Регрессия: endpoint 201 бо ``execute_after = now + 30 days`` бармегардонд,
    дар ҳоле ки ``process_due_account_deletions`` пушти
    ``COMPLIANCE_DELETION_ENABLED`` хомӯш аст ва дархост АБАДӢ дар ``pending``
    мемонд — бе email, бе ``error_note``, бе ҳеҷ сигнал ба корбар.
    """
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))

    with pytest.raises(err.AppError) as exc:
        services.request_deletion(
            company=company,
            actor=owner,
            scope=DeletionScope.COMPANY,
            has_permission=checker(membership),
        )

    assert exc.value.code == "compliance_deletion_unavailable"
    assert exc.value.http_status == 503
    assert not AccountDeletionRequest.all_objects.filter(company=company).exists()


@override_settings(ROOT_URLCONF="tests.compliance_urls", COMPLIANCE_DELETION_ENABLED=False)
def test_http_request_is_503_while_the_executor_is_disabled(make_company, auth_client):
    company, owner, _ = make_company(name="Gamma", slug="gamma-off")
    grant(company, owner, ("compliance.request_deletion",))

    response = auth_client(owner, company).post(
        URL, {"scope": "company", "acknowledge_effect": True}, format="json"
    )

    assert response.status_code == 503, response.data
    assert response.data["error"]["code"] == "compliance_deletion_unavailable"
    assert not AccountDeletionRequest.all_objects.filter(company=company).exists()


def test_second_open_request_is_rejected(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    request_deletion(company, owner, membership)

    with pytest.raises(err.AppError) as exc:
        request_deletion(company, owner, membership)

    assert exc.value.code == "compliance_deletion_exists"
    assert exc.value.http_status == 409


def test_cancel_inside_grace_period(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    row = request_deletion(company, owner, membership)

    cancelled = services.cancel_deletion(row=row, actor=owner)

    assert cancelled.status == AccountDeletionRequest.Status.CANCELLED
    assert cancelled.cancelled_by_id == owner.pk
    assert AuditEvent.objects.filter(
        company=company, action="compliance_deletion.cancelled"
    ).exists()


def test_cancel_of_an_admin_request_needs_the_admin_permission(make_company, make_user):
    """Оинаи гейти сохтан: амри маъмурро танҳо маъмур бекор карда метавонад.

    Регрессия (F5): ``cancel_deletion`` ҳеҷ санҷиши иҷозат надошт. Корманде, ки
    маъмур несткунии ҳисоби ӯро ба нақша гирифта буд, онро БЕ ҳеҷ иҷозат бекор
    карда метавонист — танҳо маҳдудияти ``get_queryset`` мемонд, ки маҳз сатри
    ХУДИ ӯро НИШОН медиҳад.
    """
    company, owner, _ = make_company()
    admin_membership = grant(company, owner, ("compliance.request_deletion",))
    employee = make_user()
    employee_membership = grant(company, employee, ())
    row = request_deletion(
        company,
        owner,
        admin_membership,
        scope=DeletionScope.USER,
        subject_user_id=str(employee.pk),
    )

    with pytest.raises(err.PermissionDenied) as exc:
        services.cancel_deletion(
            row=row, actor=employee, has_permission=checker(employee_membership)
        )

    assert exc.value.details["required_permission"] == "compliance.request_deletion"
    row.refresh_from_db()
    assert row.status == AccountDeletionRequest.Status.PENDING

    # Маъмур ҳамон сатрро бекор карда МЕТАВОНАД.
    cancelled = services.cancel_deletion(
        row=row, actor=owner, has_permission=checker(admin_membership)
    )
    assert cancelled.status == AccountDeletionRequest.Status.CANCELLED


def test_self_service_cancel_still_works_without_any_permission(make_company, make_user):
    """Худхидматӣ вайрон намешавад: дархосткунанда ҳамеша бекор карда метавонад."""
    company, owner, _ = make_company()
    grant(company, owner, ("compliance.request_deletion",))
    employee = make_user()
    employee_membership = grant(company, employee, ())
    row = request_deletion(company, employee, employee_membership, scope=DeletionScope.USER)

    cancelled = services.cancel_deletion(
        row=row, actor=employee, has_permission=checker(employee_membership)
    )

    assert cancelled.status == AccountDeletionRequest.Status.CANCELLED


def test_cancel_without_a_permission_checker_is_fail_closed(make_company, make_user):
    """Даъваткунандаи фаромӯшкор дарвозаро НАМЕКУШОЯД."""
    company, owner, _ = make_company()
    admin_membership = grant(company, owner, ("compliance.request_deletion",))
    employee = make_user()
    grant(company, employee, ())
    row = request_deletion(
        company,
        owner,
        admin_membership,
        scope=DeletionScope.USER,
        subject_user_id=str(employee.pk),
    )

    with pytest.raises(err.PermissionDenied):
        services.cancel_deletion(row=row, actor=employee)


def test_cancel_after_completion_is_rejected(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    row = request_deletion(company, owner, membership)
    AccountDeletionRequest.objects.filter(pk=row.pk).update(
        status=AccountDeletionRequest.Status.COMPLETED
    )
    row.refresh_from_db()

    with pytest.raises(err.AppError) as exc:
        services.cancel_deletion(row=row, actor=owner)

    assert exc.value.code == "compliance_deletion_not_cancellable"


def test_execution_before_grace_end_does_nothing(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    row = request_deletion(company, owner, membership)
    person = contact(company, display_name="Нозим Ҷӯраев")

    outcome = services.execute_deletion(row.pk)
    person.refresh_from_db()
    row.refresh_from_db()

    assert outcome["skipped"] is True and outcome["reason"] == "grace_active"
    assert row.status == AccountDeletionRequest.Status.PENDING
    assert person.display_name == "Нозим Ҷӯраев"


def test_last_active_member_cannot_delete_own_account(make_company):
    """Ширкат бе ҳеҷ соҳиб намемонад — хато роҳи дурустро мегӯяд."""
    company, owner, _ = make_company()
    membership = Membership.objects.get(company=company, user=owner)

    with pytest.raises(err.AppError) as exc:
        request_deletion(company, owner, membership, scope=DeletionScope.USER)

    assert exc.value.code == "compliance_last_member"
    assert exc.value.details["scope"] == DeletionScope.COMPANY


# --- иҷро: ширкат -------------------------------------------------------------
def test_company_deletion_anonymises_pii_but_keeps_the_row(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    person = contact(company, display_name="Азиз Каримов", email="aziz@example.com")
    ContactPhone.objects.create(company=company, contact=person, phone_normalized="992900111333")
    row = due_now(request_deletion(company, owner, membership))

    services.execute_deletion(row.pk)

    person.refresh_from_db()
    assert CRMContact.all_objects.filter(pk=person.pk).exists(), "сатр бояд МОНАД"
    assert person.display_name == ""
    assert person.primary_phone == ""
    assert person.email == ""
    # Ҷадвали ПОКИ PII тамоман меравад.
    assert not ContactPhone.all_objects.filter(contact=person).exists()


def test_company_deletion_closes_access(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    row = due_now(request_deletion(company, owner, membership))

    services.execute_deletion(row.pk)

    company_row = Company.all_objects.get(pk=company.pk)
    assert company_row.status == Company.Status.ARCHIVED
    assert company_row.deleted_at is not None
    assert company_row.legal_name == "" and company_row.tax_number == ""
    assert company_row.slug.startswith("deleted-")
    assert (
        Membership.all_objects.get(company=company, user=owner).status == Membership.Status.REVOKED
    )
    owner.refresh_from_db()
    assert owner.is_active is False
    assert owner.email.endswith("@deleted.invalid")


def test_company_deletion_keeps_financial_and_audit_records(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    reservation = reservation_with_price(company)
    audit_before = AuditEvent.objects.filter(company=company).count()
    row = due_now(request_deletion(company, owner, membership))

    services.execute_deletion(row.pk)

    reservation.refresh_from_db()
    assert reservation.final_price_snapshot == Decimal("100000.00")
    assert AuditEvent.objects.filter(company=company).count() >= audit_before
    assert AuditEvent.objects.filter(
        company=company, action="compliance_deletion.completed", severity="critical"
    ).exists()


def test_company_deletion_soft_deletes_files_for_the_existing_purge_task(make_company):
    """Системаи дуюми тозакунӣ сохта намешавад — ``purge_deleted_files`` кофист."""
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    file_object = FileObject.objects.create(
        company=company,
        category="general",
        original_filename="passport.pdf",
        object_key=f"companies/{company.pk}/general/x1",
        bucket="test",
        content_type="application/pdf",
        size=10,
        status=FileObject.Status.READY,
    )
    row = due_now(request_deletion(company, owner, membership))

    services.execute_deletion(row.pk)

    file_object.refresh_from_db()
    assert file_object.deleted_at is not None
    assert file_object.status == FileObject.Status.DELETED
    assert file_object.purged_at is None, "байтҳоро retention мебарорад, на мо"


def test_company_deletion_never_touches_another_company(make_company):
    """Муҳимтарин кафолат: ҳамсоя ҳатто як майдонро аз даст намедиҳад."""
    company, owner, _ = make_company(name="Alpha", slug="alpha-del")
    other, other_owner, _ = make_company(name="Beta", slug="beta-del")
    membership = grant(company, owner, ("compliance.request_deletion",))
    neighbour = contact(other, display_name="Ҳамсоя Бегона", email="neighbour@example.com")
    row = due_now(request_deletion(company, owner, membership))

    services.execute_deletion(row.pk)

    neighbour.refresh_from_db()
    other.refresh_from_db()
    other_owner.refresh_from_db()
    assert neighbour.display_name == "Ҳамсоя Бегона"
    assert neighbour.email == "neighbour@example.com"
    assert other.status == Company.Status.ACTIVE and other.deleted_at is None
    assert other_owner.is_active is True
    assert (
        Membership.objects.get(company=other, user=other_owner).status == Membership.Status.ACTIVE
    )


def test_completed_request_reports_what_was_touched(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    contact(company)
    row = due_now(request_deletion(company, owner, membership, reason="сабаби шахсӣ"))

    services.execute_deletion(row.pk)
    row.refresh_from_db()

    assert row.status == AccountDeletionRequest.Status.COMPLETED
    assert row.completed_at is not None
    assert row.result["crm_contacts"] == 1
    assert row.result["company"] == 1
    assert "users_anonymized" in row.result and "users_retained" in row.result
    # Матни озоди корбар низ бо ҳамин амал меравад.
    assert row.reason == ""


def test_execution_is_idempotent(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    row = due_now(request_deletion(company, owner, membership))

    first = services.execute_deletion(row.pk)
    second = services.execute_deletion(row.pk)

    assert first["status"] == AccountDeletionRequest.Status.COMPLETED
    assert second.get("skipped") is True


# --- иҷро: як корбар ----------------------------------------------------------
def test_user_deletion_anonymises_only_that_user(make_company, make_user):
    company, owner, _ = make_company()
    subject = make_user(email="leaving@example.com")
    grant(company, subject, ())
    colleague = make_user(email="staying@example.com")
    grant(company, colleague, ())
    membership = grant(company, owner, ("compliance.request_deletion",))
    row = due_now(
        request_deletion(
            company,
            owner,
            membership,
            scope=DeletionScope.USER,
            subject_user_id=str(subject.pk),
        )
    )

    services.execute_deletion(row.pk)

    subject.refresh_from_db()
    colleague.refresh_from_db()
    assert subject.is_active is False and subject.email.endswith("@deleted.invalid")
    assert colleague.is_active is True and colleague.email == "staying@example.com"
    assert (
        Membership.all_objects.get(company=company, user=subject).status
        == Membership.Status.REVOKED
    )
    assert Membership.objects.get(company=company, user=colleague).status == (
        Membership.Status.ACTIVE
    )
    assert Company.all_objects.get(pk=company.pk).deleted_at is None, "ширкат даст намехӯрад"


def test_user_with_another_company_keeps_the_global_account(make_company, make_user):
    """Несткунӣ дар ширкати A набояд ҳисоби корбарро дар ширкати B бикушад."""
    company, owner, _ = make_company(name="Alpha", slug="alpha-u")
    other, _other_owner, _ = make_company(name="Beta", slug="beta-u")
    subject = make_user(email="both@example.com")
    grant(company, subject, ())
    grant(other, subject, ())
    membership = grant(company, owner, ("compliance.request_deletion",))
    row = due_now(
        request_deletion(
            company,
            owner,
            membership,
            scope=DeletionScope.USER,
            subject_user_id=str(subject.pk),
        )
    )

    services.execute_deletion(row.pk)
    row.refresh_from_db()
    subject.refresh_from_db()

    assert subject.email == "both@example.com"
    assert subject.is_active is True
    assert row.result["users_retained"] == 1
    assert row.result["users_anonymized"] == 0
    # Дастрасӣ маҳз дар ҳамин ширкат баста мешавад.
    assert (
        Membership.all_objects.get(company=company, user=subject).status
        == Membership.Status.REVOKED
    )
    assert Membership.objects.get(company=other, user=subject).status == Membership.Status.ACTIVE


def test_user_deletion_for_stranger_is_404(make_company, make_user):
    company, owner, _ = make_company(name="Alpha", slug="alpha-s")
    _other, other_owner, _ = make_company(name="Beta", slug="beta-s")
    membership = grant(company, owner, ("compliance.request_deletion",))

    with pytest.raises(err.NotFound):
        request_deletion(
            company,
            owner,
            membership,
            scope=DeletionScope.USER,
            subject_user_id=str(other_owner.pk),
        )


# --- task-и даврӣ -------------------------------------------------------------
def test_task_is_disabled_by_default(make_company):
    """Хомӯш будани пешфарз — ҳамон қоидаи ``AUDIT_RETENTION_ENABLED``."""
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))
    person = contact(company, display_name="Даст нахӯрад")
    due_now(request_deletion(company, owner, membership))

    result = process_due_account_deletions()
    person.refresh_from_db()

    assert result["enabled"] is False
    assert result["would_process"] == 1 and result["processed"] == 0
    assert person.display_name == "Даст нахӯрад"


@override_settings(COMPLIANCE_DELETION_ENABLED=True)
def test_enabled_task_processes_due_requests_only(make_company):
    company, owner, _ = make_company(name="Alpha", slug="alpha-t")
    other, other_owner, _ = make_company(name="Beta", slug="beta-t")
    membership = grant(company, owner, ("compliance.request_deletion",))
    other_membership = grant(other, other_owner, ("compliance.request_deletion",))
    due_now(request_deletion(company, owner, membership))
    fresh = request_deletion(other, other_owner, other_membership)

    result = process_due_account_deletions()
    fresh.refresh_from_db()

    assert result["processed"] == 1
    assert fresh.status == AccountDeletionRequest.Status.PENDING
    assert Company.all_objects.get(pk=other.pk).deleted_at is None


# --- audit --------------------------------------------------------------------
def test_audit_never_stores_the_free_text_reason(make_company):
    """``reason`` матни озоди корбар аст ва ба журнал намеравад."""
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.request_deletion",))

    request_deletion(company, owner, membership, reason="Раҳима Салимова 992900777888")

    payload = json.dumps(
        list(
            AuditEvent.objects.filter(
                company=company, action__startswith="compliance_deletion"
            ).values("action", "old_values", "new_values", "metadata", "reason", "entity_label")
        ),
        default=str,
        ensure_ascii=False,
    )
    assert "Раҳима" not in payload
    assert "992900777888" not in payload


# --- сатҳи HTTP ---------------------------------------------------------------
@override_settings(ROOT_URLCONF="tests.compliance_urls", COMPLIANCE_DELETION_ENABLED=True)
def test_http_disclosure_and_request_flow(make_company, auth_client):
    company, owner, _ = make_company()
    grant(company, owner, ("compliance.request_deletion",))
    client = auth_client(owner, company)

    disclosure = client.get(f"{URL}disclosure/")
    assert disclosure.status_code == 200
    assert disclosure.data["effect"] == "anonymize"

    created = client.post(URL, {"scope": "company", "acknowledge_effect": True}, format="json")
    assert created.status_code == 201, created.data
    assert created.data["status"] == AccountDeletionRequest.Status.PENDING
    # Ҳатто дар экрани «қабул шуд» ҳамон матни рост такрор мешавад.
    assert created.data["disclosure"]["effect"] == "anonymize"
    assert "reason" not in created.data

    cancelled = client.post(f"{URL}{created.data['id']}/cancel/", {}, format="json")
    assert cancelled.status_code == 200
    assert cancelled.data["status"] == AccountDeletionRequest.Status.CANCELLED


@override_settings(ROOT_URLCONF="tests.compliance_urls", COMPLIANCE_DELETION_ENABLED=True)
def test_http_request_without_acknowledgement_is_400(make_company, auth_client):
    company, owner, _ = make_company()
    grant(company, owner, ("compliance.request_deletion",))

    response = auth_client(owner, company).post(
        URL, {"scope": "company", "acknowledge_effect": False}, format="json"
    )

    assert response.status_code == 400


@override_settings(ROOT_URLCONF="tests.compliance_urls")
def test_http_other_company_request_is_404(make_company, auth_client):
    company, owner, _ = make_company(name="Alpha", slug="alpha-h")
    other, other_owner, _ = make_company(name="Beta", slug="beta-h")
    membership = grant(other, other_owner, ("compliance.request_deletion",))
    grant(company, owner, ("compliance.request_deletion",))
    theirs = request_deletion(other, other_owner, membership)

    response = auth_client(owner, company).get(f"{URL}{theirs.pk}/")

    assert response.status_code == 404


@override_settings(ROOT_URLCONF="tests.compliance_urls", COMPLIANCE_DELETION_ENABLED=True)
def test_http_cancel_is_gated_and_tenant_isolated(make_company, make_user, auth_client):
    """Се ҳолат дар як ҷо: камимтиёз → 403, tenant-и дигар → 404, маъмур → 200."""
    company, owner, _ = make_company(name="Delta", slug="delta-c")
    other, other_owner, _ = make_company(name="Epsilon", slug="epsilon-c")
    grant(other, other_owner, ("compliance.request_deletion",))
    admin_membership = grant(company, owner, ("compliance.request_deletion",))
    employee = make_user()
    grant(company, employee, ())
    row = request_deletion(
        company,
        owner,
        admin_membership,
        scope=DeletionScope.USER,
        subject_user_id=str(employee.pk),
    )
    path = f"{URL}{row.pk}/cancel/"

    denied = auth_client(employee, company).post(path, {}, format="json")
    cross = auth_client(other_owner, other).post(path, {}, format="json")
    allowed = auth_client(owner, company).post(path, {}, format="json")

    assert denied.status_code == 403, denied.data
    assert denied.data["error"]["code"] == "permission_denied"
    # Ширкати дигар сатрро УМУМАН намебинад — 404, на 403 (06-api/errors.md §14).
    assert cross.status_code == 404, cross.data
    assert allowed.status_code == 200, allowed.data
    assert allowed.data["status"] == AccountDeletionRequest.Status.CANCELLED


def test_user_without_admin_permission_sees_only_own_requests(make_company, make_user):
    company, owner, _ = make_company()
    admin_membership = grant(company, owner, ("compliance.request_deletion",))
    employee = make_user()
    employee_membership = grant(company, employee, ())
    mine = request_deletion(
        company,
        employee,
        employee_membership,
        scope=DeletionScope.USER,
    )
    theirs = request_deletion(company, owner, admin_membership)

    visible = services.visible_deletion_requests(
        company=company, actor=employee, has_permission=checker(employee_membership)
    )
    admin_view = services.visible_deletion_requests(
        company=company, actor=owner, has_permission=checker(admin_membership)
    )

    assert set(visible.values_list("pk", flat=True)) == {mine.pk}
    assert {mine.pk, theirs.pk} <= set(admin_view.values_list("pk", flat=True))


def test_anonymized_user_row_is_untraceable(make_company, make_user):
    company, owner, _ = make_company()
    subject = make_user(email="trace@example.com", first_name="Ном", last_name="Насаб")
    grant(company, subject, ())
    membership = grant(company, owner, ("compliance.request_deletion",))
    row = due_now(
        request_deletion(
            company,
            owner,
            membership,
            scope=DeletionScope.USER,
            subject_user_id=str(subject.pk),
        )
    )

    services.execute_deletion(row.pk)

    fresh = User.objects.get(pk=subject.pk)
    assert fresh.first_name == "" and fresh.last_name == ""
    assert fresh.phone == "" and fresh.phone_normalized == ""
    assert not fresh.check_password("Str0ng-Passw0rd!")
    assert not fresh.has_usable_password()
