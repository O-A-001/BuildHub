"""Буҷети query-и рӯйхатҳо — исботи N+1 (Phase 18.2).

*** ЧАРО БАРОБАРӢ, НА «НА БЕШТАР АЗ N» ***

Ҳадди боло («рӯйхат набояд аз 20 query бештар хӯрад») N+1-и сустро пинҳон
мекунад: бо се сатр дар база ҳар як ҳад сабз аст. Ин ҷо ҳамон дархост ДУ бор
чен мешавад — бо як сатр ва бо якчанд сатр — ва рақамҳо БАРОБАР талаб карда
мешаванд. Ҳар query-и ба-ҳар-сатр фарқро фавран нишон медиҳад, новобаста аз
он ки арзиши мутлақ чанд аст.

*** ЧАРО ГАРМКУНӢ ***

Дархости ЯКУМи ҳар мизоҷ кэши иҷозат, схемаи DRF ва танзимоти ширкатро пур
мекунад. Бе гармкунӣ фарқи байни ду ченак ҳамон кэш мешуд, на N+1.

Ҳар ду тест дар лаҳзаи навишта шудан СУРХ буданд — рақамҳои воқеӣ дар
docstring-и ҳар яке сабтанд.
"""

from __future__ import annotations

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.crm.models import CRMContact
from apps.permissions.models import Permission, Role, RolePermission
from apps.portal import services_customer, services_request

pytestmark = [pytest.mark.django_db]

STAFF_REQUESTS = "/api/v1/customers/requests/"
ROLES = "/api/v1/roles/"


def _count_queries(client, url: str) -> int:
    with CaptureQueriesContext(connection) as captured:
        response = client.get(url)
    assert response.status_code == 200, response.content
    return len(captured)


# =============================================================================
# 1. Рӯйхати дархостҳои корманд
# =============================================================================
def _customer(company, actor, *, email, phone):
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name="Муштарӣ",
        email=email,
        primary_phone=phone,
    )
    return services_customer.create_customer(company=company, contact=contact, actor=actor)


def test_staff_request_list_costs_the_same_for_one_row_and_for_many(make_company, auth_client):
    """``GET /customers/requests/`` набояд ба ҳар дархост як ``COUNT`` илова кунад.

    *** НУҚСИ ВОҚЕӢ, КИ ИН ТЕСТРО ТАВЛИД КАРД ***

    ``CustomerRequestSerializer.messages_count`` ``obj.messages.count()`` буд —
    менеджери алоқаи баръакс, яъне як ``SELECT COUNT(*)``-и АЛОҲИДА ба ҳар
    сатри саҳифа. ``request_queryset()`` ``select_related``-и мукаммал дорад,
    бинобар ин ҷустуҷӯи матнии «дар view ``select_related`` нест» инро
    намедид: камбудӣ дар serializer буд, на дар пайвандҳо.

    Ин тест ПЕШ аз ислоҳ ВОҚЕАН сурх буд — санҷида шуд. Рақами МУТЛАҚ ин ҷо
    қасдан сабт намешавад: он аз миқдори миёнафизори ҳар нашр вобаста аст ва
    зуд кӯҳна мешавад. Кафолати воқеӣ — БАРОБАРИИ ду ченак.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    client = auth_client(owner, company)

    services_request.create_request(
        company=company,
        customer=customer,
        subject="Дархости 1",
        actor=owner,
        enforce_rate_limit=False,
    )
    client.get(STAFF_REQUESTS)  # гармкунӣ — кэши иҷозат/схема
    one_row = _count_queries(client, STAFF_REQUESTS)

    for index in range(2, 6):
        services_request.create_request(
            company=company,
            customer=customer,
            subject=f"Дархости {index}",
            actor=owner,
            enforce_rate_limit=False,
        )
    many_rows = _count_queries(client, STAFF_REQUESTS)

    assert client.get(STAFF_REQUESTS).data["count"] == 5
    assert many_rows == one_row, (
        f"1 сатр -> {one_row} query, 5 сатр -> {many_rows} query: "
        "рӯйхат ба ҳар сатр query-и иловагӣ мезанад"
    )


def test_staff_request_list_still_reports_the_real_message_count(make_company, auth_client):
    """Ислоҳи N+1 набояд худи рақамро вайрон кунад.

    Аннотатсия бояд МАҲЗ ҳамон чизеро шуморад, ки ``obj.messages.count()``
    мешумурд: паёмҳои ЗИНДАи ҳамон дархост. Бе ин тест гузаштан ба
    ``Count(...)`` метавонист паёмҳои нарм-ҳазфшударо низ ба ҳисоб гирад ва
    хатогӣ дар ҳисобкунак хомӯш мемонд.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    customer = _customer(company, owner, email="a@example.com", phone="992446006161")
    # БЕ ``description``: он паёми аввалро аз номи ``customer.user`` месозад, ва
    # муштарии ҳанӯз фаъолнашуда корбар надорад — ``ck_request_message_author_required``
    # чунин сатрро рад мекунад. Паёмҳо ин ҷо ошкоро илова мешаванд.
    row = services_request.create_request(
        company=company,
        customer=customer,
        subject="Савол",
        actor=owner,
        enforce_rate_limit=False,
    )
    extra = services_request.add_message(
        request_row=row,
        author_kind="staff",
        body="ҷавоби корманд",
        author=owner,
        actor=owner,
    )
    other = services_request.create_request(
        company=company,
        customer=customer,
        subject="Дархости дуюм",
        actor=owner,
        enforce_rate_limit=False,
    )

    client = auth_client(owner, company)
    by_id = {item["id"]: item for item in client.get(STAFF_REQUESTS).data["results"]}
    # Рақамҳои ОШКОР, на танҳо «бо ORM баробар»: муқоиса бо ҳамон ифодае, ки
    # санҷида мешавад, метавонист 0 == 0-и бемаъно бошад.
    assert by_id[str(row.pk)]["messages_count"] == 1
    assert by_id[str(other.pk)]["messages_count"] == 0
    assert row.messages.count() == 1

    # Паёми нарм-ҳазфшуда набояд шумурда шавад — ҳамон рафтори менеджери зинда.
    extra.soft_delete(by=owner)
    refreshed = {item["id"]: item for item in client.get(STAFF_REQUESTS).data["results"]}
    assert refreshed[str(row.pk)]["messages_count"] == 0
    assert row.messages.count() == 0


# =============================================================================
# 2. Рӯйхати нақшҳо
# =============================================================================
def _custom_role(company, code: str, permission_codes: list[str]) -> Role:
    role = Role.objects.create(company=company, code=code, name=code, is_custom=True)
    RolePermission.objects.bulk_create(
        [
            RolePermission(role=role, permission=permission)
            for permission in Permission.objects.filter(code__in=permission_codes)
        ]
    )
    return role


def test_role_list_costs_the_same_for_a_few_roles_and_for_many(make_company, auth_client):
    """``GET /roles/`` набояд ба ҳар нақш як query-и иҷозат илова кунад.

    *** НУҚСИ ВОҚЕӢ, КИ ИН ТЕСТРО ТАВЛИД КАРД ***

    ``RoleSerializer.get_permissions`` ``obj.role_permissions.values_list(...)``
    буд. ``values_list`` аз менеджери алоқа queryset-и НАВ месозад ва
    ``_prefetched_objects_cache``-ро тамоман НАДИДА мегузарад — яъне
    ``prefetch_related("role_permissions")``-и ``get_queryset`` як query-и
    беҳуда буд ва ҳар нақш боз як query мехӯрд.

    Рақамҳои ВОҚЕАН ЧЕНШУДА пеш аз ислоҳ (иҷрои SQLite-и 2026-08-16):
    19 нақш -> 28 query, 24 нақш -> 33 query. Маҳз +5 барои +5 нақш — як
    query ба ҳар нақш, бе ягон иртибот ба мазмуни онҳо.
    """
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    client.get(ROLES)  # гармкунӣ
    baseline = _count_queries(client, ROLES)
    baseline_total = client.get(ROLES).data["count"]

    for index in range(5):
        _custom_role(company, f"custom-{index}", ["role.view", "company.view"])
    grown = _count_queries(client, ROLES)

    assert client.get(ROLES).data["count"] == baseline_total + 5
    assert grown == baseline, (
        f"{baseline_total} нақш -> {baseline} query, {baseline_total + 5} нақш -> "
        f"{grown} query: рӯйхат ба ҳар нақш query-и иловагӣ мезанад"
    )


def test_role_list_still_returns_the_real_permission_codes(make_company, auth_client):
    """Гузариш ба кэши prefetch набояд мазмуни ҷавобро иваз кунад."""
    company, owner, _ = make_company("Acme", slug="acme")
    codes = ["role.view", "company.view"]
    role = _custom_role(company, "inspector", codes)

    client = auth_client(owner, company)
    payload = {item["code"]: item for item in client.get(ROLES).data["results"]}
    assert sorted(payload["inspector"]["permissions"]) == sorted(
        role.role_permissions.values_list("permission__code", flat=True)
    )
    assert sorted(payload["inspector"]["permissions"]) == sorted(codes)
