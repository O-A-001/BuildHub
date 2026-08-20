"""Invitations, acceptance idempotency, and last-owner protection."""

from __future__ import annotations

from urllib.parse import parse_qs, urlparse

import pytest
from django.utils import timezone

from apps.memberships import services
from apps.memberships.models import Invitation, Membership

pytestmark = [pytest.mark.django_db]

INVITE = "/api/v1/invitations/"
ACCEPT = "/api/v1/invitations/accept/"


def test_create_and_accept_invitation(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)
    resp = client.post(
        INVITE,
        {"channel": "email", "email": "new@example.com", "roles": ["sales_manager"]},
        format="json",
        HTTP_IDEMPOTENCY_KEY="k-invite-1",
    )
    assert resp.status_code == 201

    invitation = Invitation.objects.get(email="new@example.com")
    # token is not stored raw; get the raw token from the service path instead
    _, raw = services.create_invitation(company, invited_by=owner, email="second@example.com")

    accept = client.post(
        ACCEPT,
        {"token": raw, "first_name": "New", "last_name": "User", "password": "Xy!23456pass"},
        format="json",
        HTTP_IDEMPOTENCY_KEY="k-accept-1",
    )
    assert accept.status_code == 201
    membership_id = accept.json()["membership_id"]
    assert Membership.objects.filter(id=membership_id).exists()


def test_double_accept_is_idempotent(make_company, api):
    company, owner, _ = make_company("Acme", slug="acme")
    _, raw = services.create_invitation(company, invited_by=owner, email="dup@example.com")

    first = services.accept_invitation(raw, first_name="A", password="Xy!23456pass")
    second = services.accept_invitation(raw)  # same token again
    assert first.id == second.id  # no duplicate membership
    assert Membership.objects.filter(company=company, user=first.user).count() == 1


def test_a_password_for_an_existing_account_is_refused_not_ignored(make_company, api):
    """【ХАТОИ ВОҚЕӢ】Пароли ҳисоби МАВҶУД хомӯшона партофта мешуд.

    Дар стеки зинда чен карда шуд: соҳиби ширкати дуюм корбари аллакай
    сабтшударо даъват кард, он одам дар форма пароли НАВ навишт —

        POST /invitations/accept/  (password: нав)  -> 201 «шумо ҳамроҳ шудед»
        POST /auth/login/          (пароли НАВ)     -> 401
        POST /auth/login/          (пароли КӮҲНА)   -> 200

    ``password`` танҳо дар шохаи ``User.objects.create_user`` истифода мешуд.
    Формаи ``accept-invitation`` бошад паролро ҲАТМӢ талаб мекард, яъне ҳар
    корбари мавҷуд маҷбур буд чизе нависад, ки ҳеҷ гоҳ гузошта намешуд.

    Гузоштани он пароли нав роҳи ҳал НЕСТ: он гоҳ ҳар кас, ки токени даъватро
    дошта бошад, пароли ҳисоби мавҷудро иваз мекард.
    """
    from apps.common import exceptions as err

    company, owner, _ = make_company("Acme", slug="acme")
    other, _, _ = make_company("Beta", slug="beta")

    # Корбари АЛЛАКАЙ мавҷуд — соҳиби ширкати аввал.
    _, raw = services.create_invitation(other, invited_by=owner, email=owner.email)

    with pytest.raises(err.AppError) as raised:
        services.accept_invitation(raw, first_name="Ivan", password="Brand!New!2026")
    assert raised.value.code == "invitation_account_exists"
    assert raised.value.http_status == 409

    # Пароли кӯҳна даст нахӯрд ва ҳеҷ узвият сохта нашуд.
    owner.refresh_from_db()
    assert not owner.check_password("Brand!New!2026")
    assert not Membership.objects.filter(company=other, user=owner).exists()

    # БЕ парол ҳамон даъват қабул мешавад — роҳи баромад вуҷуд дорад.
    membership = services.accept_invitation(raw)
    assert membership.company_id == other.id
    assert membership.user_id == owner.id


def test_a_password_still_works_for_a_brand_new_account(make_company):
    """Контроли манфӣ: шохаи муқаррарӣ набояд шиканад."""
    company, owner, _ = make_company("Acme", slug="acme")
    _, raw = services.create_invitation(company, invited_by=owner, email="fresh@example.com")

    membership = services.accept_invitation(raw, first_name="Fresh", password="Xy!23456pass")

    assert membership.user.check_password("Xy!23456pass")


def test_last_owner_cannot_be_revoked(make_company):
    from apps.common import exceptions as err

    company, owner, membership = make_company("Acme", slug="acme")
    with pytest.raises(err.BusinessRuleViolation):
        services.revoke_membership(membership, by=owner)


def test_expired_invitation_rejected(make_company):
    from datetime import timedelta

    from django.utils import timezone

    from apps.common import exceptions as err

    company, owner, _ = make_company("Acme", slug="acme")
    _, raw = services.create_invitation(company, invited_by=owner, email="late@example.com")
    Invitation.objects.filter(email="late@example.com").update(
        expires_at=timezone.now() - timedelta(hours=1)
    )
    with pytest.raises(err.AppError) as exc:
        services.accept_invitation(raw)
    assert exc.value.code == "invitation_expired"


# ===========================================================================
# Phase 19 — мактуби ДАЪВАТ линки қабулро мебарад (P0-3)
# ===========================================================================
#
# *** ЧАРО ИН ТЕСТ ВУҶУД ДОРАД ***
#
# `send_invitation_email` то Phase 19 дар матн танҳо «Токени даъват: <32
# аломати тасодуфӣ>» менавишт ва ҳеҷ саҳифаро номбар намекард. Backend-и
# қабул пурра кор мекард, вале гиранда ба он расида наметавонист — яъне
# ҳалқаи «ширкат дастаи худро ҷамъ мекунад» маҳз дар қуттии почта канда
# мешуд. Ҳеҷ тест инро намедид, зеро ҳамаи тестҳои мавҷуда токенро аз
# ҚАБАТИ СЕРВИС мегирифтанд (`create_invitation` -> `raw`), на аз мактуб.
#
# Ин тест роҳи КОРБАРро мегузарад: мактубро мехонад ва аз он линкро
# мебарорад — ҳамон намунаи `tests/test_auth_password_reset.py::link_url`.
#
# 【ЧАРО ВАЗИФА МУСТАҚИМ ДАЪВАТ МЕШАВАД】`queue_email_invitation` онро дар
# `transaction.on_commit` мегузорад, вале `pytest.mark.django_db` тамоми
# тестро дар транзаксияи баргардонидашаванда мегузаронад — commit ҳеҷ гоҳ
# намешавад. Даъвати рости функсия маҳз ҳамон кодро месанҷад, бе брокер.

INVITE_LINK_BASE = "https://app.example.com/accept-invitation"


def _invitation_mail(company, owner, email: str = "invited@example.com"):
    """Даъват месозад, вазифаро иҷро мекунад ва номаи ягонаро бармегардонад."""
    from django.core import mail

    from apps.notifications.tasks import send_invitation_email

    invitation, raw = services.create_invitation(company, invited_by=owner, email=email)
    mail.outbox.clear()
    result = send_invitation_email(str(invitation.id), raw)
    assert result == "sent", result
    assert len(mail.outbox) == 1
    return mail.outbox[0], raw


def _link_of(message) -> str:
    for word in message.body.split():
        if "token=" in word:
            return word
    raise AssertionError(f"Дар нома истиноди қабул нест:\n{message.body}")


def test_invitation_email_carries_accept_link(make_company, settings):
    settings.INVITATION_URL_BASE = INVITE_LINK_BASE
    company, owner, _ = make_company("Акме", slug="akme-invite-link")

    message, raw = _invitation_mail(company, owner)

    link = _link_of(message)
    assert link.startswith(f"{INVITE_LINK_BASE}?token="), link
    # Токен маҳз дар `?token=` меравад: саҳифаи қабул онро аз
    # `useSearchParams().get("token")` мехонад ва роҳи динамикӣ НАДОРАД.
    parsed = parse_qs(urlparse(link).query)
    assert parsed["token"] == [raw]
    # Токени ХОМ дигар «танҳо худаш» дар матн намеистад — гиранда бояд линки
    # кликшавандаро бинад, на сатри тасодуфиро.
    assert "Токени даъват:" not in message.body


def test_invitation_email_names_the_company_and_the_deadline(make_company, settings):
    """Гиранда бояд пеш аз клик «ин киро» ва «то кай»-ро бифаҳмад."""
    settings.INVITATION_URL_BASE = INVITE_LINK_BASE
    company, owner, _ = make_company("Сохтмони Душанбе", slug="dushanbe-invite-link")

    message, _raw = _invitation_mail(company, owner)

    assert company.name in message.body
    invitation = Invitation.objects.get(email="invited@example.com")
    assert timezone.localtime(invitation.expires_at).strftime("%d.%m.%Y") in message.body


def test_invitation_email_without_base_logs_and_keeps_the_token(make_company, settings, caplog):
    """Асоси набуда даъватро НАМЕКУШАД, вале хомӯш ҳам намемонад."""
    import logging

    settings.INVITATION_URL_BASE = ""
    company, owner, _ = make_company("Акме-2", slug="akme-no-base")

    logger = logging.getLogger("buildhub")
    previous = logger.propagate
    logger.propagate = True
    try:
        with caplog.at_level(logging.ERROR, logger="buildhub.notifications"):
            message, raw = _invitation_mail(company, owner, email="fallback@example.com")
    finally:
        logger.propagate = previous

    assert raw in message.body
    assert any(record.message == "invitation_url_base_missing" for record in caplog.records), [
        record.message for record in caplog.records
    ]


MEMBERSHIPS = "/api/v1/memberships/"


def test_status_filter_actually_filters(make_company, make_user, auth_client):
    """`?status=` бояд ВОҚЕАН маҳдуд кунад ва қимати нодуруст 400 гирад.

    【КАМБУДИИ ВОҚЕИИ ЗИНДА, КИ ИН ТЕСТ МЕБАНДАД】
    `MembershipViewSet` ҳеҷ `filterset_fields` надошт, ва `DjangoFilterBackend`
    параметри эълоннашударо ХОМӮШОНА мепартояд:

        GET /memberships/                      → count=30
        GET /memberships/?status=suspended     → count=30   ❌
        GET /memberships/?status=__nodurust__  → count=30   ❌

    Мудир «боздошташуда»-ро мепурсид ва ҲАМАИ аъзоёнро мегирифт — рӯйхате,
    ки маънои тамоман муқобилро мефаҳмонад. Сарҳадҳои ҳамсоя
    (`construction/tasks/`, `finance/invoices/`, `audit-events/`) барои қимати
    нодуруст аллакай 400 медоданд; танҳо ин ҷо хомӯшӣ буд.
    """
    company, owner, _ = make_company("Филтр", slug="member-filter")
    active_user, suspended_user = make_user(), make_user()
    Membership.objects.create(
        company=company, user=active_user, status=Membership.Status.ACTIVE
    )
    Membership.objects.create(
        company=company, user=suspended_user, status=Membership.Status.SUSPENDED
    )
    client = auth_client(owner, company)

    everyone = client.get(MEMBERSHIPS).json()["count"]
    active = client.get(f"{MEMBERSHIPS}?status=active").json()["count"]
    suspended = client.get(f"{MEMBERSHIPS}?status=suspended").json()["count"]

    assert suspended == 1
    assert active == everyone - 1
    assert active + suspended == everyone

    # Қимати нодуруст набояд «ҳамаро» бидиҳад.
    bogus = client.get(f"{MEMBERSHIPS}?status=__nodurust__")
    assert bogus.status_code == 400, bogus.json()
    assert bogus.json()["error"]["details"][0]["field"] == "status"
