"""Phase 9.8 — супоридани объект, қабул ва санади он.

Диққати ин файл:

1. **Дарвозаи §63 воқеӣ аст.** ``ready`` бе омодагӣ ``HANDOVER_NOT_READY``
   медиҳад ва рӯйхати сабабҳоро бармегардонад; пас аз бартараф кардани сабаб
   ҳамон дархост мегузарад.
2. **Қабул ТАКРОР намешавад** — ``CUSTOMER_HANDOVER_ALREADY_ACCEPTED`` (409).
3. **Нуқс дар Phase 5 месозад**, вале муштарӣ маълумоти ДОХИЛИИ онро
   намебинад.
4. **Муштарии A раванди B-ро НАМЕБИНАД** — 404, на 403.
"""

from __future__ import annotations

import datetime as dt
import json

import pytest
from django.utils import timezone

from apps.construction.models_defect import ConstructionDefect, DefectStatus
from apps.portal import services_handover
from apps.portal.models_handover import (
    HandoverChecklistItemResult,
    HandoverStatus,
    PortalHandoverPolicy,
    PropertyHandover,
)

from .portal_handover_fixtures import (
    PORTAL_HANDOVER,
    STAFF_HANDOVERS,
    activate,
    make_customer,
    portal_client,
    publish_progress,
    ready_environment,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]

#: Маълумоти ДОХИЛӢ, ки ба сарҳади муштарӣ ҲЕҶ ГОҲ намеравад.
FORBIDDEN_PORTAL_KEYS = (
    "note",
    "blockers_snapshot",
    "construction_defect",
    "assigned_to",
    "internal_note",
    "responsible_party",
    "cancel_reason",
)


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# --- ёрирасонҳо ---------------------------------------------------------------
def _staff_client(env, auth_client):
    """Соҳиб аллакай узвияти ``owner`` дорад (``provision_company``)."""
    return auth_client(env["owner"], env["company"])


def _create_handover(staff, env):
    resp = staff.post(STAFF_HANDOVERS, {"property": str(env["link"].pk)}, format="json")
    assert resp.status_code == 201, resp.content
    return resp.json()


def _transition(staff, handover_id, to_status, version, **extra):
    body = {"to_status": to_status, "expected_version": version}
    body.update(extra)
    return staff.post(f"{STAFF_HANDOVERS}{handover_id}/transition/", body, format="json")


def _row(handover_id) -> PropertyHandover:
    return PropertyHandover.objects.get(pk=handover_id)


def _drive_to_ready(staff, env, handover_id):
    """``not_ready`` → ``preparing`` → ``ready`` бо ҳамаи дарвозаҳо кушода."""
    publish_progress(env["company"], env["project"], env["owner"])
    version = _row(handover_id).row_version
    assert _transition(staff, handover_id, HandoverStatus.PREPARING, version).status_code == 200
    resp = _transition(staff, handover_id, HandoverStatus.READY, _row(handover_id).row_version)
    assert resp.status_code == 200, resp.content
    return resp.json()


def _drive_to_acceptance(staff, env, handover_id):
    _drive_to_ready(staff, env, handover_id)
    schedule = staff.post(
        f"{STAFF_HANDOVERS}{handover_id}/schedule/",
        {
            "scheduled_at": (timezone.now() + dt.timedelta(days=3)).isoformat(),
            "expected_version": _row(handover_id).row_version,
            "location": "Даромадгоҳи 1",
        },
        format="json",
    )
    assert schedule.status_code == 201, schedule.content
    for to_status in (
        HandoverStatus.INSPECTION_IN_PROGRESS,
        HandoverStatus.READY_FOR_ACCEPTANCE,
    ):
        resp = _transition(staff, handover_id, to_status, _row(handover_id).row_version)
        assert resp.status_code == 200, resp.content


# =============================================================================
# 1. Омодагӣ (§63)
# =============================================================================
def test_readiness_reports_every_blocker_at_once(api, make_company, auth_client):
    """Рӯйхат ПУРРА аст: корманд набояд панҷ бор муроҷиат кунад."""
    env = ready_environment(api, make_company, slug="hnd-blockers")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)

    resp = staff.get(f"{STAFF_HANDOVERS}{handover['id']}/readiness/")
    assert resp.status_code == 200, resp.content
    body = resp.json()
    assert body["ready"] is False
    codes = {item["code"] for item in body["blockers"]}
    # Шартнома имзошуда ва қарз нест, вале пешрафт ҳанӯз нашр нашудааст.
    assert "construction_not_ready" in codes
    assert "contract_missing" not in codes


def test_ready_is_refused_while_a_blocker_remains_then_allowed(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-gate")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    handover_id = handover["id"]

    version = _row(handover_id).row_version
    assert _transition(staff, handover_id, HandoverStatus.PREPARING, version).status_code == 200

    blocked = _transition(staff, handover_id, HandoverStatus.READY, _row(handover_id).row_version)
    assert blocked.status_code == 422, blocked.content
    error = blocked.json()["error"]
    assert error["code"] == "handover_not_ready"
    assert any(item["code"] == "construction_not_ready" for item in error["details"]["blockers"])
    # Гузариш иҷро НАШУД — сатр дар ҳолати пештара мемонад.
    assert _row(handover_id).status == HandoverStatus.PREPARING
    # Сабабро endpoint-и ҷудогонаи ``readiness/`` дар сатр сабт мекунад.
    assert staff.get(f"{STAFF_HANDOVERS}{handover_id}/readiness/").status_code == 200
    assert _row(handover_id).blockers_snapshot

    # Сабабро бартараф мекунем — ҳамон дархост мегузарад.
    publish_progress(env["company"], env["project"], env["owner"])
    allowed = _transition(staff, handover_id, HandoverStatus.READY, _row(handover_id).row_version)
    assert allowed.status_code == 200, allowed.content
    assert _row(handover_id).status == HandoverStatus.READY
    assert _row(handover_id).blockers_snapshot == []


def test_payment_policy_is_company_configurable(api, make_company, auth_client):
    """``PortalHandoverPolicy`` пешфарзи ``settings``-ро бознависӣ мекунад."""
    env = ready_environment(api, make_company, slug="hnd-policy")
    PortalHandoverPolicy.objects.create(
        company=env["company"],
        payment_policy=PortalHandoverPolicy.PaymentPolicy.FULLY_PAID,
        progress_threshold_percent=50,
    )
    publish_progress(env["company"], env["project"], env["owner"], percent="60.00")
    result = services_handover.evaluate_handover_readiness(env["link"])
    assert result["policy"]["source"] == "company"
    assert result["policy"]["progress_threshold_percent"] == 50
    assert result["ready"] is True


# =============================================================================
# 2. Матритсаи гузариш
# =============================================================================
def test_transition_matrix_rejects_a_forbidden_jump(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-matrix")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    resp = _transition(
        staff, handover["id"], HandoverStatus.COMPLETED, _row(handover["id"]).row_version
    )
    assert resp.status_code == 422, resp.content
    assert resp.json()["error"]["code"] == "handover_transition_invalid"


def test_accepted_cannot_be_set_through_the_generic_transition(api, make_company, auth_client):
    """``accepted`` танҳо аз ``accept/`` — вагарна сатри «қабулшуда бе қабул»."""
    env = ready_environment(api, make_company, slug="hnd-dedicated")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    resp = _transition(
        staff, handover["id"], HandoverStatus.ACCEPTED, _row(handover["id"]).row_version
    )
    assert resp.status_code == 422, resp.content
    assert resp.json()["error"]["details"]["reason"] == "dedicated_endpoint_required"


def test_cancel_requires_a_reason(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-cancel")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    resp = _transition(
        staff, handover["id"], HandoverStatus.CANCELLED, _row(handover["id"]).row_version
    )
    assert resp.status_code == 400, resp.content


def test_only_one_active_handover_per_property(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-single")
    staff = _staff_client(env, auth_client)
    _create_handover(staff, env)
    resp = staff.post(STAFF_HANDOVERS, {"property": str(env["link"].pk)}, format="json")
    assert resp.status_code == 409, resp.content


def test_stale_version_is_refused(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-stale")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    version = _row(handover["id"]).row_version
    assert _transition(staff, handover["id"], HandoverStatus.PREPARING, version).status_code == 200
    again = _transition(staff, handover["id"], HandoverStatus.PREPARING, version)
    assert again.status_code == 409, again.content
    assert again.json()["error"]["code"] == "stale_version"


# =============================================================================
# 3. Вохӯрӣ
# =============================================================================
def test_schedule_moves_to_scheduled_and_rejects_the_past(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-schedule")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    handover_id = handover["id"]
    _drive_to_ready(staff, env, handover_id)

    past = staff.post(
        f"{STAFF_HANDOVERS}{handover_id}/schedule/",
        {
            "scheduled_at": (timezone.now() - dt.timedelta(days=1)).isoformat(),
            "expected_version": _row(handover_id).row_version,
        },
        format="json",
    )
    assert past.status_code == 400, past.content

    ok = staff.post(
        f"{STAFF_HANDOVERS}{handover_id}/schedule/",
        {
            "scheduled_at": (timezone.now() + dt.timedelta(days=2)).isoformat(),
            "expected_version": _row(handover_id).row_version,
        },
        format="json",
    )
    assert ok.status_code == 201, ok.content
    assert _row(handover_id).status == HandoverStatus.SCHEDULED


# =============================================================================
# 4. Нуқс — пул ба Phase 5
# =============================================================================
def test_handover_defect_creates_a_real_construction_defect(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-defect")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)

    resp = staff.post(
        f"{STAFF_HANDOVERS}{handover['id']}/defects/",
        {"title": "Тирезаи ошхона мебандад", "description": "Механизм вайрон аст."},
        format="json",
    )
    assert resp.status_code == 201, resp.content
    body = resp.json()
    assert body["construction_defect"] is not None

    source = ConstructionDefect.objects.get(pk=body["construction_defect"])
    assert source.company_id == env["company"].pk
    assert source.project_id == env["project"].pk
    assert source.location.kind == "unit"
    assert source.location.unit_id == env["unit"].pk
    assert source.status == DefectStatus.OPEN


def test_customer_never_sees_internal_defect_data(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-defect-hide")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    created = staff.post(
        f"{STAFF_HANDOVERS}{handover['id']}/defects/",
        {"title": "Обпартоӣ", "description": "Дар ошхона."},
        format="json",
    ).json()

    source = ConstructionDefect.objects.get(pk=created["construction_defect"])
    source.resolution_note = "ЁДДОШТИ-ДОХИЛӢ-ПУДРАТЧӢ"
    source.responsible_party = "ПУДРАТЧИИ-ДОХИЛӢ"
    source.save(update_fields=["resolution_note", "responsible_party"])

    detail = env["client"].get(f"{PORTAL_HANDOVER}{handover['id']}/")
    assert detail.status_code == 200, detail.content
    raw = json.dumps(detail.json(), ensure_ascii=False)
    assert "ЁДДОШТИ-ДОХИЛӢ-ПУДРАТЧӢ" not in raw
    assert "ПУДРАТЧИИ-ДОХИЛӢ" not in raw
    assert str(source.pk) not in raw
    for key in FORBIDDEN_PORTAL_KEYS:
        assert f'"{key}"' not in raw, key
    # Вале худи нуқс намоён аст — муштарӣ бояд бидонад, ки чӣ ёфтанд.
    assert detail.json()["defects"][0]["title"] == "Обпартоӣ"


def test_open_defect_blocks_readiness(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-defect-block")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    publish_progress(env["company"], env["project"], env["owner"])
    staff.post(
        f"{STAFF_HANDOVERS}{handover['id']}/defects/",
        {"title": "Нуқси кушода"},
        format="json",
    )
    result = services_handover.evaluate_handover_readiness(env["link"])
    assert result["ready"] is False
    assert any(item["code"] == "open_defects" for item in result["blockers"])


# =============================================================================
# 5. Рӯйхати санҷиш
# =============================================================================
def test_checklist_meter_row_requires_a_reading(api, make_company, auth_client):
    from apps.portal.models_handover import (
        HandoverChecklistTemplate,
        HandoverChecklistTemplateItem,
    )

    env = ready_environment(api, make_company, slug="hnd-checklist")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)

    template = HandoverChecklistTemplate.objects.create(
        company=env["company"], name="Стандарт", code="std", is_default=True
    )
    HandoverChecklistTemplateItem.objects.create(
        company=env["company"],
        template=template,
        key="water_meter",
        title="Ҳисобкунаки об",
        requires_reading=True,
    )

    created = staff.post(f"{STAFF_HANDOVERS}{handover['id']}/checklist/", {}, format="json")
    assert created.status_code == 201, created.content
    item_id = created.json()["items"][0]["id"]

    missing = staff.post(
        f"{STAFF_HANDOVERS}{handover['id']}/checklist/",
        {"item": item_id, "result": HandoverChecklistItemResult.OK},
        format="json",
    )
    assert missing.status_code == 400, missing.content

    ok = staff.post(
        f"{STAFF_HANDOVERS}{handover['id']}/checklist/",
        {"item": item_id, "result": HandoverChecklistItemResult.OK, "reading_value": "01234"},
        format="json",
    )
    assert ok.status_code == 200, ok.content


# =============================================================================
# 6. Қабул
# =============================================================================
def test_double_acceptance_completes_and_repeat_is_conflict(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-accept")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    handover_id = handover["id"]
    _drive_to_acceptance(staff, env, handover_id)

    first = env["client"].post(
        f"{PORTAL_HANDOVER}{handover_id}/accept/",
        {"expected_version": _row(handover_id).row_version},
        format="json",
    )
    assert first.status_code == 200, first.content
    assert _row(handover_id).status == HandoverStatus.READY_FOR_ACCEPTANCE

    repeat = env["client"].post(
        f"{PORTAL_HANDOVER}{handover_id}/accept/",
        {"expected_version": _row(handover_id).row_version},
        format="json",
    )
    assert repeat.status_code == 409, repeat.content
    assert repeat.json()["error"]["code"] == "customer_handover_already_accepted"

    staff_accept = staff.post(
        f"{STAFF_HANDOVERS}{handover_id}/accept/",
        {"expected_version": _row(handover_id).row_version},
        format="json",
    )
    assert staff_accept.status_code == 200, staff_accept.content
    row = _row(handover_id)
    assert row.status == HandoverStatus.ACCEPTED
    assert row.accepted_at is not None

    # Пас аз қабули пурра ҳар кӯшиши нав ҳамон 409-ро медиҳад.
    again = env["client"].post(
        f"{PORTAL_HANDOVER}{handover_id}/accept/",
        {"expected_version": row.row_version},
        format="json",
    )
    assert again.status_code == 409, again.content


def test_accept_is_refused_before_ready_for_acceptance(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-accept-early")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    resp = env["client"].post(
        f"{PORTAL_HANDOVER}{handover['id']}/accept/",
        {"expected_version": _row(handover["id"]).row_version},
        format="json",
    )
    assert resp.status_code == 422, resp.content
    assert resp.json()["error"]["code"] == "handover_transition_invalid"


def test_completion_marks_the_property_as_handed_over(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-complete")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    handover_id = handover["id"]
    _drive_to_acceptance(staff, env, handover_id)
    env["client"].post(
        f"{PORTAL_HANDOVER}{handover_id}/accept/",
        {"expected_version": _row(handover_id).row_version},
        format="json",
    )
    staff.post(
        f"{STAFF_HANDOVERS}{handover_id}/accept/",
        {"expected_version": _row(handover_id).row_version},
        format="json",
    )
    done = _transition(staff, handover_id, HandoverStatus.COMPLETED, _row(handover_id).row_version)
    assert done.status_code == 200, done.content

    env["link"].refresh_from_db()
    assert env["link"].status == "handed_over"


# =============================================================================
# 7. Изолятсия
# =============================================================================
def test_customer_cannot_see_another_customers_handover(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-isolation")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)

    stranger = activate(
        api, env["company"], make_customer(env["company"], env["owner"]), env["owner"]
    )
    other = portal_client(env["company"], stranger)

    assert other.get(f"{PORTAL_HANDOVER}{handover['id']}/").status_code == 404
    assert other.get(PORTAL_HANDOVER).json()["results"] == []
    accept = other.post(
        f"{PORTAL_HANDOVER}{handover['id']}/accept/",
        {"expected_version": 1},
        format="json",
    )
    assert accept.status_code == 404, accept.content


def test_staff_of_another_company_cannot_see_the_handover(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-tenant")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)

    rival, rival_owner, _ = make_company("Rival LLC", slug="hnd-rival")
    resp = auth_client(rival_owner, rival).get(f"{STAFF_HANDOVERS}{handover['id']}/")
    assert resp.status_code == 404, resp.content


def test_handover_requires_the_manage_handover_permission(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hnd-perm")
    from apps.memberships.models import Membership
    from apps.permissions.services import assign_role, create_default_scope

    from .portal_handover_fixtures import next_seq

    user = env["owner"]
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)

    # ``sales_manager`` ``customers.view``-ро дорад, вале ``manage_handover``-ро НЕ.
    from apps.accounts.models import User

    agent = User.objects.create_user(
        email=f"agent{next_seq()}@example.com", password="Str0ng-Passw0rd!"
    )
    membership = Membership.objects.create(
        company=env["company"], user=agent, status=Membership.Status.ACTIVE
    )
    assign_role(membership, "sales_manager")
    create_default_scope(membership, "company")
    client = auth_client(agent, env["company"])

    assert client.get(f"{STAFF_HANDOVERS}{handover['id']}/").status_code == 200
    denied = client.post(
        f"{STAFF_HANDOVERS}{handover['id']}/transition/",
        {"to_status": HandoverStatus.PREPARING, "expected_version": 1},
        format="json",
    )
    assert denied.status_code == 403, denied.content
    assert denied.json()["error"]["details"]["required_permission"] == "customers.manage_handover"
    assert user is not None
