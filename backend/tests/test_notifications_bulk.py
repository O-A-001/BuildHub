"""Фиристодани оммавӣ: пешнамоиш, ҳад, розигӣ, идемпотентӣ ва буҷети пурсиш.

Ин ҷои хатари бебозгашти тамоми фаза аст: паёми фиристодашуда баргардонида
намешавад. Шаш тести аввал маҳз ҳимояҳоро мебанданд, тести охирин бошад ҳастаи
МУШТАРАКИ шаш аппро (``tasks_maintenance.send_notifications``) аз регрессия
муҳофизат мекунад.

Муҳимтарин тест — ``test_unsubscribing_between_plan_and_execute_is_honoured``:
маҳз ҳамон ҷоест, ки аксари системаҳо мешикананд. Маркетолог пешнамоишро
месозад, бо роҳбар маслиҳат мекунад, пас аз ним соат тугмаро мезанад — ва дар
ҳамон фосила одам аз паёми ПЕШТАРА «бекор кардан»-ро зад. Агар иҷро ба
рақамҳои план бовар мекард, паём ба ӯ ҳамоно мерафт.

*** ЧАРО ҚОЛАБИ МАРКЕТИНГӢ ДАР ТЕСТ САБТ МЕШАВАД ***

``TEMPLATE_REGISTRY``-и мавҷ ҳашт қолаби БИЛЛИНГ дорад ва ҳамаашон
``transactional`` мебошанд (``test_notifications_channels`` маҳз ҳаминро талаб
мекунад). Яъне то расидани аввалин қолаби воқеии маркетингӣ роҳи розигӣ
умуман санҷиданашаванда мемонд — ва маҳз ҳамон роҳ хатари ҳуқуқӣ дорад.
Бинобар ин тест қолаби худро ба реестр ``monkeypatch`` мекунад: сарчашмаи
ҳақиқат даст намехӯрад ва роҳи маркетингӣ ҳозир, на «баъдтар», баста мешавад.
"""

from __future__ import annotations

import pytest
from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.common import exceptions as err
from apps.memberships.models import Membership
from apps.notifications import services_bulk as bulk
from apps.notifications import services_consent as consent
from apps.notifications.channels import ChannelCode
from apps.notifications.models import Notification, NotificationPreference
from apps.notifications.templates import (
    TEMPLATE_REGISTRY,
    TemplateCategory,
    TemplateDefinition,
)

pytestmark = pytest.mark.django_db

MARKETING_CODE = "campaign.summer"
TRANSACTIONAL_CODE = "invoice_issued"


class Contact:
    """Гирандаи бо ҳисоб пайвастшуда — намунаи контакти CRM ё профили портал.

    Маҳз ҳамин шакл дар ``_target_of`` пешбинӣ шудааст: ``user`` барои сатри
    огоҳинома, ``email``/``marketing_consent``/``consent_at`` барои дарвозаи
    розигӣ. Худи ``User`` розигии маркетингӣ эълон намекунад ва аз ин рӯ
    ҳамеша ҳамчун «розигӣ номаълум» хонда мешавад — ҳамон қарори
    ``MarketingAudience.recipient_of``.
    """

    def __init__(self, user, *, consent: bool = True, consent_at=None) -> None:
        self.user = user
        self.email = user.email
        self.marketing_consent = consent
        self.consent_at = consent_at if consent_at is not None else timezone.now()


@pytest.fixture
def marketing_template(monkeypatch):
    definition = TemplateDefinition(
        code=MARKETING_CODE,
        subject="Таклифи тобистона",
        body="Матни кампания.",
        channels=(ChannelCode.EMAIL,),
        category=TemplateCategory.MARKETING,
    )
    monkeypatch.setitem(TEMPLATE_REGISTRY, MARKETING_CODE, definition)
    return definition


@pytest.fixture
def company_with_members(make_company, make_user):
    company, owner, _membership = make_company(name="Bulk LLC", slug="bulk-llc")

    def _add(email: str):
        user = make_user(email=email)
        Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)
        return user

    return company, owner, _add


# =============================================================================
# 7. План рақамҳои ДУРУСТ медиҳад
# =============================================================================
def test_the_plan_reports_real_numbers_for_every_reason(company_with_members, marketing_template):
    """Се гиранда — се сарнавишти гуногун, ва ҳар кадом дар рақами худ.

    UI маҳз ҳамин се рақамро нишон медиҳад ва маҳз онҳо ба маркетолог
    имкон медиҳанд, ки ПЕШ аз фиристодан хатоеро бинад («чаро аз 1 200 нафар
    танҳо 40 нафар мегиранд?»).
    """
    company, _owner, add = company_with_members
    allowed_user = add("allowed@example.com")
    no_consent_user = add("no-consent@example.com")
    switched_off_user = add("switched-off@example.com")
    # Гирандаи сеюм маҳз ҳамин навъи паёмро хомӯш кардааст.
    NotificationPreference.objects.create(
        user=switched_off_user,
        company=company,
        event_type=bulk.notification_type_for(MARKETING_CODE),
        email_enabled=False,
    )

    plan = bulk.plan_bulk(
        company=company,
        recipients=[
            Contact(allowed_user),
            Contact(no_consent_user, consent=False),
            Contact(switched_off_user),
        ],
        template=MARKETING_CODE,
    )

    assert plan.total == 3
    assert plan.allowed == 1
    assert plan.blocked_by_consent == 1
    assert plan.blocked_by_preference == 1
    assert plan.deferred == 0
    assert plan.will_send == 1
    # Пешнамоиш ҳеҷ сатр НАМЕСОЗАД — он танҳо ҳисоб мекунад.
    assert Notification.all_objects.filter(company=company).count() == 0
    # Намуна PII надорад: танҳо идентификатор ва коди сабаб.
    assert plan.sample
    for row in plan.sample:
        assert set(row) == {"recipient_id", "outcome", "reason"}
        assert "@" not in row["recipient_id"]


def test_a_transactional_template_never_asks_for_marketing_consent(company_with_members):
    """Ҳисобнома ва рамзи тасдиқ аз дарвозаи розигӣ намегузаранд.

    Агар мегузаштанд, муштарии аз хабарнома даст кашида дар бораи ҳисобномаи
    худ умуман намешунид — ниг. ``services_consent``.
    """
    company, owner, _add = company_with_members

    plan = bulk.plan_bulk(company=company, recipients=[owner], template=TRANSACTIONAL_CODE)

    assert plan.total == 1
    assert plan.blocked_by_consent == 0
    assert plan.allowed == 1


# =============================================================================
# 8. Ҳадди fan-out — бо рақами ВОҚЕӢ
# =============================================================================
@override_settings(BULK_MAX_RECIPIENTS=2)
def test_too_many_recipients_is_rejected_with_the_real_numbers(company_with_members):
    """422 ``message_bulk_limit_exceeded`` бо ``limit`` ва ``requested``.

    Рақами воқеӣ ҳатмист: бе он мизоҷ намедонад, ки то кадом ҳад кам кунад ва
    кӯр-кӯрона такрор мекунад.
    """
    company, owner, add = company_with_members
    recipients = [owner, add("a@example.com"), add("b@example.com")]

    with pytest.raises(err.MessageBulkLimitExceeded) as excinfo:
        bulk.plan_bulk(company=company, recipients=recipients, template=TRANSACTIONAL_CODE)

    error = excinfo.value
    assert error.http_status == 422
    assert error.code == "message_bulk_limit_exceeded"
    assert error.details["limit"] == 2
    assert error.details["requested"] == 3
    assert error.details["scope"] == "per_request"


@override_settings(BULK_HOURLY_CAP=1)
def test_the_hourly_cap_counts_what_the_company_already_sent(company_with_members):
    """Ҳадди соатӣ даҳ даъвати ҷудогонаро низ мебандад, на танҳо якеро."""
    company, owner, _add = company_with_members
    Notification.objects.create(
        company=company,
        recipient=owner,
        type=bulk.notification_type_for(TRANSACTIONAL_CODE),
        title="паёми пештара",
    )

    with pytest.raises(err.MessageBulkLimitExceeded) as excinfo:
        bulk.plan_bulk(company=company, recipients=[owner], template=TRANSACTIONAL_CODE)

    assert excinfo.value.details["scope"] == "per_hour"
    assert excinfo.value.details["already_sent"] == 1


# =============================================================================
# 9. МУҲИМТАРИН: бекоркунии обуна БАЙНИ план ва иҷро
# =============================================================================
def test_unsubscribing_between_plan_and_execute_is_honoured(
    company_with_members, marketing_template
):
    """План «иҷозат» гуфт, вале то лаҳзаи иҷро одам обунаро бекор кард.

    Ҳақиқат ҳамеша аз БАЗАИ ҶОРӢ гирифта мешавад: рақамҳои план ПЕШГӮӢ
    мебошанд ва ҳеҷ гоҳ ба сифати иҷозат истифода намешаванд.
    """
    company, _owner, add = company_with_members
    user = add("leaving@example.com")

    plan = bulk.plan_bulk(company=company, recipients=[Contact(user)], template=MARKETING_CODE)
    assert plan.allowed == 1, "план бояд иҷозат диҳад — вагарна тест чизи дигарро месанҷад"

    # --- одам тугмаи «бекор кардан»-и паёми ПЕШТАРАРО зад -----------------
    _row, raw_token = consent.issue_unsubscribe_token(company=company, email=user.email)
    assert raw_token
    consent.unsubscribe(token=raw_token)

    result = bulk.execute_bulk(plan_id=plan.plan_id)

    assert result.created == 0, "паём ба обунабекоркарда НАРАВАД"
    assert result.blocked_by_consent == 1
    assert Notification.all_objects.filter(company=company, recipient=user).count() == 0


def test_a_channel_switched_off_between_plan_and_execute_is_honoured(company_with_members):
    """Ҳамон қоида барои танзимоти канал — на танҳо барои розигӣ."""
    company, owner, _add = company_with_members
    plan = bulk.plan_bulk(company=company, recipients=[owner], template=TRANSACTIONAL_CODE)
    assert plan.allowed == 1

    NotificationPreference.objects.create(
        user=owner,
        company=company,
        event_type=bulk.notification_type_for(TRANSACTIONAL_CODE),
        email_enabled=False,
    )

    result = bulk.execute_bulk(plan_id=plan.plan_id)

    assert result.created == 0
    assert result.blocked_by_preference == 1


def test_a_recipient_who_left_the_company_is_dropped_at_execution(company_with_members):
    """Узвияти ФАЪОЛ ҳатмист — вагарна паёми tenant ба бегона мерафт."""
    company, _owner, add = company_with_members
    user = add("left@example.com")
    plan = bulk.plan_bulk(company=company, recipients=[user], template=TRANSACTIONAL_CODE)

    Membership.objects.filter(company=company, user=user).update(status=Membership.Status.LEFT)
    result = bulk.execute_bulk(plan_id=plan.plan_id)

    assert result.created == 0
    # Ҳисобкунаки ҶУДО: «рафтааст» ≠ «розигӣ надод» ва ≠ «хомӯш кард».
    assert result.not_eligible == 1
    assert result.blocked_by_consent == 0
    assert Notification.all_objects.filter(recipient=user).count() == 0


# =============================================================================
# 10. Идемпотентӣ — калиди БАЗА
# =============================================================================
def test_executing_the_same_plan_twice_creates_no_second_row(company_with_members):
    """Такрори иҷро (``acks_late``, тугмаи дубора зада шуда) сатри дуюм намедиҳад."""
    company, owner, add = company_with_members
    recipients = [owner, add("second@example.com")]
    plan = bulk.plan_bulk(company=company, recipients=recipients, template=TRANSACTIONAL_CODE)

    first = bulk.execute_bulk(plan_id=plan.plan_id)
    second = bulk.execute_bulk(plan_id=plan.plan_id)

    assert first.created == 2
    assert first.already_executed is False
    assert second.already_executed is True
    assert second.created == 2, "такрор ҳамон натиҷаро мегӯяд, на сифр"
    assert Notification.all_objects.filter(company=company).count() == 2


def test_an_expired_plan_cannot_be_executed(company_with_members):
    """План ёфт нашуд → хато, на «ба ҳама фирист»."""
    company, owner, _add = company_with_members
    plan = bulk.plan_bulk(company=company, recipients=[owner], template=TRANSACTIONAL_CODE)
    from django.core.cache import cache

    cache.delete(f"notifications:bulk_plan:{plan.plan_id}")

    with pytest.raises(err.MessageNotFound):
        bulk.execute_bulk(plan_id=plan.plan_id)


def test_every_row_carries_a_stable_dedupe_key(company_with_members):
    """Ҳимояи ДУЮМИ такрор: калиди дедупликатсия дар ҳар сатр.

    Он ҳатто пас аз нокомии НИМКОРА кор мекунад — сабти идемпотентӣ он вақт
    озод мешавад, то такрор имконпазир бошад.
    """
    company, owner, _add = company_with_members
    plan = bulk.plan_bulk(company=company, recipients=[owner], template=TRANSACTIONAL_CODE)
    bulk.execute_bulk(plan_id=plan.plan_id)

    row = Notification.all_objects.get(company=company, recipient=owner)
    assert row.data["dedupe_key"] == f"bulk:{plan.plan_id}:{owner.pk}"
    assert row.data["bulk_plan_id"] == plan.plan_id


# =============================================================================
# 11. Буҷети пурсиш — ``bulk_create``, на ҳалқаи ``INSERT``
# =============================================================================
#: Ҳадди боло барои шумораи ``INSERT``-и 100 гиранда.
#:
#: 【ЧАРО «≤ 3», НА «ДАҚИҚАН 1»】``bulk_create`` худаш порчаро мувофиқи ҳадди
#: ПАРАМЕТРҲОи backend мешиканад. SQLite (базаи тест) таърихан 999 параметр
#: иҷозат медиҳад; сатри ``Notification`` даҳ сутун дорад, яъне 100 сатр ≈ 1 000
#: параметр — ва Django онро ба ДУ ``INSERT`` тақсим мекунад. PostgreSQL (базаи
#: истеҳсол) ин маҳдудиятро надорад ва ҳамон 100 сатрро бо ЯК ``INSERT``
#: менависад. Тест ба ин фарқи backend вобаста набояд бошад: чизе, ки санҷида
#: мешавад, «шумораи ``INSERT`` аз шумораи гиранда ВОБАСТА НЕСТ» мебошад.
MAX_INSERTS_FOR_100 = 3


def test_a_hundred_recipients_do_not_produce_a_hundred_inserts(company_with_members):
    """100 гиранда → якчанд ``INSERT``, на сад.

    Маҳз ҳамин фарқ дар ширкати калон навбати шабонаро аз таркиш нигоҳ
    медорад: 10 000 гиранда бо ҳалқа 10 000 рафтуомади база медод.
    """
    from apps.accounts.models import User

    company, owner, _add = company_with_members
    users = User.objects.bulk_create(
        [User(email=f"crowd{index}@example.com", is_active=True) for index in range(100)]
    )
    Membership.objects.bulk_create(
        [Membership(company=company, user=user, status=Membership.Status.ACTIVE) for user in users]
    )
    plan = bulk.plan_bulk(company=company, recipients=users, template=TRANSACTIONAL_CODE)
    assert plan.allowed == 100

    with CaptureQueriesContext(connection) as captured:
        result = bulk.execute_bulk(plan_id=plan.plan_id)

    assert result.created == 100
    inserts = [
        query["sql"]
        for query in captured.captured_queries
        if "INSERT INTO" in query["sql"] and "notifications_notification" in query["sql"]
    ]
    assert (
        len(inserts) <= MAX_INSERTS_FOR_100
    ), f"интизор то {MAX_INSERTS_FOR_100} INSERT буд, шуд {len(inserts)}"
    # Буҷети умумӣ низ маҳдуд аст: бе он як `SELECT`-и сатрӣ ҷои `INSERT`-и
    # сатриро мегирифт ва мо ҳамон камбудиро танҳо кӯчонда мебудем.
    assert (
        len(captured.captured_queries) < 30
    ), f"буҷети пурсиш вайрон шуд: {len(captured.captured_queries)}"


def test_the_plan_itself_does_not_query_once_per_recipient(company_with_members):
    """Пешнамоиш низ набояд ба ҳар гиранда як пурсиш занад."""
    from apps.accounts.models import User

    company, _owner, _add = company_with_members
    users = User.objects.bulk_create(
        [User(email=f"preview{index}@example.com", is_active=True) for index in range(50)]
    )

    with CaptureQueriesContext(connection) as captured:
        bulk.plan_bulk(company=company, recipients=users, template=TRANSACTIONAL_CODE)

    assert (
        len(captured.captured_queries) < 10
    ), f"план N+1 дорад: {len(captured.captured_queries)} пурсиш барои 50 гиранда"


# =============================================================================
# 12. Регрессия: ҳастаи МУШТАРАКИ шаш апп
# =============================================================================
def test_send_notifications_keeps_its_contract_after_the_bulk_create_switch(
    company_with_members,
):
    """``tasks_maintenance.send_notifications`` рафтори НАМОЁНи худро нигоҳ дошт.

    Ба ин функсия ``finance``, ``procurement``, ``warehouse``, ``workforce``,
    ``equipment`` ва ``construction`` такя мекунанд. Имзо, қимати бозгашт,
    тартиби гирандагон ва мундариҷаи сатр набояд тағйир ёбанд — танҳо шумораи
    ``INSERT``.
    """
    from apps.construction import tasks_maintenance as maintenance

    company, owner, add = company_with_members
    second = add("crew@example.com")
    payload = {"dedup_key": "construction.task.overdue:42", "object_id": "42"}

    with CaptureQueriesContext(connection) as captured:
        sent = maintenance.send_notifications(
            company=company,
            recipients=[owner, second],
            event="construction.task.overdue",
            title="Мӯҳлати вазифа гузашт",
            body="Кор — 2026-08-01",
            data=payload,
        )

    assert sent == 2, "қимати бозгашт ҳамон шумораи гирандагон мемонад"
    rows = Notification.all_objects.filter(company=company).order_by("recipient_id")
    assert rows.count() == 2
    for row in rows:
        assert row.type == "construction.task.overdue"
        assert row.title == "Мӯҳлати вазифа гузашт"
        assert row.body == "Кор — 2026-08-01"
        assert row.data == payload
        assert row.status == Notification.Status.UNREAD
        assert row.created_at is not None
    inserts = [
        query["sql"]
        for query in captured.captured_queries
        if "INSERT INTO" in query["sql"] and "notifications_notification" in query["sql"]
    ]
    assert len(inserts) == 1, "ду гиранда акнун ЯК INSERT мегиранд"


def test_send_notifications_with_no_recipients_still_returns_zero(company_with_members):
    """Ҳолати сарҳадӣ: рӯйхати холӣ — ҳамон рафтори пештара, бе истисно."""
    from apps.construction import tasks_maintenance as maintenance

    company, _owner, _add = company_with_members
    assert (
        maintenance.send_notifications(
            company=company,
            recipients=[],
            event="construction.task.overdue",
            title="t",
            body="b",
            data={"dedup_key": "x"},
        )
        == 0
    )
    assert Notification.all_objects.filter(company=company).count() == 0


def test_each_notification_row_gets_its_own_data_dict(company_with_members):
    """Ҳар сатр нусхаи ҶУДОи ``data`` мегирад — ``dict``-и муштарак доми оянда аст."""
    from apps.notifications import services as notifications

    company, owner, add = company_with_members
    payload = {"dedup_key": "shared"}
    rows = notifications.notify_many(
        company=company,
        recipients=[owner, add("other@example.com")],
        type="construction.task.due_soon",
        title="t",
        body="b",
        data=payload,
    )
    rows[0].data["mutated"] = True
    assert "mutated" not in payload
    assert "mutated" not in rows[1].data
