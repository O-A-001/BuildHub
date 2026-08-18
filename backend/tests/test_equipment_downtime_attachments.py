"""Phase 15 (BuildHub Field, §15.10) — аксҳои шикасти техника.

Ҳамон се қадами қарордоди домении мавҷуд: presign -> PUT -> complete.
Тестҳо ROOT_URLCONF-и ВОҚЕИРО мезананд (бе ``pytest.mark.urls``).
"""

from __future__ import annotations

import uuid

import pytest

from apps.equipment import services_equipment
from apps.equipment.models_equipment import (
    Equipment,
    EquipmentDowntime,
    EquipmentDowntimeAttachment,
)
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope

pytestmark = [pytest.mark.django_db]

DOWNTIMES_URL = "/api/v1/equipment/downtimes/"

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


def _equipment(company, actor) -> Equipment:
    return Equipment.objects.create(
        company=company,
        code=f"EQ-{uuid.uuid4().hex[:8]}",
        name="Экскаватор",
        meter_type=Equipment.MeterType.HOURS,
        created_by=actor,
        updated_by=actor,
    )


def _downtime(company, actor) -> EquipmentDowntime:
    return services_equipment.open_downtime(
        _equipment(company, actor),
        actor=actor,
        reason="Насоси гидравликӣ шикаст",
        severity=EquipmentDowntime.Severity.HIGH,
    )


def _attachments_url(downtime_id, suffix: str = "", attachment_id=None) -> str:
    base = f"{DOWNTIMES_URL}{downtime_id}/attachments/"
    if attachment_id is None:
        return base
    return f"{base}{attachment_id}/{suffix}/" if suffix else f"{base}{attachment_id}/"


def _presign_body(**overrides) -> dict:
    body = {
        "filename": "shikast.jpg",
        "content_type": "image/jpeg",
        "size": 4096,
        "photo_kind": "breakdown",
        "caption": "Насос",
    }
    body.update(overrides)
    return body


def _presign(client, downtime, **overrides):
    return client.post(_attachments_url(downtime.pk), _presign_body(**overrides), format="json")


def _complete(client, downtime, attachment: dict, *, expected_version=None, **extra):
    body = {"expected_version": expected_version or attachment["row_version"]}
    return client.post(
        _attachments_url(downtime.pk, "complete", attachment["id"]), body, format="json", **extra
    )


def _uploaded(client, downtime, **overrides) -> dict:
    created = _presign(client, downtime, **overrides)
    assert created.status_code == 201, created.json()
    attachment = created.json()["attachment"]
    done = _complete(client, downtime, attachment)
    assert done.status_code == 200, done.json()
    return done.json()


def _error(resp) -> dict:
    return resp.json()["error"]


@pytest.fixture
def downtime_env(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager = make_user()
    _member(company, manager)
    return company, manager, auth_client(manager, company), _downtime(company, owner)


# =============================================================================
# Ҷараёни асосӣ
# =============================================================================
def test_presign_then_complete_attaches_photo_to_downtime(downtime_env):
    company, _, client, downtime = downtime_env

    created = _presign(client, downtime)
    assert created.status_code == 201, created.json()
    body = created.json()
    attachment = body["attachment"]
    assert body["upload"]["method"] == "PUT"
    assert body["upload"]["url"]
    assert attachment["downtime"] == str(downtime.pk)
    assert attachment["photo_kind"] == "breakdown"
    assert attachment["file_status"] == FileObject.Status.PENDING
    assert attachment["captured_at"] is None
    for field in _FORBIDDEN_FIELDS:
        assert field not in attachment

    row = EquipmentDowntimeAttachment.objects.get(pk=attachment["id"])
    assert row.downtime_id == downtime.pk
    assert row.company_id == company.id

    done = _complete(client, downtime, attachment)
    assert done.status_code == 200, done.json()
    finished = done.json()
    assert finished["file_status"] == FileObject.Status.READY
    assert finished["captured_at"] is not None
    assert finished["file_name"] == "shikast.jpg"
    assert finished["size"] == 4096
    for field in _FORBIDDEN_FIELDS:
        assert field not in finished

    row.refresh_from_db()
    assert row.file.status == FileObject.Status.READY


def test_repair_photo_is_allowed_after_the_downtime_is_resolved(downtime_env):
    _, manager, client, downtime = downtime_env
    resolved = services_equipment.resolve_downtime(
        downtime, actor=manager, expected_version=downtime.row_version
    )
    assert resolved.status == EquipmentDowntime.Status.RESOLVED

    attachment = _uploaded(client, downtime, photo_kind="repair", filename="tamir.jpg")
    assert attachment["photo_kind"] == "repair"


def test_downtime_detail_embeds_attachments_without_storage_fields(downtime_env):
    _, _, client, downtime = downtime_env
    _uploaded(client, downtime)

    resp = client.get(f"{DOWNTIMES_URL}{downtime.pk}/")
    assert resp.status_code == 200, resp.json()
    attachments = resp.json()["attachments"]
    assert len(attachments) == 1
    for field in _FORBIDDEN_FIELDS:
        assert field not in attachments[0]


def test_download_url_is_short_lived(downtime_env):
    _, _, client, downtime = downtime_env
    attachment = _uploaded(client, downtime)

    resp = client.post(
        _attachments_url(downtime.pk, "download-url", attachment["id"]), {}, format="json"
    )
    assert resp.status_code == 200, resp.json()
    assert resp.json()["url"]
    assert resp.json()["expires_in"] > 0


# =============================================================================
# Иҷозат ва tenant
# =============================================================================
def test_presign_without_manage_permission_is_denied(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    viewer = make_user()
    # `engineer` танҳо `warehouse.view` дорад — корношоямиро идора намекунад.
    _member(company, viewer, role="engineer")
    downtime = _downtime(company, owner)

    resp = _presign(auth_client(viewer, company), downtime)
    assert resp.status_code == 403, resp.json()
    assert EquipmentDowntimeAttachment.objects.count() == 0


def test_download_url_is_open_to_plain_viewer(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    manager, viewer = make_user(), make_user()
    _member(company, manager)
    _member(company, viewer, role="engineer")
    downtime = _downtime(company, owner)
    attachment = _uploaded(auth_client(manager, company), downtime)

    resp = auth_client(viewer, company).post(
        _attachments_url(downtime.pk, "download-url", attachment["id"]), {}, format="json"
    )
    assert resp.status_code == 200, resp.json()


def test_presign_on_another_tenant_downtime_is_not_found(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="alpha-dt-att")
    other_company, _, _ = make_company("Beta", slug="beta-dt-att")
    intruder = make_user()
    _member(other_company, intruder)
    downtime = _downtime(company, owner)

    resp = _presign(auth_client(intruder, other_company), downtime)
    assert resp.status_code == 404, resp.json()


def test_attachment_of_another_downtime_is_not_found(downtime_env, make_user):
    company, _, client, downtime = downtime_env
    other = _downtime(company, make_user())
    attachment = _uploaded(client, downtime)

    resp = _complete(client, other, attachment)
    assert resp.status_code == 404, resp.json()


def test_malformed_attachment_id_is_not_found(downtime_env):
    _, _, client, downtime = downtime_env
    resp = client.post(
        _attachments_url(downtime.pk, "complete", "not-a-uuid"),
        {"expected_version": 1},
        format="json",
    )
    assert resp.status_code == 404, resp.json()


# =============================================================================
# Version, идемпотентӣ ва дарвозаҳои файл
# =============================================================================
def test_complete_with_stale_version_conflicts(downtime_env):
    _, _, client, downtime = downtime_env
    attachment = _presign(client, downtime).json()["attachment"]

    resp = _complete(client, downtime, attachment, expected_version=attachment["row_version"] + 7)
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "stale_version"
    assert FileObject.objects.get().status == FileObject.Status.PENDING


def test_complete_without_expected_version_is_rejected(downtime_env):
    _, _, client, downtime = downtime_env
    attachment = _presign(client, downtime).json()["attachment"]

    resp = client.post(
        _attachments_url(downtime.pk, "complete", attachment["id"]), {}, format="json"
    )
    assert resp.status_code == 400, resp.json()


def test_repeated_presign_with_same_key_creates_one_attachment(downtime_env):
    _, _, client, downtime = downtime_env
    headers = {"HTTP_IDEMPOTENCY_KEY": str(uuid.uuid4())}
    body = _presign_body()

    first = client.post(_attachments_url(downtime.pk), body, format="json", **headers)
    second = client.post(_attachments_url(downtime.pk), body, format="json", **headers)

    assert first.status_code == 201, first.json()
    assert second.status_code == 201, second.json()
    assert first.json()["attachment"]["id"] == second.json()["attachment"]["id"]
    assert EquipmentDowntimeAttachment.objects.count() == 1
    assert FileObject.objects.count() == 1


def test_repeated_complete_with_same_key_is_replayed(downtime_env):
    _, _, client, downtime = downtime_env
    attachment = _presign(client, downtime).json()["attachment"]
    headers = {"HTTP_IDEMPOTENCY_KEY": str(uuid.uuid4())}

    first = _complete(client, downtime, attachment, **headers)
    second = _complete(client, downtime, attachment, **headers)

    assert first.status_code == 200, first.json()
    assert second.status_code == 200, second.json()
    assert first.json() == second.json()
    assert EquipmentDowntimeAttachment.objects.count() == 1
    assert FileObject.objects.count() == 1
    assert FileObject.objects.get().status == FileObject.Status.READY


def test_disallowed_mime_type_is_rejected_by_the_file_layer(downtime_env):
    _, _, client, downtime = downtime_env

    resp = _presign(client, downtime, filename="virus.exe", content_type="application/x-msdownload")
    assert resp.status_code == 415, resp.json()
    assert _error(resp)["code"] == "file_type_not_allowed"
    assert EquipmentDowntimeAttachment.objects.count() == 0
    assert FileObject.objects.count() == 0
