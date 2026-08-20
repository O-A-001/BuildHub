"""Забони САРЛАВҲАИ мактуб барои рӯйдодҳои БЕ ҚОЛАБ.

*** КАМБУДИИ ЗИНДАЕ, КИ ИН ФАЙЛ МЕБАНДАД ***

``test_notifications_locale`` роҳи ҚОЛАБро мебандад (``data.template_code``
дошта бошад -> ``render_email(locale=...)``). Вале аксари огоҳиномаҳои маҳсулот
қолаб НАДОРАНД: домен ``notify(title=...)``-и тайёрро мефиристад ва
``_email_payload`` ҳамон сатрро ҳамчун **Subject** мегирифт. Ҳар ду реестри
манбаъ бошад ЯКзабонаанд:

* ``apps.subscriptions.notifications.EVENT_TITLES`` — 10 рӯйдоди ``saas.*``;
* ``apps.finance.notifications.EVENT_LABELS`` — 14 рӯйдоди ``finance.*``;
* ``apps.portal.notifications.EVENT_TITLES`` — 12 рӯйдоди ``portal.*``, ки ба
  ХАРИДОРи берунӣ мераванд — гирандаи ҳассостарин.

Дар Mailpit-и стенди зинда ин чунин дида шуд — ҲАМОН гиранда, ҲАМОН сония
(17:05:44), ду забон:

    Subject: «BuildHub — счёт BINV-2026-000028»   (қолаб, русӣ — дуруст)
    Subject: «Ҳисобномаи нав бароварда шуд»       (рӯйдод, тоҷикӣ — ГАЛАТ)

Ва дар 19:10 се мактуби дигар бо сарлавҳаи тоҷикӣ ба се гирандаи гуногун
рафтанд (``Ҳадди план пур шуд``, ``Ҳадди план ба 80% расид``,
``Мӯҳлати санҷишӣ ба охир расид``).

*** ЧАРО ASSERT БА МАТНИ МАКТУБ АСТ, НА БА ``title_for`` ***

``title_for("saas.limit_100", "ru")`` метавонад комилан дуруст бошад ва мактуб
ҳамоно тоҷикӣ равад — кофист, ки ``_email_payload`` онро даъват накунад. Маҳз
ҳамин ҳалқа канда буд, бинобар ин ҳар тести ҷони маҷмӯа аз худи
``services_delivery.deliver`` мегузарад ва сатри ВОҚЕИИ Subject-ро мебинад.
"""

from __future__ import annotations

import pytest
from django.test import override_settings

from apps.accounts.models import User
from apps.common.locale import DEFAULT_LOCALE, LOCALES
from apps.finance.notifications import EVENT_LABELS as FINANCE_EVENT_LABELS
from apps.notifications import services
from apps.notifications import services_delivery as delivery
from apps.notifications.event_titles import EVENT_TITLES_BY_LOCALE, title_for
from apps.notifications.models import DeliveryAttempt
from apps.portal.notifications import EVENT_TITLES as PORTAL_EVENT_TITLES
from apps.subscriptions.notifications import EVENT_TITLES as SAAS_EVENT_TITLES

pytestmark = pytest.mark.django_db

#: Backend-и ҒАЙРИНАМОИШӢ — вагарна канал ``skipped_demo`` мегирад ва ҳеҷ
#: мактуб сохта намешавад (ҳамон домаки ``test_notifications_locale``).
REAL_SMTP = "django.core.mail.backends.smtp.EmailBackend"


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
    User.objects.filter(pk=user.pk).update(preferred_language=value)
    user.refresh_from_db(fields=["preferred_language"])


def _deliver_event(company, user, event_type: str, baked_title: str):
    """Огоҳиномаи БЕ ҚОЛАБ месозад — маҳз он чи домен воқеан мефиристад."""
    notification = services.notify(
        company=company,
        recipient=user,
        type=event_type,
        title=baked_title,
        body="",
        data={},
        deliver=False,
    )
    return delivery.deliver(notification, "email")


# =============================================================================
# 1. Ҷони маҷмӯа: сарлавҳа ба забони ГИРАНДА меравад
# =============================================================================


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_russian_recipient_gets_a_russian_subject(make_company, outbox):
    """Маҳз ҳолати Mailpit: гирандаи ``ru``, сарлавҳаи тоҷикии сабтшуда."""
    company, owner, _m = make_company(name="Ру ЛЛС", slug="ru-subj")
    _set_language(owner, "ru")

    row = _deliver_event(company, owner, "saas.invoice_issued", "Ҳисобномаи нав бароварда шуд")

    assert row.status == DeliveryAttempt.Status.SENT
    subject, _body, _to = outbox[0]
    assert subject == "Выставлен новый счёт"
    assert "Ҳисобномаи" not in subject


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_an_english_recipient_gets_an_english_subject(make_company, outbox):
    company, owner, _m = make_company(name="En LLC", slug="en-subj")
    _set_language(owner, "en")

    row = _deliver_event(company, owner, "finance.invoice.approved", "Ҳисобнома тасдиқ шуд")

    assert row.status == DeliveryAttempt.Status.SENT
    subject, _body, _to = outbox[0]
    assert subject == "Invoice approved"


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_tajik_recipient_still_gets_the_tajik_subject(make_company, outbox):
    """Забони пешфарз НАШИКАСТААСТ — матн ҳамон аст, вале акнун аз реестр."""
    company, owner, _m = make_company(name="Тоҷик ҶДММ", slug="tg-subj")
    _set_language(owner, "tg")

    _deliver_event(company, owner, "saas.limit_100", "Ҳадди план пур шуд")

    subject, _body, _to = outbox[0]
    assert subject == "Ҳадди план пур шуд"


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_body_follows_the_subject_when_the_domain_sent_no_body(make_company, outbox):
    """Бадани холӣ сарлавҳаи ТАРҶУМАШУДАро мегирад, на сатри базаро.

    ``_email_payload`` бадани холиро бо сарлавҳа пур мекунад (мактуби тамоман
    холӣ дар як қатор мизоҷи почта умуман холӣ менамояд). Агар он ҷо сатри
    кӯҳна мемонд, гирандаи русзабон сарлавҳаи русӣ ва бадани тоҷикӣ мегирифт.
    """
    company, owner, _m = make_company(name="Ру Бадан", slug="ru-body")
    _set_language(owner, "ru")

    _deliver_event(company, owner, "saas.plan_changed", "Плани обуна иваз шуд")

    subject, body, _to = outbox[0]
    assert subject == "Тарифный план изменён"
    assert body == subject


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_a_finance_subject_keeps_its_document_number(make_company, outbox):
    """Тарҷума маълумоти кориро НАМЕКУШАД.

    ``finance.notifications._title`` сарлавҳаро ҳамчун ``«нишона: тафсилот»``
    месозад. Ҷустуҷӯи содда аз рӯи ``type`` рақами ҳисобномаро гум мекард —
    маҳз ҳамон чизе, ки тасдиқкунанда дар қуттии почта меҷӯяд.
    """
    company, owner, _m = make_company(name="Ру Молия", slug="ru-fin")
    _set_language(owner, "ru")
    baked = "Ҳисобнома тасдиқ мехоҳад: INV-2026-000123"

    _deliver_event(company, owner, "finance.invoice.approval_required", baked)

    subject, _body, _to = outbox[0]
    assert subject == "Счёт требует согласования: INV-2026-000123"
    assert "INV-2026-000123" in subject


@override_settings(EMAIL_BACKEND=REAL_SMTP)
def test_an_unknown_event_keeps_the_title_the_domain_built(make_company, outbox):
    """Рӯйдоди доменӣ маълумоти сатрро дар сарлавҳа НИГОҲ медорад.

    ``construction.document.approved`` номи ҳуҷҷатро ба сарлавҳа медӯзад ва
    матни статикӣ маҳз ҳамон номро гум мекард — бинобар ин fallback ҚАСДАН аст.
    Коди хом ҳеҷ гоҳ ба Subject намебарояд.
    """
    company, owner, _m = make_company(name="Ру Хом", slug="ru-raw")
    _set_language(owner, "ru")
    baked = "Ҳуҷҷат тасдиқ шуд: QA-DOC-1787220697 — Нақшаи ошёнаи 1"

    _deliver_event(company, owner, "construction.document.approved", baked)

    subject, _body, _to = outbox[0]
    assert subject == baked
    assert subject != "construction.document.approved"


# =============================================================================
# 2. Реестр: ҳеҷ рӯйдод аз назар намеафтад
# =============================================================================


def test_every_saas_event_has_all_three_languages():
    """Ҳар рӯйдоди ``subscriptions`` дар ҷадвали сезабона ҳаст.

    Рӯзи илова шудани рӯйдоди нав ба ``EVENT_TITLES`` ин тест сурх мешавад —
    вагарна камбудӣ хомӯшона бармегашт.
    """
    missing = [code for code in SAAS_EVENT_TITLES if code not in EVENT_TITLES_BY_LOCALE]
    assert missing == []


def test_every_finance_event_has_all_three_languages():
    missing = [code for code in FINANCE_EVENT_LABELS if code not in EVENT_TITLES_BY_LOCALE]
    assert missing == []


def test_every_portal_event_has_all_three_languages():
    """Рӯйдодҳои портал ба ХАРИДОРи берунӣ мераванд — гирандаи ҳассостарин.

    Онҳо аз ҳамон ``services.notify`` мегузаранд, яъне сарлавҳаи мактубашон низ
    аз ``_email_payload`` меояд.
    """
    missing = [code for code in PORTAL_EVENT_TITLES if code not in EVENT_TITLES_BY_LOCALE]
    assert missing == []


def test_the_tajik_text_matches_the_source_registries():
    """Матни ``tg`` АЙНАН ҳамон сатри реестри манбаъ аст.

    Вагарна як рӯйдод ду сарлавҳаи гуногун мегирифт: яке дар кабинет (аз база),
    дигаре дар почта (аз ин ҷадвал).
    """
    drift = []
    for source in (SAAS_EVENT_TITLES, FINANCE_EVENT_LABELS, PORTAL_EVENT_TITLES):
        for code, text in source.items():
            translated = EVENT_TITLES_BY_LOCALE.get(code, {}).get(DEFAULT_LOCALE)
            if translated != text:
                drift.append((code, text, translated))
    assert drift == []


def test_no_event_is_left_untranslated():
    """Ҳар се забон матн доранд ва он матнҳо ФАРҚ мекунанд."""
    problems = []
    for code, texts in EVENT_TITLES_BY_LOCALE.items():
        for locale in LOCALES:
            if not (texts.get(locale) or "").strip():
                problems.append(f"{code}: {locale} холӣ")
        if len({texts.get(locale) for locale in LOCALES}) != len(LOCALES):
            problems.append(f"{code}: се забон як хел")
    assert problems == []


def test_an_unknown_locale_falls_back_instead_of_raising():
    """Рамзи бади забон мактубро НАМЕПАРТОЯД."""
    assert title_for("saas.limit_100", "de") == "Ҳадди план пур шуд"
    assert title_for("saas.limit_100", "") == "Ҳадди план пур шуд"
    assert title_for("saas.limit_100", "RU-ru") == "Лимит тарифа исчерпан"


def test_an_unknown_event_returns_none():
    assert title_for("totally.unknown.event", "ru") is None
    assert title_for("", "ru") is None
