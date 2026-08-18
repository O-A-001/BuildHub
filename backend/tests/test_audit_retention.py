"""Audit retention (§16): the cleanup task must be safe by default.

Safety properties under test: disabled unless explicitly enabled, dry-run
reports without deleting, protected events (critical severity / auth.* role.*
membership.*) are never removed, and a per-company run never touches another
tenant's log.
"""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.test import override_settings
from django.utils import timezone

from apps.audit.models import AuditEvent
from apps.audit.retention import cleanup_audit_events

pytestmark = [pytest.mark.django_db]


def make_event(action: str, *, days_ago: int, company=None, severity="info") -> AuditEvent:
    return AuditEvent.objects.create(
        company=company,
        action=action,
        severity=severity,
        occurred_at=timezone.now() - timedelta(days=days_ago),
    )


def actions_left() -> set[str]:
    return set(AuditEvent.objects.values_list("action", flat=True))


# --- disabled by default -----------------------------------------------------
def test_disabled_by_default_deletes_nothing(db):
    make_event("unit.updated", days_ago=800)
    make_event("unit.created", days_ago=900)

    result = cleanup_audit_events()

    assert result["enabled"] is False
    assert result["reason"] == "disabled"
    assert result["deleted"] == 0
    assert result["would_delete"] == 2
    assert AuditEvent.objects.count() == 2


@override_settings(AUDIT_RETENTION_DAYS=30)
def test_disabled_flag_wins_over_explicit_arguments(db):
    make_event("unit.updated", days_ago=400)

    result = cleanup_audit_events(days=1, dry_run=False)

    assert result["reason"] == "disabled"
    assert AuditEvent.objects.count() == 1


# --- dry run -----------------------------------------------------------------
@override_settings(AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=30)
def test_dry_run_reports_without_deleting(db):
    make_event("unit.updated", days_ago=100)
    make_event("unit.created", days_ago=200)
    make_event("unit.viewed", days_ago=1)  # inside the window

    result = cleanup_audit_events(dry_run=True)

    assert result["reason"] == "dry_run"
    assert result["would_delete"] == 2
    assert result["deleted"] == 0
    assert result["scanned"] == 2
    assert AuditEvent.objects.count() == 3


@override_settings(
    AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=30, AUDIT_RETENTION_DRY_RUN=True
)
def test_dry_run_can_be_forced_from_settings(db):
    make_event("unit.updated", days_ago=100)

    result = cleanup_audit_events()

    assert result["dry_run"] is True
    assert result["deleted"] == 0
    assert AuditEvent.objects.count() == 1


# --- protected events --------------------------------------------------------
@override_settings(AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=30)
def test_protected_action_prefixes_are_never_deleted(db):
    make_event("auth.login_failed", days_ago=500)
    make_event("role.assigned", days_ago=500)
    make_event("membership.invited", days_ago=500)
    make_event("unit.updated", days_ago=500)

    result = cleanup_audit_events()

    assert result["protected"] == 3
    assert result["deleted"] == 1
    assert actions_left() == {"auth.login_failed", "role.assigned", "membership.invited"}


@override_settings(AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=30)
def test_critical_severity_is_never_deleted(db):
    make_event("unit.deleted", days_ago=500, severity=AuditEvent.Severity.CRITICAL)
    make_event("unit.updated", days_ago=500, severity=AuditEvent.Severity.WARNING)

    result = cleanup_audit_events()

    assert result["deleted"] == 1
    assert actions_left() == {"unit.deleted"}


@override_settings(
    AUDIT_RETENTION_ENABLED=True,
    AUDIT_RETENTION_DAYS=30,
    AUDIT_PROTECTED_ACTIONS=["auth.*", "permission"],
)
def test_protected_prefixes_are_configurable_and_normalized(db):
    """Settings рӯйхатро ДАРОЗ мекунад — ва ``auth.*``/``permission`` як шакл мешаванд."""
    make_event("auth.login", days_ago=500)
    make_event("permission.granted", days_ago=500)
    make_event("unit.updated", days_ago=500)  # ҳеҷ префикси муҳофизатшуда

    result = cleanup_audit_events()

    assert result["deleted"] == 1
    assert actions_left() == {"auth.login", "permission.granted"}


@override_settings(
    AUDIT_RETENTION_ENABLED=True,
    AUDIT_RETENTION_DAYS=30,
    AUDIT_PROTECTED_ACTIONS=["auth"],
)
def test_settings_cannot_strip_the_default_protected_prefixes(db):
    """Рӯйхати танг дар settings ҳимояи пешфарзро БАРДОШТА НАМЕТАВОНАД.

    Регрессия: ``get_protected_actions`` пештар ``return prefixes or DEFAULT``
    мекард, яъне ``AUDIT_PROTECTED_ACTIONS=["auth"]`` ҳимояи ``role.`` ва
    ``membership.``-ро хомӯшона мебардошт — дар ҳоле ки docstring-и модул
    онҳоро «ҲЕҶ ГОҲ ҳазф намешаванд» эълон мекунад.
    """
    make_event("auth.login", days_ago=500)
    make_event("role.assigned", days_ago=500)
    make_event("membership.invited", days_ago=500)
    make_event("unit.updated", days_ago=500)

    result = cleanup_audit_events()

    assert result["deleted"] == 1
    assert actions_left() == {"auth.login", "role.assigned", "membership.invited"}


@override_settings(AUDIT_PROTECTED_ACTIONS=["auth"])
def test_get_protected_actions_extends_never_replaces():
    from apps.audit.retention import DEFAULT_PROTECTED_ACTIONS, get_protected_actions

    assert set(DEFAULT_PROTECTED_ACTIONS) <= set(get_protected_actions())


# --- happy path --------------------------------------------------------------
@override_settings(AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=30)
def test_old_events_deleted_and_recent_kept(db):
    make_event("unit.updated", days_ago=31)
    make_event("unit.updated", days_ago=365)
    keep = make_event("unit.created", days_ago=29)

    result = cleanup_audit_events()

    assert result["deleted"] == 2
    assert list(AuditEvent.objects.values_list("id", flat=True)) == [keep.id]


@override_settings(AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=30)
def test_deletion_runs_in_batches(db):
    for i in range(7):
        make_event(f"unit.updated.{i}", days_ago=100)

    result = cleanup_audit_events(batch_size=2)

    assert result["deleted"] == 7
    assert AuditEvent.objects.count() == 0


@override_settings(AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=0)
def test_non_positive_retention_days_is_refused(db):
    make_event("unit.updated", days_ago=500)

    result = cleanup_audit_events()

    assert result["reason"] == "invalid_retention_days"
    assert result["deleted"] == 0
    assert AuditEvent.objects.count() == 1


# --- tenant scoping ----------------------------------------------------------
@override_settings(AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=30)
def test_company_scoped_run_never_touches_another_tenant(make_company):
    company_a, _, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    make_event("unit.updated", days_ago=500, company=company_a)
    make_event("unit.updated", days_ago=500, company=company_b)
    make_event("unit.updated", days_ago=500, company=None)  # platform-level

    result = cleanup_audit_events(company_id=str(company_a.id))

    assert result["company_id"] == str(company_a.id)
    assert result["deleted"] == 1
    assert AuditEvent.objects.filter(company=company_a, action="unit.updated").count() == 0
    assert AuditEvent.objects.filter(company=company_b, action="unit.updated").count() == 1
    assert AuditEvent.objects.filter(company__isnull=True, action="unit.updated").count() == 1


@override_settings(AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=30)
def test_global_run_covers_every_company(make_company):
    company_a, _, _ = make_company("Alpha", slug="alpha")
    company_b, _, _ = make_company("Beta", slug="beta")
    make_event("unit.updated", days_ago=500, company=company_a)
    make_event("unit.updated", days_ago=500, company=company_b)

    result = cleanup_audit_events()

    assert result["deleted"] == 2
    assert AuditEvent.objects.filter(action="unit.updated").count() == 0


@override_settings(AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=3650)
def test_per_company_days_policy_overrides_the_global_one(make_company):
    company_a, _, _ = make_company("Alpha", slug="alpha")
    make_event("unit.updated", days_ago=500, company=company_a)

    with override_settings(AUDIT_RETENTION_COMPANY_DAYS={str(company_a.id): 30}):
        result = cleanup_audit_events(company_id=str(company_a.id))

    assert result["retention_days"] == 30
    assert result["deleted"] == 1


@override_settings(AUDIT_RETENTION_ENABLED=True, AUDIT_RETENTION_DAYS=30)
def test_provisioning_audit_trail_is_untouched(make_company):
    """Fresh company.provisioned events are inside the window -> kept."""
    company, _, _ = make_company("Alpha", slug="alpha")
    before = AuditEvent.objects.filter(company=company).count()

    cleanup_audit_events()

    assert AuditEvent.objects.filter(company=company).count() == before
