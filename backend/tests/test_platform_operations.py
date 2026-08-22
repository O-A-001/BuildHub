"""Phase 17.6 — амалиёти платформа: cross-tenant, вазифаҳои ноком, саломатӣ.

Ин файл маҳз он чизҳоеро месанҷад, ки бе онҳо панел ваъдаи ДУРӮҒ медод:

* феҳристи «диққат талаб мекунад» ҲАР ДУ ширкатро мебинад, на танҳо якеро,
  ва ҳар сатр ``company_id``-и ДУРУСТ дорад;
* ҷадвали «вазифаҳои ноком» аз сигнали ВОҚЕИИ Celery пур мешавад — тест
  худи васлшавии ``task_failure``-ро месанҷад, вагарна ҷадвал холӣ мемонад
  ва «ҳеҷ хато нест»-и дурӯғ мегуфт;
* ҷавоби cross-tenant мазмуни муштариро ФОШ НАМЕКУНАД (payload-и webhook,
  матни огоҳинома, почта);
* ``/health/ready/`` broker-ро воқеан месанҷад, на танҳо база ва кэш.
"""

from __future__ import annotations

import datetime as dt

import pytest
from django.utils import timezone

from apps.health import checks as health_checks
from apps.integrations import services_overview as overview
from apps.integrations.models import (
    ApiKey,
    ApiKeyStatus,
    WebhookDelivery,
    WebhookDeliveryStatus,
    WebhookEndpoint,
    WebhookEndpointStatus,
)
from apps.notifications.models import DeliveryAttempt, Notification
from apps.platform_admin import services_operations as ops
from apps.platform_admin import signals_celery
from apps.platform_admin.constants import (
    PLATFORM_PERMISSIONS,
    PlatformPermission,
    PlatformRole,
)
from apps.platform_admin.models import TaskFailure
from tests.test_platform_admin import error_code, make_platform_user, platform_client

pytestmark = [pytest.mark.django_db]

OPERATIONS_URL = "/api/v1/platform/operations/"
ATTENTION_URL = "/api/v1/platform/operations/attention/"
WEBHOOK_URL = "/api/v1/platform/operations/webhook-deliveries/"
NOTIFICATION_URL = "/api/v1/platform/operations/notification-deliveries/"
TASK_FAILURES_URL = "/api/v1/platform/operations/task-failures/"
HEALTH_URL = "/api/v1/platform/operations/health/"


# =============================================================================
# Ёридиҳандаҳо
# =============================================================================
def make_endpoint(company, *, name: str, status: str, failures: int = 0) -> WebhookEndpoint:
    return WebhookEndpoint.objects.create(
        company=company,
        name=name,
        url="https://example.invalid/hook",
        secret_encrypted="x",
        events=["project.created"],
        status=status,
        consecutive_failures=failures,
        disabled_at=timezone.now()
        if status == WebhookEndpointStatus.DISABLED_BY_FAILURES
        else None,
    )


def make_delivery(company, endpoint, *, status: str, event_code: str = "project.created"):
    return WebhookDelivery.objects.create(
        company=company,
        endpoint=endpoint,
        event_code=event_code,
        # Дар payload қасдан маълумоти «муштарӣ» гузошта мешавад: тест месанҷад,
        # ки он ба ҷавоби cross-tenant НАМЕАФТАД.
        payload={"secret_customer_field": "МАХФӢ-42"},
        status=status,
        attempt_count=5,
        response_status=500,
        response_snippet="БАДАНИ-ҶАВОБИ-СЕРВЕРИ-МУШТАРӢ",
        error_message="connection refused",
    )


def make_notification_attempt(company, user, *, status: str, channel: str = "email"):
    notification = Notification.objects.create(
        company=company,
        recipient=user,
        type="invoice_issued",
        title="МАВЗӮИ-МАХФӢ",
        body="МАТНИ-МАХФИИ-ПАЁМ",
        data={"secret": "МАХФӢ"},
    )
    return DeliveryAttempt.objects.create(
        notification=notification,
        channel=channel,
        provider="smtp",
        status=status,
        attempt=1,
        error_code="smtp_timeout",
        failed_at=timezone.now() if status == DeliveryAttempt.Status.FAILED else None,
    )


# =============================================================================
# 1. Феҳристи «диққат талаб мекунад» — ВОҚЕАН cross-tenant
# =============================================================================
def test_attention_feed_sees_every_company(make_company):
    """Ду ширкат — ду сатр. Маҳз ин чизест, ки ``build_overview`` НАМЕТАВОНИСТ."""
    company_a, _owner_a, _m = make_company(name="Alpha", slug="alpha")
    company_b, _owner_b, _m = make_company(name="Beta", slug="beta")
    make_endpoint(
        company_a, name="A-hook", status=WebhookEndpointStatus.DISABLED_BY_FAILURES, failures=7
    )
    make_endpoint(
        company_b, name="B-hook", status=WebhookEndpointStatus.DISABLED_BY_FAILURES, failures=3
    )

    feed = ops.attention_feed()

    by_company = {row["company_id"]: row for row in feed["items"]}
    assert set(by_company) == {str(company_a.pk), str(company_b.pk)}
    assert by_company[str(company_a.pk)]["company_name"] == "Alpha"
    assert by_company[str(company_a.pk)]["context"]["consecutive_failures"] == 7
    assert by_company[str(company_b.pk)]["context"]["consecutive_failures"] == 3
    assert feed["by_severity"]["critical"] == 2


def test_attention_feed_reuses_the_tenant_codes(make_company):
    """Кодҳо аз ҳамон реестри ``services_overview`` меоянд, на аз нусхаи нав."""
    company, _owner, membership = make_company()
    endpoint = make_endpoint(company, name="hook", status=WebhookEndpointStatus.ACTIVE)
    make_delivery(company, endpoint, status=WebhookDeliveryStatus.EXHAUSTED)
    ApiKey.objects.create(
        company=company,
        membership=membership,
        name="key",
        prefix="bh_test1",
        secret_hash="h" * 64,
        status=ApiKeyStatus.ACTIVE,
        expires_at=timezone.now() + dt.timedelta(days=3),
    )

    codes = {row["code"] for row in ops.attention_feed()["items"]}
    assert codes == {
        overview.AttentionCode.DELIVERY_EXHAUSTED,
        overview.AttentionCode.API_KEY_EXPIRING,
    }


def test_tenant_overview_shape_is_unchanged(make_company):
    """Рефактор набояд ҷавоби tenant-и оддиро тағйир диҳад.

    ``company_id``/``company_name`` танҳо дар роҳи платформа зоҳир мешаванд;
    дар ``build_overview`` онҳо НАБОЯД бошанд — вагарна қарордоди
    ``/integrations/overview/`` мешикаст.
    """
    company, _owner, _m = make_company()
    make_endpoint(company, name="hook", status=WebhookEndpointStatus.DISABLED_BY_FAILURES)

    rows = overview.build_overview(company)["attention"]
    assert rows and "company_id" not in rows[0] and "company_name" not in rows[0]


def test_attention_feed_filters_by_severity(make_company):
    company, _owner, _m = make_company()
    endpoint = make_endpoint(
        company, name="hook", status=WebhookEndpointStatus.DISABLED_BY_FAILURES
    )
    make_delivery(company, endpoint, status=WebhookDeliveryStatus.EXHAUSTED)

    only_critical = ops.attention_feed({"severity": "critical"})
    assert {row["severity"] for row in only_critical["items"]} == {"critical"}
    assert only_critical["total"] == 1


# =============================================================================
# 2. Таҳвили webhook — cross-tenant ва БЕ мазмуни муштарӣ
# =============================================================================
def test_webhook_delivery_rows_never_leak_payload(make_company):
    company, _owner, _m = make_company()
    endpoint = make_endpoint(company, name="hook", status=WebhookEndpointStatus.ACTIVE)
    make_delivery(company, endpoint, status=WebhookDeliveryStatus.FAILED)

    row = ops.webhook_delivery_rows(ops.webhook_delivery_queryset())[0]

    assert "payload" not in row
    assert "response_snippet" not in row
    assert row["response_status"] == 500
    assert row["company_name"] == company.name
    # Дар ҳеҷ як қимат матни махфӣ набояд бошад.
    assert all("МАХФӢ" not in str(value) for value in row.values())


def test_webhook_delivery_queryset_defaults_to_failures_only(make_company):
    company, _owner, _m = make_company()
    endpoint = make_endpoint(company, name="hook", status=WebhookEndpointStatus.ACTIVE)
    make_delivery(company, endpoint, status=WebhookDeliveryStatus.SUCCEEDED, event_code="a.ok")
    make_delivery(company, endpoint, status=WebhookDeliveryStatus.FAILED, event_code="a.bad")

    codes = {row.event_code for row in ops.webhook_delivery_queryset()}
    assert codes == {"a.bad"}


def test_unknown_status_filter_is_rejected(make_company):
    """Хатои имло набояд рӯйхати ПУРРАро ҳамчун «ҳама ноком» нишон диҳад."""
    from apps.common import exceptions as err

    with pytest.raises(err.ValidationError):
        ops.webhook_delivery_queryset({"status": "faild"})


# =============================================================================
# 3. Таҳвили огоҳинома — БЕ матн ва БЕ почта
# =============================================================================
def test_notification_rows_never_leak_message_body(make_company):
    company, owner, _m = make_company()
    make_notification_attempt(company, owner, status=DeliveryAttempt.Status.FAILED)

    row = ops.notification_delivery_rows(ops.notification_delivery_queryset())[0]

    assert row["notification_type"] == "invoice_issued"
    assert row["error_code"] == "smtp_timeout"
    assert row["company_id"] == company.pk
    assert "title" not in row and "body" not in row and "data" not in row
    assert "email" not in row and "recipient_email" not in row
    assert all("МАХФ" not in str(value) for value in row.values())


def test_notification_queryset_is_cross_tenant(make_company):
    company_a, owner_a, _m = make_company(name="Alpha", slug="alpha")
    company_b, owner_b, _m = make_company(name="Beta", slug="beta")
    make_notification_attempt(company_a, owner_a, status=DeliveryAttempt.Status.FAILED)
    make_notification_attempt(company_b, owner_b, status=DeliveryAttempt.Status.FAILED)

    rows = ops.notification_delivery_rows(ops.notification_delivery_queryset())
    assert {row["company_id"] for row in rows} == {company_a.pk, company_b.pk}


# =============================================================================
# 4. Вазифаҳои ноками Celery — васли ВОҚЕИИ сигнал
# =============================================================================
def test_task_failure_signal_is_actually_connected():
    """Бе ин тест ҷадвал метавонист то абад холӣ монад.

    ``AppConfig.ready()`` дар оғози Django иҷро мешавад; агар касе рӯзе он
    сатрро бардорад, панел «ҳеҷ хато нест» мегуфт ва ҳеҷ тест инро намедид.
    """
    assert signals_celery.is_connected()


def test_signal_handler_writes_a_row():
    """Handler-ро маҳз ҳамон тавре даъват мекунем, ки Celery мекунад."""
    sender = type("FakeTask", (), {"name": "apps.demo.tasks.boom", "queue": "maintenance"})()

    signals_celery.on_task_failure(sender=sender, task_id="abc-123", exception=ValueError("плохо"))

    row = TaskFailure.objects.get(task_name="apps.demo.tasks.boom")
    assert row.exception_class == "ValueError"
    assert row.queue == "maintenance"
    assert row.last_task_id == "abc-123"
    assert row.occurrences == 1


def test_repeated_failures_aggregate_instead_of_flooding():
    """Даҳ нокомии якхела як сатр мемонанд — вагарна ҷадвал варам мекард."""
    for index in range(10):
        signals_celery.record_failure(
            task_name="apps.demo.tasks.boom",
            exception_class="ValueError",
            message=f"кӯшиши {index}",
            task_id=f"id-{index}",
        )

    row = TaskFailure.objects.get(task_name="apps.demo.tasks.boom")
    assert TaskFailure.objects.count() == 1
    assert row.occurrences == 10
    assert row.last_task_id == "id-9"


def test_a_new_failure_reopens_a_resolved_row(make_user):
    """Хатои баргашта набояд зери қарори дирӯза пинҳон монад."""
    user, _membership = make_platform_user(make_user)
    row = signals_celery.record_failure(
        task_name="apps.demo.tasks.boom", exception_class="ValueError"
    )
    ops.resolve_task_failure(row, actor=user, note="ислоҳ шуд")
    assert TaskFailure.objects.get(pk=row.pk).resolved_at is not None

    signals_celery.record_failure(task_name="apps.demo.tasks.boom", exception_class="ValueError")

    refreshed = TaskFailure.objects.get(pk=row.pk)
    assert refreshed.resolved_at is None
    assert refreshed.resolved_by_id is None
    assert refreshed.occurrences == 2


def test_scrub_removes_email_and_secrets():
    """Матни истисно ба панели cross-tenant меравад — он бояд тоза бошад."""
    dirty = "SMTP rejected boss@customer.tj token=abcdefghijklmnopqrstuvwxyz123"
    clean = signals_celery.scrub(dirty)

    assert "boss@customer.tj" not in clean
    assert "abcdefghijklmnopqrstuvwxyz123" not in clean
    assert "[email]" in clean and "[redacted]" in clean


def test_handler_never_raises_on_broken_input():
    """Худи handler набояд хатои дуюмро ба болои хатои аслӣ гузорад."""
    signals_celery.on_task_failure(sender=None, task_id=None, exception=None)
    assert TaskFailure.objects.filter(exception_class="Unknown").exists()


def test_resolve_is_idempotent(make_user):
    user, _membership = make_platform_user(make_user)
    row = signals_celery.record_failure(task_name="t", exception_class="E")

    first = ops.resolve_task_failure(row, actor=user, note="як")
    second = ops.resolve_task_failure(first, actor=user, note="ду")

    assert second.resolve_note == "як"
    assert second.resolved_at == first.resolved_at


# =============================================================================
# 5. Ҷамъбаст ва сарҳадҳои HTTP
# =============================================================================
def test_operations_summary_counts_are_exact(make_company):
    company, owner, _m = make_company()
    endpoint = make_endpoint(
        company, name="hook", status=WebhookEndpointStatus.DISABLED_BY_FAILURES
    )
    make_delivery(company, endpoint, status=WebhookDeliveryStatus.EXHAUSTED)
    make_delivery(company, endpoint, status=WebhookDeliveryStatus.SUCCEEDED, event_code="ok")
    make_notification_attempt(company, owner, status=DeliveryAttempt.Status.FAILED)
    signals_celery.record_failure(task_name="t", exception_class="E")

    snapshot = ops.operations_summary()

    assert snapshot["webhook_endpoints_disabled"] == 1
    assert snapshot["webhook_deliveries_exhausted"] == 1
    assert snapshot["webhook_deliveries_succeeded"] == 1
    assert snapshot["notification_attempts_failed"] == 1
    assert snapshot["task_failures_open"] == 1
    assert snapshot["task_failures_resolved"] == 0


@pytest.mark.api
def test_every_operations_endpoint_answers(make_user):
    user, _membership = make_platform_user(make_user)
    client = platform_client(user)

    for url in (OPERATIONS_URL, ATTENTION_URL, WEBHOOK_URL, NOTIFICATION_URL, TASK_FAILURES_URL):
        assert client.get(url).status_code == 200, url


@pytest.mark.api
def test_support_role_can_read_operations(make_user):
    """Мушкили ТЕХНИКӢ саволи молиявӣ нест — дастгирӣ бояд онро бубинад."""
    user, membership = make_platform_user(make_user, role=PlatformRole.SUPPORT)
    assert membership.role == PlatformRole.SUPPORT
    assert PlatformPermission.OPERATIONS_VIEW in PLATFORM_PERMISSIONS[PlatformRole.SUPPORT]
    assert platform_client(user).get(OPERATIONS_URL).status_code == 200


@pytest.mark.security
@pytest.mark.api
def test_read_endpoints_reject_writes(make_user):
    user, _membership = make_platform_user(make_user)
    response = platform_client(user).post(ATTENTION_URL, {}, format="json")
    assert response.status_code in (403, 405)


@pytest.mark.security
@pytest.mark.api
def test_non_platform_user_gets_404(make_user):
    """Мавҷудияти сарҳади платформа набояд ошкор шавад."""
    from rest_framework.test import APIClient

    from apps.authentication import services as auth_services

    outsider = make_user()
    client = APIClient()
    access, _refresh, _session = auth_services.issue_tokens(outsider)
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    response = client.get(OPERATIONS_URL)
    assert response.status_code == 404
    assert error_code(response) == "not_found"


@pytest.mark.api
def test_resolve_endpoint_marks_the_row(make_user):
    user, _membership = make_platform_user(make_user)
    row = signals_celery.record_failure(task_name="apps.demo.tasks.boom", exception_class="E")

    response = platform_client(user).post(
        f"{TASK_FAILURES_URL}{row.pk}/resolve/", {"note": "restart"}, format="json"
    )

    assert response.status_code == 200
    assert response.json()["resolved_at"] is not None
    assert TaskFailure.objects.get(pk=row.pk).resolved_by_id == user.pk


@pytest.mark.api
def test_task_failure_list_hides_resolved_by_default(make_user):
    user, _membership = make_platform_user(make_user)
    row = signals_celery.record_failure(task_name="t", exception_class="E")
    ops.resolve_task_failure(row, actor=user)

    open_rows = platform_client(user).get(TASK_FAILURES_URL).json()["results"]
    resolved_rows = (
        platform_client(user).get(f"{TASK_FAILURES_URL}?resolved=true").json()["results"]
    )

    assert open_rows == []
    assert len(resolved_rows) == 1


@pytest.mark.api
def test_hours_out_of_range_is_rejected(make_user):
    user, _membership = make_platform_user(make_user)
    response = platform_client(user).get(f"{WEBHOOK_URL}?hours=999999")
    assert response.status_code == 400


# =============================================================================
# 6. Саломатии платформа
# =============================================================================
@pytest.mark.api
def test_platform_health_reports_every_dependency(make_user, monkeypatch):
    """Ping-и worker дар тест сохта мешавад — ҳеҷ broker-и воқеӣ лозим нест."""
    monkeypatch.setattr(
        health_checks,
        "ping_workers",
        lambda timeout=1.0: {
            "ok": True,
            "detail": "1 worker ҷавоб дод",
            "latency_ms": 1.0,
            "worker_count": 1,
            "workers": ["celery@test"],
            "timeout_seconds": timeout,
        },
    )
    user, _membership = make_platform_user(make_user)

    payload = platform_client(user).get(HEALTH_URL).json()

    assert set(payload["checks"]) == {
        "database",
        "cache",
        "broker",
        "storage",
        "celery_workers",
    }
    assert payload["checks"]["celery_workers"]["worker_count"] == 1
    assert payload["status"] in ("healthy", "degraded")


# =============================================================================
# 7. Ҷудоии ХОНИШ ва НАВИШТ (қарори маҳсулот, Phase 18.x)
# =============================================================================
# Қайди «ҳал шуд» то ин мавҷ бо ҳамон коди ХОНИШ (`operations_view`)
# муҳофизат мешуд, яъне ҳар се нақш метавонистанд нокомии ЗИНДАро аз рӯйхати
# пешфарз бароранд. Се тести зерин маҳз ҳамин сарҳадро мехкӯб мекунанд:
# billing мебинад, вале ҳал карда наметавонад.
@pytest.mark.security
@pytest.mark.api
def test_billing_role_cannot_resolve_task_failure(make_user):
    """Нақши бе `operations_manage` -> 403 бо коди ошкори иҷозат."""
    user, membership = make_platform_user(make_user, role=PlatformRole.BILLING)
    assert membership.role == PlatformRole.BILLING
    assert PlatformPermission.OPERATIONS_MANAGE not in PLATFORM_PERMISSIONS[PlatformRole.BILLING]
    row = signals_celery.record_failure(task_name="apps.demo.tasks.boom", exception_class="E")

    response = platform_client(user).post(
        f"{TASK_FAILURES_URL}{row.pk}/resolve/", {"note": "не"}, format="json"
    )

    assert response.status_code == 403
    assert error_code(response) == "platform_access_denied"
    assert response.json()["error"]["details"]["required_permission"] == (
        PlatformPermission.OPERATIONS_MANAGE
    )
    # Сатр даст нахӯрд — рад кардан набояд қисман иҷро шавад.
    assert TaskFailure.objects.get(pk=row.pk).resolved_at is None


@pytest.mark.api
def test_support_role_can_resolve_task_failure(make_user):
    """Маҳз дастгирӣ нокомии вазифаро ҳал мекунад — коди нав ба ӯ дода шуд."""
    user, _membership = make_platform_user(make_user, role=PlatformRole.SUPPORT)
    assert PlatformPermission.OPERATIONS_MANAGE in PLATFORM_PERMISSIONS[PlatformRole.SUPPORT]
    row = signals_celery.record_failure(task_name="apps.demo.tasks.boom", exception_class="E")

    response = platform_client(user).post(
        f"{TASK_FAILURES_URL}{row.pk}/resolve/", {"note": "worker restart"}, format="json"
    )

    assert response.status_code == 200, response.content
    assert TaskFailure.objects.get(pk=row.pk).resolved_by_id == user.pk


@pytest.mark.api
def test_billing_role_still_reads_every_operations_list(make_user):
    """Регрессия: ҷудо кардани навишт набояд ХОНИШро танг кунад."""
    user, _membership = make_platform_user(make_user, role=PlatformRole.BILLING)
    client = platform_client(user)

    for url in (OPERATIONS_URL, ATTENTION_URL, WEBHOOK_URL, NOTIFICATION_URL, TASK_FAILURES_URL):
        assert client.get(url).status_code == 200, url
