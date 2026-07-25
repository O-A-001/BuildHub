"""Invitations, acceptance idempotency, and last-owner protection."""

from __future__ import annotations

import pytest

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
