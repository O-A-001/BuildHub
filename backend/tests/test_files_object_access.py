"""W2-B — сарҳади УМУМИИ `/api/v1/files/`: дастрасии объект ва давраи ҳаёт.

Панҷ кафолати ҷудо, ки ҳар яке нуқси ТАСДИҚШУДАи probe-и зиндаро мебандад:

1. **Эскалатсияи дохилитенантӣ.** `file.view` (18 шаблони нақш аз 19) кофӣ буд,
   то ҳар корманд ТАМОМИ файлҳои ширкатро бинад ва кашад — аз ҷумла архиви
   GDPR-и директор бо `memberships.csv`/`company.csv`/`billing_invoices.csv`.
2. **`.delay()` берун аз `on_commit`.** Ҳазфи байт пеш аз commit партофта
   мешуд: rollback сатри «солим»-ро бо байти МУРДА мемонд.
3. **Ҳазфи файли ИШОРАШУДА.** `FileObject` ҳеҷ гоҳ ҷисмонӣ ҳазф намешавад, пас
   `PROTECT`/`SET_NULL` ҳеҷ гоҳ кор намекунанд ва FK ба байти нест мемонад.
4. **Ҳадди ҳаҷм танҳо ДАЪВОи мизоҷро месанҷид** — PUT-и 40 MiB бо `size=1`.
5. **Гурез аз квота бо `size=0`.**

*** ЧАРО ИН ҶО `_FakeStorage`-и ХУДӢ ҳаст ***

Дар муҳити тест `FILE_STORAGE_BACKEND="local"` аст ва `LocalFileStorage`
`verifies_uploads=False` дорад — яъне роҳи `stat()`-и `complete_upload` умуман
иҷро НАМЕШАВАД. Бе анбори сохта тестҳои 4 ва 5 сабз мешуданд, вале ҳеҷ чизро
намесанҷиданд.
"""

from __future__ import annotations

import datetime as dt
import uuid
from unittest import mock

import pytest
from django.conf import settings
from django.db import transaction
from django.test import override_settings
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.files import services as file_services
from apps.files.models import FileObject
from apps.files.tasks import purge_deleted_files
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.subscriptions.limit_registry import Limit
from apps.subscriptions.models import Subscription

pytestmark = [pytest.mark.django_db]

FILES = "/api/v1/files/"
PRESIGN = f"{FILES}presign-upload/"
COMPLETE = f"{FILES}complete-upload/"


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def colleague(company, make_user, role: str = "employee"):
    """Ҳамкори ҲАМОН ширкат бо нақши стандартӣ (`employee` `file.view` дорад)."""
    user = make_user()
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return user


def make_file(
    company,
    *,
    uploaded_by=None,
    category: str = "general",
    is_private: bool = True,
    status: str = FileObject.Status.READY,
) -> FileObject:
    return FileObject.objects.create(
        company=company,
        uploaded_by=uploaded_by,
        category=category,
        original_filename="secret.pdf",
        object_key=f"companies/{company.pk}/{category}/{uuid.uuid4()}",
        bucket="test",
        content_type="application/pdf",
        size=1024,
        is_private=is_private,
        status=status,
    )


def listed_ids(client) -> set[str]:
    resp = client.get(f"{FILES}?page_size=100")
    assert resp.status_code == 200, resp.content
    return {row["id"] for row in resp.json()["results"]}


def code_of(response) -> str:
    body = response.json()
    return body.get("error", body).get("code", "")


class _FakeStorage:
    """Анбори сохта, ки `complete_upload`-ро ба роҳи ВОҚЕИИ `stat()` мебарорад."""

    verifies_uploads = True

    def __init__(self, *, actual_size: int) -> None:
        self.actual_size = actual_size
        self.deleted: list[str] = []

    def presign_upload(self, key: str, content_type: str) -> dict:
        return {"method": "PUT", "url": f"https://example.invalid/{key}", "headers": {}}

    def presign_download(self, key: str) -> str:
        return f"https://example.invalid/{key}"

    def delete(self, key: str) -> None:
        self.deleted.append(key)

    def stat(self, key: str) -> int | None:
        return self.actual_size


@pytest.fixture
def fake_storage(monkeypatch):
    def _install(actual_size: int) -> _FakeStorage:
        storage = _FakeStorage(actual_size=actual_size)
        # `services.py` `get_storage`-ро дар сатҳи МОДУЛ ворид мекунад, бинобар
        # ин маҳз ҳамон ном иваз мешавад, на `apps.files.storage.get_storage`.
        monkeypatch.setattr(file_services, "get_storage", lambda: storage)
        return storage

    return _install


def set_storage_limit(company, value: int | None) -> None:
    subscription = Subscription.objects.get(company=company)
    limits = dict(subscription.limits or {})
    limits[Limit.STORAGE_BYTES] = value
    subscription.limits = limits
    subscription.save(update_fields=["limits"])


# =============================================================================
# 1. Эскалатсияи дохилитенантӣ — сарҳади умумии `/files/`
# =============================================================================
def test_colleague_never_sees_another_users_compliance_export(make_company, make_user, auth_client):
    """Ҳамон сенарияи probe: `acc-a` бо `file.view` архиви GDPR-и owner-ро мебинад."""
    company, owner, _ = make_company("Alpha", slug="acc-export")
    export = make_file(company, uploaded_by=owner, category="compliance/exports")
    other = colleague(company, make_user)

    assert str(export.pk) not in listed_ids(auth_client(other, company))


def test_colleague_cannot_get_a_download_url_for_that_export(make_company, make_user, auth_client):
    company, owner, _ = make_company("Alpha", slug="acc-export-url")
    export = make_file(company, uploaded_by=owner, category="compliance/exports")
    other = colleague(company, make_user)

    resp = auth_client(other, company).get(f"{FILES}{export.pk}/download-url/")

    # 404, на 403 — ҳамон қоидаи `TenantScopedViewSetMixin`: мавҷудияти сатри
    # дастнорас ошкор намешавад.
    assert resp.status_code == 404, resp.content


def test_colleague_never_sees_another_users_private_generic_file(
    make_company, make_user, auth_client
):
    """Қабати СОҲИБӢ — он ба категория вобаста нест ва пешфарзи бехатар аст."""
    company, owner, _ = make_company("Alpha", slug="acc-generic")
    private = make_file(company, uploaded_by=owner, category="general")
    other = colleague(company, make_user)

    assert str(private.pk) not in listed_ids(auth_client(other, company))
    assert auth_client(other, company).get(f"{FILES}{private.pk}/download-url/").status_code == 404


@pytest.mark.parametrize(
    "category",
    ["compliance/exports", "crm/exports", "payment_proof", "crm/imports/contacts"],
)
def test_a_sensitive_category_is_closed_even_for_its_own_uploader(
    make_company, auth_client, category
):
    """Қабати ДУЮМ: якпорчагии аудит ва гейти домен.

    Соҳиб ҳам аз роҳи умумӣ намегузарад — вагарна ӯ метавонист аз
    `compliance_export.downloaded` (ва `crm_attachment.*`, `view_confidential`
    ва ғ.) хомӯшона гурезад ва танҳо `file.downloaded`-и дараҷаи `notice`
    мемонд.
    """
    company, owner, _ = make_company("Alpha", slug=f"sens-{abs(hash(category)) % 99999}")
    sensitive = make_file(company, uploaded_by=owner, category=category)
    client = auth_client(owner, company)

    assert str(sensitive.pk) not in listed_ids(client)
    assert client.get(f"{FILES}{sensitive.pk}/download-url/").status_code == 404


def test_owner_still_reaches_their_own_generic_file(make_company, auth_client):
    """Регрессия: боркунандаи файл ҳанӯз ба файли ХУДАШ мерасад."""
    company, owner, _ = make_company("Alpha", slug="own-file")
    mine = make_file(company, uploaded_by=owner, category="general")
    client = auth_client(owner, company)

    assert str(mine.pk) in listed_ids(client)
    resp = client.get(f"{FILES}{mine.pk}/download-url/")
    assert resp.status_code == 200, resp.content
    assert resp.json()["url"]


def test_a_public_file_stays_visible_to_a_colleague(make_company, make_user, auth_client):
    """`is_private=False` (логотип, муқоваи оммавӣ) аллакай бе авторизатсия дода мешавад."""
    company, owner, _ = make_company("Alpha", slug="public-file")
    banner = make_file(company, uploaded_by=owner, category="branding", is_private=False)
    other = colleague(company, make_user)

    assert str(banner.pk) in listed_ids(auth_client(other, company))


def test_cross_tenant_download_url_is_still_404(make_company, auth_client):
    """Регрессия: изолятсияи байнитенантӣ бетағйир мемонад."""
    company_a, owner_a, _ = make_company("Alpha", slug="iso-a")
    company_b, owner_b, _ = make_company("Beta", slug="iso-b")
    theirs = make_file(company_b, uploaded_by=owner_b, category="general")

    resp = auth_client(owner_a, company_a).get(f"{FILES}{theirs.pk}/download-url/")

    assert resp.status_code == 404, resp.content


def test_the_compliance_path_still_works_and_is_audited(make_company, auth_client):
    """Роҳи ҚОНУНӢ: `/compliance/exports/{id}/download-url/` + `compliance_export.downloaded`."""
    from tests.test_compliance_export import grant, make_export, run_job

    company, owner, _ = make_company("Alpha", slug="legit-export")
    membership = grant(company, owner, ("compliance.export_company",))
    job = run_job(make_export(company, owner, membership))
    assert job.result_file_id is not None, job.error_note

    resp = auth_client(owner, company).post(f"/api/v1/compliance/exports/{job.pk}/download-url/")

    assert resp.status_code == 200, resp.content
    assert resp.json()["url"]
    assert AuditEvent.objects.filter(
        company=company, action="compliance_export.downloaded"
    ).exists()


def test_the_upload_pair_still_works_end_to_end(make_company, auth_client):
    """Регрессия: `presign-upload` → `complete-upload` → `download-url`-и файли ХУД.

    Ин ягона истифодаи ВОҚЕИИ `FileViewSet` дар frontend аст — қатъи категория
    ба он ҚАСДАН татбиқ намешавад (вагарна боркунии `project-documents`
    мешикаст).
    """
    company, owner, _ = make_company("Alpha", slug="upload-pair")
    client = auth_client(owner, company)

    presigned = client.post(
        PRESIGN,
        {
            "filename": "plan.pdf",
            "content_type": "application/pdf",
            "size": 2048,
            "category": "project-documents",
        },
        format="json",
    )
    assert presigned.status_code == 201, presigned.content
    file_id = presigned.json()["file"]["id"]

    done = client.post(COMPLETE, {"file_id": file_id}, format="json")
    assert done.status_code == 200, done.content
    assert done.json()["status"] == "ready"

    # …вале боркашии он аз роҳи УМУМӢ баста аст: `project-documents` соҳиби
    # доменӣ дорад (`/project-documents/{id}/download/` бо `view_confidential`).
    assert client.get(f"{FILES}{file_id}/download-url/").status_code == 404


# =============================================================================
# 2. `.delay()` берун аз `on_commit`
# =============================================================================
def test_a_rolled_back_delete_never_dispatches_the_storage_purge(make_company):
    """Сатр зинда мемонад — пас байт ҳам бояд зинда монад."""
    company, owner, _ = make_company("Alpha", slug="rollback-delete")
    file_object = make_file(company, uploaded_by=owner)

    with (
        mock.patch("apps.files.tasks.delete_orphaned_object.delay") as delay,
        pytest.raises(RuntimeError),
        transaction.atomic(),
    ):
        file_services.delete_file(file_object, by=owner)
        assert delay.call_count == 0, "task ПЕШ аз commit партофта шуд"
        raise RuntimeError("бекор кардани транзаксия")

    file_object.refresh_from_db()
    assert delay.call_count == 0
    assert file_object.status == FileObject.Status.READY
    assert file_object.deleted_at is None


def test_a_committed_delete_does_dispatch_the_storage_purge(make_company, transactional_db):
    """Роҳи муқаррарӣ: пас аз commit байт ҳатман мебарояд."""
    from apps.accounts.models import User
    from apps.companies.services import provision_company

    owner = User.objects.create_user(email="commit@example.com", password="Str0ng-Passw0rd!")
    company, _membership, _ = provision_company(name="Gamma", owner_user=owner, slug="commit-del")
    file_object = make_file(company, uploaded_by=owner)

    with mock.patch("apps.files.tasks.delete_orphaned_object.delay") as delay:
        file_services.delete_file(file_object, by=owner)

    assert delay.call_count == 1
    assert delay.call_args.args == (file_object.object_key,)


# =============================================================================
# 3. Ҳазфи файли ИШОРАШУДА
# =============================================================================
def test_deleting_a_referenced_file_through_the_api_is_409(make_company, auth_client):
    """Маҳз ҳамин 15 слоти овезони `cover_image`-ро месохт."""
    company, owner, _ = make_company("Alpha", slug="ref-delete")
    cover = make_file(company, uploaded_by=owner, category="general")
    Project.objects.create(company=company, name="Лоиҳа", code="P-REF", cover_image=cover)

    resp = auth_client(owner, company).delete(f"{FILES}{cover.pk}/")

    assert resp.status_code == 409, resp.content
    assert code_of(resp) == "file_in_use"
    assert "projects.Project.cover_image" in resp.json()["error"]["details"]["references"]
    cover.refresh_from_db()
    assert cover.deleted_at is None and cover.status == FileObject.Status.READY


def test_deleting_an_unreferenced_file_through_the_api_still_works(make_company, auth_client):
    """Регрессия: ҳазфи муқаррарӣ бетағйир мемонад."""
    company, owner, _ = make_company("Alpha", slug="free-delete")
    orphan = make_file(company, uploaded_by=owner, category="general")

    resp = auth_client(owner, company).delete(f"{FILES}{orphan.pk}/")

    assert resp.status_code == 204, resp.content
    orphan.refresh_from_db()
    assert orphan.deleted_at is not None and orphan.status == FileObject.Status.DELETED


def test_a_forced_delete_clears_live_setnull_pointers(make_company):
    """Роҳи СИСТЕМА: пайванди `SET_NULL`-и зинда набояд ба байти мурда монад."""
    company, owner, _ = make_company("Alpha", slug="force-delete")
    cover = make_file(company, uploaded_by=owner)
    project = Project.objects.create(company=company, name="Лоиҳа", code="P-FRC", cover_image=cover)

    file_services.delete_file(cover, by=owner, force=True)

    project.refresh_from_db()
    assert project.cover_image_id is None


# =============================================================================
# 4. Retention — санҷиши ишора
# =============================================================================
@override_settings(FILE_RETENTION_ENABLED=True, FILE_RETENTION_DAYS=30)
def test_retention_skips_a_file_a_live_row_still_points_at(make_company, monkeypatch):
    company, owner, _ = make_company("Alpha", slug="purge-ref")
    referenced = make_file(company, uploaded_by=owner)
    Project.objects.create(company=company, name="Лоиҳа", code="P-PRG", cover_image=referenced)
    FileObject.all_objects.filter(pk=referenced.pk).update(
        deleted_at=timezone.now() - dt.timedelta(days=90)
    )
    deleted_keys: list[str] = []
    monkeypatch.setattr(
        "apps.files.storage.get_storage",
        lambda: type("S", (), {"delete": lambda _self, key: deleted_keys.append(key)})(),
    )

    result = purge_deleted_files()

    assert (result["scanned"], result["referenced"], result["purged"]) == (1, 1, 0)
    assert deleted_keys == []


@override_settings(FILE_RETENTION_ENABLED=True, FILE_RETENTION_DAYS=30)
def test_retention_still_purges_an_artifact_a_protect_link_points_at(make_company, monkeypatch):
    """Пайванди `PROTECT`-и job-и мӯҳлатгузашта ҚАРОРДОД аст, на нуқс.

    Бе ин фарқ санҷиши ишора retention-ро барои ҳамаи содиротҳо АБАДӢ мебаст.
    """
    from apps.crm.export_models import CRMExportJob

    company, owner, _ = make_company("Alpha", slug="purge-protect")
    artifact = make_file(company, uploaded_by=owner, category="crm/exports")
    CRMExportJob.objects.create(
        company=company,
        created_by=owner,
        status=CRMExportJob.Status.EXPIRED,
        result_file=artifact,
    )
    FileObject.all_objects.filter(pk=artifact.pk).update(
        deleted_at=timezone.now() - dt.timedelta(days=90)
    )
    deleted_keys: list[str] = []
    monkeypatch.setattr(
        "apps.files.storage.get_storage",
        lambda: type("S", (), {"delete": lambda _self, key: deleted_keys.append(key)})(),
    )

    result = purge_deleted_files()

    assert (result["scanned"], result["referenced"], result["purged"]) == (1, 0, 1)
    assert deleted_keys == [artifact.object_key]


# =============================================================================
# 5. Ҳадди ҳаҷм ва квота — ҳаҷми ВОҚЕИИ анбор
# =============================================================================
def test_complete_upload_rejects_an_object_larger_than_the_cap(make_company, fake_storage):
    """`presign(size=1)` → PUT-и 28 MiB → `complete` дигар 200 намедиҳад."""
    company, owner, _ = make_company("Alpha", slug="cap-real")
    oversized = settings.FILE_MAX_UPLOAD_BYTES + 1
    storage = fake_storage(oversized)
    file_object = make_file(company, uploaded_by=owner, status=FileObject.Status.PENDING)

    with pytest.raises(err.AppError) as exc:
        file_services.complete_upload(file_object)

    assert exc.value.http_status == 413
    assert exc.value.code == "file_too_large"
    file_object.refresh_from_db()
    assert file_object.status == FileObject.Status.FAILED
    # Байти зиёдатӣ ФАВРАН мебарояд — вагарна он то TTL-и 24-соата дар анбор
    # мемонд ва ба `storage_bytes` НАМЕАФТОД.
    assert storage.deleted == [file_object.object_key]


def test_complete_upload_rechecks_the_quota_with_the_real_size(make_company, fake_storage):
    """Даъвои `size=1` квотаро мепарид — акнун ҳаҷми ВОҚЕӢ санҷида мешавад."""
    company, owner, _ = make_company("Alpha", slug="cap-quota")
    set_storage_limit(company, 4096)
    storage = fake_storage(64 * 1024)
    file_object = make_file(company, uploaded_by=owner, status=FileObject.Status.PENDING)

    with pytest.raises(err.AppError) as exc:
        file_services.complete_upload(file_object)

    assert exc.value.code == "plan_limit_reached"
    file_object.refresh_from_db()
    assert file_object.status == FileObject.Status.FAILED
    assert storage.deleted == [file_object.object_key]


def test_a_normal_upload_still_completes(make_company, fake_storage):
    """Регрессия: боркунии дурусти дар доираи ҳад ва квота бетағйир мемонад."""
    company, owner, _ = make_company("Alpha", slug="cap-ok")
    fake_storage(2048)
    file_object = make_file(company, uploaded_by=owner, status=FileObject.Status.PENDING)

    file_services.complete_upload(file_object, checksum="abc123")

    file_object.refresh_from_db()
    assert file_object.status == FileObject.Status.READY
    assert file_object.size == 2048  # ҳаҷми ВОҚЕӢ, на даъво
    assert file_object.checksum == "abc123"


@pytest.mark.parametrize("size", [0, -1])
def test_presign_rejects_a_non_positive_size(make_company, auth_client, size):
    """`size=0` ягона роҳи гурез аз ҳам ҳад ва ҳам квота буд."""
    company, owner, _ = make_company("Alpha", slug=f"zero-{size}")

    resp = auth_client(owner, company).post(
        PRESIGN,
        {"filename": "x.pdf", "content_type": "application/pdf", "size": size},
        format="json",
    )

    assert resp.status_code == 400, resp.content


def test_the_service_rejects_a_zero_size_even_without_the_serializer(make_company):
    """Дарвоза дар СЕРВИС аст — на танҳо дар serializer-и як endpoint."""
    company, owner, _ = make_company("Alpha", slug="zero-service")

    with pytest.raises(err.ValidationError):
        file_services.initiate_upload(
            company=company,
            uploaded_by=owner,
            filename="x.pdf",
            content_type="application/pdf",
            size=0,
        )
