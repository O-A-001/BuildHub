"""CSV/XLSX unit import: parse, sanitize, validate, then create on confirm.

Security: cell values destined for text fields are guarded against CSV formula
injection (a leading =, +, -, @ is prefixed with a single quote) so a value like
``=cmd`` can never execute when the data is later opened in a spreadsheet.
Numeric fields are parsed by the serializer, so a formula there simply fails
validation.
"""

from __future__ import annotations

import csv
import io
from types import SimpleNamespace
from typing import Any

from django.conf import settings
from django.utils import timezone

from apps.common import exceptions as err


def _job_context(job) -> dict:
    """Контексти serializer барои воридот — БЕ дархости HTTP.

    Пештар ин ҷо танҳо ``company`` буд ва ин кофӣ мебуд, агар ҳамаи FK-ҳо
    танҳо ба tenant маҳдуд мешуданд. Ҳоло ``UnitWriteSerializer``
    ``project``/``building``-ро ба ДОИРАИ ЛОИҲА низ маҳдуд мекунад, ва
    ``authz.project_scope_ids(None)`` маҳз ``()`` (ҳеҷ лоиҳа) медиҳад —
    яъне контексти бе узвият ҲАР сатрро беэътибор мекард.

    Барои ҳамин ин ҷо узвияти СОЗАНДАИ job гузошта мешавад. Ин на танҳо
    техникӣ дуруст, балки маъноан дуруст аст: файл аз номи ҳамон одам ворид
    мешавад ва бояд маҳз доираи ӯро дошта бошад, на доираи «ҳама».

    Агар созанда узвияти фаъол надошта бошад (аз ширкат рафт, ё ҳисоб
    бекор шуд), доира ХОЛӢ мемонад ва воридоти навбатдор иҷро НАМЕШАВАД —
    ин рафтори ҚАСДАН fail-closed аст.
    """
    from apps.memberships.models import Membership

    membership = None
    if job.created_by_id:
        membership = (
            Membership.objects.for_company(job.company)
            .filter(user_id=job.created_by_id, status=Membership.Status.ACTIVE)
            .first()
        )
    return {"request": SimpleNamespace(company=job.company, membership=membership)}


# Header (lowercased) -> Unit field. Building/project come from the job context.
_TEXT_FIELDS = {"number", "code", "label", "orientation", "view", "currency"}
_NUMERIC_FIELDS = {
    "total_area",
    "living_area",
    "kitchen_area",
    "balcony_area",
    "ceiling_height",
    "base_price",
    "price_per_m2",
    "discount_percent",
    "rooms",
    "bathrooms",
    "floor_number",
}
_ALLOWED_COLUMNS = _TEXT_FIELDS | _NUMERIC_FIELDS | {"unit_type"}
_REQUIRED_COLUMNS = {"number"}
_DANGEROUS_PREFIXES = ("=", "+", "-", "@")


def sanitize_cell(value: str) -> str:
    """Neutralize CSV/Excel formula injection in a text value."""
    if value and value[0] in _DANGEROUS_PREFIXES:
        return "'" + value
    return value


def _limit() -> int:
    return int(getattr(settings, "INVENTORY_BULK_LIMIT", 1000))


def _cell_to_text(value) -> str:
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def _read_csv(file_bytes: bytes) -> tuple[list[str], list[dict]]:
    text = file_bytes.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text))
    headers = [(h or "").strip().lower() for h in (reader.fieldnames or [])]
    rows = []
    for raw in reader:
        rows.append({(k or "").strip().lower(): _cell_to_text(v) for k, v in raw.items()})
    return headers, rows


def _read_xlsx(file_bytes: bytes) -> tuple[list[str], list[dict]]:
    from openpyxl import load_workbook

    wb = load_workbook(io.BytesIO(file_bytes), read_only=True, data_only=True)
    ws = wb.active
    rows_iter = ws.iter_rows(values_only=True)
    try:
        header_row = next(rows_iter)
    except StopIteration:
        return [], []
    headers = [_cell_to_text(h).lower() for h in header_row]
    rows = []
    for values in rows_iter:
        if values is None or all(v is None for v in values):
            continue
        row = {headers[i]: _cell_to_text(v) for i, v in enumerate(values) if i < len(headers)}
        rows.append(row)
    wb.close()
    return headers, rows


def parse_rows(file_bytes: bytes, filename: str, content_type: str) -> tuple[list[str], list[dict]]:
    name = (filename or "").lower()
    is_xlsx = name.endswith(".xlsx") or "spreadsheetml" in (content_type or "")
    return _read_xlsx(file_bytes) if is_xlsx else _read_csv(file_bytes)


def _row_to_unit_data(row: dict, base: dict, company) -> tuple[dict, dict | None]:
    """Map a parsed row to UnitWriteSerializer input. Returns (data, pre_errors)."""
    from .models import UnitType

    data = dict(base)
    for column in _ALLOWED_COLUMNS:
        value = row.get(column, "")
        if value == "" or value is None:
            continue
        if column == "unit_type":
            # company__in=[company, None] can never match NULL in SQL — use an
            # explicit isnull OR. Company-specific types win over global ones.
            from django.db.models import F, Q

            ut = (
                UnitType.objects.filter(code=value)
                .filter(Q(company=company) | Q(company__isnull=True))
                .order_by(F("company").asc(nulls_last=True))
                .first()
            )
            if ut is None:
                return data, {"unit_type": [f"Навъи '{value}' ёфт нашуд."]}
            data["unit_type"] = str(ut.id)
        elif column in _TEXT_FIELDS:
            data[column] = sanitize_cell(value)
        else:
            data[column] = value
    return data, None


def validate_job(job, file_bytes: bytes) -> None:
    """Parse + validate the uploaded file, populating the job (no units created)."""
    from .models import ImportJob
    from .serializers import UnitWriteSerializer

    company = job.company
    context = _job_context(job)
    job.started_at = timezone.now()
    headers, rows = parse_rows(file_bytes, job.original_filename, job.content_type)

    header_errors: list[dict] = []
    missing = _REQUIRED_COLUMNS - set(headers)
    if missing:
        header_errors.append({"error": "missing_required_columns", "columns": sorted(missing)})
    if len(rows) > _limit():
        header_errors.append({"error": "too_many_rows", "limit": _limit(), "rows": len(rows)})

    if header_errors:
        job.header_errors = header_errors
        job.total_rows = len(rows)
        job.status = ImportJob.Status.FAILED
        job.finished_at = timezone.now()
        job.save(
            update_fields=[
                "header_errors",
                "total_rows",
                "status",
                "started_at",
                "finished_at",
                "updated_at",
            ]
        )
        return

    base = {"building": str(job.building_id), "project": str(job.project_id)}
    results: list[dict] = []
    valid = 0
    seen: set = set()
    for index, row in enumerate(rows):
        line = index + 2  # 1-based + header row
        data, pre_error = _row_to_unit_data(row, base, company)
        number = data.get("number")
        if pre_error is not None:
            results.append({"row": line, "valid": False, "errors": pre_error, "number": number})
            continue
        if number and number in seen:
            results.append(
                {
                    "row": line,
                    "valid": False,
                    "errors": {"number": ["Дубликат дар дохили файл."]},
                    "number": number,
                }
            )
            continue
        ser = UnitWriteSerializer(data=data, context=context)
        #: Хатоҳои сатр — ё аз serializer, ё аз хатои домении ``AppError``.
        errors: dict[str, Any] | None
        try:
            ok = ser.is_valid()
            errors = None if ok else ser.errors
        except err.AppError as exc:
            # Domain error from validate() (duplicate/hierarchy). Only the
            # stable domain message is recorded — unexpected exceptions
            # propagate to the standard handler instead of leaking str(exc).
            ok = False
            errors = {"detail": exc.message, "code": exc.code}
        if ok:
            valid += 1
            if number:
                seen.add(number)
            results.append(
                {"row": line, "valid": True, "errors": None, "number": number, "data": data}
            )
        else:
            results.append({"row": line, "valid": False, "errors": errors, "number": number})

    job.total_rows = len(rows)
    job.valid_rows = valid
    job.error_rows = len(rows) - valid
    job.row_results = results
    job.status = ImportJob.Status.VALIDATED
    job.finished_at = timezone.now()
    job.save(
        update_fields=[
            "total_rows",
            "valid_rows",
            "error_rows",
            "row_results",
            "status",
            "started_at",
            "finished_at",
            "updated_at",
        ]
    )


def create_from_job(job, *, actor) -> int:
    """Create units from a validated job's valid rows. Returns rows created.

    Rows that became invalid between validation and confirm (e.g. a unit with
    the same number created in the meantime) are recorded as per-row errors in
    ``row_results`` instead of failing (or silently skipping) the whole import.
    """
    from django.db import transaction

    from apps.subscriptions import services_entitlements as entitlements
    from apps.subscriptions.limit_registry import Limit

    from .models import ImportJob
    from .serializers import UnitWriteSerializer

    context = _job_context(job)
    created = 0
    results = list(job.row_results)
    candidates = sum(1 for r in results if r.get("valid") and "data" in r)
    with transaction.atomic():
        # Импорт ҳам роҳи ВОҚЕИИ сохтани объект аст — бе ин сатр ҳадди план
        # тавассути «CSV бор кун» пурра давр зада мешуд. Ҷой барои ҳамаи
        # сатрҳои НОМЗАД якбора банд мешавад; сатре, ки байни валидатсия ва
        # тасдиқ беэътибор шуд, counter-ро каме баланд мемонад, вале ҳақиқат
        # ҳамеша resolver аст (ниг. `limit_registry`) ва он худаш рост мешавад.
        if candidates:
            entitlements.consume_slot(job.company, Limit.UNITS, amount=candidates)
        for result in results:
            if not result.get("valid") or "data" not in result:
                continue
            ser = UnitWriteSerializer(data=result["data"], context=context)
            #: Хатоҳои сатр — ё аз serializer, ё аз хатои домении ``AppError``.
            errors: dict[str, Any] | None
            try:
                ok = ser.is_valid()
                errors = None if ok else ser.errors
            except err.AppError as exc:
                ok = False
                errors = {"detail": exc.message, "code": exc.code}
            if ok:
                ser.save(company=job.company, created_by=actor, updated_by=actor)
                created += 1
            else:
                result["valid"] = False
                result["errors"] = {"confirm": errors}
        job.created_rows = created
        job.valid_rows = created
        job.error_rows = job.total_rows - created
        job.row_results = results
        job.status = ImportJob.Status.COMPLETED
        job.finished_at = timezone.now()
        job.save(
            update_fields=[
                "created_rows",
                "valid_rows",
                "error_rows",
                "row_results",
                "status",
                "finished_at",
                "updated_at",
            ]
        )
    return created
