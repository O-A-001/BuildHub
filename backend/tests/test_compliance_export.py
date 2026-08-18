"""Содироти маълумот (``DataExportJob``) — реестр, service, task ва муҳофизҳо.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад: сохтори архив, изолятсияи
tenant (ҷои асосии хатари ихроҷ), гейтҳои иҷозат барои ҳар ду scope, ниқоби
сирр, экрани formula injection, ОШКОР будани буриш ва ҳадди ҳаҷм, давраи ҳаёти
файл (410/409), бехатарии retry ва тозакунии даврӣ.

**Дар бораи URL.** Endpoint-ҳо ҳанӯз ба ``apps/common/api/urls_v1.py`` васл
нашудаанд (он файли муштарак аст). Тестҳои сатҳи HTTP URLconf-и
``tests.compliance_urls``-ро истифода мебаранд, ки ҲАМОН префиксро mount
мекунад — пас аз васл шудан ҳеҷ тест тағйир намеёбад.
"""

from __future__ import annotations

import io
import json
import zipfile
from datetime import timedelta
from pathlib import Path

import pytest
from django.conf import settings
from django.test import override_settings
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.compliance import registry_anonymize, registry_export
from apps.compliance import services_export as services
from apps.compliance.models import DataExportJob, ExportScope
from apps.compliance.tasks import cleanup_expired_data_exports, run_data_export_job
from apps.crm.models import CRMContact
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import authz

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/compliance/exports/"

_SEQ = {"phone": 0, "role": 0}

#: Кодҳои иҷозати ин апп. Онҳо ҳанӯз дар ``apps/permissions/constants.py``
#: нестанд (он файли муштарак аст ва интегратор онро илова мекунад), бинобар ин
#: тестҳо сатрҳоро худашон таъмин мекунанд. ``get_or_create`` маънои онро
#: дорад, ки пас аз илова шудани кодҳо ба реестр ҳамин тестҳо бе ҳеҷ тағйир
#: сабз мемонанд.
_COMPLIANCE_PERMISSIONS = (
    ("compliance.export_company", "compliance", "export_company", "high"),
    ("compliance.export_user", "compliance", "export_user", "medium"),
    ("compliance.request_deletion", "compliance", "request_deletion", "high"),
)


@pytest.fixture(autouse=True)
def _media_root(tmp_path):
    """Архивҳои содирот дар тестҳо ба ҷои муваққатӣ навишта мешаванд."""
    with override_settings(MEDIA_ROOT=str(tmp_path)):
        yield tmp_path


# --- ёрирасонҳо ---------------------------------------------------------------
def ensure_compliance_permissions() -> None:
    for code, module, action, risk in _COMPLIANCE_PERMISSIONS:
        Permission.objects.get_or_create(
            code=code,
            defaults={"module": module, "action": action, "risk_level": risk, "description": code},
        )


def checker(membership):
    """Санҷандаи иҷозат — ҳамон қарордоди ``views._has_permission``."""
    return lambda code: authz.has_permission(membership, code)


def grant(company, user, codes: tuple[str, ...]):
    """Узвият бо нақши фармоишӣ, ки МАҲЗ ҳамин кодҳоро медиҳад."""
    ensure_compliance_permissions()
    membership, _ = Membership.objects.get_or_create(
        company=company, user=user, defaults={"status": Membership.Status.ACTIVE}
    )
    if not codes:
        return membership
    _SEQ["role"] += 1
    role = Role.objects.create(
        company=company, code=f"custom-{_SEQ['role']}", name="Custom", is_custom=True
    )
    permissions = {p.code: p for p in Permission.objects.filter(code__in=codes)}
    missing = set(codes) - set(permissions)
    assert not missing, f"Кодҳои иҷозат ёфт нашуданд: {missing}"
    RolePermission.objects.bulk_create(
        [RolePermission(role=role, permission=permissions[code]) for code in codes]
    )
    MembershipRole.objects.create(membership=membership, role=role)
    return membership


def contact(company, **extra) -> CRMContact:
    _SEQ["phone"] += 1
    return CRMContact.objects.create(
        company=company,
        display_name=extra.pop("display_name", f"Контакт {_SEQ['phone']}"),
        primary_phone=extra.pop("primary_phone", f"99290055{_SEQ['phone']:04d}"),
        **extra,
    )


def run_job(job: DataExportJob) -> DataExportJob:
    run_data_export_job(str(job.pk))
    job.refresh_from_db()
    return job


def archive_of(job: DataExportJob) -> zipfile.ZipFile:
    assert job.result_file_id is not None, f"файл нест: {job.status} {job.error_note}"
    raw = (Path(settings.MEDIA_ROOT) / job.result_file.object_key).read_bytes()
    return zipfile.ZipFile(io.BytesIO(raw))


def archive_text(job: DataExportJob) -> str:
    """Тамоми мазмуни архив ҳамчун як сатр — барои санҷиши «ҳеҷ ҷо нест»."""
    with archive_of(job) as archive:
        return "\n".join(
            archive.read(name).decode("utf-8", errors="replace") for name in archive.namelist()
        )


def make_export(company, actor, membership, *, scope=ExportScope.COMPANY, subject_user_id=None):
    return services.create_export_job(
        company=company,
        actor=actor,
        scope=scope,
        subject_user_id=subject_user_id,
        has_permission=checker(membership),
    )


# --- реестр -------------------------------------------------------------------
def test_registries_are_valid():
    """Ҳар ду реестр бо моделҳои ВОҚЕӢ мувофиқанд (ҳамон санҷиши ``ready()``)."""
    registry_export.validate()
    registry_anonymize.validate()
    assert registry_export.COMPANY_DATASETS and registry_export.USER_DATASETS


def test_every_dataset_is_tenant_or_subject_bound():
    """Ҳеҷ dataset бе филтри ширкат ва бе филтри соҳиб намемонад."""
    for dataset in registry_export.COMPANY_DATASETS:
        assert dataset.company_path, dataset.key
    for dataset in registry_export.USER_DATASETS:
        assert dataset.company_path or dataset.subject_path, dataset.key


# --- сохтори архив ------------------------------------------------------------
def test_company_export_builds_archive_with_manifest_and_readme(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    contact(company, display_name="Азизи Раҳмон")

    job = run_job(make_export(company, owner, membership))

    assert job.status == DataExportJob.Status.COMPLETED
    assert job.row_count > 0
    with archive_of(job) as archive:
        names = set(archive.namelist())
        assert "manifest.json" in names
        assert "README.txt" in names
        assert "data/crm_contacts.csv" in names
        manifest = json.loads(archive.read("manifest.json"))
        assert manifest["scope"] == ExportScope.COMPANY
        assert manifest["company_id"] == str(company.pk)
        # Он чи НАМЕРАВАД низ дар манифест ошкоро навишта мешавад.
        assert set(manifest["not_included"]) == set(registry_export.EXCLUDED_NOTES)
        contacts_csv = archive.read("data/crm_contacts.csv").decode("utf-8-sig")
    assert "Азизи Раҳмон" in contacts_csv


def test_job_reports_datasets_and_row_counts(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    contact(company)

    job = run_job(make_export(company, owner, membership))

    keys = {row["key"] for row in job.datasets}
    assert "crm_contacts" in keys and "memberships" in keys
    crm = next(row for row in job.datasets if row["key"] == "crm_contacts")
    assert crm["rows"] == 1 and crm["total"] == 1 and crm["truncated"] is False


# --- изолятсияи tenant (муҳимтарин) ------------------------------------------
def test_export_never_contains_another_company_data(make_company):
    """Ҷои асосии хатари ихроҷ: ҳеҷ байти ширкати бегона дар архив набошад."""
    company, owner, _ = make_company(name="Alpha", slug="alpha-x")
    other, _other_owner, _ = make_company(name="Beta", slug="beta-x")
    membership = grant(company, owner, ("compliance.export_company",))
    contact(company, display_name="ХУДӢ-МАРКЕР")
    contact(other, display_name="БЕГОНА-МАРКЕР")

    job = run_job(make_export(company, owner, membership))
    text = archive_text(job)

    assert "ХУДӢ-МАРКЕР" in text
    assert "БЕГОНА-МАРКЕР" not in text
    assert str(other.pk) not in text


def test_other_company_job_is_not_visible(make_company):
    company, owner, _ = make_company(name="Alpha", slug="alpha-y")
    other, other_owner, _ = make_company(name="Beta", slug="beta-y")
    membership = grant(company, owner, ("compliance.export_company",))
    other_membership = grant(other, other_owner, ("compliance.export_company",))
    mine = make_export(company, owner, membership)
    theirs = make_export(other, other_owner, other_membership)

    visible = services.visible_export_jobs(company=company, actor=owner)

    assert list(visible.values_list("pk", flat=True)) == [mine.pk]
    assert theirs.pk not in set(visible.values_list("pk", flat=True))


# --- гейтҳои иҷозат -----------------------------------------------------------
def test_company_export_requires_permission(make_company, make_user):
    company, owner, _ = make_company()
    stranger = make_user()
    membership = grant(company, stranger, ())

    with pytest.raises(err.PermissionDenied) as exc:
        make_export(company, stranger, membership)

    assert exc.value.details["required_permission"] == "compliance.export_company"


def test_self_dsar_needs_no_extra_permission(make_company, make_user):
    """Гирифтани нусхаи маълумоти ХУД ҳуқуқ аст, на имтиёзи корӣ."""
    company, owner, _ = make_company()
    employee = make_user(email="dsar-self@example.com")
    membership = grant(company, employee, ())

    job = run_job(make_export(company, employee, membership, scope=ExportScope.USER))

    assert job.status == DataExportJob.Status.COMPLETED
    assert job.subject_user_id == employee.pk
    assert "dsar-self@example.com" in archive_text(job)


def test_dsar_for_another_user_requires_permission(make_company, make_user):
    company, owner, _ = make_company()
    victim = make_user(email="victim@example.com")
    grant(company, victim, ())
    nosy = make_user()
    membership = grant(company, nosy, ())

    with pytest.raises(err.PermissionDenied) as exc:
        make_export(
            company, nosy, membership, scope=ExportScope.USER, subject_user_id=str(victim.pk)
        )

    assert exc.value.details["required_permission"] == "compliance.export_user"


def test_dsar_for_user_of_another_company_is_404(make_company, make_user):
    """Корбари бегона 404 медиҳад, на 403 — вагарна мавҷудияти ӯ ошкор мешуд."""
    company, owner, _ = make_company(name="Alpha", slug="alpha-z")
    other, other_owner, _ = make_company(name="Beta", slug="beta-z")
    membership = grant(company, owner, ("compliance.export_user",))

    with pytest.raises(err.NotFound):
        make_export(
            company, owner, membership, scope=ExportScope.USER, subject_user_id=str(other_owner.pk)
        )


def test_dsar_archive_holds_only_the_subject(make_company, make_user):
    company, owner, _ = make_company()
    subject = make_user(email="subject@example.com")
    grant(company, subject, ())
    colleague = make_user(email="colleague@example.com")
    grant(company, colleague, ())
    membership = grant(company, owner, ("compliance.export_user",))

    job = run_job(
        make_export(
            company, owner, membership, scope=ExportScope.USER, subject_user_id=str(subject.pk)
        )
    )
    text = archive_text(job)

    assert "subject@example.com" in text
    assert "colleague@example.com" not in text


def test_permission_revoked_between_request_and_run_stops_the_export(make_company):
    """Гейт ҳангоми ИҶРО аз нав санҷида мешавад, на танҳо ҳангоми дархост."""
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    job = make_export(company, owner, membership)
    MembershipRole.objects.filter(membership=membership).delete()

    job = run_job(job)

    assert job.status == DataExportJob.Status.FAILED
    assert job.error_note == "permission_denied"
    assert job.result_file_id is None


# --- сирр ва безараргардонӣ ---------------------------------------------------
def test_secret_columns_are_redacted(make_company):
    from apps.memberships.models import Invitation

    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    Invitation.objects.create(
        company=company,
        channel="email",
        email="invite@example.com",
        target_normalized="invite@example.com",
        token_hash="a" * 64,
        expires_at=timezone.now() + timedelta(days=1),
    )

    job = run_job(make_export(company, owner, membership))
    with archive_of(job) as archive:
        csv_text = archive.read("data/invitations.csv").decode("utf-8-sig")

    assert "a" * 64 not in csv_text
    assert registry_export.REDACTED_PLACEHOLDER in csv_text
    # Сутун мемонад — хонанда бояд бидонад, ки чунин майдон вуҷуд дорад.
    assert "token_hash" in csv_text


def test_formula_injection_is_neutralised(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    contact(company, display_name="=cmd|'/c calc'!A1")

    job = run_job(make_export(company, owner, membership))
    with archive_of(job) as archive:
        csv_text = archive.read("data/crm_contacts.csv").decode("utf-8-sig")

    assert "\"'=cmd" in csv_text
    assert '"=cmd' not in csv_text


# --- ҳадди ҳаҷм: ОШКОР, на хомӯшона ------------------------------------------
@override_settings(COMPLIANCE_EXPORT_MAX_ROWS_PER_DATASET=1)
def test_truncation_is_announced_everywhere(make_company):
    """Буриш хомӯшона намешавад: ҷадвал, манифест ва README ҳамааш мегӯянд."""
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    contact(company)
    contact(company)

    job = run_job(make_export(company, owner, membership))

    assert job.truncated is True
    crm = next(row for row in job.datasets if row["key"] == "crm_contacts")
    assert crm["rows"] == 1 and crm["total"] == 2 and crm["truncated"] is True
    with archive_of(job) as archive:
        manifest = json.loads(archive.read("manifest.json"))
        readme = archive.read("README.txt").decode("utf-8")
    assert manifest["truncated"] is True
    assert "БУРИДА ШУД" in readme


@override_settings(COMPLIANCE_EXPORT_MAX_BYTES=10)
def test_oversized_archive_fails_loudly(make_company):
    """Архиви нигоҳдошнашаванда «муваффақ» эълон намешавад."""
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    contact(company)

    job = run_job(make_export(company, owner, membership))

    assert job.status == DataExportJob.Status.FAILED
    assert job.error_note == "compliance_export_too_large"
    assert job.result_file_id is None


# --- давраи ҳаёти файл --------------------------------------------------------
def test_download_url_is_signed_and_audited(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    job = run_job(make_export(company, owner, membership))

    url, expires_in = services.issue_export_download_url(job=job, actor=owner)

    assert url and expires_in > 0
    assert AuditEvent.objects.filter(
        company=company, action="compliance_export.downloaded"
    ).exists()


def test_download_of_expired_job_is_410(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    job = run_job(make_export(company, owner, membership))
    DataExportJob.objects.filter(pk=job.pk).update(expires_at=timezone.now() - timedelta(minutes=1))
    job.refresh_from_db()

    with pytest.raises(err.AppError) as exc:
        services.issue_export_download_url(job=job, actor=owner)

    assert exc.value.code == "compliance_export_expired"
    assert exc.value.http_status == 410


def test_download_of_pending_job_is_409(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    job = make_export(company, owner, membership)

    with pytest.raises(err.AppError) as exc:
        services.issue_export_download_url(job=job, actor=owner)

    assert exc.value.code == "compliance_export_not_ready"
    assert exc.value.http_status == 409


def test_cleanup_expires_job_and_removes_the_archive(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    job = run_job(make_export(company, owner, membership))
    file_id = job.result_file_id
    DataExportJob.objects.filter(pk=job.pk).update(expires_at=timezone.now() - timedelta(hours=1))

    result = cleanup_expired_data_exports()
    job.refresh_from_db()

    assert result["expired"] == 1
    assert job.status == DataExportJob.Status.EXPIRED
    assert FileObject.all_objects.get(pk=file_id).deleted_at is not None


def test_cleanup_is_idempotent(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    job = run_job(make_export(company, owner, membership))
    DataExportJob.objects.filter(pk=job.pk).update(expires_at=timezone.now() - timedelta(hours=1))

    first = cleanup_expired_data_exports()
    second = cleanup_expired_data_exports()

    assert first["expired"] == 1
    assert second["expired"] == 0


def test_repeated_task_delivery_creates_one_file(make_company):
    """Retry-и Celery ё ду worker набояд архиви дуюм созад."""
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    job = make_export(company, owner, membership)

    run_data_export_job(str(job.pk))
    outcome = run_data_export_job(str(job.pk))
    job.refresh_from_db()

    assert outcome.get("skipped") is True
    assert (
        FileObject.objects.for_company(company).filter(category="compliance/exports").count() == 1
    )


# --- audit --------------------------------------------------------------------
def test_audit_records_carry_no_personal_data(make_company):
    company, owner, _ = make_company()
    membership = grant(company, owner, ("compliance.export_company",))
    contact(company, display_name="Фирӯза Назарова", primary_phone="992900111222")

    run_job(make_export(company, owner, membership))

    payload = json.dumps(
        list(
            AuditEvent.objects.filter(
                company=company, action__startswith="compliance_export"
            ).values("action", "old_values", "new_values", "metadata", "entity_label")
        ),
        default=str,
        ensure_ascii=False,
    )
    assert "Фирӯза" not in payload
    assert "992900111222" not in payload


# --- сатҳи HTTP ---------------------------------------------------------------
@override_settings(ROOT_URLCONF="tests.compliance_urls")
def test_http_create_list_and_download(make_company, auth_client):
    company, owner, _ = make_company()
    grant(company, owner, ("compliance.export_company",))
    client = auth_client(owner, company)

    created = client.post(URL, {"scope": "company"}, format="json")
    assert created.status_code == 201, created.data
    job_id = created.data["id"]
    assert created.data["status"] == DataExportJob.Status.COMPLETED

    listed = client.get(URL)
    assert listed.status_code == 200
    assert [row["id"] for row in listed.data["results"]] == [job_id]

    signed = client.post(f"{URL}{job_id}/download-url/", {}, format="json")
    assert signed.status_code == 200
    assert signed.data["url"]
    # Роҳи хоми анбор ҳеҷ гоҳ ба ҷавоб намебарояд.
    assert "object_key" not in created.data


@override_settings(ROOT_URLCONF="tests.compliance_urls")
def test_http_job_of_another_user_is_404(make_company, make_user, auth_client):
    company, owner, _ = make_company()
    grant(company, owner, ("compliance.export_company",))
    colleague = make_user()
    grant(company, colleague, ("compliance.export_company",))
    membership = Membership.objects.get(company=company, user=owner)
    job = make_export(company, owner, membership)

    response = auth_client(colleague, company).get(f"{URL}{job.pk}/")

    assert response.status_code == 404


@override_settings(ROOT_URLCONF="tests.compliance_urls")
def test_http_company_export_without_permission_is_403(make_company, make_user, auth_client):
    company, _owner, _ = make_company()
    stranger = make_user()
    grant(company, stranger, ())

    response = auth_client(stranger, company).post(URL, {"scope": "company"}, format="json")

    assert response.status_code == 403
    assert response.data["error"]["code"] == "permission_denied"
