"""Розигии маркетингӣ, бекоркунии обуна ва ҷудоии он аз паёми транзаксионӣ.

Тести муҳимтарин — ``test_unsubscribe_covers_every_contact_row_with_that_email``:
маҳз ҳамон ҷоест, ки аксари системаҳо мешикананд. Одам «бекор кардан»-ро
мезанад, як сатри контакт нишона мегирад, вале ҳамон e-mail дар сатри дуюм
(мерос, воридот, сатри нарм-нестшуда) мемонад ва фиристодани навбатӣ аз он
меравад. Ин на камбудии UX, балки вайронкунии қонун аст.
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.common.utils.security import hash_token
from apps.crm.models import CRMContact
from apps.notifications.models import MarketingOptOut
from apps.notifications.services_consent import (
    ConsentReason,
    MarketingAudience,
    MarketingConsentDenied,
    UnsubscribeTokenInvalid,
    confirm_unsubscribe_token,
    is_unsubscribed,
    issue_unsubscribe_token,
    require_marketing_consent,
    require_template_consent,
    template_requires_consent,
    unsubscribe,
)
from apps.notifications.services_gate import (
    Channel,
    NotificationCategory,
    is_allowed,
    resolve_channels,
)

pytestmark = pytest.mark.django_db

UNSUBSCRIBE_URL = "/api/v1/notifications/unsubscribe/"


def _contact(company, *, email: str, phone: str = "", consent: bool = True, dated: bool = True):
    return CRMContact.objects.create(
        company=company,
        contact_type=CRMContact.ContactType.PERSON,
        first_name="Ном",
        last_name="Насаб",
        display_name="Тамос",
        email=email,
        primary_phone=phone,
        marketing_consent=consent,
        personal_data_consent=True,
        consent_source="test",
        consent_at=timezone.now() if (consent and dated) else None,
    )


# =============================================================================
# 6. Маркетинг ба гирандаи БЕ розигӣ → рад бо коди возеҳ
# =============================================================================
def test_marketing_to_a_contact_without_consent_is_refused(make_company):
    company, _owner, _membership = make_company()
    contact = _contact(company, email="no-consent@example.com", consent=False)

    with pytest.raises(MarketingConsentDenied) as excinfo:
        require_marketing_consent(contact, company=company)

    assert excinfo.value.reason == ConsentReason.CONSENT_MISSING
    assert excinfo.value.details["reason"] == ConsentReason.CONSENT_MISSING
    # 403 (`message_consent_required`), на 422: ин манъи ҲУҚУҚист — мизоҷ
    # бадани дархостро ислоҳ карда наметавонад.
    assert excinfo.value.http_status == 403
    assert excinfo.value.code == "message_consent_required"
    # Дар `details` ҲЕҶ маълумоти шахсӣ нест — он ба log ва Sentry меравад.
    assert "email" not in excinfo.value.details
    assert "phone" not in excinfo.value.details
    assert MarketingAudience(company).allows(contact) is False


def test_marketing_to_a_bare_email_string_is_refused(make_company):
    """Сатри оддӣ набояд роҳи осони убури розигӣ шавад."""
    company, _owner, _membership = make_company()

    with pytest.raises(MarketingConsentDenied) as excinfo:
        require_marketing_consent("someone@example.com", company=company)
    assert excinfo.value.reason == ConsentReason.CONSENT_MISSING


def test_contact_with_consent_and_date_passes(make_company):
    company, _owner, _membership = make_company()
    contact = _contact(company, email="ok@example.com")

    recipient = require_marketing_consent(contact, company=company)
    assert recipient.email == "ok@example.com"
    assert MarketingAudience(company).allows(contact) is True


def test_audience_filter_keeps_only_allowed_recipients(make_company):
    company, _owner, _membership = make_company()
    good = _contact(company, email="good@example.com")
    bad = _contact(company, email="bad@example.com", consent=False)

    assert MarketingAudience(company).filter([good, bad]) == [good]


# =============================================================================
# 7. Токени бекоркунӣ: кор мекунад, такрор бехатар, токени бегона рад
# =============================================================================
def test_unsubscribe_token_works_is_idempotent_and_rejects_strangers(make_company):
    company, _owner, _membership = make_company()
    contact = _contact(company, email="token@example.com")
    row, raw = issue_unsubscribe_token(company=company, email=contact.email, source="test")

    assert raw is not None
    # Токени ХОМ дар база нест — танҳо hash.
    assert row.token_hash == hash_token(raw)
    assert MarketingOptOut.objects.filter(token_hash=raw).exists() is False
    # Сатр ҳаст, вале ҳанӯз обуна бекор НАШУДААСТ.
    assert row.unsubscribed_at is None
    assert MarketingAudience(company).allows(contact) is True

    first = unsubscribe(token=raw)
    assert first.unsubscribed_at is not None
    stamp = first.unsubscribed_at

    # Такрор бехатар аст ва санаи АСЛИРО нигоҳ медорад (мизоҷони почта
    # истинодҳоро пешакӣ мекушоянд — як истинод чанд бор зада мешавад).
    second = unsubscribe(token=raw)
    assert second.pk == first.pk
    assert second.unsubscribed_at == stamp
    assert MarketingOptOut.objects.filter(company=company).count() == 1

    with pytest.raises(UnsubscribeTokenInvalid) as excinfo:
        unsubscribe(token="ин-токен-вуҷуд-надорад")
    assert excinfo.value.reason == ConsentReason.TOKEN_INVALID
    assert excinfo.value.http_status == 404


def test_issuing_a_token_twice_keeps_the_same_row_and_link(make_company):
    """Токен УСТУВОР аст ва даъвати ТАКРОРӢ низ онро БАРМЕГАРДОНАД.

    *** ЧАРО ИН ТЕСТ БАРЪАКС ШУД (Phase 19) ***

    Нусхаи пешина ``repeated is None``-ро тасдиқ мекард: токени хом танҳо
    ҳангоми сохтани сатри НАВ бармегашт. Дар қоғаз ин «бехатарӣ» менамуд, дар
    амал маънои дигар дошт — **кампанияи ДУЮМ ба ҳамон гиранда мактуберо
    мефиристод, ки дар он истиноди «бекор кардани обуна» умуман набуд**. Худи
    docstring-и функсия онро ҳамчун «ваъдаи иҷронашуда» эътироф мекард ва
    аудит онро ҳамчун вайронкунии GDPR/CAN-SPAM сабт кард.

    Ҳоло токен аз ``SECRET_KEY`` ва ``row.pk`` ҲОСИЛ мешавад (ниг.
    ``_derived_token``): вай ҳамеша ҳамон мемонад, ҳеҷ гоҳ дар база нигоҳ
    дошта намешавад ва ҳар фиристодани нав онро аз нав ҳисоб мекунад.
    """
    company, _owner, _membership = make_company()
    first_row, raw = issue_unsubscribe_token(company=company, email="stable@example.com")
    second_row, repeated = issue_unsubscribe_token(company=company, email="STABLE@example.com")

    assert second_row.pk == first_row.pk
    assert repeated == raw, "мактуби дуюм бояд ҲАМОН истиноди кориро гирад"
    # Ва истиноди кӯҳна ҳамоно кор мекунад.
    assert confirm_unsubscribe_token(raw) == {"valid": True, "unsubscribed": False}


def test_a_legacy_random_token_row_is_migrated_to_the_derived_form(make_company):
    """Сатри МЕРОСӢ бо токени тасодуфӣ ҳангоми аввалин даъват мекӯчад.

    Ин бехатар аст ва санҷида шуд: то ин мавҷ ``issue_unsubscribe_token``
    ТАНҲО аз тестҳо даъват мешуд, яъне ҳеҷ токени кӯҳна ҳеҷ гоҳ ба ҳеҷ
    гиранда нарафтааст. Бе ин кӯчиш сатри мавҷуда абадӣ бе истиноди
    барқароршаванда мемонд.
    """
    from apps.common.utils.security import generate_token, hash_token

    company, _owner, _membership = make_company()
    legacy_raw = generate_token()
    legacy = MarketingOptOut.objects.create(
        company=company, email="legacy@example.com", token_hash=hash_token(legacy_raw)
    )

    row, raw = issue_unsubscribe_token(company=company, email="legacy@example.com")

    assert row.pk == legacy.pk
    assert raw != legacy_raw
    assert confirm_unsubscribe_token(raw) == {"valid": True, "unsubscribed": False}
    # Токени кӯҳна дигар кор намекунад — ва ин ошкор аст, на хомӯш.
    assert confirm_unsubscribe_token(legacy_raw) == {"valid": False, "unsubscribed": False}


def test_confirm_endpoint_leaks_no_pii(make_company):
    company, _owner, _membership = make_company()
    _row, raw = issue_unsubscribe_token(company=company, email="secret@example.com")

    assert confirm_unsubscribe_token(raw) == {"valid": True, "unsubscribed": False}
    assert confirm_unsubscribe_token("бегона") == {"valid": False, "unsubscribed": False}


def test_token_is_not_derived_from_any_identifier(make_company):
    """Токен набояд ID-и мизоҷ, ширкат ё e-mail-ро ошкор кунад."""
    company, _owner, _membership = make_company()
    _row, raw = issue_unsubscribe_token(company=company, email="derive@example.com")

    assert raw is not None
    assert str(company.pk) not in raw
    assert "derive" not in raw
    # 32 байти urlsafe → на камтар аз 40 аломат.
    assert len(raw) >= 40


# =============================================================================
# 8. МУҲИМТАРИН: бекоркунӣ ҳамаи сатрҳои ҳамон e-mail-ро мепӯшонад
# =============================================================================
def test_unsubscribe_covers_every_contact_row_with_that_email(make_company):
    """Як e-mail — чанд сатри контакт. Бекоркунӣ бояд ҲАМААШРО пӯшонад.

    ``CRMContact`` ягонагии e-mail-ро танҳо дар байни сатрҳои ЗИНДА кафолат
    медиҳад, бинобар ин сатри нарм-нестшуда бо ҳамон e-mail комилан қонунӣ
    аст ва баъдтар метавонад барқарор шавад ё дар содирот пайдо шавад. Агар
    бекоркунӣ ба СATP баста мешуд, ҳамон одам аз сатри дуюм боз паём мегирифт.
    """
    company, _owner, _membership = make_company()
    email = "many-rows@example.com"

    old_row = _contact(company, email=email, phone="+992900000201")
    old_row.soft_delete()
    new_row = _contact(company, email=email, phone="+992900000202")
    # Ҳамон одам инчунин ҳамчун сатри оддии рӯйхати воридотӣ.
    plain_string = email.upper()

    _opt_out, raw = issue_unsubscribe_token(company=company, email=email)
    assert raw is not None
    unsubscribe(token=raw)

    audience = MarketingAudience(company)
    assert audience.denial_reason(old_row) == ConsentReason.UNSUBSCRIBED
    assert audience.denial_reason(new_row) == ConsentReason.UNSUBSCRIBED
    # Сатри хом розигӣ надорад — сабаб фарқ мекунад, вале натиҷа ҳамон рад.
    assert audience.allows(plain_string) is False
    assert is_unsubscribed(company=company, email=email) is True
    # Ва ҳарфи калон/хурд ҳеҷ фарқ намекунад (нормализатсия).
    assert is_unsubscribed(company=company, email=email.upper()) is True


def test_unsubscribe_by_phone_covers_the_same_person(make_company):
    company, _owner, _membership = make_company()
    contact = _contact(company, email="", phone="+992900000303")

    _row, raw = issue_unsubscribe_token(company=company, phone="0 900 00 03 03")
    assert raw is not None
    unsubscribe(token=raw)

    assert MarketingAudience(company).denial_reason(contact) == ConsentReason.UNSUBSCRIBED


# =============================================================================
# 9. `CheckConstraint`: розигии БЕ САНА дар сатҳи БАЗА манъ аст
# =============================================================================
def test_marketing_consent_without_a_date_is_rejected_by_the_database(make_company):
    company, _owner, _membership = make_company()

    with pytest.raises(IntegrityError), transaction.atomic():
        CRMContact.objects.create(
            company=company,
            contact_type=CRMContact.ContactType.PERSON,
            display_name="Бе сана",
            email="undated@example.com",
            marketing_consent=True,
            consent_at=None,
        )


def test_marketing_consent_with_a_date_is_accepted(make_company):
    """Тарафи дигари ҳамон маҳдудият — сатри дуруст бояд бигзарад."""
    company, _owner, _membership = make_company()
    contact = _contact(company, email="dated@example.com")
    assert contact.pk is not None


def test_consent_flag_without_a_date_is_refused_by_the_service_too(make_company):
    """Ҳатто агар сатр аз миграцияи мерос омада бошад — сервис онро рад мекунад.

    Маҳдудияти база сатрҳои НАВро мебандад, вале маълумоти таърихӣ метавонад
    аз пеш вуҷуд дошта бошад (маҳдудият бо ``AddConstraint`` илова мешавад ва
    PostgreSQL сатрҳои мавҷударо танҳо ҳангоми навсозӣ месанҷад). Дарвоза бояд
    мустақил кор кунад.
    """
    from apps.notifications.services_consent import MarketingRecipient

    company, _owner, _membership = make_company()
    legacy = MarketingRecipient(email="legacy@example.com", consent=True, consent_at=None)

    with pytest.raises(MarketingConsentDenied) as excinfo:
        require_marketing_consent(legacy, company=company)
    assert excinfo.value.reason == ConsentReason.CONSENT_UNDATED


# =============================================================================
# 10. Cross-tenant: бекоркунии ширкати A ба ширкати B таъсир намекунад
# =============================================================================
@pytest.mark.isolation
def test_unsubscribe_is_scoped_to_one_company(make_company):
    """Ду ширкат — ду муносибати ҷудогона бо ҳамон одам."""
    first, _owner_a, _m_a = make_company(name="Ширкати A", slug="consent-a")
    second, _owner_b, _m_b = make_company(name="Ширкати B", slug="consent-b")
    email = "shared@example.com"
    contact_a = _contact(first, email=email, phone="+992900000401")
    contact_b = _contact(second, email=email, phone="+992900000402")

    _row, raw = issue_unsubscribe_token(company=first, email=email)
    assert raw is not None
    unsubscribe(token=raw)

    assert MarketingAudience(first).allows(contact_a) is False
    assert MarketingAudience(second).allows(contact_b) is True
    assert is_unsubscribed(company=second, email=email) is False


@pytest.mark.isolation
def test_a_token_from_another_company_unsubscribes_only_its_own_row(make_company):
    """Токен ба САТРи худаш баста аст, на ба e-mail дар ҳама ҷо."""
    first, _owner_a, _m_a = make_company(name="Ширкати C", slug="consent-c")
    second, _owner_b, _m_b = make_company(name="Ширкати D", slug="consent-d")
    email = "cross@example.com"
    issue_unsubscribe_token(company=second, email=email)
    _row, raw = issue_unsubscribe_token(company=first, email=email)

    assert raw is not None
    unsubscribe(token=raw)

    assert is_unsubscribed(company=first, email=email) is True
    assert is_unsubscribed(company=second, email=email) is False


# =============================================================================
# 11. Огоҳиномаи ТРАНЗАКСИОНӢ ба розигии маркетингӣ ВОБАСТА НЕСТ
# =============================================================================
@pytest.mark.parametrize(
    "category",
    [
        NotificationCategory.AUTH,
        NotificationCategory.SECURITY,
        NotificationCategory.BILLING,
        NotificationCategory.TRANSACTIONAL,
    ],
)
def test_transactional_delivery_ignores_marketing_consent(make_company, category: str):
    """Рамзи OTP бояд ба муштарии аз хабарнома даст кашида ҳам расад.

    Ин тест ҳамон хатои маъмулро мебандад, ки дар он «дарвозаи розигӣ» ба
    ҲАМАИ паёмҳо гузошта мешавад ва пас аз бекоркунии обуна корбар дигар ба
    ҳисоби худ дароварда намешавад.
    """
    company, owner, _membership = make_company()
    email = owner.email
    _row, raw = issue_unsubscribe_token(company=company, email=email)
    assert raw is not None
    unsubscribe(token=raw)

    # Роҳи маркетингӣ баста аст…
    assert is_unsubscribed(company=company, email=email) is True
    # …вале дарвозаи ФИРИСТОДАН ҳатто ба он нигоҳ намекунад.
    decisions = resolve_channels(
        company=company,
        recipient=owner,
        notification_type="auth.otp_requested",
        category=category,
        moment=dt.datetime(2026, 8, 14, 2, 0, tzinfo=dt.UTC),
    )
    assert is_allowed(decisions, Channel.EMAIL) is True
    assert is_allowed(decisions, Channel.IN_APP) is True


# =============================================================================
# Endpoint-и ОММАВӢ (бе auth)
# =============================================================================
@pytest.mark.api
def test_public_unsubscribe_endpoint_needs_no_auth(api, make_company):
    company, _owner, _membership = make_company()
    _row, raw = issue_unsubscribe_token(company=company, email="public@example.com")

    confirm = api.get(UNSUBSCRIBE_URL, {"token": raw})
    assert confirm.status_code == 200
    assert confirm.data == {"valid": True, "unsubscribed": False}
    # ``GET`` ҳеҷ чизро тағйир НАМЕДИҲАД — сканери почта набояд обунаро бубурад.
    assert is_unsubscribed(company=company, email="public@example.com") is False

    done = api.post(UNSUBSCRIBE_URL, {"token": raw}, format="json")
    assert done.status_code == 200
    assert done.data == {"valid": True, "unsubscribed": True}
    assert is_unsubscribed(company=company, email="public@example.com") is True


@pytest.mark.api
def test_public_unsubscribe_rejects_an_unknown_token(api):
    response = api.post(UNSUBSCRIBE_URL, {"token": "нест"}, format="json")
    assert response.status_code == 404
    assert response.data["error"]["details"]["reason"] == ConsentReason.TOKEN_INVALID


# =============================================================================
# Васл бо реестри ЯГОНАИ қолабҳо (§W0-B) — на нусхаи дуюм
# =============================================================================
def test_transactional_templates_bypass_the_consent_gate(make_company):
    """Ҳашт қолаби биллинг ``transactional``-анд ва розигӣ талаб намекунанд."""
    from apps.notifications.templates import EmailTemplate

    company, _owner, _membership = make_company()
    contact = _contact(company, email="tpl@example.com", consent=False)

    assert template_requires_consent(EmailTemplate.VERIFY_EMAIL) is False
    # Ҳатто гирандаи БЕ розигӣ — истисно намепартояд.
    require_template_consent(
        template_code=EmailTemplate.VERIFY_EMAIL, target=contact, company=company
    )


def test_unknown_template_code_does_not_silently_block(make_company):
    """Коди ношинос ҳеҷ паёмро ХОМӮШОНА намебандад — он саволи реестр аст."""
    company, _owner, _membership = make_company()
    assert template_requires_consent("no-such-template") is False
