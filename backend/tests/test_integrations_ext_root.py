"""P2 — решаи ``/api/ext/v1/`` аз дарвозаи калиди API мегурехт.

*** ЧӢ БУД ***

``DefaultRouter`` решаро ХУДАШ месозад (``APIRootView``) ва он
``permission_classes``-и ПЕШФАРЗИ DRF мегирад — ``IsAuthenticated``, на
``HasApiKeyScope``-и ``ExtApiViewSet``. Дар шакли зинда ин чунин буд:

    root view class: rest_framework.routers.APIRootView
    permission_classes: [rest_framework.permissions.IsAuthenticated]

Яъне токени МУҚАРРАРИИ dashboard 200 бо номи ҳамаи ҳафт ресурси сарҳади
берунӣ мегирифт. Ин худ аз худ маълумоти доменро дарз намекард, вале
харитаи пурраи API-и мошиниро ба ҳар корбари воридшуда мекушод ва ҳамон
дарвозаеро давр мезад, ки ҳар ресурси зерин қасдан дорад.

*** ЧАРО РЕША УМУМАН ЗИНДА МЕМОНАД ***

Роҳи осонтарин ``SimpleRouter`` буд — реша тамоман нест мешуд. Вале реша
барои мизоҷи МОШИНӢ арзиши воқеӣ дорад: вай ягона роҳи худкори «кадом
ресурсҳо ҳастанд» мебошад ва қарордоди оммавии ``views_ext`` маҳз ҳамин
кушодагиро ваъда медиҳад. Аз ин рӯ реша монд, вале акнун калид талаб мекунад.
"""

from __future__ import annotations

import pytest

from apps.integrations import services_api_key as key_services
from apps.integrations.scope_registry import ApiScope

pytestmark = [pytest.mark.django_db, pytest.mark.api]

EXT_ROOT = "/api/ext/v1/"


@pytest.fixture
def ext_company(make_company):
    from apps.subscriptions.models import Subscription

    company, owner, membership = make_company(name="Ext Root LLC", slug="ext-root-llc")
    subscription = Subscription.objects.filter(company=company).first()
    if subscription is not None:
        entitlements = dict(subscription.entitlements or {})
        entitlements["api_access"] = True
        subscription.entitlements = entitlements
        subscription.save(update_fields=["entitlements", "updated_at"])
    return company, owner, membership


def test_dashboard_token_cannot_read_the_ext_api_root(ext_company, auth_client):
    """Токени муқаррарии мизи корӣ набояд харитаи сарҳади беруниро бинад."""
    company, owner, _membership = ext_company

    response = auth_client(owner, company).get(EXT_ROOT)

    assert response.status_code == 401, response.content
    # Ҳеҷ номи ресурс дар ҷавоб намемонад.
    body = response.content.decode()
    for resource in ("projects", "buildings", "units", "customers"):
        assert resource not in body


def test_anonymous_request_cannot_read_the_ext_api_root(api):
    response = api.get(EXT_ROOT)

    assert response.status_code in (401, 403), response.content


def test_a_real_api_key_still_sees_the_root(ext_company):
    """Реша барои мизоҷи МОШИНӢ зинда мемонад — вагарна ислоҳ аз камбудӣ бадтар мебуд.

    ``HasApiKeyScope`` дар реша кор карда НАМЕТАВОНИСТ: вай fail-closed аст ва
    view-и бе ``required_scopes`` (реша маҳз ҳамин аст) 403 мегирад — яъне
    соҳиби калиди ҳақиқӣ низ дари пӯшида мегирифт.
    """
    from rest_framework.test import APIClient

    company, _owner, membership = ext_company
    _key, raw = key_services.create_api_key(
        company, membership, name="root", scopes=[ApiScope.PROJECTS_READ]
    )
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"ApiKey {raw}")

    response = client.get(EXT_ROOT)

    assert response.status_code == 200, response.content
    assert "projects" in response.json()


def test_a_narrow_key_still_sees_the_root(ext_company):
    """Реша доира эълон намекунад — калиди як доира набояд аз он ронда шавад."""
    from rest_framework.test import APIClient

    company, _owner, membership = ext_company
    _key, raw = key_services.create_api_key(
        company, membership, name="narrow", scopes=[ApiScope.CUSTOMERS_READ]
    )
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"ApiKey {raw}")

    assert client.get(EXT_ROOT).status_code == 200
