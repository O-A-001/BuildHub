"""Шаблони рӯйхати санҷиши супоридан — идора аз API (``/customers/handover-templates/``).

*** КАМБУДИИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД ***

``HandoverChecklistTemplate`` аз рӯзи сохта шуданаш ТАНҲО аз ``seed_portal``
сохта мешуд: на endpoint, на UI. Дар ҳар ширкати ВОҚЕӢ (яъне бе seed-и
намоишӣ) ин маънои ҳамин буд:

    POST /customers/handovers/{id}/checklist/  → 201
    GET  /customers/handovers/{id}/checklist/  → 200, 0 банд

Санҷиши супоридан — ядрои тамоми ҷараён — бе ҳеҷ банд маънои худро гум
мекард: нуқс аз куҷо ёфта мешавад, агар ҳеҷ банде барои санҷидан набошад?

Диққати ин файл:

1. Шаблон аз API сохта мешавад ва рӯйхати НАВ акнун бандҳои ВОҚЕӢ мегирад —
   ҶОНИ ислоҳ.
2. **SNAPSHOT**: тағйири шаблон пас аз сохтани рӯйхат ба рӯйхати КӮҲНА ҳеҷ
   дахл надорад. Ин на кафолати нав, балки кафолати АЛЛАКАЙ мавҷуда дар
   ``build_checklist`` аст — ин ҷо бо тест мехкӯб мешавад.
3. ``reorder`` тартибро ҳам дар рӯйхати идора, ҳам дар рӯйхати НАВи санҷиш
   тағйир медиҳад.
4. Бойгонӣ шаблонро аз интихоби ХУДКОР мебарорад; шаблони ПЕШФАРЗ нест карда
   НАМЕШАВАД.
5. «Шаблон нест» аз «шаблон холӣ» ФАРҚ мекунад — ду камбудии гуногун, ду
   амали гуногун.
6. Доираи ЛОИҲА аз доираи ШИРКАТ болотар аст.
7. tenant-и бегона → 404 (на 403); версияи кӯҳна → 409.
"""

from __future__ import annotations

import pytest

from apps.portal import services_property
from apps.portal.models_handover import HandoverChecklistTemplate

from .portal_handover_fixtures import (
    STAFF_HANDOVERS,
    build_tree,
    ready_environment,
    staff_member,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]

TEMPLATES = "/api/v1/customers/handover-templates/"
TEMPLATE_ITEMS = "/api/v1/customers/handover-template-items/"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# =============================================================================
# Ёрирасонҳо
# =============================================================================
def _staff(env, auth_client):
    return auth_client(env["owner"], env["company"])


def _make_template(staff, **overrides):
    body = {"name": "Рӯйхати стандартӣ", "code": "STD", "is_default": True}
    body.update(overrides)
    resp = staff.post(TEMPLATES, body, format="json")
    assert resp.status_code == 201, resp.content
    return resp.json()


def _add_item(staff, template, key, title, **overrides):
    body = {"template": template["id"], "key": key, "title": title}
    body.update(overrides)
    resp = staff.post(TEMPLATE_ITEMS, body, format="json")
    assert resp.status_code == 201, resp.content
    return resp.json()


def _create_handover(staff, link_id):
    resp = staff.post(STAFF_HANDOVERS, {"property": str(link_id)}, format="json")
    assert resp.status_code == 201, resp.content
    return resp.json()


def _build_checklist(staff, handover_id, body=None):
    resp = staff.post(f"{STAFF_HANDOVERS}{handover_id}/checklist/", body or {}, format="json")
    return resp


def _read_checklist(staff, handover_id):
    resp = staff.get(f"{STAFF_HANDOVERS}{handover_id}/checklist/")
    assert resp.status_code == 200, resp.content
    return resp.json()


def _titles(payload) -> list[str]:
    return [row["title"] for row in payload["items"]]


def _second_link(env):
    """Объекти ДУЮМи ҳамон муштарӣ — барои супоридани дуюм.

    ``uq_property_handover_active`` як раванди фаъолро ба як объект иҷозат
    медиҳад, бинобар ин ҳар супоридани нав объекти нав мехоҳад.
    """
    _project, _building, unit = build_tree(env["company"])
    return services_property.link_property(
        company=env["company"], customer=env["customer"], unit=unit, actor=env["owner"]
    )


# =============================================================================
# 1. Идораи шаблон
# =============================================================================
def test_template_created_with_items_and_listed(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)

    template = _make_template(staff, description="Санҷиши қабули квартира")
    assert template["is_default"] is True
    assert template["items_count"] == 0
    assert template["project"] is None
    # 【РЕГРЕССИЯИ СТЕНДИ ЗИНДА】``safe_json`` калиди ``code``-ро СЕКРЕТ
    # мешуморад ва ҷавоби ``POST`` ``"***"`` бармегардонд, дар ҳоле ки ҳамон
    # сатр дар ``GET`` рамзи ВОҚЕИРО медод. UI пас аз сохтан рамзи хондашуда
    # намедид.
    assert template["code"] == "STD"

    _add_item(staff, template, "walls", "Ҳолати деворҳо")
    _add_item(staff, template, "water_meter", "Ҳисобкунаки об", requires_reading=True)

    listed = staff.get(TEMPLATES)
    assert listed.status_code == 200, listed.content
    rows = listed.json()["results"]
    assert len(rows) == 1
    assert rows[0]["items_count"] == 2
    assert [row["title"] for row in rows[0]["items"]] == ["Ҳолати деворҳо", "Ҳисобкунаки об"]
    # Бе ``sort_order`` банд ба ОХИР меафтад — тартиб пешгӯишаванда аст.
    assert [row["sort_order"] for row in rows[0]["items"]] == [1, 2]


def test_template_item_edited(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)
    template = _make_template(staff)
    item = _add_item(staff, template, "walls", "Ҳолати деворҳо")

    resp = staff.patch(
        f"{TEMPLATE_ITEMS}{item['id']}/",
        {"title": "Деворҳо ва андова", "expected_version": item["row_version"]},
        format="json",
    )
    assert resp.status_code == 200, resp.content
    assert resp.json()["title"] == "Деворҳо ва андова"
    assert resp.json()["row_version"] == item["row_version"] + 1


def test_duplicate_code_is_rejected_not_500(api, make_company, auth_client):
    """Constraint-и база шарти ``deleted_at`` дорад → DRF онро худаш намебинад."""
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)
    _make_template(staff, code="STD")

    resp = staff.post(
        TEMPLATES, {"name": "Дуюм", "code": "STD", "is_default": False}, format="json"
    )
    assert resp.status_code == 400, resp.content
    assert {row["field"] for row in resp.json()["error"]["details"]} == {"code"}


# =============================================================================
# 2. Reorder
# =============================================================================
def test_reorder_changes_order_in_list_and_in_new_checklist(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)

    template = _make_template(staff)
    first = _add_item(staff, template, "walls", "Деворҳо")
    second = _add_item(staff, template, "keys", "Калидҳо")

    resp = staff.post(
        f"{TEMPLATES}{template['id']}/reorder-items/",
        {
            "items": [
                {
                    "item": second["id"],
                    "sort_order": 1,
                    "expected_version": second["row_version"],
                },
                {"item": first["id"], "sort_order": 2, "expected_version": first["row_version"]},
            ]
        },
        format="json",
    )
    assert resp.status_code == 200, resp.content
    assert [row["title"] for row in resp.json()["items"]] == ["Калидҳо", "Деворҳо"]

    # Тартиби НАВ дар рӯйхати ВОҚЕИИ супоридан низ риоя мешавад — вагарна
    # reorder танҳо дар экран кор мекард.
    handover = _create_handover(staff, env["link"].pk)
    created = _build_checklist(staff, handover["id"])
    assert created.status_code == 201, created.content
    assert _titles(created.json()) == ["Калидҳо", "Деворҳо"]


def test_reorder_with_stale_item_version_conflicts(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)
    template = _make_template(staff)
    item = _add_item(staff, template, "walls", "Деворҳо")

    resp = staff.post(
        f"{TEMPLATES}{template['id']}/reorder-items/",
        {"items": [{"item": item["id"], "sort_order": 5, "expected_version": 99}]},
        format="json",
    )
    assert resp.status_code == 409, resp.content
    assert resp.json()["error"]["code"] == "stale_version"


def test_reorder_rejects_item_of_another_template(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)
    one = _make_template(staff, code="ONE")
    two = _make_template(staff, code="TWO", is_default=False)
    stranger = _add_item(staff, two, "walls", "Деворҳо")

    resp = staff.post(
        f"{TEMPLATES}{one['id']}/reorder-items/",
        {
            "items": [
                {
                    "item": stranger["id"],
                    "sort_order": 1,
                    "expected_version": stranger["row_version"],
                }
            ]
        },
        format="json",
    )
    assert resp.status_code == 404, resp.content


# =============================================================================
# 3. Бойгонӣ ва ҳимояи шаблони пешфарз
# =============================================================================
def test_archive_removes_template_from_auto_selection(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)
    template = _make_template(staff)
    _add_item(staff, template, "walls", "Деворҳо")

    archived = staff.post(
        f"{TEMPLATES}{template['id']}/archive/",
        {"expected_version": template["row_version"]},
        format="json",
    )
    assert archived.status_code == 200, archived.content
    body = archived.json()
    assert body["archived_at"] is not None
    assert body["is_active"] is False
    # Ҷои пешфарз озод мешавад — вагарна шаблони нав пешфарз шуда наметавонист.
    assert body["is_default"] is False

    handover = _create_handover(staff, env["link"].pk)
    state = _read_checklist(staff, handover["id"])
    assert state["template_state"] == "missing"

    created = _build_checklist(staff, handover["id"])
    assert created.status_code == 201, created.content
    assert created.json()["items"] == []
    assert created.json()["template_state"] == "missing"


def test_default_template_cannot_be_deleted(api, make_company, auth_client):
    """Ҳимояи «пешфарз/системавӣ hard delete намешавад» дар сатҳи SERVICE."""
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)
    template = _make_template(staff)

    resp = staff.delete(
        f"{TEMPLATES}{template['id']}/",
        {"expected_version": template["row_version"]},
        format="json",
    )
    assert resp.status_code == 409, resp.content
    assert resp.json()["error"]["details"]["reason"] == "default_template_protected"
    assert HandoverChecklistTemplate.objects.filter(pk=template["id"]).exists()


def test_non_default_template_can_be_deleted_after_demotion(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)
    template = _make_template(staff)

    demoted = staff.patch(
        f"{TEMPLATES}{template['id']}/",
        {"is_default": False, "expected_version": template["row_version"]},
        format="json",
    )
    assert demoted.status_code == 200, demoted.content

    resp = staff.delete(
        f"{TEMPLATES}{template['id']}/",
        {"expected_version": demoted.json()["row_version"]},
        format="json",
    )
    assert resp.status_code == 204, resp.content
    assert not HandoverChecklistTemplate.objects.filter(pk=template["id"]).exists()


def test_second_default_demotes_the_first(api, make_company, auth_client):
    """Constraint-и «як пешфарз ба як доира» набояд ба 500 барад."""
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)
    first = _make_template(staff, code="ONE")
    second = _make_template(staff, code="TWO", name="Дуюм")

    assert second["is_default"] is True
    refreshed = staff.get(f"{TEMPLATES}{first['id']}/")
    assert refreshed.status_code == 200, refreshed.content
    assert refreshed.json()["is_default"] is False


# =============================================================================
# 4. ҶОНИ ИСЛОҲ — рӯйхати санҷиш акнун бандҳои ВОҚЕӢ мегирад
# =============================================================================
def test_checklist_now_gets_real_items(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)

    template = _make_template(staff)
    _add_item(staff, template, "walls", "Ҳолати деворҳо")
    _add_item(staff, template, "windows", "Тирезаҳо ва дарҳо")
    _add_item(staff, template, "water_meter", "Ҳисобкунаки об", requires_reading=True)

    handover = _create_handover(staff, env["link"].pk)
    created = _build_checklist(staff, handover["id"])
    assert created.status_code == 201, created.content
    body = created.json()

    assert body["template_state"] == "ready"
    assert body["template_name"] == "Рӯйхати стандартӣ"
    assert _titles(body) == ["Ҳолати деворҳо", "Тирезаҳо ва дарҳо", "Ҳисобкунаки об"]
    assert [row["requires_reading"] for row in body["items"]] == [False, False, True]
    assert {row["result"] for row in body["items"]} == {"pending"}


def test_checklist_state_missing_differs_from_empty(api, make_company, auth_client):
    """Ду камбудии ГУНОГУН, ду матни гуногун дар UI."""
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)

    handover = _create_handover(staff, env["link"].pk)
    # (а) ҳеҷ шаблон нест.
    assert _read_checklist(staff, handover["id"])["template_state"] == "missing"

    # (б) шаблон ҲАСТ, вале ҳеҷ банд надорад.
    _make_template(staff)
    peek = _read_checklist(staff, handover["id"])
    assert peek["template_state"] == "empty"
    assert peek["template_name"] == "Рӯйхати стандартӣ"

    # (в) шаблон банд гирифт.
    template = staff.get(TEMPLATES).json()["results"][0]
    _add_item(staff, template, "walls", "Деворҳо")
    assert _read_checklist(staff, handover["id"])["template_state"] == "ready"


# =============================================================================
# 5. SNAPSHOT — тағйири шаблон рӯйхати КӮҲНАРО вайрон намекунад
# =============================================================================
def test_template_change_does_not_touch_existing_checklist(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)

    template = _make_template(staff)
    walls = _add_item(staff, template, "walls", "Ҳолати деворҳо")
    keys = _add_item(staff, template, "keys", "Супоридани калидҳо")

    old_handover = _create_handover(staff, env["link"].pk)
    old = _build_checklist(staff, old_handover["id"]).json()
    assert _titles(old) == ["Ҳолати деворҳо", "Супоридани калидҳо"]

    # --- шаблон ПУРРА тағйир меёбад ------------------------------------------
    renamed = staff.patch(
        f"{TEMPLATE_ITEMS}{walls['id']}/",
        {"title": "НОМИ ТАМОМАН ДИГАР", "expected_version": walls["row_version"]},
        format="json",
    )
    assert renamed.status_code == 200, renamed.content

    removed = staff.delete(
        f"{TEMPLATE_ITEMS}{keys['id']}/",
        {"expected_version": keys["row_version"]},
        format="json",
    )
    assert removed.status_code == 204, removed.content

    _add_item(staff, template, "balcony", "Балкон")

    tpl_renamed = staff.patch(
        f"{TEMPLATES}{template['id']}/",
        {"name": "Шаблони соли нав", "expected_version": template["row_version"]},
        format="json",
    )
    assert tpl_renamed.status_code == 200, tpl_renamed.content

    # --- рӯйхати КӮҲНА бетағйир мондааст --------------------------------------
    frozen = _read_checklist(staff, old_handover["id"])
    assert _titles(frozen) == ["Ҳолати деворҳо", "Супоридани калидҳо"]
    assert frozen["template_name"] == "Рӯйхати стандартӣ"

    # --- вале рӯйхати НАВ шаблони НАВро мегирад -------------------------------
    new_handover = _create_handover(staff, _second_link(env).pk)
    fresh = _build_checklist(staff, new_handover["id"]).json()
    assert _titles(fresh) == ["НОМИ ТАМОМАН ДИГАР", "Балкон"]
    assert fresh["template_name"] == "Шаблони соли нав"


def test_deleted_template_keeps_old_checklist_name(api, make_company, auth_client):
    """``template`` FK ``SET_NULL`` аст — ном бояд дар snapshot монад."""
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)

    template = _make_template(staff)
    _add_item(staff, template, "walls", "Деворҳо")
    handover = _create_handover(staff, env["link"].pk)
    _build_checklist(staff, handover["id"])

    demoted = staff.patch(
        f"{TEMPLATES}{template['id']}/",
        {"is_default": False, "expected_version": template["row_version"]},
        format="json",
    ).json()
    staff.delete(
        f"{TEMPLATES}{template['id']}/",
        {"expected_version": demoted["row_version"]},
        format="json",
    )

    frozen = _read_checklist(staff, handover["id"])
    assert _titles(frozen) == ["Деворҳо"]
    assert frozen["template_name"] == "Рӯйхати стандартӣ"
    # ``missing`` НАМЕШАВАД: он вақт шаблон БУД ва номаш дар санад мондааст.
    assert frozen["template_state"] == "ready"


# =============================================================================
# 6. Доираи лоиҳа
# =============================================================================
def test_project_template_wins_over_company_template(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)

    company_wide = _make_template(staff, code="COMPANY", name="Умумиишкатӣ")
    _add_item(staff, company_wide, "walls", "Банди умумӣ")

    scoped = _make_template(
        staff,
        code="PROJECT",
        name="Барои лоиҳа",
        project=str(env["project"].pk),
    )
    _add_item(staff, scoped, "atrium", "Банди лоиҳавӣ")

    # Ду пешфарз дар ду доира — ҳарду боқӣ мемонанд.
    assert staff.get(f"{TEMPLATES}{company_wide['id']}/").json()["is_default"] is True
    assert scoped["is_default"] is True

    handover = _create_handover(staff, env["link"].pk)
    created = _build_checklist(staff, handover["id"]).json()
    assert _titles(created) == ["Банди лоиҳавӣ"]
    assert created["template_name"] == "Барои лоиҳа"


# =============================================================================
# 7. Сарҳадҳо: tenant, version, иҷозат
# =============================================================================
def test_foreign_tenant_template_is_not_found(api, make_company, auth_client):
    mine = ready_environment(api, make_company)
    theirs = ready_environment(api, make_company)

    stranger_staff = _staff(theirs, auth_client)
    stranger = _make_template(stranger_staff, code="THEIRS")
    stranger_item = _add_item(stranger_staff, stranger, "walls", "Деворҳо")

    staff = _staff(mine, auth_client)
    assert staff.get(f"{TEMPLATES}{stranger['id']}/").status_code == 404
    assert staff.get(f"{TEMPLATE_ITEMS}{stranger_item['id']}/").status_code == 404
    # Рӯйхат ҳам сатри бегонаро намебинад.
    assert staff.get(TEMPLATES).json()["results"] == []

    patched = staff.patch(
        f"{TEMPLATES}{stranger['id']}/",
        {"name": "Ғасб", "expected_version": stranger["row_version"]},
        format="json",
    )
    assert patched.status_code == 404, patched.content

    reordered = staff.post(
        f"{TEMPLATES}{stranger['id']}/reorder-items/",
        {
            "items": [
                {
                    "item": stranger_item["id"],
                    "sort_order": 9,
                    "expected_version": stranger_item["row_version"],
                }
            ]
        },
        format="json",
    )
    assert reordered.status_code == 404, reordered.content


def test_stale_version_conflicts(api, make_company, auth_client):
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)
    template = _make_template(staff)

    resp = staff.patch(
        f"{TEMPLATES}{template['id']}/",
        {"name": "Номи нав", "expected_version": template["row_version"] + 5},
        format="json",
    )
    assert resp.status_code == 409, resp.content
    assert resp.json()["error"]["code"] == "stale_version"


def test_manage_permission_is_required_for_writes(api, make_company, auth_client, make_user):
    env = ready_environment(api, make_company)
    owner_staff = _staff(env, auth_client)
    template = _make_template(owner_staff)

    # ``sales_manager`` = ``_CUSTOMERS_OPERATE``: ``customers.view`` ҳаст,
    # ``customers.manage_handover`` НЕСТ — маҳз ҳамон корманде, ки бояд САБАБи
    # холӣ будани рӯйхатро бинад, вале шаблонро тағйир дода натавонад.
    viewer = make_user()
    staff_member(env["company"], viewer, role="sales_manager")
    viewer_client = auth_client(viewer, env["company"])

    listed = viewer_client.get(TEMPLATES)
    assert listed.status_code == 200, listed.content
    assert len(listed.json()["results"]) == 1

    created = viewer_client.post(TEMPLATES, {"name": "Аз они ман", "code": "MINE"}, format="json")
    assert created.status_code == 403, created.content

    patched = viewer_client.patch(
        f"{TEMPLATES}{template['id']}/",
        {"name": "Ғасб", "expected_version": template["row_version"]},
        format="json",
    )
    assert patched.status_code == 403, patched.content


def test_inactive_template_cannot_be_used_explicitly(api, make_company, auth_client):
    """Бойгонӣ бояд ҳам интихоби ХУДКОР, ҳам интихоби ОШКОРОро бандад."""
    env = ready_environment(api, make_company)
    staff = _staff(env, auth_client)
    template = _make_template(staff)
    _add_item(staff, template, "walls", "Деворҳо")
    archived = staff.post(
        f"{TEMPLATES}{template['id']}/archive/",
        {"expected_version": template["row_version"]},
        format="json",
    )
    assert archived.status_code == 200, archived.content

    handover = _create_handover(staff, env["link"].pk)
    resp = _build_checklist(staff, handover["id"], {"template": template["id"]})
    assert resp.status_code == 400, resp.content
    assert {row["field"] for row in resp.json()["error"]["details"]} == {"template"}
