"""Phase 13 W3-A — содироти CSV-и реестри ҳуҷҷат.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад:

1. содирот ҲАМОН сатрҳоеро медиҳад, ки ``GET /documents/`` — бо ҳамон филтрҳо;
2. **корбари бе ``unit_document.view`` сатрҳои он навъро дар CSV НАМЕГИРАД** —
   тести МУҲИМТАРИН: содирот набояд роҳи осони гардиши дарвозаи феҳрист шавад;
3. ҳуҷҷати махфӣ бе иҷозати ҳассос дар CSV нест;
4. сатри ширкати бегона ҳеҷ гоҳ намеояд;
5. бе ``document.export`` → 403, аз ҳад зиёд → 429;
6. буридан ОШКОРО эълон мешавад (ҳам сарлавҳаи HTTP, ҳам сатри охирини CSV);
7. ҳар содирот дар аудит бо шумораи сатр сабт мешавад;
8. ``GET /documents/approval-kinds/`` танҳо навъҳои воқеан тасдиқдорро медиҳад
   ва ``supports_delegation``-ро дуруст мегӯяд;
9. делегатсия ба навъи делегатсиянопазир → 422;
10. делегатсияи маҳдудшуда МАҲЗ ба навъи эълоншуда кор мекунад (тести рафторӣ).

URL-ҳо аз URLconf-и ВОҚЕИИ лоиҳа гирифта мешаванд.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import uuid
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.common import exceptions as err
from apps.common.api.errors import ErrorCode
from apps.common.throttling import ThrottleScope
from apps.documents import services_export, services_inbox, services_index
from apps.documents.models_index import DocumentIndexEntry
from apps.documents.registry import DOCUMENT_KINDS
from apps.memberships.models import Membership
from apps.permissions.models import MembershipRole, Permission, Role, RolePermission
from apps.permissions.services import create_default_scope

pytestmark = pytest.mark.django_db

EXPORT_URL = "/api/v1/documents/export/"
REGISTRY_URL = "/api/v1/documents/"
APPROVAL_KINDS_URL = "/api/v1/documents/approval-kinds/"
DELEGATIONS_URL = "/api/v1/documents/delegations/"

#: Маҷмӯи маъмулии «содиркунандаи феҳрист».
EXPORTER = ("document.register_view", "document.export", "unit_document.view")


# =============================================================================
# ёридиҳандаҳо
# =============================================================================
def member(company, user, codes, *, role_code=None):
    """Узви дорои маҷмӯи ДАҚИҚи иҷозатҳо — ҳамон намунаи ``test_documents_registry``.

    *** ЧАРО ``project.view_all`` ҲАМЕША ИЛОВА МЕШАВАД ***

    Ин файл дарвозаҳои НАВЪ, МАХФИЯТ ва TENANT-ро мустаҳкам мекунад. Пас аз
    мавҷи доираи ЛОИҲА ба ҳамон сарҳад қабати сеюм илова шуд, ва сатрҳои
    ``entry()`` (ки ҚАСДАН бе объекти домен сохта мешаванд) ``project_id``
    надоранд → барои навъи ба лоиҳа баста «маълум нест → пинҳон» мешаванд.
    Бе ин сатр 13 тести ин файл ба сабаби доира сурх мешуданд ва дарвозаҳое,
    ки онҳо мепоянд, дигар САНҶИДА НАМЕШУДАНД.

    Роҳи интихобшуда доираро ХОМӮШ НАМЕКУНАД, балки актёрро ошкоро
    УМУМИШИРКАТӢ мекунад — ҳамон чизе, ки ин тестҳо ҳамеша фарз мекарданд.
    Худи доираи лоиҳа ҷои ХУДРО дорад:
    ``tests/test_documents_project_scope.py``.
    """
    role_code = role_code or f"role-{uuid.uuid4().hex[:8]}"
    role = Role.objects.create(
        company=company, code=role_code, name=role_code, is_system=False, is_custom=True
    )
    for code in (*codes, "project.view_all"):
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    MembershipRole.objects.create(membership=membership, role=role)
    create_default_scope(membership, "company")
    return membership


def entry(company, kind, **overrides):
    """Сатри индекс мустақим — бе объекти домен.

    Индекс ҷадвали ҲОСИЛАВӢ аст ва содирот ТАНҲО аз он мехонад, бинобар ин
    санҷиши дарвозаҳо объекти воқеии доменро талаб намекунад (ҳамон қарори
    ``test_documents_registry._entry``).
    """
    data = {
        "company": company,
        "kind": kind,
        "object_id": uuid.uuid4(),
        "module": DOCUMENT_KINDS[kind].module,
        "title": "Ҳуҷҷати озмоишӣ",
        "number": "",
        "filename": "",
        "owner_label": "",
        "is_confidential": False,
        "document_date": timezone.localdate(),
    }
    data.update(overrides)
    return DocumentIndexEntry.objects.create(**data)


def csv_body(response) -> bytes:
    """Порчаҳои ҷараёнро як бор ҷамъ мекунад ва натиҷаро нигоҳ медорад.

    ``streaming_content`` ГЕНЕРАТОР аст: даъвати дуюм сатри ХОЛӢ медиҳад.
    Бе ин кэш ҳар тесте, ки ҳам ба сатрҳо ва ҳам ба матн нигоҳ мекунад,
    хомӯшона «файли холӣ»-ро месанҷид — маҳз ҳамон дурӯғи хомӯше, ки худи ин
    мавҷ дар содирот манъ мекунад.
    """
    cached = getattr(response, "_csv_body", None)
    if cached is None:
        cached = b"".join(response.streaming_content)
        response._csv_body = cached
    return cached


def csv_text(response) -> str:
    """Ҷавоби ҷараёниро ба матн табдил медиҳад ва BOM-ро мебардорад."""
    return csv_body(response).decode("utf-8-sig")


def csv_rows(response) -> list[list[str]]:
    return list(csv.reader(io.StringIO(csv_text(response))))


def data_rows(response) -> list[dict[str, str]]:
    """Сатрҳои МАЪЛУМОТ (бе сарлавҳа ва бе сатри маркери буридан)."""
    rows = csv_rows(response)
    header = rows[0]
    return [
        dict(zip(header, row, strict=True))
        for row in rows[1:]
        if row and row[0] != services_export.TRUNCATION_MARKER
    ]


@pytest.fixture
def exporter(make_company, make_user, auth_client):
    """Ширкат + корбари дорои ``document.export`` ва ``unit_document.view``."""
    company, _owner, _ = make_company("Acme", slug=f"acme-exp-{uuid.uuid4().hex[:8]}")
    user = make_user()
    membership = member(company, user, EXPORTER)
    return {
        "company": company,
        "user": user,
        "membership": membership,
        "client": auth_client(user, company),
    }


# =============================================================================
# 1. Содирот = феҳрист
# =============================================================================
def test_export_returns_the_same_rows_as_the_registry(exporter):
    """ЯГОН сатри иловагӣ ва ЯГОН сатри камшуда нисбат ба ``GET /documents/``."""
    company = exporter["company"]
    for index in range(3):
        entry(company, "unit_document", title=f"Ҳуҷҷат {index}")
    client = exporter["client"]

    listed = client.get(REGISTRY_URL)
    exported = client.get(EXPORT_URL)

    assert listed.status_code == 200
    assert exported.status_code == 200
    assert {row["url"] for row in listed.data["results"]} == {
        row["url"] for row in data_rows(exported)
    }


def test_export_applies_the_same_filters_as_the_registry(exporter):
    """Филтрҳо ду роҳи ҷудо надоранд — ҳамон натиҷа дар ҳарду сарҳад."""
    company = exporter["company"]
    old = entry(
        company,
        "unit_document",
        title="Кӯҳна",
        document_date=timezone.localdate() - dt.timedelta(days=30),
    )
    fresh = entry(company, "unit_document", title="Нав", document_date=timezone.localdate())
    client = exporter["client"]
    since = (timezone.localdate() - dt.timedelta(days=1)).isoformat()

    listed = client.get(REGISTRY_URL, {"document_date__gte": since})
    exported = client.get(EXPORT_URL, {"date_from": since})

    urls = {row["url"] for row in data_rows(exported)}
    assert urls == {row["url"] for row in listed.data["results"]}
    assert str(fresh.object_id) in " ".join(urls)
    assert str(old.object_id) not in " ".join(urls)


def test_export_accepts_the_registry_spelling_of_the_date_filter(exporter):
    """``document_date__gte`` низ кор мекунад — UI филтри рӯйхатро нусхабардорӣ мекунад."""
    company = exporter["company"]
    entry(
        company,
        "unit_document",
        title="Кӯҳна",
        document_date=timezone.localdate() - dt.timedelta(days=30),
    )
    entry(company, "unit_document", title="Нав")
    since = (timezone.localdate() - dt.timedelta(days=1)).isoformat()

    response = exporter["client"].get(EXPORT_URL, {"document_date__gte": since})

    assert [row["title"] for row in data_rows(response)] == ["Нав"]


def test_export_filters_by_kind_module_and_owner(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme-exp-filters")
    user = make_user()
    member(
        company,
        user,
        ["document.register_view", "document.export", "unit_document.view", "construction.view"],
    )
    owner_id = uuid.uuid4()
    wanted = entry(company, "unit_document", title="Ҳадаф", owner_id=owner_id)
    entry(company, "unit_document", title="Соҳиби дигар", owner_id=uuid.uuid4())
    entry(company, "daily_report_attachment", title="Модули дигар")
    client = auth_client(user, company)

    by_kind = client.get(EXPORT_URL, {"kind": "unit_document"})
    by_module = client.get(EXPORT_URL, {"module": "construction"})
    by_owner = client.get(EXPORT_URL, {"owner_id": str(owner_id)})

    assert len(data_rows(by_kind)) == 2
    assert [row["title"] for row in data_rows(by_module)] == ["Модули дигар"]
    assert [row["url"] for row in data_rows(by_owner)] == [
        f"/units/{owner_id}/documents?doc={wanted.object_id}"
    ]


def test_export_filters_by_text_query(exporter):
    """Ҷустуҷӯи матнӣ дар ҲАРДУ backend — PostgreSQL ва SQLite.

    *** ЧАРО ВЕКТОР ОШКОРО ПУР КАРДА МЕШАВАД ***

    Ёрирасони `entry()` сатри индексро МУСТАҚИМ месозад ва `reindex_document`-ро
    даъват намекунад — яъне `search_vector` `NULL` мемонад.

    Дар SQLite ин ноаён буд: он `tsvector` надорад ва ҷустуҷӯ ба `icontains`
    бармегардад, пас тест сабз мешуд. Дар PostgreSQL бошад шарти
    `search_vector=search_query` бо вектори холӣ ҳеҷ чиз намеёбад — ва тест
    маҳз дар валидатсияи ниҳоӣ афтод.

    Яъне то ин ҷо ин тест дар PostgreSQL ҳеҷ чизро исбот намекард. Ҳамон
    намунаи `test_documents_registry.test_search_finds_rows_on_the_current_backend`
    татбиқ мешавад — вектор пеш аз ҷустуҷӯ ҳисоб карда мешавад.
    """
    company = exporter["company"]
    entry(company, "unit_document", title="Шартномаи хариду фурӯш", number="DOC-42")
    entry(company, "unit_document", title="Санади қабул", number="ACT-7")
    if services_index.supports_full_text_search():
        services_index._apply_search_vector(
            list(DocumentIndexEntry.objects.filter(company=company).values_list("pk", flat=True))
        )

    response = exporter["client"].get(EXPORT_URL, {"q": "DOC-42"})

    assert [row["number"] for row in data_rows(response)] == ["DOC-42"]


def test_unknown_kind_is_rejected_instead_of_returning_an_empty_file(exporter):
    """Файли холии хомӯш бадтарин ҷавоб аст — ниг. ``parse_filters``."""
    response = exporter["client"].get(EXPORT_URL, {"kind": "no_such_kind"})

    assert response.status_code == 422
    assert response.data["error"]["code"] == ErrorCode.DOCUMENT_KIND_UNKNOWN


@pytest.mark.parametrize(
    ("params", "field"),
    [
        ({"module": "no_such_module"}, "module"),
        ({"owner_id": "not-a-uuid"}, "owner_id"),
        ({"date_from": "13.08.2026"}, "date_from"),
        ({"is_confidential": "maybe"}, "is_confidential"),
    ],
)
def test_invalid_filters_are_rejected(exporter, params, field):
    response = exporter["client"].get(EXPORT_URL, params)

    assert response.status_code == 400
    assert response.data["error"]["details"]["field"] == field


# =============================================================================
# 2. ТЕСТИ МУҲИМТАРИН — дарвозаи навъ дар содирот ҳам кор мекунад
# =============================================================================
def test_export_hides_rows_of_kinds_the_user_cannot_view(make_company, make_user, auth_client):
    """Бе ``unit_document.view`` сатрҳои он навъ дар CSV НЕСТАНД.

    Ин ҳамон сенарияи ``test_documents_registry::
    test_registry_hides_rows_of_kinds_the_user_cannot_view`` аст, вале барои
    содирот. Бе ин тест содирот метавонист дар ҳар мавҷ аз феҳрист «ҷудо»
    шавад ва як иҷозати сатҳи ``medium`` ба мазмуни ҳамаи модулҳо роҳ кушояд.
    """
    company, _owner, _ = make_company("Acme", slug="acme-exp-perm")
    user = make_user()
    member(
        company,
        user,
        ["document.register_view", "document.export", "construction.view"],
        role_code="eng-exp",
    )
    entry(company, "unit_document", title="Шартномаи объект")
    visible = entry(company, "daily_report_attachment", title="Акси ҳисоботи рӯзона")

    response = auth_client(user, company).get(EXPORT_URL)

    assert response.status_code == 200
    rows = data_rows(response)
    assert [row["kind"] for row in rows] == ["daily_report_attachment"]
    assert str(visible.object_id) in rows[0]["url"]
    assert "Шартномаи объект" not in csv_text(response)


def test_export_row_count_headers_match_the_visible_rows(make_company, make_user, auth_client):
    """Сарлавҳаҳо низ танҳо сатрҳои РАВОро мешуморанд — на ҳамаи ҷадвалро."""
    company, _owner, _ = make_company("Acme", slug="acme-exp-count")
    user = make_user()
    member(company, user, ["document.register_view", "document.export", "construction.view"])
    for _ in range(3):
        entry(company, "unit_document")
    entry(company, "daily_report_attachment")

    response = auth_client(user, company).get(EXPORT_URL)

    assert response["X-Export-Rows"] == "1"
    assert response["X-Export-Total"] == "1"


# =============================================================================
# 3. Махфият
# =============================================================================
def test_confidential_rows_need_the_confidential_permission(exporter):
    company = exporter["company"]
    entry(company, "unit_document", title="Махфӣ", is_confidential=True)
    entry(company, "unit_document", title="Оддӣ")

    response = exporter["client"].get(EXPORT_URL)

    assert [row["title"] for row in data_rows(response)] == ["Оддӣ"]
    assert "Махфӣ" not in csv_text(response)


def test_confidential_rows_appear_with_the_extra_permission(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme-exp-conf")
    user = make_user()
    member(company, user, [*EXPORTER, "unit_document.view_confidential"])
    entry(company, "unit_document", title="Махфӣ", is_confidential=True)

    response = auth_client(user, company).get(EXPORT_URL)

    rows = data_rows(response)
    assert [row["title"] for row in rows] == ["Махфӣ"]
    assert rows[0]["is_confidential"] == "true"


# =============================================================================
# 4. Изолятсияи tenant
# =============================================================================
def test_cross_tenant_rows_never_reach_the_file(make_company, make_user, auth_client):
    company_a, _owner_a, _ = make_company("Acme", slug="acme-exp-a")
    company_b, _owner_b, _ = make_company("Beta", slug="beta-exp-b")
    user = make_user()
    member(company_a, user, EXPORTER)
    entry(company_b, "unit_document", title="Ҳуҷҷати ширкати дигар")
    mine = entry(company_a, "unit_document", title="Ҳуҷҷати ман")

    response = auth_client(user, company_a).get(EXPORT_URL)

    assert [row["title"] for row in data_rows(response)] == ["Ҳуҷҷати ман"]
    assert str(mine.object_id) in csv_text(response)
    assert "ширкати дигар" not in csv_text(response)


# =============================================================================
# 5. Дарвозаи иҷозат ва throttle
# =============================================================================
def test_export_without_the_export_permission_is_denied(make_company, make_user, auth_client):
    """``document.register_view`` феҳристро мекушояд, вале содиротро НЕ."""
    company, _owner, _ = make_company("Acme", slug="acme-exp-gate")
    user = make_user()
    member(company, user, ["document.register_view", "unit_document.view"])
    entry(company, "unit_document")
    client = auth_client(user, company)

    assert client.get(REGISTRY_URL).status_code == 200
    denied = client.get(EXPORT_URL)

    assert denied.status_code == 403
    assert denied.data["error"]["code"] == ErrorCode.PERMISSION_DENIED


def test_export_is_throttled(make_company, make_user, auth_client, settings):
    settings.REST_FRAMEWORK = {
        **settings.REST_FRAMEWORK,
        "DEFAULT_THROTTLE_RATES": {
            **settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"],
            ThrottleScope.DOCUMENT_EXPORT: "2/min",
        },
    }
    cache.clear()
    company, _owner, _ = make_company("Acme", slug="acme-exp-throttle")
    user = make_user()
    member(company, user, EXPORTER)
    client = auth_client(user, company)

    assert client.get(EXPORT_URL).status_code == 200
    assert client.get(EXPORT_URL).status_code == 200
    blocked = client.get(EXPORT_URL)

    assert blocked.status_code == 429
    assert blocked.data["error"]["code"] == ErrorCode.RATE_LIMITED


def test_customer_membership_cannot_export(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme-exp-cust")
    user = make_user()
    membership = member(company, user, EXPORTER)
    membership.member_type = Membership.MemberType.CUSTOMER
    membership.save(update_fields=["member_type"])

    assert auth_client(user, company).get(EXPORT_URL).status_code == 403


# =============================================================================
# 6. Буридан — ҲЕҶ ГОҲ хомӯш
# =============================================================================
def test_truncation_is_announced_in_the_headers_and_in_the_file(exporter, settings):
    settings.DOCUMENT_EXPORT_MAX_ROWS = 2
    company = exporter["company"]
    for index in range(5):
        entry(company, "unit_document", title=f"Ҳуҷҷат {index}")

    response = exporter["client"].get(EXPORT_URL)

    assert response["X-Export-Truncated"] == "true"
    assert response["X-Export-Rows"] == "2"
    assert response["X-Export-Total"] == "5"
    assert response["X-Export-Row-Limit"] == "2"
    rows = csv_rows(response)
    # сарлавҳа + 2 сатри маълумот + сатри маркер
    assert len(rows) == 4
    assert rows[-1][0] == services_export.TRUNCATION_MARKER
    assert rows[-1][2] == "2/5"
    assert len(data_rows(response)) == 2


def test_no_truncation_marker_when_everything_fits(exporter):
    entry(exporter["company"], "unit_document")

    response = exporter["client"].get(EXPORT_URL)

    assert response["X-Export-Truncated"] == "false"
    assert services_export.TRUNCATION_MARKER not in csv_text(response)


def test_export_limit_falls_back_to_the_strict_default(settings):
    settings.DOCUMENT_EXPORT_MAX_ROWS = 0
    assert services_export.max_export_rows() == services_export.MAX_EXPORT_ROWS
    settings.DOCUMENT_EXPORT_MAX_ROWS = "не рақам"
    assert services_export.max_export_rows() == services_export.MAX_EXPORT_ROWS


# =============================================================================
# 7. Аудит
# =============================================================================
def test_every_export_is_audited_with_the_row_count(exporter):
    """Содироти оммавии маълумот бояд пайраҳа дошта бошад — ҳамон қоидаи
    ``apps/files/services.py::download_url``."""
    company = exporter["company"]
    for _ in range(3):
        entry(company, "unit_document")

    response = exporter["client"].get(EXPORT_URL, {"kind": "unit_document"})
    csv_text(response)

    event = AuditEvent.objects.filter(action=services_export.AUDIT_ACTION).latest("created_at")
    assert event.company_id == company.pk
    assert event.actor_id == exporter["user"].pk
    assert event.entity_type == services_export.AUDIT_ENTITY_TYPE
    assert event.new_values["rows"] == 3
    assert event.new_values["total"] == 3
    assert event.new_values["truncated"] is False
    assert event.new_values["filters"]["kinds"] == ["unit_document"]
    assert event.severity == "notice"


def test_audit_records_the_truncated_row_count(exporter, settings):
    settings.DOCUMENT_EXPORT_MAX_ROWS = 1
    company = exporter["company"]
    for _ in range(4):
        entry(company, "unit_document")

    csv_text(exporter["client"].get(EXPORT_URL))

    event = AuditEvent.objects.filter(action=services_export.AUDIT_ACTION).latest("created_at")
    assert event.new_values["rows"] == 1
    assert event.new_values["total"] == 4
    assert event.new_values["truncated"] is True


def test_audit_never_stores_the_free_text_query(exporter):
    """Матни ҷустуҷӯ метавонад номи шартномаро дошта бошад — ба сабт намеравад."""
    entry(exporter["company"], "unit_document")

    csv_text(exporter["client"].get(EXPORT_URL, {"q": "шартномаи 2.4 млн"}))

    event = AuditEvent.objects.filter(action=services_export.AUDIT_ACTION).latest("created_at")
    assert event.new_values["filters"]["has_query"] is True
    assert "2.4" not in str(event.new_values)


def test_denied_export_leaves_no_audit_row(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme-exp-noaudit")
    user = make_user()
    member(company, user, ["document.register_view", "unit_document.view"])

    auth_client(user, company).get(EXPORT_URL)

    assert not AuditEvent.objects.filter(action=services_export.AUDIT_ACTION).exists()


# =============================================================================
# 8. Шакли файл — BOM, сарлавҳа, ном, безараргардонӣ
# =============================================================================
def test_file_starts_with_the_utf8_bom_for_excel(exporter):
    entry(exporter["company"], "unit_document")

    response = exporter["client"].get(EXPORT_URL)
    body = csv_body(response)

    assert body.startswith(b"\xef\xbb\xbf")
    # BOM ТАНҲО як бор — дар аввалин порча.
    assert body.count(b"\xef\xbb\xbf") == 1


def test_header_uses_stable_machine_codes(exporter):
    response = exporter["client"].get(EXPORT_URL)

    assert csv_rows(response)[0] == list(services_export.CSV_COLUMNS)


def test_response_is_streamed_and_named_safely(exporter):
    company = exporter["company"]
    entry(company, "unit_document")

    response = exporter["client"].get(EXPORT_URL)

    assert response.streaming is True
    assert response["Content-Type"] == services_export.CSV_CONTENT_TYPE
    disposition = response["Content-Disposition"]
    assert disposition.startswith('attachment; filename="documents-')
    assert disposition.endswith('.csv"')


def test_filename_drops_every_unsafe_character(make_company):
    """Ном аз маълумоти корбар сохта мешавад — тазриқи сарлавҳа манъ аст."""
    company, _owner, _ = make_company("Acme", slug="acme-exp-name")
    company.slug = 'ак ме"; drop\n'
    now = dt.datetime(2026, 8, 13, 9, 30, 0)

    name = services_export.export_filename(company, now=now)

    assert name == "documents-drop-20260813-093000.csv"
    assert '"' not in name and "\n" not in name and " " not in name


def test_free_text_cells_are_neutralised_against_formula_injection(exporter):
    """Ҳамон дарвозаи ``crm.services_exports.sanitize_export_cell``."""
    entry(exporter["company"], "unit_document", title="=1+1", number="@SUM(A1)")

    row = data_rows(exporter["client"].get(EXPORT_URL))[0]

    assert row["title"].startswith("'")
    assert row["number"].startswith("'")


def test_empty_export_still_returns_a_valid_file(exporter):
    response = exporter["client"].get(EXPORT_URL)

    assert response.status_code == 200
    assert csv_rows(response) == [list(services_export.CSV_COLUMNS)]
    assert response["X-Export-Rows"] == "0"


def test_stream_never_materialises_the_whole_queryset(exporter, django_assert_num_queries):
    """Ҷараён порча-порча мехонад — ниг. ``stream_csv``.

    Санҷиш ғайримустақим аст, вале маҳкам: генератор пеш аз аввалин ``next()``
    ҲЕҶ пурсиш намедиҳад, яъне сатрҳо дар ``get()`` ҷамъ карда намешаванд.
    """
    company = exporter["company"]
    for _ in range(3):
        entry(company, "unit_document")
    queryset = services_export.export_queryset(
        company, {"unit_document": True}, services_export.ExportFilters()
    )

    stream = services_export.stream_csv(queryset, total=3, limit=10)
    with django_assert_num_queries(0):
        header = next(stream)

    assert header.startswith(b"\xef\xbb\xbf")
    assert len(list(stream)) == 3


# =============================================================================
# 9. ``GET /documents/approval-kinds/``
# =============================================================================
@pytest.fixture
def approver(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug=f"acme-apk-{uuid.uuid4().hex[:8]}")
    user = make_user()
    membership = member(
        company,
        user,
        [
            "approval.inbox_view",
            "approval.delegate_manage",
            "procurement.view",
            "procurement.approve",
        ],
    )
    return {
        "company": company,
        "user": user,
        "membership": membership,
        "client": auth_client(user, company),
    }


def test_approval_kinds_lists_only_kinds_that_really_have_approvals(approver):
    """Реестри САБАД, на реестри ФЕҲРИСТ: нӯҳ код, аз ҷумла муҳаррики марказӣ."""
    response = approver["client"].get(APPROVAL_KINDS_URL)

    assert response.status_code == 200
    codes = {row["code"] for row in response.data}
    assert codes == set(services_inbox.inbox_kinds())
    # Навъҳои муҳаррики марказӣ дар ``GET /documents/kinds/`` УМУМАН нестанд.
    assert {"purchase_request", "vendor_invoice", "project_budget"} <= codes
    assert "purchase_request" not in DOCUMENT_KINDS
    # Ва баръакс: навъи файлдори бе тасдиқ ин ҷо нест.
    assert "unit_document" not in codes


def test_approval_kinds_marks_delegation_support_per_source(approver):
    """Марзи ОШКОР: домен делегатсияро қабул НАМЕКУНАД."""
    rows = {row["code"]: row for row in approver["client"].get(APPROVAL_KINDS_URL).data}

    assert rows["purchase_request"]["source"] == services_inbox.SOURCE_ENGINE
    assert rows["purchase_request"]["supports_delegation"] is True
    assert rows["construction_document"]["source"] == services_inbox.SOURCE_CONSTRUCTION
    assert rows["construction_document"]["supports_delegation"] is False
    assert rows["customer_contract"]["supports_delegation"] is False
    # Ҳар навъи муҳаррики марказӣ делегатсиядор аст ва баръакс.
    for code, row in rows.items():
        assert row["supports_delegation"] == (row["source"] == services_inbox.SOURCE_ENGINE), code
        assert (code in services_inbox.delegatable_kinds()) == row["supports_delegation"]


def test_approval_kinds_reports_what_the_user_can_actually_do(approver):
    rows = {row["code"]: row for row in approver["client"].get(APPROVAL_KINDS_URL).data}

    assert rows["purchase_request"]["can_view"] is True
    assert rows["purchase_request"]["can_decide"] is True
    # Бе ``finance.view``/``finance.approve_invoice`` — навъ ҳаст, вале кор нест.
    assert rows["vendor_invoice"]["can_view"] is False
    assert rows["vendor_invoice"]["can_decide"] is False


def test_approval_kinds_are_ordered_with_the_delegatable_ones_first(approver):
    rows = approver["client"].get(APPROVAL_KINDS_URL).data
    flags = [row["supports_delegation"] for row in rows]

    assert flags == sorted(flags, reverse=True)


def test_approval_kinds_labels_are_translation_keys(approver):
    for row in approver["client"].get(APPROVAL_KINDS_URL).data:
        assert row["label_key"] == f"documents.approvals.{row['code']}.label"


def test_approval_kinds_is_open_to_the_plain_inbox_permission(make_company, make_user, auth_client):
    """Корманди оддӣ филтри сабади ХУДРО пур карда метавонад."""
    company, _owner, _ = make_company("Acme", slug="acme-apk-inbox")
    user = make_user()
    member(company, user, ["approval.inbox_view"])

    assert auth_client(user, company).get(APPROVAL_KINDS_URL).status_code == 200


def test_approval_kinds_is_open_to_a_delegation_only_role(make_company, make_user, auth_client):
    """Нақши фармоишии танҳо-делегатсия низ рӯйхатро мегирад — вагарна
    ``document_types`` боз холӣ мемонд."""
    company, _owner, _ = make_company("Acme", slug="acme-apk-deleg")
    user = make_user()
    member(company, user, ["approval.delegate_manage"])

    assert auth_client(user, company).get(APPROVAL_KINDS_URL).status_code == 200


def test_approval_kinds_needs_at_least_one_of_the_two_permissions(
    make_company, make_user, auth_client
):
    company, _owner, _ = make_company("Acme", slug="acme-apk-none")
    user = make_user()
    member(company, user, ["document.register_view"])

    response = auth_client(user, company).get(APPROVAL_KINDS_URL)

    assert response.status_code == 403
    # Дар хатои 403 ҳамеша коди ПАСТТАРин номбар мешавад.
    assert response.data["error"]["details"]["required_permission"] == "approval.inbox_view"


# =============================================================================
# 10. Делегатсия ба навъи делегатсиянопазир → 422
# =============================================================================
def delegation_payload(delegate_membership, kinds):
    now = timezone.now()
    return {
        "delegate": str(delegate_membership.pk),
        "starts_at": (now - dt.timedelta(hours=1)).isoformat(),
        "ends_at": (now + dt.timedelta(days=7)).isoformat(),
        "document_types": kinds,
    }


@pytest.fixture
def pair(make_company, make_user):
    """Ду тасдиқкунандаи ҳуқуқбаробари муҳаррики марказӣ."""
    company, _owner, _ = make_company("Acme", slug=f"acme-dtype-{uuid.uuid4().hex[:8]}")
    codes = (
        "approval.inbox_view",
        "approval.delegate_manage",
        "procurement.view",
        "procurement.approve",
        "finance.view",
        "finance.approve_invoice",
    )
    a = member(company, make_user(), codes)
    b = member(company, make_user(), codes)
    return {"company": company, "a": a, "b": b}


@pytest.mark.parametrize("kind", ["construction_document", "customer_contract"])
def test_delegation_to_a_non_delegatable_kind_is_rejected(pair, auth_client, kind):
    """Навъе, ки делегатсияро ҳал намекунад, дигар ХОМӮШОНА қабул намешавад."""
    response = auth_client(pair["a"].user, pair["company"]).post(
        DELEGATIONS_URL, delegation_payload(pair["b"], [kind]), format="json"
    )

    assert response.status_code == 422
    details = response.data["error"]["details"]
    assert details["reason"] == "not_delegatable"
    assert details["not_delegatable"] == [kind]
    assert "purchase_request" in details["delegatable"]


def test_non_delegatable_kind_is_rejected_in_the_service_too(pair):
    from apps.documents.services_delegation import create_delegation

    now = timezone.now()
    with pytest.raises(err.ApprovalDelegationInvalid) as excinfo:
        create_delegation(
            company=pair["company"],
            delegator_id=pair["a"].pk,
            delegate_id=pair["b"].pk,
            starts_at=now,
            ends_at=now + dt.timedelta(days=1),
            document_types=["purchase_request", "construction_document"],
            actor=pair["a"].user,
            actor_membership=pair["a"],
        )

    assert excinfo.value.details["reason"] == "not_delegatable"
    assert excinfo.value.http_status == 422


def test_unknown_kind_still_reports_the_scope_reason(pair):
    """Коди ношинос ва коди делегатсиянопазир ДУ ҳодисаи ҷудоянд."""
    from apps.documents.services_delegation import create_delegation

    now = timezone.now()
    with pytest.raises(err.ApprovalDelegationInvalid) as excinfo:
        create_delegation(
            company=pair["company"],
            delegator_id=pair["a"].pk,
            delegate_id=pair["b"].pk,
            starts_at=now,
            ends_at=now + dt.timedelta(days=1),
            document_types=["no_such_kind"],
            actor=pair["a"].user,
            actor_membership=pair["a"],
        )

    assert excinfo.value.details["reason"] == "scope"


def test_patch_cannot_smuggle_a_non_delegatable_kind(pair, auth_client):
    """Дарвоза дар ``update_delegation`` низ кор мекунад — на танҳо ҳангоми сохтан."""
    client = auth_client(pair["a"].user, pair["company"])
    created = client.post(
        DELEGATIONS_URL, delegation_payload(pair["b"], ["purchase_request"]), format="json"
    )
    assert created.status_code == 201

    response = client.patch(
        f"{DELEGATIONS_URL}{created.data['id']}/",
        {
            "expected_version": created.data["row_version"],
            "document_types": ["construction_document"],
        },
        format="json",
    )

    assert response.status_code == 422
    assert response.data["error"]["details"]["reason"] == "not_delegatable"


def test_scoped_delegation_moves_only_the_declared_kind(pair, auth_client):
    """Тести РАФТОРӢ: делегатсияи маҳдудшуда навъи дигарро НАМЕКӮЧОНАД."""
    from apps.finance.models_invoice import VendorInvoice
    from apps.procurement.models_foundation import (
        ApprovalDocumentType,
        ApprovalPolicy,
        ApprovalStep,
    )
    from apps.procurement.models_requests import PurchaseRequest
    from apps.procurement.services_approvals import pending_approvals_for
    from apps.projects.models import Project

    company = pair["company"]
    project = Project.objects.create(company=company, name="Лоиҳа", code="PDT")
    for document_type in (
        ApprovalDocumentType.PURCHASE_REQUEST,
        ApprovalDocumentType.VENDOR_INVOICE,
    ):
        policy = ApprovalPolicy.objects.create(
            company=company, document_type=document_type, min_amount=Decimal("0"), is_active=True
        )
        ApprovalStep.objects.create(
            company=company, policy=policy, sequence=1, approver_user=pair["a"].user
        )
    PurchaseRequest.objects.create(
        company=company,
        number="PR-00001",
        project=project,
        required_date=timezone.localdate() + dt.timedelta(days=10),
        status=PurchaseRequest.Status.SUBMITTED,
        total_estimated=Decimal("5000.00"),
    )
    VendorInvoice.objects.create(
        company=company,
        project=project,
        number="VI-00001",
        counterparty_name="Таъминотчӣ",
        invoice_date=timezone.localdate(),
        due_date=timezone.localdate() + dt.timedelta(days=30),
        status=VendorInvoice.Status.SUBMITTED,
        total_amount=Decimal("7000.00"),
    )

    response = auth_client(pair["a"].user, company).post(
        DELEGATIONS_URL, delegation_payload(pair["b"], ["purchase_request"]), format="json"
    )
    assert response.status_code == 201
    assert response.data["document_types"] == ["purchase_request"]

    delegated = pending_approvals_for(pair["b"])

    assert {row["source_type"] for row in delegated} == {"purchase_request"}
    assert all(row.get("on_behalf_of") for row in delegated)
