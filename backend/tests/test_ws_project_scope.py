"""Доираи ЛОИҲА дар қабати realtime — қабати 4-и ``NotificationConsumer``.

*** КАМБУДИИ ЗИНДА, КИ ИН ФАЙЛ МЕБАНДАД ***

Гейти иҷозат (``tests/test_ws_permission_filter.py``) ба саволи «оё ӯ ин
ДОМЕНро мехонад» ҷавоб медиҳад. Ба саволи «оё ӯ ин ЛОИҲАро мебинад» ҳеҷ кас
ҷавоб намедод, ва дар стеки QA чунин чен шуд::

    GET /api/v1/units/<воҳиди лоиҳаи бегона>/   (муҳандиси маҳдуд) -> 404
    ws://…/ws/notifications/?ticket=…           (ҳамон муҳандис)
    → {"type":"inventory","data":{"unit_id":"…","building_id":"…",
       "current_price":"424242.00","event":"unit.price_changed"}}

REST мебаст, WebSocket мекушод — ва НАРХи лоиҳаи бегонаро мефиристод.

Ҳамон стеки ВОҚЕӢ санҷида мешавад, ки дар prod кор мекунад
(``JWTAuthMiddleware`` -> ``NotificationConsumer`` -> қабати каналҳо), на
даъвати мустақими метод.

*** СЕ ҲОЛАТИ ГИРАНДА ***

``None`` (бе маҳдудият) → ҳама чиз мерасад;
``(A,)``               → танҳо рӯйдоди лоиҳаи A;
``()``                 → ҳеҷ рӯйдоди ба лоиҳа бурдашаванда.

Фарқи ``None`` ва ``()`` маҳз ҳамон домест, ки дар ҳар қабати доира одам
меафтад — бинобар ин ҳар се ҳолат ҷудогона санҷида мешавад.

*** КАДОМ ҲОЛАТ АЗ КУҶО МЕОЯД ***

``authz.project_scope_ids`` барои корбари БЕ ягон таъинот ``None`` медиҳад,
на ``()`` — қарори ошкори ҳамон функсия (``ConstructionRoleAssignment`` API
надорад, пас «бе таъинот» ҳолати ОДДӢ аст, на хатои оператор). Реалтайм ин
қарорро такрор мекунад, вагарна WS аз REST ТАНГТАР мешуд ва корбар рӯйхати
пур, вале dashboard-и мурда медид.

``()`` бошад ҳолати «маҳз ҳеҷ лоиҳа» аст (узвияти ғайрифаъол ва ҳар
даъваткунандаи ояндае, ки онро ошкоро медиҳад). Он дар сатҳи функсия санҷида
мешавад — ниг. ``test_empty_scope_tuple_lets_nothing_through``.
"""

from __future__ import annotations

import asyncio

import pytest
from asgiref.sync import sync_to_async
from channels.testing import WebsocketCommunicator

from apps.authentication.channels_auth import JWTAuthMiddleware
from apps.construction.models import ConstructionRoleAssignment
from apps.memberships.models import Membership
from apps.notifications import consumers as ws
from apps.notifications.consumers import NotificationConsumer
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import assign_role, authz, create_default_scope
from apps.projects.models import Project

APP = JWTAuthMiddleware(NotificationConsumer.as_asgi())

pytestmark = pytest.mark.security

_SEQ = {"n": 0}


def _next() -> int:
    _SEQ["n"] += 1
    return _SEQ["n"]


def _project(company, name) -> Project:
    return Project.objects.create(
        company=company, name=name, code=f"WS{_next():05d}", status=Project.Status.ACTIVE
    )


def _member(company, user, codes):
    """Узви дорои МАҲЗ ҳамин кодҳо — БЕ ``project.view_all``.

    Маҳз набудани коди умумиширкатӣ ин файлро аз
    ``test_ws_permission_filter.py`` фарқ мекунонад: он ҷо гейти иҷозат
    ҷудо санҷида мешавад, ин ҷо — гейти доира.
    """
    role_code = f"wsscope{_next()}"
    role = Role.objects.create(
        company=company, code=role_code, name=role_code, is_system=False, is_custom=True
    )
    for code in codes:
        RolePermission.objects.create(role=role, permission=Permission.objects.get(code=code))
    membership = Membership.objects.create(
        company=company, user=user, status=Membership.Status.ACTIVE
    )
    assign_role(membership, role_code)
    create_default_scope(membership, "company")
    return membership


def _assign(company, user, project):
    """Таъиноти лоиҳа — манбаи ЯГОНАИ ҳақиқати доира (``authz`` ҳамонро мехонад)."""
    return ConstructionRoleAssignment.objects.create(
        company=company, project=project, user=user, role="engineer"
    )


def _ticket(user, company) -> str:
    from apps.notifications.ws_tickets import issue_ticket

    ticket, _ = issue_ticket(str(user.id), str(company.id))
    return ticket


async def _open(ticket):
    comm = WebsocketCommunicator(APP, f"/ws/notifications/?ticket={ticket}")
    connected, _ = await comm.connect()
    assert connected is True, "handshake rejected"
    ready = await comm.receive_json_from(timeout=3)
    assert ready["type"] == "connection.ready"
    return comm


async def _silent_after(ticket, sends, *, timeout=1.0) -> bool:
    """``True`` агар ПАС аз ``sends`` ҳеҷ паём НАРАСАД.

    ``receive_nothing`` истифода мешавад, на ``receive_json_from``-и дар
    ``try``: дуюмӣ дар timeout ``CancelledError`` мепартояд ва тест на «сабз»,
    балки САДАМА мешуд — яъне натиҷа беэътибор.
    """
    comm = await _open(ticket)
    for fn, args in sends:
        await sync_to_async(fn)(*args)
    silent = await comm.receive_nothing(timeout=timeout)
    await comm.disconnect()
    return silent


async def _first_after(ticket, sends, *, timeout=3.0):
    """Аввалин паёми расида пас аз ``sends``."""
    comm = await _open(ticket)
    for fn, args in sends:
        await sync_to_async(fn)(*args)
    message = await comm.receive_json_from(timeout=timeout)
    await comm.disconnect()
    return message


# =============================================================================
# 1. Маҳз ҳамон камбудии зинда: нархи воҳиди лоиҳаи бегона
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_scoped_member_never_receives_unit_price_of_another_project(make_company, make_user):
    """``unit.*`` дар REST ба ``building__project_id`` бурида мешавад, вале
    payload-и он ``project_id`` НАДОРАД → fail-closed, партофта мешавад."""
    from apps.properties import events as property_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    project_a = _project(company, "Лоиҳаи A")
    user = make_user(f"scoped{_next()}@example.com")
    membership = _member(company, user, ["unit.view"])
    _assign(company, user, project_a)
    assert authz.project_scope_ids(membership) == (project_a.pk,)

    silent = asyncio.run(
        _silent_after(
            _ticket(user, company),
            [
                (
                    property_events.broadcast_inventory,
                    (
                        company.id,
                        property_events.UNIT_PRICE_CHANGED,
                        {"unit_id": "u1", "building_id": "b1", "current_price": "424242.00"},
                    ),
                )
            ],
        )
    )
    assert silent is True, "нархи воҳиди берун аз доира ба узви маҳдуд расид"


# =============================================================================
# 2. Ду тараф: рӯйдоди лоиҳаи ХУД мерасад, лоиҳаи БЕГОНА не
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_scoped_member_receives_only_events_of_the_assigned_project(make_company, make_user):
    from apps.finance import events as finance_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    project_a = _project(company, "Лоиҳаи A")
    project_b = _project(company, "Лоиҳаи B")
    user = make_user(f"acc{_next()}@example.com")
    _member(company, user, ["finance.view"])
    _assign(company, user, project_a)

    # Тартиб МУҲИМ аст: аввал лоиҳаи БЕГОНА, баъд ХУДӢ. Агар филтр кор
    # накунад, аввалин паёми расида ``i-b`` мешавад ва тест сурх мезанад.
    message = asyncio.run(
        _first_after(
            _ticket(user, company),
            [
                (
                    finance_events.broadcast_finance,
                    (
                        company.id,
                        finance_events.INVOICE_APPROVAL_REQUIRED,
                        {
                            "invoice_id": "i-b",
                            "project_id": str(project_b.pk),
                            "number": "INV-B",
                            "total_amount": "1333332.00",
                        },
                    ),
                ),
                (
                    finance_events.broadcast_finance,
                    (
                        company.id,
                        finance_events.INVOICE_APPROVAL_REQUIRED,
                        {
                            "invoice_id": "i-a",
                            "project_id": str(project_a.pk),
                            "number": "INV-A",
                            "total_amount": "11.00",
                        },
                    ),
                ),
            ],
        )
    )
    assert message["data"]["invoice_id"] == "i-a", message
    assert message["data"]["project_id"] == str(project_a.pk)
    # Маблағи лоиҳаи бегона дар ҳеҷ ҷои паём нест.
    assert "1333332.00" not in str(message)


# =============================================================================
# 3. Узви БЕ таъинот — реалтайм бояд АЙНАН мисли REST рафтор кунад
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_member_without_any_assignment_follows_the_same_rule_as_rest(make_company, make_user):
    """Бе таъинот ``project_scope_ids`` ``()`` медиҳад → рӯйдод НАМЕРАСАД.

    Ин тест ЯКХЕЛА будани ду қабатро мебандад, на худи сиёсатро: ҳар қарори
    ``authz`` бояд дар WS ва дар REST як хел бошад.

    Он вазифаи худро воқеан иҷро кард. Тест вақте навишта шуда буд, ки
    сиёсат муваққатан «бе таъинот = БЕ маҳдудият» буд; пас аз баргардонидани
    он ба «бе таъинот = ҳеҷ чиз» ин ЯГОНА тест дар тамоми маҷмӯа сурх шуд ва
    маҳз ҳамон ҷудошавии ду қабатро нишон дод, ки барояш сохта шуда буд.

    Сабаби худи сиёсат — ``authz.project_scope_ids``: ``ConstructionRoleAssignment``
    акнун API дорад, пас набудани таъинот қарори оператор аст, на ҳолати
    ночории система.
    """
    from apps.finance import events as finance_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    project_a = _project(company, "Лоиҳаи A")
    user = make_user(f"stranger{_next()}@example.com")
    membership = _member(company, user, ["finance.view"])
    assert authz.project_scope_ids(membership) == (), (
        "қарордоди authz иваз шуд — гейти WS-ро ба ҳамон қарор оред"
    )

    silent = asyncio.run(
        _silent_after(
            _ticket(user, company),
            [
                (
                    finance_events.broadcast_finance,
                    (
                        company.id,
                        finance_events.PAYMENT_RECORDED,
                        {"payment_id": "p1", "project_id": str(project_a.pk), "amount": "999.00"},
                    ),
                )
            ],
        )
    )
    # `finance.view` ҳаст, вале ҳеҷ лоиҳа нест — маҳз ҳамон ҷавобе, ки REST
    # ба `GET /finance/payments/` медиҳад: рӯйхати холӣ.
    assert silent, "пардохти лоиҳаи берун аз доира ба узви бе таъинот расид"


def test_empty_scope_tuple_lets_nothing_through():
    """``()`` ≠ ``None`` — ``if not ids:``-и бепарво маҳз ин ҷо мемирад.

    ``()`` «маҳз ҳеҷ лоиҳа» аст. Он бо ``None``-и «бе маҳдудият» як хел
    коркард шуда НАМЕТАВОНАД: як ``if not project_scope:`` ҳарду ҳолатро
    омехта мекард ва тамоми ширкатро мекушод.
    """
    consumer = NotificationConsumer()
    consumer.project_scope = ()
    for event, payload in (
        ("finance.payment.recorded", {"project_id": "11111111-1111-1111-1111-111111111111"}),
        ("finance.payment.recorded", {}),
        ("unit.price_changed", {"unit_id": "u1"}),
    ):
        assert consumer._in_project_scope("finance", event, payload) is False, event
    # Домени БЕ лоиҳа ҳатто бо ``()`` мегузарад — вай доира надорад.
    assert consumer._in_project_scope("messaging", "message.sent", {}) is True


# =============================================================================
# 4. Тарафи муқобил — гейт набояд аз ҳад маҳдуд бошад
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_company_wide_permission_keeps_every_project(make_company, make_user):
    """``project.view_all`` -> ``project_scope_ids() is None`` -> ҳама лоиҳа."""
    from apps.finance import events as finance_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    project_b = _project(company, "Лоиҳаи B")
    user = make_user(f"director{_next()}@example.com")
    membership = _member(company, user, ["finance.view", "project.view_all"])
    assert authz.project_scope_ids(membership) is None

    message = asyncio.run(
        _first_after(
            _ticket(user, company),
            [
                (
                    finance_events.broadcast_finance,
                    (
                        company.id,
                        finance_events.PAYMENT_RECORDED,
                        {"payment_id": "p1", "project_id": str(project_b.pk), "amount": "999.00"},
                    ),
                )
            ],
        )
    )
    assert message["data"]["payment_id"] == "p1", message


@pytest.mark.django_db(transaction=True)
def test_owner_is_never_narrowed_by_the_project_gate(make_company):
    from apps.finance import events as finance_events

    company, owner, _ = make_company("Acme", slug=f"acme{_next()}")
    project_b = _project(company, "Лоиҳаи B")

    message = asyncio.run(
        _first_after(
            _ticket(owner, company),
            [
                (
                    finance_events.broadcast_finance,
                    (
                        company.id,
                        finance_events.PAYMENT_RECORDED,
                        {"payment_id": "p1", "project_id": str(project_b.pk), "amount": "999.00"},
                    ),
                )
            ],
        )
    )
    assert message["data"]["payment_id"] == "p1", message


# =============================================================================
# 5. Доменҳои БЕ лоиҳа бояд БЕТАҒЙИР расанд
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_company_wide_domains_still_reach_a_scoped_member(make_company, make_user):
    """``crm.*`` дар REST доираи лоиҳа надорад — гейти нав набояд онро бандад.

    Бе ин тест «ҳама чизро бибанд» ҳамчун ислоҳ мегузашт ва воситаи фурӯш
    хомӯш мемурд.
    """
    from apps.crm import events as crm_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    project_a = _project(company, "Лоиҳаи A")
    user = make_user(f"sales{_next()}@example.com")
    _member(company, user, ["crm_activity.view"])
    _assign(company, user, project_a)

    message = asyncio.run(
        _first_after(
            _ticket(user, company),
            [
                (
                    crm_events.broadcast_crm,
                    (company.id, crm_events.ACTIVITY_CREATED, {"activity_id": "a1"}),
                )
            ],
        )
    )
    assert message["data"]["activity_id"] == "a1", message


@pytest.mark.django_db(transaction=True)
def test_personal_notification_is_never_narrowed_by_the_project_gate(make_company, make_user):
    """``notify.message`` ба ``user.<id>`` меравад ва ҳеҷ гейт надорад —
    «дархости ШУМО тасдиқ шуд» набояд ба доираи лоиҳа вобаста бошад."""
    from channels.layers import get_channel_layer

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    user = make_user(f"personal{_next()}@example.com")
    _member(company, user, ["finance.view"])
    ticket = _ticket(user, company)

    async def run():
        comm = await _open(ticket)
        layer = get_channel_layer()
        await layer.group_send(
            f"user.{user.id}",
            {"type": "notify.message", "payload": {"id": "n1", "title": "INV-1"}},
        )
        message = await comm.receive_json_from(timeout=3)
        await comm.disconnect()
        return message

    assert asyncio.run(run())["data"]["id"] == "n1"


# =============================================================================
# 6. FAIL-CLOSED дар қабати доира
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_project_scoped_event_without_project_id_is_dropped_for_a_scoped_member(
    make_company, make_user
):
    """Домени ба лоиҳа бурдашаванда БЕ ``project_id`` намегузарад.

    Ҳалли нимкора («агар ``project_id`` бошад — филтр кун») маҳз ин ҷо
    сӯрохро кушода мемонд.
    """
    from apps.finance import events as finance_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    project_a = _project(company, "Лоиҳаи A")
    user = make_user(f"eng{_next()}@example.com")
    _member(company, user, ["finance.view"])
    _assign(company, user, project_a)

    silent = asyncio.run(
        _silent_after(
            _ticket(user, company),
            [
                (
                    finance_events.broadcast_finance,
                    (
                        company.id,
                        finance_events.PAYMENT_RECORDED,
                        {"payment_id": "p1", "amount": "999.00"},
                    ),
                )
            ],
        )
    )
    assert silent is True, "рӯйдоди бе project_id ба гирандаи маҳдуд расид"


def test_scope_gate_helper_is_fail_closed_without_project_id():
    """Ҳамон қарор дар сатҳи функсия — бе база ва бе socket."""
    consumer = NotificationConsumer()
    consumer.project_scope = ("11111111-1111-1111-1111-111111111111",)
    assert consumer._in_project_scope("finance", "finance.payment.recorded", {}) is False
    assert (
        consumer._in_project_scope(
            "finance",
            "finance.payment.recorded",
            {"project_id": "11111111-1111-1111-1111-111111111111"},
        )
        is True
    )
    assert (
        consumer._in_project_scope(
            "finance",
            "finance.payment.recorded",
            {"project_id": "22222222-2222-2222-2222-222222222222"},
        )
        is False
    )
    # Домени бе лоиҳа мегузарад; домени тамоман номаълум — не.
    assert consumer._in_project_scope("messaging", "message.sent", {}) is True
    assert consumer._in_project_scope("finance", "totally.new.domain", {}) is False


def test_unrestricted_scope_short_circuits_every_check():
    """``None`` = бе маҳдудият — ҳатто рӯйдоди бе ``project_id`` мегузарад."""
    consumer = NotificationConsumer()
    consumer.project_scope = None
    assert consumer._in_project_scope("finance", "finance.payment.recorded", {}) is True
    assert consumer._in_project_scope("inventory", "unit.price_changed", {}) is True


def test_scope_comparison_is_string_based_not_type_based():
    """``UUID`` аз база ва сатр аз payload бояд баробар шуморида шаванд."""
    import uuid

    pk = uuid.uuid4()
    consumer = NotificationConsumer()
    consumer.project_scope = (pk,)
    assert ws.NotificationConsumer._scope_contains((pk,), str(pk)) is True
    assert (
        consumer._in_project_scope("finance", "finance.payment.recorded", {"project_id": str(pk)})
        is True
    )
