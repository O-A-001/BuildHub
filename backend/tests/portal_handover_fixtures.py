"""Сохтмони муҳити ягона барои тестҳои Phase 9.8–9.9.

ҚАСДАН НОМИ ``test_*`` НАДОРАД: pytest онро ҳамчун файли тест ҷамъ намекунад
(ҳамон қарори ``tests/public_search_fixtures.py``). Чор файли тест
(``test_portal_handover``, ``test_portal_warranty``, ``test_portal_dashboard``,
``test_portal_uploads``) ҳамин муҳитро тақсим мекунанд — вагарна ҳар файл
150 сатри такрории «ширкат + муштарӣ + квартира + шартнома»-ро мебурд ва
ҳар ислоҳ дар чор ҷо иҷро мешуд.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from typing import Any

from apps.authentication import services as auth_services
from apps.construction.models_progress import ProgressSnapshot
from apps.crm.models import CRMContact
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.portal import services_customer, services_progress, services_property
from apps.portal.models_contract import CustomerContractStatus, CustomerContractType
from apps.portal.models_progress import CustomerProgressPublication
from apps.projects.models import Project
from apps.properties.models import Building, Floor, Unit

PASSWORD = "Str0ng-Passw0rd!"

PORTAL_ACTIVATE = "/api/v1/portal/auth/activate/"
PORTAL_HANDOVER = "/api/v1/portal/handover/"
PORTAL_WARRANTY = "/api/v1/portal/warranty/"
PORTAL_DASHBOARD = "/api/v1/portal/dashboard/"
PORTAL_UPLOAD_PRESIGN = "/api/v1/portal/uploads/presign/"
PORTAL_UPLOAD_COMPLETE = "/api/v1/portal/uploads/complete/"
STAFF_HANDOVERS = "/api/v1/customers/handovers/"
STAFF_WARRANTY_PERIODS = "/api/v1/customers/warranty-periods/"
STAFF_WARRANTY_REQUESTS = "/api/v1/customers/warranty-requests/"
STAFF_FILES = "/api/v1/files/"

_SEQ = {"n": 0}


def next_seq() -> int:
    _SEQ["n"] += 1
    return _SEQ["n"]


def staff_member(company, user, role="director"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def build_tree(company, *, code=None, number="12"):
    """Лоиҳа + бино + ошёна + квартира."""
    code = code or f"P{next_seq()}"
    project = Project.objects.create(company=company, name="Лоиҳа", code=code)
    building = Building.objects.create(
        company=company, project=project, name="Бинои A", code=f"B{code}", address="Душанбе"
    )
    floor = Floor.objects.create(company=company, building=building, number=3, label="3")
    unit = Unit.objects.create(
        company=company,
        project=project,
        building=building,
        floor=floor,
        number=number,
        status=Unit.Status.SOLD,
        rooms=2,
        floor_number=3,
        total_area=Decimal("64.50"),
        living_area=Decimal("40.00"),
        currency="TJS",
        base_price=Decimal("500000.00"),
        final_price=Decimal("500000.00"),
        current_price=Decimal("500000.00"),
    )
    return project, building, unit


def make_customer(company, actor, *, email=None, phone=None):
    seq = next_seq()
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name="Муштарӣ",
        email=email or f"c{seq}@example.com",
        primary_phone=phone or f"9924460{seq:05d}",
        notes="ёддошти дохилӣ",
    )
    return services_customer.create_customer(company=company, contact=contact, actor=actor)


def activate(api, company, customer, actor):
    _invitation, raw = services_customer.invite_customer(customer=customer, actor=actor)
    resp = api.post(
        PORTAL_ACTIVATE,
        {"token": raw, "password": PASSWORD},
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert resp.status_code == 200, resp.content
    customer.refresh_from_db()
    return customer


def portal_client(company, customer):
    from rest_framework.test import APIClient

    client = APIClient()
    access, _refresh, _session = auth_services.issue_tokens(customer.user, company=company)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
    return client


def link_property(company, customer, unit, actor):
    return services_property.link_property(
        company=company, customer=customer, unit=unit, actor=actor
    )


def activate_link(link, actor):
    """Алоқаро то ``active`` мебарад — ҳолати воқеии пеш аз супоридан.

    Матритсаи 9.2: ``reserved → contract_pending → contracted → active``.
    """
    from apps.portal.models_property import PropertyLinkStatus

    for to_status in (
        PropertyLinkStatus.CONTRACT_PENDING,
        PropertyLinkStatus.CONTRACTED,
        PropertyLinkStatus.ACTIVE,
    ):
        link = services_property.transition_property(
            link=link,
            to_status=to_status,
            expected_version=link.row_version,
            actor=actor,
        )
    return link


def sign_contract(company, customer, link, actor):
    """Шартномаи ИМЗОШУДА — дарвозаи якуми омодагӣ (§63)."""
    from apps.portal import services_contract

    contract = services_contract.create_contract(
        company=company,
        customer=customer,
        property=link,
        contract_type=CustomerContractType.SALE_CONTRACT,
        contract_value=Decimal("0.00"),
        actor=actor,
    )
    # ``signed`` бе санади боркардашуда рад мешавад (``_ensure_signature_evidence``).
    services_contract.attach_document(
        company=company,
        customer=customer,
        file=make_file(company, actor, category="contract", name="contract.pdf"),
        title="Шартнома",
        contract=contract,
        actor=actor,
    )
    # Матритсаи 9.3: draft → prepared → sent_to_customer → awaiting_signature → signed.
    for to_status in (
        CustomerContractStatus.PREPARED,
        CustomerContractStatus.SENT_TO_CUSTOMER,
        CustomerContractStatus.AWAITING_SIGNATURE,
        CustomerContractStatus.SIGNED,
    ):
        contract = services_contract.transition_contract(
            contract=contract,
            to_status=to_status,
            expected_version=contract.row_version,
            actor=actor,
        )
    return contract


def publish_progress(company, project, actor, *, percent="100.00", day=None):
    """Нашри пешрафт бо фоизи додашуда — дарвозаи сеюми омодагӣ."""
    day = day or dt.date(2026, 8, 1)
    ProgressSnapshot.objects.create(
        company=company,
        project=project,
        wbs_node=None,
        snapshot_date=day,
        method="equal",
        planned_progress=Decimal(percent),
        actual_progress=Decimal(percent),
        variance=Decimal("0.00"),
        schedule_delay_days=0,
        forecast_completion=day,
        at_risk=False,
        is_stale=False,
    )
    publication = CustomerProgressPublication.objects.create(
        company=company,
        project=project,
        building=None,
        title="Августи 2026",
        period_label="Август 2026",
        as_of_date=day,
        created_by=actor,
        updated_by=actor,
    )
    services_progress.set_translation(
        publication=publication,
        locale="tg",
        summary="Кор тамом шуд",
        body="Бино ба истифода тайёр аст.",
        actor=actor,
    )
    publication = services_progress.publication_queryset().get(pk=publication.pk)
    return services_progress.publish(
        publication, actor=actor, expected_version=publication.row_version
    )


def make_file(company, uploaded_by, *, category="payment_proof", name="proof.png", status=None):
    return FileObject.objects.create(
        company=company,
        uploaded_by=uploaded_by,
        category=category,
        original_filename=name,
        object_key=f"companies/{company.pk}/{category}/{next_seq()}-{name}",
        bucket="test",
        content_type="image/png",
        size=1024,
        status=status or FileObject.Status.READY,
        is_private=True,
    )


def ready_environment(api, make_company, *, name=None, slug=None) -> dict[str, Any]:
    """Муҳити ПУРРА, ки ҳамаи дарвозаҳои §63-ро мегузаронад."""
    seq = next_seq()
    company, owner, _membership = make_company(name or f"Acme {seq}", slug=slug or f"acme-{seq}")
    project, building, unit = build_tree(company)
    customer = activate(api, company, make_customer(company, owner), owner)
    link = link_property(company, customer, unit, owner)
    contract = sign_contract(company, customer, link, owner)
    link = activate_link(link, owner)
    return {
        "company": company,
        "owner": owner,
        "project": project,
        "building": building,
        "unit": unit,
        "customer": customer,
        "link": link,
        "contract": contract,
        "client": portal_client(company, customer),
    }
