"""Phase 9.8 — боркунии файл аз ПОРТАЛ (ислоҳи 1).

Диққати ин файл:

1. **Муштарӣ бор карда МЕТАВОНАД** — ин ислоҳи асосист: то ин мавҷ
   ``POST /files/presign-upload/`` барои муштарӣ 403 медод ва далели пардохт
   дар маҳсулот умуман кор намекард.
2. **Сарҳади кормандӣ ҲАМОНО пӯшида аст** — ислоҳ роҳи нав кушод, на
   девори мавҷударо шикаст.
3. **MIME ва категория БАСТААНД** — рӯйхати портал аз рӯйхати умумии
   ``FILE_ALLOWED_CONTENT_TYPES`` ТАНГТАР аст.
4. **Файли муштарии дигар васл намешавад** — ``uploaded_by`` санҷида
   мешавад, вагарна ID-и тахминшуда расиди каси дигарро ба далели ман
   табдил медод.
"""

from __future__ import annotations

import datetime as dt
import uuid

import pytest
from django.test import override_settings

from apps.files.models import FileObject
from apps.portal import services_property

from .portal_handover_fixtures import (
    PORTAL_UPLOAD_COMPLETE,
    PORTAL_UPLOAD_PRESIGN,
    STAFF_FILES,
    activate,
    build_tree,
    make_customer,
    make_file,
    portal_client,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]

PORTAL_PROOFS = "/api/v1/portal/payment-proofs/"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


def _env(api, make_company, *, slug="upload"):
    company, owner, _ = make_company("Upload LLC", slug=slug)
    customer = activate(api, company, make_customer(company, owner), owner)
    return company, owner, customer, portal_client(company, customer)


def _presign_body(**overrides):
    body = {
        "filename": "receipt.png",
        "content_type": "image/png",
        "size": 2048,
        "category": "payment_proof",
    }
    body.update(overrides)
    return body


# =============================================================================
# 1. Роҳи асосӣ
# =============================================================================
def test_customer_can_presign_and_complete_upload(api, make_company):
    company, _owner, customer, client = _env(api, make_company)

    presign = client.post(PORTAL_UPLOAD_PRESIGN, _presign_body(), format="json")
    assert presign.status_code == 201, presign.content
    payload = presign.json()
    assert payload["upload"]["url"]
    file_id = payload["file"]["id"]

    row = FileObject.objects.get(pk=file_id)
    # Се инвариант: муаллиф, хусусият ва категория — ҳамааш аз СЕРВЕР.
    assert row.uploaded_by_id == customer.user_id
    assert row.is_private is True
    assert row.category == "payment_proof"
    assert row.company_id == company.pk

    done = client.post(PORTAL_UPLOAD_COMPLETE, {"file_id": file_id}, format="json")
    assert done.status_code == 200, done.content
    assert done.json()["status"] == FileObject.Status.READY


def test_presign_response_hides_internal_storage_fields(api, make_company):
    _company, _owner, _customer, client = _env(api, make_company, slug="upload-hide")
    body = client.post(PORTAL_UPLOAD_PRESIGN, _presign_body(), format="json").json()
    assert "object_key" not in body["file"]
    assert "bucket" not in body["file"]
    assert "uploaded_by" not in body["file"]


# =============================================================================
# 2. Маҳдудиятҳо
# =============================================================================
def test_forbidden_mime_is_rejected_with_415(api, make_company):
    _company, _owner, _customer, client = _env(api, make_company, slug="upload-mime")
    resp = client.post(
        PORTAL_UPLOAD_PRESIGN,
        _presign_body(filename="report.xlsx", content_type="text/csv"),
        format="json",
    )
    assert resp.status_code == 415, resp.content
    assert resp.json()["error"]["code"] == "file_type_not_allowed"
    assert not FileObject.objects.filter(original_filename="report.xlsx").exists()


def test_category_outside_the_allowlist_is_rejected(api, make_company):
    _company, _owner, _customer, client = _env(api, make_company, slug="upload-cat")
    resp = client.post(PORTAL_UPLOAD_PRESIGN, _presign_body(category="general"), format="json")
    assert resp.status_code == 400, resp.content


@override_settings(PORTAL_UPLOAD_MAX_BYTES=1024)
def test_oversized_upload_is_rejected_with_413(api, make_company):
    _company, _owner, _customer, client = _env(api, make_company, slug="upload-size")
    resp = client.post(PORTAL_UPLOAD_PRESIGN, _presign_body(size=4096), format="json")
    assert resp.status_code == 413, resp.content
    assert resp.json()["error"]["code"] == "file_too_large"


def test_zero_size_is_rejected(api, make_company):
    """``size=0`` ягона роҳи гурехтан аз ҳадди умумӣ буд — ин ҷо баста аст."""
    _company, _owner, _customer, client = _env(api, make_company, slug="upload-zero")
    resp = client.post(PORTAL_UPLOAD_PRESIGN, _presign_body(size=0), format="json")
    assert resp.status_code == 400, resp.content


# =============================================================================
# 3. Сарҳади кормандӣ ҲАМОНО пӯшида
# =============================================================================
def test_customer_still_cannot_touch_the_staff_files_api(api, make_company):
    _company, _owner, _customer, client = _env(api, make_company, slug="upload-staff")
    for path, method in (
        (f"{STAFF_FILES}presign-upload/", "post"),
        (f"{STAFF_FILES}complete-upload/", "post"),
        (STAFF_FILES, "get"),
    ):
        resp = (
            getattr(client, method)(path, {}, format="json")
            if method == "post"
            else client.get(path)
        )
        assert resp.status_code == 403, (path, resp.content)
        assert resp.json()["error"]["code"] == "customer_access_denied"


# =============================================================================
# 4. Эгадории файл
# =============================================================================
def test_complete_rejects_a_file_uploaded_by_another_customer(api, make_company):
    company, owner, _alice, alice_client = _env(api, make_company, slug="upload-own")
    bob = activate(api, company, make_customer(company, owner), owner)
    bob_client = portal_client(company, bob)

    created = bob_client.post(PORTAL_UPLOAD_PRESIGN, _presign_body(), format="json")
    assert created.status_code == 201, created.content
    file_id = created.json()["file"]["id"]

    stolen = alice_client.post(PORTAL_UPLOAD_COMPLETE, {"file_id": file_id}, format="json")
    assert stolen.status_code == 404, stolen.content


def test_payment_proof_rejects_a_file_uploaded_by_another_customer(api, make_company):
    """Ҳимояи асосии ислоҳ: ID-и файли каси дигар далели ман намешавад."""
    company, owner, _ = make_company("Proof LLC", slug="upload-proof")
    _project, _building, unit = build_tree(company)
    alice = activate(api, company, make_customer(company, owner), owner)
    bob = activate(api, company, make_customer(company, owner), owner)
    link = services_property.link_property(company=company, customer=alice, unit=unit, actor=owner)

    bob_file = make_file(company, bob.user, category="payment_proof")
    resp = portal_client(company, alice).post(
        PORTAL_PROOFS,
        {
            "file": str(bob_file.pk),
            "amount_claimed": "1000.00",
            "paid_at_claimed": dt.date.today().isoformat(),
            "property": str(link.pk),
        },
        format="json",
    )
    assert resp.status_code == 404, resp.content


def test_payment_proof_rejects_a_file_from_the_wrong_category(api, make_company):
    company, owner, _ = make_company("Cat LLC", slug="upload-wrongcat")
    _project, _building, unit = build_tree(company)
    alice = activate(api, company, make_customer(company, owner), owner)
    link = services_property.link_property(company=company, customer=alice, unit=unit, actor=owner)
    wrong = make_file(company, alice.user, category="warranty_evidence")
    resp = portal_client(company, alice).post(
        PORTAL_PROOFS,
        {
            "file": str(wrong.pk),
            "amount_claimed": "1000.00",
            "paid_at_claimed": dt.date.today().isoformat(),
            "property": str(link.pk),
        },
        format="json",
    )
    assert resp.status_code == 404, resp.content


def test_complete_of_an_unknown_file_is_404(api, make_company):
    _company, _owner, _customer, client = _env(api, make_company, slug="upload-missing")
    resp = client.post(PORTAL_UPLOAD_COMPLETE, {"file_id": str(uuid.uuid4())}, format="json")
    assert resp.status_code == 404, resp.content


def test_anonymous_cannot_presign(api, make_company):
    company, _owner, _ = make_company("Anon LLC", slug="upload-anon")
    resp = api.post(
        PORTAL_UPLOAD_PRESIGN,
        _presign_body(),
        format="json",
        HTTP_X_COMPANY_ID=str(company.id),
    )
    assert resp.status_code == 401, resp.content


def test_staff_member_cannot_use_the_portal_upload_endpoint(api, make_company, auth_client):
    """Дарвоза ДУТАРАФА аст: корманд низ ба сарҳади портал роҳ надорад."""
    # ``provision_company`` аллакай ба соҳиб узвияти корманд медиҳад.
    company, owner, _ = make_company("Both LLC", slug="upload-both")
    resp = auth_client(owner, company).post(PORTAL_UPLOAD_PRESIGN, _presign_body(), format="json")
    assert resp.status_code in {403, 404}, resp.content
