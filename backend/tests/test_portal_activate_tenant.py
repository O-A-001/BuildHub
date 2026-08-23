"""Фаъолсозии кабинети муштарӣ бе tenant дар дархост.

*** КАМБУДИИ ВОҚЕИЕ, КИ ИН ФАЙЛ МЕБАНДАД ***

Мактуби даъват истиноди `…/customer/activate?token=…` мефиристад. Он ҳеҷ
tenant надорад: на зерсоҳа, на сарлавҳаи боэътимод, ва на токени вуруд —
ҳисоб ҳанӯз вуҷуд надорад. `PortalActivateView` бошад ширкатро танҳо аз
худи дархост меҷуст ва фавран `company_required` мепартофт.

Чени зинда дар ширкати НАВ:
    POST /api/v1/portal/auth/activate/  -> 400 company_required
яъне муштарии даъватшуда ҳеҷ гоҳ кабинетро фаъол карда наметавонист ва
тамоми занҷири портал/таҳвил/кафолат баста мемонд.

`PortalLoginView` ҳамин ҳолатро аллакай ҳал мекунад — вай tenant-ро аз ХУДИ
корбар мегирад. Ин ҷо ҳамон қоида бо манбаи дигар: даъватнома аз рӯи
`token_hash` ЯГОНА аст ва худаш ширкатро медонад.
"""

from __future__ import annotations

import pytest
from django.urls import reverse

from apps.common.utils.security import hash_token

pytestmark = [pytest.mark.django_db, pytest.mark.security]


def _invite(company, customer_email: str):
    """Контакт → муштарӣ → даъватнома, ҳамааш тавассути сервисҳои маҳсулот."""
    from apps.crm.models import CRMContact
    from apps.portal import services_customer

    contact = CRMContact.objects.create(
        company=company, first_name="Зарина", last_name="Одинаева", email=customer_email
    )
    customer = services_customer.create_customer(company=company, contact=contact, actor=None)
    _invitation, raw_token = services_customer.invite_customer(customer=customer, actor=None)
    return customer, raw_token


def test_activation_works_without_a_tenant_in_the_request(make_company, api):
    """Маҳз ҳолати мактуб: ҳеҷ зерсоҳа, ҳеҷ сарлавҳа, ҳеҷ токен."""
    company, _owner, _ = make_company("Порталсоз ҶДММ", slug="portal-activate-1")
    profile, raw_token = _invite(company, "buyer.activate@example.local")

    response = api.post(
        reverse("portal-auth-activate"),
        {"token": raw_token, "password": "Sarband#Norak73"},
        format="json",
    )

    assert response.status_code == 200, response.content[:300]
    assert "access" in response.json()
    profile.refresh_from_db()
    assert profile.portal_status == "active"


def test_an_unknown_token_still_answers_company_required(api):
    """Токени бегона набояд ба ширкати тасодуфӣ афтад."""
    response = api.post(
        reverse("portal-auth-activate"),
        {"token": "nobody-has-this-token", "password": "Sarband#Norak73"},
        format="json",
    )

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "company_required"


def test_the_lookup_is_by_hash_not_by_the_raw_token(make_company):
    """Сирри хом дар пойгоҳ нест — ҷустуҷӯ танҳо бо hash.

    Бе ин, иловаи fallback метавонист роҳи нави хондани токени хомро кушояд.
    """
    from apps.portal.models import CustomerInvitation

    company, _owner, _ = make_company("Порталсоз-2 ҶДММ", slug="portal-activate-2")
    _profile, raw_token = _invite(company, "buyer.hash@example.local")

    row = CustomerInvitation.objects.get(token_hash=hash_token(raw_token))
    assert row.company_id == company.id
    assert not CustomerInvitation.objects.filter(token_hash=raw_token).exists()
