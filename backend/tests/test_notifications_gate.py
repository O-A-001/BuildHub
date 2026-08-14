"""Дарвозаи ЯГОНАИ фиристодан — канал, соатҳои хомӯшӣ, минтақаи вақт.

Ҳар тест маҳз ЯК қоидаи ``apps/notifications/services_gate.py``-ро мебандад.
Тестҳои 3 ва 4 муҳимтаринанд: онҳо ду хатои классикиро мепӯшонанд, ки
хомӯшона мегузаранд ва танҳо дар истеҳсол пайдо мешаванд — тирезаи аз нимишаб
гузаранда ва минтақаи вақти сервер ба ҷои минтақаи ширкат.
"""

from __future__ import annotations

import datetime as dt

import pytest

from apps.notifications.models import Notification, NotificationPreference
from apps.notifications.services import DEDUPE_FIELD, DEDUPE_FIELD_ALIAS, dedupe_exists
from apps.notifications.services_gate import (
    Channel,
    DeliveryReason,
    NotificationCategory,
    decision_for,
    default_preference,
    in_quiet_window,
    is_allowed,
    resolve_channels,
)

pytestmark = pytest.mark.django_db

EVENT = "document.approved"

#: Лаҳзаи собит дар UTC — ҳамаи тестҳои вақт аз ҳамин ҷо ҳисоб мешаванд, то
#: натиҷа аз соати воқеии иҷрои CI вобаста набошад.
UTC_NOON = dt.datetime(2026, 8, 14, 12, 0, tzinfo=dt.UTC)


def _set_timezone(company, name: str):
    company.timezone = name
    company.save(update_fields=["timezone", "updated_at"])
    return company


def _preference(company, user, **kwargs) -> NotificationPreference:
    defaults = {"event_type": EVENT}
    defaults.update(kwargs)
    return NotificationPreference.objects.create(user=user, company=company, **defaults)


def _at(company_tz: str, hour: int, minute: int = 0) -> dt.datetime:
    """Лаҳзаи UTC, ки дар минтақаи ``company_tz`` маҳз соати ``hour`` мешавад."""
    from zoneinfo import ZoneInfo

    zone = ZoneInfo(company_tz)
    local = dt.datetime(2026, 8, 14, hour, minute, tzinfo=zone)
    return local.astimezone(dt.UTC)


# =============================================================================
# 1. Канали хомӯш ва набудани танзимот
# =============================================================================
def test_disabled_channel_is_reported_with_a_stable_reason(make_company):
    company, owner, _membership = make_company()
    _preference(company, owner, email_enabled=False)

    decisions = resolve_channels(
        company=company, recipient=owner, notification_type=EVENT, moment=UTC_NOON
    )
    email = decision_for(decisions, Channel.EMAIL)

    assert email is not None
    assert email.allowed is False
    assert email.reason == DeliveryReason.CHANNEL_DISABLED
    # Канали хомӯш РАДДИ ҚАТЪӢ аст, на таъхир: `defer_until` бояд холӣ бошад,
    # вагарна навбат паёмро баъдтар ҳамоно мефиристод.
    assert email.defer_until is None
    # Хомӯш кардани як канал ба каналҳои дигар даст намерасонад.
    assert is_allowed(decisions, Channel.IN_APP) is True


def test_missing_preference_row_does_not_block_and_does_not_crash(make_company):
    """Набудани сатр = пешфарзи ХУДИ модел, на садама ва на «ҳама баста».

    ЭЗОҲ дар бораи ``sms``: пешфарзи модел ``sms_enabled=False`` аст ва
    дарвоза маҳз ҳаминро такрор мекунад (``default_preference``). Ин ҚАСДАН
    аз «ҳама фаъол» фарқ мекунад: SMS ҳанӯз васл нашудааст ва пешфарзи
    «фаъол» рӯзи васл шудани провайдер ҳамаи корбарони бе сатри танзимотро
    якбора ба гирандаи SMS табдил медод — бе ягон розигӣ.
    """
    company, owner, _membership = make_company()
    assert not NotificationPreference.objects.filter(user=owner).exists()

    decisions = resolve_channels(
        company=company, recipient=owner, notification_type=EVENT, moment=UTC_NOON
    )

    assert is_allowed(decisions, Channel.IN_APP) is True
    assert is_allowed(decisions, Channel.EMAIL) is True
    assert is_allowed(decisions, Channel.SMS) is default_preference().sms
    sms = decision_for(decisions, Channel.SMS)
    assert sms is not None and sms.reason == DeliveryReason.CHANNEL_DISABLED


# =============================================================================
# 2. Соатҳои хомӯшӣ: `in_app` мегузарад, `email` ба таъхир меафтад
# =============================================================================
def test_quiet_hours_defer_email_and_let_in_app_through(make_company):
    company, owner, _membership = make_company()
    _set_timezone(company, "Asia/Dushanbe")
    _preference(
        company,
        owner,
        quiet_hours_start=dt.time(22, 0),
        quiet_hours_end=dt.time(23, 30),
    )
    inside = _at("Asia/Dushanbe", 22, 30)

    decisions = resolve_channels(
        company=company, recipient=owner, notification_type=EVENT, moment=inside
    )
    email = decision_for(decisions, Channel.EMAIL)
    in_app = decision_for(decisions, Channel.IN_APP)

    assert in_app is not None and in_app.allowed is True
    assert email is not None
    assert email.allowed is False
    assert email.reason == DeliveryReason.QUIET_HOURS
    # ТАЪХИР, на партофтан: лаҳзаи бозкушоӣ бояд маҳз охири тиреза бошад.
    assert email.defer_until == _at("Asia/Dushanbe", 23, 30)


def test_outside_quiet_hours_everything_passes(make_company):
    company, owner, _membership = make_company()
    _set_timezone(company, "Asia/Dushanbe")
    _preference(company, owner, quiet_hours_start=dt.time(22, 0), quiet_hours_end=dt.time(23, 30))

    decisions = resolve_channels(
        company=company,
        recipient=owner,
        notification_type=EVENT,
        moment=_at("Asia/Dushanbe", 10),
    )
    assert is_allowed(decisions, Channel.EMAIL) is True


# =============================================================================
# 3. Тирезаи аз НИМИШАБ гузаранда (22:00–07:00) — хатои классикӣ
# =============================================================================
@pytest.mark.parametrize(
    ("hour", "expected_inside"),
    [
        (23, True),  # пеш аз нимишаб — дохили тиреза
        (3, True),  # пас аз нимишаб — ҲАМОН тиреза
        (12, False),  # рӯз — берун
        (22, True),  # худи оғоз дохил аст (фосилаи нимкушода)
        (7, False),  # худи анҷом БЕРУН аст (фосилаи нимкушода)
    ],
)
def test_overnight_window_membership(hour: int, expected_inside: bool):
    """``in_quiet_window`` барои ``start > end`` — тоза, бе база."""
    assert in_quiet_window(dt.time(hour, 0), dt.time(22, 0), dt.time(7, 0)) is expected_inside


@pytest.mark.parametrize(
    ("hour", "blocked", "defer_day"),
    [
        # Соати 23:00 — тиреза ПАГОҲ соати 07:00 баста мешавад. Ҳисоби
        # соддалавҳона «имрӯз 07:00» медод, яъне лаҳзаи ГУЗАШТА, ва паём
        # фавран мебаромад — тиреза бемаъно мешуд.
        (23, True, 15),
        # Соати 03:00 — ҲАМОН РӮЗ соати 07:00.
        (3, True, 14),
        # Нисфирӯзӣ — тиреза умуман кор намекунад.
        (12, False, None),
    ],
)
def test_overnight_quiet_window_defers_to_the_right_day(
    make_company, hour: int, blocked: bool, defer_day: int | None
):
    company, owner, _membership = make_company()
    _set_timezone(company, "Asia/Dushanbe")
    _preference(company, owner, quiet_hours_start=dt.time(22, 0), quiet_hours_end=dt.time(7, 0))

    decisions = resolve_channels(
        company=company,
        recipient=owner,
        notification_type=EVENT,
        moment=_at("Asia/Dushanbe", hour),
    )
    email = decision_for(decisions, Channel.EMAIL)
    assert email is not None
    assert email.allowed is not blocked
    # `in_app` ҳамеша мегузарад — он «занг намезанад».
    assert is_allowed(decisions, Channel.IN_APP) is True

    if not blocked:
        assert email.defer_until is None
        return
    assert email.reason == DeliveryReason.QUIET_HOURS
    assert email.defer_until is not None
    from zoneinfo import ZoneInfo

    local_defer = email.defer_until.astimezone(ZoneInfo("Asia/Dushanbe"))
    assert (local_defer.day, local_defer.hour) == (defer_day, 7)


def test_equal_start_and_end_is_no_window_not_a_24h_blackout():
    """``start == end`` набояд ба «ҳеҷ гоҳ нафирист» табдил ёбад."""
    assert in_quiet_window(dt.time(3, 0), dt.time(22, 0), dt.time(22, 0)) is False
    assert in_quiet_window(dt.time(22, 0), dt.time(22, 0), dt.time(22, 0)) is False


# =============================================================================
# 4. Минтақаи вақти ШИРКАТ, на минтақаи сервер
# =============================================================================
def test_company_timezone_decides_the_outcome(make_company):
    """Ду ширкат, ЯК лаҳза, натиҷаи ГУНОГУН.

    Ҳамон лаҳзаи UTC дар Душанбе (UTC+5) соати 01:00-и шаб аст, вале дар
    Лос-Анҷелес (UTC−7) соати 13:00-и рӯз. Бо минтақаи ГЛОБАЛИИ сервер ҳарду
    як ҷавоб мегирифтанд ва як ширкат паёми шабона мегирифт.
    """
    east, east_owner, _ = make_company(name="Шарқ", slug="east-tz")
    west, west_owner, _ = make_company(name="Ғарб", slug="west-tz")
    _set_timezone(east, "Asia/Dushanbe")
    _set_timezone(west, "America/Los_Angeles")
    window = {"quiet_hours_start": dt.time(22, 0), "quiet_hours_end": dt.time(7, 0)}
    _preference(east, east_owner, **window)
    _preference(west, west_owner, **window)

    moment = dt.datetime(2026, 8, 14, 20, 0, tzinfo=dt.UTC)  # Душанбе 01:00, LA 13:00

    east_decisions = resolve_channels(
        company=east, recipient=east_owner, notification_type=EVENT, moment=moment
    )
    west_decisions = resolve_channels(
        company=west, recipient=west_owner, notification_type=EVENT, moment=moment
    )

    assert is_allowed(east_decisions, Channel.EMAIL) is False  # шаби Душанбе
    assert is_allowed(west_decisions, Channel.EMAIL) is True  # рӯзи Лос-Анҷелес


# =============================================================================
# 5. Категорияи ҲАТМӢ аз соатҳои хомӯшӣ ва аз танзимот намегузарад
# =============================================================================
@pytest.mark.parametrize(
    "category",
    [
        NotificationCategory.SECURITY,
        NotificationCategory.AUTH,
        NotificationCategory.BILLING,
        NotificationCategory.LEGAL,
    ],
)
def test_mandatory_categories_ignore_quiet_hours_and_switches(make_company, category: str):
    company, owner, _membership = make_company()
    _set_timezone(company, "Asia/Dushanbe")
    # Ҳам канал хомӯш, ҳам мо дар дохили тирезаи шабона — бадтарин ҳолат.
    _preference(
        company,
        owner,
        email_enabled=False,
        sms_enabled=False,
        quiet_hours_start=dt.time(22, 0),
        quiet_hours_end=dt.time(7, 0),
    )

    decisions = resolve_channels(
        company=company,
        recipient=owner,
        notification_type=EVENT,
        category=category,
        moment=_at("Asia/Dushanbe", 3),
    )

    assert is_allowed(decisions, Channel.EMAIL) is True
    assert is_allowed(decisions, Channel.IN_APP) is True
    assert is_allowed(decisions, Channel.SMS) is True


def test_operational_category_is_not_mandatory(make_company):
    """Санҷиши баръакс: пешфарз набояд дарвозаро убур кунад."""
    company, owner, _membership = make_company()
    _preference(company, owner, email_enabled=False)

    decisions = resolve_channels(
        company=company,
        recipient=owner,
        notification_type=EVENT,
        category=NotificationCategory.OPERATIONAL,
        moment=UTC_NOON,
    )
    assert is_allowed(decisions, Channel.EMAIL) is False


# =============================================================================
# 6. Соатҳои хомӯшии ҲАМАГОНӢ (сатри `event_type="*"`)
# =============================================================================
def test_wildcard_row_supplies_quiet_hours_for_every_event(make_company):
    company, owner, _membership = make_company()
    _set_timezone(company, "Asia/Dushanbe")
    # Сатри рӯйдоди мушаххас соатҳои хомӯшӣ НАДОРАД…
    _preference(company, owner, event_type=EVENT)
    # …вале сатри ҳамагонӣ дорад.
    _preference(
        company,
        owner,
        event_type="*",
        quiet_hours_start=dt.time(22, 0),
        quiet_hours_end=dt.time(7, 0),
    )

    decisions = resolve_channels(
        company=company,
        recipient=owner,
        notification_type=EVENT,
        moment=_at("Asia/Dushanbe", 23),
    )
    assert is_allowed(decisions, Channel.EMAIL) is False
    assert is_allowed(decisions, Channel.IN_APP) is True


def test_wildcard_row_also_supplies_the_channel_switches(make_company):
    """Хомӯш кардани канал дар экрани танзимот бояд ВОҚЕАН кор кунад.

    Экрани `/settings/notifications` ҷои ЯГОНАи «танзимоти умумии ман» аст ва
    ҳар се парчами каналро маҳз ба сатри `*` менависад. Дар аввал дарвоза
    парчами каналро танҳо аз сатри рӯйдоди МУШАХХАС мехонд — яъне корбар
    почтаро хомӯш мекард, сатр сабт мешуд, ва почта ҳамоно мерафт.

    Ин маҳз ҳамон нуқси «танзимоти мурда» буд, ки тамоми ин фаза барои
    куштани он вуҷуд дорад — дар шакли нав. QA-и зинда онро ошкор кард.
    """
    company, owner, _membership = make_company()
    _preference(company, owner, event_type="*", email_enabled=False)

    decisions = resolve_channels(
        company=company, recipient=owner, notification_type=EVENT
    )
    assert is_allowed(decisions, Channel.EMAIL) is False
    assert is_allowed(decisions, Channel.IN_APP) is True


def test_event_row_overrides_the_wildcard_channel_switch(make_company):
    """Сатри рӯйдоди мушаххас аз сатри умумӣ бартарӣ дорад."""
    company, owner, _membership = make_company()
    _preference(company, owner, event_type="*", email_enabled=False)
    _preference(company, owner, event_type=EVENT, email_enabled=True)

    decisions = resolve_channels(
        company=company, recipient=owner, notification_type=EVENT
    )
    assert is_allowed(decisions, Channel.EMAIL) is True


# =============================================================================
# 7. Ягонагии калиди дедупликатсия — ҳар ду имло
# =============================================================================
def test_dedupe_lookup_matches_both_spellings(make_company):
    """Сатри мероси ``dedup_key`` ва сатри канонии ``dedupe_key`` — ҳарду.

    Ин маҳз ҳамон ҳолатест, ки дар база АЛЛАКАЙ вуҷуд дорад: вазифаҳои даврӣ
    бо ``dedup_key`` менависанд, модулҳои домен бо ``dedupe_key``. Агар филтр
    танҳо як имлоро бинад, ҳамон огоҳинома ду бор фиристода мешавад.
    """
    company, owner, _membership = make_company()
    Notification.objects.create(
        company=company,
        recipient=owner,
        type=EVENT,
        title="мерос",
        data={DEDUPE_FIELD_ALIAS: "key-legacy"},
    )
    Notification.objects.create(
        company=company,
        recipient=owner,
        type=EVENT,
        title="канонӣ",
        data={DEDUPE_FIELD: "key-canonical"},
    )
    queryset = Notification.objects.filter(company=company, recipient=owner, type=EVENT)

    assert dedupe_exists(queryset, "key-legacy") is True
    assert dedupe_exists(queryset, "key-canonical") is True
    assert dedupe_exists(queryset, "key-unknown") is False
    # Калиди холӣ ҳеҷ гоҳ «такрор» ҳисоб намешавад — вагарна огоҳиномаи БЕ
    # калид ҳамаи огоҳиномаҳои дигарро мебаст.
    assert dedupe_exists(queryset, "") is False


# =============================================================================
# 8. Муштарӣ ва корманд — ЯК мантиқ
# =============================================================================
def test_customer_wants_now_honours_the_email_switch(make_company):
    """``channel_email`` то Phase 14 умуман хонда намешуд."""
    from apps.crm.models import CRMContact
    from apps.portal import services_customer
    from apps.portal.models_customer import CustomerPreference
    from apps.portal.notifications import customer_wants

    company, owner, _membership = make_company()
    contact = CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name="Муштарӣ",
        email="gate-customer@example.com",
        primary_phone="+992900000111",
    )
    customer = services_customer.create_customer(company=company, contact=contact, actor=owner)
    CustomerPreference.objects.update_or_create(
        customer=customer,
        defaults={"company": company, "channel_in_app": True, "channel_email": False},
    )
    customer.refresh_from_db()

    assert customer_wants(customer, "portal.document_available", Channel.IN_APP) is True
    assert customer_wants(customer, "portal.document_available", Channel.EMAIL) is False
    # Даъвати кӯҳна (бе аргументи канал) ҳамон рафтори пештараро нигоҳ медорад.
    assert customer_wants(customer, "portal.document_available") is True
