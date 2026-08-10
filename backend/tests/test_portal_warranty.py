"""Phase 9.8 — кафолат ва даъвоҳои кафолатӣ.

Диққати ин файл:

1. **Даъво танҳо баъди супоридан** — то он ҳар камбудӣ нуқси оддии Phase 5 аст.
2. **Мӯҳлати гузашта ОШКОРО рад мешавад** (``WARRANTY_EXPIRED``), вале корманд
   метавонад онро БО ҚАРОРИ ОШКОР қабул кунад (``allow_expired``).
3. **Муштарии A даъвои B-ро НАМЕБИНАД** — 404.
4. **Матритсаи гузариш ва сабаби ҳатмии рад.**
"""

from __future__ import annotations

import datetime as dt
import json

import pytest
from django.utils import timezone

from apps.construction.models_defect import ConstructionDefect
from apps.portal import services_warranty
from apps.portal.models_property import PropertyLinkStatus
from apps.portal.models_warranty import (
    WarrantyPeriod,
    WarrantyRequest,
    WarrantyRequestCategory,
    WarrantyRequestStatus,
    WarrantyType,
)

from .portal_handover_fixtures import (
    PORTAL_WARRANTY,
    STAFF_WARRANTY_PERIODS,
    STAFF_WARRANTY_REQUESTS,
    activate,
    make_customer,
    make_file,
    portal_client,
    ready_environment,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]

PORTAL_UPLOAD_PRESIGN = "/api/v1/portal/uploads/presign/"


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


# --- ёрирасонҳо ---------------------------------------------------------------
def _hand_over(env):
    """Алоқаро ба ``handed_over`` мебарад — дарвозаи якуми даъво."""
    from apps.portal import services_property

    link = env["link"]
    for to_status in (PropertyLinkStatus.HANDOVER_PENDING, PropertyLinkStatus.HANDED_OVER):
        link = services_property.transition_property(
            link=link,
            to_status=to_status,
            expected_version=link.row_version,
            actor=env["owner"],
        )
    env["link"] = link
    return link


def _period(env, *, days_back=0, days_forward=365, warranty_type=WarrantyType.ENGINEERING):
    today = timezone.localdate()
    return WarrantyPeriod.objects.create(
        company=env["company"],
        property=env["link"],
        warranty_type=warranty_type,
        starts_at=today - dt.timedelta(days=days_back),
        ends_at=today + dt.timedelta(days=days_forward),
        terms="Кафолати муҳандисӣ — 12 моҳ.",
    )


def _expired_period(env):
    today = timezone.localdate()
    return WarrantyPeriod.objects.create(
        company=env["company"],
        property=env["link"],
        warranty_type=WarrantyType.FINISHING,
        starts_at=today - dt.timedelta(days=800),
        ends_at=today - dt.timedelta(days=10),
        terms="Кафолати пардоз — гузашт.",
    )


def _claim_body(**overrides):
    body = {
        "property": None,
        "category": WarrantyRequestCategory.PLUMBING,
        "description": "Дар ошхона об мечакад.",
        "location_note": "Зери раковина",
    }
    body.update(overrides)
    return body


# =============================================================================
# 1. Дарвозаҳо
# =============================================================================
def test_claim_is_refused_before_handover(api, make_company):
    env = ready_environment(api, make_company, slug="wrq-not-handed")
    _period(env)
    resp = env["client"].post(
        PORTAL_WARRANTY, _claim_body(property=str(env["link"].pk)), format="json"
    )
    assert resp.status_code == 422, resp.content
    error = resp.json()["error"]
    assert error["code"] == "warranty_request_invalid"
    assert error["details"]["reason"] == "property_not_handed_over"


def test_claim_is_refused_when_the_warranty_expired(api, make_company):
    env = ready_environment(api, make_company, slug="wrq-expired")
    _hand_over(env)
    expired = _expired_period(env)
    resp = env["client"].post(
        PORTAL_WARRANTY, _claim_body(property=str(env["link"].pk)), format="json"
    )
    assert resp.status_code == 422, resp.content
    error = resp.json()["error"]
    assert error["code"] == "warranty_expired"
    assert error["details"]["ends_at"] == expired.ends_at.isoformat()
    assert error["details"]["reason"] == "warranty_expired"
    assert not WarrantyRequest.objects.exists()


def test_claim_without_any_warranty_period_reports_no_active_warranty(api, make_company):
    env = ready_environment(api, make_company, slug="wrq-none")
    _hand_over(env)
    resp = env["client"].post(
        PORTAL_WARRANTY, _claim_body(property=str(env["link"].pk)), format="json"
    )
    assert resp.status_code == 422, resp.content
    assert resp.json()["error"]["details"]["reason"] == "no_active_warranty"


def test_customer_can_create_a_claim_inside_the_warranty(api, make_company):
    env = ready_environment(api, make_company, slug="wrq-ok")
    _hand_over(env)
    period = _period(env)

    resp = env["client"].post(
        PORTAL_WARRANTY, _claim_body(property=str(env["link"].pk)), format="json"
    )
    assert resp.status_code == 201, resp.content
    body = resp.json()
    assert body["status"] == WarrantyRequestStatus.SUBMITTED
    assert body["request_number"].startswith("WRQ-")

    row = WarrantyRequest.objects.get(pk=body["id"])
    # Давра дар лаҳзаи қабул ЯХ мешавад — далели «чаро қабул шуд».
    assert row.warranty_period_id == period.pk
    assert row.accepted_after_expiry is False
    assert row.status_history.count() == 1


def test_staff_can_accept_an_expired_claim_explicitly(api, make_company, auth_client):
    """Роҳи ОШКОРИ истисно — қарори ширкат, на рафтори пинҳонии система."""
    env = ready_environment(api, make_company, slug="wrq-override")
    _hand_over(env)
    _expired_period(env)
    staff = auth_client(env["owner"], env["company"])

    resp = staff.post(
        STAFF_WARRANTY_REQUESTS,
        {
            "customer": str(env["customer"].pk),
            "property": str(env["link"].pk),
            "category": WarrantyRequestCategory.FINISHING,
            "description": "Даъвои баъди мӯҳлат — қарори роҳбарият.",
            "allow_expired": True,
        },
        format="json",
    )
    assert resp.status_code == 201, resp.content
    assert resp.json()["accepted_after_expiry"] is True


# =============================================================================
# 2. Матритсаи гузариш
# =============================================================================
def _claim(env):
    _hand_over(env)
    _period(env)
    created = env["client"].post(
        PORTAL_WARRANTY, _claim_body(property=str(env["link"].pk)), format="json"
    )
    assert created.status_code == 201, created.content
    return WarrantyRequest.objects.get(pk=created.json()["id"])


def test_reject_requires_a_reason(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="wrq-reject")
    row = _claim(env)
    staff = auth_client(env["owner"], env["company"])
    resp = staff.post(
        f"{STAFF_WARRANTY_REQUESTS}{row.pk}/transition/",
        {"to_status": WarrantyRequestStatus.REJECTED, "expected_version": row.row_version},
        format="json",
    )
    assert resp.status_code == 400, resp.content


def test_forbidden_transition_is_refused(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="wrq-matrix")
    row = _claim(env)
    staff = auth_client(env["owner"], env["company"])
    resp = staff.post(
        f"{STAFF_WARRANTY_REQUESTS}{row.pk}/transition/",
        {"to_status": WarrantyRequestStatus.RESOLVED, "expected_version": row.row_version},
        format="json",
    )
    assert resp.status_code == 422, resp.content
    assert resp.json()["error"]["code"] == "warranty_request_invalid"


def test_scheduled_requires_a_date(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="wrq-sched")
    row = _claim(env)
    staff = auth_client(env["owner"], env["company"])
    accepted = staff.post(
        f"{STAFF_WARRANTY_REQUESTS}{row.pk}/transition/",
        {"to_status": WarrantyRequestStatus.ACCEPTED, "expected_version": row.row_version},
        format="json",
    )
    assert accepted.status_code == 200, accepted.content
    row.refresh_from_db()
    missing = staff.post(
        f"{STAFF_WARRANTY_REQUESTS}{row.pk}/transition/",
        {"to_status": WarrantyRequestStatus.SCHEDULED, "expected_version": row.row_version},
        format="json",
    )
    assert missing.status_code == 400, missing.content


def test_accept_can_create_an_internal_defect(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="wrq-defect")
    row = _claim(env)
    staff = auth_client(env["owner"], env["company"])
    resp = staff.post(
        f"{STAFF_WARRANTY_REQUESTS}{row.pk}/transition/",
        {
            "to_status": WarrantyRequestStatus.ACCEPTED,
            "expected_version": row.row_version,
            "create_internal_defect": True,
        },
        format="json",
    )
    assert resp.status_code == 200, resp.content
    row.refresh_from_db()
    assert row.construction_defect_id is not None
    source = ConstructionDefect.objects.get(pk=row.construction_defect_id)
    assert source.location.kind == "unit"
    assert source.location.unit_id == env["unit"].pk

    # Муштарӣ ID-и нуқси дохилиро НАМЕБИНАД.
    detail = env["client"].get(f"{PORTAL_WARRANTY}{row.pk}/")
    assert detail.status_code == 200, detail.content
    raw = json.dumps(detail.json(), ensure_ascii=False)
    assert str(source.pk) not in raw
    assert "construction_defect" not in raw


def test_status_history_is_append_only(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="wrq-history")
    row = _claim(env)
    staff = auth_client(env["owner"], env["company"])
    staff.post(
        f"{STAFF_WARRANTY_REQUESTS}{row.pk}/transition/",
        {"to_status": WarrantyRequestStatus.UNDER_REVIEW, "expected_version": row.row_version},
        format="json",
    )
    history = staff.get(f"{STAFF_WARRANTY_REQUESTS}{row.pk}/history/")
    assert history.status_code == 200, history.content
    assert [item["to_status"] for item in history.json()] == [
        WarrantyRequestStatus.SUBMITTED,
        WarrantyRequestStatus.UNDER_REVIEW,
    ]


# =============================================================================
# 3. Далелҳо
# =============================================================================
def test_evidence_requires_a_file_uploaded_by_the_same_customer(api, make_company):
    env = ready_environment(api, make_company, slug="wrq-evidence")
    row = _claim(env)

    presign = env["client"].post(
        PORTAL_UPLOAD_PRESIGN,
        {
            "filename": "leak.png",
            "content_type": "image/png",
            "size": 512,
            "category": "warranty_evidence",
        },
        format="json",
    )
    assert presign.status_code == 201, presign.content
    ok = env["client"].post(
        f"{PORTAL_WARRANTY}{row.pk}/evidence/",
        {"file_ids": [presign.json()["file"]["id"]], "caption": "Чакиш"},
        format="json",
    )
    assert ok.status_code == 201, ok.content
    assert row.evidence.count() == 1

    stranger = activate(
        api, env["company"], make_customer(env["company"], env["owner"]), env["owner"]
    )
    foreign_file = make_file(env["company"], stranger.user, category="warranty_evidence")
    stolen = env["client"].post(
        f"{PORTAL_WARRANTY}{row.pk}/evidence/",
        {"file_ids": [str(foreign_file.pk)]},
        format="json",
    )
    assert stolen.status_code == 404, stolen.content
    assert row.evidence.count() == 1


# =============================================================================
# 4. Изолятсия
# =============================================================================
def test_customer_cannot_see_another_customers_claim(api, make_company):
    env = ready_environment(api, make_company, slug="wrq-isolation")
    row = _claim(env)
    stranger = activate(
        api, env["company"], make_customer(env["company"], env["owner"]), env["owner"]
    )
    other = portal_client(env["company"], stranger)

    assert other.get(f"{PORTAL_WARRANTY}{row.pk}/").status_code == 404
    assert other.get(PORTAL_WARRANTY).json()["results"] == []
    evidence = other.post(f"{PORTAL_WARRANTY}{row.pk}/evidence/", {"file_ids": []}, format="json")
    assert evidence.status_code in {400, 404}


def test_claim_for_a_property_of_another_customer_is_404(api, make_company):
    env = ready_environment(api, make_company, slug="wrq-cross")
    _hand_over(env)
    _period(env)
    stranger = activate(
        api, env["company"], make_customer(env["company"], env["owner"]), env["owner"]
    )
    resp = portal_client(env["company"], stranger).post(
        PORTAL_WARRANTY, _claim_body(property=str(env["link"].pk)), format="json"
    )
    assert resp.status_code == 404, resp.content


def test_staff_of_another_company_cannot_see_the_claim(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="wrq-tenant")
    row = _claim(env)
    rival, rival_owner, _ = make_company("Rival LLC", slug="wrq-rival")
    resp = auth_client(rival_owner, rival).get(f"{STAFF_WARRANTY_REQUESTS}{row.pk}/")
    assert resp.status_code == 404, resp.content


# =============================================================================
# 5. Давраи кафолат — тарафи корманд
# =============================================================================
def test_staff_can_create_a_warranty_period(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="wrq-period")
    staff = auth_client(env["owner"], env["company"])
    today = timezone.localdate()
    resp = staff.post(
        STAFF_WARRANTY_PERIODS,
        {
            "warranty_type": WarrantyType.STRUCTURE,
            "starts_at": today.isoformat(),
            "ends_at": (today + dt.timedelta(days=1825)).isoformat(),
            "property": str(env["link"].pk),
            "terms": "Кафолати конструксия — 5 сол.",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.content
    assert WarrantyPeriod.objects.count() == 1


def test_period_rejects_an_inverted_range(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="wrq-period-bad")
    staff = auth_client(env["owner"], env["company"])
    today = timezone.localdate()
    resp = staff.post(
        STAFF_WARRANTY_PERIODS,
        {
            "warranty_type": WarrantyType.OTHER,
            "starts_at": today.isoformat(),
            "ends_at": (today - dt.timedelta(days=1)).isoformat(),
            "property": str(env["link"].pk),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.content


def test_period_requires_a_scope(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="wrq-period-scope")
    staff = auth_client(env["owner"], env["company"])
    today = timezone.localdate()
    resp = staff.post(
        STAFF_WARRANTY_PERIODS,
        {
            "warranty_type": WarrantyType.OTHER,
            "starts_at": today.isoformat(),
            "ends_at": (today + dt.timedelta(days=10)).isoformat(),
        },
        format="json",
    )
    assert resp.status_code == 400, resp.content


def test_portal_periods_action_lists_only_own_periods(api, make_company):
    env = ready_environment(api, make_company, slug="wrq-period-portal")
    _hand_over(env)
    _period(env)
    resp = env["client"].get(f"{PORTAL_WARRANTY}periods/")
    assert resp.status_code == 200, resp.content
    rows = resp.json()
    assert len(rows) == 1
    assert rows[0]["is_active"] is True


def test_warranty_state_helper_reports_the_active_period(api, make_company):
    env = ready_environment(api, make_company, slug="wrq-state")
    _hand_over(env)
    period = _period(env)
    state = services_warranty.warranty_state(env["link"])
    assert state["is_active"] is True
    assert state["ends_at"] == period.ends_at
    assert state["periods_count"] == 1
