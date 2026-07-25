"""Model-level constraints, soft delete, versioning and audit immutability."""

from __future__ import annotations

import pytest
from django.db import IntegrityError

from apps.accounts.models import User
from apps.audit.models import AuditEvent, AuditImmutableError
from apps.companies.models import Branch, Company

pytestmark = [pytest.mark.django_db]


def test_email_is_normalized_and_unique(db):
    User.objects.create_user(email="Foo@Example.com", password="x")
    assert User.objects.filter(email="foo@example.com").exists()
    with pytest.raises(IntegrityError):
        User.objects.create_user(email="foo@example.com", password="y")


def test_phone_normalized_unique_when_present(db):
    User.objects.create_user(email="a@example.com", password="x", phone="907001122")
    with pytest.raises(IntegrityError):
        User.objects.create_user(email="b@example.com", password="x", phone="+992907001122")


def test_company_slug_unique(db):
    Company.objects.create(name="A", slug="acme")
    with pytest.raises(IntegrityError):
        Company.objects.create(name="B", slug="acme")


def test_soft_delete_hides_from_default_manager(make_company):
    company, _, _ = make_company("Acme", slug="acme")
    branch = Branch.objects.create(company=company, name="X", code="X1")
    branch.soft_delete()
    assert not Branch.objects.filter(id=branch.id).exists()
    assert Branch.all_objects.filter(id=branch.id).exists()


def test_company_immutable_on_tenant_model(make_company):
    from django.core.exceptions import ValidationError

    company_a, _, _ = make_company("A", slug="a")
    company_b, _, _ = make_company("B", slug="b")
    branch = Branch.objects.create(company=company_a, name="X", code="X1")
    branch.company = company_b
    with pytest.raises(ValidationError):
        branch.save()


def test_audit_is_append_only(make_company):
    company, owner, _ = make_company("Acme", slug="acme")
    event = AuditEvent.objects.create(action="test.event", company=company)
    event.reason = "tampered"
    with pytest.raises(AuditImmutableError):
        event.save()
    with pytest.raises(AuditImmutableError):
        event.delete()


def test_provisioning_is_idempotent(make_user):
    from apps.companies.services import provision_company

    owner = make_user("owner@example.com")
    c1, _, created1 = provision_company(name="Acme", owner_user=owner, slug="acme")
    c2, _, created2 = provision_company(name="Acme", owner_user=owner, slug="acme")
    assert c1.id == c2.id
    assert created1 is True and created2 is False
