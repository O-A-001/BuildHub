"""Celery maintenance tasks (eager) and WebSocket authorization."""

from __future__ import annotations

import asyncio
from datetime import timedelta

import pytest
from channels.testing import WebsocketCommunicator
from django.contrib.auth.models import AnonymousUser
from django.utils import timezone

pytestmark = [pytest.mark.django_db]


def test_cleanup_expired_otp(db):
    from apps.authentication.models import OTPChallenge
    from apps.authentication.tasks import cleanup_expired_otp

    OTPChallenge.objects.create(
        purpose="login",
        channel="sms",
        target_normalized="+992900000000",
        code_hash="x",
        expires_at=timezone.now() - timedelta(days=2),
        created_at=timezone.now() - timedelta(days=2),
    )
    # created_at is auto_now_add; force it into the past for the cleanup window.
    OTPChallenge.objects.update(created_at=timezone.now() - timedelta(days=2))
    removed = cleanup_expired_otp()
    assert removed >= 1


def _outstanding_token(user, *, expires_at, jti: str, blacklisted: bool = False):
    """Як сатри ``OutstandingToken`` (ихтиёран бо сабти blacklist-и вобаста)."""
    from rest_framework_simplejwt.token_blacklist.models import (
        BlacklistedToken,
        OutstandingToken,
    )

    row = OutstandingToken.objects.create(
        user=user,
        jti=jti,
        token=f"token-{jti}",
        created_at=expires_at - timedelta(days=7),
        expires_at=expires_at,
    )
    if blacklisted:
        BlacklistedToken.objects.create(token=row)
    return row


def test_cleanup_expired_refresh_tokens_removes_only_the_expired_rows(db, django_user_model):
    """Ҷадвали ``token_blacklist`` то ҳол ЯКТАРАФА меафзуд — ин task онро мебандад.

    Се ҳолат дар як тест, зеро маҳз ФАРҚИ онҳо қарордод аст: сатри мӯҳлаташ
    гузашта меравад, сатри ҳанӯз эътибордор мемонад, ва сатре, ки мӯҳлаташ
    ҳозиргина гузаштааст, аз ҳисоби ``TOKEN_CLEANUP_GRACE`` низ мемонад.
    """
    from rest_framework_simplejwt.token_blacklist.models import (
        BlacklistedToken,
        OutstandingToken,
    )

    from apps.authentication.tasks import cleanup_expired_refresh_tokens

    user = django_user_model.objects.create_user(
        email="token-cleanup@example.com", password="Str0ng-Passw0rd!"
    )
    now = timezone.now()
    _outstanding_token(user, expires_at=now - timedelta(days=30), jti="old", blacklisted=True)
    _outstanding_token(user, expires_at=now - timedelta(hours=2), jti="just-expired")
    _outstanding_token(user, expires_at=now + timedelta(days=1), jti="live")

    removed = cleanup_expired_refresh_tokens()

    assert removed == 1
    assert set(OutstandingToken.objects.values_list("jti", flat=True)) == {"just-expired", "live"}
    # Сатри blacklist бо CASCADE меравад — вагарна ҷадвали дуюм ятим мемонд.
    assert not BlacklistedToken.objects.exists()


def test_cleanup_expired_refresh_tokens_walks_the_whole_backlog_in_batches(db, django_user_model):
    """Порча набояд кори нотамом монад: 5 сатр бо порчаи 2 ҳам пурра меравад.

    Бе ҳалқа task ҳар иҷро танҳо як порчаро мебурд ва ҷадвали 10 000-сатра
    ҳеҷ гоҳ ба охир намерасид — камбудии хомӯше, ки натиҷаи «сабз» медод.
    """
    from rest_framework_simplejwt.token_blacklist.models import OutstandingToken

    from apps.authentication.tasks import cleanup_expired_refresh_tokens

    user = django_user_model.objects.create_user(
        email="token-batch@example.com", password="Str0ng-Passw0rd!"
    )
    stale = timezone.now() - timedelta(days=30)
    for index in range(5):
        _outstanding_token(user, expires_at=stale, jti=f"stale-{index}")

    assert cleanup_expired_refresh_tokens(batch_size=2) == 5
    assert not OutstandingToken.objects.exists()


def test_cleanup_expired_invitations(make_company):
    from apps.memberships import services
    from apps.memberships.models import Invitation
    from apps.memberships.tasks import cleanup_expired_invitations

    company, owner, _ = make_company("Acme", slug="acme")
    services.create_invitation(company, invited_by=owner, email="x@example.com")
    Invitation.objects.update(expires_at=timezone.now() - timedelta(hours=1))
    assert cleanup_expired_invitations() >= 1


def test_websocket_rejects_anonymous():
    from apps.notifications.consumers import NotificationConsumer

    async def run():
        comm = WebsocketCommunicator(NotificationConsumer.as_asgi(), "/ws/notifications/")
        comm.scope["user"] = AnonymousUser()
        comm.scope["company_id"] = None
        connected, _ = await comm.connect()
        await comm.disconnect()
        return connected

    assert asyncio.run(run()) is False
