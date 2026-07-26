"""Инварианти асосии Phase 3: як объект — як банди фаъол.

Ин тестҳо маҳз constraint-и САТҲИ БАЗАро месанҷанд, на мантиқи service. Санҷиши
сатҳи Python (``if Reservation.objects.filter(...).exists()``) ду transaction-и
ҳамзамонро намепӯшонад: ҳарду холӣ мебинанд ва ҳарду менависанд. Танҳо база
метавонад ин мусобиқаро қатъ кунад.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.crm.models import CRMContact
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.reservations.models import ACTIVE_RESERVATION_STATUSES, Reservation

pytestmark = pytest.mark.django_db


@pytest.fixture
def company(make_company):
    company, _owner, _membership = make_company()
    return company


@pytest.fixture
def unit(company):
    project = Project.objects.create(company=company, name="P", code="P1")
    building = Building.objects.create(company=company, project=project, name="B", code="B1")
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number="1",
        status=Unit.Status.AVAILABLE,
    )


def _contact(company, **extra):
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name="Тест Муштарӣ",
        **extra,
    )


def _reservation(company, contact, unit, *, number, status):
    now = timezone.now()
    return Reservation.objects.create(
        company=company,
        reservation_number=number,
        contact=contact,
        unit=unit,
        status=status,
        reservation_type=Reservation.ReservationType.SOFT_HOLD,
        hold_started_at=now,
        hold_expires_at=now + timedelta(hours=24),
    )


@pytest.mark.parametrize("status", sorted(ACTIVE_RESERVATION_STATUSES))
def test_second_active_reservation_on_same_unit_is_rejected(company, unit, status):
    """Ҳар ҳолати «фаъол» бояд банди дуюми ҳамон объектро манъ кунад."""
    contact = _contact(company)
    _reservation(company, contact, unit, number=f"RES-A-{status}", status=status)

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            _reservation(company, contact, unit, number=f"RES-B-{status}", status=status)


def test_reservation_released_frees_the_unit(company, unit):
    """Банди хотимаёфта объектро озод мекунад — банди нав иҷозат дорад."""
    contact = _contact(company)
    first = _reservation(
        company, contact, unit, number="RES-REL-1", status=Reservation.Status.ACTIVE
    )

    first.status = Reservation.Status.RELEASED
    first.released_at = timezone.now()
    first.save(update_fields=["status", "released_at", "updated_at"])

    second = _reservation(
        company, contact, unit, number="RES-REL-2", status=Reservation.Status.ACTIVE
    )
    assert second.pk != first.pk


def test_terminal_statuses_do_not_block_the_unit(company, unit):
    """Банди expired/cancelled/released объектро банд намекунад."""
    contact = _contact(company)
    terminal = [
        Reservation.Status.EXPIRED,
        Reservation.Status.CANCELLED,
        Reservation.Status.RELEASED,
    ]
    for index, status in enumerate(terminal):
        _reservation(company, contact, unit, number=f"RES-T-{index}", status=status)

    # Ҳеҷ яке аз онҳо банди фаъолро тақлид намекунад, бинобар ин банди нав мешавад.
    active = _reservation(
        company, contact, unit, number="RES-T-ACTIVE", status=Reservation.Status.ACTIVE
    )
    assert active.status == Reservation.Status.ACTIVE


def test_reservation_number_is_unique_per_company(company, unit):
    """Рақами банд дар доираи ширкат ягона аст."""
    contact = _contact(company)
    _reservation(company, contact, unit, number="RES-DUP", status=Reservation.Status.ACTIVE)

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            _reservation(
                company, contact, unit, number="RES-DUP", status=Reservation.Status.CANCELLED
            )


def test_hold_window_must_be_forward(company, unit):
    """Мӯҳлати банд бояд баъди оғози он бошад."""
    contact = _contact(company)
    now = timezone.now()

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            Reservation.objects.create(
                company=company,
                reservation_number="RES-BADWINDOW",
                contact=contact,
                unit=unit,
                status=Reservation.Status.ACTIVE,
                reservation_type=Reservation.ReservationType.SOFT_HOLD,
                hold_started_at=now,
                hold_expires_at=now - timedelta(hours=1),
            )
