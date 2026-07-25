"""Celery tasks for notification delivery (retry + idempotent)."""

from __future__ import annotations

import logging

from celery import shared_task
from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

log = logging.getLogger("buildhub.notifications")


@shared_task(
    bind=True,
    name="apps.notifications.tasks.send_notification",
    queue="notifications",
    autoretry_for=(ConnectionError, TimeoutError),
    retry_backoff=True,
    retry_backoff_max=300,
    max_retries=5,
    acks_late=True,
)
def send_notification(self, notification_id: str, channel: str = "email") -> str:
    from .models import DeliveryAttempt, Notification

    notification = Notification.all_objects.filter(id=notification_id).first()
    if notification is None:
        return "missing"

    # Idempotency: don't send twice on the same channel.
    if DeliveryAttempt.objects.filter(
        notification=notification, channel=channel, status=DeliveryAttempt.Status.SENT
    ).exists():
        return "already_sent"

    attempt = DeliveryAttempt.objects.create(
        notification=notification, channel=channel, attempt=self.request.retries + 1
    )
    try:
        if channel == DeliveryAttempt.Channel.EMAIL and notification.recipient.email:
            send_mail(
                notification.title,
                notification.body,
                settings.DEFAULT_FROM_EMAIL,
                [notification.recipient.email],
                fail_silently=False,
            )
        attempt.status = DeliveryAttempt.Status.SENT
        attempt.sent_at = timezone.now()
        attempt.save(update_fields=["status", "sent_at", "updated_at"])
        return "sent"
    except Exception as exc:
        attempt.status = DeliveryAttempt.Status.FAILED
        attempt.error_code = type(exc).__name__
        attempt.failed_at = timezone.now()
        attempt.save(update_fields=["status", "error_code", "failed_at", "updated_at"])
        log.warning("notification_delivery_failed", extra={"event": "notification_delivery_failed"})
        raise


@shared_task(name="apps.notifications.tasks.send_invitation_email", queue="notifications")
def send_invitation_email(invitation_id: str, raw_token: str) -> str:
    from apps.memberships.models import Invitation

    invitation = Invitation.all_objects.filter(id=invitation_id).first()
    if invitation is None or not invitation.email:
        return "skipped"
    body = (
        f"Шумо ба ширкати {invitation.company.name} дар BuildHub даъват шудед.\n"
        f"Токени даъват: {raw_token}\n"
        f"Ин токен то {invitation.expires_at.isoformat()} эътибор дорад."
    )
    try:
        send_mail(
            "Даъват ба BuildHub",
            body,
            settings.DEFAULT_FROM_EMAIL,
            [invitation.email],
            fail_silently=True,
        )
    except Exception:  # pragma: no cover
        return "failed"
    return "sent"
