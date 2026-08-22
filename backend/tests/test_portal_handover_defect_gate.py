"""Дарвозаи «нуқси кушода» дар АНҶОМи супоридан, на танҳо дар оғози он.

*** НУҚСОНИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД ***

``block_on_open_defects`` танҳо дар дохили ``evaluate_handover_readiness``
санҷида мешуд, ва он дарвоза танҳо ба ``… → ready`` васл буд. Дар натиҷа дар
ширкати воқеӣ ду ҷавоби ба ҳам зид дар ЯК лаҳза гирифта шуд:

    GET  …/readiness/  -> blockers: [{"code": "open_defects", …}]
    POST …/transition/ {"to_status": "ready_for_acceptance"} -> 200

Яъне маҳсулот ҳамзамон мегуфт «омода НЕСТ, нуқси кушода ҳаст» ва «омода барои
ҚАБУЛИ МУШТАРӢ аст». ``ready_for_acceptance`` маҳз ҳолатест, ки объектро ба
муштарӣ месупорад — сиёсат бояд маҳз ин ҷо кор кунад.

Ин файл ЧОР чизро мебандад:

1. гузариш ба ``ready_for_acceptance`` бо нуқси кушода РАД мешавад;
2. пас аз ҳалли нуқс ҳамон гузариш МЕГУЗАРАД;
3. ``accept/`` низ дарвоза дорад — нуқс метавонад БАЪД аз
   ``ready_for_acceptance`` пайдо шавад (``add_defect`` ҳолатро тағйир
   намедиҳад);
4. бо ``block_on_open_defects=False`` ҲЕҶ чиз иваз намешавад — муҳофиз аз
   ислоҳи аз ҳад васеъ.
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.utils import timezone

from apps.construction.models_defect import ConstructionDefect, DefectStatus
from apps.portal import services_handover
from apps.portal.models_handover import (
    OPEN_HANDOVER_DEFECT_STATUSES,
    HandoverDefect,
    HandoverStatus,
    PortalHandoverPolicy,
    PropertyHandover,
)

from .portal_handover_fixtures import (
    STAFF_HANDOVERS,
    publish_progress,
    ready_environment,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# --- ёрирасонҳо ---------------------------------------------------------------
def _staff_client(env, auth_client):
    return auth_client(env["owner"], env["company"])


def _row(handover_id) -> PropertyHandover:
    return PropertyHandover.objects.get(pk=handover_id)


def _transition(staff, handover_id, to_status, **extra):
    body = {"to_status": to_status, "expected_version": _row(handover_id).row_version}
    body.update(extra)
    return staff.post(f"{STAFF_HANDOVERS}{handover_id}/transition/", body, format="json")


def _drive_to_inspection(staff, env) -> str:
    """Раванди ТОЗА то ``inspection_in_progress`` — бе ягон нуқс."""
    created = staff.post(STAFF_HANDOVERS, {"property": str(env["link"].pk)}, format="json")
    assert created.status_code == 201, created.content
    handover_id = created.json()["id"]

    publish_progress(env["company"], env["project"], env["owner"])
    assert _transition(staff, handover_id, HandoverStatus.PREPARING).status_code == 200
    assert _transition(staff, handover_id, HandoverStatus.READY).status_code == 200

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
    resp = _transition(staff, handover_id, HandoverStatus.INSPECTION_IN_PROGRESS)
    assert resp.status_code == 200, resp.content
    return handover_id


def _add_defect(staff, handover_id, title="Тарқиши хурд дар девори ошхона") -> dict:
    resp = staff.post(f"{STAFF_HANDOVERS}{handover_id}/defects/", {"title": title}, format="json")
    assert resp.status_code == 201, resp.content
    return resp.json()


def _resolve_defect(handover_id, defect: dict) -> None:
    """Нуқси ВОҚЕИИ Phase 5-ро мебандад ва кэши порталро синхрон мекунад.

    ``resolved_at`` ҲАМРОҲИ ``status`` навишта мешавад: база
    ``ck_defect_resolved_has_timestamp`` дорад ва нуқси «ҳалшудаи» бе вақт
    дар акти таҳвил исбот карда намешавад. Ин маҳз ҳамон сиёсатест, ки
    ``services_defect.resolve_defect`` мебандад — тест онро дар сатҳи модел
    такрор мекунад, то занҷири иҷозат/версия ба ин ҷо ворид нашавад.
    """
    source = ConstructionDefect.objects.get(pk=defect["construction_defect"])
    now = timezone.now()
    source.status = DefectStatus.VERIFIED
    # Ҳарду вақт ҲАМРОҲ навишта мешаванд: модел ду маҳдудияти занҷирӣ дорад
    # (`ck_defect_resolved_has_timestamp` ва `ck_defect_verified_has_timestamp`)
    # ва нуқси «тасдиқшудаи» бе вақт дар акти таҳвил исбот карда намешавад.
    source.resolved_at = now
    source.verified_at = now
    source.save(update_fields=["status", "resolved_at", "verified_at"])
    services_handover.sync_handover_defects(_row(handover_id))


def _readiness_codes(staff, handover_id) -> set[str]:
    resp = staff.get(f"{STAFF_HANDOVERS}{handover_id}/readiness/")
    assert resp.status_code == 200, resp.content
    return {row["code"] for row in resp.json()["blockers"]}


# =============================================================================
# 1. ҶОНИ ИСЛОҲ — ``readiness`` ва гузариш ЯК ҳақиқат медиҳанд
# =============================================================================
def test_open_defect_blocks_ready_for_acceptance(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hdg-block")
    staff = _staff_client(env, auth_client)
    handover_id = _drive_to_inspection(staff, env)
    _add_defect(staff, handover_id)

    # Ду ҷавоб бояд ЯК гапро гӯянд.
    assert "open_defects" in _readiness_codes(staff, handover_id)

    blocked = _transition(staff, handover_id, HandoverStatus.READY_FOR_ACCEPTANCE)
    assert blocked.status_code == 422, blocked.content
    error = blocked.json()["error"]
    assert error["code"] == "handover_not_ready"
    blockers = error["details"]["blockers"]
    assert [row["code"] for row in blockers] == ["open_defects"]
    assert blockers[0]["count"] == 1
    # Гузариш иҷро НАШУД.
    assert _row(handover_id).status == HandoverStatus.INSPECTION_IN_PROGRESS


def test_transition_passes_once_the_defect_is_resolved(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hdg-resolved")
    staff = _staff_client(env, auth_client)
    handover_id = _drive_to_inspection(staff, env)
    defect = _add_defect(staff, handover_id)

    assert _transition(staff, handover_id, HandoverStatus.READY_FOR_ACCEPTANCE).status_code == 422

    _resolve_defect(handover_id, defect)

    assert "open_defects" not in _readiness_codes(staff, handover_id)
    allowed = _transition(staff, handover_id, HandoverStatus.READY_FOR_ACCEPTANCE)
    assert allowed.status_code == 200, allowed.content
    assert _row(handover_id).status == HandoverStatus.READY_FOR_ACCEPTANCE


def test_the_second_route_into_ready_for_acceptance_is_gated_too(api, make_company, auth_client):
    """``awaiting_resolution → ready_for_acceptance`` — ҳамон ҳолати ниҳоӣ."""
    env = ready_environment(api, make_company, slug="hdg-second")
    staff = _staff_client(env, auth_client)
    handover_id = _drive_to_inspection(staff, env)
    _add_defect(staff, handover_id)

    assert _transition(staff, handover_id, HandoverStatus.ISSUES_FOUND).status_code == 200
    assert _transition(staff, handover_id, HandoverStatus.AWAITING_RESOLUTION).status_code == 200

    blocked = _transition(staff, handover_id, HandoverStatus.READY_FOR_ACCEPTANCE)
    assert blocked.status_code == 422, blocked.content
    assert blocked.json()["error"]["code"] == "handover_not_ready"
    assert _row(handover_id).status == HandoverStatus.AWAITING_RESOLUTION


# =============================================================================
# 2. Роҳи ``accept/`` — нуқс БАЪД аз ``ready_for_acceptance`` пайдо мешавад
# =============================================================================
def test_accept_is_refused_when_a_defect_appears_after_ready_for_acceptance(
    api, make_company, auth_client
):
    env = ready_environment(api, make_company, slug="hdg-accept")
    staff = _staff_client(env, auth_client)
    handover_id = _drive_to_inspection(staff, env)
    assert _transition(staff, handover_id, HandoverStatus.READY_FOR_ACCEPTANCE).status_code == 200

    # ``add_defect`` ҳолати супоридро тағйир НАМЕДИҲАД — раванд дар ҳамон
    # ``ready_for_acceptance`` мемонад.
    defect = _add_defect(staff, handover_id)
    assert _row(handover_id).status == HandoverStatus.READY_FOR_ACCEPTANCE

    denied = staff.post(
        f"{STAFF_HANDOVERS}{handover_id}/accept/",
        {"expected_version": _row(handover_id).row_version},
        format="json",
    )
    assert denied.status_code == 422, denied.content
    assert denied.json()["error"]["code"] == "handover_not_ready"
    assert [row["code"] for row in denied.json()["error"]["details"]["blockers"]] == [
        "open_defects"
    ]

    _resolve_defect(handover_id, defect)
    allowed = staff.post(
        f"{STAFF_HANDOVERS}{handover_id}/accept/",
        {"expected_version": _row(handover_id).row_version},
        format="json",
    )
    assert allowed.status_code == 200, allowed.content


# =============================================================================
# 3. Муҳофиз аз ислоҳи аз ҳад васеъ
# =============================================================================
def test_policy_off_changes_nothing(api, make_company, auth_client):
    """``block_on_open_defects=False`` — ширкат ошкоро гуфтааст «намебандад»."""
    env = ready_environment(api, make_company, slug="hdg-policy-off")
    PortalHandoverPolicy.objects.create(
        company=env["company"],
        block_on_open_defects=False,
        created_by=env["owner"],
        updated_by=env["owner"],
    )
    staff = _staff_client(env, auth_client)
    handover_id = _drive_to_inspection(staff, env)
    _add_defect(staff, handover_id)

    assert "open_defects" not in _readiness_codes(staff, handover_id)
    allowed = _transition(staff, handover_id, HandoverStatus.READY_FOR_ACCEPTANCE)
    assert allowed.status_code == 200, allowed.content

    accepted = staff.post(
        f"{STAFF_HANDOVERS}{handover_id}/accept/",
        {"expected_version": _row(handover_id).row_version},
        format="json",
    )
    assert accepted.status_code == 200, accepted.content


# =============================================================================
# Кӯҳнашавии кэш — дарвоза набояд аз `status_cache` вобаста бошад
# =============================================================================
def test_the_gate_sees_a_resolved_defect_without_opening_the_defects_tab(
    api, make_company, auth_client
):
    """Ҳалли нуқс бояд ФАВРАН дарвозаро кушояд.

    *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***

    ``status_cache``-ро танҳо ``sync_handover_defects`` менависад ва он аз
    ``GET /defects/`` даъват мешавад — на аз ``readiness/``. То ин ислоҳ
    занҷири зерин дар стеки ЗИНДА чунин буд:

        readiness → ['open_defects']
        GET /defects/ → 'resolved'      ← маҳз ин ҷо кэш нав мешуд
        readiness → []

    Яъне корманд нуқсро ҳал мекард ва омодагӣ ҳамоно «баста» мегуфт, то даме
    ки ӯ ТАСОДУФАН tab-и нуқсҳоро мекушод. Ин тест маҳз он тартибро мехкӯб
    мекунад: байни ҳалли нуқс ва санҷиши омодагӣ ҳеҷ даъвати `/defects/` НЕСТ.
    """
    env = ready_environment(api, make_company, slug="hdg-stale")
    staff = _staff_client(env, auth_client)
    handover_id = _drive_to_inspection(staff, env)
    defect = _add_defect(staff, handover_id)

    assert "open_defects" in _readiness_codes(staff, handover_id)

    # Нуқс дар модули СОХТМОН ҳал мешавад; кэши портал даст намехӯрад.
    source = ConstructionDefect.objects.get(pk=defect["construction_defect"])
    now = timezone.now()
    source.status = DefectStatus.VERIFIED
    source.resolved_at = now
    source.verified_at = now
    source.save(update_fields=["status", "resolved_at", "verified_at"])

    stale = HandoverDefect.objects.get(pk=defect["id"])
    assert (
        stale.status_cache in OPEN_HANDOVER_DEFECT_STATUSES
    ), "пешшарти тест: кэш бояд КӮҲНА монад, вагарна тест чизе исбот намекунад"

    # ҲЕҶ даъвати `/defects/` — рост ба омодагӣ.
    assert "open_defects" not in _readiness_codes(staff, handover_id)
    allowed = _transition(staff, handover_id, HandoverStatus.READY_FOR_ACCEPTANCE)
    assert allowed.status_code == 200, allowed.content
