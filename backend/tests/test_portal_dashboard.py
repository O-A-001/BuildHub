"""Phase 9.9 — сарлавҳаи кабинет (§74) ва timeline-и корманд (§77).

Диққати ин файл:

1. **§75 — метрикаи дохилӣ ҲЕҶ ГОҲ.** Тест тамоми JSON-и ҷавобро РЕКУРСИВӢ
   мегардонад ва рӯйхати ошкори калидҳои мамнӯъро меҷӯяд — то майдони нави
   оянда хомӯшона ошкор нашавад.
2. **Ҳама чиз аз СЕРВЕР** — клиент на тавозун, на фоиз, на шумораи
   хонданашударо ҳисоб намекунад.
3. **Муштарии A маълумоти B-ро НАМЕБИНАД.**
4. **Timeline-и корманд рӯйдодҳои ҳамаи доменҳои порталро ҷамъ мекунад.**
"""

from __future__ import annotations

import datetime as dt
from typing import Any

import pytest
from django.utils import timezone

from apps.portal.models_property import PropertyLinkStatus
from apps.portal.models_warranty import WarrantyPeriod, WarrantyRequestCategory, WarrantyType
from apps.portal.services_dashboard import FORBIDDEN_DASHBOARD_KEYS

from .portal_handover_fixtures import (
    PORTAL_DASHBOARD,
    PORTAL_WARRANTY,
    STAFF_HANDOVERS,
    activate,
    make_customer,
    portal_client,
    publish_progress,
    ready_environment,
)

pytestmark = [pytest.mark.django_db, pytest.mark.security]

STAFF_CUSTOMERS = "/api/v1/customers/"

#: Блокҳои ҳатмии §74 — қарордоди frontend.
REQUIRED_BLOCKS = (
    "property",
    "finance",
    "progress",
    "documents",
    "requests",
    "handover",
    "notifications",
)


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


def _walk_keys(node: Any):
    """Ҳамаи калидҳои JSON — РЕКУРСИВӢ, аз ҷумла дар дохили рӯйхатҳо."""
    if isinstance(node, dict):
        for key, value in node.items():
            yield key
            yield from _walk_keys(value)
    elif isinstance(node, list):
        for item in node:
            yield from _walk_keys(item)


# =============================================================================
# 1. Сохтори ҷавоб
# =============================================================================
def test_dashboard_returns_every_required_block(api, make_company):
    env = ready_environment(api, make_company, slug="dash-shape")
    resp = env["client"].get(PORTAL_DASHBOARD)
    assert resp.status_code == 200, resp.content
    body = resp.json()
    for block in REQUIRED_BLOCKS:
        assert block in body, block

    assert body["property"]["count"] == 1
    assert body["property"]["primary"]["unit_number"] == env["unit"].number
    assert set(body["finance"]) == {
        "currency",
        "contract_value",
        "paid",
        "outstanding",
        "overdue",
        "next_due_date",
        "next_due_amount",
    }
    assert set(body["handover"]) >= {"status", "readiness", "appointment", "blockers_count"}
    assert body["handover"]["status"] is None
    assert body["requests"] == {"open_count": 0, "unread_count": 0}
    assert body["notifications"]["unread_count"] >= 0


def test_dashboard_never_leaks_internal_metrics(api, make_company, auth_client):
    """§75 — тести ОШКОР, ки бо ҳар майдони нав дубора кор мекунад."""
    env = ready_environment(api, make_company, slug="dash-privacy")
    staff = auth_client(env["owner"], env["company"])
    publish_progress(env["company"], env["project"], env["owner"])
    created = staff.post(STAFF_HANDOVERS, {"property": str(env["link"].pk)}, format="json")
    assert created.status_code == 201, created.content
    staff.post(
        f"{STAFF_HANDOVERS}{created.json()['id']}/defects/",
        {"title": "Нуқси дохилӣ", "description": "ЁДДОШТИ-ДОХИЛӢ"},
        format="json",
    )

    body = env["client"].get(PORTAL_DASHBOARD).json()
    keys = {key.lower() for key in _walk_keys(body)}
    for forbidden in FORBIDDEN_DASHBOARD_KEYS:
        assert forbidden not in keys, forbidden


def test_dashboard_reflects_the_active_handover(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="dash-handover")
    staff = auth_client(env["owner"], env["company"])
    publish_progress(env["company"], env["project"], env["owner"])
    handover = staff.post(STAFF_HANDOVERS, {"property": str(env["link"].pk)}, format="json").json()

    body = env["client"].get(PORTAL_DASHBOARD).json()
    assert body["handover"]["status"] == "not_ready"
    assert body["handover"]["blockers_count"] == 0
    assert body["handover"]["appointment"] is None

    # Пас аз санҷиши омодагӣ ва вохӯрӣ сарлавҳа ҳамонро мебинад.
    staff.get(f"{STAFF_HANDOVERS}{handover['id']}/readiness/")
    version_source = staff.get(f"{STAFF_HANDOVERS}{handover['id']}/").json()
    staff.post(
        f"{STAFF_HANDOVERS}{handover['id']}/transition/",
        {"to_status": "preparing", "expected_version": version_source["row_version"]},
        format="json",
    )
    refreshed = staff.get(f"{STAFF_HANDOVERS}{handover['id']}/").json()
    staff.post(
        f"{STAFF_HANDOVERS}{handover['id']}/transition/",
        {"to_status": "ready", "expected_version": refreshed["row_version"]},
        format="json",
    )
    ready_row = staff.get(f"{STAFF_HANDOVERS}{handover['id']}/").json()
    staff.post(
        f"{STAFF_HANDOVERS}{handover['id']}/schedule/",
        {
            "scheduled_at": (timezone.now() + dt.timedelta(days=5)).isoformat(),
            "expected_version": ready_row["row_version"],
            "location": "Даромадгоҳи 2",
        },
        format="json",
    )

    body = env["client"].get(PORTAL_DASHBOARD).json()
    assert body["handover"]["status"] == "scheduled"
    assert body["handover"]["appointment"]["location"] == "Даромадгоҳи 2"


def test_dashboard_shows_the_published_progress(api, make_company):
    env = ready_environment(api, make_company, slug="dash-progress")
    publish_progress(env["company"], env["project"], env["owner"], percent="42.50")
    body = env["client"].get(PORTAL_DASHBOARD).json()
    assert body["progress"]["overall_percent"] == "42.50"
    assert body["progress"]["latest_update"]["title"] == "Августи 2026"


def test_dashboard_counts_open_requests(api, make_company):
    env = ready_environment(api, make_company, slug="dash-requests")
    created = env["client"].post(
        "/api/v1/portal/requests/",
        {"subject": "Савол", "description": "Кай калидро медиҳед?"},
        format="json",
    )
    assert created.status_code == 201, created.content
    body = env["client"].get(PORTAL_DASHBOARD).json()
    assert body["requests"]["open_count"] == 1


# =============================================================================
# 2. Изолятсия
# =============================================================================
def test_dashboard_is_scoped_to_the_requesting_customer(api, make_company):
    env = ready_environment(api, make_company, slug="dash-isolation")
    stranger = activate(
        api, env["company"], make_customer(env["company"], env["owner"]), env["owner"]
    )
    body = portal_client(env["company"], stranger).get(PORTAL_DASHBOARD).json()
    assert body["property"]["count"] == 0
    assert body["property"]["primary"] is None
    assert body["handover"]["status"] is None


def test_staff_cannot_open_the_customer_dashboard(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="dash-staff")
    resp = auth_client(env["owner"], env["company"]).get(PORTAL_DASHBOARD)
    assert resp.status_code in {403, 404}, resp.content


def test_anonymous_cannot_open_the_dashboard(api, make_company):
    env = ready_environment(api, make_company, slug="dash-anon")
    resp = api.get(PORTAL_DASHBOARD, HTTP_X_COMPANY_ID=str(env["company"].id))
    assert resp.status_code == 401, resp.content


# =============================================================================
# 3. Timeline-и корманд (§77)
# =============================================================================
def _hand_over(env):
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


def test_timeline_aggregates_every_portal_domain(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="dash-timeline")
    staff = auth_client(env["owner"], env["company"])
    publish_progress(env["company"], env["project"], env["owner"])
    staff.post(STAFF_HANDOVERS, {"property": str(env["link"].pk)}, format="json")
    env["client"].post(
        "/api/v1/portal/requests/",
        {"subject": "Савол", "description": "Матн"},
        format="json",
    )
    _hand_over(env)
    today = timezone.localdate()
    WarrantyPeriod.objects.create(
        company=env["company"],
        property=env["link"],
        warranty_type=WarrantyType.ENGINEERING,
        starts_at=today,
        ends_at=today + dt.timedelta(days=365),
    )
    claim = env["client"].post(
        PORTAL_WARRANTY,
        {
            "property": str(env["link"].pk),
            "category": WarrantyRequestCategory.PLUMBING,
            "description": "Об мечакад.",
        },
        format="json",
    )
    assert claim.status_code == 201, claim.content

    resp = staff.get(f"{STAFF_CUSTOMERS}{env['customer'].pk}/timeline/")
    assert resp.status_code == 200, resp.content
    kinds = {row["kind"] for row in resp.json()}
    assert {"contract", "document", "request", "handover", "warranty"} <= kinds
    # Аз навтарин ба кӯҳна.
    stamps = [row["at"] for row in resp.json()]
    assert stamps == sorted(stamps, reverse=True)


def test_timeline_requires_the_view_permission(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="dash-timeline-perm")
    resp = env["client"].get(f"{STAFF_CUSTOMERS}{env['customer'].pk}/timeline/")
    assert resp.status_code in {403, 404}, resp.content


def test_timeline_of_another_company_is_404(api, make_company, auth_client):
    env = ready_environment(api, make_company, slug="dash-timeline-tenant")
    rival, rival_owner, _ = make_company("Rival LLC", slug="dash-rival")
    resp = auth_client(rival_owner, rival).get(f"{STAFF_CUSTOMERS}{env['customer'].pk}/timeline/")
    assert resp.status_code == 404, resp.content
