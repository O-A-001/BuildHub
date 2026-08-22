"""Сиёсати супоридани ШИРКАТ — endpoint-и кормандӣ (``/customers/handover-policy/``).

``PortalHandoverPolicy`` аз рӯзи сохта шуданаш «қарори ТИҶОРАТии ҳар ширкат»-ро
эълон мекард, вале ҳеҷ endpoint надошт: онро танҳо Django admin ё seed иваз
карда метавонист. Ин файл маҳз ҳамон холигиро мебандад ва ЯК саволи амалиро
исбот мекунад: пас аз ``PATCH`` дарвозаи омодагӣ ФАВРАН рафтори нав мегирад.

Диққати ин файл:

1. ``GET`` ҳатто вақте сатр ҳанӯз нест ҷавоб медиҳад (ва онро аз сиёсати
   АЛЛАКАЙ АМАЛКУНАНДА месозад — рафтори дарвоза тағйир намеёбад).
2. ``PATCH`` ҳадро паст мекунад -> ``readiness/`` фавран
   ``construction_not_ready``-ро гум мекунад — ҶОНИ ислоҳ.
3. Ҳадди 0 дарвозаи сохтмонро ПУРРА хомӯш мекунад, ҳатто вақте ҳеҷ нашри
   пешрафт вуҷуд надорад — ҳамон ҳолати ширкате, ки модули WBS-ро истифода
   намебарад.
4. Ҳудуди БАЗА (``<=100``, ``>=1``) хатои ФАҲМО медиҳанд, на 500.
5. Версияи кӯҳна -> 409 ``stale_version``; бе иҷозат -> 403; tenant-и бегона
   -> 404 (на 403).
"""

from __future__ import annotations

import pytest

from apps.portal.models_handover import PortalHandoverPolicy

from .portal_handover_fixtures import (
    STAFF_HANDOVERS,
    publish_progress,
    ready_environment,
    staff_member,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]

POLICY_URL = "/api/v1/customers/handover-policy/"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# --- ёрирасонҳо ---------------------------------------------------------------
def _staff_client(env, auth_client):
    return auth_client(env["owner"], env["company"])


def _create_handover(staff, env):
    resp = staff.post(STAFF_HANDOVERS, {"property": str(env["link"].pk)}, format="json")
    assert resp.status_code == 201, resp.content
    return resp.json()


def _blocker_codes(staff, handover_id) -> set[str]:
    resp = staff.get(f"{STAFF_HANDOVERS}{handover_id}/readiness/")
    assert resp.status_code == 200, resp.content
    return {row["code"] for row in resp.json()["blockers"]}


def _patch(staff, policy, body):
    return staff.patch(
        f"{POLICY_URL}{policy['id']}/",
        {**body, "expected_version": policy["row_version"]},
        format="json",
    )


# =============================================================================
# 1. Хониш
# =============================================================================
def _error_fields(resp) -> set[str]:
    """Номи майдонҳо аз ``details``.

    ``details`` РӮЙХАТи ``{"field", "code", "message"}`` аст, на луғати
    калиддор — ``"x" in details`` ҳамеша ``False`` медод ва тест сабзи
    бардурӯғ намедод, балки сурхи бардурӯғ.
    """
    return {row["field"] for row in resp.json()["error"]["details"]}


def test_get_returns_policy_even_when_no_row_exists(api, make_company, auth_client):
    """Сатр ИХТИЁРӢ буд — ``GET`` набояд 404 диҳад."""
    env = ready_environment(api, make_company, slug="hpol-get")
    # Сатрро ОШКОРО тоза мекунем: муҳити омода метавонад онро аллакай моддӣ
    # карда бошад (`materialise_policy`), ва мақсади ин тест маҳз рафтори
    # «сатр НЕСТ» аст, на тартиби сохта шудани муҳит.
    PortalHandoverPolicy.objects.for_company(env["company"]).delete()
    assert not PortalHandoverPolicy.objects.for_company(env["company"]).exists()

    staff = _staff_client(env, auth_client)
    resp = staff.get(POLICY_URL)
    assert resp.status_code == 200, resp.content
    body = resp.json()

    # Ин РӮЙХАТ нест — худи объект (singleton).
    assert "results" not in body
    assert body["progress_threshold_percent"] == 100
    assert body["payment_policy"] == "no_overdue"
    assert body["warranty_months"] == 24
    # Сатри НАВ дар ин лоиҳа аз `1` оғоз мешавад, на аз `0` (`VersionedModel`).
    # `GET` сатрро моддӣ мекунад — ниг. `materialise_policy`: он ҳамон
    # сиёсатеро менависад, ки АЛЛАКАЙ амал мекард, бинобар ин рафтори дарвоза
    # тағйир намеёбад.
    assert body["row_version"] == 1

    # Сатр моддӣ шуд — ``PATCH`` акнун ``id`` ва ``row_version`` дорад.
    assert PortalHandoverPolicy.objects.for_company(env["company"]).count() == 1

    # Дуюмбора хондан сатри ДУЮМ намесозад ва ҳамон ``id``-ро медиҳад.
    again = staff.get(POLICY_URL)
    assert again.status_code == 200, again.content
    assert again.json()["id"] == body["id"]
    assert PortalHandoverPolicy.objects.for_company(env["company"]).count() == 1


def test_materialising_the_row_does_not_change_the_gate(api, make_company, auth_client):
    """Кушодани саҳифа набояд рафтори дарвозаро иваз кунад."""
    env = ready_environment(api, make_company, slug="hpol-neutral")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    publish_progress(env["company"], env["project"], env["owner"], percent="60.00")

    before = _blocker_codes(staff, handover["id"])
    assert staff.get(POLICY_URL).status_code == 200
    after = _blocker_codes(staff, handover["id"])
    assert before == after


# =============================================================================
# 2. ҶОНИ ИСЛОҲ — ``PATCH`` фавран ба ``readiness/`` мерасад
# =============================================================================
def test_patch_threshold_immediately_changes_readiness(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hpol-live")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)
    # Пешрафт нашр шуд, вале аз ҳадди пешфарзи 100 камтар.
    publish_progress(env["company"], env["project"], env["owner"], percent="60.00")

    assert "construction_not_ready" in _blocker_codes(staff, handover["id"])

    policy = staff.get(POLICY_URL).json()
    resp = _patch(staff, policy, {"progress_threshold_percent": 50})
    assert resp.status_code == 200, resp.content
    assert resp.json()["progress_threshold_percent"] == 50
    assert resp.json()["row_version"] == policy["row_version"] + 1

    assert "construction_not_ready" not in _blocker_codes(staff, handover["id"])


def test_zero_threshold_unblocks_a_company_without_published_progress(
    api, make_company, auth_client
):
    """Ширкати бе модули WBS: нашри пешрафт УМУМАН нест.

    Ин маҳз ҳолати ширкати воқеӣ аст — то ин ислоҳ шохаи «нашр нест» ҳадди
    сиёсатро намепурсид ва ҳеҷ объект ҳеҷ гоҳ супорида намешуд.
    """
    env = ready_environment(api, make_company, slug="hpol-nowbs")
    staff = _staff_client(env, auth_client)
    handover = _create_handover(staff, env)

    assert "construction_not_ready" in _blocker_codes(staff, handover["id"])

    policy = staff.get(POLICY_URL).json()
    resp = _patch(staff, policy, {"progress_threshold_percent": 0})
    assert resp.status_code == 200, resp.content

    codes = _blocker_codes(staff, handover["id"])
    assert "construction_not_ready" not in codes, codes


# =============================================================================
# 3. Валидатсия — ҳудуди БАЗА хатои фаҳмо медиҳанд
# =============================================================================
def test_threshold_above_100_is_refused(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hpol-max")
    staff = _staff_client(env, auth_client)
    policy = staff.get(POLICY_URL).json()

    resp = _patch(staff, policy, {"progress_threshold_percent": 101})
    assert resp.status_code == 400, resp.content
    assert resp.json()["error"]["code"] == "validation_error"
    assert "progress_threshold_percent" in _error_fields(resp)
    # Сатр даст нахӯрд.
    assert staff.get(POLICY_URL).json()["progress_threshold_percent"] == 100


def test_zero_warranty_months_is_refused(api, make_company, auth_client):
    """``ck_portal_handover_policy_warranty_months`` (>=1) — вале бе 500."""
    env = ready_environment(api, make_company, slug="hpol-warranty")
    staff = _staff_client(env, auth_client)
    policy = staff.get(POLICY_URL).json()

    resp = _patch(staff, policy, {"warranty_months": 0})
    assert resp.status_code == 400, resp.content
    assert resp.json()["error"]["code"] == "validation_error"
    assert "warranty_months" in _error_fields(resp)


def test_unknown_warranty_type_is_refused(api, make_company, auth_client):
    """Модел ``choices`` надорад — дарвозаи навишт луғати бастаро талаб мекунад."""
    env = ready_environment(api, make_company, slug="hpol-wtype")
    staff = _staff_client(env, auth_client)
    policy = staff.get(POLICY_URL).json()

    resp = _patch(staff, policy, {"warranty_type": "roof"})
    assert resp.status_code == 400, resp.content
    assert "warranty_type" in _error_fields(resp)


# =============================================================================
# 4. Қулфи оптимистӣ, иҷозат ва tenant
# =============================================================================
def test_stale_version_is_refused(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="hpol-stale")
    staff = _staff_client(env, auth_client)
    policy = staff.get(POLICY_URL).json()

    assert _patch(staff, policy, {"progress_threshold_percent": 70}).status_code == 200
    # Ҳамон версияи КӮҲНА такроран.
    stale = _patch(staff, policy, {"progress_threshold_percent": 30})
    assert stale.status_code == 409, stale.content
    assert stale.json()["error"]["code"] == "stale_version"
    assert staff.get(POLICY_URL).json()["progress_threshold_percent"] == 70


def test_write_requires_manage_handover_but_read_does_not(
    api, make_company, auth_client, make_user
):
    """Хониш ``customers.view``, навишт ``customers.manage_handover``.

    ``sales_manager`` маҳз ҳамин ҷудоиро нишон медиҳад: ӯ ``customers.view``
    дорад, вале ``manage_handover`` НЕ (``_CUSTOMERS_OPERATE``).
    """
    env = ready_environment(api, make_company, slug="hpol-rbac")
    owner_client = _staff_client(env, auth_client)
    policy = owner_client.get(POLICY_URL).json()

    seller = make_user()
    staff_member(env["company"], seller, role="sales_manager")
    seller_client = auth_client(seller, env["company"])

    assert seller_client.get(POLICY_URL).status_code == 200

    denied = seller_client.patch(
        f"{POLICY_URL}{policy['id']}/",
        {"progress_threshold_percent": 0, "expected_version": policy["row_version"]},
        format="json",
    )
    assert denied.status_code == 403, denied.content


def test_foreign_tenant_policy_is_not_found(api, make_company, auth_client):
    """Сатри ширкати дигар 404 медиҳад, на 403 (06-api/errors.md §14)."""
    mine = ready_environment(api, make_company, slug="hpol-mine")
    theirs = ready_environment(api, make_company, slug="hpol-theirs")

    their_staff = _staff_client(theirs, auth_client)
    foreign_policy = their_staff.get(POLICY_URL).json()

    my_staff = _staff_client(mine, auth_client)
    assert my_staff.get(f"{POLICY_URL}{foreign_policy['id']}/").status_code == 404

    resp = my_staff.patch(
        f"{POLICY_URL}{foreign_policy['id']}/",
        {"progress_threshold_percent": 0, "expected_version": foreign_policy["row_version"]},
        format="json",
    )
    assert resp.status_code == 404, resp.content
    # Сатри бегона даст нахӯрд.
    assert their_staff.get(POLICY_URL).json()["progress_threshold_percent"] == 100
