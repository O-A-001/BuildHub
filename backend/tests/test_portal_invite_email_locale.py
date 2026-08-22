"""Мактуби ДАЪВАТИ муштарӣ бояд ба забони худи ӯ равад.

*** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***

Ин ЯКУМИН мактубест, ки муштарӣ аз BuildHub мебинад — пеш аз он ки ӯ ҳисоб,
кабинет ё интихобкунаки забон дошта бошад. То ин ислоҳ матн константаи
ЯГОНАИ тоҷикӣ буд, яъне муштарии русзабон аввалин таассуроти худро дар забони
бегона мегирифт ва ҳеҷ роҳи ислоҳ надошт.
"""

from __future__ import annotations

import pytest

from apps.portal.notifications import INVITE_EMAIL_TEXTS, send_customer_invitation_email

from .portal_handover_fixtures import make_customer

pytestmark = [pytest.mark.django_db]


class _Invitation:
    """Даъвати сохта — танҳо он майдонҳо, ки функсия мехонад."""

    def __init__(self, company, customer, expires_at):
        self.company = company
        self.customer = customer
        self.expires_at = expires_at
        self.target_normalized = "buyer@example.com"
        self.pk = "11111111-1111-1111-1111-111111111111"


def _send(company, customer, mailoutbox, capture):
    """Мактубро мефиристад ва онро бармегардонад.

    ``send_customer_invitation_email`` қасдан ``transaction.on_commit``
    истифода мебарад (rollback набояд линки кориро дар даст гузорад), бинобар
    ин дар тести транзаксионӣ callback худ аз худ ҳеҷ гоҳ намедавад —
    ``django_capture_on_commit_callbacks`` онро иҷро мекунад.
    """
    from django.utils import timezone

    with capture(execute=True):
        send_customer_invitation_email(
            invitation=_Invitation(company, customer, timezone.now()),
            activation_url="https://example.test/customer/activate?token=x",
        )
    return mailoutbox[-1] if mailoutbox else None


def test_every_locale_has_a_subject_and_a_body():
    assert set(INVITE_EMAIL_TEXTS) == {"tg", "ru", "en"}
    for locale, (subject, body) in INVITE_EMAIL_TEXTS.items():
        assert subject.strip(), locale
        assert body.strip(), locale
        # Ҳар се ҷойнишин дар ҳар забон бояд бошад — вагарна `format` меафтад.
        for token in ("{company_name}", "{activation_url}", "{expires_at}"):
            assert token in subject + body, f"{locale}: {token}"


def test_the_three_locales_are_really_different():
    """Муҳофиз аз «тарҷумаи» нусхабардорӣ."""
    subjects = {locale: text[0] for locale, text in INVITE_EMAIL_TEXTS.items()}
    assert len(set(subjects.values())) == 3, subjects


@pytest.mark.parametrize("language", ["tg", "ru", "en"])
def test_the_buyer_is_invited_in_their_own_language(
    language, make_company, mailoutbox, django_capture_on_commit_callbacks
):
    company, owner, _m = make_company(f"Inv {language}", slug=f"inv-{language}")
    customer = make_customer(company, owner)
    customer.preferred_language = language
    customer.save(update_fields=["preferred_language"])
    message = _send(company, customer, mailoutbox, django_capture_on_commit_callbacks)

    assert message is not None, "мактуб умуман фиристода нашуд"
    expected = INVITE_EMAIL_TEXTS[language][0].format(company_name=company.name)
    assert message.subject == expected


def test_a_buyer_without_a_language_falls_back_to_the_company(
    make_company, mailoutbox, django_capture_on_commit_callbacks
):
    company, owner, _m = make_company("Inv fallback", slug="inv-fallback")
    company.default_language = "ru"
    company.save(update_fields=["default_language"])
    customer = make_customer(company, owner)
    # На муштарӣ ва на контакти ӯ забон надоранд — занҷир бояд ба ШИРКАТ расад.
    customer.preferred_language = ""
    customer.save(update_fields=["preferred_language"])
    customer.contact.preferred_language = ""
    customer.contact.save(update_fields=["preferred_language"])
    message = _send(company, customer, mailoutbox, django_capture_on_commit_callbacks)

    assert message is not None
    assert message.subject == INVITE_EMAIL_TEXTS["ru"][0].format(company_name=company.name)


def test_a_failed_invitation_becomes_visible_to_the_company(
    make_company, django_capture_on_commit_callbacks, monkeypatch
):
    """【ХАТОИ ВОҚЕӢ】Нокомии таҳвил танҳо дар журнали ХИДМАТӢ мемонд.

    Мактуб ПАС аз commit меравад, бинобар ин ҷавоби
    ``POST /customers/{id}/invite/`` ҳамеша ``200`` аст ва дар бораи таҳвил
    чизе гуфта наметавонад. Дар стеки production-монанд чунин чен шуд:

        POST .../invite/ -> 200 {"activation_token": null}
        логи backend    -> WARNING portal_invite_email_failed

    Менеҷер мутмаин буд, ки муштарӣ даъватнома гирифт; муштарӣ ҳеҷ чиз
    нагирифт; ва дар истеҳсол токен ҳеҷ гоҳ ошкор намешавад, пас барқарор
    кардани он ғайриимкон буд.
    """
    from django.utils import timezone

    from apps.audit.models import AuditEvent

    company, owner, _m = make_company("Acme", slug="acme")
    customer = make_customer(company, owner)

    def _boom(*args, **kwargs):
        raise OSError("SMTP unreachable")

    monkeypatch.setattr("django.core.mail.send_mail", _boom)

    with django_capture_on_commit_callbacks(execute=True):
        send_customer_invitation_email(
            invitation=_Invitation(company, customer, timezone.now()),
            activation_url="https://example.test/customer/activate?token=x",
        )

    event = AuditEvent.objects.filter(
        company=company, action="customer.invite_delivery_failed"
    ).first()
    assert event is not None, "нокомии таҳвил дар журнал намоён нашуд"
    assert event.severity == "warning"
    assert str(event.entity_id) == "11111111-1111-1111-1111-111111111111"

    # ҚОИДАИ ҚАТЪӢ: на суроға, на матн, на токен ба журнал намеравад.
    blob = f"{event.old_values} {event.new_values} {event.entity_label}"
    assert "buyer@example.com" not in blob
    assert "token=x" not in blob
