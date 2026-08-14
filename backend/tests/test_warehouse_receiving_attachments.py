"""Phase 15 (BuildHub Field, §15.9) — аксҳои қабули мол.

Ҷараён ҳамон қарордоди домении мавҷуд аст: `POST …/attachments/` (presign)
-> `PUT` ба анбор -> `POST …/attachments/{id}/complete/`. Ин ҷо маҳз ҳамон
се қадам, дарвозаҳои иҷозат, tenant ва идемпотентӣ санҷида мешаванд.

Тестҳо ROOT_URLCONF-и ВОҚЕИРО мезананд (бе ``pytest.mark.urls``) — вайрон
шудани сабти router маҳз ҳамин ҷо сурх мешавад.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest

from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.warehouse import services_receiving
from apps.warehouse.models_catalog import Material, UnitOfMeasure
from apps.warehouse.models_receiving import GoodsReceipt, GoodsReceiptAttachment
from apps.warehouse.models_stock import Warehouse

pytestmark = [pytest.mark.django_db]

RECEIPTS_URL = "/api/v1/warehouse/goods-receipts/"

#: Майдонҳои хоми анбор — ҳеҷ гоҳ дар ҷавоби API набояд бошанд.
_FORBIDDEN_FIELDS = ("object_key", "bucket", "file")


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role="warehouse_manager"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _material(company, sku="CEM-001"):
    unit = UnitOfMeasure.objects.create(
        company=company, code=f"kg-{sku}", name="кг", category=UnitOfMeasure.Category.MASS
    )
    return Material.objects.create(
        company=company, sku=sku, name=f"Мавод {sku}", base_unit=unit, status=Material.Status.ACTIVE
    )


def _receipt(company, actor, *, code="WH1", sku="CEM-001") -> GoodsReceipt:
    warehouse = Warehouse.objects.create(company=company, code=code, name=f"Анбор {code}")
    return services_receiving.create_receipt(
        company,
        actor=actor,
        warehouse=warehouse,
        lines=[{"material": _material(company, sku), "quantity_received": Decimal("5")}],
    )


def _attachments_url(receipt_id, suffix: str = "", attachment_id=None) -> str:
    base = f"{RECEIPTS_URL}{receipt_id}/attachments/"
    if attachment_id is None:
        return base
    return f"{base}{attachment_id}/{suffix}/" if suffix else f"{base}{attachment_id}/"


def _presign_body(**overrides) -> dict:
    body = {
        "filename": "qabul.jpg",
        "content_type": "image/jpeg",
        "size": 2048,
        "attachment_kind": "goods",
        "caption": "Мол дар мошин",
    }
    body.update(overrides)
    return body


def _presign(client, receipt, **overrides):
    return client.post(_attachments_url(receipt.pk), _presign_body(**overrides), format="json")


def _complete(client, receipt, attachment: dict, *, expected_version=None, **extra):
    body = {"expected_version": expected_version or attachment["row_version"]}
    return client.post(
        _attachments_url(receipt.pk, "complete", attachment["id"]), body, format="json", **extra
    )


def _uploaded(client, receipt, **overrides) -> dict:
    """Ҷараёни пурра: presign -> complete."""
    created = _presign(client, receipt, **overrides)
    assert created.status_code == 201, created.json()
    attachment = created.json()["attachment"]
    done = _complete(client, receipt, attachment)
    assert done.status_code == 200, done.json()
    return done.json()


def _error(resp) -> dict:
    return resp.json()["error"]


@pytest.fixture
def receipt_env(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    return company, manager, auth_client(manager, company), _receipt(company, owner)


# =============================================================================
# Ҷараёни асосӣ
# =============================================================================
def test_presign_then_complete_attaches_file_to_receipt(receipt_env):
    company, _, client, receipt = receipt_env

    created = _presign(client, receipt)
    assert created.status_code == 201, created.json()
    body = created.json()
    attachment = body["attachment"]
    # Presign бояд ҳамаи чизи барои PUT лозимро диҳад — вагарна мизоҷ
    # маҷбур мешуд калиди объектро худаш созад.
    assert body["upload"]["method"] == "PUT"
    assert body["upload"]["url"]
    assert attachment["attachment_kind"] == "goods"
    assert attachment["file_status"] == FileObject.Status.PENDING
    assert attachment["captured_at"] is None
    for field in _FORBIDDEN_FIELDS:
        assert field not in attachment

    row = GoodsReceiptAttachment.objects.get(pk=attachment["id"])
    assert row.receipt_id == receipt.pk
    assert row.company_id == company.id
    assert row.line_id is None

    done = _complete(client, receipt, attachment)
    assert done.status_code == 200, done.json()
    finished = done.json()
    assert finished["file_status"] == FileObject.Status.READY
    assert finished["captured_at"] is not None
    assert finished["file_name"] == "qabul.jpg"
    assert finished["content_type"] == "image/jpeg"
    assert finished["size"] == 2048
    for field in _FORBIDDEN_FIELDS:
        assert field not in finished

    row.refresh_from_db()
    assert row.file.status == FileObject.Status.READY
    assert row.captured_at is not None


def test_attachment_can_point_at_a_line_of_the_same_receipt(receipt_env):
    _, _, client, receipt = receipt_env
    line = receipt.lines.get()

    created = _presign(client, receipt, attachment_kind="damage", line=str(line.pk))
    assert created.status_code == 201, created.json()
    attachment = created.json()["attachment"]
    assert attachment["line"] == str(line.pk)
    assert attachment["attachment_kind"] == "damage"


def test_attachment_line_of_another_receipt_is_rejected(receipt_env, make_user):
    company, _, client, receipt = receipt_env
    other = _receipt(company, make_user(), code="WH2", sku="CEM-002")

    resp = _presign(client, receipt, line=str(other.lines.get().pk))
    assert resp.status_code == 400, resp.json()
    assert GoodsReceiptAttachment.objects.count() == 0


def test_attachment_download_url_is_short_lived_and_hides_object_key(receipt_env):
    _, _, client, receipt = receipt_env
    attachment = _uploaded(client, receipt)

    resp = client.post(
        _attachments_url(receipt.pk, "download-url", attachment["id"]), {}, format="json"
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["url"]
    assert resp.json()["expires_in"] > 0


def test_receipt_detail_embeds_attachments_without_storage_fields(receipt_env):
    _, _, client, receipt = receipt_env
    _uploaded(client, receipt)

    resp = client.get(f"{RECEIPTS_URL}{receipt.pk}/")
    assert resp.status_code == 200, resp.json()
    attachments = resp.json()["attachments"]
    assert len(attachments) == 1
    for field in _FORBIDDEN_FIELDS:
        assert field not in attachments[0]


# =============================================================================
# Иҷозат ва tenant
# =============================================================================
def test_presign_without_receive_permission_is_denied(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    viewer = make_user()
    # `engineer` танҳо `warehouse.view` дорад — қабул карда наметавонад.
    _member(company, viewer, role="engineer")
    receipt = _receipt(company, owner)

    resp = _presign(auth_client(viewer, company), receipt)
    assert resp.status_code == 403, resp.json()
    assert GoodsReceiptAttachment.objects.count() == 0


def test_download_url_is_open_to_plain_viewer(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, viewer = make_user(), make_user()
    _member(company, manager)
    _member(company, viewer, role="engineer")
    receipt = _receipt(company, owner)
    attachment = _uploaded(auth_client(manager, company), receipt)

    resp = auth_client(viewer, company).post(
        _attachments_url(receipt.pk, "download-url", attachment["id"]), {}, format="json"
    )
    assert resp.status_code == 200, resp.json()


def test_presign_on_another_tenant_receipt_is_not_found(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-grn-att")
    other_company, _, _ = make_company("Beta", slug="beta-grn-att")
    intruder = make_user()
    _member(other_company, intruder)
    receipt = _receipt(company, owner)

    resp = _presign(auth_client(intruder, other_company), receipt)
    assert resp.status_code == 404, resp.json()


def test_attachment_of_another_receipt_is_not_found(receipt_env, make_user):
    company, _, client, receipt = receipt_env
    other = _receipt(company, make_user(), code="WH3", sku="CEM-003")
    attachment = _uploaded(client, receipt)

    resp = _complete(client, other, attachment)
    assert resp.status_code == 404, resp.json()


def test_malformed_attachment_id_is_not_found(receipt_env):
    _, _, client, receipt = receipt_env
    resp = client.post(
        _attachments_url(receipt.pk, "complete", "not-a-uuid"),
        {"expected_version": 1},
        format="json",
    )
    assert resp.status_code == 404, resp.json()


# =============================================================================
# Version, идемпотентӣ ва дарвозаҳои файл
# =============================================================================
def test_complete_with_stale_version_conflicts(receipt_env):
    _, _, client, receipt = receipt_env
    created = _presign(client, receipt)
    attachment = created.json()["attachment"]

    resp = _complete(client, receipt, attachment, expected_version=attachment["row_version"] + 7)
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "stale_version"
    assert FileObject.objects.get().status == FileObject.Status.PENDING


def test_complete_without_expected_version_is_rejected(receipt_env):
    _, _, client, receipt = receipt_env
    attachment = _presign(client, receipt).json()["attachment"]

    resp = client.post(
        _attachments_url(receipt.pk, "complete", attachment["id"]), {}, format="json"
    )
    assert resp.status_code == 400, resp.json()


def test_repeated_presign_with_same_key_creates_one_attachment(receipt_env):
    _, _, client, receipt = receipt_env
    headers = {"HTTP_IDEMPOTENCY_KEY": str(uuid.uuid4())}
    body = _presign_body()

    first = client.post(_attachments_url(receipt.pk), body, format="json", **headers)
    second = client.post(_attachments_url(receipt.pk), body, format="json", **headers)

    assert first.status_code == 201, first.json()
    assert second.status_code == 201, second.json()
    assert first.json()["attachment"]["id"] == second.json()["attachment"]["id"]
    assert GoodsReceiptAttachment.objects.count() == 1
    assert FileObject.objects.count() == 1


def test_repeated_complete_with_same_key_is_replayed(receipt_env):
    _, _, client, receipt = receipt_env
    attachment = _presign(client, receipt).json()["attachment"]
    headers = {"HTTP_IDEMPOTENCY_KEY": str(uuid.uuid4())}

    first = _complete(client, receipt, attachment, **headers)
    second = _complete(client, receipt, attachment, **headers)

    assert first.status_code == 200, first.json()
    # Version аллакай пеш рафтааст; такрор бо ҳамон калид бояд ҲАМОН ҷавобро
    # диҳад, на 409 — вагарна қатъ шудани шабака дар майдон хатои бардурӯғ
    # медод.
    assert second.status_code == 200, second.json()
    assert first.json() == second.json()
    assert GoodsReceiptAttachment.objects.count() == 1
    assert FileObject.objects.count() == 1
    assert FileObject.objects.get().status == FileObject.Status.READY


def test_disallowed_mime_type_is_rejected_by_the_file_layer(receipt_env):
    _, _, client, receipt = receipt_env

    resp = _presign(client, receipt, filename="virus.exe", content_type="application/x-msdownload")
    assert resp.status_code == 415, resp.json()
    assert _error(resp)["code"] == "file_type_not_allowed"
    assert GoodsReceiptAttachment.objects.count() == 0
    assert FileObject.objects.count() == 0


def test_attachment_blocked_on_reversed_receipt(receipt_env):
    _, _, client, receipt = receipt_env
    # Саҳна мустақим гузошта мешавад (ҳамон услуби `_set_status`-и тестҳои
    # қабул): ин ҷо на флоуи сторно, балки худи дарвоза санҷида мешавад.
    GoodsReceipt.objects.filter(pk=receipt.pk).update(status=GoodsReceipt.Status.REVERSED)

    resp = _presign(client, receipt)
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "immutable_record"
    assert FileObject.objects.count() == 0
