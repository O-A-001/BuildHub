"""Phase 3 — банди объект: service, API, мӯҳлат ва инварианти «як банди фаъол».

Диққати асосии ин файл ба се чиз аст:

1. объект ҳеҷ гоҳ ду банди фаъол намегирад (409 ``unit_already_reserved``);
2. банди КӮҲНА банди НАВРО озод намекунад — маҳз ин ҷо double-booking пинҳон
   мешавад;
3. task-и мӯҳлат идемпотент аст ва бандҳои тасдиқшударо даст намерасонад.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.crm.models import CRMContact
from apps.memberships.models import Membership
from apps.permissions.services import assign_role, create_default_scope
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.reservations import services
from apps.reservations.models import Reservation, ReservationNumberSequence
from apps.reservations.tasks import expire_reservations as expire_task

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/reservations/"


# --- ёрирасонҳо ---------------------------------------------------------------
def _member(company, user, role):
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role)
    create_default_scope(membership, "company")
    return membership


def _unit(company, *, status=Unit.Status.AVAILABLE, number="1"):
    project = Project.objects.create(company=company, name="P", code=f"P{number}")
    building = Building.objects.create(
        company=company, project=project, name="B", code=f"B{number}"
    )
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=number,
        status=status,
        currency="TJS",
        base_price=Decimal("100000.00"),
        discount_amount=Decimal("0.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _contact(company, name="Тест Муштарӣ"):
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name=name,
    )


def _hold(company, unit, contact, actor, **extra):
    """Банди муваққатиро мустақим тавассути service месозад."""
    return services.create_hold(
        company=company,
        unit=unit,
        contact=contact,
        actor=actor,
        expected_unit_version=unit.row_version,
        **extra,
    )


def _backdate(reservation, *, ago=timedelta(minutes=1)):
    """Мӯҳлати бандро ба гузашта мебарад (тақлиди «мӯҳлат гузашт»).

    Ҳарду майдон кӯчонида мешаванд, зеро база constraint-и
    ``ck_reservation_hold_window`` дорад: мӯҳлат ҳатман баъди оғоз меояд.
    """
    now = timezone.now()
    Reservation.objects.filter(pk=reservation.pk).update(
        hold_started_at=now - ago - timedelta(hours=1), hold_expires_at=now - ago
    )
    reservation.refresh_from_db()
    return reservation


@pytest.fixture
def env(make_company):
    """Ширкат, соҳиб, объект ва контакти омода."""
    company, owner, membership = make_company("Acme", slug="acme")
    unit = _unit(company)
    contact = _contact(company)
    return {
        "company": company,
        "owner": owner,
        "membership": membership,
        "unit": unit,
        "contact": contact,
    }


# --- 1. Сохтани банд ----------------------------------------------------------
def test_create_hold_reserves_the_unit(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    env["unit"].refresh_from_db()

    assert reservation.status == Reservation.Status.ACTIVE
    assert reservation.reservation_type == Reservation.ReservationType.SOFT_HOLD
    assert env["unit"].status == Unit.Status.RESERVED
    assert env["unit"].reservation_expires_at == reservation.hold_expires_at


def test_create_hold_takes_a_decimal_price_snapshot(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])

    assert reservation.final_price_snapshot == Decimal("100000.00")
    assert reservation.currency == "TJS"
    # Дар JSON пул ҳамчун САТР нигоҳ дошта мешавад — float дақиқиро вайрон мекунад.
    assert reservation.price_snapshot["final_price"] == "100000.00"
    assert isinstance(reservation.price_snapshot["base_price"], str)


def test_price_snapshot_survives_a_later_price_change(env):
    """Баъди тағйири нархи объект шарти ба муштарӣ ваъдашуда гум намешавад."""
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    unit = env["unit"]
    unit.refresh_from_db()

    from apps.properties import services as property_services

    property_services.change_unit_price(
        unit, expected_version=unit.row_version, base_price=Decimal("500000.00")
    )
    reservation.refresh_from_db()
    assert reservation.final_price_snapshot == Decimal("100000.00")


def test_create_hold_writes_history_and_audit(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])

    rows = list(reservation.status_history.all())
    assert len(rows) == 1
    assert rows[0].to_status == Reservation.Status.ACTIVE

    from apps.audit.models import AuditEvent

    assert AuditEvent.objects.filter(action="reservation.hold_created").exists()


def test_second_hold_on_the_same_unit_conflicts(env):
    from apps.common import exceptions as err

    _hold(env["company"], env["unit"], env["contact"], env["owner"])
    env["unit"].refresh_from_db()

    with pytest.raises(err.UnitAlreadyReserved) as exc:
        _hold(env["company"], env["unit"], env["contact"], env["owner"])
    assert exc.value.http_status == 409


def test_hold_on_a_sold_unit_is_rejected(env):
    from apps.common import exceptions as err

    unit = _unit(env["company"], status=Unit.Status.SOLD, number="7")
    with pytest.raises(err.UnitNotAvailable) as exc:
        _hold(env["company"], unit, env["contact"], env["owner"])
    assert exc.value.code == "unit_not_available"


@pytest.mark.parametrize(
    "status", [Unit.Status.BLOCKED, Unit.Status.CANCELLED, Unit.Status.ARCHIVED]
)
def test_hold_on_a_non_sellable_unit_is_rejected(env, status):
    from apps.common import exceptions as err

    unit = _unit(env["company"], status=status, number=f"n{status}")
    with pytest.raises(err.UnitNotAvailable):
        _hold(env["company"], unit, env["contact"], env["owner"])


def test_invalid_hold_duration_is_rejected(env):
    from apps.common import exceptions as err

    with pytest.raises(err.InvalidHoldDuration) as exc:
        _hold(env["company"], env["unit"], env["contact"], env["owner"], duration_hours=100_000)
    assert exc.value.http_status == 400


def test_reservation_numbers_are_unique_and_sequential(env):
    company = env["company"]
    first = services.next_reservation_number(company)
    second = services.next_reservation_number(company)

    assert first != second
    year = timezone.now().year
    assert first.startswith(f"RES-{year}-")
    assert int(second.split("-")[-1]) == int(first.split("-")[-1]) + 1
    assert ReservationNumberSequence.objects.filter(company=company, year=year).count() == 1


def test_reservation_numbers_do_not_repeat_across_holds(env):
    """Ҳар банд рақами худро мегирад — такрор набояд бошад."""
    company, owner, contact = env["company"], env["owner"], env["contact"]
    numbers = set()
    for index in range(3):
        unit = _unit(company, number=f"u{index}")
        numbers.add(_hold(company, unit, contact, owner).reservation_number)
    assert len(numbers) == 3


# --- 2. Тасдиқ ----------------------------------------------------------------
def test_confirm_books_the_unit(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    confirmed = services.confirm_reservation(
        reservation=reservation, actor=env["owner"], expected_version=reservation.row_version
    )
    env["unit"].refresh_from_db()

    assert confirmed.status == Reservation.Status.CONFIRMED
    assert confirmed.confirmed_at is not None
    assert confirmed.approved_by_id == env["owner"].id
    assert env["unit"].status == Unit.Status.BOOKED


def test_confirm_is_idempotent(env):
    """Дархости такрорӣ (retry) набояд хато диҳад ва набояд version-ро зиёд кунад."""
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    first = services.confirm_reservation(
        reservation=reservation, actor=env["owner"], expected_version=reservation.row_version
    )
    # Ҳамон version-и КӮҲНА такрор фиристода мешавад — маҳз чунин мешавад
    # ҳангоми retry-и шабака.
    second = services.confirm_reservation(
        reservation=reservation, actor=env["owner"], expected_version=reservation.row_version
    )
    assert second.pk == first.pk
    assert second.status == Reservation.Status.CONFIRMED
    assert second.row_version == first.row_version


def test_confirm_after_expiry_is_rejected(env):
    from apps.common import exceptions as err

    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    _backdate(reservation, ago=timedelta(hours=1))

    with pytest.raises(err.ReservationExpired):
        services.confirm_reservation(
            reservation=reservation, actor=env["owner"], expected_version=reservation.row_version
        )


def test_confirm_from_a_terminal_status_is_rejected(env):
    from apps.common import exceptions as err

    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    services.cancel_reservation(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
        reason="муштарӣ даст кашид",
    )
    reservation.refresh_from_db()
    with pytest.raises(err.ReservationNotActive):
        services.confirm_reservation(
            reservation=reservation, actor=env["owner"], expected_version=reservation.row_version
        )


# --- 3. Бекоркунӣ / озодкунӣ --------------------------------------------------
def test_cancel_requires_a_reason(env):
    from apps.common import exceptions as err

    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    with pytest.raises(err.ValidationError):
        services.cancel_reservation(
            reservation=reservation,
            actor=env["owner"],
            expected_version=reservation.row_version,
            reason="   ",
        )


def test_cancel_frees_the_unit(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    cancelled = services.cancel_reservation(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
        reason="муштарӣ рад кард",
    )
    env["unit"].refresh_from_db()

    assert cancelled.status == Reservation.Status.CANCELLED
    assert cancelled.cancelled_at is not None
    assert env["unit"].status == Unit.Status.AVAILABLE
    assert env["unit"].reservation_expires_at is None


def test_release_frees_the_unit_and_records_history(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    released = services.release_reservation(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
        reason="объекти дигар интихоб шуд",
    )
    env["unit"].refresh_from_db()

    assert released.status == Reservation.Status.RELEASED
    assert env["unit"].status == Unit.Status.AVAILABLE
    rows = list(released.status_history.order_by("created_at"))
    assert rows[-1].to_status == Reservation.Status.RELEASED
    assert rows[-1].metadata["unit_released"] is True


def test_unit_can_be_held_again_after_release(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    services.release_reservation(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
        reason="озод шуд",
    )
    env["unit"].refresh_from_db()
    second = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    assert second.status == Reservation.Status.ACTIVE


def test_stale_version_on_cancel_is_rejected(env):
    from apps.common import exceptions as err

    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    with pytest.raises(err.Conflict) as exc:
        services.cancel_reservation(
            reservation=reservation,
            actor=env["owner"],
            expected_version=reservation.row_version + 5,
            reason="version-и кӯҳна",
        )
    assert exc.value.code == "stale_version"


# *** МУҲИМТАРИН ***
def test_stale_reservation_does_not_release_a_newer_hold(env):
    """Банди КӮҲНА набояд банди НАВРО озод кунад.

    Сенария: банди аввал мӯҳлаташ мегузарад ва объект озод мешавад; агенти
    дигар банди навро мегузорад; сипас интерфейси кӯҳнаи агенти аввал
    «бекор кардан»-и банди аллакай мӯҳлатгузаштаро мефиристад. Ин амал сатри
    кӯҳнаро бояд бибандад — вале ба объекти банди НАВ даст нарасонад.
    """
    company, owner, contact, unit = env["company"], env["owner"], env["contact"], env["unit"]

    stale = _hold(company, unit, contact, owner, duration_hours=1)
    _backdate(stale, ago=timedelta(hours=2))
    services.expire_reservations()
    unit.refresh_from_db()
    assert unit.status == Unit.Status.AVAILABLE

    fresh = _hold(company, unit, contact, owner)
    unit.refresh_from_db()
    assert unit.status == Unit.Status.RESERVED

    stale.refresh_from_db()
    cancelled = services.cancel_reservation(
        reservation=stale,
        actor=owner,
        expected_version=stale.row_version,
        reason="дархости кӯҳнаи интерфейс",
    )

    unit.refresh_from_db()
    fresh.refresh_from_db()
    assert cancelled.status == Reservation.Status.CANCELLED
    # *** Банди нав зинда мемонад ва объект банд боқӣ мемонад. ***
    assert fresh.status == Reservation.Status.ACTIVE
    assert unit.status == Unit.Status.RESERVED
    assert cancelled.status_history.order_by("-created_at").first().metadata["unit_released"] is (
        False
    )


# --- 4. Дарозкунии мӯҳлат -----------------------------------------------------
def test_extend_moves_the_deadline(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"], duration_hours=2)
    before = reservation.hold_expires_at
    extended = services.extend_hold(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
        hours=3,
        reason="муштарӣ вақт пурсид",
    )
    assert extended.hold_expires_at == before + timedelta(hours=3)
    env["unit"].refresh_from_db()
    assert env["unit"].reservation_expires_at == extended.hold_expires_at


def test_extend_beyond_the_total_limit_is_rejected(env, settings):
    from apps.common import exceptions as err

    settings.RESERVATION_MAX_HOLD_HOURS = 10
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"], duration_hours=8)
    with pytest.raises(err.ReservationConflict) as exc:
        services.extend_hold(
            reservation=reservation,
            actor=env["owner"],
            expected_version=reservation.row_version,
            hours=5,
        )
    assert exc.value.details["reason"] == "max_hold_exceeded"


def test_extend_of_a_confirmed_reservation_is_rejected(env):
    from apps.common import exceptions as err

    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    confirmed = services.confirm_reservation(
        reservation=reservation, actor=env["owner"], expected_version=reservation.row_version
    )
    with pytest.raises(err.ReservationAlreadyConfirmed):
        services.extend_hold(
            reservation=confirmed,
            actor=env["owner"],
            expected_version=confirmed.row_version,
            hours=1,
        )


# --- 5. Мӯҳлатгузаштаҳо (Celery) ---------------------------------------------
def _expire_now(reservation):
    return _backdate(reservation)


def test_expire_closes_the_hold_and_frees_the_unit(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    _expire_now(reservation)

    result = services.expire_reservations()
    reservation.refresh_from_db()
    env["unit"].refresh_from_db()

    assert result["expired"] == 1
    assert result["released_units"] == 1
    assert reservation.status == Reservation.Status.EXPIRED
    assert reservation.expired_at is not None
    assert env["unit"].status == Unit.Status.AVAILABLE


def test_expire_is_idempotent(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    _expire_now(reservation)

    first = services.expire_reservations()
    second = services.expire_reservations()
    reservation.refresh_from_db()

    assert first["expired"] == 1
    # Иҷрои дуюм ҳеҷ чизро тағйир намедиҳад — натиҷа ҳамон як мемонад.
    assert second["expired"] == 0
    assert reservation.status == Reservation.Status.EXPIRED
    assert reservation.status_history.filter(to_status=Reservation.Status.EXPIRED).count() == 1


def test_expire_does_not_touch_confirmed_reservations(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    confirmed = services.confirm_reservation(
        reservation=reservation, actor=env["owner"], expected_version=reservation.row_version
    )
    _backdate(confirmed, ago=timedelta(hours=5))

    result = services.expire_reservations()
    confirmed.refresh_from_db()
    env["unit"].refresh_from_db()

    assert result["expired"] == 0
    assert confirmed.status == Reservation.Status.CONFIRMED
    assert env["unit"].status == Unit.Status.BOOKED


def test_expire_writes_system_sourced_history_and_audit(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    _expire_now(reservation)
    services.expire_reservations()

    row = reservation.status_history.filter(to_status=Reservation.Status.EXPIRED).first()
    assert row is not None
    assert row.source == "system"

    from apps.audit.models import AuditEvent

    event = AuditEvent.objects.filter(action="reservation.expired").first()
    assert event is not None
    assert event.source == "system"


def test_expire_respects_the_batch_size(env):
    company, owner, contact = env["company"], env["owner"], env["contact"]
    for index in range(3):
        unit = _unit(company, number=f"b{index}")
        _expire_now(_hold(company, unit, contact, owner))

    result = services.expire_reservations(batch_size=2)
    assert result["scanned"] == 2
    assert result["expired"] == 2


def test_expire_celery_task_runs_and_returns_counts(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    _expire_now(reservation)

    result = expire_task.apply().get()
    reservation.refresh_from_db()
    assert result["expired"] == 1
    assert reservation.status == Reservation.Status.EXPIRED


# --- 6. API -------------------------------------------------------------------
def test_api_create_hold_returns_201(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    resp = client.post(
        f"{URL}holds/",
        {
            "unit": str(env["unit"].id),
            "contact": str(env["contact"].id),
            "expected_version": env["unit"].row_version,
            "comment": "муштарии ҷиддӣ",
        },
        format="json",
    )
    assert resp.status_code == 201, resp.json()
    body = resp.json()
    assert body["status"] == "active"
    assert body["reservation_number"].startswith("RES-")
    env["unit"].refresh_from_db()
    assert env["unit"].status == Unit.Status.RESERVED


def test_api_second_hold_returns_409_unit_already_reserved(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    payload = {
        "unit": str(env["unit"].id),
        "contact": str(env["contact"].id),
        "expected_version": env["unit"].row_version,
    }
    assert client.post(f"{URL}holds/", payload, format="json").status_code == 201

    env["unit"].refresh_from_db()
    payload["expected_version"] = env["unit"].row_version
    resp = client.post(f"{URL}holds/", payload, format="json")
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "unit_already_reserved"


def test_api_hold_with_stale_unit_version_returns_409(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    resp = client.post(
        f"{URL}holds/",
        {
            "unit": str(env["unit"].id),
            "contact": str(env["contact"].id),
            "expected_version": env["unit"].row_version + 3,
        },
        format="json",
    )
    assert resp.status_code == 409
    assert resp.json()["error"]["code"] == "stale_version"


def test_api_hold_without_expected_version_returns_400(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    resp = client.post(
        f"{URL}holds/",
        {"unit": str(env["unit"].id), "contact": str(env["contact"].id)},
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "expected_version_required"


def test_api_confirm_and_cancel_flow(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])

    confirm = client.post(
        f"{URL}{reservation.id}/confirm/",
        {"expected_version": reservation.row_version},
        format="json",
    )
    assert confirm.status_code == 200, confirm.json()
    assert confirm.json()["status"] == "confirmed"

    version = confirm.json()["row_version"]
    cancel = client.post(
        f"{URL}{reservation.id}/cancel/",
        {"expected_version": version, "reason": "шартнома баста нашуд"},
        format="json",
    )
    assert cancel.status_code == 200, cancel.json()
    assert cancel.json()["status"] == "cancelled"
    env["unit"].refresh_from_db()
    assert env["unit"].status == Unit.Status.AVAILABLE


def test_api_cancel_without_reason_returns_400(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    resp = client.post(
        f"{URL}{reservation.id}/cancel/",
        {"expected_version": reservation.row_version},
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "validation_error"


def test_api_release_and_extend(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"], duration_hours=2)

    extend = client.post(
        f"{URL}{reservation.id}/extend/",
        {"expected_version": reservation.row_version, "hours": 2, "reason": "интизории муштарӣ"},
        format="json",
    )
    assert extend.status_code == 200, extend.json()

    release = client.post(
        f"{URL}{reservation.id}/release/",
        {"expected_version": extend.json()["row_version"], "reason": "озод карда шуд"},
        format="json",
    )
    assert release.status_code == 200, release.json()
    assert release.json()["status"] == "released"


def test_api_history_lists_transitions(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    services.cancel_reservation(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
        reason="санҷиш",
    )
    resp = client.get(f"{URL}{reservation.id}/history/")
    assert resp.status_code == 200
    statuses = [row["to_status"] for row in resp.json()["results"]]
    assert "cancelled" in statuses
    assert "active" in statuses


def test_api_allowed_actions_reflects_status_and_permissions(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])

    resp = client.get(f"{URL}{reservation.id}/allowed-actions/")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "active"
    assert set(body["actions"]) >= {"confirm", "extend", "cancel", "release"}
    cancel_rule = next(item for item in body["allowed_actions"] if item["action"] == "cancel")
    assert cancel_rule["requires_reason"] is True
    assert cancel_rule["required_permission"] == "reservation.cancel"


def test_api_allowed_actions_shrinks_after_cancel(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    services.cancel_reservation(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
        reason="санҷиш",
    )
    body = client.get(f"{URL}{reservation.id}/allowed-actions/").json()
    assert "confirm" not in body["actions"]
    assert "release" not in body["actions"]


def test_api_list_filters_by_active(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    active = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    other_unit = _unit(env["company"], number="9")
    closed = _hold(env["company"], other_unit, env["contact"], env["owner"])
    services.release_reservation(
        reservation=closed,
        actor=env["owner"],
        expected_version=closed.row_version,
        reason="озод",
    )

    resp = client.get(f"{URL}?active=true")
    assert resp.status_code == 200
    ids = [row["id"] for row in resp.json()["results"]]
    assert str(active.id) in ids
    assert str(closed.id) not in ids


def test_api_list_filters_by_project(env, auth_client):
    client = auth_client(env["owner"], env["company"])
    mine = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    other_unit = _unit(env["company"], number="8")
    _hold(env["company"], other_unit, env["contact"], env["owner"])

    resp = client.get(f"{URL}?project={env['unit'].project_id}")
    assert resp.status_code == 200
    assert [row["id"] for row in resp.json()["results"]] == [str(mine.id)]


# --- 7. Изолятсияи tenant ва иҷозатҳо ----------------------------------------
def test_reservation_of_another_tenant_returns_404(env, make_company, auth_client):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    other_company, other_owner, _ = make_company("Beta", slug="beta")
    client = auth_client(other_owner, other_company)

    assert client.get(f"{URL}{reservation.id}/").status_code == 404
    resp = client.post(
        f"{URL}{reservation.id}/cancel/",
        {"expected_version": reservation.row_version, "reason": "кӯшиши бегона"},
        format="json",
    )
    assert resp.status_code == 404


def test_cross_tenant_unit_is_not_holdable_through_the_api(env, make_company, auth_client):
    """ID-и объекти ширкати дигар умуман дар queryset нест -> 400, на 404/200."""
    other_company, other_owner, _ = make_company("Beta", slug="beta")
    other_unit = _unit(other_company, number="x1")
    client = auth_client(env["owner"], env["company"])

    resp = client.post(
        f"{URL}holds/",
        {
            "unit": str(other_unit.id),
            "contact": str(env["contact"].id),
            "expected_version": other_unit.row_version,
        },
        format="json",
    )
    assert resp.status_code == 400
    assert resp.json()["error"]["code"] == "validation_error"


def test_employee_cannot_create_a_hold(env, make_user, auth_client):
    employee = make_user("employee@example.com")
    _member(env["company"], employee, "employee")
    client = auth_client(employee, env["company"])

    resp = client.post(
        f"{URL}holds/",
        {
            "unit": str(env["unit"].id),
            "contact": str(env["contact"].id),
            "expected_version": env["unit"].row_version,
        },
        format="json",
    )
    assert resp.status_code == 403


def test_sales_agent_can_hold_but_cannot_confirm(env, make_user, auth_client):
    """Агент бандро мегузорад, вале тасдиқи он ҳуқуқи идоракунанда аст."""
    agent = make_user("agent@example.com")
    _member(env["company"], agent, "sales_agent")
    client = auth_client(agent, env["company"])

    created = client.post(
        f"{URL}holds/",
        {
            "unit": str(env["unit"].id),
            "contact": str(env["contact"].id),
            "expected_version": env["unit"].row_version,
        },
        format="json",
    )
    assert created.status_code == 201, created.json()

    reservation_id = created.json()["id"]
    confirm = client.post(
        f"{URL}{reservation_id}/confirm/",
        {"expected_version": created.json()["row_version"]},
        format="json",
    )
    assert confirm.status_code == 403

    body = client.get(f"{URL}{reservation_id}/allowed-actions/").json()
    assert "confirm" not in body["actions"]
    assert "cancel" not in body["actions"]
