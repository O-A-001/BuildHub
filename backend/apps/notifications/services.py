"""Notification services — create in-app notifications and dispatch delivery."""

from __future__ import annotations

import logging

from django.utils import timezone

from .models import Notification

log = logging.getLogger("buildhub.notifications")


def notify(
    *,
    company,
    recipient,
    type: str,
    title: str,
    body: str = "",
    data: dict | None = None,
    push_realtime: bool = True,
) -> Notification:
    """Create an in-app notification and (best-effort) push it over WebSocket."""
    notification = Notification.objects.create(
        company=company,
        recipient=recipient,
        type=type,
        title=title,
        body=body,
        data=data or {},
    )
    if push_realtime:
        _push_realtime(notification)
    return notification


def _push_realtime(notification: Notification) -> None:
    try:
        from asgiref.sync import async_to_sync
        from channels.layers import get_channel_layer

        layer = get_channel_layer()
        if layer is None:
            return
        async_to_sync(layer.group_send)(
            f"user.{notification.recipient_id}",
            {
                "type": "notify.message",
                "payload": {
                    "id": str(notification.id),
                    "type": notification.type,
                    "title": notification.title,
                    "created_at": notification.created_at.isoformat()
                    if notification.created_at
                    else timezone.now().isoformat(),
                },
            },
        )
    except Exception:  # pragma: no cover - realtime is best effort
        log.debug("realtime_push_failed", extra={"event": "realtime_push_failed"})


def mark_read(notification: Notification) -> Notification:
    if notification.status != Notification.Status.READ:
        notification.status = Notification.Status.READ
        notification.read_at = timezone.now()
        notification.save(update_fields=["status", "read_at", "updated_at"])
    return notification


def queue_email_invitation(invitation, raw_token: str) -> None:
    """Enqueue the invitation email delivery (async)."""
    from .tasks import send_invitation_email

    send_invitation_email.delay(str(invitation.id), raw_token)
