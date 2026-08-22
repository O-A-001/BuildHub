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

*** ДУ ҚОЛАБИ МАРКЕТИНГӢ — ЯКЕ ВОҚЕӢ, ДИГАРЕ ФИКСТУРА ***

``campaign.summer`` ба реестр ``monkeypatch`` мешавад ва ин ҚАСДАН мемонад: он
намунаи қолаби ДИЛХОҲИ маркетингии оянда аст ва санҷиши он набояд ба матни
мушаххаси реестр вобаста бошад.

``portal.announcement`` бошад аз Phase 16 боз қолаби ВОҚЕИИ реестр аст ва
фикстураи он ҲАЗФ шуд. То он мавҷ реестр ҳатто як қолаби ``marketing``
надошт, ва оқибати он ноаён вале вазнин буд: ``_consent_denial`` барои ҳар
қолаби ғайримаркетингӣ фавран ``""`` бармегардонад, яъне дар МАҲСУЛОТ
дарвозаи розигӣ ҳеҷ гоҳ кор намекард ва «розигӣ дур зада намешавад» танҳо дар
бораи қолаби сохтаи тест рост меомад. Ниг.
``test_the_announcement_template_is_real_and_not_a_test_fixture``.

*** БАХШИ 13 — АУДИТОРИЯИ МУШТАРИЁН (Phase 16) ***

Бахши охирини файл ``customer_recipients``-ро мебандад: «эълон ба ҳамаи
харидорони ин лоиҳа». То Phase 16 ин умуман имконнопазир буд ва маркетолог
рӯйхатро ба CSV содир мекард — яъне маҳз аз он роҳе мегузашт, ки дарвозаи
розигӣ намебинад. Тестҳо чор чизро месанҷанд ва ҳар чор бе онҳо хомӯшона
мешикананд: доираи ДУРУСТ (маҳз ҳамин лоиҳа), изолятсияи tenant (ширкати
бегона — рӯйхати ХОЛӢ, на хато), эҳтироми розигӣ/танзимот дар ҳамон дарвозаи
мавҷуда, ва ҳадди fan-out БО рақами воқеӣ.

*** БАХШИ 14 — ФИЛТРИ ВАЛИДАТСИЯШУДА ВА САРҲАДИ HTTP (Phase 16) ***

Ду холигоҳи охирин: ``roles``/``link_statuses`` ҳар сатри ихтиёриро қабул
мекарданд (аз ҷумла ``cancelled``, ки инварианти «танҳо алоқаи ФАЪОЛ»-ро
мешикаст), ва тамоми ``services_bulk`` ба ҳеҷ view васл нашуда буд — яъне
ҳимояи навишташуда дар маҳсулот УМУМАН вуҷуд надошт. Бахши 14 ҳар дуро
мебандад, аз ҷумла изолятсияи tenant-и қабати API: лоиҳаи бегона ``404``
мегирад, на рӯйхати холӣ.
"""

from __future__ import annotations

import itertools
from decimal import Decimal

import pytest
from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.common import exceptions as err
from apps.crm.models import CRMContact
from apps.memberships.models import Membership
from apps.notifications import services_bulk as bulk
from apps.notifications import services_consent as consent
from apps.notifications.channels import ChannelCode
from apps.notifications.models import Notification, NotificationPreference
from apps.notifications.templates import (
    TEMPLATE_REGISTRY,
    MessageTemplate,
    TemplateCategory,
    TemplateDefinition,
    TemplateText,
)
from apps.portal.models_customer import CustomerProfile, PortalStatus
from apps.portal.models_property import CustomerProperty, PropertyLinkStatus, PropertyRole
from apps.projects.models import Project
from apps.properties.models import Building, Unit

pytestmark = pytest.mark.django_db

MARKETING_CODE = "campaign.summer"
TRANSACTIONAL_CODE = "invoice_issued"
#: Қолаби эълони портал — акнун дар реестри ВОҚЕӢ (Phase 16), на дар фикстура.
ANNOUNCEMENT_CODE = MessageTemplate.PORTAL_ANNOUNCEMENT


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
    # ``texts`` -и локалдор — ҳамон шакли реестри воқеӣ. Ин ҷо ҳар се забон
    # гузошта мешавад, ҳарчанд тест матнро намесанҷад: қолаби нопурра занҷири
    # fallback-ро фаъол мекард ва нокомии эҳтимолии ин файл ба ҷои сабаби худ
    # ба «тарҷума нест» ишора мекард.
    definition = TemplateDefinition(
        code=MARKETING_CODE,
        texts={
            "tg": TemplateText("Таклифи тобистона", "Матни кампания."),
            "ru": TemplateText("Летнее предложение", "Текст кампании."),
            "en": TemplateText("Summer offer", "Campaign text."),
        },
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


# =============================================================================
# 13. Аудиторияи МУШТАРИЁН — «эълон ба харидорони ин лоиҳа» (Phase 16)
# =============================================================================
#: Ҳисобкунаки рақами муштарӣ. ``customer_number`` дар доираи ширкат ягона аст
#: (``uq_customer_company_number``) ва тестҳо чанд муштарӣ месозанд.
_customer_numbers = itertools.count(1)


def test_the_announcement_template_is_real_and_not_a_test_fixture():
    """Фикстураи ``monkeypatch``-и эълон ҲАЗФ шуд — ва ин муҳимтарин фарқ аст.

    Нусхаи пешинаи ҳамин файл қолаби эълонро ба реестр ``monkeypatch`` мекард,
    зеро реестри ВОҚЕӢ ҳеҷ қолаби маркетингӣ надошт. Оқибати он ноаён вале
    вазнин буд: ҳамаи тестҳои поён роҳи розигиро танҳо барои қолаби САХТА
    месанҷиданд, дар ҳоле ки дар маҳсулот ``_consent_denial`` барои ҳар қолаби
    мавҷуда фавран ``""`` бармегардонд — яъне дарвоза ҳеҷ гоҳ кор намекард.

    Акнун ҳамон кодро худи реестр медиҳад ва тестҳои поён рафтори ВОҚЕИРО
    месанҷанд. Ин тест кафолат медиҳад, ки касе фардо реестрро тоза накунад ва
    файл хомӯшона ба ҳолати «санҷиши қолаби қалбакӣ» барнагардад.
    """
    definition = TEMPLATE_REGISTRY[ANNOUNCEMENT_CODE]
    assert isinstance(definition, TemplateDefinition)
    assert definition.category == TemplateCategory.MARKETING
    assert ChannelCode.EMAIL in definition.channels


def _make_site(company, *, code: str):
    """Лоиҳа + бино — ҳадди ақали заруриро месозад."""
    project = Project.objects.create(company=company, name=f"Лоиҳаи {code}", code=code)
    building = Building.objects.create(
        company=company,
        project=project,
        name=f"Бинои {code}",
        code=f"B-{code}",
        address="Душанбе",
    )
    return project, building


def _make_unit(company, project, building, number: str):
    return Unit.objects.create(
        company=company,
        project=project,
        building=building,
        number=number,
        status=Unit.Status.SOLD,
        rooms=2,
        floor_number=3,
        total_area=Decimal("64.50"),
        living_area=Decimal("40.00"),
        currency="TJS",
        base_price=Decimal("500000.00"),
        final_price=Decimal("500000.00"),
        current_price=Decimal("500000.00"),
    )


def _make_customer(
    company,
    make_user,
    *,
    email: str,
    consent: bool = True,
    portal_status: str = PortalStatus.ACTIVE,
    membership_status: str = Membership.Status.ACTIVE,
    with_user: bool = True,
):
    """Харидори портал: ``User`` + ``Membership(customer)`` + контакт + профил.

    Роҳи воқеии фаъолсозӣ (даъватнома → токен → ``activate``) қасдан убур
    мешавад: ин файл ``services_customer``-ро не, балки аудиторияи
    ``services_bulk``-ро месанҷад ва вобастагӣ ба flow-и Phase 9 танҳо
    шикастагиҳои бегонаро ба ин ҷо меовард.
    """
    user = make_user(email=email) if with_user else None
    membership = None
    if user is not None:
        membership = Membership.objects.create(
            company=company,
            user=user,
            status=membership_status,
            member_type=Membership.MemberType.CUSTOMER,
        )
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name="Харидор",
        email=email,
        marketing_consent=consent,
        # ``ck_crm_contact_marketing_consent_dated``: розигии БЕ САНА манъ аст.
        consent_at=timezone.now() if consent else None,
    )
    return CustomerProfile.objects.create(
        company=company,
        contact=contact,
        user=user,
        membership=membership,
        customer_number=f"CUS-{next(_customer_numbers):06d}",
        portal_status=portal_status,
    )


def _link(
    company,
    customer,
    unit,
    *,
    role: str = PropertyRole.BUYER,
    status: str = PropertyLinkStatus.CONTRACTED,
):
    return CustomerProperty.objects.create(
        company=company,
        customer=customer,
        unit=unit,
        project=unit.project,
        role=role,
        status=status,
    )


# --- 13.1 доира: маҳз харидорони ҳамин лоиҳа ---------------------------------
def test_the_audience_returns_exactly_the_buyers_of_that_project(make_company, make_user):
    """Шаш ҳолати наздик — вале танҳо ду нафар ба рӯйхат меафтанд.

    Ҳар як сатри «ба рӯйхат намеафтад» як хатои воқеии фиристодан аст:
    харидори лоиҳаи ДИГАР (эълони бегона), ваколатдор (харидор нест), алоқаи
    БЕКОРШУДА (муомила пароканда шуд) ва муштарии портали хомӯшшуда. Ва
    харидоре, ки ду квартира дорад, бояд ЯК паём гирад, на ду.
    """
    company, _owner, _m = make_company(name="Portal LLC", slug="portal-llc")
    project, building = _make_site(company, code="P1")
    other_project, other_building = _make_site(company, code="P2")

    unit_a1 = _make_unit(company, project, building, "101")
    unit_a2 = _make_unit(company, project, building, "102")
    unit_b = _make_unit(company, project, building, "103")
    unit_other = _make_unit(company, other_project, other_building, "201")

    # --- ду нафаре, ки бояд паём гиранд ---------------------------------
    buyer_two_units = _make_customer(company, make_user, email="two-units@example.com")
    _link(company, buyer_two_units, unit_a1)
    _link(company, buyer_two_units, unit_a2)
    buyer_single = _make_customer(company, make_user, email="single@example.com")
    _link(company, buyer_single, unit_b)

    # --- чор ҳолате, ки бояд БЕРУН монад --------------------------------
    other_project_buyer = _make_customer(company, make_user, email="other-p@example.com")
    _link(company, other_project_buyer, unit_other)
    proxy_person = _make_customer(company, make_user, email="proxy@example.com")
    _link(company, proxy_person, unit_a1, role=PropertyRole.AUTHORIZED_PERSON)
    cancelled_buyer = _make_customer(company, make_user, email="cancelled@example.com")
    _link(company, cancelled_buyer, unit_a2, status=PropertyLinkStatus.CANCELLED)
    suspended_buyer = _make_customer(
        company, make_user, email="suspended@example.com", portal_status=PortalStatus.SUSPENDED
    )
    _link(company, suspended_buyer, unit_b)

    recipients = bulk.customer_recipients(company=company, project=project)

    assert [row.customer_id for row in recipients] == [
        str(buyer_two_units.pk),
        str(buyer_single.pk),
    ], "рӯйхат бояд маҳз ду харидори ин лоиҳа бошад, бе такрор"
    assert {row.email for row in recipients} == {
        "two-units@example.com",
        "single@example.com",
    }
    # Розигӣ аз КОНТАКТ гирифта мешавад — вагарна ҳар эълон хомӯшона сифр мешуд.
    assert all(row.marketing_consent for row in recipients)
    assert all(row.consent_at is not None for row in recipients)


def test_a_customer_without_a_portal_account_is_not_a_recipient(make_company, make_user):
    """Профили бе ``user`` гиранда шуда наметавонад — сатри огоҳинома ҷой надорад."""
    company, _owner, _m = make_company(name="No Account LLC", slug="no-account-llc")
    project, building = _make_site(company, code="NA")
    unit = _make_unit(company, project, building, "1")
    invited = _make_customer(
        company,
        make_user,
        email="invited@example.com",
        portal_status=PortalStatus.INVITED,
        with_user=False,
    )
    _link(company, invited, unit)

    assert bulk.customer_recipients(company=company, project=project) == []


def test_the_audience_can_be_narrowed_to_one_building(make_company, make_user):
    """«Об дар бинои B хомӯш мешавад» — эълон ба ҲАМАИ лоиҳа набояд равад."""
    company, _owner, _m = make_company(name="Two Towers LLC", slug="two-towers-llc")
    project, building_a = _make_site(company, code="TA")
    building_b = Building.objects.create(
        company=company, project=project, name="Бинои B", code="B-TB", address="Душанбе"
    )
    unit_a = _make_unit(company, project, building_a, "11")
    unit_b = _make_unit(company, project, building_b, "22")

    in_a = _make_customer(company, make_user, email="tower-a@example.com")
    _link(company, in_a, unit_a)
    in_b = _make_customer(company, make_user, email="tower-b@example.com")
    _link(company, in_b, unit_b)

    only_b = bulk.customer_recipients(company=company, building=building_b)

    assert [row.customer_id for row in only_b] == [str(in_b.pk)]


def test_an_announcement_without_a_scope_is_refused(make_company):
    """Бе лоиҳа/бино/объект — хатои ОШКОР, на «ба ҳамаи ширкат фирист».

    Маҳз ин даъвати «бе филтр» хатои бебозгашти рақами як аст: дар ширкати
    хурд он ба ҳадди fan-out ҳам намерасад ва бесадо ба ҳама мерасад.
    """
    company, _owner, _m = make_company(name="Scopeless LLC", slug="scopeless-llc")

    with pytest.raises(err.ValidationError) as excinfo:
        bulk.customer_recipients(company=company)

    assert excinfo.value.http_status == 400
    assert excinfo.value.details["required_one_of"] == ["project", "building", "unit"]


# --- 13.2 изолятсияи tenant ---------------------------------------------------
def test_another_companys_project_yields_an_empty_audience(make_company, make_user):
    """Лоиҳаи ширкати бегона — рӯйхати ХОЛӢ, на хато ва на сатри бегона.

    Рӯйхати холӣ ҷавоби ДУРУСТ аст: хатои «ёфт нашуд» дар ин ҷо оракули
    мавҷудият месохт (ҳамон қарори 404-и портал), ва як сатри бегона ихроҷи
    маълумот аз tenant мебуд.
    """
    company_a, _owner_a, _m_a = make_company(name="Alpha LLC", slug="alpha-llc")
    company_b, _owner_b, _m_b = make_company(name="Beta LLC", slug="beta-llc")

    project_a, building_a = _make_site(company_a, code="AA")
    unit_a = _make_unit(company_a, project_a, building_a, "1")
    buyer_a = _make_customer(company_a, make_user, email="alpha-buyer@example.com")
    _link(company_a, buyer_a, unit_a)

    # Ширкати B ба лоиҳаи A нигоҳ мекунад — ҳеҷ чиз намебинад.
    assert bulk.customer_recipients(company=company_b, project=project_a) == []
    assert bulk.customer_recipients(company=company_b, building=building_a) == []
    assert bulk.customer_recipients(company=company_b, unit=unit_a) == []
    # Ва ширкати худаш ҳамоно харидорро мебинад — тест чизи дурустро месанҷад.
    assert len(bulk.customer_recipients(company=company_a, project=project_a)) == 1


# --- 13.3 розигӣ ва танзимот аз ҳамон дарвозаи мавҷуда ------------------------
def test_the_announcement_still_honours_consent_and_preferences(make_company, make_user):
    """Эълон паёми транзаксионӣ НЕСТ: ҳар се сарнавишт дар рақами худ.

    Аудитория танҳо ба саволи «кӣ дар ин лоиҳа аст» ҷавоб медиҳад. Саволи «оё
    фиристодан мумкин аст» ҳамон ҷои пештара мемонад — ва маҳз ҳамин тест
    исбот мекунад, ки роҳи нав дарвозаро убур НАМЕКУНАД.
    """
    company, _owner, _m = make_company(name="Consent LLC", slug="consent-llc")
    project, building = _make_site(company, code="CN")

    allowed = _make_customer(company, make_user, email="yes@example.com")
    _link(company, allowed, _make_unit(company, project, building, "1"))
    refused = _make_customer(company, make_user, email="no@example.com", consent=False)
    _link(company, refused, _make_unit(company, project, building, "2"))
    switched_off = _make_customer(company, make_user, email="off@example.com")
    _link(company, switched_off, _make_unit(company, project, building, "3"))
    # 【ЧАРО ҲАРДУ КАНАЛ ХОМӮШ КАРДА МЕШАВАД — ТАҒЙИРИ ҚАСДОНА】
    # Қолаби ВОҚЕИИ ``portal.announcement`` ду канал эълон мекунад
    # (``in_app`` + ``email``), дар ҳоле ки фикстураи пешинаи ин файл танҳо
    # ``email`` дошт. ``_channel_decision`` гирандаро ``allowed`` мешуморад,
    # агар ҲАДДИ АҚАЛ ЯК канал иҷозат дошта бошад — ва ин дуруст аст: одаме,
    # ки танҳо почтаро хомӯш кардааст, ҳамон эълонро дар кабинет мебинад ва
    # «рад шуд» шумурдани ӯ ҳисоботи нодуруст медод. Мактуб ба ӯ ҳамоно
    # НАМЕРАВАД: ``tasks.send_notification`` дарвозаро барои ҳар канал АЗ НАВ
    # мегузаронад (``_gate_decision`` → ``blocked:channel_disabled``).
    # Барои санҷиши сарнавишти «аз рӯи танзимот рад шуд» бинобар ин ҳарду
    # канал хомӯш карда мешаванд.
    NotificationPreference.objects.create(
        user=switched_off.user,
        company=company,
        event_type=bulk.notification_type_for(ANNOUNCEMENT_CODE),
        in_app_enabled=False,
        email_enabled=False,
    )

    recipients = bulk.customer_recipients(company=company, project=project)
    assert len(recipients) == 3, "аудитория ҳар серо мебинад — қарор дар дарвоза аст"

    plan = bulk.plan_bulk(company=company, recipients=recipients, template=ANNOUNCEMENT_CODE)

    assert plan.total == 3
    assert plan.allowed == 1
    assert plan.blocked_by_consent == 1
    assert plan.blocked_by_preference == 1
    assert plan.will_send == 1
    assert Notification.all_objects.filter(company=company).count() == 0


def test_a_buyer_who_unsubscribed_gets_no_announcement(make_company, make_user):
    """Тугмаи «дигар нафирист» аз эълон низ гузашта наметавонад."""
    company, _owner, _m = make_company(name="Optout LLC", slug="optout-llc")
    project, building = _make_site(company, code="OO")
    buyer = _make_customer(company, make_user, email="leaving-buyer@example.com")
    _link(company, buyer, _make_unit(company, project, building, "1"))

    recipients = bulk.customer_recipients(company=company, project=project)
    plan = bulk.plan_bulk(company=company, recipients=recipients, template=ANNOUNCEMENT_CODE)
    assert plan.allowed == 1

    _row, raw_token = consent.issue_unsubscribe_token(
        company=company, email="leaving-buyer@example.com"
    )
    assert raw_token
    consent.unsubscribe(token=raw_token)

    result = bulk.execute_bulk(plan_id=plan.plan_id)

    assert result.created == 0
    assert result.blocked_by_consent == 1
    assert Notification.all_objects.filter(company=company).count() == 0


# --- 13.4 ҳадди fan-out ------------------------------------------------------
@override_settings(BULK_MAX_RECIPIENTS=1)
def test_a_large_project_audience_hits_the_fan_out_limit(make_company, make_user):
    """Ҳад ПЕШ аз материализатсияи рӯйхат меафтад — бо рақами ВОҚЕӢ.

    Санҷиш маҳз дар ``customer_recipients`` лозим аст: лоиҳаи калон метавонад
    даҳҳо ҳазор сатр диҳад ва интизории ``plan_bulk`` маънои онро дошт, ки
    хотира пеш аз ҳад тамом мешавад.
    """
    company, _owner, _m = make_company(name="Big Project LLC", slug="big-project-llc")
    project, building = _make_site(company, code="BG")
    for index in range(2):
        buyer = _make_customer(company, make_user, email=f"crowd{index}@example.com")
        _link(company, buyer, _make_unit(company, project, building, f"{index + 1}"))

    with pytest.raises(err.MessageBulkLimitExceeded) as excinfo:
        bulk.customer_recipients(company=company, project=project)

    assert excinfo.value.details["limit"] == 1
    assert excinfo.value.details["requested"] == 2, "рақами воқеӣ, на буридашуда"
    assert excinfo.value.details["scope"] == "per_request"


# --- 13.5 пешнамоиш → иҷро ---------------------------------------------------
def test_the_preview_number_matches_what_execution_creates(make_company, make_user):
    """Рақами пешнамоиш ваъда аст — иҷро бояд маҳз ҳамонро созад.

    Агар пешнамоиш «40 нафар» гӯяд ва иҷро 3 сатр созад, маркетолог ҳеҷ гоҳ
    ба рақамҳо бовар намекунад — ва ҳамон лаҳза пешнамоиш ба формалият табдил
    меёбад.
    """
    company, _owner, _m = make_company(name="Preview LLC", slug="preview-llc")
    project, building = _make_site(company, code="PV")
    buyers = []
    for index in range(3):
        buyer = _make_customer(company, make_user, email=f"buyer{index}@example.com")
        _link(company, buyer, _make_unit(company, project, building, f"{index + 1}"))
        buyers.append(buyer)

    recipients = bulk.customer_recipients(company=company, project=project)
    plan = bulk.plan_bulk(company=company, recipients=recipients, template=ANNOUNCEMENT_CODE)

    assert plan.total == 3
    assert plan.will_send == 3

    result = bulk.execute_bulk(plan_id=plan.plan_id)

    assert result.created == plan.will_send
    rows = Notification.all_objects.filter(company=company)
    assert rows.count() == 3
    assert {str(row.recipient_id) for row in rows} == {str(buyer.user_id) for buyer in buyers}
    for row in rows:
        assert row.type == bulk.notification_type_for(ANNOUNCEMENT_CODE)
        assert row.data["bulk_plan_id"] == plan.plan_id


def test_the_audience_does_not_query_once_per_buyer(make_company, make_user):
    """Буҷети пурсиш: контакт ва профил ҳамроҳи алоқа хонда шаванд.

    Розигӣ дар ``CRMContact`` аст, яъне ҳар гиранда JOIN-и худро мехоҳад. Бе
    ``select_related`` эълони лоиҳаи 500-нафара 1 000 пурсиш медод — маҳз он
    N+1, ки ``customized_user_ids`` барои танзимот аллакай баста буд.
    """
    company, _owner, _m = make_company(name="Budget LLC", slug="budget-llc")
    project, building = _make_site(company, code="BD")
    for index in range(20):
        buyer = _make_customer(company, make_user, email=f"budget{index}@example.com")
        _link(company, buyer, _make_unit(company, project, building, f"{index + 1}"))

    with CaptureQueriesContext(connection) as captured:
        recipients = bulk.customer_recipients(company=company, project=project)

    assert len(recipients) == 20
    assert (
        len(captured.captured_queries) <= 5
    ), f"аудитория N+1 дорад: {len(captured.captured_queries)} пурсиш барои 20 харидор"


# =============================================================================
# 14. Филтри ВАЛИДАТСИЯШУДА (Phase 16)
# =============================================================================
#
# *** МАСЪАЛА ***
#
# ``roles``/``link_statuses`` ҳар сатри ихтиёриро қабул мекарданд ва рост ба
# ``role__in``/``status__in`` мерафтанд. Ду оқибати ХОМӮШ:
#
#   * ``link_statuses=["cancelled"]`` инварианти «танҳо алоқаи ФАЪОЛ»-ро
#     мешикаст — эълони тиҷоратӣ ба одаме мерафт, ки шартномаро БЕКОР кардааст;
#   * ``roles=[]`` ва имлои нодуруст (``bayer``) рӯйхати ХОЛӢ медоданд, БЕ хато
#     — маркетолог «дар ин лоиҳа харидор нест» мехонд, дар ҳоле ки садто буд.
#
# Ҳамон қоидаи коммити «reject unknown filter values in the register and
# search»: қимати номаълум РАД мешавад, на нодида гирифта.
def test_an_unknown_role_is_rejected_instead_of_silently_matching_nobody(make_company, make_user):
    """Имлои нодуруст 400 медиҳад ва рӯйхати иҷозатдодашударо мебарад."""
    company, _owner, _m = make_company(name="Roles LLC", slug="roles-llc")
    project, building = _make_site(company, code="RL")
    buyer = _make_customer(company, make_user, email="role-buyer@example.com")
    _link(company, buyer, _make_unit(company, project, building, "1"))

    with pytest.raises(err.ValidationError) as excinfo:
        bulk.customer_recipients(company=company, project=project, roles=["bayer"])

    assert excinfo.value.http_status == 400
    assert excinfo.value.details["field"] == "roles"
    assert excinfo.value.details["unknown"] == ["bayer"]
    # Даъваткунанда бояд бидонад, ки чиро нависад — вагарна кӯр-кӯрона такрор.
    assert set(excinfo.value.details["allowed"]) == set(PropertyRole.values)


def test_an_empty_role_list_is_an_error_not_an_empty_audience(make_company, make_user):
    """``roles=[]`` «ба ҳеҷ кас нафирист»-ро ҳамчун муваффақият сабт мекард."""
    company, _owner, _m = make_company(name="Empty Roles LLC", slug="empty-roles-llc")
    project, building = _make_site(company, code="ER")
    buyer = _make_customer(company, make_user, email="empty-role@example.com")
    _link(company, buyer, _make_unit(company, project, building, "1"))

    with pytest.raises(err.ValidationError) as excinfo:
        bulk.customer_recipients(company=company, project=project, roles=[])

    assert excinfo.value.details["field"] == "roles"


def test_a_cancelled_link_status_cannot_be_asked_for_explicitly(make_company, make_user):
    """``cancelled`` қимати мавҷуди модел аст — вале ин ҷо ИҶОЗАТ надорад.

    Ин на «филтри васеътар», балки бекор кардани худи инварианти аудитория
    аст: эълони тиҷоратӣ ба касе, ки муомилаашро БЕКОР кардааст, маҳз ҳамон
    хатари ҳуқуқист, ки тамоми модул аз он ҳимоя мекунад.
    """
    company, _owner, _m = make_company(name="Cancelled LLC", slug="cancelled-llc")
    project, building = _make_site(company, code="CL")
    gone = _make_customer(company, make_user, email="cancelled@example.com")
    _link(
        company,
        gone,
        _make_unit(company, project, building, "1"),
        status=PropertyLinkStatus.CANCELLED,
    )

    with pytest.raises(err.ValidationError) as excinfo:
        bulk.customer_recipients(
            company=company, project=project, link_statuses=[PropertyLinkStatus.CANCELLED]
        )

    assert excinfo.value.details["field"] == "link_statuses"
    assert excinfo.value.details["unknown"] == [PropertyLinkStatus.CANCELLED]
    assert PropertyLinkStatus.CANCELLED not in excinfo.value.details["allowed"]


def test_a_valid_narrowed_filter_still_works(make_company, make_user):
    """Валидатсия роҳи ҚОНУНИРО намебандад — вагарна тест бемаъно мешуд."""
    company, _owner, _m = make_company(name="Narrow LLC", slug="narrow-llc")
    project, building = _make_site(company, code="NR")
    buyer = _make_customer(company, make_user, email="narrow-buyer@example.com")
    _link(company, buyer, _make_unit(company, project, building, "1"))
    agent = _make_customer(company, make_user, email="narrow-agent@example.com")
    _link(
        company,
        agent,
        _make_unit(company, project, building, "2"),
        role=PropertyRole.AUTHORIZED_PERSON,
    )

    only_agents = bulk.customer_recipients(
        company=company, project=project, roles=[PropertyRole.AUTHORIZED_PERSON]
    )

    assert [row.customer_id for row in only_agents] == [str(agent.pk)]


# =============================================================================
# 15. ``plan_announcement`` — розигӣ бо интихоби қолаб дур зада намешавад
# =============================================================================
def test_a_transactional_template_cannot_be_used_for_a_customer_announcement(
    make_company, make_user
):
    """Маҳз ин роҳи убури дарвоза буд ва акнун баста аст.

    Ҳеҷ чиз аудиторияи харидоронро ба категорияи ``marketing`` намебаст: бо
    интихоби қолаби ТРАНЗАКСИОНӢ (масалан ``invoice_issued``) корманд эълони
    тиҷоратиро ба ҳамаи харидорон бе ягон санҷиши ``MarketingOptOut``
    мефиристод — ``_consent_denial`` барои чунин қолаб фавран ``""``
    бармегардонад.
    """
    company, _owner, _m = make_company(name="Category LLC", slug="category-llc")
    project, building = _make_site(company, code="CT")
    buyer = _make_customer(company, make_user, email="category@example.com")
    _link(company, buyer, _make_unit(company, project, building, "1"))

    with pytest.raises(err.ValidationError) as excinfo:
        bulk.plan_announcement(company=company, template=TRANSACTIONAL_CODE, project=project)

    assert excinfo.value.http_status == 400
    assert excinfo.value.details["template_code"] == TRANSACTIONAL_CODE
    assert excinfo.value.details["expected_category"] == TemplateCategory.MARKETING
    assert ANNOUNCEMENT_CODE in excinfo.value.details["marketing_templates"]
    assert Notification.all_objects.filter(company=company).count() == 0


def test_the_announcement_helper_composes_audience_and_plan(make_company, make_user):
    """Роҳи ягона: аудитория + план дар як даъват, бо ҳамон рақамҳо."""
    company, _owner, _m = make_company(name="Compose LLC", slug="compose-llc")
    project, building = _make_site(company, code="CP")
    for index in range(2):
        buyer = _make_customer(company, make_user, email=f"compose{index}@example.com")
        _link(company, buyer, _make_unit(company, project, building, f"{index + 1}"))

    plan = bulk.plan_announcement(company=company, template=ANNOUNCEMENT_CODE, project=project)

    assert plan.total == 2
    assert plan.will_send == 2
    assert plan.template_code == ANNOUNCEMENT_CODE


def test_an_announcement_without_a_scope_is_refused_by_the_helper_too(make_company):
    """Доира ҳатмист — ҳам дар аудитория, ҳам дар роҳи мураккаб."""
    company, _owner, _m = make_company(name="Helper Scope LLC", slug="helper-scope-llc")

    with pytest.raises(err.ValidationError) as excinfo:
        bulk.plan_announcement(company=company, template=ANNOUNCEMENT_CODE)

    assert excinfo.value.details["required_one_of"] == ["project", "building", "unit"]


# =============================================================================
# 16. САРҲАДИ HTTP — ҳимояи навишташуда акнун ВАСЛ шудааст (Phase 16)
# =============================================================================
#
# *** ЧАРО ИН БАХШ АЗ ҲАМА МУҲИМТАР АСТ ***
#
# Тамоми ``services_bulk`` — пешнамоиши ҳатмӣ, ду ҳадди fan-out, дарвозаи
# розигии дукарата, идемпотентии сатҳи база — ба ҳеҷ view, URL ё task васл
# нашуда буд. ``customer_recipients`` танҳо аз ҲАМИН файл даъват мешуд. Яъне
# дар маҳсулот ҳеҷ яке аз ин ҳимояҳо вуҷуд надошт ва маркетолог то ҳол рӯйхатро
# ба CSV содир мекард — маҳз он роҳе, ки ҳеҷ дарвоза надорад.
#
# Ҳимояи навишташуда, вале васлнашуда, аз набудани ҳимоя БАДТАР аст: ҳисобот
# сабз аст ва ҳеҷ кас намепурсад, чаро ҷараёни воқеӣ иваз нашуд.
BULK_PLAN_URL = "/api/v1/messages/bulk/plan/"
BULK_EXECUTE_URL = "/api/v1/messages/bulk/execute/"


def _bulk_error(response) -> dict:
    return response.json()["error"]


def _announcement_site(company, make_user, *, code: str, buyers: int = 2):
    project, building = _make_site(company, code=code)
    made = []
    for index in range(buyers):
        buyer = _make_customer(company, make_user, email=f"{code.lower()}-buyer{index}@example.com")
        _link(company, buyer, _make_unit(company, project, building, f"{index + 1}"))
        made.append(buyer)
    return project, building, made


def test_the_bulk_endpoints_plan_then_send_a_real_announcement(
    make_company, make_user, auth_client
):
    """Ҷараёни ПУРРА аз API: пешнамоиш -> тасдиқ -> сатрҳои воқеӣ.

    Ин тест ба саволи «оё маркетолог ин корро аз маҳсулот карда метавонад?»
    ҷавоб медиҳад — на ба саволи «оё сервис кор мекунад?».
    """
    company, owner, _m = make_company(name="Wired LLC", slug="wired-llc")
    project, _building, buyers = _announcement_site(company, make_user, code="WR")
    client = auth_client(owner, company)

    planned = client.post(
        BULK_PLAN_URL,
        {"template_code": ANNOUNCEMENT_CODE, "project": str(project.pk)},
        format="json",
    )
    assert planned.status_code == 200, planned.content
    plan = planned.json()
    assert plan["total"] == 2
    assert plan["will_send"] == 2
    assert plan["template_code"] == ANNOUNCEMENT_CODE
    assert plan["expires_in"] > 0
    # Пешнамоиш ҳеҷ сатр НАМЕСОЗАД.
    assert Notification.all_objects.filter(company=company).count() == 0

    executed = client.post(
        BULK_EXECUTE_URL,
        {"plan_id": plan["plan_id"]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="bulk-key-1",
    )
    assert executed.status_code == 200, executed.content
    result = executed.json()
    assert result["created"] == 2
    assert result["already_executed"] is False
    rows = Notification.all_objects.filter(company=company)
    assert rows.count() == 2
    assert {str(row.recipient_id) for row in rows} == {str(b.user_id) for b in buyers}


def test_the_plan_response_never_carries_the_recipient_list(make_company, make_user, auth_client):
    """Пешнамоиш ба саволи «чанд нафар ва чаро» ҷавоб медиҳад, на «рӯйхатро деҳ».

    ``BulkPlan.as_payload()`` майдони ``targets``-ро бо e-mail ва телефони ҳар
    гиранда дар бар мегирад. Он снапшот барои ИҶРО лозим аст ва дар кэш
    мемонад — вале ҳеҷ сабабе нест, ки рӯйхати пурраи PII аз сарҳади HTTP
    барояд.
    """
    company, owner, _m = make_company(name="NoPii LLC", slug="nopii-llc")
    project, _building, _buyers = _announcement_site(company, make_user, code="NP")

    response = auth_client(owner, company).post(
        BULK_PLAN_URL,
        {"template_code": ANNOUNCEMENT_CODE, "project": str(project.pk)},
        format="json",
    )

    assert response.status_code == 200, response.content
    body = response.content.decode()
    assert "targets" not in response.json()
    assert "np-buyer0@example.com" not in body
    for row in response.json()["sample"]:
        assert set(row) == {"recipient_id", "outcome", "reason"}


def test_another_companys_project_is_a_404_not_an_empty_plan(make_company, make_user, auth_client):
    """ДАРСИ МАРКАЗӢ: рӯйхати ХОЛӢ ҷавоби ғалат буд.

    Дар қабати сервис ``customer_recipients`` барои лоиҳаи бегона ``[]``
    медиҳад ва ин дуруст аст — ҳимояи дуюм. Вале дар қабати API ҳамон ``[]``
    ду ҳолати ТАМОМАН гуногунро якхела нишон медод: «лоиҳа аз они шумо нест»
    ва «дар лоиҳа харидор нест». Маркетолог рақами ``0``-ро мебинад, филтрро
    иваз мекунад, боз ``0`` мегирад — ва ҳеҷ гоҳ намефаҳмад, ки идентификаторро
    аз ҳуҷҷати ширкати дигар нусхабардорӣ кардааст.
    """
    company_a, owner_a, _ma = make_company(name="Alpha API LLC", slug="alpha-api-llc")
    company_b, _owner_b, _mb = make_company(name="Beta API LLC", slug="beta-api-llc")
    project_b, _building, _buyers = _announcement_site(company_b, make_user, code="BT")

    response = auth_client(owner_a, company_a).post(
        BULK_PLAN_URL,
        {"template_code": ANNOUNCEMENT_CODE, "project": str(project_b.pk)},
        format="json",
    )

    assert response.status_code == 404, response.content
    assert _bulk_error(response)["details"]["field"] == "project"


def test_a_plan_from_another_company_cannot_be_executed(make_company, make_user, auth_client):
    """``plan_id`` дар кэши МУШТАРАК зиндагӣ мекунад — сарҳад бояд бипурсад.

    ``execute_bulk`` ширкатро аз ХУДИ план мегирад. Бе ин санҷиш корманди
    ширкати A, ки ба ``plan_id``-и ширкати B расидааст, партияи бегонаро ба
    кор меандохт — ва аудит онро ба ширкати B менавишт.
    """
    company_a, owner_a, _ma = make_company(name="Exec A LLC", slug="exec-a-llc")
    company_b, owner_b, _mb = make_company(name="Exec B LLC", slug="exec-b-llc")
    project_b, _building, _buyers = _announcement_site(company_b, make_user, code="XB")

    plan = (
        auth_client(owner_b, company_b)
        .post(
            BULK_PLAN_URL,
            {"template_code": ANNOUNCEMENT_CODE, "project": str(project_b.pk)},
            format="json",
        )
        .json()
    )

    stolen = auth_client(owner_a, company_a).post(
        BULK_EXECUTE_URL,
        {"plan_id": plan["plan_id"]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="stolen-key",
    )

    assert stolen.status_code == 404, stolen.content
    assert Notification.all_objects.filter(company=company_b).count() == 0


def test_execute_without_an_idempotency_key_is_refused(make_company, make_user, auth_client):
    """Аз ҳама амали бебозгашт — калид ҲАТМИСТ.

    Дукарата пахши тугма, retry-и мизоҷ ва reload-и саҳифа ҳама воқеӣ
    мебошанд. ``services_bulk._claim`` такрорро дар база мебандад, вале калиди
    HTTP кафолат медиҳад, ки мизоҷ ҳеҷ гоҳ ду ҷавоби гуногун набинад.
    """
    company, owner, _m = make_company(name="NoKey LLC", slug="nokey-llc")
    project, _building, _buyers = _announcement_site(company, make_user, code="NK")
    client = auth_client(owner, company)
    plan = client.post(
        BULK_PLAN_URL,
        {"template_code": ANNOUNCEMENT_CODE, "project": str(project.pk)},
        format="json",
    ).json()

    response = client.post(BULK_EXECUTE_URL, {"plan_id": plan["plan_id"]}, format="json")

    assert response.status_code == 400, response.content
    assert _bulk_error(response)["code"] == "idempotency_key_missing"
    assert Notification.all_objects.filter(company=company).count() == 0


def test_the_same_execute_call_twice_creates_no_second_batch(make_company, make_user, auth_client):
    """Такрор ХАТО намедиҳад ва сатри дуюм намесозад — ҳарду ҳимоя якҷоя."""
    company, owner, _m = make_company(name="Twice LLC", slug="twice-llc")
    project, _building, _buyers = _announcement_site(company, make_user, code="TW")
    client = auth_client(owner, company)
    plan = client.post(
        BULK_PLAN_URL,
        {"template_code": ANNOUNCEMENT_CODE, "project": str(project.pk)},
        format="json",
    ).json()

    first = client.post(
        BULK_EXECUTE_URL,
        {"plan_id": plan["plan_id"]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="twice-key",
    )
    second = client.post(
        BULK_EXECUTE_URL,
        {"plan_id": plan["plan_id"]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="twice-key",
    )

    assert first.status_code == 200, first.content
    assert second.status_code == 200, second.content
    assert first.json() == second.json()
    assert Notification.all_objects.filter(company=company).count() == 2


def test_the_api_refuses_a_transactional_template_for_an_announcement(
    make_company, make_user, auth_client
):
    """Қоидаи «ҳеҷ marketing ба opted-out» аз қабати HTTP низ убур намешавад."""
    company, owner, _m = make_company(name="ApiCat LLC", slug="apicat-llc")
    project, _building, _buyers = _announcement_site(company, make_user, code="AC")

    response = auth_client(owner, company).post(
        BULK_PLAN_URL,
        {"template_code": TRANSACTIONAL_CODE, "project": str(project.pk)},
        format="json",
    )

    assert response.status_code == 400, response.content
    assert _bulk_error(response)["details"]["expected_category"] == TemplateCategory.MARKETING


def test_the_api_rejects_an_unknown_role_value(make_company, make_user, auth_client):
    """Ҳамон қоидаи «қимати номаълумро рад кун» дар сарҳади HTTP."""
    company, owner, _m = make_company(name="ApiRole LLC", slug="apirole-llc")
    project, _building, _buyers = _announcement_site(company, make_user, code="AR")

    response = auth_client(owner, company).post(
        BULK_PLAN_URL,
        {
            "template_code": ANNOUNCEMENT_CODE,
            "project": str(project.pk),
            "roles": ["bayer"],
        },
        format="json",
    )

    assert response.status_code == 400, response.content
    assert _bulk_error(response)["details"]["field"] == "roles"


def test_the_api_refuses_a_plan_without_a_scope(make_company, auth_client):
    """Дархости бе доира = «ба ҳамаи харидорони ширкат» — 400, на 200."""
    company, owner, _m = make_company(name="ApiScope LLC", slug="apiscope-llc")

    response = auth_client(owner, company).post(
        BULK_PLAN_URL, {"template_code": ANNOUNCEMENT_CODE}, format="json"
    )

    assert response.status_code == 400, response.content


def test_a_member_without_send_bulk_cannot_reach_either_endpoint(
    make_company, make_user, auth_client
):
    """``message.send_bulk`` сатҳи ``high`` дорад ва коди ҶУДО аст.

    ``message.send`` («як паём ба як гиранда») кофӣ НЕСТ: оқибати хатои
    партиявӣ тамоман дигар аст.
    """
    from apps.permissions.services import assign_role, create_default_scope

    company, _owner, _m = make_company(name="NoPerm LLC", slug="noperm-llc")
    project, _building, _buyers = _announcement_site(company, make_user, code="NM")
    contractor = make_user(email="contractor@example.com")
    membership = Membership.objects.create(
        company=company, user=contractor, status=Membership.Status.ACTIVE
    )
    assign_role(membership, "contractor")
    create_default_scope(membership, "company")
    client = auth_client(contractor, company)

    planned = client.post(
        BULK_PLAN_URL,
        {"template_code": ANNOUNCEMENT_CODE, "project": str(project.pk)},
        format="json",
    )
    executed = client.post(
        BULK_EXECUTE_URL,
        {"plan_id": "whatever"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="denied-key",
    )

    assert planned.status_code == 403, planned.content
    assert _bulk_error(planned)["details"]["required_permission"] == "message.send_bulk"
    assert executed.status_code == 403, executed.content
