"""Phase 3 — CRMNote: занҷири APPEND-ONLY, бойгонии soft ва матни шахсӣ.

Ҳар тест ЯК кафолати мушаххасро мустаҳкам мекунад: чаро таҳрир сатри НАВ
месозад, чаро ревизия танҳо аз сатри ҶОРӢ мегузарад, чаро бойгонӣ soft аст ва
чаро рӯйхат матни пурраро НАМЕдиҳад.

URL-ҳо аз URLconf-и ВОҚЕИИ лоиҳа гирифта мешаванд (``/api/v1/crm/notes/``) —
``pytest.mark.urls``-и хусусӣ истифода НАМЕШАВАД.
"""

from __future__ import annotations

import pytest

from apps.common import exceptions as err
from apps.crm import services_notes as services
from apps.crm.models import CRMContact, CRMNote, Lead
from apps.memberships.models import Membership
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope

pytestmark = pytest.mark.django_db

URL = "/api/v1/crm/notes/"

_SEQ = {"phone": 0}

#: Матни дарозтар аз ``PREVIEW_LENGTH`` — барои санҷиши буриши рӯйхат.
#: ``.strip()`` муҳим аст: service матнро тоза мекунад, бинобар ин константа
#: бояд маҳз ҳамон чизе бошад, ки дар база меафтад.
LONG_BODY = ("Муштарӣ дар бораи нарх ва мӯҳлати супоридан пурсид. " * 6).strip()


# --- ёридиҳандаҳо ------------------------------------------------------------
def _member(company, user, role, *, status=Membership.Status.ACTIVE):
    membership = Membership.objects.create(company=company, user=user, status=status)
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _member_with_permissions(company, user, codes, *, role_code="custom"):
    """Узви дорои маҷмӯи ДАҚИҚи иҷозатҳо — барои гейти ``view_private``."""
    role = Role.objects.create(
        company=company, code=role_code, name=role_code, is_system=False, is_custom=True
    )
    for code in codes:
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role_code)
    create_default_scope(membership, "company")
    return membership


def _contact(company, **extra):
    _SEQ["phone"] += 1
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name="Тест Муштарӣ",
        primary_phone=extra.pop("primary_phone", f"99295000{_SEQ['phone']:04d}"),
        **extra,
    )


def _note(company, *, actor=None, contact=None, body="Ёддошти аввал", **extra):
    """Ёддоштро тавассути ҳамон қабати service месозад (на bypass-и ORM)."""
    return services.create_note(
        company=company,
        body=body,
        contact=contact if contact is not None else _contact(company),
        actor=actor,
        **extra,
    )


def _post(client, note, action, body):
    return client.post(f"{URL}{note.id}/{action}/", body, format="json")


def _error(response):
    return response.json()["error"]


# --- A) сохтан ---------------------------------------------------------------
def test_create_note_starts_the_chain(make_company, auth_client):
    """Сатри аввал: ``supersedes=None`` ва ``is_current=True``."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    resp = auth_client(owner, company).post(
        URL, {"contact": str(contact.id), "body": "Занг задем"}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["supersedes"] is None
    assert body["is_current"] is True
    assert body["body"] == "Занг задем"
    assert body["row_version"] == 1


def test_create_requires_non_empty_body(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).post(
        URL, {"contact": str(_contact(company).id), "body": "   "}, format="json"
    )
    assert resp.status_code == 400, resp.json()
    assert CRMNote.objects.count() == 0


def test_create_requires_at_least_one_link(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    resp = auth_client(owner, company).post(URL, {"body": "бе пайванд"}, format="json")
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["details"]["reason"] == "link_required"
    assert CRMNote.objects.count() == 0


def test_create_rejects_cross_tenant_contact(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign_contact = _contact(company_b)
    resp = auth_client(owner_a, company_a).post(
        URL, {"contact": str(foreign_contact.id), "body": "матн"}, format="json"
    )
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] == "cross_tenant_reference"
    assert CRMNote.objects.count() == 0


def test_create_accepts_lead_link(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    lead = Lead.objects.create(
        company=company, contact=_contact(company), status=Lead.Status.NEW, currency="TJS"
    )
    resp = auth_client(owner, company).post(
        URL, {"lead": str(lead.id), "body": "аз рӯи lead"}, format="json"
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["lead"] == str(lead.id)


# --- B) ревизия --------------------------------------------------------------
def test_revise_creates_new_row_and_retires_the_old_one(make_company, auth_client):
    """*** Таҳрир сатри НАВ месозад; кӯҳна ``is_current=False`` мешавад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner, body="матни аввал")
    resp = _post(
        auth_client(owner, company),
        note,
        "revise",
        {"body": "матни дуюм", "expected_version": note.row_version},
    )
    assert resp.status_code == 201, resp.json()
    revision = resp.json()
    assert revision["id"] != str(note.id)
    assert revision["supersedes"] == str(note.id)
    assert revision["is_current"] is True
    assert revision["body"] == "матни дуюм"

    note.refresh_from_db()
    assert note.is_current is False
    assert note.body == "матни аввал"  # матни кӯҳна ТАҒЙИР НАМЕЁБАД
    assert CRMNote.objects.filter(company=company).count() == 2


def test_revise_builds_a_chain_of_three(make_company, auth_client):
    """Занҷир дароз мешавад ва танҳо ЯК сатри ҷорӣ мемонад."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    note = _note(company, actor=owner, body="v1")
    second = _post(client, note, "revise", {"body": "v2", "expected_version": 1}).json()
    third = _post(
        client,
        CRMNote.objects.get(pk=second["id"]),
        "revise",
        {"body": "v3", "expected_version": second["row_version"]},
    ).json()

    assert third["supersedes"] == second["id"]
    current = CRMNote.objects.filter(company=company, is_current=True)
    assert current.count() == 1
    assert str(current.first().pk) == third["id"]


def test_revise_of_non_current_row_is_rejected(make_company, auth_client):
    """*** Ревизия танҳо аз сатри ҶОРӢ — вагарна занҷир шоха мезад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    note = _note(company, actor=owner, body="v1")
    revision = _post(client, note, "revise", {"body": "v2", "expected_version": 1}).json()

    note.refresh_from_db()
    resp = _post(client, note, "revise", {"body": "v2-шоха", "expected_version": note.row_version})
    assert resp.status_code == 400, resp.json()
    payload = _error(resp)
    assert payload["code"] == "note_not_current"
    assert payload["details"]["current_note_id"] == revision["id"]
    assert CRMNote.objects.filter(company=company).count() == 2


def test_revise_keeps_links_and_original_author(make_company, make_user, auth_client):
    """Муаллифи аслӣ намемонад — таҳриркунанда танҳо ``updated_by`` мешавад."""
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    editor = make_user("editor@example.com")
    _member(company, author, "sales_agent")
    _member(company, editor, "sales_agent")
    contact = _contact(company)
    note = _note(company, actor=author, contact=contact, body="v1")

    resp = _post(
        auth_client(editor, company),
        note,
        "revise",
        {"body": "v2", "expected_version": note.row_version},
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["contact"] == str(contact.id)
    assert body["created_by"] == str(author.id)
    assert body["updated_by"] == str(editor.id)


def test_revise_requires_non_empty_body(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner)
    resp = _post(auth_client(owner, company), note, "revise", {"body": "  ", "expected_version": 1})
    assert resp.status_code == 400, resp.json()
    assert CRMNote.objects.count() == 1


def test_revise_with_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner)
    resp = _post(
        auth_client(owner, company), note, "revise", {"body": "v2", "expected_version": 99}
    )
    assert resp.status_code == 409, resp.json()
    payload = _error(resp)
    assert payload["code"] == "stale_version"
    assert payload["details"]["current_version"] == note.row_version


def test_revise_requires_expected_version(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner)
    resp = _post(auth_client(owner, company), note, "revise", {"body": "v2"})
    assert resp.status_code == 400, resp.json()
    assert _error(resp)["code"] in {"expected_version_required", "validation_error"}


def test_revise_can_change_privacy(make_company, auth_client):
    """Ревизия метавонад парчами шахсиро иваз кунад — сатри нав, на таҳрири ҷой."""
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner)
    resp = _post(
        auth_client(owner, company),
        note,
        "revise",
        {"body": "матни ҳассос", "is_private": True, "expected_version": note.row_version},
    )
    assert resp.status_code == 201, resp.json()
    assert resp.json()["is_private"] is True
    note.refresh_from_db()
    assert note.is_private is False


# --- C) бойгонӣ --------------------------------------------------------------
def test_archive_is_soft_and_keeps_the_row(make_company, auth_client):
    """*** Бойгонӣ ``deleted_at`` мегузорад — сатр дар база мемонад. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner)
    resp = _post(
        auth_client(owner, company),
        note,
        "archive",
        {"reason": "нодуруст навишта шуд", "expected_version": note.row_version},
    )
    assert resp.status_code == 200, resp.json()
    assert CRMNote.objects.filter(pk=note.pk).count() == 0  # manager-и пешфарз пинҳон мекунад
    archived = CRMNote.all_objects.get(pk=note.pk)
    assert archived.deleted_at is not None
    assert archived.is_current is False
    assert archived.body == "Ёддошти аввал"


def test_archived_note_disappears_from_list_and_detail(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner)
    _note(company, actor=owner, body="дуюм")
    client = auth_client(owner, company)
    _post(client, note, "archive", {"expected_version": note.row_version})

    assert client.get(URL).json()["count"] == 1
    assert client.get(f"{URL}{note.id}/").status_code == 404


def test_archive_with_stale_version_conflicts(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner)
    resp = _post(auth_client(owner, company), note, "archive", {"expected_version": 99})
    assert resp.status_code == 409, resp.json()
    assert _error(resp)["code"] == "stale_version"


def test_revise_of_archived_note_is_not_possible(make_company, auth_client):
    """Сатри бойгонишуда дигар ҷорӣ нест ва аз queryset низ баромадааст."""
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner)
    client = auth_client(owner, company)
    _post(client, note, "archive", {"expected_version": note.row_version})
    note.refresh_from_db()
    resp = _post(client, note, "revise", {"body": "v2", "expected_version": note.row_version})
    assert resp.status_code == 404, resp.json()


def test_service_revise_of_archived_note_is_rejected(make_company):
    """Дар қабати service низ роҳ баста аст.

    ``lock_and_check`` аз manager-и пешфарз мегузарад, ки сатрҳои
    soft-delete-шударо намебинад — бинобар ин ``not_found``, на
    ``note_not_current``: сатри бойгонишуда барои қабати домен УМУМАН вуҷуд
    надорад ва ин ҳамон 404-и API аст.
    """
    company, _owner, _ = make_company("Acme", slug="acme")
    note = _note(company)
    note = services.archive_note(note=note, expected_version=note.row_version)
    with pytest.raises(err.NotFound):
        services.revise_note(note=note, expected_version=note.row_version, body="v2")


# --- D) пешнамоиш ва матни пурра ---------------------------------------------
def test_list_returns_only_a_short_preview(make_company, auth_client):
    """*** Рӯйхат матни пурраро БАРНАМЕГАРДОНАД. ***"""
    company, owner, _ = make_company("Acme", slug="acme")
    _note(company, actor=owner, body=LONG_BODY)
    row = auth_client(owner, company).get(URL).json()["results"][0]
    assert "body" not in row
    assert row["body_preview"] == LONG_BODY[: services.PREVIEW_LENGTH]
    assert len(row["body_preview"]) == services.PREVIEW_LENGTH
    assert len(row["body_preview"]) < len(LONG_BODY)


def test_detail_returns_the_full_body(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner, body=LONG_BODY)
    body = auth_client(owner, company).get(f"{URL}{note.id}/").json()
    assert body["body"] == LONG_BODY


def test_short_body_preview_is_not_padded(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    _note(company, actor=owner, body="кӯтоҳ")
    row = auth_client(owner, company).get(URL).json()["results"][0]
    assert row["body_preview"] == "кӯтоҳ"


# --- E) ёддошти ШАХСӢ --------------------------------------------------------
def test_private_note_is_hidden_from_others_in_list(make_company, make_user, auth_client):
    """*** Бегона ёддошти шахсиро дар рӯйхат УМУМАН намебинад. ***"""
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    stranger = make_user("stranger@example.com")
    _member(company, author, "sales_agent")
    _member(company, stranger, "accountant")
    _note(company, actor=author, body="шахсӣ", is_private=True)
    _note(company, actor=author, body="оддӣ")

    body = auth_client(stranger, company).get(URL).json()
    assert body["count"] == 1
    assert body["results"][0]["body_preview"] == "оддӣ"


def test_private_note_detail_is_404_for_others(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    stranger = make_user("stranger@example.com")
    _member(company, author, "sales_agent")
    _member(company, stranger, "accountant")
    note = _note(company, actor=author, is_private=True)

    client = auth_client(stranger, company)
    assert client.get(f"{URL}{note.id}/").status_code == 404
    assert client.get(f"{URL}{note.id}/allowed-actions/").status_code == 404


def test_private_note_is_visible_to_author(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    _member(company, author, "sales_agent")
    note = _note(company, actor=author, is_private=True, body="танҳо ман")
    client = auth_client(author, company)
    assert client.get(f"{URL}{note.id}/").json()["body"] == "танҳо ман"
    assert client.get(URL).json()["count"] == 1


def test_view_private_permission_reveals_private_note(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    author = make_user("author@example.com")
    supervisor = make_user("supervisor@example.com")
    _member(company, author, "sales_agent")
    _member_with_permissions(
        company,
        supervisor,
        ["crm_note.view", "crm_note.view_private"],
        role_code="note_private_viewer",
    )
    note = _note(company, actor=author, is_private=True)
    client = auth_client(supervisor, company)
    assert client.get(f"{URL}{note.id}/").status_code == 200
    assert client.get(URL).json()["count"] == 1


# --- F) транспорт, иҷозат, филтр ва ҳудуди дархост ---------------------------
def test_delete_is_not_allowed(make_company, auth_client):
    """``DELETE`` вуҷуд надорад — танҳо ``archive`` (soft)."""
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner)
    resp = auth_client(owner, company).delete(f"{URL}{note.id}/")
    assert resp.status_code == 405
    assert CRMNote.objects.filter(pk=note.pk).exists()


def test_patch_is_not_allowed(make_company, auth_client):
    """Ёддошт append-only аст — ``PATCH`` умуман вуҷуд надорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    note = _note(company, actor=owner)
    resp = auth_client(owner, company).patch(
        f"{URL}{note.id}/", {"body": "таҳрири ҷой", "expected_version": 1}, format="json"
    )
    assert resp.status_code == 405
    note.refresh_from_db()
    assert note.body == "Ёддошти аввал"


def test_list_is_tenant_scoped(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    _note(company_a)
    _note(company_b)
    assert auth_client(owner_a, company_a).get(URL).json()["count"] == 1


def test_cross_tenant_note_is_not_found(make_company, auth_client):
    company_a, owner_a, _ = make_company("Alpha", slug="alpha")
    company_b, _owner_b, _ = make_company("Beta", slug="beta")
    foreign = _note(company_b)
    client = auth_client(owner_a, company_a)
    assert client.get(f"{URL}{foreign.id}/").status_code == 404
    resp = _post(client, foreign, "revise", {"body": "v2", "expected_version": 1})
    assert resp.status_code == 404


def test_view_permission_cannot_create(make_company, make_user, auth_client):
    """``crm_note.view`` барои сохтан кофӣ нест."""
    company, _owner, _ = make_company("Acme", slug="acme")
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "accountant")
    resp = auth_client(viewer, company).post(
        URL, {"contact": str(_contact(company).id), "body": "матн"}, format="json"
    )
    assert resp.status_code == 403, resp.json()
    assert _error(resp)["details"]["required_permission"] == "crm_note.create"


def test_view_permission_cannot_revise_or_archive(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    viewer = make_user("viewer@example.com")
    _member(company, viewer, "accountant")
    note = _note(company)
    client = auth_client(viewer, company)
    revise = _post(client, note, "revise", {"body": "v2", "expected_version": 1})
    archive = _post(client, note, "archive", {"expected_version": 1})
    assert revise.status_code == 403, revise.json()
    assert archive.status_code == 403, archive.json()
    assert _error(revise)["details"]["required_permission"] == "crm_note.revise"


def test_sales_agent_can_create_and_revise(make_company, make_user, auth_client):
    company, _owner, _ = make_company("Acme", slug="acme")
    agent = make_user("agent@example.com")
    _member(company, agent, "sales_agent")
    client = auth_client(agent, company)
    created = client.post(URL, {"contact": str(_contact(company).id), "body": "v1"}, format="json")
    assert created.status_code == 201, created.json()
    revised = client.post(
        f"{URL}{created.json()['id']}/revise/",
        {"body": "v2", "expected_version": created.json()["row_version"]},
        format="json",
    )
    assert revised.status_code == 201, revised.json()


def test_allowed_actions_for_current_and_retired_rows(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    note = _note(company, actor=owner)
    _post(client, note, "revise", {"body": "v2", "expected_version": note.row_version})

    note.refresh_from_db()
    retired = client.get(f"{URL}{note.id}/allowed-actions/").json()
    assert retired["actions"] == ["view"]
    assert retired["is_current"] is False

    current = CRMNote.objects.get(company=company, is_current=True)
    body = client.get(f"{URL}{current.id}/allowed-actions/").json()
    assert set(body["actions"]) == {"view", "revise", "archive"}


def test_filter_by_chain_state_and_links(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    contact = _contact(company)
    note = _note(company, actor=owner, contact=contact, body="v1")
    _post(client, note, "revise", {"body": "v2", "expected_version": note.row_version})
    _note(company, actor=owner, body="дигар")

    assert client.get(f"{URL}?is_current=true").json()["count"] == 2
    assert client.get(f"{URL}?is_current=false").json()["count"] == 1
    assert client.get(f"{URL}?contact={contact.id}").json()["count"] == 2
    assert client.get(f"{URL}?supersedes={note.id}").json()["count"] == 1


def test_list_query_count_is_bounded(make_company, auth_client, django_assert_max_num_queries):
    """``select_related`` N+1-ро мебандад — саҳифа шумораи собит дархост дорад."""
    company, owner, _ = make_company("Acme", slug="acme")
    contact = _contact(company)
    for index in range(6):
        _note(company, actor=owner, contact=contact, body=f"ёддошти {index}")
    client = auth_client(owner, company)
    # +1: дарвозаи entitlement (W5) як ``SELECT``-и СОБИТи обуна илова мекунад.
    with django_assert_max_num_queries(13):
        resp = client.get(URL)
    assert resp.status_code == 200, resp.json()
    assert resp.json()["count"] == 6
    assert resp.json()["results"][0]["body_preview"]
