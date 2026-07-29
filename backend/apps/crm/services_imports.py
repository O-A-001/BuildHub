"""Қабати хидматии воридоти CRM: contacts ва leads аз CSV/XLSX.

Ин модул ЯГОНА манбаи ҳақиқат барои давраи ҳаёти ``CRMImportJob`` аст: view
танҳо payload месанҷад ва ба ин ҷо медиҳад; Celery task низ маҳз ҳамин
функсияҳоро даъват мекунад.

Муҳофизҳо (ҳамон мактаби ``apps/properties/import_units.py``):

* ҳадди андозаи файл, шумораи сатр ва сутун — аз муҳит (``CRM_IMPORT_*``);
* XLSM/macro -> РАД бо 415 (ҳам аз рӯи extension/MIME, ҳам аз рӯи мавҷудияти
  ``vbaProject`` дар дохили архив);
* zip-bomb: ҳаҷми УМУМИИ кушодашудаи XLSX маҳдуд аст — архив пеш аз openpyxl
  бо ``zipfile`` санҷида мешавад;
* XLSX танҳо ҚИМАТҲО хонда мешавад (``data_only=True``) — формула ҳамчун
  формула ҳеҷ гоҳ иҷро ё нигоҳ дошта намешавад;
* ҳар қимати матние, ки ба майдони матнӣ меравад, бо ``sanitize_cell``
  безарар мешавад (пешванди апостроф барои ``= + - @``).

Дубликат (contacts) МАҲЗ аз рӯи телефон/email-и НОРМАЛИЗАТСИЯшуда ёфта
мешавад; стратегияи пешфарз ``skip`` аст ва сабти дастии корбарро ламс
намекунад — танҳо ``update_existing``/``merge``-и интихобшуда онро тағйир
медиҳанд.

Идемпотентӣ: confirm танҳо аз ``ready`` мегузарад (бо қулфи сатр), бинобар ин
confirm-и дукарата танҳо ЯК task месозад; худи task бо checkpoint-и
``processed_rows`` кор мекунад — retry сатрҳои аллакай коркардшударо такрор
намекунад (ҳар batch atomic аст ва checkpoint дар ҲАМОН transaction сабт
мешавад).

Пул ҳамеша ``Decimal``; ҳамаи вақтҳо timezone-aware.
"""

from __future__ import annotations

import csv
import hashlib
import io
import logging
import zipfile
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.files.models import FileObject
from apps.files.storage import build_object_key

# Муҳофизи ягонаи formula injection — ҳамон functia-и воридоти Phase 2, то ду
# нусхаи қоида пайдо нашавад.
from apps.properties.import_units import sanitize_cell

from .import_models import CRMImportJob
from .models import CRMContact, Lead, LeadSource
from .normalizers import build_display_name, normalize_email, normalize_phone

log = logging.getLogger("buildhub.crm")

#: Slug-и entity барои audit.
ENTITY = "crm_import"

#: Кодҳои иҷозат — манбаъ: ``apps/permissions/constants.py``.
CONTACT_IMPORT_PERMISSION = "crm_contact.import"
LEAD_IMPORT_PERMISSION = "crm_lead.import"
#: target -> коди иҷозат; ҳар амали job маҳз бо иҷозати ҳамон target санҷида
#: мешавад (воридоти контакт ва воридоти lead ду хатари гуногунанд).
IMPORT_PERMISSIONS: dict[str, str] = {
    CRMImportJob.Target.CONTACTS: CONTACT_IMPORT_PERMISSION,
    CRMImportJob.Target.LEADS: LEAD_IMPORT_PERMISSION,
}

#: Ҳолатҳое, ки preview иҷозат дода мешавад (то оғози коркард).
_PREVIEWABLE_STATUSES = (
    CRMImportJob.Status.UPLOADED,
    CRMImportJob.Status.VALIDATING,
    CRMImportJob.Status.READY,
)
#: Ҳолатҳое, ки бекоркунӣ иҷозат дода мешавад — worker ҳанӯз соҳиби job нест.
_CANCELLABLE_STATUSES = _PREVIEWABLE_STATUSES

#: MIME-ҳои дорои macro — новобаста аз extension рад мешаванд.
_MACRO_CONTENT_TYPES = frozenset(
    {
        "application/vnd.ms-excel.sheet.macroenabled.12",
        "application/vnd.ms-excel.sheet.binary.macroenabled.12",
        "application/vnd.ms-excel.template.macroenabled.12",
    }
)
#: Extension-ҳои дорои macro/binary — ҳамеша рад.
_MACRO_EXTENSIONS = (".xlsm", ".xlsb", ".xltm")


# --- Ҳудудҳо (қоидаи муҳит, на константаи код) --------------------------------
def _max_rows() -> int:
    return int(getattr(settings, "CRM_IMPORT_MAX_ROWS", 5000))


def _max_bytes() -> int:
    return int(getattr(settings, "CRM_IMPORT_MAX_BYTES", 10 * 1024 * 1024))


def _max_columns() -> int:
    return int(getattr(settings, "CRM_IMPORT_MAX_COLUMNS", 60))


def _max_uncompressed_bytes() -> int:
    return int(getattr(settings, "CRM_IMPORT_MAX_UNCOMPRESSED_BYTES", 50 * 1024 * 1024))


def _batch_size() -> int:
    return max(1, int(getattr(settings, "CRM_IMPORT_BATCH_SIZE", 200)))


# --- Луғати майдонҳо ---------------------------------------------------------
#: Майдонҳои матнии контакт (sanitize мешаванд).
_CONTACT_TEXT_FIELDS = frozenset(
    {
        "first_name",
        "last_name",
        "middle_name",
        "organization_name",
        "tax_id",
        "registration_number",
        "country",
        "region",
        "city",
        "district",
        "address",
        "notes",
    }
)
_CONTACT_PHONE_FIELDS = frozenset({"primary_phone", "secondary_phone"})
#: Майдонҳои choice-и контакт: майдон -> қиматҳои иҷозатдодашуда.
_CONTACT_CHOICE_FIELDS: dict[str, frozenset[str]] = {
    "contact_type": frozenset(CRMContact.ContactType.values),
    "preferred_language": frozenset(CRMContact.Language.values),
}
CONTACT_FIELDS = frozenset(
    _CONTACT_TEXT_FIELDS | _CONTACT_PHONE_FIELDS | {"email"} | set(_CONTACT_CHOICE_FIELDS)
)

#: Майдонҳои контактӣ дар воридоти lead (contact_* -> майдони CRMContact).
_LEAD_CONTACT_TEXT_FIELDS = frozenset(
    {
        "contact_first_name",
        "contact_last_name",
        "contact_middle_name",
        "contact_organization_name",
    }
)
_LEAD_TEXT_FIELDS = frozenset(
    {"title", "source_detail", "campaign_reference", "preferred_location"}
)
#: Пул ва масоҳат — ҳамеша Decimal.
_LEAD_DECIMAL_FIELDS = frozenset(
    {
        "estimated_budget_min",
        "estimated_budget_max",
        "preferred_area_min",
        "preferred_area_max",
        "preferred_price_min",
        "preferred_price_max",
    }
)
_LEAD_INT_FIELDS = frozenset(
    {
        "preferred_rooms_min",
        "preferred_rooms_max",
        "preferred_floor_min",
        "preferred_floor_max",
    }
)
_LEAD_CHOICE_FIELDS: dict[str, frozenset[str]] = {
    "temperature": frozenset(Lead.Temperature.values),
    "priority": frozenset(Lead.Priority.values),
    "purchase_timeline": frozenset(Lead.PurchaseTimeline.values),
    "financing_type": frozenset(Lead.FinancingType.values),
}
LEAD_FIELDS = frozenset(
    _LEAD_CONTACT_TEXT_FIELDS
    | _LEAD_TEXT_FIELDS
    | _LEAD_DECIMAL_FIELDS
    | _LEAD_INT_FIELDS
    | set(_LEAD_CHOICE_FIELDS)
    | {"contact_phone", "contact_email", "source", "assigned_to", "currency"}
)

FIELDS_BY_TARGET: dict[str, frozenset[str]] = {
    CRMImportJob.Target.CONTACTS: CONTACT_FIELDS,
    CRMImportJob.Target.LEADS: LEAD_FIELDS,
}
#: Ҳадди ақал ЯКЕ аз ин майдонҳо бояд map шуда бошад — бе он ҷустуҷӯи дубликат
#: ва find-or-create-и контакт имконнопазир аст.
IDENTITY_FIELDS_BY_TARGET: dict[str, frozenset[str]] = {
    CRMImportJob.Target.CONTACTS: frozenset({"primary_phone", "email"}),
    CRMImportJob.Target.LEADS: frozenset({"contact_phone", "contact_email"}),
}

#: Ҷуфтҳои доира: min набояд аз max калон бошад (пеш аз CheckConstraint-и база
#: санҷида мешавад, то корбар хатои фаҳмо гирад, на IntegrityError).
_LEAD_RANGE_PAIRS: tuple[tuple[str, str], ...] = (
    ("estimated_budget_min", "estimated_budget_max"),
    ("preferred_area_min", "preferred_area_max"),
    ("preferred_price_min", "preferred_price_max"),
    ("preferred_rooms_min", "preferred_rooms_max"),
    ("preferred_floor_min", "preferred_floor_max"),
)

#: Синонимҳои сарлавҳа барои пешниҳоди mapping (сарлавҳа бо ҳарфи хурд).
_HEADER_SYNONYMS: dict[str, dict[str, str]] = {
    CRMImportJob.Target.CONTACTS: {
        "phone": "primary_phone",
        "phone_number": "primary_phone",
        "mobile": "primary_phone",
        "телефон": "primary_phone",
        "e-mail": "email",
        "почта": "email",
        "name": "first_name",
        "ном": "first_name",
        "surname": "last_name",
        "насаб": "last_name",
        "organization": "organization_name",
        "ташкилот": "organization_name",
        "шаҳр": "city",
        "эзоҳ": "notes",
    },
    CRMImportJob.Target.LEADS: {
        "phone": "contact_phone",
        "телефон": "contact_phone",
        "email": "contact_email",
        "e-mail": "contact_email",
        "name": "contact_first_name",
        "ном": "contact_first_name",
        "surname": "contact_last_name",
        "насаб": "contact_last_name",
        "budget_min": "estimated_budget_min",
        "budget_max": "estimated_budget_max",
        "manager": "assigned_to",
        "масъул": "assigned_to",
    },
}


# --- Таҳлили файл (parse) ----------------------------------------------------
def _cell_to_text(value: Any) -> str:
    """Қимати ячейкаро ба матни муқоисашаванда меорад (float-и бутун -> int)."""
    if value is None:
        return ""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def _read_csv(file_bytes: bytes) -> tuple[list[str], list[dict[str, str]]]:
    """CSV (UTF-8, бо BOM ҳам) -> сарлавҳаҳо + сатрҳо."""
    text = file_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    headers = [(h or "").strip().lower() for h in (reader.fieldnames or [])]
    rows: list[dict[str, str]] = []
    for raw in reader:
        row = {(k or "").strip().lower(): _cell_to_text(v) for k, v in raw.items() if k}
        if any(v for v in row.values()):
            rows.append(row)
        if len(rows) > _max_rows():
            _raise_too_many_rows(len(rows))
    return headers, rows


def _guard_xlsx_archive(file_bytes: bytes) -> None:
    """Санҷиши архив ПЕШ аз openpyxl: macro ва zip-bomb.

    * ``vbaProject`` дар дохили архив маънои XLSM-и бо номи дигар аст -> 415;
    * ҳаҷми умумии КУШОДАШУДА маҳдуд аст — архиви хурди 100 КБ метавонад
      гигабайтҳо XML-и такроршаванда дошта бошад ва хотираи worker-ро бихӯрад.
    """
    try:
        with zipfile.ZipFile(io.BytesIO(file_bytes)) as archive:
            names = archive.namelist()
            if any("vbaproject" in name.lower() for name in names):
                raise err.AppError(
                    "Файлҳои дорои macro қабул намешаванд.",
                    code="file_type_not_allowed",
                    http_status=415,
                    details={"reason": "macros_not_allowed"},
                )
            total_uncompressed = sum(info.file_size for info in archive.infolist())
            if total_uncompressed > _max_uncompressed_bytes():
                raise err.AppError(
                    "Файл аз ҳад калон аст.",
                    code="file_too_large",
                    http_status=413,
                    details={
                        "reason": "uncompressed_too_large",
                        "max_bytes": _max_uncompressed_bytes(),
                        "uncompressed_bytes": total_uncompressed,
                    },
                )
    except zipfile.BadZipFile as exc:
        raise err.ImportInvalidFile(details={"reason": "not_a_zip"}) from exc


def _read_xlsx(file_bytes: bytes) -> tuple[list[str], list[dict[str, str]]]:
    """XLSX -> сарлавҳаҳо + сатрҳо; танҳо ҚИМАТҲО (``data_only=True``).

    Ячейкаи формулаи бе қимати кэшшуда ``None`` мешавад — формула ҳамчун
    формула ҳеҷ гоҳ ба система намерасад.
    """
    from openpyxl import load_workbook

    _guard_xlsx_archive(file_bytes)
    wb = load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    try:
        ws = wb.active
        rows_iter = ws.iter_rows(values_only=True)
        try:
            header_row = next(rows_iter)
        except StopIteration:
            return [], []
        headers = [_cell_to_text(h).lower() for h in header_row]
        rows: list[dict[str, str]] = []
        for values in rows_iter:
            if values is None or all(v is None for v in values):
                continue
            row = {
                headers[i]: _cell_to_text(v)
                for i, v in enumerate(values)
                if i < len(headers) and headers[i]
            }
            rows.append(row)
            if len(rows) > _max_rows():
                _raise_too_many_rows(len(rows))
    finally:
        wb.close()
    return headers, rows


def _raise_too_many_rows(count: int) -> None:
    raise err.ImportInvalidFile(
        "Шумораи сатрҳо аз ҳад зиёд аст.",
        details={"reason": "too_many_rows", "limit": _max_rows(), "rows": count},
    )


def _guard_macro_upload(name: str, content_type: str) -> None:
    """XLSM/macro аз рӯи extension Ё MIME -> 415, ҳатто пеш аз кушодани файл."""
    normalized_ct = (content_type or "").split(";")[0].strip().lower()
    if name.endswith(_MACRO_EXTENSIONS) or normalized_ct in _MACRO_CONTENT_TYPES:
        raise err.AppError(
            "Файлҳои дорои macro қабул намешаванд.",
            code="file_type_not_allowed",
            http_status=415,
            details={"reason": "macros_not_allowed"},
        )


def parse_import_file(
    file_bytes: bytes, filename: str, content_type: str
) -> tuple[list[str], list[dict[str, str]]]:
    """Файлро таҳлил мекунад ва ҳамаи муҳофизҳоро мегузаронад."""
    name = (filename or "").lower()
    _guard_macro_upload(name, content_type)
    is_xlsx = name.endswith(".xlsx") or "spreadsheetml" in (content_type or "").lower()
    headers, rows = _read_xlsx(file_bytes) if is_xlsx else _read_csv(file_bytes)

    real_headers = [h for h in headers if h]
    if not real_headers:
        raise err.ImportInvalidFile(details={"reason": "no_columns"})
    if len(real_headers) > _max_columns():
        raise err.ImportInvalidFile(
            "Шумораи сутунҳо аз ҳад зиёд аст.",
            details={
                "reason": "too_many_columns",
                "limit": _max_columns(),
                "columns": len(real_headers),
            },
        )
    if len(rows) > _max_rows():
        _raise_too_many_rows(len(rows))
    if not rows:
        raise err.ImportInvalidFile(details={"reason": "no_rows"})
    return real_headers, rows


# --- Mapping -----------------------------------------------------------------
def suggest_mapping(headers: list[str], target: str) -> dict[str, str]:
    """Пешниҳоди mapping: аввал мувофиқати номи майдон, баъд синонимҳо."""
    fields = FIELDS_BY_TARGET[target]
    synonyms = _HEADER_SYNONYMS.get(target, {})
    columns: dict[str, str] = {}
    used: set[str] = set()
    for header in headers:
        field = header if header in fields else synonyms.get(header, "")
        if field and field in fields and field not in used:
            columns[header] = field
            used.add(field)
    return columns


def normalize_mapping(raw: Any, target: str) -> tuple[dict[str, str], set[str]]:
    """Mapping-и клиентро ба шакли каноникӣ меорад ва месанҷад.

    Ду шакл қабул мешавад: ``{"columns": {...}, "overwrite": [...]}`` ва
    шакли ҳамвор ``{сарлавҳа: майдон}``. Майдони номаълум, майдони такрорӣ ва
    ``overwrite``-и берун аз mapping — хатои validation.
    """
    if raw is None:
        raw = {}
    if not isinstance(raw, dict):
        raise err.ValidationError(
            "column_mapping бояд объект бошад.", details={"field": "column_mapping"}
        )
    if "columns" in raw or "overwrite" in raw:
        columns_raw = raw.get("columns") or {}
        overwrite_raw = raw.get("overwrite") or []
    else:
        columns_raw, overwrite_raw = raw, []
    if not isinstance(columns_raw, dict) or not isinstance(overwrite_raw, list):
        raise err.ValidationError(
            "Формати column_mapping нодуруст аст.", details={"field": "column_mapping"}
        )

    fields = FIELDS_BY_TARGET[target]
    columns: dict[str, str] = {}
    seen_fields: set[str] = set()
    unknown: list[str] = []
    duplicated: list[str] = []
    for header, field in columns_raw.items():
        header_key = str(header or "").strip().lower()
        field_key = str(field or "").strip().lower()
        if not header_key or not field_key:
            continue
        if field_key not in fields:
            unknown.append(field_key)
            continue
        if field_key in seen_fields:
            duplicated.append(field_key)
            continue
        columns[header_key] = field_key
        seen_fields.add(field_key)
    if unknown:
        raise err.ValidationError(
            "Майдони номаълум дар column_mapping.",
            details={"field": "column_mapping", "unknown_fields": sorted(set(unknown))},
        )
    if duplicated:
        raise err.ValidationError(
            "Ду сутун ба як майдон map шудааст.",
            details={"field": "column_mapping", "duplicated_fields": sorted(set(duplicated))},
        )

    overwrite = {str(f or "").strip().lower() for f in overwrite_raw if f}
    outside = sorted(overwrite - seen_fields)
    if outside:
        raise err.ValidationError(
            "overwrite танҳо майдонҳои map-шударо дар бар мегирад.",
            details={"field": "column_mapping", "overwrite_unknown": outside},
        )
    return columns, overwrite


def validate_mapping(columns: dict[str, str], headers: list[str], target: str) -> None:
    """Санҷиши ниҳоӣ: сутунҳо дар файл ҳастанд ва сутуни ҳатмӣ map шудааст."""
    header_set = set(headers)
    missing_columns = sorted(set(columns) - header_set)
    if missing_columns:
        raise err.ValidationError(
            "Сутун дар файл нест.",
            details={"field": "column_mapping", "unknown_columns": missing_columns},
        )
    identity = IDENTITY_FIELDS_BY_TARGET[target]
    if not identity & set(columns.values()):
        raise err.ValidationError(
            "Ҳадди ақал як сутуни телефон ё email ҳатмист.",
            details={"field": "column_mapping", "required_any": sorted(identity)},
        )


# --- Таҳлили дубликат --------------------------------------------------------
def _row_identity(row: dict[str, str], columns: dict[str, str], target: str) -> tuple[str, str]:
    """(телефон, email)-и нормализатсияшудаи сатр аз рӯи mapping."""
    phone = ""
    email = ""
    phone_fields = (
        _CONTACT_PHONE_FIELDS if target == CRMImportJob.Target.CONTACTS else {"contact_phone"}
    )
    email_fields = {"email"} if target == CRMImportJob.Target.CONTACTS else {"contact_email"}
    for header, field in columns.items():
        value = row.get(header, "")
        if not value:
            continue
        if field in phone_fields and not phone:
            phone = normalize_phone(value)
        elif field in email_fields and not email:
            email = normalize_email(value)
    return phone, email


def _existing_contacts_map(company, phones: set[str], emails: set[str]) -> dict[str, CRMContact]:
    """Контактҳои мавҷударо бо ЯК дархост меёбад: калид -> контакт.

    Калидҳо ҳам телефонҳои асосӣ/иловагӣ ва ҳам email-ҳо мебошанд — ҳамон
    фарохии ``services_contacts.find_duplicates`` (рақам метавонад дар сатри
    ``ContactPhone``-и контакти дигар нишаста бошад).
    """
    condition = Q()
    if phones:
        condition |= (
            Q(primary_phone__in=phones)
            | Q(secondary_phone__in=phones)
            | Q(phones__phone_normalized__in=phones, phones__deleted_at__isnull=True)
        )
    if emails:
        condition |= Q(email__in=emails) | Q(
            emails__email_normalized__in=emails, emails__deleted_at__isnull=True
        )
    if not condition:
        return {}
    contacts = (
        CRMContact.objects.for_company(company)
        .filter(condition)
        .distinct()
        .prefetch_related("phones", "emails")
    )
    result: dict[str, CRMContact] = {}
    for contact in contacts:
        for key in (contact.primary_phone, contact.secondary_phone, contact.email):
            if key:
                result.setdefault(key, contact)
        for phone_row in contact.phones.all():
            if phone_row.phone_normalized:
                result.setdefault(phone_row.phone_normalized, contact)
        for email_row in contact.emails.all():
            if email_row.email_normalized:
                result.setdefault(email_row.email_normalized, contact)
    return result


def analyze_duplicates(
    company, rows: list[dict[str, str]], columns: dict[str, str], target: str
) -> dict[str, Any]:
    """Таҳлили дубликат барои preview: мавҷуда + такрори дохили файл."""
    if not IDENTITY_FIELDS_BY_TARGET[target] & set(columns.values()):
        return {"analyzed": False, "reason": "missing_identity_column"}

    identities: list[tuple[int, str, str]] = []
    phones: set[str] = set()
    emails: set[str] = set()
    for index, row in enumerate(rows):
        phone, email = _row_identity(row, columns, target)
        identities.append((index + 2, phone, email))  # +2: сатри сарлавҳа
        if phone:
            phones.add(phone)
        if email:
            emails.add(email)

    existing = _existing_contacts_map(company, phones, emails)

    seen: set[str] = set()
    in_file = 0
    matches = 0
    samples: list[dict[str, Any]] = []
    for line, phone, email in identities:
        keys = [k for k in (phone, email) if k]
        if any(k in seen for k in keys):
            in_file += 1
        seen.update(keys)
        contact = next((existing[k] for k in keys if k in existing), None)
        if contact is not None:
            matches += 1
            if len(samples) < 5:
                samples.append(
                    {
                        "row": line,
                        "contact_id": str(contact.pk),
                        "display_name": contact.display_name,
                    }
                )
    return {
        "analyzed": True,
        "existing_matches": matches,
        "in_file_duplicates": in_file,
        "samples": samples,
    }


# --- Сохтани job -------------------------------------------------------------
def create_import_job(*, company, actor, upload, target: str, request=None) -> CRMImportJob:
    """Файлро қабул мекунад, муҳофизҳоро мегузаронад ва job месозад.

    Сатрҳои таҳлилшуда дар худи job нигоҳ дошта мешаванд (``source_rows``) —
    storage-и мавҷуда хондани объектро аз сервер намедиҳад, ва task набояд ба
    он вобаста бошад (ҳамон қарори ``properties.ImportJob.row_results``).
    """
    if target not in CRMImportJob.Target.values:
        raise err.ValidationError(
            "target бояд contacts ё leads бошад.",
            details={"field": "target", "allowed": list(CRMImportJob.Target.values)},
        )
    name = (getattr(upload, "name", "") or "").lower()
    _guard_macro_upload(name, getattr(upload, "content_type", "") or "")
    if not (name.endswith(".csv") or name.endswith(".xlsx")):
        raise err.ImportInvalidFile(details={"reason": "unsupported_extension"})
    size = getattr(upload, "size", None)
    if size and size > _max_bytes():
        raise err.AppError(
            "Файл аз ҳад калон аст.",
            code="file_too_large",
            http_status=413,
            details={"max_bytes": _max_bytes()},
        )

    content = upload.read()
    if len(content) > _max_bytes():
        raise err.AppError(
            "Файл аз ҳад калон аст.",
            code="file_too_large",
            http_status=413,
            details={"max_bytes": _max_bytes()},
        )
    content_type = (getattr(upload, "content_type", "") or "")[:120]
    headers, rows = parse_import_file(content, name, content_type)

    now = timezone.now()
    with transaction.atomic():
        file_object = FileObject.objects.create(
            company=company,
            uploaded_by=actor,
            category=f"crm/imports/{target}",
            original_filename=(getattr(upload, "name", "") or "import.csv")[:255],
            object_key=build_object_key(company.pk, f"crm/imports/{target}"),
            bucket=settings.AWS_STORAGE_BUCKET_NAME,
            content_type=content_type or "text/csv",
            size=len(content),
            checksum=hashlib.sha256(content).hexdigest(),
            is_private=True,
            status=FileObject.Status.READY,
            completed_at=now,
        )
        job = CRMImportJob.objects.create(
            company=company,
            target=target,
            file=file_object,
            created_by=actor,
            total_rows=len(rows),
            source_headers=headers,
            source_rows=rows,
            status=CRMImportJob.Status.UPLOADED,
        )
        audit.record(
            f"{ENTITY}.created",
            company=company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=job.pk,
            entity_label=file_object.original_filename,
            new_values={"target": target, "total_rows": len(rows)},
            severity="notice",
            request=request,
        )
    return job


# --- Preview -----------------------------------------------------------------
def prepare_preview(
    job: CRMImportJob, *, actor=None, column_mapping: Any = None, request=None
) -> CRMImportJob:
    """Preview месозад: 10 сатри аввал + таҳлили дубликат + пешниҳоди mapping.

    Идемпотент аст: аз ``uploaded``/``validating``/``ready`` дубора ҳисоб
    мешавад; аз ``processing`` ва баъд — 409 (worker соҳиби job аст).
    """
    with transaction.atomic():
        locked = (
            CRMImportJob.objects.select_for_update().filter(pk=job.pk, company=job.company).first()
        )
        if locked is None:
            raise err.NotFound()
        if locked.status not in _PREVIEWABLE_STATUSES:
            raise err.Conflict(
                "Preview дар ин ҳолат имконнопазир аст.",
                details={"status": locked.status},
            )
        locked.status = CRMImportJob.Status.VALIDATING

        headers = list(locked.source_headers)
        rows = list(locked.source_rows)
        suggested = suggest_mapping(headers, locked.target)
        if column_mapping:
            columns, _overwrite = normalize_mapping(column_mapping, locked.target)
            validate_mapping(columns, headers, locked.target)
        else:
            columns = suggested

        # Қиматҳои preview низ безарар мешаванд — онҳо метавонанд боз ба
        # ҷадвали frontend содир шаванд.
        preview_rows = [
            {key: sanitize_cell(value) for key, value in row.items()} for row in rows[:10]
        ]
        locked.preview = {
            "headers": headers,
            "rows": preview_rows,
            "total_rows": locked.total_rows,
            "suggested_mapping": {"columns": suggested},
            "duplicates": analyze_duplicates(locked.company, rows, columns, locked.target),
        }
        locked.status = CRMImportJob.Status.READY
        locked.row_version += 1
        locked.save(update_fields=["preview", "status", "row_version", "updated_at"])
    return locked


# --- Confirm / Cancel --------------------------------------------------------
def confirm_import(
    *,
    job: CRMImportJob,
    actor,
    column_mapping: Any = None,
    duplicate_strategy: str = "",
    request=None,
) -> CRMImportJob:
    """Воридотро тасдиқ мекунад ва task-и Celery-ро ба навбати ``files`` мемонад.

    Идемпотентӣ: гузариш ба ``processing`` ТАНҲО аз ``ready`` ва дар дохили
    қулфи сатр иҷро мешавад — confirm-и дукарата task-и дуюм намесозад
    (дуюмаш 409 ``import_not_ready`` мегирад).
    """
    strategy = (duplicate_strategy or "").strip() or CRMImportJob.DuplicateStrategy.SKIP
    if strategy not in CRMImportJob.DuplicateStrategy.values:
        raise err.ValidationError(
            "duplicate_strategy нодуруст аст.",
            details={
                "field": "duplicate_strategy",
                "allowed": list(CRMImportJob.DuplicateStrategy.values),
            },
        )
    with transaction.atomic():
        locked = (
            CRMImportJob.objects.select_for_update().filter(pk=job.pk, company=job.company).first()
        )
        if locked is None:
            raise err.NotFound()
        if locked.status != CRMImportJob.Status.READY:
            raise err.ImportNotReady(details={"status": locked.status})

        raw_mapping = column_mapping
        if not raw_mapping:
            raw_mapping = (locked.preview or {}).get("suggested_mapping") or {}
        columns, overwrite = normalize_mapping(raw_mapping, locked.target)
        validate_mapping(columns, list(locked.source_headers), locked.target)

        locked.column_mapping = {"columns": columns, "overwrite": sorted(overwrite)}
        locked.duplicate_strategy = strategy
        locked.status = CRMImportJob.Status.PROCESSING
        locked.started_at = timezone.now()
        locked.row_version += 1
        locked.save(
            update_fields=[
                "column_mapping",
                "duplicate_strategy",
                "status",
                "started_at",
                "row_version",
                "updated_at",
            ]
        )
        audit.record(
            f"{ENTITY}.confirmed",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            new_values={"duplicate_strategy": strategy, "columns": columns},
            severity="notice",
            request=request,
        )

    # Танҳо БАЪДИ commit — вагарна worker метавонист job-ро пеш аз намоён
    # шудани ҳолати нав гирад. Import-и дохилӣ: services <-> tasks даврӣ аст.
    from .tasks_imports import process_crm_import

    process_crm_import.delay(str(locked.pk), str(actor.pk) if actor else None)
    return locked


def cancel_import(*, job: CRMImportJob, actor, reason: str = "", request=None) -> CRMImportJob:
    """Воридотро бекор мекунад — танҳо то оғози коркард."""
    with transaction.atomic():
        locked = (
            CRMImportJob.objects.select_for_update().filter(pk=job.pk, company=job.company).first()
        )
        if locked is None:
            raise err.NotFound()
        if locked.status not in _CANCELLABLE_STATUSES:
            raise err.Conflict(
                "Воридотро дар ин ҳолат бекор кардан мумкин нест.",
                details={"status": locked.status},
            )
        locked.status = CRMImportJob.Status.CANCELLED
        locked.finished_at = timezone.now()
        locked.row_version += 1
        locked.save(update_fields=["status", "finished_at", "row_version", "updated_at"])
        audit.record(
            f"{ENTITY}.cancelled",
            company=locked.company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=locked.pk,
            entity_label=str(locked)[:255],
            reason=(reason or "")[:255],
            severity="warning",
            request=request,
        )
    return locked


# --- Файли хатоҳо ------------------------------------------------------------
def _write_errors_file(job: CRMImportJob, actor=None) -> FileObject:
    """Сатрҳои нокомро ҳамчун CSV месозад ва ба job мебандад.

    Барои backend-и local байтҳо воқеан ба MEDIA_ROOT навишта мешаванд, то
    download-url кор кунад; барои S3 объект танҳо метаданн аст (абстраксияи
    storage навиштани серверӣ надорад) ва манбаи ҳақиқат ``row_errors`` мемонад.
    """
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["row", "field", "message"])
    for item in job.row_errors:
        for field, message in (item.get("errors") or {}).items():
            writer.writerow(
                [item.get("row"), sanitize_cell(str(field)), sanitize_cell(str(message))]
            )
    data = buffer.getvalue().encode("utf-8-sig")

    key = build_object_key(job.company_id, "crm/import-errors")
    file_object = FileObject.objects.create(
        company=job.company,
        uploaded_by=actor,
        category="crm/import-errors",
        original_filename=f"crm-import-errors-{job.pk}.csv",
        object_key=key,
        bucket=settings.AWS_STORAGE_BUCKET_NAME,
        content_type="text/csv",
        size=len(data),
        checksum=hashlib.sha256(data).hexdigest(),
        is_private=True,
        status=FileObject.Status.READY,
        completed_at=timezone.now(),
    )
    if settings.FILE_STORAGE_BACKEND == "local":
        try:
            path = Path(settings.MEDIA_ROOT) / key
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        except OSError:  # pragma: no cover - навишти best-effort
            log.warning("crm_import_errors_file_write_failed", extra={"job_id": str(job.pk)})
    return file_object


def issue_errors_download(*, job: CRMImportJob, actor, request=None) -> tuple[str, int]:
    """URL-и имзошудаи кӯтоҳумри файли хатоҳо."""
    errors_file = job.errors_file
    if errors_file is None:
        raise err.NotFound("Файли хатоҳо вуҷуд надорад.")
    from apps.files import services as file_services

    url = file_services.download_url(errors_file, actor=actor, request=request)
    return url, int(settings.FILE_SIGNED_URL_TTL)


# --- Коркарди сатрҳо (worker) -------------------------------------------------
def _parse_decimal(raw: str) -> Decimal:
    """Пул/масоҳат ҳамеша ``Decimal``; фосила ва вергул таҳаммул мешаванд."""
    return Decimal(raw.replace(" ", "").replace(",", "."))


def _contact_kwargs_from_row(
    row: dict[str, str], columns: dict[str, str]
) -> tuple[dict[str, Any], dict[str, str]]:
    """Сатр -> kwargs-и CRMContact + хатоҳои майдон (агар бошанд)."""
    data: dict[str, Any] = {}
    errors: dict[str, str] = {}
    for header, field in columns.items():
        raw = row.get(header, "")
        if not raw:
            continue
        if field in _CONTACT_PHONE_FIELDS:
            normalized = normalize_phone(raw)
            if not normalized:
                errors[field] = "Рақами телефон нодуруст аст."
            else:
                data[field] = normalized
        elif field == "email":
            normalized = normalize_email(raw)
            if "@" not in normalized:
                errors[field] = "Email нодуруст аст."
            else:
                data[field] = normalized
        elif field in _CONTACT_CHOICE_FIELDS:
            value = raw.strip().lower()
            if value not in _CONTACT_CHOICE_FIELDS[field]:
                errors[field] = f"Қимати '{raw}' иҷозат дода намешавад."
            else:
                data[field] = value
        else:  # майдони матнӣ — ҳатман безарар
            data[field] = sanitize_cell(raw)
    return data, errors


def _register_identity(identity_map: dict[str, CRMContact], contact: CRMContact) -> None:
    """Контакти навро ба харитаи дубликат илова мекунад (такрори дохили файл)."""
    for key in (contact.primary_phone, contact.secondary_phone, contact.email):
        if key:
            identity_map.setdefault(key, contact)


def _apply_update_existing(
    existing: CRMContact,
    data: dict[str, Any],
    overwrite: set[str],
    actor,
    *,
    fill_only: bool = False,
) -> bool:
    """Майдонҳои холии контакти мавҷударо пур мекунад (+ ``overwrite``).

    ``fill_only=True`` (стратегияи merge) ``overwrite``-ро сарфи назар мекунад:
    қимати ПУРи мавҷуда ҳеҷ гоҳ иваз намешавад. Бармегардонад: оё чизе воқеан
    тағйир ёфт.
    """
    changed: list[str] = []
    for field, value in data.items():
        current = getattr(existing, field)
        is_empty = current in ("", None)
        allowed = is_empty or (not fill_only and field in overwrite)
        if allowed and current != value:
            setattr(existing, field, value)
            changed.append(field)
    if not changed:
        return False
    if not existing.display_name:
        existing.display_name = build_display_name(
            existing.contact_type,
            first_name=existing.first_name,
            last_name=existing.last_name,
            middle_name=existing.middle_name,
            organization_name=existing.organization_name,
        )
        changed.append("display_name")
    existing.updated_by = actor
    existing.row_version += 1
    existing.save(update_fields=[*changed, "updated_by", "row_version", "updated_at"])
    return True


def _apply_merge(existing: CRMContact, data: dict[str, Any], actor) -> bool:
    """Стратегияи merge: пур кардани холӣ + нигоҳ доштани роҳҳои тамоси нав.

    Ёридиҳандаҳои мавҷудаи ``services_contacts`` истифода мешаванд, то қоидаи
    «ҳеҷ телефон/email гум намешавад» як нусха монад.
    """
    from . import services_contacts

    scalar = {
        field: value
        for field, value in data.items()
        if field not in ("primary_phone", "secondary_phone", "email")
    }
    changed = _apply_update_existing(existing, scalar, set(), actor, fill_only=True)

    existing_phones = {existing.primary_phone, existing.secondary_phone}
    for field in ("primary_phone", "secondary_phone"):
        value = data.get(field, "")
        is_new_phone = bool(value) and value not in existing_phones
        if is_new_phone and services_contacts._ensure_extra_phone(existing, value):
            changed = True
    email = data.get("email", "")
    if email and email != existing.email and services_contacts._ensure_extra_email(existing, email):
        changed = True
    return changed


def _import_contact_row(
    *,
    company,
    row: dict[str, str],
    columns: dict[str, str],
    overwrite: set[str],
    strategy: str,
    actor,
    identity_map: dict[str, CRMContact],
) -> tuple[str, dict[str, str] | None]:
    """Як сатри воридоти контакт. Бармегардонад: (натиҷа, хатоҳо)."""
    data, errors = _contact_kwargs_from_row(row, columns)
    if errors:
        return "failed", errors
    phone = data.get("primary_phone", "")
    email = data.get("email", "")
    if not phone and not email:
        return "failed", {"identity": "На телефон, на email дода нашудааст."}

    existing = None
    for key in (phone, email):
        if key and key in identity_map:
            existing = identity_map[key]
            break

    if existing is None:
        contact_type = data.get("contact_type", CRMContact.ContactType.PERSON)
        display_name = build_display_name(
            contact_type,
            first_name=data.get("first_name", ""),
            last_name=data.get("last_name", ""),
            middle_name=data.get("middle_name", ""),
            organization_name=data.get("organization_name", ""),
        )
        try:
            with transaction.atomic():
                contact = CRMContact.objects.create(
                    company=company,
                    display_name=display_name or phone or email,
                    created_by=actor,
                    updated_by=actor,
                    **data,
                )
        except IntegrityError:
            # Ҳимояи охирини база (мас. дархости мувозӣ) — сатр ноком, batch зинда.
            return "failed", {"duplicate": "Контакт бо ин телефон/email аллакай ҳаст."}
        _register_identity(identity_map, contact)
        return "created", None

    # Дубликат: рафтор ТАНҲО аз рӯи стратегияи интихобшуда.
    if strategy == CRMImportJob.DuplicateStrategy.SKIP:
        return "skipped", None
    if strategy == CRMImportJob.DuplicateStrategy.ERROR:
        return "failed", {
            "duplicate": f"Контакти такрорӣ: {existing.pk}",
        }
    try:
        with transaction.atomic():
            if strategy == CRMImportJob.DuplicateStrategy.UPDATE_EXISTING:
                changed = _apply_update_existing(existing, data, overwrite, actor)
            else:  # merge
                changed = _apply_merge(existing, data, actor)
    except IntegrityError:
        return "failed", {"duplicate": "Навсозӣ constraint-и ягонагиро вайрон мекард."}
    _register_identity(identity_map, existing)
    return ("updated", None) if changed else ("skipped", None)


def _lead_sources_map(company) -> dict[str, LeadSource]:
    """code -> LeadSource; сатри ширкат бар сатри глобалӣ бартарӣ дорад."""
    result: dict[str, LeadSource] = {}
    sources = LeadSource.objects.filter(
        Q(company=company) | Q(company__isnull=True), is_active=True
    )
    for source in sources:
        if source.company_id is not None:
            result[source.code] = source
        else:
            result.setdefault(source.code, source)
    return result


def _assignee_map(company, batch: list[dict[str, str]], columns: dict[str, str]) -> dict[str, Any]:
    """email (хурд) -> корбари узви ФАЪОЛи ҳамин ширкат — бо як дархост."""
    from django.contrib.auth import get_user_model
    from django.db.models.functions import Lower

    from apps.memberships.models import Membership

    headers = [header for header, field in columns.items() if field == "assigned_to"]
    emails = {
        normalize_email(row.get(header, ""))
        for row in batch
        for header in headers
        if row.get(header, "")
    }
    emails.discard("")
    if not emails:
        return {}
    users = (
        get_user_model()
        .objects.annotate(_email_lower=Lower("email"))
        .filter(
            _email_lower__in=emails,
            memberships__company=company,
            memberships__status=Membership.Status.ACTIVE,
        )
        .distinct()
    )
    return {user.email.lower(): user for user in users}


def _lead_kwargs_from_row(
    row: dict[str, str], columns: dict[str, str]
) -> tuple[dict[str, Any], dict[str, Any], str, str, dict[str, str]]:
    """Сатр -> (kwargs-и lead, маълумоти контакт, коди манбаъ, email-и масъул, хатоҳо)."""
    lead_kwargs: dict[str, Any] = {}
    contact_data: dict[str, Any] = {}
    source_code = ""
    assignee_email = ""
    errors: dict[str, str] = {}
    for header, field in columns.items():
        raw = row.get(header, "")
        if not raw:
            continue
        if field == "contact_phone":
            normalized = normalize_phone(raw)
            if not normalized:
                errors[field] = "Рақами телефон нодуруст аст."
            else:
                contact_data["primary_phone"] = normalized
        elif field == "contact_email":
            normalized = normalize_email(raw)
            if "@" not in normalized:
                errors[field] = "Email нодуруст аст."
            else:
                contact_data["email"] = normalized
        elif field in _LEAD_CONTACT_TEXT_FIELDS:
            contact_data[field.removeprefix("contact_")] = sanitize_cell(raw)
        elif field in _LEAD_TEXT_FIELDS:
            lead_kwargs[field] = sanitize_cell(raw)
        elif field in _LEAD_DECIMAL_FIELDS:
            try:
                value = _parse_decimal(raw)
            except InvalidOperation:
                errors[field] = f"Қимати '{raw}' рақам нест."
                continue
            if value < 0:
                errors[field] = "Қимат манфӣ буда наметавонад."
            else:
                lead_kwargs[field] = value
        elif field in _LEAD_INT_FIELDS:
            try:
                lead_kwargs[field] = int(_parse_decimal(raw))
            except (InvalidOperation, ValueError):
                errors[field] = f"Қимати '{raw}' адади бутун нест."
        elif field in _LEAD_CHOICE_FIELDS:
            choice = raw.strip().lower()
            if choice not in _LEAD_CHOICE_FIELDS[field]:
                errors[field] = f"Қимати '{raw}' иҷозат дода намешавад."
            else:
                lead_kwargs[field] = choice
        elif field == "currency":
            currency = raw.strip().upper()
            if len(currency) != 3 or not currency.isalpha():
                errors[field] = "Асъор бояд коди 3-ҳарфа бошад."
            else:
                lead_kwargs[field] = currency
        elif field == "source":
            source_code = raw.strip().lower()
        elif field == "assigned_to":
            assignee_email = normalize_email(raw)

    for low, high in _LEAD_RANGE_PAIRS:
        if low in lead_kwargs and high in lead_kwargs and lead_kwargs[low] > lead_kwargs[high]:
            errors[low] = "Қимати min аз max калон аст."
    return lead_kwargs, contact_data, source_code, assignee_email, errors


def _import_lead_row(
    *,
    company,
    row: dict[str, str],
    columns: dict[str, str],
    actor,
    identity_map: dict[str, CRMContact],
    sources_map: dict[str, LeadSource],
    assignee_map: dict[str, Any],
) -> tuple[str, dict[str, str] | None]:
    """Як сатри воридоти lead: контакт пайдо ё нав, баъд lead."""
    lead_kwargs, contact_data, source_code, assignee_email, errors = _lead_kwargs_from_row(
        row, columns
    )
    if errors:
        return "failed", errors
    phone = contact_data.get("primary_phone", "")
    email = contact_data.get("email", "")
    if not phone and not email:
        return "failed", {"identity": "На телефон, на email дода нашудааст."}

    source = None
    if source_code:
        source = sources_map.get(source_code)
        if source is None:
            return "failed", {"source": f"Манбаи '{source_code}' ёфт нашуд."}
    assignee = None
    if assignee_email:
        assignee = assignee_map.get(assignee_email)
        if assignee is None:
            # Корбари вуҷуднадошта ва корбари ширкати ДИГАР як хел рад мешаванд,
            # то мавҷудияти ҳисоби бегона ошкор нашавад.
            return "failed", {"assigned_to": "Корбар узви фаъоли ҳамин ширкат нест."}

    contact = None
    for key in (phone, email):
        if key and key in identity_map:
            contact = identity_map[key]
            break
    try:
        with transaction.atomic():
            if contact is None:
                display_name = build_display_name(
                    CRMContact.ContactType.PERSON,
                    first_name=contact_data.get("first_name", ""),
                    last_name=contact_data.get("last_name", ""),
                    middle_name=contact_data.get("middle_name", ""),
                    organization_name=contact_data.get("organization_name", ""),
                )
                contact = CRMContact.objects.create(
                    company=company,
                    display_name=display_name or phone or email,
                    created_by=actor,
                    updated_by=actor,
                    **contact_data,
                )
                _register_identity(identity_map, contact)
            Lead.objects.create(
                company=company,
                contact=contact,
                source=source,
                assigned_to=assignee,
                status=Lead.Status.ASSIGNED if assignee else Lead.Status.NEW,
                created_by=actor,
                updated_by=actor,
                **lead_kwargs,
            )
    except IntegrityError:
        return "failed", {"row": "Сабт constraint-и базаро вайрон кард."}
    return "created", None


def process_import_job(job_id: str, actor_id: str | None = None) -> dict[str, int]:
    """Ҳастаи коркард — аз Celery task даъват мешавад.

    * танҳо job-и ``processing`` коркард мешавад — ҳолати дигар noop аст
      (ҳимояи такрор дар баробари confirm-и дукарата ва retry-и кӯҳна);
    * коркард аз checkpoint-и ``processed_rows`` ИДОМА меёбад: retry сатрҳои
      аллакай коркардшударо такрор намекунад;
    * ҳар batch дар як ``transaction.atomic`` аст ва checkpoint дар ҲАМОН
      transaction сабт мешавад — batch ё пурра ҳисоб мешавад, ё тамоман не;
    * хатои як сатр танҳо ҳамон сатрро ноком мекунад (savepoint-и дохилӣ),
      транзаксияи batch намекафад.
    """
    from django.contrib.auth import get_user_model

    job = CRMImportJob.objects.filter(pk=job_id).first()
    if job is None or job.status != CRMImportJob.Status.PROCESSING:
        return {"noop": 1}
    actor = None
    if actor_id:
        actor = get_user_model().objects.filter(pk=actor_id).first()

    company = job.company
    mapping = job.column_mapping or {}
    columns: dict[str, str] = dict(mapping.get("columns") or {})
    overwrite: set[str] = set(mapping.get("overwrite") or [])
    rows: list[dict[str, str]] = list(job.source_rows or [])
    total = max(len(rows), 1)
    row_errors: list[dict[str, Any]] = list(job.row_errors or [])
    counters = {
        "created": job.created,
        "updated": job.updated,
        "skipped": job.skipped,
        "failed": job.failed,
    }
    sources_map: dict[str, LeadSource] = {}
    if job.target == CRMImportJob.Target.LEADS:
        sources_map = _lead_sources_map(company)

    try:
        for batch_start in range(job.processed_rows, len(rows), _batch_size()):
            batch = rows[batch_start : batch_start + _batch_size()]
            with transaction.atomic():
                phones: set[str] = set()
                emails: set[str] = set()
                for row in batch:
                    phone, email = _row_identity(row, columns, job.target)
                    if phone:
                        phones.add(phone)
                    if email:
                        emails.add(email)
                identity_map = _existing_contacts_map(company, phones, emails)
                assignees = (
                    _assignee_map(company, batch, columns)
                    if job.target == CRMImportJob.Target.LEADS
                    else {}
                )

                for offset, row in enumerate(batch):
                    line = batch_start + offset + 2  # +2: сатри сарлавҳа, 1-based
                    if job.target == CRMImportJob.Target.CONTACTS:
                        outcome, errors = _import_contact_row(
                            company=company,
                            row=row,
                            columns=columns,
                            overwrite=overwrite,
                            strategy=job.duplicate_strategy,
                            actor=actor,
                            identity_map=identity_map,
                        )
                    else:
                        outcome, errors = _import_lead_row(
                            company=company,
                            row=row,
                            columns=columns,
                            actor=actor,
                            identity_map=identity_map,
                            sources_map=sources_map,
                            assignee_map=assignees,
                        )
                    counters[outcome] += 1
                    if errors:
                        row_errors.append({"row": line, "errors": errors})

                # Checkpoint дар ҲАМОН transaction-и batch — ниг. docstring.
                job.processed_rows = batch_start + len(batch)
                job.progress = min(int(job.processed_rows * 100 / total), 100)
                job.created = counters["created"]
                job.updated = counters["updated"]
                job.skipped = counters["skipped"]
                job.failed = counters["failed"]
                job.row_errors = row_errors
                job.save(
                    update_fields=[
                        "processed_rows",
                        "progress",
                        "created",
                        "updated",
                        "skipped",
                        "failed",
                        "row_errors",
                        "updated_at",
                    ]
                )
    except Exception:
        job.status = CRMImportJob.Status.FAILED
        job.error_note = "Хатои ғайричашмдошт ҳангоми коркард."
        job.finished_at = timezone.now()
        job.save(update_fields=["status", "error_note", "finished_at", "updated_at"])
        log.exception("crm_import_failed", extra={"job_id": str(job.pk)})
        raise

    with transaction.atomic():
        if job.failed and job.errors_file_id is None:
            job.errors_file = _write_errors_file(job, actor)
        job.status = (
            CRMImportJob.Status.COMPLETED_WITH_ERRORS
            if job.failed
            else CRMImportJob.Status.COMPLETED
        )
        job.progress = 100
        job.finished_at = timezone.now()
        job.row_version += 1
        job.save(
            update_fields=[
                "errors_file",
                "status",
                "progress",
                "finished_at",
                "row_version",
                "updated_at",
            ]
        )
        audit.record(
            f"{ENTITY}.completed",
            company=company,
            actor=actor,
            entity_type=ENTITY,
            entity_id=job.pk,
            entity_label=str(job)[:255],
            new_values={"status": job.status, **counters},
            severity="notice",
            source="system",
        )

    _notify_completed(job, actor)
    return {**counters, "processed": job.processed_rows}


def _notify_completed(job: CRMImportJob, actor) -> None:
    """Огоҳиномаи best-effort ба оғозкунанда — ҳеҷ гоҳ натиҷаро вайрон намекунад."""
    if actor is None:
        return
    try:
        from apps.notifications import services as notifications

        notifications.notify(
            company=job.company,
            recipient=actor,
            type="crm_import.completed",
            title="Воридоти CRM анҷом ёфт",
            body=(
                f"Сохта: {job.created}, навсозӣ: {job.updated}, "
                f"гузашта: {job.skipped}, ноком: {job.failed}."
            ),
            data={"job_id": str(job.pk), "status": job.status, "target": job.target},
        )
    except Exception:  # pragma: no cover - огоҳинома best-effort аст
        log.debug("crm_import_notify_failed", extra={"job_id": str(job.pk)})


# --- Мӯҳлати job-ҳои партофташуда --------------------------------------------
def expire_stale_jobs(*, now=None, batch_size: int = 100) -> int:
    """Job-ҳои то confirm нарасидаи кӯҳнаро ``expired`` мекунад.

    Идемпотент: калид ҳолати худи база аст — сатри аллакай ``expired`` дигар
    номзад нест. Ҳар сатр қулфи худро мегирад, то бо confirm-и ҳамзамон
    мусобиқа накунад (шарти интихоб дар дохили қулф дубора санҷида мешавад).
    """
    moment = now or timezone.now()
    from datetime import timedelta

    ttl_hours = int(getattr(settings, "CRM_IMPORT_JOB_TTL_HOURS", 48))
    cutoff = moment - timedelta(hours=ttl_hours)
    candidate_ids = list(
        CRMImportJob.objects.filter(
            status__in=_CANCELLABLE_STATUSES, updated_at__lt=cutoff
        ).values_list("pk", flat=True)[: int(batch_size)]
    )
    expired = 0
    for pk in candidate_ids:
        with transaction.atomic():
            locked = (
                CRMImportJob.objects.select_for_update()
                .filter(pk=pk, status__in=_CANCELLABLE_STATUSES, updated_at__lt=cutoff)
                .first()
            )
            if locked is None:
                continue
            locked.status = CRMImportJob.Status.EXPIRED
            locked.finished_at = moment
            locked.row_version += 1
            locked.save(update_fields=["status", "finished_at", "row_version", "updated_at"])
            expired += 1
    return expired
