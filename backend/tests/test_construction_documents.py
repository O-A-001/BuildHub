"""Phase 5.8 — ҳуҷҷатҳо ва нақшаҳои сохтмон.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад, то он бе огоҳӣ гум нашавад:
чаро ревизияи БАРОВАРДАШУДА ҳеҷ гоҳ overwrite намешавад, чаро такрори коди
ревизия 409 медиҳад (на сатри дуюм), чаро корбари ширкати дигар 404 мегирад (на
403), чаро ҳар боркашӣ сатри audit мегузорад, чаро `object_key`-и хом ба ҷавоб
намебарояд ва чаро ҳуҷҷати махфӣ барои корбари беиҷозат УМУМАН вуҷуд надорад.

**Дар бораи URL.** Ин маҷмӯа URLconf-и ХУСУСӢ НАДОРАД ва ҳеҷ гоҳ набояд дошта
бошад. Ҳар суроға тавассути `django.urls.reverse` аз реестри ВОҚЕИИ
`apps/construction/urls.py` гирифта мешавад.

Сабаб таърихист: URLconf-и маҳаллӣ роҳҳои production-ро иваз мекард ва тестҳо
сабз буданд, дар ҳоле ки `GET /api/v1/construction/projects/<uuid>/wbs/` дар
production `AttributeError: … has no attribute 'list'` медод — зеро дар
`urls.py`-и воқеӣ action-и ДИГАР васл шуда буд. Бо `reverse` ҳар тағйири ном ё
роҳ ҳамин ҷо фавран сурх мешавад, на дар браузери корбар.

**Дар бораи ҷадвалҳо.** Migration-и Phase 5 ягона аст ва онро оркестратор
месозад (`makemigrations` барои агентҳо манъ). То он вақт fixture-и
`_document_tables` ҷадвалҳои ин домейнро тавассути `schema_editor` месозад.
Пас аз пайдо шудани migration fixture худ ба худ ба no-op табдил меёбад
(ҷадвалҳо аллакай ҳастанд) — ҳеҷ чиз хориҷ кардан лозим нест.
"""

from __future__ import annotations

import json
import uuid

import pytest
from django.db import IntegrityError, connections
from django.db.models.signals import post_migrate
from django.dispatch import receiver
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.audit.models import AuditEvent
from apps.authentication import services as auth_services
from apps.common import exceptions as err
from apps.construction import events as construction_events
from apps.construction import services_document as services
from apps.construction.models import (
    ConstructionLocation,
    ConstructionRoleAssignment,
    ConstructionStatusHistory,
)
from apps.construction.models_document import (
    ConstructionDocument,
    ConstructionDocumentApproval,
    ConstructionDocumentDistribution,
    ConstructionDocumentRevision,
    DocumentApprovalDecision,
    DocumentConfidentiality,
    DocumentStatus,
    DocumentTransmittal,
    DocumentType,
    TransmittalStatus,
)
from apps.files.models import FileObject
from apps.memberships.models import Membership
from apps.notifications.models import Notification
from apps.permissions.services import assign_role, create_default_scope
from apps.procurement.models_foundation import ProcurementSettings
from apps.projects.models import Project

pytestmark = pytest.mark.django_db

# --- Суроғаҳо аз реестри ВОҚЕӢ (ниг. docstring-и модул) ----------------------
DOCUMENTS_URL = reverse("construction-document-list")
TRANSMITTALS_URL = reverse("construction-transmittal-list")


def _doc(document_id, action: str | None = None, **kwargs) -> str:
    """Суроғаи ҳуҷҷат аз router-и воқеӣ; `action` — номи роҳ (бо дефис)."""
    name = "construction-document-detail" if action is None else f"construction-document-{action}"
    return reverse(name, kwargs={"pk": str(document_id), **kwargs})


def _tr(transmittal_id, action: str | None = None, **kwargs) -> str:
    """Ҳамон чиз барои transmittal."""
    name = (
        "construction-transmittal-detail"
        if action is None
        else f"construction-transmittal-{action}"
    )
    return reverse(name, kwargs={"pk": str(transmittal_id), **kwargs})


#: Checksum-ҳои намунавии hex (дарозии md5) — формати дуруст.
CHECKSUM = "d41d8cd98f00b204e9800998ecf8427e"
CHECKSUM_OTHER = "9e107d9d372bb6826bd81d3542a419d6"

#: Моделҳои ин домен — барои сохтани ҷадвалҳо то migration-и оркестратор.
_DOCUMENT_MODELS = (
    ConstructionDocument,
    ConstructionDocumentRevision,
    DocumentTransmittal,
    ConstructionDocumentDistribution,
    ConstructionDocumentApproval,
)

_SEQ = {"project": 0, "document": 0, "transmittal": 0, "approver": 0}


@receiver(post_migrate)
def _ensure_document_tables(sender, using: str | None = None, **kwargs) -> None:
    """Ҷадвалҳои домени ҳуҷҷатро месозад, агар migration ҳанӯз набошад.

    Маҳз `post_migrate` (на fixture) лозим аст: Django пас аз migrate ҳолати
    базаро serialize мекунад ва барои ҲАР модели сабтшуда `SELECT` мезанад.
    Fixture дертар кор мекунад — бинобар ин ҷадвалҳо бояд маҳз дар ҳамин
    лаҳза, дар байни `migrate` ва serialize, пайдо шаванд.

    Пас аз пайдо шудани migration-и ягонаи оркестратор ин receiver худ ба худ
    ба no-op табдил меёбад (ҷадвалҳо аллакай ҳастанд).
    """
    if getattr(sender, "label", None) != "construction":
        return
    connection = connections[using or "default"]
    existing = set(connection.introspection.table_names())
    missing = [model for model in _DOCUMENT_MODELS if model._meta.db_table not in existing]
    if not missing:
        return
    with connection.schema_editor() as editor:
        for model in missing:
            editor.create_model(model)


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role: str) -> Membership:
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _project(company, name: str | None = None) -> Project:
    _SEQ["project"] += 1
    tag = name or f"P{_SEQ['project']}"
    project = Project.objects.create(company=company, name=tag, code=tag)
    _assign_existing_members(company, project)
    return project


def _assign_existing_members(company, project) -> None:
    """Ҳар узви МАВҶУДАи ширкатро ба лоиҳаи нав таъин мекунад.

    *** ЧАРО ***
    Аз лаҳзаи ба кор даромадани доираи ЛОИҲА
    (``authz.project_scope_ids``) корбари бе ``project.view_all`` ва бе
    ``ConstructionRoleAssignment`` доираи ``()`` мегирад — яъне ҲАР ҳуҷҷат
    барояш 404 мешавад.

    Тестҳои ин файл дар бораи МАХФИЯТ ва ИҶОЗАТанд («оё
    ``document_controller`` ҳуҷҷати ``confidential``-ро мебинад?»). Агар
    доира онҳоро пеш аз он гейт рад кунад, тест ҳамоно сабз мемонад, вале
    дигар ҳеҷ чизро исбот намекунад — 404-и «доира» аз 404-и «махфият» фарқ
    намекунад. Таъинот маҳз ин омехташавиро бармедорад: доира кушода мешавад
    ва ҳар 404-и боқимонда воқеан аз филтри махфият меояд.

    Тартиб муҳим аст — тестҳо аввал узвҳоро месозанд, баъд лоиҳаро, бинобар
    ин таъинот маҳз дар ``_project`` ҷойгир аст.
    """
    for membership in Membership.objects.filter(company=company).select_related("user"):
        ConstructionRoleAssignment.objects.get_or_create(
            company=company,
            project=project,
            user=membership.user,
            role=ConstructionRoleAssignment.Role.ENGINEER,
        )


def _zone(company, project, zone=ConstructionLocation.Zone.FOUNDATION) -> ConstructionLocation:
    return ConstructionLocation.objects.create(
        company=company,
        project=project,
        kind=ConstructionLocation.Kind.ZONE,
        zone=zone,
        label=f"{project.code}/{zone}",
    )


def _error(response) -> dict:
    return response.json()["error"]


def _document_number() -> str:
    _SEQ["document"] += 1
    return f"DR-{_SEQ['document']:04d}"


def _transmittal_number() -> str:
    _SEQ["transmittal"] += 1
    return f"TR-{_SEQ['transmittal']:04d}"


def _create_document(client, project, **extra):
    body = {
        "project": str(project.pk),
        "document_number": extra.pop("document_number", _document_number()),
        "title": extra.pop("title", "Нақшаи ошёнаи якум"),
        "doc_type": extra.pop("doc_type", DocumentType.DRAWING),
        **extra,
    }
    return client.post(DOCUMENTS_URL, body, format="json")


def _add_revision(client, document_id: str, version: int, **extra):
    body = {
        "expected_version": version,
        "revision_code": extra.pop("revision_code", "A"),
        "filename": extra.pop("filename", "plan.pdf"),
        "content_type": extra.pop("content_type", "application/pdf"),
        "size": extra.pop("size", 2048),
        "checksum": extra.pop("checksum", CHECKSUM),
        **extra,
    }
    return client.post(_doc(document_id, "revisions"), body, format="json")


def _reload(document_id: str) -> ConstructionDocument:
    return ConstructionDocument.objects.get(pk=document_id)


def _ready_document(client, project, **extra) -> tuple[str, str]:
    """Ҳуҷҷат бо ревизияи БОРКУНИШУДА — нуқтаи оғози аксари санарияҳо."""
    created = _create_document(client, project, **extra)
    assert created.status_code == 201, created.json()
    document_id = created.json()["id"]
    revision = _add_revision(client, document_id, created.json()["row_version"])
    assert revision.status_code == 201, revision.json()
    revision_id = revision.json()["revision"]["id"]
    version = _reload(document_id).row_version
    completed = client.post(
        _doc(document_id, "complete-revision", revision_id=revision_id),
        {"expected_version": version, "checksum": CHECKSUM},
        format="json",
    )
    assert completed.status_code == 200, completed.json()
    return document_id, revision_id


def _approver(company, role: str = "director") -> tuple[User, APIClient]:
    """Тасдиқкунандаи ҶУДО аз муаллиф — корбар + клиенти аутентификатсияшуда.

    Fixture-и `make_user`/`auth_client` дар дохили ёридиҳандаҳо дастрас нест
    (онҳо аргументи тест мебошанд), бинобар ин корбар ва токен маҳз ҳамин ҷо
    сохта мешаванд — айнан ҳамон коре, ки `tests/conftest.py` мекунад.
    """
    _SEQ["approver"] += 1
    user = User.objects.create_user(
        email=f"doc-approver{_SEQ['approver']}@example.com", password="Str0ng-Passw0rd!"
    )
    _member(company, user, role)
    client = APIClient()
    access, _refresh, _session = auth_services.issue_tokens(user, company=company)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
    client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
    return user, client


def _approved_document(client, project, company, **extra) -> tuple[str, str]:
    """Ҳуҷҷати ТАСДИҚШУДА — тасдиқкунанда ҲАТМАН корбари ДИГАР аст.

    Пеш аз W0-B ин ёридиҳанда даъватгарро ҳам муаллиф, ҳам тасдиқкунанда
    мекард. Ҳоло дарвозаи ягонаи худ-тасдиқ (`apps.common.approvals`) онро
    422 мекунад, бинобар ин ёридиҳанда тасдиқкунандаи алоҳида месозад —
    ҳамон чизе, ки ҷараёни воқеӣ талаб мекунад.
    """
    document_id, revision_id = _ready_document(client, project, **extra)
    approver, approver_client = _approver(company)
    version = _reload(document_id).row_version
    submitted = client.post(
        _doc(document_id, "submit-review"),
        {"expected_version": version, "approver_ids": [str(approver.pk)]},
        format="json",
    )
    assert submitted.status_code == 200, submitted.json()
    approved = approver_client.post(
        _doc(document_id, "approve"),
        {"expected_version": submitted.json()["row_version"]},
        format="json",
    )
    assert approved.status_code == 200, approved.json()
    return document_id, revision_id


# =============================================================================
# A) Функсияҳои тоза — санҷиши файл, checksum ва матритса (бе база)
# =============================================================================
def test_sanitize_filename_strips_path_components():
    """`../` ва роҳи Windows ном намешаванд — танҳо ҷузъи охирин мемонад."""
    assert services.sanitize_filename("../../etc/passwd") == "passwd"
    assert services.sanitize_filename(r"C:\\plans\\rev-a.pdf") == "rev-a.pdf"


def test_sanitize_filename_rejects_empty_name():
    """Номи танҳо аз нуқта иборат ном нест — рад, на сатри холии хомӯшона."""
    with pytest.raises(err.ValidationError):
        services.sanitize_filename("...")


def test_sanitize_filename_truncates_and_keeps_extension():
    """Номи дароз бурида мешавад, вале extension бояд намирад."""
    name = services.sanitize_filename("a" * 400 + ".pdf")
    assert len(name) == services.MAX_FILENAME_LENGTH
    assert name.endswith(".pdf")


def test_validate_checksum_is_mandatory():
    """Checksum ихтиёрӣ НЕСТ — бе он «ҳамон файл?» ҷавоб надорад."""
    with pytest.raises(err.ValidationError) as excinfo:
        services.validate_checksum("")
    assert excinfo.value.details["field"] == "checksum"


def test_validate_checksum_rejects_non_hex():
    """Формати ғайри-hex рад мешавад, на «тоза» карда шавад."""
    with pytest.raises(err.ValidationError):
        services.validate_checksum("zz" * 16)


def test_validate_checksum_normalizes_case():
    """Checksum ҳамеша хурд нигоҳ дошта мешавад — муқоиса бояд устувор бошад."""
    assert services.validate_checksum(CHECKSUM.upper()) == CHECKSUM


def test_validate_revision_code_normalizes_and_rejects_unsafe():
    """Коди ревизия калон мешавад; аломати хатарнок рад мешавад."""
    assert services.validate_revision_code(" c-03.1 ") == "C-03.1"
    with pytest.raises(err.ValidationError):
        services.validate_revision_code("../a")


def test_validate_file_meta_rejects_content_type_outside_allowlist():
    """MIME берун аз allowlist → 415, на қабули хомӯшона."""
    with pytest.raises(err.AppError) as excinfo:
        services.validate_file_meta(
            doc_type=DocumentType.REPORT,
            filename="virus.exe",
            content_type="application/x-msdownload",
            size=10,
        )
    assert excinfo.value.http_status == 415
    assert excinfo.value.code == "file_type_not_allowed"


def test_validate_file_meta_rejects_extension_spoofing():
    """MIME рост, extension дурӯғ → 415: ҳарду бояд мувофиқ бошанд."""
    with pytest.raises(err.AppError) as excinfo:
        services.validate_file_meta(
            doc_type=DocumentType.REPORT,
            filename="plan.exe",
            content_type="application/pdf",
            size=10,
        )
    assert excinfo.value.http_status == 415
    assert excinfo.value.details["extension"] == ".exe"


def test_drawing_rejects_office_formats():
    """Нақша танҳо PDF/расм: `.docx` дар майдон дар ҳар компютер дигар хел аст."""
    with pytest.raises(err.AppError) as excinfo:
        services.validate_file_meta(
            doc_type=DocumentType.DRAWING,
            filename="plan.docx",
            content_type=(
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            ),
            size=10,
        )
    assert excinfo.value.http_status == 415
    # Ҳамон файл барои ҳисобот иҷозат аст — маҳдудият ба навъи ҳуҷҷат вобаста аст.
    assert services.validate_file_meta(
        doc_type=DocumentType.REPORT,
        filename="plan.docx",
        content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        size=10,
    )[1].endswith("wordprocessingml.document")


def test_validate_file_meta_rejects_oversized_file(settings):
    """Андозаи аз ҳад калон → 413 бо ҳадди возеҳ."""
    settings.FILE_MAX_UPLOAD_BYTES = 1024
    with pytest.raises(err.AppError) as excinfo:
        services.validate_file_meta(
            doc_type=DocumentType.REPORT,
            filename="plan.pdf",
            content_type="application/pdf",
            size=2048,
        )
    assert excinfo.value.http_status == 413
    assert excinfo.value.details["max_bytes"] == 1024


def test_transition_matrix_is_closed_and_terminal_at_archive():
    """Ҳар ҳолат дар матритса ҳаст ва `archived` роҳи баромад надорад."""
    assert set(services.ALLOWED_TRANSITIONS) == set(DocumentStatus.values)
    assert services.allowed_transitions(DocumentStatus.ARCHIVED) == []
    assert DocumentStatus.ISSUED in services.allowed_transitions(DocumentStatus.APPROVED)
    assert DocumentStatus.ISSUED not in services.allowed_transitions(DocumentStatus.DRAFT)


# =============================================================================
# B) Сохтан ва навсозии ҳуҷҷат
# =============================================================================
def test_create_document_starts_in_draft_with_history(make_company, auth_client):
    """Ҳуҷҷати нав ҳамеша `draft` аст ва сатри таърих мегирад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)

    resp = _create_document(client, project)

    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["status"] == DocumentStatus.DRAFT
    assert body["current_revision"] is None
    assert body["author"] == str(owner.pk)
    history = ConstructionStatusHistory.objects.filter(
        entity_type=services.ENTITY, entity_id=body["id"]
    )
    assert history.count() == 1
    assert history.first().to_status == DocumentStatus.DRAFT


def test_create_document_rejects_status_from_payload(make_company, auth_client):
    """`status`-и payload сарфи назар мешавад — ҳолат амал аст, на майдон."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)

    resp = _create_document(client, project, status=DocumentStatus.ISSUED)

    assert resp.status_code == 201
    assert resp.json()["status"] == DocumentStatus.DRAFT


def test_duplicate_document_number_in_project_is_conflict(make_company, auth_client):
    """Рақами такрорӣ дар як лоиҳа → 409, на сатри дуюми ноаён."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    assert _create_document(client, project, document_number="DR-1").status_code == 201

    resp = _create_document(client, project, document_number="dr-1")

    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "duplicate_document_number"


def test_same_number_in_another_project_is_allowed(make_company, auth_client):
    """Ягонагӣ дар доираи ЛОИҲА аст — ду лоиҳа рақами якхела дошта метавонанд."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    first, second = _project(company), _project(company)
    assert _create_document(client, first, document_number="DR-9").status_code == 201

    resp = _create_document(client, second, document_number="DR-9")

    assert resp.status_code == 201


def test_create_document_with_foreign_project_is_404(make_company, auth_client):
    """Лоиҳаи ширкати дигар → 404: мавҷудияти он ошкор намешавад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    client = auth_client(owner_a, company_a)
    foreign = _project(company_b)

    resp = _create_document(client, foreign)

    assert resp.status_code == 404
    assert _error(resp)["code"] == "construction_wrong_tenant"


def test_location_from_another_project_is_rejected(make_company, auth_client):
    """Ҷойгиршавии лоиҳаи дигар → `construction_location_invalid` (422)."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project, other = _project(company), _project(company)
    location = _zone(company, other)

    resp = _create_document(client, project, location=str(location.pk))

    assert resp.status_code == 422
    assert _error(resp)["code"] == "construction_location_invalid"


def test_patch_updates_metadata_and_bumps_version(make_company, auth_client):
    """PATCH метаданнаро иваз мекунад ва `row_version`-ро як қадам мебарад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = client.patch(
        _doc(created["id"]),
        {"expected_version": created["row_version"], "title": "Нақшаи ислоҳшуда"},
        format="json",
    )

    assert resp.status_code == 200
    assert resp.json()["title"] == "Нақшаи ислоҳшуда"
    assert resp.json()["row_version"] == created["row_version"] + 1


def test_patch_with_stale_version_is_conflict(make_company, auth_client):
    """`expected_version`-и кӯҳна → 409 `stale_version`, на навишти хомӯшона."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = client.patch(
        _doc(created["id"]),
        {"expected_version": created["row_version"] + 5, "title": "X"},
        format="json",
    )

    assert resp.status_code == 409
    assert _error(resp)["code"] == "stale_version"


def test_patch_without_expected_version_is_rejected(make_company, auth_client):
    """Version ҳатмист — вагарна қулфи оптимистӣ умуман кор намекард."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = client.patch(_doc(created["id"]), {"title": "X"}, format="json")

    assert resp.status_code == 400
    assert _error(resp)["code"] == "expected_version_required"


def test_delete_is_not_allowed(make_company, auth_client):
    """Ҳуҷҷат ҳазф намешавад — танҳо `archive`; DELETE 405 медиҳад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = client.delete(_doc(created["id"]))

    assert resp.status_code == 405


# =============================================================================
# C) Ревизияҳо — боркунӣ, ягонагӣ ва тағйирнопазирӣ
# =============================================================================
def test_add_revision_returns_presigned_upload(make_company, auth_client):
    """Ревизия сатр + presigned PUT медиҳад; файл PRIVATE ва `pending` аст."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = _add_revision(client, created["id"], created["row_version"])

    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["upload"]["method"] == "PUT"
    assert body["revision"]["revision_code"] == "A"
    assert body["revision"]["checksum"] == CHECKSUM
    assert body["revision"]["is_immutable"] is False
    revision = ConstructionDocumentRevision.objects.get(pk=body["revision"]["id"])
    assert revision.file.is_private is True
    assert revision.file.status == FileObject.Status.PENDING


def test_duplicate_revision_code_is_document_revision_conflict(make_company, auth_client):
    """Такрори коди ревизия → `document_revision_conflict` (409)."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()
    assert _add_revision(client, created["id"], created["row_version"]).status_code == 201
    version = _reload(created["id"]).row_version

    resp = _add_revision(client, created["id"], version, revision_code="a")

    assert resp.status_code == 409
    assert _error(resp)["code"] == "document_revision_conflict"


def test_revision_rejects_disallowed_mime_over_api(make_company, auth_client):
    """MIME-и манъшуда дар қубури HTTP низ 415 мегирад, на 500."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = _add_revision(
        client,
        created["id"],
        created["row_version"],
        filename="plan.exe",
        content_type="application/x-msdownload",
    )

    assert resp.status_code == 415
    assert _error(resp)["code"] == "file_type_not_allowed"


def test_revision_requires_checksum(make_company, auth_client):
    """Бе checksum ревизия сохта намешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = _add_revision(client, created["id"], created["row_version"], checksum="")

    assert resp.status_code == 400


def test_complete_revision_makes_it_current(make_company, auth_client):
    """Баъди `complete` файл `ready` ва ревизия `current` мешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_id = _ready_document(client, project)

    document = _reload(document_id)
    assert str(document.current_revision_id) == revision_id
    assert document.current_revision.file.status == FileObject.Status.READY


def test_complete_revision_rejects_mismatched_checksum(make_company, auth_client):
    """Checksum-и дигар → 409: як файл ду checksum дошта наметавонад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()
    revision = _add_revision(client, created["id"], created["row_version"]).json()
    version = _reload(created["id"]).row_version

    resp = client.post(
        _doc(created["id"], "complete-revision", revision_id=revision["revision"]["id"]),
        {"expected_version": version, "checksum": CHECKSUM_OTHER},
        format="json",
    )

    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "checksum_mismatch"


def test_complete_revision_is_idempotent(make_company, auth_client):
    """Такрори `complete` хато намедиҳад ва ҳолати файлро вайрон намекунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_id = _ready_document(client, project)
    version = _reload(document_id).row_version

    resp = client.post(
        _doc(document_id, "complete-revision", revision_id=revision_id),
        {"expected_version": version},
        format="json",
    )

    assert resp.status_code == 200
    assert _reload(document_id).current_revision.file.status == FileObject.Status.READY


def test_new_revision_resets_document_to_draft(make_company, auth_client):
    """Ревизияи нав тасдиқи ревизияи кӯҳнаро БЕКОР мекунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _approved_document(client, project, company)
    assert _reload(document_id).status == DocumentStatus.APPROVED

    resp = _add_revision(client, document_id, _reload(document_id).row_version, revision_code="B")

    assert resp.status_code == 201
    assert _reload(document_id).status == DocumentStatus.DRAFT


def test_revision_list_is_scoped_to_document(make_company, auth_client):
    """GET `revisions/` танҳо ревизияҳои ҲАМИН ҳуҷҷатро медиҳад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    first, _rev = _ready_document(client, project)
    second, _rev2 = _ready_document(client, project)

    resp = client.get(_doc(first, "revisions"))

    assert resp.status_code == 200
    assert [row["document"] for row in resp.json()] == [first]
    assert second not in [row["document"] for row in resp.json()]


# =============================================================================
# D) Ҷараёни тасдиқ ва барорад
# =============================================================================
def test_submit_review_creates_pending_approvals_and_notifies(
    make_company, auth_client, make_user, django_capture_on_commit_callbacks
):
    """Фиристодан ба баррасӣ сатрҳои интизорӣ ва огоҳиномаи дохилӣ месозад.

    Огоҳинома аз қубури рӯйдод меояд — ин ягона механизми ин гузариш аст (ниг.
    шарҳи ``submit_review``). Қубур дар ``transaction.on_commit`` аст, бинобар
    ин ``django_capture_on_commit_callbacks(execute=True)`` ҲАТМӢ мебошад:
    вагарна тест «огоҳинома нест» мегуфт, дар ҳоле ки дар маҳсулот ҳаст.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    reviewer = make_user()
    # Нақш маҳз `director` аст, зеро тасдиқкунанда бояд `construction.approve`
    # дошта бошад (ниг. `test_submit_review_rejects_approver_without_permission`):
    # муҳандис ҳамчун тасдиқкунанда ҳуҷҷатро дар `under_review` банд мемонд.
    _member(company, reviewer, "director")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_id = _ready_document(client, project)
    version = _reload(document_id).row_version

    with django_capture_on_commit_callbacks(execute=True):
        resp = client.post(
            _doc(document_id, "submit-review"),
            {"expected_version": version, "approver_ids": [str(reviewer.pk)]},
            format="json",
        )

    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == DocumentStatus.UNDER_REVIEW
    rows = ConstructionDocumentApproval.objects.filter(revision_id=revision_id)
    assert rows.count() == 1
    assert rows.first().decision == DocumentApprovalDecision.PENDING
    assert Notification.objects.filter(
        recipient=reviewer, type=construction_events.DOCUMENT_REVIEW_REQUESTED
    ).exists()


def test_submit_review_notifies_each_approver_exactly_once(
    make_company, auth_client, make_user, django_capture_on_commit_callbacks
):
    """ЯК фиристодан → ба ҳар тасдиқкунанда ДАҚИҚАН ЯК огоҳинома.

    Ин тест камбудии зиндаи QA-ро мебандад: `submit_review` ду роҳи мустақилро
    якбора медавонд — `notifications.notify(...)`-и мустақим ва қубури рӯйдод
    (`emit_document`). Тасдиқкунандаи аввал ҳамзамон `reviewer` мешавад, яъне
    дар ҳарду рӯйхат буд ва ДУ сатри огоҳинома (ва ДУ мактуб) мегирифт.
    `dedupe_key` кӯмак намекард, зеро навъҳо фарқ мекарданд
    (`construction.document_review_requested` ва `construction.document.review_requested`).

    `transaction.on_commit` дар тести транзаксионӣ худ аз худ намедавад,
    бинобар ин қубур бо `django_capture_on_commit_callbacks(execute=True)`
    маҷбуран иҷро мешавад — вагарна тест роҳи ДУЮМро тамоман намедид ва
    ҳамеша сабз мемонд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    first, second = make_user(), make_user()
    _member(company, first, "director")
    _member(company, second, "director")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    version = _reload(document_id).row_version

    with django_capture_on_commit_callbacks(execute=True):
        resp = client.post(
            _doc(document_id, "submit-review"),
            {
                "expected_version": version,
                "approver_ids": [str(first.pk), str(second.pk)],
            },
            format="json",
        )

    assert resp.status_code == 200, resp.json()
    for approver in (first, second):
        rows = Notification.objects.filter(recipient=approver, company=company)
        assert rows.count() == 1, [(row.type, row.title) for row in rows]
    # Ва иҷрокунанда огоҳиномаи амали ХУДРО намегирад.
    assert Notification.objects.filter(recipient=owner, company=company).count() == 0


def test_submit_review_requires_current_revision(make_company, auth_client):
    """Бе ревизия баррасӣ маъно надорад — 400 бо сабаби возеҳ."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = client.post(
        _doc(created["id"], "submit-review"),
        {"expected_version": created["row_version"], "approver_ids": [str(owner.pk)]},
        format="json",
    )

    assert resp.status_code == 400
    assert _error(resp)["details"]["reason"] == "revision_required"


def test_submit_review_rejects_recipient_from_another_company(make_company, auth_client, make_user):
    """Тасдиқкунандаи ширкати дигар → 404, на огоҳиномаи байнитенантӣ."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user()
    _member(company_b, outsider, "engineer")
    client = auth_client(owner_a, company_a)
    project = _project(company_a)
    document_id, _revision_id = _ready_document(client, project)

    resp = client.post(
        _doc(document_id, "submit-review"),
        {
            "expected_version": _reload(document_id).row_version,
            "approver_ids": [str(outsider.pk)],
        },
        format="json",
    )

    assert resp.status_code == 404
    assert _error(resp)["code"] == "construction_wrong_tenant"


def test_approve_by_non_listed_user_is_denied(make_company, auth_client, make_user):
    """Касе, ки дар рӯйхати тасдиқкунандагон нест, қарор гузошта наметавонад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    stranger = make_user()
    _member(company, stranger, "director")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    version = _reload(document_id).row_version
    client.post(
        _doc(document_id, "submit-review"),
        {"expected_version": version, "approver_ids": [str(owner.pk)]},
        format="json",
    )

    other_client = auth_client(stranger, company)
    resp = other_client.post(
        _doc(document_id, "approve"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert resp.status_code == 403
    assert _error(resp)["details"]["reason"] == "not_an_approver"


def test_document_is_approved_only_after_every_approver_decides(
    make_company, auth_client, make_user
):
    """Як имзо кофӣ нест — ҳуҷҷат баъди қарори ҲАМА тасдиқ мешавад.

    ҲАРДУ тасдиқкунанда аз муаллиф ҷудоянд: пеш аз W0-B муаллиф худаш яке аз
    имзогузорон буд ва тест ҳамон холигоҳро «дуруст» мешумурд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    first_user = make_user()
    second = make_user()
    for user in (first_user, second):
        _member(company, user, "director")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    client.post(
        _doc(document_id, "submit-review"),
        {
            "expected_version": _reload(document_id).row_version,
            "approver_ids": [str(first_user.pk), str(second.pk)],
        },
        format="json",
    )

    first = auth_client(first_user, company).post(
        _doc(document_id, "approve"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )
    assert first.status_code == 200
    assert first.json()["status"] == DocumentStatus.UNDER_REVIEW

    second_client = auth_client(second, company)
    final = second_client.post(
        _doc(document_id, "approve"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert final.json()["status"] == DocumentStatus.APPROVED


def test_reject_requires_reason_and_moves_to_rejected(make_company, auth_client):
    """Рад бе сабаб қабул намешавад; бо сабаб ҳолат `rejected` мешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    # Радкунанда аз муаллиф ҷудост — рад ҳамон ҚАРОР аст ва ҳамон дарвозаи
    # худ-тасдиқро дорад (ниг. `_decide`).
    reviewer, reviewer_client = _approver(company)
    client.post(
        _doc(document_id, "submit-review"),
        {
            "expected_version": _reload(document_id).row_version,
            "approver_ids": [str(reviewer.pk)],
        },
        format="json",
    )

    blank = reviewer_client.post(
        _doc(document_id, "reject"),
        {"expected_version": _reload(document_id).row_version, "reason": ""},
        format="json",
    )
    assert blank.status_code == 400

    resp = reviewer_client.post(
        _doc(document_id, "reject"),
        {"expected_version": _reload(document_id).row_version, "reason": "Андозаҳо нодурустанд"},
        format="json",
    )

    assert resp.json()["status"] == DocumentStatus.REJECTED


# =============================================================================
# D2) W0-B — дарвозаи ХУД-ТАСДИҚ ва идемпотентии қарор
# =============================================================================
#
# Дарвоза ҳамон дарвозаи муҳаррики марказист
# (`procurement.services_approvals.ensure_decision_guards`), бинобар ин тестҳо
# КОДИ ХАТОРО месанҷанд, на матнро: `business_rule_violation` (422) бо
# `details.reason == "self_approval_forbidden"`. Агар ин ҷараён рӯзе коди худро
# гирад, UI барои як ҳодиса ду паёми гуногун медид.
_SELF_APPROVAL_REASON = "self_approval_forbidden"


def _submit_to(client, document_id: str, approver_user) -> None:
    resp = client.post(
        _doc(document_id, "submit-review"),
        {
            "expected_version": _reload(document_id).row_version,
            "approver_ids": [str(approver_user.pk)],
        },
        format="json",
    )
    assert resp.status_code == 200, resp.json()


def test_author_cannot_approve_own_document_even_when_listed(make_company, auth_client):
    """Худро ба рӯйхати тасдиқкунандагон даровардан дарвозаро намекушояд."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_id = _ready_document(client, project)
    _submit_to(client, document_id, owner)

    resp = client.post(
        _doc(document_id, "approve"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert resp.status_code == 422, resp.json()
    assert _error(resp)["code"] == "business_rule_violation"
    assert _error(resp)["details"]["reason"] == _SELF_APPROVAL_REASON
    # Ҳолат НАҶУНБИД ва сатри қарор интизорӣ монд.
    assert _reload(document_id).status == DocumentStatus.UNDER_REVIEW
    row = ConstructionDocumentApproval.objects.get(revision_id=revision_id, approver=owner)
    assert row.decision == DocumentApprovalDecision.PENDING


def test_author_cannot_reject_own_document(make_company, auth_client):
    """Рад низ ҚАРОР аст — ҳамон дарвоза, ҳамон код."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    _submit_to(client, document_id, owner)

    resp = client.post(
        _doc(document_id, "reject"),
        {"expected_version": _reload(document_id).row_version, "reason": "Худам дидам"},
        format="json",
    )

    assert resp.status_code == 422, resp.json()
    assert _error(resp)["details"]["reason"] == _SELF_APPROVAL_REASON
    assert _reload(document_id).status == DocumentStatus.UNDER_REVIEW


def test_self_approval_allowed_by_explicit_company_setting(make_company, auth_client):
    """Истиснои ОШКОР — ҳамон танзимоти мавҷуда, бе калиди нав."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    ProcurementSettings.objects.create(company=company, self_approval_allowed=True)
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    _submit_to(client, document_id, owner)

    resp = client.post(
        _doc(document_id, "approve"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == DocumentStatus.APPROVED


def test_other_authorised_approver_still_decides(make_company, auth_client):
    """Рафтори кӯҳна нашикастааст: тасдиқкунандаи ҷудо ҳамчунон қарор медиҳад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    approver, approver_client = _approver(company)
    _submit_to(client, document_id, approver)

    resp = approver_client.post(
        _doc(document_id, "approve"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == DocumentStatus.APPROVED


def test_approver_from_another_company_gets_404(make_company, auth_client, make_user):
    """Убури сарҳади tenant ҳатто мавҷудияти ҳуҷҷатро ошкор намекунад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    outsider = make_user()
    _member(company_b, outsider, "director")
    client = auth_client(owner_a, company_a)
    project = _project(company_a)
    document_id, _revision_id = _ready_document(client, project)
    approver, _approver_client = _approver(company_a)
    _submit_to(client, document_id, approver)

    resp = auth_client(outsider, company_b).post(
        _doc(document_id, "approve"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert resp.status_code == 404, resp.json()


def test_repeated_approve_with_same_key_records_one_decision(make_company, auth_client):
    """Дубора пахш кардан ҷавоби ҳамонро бармегардонад, на қарори дуюм."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    approver, approver_client = _approver(company)
    _submit_to(client, document_id, approver)
    body = {"expected_version": _reload(document_id).row_version}

    first = approver_client.post(
        _doc(document_id, "approve"), body, format="json", HTTP_IDEMPOTENCY_KEY="doc-approve-1"
    )
    second = approver_client.post(
        _doc(document_id, "approve"), body, format="json", HTTP_IDEMPOTENCY_KEY="doc-approve-1"
    )

    assert first.status_code == 200, first.json()
    # Бе идемпотентӣ дархости дуюм `stale_version` (409) медод — яъне корбар
    # барои дубора пахш кардан хатои сунъӣ мегирифт.
    assert second.status_code == 200, second.json()
    assert second.json() == first.json()
    history = ConstructionStatusHistory.objects.filter(
        entity_type=services.ENTITY, entity_id=document_id, to_status=DocumentStatus.APPROVED
    )
    assert history.count() == 1


def test_same_key_with_different_body_conflicts(make_company, auth_client):
    """Ҳамон калид + бадани ДИГАР → 409, на навишти дуюми хомӯшона."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    approver, approver_client = _approver(company)
    _submit_to(client, document_id, approver)
    version = _reload(document_id).row_version

    approver_client.post(
        _doc(document_id, "approve"),
        {"expected_version": version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="doc-approve-2",
    )
    resp = approver_client.post(
        _doc(document_id, "approve"),
        {"expected_version": version, "comment": "матни дигар"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="doc-approve-2",
    )

    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "idempotency_key_conflict"


def test_reject_shares_the_decide_scope_with_approve(make_company, auth_client):
    """`approve` ва `reject` як scope доранд — як калид ду қарор намесозад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    approver, approver_client = _approver(company)
    _submit_to(client, document_id, approver)
    version = _reload(document_id).row_version

    approved = approver_client.post(
        _doc(document_id, "approve"),
        {"expected_version": version},
        format="json",
        HTTP_IDEMPOTENCY_KEY="doc-decide-3",
    )
    assert approved.status_code == 200, approved.json()

    resp = approver_client.post(
        _doc(document_id, "reject"),
        {"expected_version": version, "reason": "фикрам дигар шуд"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="doc-decide-3",
    )

    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "idempotency_key_conflict"
    assert _reload(document_id).status == DocumentStatus.APPROVED


def test_decide_without_key_still_works(make_company, auth_client):
    """`required=False`: мизоҷони мавҷуда бе `Idempotency-Key` намешикананд."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)
    approver, approver_client = _approver(company)
    _submit_to(client, document_id, approver)

    resp = approver_client.post(
        _doc(document_id, "approve"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert resp.status_code == 200, resp.json()


def test_issue_requires_approved_document(make_company, auth_client):
    """`issue` аз `draft` → `document_not_approved` (422), на коди умумӣ."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _ready_document(client, project)

    resp = client.post(
        _doc(document_id, "issue"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert resp.status_code == 422
    assert _error(resp)["code"] == "document_not_approved"


def test_issue_freezes_current_revision(make_company, auth_client):
    """Барорад ревизияро ТАҒЙИРНОПАЗИР мекунад ва санаи эътибор мегузорад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_id = _approved_document(client, project, company)

    resp = client.post(
        _doc(document_id, "issue"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == DocumentStatus.ISSUED
    assert resp.json()["effective_date"]
    revision = ConstructionDocumentRevision.objects.get(pk=revision_id)
    assert revision.is_immutable is True
    assert revision.issued_at is not None


def test_issued_revision_row_cannot_be_saved_again(make_company, auth_client):
    """Қабати ОХИРИН: худи модел навиштани ревизияи бароваршударо рад мекунад."""
    from django.core.exceptions import ValidationError as DjangoValidationError

    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_id = _approved_document(client, project, company)
    client.post(
        _doc(document_id, "issue"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    revision = ConstructionDocumentRevision.objects.get(pk=revision_id)
    revision.notes = "ислоҳи ноаён"
    with pytest.raises(DjangoValidationError):
        revision.save(update_fields=["notes"])

    # Ҳатто нест кардани мулоим низ манъ аст — далели ҳуқуқӣ намемирад.
    with pytest.raises(DjangoValidationError):
        revision.soft_delete(by=owner)


def test_issued_document_refuses_new_revision(make_company, auth_client):
    """Ҳуҷҷати бароваршуда ревизияи нав қабул намекунад — роҳи дуруст `supersede`."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _revision_id = _approved_document(client, project, company)
    client.post(
        _doc(document_id, "issue"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    resp = _add_revision(client, document_id, _reload(document_id).row_version, revision_code="B")

    assert resp.status_code == 409
    assert _error(resp)["code"] == "invalid_state_transition"
    assert _error(resp)["details"]["reason"] == "document_not_revisable"


def test_supersede_links_replacement_and_stamps_date(make_company, auth_client):
    """Бекоркунӣ санаро мегузорад ва ба ивазкунанда ишора мекунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    old_id, _rev = _approved_document(client, project, company)
    client.post(
        _doc(old_id, "issue"),
        {"expected_version": _reload(old_id).row_version},
        format="json",
    )
    new_id, _rev2 = _ready_document(client, project)

    resp = client.post(
        _doc(old_id, "supersede"),
        {
            "expected_version": _reload(old_id).row_version,
            "superseded_by": new_id,
            "reason": "Ревизияи нав",
        },
        format="json",
    )

    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == DocumentStatus.SUPERSEDED
    assert resp.json()["superseded_date"]
    assert resp.json()["superseded_by"] == new_id


def test_supersede_by_itself_is_rejected(make_company, auth_client):
    """Ҳуҷҷат худашро иваз карда наметавонад — вагарна занҷир давра мешуд."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _approved_document(client, project, company)
    client.post(
        _doc(document_id, "issue"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    resp = client.post(
        _doc(document_id, "supersede"),
        {"expected_version": _reload(document_id).row_version, "superseded_by": document_id},
        format="json",
    )

    assert resp.status_code == 400
    assert _error(resp)["details"]["reason"] == "self_reference"


def test_supersede_requires_issued_document(make_company, auth_client):
    """Ҳуҷҷати нобароварда бекор карда намешавад — матритса инро мебандад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)

    resp = client.post(
        _doc(document_id, "supersede"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert resp.status_code == 409
    assert _error(resp)["code"] == "invalid_state_transition"
    assert DocumentStatus.SUPERSEDED not in _error(resp)["details"]["allowed"]


def test_archive_hides_document_from_list_but_keeps_detail(make_company, auth_client):
    """Бойгонӣ сатрро аз рӯйхат мебарорад, вале таърихи он хонда мешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = client.post(
        _doc(created["id"], "archive"),
        {"expected_version": created["row_version"], "reason": "Нолозим"},
        format="json",
    )

    assert resp.status_code == 200
    assert resp.json()["status"] == DocumentStatus.ARCHIVED
    assert resp.json()["archived_at"] is not None
    listed = client.get(DOCUMENTS_URL).json()["results"]
    assert created["id"] not in [row["id"] for row in listed]
    assert client.get(_doc(created["id"])).status_code == 200


def test_every_transition_writes_status_history(make_company, auth_client):
    """Ҳар гузариш сатри `ConstructionStatusHistory` мегузорад — бе истисно."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _approved_document(client, project, company)
    client.post(
        _doc(document_id, "issue"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    rows = list(
        ConstructionStatusHistory.objects.filter(
            entity_type=services.ENTITY, entity_id=document_id
        ).order_by("occurred_at")
    )

    assert [row.to_status for row in rows] == [
        DocumentStatus.DRAFT,
        DocumentStatus.UNDER_REVIEW,
        DocumentStatus.APPROVED,
        DocumentStatus.ISSUED,
    ]
    assert all(row.project_id == project.pk for row in rows)


def test_history_endpoint_returns_transitions(make_company, auth_client):
    """`history/` ҳамон сатрҳоро ба клиент медиҳад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)

    resp = client.get(_doc(document_id, "history"))

    assert resp.status_code == 200
    assert resp.json()[0]["to_status"] == DocumentStatus.DRAFT


# =============================================================================
# E) Бехатарӣ: изолятсия, махфият, иҷозат ва боркашӣ
# =============================================================================
def test_foreign_tenant_cannot_see_document(make_company, auth_client):
    """UUID-и ҳуҷҷати ширкати дигар → 404, на 403."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    client_a = auth_client(owner_a, company_a)
    document_id, _rev = _ready_document(client_a, _project(company_a))

    client_b = auth_client(owner_b, company_b)
    detail = client_b.get(_doc(document_id))
    listed = client_b.get(DOCUMENTS_URL)

    assert detail.status_code == 404
    assert listed.json()["results"] == []


def test_foreign_tenant_download_url_is_404(make_company, auth_client):
    """Боркашии корбари бегона 404 мегирад — файл дастнорас мемонад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    client_a = auth_client(owner_a, company_a)
    document_id, revision_id = _ready_document(client_a, _project(company_a))

    client_b = auth_client(owner_b, company_b)
    resp = client_b.get(_doc(document_id, "revision-download-url", revision_id=revision_id))

    assert resp.status_code == 404


def test_revision_of_another_document_is_404(make_company, auth_client):
    """Ревизия берун аз ҳуҷҷати худ дастрас нест — ҳатто дар як ширкат."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    first, _rev = _ready_document(client, project)
    _second, other_revision = _ready_document(client, project)

    resp = client.get(_doc(first, "revision-download-url", revision_id=other_revision))

    assert resp.status_code == 404


def test_download_url_is_short_lived_and_audited(make_company, auth_client, settings):
    """URL мӯҳлати кӯтоҳ дорад ва ҳар боркашӣ сатри audit мегузорад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_id = _ready_document(client, project)

    resp = client.get(_doc(document_id, "revision-download-url", revision_id=revision_id))

    assert resp.status_code == 200, resp.json()
    assert resp.json()["expires_in"] == settings.FILE_SIGNED_URL_TTL
    event = AuditEvent.objects.filter(
        action=f"{services.ENTITY}.revision_downloaded", entity_id=str(revision_id)
    ).first()
    assert event is not None
    assert event.actor_id == owner.pk
    assert event.metadata["document_id"] == document_id


def test_object_key_never_appears_in_responses_or_audit(make_company, auth_client):
    """Роҳи хоми объект на дар ҷавоб, на дар audit — танҳо URL-и имзошуда."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_id = _ready_document(client, project)
    object_key = ConstructionDocumentRevision.objects.get(pk=revision_id).file.object_key

    detail = client.get(_doc(document_id))
    revisions = client.get(_doc(document_id, "revisions"))
    client.get(_doc(document_id, "revision-download-url", revision_id=revision_id))

    assert object_key not in json.dumps(detail.json())
    assert object_key not in json.dumps(revisions.json())
    events = AuditEvent.objects.filter(action__startswith=f"{services.ENTITY}.")
    for event in events:
        payload = json.dumps(
            {
                "old": event.old_values,
                "new": event.new_values,
                "meta": event.metadata,
                "label": event.entity_label,
            }
        )
        assert object_key not in payload


def test_confidential_document_is_invisible_without_permission(
    make_company, auth_client, make_user
):
    """Ҳуҷҷати махфӣ барои корбари беиҷозат УМУМАН вуҷуд надорад (404, на 403)."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    controller = make_user()
    _member(company, controller, "document_controller")
    client = auth_client(owner, company)
    project = _project(company)
    secret = _create_document(
        client, project, confidentiality=DocumentConfidentiality.CONFIDENTIAL
    ).json()
    public = _create_document(
        client, project, confidentiality=DocumentConfidentiality.INTERNAL
    ).json()

    viewer = auth_client(controller, company)
    listed = [row["id"] for row in viewer.get(DOCUMENTS_URL).json()["results"]]

    assert public["id"] in listed
    assert secret["id"] not in listed
    assert viewer.get(_doc(secret["id"])).status_code == 404


def test_restricted_document_needs_manage_permission(make_company, auth_client, make_user):
    """`restricted` иҷозати `construction.manage`-ро талаб мекунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    controller, engineer = make_user(), make_user()
    _member(company, controller, "document_controller")
    _member(company, engineer, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document = _create_document(
        client, project, confidentiality=DocumentConfidentiality.RESTRICTED
    ).json()

    assert auth_client(controller, company).get(_doc(document["id"])).status_code == 404
    assert auth_client(engineer, company).get(_doc(document["id"])).status_code == 200


def test_confidential_download_is_blocked_for_lower_clearance(make_company, auth_client, make_user):
    """Боркашии ҳуҷҷати махфӣ низ 404 медиҳад — на танҳо намоиш маҳдуд аст."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    engineer = make_user()
    _member(company, engineer, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_id = _ready_document(
        client, project, confidentiality=DocumentConfidentiality.CONFIDENTIAL
    )

    resp = auth_client(engineer, company).get(
        _doc(document_id, "revision-download-url", revision_id=revision_id)
    )

    assert resp.status_code == 404


def test_approve_requires_approve_permission(make_company, auth_client, make_user):
    """Муҳандис тасдиқ карда наметавонад — 403 бо `details.required_permission`."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    engineer = make_user()
    _member(company, engineer, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    client.post(
        _doc(document_id, "submit-review"),
        {
            "expected_version": _reload(document_id).row_version,
            "approver_ids": [str(engineer.pk)],
        },
        format="json",
    )

    resp = auth_client(engineer, company).post(
        _doc(document_id, "approve"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )

    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "construction.approve"


def test_archive_requires_archive_permission(make_company, auth_client, make_user):
    """Бойгонӣ иҷозати ҷудогонаи `construction.archive`-ро талаб мекунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    engineer = make_user()
    _member(company, engineer, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = auth_client(engineer, company).post(
        _doc(created["id"], "archive"),
        {"expected_version": created["row_version"]},
        format="json",
    )

    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "construction.archive"


def test_create_requires_manage_permission(make_company, auth_client, make_user):
    """Пудратчии танҳо-хонанда ҳуҷҷат сохта наметавонад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    controller = make_user()
    _member(company, controller, "document_controller")
    project = _project(company)

    resp = _create_document(auth_client(controller, company), project)

    assert resp.status_code == 403
    assert _error(resp)["details"]["required_permission"] == "construction.manage"


def test_read_only_role_can_list_revisions(make_company, auth_client, make_user):
    """Хондани ревизияҳо танҳо `construction.view`-ро мехоҳад, на `manage`."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    controller = make_user()
    _member(company, controller, "document_controller")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)

    resp = auth_client(controller, company).get(_doc(document_id, "revisions"))

    assert resp.status_code == 200
    assert len(resp.json()) == 1


def test_unknown_document_id_is_404(make_company, auth_client):
    """UUID-и вуҷуднадошта ҳамон 404-ро медиҳад, на 500."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)

    assert client.get(_doc(uuid.uuid4())).status_code == 404


# =============================================================================
# F) Transmittal ва тақсимот
# =============================================================================
def _create_transmittal(client, project, documents, recipients, **extra):
    body = {
        "project": str(project.pk),
        "transmittal_number": extra.pop("transmittal_number", _transmittal_number()),
        "subject": extra.pop("subject", "Нақшаҳои блоки A"),
        "document_ids": [str(value) for value in documents],
        "recipient_ids": [str(user.pk) for user in recipients],
        **extra,
    }
    return client.post(TRANSMITTALS_URL, body, format="json")


def test_create_transmittal_builds_distribution_rows(make_company, auth_client, make_user):
    """Transmittal сатри тақсимот барои ҳар ҷуфти ҳуҷҷат×гиранда месозад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    first_user, second_user = make_user(), make_user()
    _member(company, first_user, "engineer")
    _member(company, second_user, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    doc_a, _rev_a = _ready_document(client, project)
    doc_b, _rev_b = _ready_document(client, project)

    resp = _create_transmittal(client, project, [doc_a, doc_b], [first_user, second_user])

    assert resp.status_code == 201, resp.json()
    assert resp.json()["status"] == TransmittalStatus.DRAFT
    rows = ConstructionDocumentDistribution.objects.filter(transmittal_id=resp.json()["id"])
    assert rows.count() == 4
    assert all(row.issued_at is None for row in rows)


def test_transmittal_rejects_document_from_another_project(make_company, auth_client, make_user):
    """Transmittal мактуби ЯК лоиҳа аст — омехтани лоиҳаҳо рад мешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project, other = _project(company), _project(company)
    foreign_doc, _rev = _ready_document(client, other)

    resp = _create_transmittal(client, project, [foreign_doc], [recipient])

    assert resp.status_code == 422
    assert _error(resp)["code"] == "construction_location_invalid"


def test_transmittal_rejects_document_from_another_company(make_company, auth_client, make_user):
    """Ҳуҷҷати ширкати дигар ҳатто ҳамчун ID қабул намешавад — 404."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    recipient = make_user()
    _member(company_a, recipient, "engineer")
    foreign_doc, _rev = _ready_document(auth_client(owner_b, company_b), _project(company_b))
    client = auth_client(owner_a, company_a)
    project = _project(company_a)

    resp = _create_transmittal(client, project, [foreign_doc], [recipient])

    assert resp.status_code == 404
    assert _error(resp)["code"] == "construction_wrong_tenant"


def test_transmittal_requires_ready_revision(make_company, auth_client, make_user):
    """Ҳуҷҷати бе файли боркунишуда фиристода намешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    created = _create_document(client, project).json()

    resp = _create_transmittal(client, project, [created["id"]], [recipient])

    assert resp.status_code == 400
    assert _error(resp)["details"]["reason"] == "revision_required"


def test_issue_transmittal_notifies_every_recipient_once(make_company, auth_client, make_user):
    """Фиристодан `issued_at` мегузорад ва ба ҳар гиранда ЯК огоҳинома медиҳад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    doc_a, _rev_a = _ready_document(client, project)
    doc_b, _rev_b = _ready_document(client, project)
    transmittal = _create_transmittal(client, project, [doc_a, doc_b], [recipient]).json()

    resp = client.post(
        _tr(transmittal["id"], "issue"),
        {"expected_version": transmittal["row_version"]},
        format="json",
    )

    assert resp.status_code == 200, resp.json()
    assert resp.json()["status"] == TransmittalStatus.ISSUED
    notifications = Notification.objects.filter(
        recipient=recipient, type=services.NOTIFY_TRANSMITTAL_ISSUED
    )
    assert notifications.count() == 1
    assert sorted(notifications.first().data["document_ids"]) == sorted([doc_a, doc_b])
    assert all(
        row.issued_at is not None
        for row in ConstructionDocumentDistribution.objects.filter(transmittal_id=transmittal["id"])
    )


def test_issue_transmittal_twice_is_rejected(make_company, auth_client, make_user):
    """Фиристодани такрорӣ манъ аст — вагарна гирандагон ду маротиба огоҳ мешуданд."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    transmittal = _create_transmittal(client, project, [document_id], [recipient]).json()
    issued = client.post(
        _tr(transmittal["id"], "issue"),
        {"expected_version": transmittal["row_version"]},
        format="json",
    ).json()

    resp = client.post(
        _tr(transmittal["id"], "issue"),
        {"expected_version": issued["row_version"]},
        format="json",
    )

    assert resp.status_code == 409
    assert _error(resp)["code"] == "invalid_state_transition"


def test_acknowledge_closes_transmittal_when_everyone_confirms(
    make_company, auth_client, make_user
):
    """Пас аз тасдиқи ҲАМАИ гирандагон transmittal `acknowledged` мешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    first_user, second_user = make_user(), make_user()
    _member(company, first_user, "engineer")
    _member(company, second_user, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    transmittal = _create_transmittal(
        client, project, [document_id], [first_user, second_user]
    ).json()
    issued = client.post(
        _tr(transmittal["id"], "issue"),
        {"expected_version": transmittal["row_version"]},
        format="json",
    ).json()

    first = auth_client(first_user, company).post(
        _tr(transmittal["id"], "acknowledge"),
        {"expected_version": issued["row_version"]},
        format="json",
    )
    assert first.json()["status"] == TransmittalStatus.ISSUED

    second = auth_client(second_user, company).post(
        _tr(transmittal["id"], "acknowledge"),
        {"expected_version": first.json()["row_version"]},
        format="json",
    )

    assert second.json()["status"] == TransmittalStatus.ACKNOWLEDGED
    assert second.json()["acknowledged_at"] is not None


def test_acknowledge_only_touches_own_rows(make_company, auth_client, make_user):
    """Касе тасдиқи дигаронро гузошта наметавонад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    first_user, second_user = make_user(), make_user()
    _member(company, first_user, "engineer")
    _member(company, second_user, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    transmittal = _create_transmittal(
        client, project, [document_id], [first_user, second_user]
    ).json()
    issued = client.post(
        _tr(transmittal["id"], "issue"),
        {"expected_version": transmittal["row_version"]},
        format="json",
    ).json()

    auth_client(first_user, company).post(
        _tr(transmittal["id"], "acknowledge"),
        {"expected_version": issued["row_version"]},
        format="json",
    )

    rows = {
        str(row.recipient_id): row.acknowledged_at
        for row in ConstructionDocumentDistribution.objects.filter(transmittal_id=transmittal["id"])
    }
    assert rows[str(first_user.pk)] is not None
    assert rows[str(second_user.pk)] is None


def test_acknowledge_by_non_recipient_is_404(make_company, auth_client, make_user):
    """Касе, ки гиранда нест, тасдиқ карда наметавонад — 404."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient, stranger = make_user(), make_user()
    _member(company, recipient, "engineer")
    _member(company, stranger, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    transmittal = _create_transmittal(client, project, [document_id], [recipient]).json()
    issued = client.post(
        _tr(transmittal["id"], "issue"),
        {"expected_version": transmittal["row_version"]},
        format="json",
    ).json()

    resp = auth_client(stranger, company).post(
        _tr(transmittal["id"], "acknowledge"),
        {"expected_version": issued["row_version"]},
        format="json",
    )

    assert resp.status_code == 404


def test_transmittal_stale_version_is_conflict(make_company, auth_client, make_user):
    """Қулфи оптимистӣ дар transmittal низ амал мекунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    transmittal = _create_transmittal(client, project, [document_id], [recipient]).json()

    resp = client.post(
        _tr(transmittal["id"], "issue"),
        {"expected_version": transmittal["row_version"] + 7},
        format="json",
    )

    assert resp.status_code == 409
    assert _error(resp)["code"] == "stale_version"


def test_transmittal_of_another_tenant_is_404(make_company, auth_client, make_user):
    """Изолятсия: transmittal-и ширкати дигар дида намешавад."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    recipient = make_user()
    _member(company_a, recipient, "engineer")
    client_a = auth_client(owner_a, company_a)
    project = _project(company_a)
    document_id, _rev = _ready_document(client_a, project)
    transmittal = _create_transmittal(client_a, project, [document_id], [recipient]).json()

    resp = auth_client(owner_b, company_b).get(_tr(transmittal["id"]))

    assert resp.status_code == 404


def test_duplicate_transmittal_number_is_conflict(make_company, auth_client, make_user):
    """Рақами transmittal дар доираи лоиҳа ягона аст."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    assert (
        _create_transmittal(
            client, project, [document_id], [recipient], transmittal_number="TR-1"
        ).status_code
        == 201
    )

    resp = _create_transmittal(
        client, project, [document_id], [recipient], transmittal_number="tr-1"
    )

    assert resp.status_code == 409
    assert _error(resp)["details"]["reason"] == "duplicate_transmittal_number"


def test_distributions_endpoint_shows_who_received_which_revision(
    make_company, auth_client, make_user
):
    """`distributions/` ҷавоб медиҳад: кӣ кадом РЕВИЗИЯ-ро гирифт."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_id = _ready_document(client, project)
    _create_transmittal(client, project, [document_id], [recipient])

    resp = client.get(_doc(document_id, "distributions"))

    assert resp.status_code == 200
    assert len(resp.json()) == 1
    assert resp.json()[0]["revision"] == revision_id
    assert resp.json()[0]["recipient"] == str(recipient.pk)


# =============================================================================
# G) МАТРИТСАИ ГУЗАРИШ — санҷиши РАФТОРӢ, на хондани луғати реализатсия
# =============================================================================
#: Ҳолатҳои ҳуҷҷат — ДАСТӢ навишта шудаанд.
ALL_STATUSES: frozenset[str] = frozenset(
    {"draft", "under_review", "approved", "rejected", "issued", "superseded", "archived"}
)

#: Матритсаи гузариши ИҶОЗАТДОДАШУДА — ДАСТӢ навишта шудааст ва аз
#: `services_document.ALLOWED_TRANSITIONS` ҚАСДАН ИМПОРТ НАМЕШАВАД.
#:
#: Сабаб. Тесте, ки матритсаро аз ХУДИ реализатсия мегирад, ҳар тағйири онро
#: ҳамроҳ «тасдиқ» мекунад — яъне ҳеҷ чизро намебандад. Санҷиши мутатсионӣ инро
#: рӯйирост нишон дод: хомӯш кардани ПУРРАИ `_assert_transition` аз 73 тест
#: ҳамагӣ ЯК тестро мешикаст. Бинобар ин ин ҷо матритса дастӣ навишта шудааст ва
#: ҳар ҷуфти (аз, ба)-и БЕРУН аз он ҳамчун МАНЪ тавассути HTTP санҷида мешавад.
EXPECTED_TRANSITIONS: dict[str, frozenset[str]] = {
    "draft": frozenset({"under_review", "archived"}),
    "under_review": frozenset({"approved", "rejected", "draft", "archived"}),
    "approved": frozenset({"issued", "draft", "archived"}),
    "rejected": frozenset({"draft", "archived"}),
    "issued": frozenset({"superseded", "archived"}),
    "superseded": frozenset({"archived"}),
    "archived": frozenset(),
}

#: `draft → draft` гузариш НЕСТ: `add_revision` дар ҳуҷҷати `draft` ревизия
#: меафзояд ва ҳолатро тамоман даст намезанад. Ягона ҷуфти худ-ба-худи қонунӣ.
_NON_TRANSITION = ("draft", "draft")

_FORBIDDEN_PAIRS = [
    (current, target)
    for current in sorted(EXPECTED_TRANSITIONS)
    for target in sorted(ALL_STATUSES)
    if target not in EXPECTED_TRANSITIONS[current] and (current, target) != _NON_TRANSITION
]
_ALLOWED_PAIRS = [
    (current, target)
    for current in sorted(EXPECTED_TRANSITIONS)
    for target in sorted(EXPECTED_TRANSITIONS[current])
]

#: Кодҳое, ки рад кардани гузаришро ифода мекунанд. `issue` коди мушаххаси
#: `document_not_approved`-ро медиҳад (қасдан — клиент бояд «аввал тасдиқ
#: кунед»-ро нишон диҳад), боқимонда — коди умумии матритса.
_REFUSAL_CODES = frozenset({"invalid_state_transition", "document_not_approved"})


def _drive_to_status(client, project, approver_pair, status: str) -> str:
    """Ҳуҷҷатро ба ҳолати додашуда мебарад ва `id`-и онро бармегардонад.

    `approver_pair` — `(корбар, клиент)`-и тасдиқкунандаи ҶУДО аз муаллиф
    (`_approver`): қарорро маҳз ӯ мегузорад, зеро муаллиф пас аз W0-B ҳуҷҷати
    худро тасдиқ/рад карда наметавонад.
    """
    approver, approver_client = approver_pair
    if status == "archived":
        # Бойгонӣ аз `draft` — кӯтоҳтарин роҳ ва ҳолати ТЕРМИНАЛӢ.
        document_id, _rev = _ready_document(client, project)
        assert (
            client.post(
                _doc(document_id, "archive"),
                {"expected_version": _reload(document_id).row_version},
                format="json",
            ).status_code
            == 200
        )
        return document_id
    if status == "draft":
        document_id, _rev = _ready_document(client, project)
        return document_id
    if status in ("under_review", "approved", "rejected", "issued", "superseded"):
        document_id, _rev = _ready_document(client, project)
        assert (
            client.post(
                _doc(document_id, "submit-review"),
                {
                    "expected_version": _reload(document_id).row_version,
                    "approver_ids": [str(approver.pk)],
                },
                format="json",
            ).status_code
            == 200
        )
        if status == "under_review":
            return document_id
        if status == "rejected":
            assert (
                approver_client.post(
                    _doc(document_id, "reject"),
                    {"expected_version": _reload(document_id).row_version, "reason": "Ислоҳ кунед"},
                    format="json",
                ).status_code
                == 200
            )
            return document_id
        assert (
            approver_client.post(
                _doc(document_id, "approve"),
                {"expected_version": _reload(document_id).row_version},
                format="json",
            ).status_code
            == 200
        )
        if status == "approved":
            return document_id
        assert (
            client.post(
                _doc(document_id, "issue"),
                {"expected_version": _reload(document_id).row_version},
                format="json",
            ).status_code
            == 200
        )
        if status == "issued":
            return document_id
        assert (
            client.post(
                _doc(document_id, "supersede"),
                {"expected_version": _reload(document_id).row_version},
                format="json",
            ).status_code
            == 200
        )
        return document_id
    raise AssertionError(f"ҳолати номаълум: {status}")


def _attempt_transition(client, document_id: str, target: str, approver_pair):
    """Амали API-и ба ҳолати `target` мувофиқро иҷро мекунад.

    Қарорҳо (`approve`/`reject`) аз номи ТАСДИҚКУНАНДА мераванд, боқимонда —
    аз номи муаллиф: маҳз ҳамин тақсим ҷараёни воқеиро такрор мекунад.
    """
    approver, approver_client = approver_pair
    version = _reload(document_id).row_version
    if target == "under_review":
        return client.post(
            _doc(document_id, "submit-review"),
            {"expected_version": version, "approver_ids": [str(approver.pk)]},
            format="json",
        )
    if target == "approved":
        return approver_client.post(
            _doc(document_id, "approve"),
            {"expected_version": version},
            format="json",
        )
    if target == "rejected":
        return approver_client.post(
            _doc(document_id, "reject"),
            {"expected_version": version, "reason": "Андозаҳо нодурустанд"},
            format="json",
        )
    if target == "issued":
        return client.post(_doc(document_id, "issue"), {"expected_version": version}, format="json")
    if target == "superseded":
        return client.post(
            _doc(document_id, "supersede"), {"expected_version": version}, format="json"
        )
    if target == "archived":
        return client.post(
            _doc(document_id, "archive"), {"expected_version": version}, format="json"
        )
    if target == "draft":
        # Ба `draft` танҳо ревизияи НАВ бармегардонад (тасдиқи кӯҳна бекор).
        return _add_revision(client, document_id, version, revision_code="Z9")
    raise AssertionError(f"ҳолати номаълум: {target}")


def test_expected_matrix_covers_every_document_status():
    """Ҳолати НАВ бе навсозии матритсаи дастӣ ба даст намеояд."""
    assert set(DocumentStatus.values) == ALL_STATUSES
    assert set(EXPECTED_TRANSITIONS) == ALL_STATUSES
    assert EXPECTED_TRANSITIONS["archived"] == frozenset()


@pytest.mark.parametrize(("current", "target"), _FORBIDDEN_PAIRS, ids=lambda value: str(value))
def test_forbidden_transition_is_refused(make_company, auth_client, current, target):
    """Ҳар гузариши БЕРУН аз матритсаи дастӣ рад мешавад ва ҳолатро намеканад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    approver_pair = _approver(company)
    document_id = _drive_to_status(client, project, approver_pair, current)
    assert _reload(document_id).status == current

    resp = _attempt_transition(client, document_id, target, approver_pair)

    assert resp.status_code in (409, 422), (current, target, resp.status_code, resp.json())
    assert _error(resp)["code"] in _REFUSAL_CODES, (current, target, _error(resp))
    # Кафолати аслӣ: ҳолат НАҶУНБИД. Коди хато метавонад иваз шавад, вале ин не.
    assert _reload(document_id).status == current


@pytest.mark.parametrize(("current", "target"), _ALLOWED_PAIRS, ids=lambda value: str(value))
def test_allowed_transition_succeeds(make_company, auth_client, current, target):
    """Тарафи дуюми матритса: гузаришҳои иҷозатдодашуда ВОҚЕАН кор мекунанд.

    Бе ин тест «ҳама чиз манъ» низ аз тести боло мегузашт.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    approver_pair = _approver(company)
    document_id = _drive_to_status(client, project, approver_pair, current)

    resp = _attempt_transition(client, document_id, target, approver_pair)

    assert resp.status_code in (200, 201), (current, target, resp.status_code, resp.json())
    assert _reload(document_id).status == target


# =============================================================================
# H) `complete_revision` — ивазкунии ревизияи ҷорӣ қарори домен аст
# =============================================================================
def _pending_revision(client, document_id: str, code: str = "B") -> str:
    """Ревизияи нав бо файли ҳанӯз БОРКАРДАНАШУДА."""
    resp = _add_revision(client, document_id, _reload(document_id).row_version, revision_code=code)
    assert resp.status_code == 201, resp.json()
    return resp.json()["revision"]["id"]


def _complete(client, document_id: str, revision_id: str, checksum: str = CHECKSUM):
    return client.post(
        _doc(document_id, "complete-revision", revision_id=revision_id),
        {"expected_version": _reload(document_id).row_version, "checksum": checksum},
        format="json",
    )


def test_complete_revision_cannot_change_current_of_issued_document(make_company, auth_client):
    """Нусхаи дар МАЙДОН буда хомӯшона иваз намешавад — 409, на 200."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_a = _ready_document(client, project)
    revision_b = _pending_revision(client, document_id)
    _drive_issue(client, document_id, company)
    assert _reload(document_id).status == DocumentStatus.ISSUED

    resp = _complete(client, document_id, revision_b)

    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "current_revision_locked"
    document = _reload(document_id)
    assert str(document.current_revision_id) == revision_a
    assert document.current_revision.is_immutable is True


def test_complete_revision_cannot_change_current_during_review(make_company, auth_client):
    """Дар `under_review` ивази ревизия сатрҳои тасдиқро ЯТИМ мемонд."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_a = _ready_document(client, project)
    revision_b = _pending_revision(client, document_id)
    approver, approver_client = _approver(company)
    assert (
        client.post(
            _doc(document_id, "submit-review"),
            {
                "expected_version": _reload(document_id).row_version,
                "approver_ids": [str(approver.pk)],
            },
            format="json",
        ).status_code
        == 200
    )

    resp = _complete(client, document_id, revision_b)

    assert resp.status_code == 409, resp.json()
    assert str(_reload(document_id).current_revision_id) == revision_a
    # Ҷараён БАНД намемонад: тасдиқ баъд аз ин ҳам кор мекунад.
    approved = approver_client.post(
        _doc(document_id, "approve"),
        {"expected_version": _reload(document_id).row_version},
        format="json",
    )
    assert approved.status_code == 200, approved.json()
    assert approved.json()["status"] == DocumentStatus.APPROVED


def test_complete_revision_cannot_revert_to_older_revision(make_company, auth_client):
    """Ревизияи аллакай анҷомёфта аз нав `current` намешавад — бе таърих ҳам."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_a = _ready_document(client, project)
    revision_b = _pending_revision(client, document_id)
    assert _complete(client, document_id, revision_b).status_code == 200
    assert str(_reload(document_id).current_revision_id) == revision_b

    resp = _complete(client, document_id, revision_a)

    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "revision_already_completed"
    assert str(_reload(document_id).current_revision_id) == revision_b


def test_complete_revision_of_archived_document_is_refused(make_company, auth_client):
    """Ҳуҷҷати бойгонишуда ревизияи ҷории худро дигар иваз намекунад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, revision_a = _ready_document(client, project)
    revision_b = _pending_revision(client, document_id)
    assert (
        client.post(
            _doc(document_id, "archive"),
            {"expected_version": _reload(document_id).row_version},
            format="json",
        ).status_code
        == 200
    )

    resp = _complete(client, document_id, revision_b)

    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["status"] == DocumentStatus.ARCHIVED
    assert str(_reload(document_id).current_revision_id) == revision_a


def _drive_issue(client, document_id: str, company) -> None:
    """`draft → under_review → approved → issued`.

    Фиристодан ва барорад аз даъватгар, вале ТАСДИҚ аз тасдиқкунандаи ҷудо:
    муаллиф ҳуҷҷати худро тасдиқ карда наметавонад (W0-B).
    """
    approver, approver_client = _approver(company)
    assert (
        client.post(
            _doc(document_id, "submit-review"),
            {
                "expected_version": _reload(document_id).row_version,
                "approver_ids": [str(approver.pk)],
            },
            format="json",
        ).status_code
        == 200
    )
    assert (
        approver_client.post(
            _doc(document_id, "approve"),
            {"expected_version": _reload(document_id).row_version},
            format="json",
        ).status_code
        == 200
    )
    assert (
        client.post(
            _doc(document_id, "issue"),
            {"expected_version": _reload(document_id).row_version},
            format="json",
        ).status_code
        == 200
    )


# =============================================================================
# I) Тасдиқкунанда бояд ВОҚЕАН тасдиқ карда тавонад
# =============================================================================
def test_submit_review_rejects_approver_without_permission(make_company, auth_client, make_user):
    """Тасдиқкунандаи бе `construction.approve` рад мешавад — дар ЛАҲЗАИ таъинот.

    Вагарна ҳуҷҷат ба `under_review` мегузашт, ки аз он ҳеҷ кас баромада
    наметавонист: номбаршуда аз `HasPermission` 403 мегирифт, ҳар каси дигар —
    `not_an_approver`.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    weak = make_user()
    _member(company, weak, "contractor")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)

    resp = client.post(
        _doc(document_id, "submit-review"),
        {"expected_version": _reload(document_id).row_version, "approver_ids": [str(weak.pk)]},
        format="json",
    )

    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "approver_cannot_approve"
    assert _error(resp)["details"]["required_permission"] == "construction.approve"
    assert str(weak.pk) in _error(resp)["details"]["users"]
    # Ҳолат ва сатрҳои тасдиқ бетағйир мемонанд — ҳуҷҷат банд намешавад.
    assert _reload(document_id).status == DocumentStatus.DRAFT
    assert not ConstructionDocumentApproval.objects.filter(document_id=document_id).exists()


def test_submit_review_rejects_mixed_approver_list(make_company, auth_client, make_user):
    """Як тасдиқкунандаи нодуруст тамоми рӯйхатро рад мекунад — на қисман."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    weak = make_user()
    _member(company, weak, "contractor")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)

    resp = client.post(
        _doc(document_id, "submit-review"),
        {
            "expected_version": _reload(document_id).row_version,
            "approver_ids": [str(owner.pk), str(weak.pk)],
        },
        format="json",
    )

    assert resp.status_code == 400
    assert _reload(document_id).status == DocumentStatus.DRAFT
    assert not ConstructionDocumentApproval.objects.filter(document_id=document_id).exists()


# =============================================================================
# J) Transmittal — махфият ва ҳуҷҷати хотимаёфта
# =============================================================================
def test_transmittal_with_confidential_document_is_invisible(make_company, auth_client, make_user):
    """Мактуби ҳамроҳӣ UUID-и ҳуҷҷати махфиро ошкор намекунад — 404, на 200."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    outsider, recipient = make_user(), make_user()
    _member(company, outsider, "contractor")
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    secret_id, _rev = _ready_document(
        client, project, confidentiality=DocumentConfidentiality.CONFIDENTIAL
    )
    transmittal = _create_transmittal(
        client, project, [secret_id], [recipient], subject="Бастаи махфӣ"
    ).json()
    viewer = auth_client(outsider, company)
    # Назорати мусбат: ҳуҷҷат аллакай аз `documents/` пинҳон аст.
    assert viewer.get(_doc(secret_id)).status_code == 404

    listed = viewer.get(TRANSMITTALS_URL)
    detail = viewer.get(_tr(transmittal["id"]))

    assert [row["id"] for row in listed.json()["results"]] == []
    assert detail.status_code == 404
    assert secret_id not in json.dumps(listed.json())


def test_transmittal_of_internal_document_stays_visible(make_company, auth_client, make_user):
    """Филтри махфият мактуби ОДДИРО намебандад — вагарна он бефоида мешуд."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    outsider, recipient = make_user(), make_user()
    _member(company, outsider, "contractor")
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(
        client, project, confidentiality=DocumentConfidentiality.INTERNAL
    )
    transmittal = _create_transmittal(client, project, [document_id], [recipient]).json()

    viewer = auth_client(outsider, company)

    assert viewer.get(_tr(transmittal["id"])).status_code == 200
    assert [row["id"] for row in viewer.get(TRANSMITTALS_URL).json()["results"]] == [
        transmittal["id"]
    ]


def test_transmittal_hides_letter_when_only_one_document_is_confidential(
    make_company, auth_client, make_user
):
    """Як ҳуҷҷати махфӣ дар рӯйхат тамоми мактубро мебандад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    outsider, recipient = make_user(), make_user()
    _member(company, outsider, "contractor")
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    public_id, _rev = _ready_document(
        client, project, confidentiality=DocumentConfidentiality.INTERNAL
    )
    secret_id, _rev2 = _ready_document(
        client, project, confidentiality=DocumentConfidentiality.CONFIDENTIAL
    )
    transmittal = _create_transmittal(client, project, [public_id, secret_id], [recipient]).json()

    viewer = auth_client(outsider, company)

    assert viewer.get(_tr(transmittal["id"])).status_code == 404
    assert secret_id not in json.dumps(viewer.get(TRANSMITTALS_URL).json())


def test_transmittal_refuses_archived_document(make_company, auth_client, make_user):
    """Ҳуҷҷати бойгонишуда ҳамчун ҳуҷҷати РАСМӢ фиристода намешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    assert (
        client.post(
            _doc(document_id, "archive"),
            {"expected_version": _reload(document_id).row_version},
            format="json",
        ).status_code
        == 200
    )

    resp = _create_transmittal(client, project, [document_id], [recipient])

    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "document_finalized"
    assert _error(resp)["details"]["status"] == DocumentStatus.ARCHIVED
    assert not ConstructionDocumentDistribution.objects.filter(document_id=document_id).exists()


def test_transmittal_refuses_superseded_document(make_company, auth_client, make_user):
    """Ҳуҷҷати расман бекоршуда низ фиристода намешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    _drive_issue(client, document_id, company)
    assert (
        client.post(
            _doc(document_id, "supersede"),
            {"expected_version": _reload(document_id).row_version},
            format="json",
        ).status_code
        == 200
    )

    resp = _create_transmittal(client, project, [document_id], [recipient])

    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "document_finalized"
    assert _error(resp)["details"]["status"] == DocumentStatus.SUPERSEDED


def test_transmittal_still_accepts_issued_document(make_company, auth_client, make_user):
    """Назорати мусбат: ҳуҷҷати бароваршуда бе мамониат фиристода мешавад."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    _drive_issue(client, document_id, company)

    resp = _create_transmittal(client, project, [document_id], [recipient])

    assert resp.status_code == 201, resp.json()


# =============================================================================
# K) Изолятсия — «нест» ва «дар ширкати дигар» бояд ЯК ҷавоб диҳанд
# =============================================================================
def test_unknown_and_foreign_superseded_by_are_indistinguishable(make_company, auth_client):
    """Ду коди гуногун oracle-и мавҷудияти байнитенантӣ буд — акнун як код."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, owner_b, _ = make_company("Beta", slug="beta")
    client = auth_client(owner_a, company_a)
    project_a, project_b = _project(company_a), _project(company_b)
    document_id, _rev = _ready_document(client, project_a)
    _drive_issue(client, document_id, company_a)
    foreign_id = _create_document(auth_client(owner_b, company_b), project_b).json()["id"]

    foreign = client.post(
        _doc(document_id, "supersede"),
        {"expected_version": _reload(document_id).row_version, "superseded_by": foreign_id},
        format="json",
    )
    unknown = client.post(
        _doc(document_id, "supersede"),
        {"expected_version": _reload(document_id).row_version, "superseded_by": str(uuid.uuid4())},
        format="json",
    )

    assert foreign.status_code == unknown.status_code == 404
    assert _error(foreign)["code"] == _error(unknown)["code"] == "construction_wrong_tenant"
    assert _error(foreign)["details"] == _error(unknown)["details"]
    assert _reload(document_id).status == DocumentStatus.ISSUED


def test_unknown_and_foreign_project_are_indistinguishable(make_company, auth_client):
    """Ҳамон қоида барои `project`-и сохтани ҳуҷҷат."""
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    client = auth_client(owner_a, company_a)

    foreign = _create_document(client, _project(company_b))
    unknown = client.post(
        DOCUMENTS_URL,
        {
            "project": str(uuid.uuid4()),
            "document_number": _document_number(),
            "title": "Нақша",
        },
        format="json",
    )

    assert foreign.status_code == unknown.status_code == 404
    assert _error(foreign)["code"] == _error(unknown)["code"] == "construction_wrong_tenant"
    assert _error(foreign)["details"] == _error(unknown)["details"] == {"entity": "project"}


# =============================================================================
# L) Ягонагии рақам — `IntegrityError` ҳеҷ гоҳ 500 намешавад
# =============================================================================
def test_duplicate_document_number_race_is_conflict_not_500(make_company, auth_client, monkeypatch):
    """Тирезаи race: санҷиши барномавӣ гузашт, вале база рад кард → 409, на 500.

    Санҷиши барномавӣ қасдан хомӯш карда мешавад — маҳз ҳамин ҳолат ҳангоми ду
    дархости ҲАМЗАМОН рӯй медиҳад (ҳарду сатри ҳанӯз навишта нашударо
    намебинанд). Бе `try/except IntegrityError` ҷавоб 500 мебуд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    client = auth_client(owner, company)
    project = _project(company)
    assert _create_document(client, project, document_number="ZZ-77").status_code == 201
    monkeypatch.setattr(services, "_assert_document_number_free", lambda **kwargs: None)

    resp = _create_document(client, project, document_number="ZZ-77")

    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "conflict"
    assert _error(resp)["details"]["reason"] == "duplicate_document_number"
    assert (
        ConstructionDocument.objects.filter(project=project, document_number="ZZ-77").count() == 1
    )


def test_duplicate_transmittal_number_race_is_conflict_not_500(
    make_company, auth_client, make_user, monkeypatch
):
    """Ҳамон кафолат барои рақами transmittal."""
    company, owner, _ = make_company("Alpha", slug="alpha")
    recipient = make_user()
    _member(company, recipient, "engineer")
    client = auth_client(owner, company)
    project = _project(company)
    document_id, _rev = _ready_document(client, project)
    assert (
        _create_transmittal(
            client, project, [document_id], [recipient], transmittal_number="TR-77"
        ).status_code
        == 201
    )
    monkeypatch.setattr(services, "_assert_transmittal_number_free", lambda **kwargs: None)

    resp = _create_transmittal(
        client, project, [document_id], [recipient], transmittal_number="TR-77"
    )

    assert resp.status_code == 409, resp.json()
    assert _error(resp)["details"]["reason"] == "duplicate_transmittal_number"
    assert (
        DocumentTransmittal.objects.filter(project=project, transmittal_number="TR-77").count() == 1
    )


def test_unrelated_integrity_error_is_not_masked_as_duplicate(make_company, monkeypatch):
    """`IntegrityError`-и БЕГОНА ба «рақам такрор аст» табдил намеёбад.

    Вагарна нуқсони воқеии база ҳамчун хатои оддии домен пинҳон мешуд ва ҳеҷ
    кас онро намедид. Даъват мустақим ба қабати service меравад — қабати HTTP
    ҳар истиснои коркарднашударо ба 500 табдил медиҳад ва навъи аслиро мепӯшонд.
    """
    company, owner, _ = make_company("Alpha", slug="alpha")
    project = _project(company)

    def _boom(*args, **kwargs):
        raise IntegrityError("FOREIGN KEY constraint failed")

    monkeypatch.setattr(ConstructionDocument.objects, "create", _boom)

    with pytest.raises(IntegrityError):
        services.create_document(
            company=company,
            actor=owner,
            data={"project": project, "document_number": _document_number(), "title": "Нақша"},
        )
