"""Rate limiting (§15): scoped throttling with per-company / per-user buckets.

The views and ``urlpatterns`` below are test-only: they exercise
``apps.common.throttling`` end-to-end (DRF dispatch -> Throttled -> unified
error envelope) without depending on which production viewset has already been
wired with a ``throttle_scope``.
"""

from __future__ import annotations

import pytest
from django.conf import settings as dj_settings
from django.core.cache import cache
from django.test import override_settings
from django.urls import path
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.api.errors import ErrorCode
from apps.common.permissions_drf import HasActiveCompany
from apps.common.throttling import (
    CompanyScopedRateThrottle,
    CompanyWideRateThrottle,
    UserScopedRateThrottle,
    WriteScopedRateThrottle,
)

pytestmark = [pytest.mark.django_db]


# --- test-only views ---------------------------------------------------------
class _CompanyScopedView(APIView):
    permission_classes = [HasActiveCompany]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = "unit_write"

    def get(self, request):
        return Response({"ok": True})

    def post(self, request):
        return Response({"ok": True})


class _CompanyWideView(APIView):
    permission_classes = [HasActiveCompany]
    throttle_classes = [CompanyWideRateThrottle]
    throttle_scope = "bulk_create"

    def post(self, request):
        return Response({"ok": True})


class _UserScopedView(APIView):
    permission_classes = [HasActiveCompany]
    throttle_classes = [UserScopedRateThrottle]
    throttle_scope = "media_presign"

    def post(self, request):
        return Response({"ok": True})


class _WriteOnlyView(APIView):
    permission_classes = [HasActiveCompany]
    throttle_classes = [WriteScopedRateThrottle]
    throttle_scope = "document_upload"

    def get(self, request):
        return Response({"ok": True})

    def post(self, request):
        return Response({"ok": True})


class _ActionMapView(APIView):
    """Mimics a ViewSet action: the per-action map must win over ``throttle_scope``."""

    permission_classes = [HasActiveCompany]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = "unit_write"
    throttle_scope_map = {"change_status": "unit_status"}
    action = "change_status"

    def post(self, request):
        return Response({"ok": True})


class _UnconfiguredScopeView(APIView):
    permission_classes = [HasActiveCompany]
    throttle_classes = [CompanyScopedRateThrottle]
    throttle_scope = "scope_without_a_configured_rate"

    def post(self, request):
        return Response({"ok": True})


class _NoScopeView(APIView):
    permission_classes = [HasActiveCompany]
    throttle_classes = [CompanyScopedRateThrottle]

    def post(self, request):
        return Response({"ok": True})


COMPANY_URL = "/throttle/company/"
COMPANY_WIDE_URL = "/throttle/company-wide/"
USER_URL = "/throttle/user/"
WRITE_ONLY_URL = "/throttle/write-only/"
ACTION_MAP_URL = "/throttle/action-map/"
UNCONFIGURED_URL = "/throttle/unconfigured/"
NO_SCOPE_URL = "/throttle/no-scope/"

urlpatterns = [
    path("throttle/company/", _CompanyScopedView.as_view()),
    path("throttle/company-wide/", _CompanyWideView.as_view()),
    path("throttle/user/", _UserScopedView.as_view()),
    path("throttle/write-only/", _WriteOnlyView.as_view()),
    path("throttle/action-map/", _ActionMapView.as_view()),
    path("throttle/unconfigured/", _UnconfiguredScopeView.as_view()),
    path("throttle/no-scope/", _NoScopeView.as_view()),
]


# --- helpers -----------------------------------------------------------------
def rest_framework_with(**rates) -> dict:
    """Copy the real REST_FRAMEWORK config and override only the given rates."""
    conf = dict(dj_settings.REST_FRAMEWORK)
    conf["DEFAULT_THROTTLE_RATES"] = {**conf.get("DEFAULT_THROTTLE_RATES", {}), **rates}
    return conf


def throttled(**rates):
    """override_settings context binding the test urlconf + tiny rates."""
    return override_settings(ROOT_URLCONF=__name__, REST_FRAMEWORK=rest_framework_with(**rates))


def add_member(company, user):
    from apps.memberships.models import Membership

    return Membership.objects.create(company=company, user=user, status=Membership.Status.ACTIVE)


@pytest.fixture(autouse=True)
def _clear_throttle_cache():
    cache.clear()
    yield
    cache.clear()


# --- tests -------------------------------------------------------------------
def test_second_request_over_limit_returns_429_envelope(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    with throttled(unit_write="1/min"):
        assert client.post(COMPANY_URL).status_code == 200

        resp = client.post(COMPANY_URL)
        assert resp.status_code == 429
        body = resp.json()
        # Stable machine code from the registry (ErrorCode.RATE_LIMITED).
        assert body["error"]["code"] == ErrorCode.RATE_LIMITED
        assert body["error"]["details"]["retry_after"] is not None
        assert int(resp["Retry-After"]) >= 0


def test_throttle_bucket_is_per_company(make_company, auth_client):
    """Company A hitting its limit must not throttle company B (same user)."""
    company_a, owner, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta", owner=owner)
    client_a = auth_client(owner, company_a)
    client_b = auth_client(owner, company_b)

    with throttled(unit_write="1/min"):
        assert client_a.post(COMPANY_URL).status_code == 200
        assert client_a.post(COMPANY_URL).status_code == 429
        # Same human, other tenant -> untouched bucket.
        assert client_b.post(COMPANY_URL).status_code == 200
        assert client_b.post(COMPANY_URL).status_code == 429


def test_company_scoped_bucket_is_also_per_user(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    colleague = make_user("colleague@example.com")
    add_member(company, colleague)

    with throttled(unit_write="1/min"):
        owner_client = auth_client(owner, company)
        assert owner_client.post(COMPANY_URL).status_code == 200
        assert owner_client.post(COMPANY_URL).status_code == 429
        # A different member of the SAME company has their own bucket.
        assert auth_client(colleague, company).post(COMPANY_URL).status_code == 200


def test_company_wide_bucket_is_shared_by_all_members(make_company, make_user, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    colleague = make_user("colleague@example.com")
    add_member(company, colleague)

    with throttled(bulk_create="1/min"):
        assert auth_client(owner, company).post(COMPANY_WIDE_URL).status_code == 200
        # Shared tenant-wide budget: the colleague is throttled too.
        assert auth_client(colleague, company).post(COMPANY_WIDE_URL).status_code == 429


def test_company_wide_bucket_still_isolates_tenants(make_company, auth_client):
    company_a, owner, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta", owner=owner)

    with throttled(bulk_create="1/min"):
        assert auth_client(owner, company_a).post(COMPANY_WIDE_URL).status_code == 200
        assert auth_client(owner, company_a).post(COMPANY_WIDE_URL).status_code == 429
        assert auth_client(owner, company_b).post(COMPANY_WIDE_URL).status_code == 200


def test_user_scoped_bucket_crosses_companies(make_company, auth_client):
    """UserScopedRateThrottle keys on the user only — switching tenant does not reset it."""
    company_a, owner, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta", owner=owner)

    with throttled(media_presign="1/min"):
        assert auth_client(owner, company_a).post(USER_URL).status_code == 200
        assert auth_client(owner, company_b).post(USER_URL).status_code == 429


def test_write_throttle_does_not_limit_reads(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    with throttled(document_upload="1/min"):
        for _ in range(3):
            assert client.get(WRITE_ONLY_URL).status_code == 200
        assert client.post(WRITE_ONLY_URL).status_code == 200
        assert client.post(WRITE_ONLY_URL).status_code == 429
        # Reads stay open even after the write budget is exhausted.
        assert client.get(WRITE_ONLY_URL).status_code == 200


def test_action_scope_map_wins_over_view_scope(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    # unit_write is generous, unit_status is tiny: the action map must be used.
    with throttled(unit_write="1000/min", unit_status="1/min"):
        assert client.post(ACTION_MAP_URL).status_code == 200
        resp = client.post(ACTION_MAP_URL)
        assert resp.status_code == 429
        assert resp.json()["error"]["code"] == ErrorCode.RATE_LIMITED


def test_unconfigured_scope_allows_request_instead_of_500(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    with throttled(unit_write="1/min"):
        for _ in range(3):
            assert client.post(UNCONFIGURED_URL).status_code == 200


def test_view_without_scope_is_not_throttled(make_company, auth_client):
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    with throttled(unit_write="1/min"):
        for _ in range(3):
            assert client.post(NO_SCOPE_URL).status_code == 200


def test_generous_default_rate_does_not_throttle_normal_usage(make_company, auth_client):
    """Guards against flaky suites: the shipped defaults must be very high."""
    company, owner, _ = make_company("Acme", slug="acme")
    client = auth_client(owner, company)

    with throttled(unit_write="10000/min"):
        for _ in range(5):
            assert client.post(COMPANY_URL).status_code == 200
