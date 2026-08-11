"""Phase 10.6 — огоҳӣ, муҳаррики арзёбӣ ва Management Inbox.

Ду мавзӯи асосии файл:

1. **Дедупликатсия (§64).** Ҳамон шароит ҳар қадар ки такрор шавад, ЯК сатр
   мемонад ва танҳо ``occurrence_count`` мебарояд. Ҳамин ки ин шиканад,
   inbox-и роҳбар дар як ҳафта аз ҳазор нусхаи як мушкил пур мешавад.
2. **§132 — ҳеҷ огоҳии «мурда».** Ҳар банди inbox ``source_link``-и пур
   дорад: навъ, ID ва роҳи frontend.
"""

from __future__ import annotations

import datetime as dt
import uuid
from decimal import Decimal

import pytest
from django.core.cache import cache

from apps.common import exceptions as err
from apps.executive import services_alert, services_inbox
from apps.executive.models_alert import (
    AlertSeverity,
    AlertStatus,
    ExecutiveAlert,
    ExecutiveAlertRule,
)
from tests import executive_fixtures as fx

pytestmark = [pytest.mark.django_db, pytest.mark.security]

#: Остонае, ки ТАНҲО лоиҳаи бӯҳронӣ (45 рӯз) аз он мегузарад — лоиҳаи
#: хатарнок 10 рӯз дорад ва солим 0. Бе ин интихоб тестҳои шумора ба
#: рақамҳои сенария вобаста мешуданд.
DELAY_THRESHOLD = "20"


@pytest.fixture(autouse=True)
def _clean_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def world(make_company):
    return fx.ready_portfolio(make_company)


def _client(auth_client, world):
    return auth_client(world["owner"], world["company"])


def _delay_rule(world, **kwargs):
    kwargs.setdefault("threshold", DELAY_THRESHOLD)
    return fx.make_alert_rule(world["company"], **kwargs)


def _clear_delay(world) -> None:
    """Шароитро бартараф мекунад: қафомонии лоиҳаи бӯҳронӣ ба сифр."""
    from apps.construction.models_progress import ProgressSnapshot

    ProgressSnapshot.objects.filter(company=world["company"]).update(schedule_delay_days=0)
    cache.clear()


# =============================================================================
# 1. Дедупликатсия (§64)
# =============================================================================
def test_same_condition_three_times_creates_one_alert(world):
    _delay_rule(world)
    for _ in range(3):
        services_alert.evaluate_rules(world["company"])
    alerts = ExecutiveAlert.objects.filter(company=world["company"])
    assert alerts.count() == 1
    alert = alerts.first()
    assert alert.occurrence_count == 3
    assert alert.project_id == world["critical"].pk
    assert alert.status == AlertStatus.OPEN


def test_evaluate_reports_counters(world):
    _delay_rule(world)
    first = services_alert.evaluate_rules(world["company"])
    assert first["created"] == 1
    assert first["updated"] == 0
    second = services_alert.evaluate_rules(world["company"])
    assert second["created"] == 0
    assert second["updated"] == 1


def test_fingerprint_separates_projects(world):
    # Остонаи паст — ҳам лоиҳаи бӯҳронӣ ва ҳам хатарнок мегузаранд.
    _delay_rule(world, threshold="5")
    services_alert.evaluate_rules(world["company"])
    alerts = ExecutiveAlert.objects.filter(company=world["company"])
    assert alerts.count() == 2
    assert len({alert.fingerprint for alert in alerts}) == 2


# =============================================================================
# 2. Ҳалли ХУДКОР (§65)
# =============================================================================
def test_condition_cleared_auto_resolves(world):
    _delay_rule(world, auto_resolve=True)
    services_alert.evaluate_rules(world["company"])
    _clear_delay(world)
    stats = services_alert.evaluate_rules(world["company"])
    assert stats["resolved"] == 1
    alert = ExecutiveAlert.objects.get(company=world["company"])
    assert alert.status == AlertStatus.RESOLVED
    assert alert.resolved_reason == "condition_cleared"
    assert alert.resolved_at is not None


def test_condition_cleared_without_auto_resolve_flags_for_review(world):
    _delay_rule(world, auto_resolve=False)
    services_alert.evaluate_rules(world["company"])
    _clear_delay(world)
    stats = services_alert.evaluate_rules(world["company"])
    assert stats["resolved"] == 0
    assert stats["flagged"] == 1
    alert = ExecutiveAlert.objects.get(company=world["company"])
    assert alert.status == AlertStatus.OPEN
    assert alert.ready_for_review is True


def test_cooldown_blocks_immediate_recreation(world):
    rule = _delay_rule(world, cooldown_hours=24)
    services_alert.evaluate_rules(world["company"])
    _clear_delay(world)
    services_alert.evaluate_rules(world["company"])  # -> resolved
    # Шароит боз пайдо мешавад, вале cooldown ҳанӯз нагузаштааст.
    from apps.construction.models_progress import ProgressSnapshot

    ProgressSnapshot.objects.filter(company=world["company"], project=world["critical"]).update(
        schedule_delay_days=45
    )
    cache.clear()
    stats = services_alert.evaluate_rules(world["company"])
    assert stats["created"] == 0
    assert rule.cooldown_hours == 24
    assert ExecutiveAlert.objects.filter(company=world["company"]).count() == 1


# =============================================================================
# 3. Матритсаи гузариш ва амалҳо
# =============================================================================
def _one_alert(world) -> ExecutiveAlert:
    _delay_rule(world)
    services_alert.evaluate_rules(world["company"])
    return ExecutiveAlert.objects.get(company=world["company"])


def test_dismiss_without_reason_is_422(auth_client, world):
    alert = _one_alert(world)
    client = _client(auth_client, world)
    response = client.post(f"{fx.ALERTS_URL}{alert.pk}/dismiss/", {"reason": ""}, format="json")
    assert response.status_code == 422, response.data


def test_dismiss_with_reason_succeeds(auth_client, world):
    alert = _one_alert(world)
    client = _client(auth_client, world)
    response = client.post(
        f"{fx.ALERTS_URL}{alert.pk}/dismiss/", {"reason": "дубликати дастӣ"}, format="json"
    )
    assert response.status_code == 200, response.data
    assert response.data["status"] == AlertStatus.DISMISSED
    assert response.data["dismissed_reason"] == "дубликати дастӣ"


def test_repeated_resolve_raises_already_resolved(world):
    alert = _one_alert(world)
    services_alert.acknowledge_alert(alert=alert, actor=world["owner"])
    services_alert.transition_alert(
        alert=alert, to_status=AlertStatus.IN_PROGRESS, actor=world["owner"]
    )
    services_alert.resolve_alert(alert=alert, actor=world["owner"])
    with pytest.raises(err.AlertAlreadyResolved):
        services_alert.resolve_alert(alert=alert, actor=world["owner"])


def test_resolve_endpoint_repeat_returns_409(auth_client, world):
    alert = _one_alert(world)
    client = _client(auth_client, world)
    client.post(f"{fx.ALERTS_URL}{alert.pk}/acknowledge/", {}, format="json")
    client.post(
        f"{fx.ALERTS_URL}{alert.pk}/transition/", {"to_status": "in_progress"}, format="json"
    )
    first = client.post(f"{fx.ALERTS_URL}{alert.pk}/resolve/", {}, format="json")
    assert first.status_code == 200
    second = client.post(f"{fx.ALERTS_URL}{alert.pk}/resolve/", {}, format="json")
    assert second.status_code == 409
    assert second.data["error"]["code"] == "alert_already_resolved"


def test_invalid_transition_is_rejected(world):
    alert = _one_alert(world)
    with pytest.raises(err.AlertTransitionInvalid):
        # ``open -> in_progress`` занҷирро мебурад.
        services_alert.transition_alert(
            alert=alert, to_status=AlertStatus.IN_PROGRESS, actor=world["owner"]
        )


def test_acknowledge_is_idempotent_per_user(world):
    alert = _one_alert(world)
    services_alert.acknowledge_alert(alert=alert, actor=world["owner"])
    services_alert.acknowledge_alert(alert=alert, actor=world["owner"])
    assert alert.acknowledgements.count() == 1
    assert alert.status == AlertStatus.ACKNOWLEDGED


# =============================================================================
# 4. §111 — реестри САФЕДи метрика
# =============================================================================
def test_unknown_metric_in_rule_is_rejected(auth_client, world):
    client = _client(auth_client, world)
    response = client.post(
        fx.ALERT_RULES_URL,
        {
            "code": "bad_rule",
            "name": "Қоидаи вайрон",
            "category": "schedule",
            "metric": "os.system",
            "operator": "gt",
            "threshold": "1",
        },
        format="json",
    )
    # Валидатсияи СХЕМА (DRF) 400 медиҳад — қоида умуман сохта намешавад.
    assert response.status_code == 400, response.data
    assert response.data["error"]["code"] == "validation_error"
    assert not ExecutiveAlertRule.objects.filter(company=world["company"]).exists()


def test_known_metric_is_accepted(auth_client, world):
    client = _client(auth_client, world)
    response = client.post(
        fx.ALERT_RULES_URL,
        {
            "code": "delay_rule",
            "name": "Қафомонӣ",
            "category": "schedule",
            "metric": "schedule.delay_days",
            "operator": "gt",
            "threshold": "20",
            "severity": "high",
        },
        format="json",
    )
    assert response.status_code == 201, response.data
    assert response.data["metric"] == "schedule.delay_days"


def test_metric_registry_endpoint_lists_whitelist(auth_client, world):
    from apps.executive.alert_metrics import ALERT_METRICS

    response = _client(auth_client, world).get(fx.ALERT_METRICS_URL)
    assert response.status_code == 200
    assert {row["code"] for row in response.data} == set(ALERT_METRICS)


def test_rule_with_metric_removed_from_registry_is_skipped(world):
    """Қоидаи вайрон муҳаррикро НАМЕШИКАНАД — танҳо шумурда мешавад."""
    ExecutiveAlertRule.objects.create(
        company=world["company"],
        code="orphan",
        name="Ятим",
        category="schedule",
        metric="metric.that.was.removed",
        operator="gt",
        threshold=Decimal("1"),
    )
    stats = services_alert.evaluate_rules(world["company"])
    assert stats["skipped"] == 1
    assert stats["created"] == 0


# =============================================================================
# 5. Scope ва cross-tenant
# =============================================================================
def test_alert_of_project_outside_scope_is_404(auth_client, world, make_user):
    alert = _one_alert(world)  # лоиҳаи бӯҳронӣ
    user = make_user()
    fx.staff_member(world["company"], user, role="project_manager")
    fx.assign_to_project(world["company"], user, world["healthy"])
    client = auth_client(user, world["company"])
    listed = client.get(fx.ALERTS_URL)
    assert listed.status_code == 200
    assert str(alert.pk) not in {row["id"] for row in listed.data["results"]}
    assert client.get(f"{fx.ALERTS_URL}{alert.pk}/").status_code == 404


def test_cross_tenant_alert_is_404(auth_client, world, make_company):
    other = fx.ready_portfolio(make_company, name="Ширкати бегона", slug="alien-alert")
    fx.make_alert_rule(other["company"], threshold=DELAY_THRESHOLD)
    services_alert.evaluate_rules(other["company"])
    alien = ExecutiveAlert.objects.get(company=other["company"])
    client = _client(auth_client, world)
    assert client.get(f"{fx.ALERTS_URL}{alien.pk}/").status_code == 404
    assert client.get(f"{fx.ALERTS_URL}{uuid.uuid4()}/").status_code == 404


# =============================================================================
# 6. §132 — ``source_link`` барои ҲАР навъи огоҳӣ
# =============================================================================
def test_rule_alert_has_source_link(auth_client, world):
    alert = _one_alert(world)
    body = _client(auth_client, world).get(f"{fx.ALERTS_URL}{alert.pk}/").data
    assert body["source_link"]["type"] == "project"
    assert body["source_link"]["id"] == str(world["critical"].pk)


def test_manual_alert_requires_source_link(auth_client, world):
    client = _client(auth_client, world)
    bad = client.post(
        fx.ALERTS_URL,
        {
            "category": "compliance",
            "severity": "warning",
            "title_key": "executive.alert.manual.audit",
            "source_type": "",
            "source_id": "",
        },
        format="json",
    )
    assert bad.status_code in (400, 422)


def test_every_inbox_item_has_a_source_link(auth_client, world):
    _one_alert(world)
    fx.make_risk(
        world["company"],
        probability=5,
        impact=5,
        project=world["critical"],
        due_date=dt.date(2020, 1, 1),
    )
    response = _client(auth_client, world).get(fx.INBOX_URL)
    assert response.status_code == 200
    items = [item for section in response.data["sections"].values() for item in section]
    assert items, "inbox бояд ҳадди аққал як банд дошта бошад"
    for item in items:
        link = item["source_link"]
        assert link["type"], item
        assert link["id"], item
        # §132 — банди «мурда» манъ аст: URL бояд ҳақиқӣ бошад.
        assert link["url"].startswith("/"), item


# =============================================================================
# 7. Inbox — бахшҳо ва «тасдиқҳои интизории ман» (§66)
# =============================================================================
def _purchase_request(world, *, status="in_review", amount="5000.00"):
    from apps.procurement.models_requests import PurchaseRequest

    return PurchaseRequest.objects.create(
        company=world["company"],
        number=f"PR-{fx.next_seq():05d}",
        project=world["healthy"],
        required_date=fx.TODAY + dt.timedelta(days=10),
        status=status,
        total_estimated=Decimal(amount),
    )


def test_inbox_has_all_sections(auth_client, world):
    response = _client(auth_client, world).get(fx.INBOX_URL)
    assert response.status_code == 200
    assert set(response.data["sections"]) == set(services_inbox.INBOX_SECTIONS)
    assert set(response.data["counts"]) == set(services_inbox.INBOX_SECTIONS)


def test_pending_approvals_appear_only_for_the_matching_user(auth_client, world, make_user):
    from apps.procurement.models_foundation import ApprovalDocumentType

    request_doc = _purchase_request(world)
    fx.approval_policy(world["company"], ApprovalDocumentType.PURCHASE_REQUEST, role="owner")

    owner_inbox = _client(auth_client, world).get(fx.INBOX_URL)
    awaiting = owner_inbox.data["sections"]["awaiting_my_decision"]
    assert [item["id"] for item in awaiting] == [str(request_doc.pk)]
    assert awaiting[0]["kind"] == "approval"
    assert awaiting[0]["source_link"]["url"] == f"/procurement/requests/{request_doc.pk}"

    # Корбари дигар ба қадами ``owner`` мувофиқ намеояд.
    other = make_user()
    fx.staff_member(world["company"], other, role="project_manager")
    fx.assign_to_project(world["company"], other, world["healthy"])
    other_inbox = auth_client(other, world["company"]).get(fx.INBOX_URL)
    assert other_inbox.data["sections"]["awaiting_my_decision"] == []


def test_pending_approvals_service_is_exported_from_procurement(world):
    """§66 — муҳаррики нав НЕСТ: функсия дар домени тасдиқ зиндагӣ мекунад."""
    from apps.procurement.models_foundation import ApprovalDocumentType
    from apps.procurement.services_approvals import pending_approvals_for

    request_doc = _purchase_request(world)
    fx.approval_policy(world["company"], ApprovalDocumentType.PURCHASE_REQUEST, role="owner")
    rows = pending_approvals_for(world["membership"])
    assert len(rows) == 1
    assert rows[0]["source_id"] == str(request_doc.pk)
    assert rows[0]["document_type"] == "PR"
    assert rows[0]["step_sequence"] == 1


def test_approved_document_leaves_the_inbox(world):
    from apps.procurement.models_foundation import ApprovalDecision, ApprovalDocumentType
    from apps.procurement.services_approvals import pending_approvals_for

    request_doc = _purchase_request(world)
    policy = fx.approval_policy(
        world["company"], ApprovalDocumentType.PURCHASE_REQUEST, role="owner"
    )
    ApprovalDecision.objects.create(
        company=world["company"],
        document_type=ApprovalDocumentType.PURCHASE_REQUEST,
        document_id=request_doc.pk,
        step=policy.steps.first(),
        approver=world["owner"],
        decision=ApprovalDecision.Decision.APPROVED,
    )
    assert pending_approvals_for(world["membership"]) == []


def test_critical_section_holds_alerts_and_risks(auth_client, world):
    _delay_rule(world, severity="critical")
    services_alert.evaluate_rules(world["company"])
    fx.make_risk(world["company"], probability=5, impact=5, project=world["critical"])
    response = _client(auth_client, world).get(fx.INBOX_URL)
    kinds = {item["kind"] for item in response.data["sections"]["critical"]}
    assert kinds == {"alert", "risk"}


def test_inbox_section_filter(auth_client, world):
    response = _client(auth_client, world).get(f"{fx.INBOX_URL}?section=critical")
    assert response.status_code == 200
    assert set(response.data["sections"]) == {"critical"}
    bad = _client(auth_client, world).get(f"{fx.INBOX_URL}?section=nope")
    assert bad.status_code == 422


# =============================================================================
# 8. Огоҳиномаи in-app барои огоҳии КРИТИКӢ
# =============================================================================
def test_critical_alert_creates_one_notification(world, django_capture_on_commit_callbacks):
    from apps.notifications.models import Notification

    _delay_rule(world, severity=AlertSeverity.CRITICAL)
    with django_capture_on_commit_callbacks(execute=True):
        services_alert.evaluate_rules(world["company"])
    rows = Notification.objects.filter(company=world["company"], type="executive.alert.created")
    assert rows.count() == 1
    assert rows.first().recipient_id == world["owner"].pk
    # Матни огоҳӣ ба ҷисм НАМЕРАВАД (қарордоди Phase 5–9).
    assert rows.first().body == ""

    # Такрори ҳамон шароит огоҳиномаи ДУЮМ намесозад (§64).
    with django_capture_on_commit_callbacks(execute=True):
        services_alert.evaluate_rules(world["company"])
    assert rows.count() == 1


def test_warning_alert_creates_no_notification(world, django_capture_on_commit_callbacks):
    from apps.notifications.models import Notification

    _delay_rule(world, severity=AlertSeverity.WARNING)
    with django_capture_on_commit_callbacks(execute=True):
        services_alert.evaluate_rules(world["company"])
    assert not Notification.objects.filter(
        company=world["company"], type="executive.alert.created"
    ).exists()
