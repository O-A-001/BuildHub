"""Shared pytest fixtures and helpers for the BuildHub test suite."""

from __future__ import annotations

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.authentication import services as auth_services
from apps.companies.services import provision_company


@pytest.fixture
def password() -> str:
    return "Str0ng-Passw0rd!"


@pytest.fixture
def make_user(db, password):
    counter = {"n": 0}

    def _make(email: str | None = None, **kwargs):
        counter["n"] += 1
        email = email or f"user{counter['n']}@example.com"
        return User.objects.create_user(
            email=email, password=kwargs.pop("password", password), **kwargs
        )

    return _make


@pytest.fixture
def make_company(db, make_user):
    def _make(name: str = "Acme LLC", slug: str | None = None, owner=None):
        owner = owner or make_user()
        company, membership, _ = provision_company(name=name, owner_user=owner, slug=slug)
        return company, owner, membership

    return _make


@pytest.fixture
def api() -> APIClient:
    return APIClient()


@pytest.fixture
def auth_client(db):
    """Return an APIClient authenticated as ``user`` scoped to ``company``."""

    def _make(user, company=None):
        client = APIClient()
        access, _refresh, _session = auth_services.issue_tokens(user, company=company)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        if company is not None:
            client.defaults["HTTP_X_COMPANY_ID"] = str(company.id)
        return client

    return _make
