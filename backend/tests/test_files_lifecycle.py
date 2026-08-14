"""W2-A — давраи ҳаёти файл: ятимҳо, retention ва доми `RecursionError`.

Ҳар тест ЯК кафолатро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад:

* файли `pending`-и кӯҳна меравад, вале файли нав ва файли `ready` — не;
* файле, ки ягон объекти домен ба он ишора мекунад, ҲЕҶ ГОҲ намеравад — ҳатто
  агар `pending` бошад ва мӯҳлаташ гузашта бошад;
* рӯйхати «кӣ ба файл ишора мекунад» аз реестри ВОҚЕИИ Django меояд, на аз
  рӯйхати дастӣ — ва тест инро мустақилона дубора ҳисоб карда, муқоиса мекунад;
* retention пешфарз ХОМӮШ аст ва ҳатто ҳангоми фаъол будан танҳо БАЙТҲО-ро
  мебарорад: сатри база ва сабтҳои audit мемонанд;
* `ConstructionDocument.delete()` дигар бо `RecursionError` намеафтад.

*** ЧАРО КОРИ ДОМЕН БЕ САРВИС СОХТА МЕШАВАД ***

Тест маҳз тозакунии қабати ПОЁНро месанҷад. Агар он аз сервисҳои домен
мегузашт, шикастани тозакунӣ метавонист бо кори худи сервис пӯшонида шавад ва
ҳар домени нав fixture-и нав талаб мекард.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal
from typing import Any

import pytest
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone

from apps.files import references
from apps.files.models import FileObject
from apps.files.tasks import cleanup_pending_uploads, purge_deleted_files

pytestmark = pytest.mark.django_db

_SEQ = {"n": 0}


def _tag(prefix: str) -> str:
    """Қимати ЯГОНА барои майдонҳои unique."""
    _SEQ["n"] += 1
    return f"{prefix}-{_SEQ['n']:05d}-{uuid.uuid4().hex[:6]}"


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def _file(
    company,
    *,
    status: str = FileObject.Status.PENDING,
    age_hours: float = 0.0,
    size: int = 1024,
    deleted_days: float | None = None,
) -> FileObject:
    """Файл бо синну соли ДОДАШУДА.

    `created_at` `auto_now_add` аст, бинобар ин синну сол баъд аз сохтан бо
    `UPDATE`-и мустақим гузошта мешавад — ҳамон роҳи ягонаи боэътимод.
    """
    file_object = FileObject.objects.create(
        company=company,
        original_filename="doc.pdf",
        object_key=f"companies/{company.pk}/general/{uuid.uuid4()}",
        bucket="test",
        content_type="application/pdf",
        size=size,
        status=status,
    )
    changes: dict[str, Any] = {}
    if age_hours:
        changes["created_at"] = timezone.now() - dt.timedelta(hours=age_hours)
    if deleted_days is not None:
        changes["deleted_at"] = timezone.now() - dt.timedelta(days=deleted_days)
    if changes:
        FileObject.all_objects.filter(pk=file_object.pk).update(**changes)
        file_object.refresh_from_db()
    return file_object


def _exists(file_object: FileObject) -> bool:
    return FileObject.all_objects.filter(pk=file_object.pk).exists()


class _RecordingStorage:
    """Анбори сохта, ки танҳо даъватҳои `delete`-ро сабт мекунад.

    ЯГОНА чизи сохта дар ин файл: анбори воқеӣ (S3/MinIO) дар тестҳо нест.
    Мантиқи худи task ҳеҷ ҷо нусхабардорӣ намешавад.
    """

    def __init__(self) -> None:
        self.deleted: list[str] = []
        self.fail_on: set[str] = set()

    def presign_upload(self, key: str, content_type: str) -> dict:  # pragma: no cover
        return {}

    def presign_download(self, key: str) -> str:  # pragma: no cover
        return ""

    def delete(self, key: str) -> None:
        if key in self.fail_on:
            raise OSError("анбор дастнорас аст")
        self.deleted.append(key)


@pytest.fixture
def storage(monkeypatch) -> _RecordingStorage:
    recorder = _RecordingStorage()
    monkeypatch.setattr("apps.files.storage.get_storage", lambda: recorder)
    return recorder


# =============================================================================
# A) Тозакунии боркуниҳои нотамом — синну сол ва ҳолат
# =============================================================================
def test_old_pending_upload_is_removed_with_its_bytes(make_company, storage, settings):
    """Сатр ҲАМ аз база меравад, ҲАМ байташ аз анбор."""
    settings.FILE_PENDING_TTL_HOURS = 24
    company, _owner, _ = make_company("Акме", slug="acme-old")
    stale = _file(company, age_hours=48)

    result = cleanup_pending_uploads()

    assert result["deleted"] == 1
    assert not _exists(stale)
    assert stale.object_key in storage.deleted


def test_fresh_pending_upload_inside_the_ttl_survives(make_company, storage, settings):
    """Мизоҷ метавонад ҳоло ҳам дар ҳоли боркунӣ бошад — 1 соат TTL нест."""
    settings.FILE_PENDING_TTL_HOURS = 24
    company, _owner, _ = make_company("Акме", slug="acme-fresh")
    fresh = _file(company, age_hours=1)

    result = cleanup_pending_uploads()

    assert result["deleted"] == 0
    assert _exists(fresh)
    assert storage.deleted == []


def test_ready_file_is_never_a_candidate(make_company, storage, settings):
    """Файли `ready` ҳатто пас аз солҳо ба тозакунӣ намеафтад.

    Ин муҳимтарин муҳофизати «манфӣ»-и task аст: файли муваффақ ҳеҷ гоҳ бо
    роҳи синну сол ҳазф намешавад — барои он ТАНҲО retention вуҷуд дорад ва он
    ҳам танҳо пас аз soft-delete-и ОШКОР.
    """
    settings.FILE_PENDING_TTL_HOURS = 24
    company, _owner, _ = make_company("Акме", slug="acme-ready")
    ready = _file(company, status=FileObject.Status.READY, age_hours=24 * 365)
    uploaded = _file(company, status=FileObject.Status.UPLOADED, age_hours=24 * 365)

    result = cleanup_pending_uploads()

    assert result["scanned"] == 0
    assert _exists(ready) and _exists(uploaded)
    assert storage.deleted == []


# =============================================================================
# B) Файли ИШОРАШУДА — сарҳади асосии бехатарӣ
# =============================================================================
# Ҳар созанда объекти домени ВОҚЕИРО бо файли `pending`-и кӯҳна мебандад.
# Панҷ домен, панҷ шакли гуногуни пайванд.
def _ref_construction(company, file_object) -> Any:
    """`PROTECT`, занҷири лоиҳа → ҳуҷҷат → ревизия."""
    from apps.construction.models_document import (
        ConstructionDocument,
        ConstructionDocumentRevision,
    )
    from apps.projects.models import Project

    project = Project.objects.create(company=company, name="Лоиҳа", code=_tag("PRJ"))
    document = ConstructionDocument.objects.create(
        company=company, project=project, document_number=_tag("DOC"), title="Нақша"
    )
    return ConstructionDocumentRevision.objects.create(
        company=company,
        document=document,
        revision_code=_tag("R"),
        file=file_object,
        checksum="b" * 32,
        file_size=2048,
        content_type="application/pdf",
    )


def _ref_crm(company, file_object) -> Any:
    """`PROTECT`, замимаи CRM (маҳз як пайванд — CHECK-и база)."""
    from apps.crm.attachment_models import CRMAttachment
    from apps.crm.models import CRMContact

    contact = CRMContact.objects.create(company=company, display_name="Муштарӣ", first_name="Ном")
    return CRMAttachment.objects.create(
        company=company, file=file_object, contact=contact, title="Нусха"
    )


def _ref_portal(company, file_object) -> Any:
    """`PROTECT`, ҳуҷҷати муштарии портал."""
    from apps.crm.models import CRMContact
    from apps.portal.models_contract import CustomerContractDocument, DocumentVisibility
    from apps.portal.models_customer import CustomerProfile

    contact = CRMContact.objects.create(company=company, display_name="Харидор", first_name="Ном")
    customer = CustomerProfile.objects.create(
        company=company, contact=contact, customer_number=_tag("CUS")
    )
    return CustomerContractDocument.objects.create(
        company=company,
        customer=customer,
        file=file_object,
        title="Шартнома",
        visibility=DocumentVisibility.CUSTOMER_VISIBLE,
    )


def _ref_finance(company, file_object) -> Any:
    """`PROTECT`, вале майдони NULLABLE — шартномаи молиявӣ."""
    from apps.finance.models_contract import ProjectContract
    from apps.projects.models import Project

    project = Project.objects.create(company=company, name="Лоиҳа", code=_tag("PRJ"))
    return ProjectContract.objects.create(
        company=company,
        project=project,
        counterparty_name="Пудратчӣ ҶДММ",
        contract_number=_tag("C"),
        number=_tag("CTR"),
        title="Корҳои бетонӣ",
        start_date=dt.date(2026, 3, 1),
        original_value=Decimal("100000.00"),
        file=file_object,
    )


def _ref_company_logo(company, file_object) -> Any:
    """`SET_NULL` — ХАТАРНОКТАРИН ҳолат.

    `PROTECT` ҳангоми хатои санҷиш ҳадди ақал истисно мепартояд. `SET_NULL`
    ҳеҷ садое намебарорад: файл нест мешавад ва логотипи ширкат ХОМӮШОНА
    `NULL` мегардад. Маҳз барои ҳамин санҷиши ишора набояд танҳо ба `PROTECT`
    такя кунад.
    """
    company.logo = file_object
    company.save(update_fields=["logo"])
    return company


REFERENCE_BUILDERS = {
    "construction": _ref_construction,
    "crm": _ref_crm,
    "portal": _ref_portal,
    "finance": _ref_finance,
    "companies_set_null": _ref_company_logo,
}


@pytest.mark.parametrize("domain", sorted(REFERENCE_BUILDERS))
def test_referenced_pending_file_is_never_deleted(domain, make_company, storage, settings):
    """Файли `pending`-и КӮҲНА, ки объекти домен ба он ишора мекунад, мемонад.

    *** ЧАРО ИН ҲОЛАТ ВОҚЕӢ АСТ ***

    Қадами `complete` метавонад ноком шавад (шабака, timeout, restart) дар
    ҳоле ки сатри домен аллакай сохта шудааст. Файл `pending` мемонад, вале
    ЯТИМ НЕСТ — ҳазфи он ё `ProtectedError` медод, ё (дар `SET_NULL`)
    маълумотро хомӯшона мекушт.
    """
    settings.FILE_PENDING_TTL_HOURS = 24
    company, _owner, _ = make_company("Акме", slug=f"acme-{domain}")
    referenced = _file(company, age_hours=72)
    REFERENCE_BUILDERS[domain](company, referenced)

    result = cleanup_pending_uploads()

    assert result["scanned"] == 1
    assert result["referenced"] == 1
    assert result["deleted"] == 0
    assert _exists(referenced)
    assert storage.deleted == []


def test_orphan_goes_and_its_referenced_neighbour_stays(make_company, storage, settings):
    """Дар як батч ду файл: ятим меравад, ишорашуда мемонад."""
    settings.FILE_PENDING_TTL_HOURS = 24
    company, _owner, _ = make_company("Акме", slug="acme-mixed")
    orphan = _file(company, age_hours=72)
    referenced = _file(company, age_hours=72)
    _ref_crm(company, referenced)

    result = cleanup_pending_uploads()

    assert (result["scanned"], result["deleted"], result["referenced"]) == (2, 1, 1)
    assert not _exists(orphan)
    assert _exists(referenced)
    assert storage.deleted == [orphan.object_key]


# =============================================================================
# C) Кашфи пайвандҳо — рӯйхати дастӣ МАНЪ
# =============================================================================
def test_related_objects_is_empty_and_that_is_the_trap():
    """`_meta.related_objects` дар ин ҷадвал ХОЛӢ аст — ҳуҷҷати доми асосӣ.

    Ҳар FK ба `FileObject` бо `related_name="+"` эълон шудааст, яъне пайванд
    `hidden` аст ва `related_objects` онро БЕРУН мемонад. Усули «оддӣ»-и кашф
    0 пайванд медид ва тозакунӣ ҳамаи файлҳои `pending`-ро мебурд.

    Агар рӯзе касе `related_name`-ро иваз кунад ва ин тест сурх шавад —
    хуб аст: он вақт бояд бошуурона қарор кард, ки кашф то ҳол дуруст аст.
    """
    assert list(FileObject._meta.related_objects) == []


def test_discovery_matches_an_independent_scan_of_the_model_registry():
    """Кашф бояд бо сканкунии МУСТАҚИЛИ реестри моделҳо мувофиқ бошад.

    Ин ҷо ҳисоби дуюм аз тарафи ДИГАР меравад: аз ҳамаи моделҳои сабтшуда
    майдонҳое ҷамъ мешаванд, ки ба `FileObject` ишора мекунанд. Рӯйхати
    дастии қиматҳо қасдан НЕСТ — вагарна тест худаш ҳамон камбудиеро мегирифт,
    ки бояд онро гирад.
    """
    from django.apps import apps as django_apps

    expected = set()
    for model in django_apps.get_models():
        if model._meta.proxy:
            continue
        for field in model._meta.get_fields():
            if not getattr(field, "concrete", False) or not field.is_relation:
                continue
            if field.related_model is FileObject:
                expected.add((model._meta.label, field.name))

    discovered = {
        (ref.model._meta.label, ref.field_name) for ref in references.incoming_file_relations()
    }
    assert discovered == expected
    # Муҳофиз аз «кашфи хомӯшона холӣ»: агар рӯзе ҳарду тараф якбора
    # 0 диҳанд, тест то ҳол сурх мешавад.
    assert len(discovered) > 40


def test_discovery_covers_every_app_that_stores_files():
    """Кашф набояд танҳо як-ду app-ро бинад — ин маҳз камбудии тозакунии CRM буд."""
    apps_seen = {ref.model._meta.app_label for ref in references.incoming_file_relations()}
    for app_label in ("construction", "crm", "portal", "finance", "properties", "workforce"):
        assert app_label in apps_seen


def test_referenced_ids_sees_soft_deleted_rows(make_company, storage, settings):
    """Сатри soft-delete-шуда то ҳол FK дорад — файл ҳамоно ишорашуда аст.

    Бо manager-и пешфарз (`objects`) чунин сатр НАДИДА мемонад ва тозакунӣ
    файлеро мебурд, ки `PROTECT` то ҳол онро нигоҳ медорад.
    """
    settings.FILE_PENDING_TTL_HOURS = 24
    company, _owner, _ = make_company("Акме", slug="acme-softref")
    file_object = _file(company, age_hours=72)
    attachment = _ref_crm(company, file_object)
    attachment.soft_delete()

    assert references.referenced_file_ids([file_object.pk]) == {file_object.pk}
    result = cleanup_pending_uploads()
    assert result["referenced"] == 1
    assert _exists(file_object)


# =============================================================================
# D) Идемпотентӣ, квота ва иҷрои бисёрширкатӣ
# =============================================================================
def test_running_twice_gives_the_same_state(make_company, storage, settings):
    """Иҷрои дуюм ҳеҷ чизи навро намебинад ва байтро ду бор нест намекунад."""
    settings.FILE_PENDING_TTL_HOURS = 24
    company, _owner, _ = make_company("Акме", slug="acme-idem")
    stale = _file(company, age_hours=72)
    kept = _file(company, age_hours=1)

    first = cleanup_pending_uploads()
    second = cleanup_pending_uploads()

    assert first["deleted"] == 1
    assert second == {"scanned": 0, "deleted": 0, "referenced": 0, "skipped": 0, "failed": 0}
    assert not _exists(stale)
    assert _exists(kept)
    assert storage.deleted == [stale.object_key]


def test_storage_quota_is_correct_after_cleanup(make_company, storage, settings):
    """`storage_bytes` пеш ва пас аз тозакунӣ ҳамон рақами дуруст аст.

    *** КАШФИ МУҲИМ ***

    Resolver-и `storage_bytes` ҳамеша аз ҲАҚИҚАТ ҳисоб мекунад ва ТАНҲО
    `ready`/`uploaded`-ро мешуморад — сатри `pending` ҳеҷ гоҳ ба квота
    намеафтад. Яъне ятимҳо квотаи МИЗОҶРО намехӯранд ва пас аз тозакунӣ ҳеҷ
    чиз «ислоҳ» намешавад. Хисороти воқеӣ дар ҷои дигар аст: БАЙТҲО дар анбор
    (агар мизоҷ файлро навишта бошад) ба ҳеҷ ҳисоб намеафтанд ва ҳисоби МО
    дар абр мерӯяд. Ин тест маҳз ҳамин қарордодро мустаҳкам мекунад, то касе
    рӯзе `pending`-ро ба квота дохил накунад ва тозакуниро ба ҳисобкунаки
    квота набандад.
    """
    from apps.subscriptions.limit_registry import LIMIT_REGISTRY, Limit

    settings.FILE_PENDING_TTL_HOURS = 24
    company, _owner, _ = make_company("Акме", slug="acme-quota")
    _file(company, status=FileObject.Status.READY, size=5_000)
    _file(company, age_hours=72, size=9_000_000)  # ятим — ба квота намеафтад

    resolver = LIMIT_REGISTRY[Limit.STORAGE_BYTES].resolver
    assert resolver(company) == 5_000

    cleanup_pending_uploads()

    assert resolver(company) == 5_000
    # Counter-и dashboard низ ҳамон рақамро мегирад (resolver манбаи ягона).
    from apps.subscriptions import services_usage

    services_usage.recompute_usage(company, metrics=[Limit.STORAGE_BYTES])
    from apps.subscriptions.models_usage import CompanyUsage

    row = CompanyUsage.objects.for_company(company).filter(metric=Limit.STORAGE_BYTES).first()
    assert row is not None and int(row.value) == 5_000


def test_two_tenants_are_processed_independently(make_company, storage, settings):
    """Ҳар ширкат мустақил: ятими яке меравад, файли ишорашудаи дигар мемонад."""
    settings.FILE_PENDING_TTL_HOURS = 24
    company_a, _owner_a, _ = make_company("Алфа", slug="alpha-lc")
    company_b, _owner_b, _ = make_company("Бета", slug="beta-lc")
    orphan_a = _file(company_a, age_hours=72)
    orphan_b = _file(company_b, age_hours=72)
    referenced_b = _file(company_b, age_hours=72)
    _ref_crm(company_b, referenced_b)

    result = cleanup_pending_uploads()

    assert (result["deleted"], result["referenced"]) == (2, 1)
    assert not _exists(orphan_a)
    assert not _exists(orphan_b)
    assert _exists(referenced_b)
    # Файли ширкати B ба ширкати A ҳеҷ иртибот надорад — ҳар сатр бо ID кор
    # мекунад ва ҳеҷ ҷо аз рӯи ширкат гурӯҳбандӣ намешавад.
    assert FileObject.all_objects.for_company(company_b).count() == 1


def test_audit_keeps_the_trace_of_a_cleaned_orphan(make_company, storage, settings):
    """Сатр меравад, вале САНАДИ ҳазф дар журнали audit мемонад."""
    from apps.audit.models import AuditEvent

    settings.FILE_PENDING_TTL_HOURS = 24
    company, _owner, _ = make_company("Акме", slug="acme-audit")
    stale = _file(company, age_hours=72)

    cleanup_pending_uploads()

    event = AuditEvent.objects.filter(action="file.orphan_cleaned", entity_id=stale.pk).first()
    assert event is not None
    assert event.new_values["object_key"] == stale.object_key


# =============================================================================
# E) Retention — байт меравад, сатр ва audit мемонанд
# =============================================================================
def test_retention_disabled_touches_nothing(make_company, storage, settings):
    """Пешфарз ХОМӮШ: task ҳисоб мекунад, вале ҳеҷ байтро даст намерасонад."""
    settings.FILE_RETENTION_ENABLED = False
    settings.FILE_RETENTION_DAYS = 30
    company, _owner, _ = make_company("Акме", slug="acme-ret-off")
    old = _file(company, status=FileObject.Status.DELETED, deleted_days=90)

    result = purge_deleted_files()

    assert result["reason"] == "disabled"
    assert result["would_purge"] == 1
    assert result["purged"] == 0
    assert storage.deleted == []
    old.refresh_from_db()
    assert old.purged_at is None


def test_retention_purges_bytes_but_keeps_row_and_audit(make_company, storage, settings):
    """Фаъол: байт меравад, САТР ва audit мемонанд ва `purged_at` гузошта мешавад."""
    from apps.audit.models import AuditEvent

    settings.FILE_RETENTION_ENABLED = True
    settings.FILE_RETENTION_DAYS = 30
    company, _owner, _ = make_company("Акме", slug="acme-ret-on")
    old = _file(company, status=FileObject.Status.DELETED, deleted_days=90)
    recent = _file(company, status=FileObject.Status.DELETED, deleted_days=5)
    alive = _file(company, status=FileObject.Status.READY)

    result = purge_deleted_files()

    assert (result["purged"], result["failed"]) == (1, 0)
    assert storage.deleted == [old.object_key]
    # Сатр ва метаданна дар ҷои худ.
    old.refresh_from_db()
    assert old.purged_at is not None
    assert old.object_key and old.original_filename == "doc.pdf"
    # Файли навтар ва файли зинда даст нахӯрдаанд.
    recent.refresh_from_db()
    assert recent.purged_at is None
    assert _exists(alive)
    # Санади purge дар журнал мемонад.
    assert AuditEvent.objects.filter(action="file.storage_purged", entity_id=old.pk).exists()


def test_retention_is_idempotent(make_company, storage, settings):
    """`purged_at` калиди идемпотентист — иҷрои дуюм ҳамон сатрро намебинад."""
    settings.FILE_RETENTION_ENABLED = True
    settings.FILE_RETENTION_DAYS = 30
    company, _owner, _ = make_company("Акме", slug="acme-ret-idem")
    _file(company, status=FileObject.Status.DELETED, deleted_days=90)

    first = purge_deleted_files()
    second = purge_deleted_files()

    assert first["purged"] == 1
    assert (second["scanned"], second["purged"]) == (0, 0)
    assert len(storage.deleted) == 1


def test_retention_keeps_the_row_a_candidate_when_storage_fails(make_company, storage, settings):
    """Агар анбор хато диҳад, `purged_at` гузошта НАМЕШАВАД.

    Вагарна мо байти то ҳол мавҷудро «нестшуда» эълон мекардем ва он абадӣ
    беэътибор дар анбор мемонд — маҳз ҳамон нуқсе, ки ин task бояд онро бандад.
    """
    settings.FILE_RETENTION_ENABLED = True
    settings.FILE_RETENTION_DAYS = 30
    company, _owner, _ = make_company("Акме", slug="acme-ret-fail")
    old = _file(company, status=FileObject.Status.DELETED, deleted_days=90)
    storage.fail_on = {old.object_key}

    result = purge_deleted_files()

    assert (result["purged"], result["failed"]) == (0, 1)
    old.refresh_from_db()
    assert old.purged_at is None


def test_retention_rejects_a_nonsensical_window(make_company, storage, settings):
    """`FILE_RETENTION_DAYS <= 0` — беҳтараш ҳеҷ чиз, вагарна тамоми анбор мерафт."""
    settings.FILE_RETENTION_ENABLED = True
    company, _owner, _ = make_company("Акме", slug="acme-ret-zero")
    _file(company, status=FileObject.Status.DELETED, deleted_days=900)

    result = purge_deleted_files(days=0)

    assert result["reason"] == "invalid_retention_days"
    assert storage.deleted == []


def test_retention_never_touches_a_live_file(make_company, storage, settings):
    """Файли `ready`-и БЕ `deleted_at` ҳеҷ гоҳ номзад нест — синну сол аҳамият надорад."""
    settings.FILE_RETENTION_ENABLED = True
    settings.FILE_RETENTION_DAYS = 1
    company, _owner, _ = make_company("Акме", slug="acme-ret-live")
    alive = _file(company, status=FileObject.Status.READY, age_hours=24 * 999)

    result = purge_deleted_files()

    assert (result["scanned"], result["purged"]) == (0, 0)
    alive.refresh_from_db()
    assert alive.purged_at is None


# =============================================================================
# F) `RecursionError` дар ҳазфи ҳуҷҷати сохтмон
# =============================================================================
def test_construction_document_hard_delete_no_longer_recurses(make_company):
    """`ConstructionDocument.delete()` кор мекунад — доми `from_db` баста шуд.

    Collector-и ҳазфи Django зерсатрҳоро бо `.only(...)` бор мекунад, яъне
    `is_immutable` deferred меояд. То ислоҳ `from_db` онро мехонд,
    `refresh_from_db` боз `from_db`-ро мезад ва ҳалқа беохир мешуд.
    """
    from apps.construction.models_document import (
        ConstructionDocument,
        ConstructionDocumentRevision,
    )

    company, _owner, _ = make_company("Акме", slug="acme-recursion")
    file_object = _file(company, status=FileObject.Status.READY)
    revision = _ref_construction(company, file_object)
    document = revision.document

    document.delete()

    assert not ConstructionDocument.objects.filter(pk=document.pk).exists()
    assert not ConstructionDocumentRevision.objects.filter(pk=revision.pk).exists()


def test_deferred_load_of_a_revision_does_not_recurse(make_company):
    """Хондани `is_immutable`-и deferred як пурсиши оддӣ аст, на ҳалқа."""
    from apps.construction.models_document import ConstructionDocumentRevision

    company, _owner, _ = make_company("Акме", slug="acme-deferred")
    revision = _ref_construction(company, _file(company, status=FileObject.Status.READY))

    lean = ConstructionDocumentRevision.objects.only("id").get(pk=revision.pk)
    assert "is_immutable" in lean.get_deferred_fields()
    assert lean.is_immutable is False


def test_issued_revision_stays_immutable_after_the_fix(make_company):
    """Гузариши `True -> False` ҳамоно манъ аст — ислоҳ муҳофизатро суст накард."""
    from apps.construction.models_document import ConstructionDocumentRevision

    company, _owner, _ = make_company("Акме", slug="acme-immutable")
    revision = _ref_construction(company, _file(company, status=FileObject.Status.READY))

    # ЯГОНА гузариши иҷозатдодашуда: `False -> True` (лаҳзаи `issue`).
    revision.is_immutable = True
    revision.save(update_fields=["is_immutable"])

    reloaded = ConstructionDocumentRevision.objects.get(pk=revision.pk)
    reloaded.notes = "кӯшиши таҳрир"
    with pytest.raises(DjangoValidationError):
        reloaded.save(update_fields=["notes"])


def test_immutability_holds_even_for_a_deferred_instance(make_company):
    """Сатри бо `.only()` боршуда низ муҳофизат мешавад.

    Ин маҳз он ҷоест, ки ислоҳи содда («агар deferred бошад, санҷиш накун»)
    муҳофизатро хомӯшона мекушт: `_loaded_is_immutable=None` маънои
    «номаълум» дорад ва `save()` қиматро аз база мегирад.
    """
    from apps.construction.models_document import ConstructionDocumentRevision

    company, _owner, _ = make_company("Акме", slug="acme-deferred-guard")
    revision = _ref_construction(company, _file(company, status=FileObject.Status.READY))
    revision.is_immutable = True
    revision.save(update_fields=["is_immutable"])

    lean = ConstructionDocumentRevision.objects.only("id", "notes").get(pk=revision.pk)
    lean.notes = "кӯшиши таҳрири deferred"
    with pytest.raises(DjangoValidationError):
        lean.save(update_fields=["notes"])


# =============================================================================
# G) Васли Celery — навбат ва beat
# =============================================================================
def test_beat_schedules_both_file_tasks_on_their_queue():
    """Beat бояд ба ҳар ду task ишора кунад ва навбати ошкор диҳад."""
    from config.celery import app

    routed = {
        entry["task"]: (entry.get("options") or {}).get("queue")
        for entry in app.conf.beat_schedule.values()
    }
    assert routed.get("apps.files.tasks.cleanup_pending_uploads") == "maintenance"
    assert routed.get("apps.files.tasks.purge_deleted_files") == "files"


def test_file_tasks_declare_their_queue_on_the_task_itself():
    """Навбат дар худи task эълон шавад, вагарна он ба `default` меафтад."""
    assert cleanup_pending_uploads.queue == "maintenance"
    assert purge_deleted_files.queue == "files"
