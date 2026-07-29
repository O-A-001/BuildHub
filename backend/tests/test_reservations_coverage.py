"""Phase 3 — роҳҳои НОДИРи ``apps/reservations/services.py``.

``tests/test_reservations.py`` роҳи асосии банди объектро мебандад. Ин файл
маҳз он шохаҳоеро мегирад, ки дар кори оддӣ ба назар намерасанд, вале маҳз
онҳо ҳангоми садама кор мекунанд:

* истиноди ширкати бегона ва объекти нестшуда — 4xx-и тоза, на 500;
* ``IntegrityError``-и база — ҳимояи ОХИРИН — ба хатои домении фаҳмо табдил
  меёбад;
* банди КӮҲНА объекти банди НАВРО озод намекунад, ва банди фаъоли дигар
  объектро дар ҷои худ нигоҳ медорад (маҳз ин ҷо double-booking пинҳон аст);
* объекти аллакай фурӯхта аз бекоркунии банд ба бозор БАРНАМЕГАРДАД;
* task-и мӯҳлат сатреро, ки дар байни сканкунӣ ва қулф тағйир ёфт, хомӯшона
  мегузарад.

**Дар бораи ``_drop_active_unit_index``.** Ду шоха (``not_hold_owner`` дар
``confirm`` ва «банди дигар мондааст» дар озодкунӣ) талаб мекунанд, ки барои
як объект ДУ сатри фаъол вуҷуд дошта бошад. Дар кори муқаррарӣ ин ҳолатро
``uq_reservation_active_unit`` дар сатҳи база намемонад. Вале санҷиши сатҳи
Python нусхаи ДУЮМи ҳимоя аст ва он бояд мустақилона кор кунад — масалан дар
базае, ки аз backup-и қисман барқарор шудааст ё дар он index дастӣ дур карда
шудааст. Барои ҳамин тест index-ро дар доираи ҳамон transaction-и худ дур
мекунад (rollback-и тест онро бармегардонад) ва рафтори қабати service-ро бе
такя ба база месанҷад.
"""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.db import IntegrityError, connection
from django.db.models.signals import post_save
from django.utils import timezone

from apps.common import exceptions as err
from apps.crm.models import CRMContact
from apps.notifications.models import Notification
from apps.projects.models import Project
from apps.properties import services as property_services
from apps.properties.models import Building, Unit
from apps.reservations import services
from apps.reservations.models import Reservation, ReservationNumberSequence

pytestmark = [pytest.mark.django_db]


# --- ёрирасонҳо ---------------------------------------------------------------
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
    return services.create_hold(
        company=company,
        unit=unit,
        contact=contact,
        actor=actor,
        expected_unit_version=unit.row_version,
        **extra,
    )


def _backdate(reservation, *, ago=timedelta(minutes=1)):
    """Мӯҳлати бандро ба гузашта мебарад (тақлиди «мӯҳлат гузашт»)."""
    now = timezone.now()
    Reservation.objects.filter(pk=reservation.pk).update(
        hold_started_at=now - ago - timedelta(hours=1), hold_expires_at=now - ago
    )
    reservation.refresh_from_db()
    return reservation


def _drop_active_unit_index():
    """``uq_reservation_active_unit``-ро дар доираи ҳамин тест дур мекунад.

    DDL дар SQLite ва PostgreSQL транзаксионӣ аст, бинобар ин rollback-и тест
    index-ро бармегардонад ва тестҳои дигар онро дар ҷояш меёбанд. Сабаби
    дуркунӣ дар docstring-и модул шарҳ дода шудааст.
    """
    with connection.cursor() as cursor:
        cursor.execute("DROP INDEX uq_reservation_active_unit")


def _raw_reservation(company, unit, contact, *, status=Reservation.Status.ACTIVE):
    """Сатри бандро мустақим менависад — барои тақлиди ҳолати ДУ банди фаъол."""
    now = timezone.now()
    return Reservation.objects.create(
        company=company,
        reservation_number=services.next_reservation_number(company),
        contact=contact,
        unit=unit,
        status=status,
        reservation_type=Reservation.ReservationType.SOFT_HOLD,
        hold_started_at=now - timedelta(hours=1),
        hold_expires_at=now + timedelta(hours=5),
    )


@pytest.fixture
def env(make_company):
    company, owner, membership = make_company("Acme", slug="acme")
    return {
        "company": company,
        "owner": owner,
        "membership": membership,
        "unit": _unit(company),
        "contact": _contact(company),
    }


# --- 1. Истинодҳои бегона ва нестшуда ----------------------------------------
def test_hold_with_a_contact_from_another_company_is_rejected(env, make_company):
    """Контакти ширкати дигар набояд ба банди мо часпад."""
    other_company, _other_owner, _ = make_company("Beta", slug="beta")
    foreign_contact = _contact(other_company, name="Муштарии бегона")

    with pytest.raises(err.CrossTenantReference) as exc:
        _hold(env["company"], env["unit"], foreign_contact, env["owner"])

    assert exc.value.details["entity"] == "crmcontact"
    assert Reservation.objects.count() == 0


def test_cancel_after_the_unit_was_removed_returns_not_found(env):
    """Объекти нестшуда бояд 404-и тоза диҳад, на 500-и норавшан."""
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    Unit.objects.filter(pk=env["unit"].pk).update(deleted_at=timezone.now())

    with pytest.raises(err.NotFound):
        services.cancel_reservation(
            reservation=reservation,
            actor=env["owner"],
            expected_version=reservation.row_version,
            reason="объект нест шуд",
        )


def test_confirm_of_a_removed_reservation_returns_not_found(env):
    """Банди нестшуда (soft-delete) тасдиқ намешавад."""
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    Reservation.objects.filter(pk=reservation.pk).update(deleted_at=timezone.now())

    with pytest.raises(err.NotFound):
        services.confirm_reservation(
            reservation=reservation, actor=env["owner"], expected_version=reservation.row_version
        )


# --- 2. Тарҷумаи ``IntegrityError`` ------------------------------------------
def test_integrity_error_on_the_active_unit_index_becomes_a_domain_conflict():
    """Ҳимояи ОХИРИН бояд 409-и домен диҳад, на 500.

    Матни хато дар PostgreSQL номи constraint-ро дар бар мегирад — маҳз ҳамин
    шакл дар истеҳсол дида мешавад.
    """
    mapped = services._map_integrity_error(
        IntegrityError(
            'duplicate key value violates unique constraint "uq_reservation_active_unit"'
        )
    )
    assert isinstance(mapped, err.UnitAlreadyReserved)
    assert mapped.details["reason"] == "concurrent_hold"


def test_integrity_error_on_the_number_index_becomes_a_duplicate_number_conflict():
    mapped = services._map_integrity_error(
        IntegrityError(
            'duplicate key value violates unique constraint "uq_reservation_company_number"'
        )
    )
    assert isinstance(mapped, err.ReservationConflict)
    assert mapped.details["reason"] == "duplicate_number"


def test_unknown_integrity_error_falls_back_to_a_plain_conflict():
    """Constraint-и ношинос набояд ба 500 табдил ёбад."""
    mapped = services._map_integrity_error(IntegrityError("ck_something_new failed"))
    assert isinstance(mapped, err.Conflict)
    assert mapped.details["reason"] == "integrity_error"
    assert mapped.http_status == 409


def test_a_reused_reservation_number_is_reported_as_a_conflict(env):
    """Ҳисобкунаки ба ақиб партофташуда бояд 409 диҳад, на 500.

    Ин ҳолати воқеӣ аст: ҷадвали ``ReservationNumberSequence`` аз backup-и
    кӯҳна барқарор шуд ё дастӣ ислоҳ карда шуд. Рақам такрор мешавад ва
    ``uq_reservation_company_number`` сатри дуюмро рад мекунад.
    """
    company, owner, contact = env["company"], env["owner"], env["contact"]
    _hold(company, env["unit"], contact, owner)

    ReservationNumberSequence.objects.filter(company=company, year=timezone.now().year).update(
        last_number=0
    )

    second_unit = _unit(company, number="dup")
    with pytest.raises(err.Conflict) as exc:
        _hold(company, second_unit, contact, owner)

    assert exc.value.http_status == 409
    # Сатри дуюм умуман сохта нашуд ва объект озод мондааст.
    assert Reservation.objects.filter(unit=second_unit).count() == 0
    second_unit.refresh_from_db()
    assert second_unit.status == Unit.Status.AVAILABLE


# --- 3. Мӯҳлати банд: қиматҳои нодуруст --------------------------------------
def test_boolean_hold_duration_is_rejected():
    """``True`` дар Python ``int`` аст — бе санҷиш он хомӯшона «1 соат» мешуд."""
    with pytest.raises(err.InvalidHoldDuration) as exc:
        services.resolve_hold_hours(True)
    assert exc.value.details["received"] == "True"


def test_non_numeric_hold_duration_is_rejected():
    with pytest.raises(err.InvalidHoldDuration) as exc:
        services.resolve_hold_hours("ду рӯз")
    assert exc.value.details["received"] == "ду рӯз"


# --- 4. Огоҳинома: гирандаи холӣ ва худи иҷрокунанда -------------------------
def test_notification_is_skipped_when_there_is_no_one_to_notify(env):
    """Худи иҷрокунанда ва масъули холӣ огоҳинома намегиранд.

    Иҷрокунанда натиҷаро дар ҷавоби HTTP мебинад; ``assigned_to``-и холӣ бошад
    умуман гиранда надорад — набояд ба ҷои он касе интихоб шавад.
    """
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    Reservation.objects.filter(pk=reservation.pk).update(assigned_to=None)
    reservation.refresh_from_db()

    services.cancel_reservation(
        reservation=reservation,
        actor=env["owner"],  # ҳамзамон ``created_by`` аст
        expected_version=reservation.row_version,
        reason="бе гиранда",
    )

    assert Notification.objects.filter(type="reservation.cancelled").count() == 0


# --- 5. Тасдиқ: version-ҳо ва соҳибии банд -----------------------------------
def test_confirm_with_a_stale_reservation_version_is_rejected(env):
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])

    with pytest.raises(err.StaleVersion) as exc:
        services.confirm_reservation(
            reservation=reservation,
            actor=env["owner"],
            expected_version=reservation.row_version + 7,
        )
    assert exc.value.details["entity_type"] == "reservation"


def test_confirm_with_a_stale_unit_version_is_rejected(env):
    """Объект дар зери по тағйир ёфт — нархи тасдиқшуда бояд аз нав дида шавад."""
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    env["unit"].refresh_from_db()

    with pytest.raises(err.StaleVersion) as exc:
        services.confirm_reservation(
            reservation=reservation,
            actor=env["owner"],
            expected_version=reservation.row_version,
            expected_unit_version=env["unit"].row_version + 5,
        )
    assert exc.value.details["entity_type"] == "unit"


def test_confirm_refuses_when_another_reservation_holds_the_unit(env):
    """*** Банд, ки дигар соҳиби объект нест, онро тасдиқ карда наметавонад. ***

    Вагарна ду банд ҳамон объектро тасдиқ мекарданд ва хона ду бор фурӯхта
    мешуд. Ниг. ба шарҳи ``_drop_active_unit_index`` дар сарлавҳаи модул.
    """
    company, owner, contact = env["company"], env["owner"], env["contact"]
    reservation = _hold(company, env["unit"], contact, owner)

    _drop_active_unit_index()
    newer = _raw_reservation(company, env["unit"], contact)
    # ``active_hold_for_unit`` соҳибро бо ``-created_at`` интихоб мекунад. Дар
    # Windows қарори (resolution) соат метавонад дағал бошад ва ҳарду сатр
    # ``created_at``-и БАРОБАР гиранд — он гоҳ «навтар» номуайян мешавад ва
    # тест тасодуфан меафтад. Бартариро ошкоро мегузорем (ҳамон услуб, ки дар
    # ``test_unit_is_not_freed_while_another_active_hold_remains``).
    Reservation.objects.filter(pk=newer.pk).update(
        created_at=reservation.created_at + timedelta(minutes=5)
    )

    with pytest.raises(err.ReservationConflict) as exc:
        services.confirm_reservation(
            reservation=reservation, actor=owner, expected_version=reservation.row_version
        )

    assert exc.value.details["reason"] == "not_hold_owner"
    reservation.refresh_from_db()
    newer.refresh_from_db()
    assert reservation.status == Reservation.Status.ACTIVE
    assert newer.status == Reservation.Status.ACTIVE


# --- 6. Бекоркунӣ / озодкунӣ аз ҳолати нодуруст ------------------------------
def test_release_of_a_cancelled_reservation_is_rejected(env):
    """Банди аллакай бекоршуда «озод» карда намешавад."""
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    services.cancel_reservation(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
        reason="муштарӣ даст кашид",
    )
    reservation.refresh_from_db()

    with pytest.raises(err.ReservationNotActive) as exc:
        services.release_reservation(
            reservation=reservation,
            actor=env["owner"],
            expected_version=reservation.row_version,
            reason="такрори дархост",
        )
    assert exc.value.details["status"] == Reservation.Status.CANCELLED


def test_unit_is_not_freed_while_another_active_hold_remains(env):
    """*** Объект то он даме озод намешавад, ки банди фаъоли ДИГАР дорад. ***

    Ин ҳимояи дуюми ҳамон қоидаест, ки double-booking-ро мебандад: ҳатто агар
    ҳамин банд соҳиби расмии он буд, сатри фаъоли дигар объектро дар ихтиёри
    худ нигоҳ медорад.
    """
    company, owner, contact, unit = env["company"], env["owner"], env["contact"], env["unit"]
    # Сатри рақиб ҳанӯз ``draft`` аст — объектро банд намекунад.
    rival = _raw_reservation(company, unit, contact, status=Reservation.Status.DRAFT)
    holder = _hold(company, unit, contact, owner)

    _drop_active_unit_index()
    # Акнун рақиб фаъол мешавад, вале КӮҲНАТАР аз соҳиби ҷорӣ мемонад.
    Reservation.objects.filter(pk=rival.pk).update(
        status=Reservation.Status.ACTIVE,
        created_at=holder.created_at - timedelta(minutes=5),
    )

    cancelled = services.cancel_reservation(
        reservation=holder,
        actor=owner,
        expected_version=holder.row_version,
        reason="муштарӣ рад кард",
    )
    unit.refresh_from_db()
    rival.refresh_from_db()

    assert cancelled.status == Reservation.Status.CANCELLED
    # Объект банд мемонад — банди рақиб зинда аст.
    assert unit.status == Unit.Status.RESERVED
    assert rival.status == Reservation.Status.ACTIVE
    row = cancelled.status_history.order_by("-created_at").first()
    assert row.metadata["was_hold_owner"] is True
    assert row.metadata["unit_released"] is False


def test_cancelling_a_reservation_does_not_return_a_sold_unit_to_the_market(env):
    """Объекти фурӯхта аз бекоркунии банд ``available`` НАМЕШАВАД.

    Баргардонидани фурӯш амали алоҳида ва ҳифзшуда аст
    (``unit.reverse_sale``); банд ҳеҷ гоҳ онро хомӯшона иҷро намекунад.
    """
    company, owner, contact, unit = env["company"], env["owner"], env["contact"], env["unit"]
    reservation = _hold(company, unit, contact, owner)
    confirmed = services.confirm_reservation(
        reservation=reservation, actor=owner, expected_version=reservation.row_version
    )
    unit.refresh_from_db()
    property_services.change_unit_status(
        unit,
        to_status=Unit.Status.SOLD,
        expected_version=unit.row_version,
        actor=owner,
        reason="шартнома баста шуд",
    )

    cancelled = services.cancel_reservation(
        reservation=confirmed,
        actor=owner,
        expected_version=confirmed.row_version,
        reason="сабти нодуруст",
    )
    unit.refresh_from_db()

    assert cancelled.status == Reservation.Status.CANCELLED
    assert unit.status == Unit.Status.SOLD
    row = cancelled.status_history.order_by("-created_at").first()
    assert row.metadata["unit_released"] is False


# --- 7. Дарозкунӣ аз ҳолати нодуруст -----------------------------------------
def test_extend_of_a_cancelled_reservation_is_rejected(env):
    """Мӯҳлатро танҳо банди ФАЪОЛ дароз карда метавонад."""
    reservation = _hold(env["company"], env["unit"], env["contact"], env["owner"])
    services.cancel_reservation(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
        reason="бекор шуд",
    )
    reservation.refresh_from_db()

    with pytest.raises(err.ReservationNotActive) as exc:
        services.extend_hold(
            reservation=reservation,
            actor=env["owner"],
            expected_version=reservation.row_version,
            hours=2,
        )
    assert exc.value.details["allowed"] == [Reservation.Status.ACTIVE]


# --- 8. Task-и мӯҳлат: сатри дар байни роҳ тағйирёфта -------------------------
def test_expire_skips_a_hold_that_changed_between_scan_and_lock(env):
    """Санҷиши ТАКРОРӢ дар дохили қулф банди навшударо намебандад.

    Сенария: task рӯйхати номзадҳоро мегирад; дар ҳамон лаҳза корбар мӯҳлати
    яке аз онҳоро дароз мекунад; вақте task ба он сатр мерасад, он дигар
    мувофиқ нест ва ХОМӮШОНА гузаронида мешавад. Бе санҷиши дуюм task банди
    аллакай навшударо мебаст.
    """
    company, owner, contact = env["company"], env["owner"], env["contact"]
    first = _backdate(_hold(company, _unit(company, number="s1"), contact, owner))
    second = _backdate(_hold(company, _unit(company, number="s2"), contact, owner))

    state = {"done": False}

    def _extend_the_other(sender, instance, **kwargs):
        # Танҳо як бор — дар лаҳзаи бастани банди аввалини батч.
        if state["done"] or instance.status != Reservation.Status.EXPIRED:
            return
        state["done"] = True
        target = second if instance.pk == first.pk else first
        Reservation.objects.filter(pk=target.pk).update(
            hold_expires_at=timezone.now() + timedelta(hours=4)
        )

    post_save.connect(_extend_the_other, sender=Reservation)
    try:
        result = services.expire_reservations()
    finally:
        post_save.disconnect(_extend_the_other, sender=Reservation)

    first.refresh_from_db()
    second.refresh_from_db()
    statuses = {first.status, second.status}

    assert result["scanned"] == 2
    assert result["expired"] == 1
    assert result["skipped"] == 1
    # Банди навшуда фаъол мемонад — маҳз ҳамин чизро санҷиши дуюм ҳимоя мекунад.
    assert statuses == {Reservation.Status.EXPIRED, Reservation.Status.ACTIVE}
