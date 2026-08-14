"""Phase 14 §W1-C — сарҳади HTTP-и огоҳинома: каталог, филтр, шумора, «ҳамаро хондам».

Мавҷи UI СЕ холигоҳи ВОҚЕИРО ошкор кард ва ин файл ҳар серо қулф мекунад:

1. **``GET /notifications/channels/`` умуман вуҷуд надошт.** Реестри зиндаи
   ``channels.py`` ба ҳеҷ view васл нашуда буд — мизоҷ ``404`` мегирифт ва ба
   реестри худсохти fail-closed меафтод.
2. **Филтр хомӯшона нодида гирифта мешуд.** ``?status=unread`` ба ҳеҷ ҷо
   намерасид ва ``count`` шумораи ҲАМАИ сатрҳо буд — зангӯлаи UI рақами
   нодуруст мегирифт. Ин ҷиддитарин банди файл аст: ҷавоби ``200``-и
   боварибахш бо маълумоти нодуруст.
3. **``unread-count``/``read-all`` танҳо дар портал буданд.** Кабинети корманд
   «ҳамаро хондам»-ро дар ҳалқаи мизоҷ бо ҳадди 100 иҷро мекард.

Ду тести ин ҷо аз ҳама муҳиманд ва набояд «содда карда шаванд»:

* ``test_read_all_never_touches_another_users_notifications`` — бехатарӣ;
* ``test_read_all_runs_exactly_one_update`` — буҷети пурсиш.
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from apps.memberships.models import Membership
from apps.notifications.models import Notification

pytestmark = pytest.mark.django_db

NOTIFICATIONS = "/api/v1/notifications/"
CHANNELS = "/api/v1/notifications/channels/"
UNREAD_COUNT = "/api/v1/notifications/unread-count/"
READ_ALL = "/api/v1/notifications/read-all/"


def _error(response) -> dict:
    return response.json()["error"]


def _set_created_at(notification, iso: str) -> None:
    """``created_at`` ``auto_now_add`` аст — танҳо ``update()`` онро мегузарад."""
    Notification.all_objects.filter(pk=notification.pk).update(
        created_at=dt.datetime.fromisoformat(iso)
    )


def _make_notification(company, recipient, *, status=Notification.Status.UNREAD, type="task.due"):
    return Notification.objects.create(
        company=company,
        recipient=recipient,
        type=type,
        title="Сарлавҳа",
        body="матн",
        status=status,
        # ``push_realtime`` намехоҳем: ``services.notify`` қабати каналро
        # мезанад ва ин тестҳо ба транспорт дахл надоранд.
    )


@pytest.fixture
def company_owner(make_company):
    company, owner, _membership = make_company(name="Acme LLC", slug="acme-notif-api")
    return company, owner


# =============================================================================
# 1. Каталоги канал
# =============================================================================
def test_channels_endpoint_returns_the_live_registry(company_owner, auth_client):
    """Сатри канал ҳамон чизеро мегӯяд, ки реестр аз танзимоти ҶОРӢ ҳисоб мекунад."""
    company, owner = company_owner
    response = auth_client(owner, company).get(CHANNELS)

    assert response.status_code == 200, response.content
    rows = response.json()
    assert [row["code"] for row in rows] == ["in_app", "email", "sms"]
    assert all(row["name_key"].startswith("notifications.channel.") for row in rows)


def test_channels_endpoint_marks_sms_as_demo_with_the_test_settings(company_owner, auth_client):
    """ДАРСИ МАРКАЗӢ: маҳз ин сатр ба UI иҷозат медиҳад чекбоксро хомӯш кунад.

    Пешфарзи мо ``ConsoleSmsAdapter`` аст — вай як сатри log менависад ва
    ``True`` бармегардонад. Бе ин endpoint UI ваъдаи «бо SMS фирист»-ро нишон
    медод ва муштарӣ ҳеҷ гоҳ чизе намегирифт.
    """
    company, owner = company_owner
    rows = {row["code"]: row for row in auth_client(owner, company).get(CHANNELS).json()}

    assert rows["sms"]["is_demo"] is True
    assert rows["sms"]["is_available"] is False
    # ``in_app`` ба ҳеҷ provider-и берунӣ вобаста нест — ҳамеша кор мекунад.
    assert rows["in_app"]["is_demo"] is False
    assert rows["in_app"]["is_available"] is True


def test_channels_endpoint_never_leaks_the_provider_hint(company_owner, auth_client):
    """``notification.view`` коди хатари ПАСТ аст ва ба ``contractor`` низ дода мешавад.

    ``provider_hint`` номи backend-и почта ва шлюзи SMS-и насбро дар бар
    мегирад. Он сирр нест, вале ба вазифаи ин сарҳад дахл надорад — ниг.
    docstring-и ``NotificationChannelSerializer``.
    """
    company, owner = company_owner
    rows = auth_client(owner, company).get(CHANNELS).json()

    assert all(set(row) == {"code", "name_key", "is_available", "is_demo"} for row in rows)


def test_channels_endpoint_requires_the_view_permission(company_owner, make_user, auth_client):
    """Узвияти БЕ нақш ҳеҷ иҷозат надорад — каталог ба ӯ баста аст."""
    company, _owner = company_owner
    stranger = make_user("no-perms@example.com")
    Membership.objects.create(company=company, user=stranger, status=Membership.Status.ACTIVE)

    response = auth_client(stranger, company).get(CHANNELS)

    assert response.status_code == 403, response.content
    assert _error(response)["code"] == "permission_denied"
    assert _error(response)["details"]["required_permission"] == "notification.view"


def test_channels_path_wins_over_the_router_detail_route(company_owner, auth_client):
    """Тартиби ``urls.py``: бе он ``channels`` ба ``retrieve`` бо ``pk='channels'`` мерафт."""
    company, owner = company_owner
    response = auth_client(owner, company).get(CHANNELS)
    assert response.status_code == 200
    # Ҷавоб рӯйхат аст, на конверти як огоҳинома.
    assert isinstance(response.json(), list)


# =============================================================================
# 2. Филтри рӯйхат — ҷиддитарин банд
# =============================================================================
def test_status_filter_actually_filters_and_fixes_the_count(company_owner, auth_client):
    """АСЛИ МАСЪАЛА: пеш аз §W1-C ``count`` шумораи ҲАМАИ сатрҳо буд.

    Зангӯлаи UI маҳз ``count``-ро мехонад. Яъне корбар «5 нохонда»-ро медид,
    дар ҳоле ки ду сатр нохонда буд — ҷавоби ``200``-и боварибахш бо рақами
    дурӯғ.
    """
    company, owner = company_owner
    for _ in range(2):
        _make_notification(company, owner, status=Notification.Status.UNREAD)
    for _ in range(3):
        _make_notification(company, owner, status=Notification.Status.READ)
    client = auth_client(owner, company)

    everything = client.get(NOTIFICATIONS)
    assert everything.json()["count"] == 5

    unread = client.get(NOTIFICATIONS, {"status": "unread"})
    assert unread.status_code == 200, unread.content
    body = unread.json()
    assert body["count"] == 2, "count филтрро нодида гирифт — ҳамон камбудии асосӣ"
    assert {row["status"] for row in body["results"]} == {"unread"}
    assert all(row["is_read"] is False for row in body["results"])


def test_type_filter_matches_exactly(company_owner, auth_client):
    company, owner = company_owner
    _make_notification(company, owner, type="task.due")
    _make_notification(company, owner, type="invoice.issued")
    client = auth_client(owner, company)

    body = client.get(NOTIFICATIONS, {"type": "invoice.issued"}).json()
    assert body["count"] == 1
    assert body["results"][0]["type"] == "invoice.issued"


def test_unknown_type_returns_an_empty_page_not_an_error(company_owner, auth_client):
    """Барои ``type`` реестри пӯшида НЕСТ — ниг. docstring-и ``filters.py``.

    Ҳар апп метавонад коди нави худро эълон кунад, бинобар ин рӯйхати сафед
    домени навро дар рӯзи аввали худ мекушт. Рӯйхати холӣ ин ҷо ҷавоби РОСТ
    аст: чунин навъи огоҳинома воқеан вуҷуд надорад.
    """
    company, owner = company_owner
    _make_notification(company, owner, type="task.due")

    body = auth_client(owner, company).get(NOTIFICATIONS, {"type": "no.such.event"}).json()
    assert body["count"] == 0
    assert body["results"] == []


def test_an_unknown_status_value_is_rejected_not_ignored(company_owner, auth_client):
    """Бо ``CharFilter`` ин рӯйхати холӣ медод, бе ``filterset`` — ҲАМАИ сатрҳо.

    Ҳарду ҷавоб дурӯғ буданд. ``ChoiceFilter`` онро ба хатои ОШКОР бо номи
    майдон табдил медиҳад.
    """
    company, owner = company_owner
    _make_notification(company, owner, status=Notification.Status.READ)

    response = auth_client(owner, company).get(NOTIFICATIONS, {"status": "unred"})

    assert response.status_code == 400, response.content
    error = _error(response)
    assert error["code"] == "validation_error"
    assert {item["field"] for item in error["details"]} == {"status"}


def test_an_unknown_ordering_value_is_rejected_too(company_owner, auth_client):
    """``OrderingFilter``-и DRF инро хомӯшона мепартояд — аз ин рӯ он ин ҷо нест."""
    company, owner = company_owner
    _make_notification(company, owner)

    response = auth_client(owner, company).get(NOTIFICATIONS, {"ordering": "title"})

    assert response.status_code == 400, response.content
    assert _error(response)["code"] == "validation_error"


def test_ordering_by_created_at_is_accepted(company_owner, auth_client):
    company, owner = company_owner
    first = _make_notification(company, owner, type="a.one")
    second = _make_notification(company, owner, type="b.two")
    # Мӯҳри вақт ОШКОРО дур карда мешавад: ``auto_now_add`` метавонад ба ду
    # сатри пай дар пай айнан як қиматро диҳад ва он гоҳ тартиб номуайян
    # мешуд — тести худсарона сабз/сурх.
    _set_created_at(first, "2026-01-01T10:00:00Z")
    _set_created_at(second, "2026-01-02T10:00:00Z")
    client = auth_client(owner, company)

    ascending = client.get(NOTIFICATIONS, {"ordering": "created_at"}).json()
    assert [row["id"] for row in ascending["results"]] == [str(first.id), str(second.id)]

    # Пешфарз — навтарин дар боло (``Notification.Meta.ordering``).
    default = client.get(NOTIFICATIONS).json()
    assert [row["id"] for row in default["results"]] == [str(second.id), str(first.id)]


# =============================================================================
# 3. ``unread-count`` ва ``read-all``
# =============================================================================
def test_unread_count_returns_a_bare_number_without_pagination(company_owner, auth_client):
    company, owner = company_owner
    for _ in range(3):
        _make_notification(company, owner, status=Notification.Status.UNREAD)
    _make_notification(company, owner, status=Notification.Status.READ)

    response = auth_client(owner, company).get(UNREAD_COUNT)

    assert response.status_code == 200, response.content
    # ҲАМОН қарордоди ``/portal/notifications/unread-count/`` — калиди ``count``
    # ва ҳеҷ конверти пагинатсия.
    assert response.json() == {"count": 3}


def test_read_all_marks_everything_and_zeroes_the_counter(company_owner, auth_client):
    company, owner = company_owner
    for _ in range(4):
        _make_notification(company, owner, status=Notification.Status.UNREAD)
    client = auth_client(owner, company)

    assert client.get(UNREAD_COUNT).json()["count"] == 4

    response = client.post(READ_ALL, {}, format="json")
    assert response.status_code == 200, response.content
    assert response.json() == {"updated": 4}
    assert client.get(UNREAD_COUNT).json()["count"] == 0
    assert Notification.objects.filter(recipient=owner, read_at__isnull=True).count() == 0


def test_read_all_is_idempotent(company_owner, auth_client):
    """Такрор хато намедиҳад ва ``0`` мегӯяд — маҳз аз ҳамин мизоҷ мефаҳмад."""
    company, owner = company_owner
    _make_notification(company, owner, status=Notification.Status.UNREAD)
    client = auth_client(owner, company)

    assert client.post(READ_ALL, {}, format="json").json() == {"updated": 1}
    second = client.post(READ_ALL, {}, format="json")
    assert second.status_code == 200, second.content
    assert second.json() == {"updated": 0}


def test_read_all_never_touches_another_users_notifications(company_owner, make_user, auth_client):
    """БЕХАТАРӢ: ду корманди ЯК ширкат — ҳар кас танҳо сатри худро мехонад.

    Бе филтри ``recipient`` ``.update()`` тамоми ширкатро як бор «хондашуда»
    мекард ва ҳеҷ хатогӣ намедод — камбудии комилан хомӯш, ки танҳо пас аз
    шикояти «огоҳиномаҳои ман нопадид шуданд» ошкор мешуд.
    """
    company, owner = company_owner
    colleague = make_user("colleague@example.com")
    Membership.objects.create(company=company, user=colleague, status=Membership.Status.ACTIVE)
    mine = _make_notification(company, owner, status=Notification.Status.UNREAD)
    theirs = _make_notification(company, colleague, status=Notification.Status.UNREAD)

    response = auth_client(owner, company).post(READ_ALL, {}, format="json")

    assert response.json() == {"updated": 1}
    mine.refresh_from_db()
    theirs.refresh_from_db()
    assert mine.status == Notification.Status.READ
    assert theirs.status == Notification.Status.UNREAD, "огоҳиномаи корбари ДИГАР хонда шуд"
    assert theirs.read_at is None


def test_the_listing_only_shows_the_callers_own_notifications(
    company_owner, make_user, auth_client
):
    company, owner = company_owner
    colleague = make_user("colleague2@example.com")
    Membership.objects.create(company=company, user=colleague, status=Membership.Status.ACTIVE)
    _make_notification(company, colleague, status=Notification.Status.UNREAD)
    mine = _make_notification(company, owner, status=Notification.Status.UNREAD)
    client = auth_client(owner, company)

    body = client.get(NOTIFICATIONS).json()
    assert [row["id"] for row in body["results"]] == [str(mine.id)]
    assert client.get(UNREAD_COUNT).json() == {"count": 1}


# =============================================================================
# 4. Изолятсияи tenant
# =============================================================================
def test_a_notification_from_another_company_is_invisible_and_untouched(
    company_owner, make_company, auth_client
):
    """Як корбар метавонад дар ду ширкат бошад — ҳар кабинет танҳо сатри ХУДРО мебинад."""
    company, owner = company_owner
    other_company, _other_owner = make_company(name="Beta LLC", slug="beta-notif-api")[:2]
    foreign = _make_notification(other_company, owner, status=Notification.Status.UNREAD)
    mine = _make_notification(company, owner, status=Notification.Status.UNREAD)
    client = auth_client(owner, company)

    body = client.get(NOTIFICATIONS).json()
    assert [row["id"] for row in body["results"]] == [str(mine.id)]
    assert client.get(UNREAD_COUNT).json() == {"count": 1}

    assert client.post(READ_ALL, {}, format="json").json() == {"updated": 1}
    foreign.refresh_from_db()
    assert foreign.status == Notification.Status.UNREAD, "сатри ширкати ДИГАР хонда шуд"


def test_a_foreign_notification_is_a_404_not_a_403(company_owner, make_company, auth_client):
    """Ҳамон қарордоди ``TenantScopedViewSetMixin``: объекти бегона дар queryset НЕСТ."""
    company, owner = company_owner
    other_company, _other_owner = make_company(name="Gamma LLC", slug="gamma-notif-api")[:2]
    foreign = _make_notification(other_company, owner)

    response = auth_client(owner, company).get(f"{NOTIFICATIONS}{foreign.id}/")
    assert response.status_code == 404


# =============================================================================
# 5. Буҷети пурсиш
# =============================================================================
def test_read_all_runs_exactly_one_update(company_owner, auth_client):
    """``read-all`` бояд ЯК ``UPDATE`` бошад, на ``N``.

    Маҳз барои ҳамин ин endpoint пайдо шуд: ҳалқаи мизоҷ бо ``POST …/read/``
    ба ҳар сатр як дархости HTTP ва як ``UPDATE`` медод. Агар касе рӯзе ин
    амалро ба ҳалқаи ``mark_read`` иваз кунад, ин тест фавран месӯзад.
    """
    company, owner = company_owner
    for _ in range(7):
        _make_notification(company, owner, status=Notification.Status.UNREAD)
    client = auth_client(owner, company)

    with CaptureQueriesContext(connection) as captured:
        response = client.post(READ_ALL, {}, format="json")

    assert response.json() == {"updated": 7}
    # Танҳо навиштани ҷадвали огоҳинома ҳисоб мешавад: занҷири auth метавонад
    # сатрҳои худро (session, throttle) нависад ва онҳо ба ин буҷет дахл
    # надоранд.
    updates = [
        query["sql"]
        for query in captured.captured_queries
        if query["sql"].lstrip().upper().startswith("UPDATE")
        and "notifications_notification" in query["sql"]
    ]
    assert len(updates) == 1, f"интизори ЯК UPDATE, дархостҳо: {updates}"


def test_unread_count_runs_exactly_one_count(company_owner, auth_client):
    """Зангӯла набояд сатрҳоро кашад — вагарна ҳар боркунии саҳифа онҳоро мебурд."""
    company, owner = company_owner
    for _ in range(5):
        _make_notification(company, owner, status=Notification.Status.UNREAD)
    client = auth_client(owner, company)

    with CaptureQueriesContext(connection) as captured:
        assert client.get(UNREAD_COUNT).json() == {"count": 5}

    notification_reads = [
        query["sql"]
        for query in captured.captured_queries
        if "notifications_notification" in query["sql"]
    ]
    assert len(notification_reads) == 1, notification_reads
    assert "COUNT(" in notification_reads[0].upper()
