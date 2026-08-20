"""Забони МАКТУБ — ҳамон забоне, ки гиранда интихоб кардааст.

*** КАМБУДИИ ЗИНДАЕ, КИ ИН ФАЙЛ МЕБАНДАД ***

Реестри қолаб (``apps/notifications/templates.py``) нӯҳ қолаб дошт ва ҳар нӯҳ
АЙНАН як матн — тоҷикӣ. ``render_email`` ҳатто параметри забон надошт. Дар
натиҷа сарҳади HTTP ва сарҳади ПОЧТА ду ҷавоби гуногун медоданд:

    корбар: preferred_language = "en"
    GET /crm/meta/enums/            -> "new": "New"          (дуруст)
    мактуби тасдиқи почта           -> «тасдиқи почтаи электронӣ» (ГАЛАТ)

Барои корбари англисӣ ин нофаҳмии хурд буд; барои муштарии русзабони ширкати
русзабон — мактуби умуман нахондашаванда.

*** ҶОНИ ИН МАҶМӮА ***

Ду тест: ``test_a_russian_recipient_gets_a_russian_email`` ва
``test_an_english_recipient_gets_an_english_email``. Онҳо аз худи қабати
ТАҲВИЛ мегузаранд (``services_delivery.deliver``), на аз ``render_email``.
Фарқ ҳалкунанда аст: ``render_email(code, {}, locale="ru")`` метавонад бо
занҷири комилан вайрон ҳам сабз шавад — кофист, ки касе локалро ба он
ФИРИСТАД. Маҳз ҳамин ҳалқа канда буд.

Тестҳои боқимонда зинаҳои ҷудогонаи занҷиранд: занҷир маҳз он ҷо мешиканад, ки
як зина хомӯшона зинаи болоиро мепӯшонад.

*** ЧАРО ``EMAIL_BACKEND`` ИВАЗ МЕШАВАД ***

``locmem``-и тестӣ дар ``apps/notifications/channels.py`` ҳамчун НАМОИШӢ
шинохта мешавад ва сатри ``skipped_demo`` мегирад — на ``sent``, яъне ҳеҷ
мактуб сохта намешуд ва тест бе ягон assert сабз мешуд. Ҳамон намунаи
``test_notifications_delivery_wiring`` такрор мешавад: backend-и
ғайринамоишӣ + ``send_mail``-и ``monkeypatch``-шуда. Ба шабака ҳеҷ дархост
намеравад.
"""

from __future__ import annotations

import pytest
from django.test import override_settings

from apps.accounts.models import User
from apps.common.locale import DEFAULT_LOCALE, LOCALES, locale_for_recipient
from apps.companies.models import Company
from apps.notifications import services, services_bulk
from apps.notifications import services_delivery as delivery
from apps.notifications.models import DeliveryAttempt
from apps.notifications.templates import (
    KNOWN_TEMPLATES,
    TEMPLATE_FALLBACK_LOCALE,
    TEMPLATE_LOCALES,
    TEMPLATE_REGISTRY,
    UNSUBSCRIBE_CONTEXT_KEY,
    UNSUBSCRIBE_FOOTERS,
    EmailTemplate,
    MessageTemplate,
    TemplateCategory,
    TemplateDefinition,
    TemplateText,
    render_email,
)

pytestmark = pytest.mark.django_db

#: Backend-и ҒАЙРИНАМОИШӢ — ниг. docstring-и модул.
REAL_SMTP = "django.core.mail.backends.smtp.EmailBackend"

#: Рӯйдоди кории оддӣ — ҳамон навъе, ки ``services_gate`` иҷозат медиҳад.
WORK_EVENT = "construction.task.assigned"


@pytest.fixture
def outbox(monkeypatch):
    """``send_mail``-и иваз кардашуда — рӯйхати мактубҳои «фиристодашуда»."""
    letters: list[tuple] = []

    def _capture(subject, body, from_email, recipients, **kwargs):
        letters.append((subject, body, tuple(recipients)))
        return 1

    monkeypatch.setattr("django.core.mail.send_mail", _capture)
    return letters


def _set_language(user: User, value: str) -> None:
    """Забони корбарро МУСТАҚИМ дар база мегузорад.

    ``update()`` истифода мешавад, на ``save()``: ``preferred_language``
    ``NOT NULL`` бо пешфарзи ``tg`` аст ва ``full_clean`` сатри ХОЛИРО рад
    мекунад. Вале маҳз сатри холӣ ҳолати ВОҚЕИИ маълумоти муҳоҷиратшуда аст
    (ниг. зинаи 3-и ``resolve_locale``), ва зинаи «ширкат» бе он умуман
    санҷида намешавад.
    """
    User.objects.filter(pk=user.pk).update(preferred_language=value)
    user.refresh_from_db(fields=["preferred_language"])


def _set_company_language(company: Company, value: str) -> None:
    Company.objects.filter(pk=company.pk).update(default_language=value)
    company.refresh_from_db(fields=["default_language"])


def _deliver_templated(company, user, code: str, *, context: dict | None = None):
    """Огоҳиномаи ҚОЛАБӢ месозад ва ЯК кӯшиши таҳвили почта мекунад.

    ``deliver()`` мустақим даъват мешавад, на аз ``on_commit``: ин ҷо савол на
    «оё task партофта мешуд», балки «худи мактуб бо кадом забон сохта шуд».
    Роҳи навбат дар ``test_notifications_delivery_wiring`` санҷида мешавад ва
    такрори он ин ҷо танҳо сабаби нокомии дуюмро меовард.
    """
    notification = services.notify(
        company=company,
        recipient=user,
        type=WORK_EVENT,
        title="—",
        body="—",
        data={"template_code": code, "template_context": context or {}},
        deliver=False,
    )
    return delivery.deliver(notification, "email")


# =============================================================================
# 1. Ҷони маҷмӯа: гирандаи ru ва гирандаи en аз ҚАБАТИ ТАҲВИЛ
# =============================================================================
@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_russian_recipient_gets_a_russian_email(make_company, outbox):
    """Корбари ``ru`` мактуби РУСӢ мегирад — на тоҷикӣ.

    Assert маҳз ба МАТН аст, на ба даъвати ``render_email``: даъвати дуруст бо
    локали нодуруст ҳамон камбудиро медод.
    """
    company, owner, _m = make_company(name="Ру ЛЛС", slug="ru-llc")
    _set_language(owner, "ru")

    row = _deliver_templated(company, owner, EmailTemplate.PAYMENT_RECEIVED)

    assert row.status == DeliveryAttempt.Status.SENT
    subject, body, _to = outbox[0]
    assert subject == "BuildHub — платёж получен"
    assert "Здравствуйте!" in body
    assert "Салом" not in body


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_an_english_recipient_gets_an_english_email(make_company, outbox):
    """Корбари ``en`` мактуби АНГЛИСӢ мегирад — маҳз ҳамон ҳолати стенди зинда."""
    company, owner, _m = make_company(name="En LLC", slug="en-llc")
    _set_language(owner, "en")

    _deliver_templated(
        company,
        owner,
        EmailTemplate.VERIFY_EMAIL,
        context={"recipient_name": "John", "code": "123456", "expires_in_minutes": 15},
    )

    subject, body, _to = outbox[0]
    assert subject == "BuildHub — confirm your email address"
    assert body.startswith("Hello John,")
    assert "Confirmation code: 123456" in body


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_recipient_without_a_language_falls_back_to_the_company(make_company, outbox):
    """Зинаи 2: корбар хомӯш аст -> забони ШИРКАТ.

    Ин зина маҳз он ҷост, ки маълумоти муҳоҷиратшуда меафтад: то Phase 11
    ``preferred_language`` метавонист холӣ монад.
    """
    company, owner, _m = make_company(name="Тихая LLC", slug="quiet-llc")
    _set_language(owner, "")
    _set_company_language(company, "ru")

    _deliver_templated(company, owner, EmailTemplate.PAYMENT_RECEIVED)

    subject, _body, _to = outbox[0]
    assert subject == "BuildHub — платёж получен"


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_silent_company_falls_back_to_tajik(make_company, outbox):
    """Зинаи 3: ҳам корбар, ҳам ширкат хомӯш -> забони ДАВЛАТӢ."""
    company, owner, _m = make_company(name="Хомӯш ҶДММ", slug="silent-llc")
    _set_language(owner, "")
    _set_company_language(company, "")

    _deliver_templated(company, owner, EmailTemplate.PAYMENT_RECEIVED)

    subject, body, _to = outbox[0]
    assert subject == "BuildHub — пардохт қабул шуд"
    assert "Салом!" in body


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_plain_domain_notification_keeps_its_own_text(make_company, outbox):
    """РЕГРЕССИЯ: огоҳиномаи БЕ қолаб ҳамон ``title``/``body``-и худро мебарад.

    Огоҳиномаи домен (``construction.task.assigned``) ҳеҷ калиди тарҷума
    надорад — матни он аллакай дар вақти ``notify()`` сохта шудааст. Агар
    қабати нав кӯшиш мекард онро ҳам «тарҷума» кунад, ягона натиҷаи имконпазир
    матни вайрон ё қолаби эҳтиётии бегона мебуд.
    """
    company, owner, _m = make_company(name="Regress LLC", slug="regress-llc")
    _set_language(owner, "ru")

    notification = services.notify(
        company=company,
        recipient=owner,
        type=WORK_EVENT,
        title="Вазифаи нав ба шумо таъин шуд",
        body="Тафсилот дар кабинет.",
        deliver=False,
    )
    row = delivery.deliver(notification, "email")

    assert row.status == DeliveryAttempt.Status.SENT
    subject, body, _to = outbox[0]
    assert subject == "Вазифаи нав ба шумо таъин шуд"
    assert body == "Тафсилот дар кабинет."


# =============================================================================
# 2. Занҷири ``locale_for_recipient`` — ҳар зина ҶУДО
# =============================================================================
class _Holder:
    """Ҳомили як майдон — ҳамон намунаи ``_User``/``_Company``-и
    ``test_locale_resolution``.

    Объекти воқеии модел ин ҷо лозим нест ва зараровар мебуд: он базаро,
    tenant-ро ва ``full_clean``-ро меовард ва тест ба ҷои ТАРТИБи занҷир
    ҳамон қабатҳоро месанҷид.
    """

    def __init__(self, field: str, value):
        setattr(self, field, value)


def _user(value):
    return _Holder("preferred_language", value)


def _company(value):
    return _Holder("default_language", value)


def test_step_1_the_user_wins_over_every_card():
    """Интихоби ШАХСИИ соҳиби ҳисоб аз тахмини корманд боло меистад."""
    assert (
        locale_for_recipient(
            user=_user("en"),
            customer=_user("ru"),
            contact=_user("tg"),
            company=_company("ru"),
        )
        == "en"
    )


def test_step_2_the_customer_profile():
    assert locale_for_recipient(customer=_user("ru"), company=_company("tg")) == "ru"


def test_step_3_the_crm_contact():
    assert locale_for_recipient(contact=_user("en"), company=_company("tg")) == "en"


def test_step_4_the_company():
    assert locale_for_recipient(user=_user(""), company=_company("ru")) == "ru"


def test_step_5_the_default():
    assert locale_for_recipient() == DEFAULT_LOCALE
    assert locale_for_recipient(user=_user(None), company=_company("")) == DEFAULT_LOCALE


@pytest.mark.parametrize("value", ["klingon", "zz", "de", "*", "", "  ", None, 42])
def test_a_broken_recipient_language_never_raises(value):
    """Қимати ганда ба зинаи навбатӣ мегузарад — мактуб набояд ГУМ шавад."""
    assert locale_for_recipient(user=_user(value), company=_company("ru")) == "ru"
    assert locale_for_recipient(user=_user(value)) == DEFAULT_LOCALE


def test_the_http_resolver_is_not_reused_for_delivery():
    """``resolve_locale`` ва ``locale_for_recipient`` ду функсияи ҶУДОанд.

    Онҳо ду сарҳади гуногунро хидмат мекунанд ва занҷири онҳо як нест: зинаи
    ``?locale=`` дар worker маънои надорад ва хатарнок аст — параметри URL-и
    як корманд забони мактуби корбари ДИГАРро муайян мекард.
    """
    from apps.common import locale as common_locale

    assert common_locale.locale_for_recipient is not common_locale.resolve_locale
    # ``?locale=`` ба ин ҷо НАМЕРАСАД: аргументи ``request`` умуман нест.
    assert "request" not in locale_for_recipient.__code__.co_varnames


# =============================================================================
# 3. Паритети реестр — ҳар нӯҳ қолаб дар ҳар се забон
# =============================================================================
def test_every_template_speaks_every_product_language():
    """Ҳар қолаб барои ҲАР забони маҳсулот матни ҶУДО дорад.

    Муқоисаи ``!=`` ҳатмист: луғати «пур»-и бо нусхаи тоҷикӣ пуркардашуда ҳамаи
    санҷишҳои мавҷудиятро мегузаронд ва гирандаи русро ҳамоно бе тарҷума
    мемонд. Маҳз ҳамин доми аслии ин вазифа аст.
    """
    assert len(TEMPLATE_REGISTRY) == 9
    for code, definition in TEMPLATE_REGISTRY.items():
        subjects = set()
        for locale in TEMPLATE_LOCALES:
            text = definition.texts.get(locale)
            assert text is not None, f"{code}: тарҷумаи «{locale}» нест"
            assert text.subject.strip(), f"{code}/{locale}: мавзӯи холӣ"
            assert text.body.strip(), f"{code}/{locale}: матни холӣ"
            subjects.add(text.subject)
        assert len(subjects) == len(TEMPLATE_LOCALES), f"{code}: мавзӯъҳо такрор шудаанд"


def test_the_template_locales_track_the_product_locales():
    """Забони нави маҳсулот бе мактуби худ маънои надорад."""
    assert TEMPLATE_LOCALES == LOCALES
    assert TEMPLATE_FALLBACK_LOCALE == DEFAULT_LOCALE


def test_the_django_language_setting_tracks_the_product_locales():
    """``settings.LANGUAGES`` ҳамон се забони ``LOCALES``-ро мешуморад.

    *** ЧАРО ИН ТЕСТ ЛОЗИМ АСТ, АГАР ТАНЗИМОТ ҲОЗИР ХОНДА НАМЕШАВАД ***

    ``LANGUAGES``-ро танҳо ``LocaleMiddleware`` ва ``django.views.i18n.
    set_language`` мехонанд, ва ҳарду дар BuildHub НЕСТанд — матни маҳсулот дар
    ҷадвалҳои маълумот зиндагӣ мекунад, на дар ``.po``. То ин мавҷ рӯйхат ду
    забон дошт (``tg``, ``ru``), дар ҳоле ки маҳсулот се дорад.

    Маҳз бинобар БЕЗАРАР буданаш ин доми хомӯш буд: рӯзе, ки касе
    ``LocaleMiddleware``-ро васл мекунад, забони ``en`` бе ҳеҷ хато ва бе ҳеҷ
    log рад мешуд ва сабабро дар ``config/settings/base.py`` ҳеҷ кас
    намеҷуст. Танзимот бо ``LOCALES`` ҳамоҳанг карда шуд, ва ин тест ҳамон
    ҳамоҳангиро нигоҳ медорад — вагарна ислоҳ то забони ЧОРУМ зинда мемонд ва
    боз ҳамон ҷо мешикаст.

    Паритет дар ТЕСТ баста мешавад, на бо ``import``-и ``LOCALES`` дар
    ``settings``: ``settings`` пеш аз реестри аппҳо иҷро мегардад ва вобаста
    кардани он ба модули ``apps.*`` як ``import``-и ояндаи ``django.db`` дар
    ҳамон модулро ба шикастани тамоми танзимот табдил медод.
    """
    from django.conf import settings

    assert tuple(code for code, _label in settings.LANGUAGES) == LOCALES
    assert settings.LANGUAGE_CODE == DEFAULT_LOCALE
    # Номи ҳар забон бо ХУДИ ҳамон забон — рӯйхати интихоб ҳамеша барои касе
    # намоиш дода мешавад, ки забони ҷориро НАМЕФАҲМАД.
    assert dict(settings.LANGUAGES) == {"tg": "Тоҷикӣ", "ru": "Русский", "en": "English"}


def test_every_template_renders_in_every_language_without_a_raw_key():
    """``{...}``-и render-нашуда ҳеҷ гоҳ ба гиранда намеравад."""
    for code in KNOWN_TEMPLATES:
        for locale in LOCALES:
            subject, body = render_email(code, {}, locale=locale)
            assert subject and body
            assert "{" not in subject and "{" not in body


def test_the_unsubscribe_footer_is_translated_too():
    """Ягона ҷумлаи ҲУҚУҚИИ мактуб низ забони гирандаро мегирад.

    Дастуре, ки гиранда намефаҳмад, аз набудани дастур фарқ надорад — ва маҳз
    ҳамон талаберо вайрон мекунад, ки поён барои он гузошта шудааст.
    """
    assert set(UNSUBSCRIBE_FOOTERS) == set(LOCALES)
    context = {UNSUBSCRIBE_CONTEXT_KEY: "https://buildhub.tj/u/tok"}
    _s, ru_body = render_email(MessageTemplate.PORTAL_ANNOUNCEMENT, context, locale="ru")
    _s, en_body = render_email(MessageTemplate.PORTAL_ANNOUNCEMENT, context, locale="en")
    assert "отпишитесь" in ru_body
    assert "https://buildhub.tj/u/tok" in ru_body
    assert "unsubscribe here" in en_body
    assert "обунаро бекор кунед" not in en_body


# =============================================================================
# 4. Тарҷумаи КАМБУД — ``tg``, на калиди хом ва на хато
# =============================================================================
def test_a_missing_translation_falls_back_to_tajik():
    """Забони бе тарҷума матни ЗАХИРАро мегирад, на ``KeyError``.

    Реестр аз рӯи сохт нопурра шуда наметавонад (``_template`` ҳар се забонро
    ТАЛАБ мекунад), вале ``LOCALES`` метавонад забони чорум гирад ва тарҷума
    баъдтар ояд. Дар он лаҳза мактуб бояд равад.
    """
    partial = TemplateDefinition(
        code="partial",
        texts={"tg": TemplateText("Мавзӯи тоҷикӣ", "Матни тоҷикӣ")},
        channels=("email",),
        category=TemplateCategory.TRANSACTIONAL,
    )
    assert partial.text_for("ru").subject == "Мавзӯи тоҷикӣ"
    assert partial.text_for("uz").subject == "Мавзӯи тоҷикӣ"
    assert partial.text_for(None).subject == "Мавзӯи тоҷикӣ"


def test_a_missing_translation_never_leaks_a_raw_key(monkeypatch):
    """Дар роҳи ПУРРА низ калиди хом ба мактуб намеравад."""
    partial = TemplateDefinition(
        code=EmailTemplate.PAYMENT_RECEIVED,
        texts={"tg": TemplateText("BuildHub — пардохт", "Салом!\n\nПардохт қабул шуд.")},
        channels=("email",),
        category=TemplateCategory.TRANSACTIONAL,
    )
    monkeypatch.setitem(TEMPLATE_REGISTRY, EmailTemplate.PAYMENT_RECEIVED, partial)

    subject, body = render_email(EmailTemplate.PAYMENT_RECEIVED, {}, locale="ru")

    assert subject == "BuildHub — пардохт"
    assert "{" not in body and "}" not in body
    assert EmailTemplate.PAYMENT_RECEIVED not in subject


def test_an_unknown_template_falls_back_in_the_requested_language():
    """Коди ношинос низ бо забони ГИРАНДА ҷавоб медиҳад.

    Маҳз ин ҳолат ҳолатест, ки дар он мо матни аслиро надорем — гузоштани сатри
    тоҷикӣ ба гирандаи англисӣ ду камбудиро дар як мактуб ҷамъ мекард.
    """
    ru_subject, ru_body = render_email("no-such-template", {}, locale="ru")
    en_subject, en_body = render_email("no-such-template", {}, locale="en")
    tg_subject, _tg_body = render_email("no-such-template", {})

    assert ru_subject == "BuildHub — уведомление"
    assert en_subject == "BuildHub — notification"
    assert tg_subject == "BuildHub — огоҳинома"
    assert "{" not in ru_body and "{" not in en_body


def test_the_default_stays_tajik_for_every_existing_caller():
    """РЕГРЕССИЯ: даъвати БЕ ``locale`` ҳамон матни пештараро медиҳад.

    Даъваткунандагони ``apps/subscriptions`` дар ин мавҷ даст нахӯрданд ва
    набояд бишикананд — забони онҳо баъдтар васл мешавад.
    """
    for code in KNOWN_TEMPLATES:
        assert render_email(code, {}) == render_email(code, {}, locale=DEFAULT_LOCALE)


# =============================================================================
# 5. Партия: ҲАР гиранда бо забони ХУДАШ
# =============================================================================
def test_a_bulk_batch_renders_each_recipient_in_their_own_language(make_company, make_user):
    """Як партия — се забон.

    То ин мавҷ ``_create_rows`` матнро ЯК бор барои тамоми партия render
    мекард. Барои ҳазор харидори ЯК ширкат ин маънои онро дошт, ки забони
    аввалин (ҳамеша ``tg``) ба ``Notification.title``-и ҲАМА менишинад — яъне
    ҳатто сатри кабинет низ тарҷума намешуд, на танҳо мактуб.
    """
    company, owner, _m = make_company(name="Mix LLC", slug="mix-llc")
    _set_language(owner, "tg")
    ru_user = make_user(email="ru.buyer@example.com")
    en_user = make_user(email="en.buyer@example.com")
    _set_language(ru_user, "ru")
    _set_language(en_user, "en")

    template = TEMPLATE_REGISTRY[MessageTemplate.PORTAL_ANNOUNCEMENT]
    targets = [
        services_bulk._Target(user_id=str(user.pk), email=user.email, consent=True)
        for user in (owner, ru_user, en_user)
    ]
    plan = services_bulk.BulkPlan(
        plan_id="11111111-1111-1111-1111-111111111111",
        company_id=str(company.pk),
        template_code=template.code,
        notification_type=services_bulk.notification_type_for(template.code),
        total=len(targets),
        allowed=len(targets),
        blocked_by_consent=0,
        blocked_by_preference=0,
        deferred=0,
        targets=tuple(targets),
    )

    created, _duplicates = services_bulk._create_rows(
        plan=plan, company=company, template=template, targets=targets
    )

    assert created == 3
    from apps.notifications.models import Notification

    titles = {
        str(row.recipient_id): row.title
        for row in Notification.objects.filter(company=company, type=plan.notification_type)
    }
    assert titles[str(owner.pk)] == "BuildHub — хабари нав дар бораи лоиҳаи шумо"
    assert titles[str(ru_user.pk)] == "BuildHub — новости по вашему объекту"
    assert titles[str(en_user.pk)] == "BuildHub — an update about your project"
