"""P1 — «имрӯз»-и роҳи ПУЛ аз минтақаи вақти ШИРКАТ меояд (§33).

*** ЧӢ БУД ***

``serializers_staff_billing.py:462`` санаи пешфарзи сабти пардохтро бо
``dt.date.today()`` пур мекард. Ин бадтарин сарчашмаи «имрӯз» дар лоиҳа аст:

* он ``Company.timezone``-ро НАМЕБИНАД — ва маҳз ҳамон майдон дар
  ``apps/common/company_time.py`` ҳамчун ягона манбаи ҳақиқати рӯзи tenant
  эълон шудааст (``timezone.localdate()``-и хом дар ``services_*`` МАНЪ аст);
* он ҳатто ``settings.TIME_ZONE``-и Django-ро намебинад ва соати системаи
  КОНТЕЙНЕРро мегирад.

Ин дар сабти ПАРДОХТ буд, на дар ҷои дуюмдараҷа: маҳз ҳамин сана қистро
«мӯҳлатгузашта» ё «пардохтшуда» мекунад.

*** ЧАРО ДУ ШИРКАТ ДАР ЯК ТЕСТ ***

Як ширкат кофӣ нест. Дар лаҳзаи интихобшуда «имрӯз»-и Auckland ва «имрӯз»-и
Los Angeles ду рӯзи ГУНОГУНанд; ҳар манбаи ГЛОБАЛӢ (``date.today()`` = UTC-и
контейнер, ``timezone.localdate()`` = ``Asia/Dushanbe``) ҳатман яке аз ду
даъворо мешиканад. Бо як ширкат тест метавонист тасодуфан сабз шавад.
"""

from __future__ import annotations

import datetime as dt
from decimal import Decimal
from unittest import mock

import pytest

from apps.portal.models_payment import CustomerPayment
from apps.portal.services_customer import create_customer
from apps.portal.services_payment import record_payment

pytestmark = [pytest.mark.django_db]

#: 2026-03-01 20:00 UTC. Дар ин лаҳза:
#:   UTC (контейнер)      -> 2026-03-01
#:   Asia/Dushanbe (сервер) -> 2026-03-02
#:   Pacific/Auckland     -> 2026-03-02
#:   America/Los_Angeles  -> 2026-03-01
MOMENT = dt.datetime(2026, 3, 1, 20, 0, tzinfo=dt.UTC)


def _contact(company, email: str):
    from apps.crm.models import CRMContact

    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Тест",
        last_name="Муштарӣ",
        display_name="Тест Муштарӣ",
        email=email,
    )


@pytest.mark.parametrize(
    ("zone", "expected"),
    [
        ("Pacific/Auckland", dt.date(2026, 3, 2)),
        ("America/Los_Angeles", dt.date(2026, 3, 1)),
    ],
)
def test_payment_date_defaults_to_the_company_day(make_company, zone, expected) -> None:
    company, owner, _membership = make_company("Acme", slug=f"acme-{zone[-3:].lower()}")
    company.timezone = zone
    company.save(update_fields=["timezone", "updated_at"])
    customer = create_customer(
        company=company, contact=_contact(company, f"c-{zone[-3:]}@example.tj"), actor=owner
    )

    with mock.patch("apps.common.company_time.timezone.now", return_value=MOMENT):
        payment = record_payment(
            company=company,
            customer=customer,
            amount=Decimal("1000.00"),
            actor=owner,
        )

    assert (
        payment.payment_date == expected
    ), f"минтақаи {zone}: интизор {expected}, гирифта шуд {payment.payment_date}"
    assert payment.status == CustomerPayment.Status.PENDING


def test_explicit_payment_date_is_never_overwritten(make_company) -> None:
    """Санаи ошкори корманд (воридоти выписка) бетағйир мемонад."""
    company, owner, _membership = make_company("Beta", slug="beta-tz")
    customer = create_customer(
        company=company, contact=_contact(company, "b@example.tj"), actor=owner
    )

    with mock.patch("apps.common.company_time.timezone.now", return_value=MOMENT):
        payment = record_payment(
            company=company,
            customer=customer,
            amount=Decimal("500.00"),
            payment_date=dt.date(2026, 1, 15),
            actor=owner,
        )

    assert payment.payment_date == dt.date(2026, 1, 15)
