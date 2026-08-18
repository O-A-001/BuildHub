"""Қабати хидматии содироти маълумот (``DataExportJob``).

Ин модул ЯГОНА манбаи ҳақиқат аст: view танҳо payload месанҷад, task-и Celery
маҳз ҳамин функсияҳоро даъват мекунад. Меъмории он айнан такрори
``apps/crm/services_exports.py``-и мавҷуда мебошад — job → навбат → файли
ХУСУСӢ бо ``expires_at`` → URL-и имзошудаи кӯтоҳумр → тозакунии даврӣ.

Муҳофизҳои асосӣ (ҳар кадом бо тест мустаҳкам):

* **Изолятсияи tenant.** Ҳар dataset ``company_path``-и худро дорад ва queryset
  ҳамеша бо он маҳдуд мешавад — роҳи дигари сохтани queryset вуҷуд надорад.
  Корбари бегона ба job 404 мегирад (``visible_export_jobs``).
* **Formula injection.** Ҳар қимати матнӣ аз ҳамон қубури
  ``apps.crm.services_exports.render_cell`` мегузарад — як манбаъ, то ду
  рӯйхати пешвандҳои хатарнок аз ҳам наафтад.
* **Ҳадди ҳаҷм ОШКОР аст.** Ширкати калон метавонад гигабайтҳо дошта бошад.
  Ҳадди сатр барои ҳар dataset ва ҳадди ҷамъӣ гузошта шудааст; ҳангоми расидан
  ба он job хомӯшона намебурад: ``truncated=True`` мешавад, ҳар dataset дар
  ``manifest.json`` рақами ВОҚЕИИ ``total``-и худро мегирад, ва ``README.txt``
  огоҳии намоён дорад. Агар архив аз ``COMPLIANCE_EXPORT_MAX_BYTES`` гузарад,
  job ОШКОРО бо коди ``compliance_export_too_large`` меафтад — файле, ки мо
  нигоҳ дошта наметавонем, «муваффақ» эълон намешавад.
* **PII дар журнал (log) НЕСТ.** Ҳеҷ ном/почта/телефон ба ``log`` ё ба
  ``audit.new_values`` намеравад — танҳо калиди dataset ва рақамҳо.
* **Retry-safe.** Иҷро бо қулфи атомии ``pending -> processing`` оғоз мешавад.
"""

from __future__ import annotations

import hashlib
import io
import json
import logging
import zipfile
from collections.abc import Callable
from datetime import timedelta
from pathlib import Path
from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.audit import services as audit
from apps.common import exceptions as err
from apps.crm.services_exports import render_cell
from apps.files import services as file_services
from apps.files.models import FileObject
from apps.files.storage import build_object_key

from .models import DataExportJob, ExportScope
from .registry_export import EXCLUDED_NOTES, REDACTED_PLACEHOLDER, Dataset, datasets_for

log = logging.getLogger("buildhub.compliance")

#: Slug-и entity барои audit.
ENTITY = "compliance_export"

#: Иҷозати содироти ТАМОМИ маълумоти ширкат — амали баландтарин хатари ихроҷ.
COMPANY_EXPORT_PERMISSION = "compliance.export_company"

#: Иҷозати содироти маълумоти шахсии корбари ДИГАР. Содироти маълумоти ХУДӢ
#: ҳеҷ иҷозат намехоҳад — ин ҳуқуқи худи шахс аст, на имтиёзи корӣ.
USER_EXPORT_PERMISSION = "compliance.export_user"

CONTENT_TYPE = "application/zip"


# --- Ёридиҳандаҳои танзим -----------------------------------------------------
def _ttl_hours() -> int:
    """Мӯҳлати ҳаёти файли содирот, соат.

    Пешфарз 24 — ҳамон қимати ``CRM_EXPORT_TTL_HOURS``. Ин архив аз содироти
    CRM ХАТАРНОКТАР аст (тамоми PII-и ширкат дар як файл), бинобар ин мӯҳлати
    дарозтар маъно надорад.
    """
    return int(getattr(settings, "COMPLIANCE_EXPORT_TTL_HOURS", 24))


def _max_rows_per_dataset() -> int:
    return int(getattr(settings, "COMPLIANCE_EXPORT_MAX_ROWS_PER_DATASET", 50_000))


def _max_total_rows() -> int:
    return int(getattr(settings, "COMPLIANCE_EXPORT_MAX_TOTAL_ROWS", 500_000))


def _max_bytes() -> int:
    """Ҳадди сахти андозаи архиви ТАЙЁР (пешфарз 512 МБ)."""
    return int(getattr(settings, "COMPLIANCE_EXPORT_MAX_BYTES", 512 * 1024 * 1024))


def _signed_url_ttl() -> int:
    return int(getattr(settings, "FILE_SIGNED_URL_TTL", 300))


# --- Тавлиди мазмун -----------------------------------------------------------
def _cell(value: Any) -> str:
    """Қиматро ба сатри БЕХАТАРи CSV табдил медиҳад.

    ``JSONField`` дар ``values()`` ``dict``/``list`` бармегардонад; ``str()``-и
    Python барои он ``{'a': 1}``-и нохондашавандаро медод, бинобар ин аввал
    JSON-и дуруст сохта мешавад ва баъд ҳамон қубури безараргардонии CRM
    татбиқ мегардад.
    """
    if isinstance(value, dict | list):
        value = json.dumps(value, ensure_ascii=False, sort_keys=True, default=str)
    return render_cell(value)


def _dataset_queryset(dataset: Dataset, *, company, subject_user) -> Any:
    """Queryset-и dataset — ҳамеша бо филтри tenant (ва subject, агар ҳаст).

    *** ЯГОНА РОҲИ СОХТАНИ QUERYSET ***

    Ҳеҷ ҷои дигари ин модул queryset намесозад. Ин қасдан аст: изолятсияи
    tenant набояд ба он вобаста бошад, ки барномасоз дар ҳар ҷои нав филтрро
    фаромӯш накунад.

    ``company_path=""`` танҳо барои ``accounts.User``-и ГЛОБАЛӢ иҷозат дода
    мешавад ва он ҳатман ``subject_path`` дорад — яъне сатр маҳз ҳамон як
    корбар аст, на рӯйхати ҳама.
    """
    model = dataset.model()
    manager = model.all_objects if dataset.include_deleted else model._default_manager
    queryset = manager.all()
    if dataset.company_path:
        # ҲАМЕША ``company.pk``, на худи объект: барои ``company_path="pk"``
        # (сатри худи ``Company``) Django объектро ба UUID табдил дода
        # наметавонад. Барои FK-и муқаррарӣ қимати pk низ комилан дуруст аст.
        queryset = queryset.filter(**{dataset.company_path: company.pk})
    if dataset.subject_path:
        if subject_user is None:
            raise err.ValidationError(
                "Барои ин содирот соҳиби маълумот ҳатмист.", details={"field": "subject_user_id"}
            )
        queryset = queryset.filter(**{dataset.subject_path: subject_user.pk})
    elif not dataset.company_path:
        # Ҳимояи дифоъӣ: dataset бе ҳарду филтр тамоми ҷадвалро мебаровард.
        raise err.ValidationError(
            "Танзими нодурусти реестри содирот.", details={"dataset": dataset.key}
        )
    return queryset.order_by("pk")


def _render_dataset(dataset: Dataset, *, company, subject_user, budget: int) -> tuple[bytes, dict]:
    """CSV-и як dataset + ҳисоботи он.

    ``budget`` — то чанд сатр ҳанӯз мумкин аст (ҳадди ҶАМЪӢ). Агар он аз ҳадди
    худи dataset хурдтар бошад, ҳамон хурдтар татбиқ мешавад — ва ин ҳолат дар
    ҳисобот ҳамчун ``truncated`` намоён мемонад.
    """
    import csv

    columns = dataset.columns()
    redacted = dataset.redacted_columns()
    queryset = _dataset_queryset(dataset, company=company, subject_user=subject_user)

    total = queryset.count()
    limit = max(0, min(_max_rows_per_dataset(), budget))
    rows_written = 0

    buffer = io.StringIO()
    writer = csv.writer(buffer, quoting=csv.QUOTE_ALL, lineterminator="\r\n")
    writer.writerow(columns)
    if limit:
        for row in queryset.values(*columns).iterator(chunk_size=2_000):
            writer.writerow(
                [
                    REDACTED_PLACEHOLDER
                    if name in redacted and row.get(name) not in (None, "")
                    else _cell(row.get(name))
                    for name in columns
                ]
            )
            rows_written += 1
            if rows_written >= limit:
                break

    report = {
        "key": dataset.key,
        "title": dataset.title,
        "file": f"data/{dataset.key}.csv",
        "columns": columns,
        "redacted_columns": sorted(redacted),
        "rows": rows_written,
        "total": total,
        "truncated": rows_written < total,
    }
    # BOM (``utf-8-sig``) — бе он Excel файли кириллиро вайрон нишон медиҳад.
    return buffer.getvalue().encode("utf-8-sig"), report


def _readme(*, job: DataExportJob, reports: list[dict], truncated: bool) -> str:
    """Матни ``README.txt``-и архив — тоҷикӣ, бе ваъдаи дурӯғ."""
    lines = [
        "СОДИРОТИ МАЪЛУМОТИ BUILDHUB",
        "=" * 60,
        "",
        f"Доира: {job.get_scope_display()}",
        f"Сохта шуд: {timezone.now().isoformat()}",
        f"Мӯҳлат: {job.expires_at.isoformat() if job.expires_at else '—'}",
        "",
        "ДАР ИН АРХИВ ЧӢ ҲАСТ",
        "-" * 60,
    ]
    for report in reports:
        mark = "  (БУРИДА ШУД!)" if report["truncated"] else ""
        lines.append(f"  {report['file']:<44} {report['rows']} аз {report['total']} сатр{mark}")
        if report["redacted_columns"]:
            lines.append(f"      ниқобшуда: {', '.join(report['redacted_columns'])}")
    lines += ["", "ДАР ИН АРХИВ ЧӢ НЕСТ", "-" * 60]
    for key, note in EXCLUDED_NOTES.items():
        lines.append(f"  * [{key}] {note}")
    if truncated:
        lines += [
            "",
            "!" * 60,
            "ОГОҲӢ: ҳадди аққал як маҷмӯа ба ҳадди сатр расид ва БУРИДА ШУД.",
            "Сатрҳои бурида дар ин архив НЕСТАНД. Рақами ВОҚЕИИ сатрҳо дар",
            "сутуни `total`-и `manifest.json` нишон дода шудааст. Барои гирифтани",
            "маҷмӯаи пурра ба дастгирии BuildHub муроҷиат кунед.",
            "!" * 60,
        ]
    lines += [
        "",
        "Ин файл маълумоти шахсӣ дорад. Онро дар ҷои бехатар нигоҳ доред ва",
        "пас аз истифода нест кунед. Нусхаи сервер баъди мӯҳлати боло худкор",
        "нест карда мешавад.",
        "",
    ]
    return "\n".join(lines)


def build_archive(job: DataExportJob) -> tuple[bytes, list[dict], int, bool]:
    """Архиви ZIP-ро месозад: ``(bytes, reports, total_rows, truncated)``.

    Тартиби dataset-ҳо аз реестр меояд ва детерминист аст — retry ҳамон
    архивро аз нав месозад.
    """
    datasets = datasets_for(job.scope)
    budget = _max_total_rows()
    reports: list[dict] = []
    total_rows = 0

    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for dataset in datasets:
            content, report = _render_dataset(
                dataset, company=job.company, subject_user=job.subject_user, budget=budget
            )
            archive.writestr(report["file"], content)
            reports.append(report)
            total_rows += report["rows"]
            budget -= report["rows"]

        truncated = any(report["truncated"] for report in reports)
        manifest = {
            "format_version": 1,
            "scope": job.scope,
            "company_id": str(job.company_id),
            "subject_user_id": str(job.subject_user_id) if job.subject_user_id else None,
            "generated_at": timezone.now().isoformat(),
            "expires_at": job.expires_at.isoformat() if job.expires_at else None,
            "row_count": total_rows,
            "truncated": truncated,
            "limits": {
                "rows_per_dataset": _max_rows_per_dataset(),
                "rows_total": _max_total_rows(),
                "bytes": _max_bytes(),
            },
            "datasets": reports,
            "not_included": EXCLUDED_NOTES,
        }
        archive.writestr(
            "manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2).encode("utf-8")
        )
        archive.writestr(
            "README.txt",
            _readme(job=job, reports=reports, truncated=truncated).encode("utf-8"),
        )

    content_bytes = out.getvalue()
    limit = _max_bytes()
    if len(content_bytes) > limit:
        # ОШКОРО меафтад: архиви нигоҳдошнашаванда набояд «муваффақ» шавад.
        raise err.AppError(
            "Ҳаҷми содирот аз ҳадди иҷозатдодашуда зиёд аст.",
            code="compliance_export_too_large",
            http_status=422,
            details={"limit_bytes": limit, "size_bytes": len(content_bytes)},
        )
    return content_bytes, reports, total_rows, truncated


# --- Нигоҳдории файли натиҷа --------------------------------------------------
def _write_bytes(key: str, content: bytes, content_type: str) -> None:
    """Байтҳоро мустақиман аз сервер ба storage менависад.

    Такрори ``apps/crm/services_exports._write_bytes`` аст ва ин ҷои қарзи
    ошкор мебошад: ҷои дурусти ин функсия ``apps/files/services.py`` (масалан
    ``write_bytes()``) мебуд, вале он файл дар ин марҳила даст намехӯрад.
    Абстраксияи ``FileStorage`` танҳо presign медиҳад — қарордоди боркунии
    МИЗОҶ; файли содирот бошад дар ХУДИ сервер тавлид мешавад.
    """
    if getattr(settings, "FILE_STORAGE_BACKEND", "local") == "s3":
        import boto3

        client = boto3.client(
            "s3",
            endpoint_url=settings.AWS_S3_ENDPOINT_URL,
            aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
            aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
            region_name=settings.AWS_S3_REGION_NAME,
            use_ssl=settings.AWS_S3_USE_SSL,
        )
        client.put_object(
            Bucket=settings.AWS_STORAGE_BUCKET_NAME, Key=key, Body=content, ContentType=content_type
        )
        return
    path = Path(settings.MEDIA_ROOT) / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)


def _store_result(job: DataExportJob, content: bytes) -> FileObject:
    """Файли ХУСУСИИ натиҷаро месозад ва ``ready`` мекунад.

    Калид tenant-пешванд дорад (``companies/<id>/compliance/exports/...``) ва
    номи аслӣ ба калид намедарояд — ҳамон қоидаҳои ``files.initiate_upload``.
    """
    filename = f"buildhub-export-{job.scope}-{timezone.now():%Y%m%d-%H%M%S}.zip"
    key = build_object_key(job.company_id, "compliance/exports")
    file_object = FileObject.objects.create(
        company=job.company,
        uploaded_by=job.created_by,
        category="compliance/exports",
        original_filename=filename[:255],
        object_key=key,
        bucket=settings.AWS_STORAGE_BUCKET_NAME,
        content_type=CONTENT_TYPE,
        size=len(content),
        is_private=True,
        status=FileObject.Status.PENDING,
    )
    _write_bytes(key, content, CONTENT_TYPE)
    file_services.complete_upload(file_object, checksum=hashlib.sha256(content).hexdigest())
    return file_object


# --- Иҷозатҳо -----------------------------------------------------------------
def resolve_subject(*, company, actor, subject_user_id: Any, scope: str, has_permission) -> Any:
    """Соҳиби маълумотро муайян ва гейти иҷозатро месанҷад.

    Қоидаҳо:

    * ``scope=company`` — ``compliance.export_company`` ҳатмист; соҳиб нест;
    * ``scope=user`` бе ``subject_user_id`` (ё бо ID-и ХУДӢ) — ҳеҷ иҷозати
      иловагӣ лозим нест: ин ҳуқуқи ХУДИ шахс ба маълумоти худаш аст;
    * ``scope=user`` бо корбари ДИГАР — ``compliance.export_user`` ҳатмист ва
      он корбар бояд узви ҲАМИН ширкат бошад; вагарна **404** (на 403) —
      ҳамон қоидаи умумии изолятсия: мавҷудияти корбари бегона набояд ошкор
      шавад.
    """
    from apps.memberships.models import Membership

    if scope == ExportScope.COMPANY:
        if not has_permission(COMPANY_EXPORT_PERMISSION):
            raise err.PermissionDenied(details={"required_permission": COMPANY_EXPORT_PERMISSION})
        return None

    if subject_user_id in (None, "") or str(subject_user_id) == str(actor.pk):
        return actor
    if not has_permission(USER_EXPORT_PERMISSION):
        raise err.PermissionDenied(details={"required_permission": USER_EXPORT_PERMISSION})
    membership = (
        Membership.objects.for_company(company)
        .filter(user_id=subject_user_id)
        .select_related("user")
        .first()
    )
    if membership is None:
        raise err.NotFound(details={"field": "subject_user_id"})
    return membership.user


# --- Давраи ҳаёти job ---------------------------------------------------------
def create_export_job(
    *,
    company,
    actor,
    scope: str,
    subject_user_id: Any = None,
    has_permission: Callable[[str], bool],
    request=None,
) -> DataExportJob:
    """Job-и содиротро месозад (``pending``): гейт + audit.

    Иҷрои воқеӣ дар ``tasks.run_data_export_job`` аст — даъвати он вазифаи
    қабати view мебошад, то service бе навбат ҳам санҷидашаванда монад.
    """
    if scope not in ExportScope.values:
        raise err.ValidationError(
            "Доираи содирот нодуруст аст.",
            details={"field": "scope", "allowed": list(ExportScope.values)},
        )
    subject = resolve_subject(
        company=company,
        actor=actor,
        subject_user_id=subject_user_id,
        scope=scope,
        has_permission=has_permission,
    )
    job = DataExportJob.objects.create(
        company=company,
        scope=scope,
        subject_user=subject,
        status=DataExportJob.Status.PENDING,
        expires_at=timezone.now() + timedelta(hours=_ttl_hours()),
        created_by=actor,
    )
    audit.record(
        f"{ENTITY}.requested",
        company=company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=job.pk,
        entity_label=scope,
        # ЯГОН PII: танҳо scope ва ID-ҳо.
        new_values={
            "scope": scope,
            "subject_user_id": str(subject.pk) if subject is not None else None,
        },
        severity="warning",
        request=request,
    )
    return job


def _job_permission_checker(job: DataExportJob) -> Callable[[str], bool]:
    """Санҷандаи иҷозат аз узвияти ҶОРИИ ``created_by`` дар ҳамон ширкат.

    Иҷозатҳо маҳз ҳангоми ИҶРО хонда мешаванд (на snapshot-и лаҳзаи дархост):
    иҷозати байни дархост ва иҷро бозпасгирифташуда содиротро қатъ мекунад.
    """
    from apps.memberships.models import Membership
    from apps.permissions.services import authz

    membership = (
        Membership.objects.for_company(job.company)
        .filter(user_id=job.created_by_id, status=Membership.Status.ACTIVE)
        .first()
        if job.created_by_id
        else None
    )
    return lambda code: authz.has_permission(membership, code)


def _mark_failed(job_id, *, note: str) -> None:
    """Job-ро FAILED мекунад — танҳо бо ёддошти УСТУВОР (ҳеҷ ``str(exc)``)."""
    with transaction.atomic():
        job = DataExportJob.all_objects.select_for_update().filter(pk=job_id).first()
        if job is None or job.status in (
            DataExportJob.Status.COMPLETED,
            DataExportJob.Status.EXPIRED,
        ):
            return
        job.status = DataExportJob.Status.FAILED
        job.error_note = note[:255]
        job.save(update_fields=["status", "error_note", "updated_at"])
        audit.record(
            f"{ENTITY}.failed",
            company=job.company,
            actor=job.created_by,
            entity_type=ENTITY,
            entity_id=job.pk,
            new_values={"error_note": job.error_note, "scope": job.scope},
            severity="warning",
            source="system",
        )


def mark_export_failed(job_id, *, note: str) -> None:
    """Интерфейси оммавӣ барои task: нокомии ғайричашмдошт -> FAILED."""
    _mark_failed(job_id, note=note)


def release_claim(job_id) -> None:
    """Қулфи иҷроро бармегардонад (``processing -> pending``) барои retry."""
    with transaction.atomic():
        job = DataExportJob.objects.select_for_update().filter(pk=job_id).first()
        if (
            job is not None
            and job.status == DataExportJob.Status.PROCESSING
            and job.result_file_id is None
        ):
            job.status = DataExportJob.Status.PENDING
            job.save(update_fields=["status", "updated_at"])


def run_export(job_id) -> dict[str, Any]:
    """Иҷрои воқеии содирот — ядрои task-и Celery.

    Қадами аввал қулфи атомии ``pending -> processing`` аст: расонидани
    ТАКРОРИИ task (retry-и Celery, ду worker) job-ро дар ҳолати дигар мебинад
    ва БЕ сохтани файли дуюм бармегардад.
    """
    with transaction.atomic():
        # ``select_related`` ин ҷо ҚАСДАН нест: FK-ҳои ``subject_user``/
        # ``created_by`` nullable-анд ва LEFT JOIN месозанд, вале PostgreSQL
        # ``FOR UPDATE``-ро ба тарафи nullable-и outer join иҷозат намедиҳад
        # (``NotSupportedError``). Объектҳои алоқаманд дертар lazy бор мешаванд.
        job = DataExportJob.objects.select_for_update().filter(pk=job_id).first()
        if job is None:
            return {"status": "missing"}
        if job.status != DataExportJob.Status.PENDING:
            return {"status": job.status, "skipped": True}
        job.status = DataExportJob.Status.PROCESSING
        job.save(update_fields=["status", "updated_at"])

    try:
        if job.created_by_id is None:
            raise err.PermissionDenied(details={"reason": "actor_missing"})
        has_permission = _job_permission_checker(job)
        # Гейт ҳангоми ИҶРО аз нав санҷида мешавад: иҷозати бозпасгирифта
        # набояд тавассути job-и аллакай навбатшуда убур шавад.
        resolve_subject(
            company=job.company,
            actor=job.created_by,
            subject_user_id=job.subject_user_id,
            scope=job.scope,
            has_permission=has_permission,
        )
        content, reports, total_rows, truncated = build_archive(job)
        with transaction.atomic():
            locked = DataExportJob.objects.select_for_update().get(pk=job.pk)
            if locked.status != DataExportJob.Status.PROCESSING:
                return {"status": locked.status, "skipped": True}
            file_object = _store_result(job, content)
            locked.result_file = file_object
            locked.row_count = total_rows
            locked.truncated = truncated
            locked.datasets = [
                {
                    "key": r["key"],
                    "rows": r["rows"],
                    "total": r["total"],
                    "truncated": r["truncated"],
                }
                for r in reports
            ]
            locked.status = DataExportJob.Status.COMPLETED
            locked.error_note = ""
            locked.save(
                update_fields=[
                    "result_file",
                    "row_count",
                    "truncated",
                    "datasets",
                    "status",
                    "error_note",
                    "updated_at",
                ]
            )
            audit.record(
                f"{ENTITY}.completed",
                company=locked.company,
                actor=locked.created_by,
                entity_type=ENTITY,
                entity_id=locked.pk,
                entity_label=file_object.original_filename,
                new_values={
                    "scope": locked.scope,
                    "row_count": total_rows,
                    "truncated": truncated,
                    "datasets": len(reports),
                    "file_id": str(file_object.pk),
                    "size_bytes": len(content),
                },
                severity="warning",
                source="system",
            )
        return {"status": DataExportJob.Status.COMPLETED.value, "rows": total_rows}
    except err.AppError as exc:
        # Хатои домен бо retry ислоҳ намешавад — job бо коди УСТУВОР меафтад.
        _mark_failed(job.pk, note=exc.code)
        return {"status": DataExportJob.Status.FAILED.value, "code": exc.code}


# --- Боркашӣ ва намоён --------------------------------------------------------
def visible_export_jobs(*, company, actor):
    """Job-ҳое, ки корбар мебинад: аз ҳамон ширкат ва танҳо ХУДӢ.

    Ҳамон қарори ``apps/crm/views_exports``: содирот амали шахсист ва рӯйхати
    он набояд ба ҳамкорон маълумоти «кӣ чиро содир кард» диҳад. Job-и ширкати
    дигар тибқи қоидаи умумӣ 404 мешавад.
    """
    return (
        DataExportJob.objects.for_company(company)
        .filter(created_by=actor)
        .select_related("result_file")
    )


def issue_export_download_url(*, job: DataExportJob, actor, request=None) -> tuple[str, int]:
    """URL-и имзошудаи кӯтоҳумр барои архив + audit-и боркашӣ.

    Ҳар ҳолат коди возеҳи худро дорад: мӯҳлат гузашт → **410**, ҳанӯз тайёр
    нест → **409**, ноком → **409**.
    """
    now = timezone.now()
    expired = job.status == DataExportJob.Status.EXPIRED or (
        job.expires_at is not None and now >= job.expires_at
    )
    if expired:
        raise err.AppError(
            "Мӯҳлати ин содирот гузаштааст — содироти нав созед.",
            code="compliance_export_expired",
            http_status=410,
            details={"expires_at": job.expires_at.isoformat() if job.expires_at else None},
        )
    if job.status in (DataExportJob.Status.PENDING, DataExportJob.Status.PROCESSING):
        raise err.AppError(
            "Содирот ҳанӯз тайёр нест.",
            code="compliance_export_not_ready",
            http_status=409,
            details={"status": job.status},
        )
    result_file = job.result_file
    if job.status != DataExportJob.Status.COMPLETED or result_file is None:
        raise err.AppError(
            "Содирот ноком шудааст — файл вуҷуд надорад.",
            code="compliance_export_failed",
            http_status=409,
            details={"status": job.status, "error_note": job.error_note},
        )
    url = file_services.download_url(result_file, actor=actor, request=request)
    audit.record(
        f"{ENTITY}.downloaded",
        company=job.company,
        actor=actor,
        entity_type=ENTITY,
        entity_id=job.pk,
        entity_label=result_file.original_filename,
        severity="warning",
        metadata={"scope": job.scope, "row_count": job.row_count},
        request=request,
    )
    return url, _signed_url_ttl()
