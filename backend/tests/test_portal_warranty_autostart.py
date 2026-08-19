"""P0-2 — анҷоми супоридан давраи кафолатро ОҒОЗ мекунад.

*** ЧӢ БУД ***

``WarrantyPeriod`` танҳо аз ду ҷо сохта мешуд: endpoint-и кормандӣ (ки дар
dashboard ҳеҷ саҳифа надошт) ва ``seed_portal``. Ба анҷоми handover он УМУМАН
васл набуд — калимаи ``WarrantyPeriod`` дар ``services_handover`` ҳатто вуҷуд
надошт, ва ``services_warranty.create_period`` дар тамоми код маҳз ду
даъваткунанда дошт: ``views_staff_handover.py:477`` ва ``seed_portal.py:1361``.

Оқибат: дар ҳар насби воқеӣ ``GET /portal/warranty/periods/`` холӣ буд ва
``POST /portal/warranty/`` ҲАМЕША ``WarrantyExpired`` медод — модули пурраи
9.8 навишта шуда буд ва дар истеҳсол намекор кард.

Занҷир ин ҷо аз ҳамон қубури ВОҚЕИИ HTTP мегузарад (``_drive_to_acceptance``
-и ``test_portal_handover``), на аз сохтани дастии сатр: маҳз он роҳ дар
истеҳсол кор мекунад.
"""

from __future__ import annotations

import datetime as dt

import pytest

from apps.portal import services_warranty
from apps.portal.models_handover import HandoverStatus, PortalHandoverPolicy, PropertyHandover
from apps.portal.models_property import PropertyLinkStatus
from apps.portal.models_warranty import WarrantyPeriod, WarrantyRequestCategory, WarrantyType

from .portal_handover_fixtures import (
    PORTAL_HANDOVER,
    STAFF_HANDOVERS,
    publish_progress,
    ready_environment,
)

pytestmark = [pytest.mark.django_db]


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    from django.core.cache import cache as django_cache

    django_cache.clear()
    yield
    django_cache.clear()


def _row(handover_id) -> PropertyHandover:
    return PropertyHandover.objects.get(pk=handover_id)


def _transition(staff, handover_id, to_status, **extra):
    body = {"to_status": to_status, "expected_version": _row(handover_id).row_version}
    body.update(extra)
    return staff.post(f"{STAFF_HANDOVERS}{handover_id}/transition/", body, format="json")


def _accepted(api, make_company, auth_client, *, slug: str) -> dict:
    """Муҳити ПУРРА бо handover-и ``accepted`` — як қадам то ``completed``."""
    env = ready_environment(api, make_company, slug=slug)
    staff = auth_client(env["owner"], env["company"])
    created = staff.post(STAFF_HANDOVERS, {"property": str(env["link"].pk)}, format="json")
    assert created.status_code == 201, created.content
    handover_id = created.json()["id"]

    publish_progress(env["company"], env["project"], env["owner"])
    assert _transition(staff, handover_id, HandoverStatus.PREPARING).status_code == 200
    assert _transition(staff, handover_id, HandoverStatus.READY).status_code == 200
    schedule = staff.post(
        f"{STAFF_HANDOVERS}{handover_id}/schedule/",
        {
            "scheduled_at": (dt.datetime.now(dt.UTC) + dt.timedelta(days=3)).isoformat(),
            "expected_version": _row(handover_id).row_version,
            "location": "Даромадгоҳи 1",
        },
        format="json",
    )
    assert schedule.status_code == 201, schedule.content
    assert _transition(staff, handover_id, HandoverStatus.INSPECTION_IN_PROGRESS).status_code == 200
    assert _transition(staff, handover_id, HandoverStatus.READY_FOR_ACCEPTANCE).status_code == 200

    customer_accept = env["client"].post(
        f"{PORTAL_HANDOVER}{handover_id}/accept/",
        {"expected_version": _row(handover_id).row_version},
        format="json",
    )
    assert customer_accept.status_code == 200, customer_accept.content
    staff_accept = staff.post(
        f"{STAFF_HANDOVERS}{handover_id}/accept/",
        {"expected_version": _row(handover_id).row_version},
        format="json",
    )
    assert staff_accept.status_code == 200, staff_accept.content
    assert _row(handover_id).status == HandoverStatus.ACCEPTED

    env["staff"] = staff
    env["handover_id"] = handover_id
    return env


def _complete(env) -> None:
    resp = _transition(env["staff"], env["handover_id"], HandoverStatus.COMPLETED)
    assert resp.status_code == 200, resp.content
    assert _row(env["handover_id"]).status == HandoverStatus.COMPLETED


# =============================================================================
# 1. Худи оғоз
# =============================================================================
def test_completing_a_handover_starts_a_warranty_period(api, make_company, auth_client) -> None:
    """Пеш аз ислоҳ ин ҷо ``WarrantyPeriod`` умуман сохта намешуд."""
    env = _accepted(api, make_company, auth_client, slug="wty-start")
    assert not WarrantyPeriod.objects.for_company(env["company"]).exists()

    _complete(env)

    period = WarrantyPeriod.objects.for_company(env["company"]).get()
    link = env["link"]
    link.refresh_from_db()
    assert period.property_id == link.pk
    # Пешфарзи насб — 24 моҳ (``services_handover.resolve_policy``).
    assert period.ends_at == period.starts_at.replace(year=period.starts_at.year + 2)
    assert period.warranty_type == WarrantyType.OTHER
    assert link.status == PropertyLinkStatus.HANDED_OVER
    assert services_warranty.active_period(link) is not None
    assert services_warranty.warranty_state(link)["is_active"] is True


def test_portal_warranty_periods_are_no_longer_empty(api, make_company, auth_client) -> None:
    """Исботи ЗИНДА: ҳамон endpoint, ки аудит холӣ дид."""
    env = _accepted(api, make_company, auth_client, slug="wty-portal")
    before = env["client"].get("/api/v1/portal/warranty/periods/")
    assert before.status_code == 200, before.content
    assert before.json() == []

    _complete(env)

    after = env["client"].get("/api/v1/portal/warranty/periods/")
    assert after.status_code == 200, after.content
    assert len(after.json()) == 1


def test_customer_can_file_a_claim_right_after_handover(api, make_company, auth_client) -> None:
    """Занҷири ниҳоӣ: супоридан → кафолат → даъво (пештар ``WarrantyExpired``)."""
    env = _accepted(api, make_company, auth_client, slug="wty-claim")
    _complete(env)
    env["link"].refresh_from_db()

    row = services_warranty.create_request(
        company=env["company"],
        customer=env["customer"],
        property=env["link"],
        category=WarrantyRequestCategory.PLUMBING,
        description="Дар ошхона, зери раковина чакак мекунад.",
        actor=env["owner"],
    )

    assert row.warranty_period_id is not None


# =============================================================================
# 2. Идемпотентӣ ва сиёсати ширкат
# =============================================================================
def test_existing_period_is_not_duplicated(api, make_company, auth_client) -> None:
    """Агар давра аллакай бошад, сатри дуюм намеояд — ду мӯҳлати гуногун МАНЪ."""
    env = _accepted(api, make_company, auth_client, slug="wty-dup")
    env["link"].refresh_from_db()
    today = dt.date.today()
    manual = services_warranty.create_period(
        company=env["company"],
        starts_at=today - dt.timedelta(days=1),
        ends_at=today + dt.timedelta(days=365),
        warranty_type=WarrantyType.STRUCTURE,
        property=env["link"],
        actor=env["owner"],
    )

    _complete(env)

    periods = list(WarrantyPeriod.objects.for_company(env["company"]))
    assert len(periods) == 1
    assert periods[0].pk == manual.pk


def test_policy_can_switch_the_auto_start_off(api, make_company, auth_client) -> None:
    """Ширкат метавонад қарори дигар қабул кунад — ва он ОШКОР аст."""
    env = _accepted(api, make_company, auth_client, slug="wty-off")
    PortalHandoverPolicy.objects.create(
        company=env["company"],
        auto_start_warranty=False,
        created_by=env["owner"],
        updated_by=env["owner"],
    )

    _complete(env)

    assert not WarrantyPeriod.objects.for_company(env["company"]).exists()


def test_policy_months_and_terms_are_honoured(api, make_company, auth_client) -> None:
    """Мӯҳлат рақами ЭЪЛОНШУДАИ ширкат аст, на константаи сахти код."""
    env = _accepted(api, make_company, auth_client, slug="wty-months")
    PortalHandoverPolicy.objects.create(
        company=env["company"],
        warranty_months=36,
        warranty_type=WarrantyType.ENGINEERING,
        warranty_terms="Тибқи банди 7.2-и шартнома.",
        created_by=env["owner"],
        updated_by=env["owner"],
    )

    _complete(env)

    period = WarrantyPeriod.objects.for_company(env["company"]).get()
    assert period.ends_at == period.starts_at.replace(year=period.starts_at.year + 3)
    assert period.warranty_type == WarrantyType.ENGINEERING
    assert period.terms == "Тибқи банди 7.2-и шартнома."
