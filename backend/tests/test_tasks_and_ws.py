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
