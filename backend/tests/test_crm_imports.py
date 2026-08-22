"""Phase 3E2 — воридоти CRM: contacts ва leads аз CSV/XLSX.

Қисми асосии тестҳо қабати SERVICE-ро мустақим месанҷанд (router ҳанӯз ба
``apps/crm/urls.py`` васл нашудааст — ниг. ``urls_imports.py``). Ду тести
охирини сатҳи HTTP то васл 404 мегиранд ва баъди васл сабз мешаванд.
"""

from __future__ import annotations

import io
import zipfile
from datetime import timedelta
from decimal import Decimal

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.common import exceptions as err
from apps.crm import services_imports as services
from apps.crm.import_models import CRMImportJob
from apps.crm.models import ContactPhone, CRMContact, Lead, LeadSource
from apps.crm.tasks_imports import expire_stale_import_jobs
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from tests.test_saas_subscription import grant

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/crm/imports/"

XLSX_CT = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@pytest.fixture(autouse=True)
def _media_tmp(settings, tmp_path):
    """Файли хатоҳо дар тест ба ҷузвдони муваққатӣ навишта шавад, на ба repo."""
    settings.MEDIA_ROOT = tmp_path


# --- ёрирасонҳо ---------------------------------------------------------------
def _csv_upload(text: str, name: str = "contacts.csv"):
    return SimpleUploadedFile(name, text.encode("utf-8"), content_type="text/csv")


def _xlsx_upload(rows: list[list], name: str = "contacts.xlsx"):
    from openpyxl import Workbook

    wb = Workbook()
    ws = wb.active
    for row in rows:
        ws.append(row)
    buf = io.BytesIO()
    wb.save(buf)
    return SimpleUploadedFile(name, buf.getvalue(), content_type=XLSX_CT)


def _job(company, actor, text: str = "", *, target: str = "contacts", upload=None):
    upload = upload or _csv_upload(text, f"{target}.csv")
    return services.create_import_job(company=company, actor=actor, upload=upload, target=target)


def _run(job, *, actor=None, mapping=None, strategy: str = ""):
    """Роҳи пурраи муқаррарӣ: preview -> confirm -> коркарди eager."""
    services.prepare_preview(job)
    job.refresh_from_db()
    services.confirm_import(
        job=job, actor=actor, column_mapping=mapping, duplicate_strategy=strategy
    )
    job.refresh_from_db()
    return job


def _member(company, user, role: str = "sales_agent"):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _contact(company, **kwargs):
    defaults = {"display_name": kwargs.get("first_name", "X") or "X"}
    defaults.update(kwargs)
    return CRMContact.objects.create(company=company, **defaults)


# --- Upload ва муҳофизҳо ------------------------------------------------------
def test_upload_creates_job_with_totals(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _job(company, owner, "primary_phone,first_name\n900000001,Ali\n900000002,Vali\n")
    assert job.status == CRMImportJob.Status.UPLOADED
    assert job.total_rows == 2
    assert job.source_headers == ["primary_phone", "first_name"]
    assert len(job.source_rows) == 2
    assert job.file.status == FileObject.Status.READY
    assert job.file.checksum  # sha256-и мазмун сабт шудааст


def test_upload_rejects_unknown_target(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    with pytest.raises(err.ValidationError):
        _job(company, owner, "primary_phone\n1\n", target="opportunities")


def test_upload_rejects_unsupported_extension(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    upload = _csv_upload("primary_phone\n900000001\n", name="contacts.txt")
    with pytest.raises(err.ImportInvalidFile):
        _job(company, owner, upload=upload)


def test_upload_rejects_xlsm_extension(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    upload = SimpleUploadedFile("book.xlsm", b"PK\x03\x04", content_type=XLSX_CT)
    with pytest.raises(err.AppError) as exc:
        _job(company, owner, upload=upload)
    assert exc.value.http_status == 415


def test_upload_rejects_macro_content_type(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    upload = SimpleUploadedFile(
        "book.xlsx",
        b"PK\x03\x04",
        content_type="application/vnd.ms-excel.sheet.macroEnabled.12",
    )
    with pytest.raises(err.AppError) as exc:
        _job(company, owner, upload=upload)
    assert exc.value.http_status == 415


def test_upload_rejects_xlsx_with_vba_project(make_company):
    """XLSM-и бо номи .xlsx пинҳоншуда аз рӯи мазмуни архив рад мешавад."""
    company, owner, _ = make_company("Acme", slug="acme")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        archive.writestr("[Content_Types].xml", "<Types/>")
        archive.writestr("xl/vbaProject.bin", b"\x00\x01")
    upload = SimpleUploadedFile("book.xlsx", buf.getvalue(), content_type=XLSX_CT)
    with pytest.raises(err.AppError) as exc:
        _job(company, owner, upload=upload)
    assert exc.value.http_status == 415


def test_upload_rejects_zip_bomb(make_company, settings):
    settings.CRM_IMPORT_MAX_UNCOMPRESSED_BYTES = 100
    company, owner, _ = make_company("Acme", slug="acme")
    upload = _xlsx_upload([["primary_phone"], ["900000001"]])
    with pytest.raises(err.AppError) as exc:
        _job(company, owner, upload=upload)
    assert exc.value.http_status == 413
    assert exc.value.details["reason"] == "uncompressed_too_large"


def test_upload_rejects_too_many_rows(make_company, settings):
    settings.CRM_IMPORT_MAX_ROWS = 2
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "primary_phone\n900000001\n900000002\n900000003\n"
    with pytest.raises(err.ImportInvalidFile) as exc:
        _job(company, owner, csv)
    assert exc.value.details["reason"] == "too_many_rows"


def test_upload_rejects_too_many_columns(make_company, settings):
    settings.CRM_IMPORT_MAX_COLUMNS = 2
    company, owner, _ = make_company("Acme", slug="acme")
    with pytest.raises(err.ImportInvalidFile) as exc:
        _job(company, owner, "primary_phone,first_name,last_name\n1,2,3\n")
    assert exc.value.details["reason"] == "too_many_columns"


def test_upload_rejects_oversize_file(make_company, settings):
    settings.CRM_IMPORT_MAX_BYTES = 10
    company, owner, _ = make_company("Acme", slug="acme")
    with pytest.raises(err.AppError) as exc:
        _job(company, owner, "primary_phone\n900000001\n")
    assert exc.value.http_status == 413


def test_upload_rejects_file_without_rows(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    with pytest.raises(err.ImportInvalidFile) as exc:
        _job(company, owner, "primary_phone,first_name\n")
    assert exc.value.details["reason"] == "no_rows"


def test_upload_reads_csv_with_bom(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    content = "﻿primary_phone,first_name\n900000001,Ali\n".encode()
    job = _job(company, owner, upload=SimpleUploadedFile("c.csv", content, content_type="text/csv"))
    assert job.source_headers == ["primary_phone", "first_name"]
    assert job.total_rows == 1


def test_upload_xlsx_reads_numeric_values_as_text(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    upload = _xlsx_upload([["primary_phone", "first_name"], [900000001, "Ali"]])
    job = _job(company, owner, upload=upload)
    assert job.source_rows[0]["primary_phone"] == "900000001"


# --- Preview -----------------------------------------------------------------
def test_preview_returns_first_10_rows(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "primary_phone\n" + "\n".join(f"90000{i:04d}" for i in range(12)) + "\n"
    job = _job(company, owner, csv)
    job = services.prepare_preview(job)
    assert job.status == CRMImportJob.Status.READY
    assert len(job.preview["rows"]) == 10
    assert job.preview["total_rows"] == 12


def test_preview_suggests_mapping_from_synonyms(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _job(company, owner, "телефон,ном,насаб\n900000001,Али,Валиев\n")
    job = services.prepare_preview(job)
    suggested = job.preview["suggested_mapping"]["columns"]
    assert suggested == {"телефон": "primary_phone", "ном": "first_name", "насаб": "last_name"}


def test_preview_duplicate_analysis_counts_existing(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    _contact(company, primary_phone="992446006161", display_name="Мавҷуда")
    # Ҳамон рақам бо формати дигар — нормализатсия бояд онҳоро як кунад.
    job = _job(company, owner, "primary_phone\n+992 44 600 61 61\n900000009\n")
    job = services.prepare_preview(job)
    duplicates = job.preview["duplicates"]
    assert duplicates["analyzed"] is True
    assert duplicates["existing_matches"] == 1
    assert duplicates["samples"][0]["display_name"] == "Мавҷуда"


def test_preview_duplicate_analysis_counts_in_file_duplicates(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _job(company, owner, "primary_phone\n900000001\n0900000001\n900000002\n")
    job = services.prepare_preview(job)
    assert job.preview["duplicates"]["in_file_duplicates"] == 1


def test_preview_without_identity_column_reports_reason(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _job(company, owner, "first_name\nАли\n")
    job = services.prepare_preview(job)
    assert job.preview["duplicates"] == {
        "analyzed": False,
        "reason": "missing_identity_column",
    }


def test_preview_rejected_while_processing(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _job(company, owner, "primary_phone\n900000001\n")
    CRMImportJob.objects.filter(pk=job.pk).update(status=CRMImportJob.Status.PROCESSING)
    with pytest.raises(err.Conflict) as exc:
        services.prepare_preview(job)
    assert exc.value.details["status"] == "processing"


def test_preview_is_idempotent_from_ready(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _job(company, owner, "primary_phone\n900000001\n")
    job = services.prepare_preview(job)
    job = services.prepare_preview(job)
    assert job.status == CRMImportJob.Status.READY


def test_preview_sanitizes_formula_values(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _job(company, owner, "primary_phone,city\n900000001,=SUM(A1)\n")
    job = services.prepare_preview(job)
    assert job.preview["rows"][0]["city"] == "'=SUM(A1)"


# --- Санҷиши mapping ----------------------------------------------------------
def test_confirm_unknown_field_in_mapping(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = services.prepare_preview(_job(company, owner, "primary_phone\n900000001\n"))
    with pytest.raises(err.ValidationError) as exc:
        services.confirm_import(job=job, actor=owner, column_mapping={"primary_phone": "salary"})
    assert "salary" in exc.value.details["unknown_fields"]


def test_confirm_mapping_without_identity_column_rejected(make_company):
    """Сутуни ҳатмӣ (телефон Ё email) map нашудааст -> validation error."""
    company, owner, _ = make_company("Acme", slug="acme")
    job = services.prepare_preview(
        _job(company, owner, "primary_phone,first_name\n900000001,Али\n")
    )
    with pytest.raises(err.ValidationError) as exc:
        services.confirm_import(job=job, actor=owner, column_mapping={"first_name": "first_name"})
    assert sorted(exc.value.details["required_any"]) == ["email", "primary_phone"]


def test_confirm_mapping_with_column_missing_in_file(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = services.prepare_preview(_job(company, owner, "primary_phone\n900000001\n"))
    with pytest.raises(err.ValidationError) as exc:
        services.confirm_import(job=job, actor=owner, column_mapping={"telefon": "primary_phone"})
    assert exc.value.details["unknown_columns"] == ["telefon"]


def test_confirm_two_columns_to_one_field_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = services.prepare_preview(
        _job(company, owner, "primary_phone,first_name\n900000001,Али\n")
    )
    with pytest.raises(err.ValidationError) as exc:
        services.confirm_import(
            job=job,
            actor=owner,
            column_mapping={"primary_phone": "primary_phone", "first_name": "primary_phone"},
        )
    assert exc.value.details["duplicated_fields"] == ["primary_phone"]


def test_confirm_overwrite_outside_mapping_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = services.prepare_preview(_job(company, owner, "primary_phone\n900000001\n"))
    with pytest.raises(err.ValidationError) as exc:
        services.confirm_import(
            job=job,
            actor=owner,
            column_mapping={
                "columns": {"primary_phone": "primary_phone"},
                "overwrite": ["city"],
            },
        )
    assert exc.value.details["overwrite_unknown"] == ["city"]


def test_confirm_invalid_strategy_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = services.prepare_preview(_job(company, owner, "primary_phone\n900000001\n"))
    with pytest.raises(err.ValidationError):
        services.confirm_import(job=job, actor=owner, duplicate_strategy="create_duplicate")


def test_confirm_before_preview_rejected(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _job(company, owner, "primary_phone\n900000001\n")
    with pytest.raises(err.ImportNotReady) as exc:
        services.confirm_import(job=job, actor=owner)
    assert exc.value.details["status"] == "uploaded"


# --- Воридоти contacts: роҳи асосӣ -------------------------------------------
def test_csv_contacts_import_creates_contacts(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    csv = (
        "primary_phone,first_name,last_name,email,city\n"
        "+992 44 600 61 61,Али,Валиев,ALI@Example.COM,Душанбе\n"
        "900000002,Зебо,Каримова,zebo@example.com,Хуҷанд\n"
    )
    job = _run(_job(company, owner, csv), actor=owner)
    assert job.status == CRMImportJob.Status.COMPLETED
    assert (job.created, job.updated, job.skipped, job.failed) == (2, 0, 0, 0)
    assert job.progress == 100
    contact = CRMContact.objects.for_company(company).get(primary_phone="992446006161")
    assert contact.email == "ali@example.com"  # нормализатсияи email
    assert contact.city == "Душанбе"


def test_xlsx_contacts_import_creates_contacts(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    upload = _xlsx_upload(
        [["primary_phone", "first_name"], ["0446006161", "Али"], [900000002, "Зебо"]]
    )
    job = _run(_job(company, owner, upload=upload), actor=owner)
    assert job.created == 2
    # Префикси trunk-и «0» тоза ва коди кишвар часпонида шуд.
    assert CRMContact.objects.for_company(company).filter(primary_phone="992446006161").exists()


def test_contact_display_name_built(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "primary_phone,first_name,last_name\n900000001,Али,Валиев\n"))
    assert job.created == 1
    contact = CRMContact.objects.for_company(company).get(primary_phone="992900000001")
    assert contact.display_name == "Валиев Али"


def test_contact_without_phone_and_email_fails_row(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "primary_phone,first_name\n900000001,Али\n,Зебо\n"
    job = _run(_job(company, owner, csv))
    assert job.created == 1
    assert job.failed == 1
    assert job.status == CRMImportJob.Status.COMPLETED_WITH_ERRORS
    assert job.row_errors[0]["row"] == 3


def test_formula_injection_neutralized_on_create(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "primary_phone,first_name\n900000001,=2+5\n"))
    assert job.created == 1
    contact = CRMContact.objects.for_company(company).get(primary_phone="992900000001")
    assert contact.first_name == "'=2+5"  # пешванди апостроф


def test_xlsx_formula_cells_never_import_formulas(make_company):
    """XLSX танҳо қиматҳо: ячейкаи формула (бе кэш) холӣ мешавад, на формула."""
    company, owner, _ = make_company("Acme", slug="acme")
    upload = _xlsx_upload([["primary_phone", "first_name"], ["900000001", "=1+2"]])
    job = _run(_job(company, owner, upload=upload))
    assert job.created == 1
    contact = CRMContact.objects.for_company(company).get(primary_phone="992900000001")
    assert not contact.first_name.startswith("=")


# --- Стратегияҳои дубликат ----------------------------------------------------
def test_skip_strategy_skips_existing(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company, primary_phone="992900000001", first_name="Аслӣ")
    job = _run(_job(company, owner, "primary_phone,first_name\n900000001,Нав\n"), strategy="skip")
    assert (job.created, job.updated, job.skipped, job.failed) == (0, 0, 1, 0)
    existing.refresh_from_db()
    assert existing.first_name == "Аслӣ"  # пешфарз сабти дастиро ламс намекунад


def test_default_strategy_is_skip(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    _contact(company, primary_phone="992900000001")
    job = _run(_job(company, owner, "primary_phone\n900000001\n"))  # бе стратегия
    assert job.duplicate_strategy == CRMImportJob.DuplicateStrategy.SKIP
    assert job.skipped == 1


def test_update_existing_fills_empty_fields(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company, primary_phone="992900000001", first_name="", city="")
    csv = "primary_phone,first_name,city\n900000001,Али,Душанбе\n"
    job = _run(_job(company, owner, csv), actor=owner, strategy="update_existing")
    assert job.updated == 1
    existing.refresh_from_db()
    assert existing.first_name == "Али"
    assert existing.city == "Душанбе"


def test_update_existing_keeps_filled_fields_without_overwrite(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company, primary_phone="992900000001", city="Душанбе")
    csv = "primary_phone,city\n900000001,Хуҷанд\n"
    job = _run(_job(company, owner, csv), strategy="update_existing")
    existing.refresh_from_db()
    assert existing.city == "Душанбе"  # бе overwrite ламс намешавад
    assert job.updated == 0
    assert job.skipped == 1


def test_update_existing_overwrites_listed_fields(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company, primary_phone="992900000001", city="Душанбе")
    mapping = {
        "columns": {"primary_phone": "primary_phone", "city": "city"},
        "overwrite": ["city"],
    }
    job = _run(
        _job(company, owner, "primary_phone,city\n900000001,Хуҷанд\n"),
        mapping=mapping,
        strategy="update_existing",
    )
    existing.refresh_from_db()
    assert existing.city == "Хуҷанд"
    assert job.updated == 1


def test_merge_adds_extra_phone_row(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    existing = _contact(
        company, primary_phone="992900000001", email="ali@example.com", first_name="Али"
    )
    # Мувофиқат аз рӯи email; рақами нав гум намешавад — ContactPhone мешавад.
    csv = "email,primary_phone\nali@example.com,900000099\n"
    job = _run(_job(company, owner, csv), actor=owner, strategy="merge")
    assert job.updated == 1
    assert (
        ContactPhone.objects.for_company(company)
        .filter(contact=existing, phone_normalized="992900000099")
        .exists()
    )


def test_merge_fills_empty_scalar_fields_only(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company, primary_phone="992900000001", first_name="Аслӣ", city="")
    csv = "primary_phone,first_name,city\n900000001,Дигар,Душанбе\n"
    job = _run(_job(company, owner, csv), strategy="merge")
    existing.refresh_from_db()
    assert existing.first_name == "Аслӣ"  # merge ҳеҷ гоҳ пуррро иваз намекунад
    assert existing.city == "Душанбе"  # холӣ пур шуд
    assert job.updated == 1


def test_error_strategy_marks_duplicate_row_failed(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company, primary_phone="992900000001", first_name="Аслӣ")
    job = _run(_job(company, owner, "primary_phone,first_name\n900000001,Нав\n"), strategy="error")
    assert job.failed == 1
    assert job.status == CRMImportJob.Status.COMPLETED_WITH_ERRORS
    existing.refresh_from_db()
    assert existing.first_name == "Аслӣ"


def test_in_file_duplicate_follows_strategy(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "primary_phone\n900000001\n0900000001\n"  # ҳамон рақар бо ду формат
    job = _run(_job(company, owner, csv), strategy="skip")
    assert (job.created, job.skipped) == (1, 1)
    assert CRMContact.objects.for_company(company).filter(primary_phone="992900000001").count() == 1


# --- Воридоти leads -----------------------------------------------------------
def test_lead_import_reuses_existing_contact(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    existing = _contact(company, primary_phone="992900000001")
    csv = "contact_phone,title\n900000001,Хариди 2-хона\n"
    job = _run(_job(company, owner, csv, target="leads"), actor=owner)
    assert job.created == 1
    lead = Lead.objects.for_company(company).get()
    assert lead.contact_id == existing.id
    assert CRMContact.objects.for_company(company).count() == 1  # контакти нав нашуд


def test_lead_import_creates_new_contact(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "contact_phone,contact_first_name,contact_last_name,title\n900000001,Али,Валиев,Дархост\n"
    job = _run(_job(company, owner, csv, target="leads"))
    assert job.created == 1
    contact = CRMContact.objects.for_company(company).get(primary_phone="992900000001")
    assert contact.display_name == "Валиев Али"
    assert Lead.objects.for_company(company).get().contact_id == contact.id


def test_lead_source_resolved_by_code_company_wins(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    LeadSource.objects.create(company=None, code="website", name="Global")
    own = LeadSource.objects.create(company=company, code="website", name="Own")
    csv = "contact_phone,source\n900000001,website\n"
    job = _run(_job(company, owner, csv, target="leads"))
    assert job.created == 1
    assert Lead.objects.for_company(company).get().source_id == own.id


def test_lead_global_source_resolved_when_no_company_one(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    global_source = LeadSource.objects.create(company=None, code="referral", name="Referral")
    job = _run(_job(company, owner, "contact_phone,source\n900000001,referral\n", target="leads"))
    assert Lead.objects.for_company(company).get().source_id == global_source.id


def test_lead_unknown_source_fails_row(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "contact_phone,source\n900000001,telegram\n", target="leads"))
    assert job.failed == 1
    assert "source" in job.row_errors[0]["errors"]
    assert Lead.objects.for_company(company).count() == 0


def test_lead_assignee_by_email_sets_assigned_status(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent)
    csv = "contact_phone,assigned_to\n900000001,AGENT@example.com\n"
    job = _run(_job(company, owner, csv, target="leads"), actor=owner)
    assert job.created == 1
    lead = Lead.objects.for_company(company).get()
    assert lead.assigned_to_id == agent.id
    assert lead.status == Lead.Status.ASSIGNED


def test_lead_without_assignee_stays_new(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "contact_phone\n900000001\n", target="leads"))
    assert Lead.objects.for_company(company).get().status == Lead.Status.NEW


def test_lead_assignee_non_member_fails_row(make_company, make_user):
    company, owner, _ = make_company("Acme", slug="acme")
    make_user("ghost@example.com")  # корбар ҳаст, вале узви ширкат нест
    csv = "contact_phone,assigned_to\n900000001,ghost@example.com\n"
    job = _run(_job(company, owner, csv, target="leads"))
    assert job.failed == 1
    assert "assigned_to" in job.row_errors[0]["errors"]


def test_lead_assignee_cross_tenant_rejected(make_company, make_user):
    """Узви ширкати ДИГАР ҳамчун масъул рад мешавад — изолятсияи tenant."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    foreign = make_user("foreign@example.com")
    _member(company_b, foreign)  # танҳо дар B фаъол аст
    csv = "contact_phone,assigned_to\n900000001,foreign@example.com\n"
    job = _run(_job(company_a, owner_a, csv, target="leads"))
    assert job.failed == 1
    assert Lead.objects.for_company(company_a).count() == 0


def test_lead_budget_parsed_as_decimal(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    csv = (
        "contact_phone,estimated_budget_min,estimated_budget_max,currency\n"
        '900000001,"250 000,50",400000,tjs\n'
    )
    job = _run(_job(company, owner, csv, target="leads"))
    assert job.created == 1
    lead = Lead.objects.for_company(company).get()
    assert lead.estimated_budget_min == Decimal("250000.50")
    assert lead.estimated_budget_max == Decimal("400000")
    assert lead.currency == "TJS"


def test_lead_invalid_decimal_fails_row(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "contact_phone,estimated_budget_min\n900000001,бисёр\n"
    job = _run(_job(company, owner, csv, target="leads"))
    assert job.failed == 1
    assert "estimated_budget_min" in job.row_errors[0]["errors"]


def test_lead_negative_budget_fails_row(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(
        _job(company, owner, "contact_phone,estimated_budget_min\n900000001,-5\n", target="leads")
    )
    assert job.failed == 1


def test_lead_range_min_over_max_fails_row(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "contact_phone,preferred_rooms_min,preferred_rooms_max\n900000001,4,2\n"
    job = _run(_job(company, owner, csv, target="leads"))
    assert job.failed == 1
    assert Lead.objects.for_company(company).count() == 0


def test_lead_title_formula_sanitized(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(
        _job(company, owner, "contact_phone,title\n900000001,=HYPERLINK(1)\n", target="leads")
    )
    assert job.created == 1
    assert Lead.objects.for_company(company).get().title == "'=HYPERLINK(1)"


def test_lead_choice_field_validated(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(
        _job(company, owner, "contact_phone,temperature\n900000001,boiling\n", target="leads")
    )
    assert job.failed == 1
    job2 = _run(_job(company, owner, "contact_phone,temperature\n900000002,hot\n", target="leads"))
    assert job2.created == 1
    assert Lead.objects.for_company(company).get().temperature == Lead.Temperature.HOT


# --- Идемпотентӣ: confirm-и дукарата ва checkpoint ----------------------------
def test_double_confirm_yields_single_result(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "primary_phone\n900000001\n"), actor=owner)
    assert job.status == CRMImportJob.Status.COMPLETED
    with pytest.raises(err.ImportNotReady):
        services.confirm_import(job=job, actor=owner)
    job.refresh_from_db()
    assert job.created == 1  # ҳисобкунакҳо дучанд нашуданд
    assert CRMContact.objects.for_company(company).count() == 1


def test_task_noop_when_job_not_processing(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "primary_phone\n900000001\n"))
    result = services.process_import_job(str(job.pk))
    assert result == {"noop": 1}
    job.refresh_from_db()
    assert job.created == 1


def test_task_resumes_from_checkpoint(make_company):
    """Retry сатрҳои аллакай коркардшударо ТАКРОР намекунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "primary_phone\n900000001\n900000002\n900000003\n"
    job = services.prepare_preview(_job(company, owner, csv))
    # Худро ба ҷои retry-и worker мемонем: сатри 1 гӯё аллакай коркард шудааст.
    CRMImportJob.objects.filter(pk=job.pk).update(
        status=CRMImportJob.Status.PROCESSING,
        column_mapping={"columns": {"primary_phone": "primary_phone"}, "overwrite": []},
        duplicate_strategy="skip",
        processed_rows=1,
        created=1,
    )
    services.process_import_job(str(job.pk))
    job.refresh_from_db()
    assert job.status == CRMImportJob.Status.COMPLETED
    assert job.processed_rows == 3
    assert job.created == 3  # 1 (пешина) + 2 сатри боқимонда
    # Сатри 1 такрор нашуд — контакти он умуман сохта нашудааст.
    assert not CRMContact.objects.for_company(company).filter(primary_phone="992900000001").exists()
    assert CRMContact.objects.for_company(company).count() == 2


def test_task_rerun_after_completion_is_noop(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "primary_phone\n900000001\n"))
    before = CRMContact.objects.for_company(company).count()
    services.process_import_job(str(job.pk))
    services.process_import_job(str(job.pk))
    assert CRMContact.objects.for_company(company).count() == before


def test_batches_update_progress_and_checkpoint(make_company, settings):
    settings.CRM_IMPORT_BATCH_SIZE = 2
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "primary_phone\n" + "\n".join(f"90000000{i}" for i in range(1, 6)) + "\n"
    job = _run(_job(company, owner, csv), actor=owner)
    assert job.processed_rows == 5
    assert job.progress == 100
    assert job.created == 5
    assert job.status == CRMImportJob.Status.COMPLETED


# --- Файли хатоҳо -------------------------------------------------------------
def test_errors_file_created_for_failed_rows(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "primary_phone,first_name\n900000001,Али\n,БеТелефон\n"
    job = _run(_job(company, owner, csv), actor=owner)
    assert job.status == CRMImportJob.Status.COMPLETED_WITH_ERRORS
    assert job.errors_file is not None
    assert job.errors_file.status == FileObject.Status.READY
    assert job.errors_file.content_type == "text/csv"
    assert job.errors_file.size > 0


def test_errors_download_url_issued(make_company, settings):
    company, owner, _ = make_company("Acme", slug="acme")
    csv = "primary_phone\n900000001\nтелефон-нест\n"  # сатри дуюм ноком мешавад
    job = _run(_job(company, owner, csv), actor=owner)
    url, expires_in = services.issue_errors_download(job=job, actor=owner)
    assert job.errors_file.object_key in url
    assert expires_in == int(settings.FILE_SIGNED_URL_TTL)


def test_errors_download_without_failures_not_found(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "primary_phone\n900000001\n"))
    assert job.errors_file_id is None
    with pytest.raises(err.NotFound):
        services.issue_errors_download(job=job, actor=owner)


def test_no_errors_file_when_all_rows_succeed(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "primary_phone\n900000001\n"))
    assert job.status == CRMImportJob.Status.COMPLETED
    assert job.errors_file_id is None


# --- Cancel -------------------------------------------------------------------
def test_cancel_from_ready(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = services.prepare_preview(_job(company, owner, "primary_phone\n900000001\n"))
    job = services.cancel_import(job=job, actor=owner, reason="лозим нест")
    assert job.status == CRMImportJob.Status.CANCELLED
    assert job.finished_at is not None
    assert CRMContact.objects.for_company(company).count() == 0


def test_cancel_rejected_while_processing(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _job(company, owner, "primary_phone\n900000001\n")
    CRMImportJob.objects.filter(pk=job.pk).update(status=CRMImportJob.Status.PROCESSING)
    with pytest.raises(err.Conflict) as exc:
        services.cancel_import(job=job, actor=owner)
    assert exc.value.details["status"] == "processing"


def test_cancel_rejected_after_completed(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "primary_phone\n900000001\n"))
    with pytest.raises(err.Conflict):
        services.cancel_import(job=job, actor=owner)


# --- Изолятсияи tenant --------------------------------------------------------
def test_jobs_scoped_by_company(make_company):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    job = _job(company_b, owner_b, "primary_phone\n900000001\n")
    assert not CRMImportJob.objects.for_company(company_a).filter(pk=job.pk).exists()
    assert CRMImportJob.objects.for_company(company_b).filter(pk=job.pk).exists()


def test_import_does_not_match_contacts_of_other_company(make_company):
    """Дубликати ширкати дигар дубликат НЕСТ — ҳар tenant ҷаҳони худро дорад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    _contact(company_b, primary_phone="992900000001", first_name="Бегона")
    job = _run(_job(company_a, owner_a, "primary_phone\n900000001\n"), strategy="skip")
    assert job.created == 1  # skip нашуд — контакти B ноаён аст
    assert CRMContact.objects.for_company(company_a).count() == 1
    assert CRMContact.objects.for_company(company_b).count() == 1


# --- Буҷаи query дар batch ----------------------------------------------------
def test_duplicate_lookup_is_batched_not_per_row(make_company):
    """40 сатри такрорӣ бо skip: ҷустуҷӯи дубликат batch-ӣ аст, на сатр-ба-сатр."""
    company, owner, _ = make_company("Acme", slug="acme")
    for i in range(40):
        _contact(company, primary_phone=f"9929000001{i:02d}")
    csv = "primary_phone\n" + "\n".join(f"9000001{i:02d}" for i in range(40)) + "\n"
    job = services.prepare_preview(_job(company, owner, csv))
    CRMImportJob.objects.filter(pk=job.pk).update(
        status=CRMImportJob.Status.PROCESSING,
        column_mapping={"columns": {"primary_phone": "primary_phone"}, "overwrite": []},
        duplicate_strategy="skip",
    )
    with CaptureQueriesContext(connection) as ctx:
        services.process_import_job(str(job.pk))
    job.refresh_from_db()
    assert job.skipped == 40
    # 3 дархости ҷустуҷӯ + бор кардани job/company + checkpoint + хотима + audit.
    assert len(ctx.captured_queries) < 25, [q["sql"][:80] for q in ctx.captured_queries]


# --- Мӯҳлати job-ҳои партофташуда ---------------------------------------------
def test_expire_stale_jobs_marks_old_ones(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    old = _job(company, owner, "primary_phone\n900000001\n")
    fresh = services.prepare_preview(_job(company, owner, "primary_phone\n900000002\n"))
    CRMImportJob.objects.filter(pk=old.pk).update(updated_at=timezone.now() - timedelta(hours=72))
    expired = services.expire_stale_jobs()
    assert expired == 1
    old.refresh_from_db()
    fresh.refresh_from_db()
    assert old.status == CRMImportJob.Status.EXPIRED
    assert fresh.status == CRMImportJob.Status.READY


def test_expire_task_returns_summary(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _job(company, owner, "primary_phone\n900000001\n")
    CRMImportJob.objects.filter(pk=job.pk).update(updated_at=timezone.now() - timedelta(hours=72))
    result = expire_stale_import_jobs.apply(kwargs={"now": timezone.now().isoformat()}).get()
    assert result == {"expired": 1}


def test_completed_jobs_never_expire(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    job = _run(_job(company, owner, "primary_phone\n900000001\n"))
    CRMImportJob.objects.filter(pk=job.pk).update(updated_at=timezone.now() - timedelta(hours=720))
    assert services.expire_stale_jobs() == 0
    job.refresh_from_db()
    assert job.status == CRMImportJob.Status.COMPLETED


# --- Танзимот ва иҷозатҳо -----------------------------------------------------
def test_import_permission_codes_registered():
    from apps.permissions.constants import ALL_CODES, ROLE_TEMPLATES

    assert "crm_contact.import" in ALL_CODES
    assert "crm_lead.import" in ALL_CODES
    director_codes = ROLE_TEMPLATES["sales_director"][1]
    assert "crm_contact.import" in director_codes
    assert "crm_lead.import" in director_codes
    agent_codes = ROLE_TEMPLATES["sales_agent"][1]
    assert "crm_contact.import" not in agent_codes
    assert "crm_lead.import" not in agent_codes


def test_beat_schedule_contains_expiry_task(settings):
    entry = settings.CELERY_BEAT_SCHEDULE["crm-imports-expire-stale"]
    assert entry["task"] == "apps.crm.tasks_imports.expire_stale_import_jobs"
    assert entry["options"]["queue"] == "maintenance"


def test_import_settings_defaults(settings):
    assert settings.CRM_IMPORT_MAX_ROWS == 5000
    assert settings.CRM_IMPORT_MAX_COLUMNS == 60
    assert settings.CRM_IMPORT_BATCH_SIZE == 200


# --- Сатҳи HTTP (то васли router 404 мегиранд — баъди васл сабз мешаванд) -----
def test_http_upload_returns_job(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(
        URL,
        {"target": "contacts", "file": _csv_upload("primary_phone\n900000001\n")},
        format="multipart",
    )
    assert resp.status_code == 201, resp.content
    body = resp.json()
    assert body["status"] == "uploaded"
    assert body["total_rows"] == 1


def test_http_full_flow(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    upload = client.post(
        URL,
        {"target": "contacts", "file": _csv_upload("primary_phone,first_name\n900000001,Али\n")},
        format="multipart",
    )
    assert upload.status_code == 201, upload.content
    job_id = upload.json()["id"]

    preview = client.post(f"{URL}{job_id}/preview/", {}, format="json")
    assert preview.status_code == 200, preview.content
    assert preview.json()["status"] == "ready"

    confirm = client.post(f"{URL}{job_id}/confirm/", {"duplicate_strategy": "skip"}, format="json")
    assert confirm.status_code == 200, confirm.content
    body = confirm.json()
    assert body["status"] == "completed"
    assert body["created"] == 1
    assert CRMContact.objects.for_company(company).filter(primary_phone="992900000001").exists()


#: Матни CSV бо як тамос — маҳз ҳамон навъи маълумоте, ки набояд ба корбари
#: дигар расад (`CRMImportJob.source_rows` онро дар сатр нигоҳ медорад).
CSV_SECRET = "primary_phone,first_name\n900000111,Маҳфӣ\n"


@pytest.mark.django_db
def test_an_import_job_belongs_to_the_person_who_uploaded_it(make_company, make_user, auth_client):
    """【ХАТОИ ВОҚЕӢ】Job-и воридот марзи ЭГАДОРӢ надошт.

    `CRMImportJob` файли боркардашударо ДАРУНИ худ нигоҳ медорад
    (`source_rows`), яъне сатр маълумоти хоми шахсиро дар бар мегирад.

    Дар стеки зинда чунин чен шуд: ду директори ҲАМОН ширкат, ҳарду бо
    `crm_contact.import`. Директори ДУЮМ job-и якумро мехонд, `preview`
    мекард ва маълумоти боркардаи ӯро («SECRET Alice Corp / alice@…»)
    мегирифт, ва метавонист онро `confirm` ё `cancel` кунад.

    Актёри бе иҷозати `import` аллакай `404` мегирифт — яъне дарвозаи ИҶОЗАТ
    кор мекард, вале марзи ЭГАДОРӢ умуман набуд. `CRMExportJobViewSet` дар
    ҳамин домен `created_by`-ро аллакай филтр мекунад.
    """
    from apps.memberships.models import Membership, MemberType

    company, owner, _ = make_company("Acme", slug="acme")
    other = make_user()
    other_membership = Membership.objects.create(
        company=company,
        user=other,
        status=Membership.Status.ACTIVE,
        member_type=MemberType.STAFF,
    )
    grant(other_membership, "crm_contact.import", "crm_contact.view", "crm_contact.manage")

    mine = auth_client(owner, company)
    upload = mine.post(
        URL,
        {
            "target": "contacts",
            "file": _csv_upload(CSV_SECRET),
        },
        format="multipart",
    )
    assert upload.status_code == 201, upload.content
    job_id = upload.json()["id"]

    theirs = auth_client(other, company)

    # Хондан, дидан ва ҳолат иваз кардан — ҳамааш барои каси дигар «нест».
    assert theirs.get(f"{URL}{job_id}/").status_code == 404
    assert theirs.post(f"{URL}{job_id}/preview/", {}, format="json").status_code == 404
    assert theirs.post(f"{URL}{job_id}/cancel/", {}, format="json").status_code == 404
    assert job_id not in {row["id"] for row in theirs.get(URL).json()["results"]}

    # КОНТРОЛИ МУСБАТ: соҳиби job то ҳол ҳама чизро мебинад — филтр танҳо
    # марзи эгадориро мегузорад, на кори худи корбарро мебандад.
    assert mine.get(f"{URL}{job_id}/").status_code == 200
    assert job_id in {row["id"] for row in mine.get(URL).json()["results"]}
