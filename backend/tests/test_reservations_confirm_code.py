"""Аудити Phase 3 — ErrorCode.RESERVATION_ALREADY_CONFIRMED (қарори Варианти A).

``confirm_reservation`` ҚАСДАН идемпотент аст: confirm-и дуюм 200 бармегардонад,
ҳолат ``confirmed`` мемонад ва ``row_version`` зиёд намешавад. Коди
``reservation_already_confirmed`` дар ҷавоби confirm ҲЕҶ ГОҲ пайдо намешавад —
вай танҳо аз ``extend``-и банди аллакай тасдиқшуда бармегардад ва маҳз барои
ҳамин дар қарордоди оммавӣ нигоҳ дошта мешавад (frontend packages/i18n калиди
``crm.errors.reservation_already_confirmed``-ро тарҷума мекунад).

Ин тестҳо ҳарду тарафи қарорро маҳкам мекунанд: агар касе тасодуфан confirm-ро
хатодиҳанда кунад Ё кодро аз extend хориҷ кунад — фавран мешикананд.
"""

from __future__ import annotations

import json
from decimal import Decimal

import pytest

from apps.crm.models import CRMContact
from apps.projects.models import Project
from apps.properties.models import Building, Unit
from apps.reservations import services
from apps.reservations.models import Reservation

pytestmark = [pytest.mark.django_db]

URL = "/api/v1/reservations/"


# --- ёрирасонҳо ---------------------------------------------------------------
def _unit(company, *, number="1"):
    project = Project.objects.create(company=company, name="P", code=f"P{number}")
    building = Building.objects.create(
        company=company, project=project, name="B", code=f"B{number}"
    )
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=number,
        status=Unit.Status.AVAILABLE,
        currency="TJS",
        base_price=Decimal("100000.00"),
        discount_amount=Decimal("0.00"),
        final_price=Decimal("100000.00"),
        current_price=Decimal("100000.00"),
    )


def _contact(company):
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name="Тест Муштарӣ",
    )


@pytest.fixture
def env(make_company):
    """Ширкат, соҳиб ва банди фаъоли омода барои сенарияҳои confirm."""
    company, owner, membership = make_company("Acme", slug="acme-confirm-code")
    unit = _unit(company)
    contact = _contact(company)
    reservation = services.create_hold(
        company=company,
        unit=unit,
        contact=contact,
        actor=owner,
        expected_unit_version=unit.row_version,
    )
    return {
        "company": company,
        "owner": owner,
        "membership": membership,
        "unit": unit,
        "contact": contact,
        "reservation": reservation,
    }


# --- 1. Confirm-и дуюм: 200, бе коди хато -------------------------------------
def test_second_confirm_is_idempotent_and_never_returns_the_error_code(env, auth_client):
    """Confirm-и такрорӣ: 200, confirmed, row_version бетағйир, БЕ коди хато.

    Санҷиши охирин қасдан аз болои ТАМОМИ матни ҷавоб меравад: агар рафтори
    confirm тасодуфан тағйир ёбад ва ``reservation_already_confirmed`` дар ягон
    ҷои ҷавоб пайдо шавад — тест фавран мешиканад.
    """
    client = auth_client(env["owner"], env["company"])
    reservation = env["reservation"]
    version_before_confirm = reservation.row_version

    first = client.post(
        f"{URL}{reservation.id}/confirm/",
        {"expected_version": version_before_confirm},
        format="json",
    )
    assert first.status_code == 200, first.json()
    assert first.json()["status"] == "confirmed"
    version_after_confirm = first.json()["row_version"]

    # Такрори ҳамон дархост бо version-и КӮҲНА — маҳз чунин мешавад ҳангоми
    # retry-и шабака ё ду пахши тугма.
    second = client.post(
        f"{URL}{reservation.id}/confirm/",
        {"expected_version": version_before_confirm},
        format="json",
    )
    assert second.status_code == 200, second.json()
    body = second.json()
    assert body["status"] == "confirmed"
    # row_version бетағйир: confirm-и дуюм ҳеҷ чизро нанавиштааст.
    assert body["row_version"] == version_after_confirm

    reservation.refresh_from_db()
    assert reservation.status == Reservation.Status.CONFIRMED
    assert reservation.row_version == version_after_confirm

    # Кафолати марказии қарор: коди хато дар ҳеҷ ҷои ҷавоб нест.
    assert "reservation_already_confirmed" not in json.dumps(body)


# --- 2. Чаро код зинда мемонад: extend-и банди тасдиқшуда ---------------------
def test_extend_of_a_confirmed_reservation_returns_the_error_code(env, auth_client):
    """Асосноккунии Варианти A: код воқеан аз extend партофта мешавад (409).

    Агар касе кодро «мурда» ҳисобида хориҷ кунад, ин тест мешиканад ва
    нишон медиҳад, ки вай қисми зиндаи қарордоди оммавӣ аст.
    """
    client = auth_client(env["owner"], env["company"])
    reservation = env["reservation"]
    confirmed = services.confirm_reservation(
        reservation=reservation,
        actor=env["owner"],
        expected_version=reservation.row_version,
    )

    resp = client.post(
        f"{URL}{confirmed.id}/extend/",
        {
            "expected_version": confirmed.row_version,
            "hours": 2,
            "reason": "санҷиши қарордод",
        },
        format="json",
    )
    assert resp.status_code == 409, resp.json()
    assert resp.json()["error"]["code"] == "reservation_already_confirmed"
