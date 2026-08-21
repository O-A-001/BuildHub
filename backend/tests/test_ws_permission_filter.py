"""Гейти ИҶОЗАТ дар қабати realtime (P0).

Гурӯҳи ``company.<id>``-и WebSocket ба ҲАР узви фаъоли ширкат мерасад. То
ислоҳ ягона муҳофизат рӯйхати САФЕДи ҳар ``apps/*/events.py`` буд — вале
рӯйхати ``finance`` худи МАБЛАҒҲОРО иҷозат медиҳад (``amount``,
``total_amount``, ``paid_amount``, ``eac``, ``vac``, ``cost_impact``), пас
барои молия ҳеҷ ҷуброн НАБУД: узви бе ЯГОН иҷозати ``finance.*`` ҷамъи
ҳисобномаро реалтайм мегирифт. Ҳамин мушкил дар ``properties`` (нархи хона)
ва ``workforce`` (номи корманд, ҳозирӣ) низ буд.

Тестҳо аз стеки ВОҚЕӢ мегузаранд (``JWTAuthMiddleware`` ->
``NotificationConsumer`` -> қабати каналҳои in-memory), на аз даъвати
мустақими метод: маҳз ҳамин занҷир дар prod кор мекунад.
"""

from __future__ import annotations

import asyncio
import importlib

import pytest
from asgiref.sync import sync_to_async
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator

from apps.authentication.channels_auth import JWTAuthMiddleware
from apps.memberships.models import Membership
from apps.notifications import consumers as ws
from apps.notifications.consumers import NotificationConsumer
from apps.permissions.models import Permission, Role, RolePermission
from apps.permissions.services import assign_role, create_default_scope

APP = JWTAuthMiddleware(NotificationConsumer.as_asgi())

#: Ҳамаи app-ҳое, ки ``events.py`` доранд — рӯйхат ДАСТӢ аст, то илова
#: кардани app-и нав бе иловаи он ба ин ҷо назар аз чашм пинҳон намонад.
EVENT_MODULES = (
    "construction",
    "crm",
    "documents",
    "equipment",
    "executive",
    "finance",
    "notifications",
    "portal",
    "procurement",
    "properties",
    "reservations",
    "warehouse",
    "workforce",
)

_SEQ = {"n": 0}


def _next() -> int:
    _SEQ["n"] += 1
    return _SEQ["n"]


def _member_with_permissions(company, user, codes, *, company_wide_projects=True):
    """Узви дорои маҷмӯи ДАҚИҚи иҷозатҳо (нақши фармоишӣ, на системавӣ).

    *** ЧАРО ``project.view_all`` БА ПЕШФАРЗ ИЛОВА МЕШАВАД ***

    Ин файл қабати ИҶОЗАТро месанҷад (қабати 3). Пас аз он ки consumer қабати
    4 — ДОИРАИ ЛОИҲА — гирифт, узви бе ``ConstructionRoleAssignment``
    ``project_scope_ids() == ()`` дорад, яъне ҲЕҶ рӯйдоди ба лоиҳа
    бурдашавандаро намегирад — новобаста аз иҷозаташ. Он гоҳ ҳар тести
    МУСБАТи ин файл на гейти иҷозатро, балки гейти доираро месанҷид ва
    шикастани гейти иҷозат хомӯш мемонд.

    Бинобар ин нақши пешфарз коди ДОМЕН-НЕЙТРАЛИИ ``project.view_all``-ро
    мегирад — ҳамон кодеро, ки нақшҳои воқеии ``manager``/``accounting`` дар
    ``apps/permissions/constants.py`` доранд. Ду қабат ин тавр ҶУДО санҷида
    мешаванд: доираи лоиҳа дар ``tests/test_ws_project_scope.py``, ки узви
    маҳдудро ошкоро месозад (``company_wide_projects=False``).
    """
    codes = list(codes)
    if company_wide_projects:
        codes.append("project.view_all")
    role_code = f"wsperm{_next()}"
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


def _token_for(user, company) -> str:
    """Эътимодномаи handshake — ws-ticket, на JWT.

    Ном нигоҳ дошта шуд, то даъватгоҳҳо бетағйир монанд. Роҳи ``?token=<JWT>``
    аз ``channels_auth`` БАРТАРАФ шудааст (JWT ба ``error_log``-и nginx ва ба
    логи ASGI меафтод) — ниг. docstring-и ``apps/authentication/channels_auth``.
    """
    from apps.notifications.ws_tickets import issue_ticket

    ticket, _ = issue_ticket(str(user.id), str(company.id))
    return ticket


def _connect(token: str):
    return WebsocketCommunicator(APP, f"/ws/notifications/?ticket={token}")


async def _open(token):
    comm = _connect(token)
    connected, _ = await comm.connect()
    assert connected is True, "handshake rejected"
    ready = await comm.receive_json_from(timeout=3)
    assert ready["type"] == "connection.ready"
    return comm


# =============================================================================
# 1. Ҷадвали иҷозат — фарогирии ПУРРА (муҳофиз аз дрейф)
# =============================================================================
def test_every_declared_event_has_a_permission_mapping():
    """Ҳар номи рӯйдоди эълоншуда бояд иҷозати худро дошта бошад.

    Гейт FAIL-CLOSED аст: рӯйдоди ношинос партофта мешавад. Бе ин тест
    домени нав хомӯшона аз dashboard-ҳо мегум шуд.
    """
    missing: list[str] = []
    for name in EVENT_MODULES:
        module = importlib.import_module(f"apps.{name}.events")
        for event in sorted(getattr(module, "EVENTS", ())):
            if ws.required_permission(event) is ws.UNKNOWN_EVENT:
                missing.append(f"{name}:{event}")
    assert not missing, (
        f"рӯйдодҳои бе иҷозат дар _DOMAIN_PERMISSIONS (fail-closed онҳоро мепартояд): {missing}"
    )


def test_scope_table_covers_exactly_the_same_prefixes_as_the_permission_table():
    """Ду ҷадвали consumer бояд ЯК маҷмӯи пешванд дошта бошанд.

    Агар домени наве танҳо ба ``_DOMAIN_PERMISSIONS`` илова шавад, ``scope_policy``
    барои он ``UNKNOWN_EVENT`` медиҳад ва гейти доира ӯро ба гирандаи МАҲДУД
    хомӯш намерасонад (fail-closed). Агар танҳо ба ``_DOMAIN_SCOPE`` илова
    шавад — гейти иҷозат ӯро мепартояд. Ҳар ду ҳолат хатои дрейф аст.
    """
    only_permissions = sorted(set(ws._DOMAIN_PERMISSIONS) - set(ws._DOMAIN_SCOPE))
    only_scope = sorted(set(ws._DOMAIN_SCOPE) - set(ws._DOMAIN_PERMISSIONS))
    assert not only_permissions, f"пешванди бе қарори ДОИРА: {only_permissions}"
    assert not only_scope, f"пешванди бе қарори ИҶОЗАТ: {only_scope}"


def test_every_declared_event_has_a_scope_policy():
    """Ҳар номи рӯйдоди эълоншуда бояд қарори ошкори доира дошта бошад."""
    missing: list[str] = []
    for name in EVENT_MODULES:
        module = importlib.import_module(f"apps.{name}.events")
        for event in sorted(getattr(module, "EVENTS", ())):
            if ws.scope_policy(event) is ws.UNKNOWN_EVENT:
                missing.append(f"{name}:{event}")
    assert not missing, f"рӯйдодҳои бе қарори доира дар _DOMAIN_SCOPE: {missing}"


def test_scope_policy_values_are_only_the_two_declared_constants():
    allowed = {ws.PROJECT_SCOPED, ws.COMPANY_WIDE}
    unknown = sorted({v for v in ws._DOMAIN_SCOPE.values() if v not in allowed})
    assert not unknown, f"қиммати номаълуми сиёсати доира: {unknown}"


def test_scope_policy_prefers_the_longest_prefix_too():
    """Ҳарду ҷадвал бояд ЯК тарзи мутобиқат дошта бошанд."""
    assert ws.scope_policy("finance.invoice.approved") is ws.PROJECT_SCOPED
    assert ws.scope_policy("construction.defect.created") is ws.PROJECT_SCOPED
    assert ws.scope_policy("workforce.attendance.absence_detected") is ws.PROJECT_SCOPED
    assert ws.scope_policy("project.health.changed") is ws.PROJECT_SCOPED
    assert ws.scope_policy("unit.price_changed") is ws.PROJECT_SCOPED
    assert ws.scope_policy("crm.activity.created") is ws.COMPANY_WIDE
    assert ws.scope_policy("message.sent") is ws.COMPANY_WIDE
    assert ws.scope_policy("approval.delegation_created") is ws.COMPANY_WIDE
    assert ws.scope_policy("brandnew.thing.happened") is ws.UNKNOWN_EVENT


def test_every_mapped_permission_code_exists_in_the_registry():
    """Коди хатонавишт гейтро ҲАМЕША маҳкам мекард — ҳеҷ кас чизе намегирифт."""
    from apps.permissions.constants import ALL_CODES

    unknown = sorted({c for c in ws._DOMAIN_PERMISSIONS.values() if c not in set(ALL_CODES)})
    assert not unknown, f"кодҳои иҷозати номавҷуд: {unknown}"


def test_required_permission_prefers_the_longest_prefix():
    """``crm.activity.created`` бояд ба ``crm.activity.`` афтад, на ба ``crm.``."""
    assert ws.required_permission("crm.activity.created") == "crm_activity.view"
    assert ws.required_permission("crm.note.created") == "crm_note.view"
    assert ws.required_permission("crm_unit_interest.created") == "crm_unit_interest.view"
    assert ws.required_permission("finance.invoice.approved") == "finance.view"
    assert ws.required_permission("project.health.changed") == "executive.view"
    assert ws.required_permission("unit.price_changed") == "unit.view"
    assert ws.required_permission("reservation.created") == "reservation.view"
    # Кадрҳо: ҳозирӣ ва табел кодҳои ТАНГТАРи худро доранд, мисли REST.
    assert ws.required_permission("workforce.worker.assigned") == "workforce.view"
    assert ws.required_permission("workforce.attendance.absence_detected") == (
        "workforce.view_attendance"
    )
    assert ws.required_permission("workforce.timesheet.submitted") == "workforce.view_timesheets"
    assert ws.required_permission("workforce.leave.approved") == "workforce.view_timesheets"


def test_unmapped_event_is_fail_closed():
    assert ws.required_permission("brandnew.thing.happened") is ws.UNKNOWN_EVENT
    assert ws.required_permission("") is ws.UNKNOWN_EVENT
    assert ws.required_permission(None) is ws.UNKNOWN_EVENT


# =============================================================================
# 2. Молия — маҳз ҳамон ништи P0
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_member_without_finance_view_never_receives_finance_amounts(make_company, make_user):
    """Пудратчии бе ``finance.view`` набояд ҷамъи ҳисобномаро бинад."""
    from apps.finance import events as finance_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    outsider = make_user(f"contractor{_next()}@example.com")
    # Маҷмӯи наздик ба нақши воқеии «пудратчӣ»: сохтмонро мебинад, молияро не.
    _member_with_permissions(company, outsider, ["construction.view", "project.view"])
    token = _token_for(outsider, company)

    async def run():
        comm = await _open(token)
        await sync_to_async(finance_events.broadcast_finance)(
            company.id,
            finance_events.INVOICE_APPROVAL_REQUIRED,
            {"invoice_id": "i1", "number": "INV-1", "total_amount": "1333332.00"},
        )
        silent = await comm.receive_nothing(timeout=1)
        await comm.disconnect()
        return silent

    assert asyncio.run(run()) is True, "узви бе finance.view payload-и молиявиро гирифт"


@pytest.mark.django_db(transaction=True)
def test_member_with_finance_view_still_receives_finance_payload(make_company, make_user):
    """Тарафи муқобил: гейт набояд аз ҳад маҳдуд бошад."""
    from apps.finance import events as finance_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    accountant = make_user(f"acc{_next()}@example.com")
    _member_with_permissions(company, accountant, ["finance.view"])
    token = _token_for(accountant, company)

    async def run():
        comm = await _open(token)
        await sync_to_async(finance_events.broadcast_finance)(
            company.id,
            finance_events.INVOICE_APPROVAL_REQUIRED,
            {"invoice_id": "i1", "number": "INV-1", "total_amount": "1333332.00"},
        )
        message = await comm.receive_json_from(timeout=3)
        await comm.disconnect()
        return message

    msg = asyncio.run(run())
    assert msg["type"] == "finance"
    assert msg["data"]["event"] == finance_events.INVOICE_APPROVAL_REQUIRED
    assert msg["data"]["total_amount"] == "1333332.00"


@pytest.mark.django_db(transaction=True)
def test_owner_receives_finance_payload(make_company):
    """``owner`` абарқуввати иҷозат аст — гейт набояд ӯро бандад."""
    from apps.finance import events as finance_events

    company, owner, _ = make_company("Acme", slug=f"acme{_next()}")
    token = _token_for(owner, company)

    async def run():
        comm = await _open(token)
        await sync_to_async(finance_events.broadcast_finance)(
            company.id, finance_events.PAYMENT_RECORDED, {"payment_id": "p1", "amount": "999.00"}
        )
        message = await comm.receive_json_from(timeout=3)
        await comm.disconnect()
        return message

    msg = asyncio.run(run())
    assert msg["type"] == "finance"
    assert msg["data"]["amount"] == "999.00"


# =============================================================================
# 3. Доменҳои дигари ҳассос — PII ва нарх
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_member_without_workforce_view_never_receives_worker_pii(make_company, make_user):
    """Рӯйхати сафеди ``workforce`` ``display_name``/``check_in`` дорад."""
    from apps.workforce import events as workforce_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    user = make_user(f"nowf{_next()}@example.com")
    _member_with_permissions(company, user, ["construction.view"])
    token = _token_for(user, company)

    async def run():
        comm = await _open(token)
        await sync_to_async(workforce_events.broadcast_workforce)(
            company.id,
            workforce_events.ATTENDANCE_MISSING_CHECKOUT,
            {"worker_id": "w1", "display_name": "Алишер Раҳимов", "check_in": "08:00:00"},
        )
        silent = await comm.receive_nothing(timeout=1)
        await comm.disconnect()
        return silent

    assert asyncio.run(run()) is True, "узви бе workforce.view PII-и кормандро гирифт"


@pytest.mark.django_db(transaction=True)
def test_workforce_view_alone_does_not_open_attendance_events(make_company, make_user):
    """Дар REST ҳозирӣ ``workforce.view_attendance`` талаб мекунад, на
    ``workforce.view`` — реалтайм набояд васеътар бошад."""
    from apps.workforce import events as workforce_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    user = make_user(f"wfview{_next()}@example.com")
    _member_with_permissions(company, user, ["workforce.view"])
    token = _token_for(user, company)

    async def run():
        comm = await _open(token)
        await sync_to_async(workforce_events.broadcast_workforce)(
            company.id,
            workforce_events.ATTENDANCE_MISSING_CHECKOUT,
            {"worker_id": "w1", "display_name": "Алишер Раҳимов", "check_in": "08:00:00"},
        )
        await sync_to_async(workforce_events.broadcast_workforce)(
            company.id, workforce_events.WORKER_ASSIGNED, {"worker_id": "w1"}
        )
        message = await comm.receive_json_from(timeout=3)
        await comm.disconnect()
        return message

    msg = asyncio.run(run())
    assert msg["data"]["event"] == workforce_events.WORKER_ASSIGNED, (
        "рӯйдоди ҳозирӣ бе workforce.view_attendance расид"
    )


@pytest.mark.django_db(transaction=True)
def test_member_without_unit_view_never_receives_unit_price(make_company, make_user):
    """Лифофаи ``inventory.event``-ро се домен доранд — гейт бо НОМи рӯйдод."""
    from apps.properties import events as property_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    user = make_user(f"nounit{_next()}@example.com")
    _member_with_permissions(company, user, ["construction.view"])
    token = _token_for(user, company)

    async def run():
        comm = await _open(token)
        await sync_to_async(property_events.broadcast_inventory)(
            company.id,
            property_events.UNIT_PRICE_CHANGED,
            {"unit_id": "u1", "base_price": "500000.00", "current_price": "480000.00"},
        )
        silent = await comm.receive_nothing(timeout=1)
        await comm.disconnect()
        return silent

    assert asyncio.run(run()) is True, "узви бе unit.view нархи хонаро гирифт"


@pytest.mark.django_db(transaction=True)
def test_unit_view_alone_does_not_open_the_finance_channel(make_company, make_user):
    """Иҷозати як домен набояд домени дигарро кушояд."""
    from apps.finance import events as finance_events
    from apps.properties import events as property_events

    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    user = make_user(f"sales{_next()}@example.com")
    _member_with_permissions(company, user, ["unit.view"])
    token = _token_for(user, company)

    async def run():
        comm = await _open(token)
        await sync_to_async(finance_events.broadcast_finance)(
            company.id, finance_events.PAYMENT_RECORDED, {"payment_id": "p1", "amount": "42.00"}
        )
        await sync_to_async(property_events.broadcast_inventory)(
            company.id, property_events.UNIT_PRICE_CHANGED, {"unit_id": "u1"}
        )
        # Аввалин чизи расида бояд рӯйдоди ВОҲИД бошад, на молия.
        message = await comm.receive_json_from(timeout=3)
        await comm.disconnect()
        return message

    msg = asyncio.run(run())
    assert msg["type"] == "inventory"
    assert msg["data"]["event"] == property_events.UNIT_PRICE_CHANGED


# =============================================================================
# 4. Fail-closed дар қабати транспорт
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_event_with_no_mapping_is_dropped_even_for_owner(make_company):
    """Домени эълоннашуда ҳатто ба ``owner`` намеравад — fail-closed."""
    company, owner, _ = make_company("Acme", slug=f"acme{_next()}")
    token = _token_for(owner, company)

    async def run():
        comm = await _open(token)
        layer = get_channel_layer()
        await layer.group_send(
            f"company.{company.id}",
            {"type": "finance.event", "payload": {"event": "totally.new.domain", "amount": "7"}},
        )
        silent = await comm.receive_nothing(timeout=1)
        await comm.disconnect()
        return silent

    assert asyncio.run(run()) is True, "рӯйдоди бе ҷадвал пахш шуд"


# =============================================================================
# 5. Огоҳиномаи ШАХСӢ бояд бегейт монад
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_personal_notification_is_delivered_without_domain_permission(make_company, make_user):
    """``notify.message`` ба ``user.<id>`` меравад — гирандаро сервиси домен
    бо ``permission_holder_ids`` интихоб кардааст, гейти дуюм лозим нест."""
    company, _owner, _ = make_company("Acme", slug=f"acme{_next()}")
    user = make_user(f"personal{_next()}@example.com")
    _member_with_permissions(company, user, ["construction.view"])
    token = _token_for(user, company)

    async def run():
        comm = await _open(token)
        layer = get_channel_layer()
        await layer.group_send(
            f"user.{user.id}",
            {
                "type": "notify.message",
                "payload": {"id": "n1", "type": "finance.invoice.approved", "title": "INV-1"},
            },
        )
        message = await comm.receive_json_from(timeout=3)
        await comm.disconnect()
        return message

    msg = asyncio.run(run())
    assert msg["type"] == "notification"
    assert msg["data"]["id"] == "n1"


# =============================================================================
# 6. Изолятсияи tenant набояд суст шуда бошад
# =============================================================================
@pytest.mark.django_db(transaction=True)
def test_permission_in_company_a_does_not_open_company_b_events(make_company, make_user):
    from apps.finance import events as finance_events

    company_a, _owner_a, _ = make_company("Alpha", slug=f"alpha{_next()}")
    company_b, _owner_b, _ = make_company("Beta", slug=f"beta{_next()}")
    user = make_user(f"cross{_next()}@example.com")
    _member_with_permissions(company_b, user, ["finance.view"])
    token = _token_for(user, company_b)

    async def run():
        comm = await _open(token)
        await sync_to_async(finance_events.broadcast_finance)(
            company_a.id, finance_events.PAYMENT_RECORDED, {"payment_id": "p1", "amount": "1.00"}
        )
        silent = await comm.receive_nothing(timeout=1)
        await comm.disconnect()
        return silent

    assert asyncio.run(run()) is True, "рӯйдоди ширкати А ба узви ширкати Б расид"
